# Archiv - Roadmap

Each milestone has an acceptance check. Do not start the next milestone until
the current one passes.

## M0 - Fork and rebrand (done)

- Cloned whatRust v0.7.1 into `Aruthtales/Archiv`, branch `main`.
- Renamed product, crate, identifier (`app.archiv.desktop`), Flatpak ID
  (`io.github.aruthtales.Archiv`), updater repository and URLs.
- Moved documentation into `docs/`; wrote PRD, architecture, security, roadmap,
  agent guide.

Acceptance: `git log` shows the upstream history plus the rebrand commit;
`grep -ri whatrust src-tauri settings-ui` returns no product references.

## M1 - Baseline verify on Fedora 45

- Build with `CARGO_BUILD_JOBS=3` to stay under 15 GiB RAM.
- Run Rust checks and all Node tests (see [contributing.md](contributing.md)).
- Fix anything the rename broke; do not change behavior.
- Record build time, peak memory, and any Fedora-specific package needs in this
  file.

Acceptance: `cargo test --locked` and `cargo clippy --locked -- -D warnings`
pass; all Node tests pass; the app opens WhatsApp Web in `cargo tauri dev`.

## M2 - Telegram proof of concept

- Minimal Tauri webview (or a temporary debug window) loading
  `https://web.telegram.org/a/` under WebKitGTK on Fedora 45.
- Test QR/phone login, receive a message, check `Notification` API behavior and
  unread count (title or badge).
- Test `/k/` variant as fallback.
- Document the result here: works / partial / blocked, with WebKitGTK version.

Acceptance: a written finding in this file with what works and what does not.
If Telegram Web does not run acceptably in WebKitGTK, stop and reassess the
webview engine before M3.

## M3 - Service abstraction

- Replace the WhatsApp-only account model with `Service { WhatsApp, Telegram }`
  + `Account`.
- Per-service capabilities, origins, webview label prefixes, injected adapters.
- Service menu in the UI: WhatsApp page and Telegram page, each separate.
- Combined tray unread badge across services; notifications stay lock-aware.
- Sleep inactive accounts per service.
- Keep WhatsApp behavior identical (regression check).

Acceptance: log in to WhatsApp and Telegram side by side; restart keeps both
logged in; notifications work for both while hidden to tray; removing an account
in one service does not affect the other; `ipc_acl_tests.rs` covers both remote
origins and proves no cross-service access.

## M4 - Packaging and updates

- Own release workflow for `Aruthtales/Archiv` (Linux rpm/deb/AppImage/Flatpak,
  Windows, macOS).
- Updater pointed at Archiv releases; add signed checksums (minisign or
  equivalent) with the public key embedded.
- Fedora install instructions (`dnf install ./Archiv-*.rpm` or AppImage).
- Update `install.sh` / Flatpak manifest / desktop entries for the Archiv ID.

Acceptance: a tagged release installs, checks for updates, verifies checksums
and signature, and updates itself on Linux.

## M5 - Optional experiments

- **Combined unread/recent view**: a native list of unread/recent items from
  both services built from notifications/badges (not DOM scraping). Clicking an
  item opens the service page.
- **Merged chat list**: only if the notification-based view is stable; requires
  per-service DOM adapters and is expected to be fragile. Keep it optional and
  clearly labeled experimental.
- **Other services** (Discord, Slack, etc.): only after WhatsApp + Telegram are
  stable for a while.

## Non-goals (do not schedule)

- Protocol reimplementation, automation/bots/bulk messaging, telemetry, hosted
  backend, calls on Linux WebKitGTK.
