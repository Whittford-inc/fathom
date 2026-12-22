/*!
 * FathomSettings - Timer length, Accessibility (Reduced Motion, High Contrast, Larger Text),
 * Mobile Haptics, Separate Music & SFX Volumes, Save Code Export/Import,
 * Practice Dive launcher, and Opt-in Daily Reminder + .ics Calendar Export.
 */
(function (root) {
  "use strict";

  var KEY = "fathom_settings_v1";
  var SAVE_PREFIX = "FATHOM1:";
  var SAVE_KEYS = [
    "fathom_upgrades_v1",
    "fathom_stats_v1",
    "fathom_achievements_v1",
    "fathom_settings_v1",
    "fathom_onboarded_v1"
  ];
  var TIMER_OPTIONS = [
    { sec: 15, label: "15s" },
    { sec: 25, label: "25s (Default)" },
    { sec: 40, label: "40s" },
    { sec: 60, label: "60s" },
    { sec: 90, label: "Relaxed (90s)" }
  ];

  function defaultSettings() {
    return {
      timerSec: 25,
      reducedMotion: false,
      highContrast: false,
      largeText: false,
      haptics: true,
      bossRounds: true,
      sfxVolume: 50,
      musicVolume: 55,
      reminderEnabled: false,
      reminderTime: "09:00",
      lastReminderDate: ""
    };
  }

  function clamp(v, lo, hi, fallback) {
    var n = Number(v);
    if (!isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
  }

  function loadSettings() {
    var d = defaultSettings();
    try {
      var raw = root.localStorage && root.localStorage.getItem(KEY);
      if (!raw) return d;
      var p = JSON.parse(raw);
      if (!p || typeof p !== "object") return d;
      var validSecs = [15, 25, 40, 60, 90];
      if (validSecs.indexOf(Number(p.timerSec)) !== -1) d.timerSec = Number(p.timerSec);
      d.reducedMotion = !!p.reducedMotion;
      d.highContrast = !!p.highContrast;
      d.largeText = !!p.largeText;
      d.haptics = p.haptics === undefined ? true : !!p.haptics;
      d.bossRounds = p.bossRounds === undefined ? true : !!p.bossRounds;
      d.sfxVolume = Math.round(clamp(p.sfxVolume, 0, 100, 50));
      d.musicVolume = Math.round(clamp(p.musicVolume, 0, 100, 55));
      d.reminderEnabled = !!p.reminderEnabled;
      if (typeof p.reminderTime === "string" && /^\d{2}:\d{2}$/.test(p.reminderTime)) {
        d.reminderTime = p.reminderTime;
      }
      if (typeof p.lastReminderDate === "string") d.lastReminderDate = p.lastReminderDate;
    } catch (e) {}
    return d;
  }

  var state = loadSettings();
  var reminderInterval = 0;

  function saveSettings() {
    try {
      if (root.localStorage) root.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function applySettings() {
    try {
      var b = root.document && root.document.body;
      if (b && b.classList) {
        b.classList.toggle("reduced-motion", !!state.reducedMotion);
        b.classList.toggle("high-contrast", !!state.highContrast);
        b.classList.toggle("large-text", !!state.largeText);
      }
    } catch (e) {}
    try {
      if (root.FathomSound && typeof root.FathomSound.setVolume === "function") {
        root.FathomSound.setVolume(state.sfxVolume / 100);
      }
    } catch (e) {}
    try {
      if (root.FathomChristmasAudio && typeof root.FathomChristmasAudio.setVolume === "function") {
        root.FathomChristmasAudio.setVolume(state.musicVolume / 100);
      }
    } catch (e) {}
    try {
      if (root.FathomSummerAudio && typeof root.FathomSummerAudio.setVolume === "function") {
        root.FathomSummerAudio.setVolume(state.musicVolume / 100);
      }
    } catch (e) {}
    try {
      if (root.FathomJurassicAudio && typeof root.FathomJurassicAudio.setVolume === "function") {
        root.FathomJurassicAudio.setVolume(state.musicVolume / 100);
      }
    } catch (e) {}
    updateHomeTagline();
    scheduleReminderLoop();
  }

  function updateHomeTagline() {
    try {
      var tag = root.document && root.document.querySelector(".title .tag");
      if (tag) {
        tag.textContent = "7 prompts · " + state.timerSec + " seconds · the rarer your answer, the deeper you sink";
      }
    } catch (e) {}
  }

  function vibrate(pattern) {
    if (!state.haptics) return false;
    try {
      if (root.navigator && typeof root.navigator.vibrate === "function") {
        return root.navigator.vibrate(pattern || 18);
      }
    } catch (e) {}
    return false;
  }

  /* ---------- Save Code Export / Import (FATHOM1:...) ---------- */
  function utf8ToBase64(str) {
    if (typeof TextEncoder !== "undefined") {
      var bytes = new TextEncoder().encode(str);
      var bin = "";
      for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin);
    }
    return btoa(unescape(encodeURIComponent(str)));
  }

  function base64ToUtf8(b64) {
    var bin = atob(b64);
    if (typeof TextDecoder !== "undefined") {
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder("utf-8").decode(bytes);
    }
    return decodeURIComponent(escape(bin));
  }

  function exportSaveCode() {
    var payload = { v: 1, keys: {} };
    try {
      var ls = root.localStorage;
      if (ls) {
        SAVE_KEYS.forEach(function (k) {
          var val = ls.getItem(k);
          if (val !== null) payload.keys[k] = val;
        });
      }
    } catch (e) {}
    return SAVE_PREFIX + utf8ToBase64(JSON.stringify(payload));
  }

  function importSaveCode(rawCode) {
    try {
      var trimmed = String(rawCode || "").trim();
      if (!trimmed || trimmed.indexOf(SAVE_PREFIX) !== 0) {
        return { ok: false, error: "Invalid save code format. Codes must start with FATHOM1:." };
      }
      var b64 = trimmed.slice(SAVE_PREFIX.length).replace(/\s+/g, "");
      if (!b64) return { ok: false, error: "Save code is empty." };
      var jsonStr = base64ToUtf8(b64);
      var parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== "object" || parsed.v !== 1 || !parsed.keys || typeof parsed.keys !== "object") {
        return { ok: false, error: "Save code data is corrupted or unsupported." };
      }
      var restored = [];
      var ls = root.localStorage;
      if (!ls) return { ok: false, error: "Local storage is unavailable in this browser." };

      SAVE_KEYS.forEach(function (k) {
        if (Object.prototype.hasOwnProperty.call(parsed.keys, k) && typeof parsed.keys[k] === "string") {
          // Validate JSON keys before writing so corrupt data cannot break storage
          if (k !== "fathom_onboarded_v1") {
            JSON.parse(parsed.keys[k]);
          }
          ls.setItem(k, parsed.keys[k]);
          restored.push(k);
        }
      });

      if (!restored.length) {
        return { ok: false, error: "No valid Fathom progress records found in that code." };
      }

      // Reload all modules immediately
      state = loadSettings();
      applySettings();
      if (root.FathomUpgrades && typeof root.FathomUpgrades.reloadFromStorage === "function") {
        root.FathomUpgrades.reloadFromStorage();
      }
      if (root.FathomStats && typeof root.FathomStats.reloadFromStorage === "function") {
        root.FathomStats.reloadFromStorage();
      }
      renderModal();
      return { ok: true, restoredKeys: restored };
    } catch (e) {
      return { ok: false, error: "Could not read that save code. Please double-check you copied the entire string." };
    }
  }

  /* ---------- Opt-in Daily Reminder + .ics Calendar File ---------- */
  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function localDateStr(d) {
    var dt = d || new Date();
    return dt.getFullYear() + "-" + pad2(dt.getMonth() + 1) + "-" + pad2(dt.getDate());
  }

  function generateReminderIcs(timeStr) {
    var t = (typeof timeStr === "string" && /^\d{2}:\d{2}$/.test(timeStr)) ? timeStr : state.reminderTime || "09:00";
    var parts = t.split(":");
    var hh = parts[0], mm = parts[1];
    var now = new Date();
    var y = now.getFullYear(), m = pad2(now.getMonth() + 1), d = pad2(now.getDate());
    var dtStart = y + m + d + "T" + hh + mm + "00";
    var endMin = (Number(hh) * 60 + Number(mm) + 15) % (24 * 60);
    var eh = pad2(Math.floor(endMin / 60)), em = pad2(endMin % 60);
    var dtEnd = y + m + d + "T" + eh + em + "00";
    var dtStamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");

    return [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Fathom//Daily Dive Reminder//EN",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      "UID:fathom-daily-dive-reminder@whittford-inc",
      "DTSTAMP:" + dtStamp,
      "DTSTART:" + dtStart,
      "DTEND:" + dtEnd,
      "RRULE:FREQ=DAILY",
      "SUMMARY:Fathom Daily Dive",
      "DESCRIPTION:Time for today's 7-prompt Fathom Daily Dive! Keep your streak alive at https://whittford-inc.github.io/fathom/",
      "URL:https://whittford-inc.github.io/fathom/",
      "BEGIN:VALARM",
      "TRIGGER:PT0M",
      "ACTION:DISPLAY",
      "DESCRIPTION:Fathom Daily Dive Reminder",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
      ""
    ].join("\r\n");
  }

  function downloadReminderIcs() {
    var ics = generateReminderIcs(state.reminderTime);
    var blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = root.document.createElement("a");
    a.href = url;
    a.download = "fathom-daily-reminder.ics";
    root.document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 2500);
    return ics;
  }

  function checkDailyReminderNow() {
    if (!state.reminderEnabled) return;
    var today = localDateStr();
    if (state.lastReminderDate === today) return;
    // Skip if already completed today's daily dive
    try {
      var st = root.FathomStats && root.FathomStats.loadState ? root.FathomStats.loadState() : null;
      if (st && st.lastDailyDate === today) return;
    } catch (e) {}
    var now = new Date();
    var parts = (state.reminderTime || "09:00").split(":");
    var targetMins = Number(parts[0]) * 60 + Number(parts[1]);
    var curMins = now.getHours() * 60 + now.getMinutes();
    if (curMins < targetMins) return;

    state.lastReminderDate = today;
    saveSettings();
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification("Fathom Daily Dive", {
          body: "Your 7-prompt Daily Dive is ready. Dive in to keep your streak alive!",
          icon: "./icon-192.png"
        });
      } else if (root.FathomUpgrades && root.FathomUpgrades.showToast) {
        root.FathomUpgrades.showToast("Daily Dive Reminder", "Today's 7-prompt Daily Dive is ready!", "#4fd8ff");
      }
    } catch (e) {}
  }

  function scheduleReminderLoop() {
    if (reminderInterval) { clearInterval(reminderInterval); reminderInterval = 0; }
    if (!state.reminderEnabled) return;
    checkDailyReminderNow();
    reminderInterval = setInterval(checkDailyReminderNow, 60000);
  }

  /* ---------- Modal UI ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function injectStyles() {
    if (!root.document || root.document.getElementById("fathomSettingsCss")) return;
    var st = root.document.createElement("style");
    st.id = "fathomSettingsCss";
    st.textContent = [
      "#settingsModal{position:fixed;inset:0;z-index:86;background:rgba(2,7,20,.86);display:flex;align-items:center;justify-content:center;padding:12px}",
      "#settingsModal[hidden]{display:none!important}",
      ".set-card{width:min(560px,100%);max-height:90vh;overflow-y:auto;background:#07142e;border:2px solid var(--rim);padding:16px;display:flex;flex-direction:column;gap:14px;box-shadow:0 18px 50px rgba(0,0,0,.65)}",
      ".set-head{display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid #23417a;padding-bottom:10px}",
      ".set-head h2{font:700 18px var(--pixel);letter-spacing:.08em;color:#fff;margin:0}",
      ".set-sec{background:rgba(4,11,31,.88);border:1px solid #23417a;padding:12px;display:flex;flex-direction:column;gap:10px}",
      ".set-sec-title{font:700 11px var(--pixel);letter-spacing:.16em;text-transform:uppercase;color:var(--rim)}",
      ".set-timer-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}",
      ".set-timer-grid button{padding:8px 6px;font-size:11px;border-color:#2b4a80;color:var(--ink)}",
      ".set-timer-grid button.on{border-color:var(--gold);color:var(--gold);background:#123a6e}",
      ".set-row{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:13px;color:var(--ink)}",
      ".set-row small{display:block;font-size:11px;color:var(--dim);margin-top:2px}",
      ".set-toggle{min-width:74px;padding:7px 10px;font-size:11px;border-color:#2b4a80;color:var(--dim)}",
      ".set-toggle.on{border-color:#34f59a;color:#34f59a;background:rgba(16,64,46,.65)}",
      ".set-slider-row{display:flex;flex-direction:column;gap:4px}",
      ".set-slider-head{display:flex;justify-content:space-between;font-size:12px;color:var(--ink)}",
      ".set-slider-row input[type=range]{width:100%;accent-color:#4fd8ff;cursor:pointer}",
      ".set-time-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
      ".set-time-row input[type=time]{font:500 14px var(--mono);color:var(--ink);background:#040b1f;border:2px solid var(--rim);padding:6px 8px}",
      ".set-code-box{width:100%;min-height:64px;font:500 11px var(--mono);color:#d6f5ff;background:#040b1f;border:1px solid #2b4a80;padding:8px;resize:vertical}",
      ".set-btn-row{display:flex;gap:8px;flex-wrap:wrap}",
      ".set-btn-row button{flex:1;min-width:130px;padding:9px 10px;font-size:11px}",
      ".set-msg{font-size:12px;min-height:1.2em}",
      ".set-msg.ok{color:#34f59a}",
      ".set-msg.err{color:var(--pink)}"
    ].join("\n");
    root.document.head.appendChild(st);
  }

  function ensureModal() {
    injectStyles();
    var m = root.document.getElementById("settingsModal");
    if (!m) {
      m = root.document.createElement("div");
      m.id = "settingsModal";
      m.hidden = true;
      m.setAttribute("role", "dialog");
      m.setAttribute("aria-modal", "true");
      m.setAttribute("aria-labelledby", "settingsModalTitle");
      m.innerHTML = [
        '<div class="set-card">',
        '  <div class="set-head">',
        '    <h2 id="settingsModalTitle">Settings &amp; Backup</h2>',
        '    <button type="button" id="settingsCloseBtn" style="padding:6px 10px;font-size:11px">Close</button>',
        '  </div>',
        '  <div id="settingsModalBody"></div>',
        '</div>'
      ].join("");
      root.document.body.appendChild(m);
      m.addEventListener("click", function (ev) { if (ev.target === m) closeModal(); });
      root.document.getElementById("settingsCloseBtn").onclick = closeModal;
      root.document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape" && !m.hidden) closeModal();
      });
    }
    return m;
  }

  function renderModal() {
    var m = ensureModal();
    var body = m.querySelector("#settingsModalBody");
    if (!body) return;

    var timerBtns = TIMER_OPTIONS.map(function (opt) {
      var on = state.timerSec === opt.sec;
      return '<button type="button" class="' + (on ? "on" : "") + '" data-timer="' + opt.sec + '">' + esc(opt.label) + '</button>';
    }).join("");

    var notifStatus = "";
    if (typeof Notification !== "undefined") {
      if (Notification.permission === "granted") notifStatus = "Browser notifications allowed.";
      else if (Notification.permission === "denied") notifStatus = "Browser notifications blocked. Use the .ics calendar download below.";
      else notifStatus = "Opt in to get a daily reminder while open, or download the .ics file for iPhone/Android calendars.";
    } else {
      notifStatus = "Use the .ics calendar file below for a reliable daily reminder on any phone or computer.";
    }

    body.innerHTML = [
      '<div class="set-sec">',
      '  <div class="set-sec-title">Round Timer Length</div>',
      '  <div style="font-size:12px;color:var(--dim)">Applies to solo dives (10-Second Blitz always stays 10s).</div>',
      '  <div class="set-timer-grid">' + timerBtns + '</div>',
      '</div>',

      '<div class="set-sec" style="margin-top:10px">',
      '  <div class="set-sec-title">Accessibility &amp; Haptics</div>',
      '  <div class="set-row"><div>Reduced Motion<small>Stops screen shake and slows ambient sea motion.</small></div><button type="button" id="setToggleMotion" class="set-toggle ' + (state.reducedMotion ? "on" : "") + '">' + (state.reducedMotion ? "ON" : "OFF") + '</button></div>',
      '  <div class="set-row"><div>High Contrast<small>Crisper borders and higher text contrast.</small></div><button type="button" id="setToggleContrast" class="set-toggle ' + (state.highContrast ? "on" : "") + '">' + (state.highContrast ? "ON" : "OFF") + '</button></div>',
      '  <div class="set-row"><div>Larger Text<small>Increases prompt, button, and input text size.</small></div><button type="button" id="setToggleLargeText" class="set-toggle ' + (state.largeText ? "on" : "") + '">' + (state.largeText ? "ON" : "OFF") + '</button></div>',
      '  <div class="set-row"><div>Mobile Haptics<small>Light vibration feedback on hits, misses, and power-ups.</small></div><button type="button" id="setToggleHaptics" class="set-toggle ' + (state.haptics ? "on" : "") + '">' + (state.haptics ? "ON" : "OFF") + '</button></div>',
      '  <div class="set-row"><div>Endless Boss Rounds<small>2x depth and faster clock every 10th Endless round.</small></div><button type="button" id="setToggleBossRounds" class="set-toggle ' + (state.bossRounds !== false ? "on" : "") + '">' + (state.bossRounds !== false ? "ON" : "OFF") + '</button></div>',
      '</div>',

      '<div class="set-sec" style="margin-top:10px">',
      '  <div class="set-sec-title">Audio Volumes</div>',
      '  <div class="set-slider-row"><div class="set-slider-head"><span>Sound Effects (SFX)</span><span id="setSfxVal" class="num">' + state.sfxVolume + '%</span></div><input type="range" id="setSfxSlider" min="0" max="100" value="' + state.sfxVolume + '"></div>',
      '  <div class="set-slider-row"><div class="set-slider-head"><span>Music Volume (Themed Dives)</span><span id="setMusicVal" class="num">' + state.musicVolume + '%</span></div><input type="range" id="setMusicSlider" min="0" max="100" value="' + state.musicVolume + '"></div>',
      '</div>',

      '<div class="set-sec" style="margin-top:10px">',
      '  <div class="set-sec-title">Local AI (Ollama)</div>',
      '  <div class="set-row"><div>Use your own AI model<small>Generate packs and judge unlisted answers with Ollama on this computer.</small></div><button type="button" id="setOllamaBtn" style="padding:8px 12px;font-size:11px">' + (root.FathomOllama && root.FathomOllama.getState().judge ? "On" : "Turn on") + '</button></div>',
      '</div>',

      '<div class="set-sec" style="margin-top:10px">',
      '  <div class="set-sec-title">Practice Dive</div>',
      '  <div class="set-row"><div>30-Second Practice Dive<small>Unscored warm-up with 3 sample prompts.</small></div><button type="button" id="setPracticeBtn" style="padding:8px 12px;font-size:11px;border-color:var(--gold);color:var(--gold)">Play Practice</button></div>',
      '</div>',

      '<div class="set-sec" style="margin-top:10px">',
      '  <div class="set-sec-title">Opt-in Daily Reminder</div>',
      '  <div class="set-row"><div>Daily Dive Reminder<small>' + esc(notifStatus) + '</small></div><button type="button" id="setToggleReminder" class="set-toggle ' + (state.reminderEnabled ? "on" : "") + '">' + (state.reminderEnabled ? "ON" : "OFF") + '</button></div>',
      '  <div class="set-time-row"><label for="setReminderTime" style="font-size:12px;color:var(--dim)">Preferred time:</label><input type="time" id="setReminderTime" value="' + esc(state.reminderTime) + '"><button type="button" id="setDownloadIcsBtn" style="padding:8px 10px;font-size:11px;border-color:var(--rim)">Add Daily Calendar Reminder (.ics)</button></div>',
      '</div>',

      '<div class="set-sec" id="settingsBackupSec" style="margin-top:10px">',
      '  <div class="set-sec-title">Transfer / Backup Progress</div>',
      '  <div style="font-size:12px;color:var(--dim)">Export a save code to move your streak, sub skins, Field Guide, achievements, and settings to another device.</div>',
      '  <div class="set-btn-row"><button type="button" id="setExportBtn">Generate Export Code</button><button type="button" id="setCopyCodeBtn">Copy Code</button></div>',
      '  <textarea id="setExportArea" class="set-code-box" readonly placeholder="Tap Generate Export Code to create your backup string..."></textarea>',
      '  <div style="font-size:12px;color:var(--dim);margin-top:4px">Paste a save code below to restore your progress:</div>',
      '  <textarea id="setImportArea" class="set-code-box" placeholder="Paste FATHOM1:... save code here"></textarea>',
      '  <div class="set-btn-row"><button type="button" id="setImportBtn" style="border-color:var(--gold);color:var(--gold)">Restore Progress</button></div>',
      '  <div id="setBackupMsg" class="set-msg" role="status"></div>',
      '</div>'
    ].join("");

    // Wire timer buttons
    body.querySelectorAll("button[data-timer]").forEach(function (btn) {
      btn.onclick = function () {
        state.timerSec = Number(btn.getAttribute("data-timer")) || 25;
        saveSettings();
        applySettings();
        renderModal();
        try { if (root.FathomSound && root.FathomSound.tap) root.FathomSound.tap(); } catch (e) {}
      };
    });

    // Wire toggles
    var wireToggle = function (id, prop) {
      var el = body.querySelector("#" + id);
      if (!el) return;
      el.onclick = function () {
        state[prop] = !state[prop];
        saveSettings();
        applySettings();
        renderModal();
        try { if (root.FathomSound && root.FathomSound.tap) root.FathomSound.tap(); } catch (e) {}
      };
    };
    wireToggle("setToggleMotion", "reducedMotion");
    wireToggle("setToggleContrast", "highContrast");
    wireToggle("setToggleLargeText", "largeText");
    wireToggle("setToggleHaptics", "haptics");
    wireToggle("setToggleBossRounds", "bossRounds");

    var olBtn = body.querySelector("#setOllamaBtn");
    if (olBtn) olBtn.onclick = function () { if (root.FathomOllama) root.FathomOllama.openSetup(renderModal); };

    // Wire volume sliders
    var sfxSlider = body.querySelector("#setSfxSlider");
    var sfxVal = body.querySelector("#setSfxVal");
    if (sfxSlider) {
      sfxSlider.oninput = function () {
        state.sfxVolume = Math.round(clamp(sfxSlider.value, 0, 100, 50));
        if (sfxVal) sfxVal.textContent = state.sfxVolume + "%";
        saveSettings();
        applySettings();
      };
    }
    var musicSlider = body.querySelector("#setMusicSlider");
    var musicVal = body.querySelector("#setMusicVal");
    if (musicSlider) {
      musicSlider.oninput = function () {
        state.musicVolume = Math.round(clamp(musicSlider.value, 0, 100, 55));
        if (musicVal) musicVal.textContent = state.musicVolume + "%";
        saveSettings();
        applySettings();
      };
    }

    // Wire Practice Dive button
    var pBtn = body.querySelector("#setPracticeBtn");
    if (pBtn) {
      pBtn.onclick = function () {
        closeModal();
        if (root.FATHOM && typeof root.FATHOM.startPractice === "function") {
          root.FATHOM.startPractice();
        }
      };
    }

    // Wire Daily Reminder toggle, time picker, and .ics download
    var remToggle = body.querySelector("#setToggleReminder");
    if (remToggle) {
      remToggle.onclick = function () {
        state.reminderEnabled = !state.reminderEnabled;
        if (state.reminderEnabled && typeof Notification !== "undefined" && Notification.permission === "default") {
          try { Notification.requestPermission().then(function () { renderModal(); }).catch(function () {}); } catch (e) {}
        }
        saveSettings();
        applySettings();
        renderModal();
      };
    }
    var remTime = body.querySelector("#setReminderTime");
    if (remTime) {
      remTime.onchange = function () {
        if (/^\d{2}:\d{2}$/.test(remTime.value)) {
          state.reminderTime = remTime.value;
          saveSettings();
          applySettings();
        }
      };
    }
    var icsBtn = body.querySelector("#setDownloadIcsBtn");
    if (icsBtn) {
      icsBtn.onclick = function () {
        downloadReminderIcs();
        icsBtn.textContent = "Calendar file downloaded!";
        setTimeout(function () { icsBtn.textContent = "Add Daily Calendar Reminder (.ics)"; }, 2200);
      };
    }

    // Wire Export / Copy / Import Save Code
    var expBtn = body.querySelector("#setExportBtn");
    var copyBtn = body.querySelector("#setCopyCodeBtn");
    var expArea = body.querySelector("#setExportArea");
    var impArea = body.querySelector("#setImportArea");
    var impBtn = body.querySelector("#setImportBtn");
    var msgEl = body.querySelector("#setBackupMsg");

    if (expBtn && expArea) {
      expBtn.onclick = function () {
        expArea.value = exportSaveCode();
        if (msgEl) { msgEl.className = "set-msg ok"; msgEl.textContent = "Save code generated! Copy and store it safely."; }
      };
    }
    if (copyBtn && expArea) {
      copyBtn.onclick = function () {
        if (!expArea.value) expArea.value = exportSaveCode();
        try {
          if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
            root.navigator.clipboard.writeText(expArea.value);
          } else {
            expArea.select();
            root.document.execCommand("copy");
          }
          copyBtn.textContent = "Copied!";
          setTimeout(function () { copyBtn.textContent = "Copy Code"; }, 1800);
        } catch (e) {
          copyBtn.textContent = "Select & Copy";
        }
      };
    }
    if (impBtn && impArea && msgEl) {
      impBtn.onclick = function () {
        var res = importSaveCode(impArea.value);
        if (res.ok) {
          var freshMsg = root.document.getElementById("setBackupMsg");
          if (freshMsg) {
            freshMsg.className = "set-msg ok";
            freshMsg.textContent = "Progress restored (" + res.restoredKeys.length + " records loaded)!";
          }
        } else {
          msgEl.className = "set-msg err";
          msgEl.textContent = res.error;
        }
      };
    }
  }

  function openModal(section) {
    injectStyles();
    renderModal();
    var m = ensureModal();
    m.hidden = false;
    if (section === "backup") {
      setTimeout(function () {
        var bk = root.document.getElementById("settingsBackupSec");
        if (bk && bk.scrollIntoView) bk.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 40);
    }
    try { if (root.FathomSound && root.FathomSound.tap) root.FathomSound.tap(); } catch (e) {}
  }

  function closeModal() {
    var m = root.document.getElementById("settingsModal");
    if (m) m.hidden = true;
  }

  function init() {
    injectStyles();
    applySettings();
    var btn = root.document.getElementById("openSettingsBtn");
    if (btn) btn.onclick = function () { openModal(); };
  }

  var api = {
    KEY: KEY,
    SAVE_PREFIX: SAVE_PREFIX,
    TIMER_OPTIONS: TIMER_OPTIONS,
    getState: function () { return state; },
    getTimerMs: function () { return (state.timerSec || 25) * 1000; },
    getBossRounds: function () { return state.bossRounds !== false; },
    setBossRounds: function (v) { state.bossRounds = !!v; saveSettings(); },
    isReducedMotion: function () { return !!state.reducedMotion; },
    vibrate: vibrate,
    applySettings: applySettings,
    exportSaveCode: exportSaveCode,
    importSaveCode: importSaveCode,
    generateReminderIcs: generateReminderIcs,
    downloadReminderIcs: downloadReminderIcs,
    openModal: openModal,
    closeModal: closeModal,
    init: init
  };

  root.FathomSettings = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
