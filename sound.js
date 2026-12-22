/*!
 * FathomSound - zero-dependency retro pixel/ocean synth built on the Web Audio API.
 *
 * Integration:
 *   <script src="sound.js"></script>
 *   FathomSound.installUnlock();                 // unlocks AudioContext on first user gesture (iOS/Android/desktop)
 *   FathomSound.mountMuteButton("#someSlot");    // optional ready-made mute toggle button
 *   FathomSound.ping(); FathomSound.score(tier); ...
 * Mute state persists in localStorage key "fathom-sound" ("on"/"off", default ON).
 * Every method is safe to call when Web Audio is missing, blocked, or muted (never throws).
 */
(function (root) {
  "use strict";

  var KEY = "fathom-sound";
  var ctx = null;
  var master = null;
  var unlocked = false;
  var enabled = readPref();
  var masterVolume = 0.5;
  var buttons = [];
  var lastPlayed = {};

  function storage() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }
  function readPref() {
    var s = storage();
    if (!s) return true;
    try {
      var v = s.getItem(KEY);
      if (v == null) return true;
      v = String(v).trim().toLowerCase();
      if (v.charAt(0) === "{") { try { var o = JSON.parse(v); v = String(o && o.enabled !== undefined ? (o.enabled ? "on" : "off") : v); } catch (e) {} }
      if (v.charAt(0) === '"') v = v.replace(/"/g, "");
      return !(v === "off" || v === "false" || v === "0" || v === "muted");
    } catch (e) { return true; }
  }
  function writePref() {
    var s = storage();
    if (!s) return;
    try { s.setItem(KEY, enabled ? "on" : "off"); } catch (e) {}
  }

  function AudioCtor() {
    return root.AudioContext || root.webkitAudioContext || null;
  }

  function ensureCtx() {
    if (ctx) return ctx;
    var Ctor = AudioCtor();
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = masterVolume;
      // gentle limiter so layered sounds never clip harshly
      if (ctx.createDynamicsCompressor) {
        var comp = ctx.createDynamicsCompressor();
        try { comp.threshold.value = -14; comp.ratio.value = 6; } catch (e) {}
        master.connect(comp); comp.connect(ctx.destination);
      } else master.connect(ctx.destination);
    } catch (e) { ctx = null; master = null; }
    return ctx;
  }

  function unlock() {
    var c = ensureCtx();
    if (!c) return false;
    try {
      if (c.state === "suspended" && c.resume) { var p = c.resume(); if (p && p.catch) p.catch(function () {}); }
      // iOS: play a silent buffer inside the gesture to fully unlock
      if (!unlocked && c.createBuffer) {
        var b = c.createBuffer(1, 1, 22050);
        var src = c.createBufferSource();
        src.buffer = b; src.connect(c.destination); src.start(0);
      }
      unlocked = true;
    } catch (e) {}
    return true;
  }

  function installUnlock() {
    if (!root.document || installUnlock.done) return;
    installUnlock.done = true;
    var handler = function () {
      unlock();
      if (ctx && ctx.state === "running") {
        ["pointerdown", "touchend", "mousedown", "keydown"].forEach(function (ev) {
          root.document.removeEventListener(ev, handler, true);
        });
      }
    };
    ["pointerdown", "touchend", "mousedown", "keydown"].forEach(function (ev) {
      root.document.addEventListener(ev, handler, true);
    });
  }

  function ready() {
    if (!enabled) return null;
    var c = ensureCtx();
    if (!c) return null;
    if (c.state === "suspended" && c.resume) { try { var p = c.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    return c;
  }

  function throttle(name, ms) {
    var now = Date.now();
    if (lastPlayed[name] && now - lastPlayed[name] < ms) return false;
    lastPlayed[name] = now;
    return true;
  }

  // Single enveloped oscillator voice.
  function tone(c, o) {
    try {
      var t0 = c.currentTime + (o.delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = o.type || "square";
      osc.frequency.setValueAtTime(o.freq, t0);
      if (o.toFreq) {
        if (o.exp) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.toFreq), t0 + (o.dur || 0.1));
        else osc.frequency.linearRampToValueAtTime(o.toFreq, t0 + (o.dur || 0.1));
      }
      var vol = o.vol == null ? 0.2 : o.vol;
      var atk = o.attack == null ? 0.005 : o.attack;
      var dur = o.dur || 0.1;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      var node = osc;
      if (o.filter) {
        var f = c.createBiquadFilter();
        f.type = o.filter; f.frequency.value = o.filterFreq || 2000;
        osc.connect(f); f.connect(g);
      } else osc.connect(g);
      g.connect(o.dest || master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch (e) {}
  }

  var noiseBuf = null;
  function noise(c, o) {
    try {
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 1.0), c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      var t0 = c.currentTime + (o.delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = o.filter || "bandpass";
      f.frequency.setValueAtTime(o.freq || 800, t0);
      if (o.toFreq) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.toFreq), t0 + (o.dur || 0.1));
      f.Q.value = o.q || 1;
      var g = c.createGain();
      var dur = o.dur || 0.1;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.vol == null ? 0.15 : o.vol, t0 + (o.attack || 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.05);
    } catch (e) {}
  }

  var NOTE = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
    C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, A3: 220.0, E3: 164.81, G3: 196.0, C3: 130.81, F3: 174.61 };

  // ---- effects ------------------------------------------------------------
  function ping() {
    var c = ready(); if (!c || !throttle("ping", 120)) return;
    tone(c, { type: "sine", freq: 1320, toFreq: 880, exp: true, dur: 0.55, vol: 0.16, attack: 0.004 });
    tone(c, { type: "sine", freq: 2640, toFreq: 1760, exp: true, dur: 0.35, vol: 0.04, attack: 0.004 });
    tone(c, { type: "sine", freq: 1320, toFreq: 900, exp: true, dur: 0.45, vol: 0.05, delay: 0.42 });
  }

  function tick(low) {
    var c = ready(); if (!c || !throttle("tick", 60)) return;
    if (low) tone(c, { type: "square", freq: 1180, dur: 0.055, vol: 0.11, attack: 0.002, filter: "lowpass", filterFreq: 3200 });
    else tone(c, { type: "triangle", freq: 760, dur: 0.045, vol: 0.08, attack: 0.002 });
  }

  function tap() {
    var c = ready(); if (!c || !throttle("tap", 30)) return;
    tone(c, { type: "square", freq: 1500, toFreq: 1100, dur: 0.035, vol: 0.07, attack: 0.001, filter: "lowpass", filterFreq: 4000 });
  }

  function wrong() {
    var c = ready(); if (!c || !throttle("wrong", 120)) return;
    tone(c, { type: "sawtooth", freq: 196, toFreq: 150, dur: 0.16, vol: 0.09, attack: 0.004, filter: "lowpass", filterFreq: 900 });
    tone(c, { type: "square", freq: 147, toFreq: 110, dur: 0.2, vol: 0.06, attack: 0.004, delay: 0.1, filter: "lowpass", filterFreq: 700 });
  }

  // tier 1 (Shallows) .. 6 (Hadal). Also accepts tier names.
  var TIER_NAMES = { shallows: 1, sunlit: 2, twilight: 3, midnight: 4, abyssal: 5, hadal: 6 };
  function score(tier, pts) {
    var c = ready(); if (!c) return;
    if (typeof tier === "string") tier = TIER_NAMES[tier.toLowerCase()] || parseInt(tier, 10);
    tier = Math.max(1, Math.min(6, tier | 0 || 1));
    // rising bubble arpeggios; deeper tiers get more notes, lower roots and shimmer
    var scales = {
      1: [NOTE.E5, NOTE.G5],
      2: [NOTE.D5, NOTE.F5, NOTE.A5],
      3: [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6],
      4: [NOTE.A4, NOTE.C5, NOTE.E5, NOTE.A5, NOTE.C6],
      5: [NOTE.G4, NOTE.B4, NOTE.D5, NOTE.G5, NOTE.B5, NOTE.D6],
      6: [NOTE.E4, NOTE.G4, NOTE.B4, NOTE.E5, NOTE.G5, NOTE.B5, NOTE.E6]
    };
    var notes = scales[tier];
    var step = tier >= 5 ? 0.065 : 0.075;
    for (var i = 0; i < notes.length; i++) {
      var d = i * step;
      // bubble: slight upward glide into each note
      tone(c, { type: tier >= 4 ? "triangle" : "square", freq: notes[i] * 0.94, toFreq: notes[i], dur: 0.16 + tier * 0.02, vol: 0.11, delay: d, attack: 0.004,
        filter: "lowpass", filterFreq: 5000 });
      if (tier >= 5) tone(c, { type: "sine", freq: notes[i] * 2, dur: 0.22, vol: 0.035, delay: d + 0.01 });
    }
    var end = notes.length * step;
    if (tier >= 3) tone(c, { type: "sine", freq: notes[0] / 2, dur: 0.5, vol: 0.08, delay: 0 });
    if (tier >= 5) {
      // shimmering deep-dive chord
      [notes[notes.length - 1], notes[notes.length - 1] * 1.25, notes[notes.length - 1] * 1.5].forEach(function (f, k) {
        tone(c, { type: "sine", freq: f, dur: 0.9, vol: 0.05, delay: end + k * 0.03, attack: 0.02 });
      });
    }
    if (tier === 6) {
      tone(c, { type: "sine", freq: NOTE.E3, dur: 1.1, vol: 0.09, delay: end, attack: 0.03 });
      noise(c, { freq: 3000, toFreq: 7000, dur: 0.6, vol: 0.025, delay: end, filter: "highpass" });
    }
    if (typeof pts === "number" && pts >= 90 && tier < 6) tone(c, { type: "sine", freq: NOTE.E6, dur: 0.25, vol: 0.04, delay: end });
  }

  function drill() {
    var c = ready(); if (!c || !throttle("drill", 400)) return;
    // low rumble + rhythmic crunch bursts
    tone(c, { type: "sawtooth", freq: 70, toFreq: 48, dur: 1.1, vol: 0.12, attack: 0.03, filter: "lowpass", filterFreq: 260 });
    for (var i = 0; i < 9; i++) {
      var d = i * 0.11;
      noise(c, { freq: 500 + (i % 3) * 180, dur: 0.07, vol: 0.12, delay: d, filter: "bandpass", q: 1.4 });
      tone(c, { type: "square", freq: 110 - i * 3, dur: 0.05, vol: 0.05, delay: d, filter: "lowpass", filterFreq: 600 });
    }
    noise(c, { freq: 1800, toFreq: 400, dur: 0.35, vol: 0.06, delay: 0.95, filter: "bandpass" });
  }

  function finish() {
    var c = ready(); if (!c || !throttle("finish", 800)) return;
    var seq = [
      [NOTE.C5, 0.0, 0.14], [NOTE.E5, 0.12, 0.14], [NOTE.G5, 0.24, 0.14], [NOTE.C6, 0.36, 0.26],
      [NOTE.B5, 0.62, 0.12], [NOTE.C6, 0.74, 0.14], [NOTE.E6, 0.88, 0.6]
    ];
    seq.forEach(function (n) {
      tone(c, { type: "square", freq: n[0], dur: n[2], vol: 0.1, delay: n[1], attack: 0.004, filter: "lowpass", filterFreq: 5200 });
      tone(c, { type: "triangle", freq: n[0] / 2, dur: n[2], vol: 0.07, delay: n[1], attack: 0.004 });
    });
    [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach(function (f) {
      tone(c, { type: "sine", freq: f, dur: 1.0, vol: 0.045, delay: 0.88, attack: 0.03 });
    });
    noise(c, { freq: 1200, toFreq: 400, dur: 0.5, vol: 0.03, delay: 0.9, filter: "bandpass" });
  }

  function join() {
    var c = ready(); if (!c || !throttle("join", 150)) return;
    tone(c, { type: "triangle", freq: NOTE.G5, dur: 0.14, vol: 0.12, attack: 0.004 });
    tone(c, { type: "triangle", freq: NOTE.C6, dur: 0.26, vol: 0.12, attack: 0.004, delay: 0.11 });
    tone(c, { type: "sine", freq: NOTE.E6, dur: 0.3, vol: 0.04, delay: 0.11 });
  }


  function sonar() {
    var c = ready(); if (!c || !throttle("sonar", 250)) return;
    tone(c, { type: "sine", freq: 1480, toFreq: 1440, dur: 0.45, vol: 0.16, attack: 0.004 });
    tone(c, { type: "sine", freq: 1480, toFreq: 1420, dur: 0.35, vol: 0.06, delay: 0.28, attack: 0.008 });
    tone(c, { type: "sine", freq: 2960, dur: 0.18, vol: 0.04, attack: 0.004 });
  }

  function oxygen() {
    var c = ready(); if (!c || !throttle("oxygen", 250)) return;
    noise(c, { freq: 900, toFreq: 2600, dur: 0.32, vol: 0.12, filter: "bandpass", q: 2.2 });
    [520, 680, 880, 1140].forEach(function (f, i) {
      tone(c, { type: "sine", freq: f, toFreq: f * 1.18, dur: 0.09, vol: 0.1, delay: i * 0.055, attack: 0.004 });
    });
  }

  function risk() {
    var c = ready(); if (!c || !throttle("risk", 250)) return;
    tone(c, { type: "sawtooth", freq: 220, toFreq: 440, dur: 0.18, vol: 0.11, attack: 0.005, filter: "lowpass", filterFreq: 1800 });
    tone(c, { type: "square", freq: 330, toFreq: 660, dur: 0.22, vol: 0.09, delay: 0.08, attack: 0.005, filter: "lowpass", filterFreq: 2400 });
  }

  function implode() {
    var c = ready(); if (!c || !throttle("implode", 500)) return;
    // Metallic hull crack
    noise(c, { freq: 2400, toFreq: 260, dur: 0.28, vol: 0.22, filter: "bandpass", q: 1.2 });
    tone(c, { type: "sawtooth", freq: 180, toFreq: 28, exp: true, dur: 0.85, vol: 0.24, attack: 0.004, filter: "lowpass", filterFreq: 420 });
    tone(c, { type: "sine", freq: 95, toFreq: 24, exp: true, dur: 1.1, vol: 0.28, delay: 0.04, attack: 0.008 });
    // Rushing bubble burst
    for (var i = 0; i < 6; i++) {
      noise(c, { freq: 420 + i * 160, toFreq: 1400, dur: 0.18, vol: 0.1, delay: 0.15 + i * 0.09, filter: "bandpass", q: 2.0 });
    }
  }

  function discover() {
    var c = ready(); if (!c || !throttle("discover", 600)) return;
    tone(c, { type: "triangle", freq: NOTE.E5, dur: 0.12, vol: 0.09, attack: 0.004 });
    tone(c, { type: "triangle", freq: NOTE.B5, dur: 0.22, vol: 0.1, delay: 0.09, attack: 0.004 });
  }

  // ---- mute ---------------------------------------------------------------
  function isEnabled() { return enabled; }
  function setEnabled(v) {
    enabled = !!v;
    writePref();
    updateButtons();
    if (enabled) unlock();
    return enabled;
  }
  function toggle() { return setEnabled(!enabled); }

  function label(btn) {
    try {
      btn.textContent = enabled ? "\uD83D\uDD0A" : "\uD83D\uDD07";
      btn.setAttribute("aria-pressed", enabled ? "false" : "true");
      btn.setAttribute("aria-label", enabled ? "Mute sounds" : "Unmute sounds");
      btn.title = enabled ? "Sound on" : "Sound off";
      btn.setAttribute("data-sound", enabled ? "on" : "off");
    } catch (e) {}
  }
  function updateButtons() { buttons = buttons.filter(function (b) { return b && b.isConnected !== false; }); buttons.forEach(label); }

  // Creates (or wires) a mute toggle button. target: element, selector, or null to just create one.
  function mountMuteButton(target, opts) {
    if (!root.document) return null;
    opts = opts || {};
    var host = typeof target === "string" ? root.document.querySelector(target) : target;
    var btn;
    if (host && host.tagName === "BUTTON") btn = host;
    else {
      btn = root.document.createElement("button");
      btn.type = "button";
      if (host) host.appendChild(btn);
    }
    btn.classList.add("fathom-sound-toggle");
    if (!btn.style.minWidth) btn.style.minWidth = "40px";
    if (!btn.style.minHeight) btn.style.minHeight = "40px";
    if (!btn.dataset || btn.dataset.fathomSoundWired !== "1") {
      btn.addEventListener("click", function (ev) {
        ev.preventDefault();
        var on = toggle();
        if (on) tap();
      });
      if (btn.dataset) btn.dataset.fathomSoundWired = "1";
    }
    buttons.push(btn);
    label(btn);
    return btn;
  }

  // keep multiple tabs in sync
  try {
    if (root.addEventListener) root.addEventListener("storage", function (ev) {
      if (ev && ev.key === KEY) { enabled = readPref(); updateButtons(); }
    });
  } catch (e) {}

  var api = {
    unlock: unlock, installUnlock: installUnlock,
    ping: ping, tick: tick, tap: tap, wrong: wrong, score: score, drill: drill, finish: finish, join: join,
    sonar: sonar, oxygen: oxygen, risk: risk, implode: implode, discover: discover,
    toggle: toggle, setEnabled: setEnabled, isEnabled: isEnabled,
    mountMuteButton: mountMuteButton,
    setVolume: function (v) { masterVolume = Math.max(0, Math.min(1, Number(v) || 0)); try { if (master) master.gain.value = masterVolume; } catch (e) {} },
    getVolume: function () { return masterVolume; },
    context: function () { return ctx; },
    KEY: KEY
  };
  root.FathomSound = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
