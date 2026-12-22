# Archiv - Security

Archiv wraps remote web pages in native webviews, so its security boundary has
two sides: the local app (IPC, files, updates, lock) and each remote page
(origin, injected scripts, permissions). Every change must keep the invariants
below. If a change needs to break one, stop and get explicit approval first.

## 1. Assets

- WhatsApp / Telegram session cookies and IndexedDB in webview profiles.
- Chat content, media, contacts, phone numbers, and notification previews.
- App lock password verifier and settings/backup files.
- Update integrity: the binary that users download and run.
- Local files reachable through downloads, links, and the clipboard.

## 2. Trusted base

- Tauri v2 and its plugins, the OS webview (WebKitGTK / WebView2 / WKWebView),
  and the Rust dependency tree in `src-tauri/Cargo.lock`.
- GitHub Releases for `Aruthtales/Archiv` (source of update metadata, checksums,
  and artifacts).
- The official service pages served by WhatsApp/Meta and Telegram.
- The user's OS account and disk encryption. Archiv does not protect data from
  software running as the same user.

## 3. Invariants (must hold in every change)

1. **One origin allowlist per remote service.** A remote capability file lists
   only that service's HTTPS origins and only its bridge's commands.
   `capabilities/main-remote.json` allows `https://web.whatsapp.com/*` for
   `wa-*` webviews; `capabilities/remote-telegram.json` allows
   `https://web.telegram.org/*` for `tg-*` webviews. Never combine both origins
   in one capability. `integration::remote` also checks the label's service
   against the exact page origin.
2. **No `core:default` on remote webviews.** Remote pages get only the specific
   commands their bridge needs. Local windows (settings, lock, shell) keep
   their own capabilities. Do not broaden a remote capability to make a feature
   work; add a narrow command with validation instead.
3. **Every command is declared and tested.** A new Tauri command must be:
   - registered in `src-tauri/build.rs` app manifest,
   - granted in the right file under `src-tauri/capabilities/`,
   - covered in `src-tauri/src/ipc_acl_tests.rs` (remote page cannot call
     settings/account/lock commands; local windows cannot call commands they
     do not need).
4. **Strict CSP on local UI.** `tauri.conf.json` keeps `default-src 'self'` and
   no remote script/style sources for `settings-ui/`. Do not add inline
   scripts or external CDNs.
5. **Origin checks in Rust.** Navigation and popup handling in `window.rs` must
   keep exact-origin checks (scheme + host, no suffix/substring matching) so
   `web.whatsapp.com.evil.example` or `web.telegram.org.evil.example` are
   rejected. Links outside the service open in the system browser.
6. **No telemetry, no Archiv server, no third-party requests.** The app talks
   to the service pages, GitHub for updates, and the OS. Link previews are
   fetched by the service page itself, not by Archiv. Injected scripts must not
   send data anywhere else.
7. **Logs never contain private data.** No message text, contact names, phone
   numbers, QR payloads, cookies, keys, or file names in `archiv.log` or
   diagnostics. Keep the existing redaction tests passing.
8. **Downloads are never executed.** Downloaded programs/installers are only
   revealed in the file manager; opening is for documents/media through the OS.
9. **Lock is UI protection, not encryption.** Argon2id verifier only; never
   store the password. Backup/export must exclude logins, chats, and the lock
   password.
10. **Updates only from `Aruthtales/Archiv`.** `updater.rs` constants
    (`REPO`, `ASSET_PREFIX`, Flatpak install URL) must point at the Archiv
    repository and `main` branch. Updates must keep verifying the downloaded
    file against the release `SHA256SUMS` and reject missing/mismatched entries.
11. **Injected scripts are per service and minimal.** No cross-webview message
    bus, no reading another service's page, no `eval` of remote strings. Each
    adapter is reviewed and tested in isolation.
12. **Dependencies need a reason.** Prefer existing crates and stdlib. Pin git
    dependencies to a rev/tag and document why a fork is used.

## 4. Data at rest

| Data | Protection |
|---|---|
| `settings.json`, `accounts.json` | plaintext; no secrets stored |
| Webview profiles (cookies, IndexedDB, service cache) | plaintext; relies on OS permissions and full-disk encryption |
| Logs | plaintext, redacted by design |
| Lock verifier | salted Argon2id hash, not the password |

README and Settings must keep telling users that the app lock does not encrypt
data on disk and that full-disk encryption (LUKS/FileVault/BitLocker) is
required for at-rest protection.

## 5. Known gaps and risks

- **Updater is checksum-verified, not signed.** `SHA256SUMS` comes from the same
  GitHub release as the artifact. A compromised GitHub release could change
  both. Tracked in the roadmap: add a signing key (for example minisign) and
  embed the public key in the app.
- **Builds are unsigned** on Windows/macOS; SmartScreen/Gatekeeper warnings are
  expected. Signing certificates are out of scope for the personal build.
- **Unofficial wrapper risk.** Archiv loads official web pages and does not
  automate them, but it is not an official client. Users should accept the
  account risk; do not use it on a number that cannot be lost.
- **WebKitGTK limitations on Linux.** No voice/video calls; keep the limitation
  documented instead of adding a heavy Chromium dependency.
- **Telegram adapter is new surface.** Its injected script and notification
  parsing must follow the same privacy rules as the WhatsApp bridge, with its
  own tests.
- **Upstream inheritance.** whatRust's threat model and review history are a
  starting point, not a guarantee. Re-check any upstream security fix before
  merging it into Archiv.

## 6. Verification checklist for security-relevant changes

- [ ] `cargo test --manifest-path src-tauri/Cargo.toml --locked` passes,
      including `ipc_acl_tests.rs`.
- [ ] Node tests for `bridge`, `notifications`, `privacy`, `media`,
      `suppress-web-notification-sounds`, and `telegram-bridge` pass.
- [ ] Capability diff: no remote window gained `core:default`, settings, lock,
      or account-management commands.
- [ ] Origin checks tested for a lookalike domain (for example
      `web.whatsapp.com.evil.example`, `web.telegram.org.evil.example`).
- [ ] No new network destination, telemetry, or logging of message content.
- [ ] Updater constants still point at `Aruthtales/Archiv` and checksum
      verification is unchanged.
- [ ] Docs updated when a user-visible file, network call, or security posture
      changes.

## 7. Reporting a vulnerability

This is a personal project with no security team. Open a minimal issue without
secrets or message content, or contact the owner privately if the report
includes an exploit that could affect other users.
