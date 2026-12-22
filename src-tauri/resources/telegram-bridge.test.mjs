import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const script = fs.readFileSync(new URL("./telegram-bridge.js", import.meta.url), "utf8");

// Minimal page harness: enough DOM/Web API surface for the bridge to install
// its shims, without a real browser.
function harness({ origin = "https://web.telegram.org" } = {}) {
  const calls = [];
  const observers = [];
  class MutationObserver {
    constructor(cb) { this.cb = cb; observers.push(this); }
    observe() {}
    disconnect() {}
  }
  const document = {
    title: "Telegram",
    readyState: "complete",
    head: {},
    addEventListener() {},
    querySelector(sel) { return sel === "title" ? {} : null; },
  };
  const listeners = {};
  const window = {
    location: { origin },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    __TAURI__: {
      core: {
        invoke(cmd, args) { calls.push({ cmd, args }); return Promise.resolve(); },
      },
    },
    ServiceWorkerRegistration: undefined,
  };
  const navigator = {};
  const ctx = {
    window, document, navigator,
    MutationObserver,
    setInterval() { return 0; },
    setTimeout,
    console,
    Date,
    Promise,
    String,
    Object,
  };
  vm.runInNewContext(script, ctx);
  return { window, document, navigator, calls, observers, listeners };
}

test("does nothing outside web.telegram.org", () => {
  const h = harness({ origin: "https://evil.example" });
  assert.equal(h.window.Notification, undefined);
  assert.equal(h.calls.length, 0);
});

test("Notification forwards title and body to Rust and de-duplicates", () => {
  const h = harness();
  assert.equal(h.window.Notification.permission, "granted");
  new h.window.Notification("Ann", { body: "hi" });
  new h.window.Notification("Ann", { body: "hi" });
  const notifies = h.calls.filter((c) => c.cmd === "notify");
  assert.equal(notifies.length, 1);
  assert.equal(notifies[0].args.title, "Ann");
  assert.equal(notifies[0].args.body, "hi");
});

test("requestPermission resolves granted", async () => {
  const h = harness();
  assert.equal(await h.window.Notification.requestPermission(), "granted");
});

test("title normalization handles leading and trailing counts", () => {
  const h = harness();
  assert.equal(h.window.__archivNormalizedTitle("(4) Telegram"), "(4) Telegram");
  assert.equal(h.window.__archivNormalizedTitle("Telegram (12)"), "(12) Telegram");
  assert.equal(h.window.__archivNormalizedTitle("Telegram"), "Telegram");
});

test("notification goes through privacy mask when blur is on", () => {
  const h = harness();
  h.window.__archivPrivacy = { mask: () => ({ title: "Telegram", options: { body: "New message" } }) };
  new h.window.Notification("Alice", { body: "secret" });
  const n = h.calls.filter((c) => c.cmd === "notify").at(-1);
  assert.equal(n.args.title, "Telegram");
  assert.equal(n.args.body, "New message");
});
test("media notification labels are localized for Indonesian", () => {
  const h = harness();
  h.window.__WR_LANG = "id";
  new h.window.Notification("nexora", { body: "Photo" });
  const n = h.calls.filter((c) => c.cmd === "notify").at(-1);
  assert.equal(n.args.body, "Foto");
});
test("keyboard shortcuts switch tabs", () => {
  const h = harness();
  let prevented = 0;
  const ev = (key, extra = {}) => ({ key, ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, defaultPrevented: false, preventDefault() { prevented++; }, stopPropagation() {}, ...extra });
  for (const fn of h.listeners.keydown || []) fn(ev("2"));
  for (const fn of h.listeners.keydown || []) fn(ev("Tab"));
  for (const fn of h.listeners.keydown || []) fn(ev("Tab", { shiftKey: true }));
  const tabs = h.calls.filter((c) => c.cmd === "switch_tab");
  assert.equal(JSON.stringify(tabs.map((c) => c.args)), JSON.stringify([{ index: 1 }, { delta: 1 }, { delta: -1 }]));
  assert.equal(prevented, 3);
});
test("unread title change reaches set_unread", () => {
  const h = harness();
  h.document.title = "Telegram (3)";
  for (const o of h.observers) o.cb();
  const unread = h.calls.filter((c) => c.cmd === "set_unread");
  assert.equal(unread.at(-1).args.title, "(3) Telegram");
  assert.equal(unread.length, 2, "initial empty title then the new count");
});
