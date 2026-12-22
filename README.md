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
| Platforms | Linux, Windows, macOS |
| Calls on Linux | Not supported (WebKitGTK limitation) |

Archiv does not merge WhatsApp and Telegram chats into one inbox. Each service
has its own page and its own isolated sessions. A combined unread/recent view is
an optional later experiment.

## Documentation

All docs live in [`docs/`](docs/README.md):

- [PRD](docs/prd.md) — scope, requirements, non-goals, milestones
- [Architecture](docs/architecture.md) — code map, webview/IPC model, storage
- [Security](docs/security.md) — threat model, invariants, known gaps
- [Roadmap](docs/roadmap.md) — M0-M5
- [Agent guide](docs/agent.md) — build commands and rules for coding agents
- [Contributing](docs/contributing.md) — checks and pull requests

## Build from source

Requirements: Rust stable, Node 20+, Tauri CLI, and on Linux the WebKitGTK 4.1
development packages.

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
git clone https://github.com/Aruthtales/Archiv.git
cd Archiv/packaging/arch
makepkg -si
```

Builds from source and installs with pacman (`/usr/bin/archiv`, desktop entry,
icons, polkit policy). Needs `base-devel` and network for Cargo crates.

## Security and privacy

- Remote pages only get the narrow commands listed in their capability file
  (`src-tauri/capabilities/`), from their own HTTPS origin.
- No telemetry, no Archiv-operated server. Logs never contain message text,
  phone numbers, or keys.
- App lock (Argon2id) hides the UI; it does not encrypt data on disk. Use
  full-disk encryption (LUKS/FileVault/BitLocker).
- Updates come only from `Aruthtales/Archiv` releases and verify SHA-256
  against the release checksums. Release signing is on the roadmap.

## Disclaimer

Archiv loads official web clients and never automates messaging. It is still
an unofficial wrapper; WhatsApp and Telegram alone decide about accounts, and
using unofficial clients may carry account risk. Use at your own risk.

## License

MIT — see [LICENSE](LICENSE). Original work copyright (c) 2026 Karem (whatRust).
