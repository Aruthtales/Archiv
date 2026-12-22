# Archiv - Architecture

Archiv is a Rust + Tauri v2 desktop app. It renders the official WhatsApp Web
page (and, from milestone M3, Telegram Web) inside the OS webview and bridges
the page to native features through a small, permissioned IPC surface.

## 1. Stack

| Layer | Technology | Notes |
|---|---|---|
| App shell | Rust, Tauri `=2.12.5` | windows, tray, notifications, downloads, updater, lock |
| Webview | WebKitGTK 4.1 (Linux), WebView2 (Windows), WKWebView (macOS) | no bundled browser engine |
| Local UI | static HTML/CSS/JS in `settings-ui/` | settings, lock, dialog, shell tab bar; no framework, no build step |
| Injected scripts | JS in `src-tauri/resources/` | `bridge.js`, `integration.js`, `media.js`, `privacy.js`, `upsell.js`, sound suppression |
| IPC | Tauri commands + capability files | every command declared in `build.rs`, granted per window in `capabilities/` |
| Storage | JSON settings + webview profile directories | settings in app config dir, sessions in app data dir |
| Updates | GitHub Releases + `SHA256SUMS` | only `Aruthtales/Archiv` |
| Packaging | Tauri bundles, Flatpak manifest, NSIS template | see `reference/flatpak.md`, `reference/windows-installer.md` |

## 2. Process and window model

One process. Tauri owns the main window and creates one webview per account.

```
main window
  ├── wa-<account-id>   WhatsApp webview, https://web.whatsapp.com
  ├── tg-<account-id>   Telegram webview, https://web.telegram.org/a/
  ├── settings          local webview, settings-ui/index.html
  └── lock              local webview, settings-ui/lock.html
```

- **Accounts** (`accounts.rs`): account records (`accounts.json`) with
  `service: whatsapp | telegram`, window label `<wa|tg>-<id>`, profile
  directory `app_data_dir/profiles/<id>` on Linux/Windows, and a per-account
  WKWebsiteDataStore on macOS. Older accounts.json files without `service` read
  as WhatsApp.
- **Sessions** (`sessions.rs`): creates, shows, hides, detaches, and reattaches
  account webviews; single-window layout and per-account windows; idle sleep.
- **Window setup** (`window.rs`): builds each webview, injects scripts, enforces
  the origin checks, handles downloads, drag and drop, and permission requests.
- **Integration** (`integration.rs`): the in-page panel (switcher, detach,
  settings), message signals, diagnostics; paired with `resources/integration.js`.
- **Notifications** (`notify.rs`, `notif_icon.rs`, `badge.rs`, `unread.rs`):
  lock-aware native notifications, avatars, unread counts, tray badge.
- **Downloads** (`downloads.rs`): download flow, toasts, "Open"/"Show in
  folder"; installers and programs are revealed, never executed.
- **Lock** (`lock.rs`, `applock.rs`, `biometric/`): Argon2id verifier, lock
  windows, idle/hide/launch triggers, optional biometrics.
- **Updates** (`updater.rs`, `update_service.rs`): check GitHub Releases, verify
  `SHA256SUMS`, install per installation kind.
- **Links** (`links.rs`): `whatsapp://`, `wa.me`, group invites.
- **Settings** (`settings.rs`): `settings.json`, sanitization, corrupt-file
  recovery, backup/restore.
- **Support**: `i18n.rs`, `dlog.rs` (logs), `proxy.rs`, `clipboard.rs`,
  `opener.rs`, `theme.rs`, `accent.rs`, `sound.rs`, `memory.rs`, `menubar.rs`.

## 3. Data flow (remote page -> native)

```
WhatsApp Web page
   │  window.Notification / unread title / drop / panel events
   ▼
bridge.js, integration.js, privacy.js, media.js (injected)
   │  window.__TAURI_INTERNALS__.invoke("command", args)
   ▼
Tauri IPC ACL (capabilities/main-remote.json, remote origin allowlist)
   ▼
Rust command (commands.rs / integration.rs / clipboard.rs)
   ▼
native notification, tray badge, download, settings, panel
```

The remote page never gets `core:default`; it only gets the specific commands
listed in `capabilities/main-remote.json`. Local windows (settings, lock, shell)
have their own capability files with their own command lists. Per-command
authorization is also checked in Rust where a window label matters.

## 4. Storage

| What | Where (Linux) | Notes |
|---|---|---|
| Settings | Tauri app config dir `settings.json` | plaintext JSON; excludes logins and lock password |
| Accounts list | Tauri app config dir `accounts.json` | names, order, default account, notification flags |
| Sessions / cookies | Tauri app data dir `profiles/<account-id>/` | plaintext webview profile; protect with disk encryption |
| Logs | `$XDG_DATA_HOME/Archiv/logs/archiv.log` (or `~/.local/share/Archiv/logs/`) | no message contents, phone numbers, or keys |
| Backups | user-chosen file from Settings | settings + account names only; never logins or lock password |

On macOS profiles live in the system WKWebsiteDataStore keyed by identifier.
On Windows, WebView2 data lives under the app data directory.

## 5. Service abstraction (M3)

`Service { WhatsApp, Telegram }` is stored on each `Account` (older files
default to WhatsApp). Shared Rust code reads the service from the account or
window label instead of hardcoding a URL, label prefix, or origin.

| Concern | WhatsApp | Telegram |
|---|---|---|
| Page URL | `https://web.whatsapp.com/` | `https://web.telegram.org/a/` |
| Remote capability | `capabilities/main-remote.json`, origin `https://web.whatsapp.com/*` | `capabilities/remote-telegram.json`, origin `https://web.telegram.org/*` |
| Webview label | `wa-<id>` | `tg-<id>` |
| Injected adapter | `bridge.js`, `integration.js`, `media.js`, `upsell.js`, `privacy.js` | `telegram-bridge.js` (notifications, unread title), `privacy.js` (blur, shared origins) |
| Deep links | `whatsapp://`, `wa.me` | not yet (opens in system browser) |
| Profile dir | `profiles/<id>` | `profiles/<id>` (ids are unique across services) |

Rules for the abstraction:

- Each remote capability file lists exactly one service's origins and only the
  commands that service's bridge needs. A Telegram webview must never receive
  WhatsApp commands and vice versa; `integration::remote` checks label prefix
  against exact origin.
- Notification, unread, and panel adapters stay per service in small files with
  their own Node tests.
- Adding a service must not add a dependency unless justified in the PR.
- The in-page switcher on a service page lists only accounts of that service;
  the shell/settings account list spans both services.

## 6. Build and test map

| Command | What it checks |
|---|---|
| `cargo fmt --manifest-path src-tauri/Cargo.toml --check` | formatting |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --locked -- -D warnings` | lint |
| `cargo test --manifest-path src-tauri/Cargo.toml --locked` | Rust unit/integration tests, including `ipc_acl_tests.rs` |
| `node settings-ui/*.test.mjs` | local UI logic |
| `node src-tauri/resources/*.test.mjs`, `node --test tests/suppress-web-notification-sounds.test.js` | injected script logic |
| `cargo tauri dev` / `cargo tauri build` | run / bundle |

CI runs the full list from `.github/workflows/check.yml`. See
[contributing.md](contributing.md) for the exact commands.
