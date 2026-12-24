# Archiv

Native desktop client for **WhatsApp Web** and **Telegram Web**, built with
Rust and Tauri v2. It loads the official web pages in the operating system's
webview (WebKitGTK on Linux, WebView2 on Windows, WKWebView on macOS) — no
bundled browser engine, no protocol reimplementation, no telemetry.

> Personal fork of [whatRust](https://github.com/karem505/whatRust) by Karem
> (MIT). Archiv keeps the original copyright and attribution. Unofficial
> project, not affiliated with WhatsApp, Meta, or Telegram.

## Status

| Item | State |
|---|---|
| Base | whatRust v0.7.1, rebranded to Archiv |
| WhatsApp Web | Works (inherited from whatRust) |
| Telegram Web | Works (M3; Linux calls unsupported) |
| UI | Service menu with separate WhatsApp and Telegram pages |
| Accounts | Multiple accounts per service, isolated profiles, lazy-loaded pages |
| Tabs | Chrome-like account tabs with unread badges, loading spinner, context menu; `Ctrl+1..9`, `Ctrl+Tab` |
| Notifications | Native per account, privacy masking, click focuses the account |
| Privacy blur | WhatsApp + Telegram: chat, search results, previews, media, names, avatars; toggle `Ctrl+Shift+P` |
| Languages | Indonesian, English, Portuguese, Spanish, Arabic |
| Platforms | Linux, Windows, macOS |
| Arch Linux | PKGBUILD in `packaging/arch/` |
| Calls on Linux | Not supported (WebKitGTK limitation) |

Archiv does not merge WhatsApp and Telegram chats into one inbox. Each service
has its own page and its own isolated sessions. The header button opens a
combined unread/recent view fed by notifications and badges (in-memory, last 50
items), without scraping chat DOM.

### Known issues
- On Linux with WebKitGTK 2.54.5 and libgcrypt 1.12.2, WhatsApp Web can crash
  the web process while verifying an Ed25519 payload larger than 65535 bytes.
  This is a system library bug, not an Archiv code path; downgrading
  `webkit2gtk4.1`/`libgcrypt` or waiting for an update works around it.

### Highlights

- Switch between WhatsApp and Telegram from the Chrome-like tab bar, tray, or
  keyboard (`Ctrl+1..9`, `Ctrl+Tab`).
- Lazy loading: only the startup account loads at launch; other services open
  (and reconnect) the first time you select their tab, saving RAM. A spinner
  shows on the tab until its page is ready.
- Tab context menu: reload, sleep now (unload the page), rename, remove.
- Add accounts per service in Settings; each account gets its own cookie and
  storage profile.
- Privacy blur works on both services, including search results; when enabled,
  notifications hide message content.
- Interface follows the app language (Indonesian included).

## Documentation

All docs live in [`docs/`](docs/README.md):

- [PRD](docs/prd.md) — scope, requirements, non-goals, milestones
- [Architecture](docs/architecture.md) — code map, webview/IPC model, storage
- [Security](docs/security.md) — threat model, invariants, known gaps
- [Roadmap](docs/roadmap.md) — M0-M5
- [Agent guide](docs/agent.md) — build commands and rules for coding agents
- [Contributing](docs/contributing.md) — checks and pull requests

## Build from source

Requirements: Rust stable, Node 20+ (for tests), Tauri CLI, and on Linux the
WebKitGTK 4.1 development packages plus GTK3, libsoup3, OpenSSL, libxdo, librsvg
and libappindicator headers.

```bash
cargo install tauri-cli --version "^2.0" --locked
set -gx CARGO_BUILD_JOBS 3   # fish; keeps peak RAM around 4-8 GB
cargo tauri dev              # run
cargo tauri build            # bundle (.rpm/.deb/AppImage on Linux)
```

Low-memory release build (local override, does not change the repo):

```fish
set -gx CARGO_PROFILE_RELEASE_LTO false
set -gx CARGO_PROFILE_RELEASE_CODEGEN_UNITS 16
```

See [docs/contributing.md](docs/contributing.md) for dependencies and the full
check list.

### Arch Linux

```bash
sudo pacman -S --needed base-devel git
git clone https://github.com/Aruthtales/Archiv.git
cd Archiv/packaging/arch
makepkg -si
```

Builds from source and installs with pacman (`/usr/bin/archiv`, desktop entry,
icons, polkit policy). `makepkg -si` installs missing build/runtime dependencies;
needs network for Cargo crates.

## Security and privacy

- Remote pages only get the narrow commands listed in their capability file
  (`src-tauri/capabilities/`), from their own HTTPS origin.
- No telemetry, no Archiv-operated server. Logs never contain message text,
  phone numbers, or keys.
- App lock (Argon2id) hides the UI; it does not encrypt data on disk. Use
  full-disk encryption (LUKS/FileVault/BitLocker).
- Updates come only from `Aruthtales/Archiv` releases and verify SHA-256
  against the release checksums plus their Ed25519 signature (`SHA256SUMS.sig`)
  against the public key embedded in the app.

## Disclaimer

Archiv loads official web clients and never automates messaging. It is still
an unofficial wrapper; WhatsApp and Telegram alone decide about accounts, and
using unofficial clients may carry account risk. Use at your own risk.

## License

MIT — see [LICENSE](LICENSE). Original work copyright (c) 2026 Karem (whatRust) Updated by (c) aruthtales.
