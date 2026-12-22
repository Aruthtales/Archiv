#[derive(Debug, PartialEq, Eq)]
pub enum BadgeState {
    Clear,
    Count(u32),
}
/// Decide what the tray should show for a given unread count.
pub fn badge_state(count: u32) -> BadgeState {
    if count == 0 {
        BadgeState::Clear
    } else {
        BadgeState::Count(count)
    }
}
use crate::accounts::{self, Service, UnreadMap};
use crate::i18n::{tr, trf};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    image::Image,
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager,
};
// macOS menu-bar items are expected to be *template* images: a monochrome
// silhouette that AppKit tints for the current appearance (black on a light menu
// bar, white on a dark one). Our green app mark is the one thing up there that
// doesn't follow the system, so macOS gets its own pair of assets — generated
// from the same app-icon.svg by `scripts/make-tray-template.mjs`. Windows and
// Linux tray areas have no such convention and keep the colour icon.
#[cfg(target_os = "macos")]
const ICON_NORMAL: &[u8] = include_bytes!("../icons/tray-macos-template.png");
#[cfg(target_os = "macos")]
const ICON_UNREAD: &[u8] = include_bytes!("../icons/tray-macos-template-unread.png");
#[cfg(not(target_os = "macos"))]
const ICON_NORMAL: &[u8] = include_bytes!("../icons/tray.png");
#[cfg(not(target_os = "macos"))]
const ICON_UNREAD: &[u8] = include_bytes!("../icons/tray-unread.png");
#[cfg(target_os = "macos")]
const ICON_TELEGRAM_NORMAL: &[u8] = include_bytes!("../icons/tray-macos-template-telegram.png");
#[cfg(target_os = "macos")]
const ICON_TELEGRAM_UNREAD: &[u8] =
    include_bytes!("../icons/tray-macos-template-telegram-unread.png");
#[cfg(not(target_os = "macos"))]
const ICON_TELEGRAM_NORMAL: &[u8] = include_bytes!("../icons/tray-telegram.png");
#[cfg(not(target_os = "macos"))]
const ICON_TELEGRAM_UNREAD: &[u8] = include_bytes!("../icons/tray-telegram-unread.png");
/// `NSImage.isTemplate` is macOS-only; the flag is ignored elsewhere.
const ICON_IS_TEMPLATE: bool = cfg!(target_os = "macos");
/// One tray icon per service so WhatsApp and Telegram unread counts stay apart.
const SERVICES: [Service; 2] = [Service::WhatsApp, Service::Telegram];
/// Whether the menu-bar icons are enabled (macOS setting, issue #44).
static MENUBAR_VISIBLE: AtomicBool = AtomicBool::new(true);

