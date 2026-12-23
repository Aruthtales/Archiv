# Archiv - Agent Guide

Instructions for coding agents working in this repository. Read
[prd.md](prd.md), [architecture.md](architecture.md), and
[security.md](security.md) before changing code.

## Project in one paragraph

Archiv is a native desktop client for WhatsApp Web and Telegram Web, built with
Rust + Tauri v2. It is a personal fork of whatRust (MIT). WhatsApp Web and
Telegram Web both work as separate service pages with isolated profiles (see
[roadmap.md](roadmap.md)); Linux calls are unsupported by WebKitGTK. It loads
official web pages in the OS webview and never reimplements a chat protocol or
automates messaging.

## Build and test

Toolchain: Rust stable, Node 20+, Tauri CLI (`cargo install tauri-cli --version
"^2.0" --locked`). On Linux: WebKitGTK 4.1 and the usual Tauri packages.

```bash
# Fedora (verify names with pkg-config if a build fails)
sudo dnf install webkit2gtk4.1-devel gtk3-devel librsvg2-devel openssl-devel \
  libappindicator-gtk3-devel hunspell-devel patchelf

# Rust (limit jobs: the build peaks around 4-8 GB RAM)
set -gx CARGO_BUILD_JOBS 3
cd src-tauri
cargo fmt --check
cargo clippy --locked -- -D warnings
cargo test --locked
cargo tauri dev    # run
cargo tauri build  # bundle
```

For a low-memory release build, override LTO/codegen-units locally (do not edit
the repo profile for this):

```fish
set -gx CARGO_PROFILE_RELEASE_LTO false
set -gx CARGO_PROFILE_RELEASE_CODEGEN_UNITS 16
```

Node tests (zero dependencies, run from repo root):

```bash
node src-tauri/resources/bridge.test.mjs
node settings-ui/comboToAccelerator.test.mjs
node settings-ui/dialog.test.mjs
node settings-ui/i18n.test.mjs
node settings-ui/panel.test.mjs
node src-tauri/resources/notifications.test.mjs
node --test src-tauri/resources/privacy.test.mjs
node --test src-tauri/resources/upsell.test.mjs
node src-tauri/resources/media.test.mjs
node --test src-tauri/resources/media-audio.test.mjs
node --test src-tauri/resources/no-media-player.test.mjs
node settings-ui/notes.test.mjs
node --test tests/suppress-web-notification-sounds.test.js
node settings-ui/profiles.test.mjs
node --test src-tauri/resources/telegram-bridge.test.mjs
```

All of these run in `.github/workflows/check.yml`. Passing checks do not replace
review for correctness or security.

## Code map

- `src-tauri/src/`: Rust app. Key modules: `window.rs` (webviews, origins,
  injection), `sessions.rs` (multi-account layout), `accounts.rs` (accounts and
  profiles), `integration.rs` (in-page panel), `notify.rs`/`badge.rs`/`unread.rs`
  (notifications), `updater.rs`/`update_service.rs`, `lock.rs`/`applock.rs`,
  `settings.rs`, `links.rs`, `downloads.rs`, `ipc_acl_tests.rs`.
- `src-tauri/resources/`: JS injected into the remote pages (`bridge.js`,
  `integration.js`, `media.js`, `privacy.js`, `upsell.js`,
  `suppress-web-notification-sounds.js` for WhatsApp; `telegram-bridge.js` for
  Telegram) with their tests.
- `src-tauri/capabilities/`: per-window IPC grants (`main-remote.json` for
  `wa-*`, `remote-telegram.json` for `tg-*`, `settings.json`, `lock.json`,
  `shell.json`).
- `src-tauri/build.rs`: app permission manifest listing every command.
- `settings-ui/`: static local UI (settings, lock, dialog). No bundler.
- `docs/`: all documentation. `docs/release-notes/` and `docs/superpowers/` are
  inherited upstream history: do not edit them for new work.

## Conventions

- **Language:** code, comments, identifiers, commit messages, and docs in
  English. Keep user-facing strings in the existing translation system.
- **i18n:** Rust UI strings use `tr("...")` with an English pair in
  `src-tauri/src/i18n.rs`; Settings strings live in `settings-ui/i18n.js`. A
  test fails if a string lacks an English entry.
- **New Tauri command:** declare it in `src-tauri/build.rs`, grant it in the
  narrowest capability file, and add it to `src-tauri/src/ipc_acl_tests.rs`.
  Never give a remote window `core:default` or account/lock/settings commands.
- **Functions:** one responsibility; short; explicit errors (no empty `catch`
  or swallowed errors). Add a doc comment for non-trivial/public functions
  explaining purpose, parameters, return, and errors. Comments explain *why*.
- **Dependencies:** avoid new crates; if unavoidable, explain why in the PR and
  keep `Cargo.lock` updated. If `Cargo.lock` changes, regenerate
  `flatpak/cargo-sources.json` (see [reference/flatpak.md](reference/flatpak.md)).
- **Platform code:** Windows/macOS-only code must be behind the same `cfg` so
  `clippy -D warnings` stays clean on every OS.
- **Docs:** one concern per file in `docs/`, lowercase kebab-case, linked from
  `docs/README.md`. Update the relevant doc when behavior, files, network calls,
  or security posture changes.
- **Tests:** new logic needs a test (Rust unit test, Node test for injected/UI
  logic, or a capability test for IPC). Do not weaken existing tests to pass.
- **Minimal diff:** no drive-by refactors, renames, or formatting of untouched
  files. One logical change per commit/PR.

## Security rules (never break)

Full list in [security.md](security.md). Short version:

- Remote pages only call the narrow commands in their own capability file, from
  their own HTTPS origin. Exact-origin checks only; no suffix matching.
- No telemetry, no Archiv server, no third-party network calls, no message
  content/phone numbers/keys in logs.
- Updater points only at `Aruthtales/Archiv`, branch `main`, and keeps
  verifying `SHA256SUMS`.
- Downloads never execute; app lock never stores the password; backups exclude
  logins, chats, and the lock password.
- Do not add automation, bots, bulk sending, or an API/CLI that reads/sends
  messages. That risks account bans and is out of scope.

## Current scope

- Focus: WhatsApp + Telegram as **separate service pages** in one app.
- Do not build a merged WhatsApp+Telegram chat list yet; it is an optional
  experiment (M5) and depends on fragile DOM adapters.
- Do not add other services (Discord, Slack, etc.) before WhatsApp and Telegram
  are stable.
- Linux calls are out of scope (WebKitGTK limitation).

## Git and license

- Work on `main` (personal project) or a short branch; keep commits focused.
- `origin` is `Aruthtales/Archiv`; `upstream` is `karem505/whatRust` for
  cherry-picking fixes. Never push to upstream.
- License is MIT (see `LICENSE`). Keep the original copyright and attribution to
  whatRust in README and derived files.
