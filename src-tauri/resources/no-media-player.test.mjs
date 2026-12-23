// Run with: node --test src-tauri/resources/no-media-player.test.mjs
// Verifies the WebKitGTK MediaSession metadata lock that keeps chat audio out
// of desktop MPRIS media controls.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";

const source = readFileSync(new URL("./no-media-player.js", import.meta.url), "utf8");

function harness({ withApi = true } = {}) {
  class NativeMediaMetadata {
    constructor(init = {}) {
      this.title = init.title ?? "";
      this.artist = init.artist ?? "";
      this.album = init.album ?? "";
      this.artwork = init.artwork ?? [];
    }
  }
  class MediaSession {}
  Object.defineProperty(MediaSession.prototype, "metadata", {
    configurable: true,
    enumerable: true,
    get() { return this._metadata ?? null; },
    set(value) { this._metadata = value; },
  });
  const session = new MediaSession();
  const navigator = withApi ? { mediaSession: session } : {};
  const window = withApi ? { MediaMetadata: NativeMediaMetadata } : {};
  runInNewContext(source, { window, navigator, Object, TypeError });
  return { window, navigator, session, NativeMediaMetadata };
}

test("starts with an empty MediaSession metadata object", () => {
  const { session, NativeMediaMetadata } = harness();
  assert.ok(session.metadata instanceof NativeMediaMetadata);
  assert.equal(session.metadata.title, "");
});

test("strips title, artist, album and artwork set by the page", () => {
  const { window, navigator, session } = harness();
  navigator.mediaSession.metadata = new window.MediaMetadata({
    title: "Voice message",
    artist: "Someone",
    album: "Chat",
    artwork: [{ src: "https://example.test/art.png" }],
  });
  assert.equal(session.metadata.title, "");
  assert.equal(session.metadata.artist, "");
  assert.equal(session.metadata.album, "");
  assert.equal(session.metadata.artwork.length, 0);
});

test("replaces a null metadata assignment with an empty object", () => {
  const { navigator, session, NativeMediaMetadata } = harness();
  navigator.mediaSession.metadata = null;
  assert.ok(session.metadata instanceof NativeMediaMetadata);
  assert.equal(session.metadata.title, "");
});

test("keeps MediaMetadata instanceof and constructor checks working", () => {
  const { window, NativeMediaMetadata } = harness();
  assert.throws(() => window.MediaMetadata(), TypeError);
  const metadata = new window.MediaMetadata({ title: "Ignored" });
  assert.ok(metadata instanceof window.MediaMetadata);
  assert.ok(metadata instanceof NativeMediaMetadata);
  assert.equal(metadata.title, "");
});

test("does nothing when the MediaSession API is missing", () => {
  assert.doesNotThrow(() => harness({ withApi: false }));
});
