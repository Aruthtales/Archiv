(function () {
  "use strict";
  // Only the Telegram Web origin may use this bridge. The Rust side repeats the
  // exact-origin check and the capability file limits the IPC commands.
  if (window.location.origin !== "https://web.telegram.org") return;

  var warned = Object.create(null);
  // A rejected command used to vanish silently; warn once per command and keep
  // the promise chain alive, matching bridge.js.
  function invoke(cmd, args) {
    var t = window.__TAURI__;
    if (t && t.core && typeof t.core.invoke === "function") {
      return t.core.invoke(cmd, args).catch(function () {
        if (warned[cmd]) return;
        warned[cmd] = true;
        try { console.warn("[Archiv] " + cmd + " was refused"); } catch (e) {}
      });
    }
    return Promise.resolve();
  }

  // Native toast with short-window de-duplication: the same alert can surface
  // through both Notification() and a service worker registration.
  var DEDUP_MS = 3500;
  var recent = Object.create(null);
  // Privacy blur (privacy.js) decides what a notification may show while on.
  function privacyMask(title, body) {
    try {
      var p = window.__archivPrivacy;
      if (p && typeof p.mask === "function") {
        var masked = p.mask(title, { body: body });
        return { title: masked.title, body: (masked.options && masked.options.body) || "" };
      }
    } catch (e) {}
    return { title: title, body: body };
  }
  var BODY_ID = {
    "Photo": "Foto",
    "Video": "Video",
    "Document": "Dokumen",
    "Sticker": "Stiker",
    "Voice message": "Pesan suara",
    "Audio": "Audio",
    "GIF": "GIF",
    "Location": "Lokasi",
    "Contact": "Kontak",
    "Poll": "Jajak pendapat"
  };
  function localizeBody(body) {
    return window.__WR_LANG === "id" ? (BODY_ID[body] || body) : body;
  }
  function notify(title, body) {
    var masked = privacyMask(String(title || "Telegram"), String(body || ""));
    title = String(masked.title || "Telegram");
    body = localizeBody(String(masked.body || ""));
    var now = Date.now();
    for (var k in recent) {
      if (now - recent[k] > DEDUP_MS) delete recent[k];
    }
    var key = title + " " + body;
    if (recent[key] && now - recent[key] <= DEDUP_MS) return false;
    recent[key] = now;
    invoke("notify", { title: title, body: body });
    return true;
  }
  window.__archivNotify = notify;

  // 1) window.Notification shim: report granted and forward to Rust, which is
  //    lock-aware and de-duplicates on its side too.
  try {
    function ShimNotification(title, options) {
      options = options || {};
      this.title = String(title || "");
      this.body = String(options.body || "");
      this.onclick = null;
      this.onclose = null;
      this.onerror = null;
      this.onshow = null;
      notify(this.title, this.body);
    }
    ShimNotification.prototype.close = function () {
      if (typeof this.onclose === "function") this.onclose();
    };
    ShimNotification.prototype.addEventListener = function () {};
    ShimNotification.prototype.removeEventListener = function () {};
    ShimNotification.permission = "granted";
    ShimNotification.requestPermission = function (cb) {
      if (typeof cb === "function") cb("granted");
      return Promise.resolve("granted");
    };
    window.Notification = ShimNotification;
  } catch (e) {}

  // 2) Permissions API: keep navigator.permissions.query({name:"notifications"})
  //    consistent with the shim above so the page does not think notifications
  //    are off.
  try {
    var perms = navigator.permissions;
    if (perms && typeof perms.query === "function") {
      var nativeQuery = perms.query.bind(perms);
      perms.query = function (desc) {
        if (desc && desc.name === "notifications") {
          return Promise.resolve({
            name: "notifications",
            state: "granted",
            status: "granted",
            onchange: null,
            addEventListener: function () {},
            removeEventListener: function () {},
            dispatchEvent: function () { return false; },
          });
        }
        return nativeQuery(desc);
      };
    }
  } catch (e) {}

  // 3) Service-worker notification path used when the page is backgrounded.
  try {
    var SWR = window.ServiceWorkerRegistration;
    if (SWR && SWR.prototype && typeof SWR.prototype.showNotification === "function") {
      SWR.prototype.showNotification = function (title, options) {
        options = options || {};
        notify(title, options.body);
        return Promise.resolve();
      };
      if (typeof SWR.prototype.getNotifications === "function") {
        SWR.prototype.getNotifications = function () {
          return Promise.resolve([]);
        };
      }
    }
  } catch (e) {}

  // 4) Unread count: Telegram Web may put the count before or after the name.
  //    Normalize to the "(N) ..." form Rust parses and forward on change.
  function normalizedTitle(raw) {
    var m = /\((\d+)(?:\+)?\)/.exec(String(raw || ""));
    return m ? "(" + m[1] + ") Telegram" : "Telegram";
  }
  window.__archivNormalizedTitle = normalizedTitle;
  // The shell tab shows a loading spinner until the page has rendered its
  // chat list; report once so Rust can mark this account loaded.
  var reportedLoaded = false;
  function reportLoaded() {
    if (reportedLoaded) return;
    if (!document.querySelector(".ChatList") && !document.querySelector("#columns")) return;
    reportedLoaded = true;
    invoke("report_integration", { mounted: false, detector: false, loaded: true, theme: null });
  }
  var lastTitle = "";
  var pageStart = Date.now();
  var SETTLE_MS = 30000;
  function report() {
    var title = normalizedTitle(document.title);
    if (title === lastTitle) return;
    lastTitle = title;
    invoke("set_unread", { title: title, settled: Date.now() - pageStart > SETTLE_MS });
  }
  // Keyboard tab shortcuts (Chrome-like): Ctrl/Cmd+1..9 jumps to a tab,
  // Ctrl/Cmd+Tab cycles accounts. Rust validates the caller and target.
  try {
    window.addEventListener("keydown", function (e) {
      if (e.defaultPrevented || e.altKey || !(e.ctrlKey || e.metaKey)) return;
      var key = String(e.key || "");
      if (/^[1-9]$/.test(key)) {
        e.preventDefault();
        e.stopPropagation();
        invoke("switch_tab", { index: Number(key) - 1 });
      } else if (key === "Tab") {
        e.preventDefault();
        e.stopPropagation();
        invoke("switch_tab", { delta: e.shiftKey ? -1 : 1 });
      }
    }, true);
  } catch (e) {}
  function start() {
    try {
      var opts = { childList: true, characterData: true, subtree: true };
      var el = document.querySelector("title");
      if (el) new MutationObserver(report).observe(el, opts);
      if (document.head) {
        new MutationObserver(report).observe(document.head, opts);
      }
      setInterval(function () { report(); reportLoaded(); }, 1000);
      report();
      reportLoaded();
    } catch (e) {}
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
