# Claude Guide

Read [agent.md](agent.md) first. It contains the build commands, code map,
conventions, and security rules for this repository. Also read
[security.md](security.md) before touching IPC, capabilities, origins, updater,
lock, downloads, or logging.

Reminders specific to Claude Code:

- Docs live in `docs/`; only `README.md`, `AGENTS.md`, and `CLAUDE.md` stay at
  the repository root.
- Do not edit `docs/release-notes/` or `docs/superpowers/` for current work;
  they are inherited whatRust history.
- Current milestone: M1 baseline verify, then M2 Telegram proof of concept (see
  [roadmap.md](roadmap.md)). Do not jump to a merged chat list or extra
  services.
- Keep WhatsApp behavior unchanged while generalizing `account` to
  `service + account`.
- Before reporting done: run the relevant Rust checks and Node tests from
  [agent.md](agent.md), and state what you did not test.
