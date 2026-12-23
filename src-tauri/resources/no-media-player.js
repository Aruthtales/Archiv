// Linux only (WebKitGTK): keep chat audio out of the desktop's media controls.
//
// WebKitGTK registers an MPRIS media player for a page that plays audio longer
// than ~1 s. The player takes its title from MediaSession metadata, falling
// back to document.title ("WhatsApp"/"Telegram"), so notification sounds and
// voice messages in a background account leave a stuck "Playing" entry in the
// desktop media widget (Noctalia, GNOME, etc.).
//
// MediaSessionGLib::ensureMprisSessionRegistered() refuses to register when
// the now-playing title is empty. Lock MediaSession metadata to an empty
// title so the player is never created; in-page audio playback is unaffected.
(function () {
  "use strict";
  try {
    if (typeof window.MediaMetadata !== "function" || typeof navigator === "undefined" || !navigator.mediaSession) return;
    var NativeMetadata = window.MediaMetadata;
    var emptyMetadata = function () { return new NativeMetadata({ title: "", artist: "", album: "", artwork: [] }); };
    var MediaMetadataShim = function MediaMetadata() {
      if (!new.target) throw new TypeError("Constructor MediaMetadata requires 'new'");
      return emptyMetadata();
    };
    MediaMetadataShim.prototype = NativeMetadata.prototype;
    Object.setPrototypeOf(MediaMetadataShim, NativeMetadata);
    window.MediaMetadata = MediaMetadataShim;

    var session = navigator.mediaSession;
    var proto = Object.getPrototypeOf(session);
    var owner = null;
    var descriptor = null;
    while (proto && !descriptor) {
      descriptor = Object.getOwnPropertyDescriptor(proto, "metadata");
      if (descriptor) owner = proto;
      proto = Object.getPrototypeOf(proto);
    }
    if (descriptor && descriptor.set && descriptor.configurable) {
      Object.defineProperty(owner, "metadata", {
        configurable: true,
        enumerable: descriptor.enumerable,
        get: function () { return descriptor.get.call(this); },
        set: function () { descriptor.set.call(this, emptyMetadata()); },
      });
    }
    session.metadata = emptyMetadata();
  } catch (e) {}
})();
