// Run with: node --test src-tauri/resources/privacy.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';

const source = readFileSync(new URL('./privacy.js', import.meta.url), 'utf8');

// Minimal DOM: enough for privacy.js to build its style and panel.
function node(tag) {
  return {
    tag, children: [], attrs: {}, hidden: false, textContent: '', style: {},
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'hidden') this.hidden = true; },
    removeAttribute(k) { delete this.attrs[k]; },
    getAttribute(k) { return this.attrs[k]; },
    appendChild(c) { this.children.push(c); return c; },
    append(...c) { this.children.push(...c); },
    addEventListener() {},
    attachShadow() { return node('#shadow'); },
  };
}

function harness({ stored = null, documentElement = true, origin = 'https://web.whatsapp.com' } = {}) {
  const listeners = {}, docListeners = {};
  const store = new Map(stored ? [['archiv.privacy.v2', JSON.stringify(stored)]] : []);
  const html = node('html');
  const document = {
    documentElement: documentElement ? html : null,
    body: null, head: node('head'),
    createElement: node,
    addEventListener(ev, fn) { docListeners[ev] = fn; },
  };
  const window = { addEventListener(ev, fn) { listeners[ev] = fn; }, __WR_LANG: 'en', location: { origin } };
  runInNewContext(source, {
    window, document,
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, v) },
    setTimeout: () => 0, clearTimeout() {}, console,
  });
  return { window, document, html, listeners, docListeners, store };
}

test('telegram origin gets the blur and masks with Telegram name', () => {
  const { window } = harness({ origin: 'https://web.telegram.org' });
  window.__archivPrivacy.toggle();
  const r = window.__archivPrivacy.mask('Alice', { body: 'hi', icon: 'x' });
  assert.equal(r.title, 'Telegram');
  assert.equal(r.options.body, 'New message');
  assert.equal(r.options.icon, undefined);
});
test('indonesian language translates notification mask', () => {
  const { window } = harness({ origin: 'https://web.whatsapp.com' });
  window.__WR_LANG = 'id';
  window.__archivPrivacy.toggle();
  const r = window.__archivPrivacy.mask('Alice', { body: 'hi' });
  assert.equal(r.options.body, 'Pesan baru');
});
test('other origins get no blur', () => {
  const { window } = harness({ origin: 'https://evil.example' });
  assert.equal(window.__archivPrivacy, undefined);
});
test('search results are blurred for both services', () => {
  const tg = harness({ origin: 'https://web.telegram.org' });
  tg.window.__archivPrivacy.toggle();
  const tgStyle = tg.document.head.children.find((c) => c.id === '__archiv_privacy_style');
  assert.ok(tgStyle.textContent.includes('.SearchResults .last-message'));
  const wa = harness();
  wa.window.__archivPrivacy.toggle();
  const waStyle = wa.document.head.children.find((c) => c.id === '__archiv_privacy_style');
  assert.ok(waStyle.textContent.includes("#side [role='listitem']"));
});
test('all list groups on use one container blur instead of per-row filters', () => {
  const wa = harness({ stored: { on: true, g: { preview: { on: true }, media: { on: true }, avatars: { on: true }, names: { on: true } } } });
  wa.window.__archivPrivacy.toggle();
  const style = wa.document.head.children.find((c) => c.id === '__archiv_privacy_style');
  assert.ok(style.textContent.includes("#pane-side{filter:blur("));
  assert.ok(!style.textContent.includes("#pane-side [data-testid='cell-frame-secondary']"));
  const tg = harness({ origin: 'https://web.telegram.org', stored: { on: true, g: { preview: { on: true }, media: { on: true }, avatars: { on: true }, names: { on: true } } } });
  tg.window.__archivPrivacy.toggle();
  const tgStyle = tg.document.head.children.find((c) => c.id === '__archiv_privacy_style');
  assert.ok(tgStyle.textContent.includes(".ChatList{filter:blur("));
});
test('mask leaves notifications alone while the blur is off', () => {
  const { window } = harness();
  const r = window.__archivPrivacy.mask('Alice', { body: 'hi', icon: 'x' });
  assert.equal(JSON.stringify(r), JSON.stringify({ title: 'Alice', options: { body: 'hi', icon: 'x' } }));
});

test('mask hides sender, text and photo while the blur is on', () => {
  const { window } = harness();
  window.__archivPrivacy.toggle();
  const r = window.__archivPrivacy.mask('Alice', { body: 'hi', icon: 'x', tag: 't' });
  assert.equal(r.title, 'WhatsApp');
  assert.equal(r.options.body, 'New message');
  assert.equal(r.options.icon, undefined);
  assert.equal(r.options.tag, 't');
});

test('init still runs when the script starts before <html> exists (WebView2)', () => {
  const { docListeners, document, html } = harness({ documentElement: false, stored: { on: true } });
  assert.equal(typeof docListeners.DOMContentLoaded, 'function');
  document.documentElement = html; document.body = node('body');
  assert.doesNotThrow(() => docListeners.DOMContentLoaded());
});
