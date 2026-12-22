# Contributing to Archiv

Archiv is a personal project, forked from
[whatRust](https://github.com/karem505/whatRust) (MIT). Issues and pull requests
are welcome; keep changes small and focused.

## Reporting a bug

Open an issue at https://github.com/Aruthtales/Archiv/issues with:

- the Archiv version (Settings -> About) and how you installed it (Flatpak,
  AppImage, `.deb`/`.rpm`, `.exe`/`.msi`, `.dmg`, or built from source);
- your OS and desktop (for example Fedora 45 GNOME on Wayland, Windows 11 24H2);
- the steps that show the problem;
- the relevant lines of the log. The log never contains message text or file
  names:
  - Linux (Flatpak): `~/.var/app/io.github.aruthtales.Archiv/data/Archiv/logs/archiv.log`
  - Linux (other installs) and macOS: `~/.local/share/Archiv/logs/archiv.log`
    (or under `$XDG_DATA_HOME` when it is set)
  - Windows: `%LOCALAPPDATA%\Archiv\logs\archiv.log`

Screenshots help, but crop out chats, names, and phone numbers.

## Building

You need Rust (stable), the Tauri CLI, and on Linux the WebKitGTK development
packages.

```bash
# Linux build dependencies (Ubuntu/Debian), the same list CI installs
sudo apt install -y libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libdbus-1-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev \
  libhunspell-dev patchelf

# Fedora (verify package names with pkg-config if a build fails)
sudo dnf install webkit2gtk4.1-devel gtk3-devel librsvg2-devel openssl-devel \
  libappindicator-gtk3-devel hunspell-devel patchelf

cargo install tauri-cli --version "^2.0" --locked
set -gx CARGO_BUILD_JOBS 3   # fish; keeps peak RAM around 4-8 GB
cargo tauri dev              # run in development
cargo tauri build            # build installers for the current OS
```

Windows needs the Visual Studio C++ build tools and the WebView2 runtime
(preinstalled on Windows 11). macOS needs the Xcode command line tools.

Code layout:

- `src-tauri/src/`: the Rust app (windows, accounts, notifications, downloads,
  settings, lock, updater).
- `src-tauri/resources/*.js`: scripts injected into WhatsApp Web (`bridge.js`
  for notifications, unread count, and file drops; `media.js` for WebKitGTK
  media fixes; `integration.js` for in-page controls; `privacy.js` for blur).
- `settings-ui/`: the Settings and lock windows.
- `flatpak/` and `io.github.aruthtales.Archiv.yml`: the Flatpak build (see
  `reference/flatpak.md`).

## Checks every pull request must pass

`.github/workflows/check.yml` runs these on Linux, Windows, and macOS. Run them
locally before you push:

```bash
cd src-tauri
cargo fmt --check
cargo clippy --locked -- -D warnings
cargo test --locked
cd ..
# JavaScript tests (Node 20+, no dependencies)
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
node settings-ui/notes.test.mjs
node --test tests/suppress-web-notification-sounds.test.js
node settings-ui/profiles.test.mjs
node --test src-tauri/resources/telegram-bridge.test.mjs
```

Things that often fail only on the other operating systems:

- `clippy -D warnings` runs on all three systems. Code used only under
  `#[cfg(windows)]` or `#[cfg(target_os = "macos")]` is dead code elsewhere, so
  gate it with the same `cfg`.
- Every user-visible string needs an English entry. Rust strings go through
  `tr("...")` with their pair in `src-tauri/src/i18n.rs`; Settings strings go in
  `settings-ui/i18n.js`. A test fails when one is missing.
- A new Tauri command must be listed in `src-tauri/build.rs`, granted in the
  right file under `src-tauri/capabilities/`, and added to
  `src-tauri/src/ipc_acl_tests.rs`. A remote page must only get what it really
  needs.
- If `Cargo.lock` gains a new crate, regenerate `flatpak/cargo-sources.json`
  (see `reference/flatpak.md`); the Flatpak build is offline and fails on a
  missing crate.

## Pull requests

- Branch from `main`, one fix or feature per pull request.
- Describe what changed, why, and how you tested it, including on which OS. Say
  what you could not test (for example "not tried on macOS").
- New behavior that changes what existing users see (a new setting, a new
  shortcut, anything that alters the page) should start off, or keep today's
  behavior by default.
- Add or extend a test for the logic you change.
- Security-relevant changes must follow `security.md` and list which invariants
  they touch.

## Translations

The interface is in Portuguese (the source strings) and English. To add a
language, open an issue first so the language list and the fallback rules can be
agreed on.

## License

By contributing you agree that your contribution is licensed under the
project's [MIT License](../LICENSE). Archiv keeps the original whatRust
copyright and attribution.
