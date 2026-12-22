/*!
 * Fathom: Endless Boss Rounds + Custom Party Packs (Stage 1 module)
 * Self-contained, zero backend. Exposes window.FathomPacks = { boss, custom }.
 */
(function (root) {
  "use strict";

  /* ======================================================================
   * 1. Endless Boss Rounds
   * ==================================================================== */
  var ENDLESS_MODES = ["endless", "christmas_endless", "summer_endless", "jurassic_endless"];
  var BOSS_NAMES = [
    "BOSS TRENCH", "GIANT SQUID TRENCH", "ABYSSAL LEVIATHAN", "CORE GUARDIAN", "TITAN OF THE DEEP",
    "KRAKEN KING", "HADAL HYDRA", "MAELSTROM SERPENT", "VOLCANIC BEHEMOTH", "EMPEROR OF THE ABYSS"
  ];

  function isEndlessMode(mode) {
    if (mode && typeof mode === "object") mode = mode.mode;
    return ENDLESS_MODES.indexOf(String(mode || "")) >= 0;
  }

  function isBossRound(mode, roundIndex1Based) {
    var n = Number(roundIndex1Based);
    if (!isFinite(n) || Math.floor(n) !== n) return false;
    return isEndlessMode(mode) && n > 0 && n % 10 === 0;
  }

  function toRoman(n) {
    var vals = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]], out = "";
    for (var i = 0; i < vals.length; i++) while (n >= vals[i][0]) { out += vals[i][1]; n -= vals[i][0]; }
    return out;
  }

  /* After Dark (18+) Endless boss tiers: used only for Endless After Dark multiplayer rounds. */
  var AD_BOSS_NAMES = [
    "WALK OF SHAME BOSS", "OPEN BAR BLACKOUT", "3AM EX-TEXT LEVIATHAN", "NO-TELL MOTEL TITAN", "VIP BACKROOM OVERLORD",
    "HANGOVER FROM HELL", "VEGAS CHAPEL BOSS", "LAST CALL LEVIATHAN", "AFTER HOURS TITAN", "BLACKOUT OVERLORD"
  ];
  function adBossName(tier) {
    if (tier <= AD_BOSS_NAMES.length) return AD_BOSS_NAMES[tier - 1];
    var cycle = Math.floor((tier - 1) / AD_BOSS_NAMES.length) + 1;
    return AD_BOSS_NAMES[(tier - 1) % AD_BOSS_NAMES.length] + " " + toRoman(cycle);
  }

  function bossName(tier) {
    if (tier <= BOSS_NAMES.length) return BOSS_NAMES[tier - 1];
    var cycle = Math.floor((tier - 1) / BOSS_NAMES.length) + 1;
    return BOSS_NAMES[(tier - 1) % BOSS_NAMES.length] + " " + toRoman(cycle);
  }

  function getBossConfig(roundIndex1Based, opts) {
    var n = Math.max(10, Math.floor(Number(roundIndex1Based) || 10));
    var tier = Math.max(1, Math.floor(n / 10));
    var ad = !!(opts && (opts === "afterdark" || opts.afterDark || opts.theme === "afterdark" || opts.poolKey === "afterdark"));
    return {
      title: ad ? adBossName(tier) : bossName(tier),
      subtitle: ad ? "After Dark boss \u00b7 2x depth \u00b7 Fast clock" : "2x depth \u00b7 Fast clock",
      timeMultiplier: 0.7,
      depthMultiplier: 2,
      tier: tier,
      round: tier * 10,
      afterDark: ad
    };
  }

  /* Retro 8-bit boss warning chime. Respects FathomSound mute and SFX volume. */
  function playBossAlarm() {
    try {
      var FS = root.FathomSound;
      if (FS && typeof FS.isEnabled === "function" && !FS.isEnabled()) return false;
      var vol = FS && typeof FS.getVolume === "function" ? Number(FS.getVolume()) : 1;
      if (!(vol > 0)) return false;
      var ctx = FS && typeof FS.context === "function" ? FS.context() : null;
      if (!ctx) {
        var Ctor = root.AudioContext || root.webkitAudioContext;
        if (!Ctor) return false;
        ctx = root.__fpAudioCtx || (root.__fpAudioCtx = new Ctor());
      }
      if (ctx.state === "suspended" && ctx.resume) { try { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
      // Connect straight to the destination, so apply the SFX volume here.
      var bus = ctx.createGain();
      bus.gain.value = Math.max(0, Math.min(1, vol));
      bus.connect(ctx.destination);
      var t0 = ctx.currentTime + 0.01;
      var seq = [
        [440, 0.00, 0.11], [622, 0.12, 0.11],
        [440, 0.26, 0.11], [622, 0.38, 0.11],
        [440, 0.52, 0.11], [622, 0.64, 0.11],
        [880, 0.78, 0.22]
      ];
      seq.forEach(function (s) {
        var osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = "square";
        var st = t0 + s[1];
        osc.frequency.setValueAtTime(s[0], st);
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(0.16, st + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, st + s[2]);
        osc.connect(g); g.connect(bus);
        osc.start(st); osc.stop(st + s[2] + 0.03);
      });
      var low = ctx.createOscillator(), lg = ctx.createGain();
      low.type = "sawtooth";
      low.frequency.setValueAtTime(110, t0 + 0.78);
      low.frequency.exponentialRampToValueAtTime(45, t0 + 1.25);
      lg.gain.setValueAtTime(0.0001, t0 + 0.78);
      lg.gain.exponentialRampToValueAtTime(0.14, t0 + 0.80);
      lg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.25);
      low.connect(lg); lg.connect(bus);
      low.start(t0 + 0.78); low.stop(t0 + 1.3);
      return true;
    } catch (e) { return false; }
  }

  var BOSS_CSS = [
    ".fp-boss-badge{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;margin:8px auto;padding:8px 14px;max-width:520px;",
    "border:3px solid #ffd36b;background:linear-gradient(180deg,rgba(140,12,32,.92),rgba(70,6,20,.92));color:#fff4d6;text-align:center;",
    "font-family:var(--mono,ui-monospace,Menlo,Consolas,monospace);box-shadow:0 0 0 2px #5a0a18,0 0 18px rgba(255,80,80,.55);image-rendering:pixelated}",
    ".fp-boss-badge .fp-boss-title{font-size:clamp(16px,4.4vw,24px);letter-spacing:.12em;color:#ffd36b;text-shadow:2px 2px 0 #5a0a18}",
    ".fp-boss-badge .fp-boss-sub{font-size:clamp(11px,3vw,14px);letter-spacing:.06em;color:#ffe9e9}",
    ".fp-boss-badge.fp-boss-pulse{animation:fpBossPulse 1.1s ease-in-out infinite}",
    "@keyframes fpBossPulse{0%,100%{box-shadow:0 0 0 2px #5a0a18,0 0 10px rgba(255,80,80,.45);border-color:#ffd36b}50%{box-shadow:0 0 0 2px #ffd36b,0 0 26px rgba(255,120,60,.85);border-color:#ff6b4a}}",
    "@media (prefers-reduced-motion: reduce){.fp-boss-badge.fp-boss-pulse{animation:none}}",
    "body.fp-boss-round #prompt{text-shadow:0 0 10px rgba(255,90,90,.55)}",
    ".fp-boss-badge.fp-boss-ad{border-color:#ff3fb4;background:linear-gradient(180deg,rgba(150,0,80,.94),rgba(60,0,40,.94));color:#ffe6f7;box-shadow:0 0 0 2px #3a0022,0 0 20px rgba(255,63,180,.75)}",
    ".fp-boss-badge.fp-boss-ad .fp-boss-title{color:#ff7ad9;text-shadow:2px 2px 0 #3a0022,0 0 12px #ff3fb4}",
    ".fp-boss-badge.fp-boss-ad .fp-boss-sub{color:#ffd6f0}",
    ".fp-boss-badge.fp-boss-ad.fp-boss-pulse{animation-name:fpBossAdPulse}",
    "@keyframes fpBossAdPulse{0%,100%{box-shadow:0 0 0 2px #3a0022,0 0 10px rgba(255,63,180,.5);border-color:#ff3fb4}50%{box-shadow:0 0 0 2px #ff7ad9,0 0 28px rgba(255,30,80,.9);border-color:#ff1e50}}",
    "body.fp-boss-ad-round #mpPrompt{text-shadow:0 0 10px rgba(255,63,180,.65)}"
  ].join("");

  function injectBossCss(doc) {
    doc = doc || root.document;
    if (!doc || doc.getElementById("fpBossCss")) return;
    var st = doc.createElement("style");
    st.id = "fpBossCss";
    st.textContent = BOSS_CSS;
    (doc.head || doc.documentElement).appendChild(st);
  }

  /* Render (or clear, when cfg is falsy) the pulsing Boss Trench banner inside el. */
  function renderBossBadge(elx, cfg) {
    if (!elx) return null;
    var doc = elx.ownerDocument || root.document;
    injectBossCss(doc);
    while (elx.firstChild) elx.removeChild(elx.firstChild);
    if (!cfg) {
      elx.hidden = true;
      elx.classList.remove("fp-boss-badge", "fp-boss-pulse", "fp-boss-ad");
      if (doc.body) { doc.body.classList.remove("fp-boss-round"); doc.body.classList.remove("fp-boss-ad-round"); }
      return null;
    }
    elx.hidden = false;
    elx.classList.add("fp-boss-badge", "fp-boss-pulse");
    elx.classList.toggle("fp-boss-ad", !!cfg.afterDark);
    elx.setAttribute("role", "status");
    elx.setAttribute("aria-live", "polite");
    var t = doc.createElement("div"); t.className = "fp-boss-title";
    t.textContent = "\u2694 " + String(cfg.title || "BOSS TRENCH") + " \u2694";
    var s = doc.createElement("div"); s.className = "fp-boss-sub";
    s.textContent = String(cfg.subtitle || "2x depth \u00b7 Fast clock");
    elx.appendChild(t); elx.appendChild(s);
    if (doc.body) { doc.body.classList.add("fp-boss-round"); doc.body.classList.toggle("fp-boss-ad-round", !!cfg.afterDark); }
    return elx;
  }

  /* ======================================================================
   * 2. Custom Party Packs (zero backend)
   * ==================================================================== */
  var LS_KEY = "fathom_custom_packs_v1";
  var MIN_PROMPTS = 3, MAX_PROMPTS = 10, MAX_ANSWERS = 30;
  var MAX_TITLE = 60, MAX_Q = 160, MAX_A = 60;
  var MAX_ENCODED = 16000;
  var SHARE_BASE = "https://whittford-inc.github.io/fathom/";

  function cleanText(s, max) {
    s = String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
    return max ? s.slice(0, max) : s;
  }

  /* Same normalization as index.html norm(), so keys line up with Fathom's matcher. */
  function norm(s) {
    s = String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/\+/g, " plus ").replace(/#/g, " sharp ").replace(/&/g, " and ").replace(/['\u2019\u0060.]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim().replace(/\bst\b/g, "saint");
    var m = s.match(/^(the|an|a) (.+)$/); return m ? m[2] : s;
  }
  function points(pop) { return pop <= 3 ? 100 : Math.max(8, 103 - pop); }

  /* Answers: array or comma separated string. "Answer|alias|alias" adds accepted spellings. */
  function splitAnswers(a) {
    var list = Array.isArray(a) ? a : String(a == null ? "" : a).split(/[,\n;]/);
    var out = [], seen = Object.create(null);
    list.forEach(function (x) {
      var parts = String(x == null ? "" : x).split("|");
      var name = cleanText(parts[0], MAX_A);
      if (!name) return;
      var k = norm(name) || ("u " + name.toLowerCase()); // keep non-Latin answers (display only)
      var aliases = parts.slice(1).map(function (p) { return cleanText(p, MAX_A); }).filter(Boolean);
      if (seen[k]) { seen[k].aliases = seen[k].aliases.concat(aliases); return; }
      var item = { name: name, aliases: aliases };
      seen[k] = item; out.push(item);
    });
    return out.slice(0, MAX_ANSWERS);
  }

  function normalizePack(raw, opts) {
    opts = opts || {};
    if (!raw || typeof raw !== "object") return null;
    var title = cleanText(raw.title != null ? raw.title : raw.t, MAX_TITLE) || "Custom Dive";
    var prompts = raw.prompts != null ? raw.prompts : raw.p;
    if (!Array.isArray(prompts)) return null;
    if (prompts.length > MAX_PROMPTS && !opts.lenient) return null;
    var out = [];
    for (var i = 0; i < prompts.length && out.length < MAX_PROMPTS; i++) {
      var pr = prompts[i], q, a, al = null;
      if (Array.isArray(pr)) { q = pr[0]; a = pr[1]; }
      else if (pr && typeof pr === "object") { q = pr.q; a = pr.a; al = Array.isArray(pr.al) ? pr.al : null; }
      else { if (opts.lenient) continue; return null; }
      q = cleanText(q, MAX_Q);
      var ans = splitAnswers(a);
      if (al) ans.forEach(function (it, k) { if (Array.isArray(al[k])) it.aliases = it.aliases.concat(al[k].filter(function (x) { return typeof x === "string"; }).map(function (x) { return cleanText(x, MAX_A); })); });
      if (!q || !ans.length) { if (opts.lenient) continue; else return null; }
      out.push({ q: q, ans: ans });
    }
    if (out.length < MIN_PROMPTS) return null;
    return {
      title: title,
      prompts: out.map(function (p) {
        var o = { q: p.q, a: p.ans.map(function (x) { return x.name; }) };
        if (p.ans.some(function (x) { return x.aliases.length; })) o.al = p.ans.map(function (x) { return x.aliases; });
        return o;
      })
    };
  }

  /* ---------- URL-safe base64 (UTF-8 safe) ---------- */
  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str);
    var s = unescape(encodeURIComponent(str)), b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  function bytesUtf8(bytes) {
    if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    var s = ""; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(s));
  }
  function b64urlEncode(str) {
    var b = utf8Bytes(str), bin = "";
    for (var i = 0; i < b.length; i += 0x2000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x2000));
    var b64 = typeof btoa === "function" ? btoa(bin) : Buffer.from(b).toString("base64");
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function b64urlDecode(s) {
    s = String(s).replace(/-/g, "+").replace(/_/g, "/");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s) || s.length % 4 === 1) return null;
    while (s.length % 4) s += "=";
    var bin;
    try { bin = typeof atob === "function" ? atob(s) : Buffer.from(s, "base64").toString("binary"); } catch (e) { return null; }
    var b = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    try { return bytesUtf8(b); } catch (e) { return null; }
  }

  /* Compact payload: "1" + b64url(JSON [title, [[q, "a1, a2", [aliases]?], ...]]) */
  function encodePack(pack) {
    var p = normalizePack(pack);
    if (!p) return null;
    var arr = [p.title, p.prompts.map(function (pr) {
      var row = [pr.q, pr.a.join(", ")];
      if (pr.al) row.push(pr.al);
      return row;
    })];
    return "1" + b64urlEncode(JSON.stringify(arr));
  }

  function decodePack(hashStr) {
    try {
      if (hashStr == null) return null;
      var s = String(hashStr).trim();
      if (!s || s.length > MAX_ENCODED + 400) return null;
      var m = s.match(/(?:^|[#?&])pack=([^&#\s]*)/);
      if (m) s = m[1];
      else if (/^[#?]/.test(s) || /^https?:/i.test(s) || /[\/&=?#]/.test(s)) return null;
      try { s = decodeURIComponent(s); } catch (e) {}
      if (!s || s.length > MAX_ENCODED) return null;
      if (s.charAt(0) !== "1") return null;
      var json = b64urlDecode(s.slice(1));
      if (json == null) return null;
      var data = JSON.parse(json);
      if (!Array.isArray(data) || data.length < 2 || typeof data[0] !== "string" || !Array.isArray(data[1])) return null;
      if (data[1].length > MAX_PROMPTS || data[1].length < MIN_PROMPTS) return null;
      var prompts = [];
      for (var i = 0; i < data[1].length; i++) {
        var row = data[1][i];
        if (!Array.isArray(row) || typeof row[0] !== "string" || typeof row[1] !== "string") return null;
        var o = { q: row[0], a: row[1] };
        if (Array.isArray(row[2])) o.al = row[2];
        prompts.push(o);
      }
      return normalizePack({ title: data[0], prompts: prompts });
    } catch (e) { return null; }
  }

  function shareBase() {
    try {
      var loc = root.location;
      if (loc && /^https?:$/.test(loc.protocol) && /^(localhost|127\.0\.0\.1)$/.test(loc.hostname)) return loc.origin + loc.pathname;
    } catch (e) {}
    return SHARE_BASE;
  }

  function makeShareUrl(pack) {
    var enc = typeof pack === "string" ? pack : encodePack(pack);
    return enc ? shareBase() + "#pack=" + enc : null;
  }

  function checkIncomingPackUrl(loc) {
    try {
      loc = loc || root.location;
      if (!loc) return null;
      var h = String(loc.hash || ""), q = String(loc.search || "");
      var src = /(?:^|[#&])pack=/.test(h) ? h : (/(?:^|[?&])pack=/.test(q) ? q : null);
      if (!src) return null;
      return decodePack(src);
    } catch (e) { return null; }
  }

  /* ---------- conversion into Fathom's exact prompt object ---------- */
  function pluralForms(k) {
    var out = [];
    if (k.length < 3) return out;
    if (/ies$/.test(k)) out.push(k.replace(/ies$/, "y"));
    else if (/(ches|shes|xes|sses|oes)$/.test(k)) out.push(k.replace(/es$/, ""));
    else if (/[^s]s$/.test(k)) out.push(k.replace(/s$/, ""));
    else {
      out.push(k + "s");
      if (/(ch|sh|x|s|o)$/.test(k)) out.push(k + "es");
      if (/[^aeiou]y$/.test(k)) out.push(k.replace(/y$/, "ies"));
    }
    return out;
  }

  /* Varied rarity: the first listed answer counts as the most common, later ones get rarer. */
  function popFor(i, n) {
    if (n <= 1) return 60;
    return Math.round(85 - (75 * i) / (n - 1));
  }

  function toFathomPrompt(pr, cat) {
    if (!pr) return null;
    var items = splitAnswers(pr.a);
    if (Array.isArray(pr.al)) items.forEach(function (it, i) { if (Array.isArray(pr.al[i])) it.aliases = it.aliases.concat(pr.al[i].map(String)); });
    var answers = [], byName = Object.create(null);
    items.forEach(function (it, i) {
      var base = [it.name].concat(it.aliases);
      var keys = [];
      base.forEach(function (b) {
        var k = norm(b);
        if (k && keys.indexOf(k) < 0) keys.push(k);
        pluralForms(k).forEach(function (f) { if (f && keys.indexOf(f) < 0) keys.push(f); });
      });
      if (!keys.length) return;
      var id = keys[0];
      if (byName[id]) { byName[id].keys = byName[id].keys.concat(keys.slice(1)); return; }
      var a = { name: it.name, pop: popFor(i, items.length), keys: keys };
      byName[id] = a; answers.push(a);
    });
    if (!answers.length) return null;
    var mx = Math.max.apply(null, answers.map(function (a) { return points(a.pop); }));
    answers.forEach(function (a) { a.pts = Math.round(points(a.pop) * 100 / mx); });
    var index = new Map();
    answers.forEach(function (a) { a.keys.forEach(function (k) { if (!index.has(k)) index.set(k, a); }); });
    var q = cleanText(pr.q, MAX_Q);
    return { q: q, cat: cat || "custom", answers: answers, index: index, words: new Set(norm(q).split(" ").flatMap(function (w) { return [w, w.replace(/s$/, "")]; })) };
  }

  /* Raw bank entry [q, "Answer:pop:alias|alias;..."], same format as the built-in banks. */
  function toRawEntry(pr) {
    var fp = toFathomPrompt(pr);
    if (!fp) return null;
    return [fp.q, fp.answers.map(function (a) {
      var al = a.keys.slice(1);
      return a.name.replace(/[:;|]/g, " ") + ":" + a.pop + (al.length ? ":" + al.join("|") : "");
    }).join(";")];
  }

  function toFathomPrompts(pack, cat) {
    var p = pack && Array.isArray(pack.prompts) ? normalizePack(pack, { lenient: true }) : normalizePack(pack);
    if (!p) return [];
    return p.prompts.map(function (pr) { return toFathomPrompt(pr, cat); }).filter(Boolean);
  }

  /* ---------- localStorage: recently created packs ---------- */
  function ls() { try { return root.localStorage || null; } catch (e) { return null; } }
  function listSaved() {
    try {
      var s = ls(); if (!s) return [];
      var arr = JSON.parse(s.getItem(LS_KEY) || "[]");
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (x) { return x && typeof x.id === "string" && normalizePack(x, { lenient: true }); }).slice(0, 20);
    } catch (e) { return []; }
  }
  function writeSaved(arr) { try { var s = ls(); if (s) s.setItem(LS_KEY, JSON.stringify(arr.slice(0, 20))); } catch (e) {} }
  function savePack(pack, id) {
    var p = normalizePack(pack, { lenient: true });
    if (!p) return null;
    var arr = listSaved();
    var enc = encodePack(p);
    var existing = id ? arr.filter(function (x) { return x.id === id; })[0] : arr.filter(function (x) { return encodePack(x) === enc; })[0];
    var rec = { id: existing ? existing.id : ("p" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36)), title: p.title, prompts: p.prompts, updated: Date.now() };
    arr = [rec].concat(arr.filter(function (x) { return x.id !== rec.id; }));
    writeSaved(arr);
    return rec;
  }
  function deleteSaved(id) { writeSaved(listSaved().filter(function (x) { return x.id !== id; })); }

  var EXAMPLE_PACK = {
    title: "Family Game Night",
    prompts: [
      { q: "Name something you find at a birthday party", a: ["Cake", "Balloons", "Presents", "Candles", "Party hats", "Ice cream"] },
      { q: "Name a board game the family likes to play", a: ["Monopoly", "Scrabble", "Checkers", "Chess", "Clue", "Sorry", "Battleship"] },
      { q: "Name a snack for movie night", a: ["Popcorn", "Chips", "Candy", "Pizza", "Pretzels", "Nachos"] },
      { q: "Name an animal you might see at the zoo", a: ["Lion", "Elephant", "Giraffe", "Monkey", "Penguin", "Zebra", "Panda"] },
      { q: "Name something you pack for a beach day", a: ["Sunscreen", "Towel", "Sunglasses", "Beach ball", "Snacks", "Sand bucket", "Flip flops"] }
    ]
  };

  /* ======================================================================
   * QR Code generator (Byte mode, ECC Level L, Versions 1 to 40)
   * ==================================================================== */
  var QRCODE = (function () {
    var TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346, 404, 466, 532, 581, 655, 733, 815, 901, 991, 1085,
      1156, 1258, 1364, 1474, 1588, 1706, 1828, 1921, 2051, 2185, 2323, 2465, 2611, 2761, 2876, 3034, 3196, 3362, 3532, 3706];
    var EC_L = [0, 7, 10, 15, 20, 26, 36, 40, 48, 60, 72, 80, 96, 104, 120, 132, 144, 168, 180, 196, 224,
      224, 252, 270, 300, 312, 336, 360, 390, 420, 450, 480, 510, 540, 570, 570, 600, 630, 660, 720, 750];
    var BLOCKS_L = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8,
      8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];
    var EXP = new Uint8Array(512), LOG = new Uint8Array(256);
    for (var i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
    for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    function mul(a, b) { return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]]; }
    function genPoly(deg) {
      var p = [1];
      for (var d = 0; d < deg; d++) {
        var next = new Array(p.length + 1).fill(0);
        for (var j = 0; j < p.length; j++) { next[j] ^= p[j]; next[j + 1] ^= mul(p[j], EXP[d]); }
        p = next;
      }
      return p;
    }
    function rs(data, ecLen) {
      var g = genPoly(ecLen), out = new Uint8Array(ecLen);
      for (var k = 0; k < data.length; k++) {
        var f = data[k] ^ out[0];
        for (var j = 0; j < ecLen - 1; j++) out[j] = out[j + 1];
        out[ecLen - 1] = 0;
        if (f !== 0) for (j = 0; j < ecLen; j++) out[j] ^= mul(g[j + 1], f);
      }
      return out;
    }
    function dataCapacity(ver) { return TOTAL[ver] - EC_L[ver]; }
    function alignCoords(ver) {
      if (ver === 1) return [];
      var n = Math.floor(ver / 7) + 2, size = ver * 4 + 17;
      var step = size === 145 ? 26 : Math.ceil((size - 13) / (2 * n - 2)) * 2;
      var pos = [size - 7];
      for (var k = 1; k < n - 1; k++) pos[k] = pos[k - 1] - step;
      pos.push(6);
      return pos.reverse();
    }
    function maskBit(m, r, c) {
      switch (m) {
        case 0: return (r + c) % 2 === 0;
        case 1: return r % 2 === 0;
        case 2: return c % 3 === 0;
        case 3: return (r + c) % 3 === 0;
        case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
        case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
        default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      }
    }
    function applyFormat(mat, size, mask) {
      var fd = (0b01 << 3) | mask;
      var rem = fd, i;
      for (i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var fb = ((fd << 10) | rem) ^ 0x5412;
      var bit = function (k) { return (fb >>> k) & 1; };
      for (i = 0; i <= 5; i++) mat[8][i] = bit(14 - i);
      mat[8][7] = bit(8); mat[8][8] = bit(7); mat[7][8] = bit(6);
      for (i = 9; i < 15; i++) mat[14 - i][8] = bit(14 - i);
      for (i = 0; i < 8; i++) mat[8][size - 1 - i] = bit(i);
      for (i = 8; i < 15; i++) mat[size - 15 + i][8] = bit(i);
      mat[size - 8][8] = 1;
    }
    function penalty(mat, size) {
      var score = 0, r, c, k;
      var line = function (get) {
        var run = 1, s = 0, bits = [];
        for (k = 0; k < size; k++) bits.push(get(k));
        for (k = 1; k < size; k++) { if (bits[k] === bits[k - 1]) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else run = 1; }
        var str = bits.join(""), re = /10111010000|00001011101/g, mm;
        while ((mm = re.exec(str))) { s += 40; re.lastIndex = mm.index + 1; }
        return s;
      };
      for (r = 0; r < size; r++) score += line((function (rr) { return function (kk) { return mat[rr][kk]; }; })(r));
      for (c = 0; c < size; c++) score += line((function (cc) { return function (kk) { return mat[kk][cc]; }; })(c));
      for (r = 0; r < size - 1; r++) for (c = 0; c < size - 1; c++) {
        var v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
      }
      var dark = 0;
      for (r = 0; r < size; r++) for (c = 0; c < size; c++) dark += mat[r][c];
      score += Math.floor(Math.abs(dark * 100 / (size * size) - 50) / 5) * 10;
      return score;
    }
    function encode(text) {
      var bytes = utf8Bytes(String(text));
      var ver = 1, k, j;
      for (; ver <= 40; ver++) { if (bytes.length + (ver < 10 ? 2 : 3) <= dataCapacity(ver)) break; }
      if (ver > 40) return null;
      var cap = dataCapacity(ver), bits = [];
      var push = function (val, len) { for (var b = len - 1; b >= 0; b--) bits.push((val >>> b) & 1); };
      push(0b0100, 4);
      push(bytes.length, ver < 10 ? 8 : 16);
      for (k = 0; k < bytes.length; k++) push(bytes[k], 8);
      for (k = 0; k < 4 && bits.length < cap * 8; k++) bits.push(0);
      while (bits.length % 8) bits.push(0);
      var data = new Uint8Array(cap), di = 0;
      for (k = 0; k < bits.length; k += 8) { var bb = 0; for (j = 0; j < 8; j++) bb = (bb << 1) | bits[k + j]; data[di++] = bb; }
      for (var pad = 0; di < cap; pad++) data[di++] = (pad % 2 === 0) ? 0xEC : 0x11;

      var blocks = BLOCKS_L[ver], ecLen = EC_L[ver] / blocks;
      var shortLen = Math.floor(cap / blocks), longCount = cap % blocks, shortCount = blocks - longCount;
      var dBlocks = [], eBlocks = [], off = 0;
      for (k = 0; k < blocks; k++) {
        var len = k < shortCount ? shortLen : shortLen + 1;
        var blk = data.slice(off, off + len); off += len;
        dBlocks.push(blk); eBlocks.push(rs(blk, ecLen));
      }
      var cw = [], maxLen = shortLen + (longCount ? 1 : 0), b;
      for (k = 0; k < maxLen; k++) for (b = 0; b < blocks; b++) if (k < dBlocks[b].length) cw.push(dBlocks[b][k]);
      for (k = 0; k < ecLen; k++) for (b = 0; b < blocks; b++) cw.push(eBlocks[b][k]);

      var size = ver * 4 + 17;
      var mat = [], fn = [];
      for (k = 0; k < size; k++) { mat.push(new Int8Array(size)); fn.push(new Uint8Array(size)); }
      var setF = function (r, c, v) { if (r >= 0 && r < size && c >= 0 && c < size) { mat[r][c] = v ? 1 : 0; fn[r][c] = 1; } };
      var finder = function (r0, c0) {
        for (var r = -1; r <= 7; r++) for (var c = -1; c <= 7; c++) {
          var rr = r0 + r, cc = c0 + c;
          if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
          var on = (r >= 0 && r <= 6 && c >= 0 && c <= 6) && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setF(rr, cc, on);
        }
      };
      finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
      var ac = alignCoords(ver), r, c;
      for (var ai = 0; ai < ac.length; ai++) for (var aj = 0; aj < ac.length; aj++) {
        var ar = ac[ai], acc = ac[aj];
        if ((ar === 6 && acc === 6) || (ar === 6 && acc === size - 7) || (ar === size - 7 && acc === 6)) continue;
        for (r = -2; r <= 2; r++) for (c = -2; c <= 2; c++) setF(ar + r, acc + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
      }
      for (k = 8; k < size - 8; k++) { setF(6, k, k % 2 === 0); setF(k, 6, k % 2 === 0); }
      setF(size - 8, 8, 1);
      for (k = 0; k < 9; k++) { fn[8][k] = 1; fn[k][8] = 1; }
      for (k = 0; k < 8; k++) { fn[8][size - 1 - k] = 1; fn[size - 1 - k][8] = 1; }
      if (ver >= 7) {
        var rem = ver;
        for (k = 0; k < 12; k++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
        var vb = (ver << 12) | rem;
        for (k = 0; k < 18; k++) {
          var bit = (vb >>> k) & 1, a1 = size - 11 + (k % 3), b1 = Math.floor(k / 3);
          setF(a1, b1, bit); setF(b1, a1, bit);
        }
      }
      var bitIdx = 0, totalBits = cw.length * 8;
      for (var right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        var up = ((right + 1) & 2) === 0;
        for (var step = 0; step < size; step++) {
          var row = up ? (size - 1 - step) : step;
          for (var lr = 0; lr < 2; lr++) {
            var col = right - lr;
            if (!fn[row][col]) {
              mat[row][col] = bitIdx < totalBits ? ((cw[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) : 0;
              bitIdx++;
            }
          }
        }
      }
      var best = null, bestScore = Infinity, bestMask = 0;
      for (var m = 0; m < 8; m++) {
        var cand = mat.map(function (rw) { return Int8Array.from(rw); });
        for (r = 0; r < size; r++) for (c = 0; c < size; c++) if (!fn[r][c] && maskBit(m, r, c)) cand[r][c] ^= 1;
        applyFormat(cand, size, m);
        var sc = penalty(cand, size);
        if (sc < bestScore) { bestScore = sc; best = cand; bestMask = m; }
      }
      return { size: size, mat: best, version: ver, mask: bestMask };
    }
    function draw(canvas, text, scale) {
      var qr = encode(text);
      if (!qr || !canvas || !canvas.getContext) return qr;
      var qz = 4, sc = scale || Math.max(2, Math.floor(320 / (qr.size + 8)));
      var dim = (qr.size + qz * 2) * sc;
      canvas.width = dim; canvas.height = dim;
      var g = canvas.getContext("2d");
      if (!g) return qr;
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, dim, dim);
      g.fillStyle = "#06112b";
      for (var r = 0; r < qr.size; r++) for (var c = 0; c < qr.size; c++) if (qr.mat[r][c]) g.fillRect((c + qz) * sc, (r + qz) * sc, sc, sc);
      return qr;
    }
    return { encode: encode, draw: draw };
  })();

  /* ======================================================================
   * Custom Dive Builder Modal
   * ==================================================================== */
  var BUILDER_CSS = [
    ".fp-builder-back{position:fixed;inset:0;z-index:9999;background:rgba(2,6,20,.78);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:16px 10px}",
    ".fp-builder{width:100%;max-width:560px;background:var(--panel,rgba(7,16,40,.97));color:var(--ink,#eaf6ff);border:3px solid var(--rim,#4fd8ff);padding:14px;box-sizing:border-box;",
    "font-family:var(--mono,ui-monospace,Menlo,Consolas,monospace);box-shadow:0 0 0 2px #06112b,0 10px 30px rgba(0,0,0,.5)}",
    ".fp-builder h2{margin:0 0 8px;font-size:20px;color:var(--gold,#ffd36b);letter-spacing:.06em}",
    ".fp-builder label{display:block;font-size:12px;letter-spacing:.08em;margin:8px 0 3px;opacity:.9}",
    ".fp-builder input,.fp-builder textarea{width:100%;box-sizing:border-box;background:#03102a;color:var(--ink,#eaf6ff);border:2px solid #2a5d86;padding:8px;font-size:16px;font-family:inherit}",
    ".fp-builder textarea{min-height:44px;resize:vertical}",
    ".fp-builder .fp-row{border:2px dashed #2a5d86;padding:8px;margin:8px 0}",
    ".fp-builder .fp-row-head{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--gold,#ffd36b)}",
    ".fp-builder button{font-family:inherit;cursor:pointer;background:#0a2a4a;color:var(--ink,#eaf6ff);border:2px solid var(--rim,#4fd8ff);padding:9px 10px;font-size:14px}",
    ".fp-builder button:disabled{opacity:.45;cursor:default}",
    ".fp-builder button.fp-primary{background:#0d5a3a;border-color:#34f59a}",
    ".fp-builder .fp-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}",
    ".fp-builder .fp-tools{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}",
    ".fp-builder .fp-tools button{padding:6px 8px;font-size:12px}",
    ".fp-builder .fp-x{padding:2px 7px;font-size:12px;border-color:#ff7e7e;color:#ffb3b3}",
    ".fp-builder .fp-msg{min-height:18px;font-size:13px;margin-top:8px;color:var(--gold,#ffd36b)}",
    ".fp-builder .fp-share{margin-top:8px;font-size:12px}",
    ".fp-builder .fp-qr{display:flex;flex-direction:column;align-items:center;gap:6px;margin-top:8px}",
    ".fp-builder .fp-qr canvas{background:#fff;padding:8px;border:3px solid var(--rim,#4fd8ff);image-rendering:pixelated;max-width:300px;width:100%;height:auto}",
    ".fp-builder .fp-saved{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}",
    ".fp-builder .fp-saved button{font-size:12px;padding:5px 7px}",
    ".fp-builder .fp-head{display:flex;justify-content:space-between;align-items:center;gap:8px}",
    "@media (max-width:420px){.fp-builder .fp-actions{grid-template-columns:1fr}}"
  ].join("");

  var openModal = null, prevOverflow = "";

  function mk(doc, tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function closeBuilder() {
    if (openModal && openModal.parentNode) openModal.parentNode.removeChild(openModal);
    openModal = null;
    try { if (root.document && root.document.body) root.document.body.style.overflow = prevOverflow; } catch (e) {}
  }

  function openBuilder(opts) {
    opts = opts || {};
    var doc = root.document;
    if (!doc) return null;
    closeBuilder();
    if (!doc.getElementById("fpBuilderCss")) {
      var st = doc.createElement("style"); st.id = "fpBuilderCss"; st.textContent = BUILDER_CSS;
      (doc.head || doc.documentElement).appendChild(st);
    }
    var back = mk(doc, "div", "fp-builder-back");
    back.setAttribute("role", "dialog"); back.setAttribute("aria-modal", "true"); back.setAttribute("aria-label", "Custom Dive Builder");
    var box = mk(doc, "div", "fp-builder");
    back.appendChild(box);

    var head = mk(doc, "div", "fp-head");
    head.appendChild(mk(doc, "h2", null, "Custom Dive Builder"));
    var closeBtn = mk(doc, "button", "fp-x", "Close"); closeBtn.type = "button";
    head.appendChild(closeBtn);
    box.appendChild(head);
    box.appendChild(mk(doc, "div", null, "Write 3 to 10 of your own prompts, then play solo, host on the TV, or share a link. Your packs stay on your device."));

    var state = { rows: [], editId: null };
    box.appendChild(mk(doc, "label", null, "PACK TITLE"));
    state.title = mk(doc, "input"); state.title.type = "text"; state.title.maxLength = MAX_TITLE; state.title.placeholder = "Family Night";
    box.appendChild(state.title);

    var savedWrap = mk(doc, "div");
    box.appendChild(savedWrap);
    var rowsWrap = mk(doc, "div");
    var tools = mk(doc, "div", "fp-tools");
    var addBtn = mk(doc, "button", null, "+ Add prompt"); addBtn.type = "button";
    var exBtn = mk(doc, "button", null, "Load example pack"); exBtn.type = "button";
    tools.appendChild(addBtn); tools.appendChild(exBtn);

    var qrWrap = mk(doc, "div", "fp-qr"); qrWrap.hidden = true;
    var msg = mk(doc, "div", "fp-msg"); msg.setAttribute("role", "status");
    function setMsg(t) { msg.textContent = t || ""; }

    function addRow(q, a) {
      if (state.rows.length >= MAX_PROMPTS) return;
      var row = mk(doc, "div", "fp-row");
      var rh = mk(doc, "div", "fp-row-head");
      var num = mk(doc, "span");
      var rm = mk(doc, "button", "fp-x", "Remove"); rm.type = "button";
      rh.appendChild(num); rh.appendChild(rm);
      var qi = mk(doc, "textarea"); qi.rows = 2; qi.maxLength = MAX_Q; qi.placeholder = "Prompt, e.g. Name our dog's favorite toy";
      qi.value = q || "";
      var ai = mk(doc, "textarea"); ai.rows = 2; ai.placeholder = "Accepted answers, separated by commas";
      ai.value = Array.isArray(a) ? a.join(", ") : (a || "");
      row.appendChild(rh); row.appendChild(qi); row.appendChild(ai);
      var rec = { row: row, q: qi, a: ai, num: num };
      rm.onclick = function () {
        if (state.rows.length <= MIN_PROMPTS) { setMsg("A pack needs at least 3 prompts."); return; }
        state.rows = state.rows.filter(function (x) { return x !== rec; });
        if (row.parentNode) row.parentNode.removeChild(row);
        renumber();
      };
      state.rows.push(rec);
      rowsWrap.appendChild(row);
      renumber();
    }
    function renumber() {
      state.rows.forEach(function (r, i) { r.num.textContent = "PROMPT " + (i + 1); });
      addBtn.disabled = state.rows.length >= MAX_PROMPTS;
    }
    function fill(pack) {
      state.rows.forEach(function (r) { if (r.row.parentNode) r.row.parentNode.removeChild(r.row); });
      state.rows = [];
      state.title.value = pack && pack.title ? pack.title : "";
      var ps = pack && pack.prompts ? pack.prompts : [];
      ps.slice(0, MAX_PROMPTS).forEach(function (p) { addRow(p.q, p.al ? p.a.map(function (n, i) { return p.al[i] && p.al[i].length ? n + "|" + p.al[i].join("|") : n; }) : p.a); });
      while (state.rows.length < MIN_PROMPTS) addRow("", "");
      qrWrap.hidden = true;
    }
    if (root.FathomOllama) {
      box.appendChild(mk(doc, "label", null, "GENERATE WITH OLLAMA"));
      var topic = mk(doc, "input"); topic.type = "text"; topic.maxLength = 100; topic.placeholder = "Topic, e.g. 90s cartoons"; topic.id = "fpAiTopic"; topic.setAttribute("aria-label", "Topic for the generated pack");
      box.appendChild(topic);
      var aiTools = mk(doc, "div", "fp-tools");
      var aiBtn = mk(doc, "button", null, "Generate 5 prompts"); aiBtn.type = "button"; aiBtn.id = "fpAiBtn";
      var aiSet = mk(doc, "button", null, "Ollama settings"); aiSet.type = "button";
      aiTools.appendChild(aiBtn); aiTools.appendChild(aiSet); box.appendChild(aiTools);
      var aiMsg = mk(doc, "div", "fp-msg"); aiMsg.setAttribute("role", "status"); aiMsg.id = "fpAiMsg"; box.appendChild(aiMsg);
      aiSet.onclick = function () { root.FathomOllama.openSetup(); };
      aiBtn.onclick = function () {
        if (!cleanText(topic.value)) { aiMsg.textContent = "Type a topic first."; return; }
        if (!root.FathomOllama.ready()) { root.FathomOllama.openSetup(); return; }
        aiBtn.disabled = true;
        root.FathomOllama.generatePack(topic.value, 5, function (t) { aiMsg.textContent = t; }).then(function (r) {
          state.editId = null; fill(r.pack);
          aiMsg.textContent = "Ready." + (r.skipped ? " Skipped " + r.skipped + " that didn't work out." : "") + " Check the answers before you play, because AI models make mistakes.";
        }).catch(function (e) { aiMsg.textContent = root.FathomOllama.explain(e); }).then(function () { aiBtn.disabled = false; });
      };
    }
    box.appendChild(rowsWrap);
    box.appendChild(tools);

    var actions = mk(doc, "div", "fp-actions");
    var soloBtn = mk(doc, "button", "fp-primary", "Play Solo Now"); soloBtn.type = "button";
    var hostBtn = mk(doc, "button", "fp-primary", "Host in Multiplayer / TV Mode"); hostBtn.type = "button";
    var copyBtn = mk(doc, "button", null, "Copy Shareable Link"); copyBtn.type = "button";
    var qrBtn = mk(doc, "button", null, "Show QR Code"); qrBtn.type = "button";
    var saveBtn = mk(doc, "button", null, "Save Pack"); saveBtn.type = "button";
    [soloBtn, hostBtn, copyBtn, qrBtn, saveBtn].forEach(function (b) { actions.appendChild(b); });
    box.appendChild(actions);
    box.appendChild(msg);
    var shareOut = mk(doc, "input", "fp-share"); shareOut.type = "text"; shareOut.readOnly = true; shareOut.hidden = true; shareOut.setAttribute("aria-label", "Shareable link");
    box.appendChild(shareOut);
    var qrCanvas = mk(doc, "canvas"); qrCanvas.setAttribute("aria-label", "QR code for this custom pack");
    qrWrap.appendChild(qrCanvas);
    qrWrap.appendChild(mk(doc, "div", null, "Scan with a phone camera to open this custom pack."));
    box.appendChild(qrWrap);

    function readForm() {
      return { title: state.title.value, prompts: state.rows.map(function (r) { return { q: r.q.value, a: r.a.value }; }) };
    }
    function validated() {
      var f = readForm();
      var filled = f.prompts.filter(function (p) { return cleanText(p.q) || cleanText(p.a); });
      for (var i = 0; i < filled.length; i++) {
        if (!cleanText(filled[i].q)) { setMsg("Prompt " + (i + 1) + " needs a question."); return null; }
        if (!splitAnswers(filled[i].a).length) { setMsg("Prompt " + (i + 1) + " needs at least one accepted answer."); return null; }
      }
      if (filled.length < MIN_PROMPTS) { setMsg("Add at least 3 prompts with answers."); return null; }
      var p = normalizePack({ title: f.title, prompts: filled });
      if (!p) { setMsg("Please check your prompts and try again."); return null; }
      return p;
    }
    function payload(p) { return { pack: p, prompts: toFathomPrompts(p), shareUrl: makeShareUrl(p) }; }
    function remember(p) { var rec = savePack(p, state.editId); if (rec) state.editId = rec.id; }

    soloBtn.onclick = function () {
      var p = validated(); if (!p) return;
      remember(p);
      if (typeof opts.onPlaySolo === "function") { closeBuilder(); opts.onPlaySolo(p, payload(p)); }
      else setMsg("Pack ready: " + p.prompts.length + " prompts.");
    };
    hostBtn.onclick = function () {
      var p = validated(); if (!p) return;
      remember(p);
      if (typeof opts.onHostMultiplayer === "function") { closeBuilder(); opts.onHostMultiplayer(p, payload(p)); }
      else setMsg("Pack ready to host: " + p.prompts.length + " prompts.");
    };
    copyBtn.onclick = function () {
      var p = validated(); if (!p) return;
      var url = makeShareUrl(p);
      shareOut.hidden = false; shareOut.value = url;
      var done = function () { setMsg("Link copied! Send it to friends to play your pack."); };
      var fallback = function () { try { shareOut.focus(); shareOut.select(); if (doc.execCommand && doc.execCommand("copy")) done(); else setMsg("Copy the link below."); } catch (e) { setMsg("Copy the link below."); } };
      try {
        if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) root.navigator.clipboard.writeText(url).then(done, fallback);
        else fallback();
      } catch (e) { fallback(); }
    };
    qrBtn.onclick = function () {
      var p = validated(); if (!p) return;
      var url = makeShareUrl(p);
      var qr = QRCODE.draw(qrCanvas, url);
      qrWrap.hidden = !qr;
      setMsg(qr ? "" : "This pack is too large for a QR code. Use Copy Shareable Link instead.");
    };
    saveBtn.onclick = function () {
      var p = validated(); if (!p) return;
      remember(p);
      setMsg(state.editId ? "Saved! Find it under Your saved packs." : "Could not save on this device.");
      renderSaved();
    };
    addBtn.onclick = function () { addRow("", ""); };
    exBtn.onclick = function () { state.editId = null; fill(EXAMPLE_PACK); setMsg("Example pack loaded. Edit anything you like!"); };
    closeBtn.onclick = closeBuilder;
    back.addEventListener("click", function (ev) { if (ev.target === back) closeBuilder(); });
    back.addEventListener("keydown", function (ev) { if (ev.key === "Escape") closeBuilder(); });

    function renderSaved() {
      while (savedWrap.firstChild) savedWrap.removeChild(savedWrap.firstChild);
      var list = listSaved();
      if (!list.length) return;
      savedWrap.appendChild(mk(doc, "label", null, "YOUR SAVED PACKS"));
      var wrap = mk(doc, "div", "fp-saved");
      list.forEach(function (rec) {
        var pair = mk(doc, "span");
        var b = mk(doc, "button", null, rec.title + " (" + rec.prompts.length + ")"); b.type = "button";
        b.onclick = function () { state.editId = rec.id; fill(normalizePack(rec, { lenient: true })); setMsg("Loaded your saved pack. Edit it, then save again."); };
        var d = mk(doc, "button", "fp-x", "x"); d.type = "button"; d.setAttribute("aria-label", "Delete saved pack");
        d.onclick = function () { deleteSaved(rec.id); if (state.editId === rec.id) state.editId = null; renderSaved(); };
        pair.appendChild(b); pair.appendChild(d);
        wrap.appendChild(pair);
      });
      savedWrap.appendChild(wrap);
    }

    var initial = opts.pack ? normalizePack(opts.pack, { lenient: true }) : null;
    fill(initial);
    if (opts.packId) state.editId = opts.packId;
    renderSaved();
    prevOverflow = doc.body.style.overflow;
    doc.body.style.overflow = "hidden";
    doc.body.appendChild(back);
    openModal = back;
    try { state.title.focus(); } catch (e) {}
    return { close: closeBuilder, root: back, getPack: function () { return normalizePack(readForm(), { lenient: true }); } };
  }

  var api = {
    version: 1,
    boss: {
      ENDLESS_MODES: ENDLESS_MODES.slice(),
      AD_BOSS_NAMES: AD_BOSS_NAMES.slice(),
      isEndlessMode: isEndlessMode,
      isBossRound: isBossRound,
      getBossConfig: getBossConfig,
      playBossAlarm: playBossAlarm,
      renderBossBadge: renderBossBadge,
      injectCss: injectBossCss,
      CSS: BOSS_CSS
    },
    custom: {
      LS_KEY: LS_KEY,
      MIN_PROMPTS: MIN_PROMPTS,
      MAX_PROMPTS: MAX_PROMPTS,
      EXAMPLE_PACK: EXAMPLE_PACK,
      normalizePack: normalizePack,
      encodePack: encodePack,
      decodePack: decodePack,
      makeShareUrl: makeShareUrl,
      checkIncomingPackUrl: checkIncomingPackUrl,
      toFathomPrompt: toFathomPrompt,
      toFathomPrompts: toFathomPrompts,
      toRawEntry: toRawEntry,
      listSaved: listSaved,
      savePack: savePack,
      deleteSaved: deleteSaved,
      openBuilder: openBuilder,
      closeBuilder: closeBuilder,
      QR: QRCODE
    }
  };
  root.FathomPacks = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
