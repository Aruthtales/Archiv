# Archiv - Product Requirements Document

Status: draft v1, 22 December 2026
Owner: Aruthtales (personal project)
Repository: https://github.com/Aruthtales/Archiv
Base: fork of [whatRust](https://github.com/karem505/whatRust) v0.7.1 (MIT)

## 1. Problem

WhatsApp has no official Linux desktop client, and Telegram's desktop app is
Electron-based. Running each service as a browser tab or a separate Electron
wrapper costs memory, loses tray and notification integration, and splits
conversations across several apps.

Existing lightweight wrappers (whatRust, Zeph, Whatsie) each wrap one service.
Archiv wraps the official WhatsApp Web and Telegram Web pages in one native
window, with one menu to switch between services and between accounts.

## 2. Goals

1. **Native and light.** Use the OS webview (WebKitGTK on Linux, WebView2 on
   Windows, WKWebView on macOS) through Tauri v2. No bundled browser engine.
2. **Two services, one app.** A menu switches between WhatsApp and Telegram.
   Each service has its own page and its own isolated sessions.
3. **Multi-account.** Several accounts per service, each with separate cookies,
   storage, and IndexedDB.
4. **Desktop integration.** Tray icon, unread badge, native notifications,
   global shortcut, `whatsapp://` deep links, downloads.
5. **Private by design.** No telemetry, no Archiv-operated server, no message
   content in logs. The app lock hides the UI; disk encryption protects data at
   rest.
6. **Safe defaults for a wrapper.** Only official service origins are loaded,
   each with a narrow IPC allowlist.

## 3. Non-goals

- Reimplementing WhatsApp or Telegram protocols (no `whatsapp-rust`, no MTProto
  client). Archiv loads the official web clients only.
- Automation: bots, bulk or scheduled messages, an API/CLI/scripting interface
  that reads or sends messages. This risks account bans and is against service
  terms.
- Telemetry, analytics, crash reporting to a third party, or an Archiv-operated
  backend.
- A merged inbox of WhatsApp and Telegram chats in v1. This needs fragile DOM
  adapters per service; it is an experiment for later (see roadmap).
- Voice/video calls on Linux. WebKitGTK lacks the needed call support; calls
  remain out of scope until the webview engine changes.
- Other services (Discord, Slack, Google Chat, etc.) until WhatsApp and
  Telegram are stable.

## 4. Users and platforms

- Primary user: the owner, on Fedora 45 + niri (Wayland), x86-64, 15 GiB RAM.
- Supported platforms: Linux (x86-64 and ARM64), Windows, macOS.
- Minimums follow whatRust: WebKitGTK 4.1 on Linux; WebView2 on Windows;
  macOS 12.1+ (multi-account isolation needs macOS 14+).

## 5. Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | A service menu lists WhatsApp and Telegram; selecting one shows that service's page without restarting the app. | Must (v1) |
| FR-2 | WhatsApp Web (`https://web.whatsapp.com`) works as in whatRust: login, chats, media, notifications, unread badge, `whatsapp://` links. | Must (v1) |
| FR-3 | Telegram Web (`https://web.telegram.org/a/`) works as a second service: login, chats, media, notifications, unread badge. | Must (v1) |
| FR-4 | Multiple accounts per service, each with an isolated session; switch with a menu or shortcut; accounts can be renamed and removed. | Must (v1) |
| FR-5 | Native notifications and a combined tray unread badge across services. | Must (v1) |
| FR-6 | A sleep option unloads inactive accounts to free RAM and reloads them on switch. | Should (v1) |
| FR-7 | App lock with an Argon2id password; optional biometrics where the OS supports it. | Inherited (keep) |
| FR-8 | Settings backup/restore excludes logins, chats, and the lock password. | Inherited (keep) |
| FR-9 | Self-update from `Aruthtales/Archiv` releases only, verifying SHA-256 against the release checksums. | Must (v1) |
| FR-10 | Optional experimental inbox showing unread/recent items from both services; clicking opens the item in its service page. | Could (later) |

## 6. Non-functional requirements

- **Security:** every invariant in [security.md](security.md) holds. A remote
  page may only call the commands listed in its capability file, and only from
  its service's origins.
- **Performance:** idle RAM below a Chromium/Electron wrapper with the same web
  page loaded; switching services should not restart a webview.
- **Reliability:** a crash in one service page must not corrupt another
  service's session; sessions persist across restarts.
- **Maintainability:** one adapter module per service; shared logic in common
  Rust modules; each feature has at least one automated check (Rust or Node).
- **Privacy:** no telemetry, no third-party requests except the service pages
  themselves and GitHub for updates (and link previews triggered by the user
  inside the service page).

## 7. Success criteria for v1

1. WhatsApp and Telegram are both reachable from one menu and stay logged in
   after restart.
2. Notifications and unread counts work for both services while the window is
   hidden to the tray.
3. Logging out or removing an account in one service does not touch the other.
4. Automated checks pass: `cargo test --locked`, `cargo clippy --locked -- -D
   warnings`, all Node tests, and `cargo fmt --check`.
5. A fresh build on Linux produces `.rpm`, `.deb`, and AppImage bundles.

## 8. Milestones

See [roadmap.md](roadmap.md) for tasks and acceptance checks.

- **M0 Fork and rebrand** (done): clone whatRust into `Aruthtales/Archiv`,
  rename identity, move docs into `docs/`.
- **M1 Baseline verify**: build and tests pass locally on Fedora 45.
- **M2 Telegram proof of concept**: Telegram Web loads and logs in inside a
  Tauri webview on WebKitGTK; notifications and unread count can be read.
- **M3 Service abstraction**: accounts become service + account; WhatsApp keeps
  working; Telegram is the second service.
- **M4 Packaging and update**: own release workflow, own updater, signed
  checksums, Fedora install instructions.
- **M5 Optional**: experimental combined unread/recent view.

## 9. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Telegram Web does not run well in WebKitGTK | High; blocks FR-3 | Test in M2 before refactoring; if it fails, evaluate Qt WebEngine or keep WhatsApp-only |
| Service DOM/JS changes break notification or badge adapters | Medium | Keep adapters small, per service, with tests; fall back to title-based unread |
| Unofficial wrapper risk to accounts | Medium | Load official pages only, no automation, document the risk in README |
| Updater trust (SHA-256 from same release) | Medium | Keep updater pointed at `Aruthtales/Archiv`; add a signing key in M4 |
| Fork drifts from upstream fixes | Medium | Keep `upstream` remote; cherry-pick upstream security and bug fixes |
| No calls on Linux | Low for v1 | Document as limitation; out of scope |

## 10. Open questions

- Should Telegram use `web.telegram.org/a/` (desktop UI) or `/k/` (faster, older UI)? Test both in M2.
- One window with tabs, or separate windows per service like whatRust accounts? Default: one window with a service switcher, with an option to detach.
- Is a combined unread view enough, or is a full merged chat list wanted later? Decide after M3.