/// Normal and unread icon bytes for a service.
fn service_icons(service: Service) -> (&'static [u8], &'static [u8]) {
    match service {
        Service::WhatsApp => (ICON_NORMAL, ICON_UNREAD),
        Service::Telegram => (ICON_TELEGRAM_NORMAL, ICON_TELEGRAM_UNREAD),
    }
}
/// Tray icon id for a service.
fn tray_id(service: Service) -> &'static str {
    match service {
        Service::WhatsApp => "tray-wa",
        Service::Telegram => "tray-tg",
    }
}
/// Service behind a tray icon id.
fn service_from_tray_id(id: &str) -> Option<Service> {
    SERVICES.into_iter().find(|service| tray_id(*service) == id)
}
/// Sum unread counts of the accounts belonging to one service.
fn sum_for_service(
    accounts: &[accounts::Account],
    counts: &HashMap<String, u32>,
    service: Service,
) -> u32 {
    accounts
        .iter()
        .filter(|a| a.service == service)
        .map(|a| counts.get(&a.id).copied().unwrap_or(0))
        .sum()
}
/// Whether a service has any configured account (macOS visibility toggle).
#[cfg(target_os = "macos")]
fn service_has_accounts(app: &AppHandle, service: Service) -> bool {
    accounts::load(app)
        .accounts
        .iter()
        .any(|a| a.service == service)
}
/// Scale factor for converting a tray-event rect into physical px.
#[cfg(target_os = "macos")]
fn app_scale(app: &AppHandle) -> f64 {
    let label = app
        .try_state::<crate::accounts::ActiveAccount>()
        .and_then(|a| a.lock().ok().map(|g| g.clone()));
    if let Some(w) = label.as_deref().and_then(|l| app.get_webview_window(l)) {
        if let Ok(s) = w.scale_factor() {
            return s;
        }
    }
    app.webview_windows()
        .values()
        .next()
        .and_then(|w| w.scale_factor().ok())
        .unwrap_or(1.0)
}
/// Focus an account of `service`: the active one when it belongs to the
/// service, else an already-open one, else the first configured account.
fn show_service(app: &AppHandle, service: Service) {
    let active = app
        .try_state::<crate::accounts::ActiveAccount>()
        .and_then(|a| a.lock().ok().map(|g| g.clone()));
    let mut accts = accounts::load(app).accounts;
    accts.sort_by_key(|a| a.order);
    let label = active
        .filter(|l| {
            accounts::service_from_label(l) == Some(service) && app.get_webview(l).is_some()
        })
        .or_else(|| {
            accts.iter().filter(|a| a.service == service).find_map(|a| {
                let l = accounts::window_label(a);
                app.get_webview(&l).is_some().then_some(l)
            })
        })
        .or_else(|| {
            accts
                .iter()
                .find(|a| a.service == service)
                .map(accounts::window_label)
        });
    if let Some(label) = label {
        crate::window::show_account(app, &label);
    } else {
        crate::window::show_active(app);
    }
}
/// Shared tray menu handler for both service trays.
fn handle_menu(app: &AppHandle, id: &str) {
    // While locked, every menu action except Quit just (re)shows the lock screen.
    if !crate::lock::is_unlocked(app) && id != "quit" {
        crate::lock::show_lock_window(app);
        return;
    }
    if let Some(acct_id) = id.strip_prefix("acct:") {
        // In menu-bar-only mode show_account opens it as a panel.
        if let Some(label) = accounts::label_of(app, acct_id) {
            crate::window::show_account(app, &label);
        }
        return;
    }
    match id {
        "accounts" | "settings" => crate::window::open_settings_window(app),
        "update" => crate::update_service::open_updates(app),
        "reload" => {
            if let Some(active) = app.try_state::<crate::accounts::ActiveAccount>() {
                let label = crate::lock::guard(&active).clone();
                if let Some(w) = app.get_webview(&label) {
                    let _ = w.eval("window.location.reload()");
                }
            }
        }
        "lock" => crate::lock::lock_now(app),
        "quit" => {
            // Restore panel geometry before window state is saved.
            #[cfg(target_os = "macos")]
            crate::menubar::restore_all(app);
            app.exit(0)
        }
        _ => {}
    }
}
/// Left-click handler shared by both tray icons.
fn handle_click(app: &AppHandle, tray_id: &str, event: TrayIconEvent) {
    // Note: Linux does not deliver left-click tray events; use the menu there.
    if let TrayIconEvent::Click {
        button: MouseButton::Left,
        button_state: MouseButtonState::Up,
        ..
    } = &event
    {
        // macOS, menu-bar mode on: the tray icon toggles the panel, anchored
        // under this icon.
        #[cfg(target_os = "macos")]
        if crate::menubar::enabled(app) {
            if let TrayIconEvent::Click { rect, .. } = event {
                let scale = app_scale(app);
                let pos = rect.position.to_physical::<f64>(scale);
                let size = rect.size.to_physical::<f64>(scale);
                crate::menubar::tray_click(app, Some((pos.x, pos.y, size.width, size.height)));
            }
            return;
        }
        if let Some(service) = service_from_tray_id(tray_id) {
            show_service(app, service);
        } else {
            crate::window::show_active(app);
        }
    }
}
pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    for service in SERVICES {
        // Placeholder menu; rebuild_menu fills in the per-account items at startup.
        let menu = MenuBuilder::new(app).build()?;
        let (normal, _) = service_icons(service);
        TrayIconBuilder::with_id(tray_id(service))
            .icon(Image::from_bytes(normal)?)
            .icon_as_template(ICON_IS_TEMPLATE)
            .tooltip(service.display_name())
            .menu(&menu)
            .show_menu_on_left_click(false)
            .on_menu_event(|app, event| handle_menu(app, event.id().as_ref()))
            .on_tray_icon_event(|tray, event| {
                handle_click(tray.app_handle(), tray.id().as_ref(), event)
            })
            .build(app)?;
    }
    Ok(())
}
/// Rebuild both service tray menus from the current accounts list: one
/// `acct:<id>` item per account showing `name (n)`, then the static
/// `Accounts… / Settings / Reload / [Update to X] / [Lock now] / Quit`.
pub fn rebuild_menu(app: &AppHandle) {
    let lock_active = crate::applock::load(app).is_active();
    let f = accounts::load(app);
    // Snapshot per-account unread, then DROP the UnreadMap guard before building
    // the static items (update_badge / other paths may re-lock the map).
    let counts: HashMap<String, u32> = {
        let state = app.state::<UnreadMap>();
        let map = crate::lock::guard(&state);
        map.clone()
    };
    let mut accts = f.accounts.clone();
    accts.sort_by_key(|a| a.order);
    for service in SERVICES {
        let Some(tray) = app.tray_by_id(tray_id(service)) else {
            continue;
        };
        let service_accts: Vec<_> = accts
            .iter()
            .filter(|a| a.service == service)
            .cloned()
            .collect();
        let has_accounts = !service_accts.is_empty();
        let visible =
            has_accounts && (!cfg!(target_os = "macos") || MENUBAR_VISIBLE.load(Ordering::Relaxed));
        let _ = tray.set_visible(visible);
        let mut builder = MenuBuilder::new(app);
        for a in &service_accts {
            let unread = crate::unread::visible(counts.get(&a.id).copied().unwrap_or(0));
            let label = if unread > 0 {
                format!("{} ({unread})", a.name)
            } else {
                a.name.clone()
            };
            let item = match MenuItemBuilder::with_id(format!("acct:{}", a.id), label).build(app) {
                Ok(i) => i,
                Err(_) => continue,
            };
            builder = builder.item(&item);
        }
        let Ok(accounts_item) = MenuItemBuilder::with_id("accounts", tr("Contas…")).build(app)
        else {
            continue;
        };
        let Ok(settings) = MenuItemBuilder::with_id("settings", tr("Configurações")).build(app)
        else {
            continue;
        };
        let Ok(reload) = MenuItemBuilder::with_id("reload", tr("Recarregar")).build(app) else {
            continue;
        };
        let Ok(quit) = MenuItemBuilder::with_id("quit", tr("Sair")).build(app) else {
            continue;
        };
        let mut tail = builder
            .separator()
            .item(&accounts_item)
            .item(&settings)
            .item(&reload);
        if let Some(version) = crate::update_service::available_version() {
            let Ok(update_item) =
                MenuItemBuilder::with_id("update", trf("Atualizar para {0}", &[&version]))
                    .build(app)
            else {
                continue;
            };
            tail = tail.item(&update_item);
        }
        if lock_active {
            let Ok(lock_item) = MenuItemBuilder::with_id("lock", tr("Bloquear agora")).build(app)
            else {
                continue;
            };
            tail = tail.item(&lock_item);
        }
        let menu = match tail.item(&quit).build() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let _ = tray.set_menu(Some(menu));
    }
}
/// Show or hide the menu-bar icons (macOS, issue #44). Elsewhere the tray icons
/// stay: on Windows and Linux they are the only way back to a hidden window,
/// while macOS always has the Dock icon (see `RunEvent::Reopen` in lib.rs).
#[allow(unused_variables)]
pub fn apply_visibility(app: &AppHandle, visible: bool) {
    #[cfg(target_os = "macos")]
    {
        MENUBAR_VISIBLE.store(visible, Ordering::Relaxed);
        for service in SERVICES {
            if let Some(tray) = app.tray_by_id(tray_id(service)) {
                let _ = tray.set_visible(visible && service_has_accounts(app, service));
            }
        }
    }
}
/// Update each service tray and the aggregate app icon to reflect unread counts.
pub fn update_badge(app: &AppHandle, count: u32) {
    let count = crate::unread::visible(count);
    crate::badge::set(app, count);
    let counts = {
        let state = app.state::<UnreadMap>();
        let map = crate::lock::guard(&state).clone();
        map
    };
    let f = accounts::load(app);
    for service in SERVICES {
        let Some(tray) = app.tray_by_id(tray_id(service)) else {
            continue;
        };
        let unread = crate::unread::visible(sum_for_service(&f.accounts, &counts, service));
        let name = service.display_name();
        let (normal, unread_icon) = service_icons(service);
        match badge_state(unread) {
            BadgeState::Clear => {
                let _ = tray.set_title(None::<String>);
                let _ = tray.set_tooltip(Some(name));
                if let Ok(icon) = Image::from_bytes(normal) {
                    // Set image + template flag atomically: on macOS a set_icon followed
                    // by set_icon_as_template renders the icon twice and visibly flickers.
                    let _ = tray.set_icon_with_as_template(Some(icon), ICON_IS_TEMPLATE);
                }
            }
            BadgeState::Count(c) => {
                let _ = tray.set_title(Some(c.to_string()));
                let _ = tray.set_tooltip(Some(trf("{0} conversas não lidas — {1}", &[&c, &name])));
                if let Ok(icon) = Image::from_bytes(unread_icon) {
                    let _ = tray.set_icon_with_as_template(Some(icon), ICON_IS_TEMPLATE);
                }
            }
        }
    }
}
#[cfg(test)]
mod tests {
    use super::{badge_state, sum_for_service, BadgeState};
    use crate::accounts::{self, Service};
    #[test]
    fn zero_is_clear() {
        assert_eq!(badge_state(0), BadgeState::Clear);
    }
    #[test]
    fn positive_is_count() {
        assert_eq!(badge_state(1), BadgeState::Count(1));
        assert_eq!(badge_state(42), BadgeState::Count(42));
    }
    #[test]
    fn unread_sums_are_split_per_service() {
        let mut f = accounts::AccountsFile::default();
        let wa = accounts::add(&mut f, "Wa", Service::WhatsApp);
        let wa2 = accounts::add(&mut f, "Wa2", Service::WhatsApp);
        let tg = accounts::add(&mut f, "Tg", Service::Telegram);
        let mut counts = std::collections::HashMap::new();
        counts.insert(wa.id, 2);
        counts.insert(wa2.id, 3);
        counts.insert(tg.id, 7);
        assert_eq!(sum_for_service(&f.accounts, &counts, Service::WhatsApp), 5);
        assert_eq!(sum_for_service(&f.accounts, &counts, Service::Telegram), 7);
    }
}
