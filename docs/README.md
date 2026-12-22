# Archiv documentation

Archiv is a native desktop client for WhatsApp Web and Telegram Web, built with
Rust and Tauri v2. It wraps the official web clients in the operating system's
webview instead of reimplementing any chat protocol.

Start here:

| Document | What it covers |
|---|---|
| [PRD](prd.md) | Product scope, users, requirements, non-goals, milestones, risks |
| [Architecture](architecture.md) | Code layout, process and webview model, data flow, storage, planned service abstraction |
| [Security](security.md) | Threat model, invariants every change must keep, known gaps, verification checklist |
| [Roadmap](roadmap.md) | Milestones from the rebrand to Telegram support and packaging |
| [Agent guide](agent.md) | Build commands, conventions, scope rules, and security rules for coding agents |
| [Claude guide](claude.md) | Entry point for Claude Code (imports the agent guide) |
| [Contributing](contributing.md) | Issues, pull requests, local checks, translations |
| [Flatpak packaging](reference/flatpak.md) | Building and validating the Flatpak bundle |
| [Windows installer](reference/windows-installer.md) | NSIS template provenance and local changes |
| [Notification sounds](reference/notification-sounds.md) | How WhatsApp page sounds are suppressed |
| [Windows usability notes](guides/windows-usability.md) | Multi-webview and notification notes (Indonesian/Portuguese, inherited) |

Inherited from the upstream fork and kept for history:

- [Release notes](release-notes/) - whatRust releases up to v0.7.1. They mention the old name and repository; Archiv releases start at v0.8.0.
- [Design plans and specs](superpowers/) - whatRust planning documents from May-June 2026. Historical reference only; where they conflict with this folder, these documents win.

Rules for this folder:

- Every top-level document has one purpose. If a document grows two concerns, split it and link both from this index.
- New documents go in `docs/` (or `docs/reference/`, `docs/guides/`), named in lowercase kebab-case.
- Only `README.md`, `AGENTS.md`, and `CLAUDE.md` stay at the repository root as pointers for GitHub and coding agents.
