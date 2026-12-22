/* party_mechanics.js - Fathom Multiplayer Chaos Pack (Stage 1, staging only)
 * window.FathomParty: Sub Sabotage gadgets, Duplicate Answer Clash, Final Trench Wager.
 * Self-contained: no dependency on multiplayer.js. Depths in this module are METERS
 * (multiplayer.js stores points where depth meters = pts * 10).
 */
(function (root) {
  "use strict";

  // ---------- constants ----------
  var GADGETS = {
    mine:    { id: "mine",    name: "Sea Mine",     icon: "[*]", desc: "Stuns a rival for the first 6 seconds of the next round.", target: "rival" },
    ink:     { id: "ink",     name: "Squid Ink",    icon: "[~]", desc: "Splats ink on a rival's screen and hides their suggestions for a round.", target: "rival" },
    torpedo: { id: "torpedo", name: "Torpedo",      icon: "[>]", desc: "Knocks 150m off a rival's depth.", target: "rival" },
    shield:  { id: "shield",  name: "Sonar Shield", icon: "[O]", desc: "Deflects the next Sea Mine or Torpedo aimed at you.", target: "self" }
  };
  // After Dark (18+) reskins: same mechanics, different names and pixel art. Only used when afterDark is on.
  var GADGETS_AD = {
    mine:    { id: "mine",    name: "Chlamydia",      icon: "[*]", desc: "Infects a rival and stuns them for the first 6 seconds of the next round.", target: "rival" },
    ink:     { id: "ink",     name: "White Splatter", icon: "[~]", desc: "Splats white splatter on a rival's screen and hides their suggestions for a round.", target: "rival" },
    torpedo: { id: "torpedo", name: "Cigarette",      icon: "[>]", desc: "Flicks a lit cigarette at a rival and knocks 150m off their depth.", target: "rival" },
    shield:  { id: "shield",  name: "Shot Glass",     icon: "[U]", desc: "A splash of alcohol that blocks the next Chlamydia or Cigarette aimed at you.", target: "self" }
  };
  var adThemeOn = false; // module-wide After Dark flag (set by multiplayer.js)
  function isAD(opts) {
    if (opts && typeof opts === "object" && "afterDark" in opts) return !!opts.afterDark;
    if (opts === true) return true;
    return adThemeOn;
  }
  function gadgetsFor(ad) { return ad ? GADGETS_AD : GADGETS; }
  function setAfterDark(v) { adThemeOn = !!v; return adThemeOn; }
  var GADGET_IDS = ["mine", "ink", "torpedo", "shield"];
  var MAX_HELD = 2;
  var RARE_MAX_POP = 15;       // "rare answer" = popularity 15% or less (same scale as upgrades.js rarity)
  var STUN_MS = 6000;
  var TORPEDO_M = 150;
  var INK_TAPS = 3;
  var INK_AUTO_MS = 5000;
  var WAGER_PCTS = [0, 0.25, 0.5];

  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtM(m) { return Math.round(m).toLocaleString("en-US") + "m"; }
  function normAns(s) {
    return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }

  // =====================================================================
  // 1. SUB SABOTAGE
  // =====================================================================
  // state = {
  //   opts: { mineFullRound, startGadget: "random"|"mine", rng },
  //   players: { id: { id, name, team, held: [gadgetId], streak, shield, depthM|null } },
  //   order: [ids], pending: [ {from, target, gadget} ], effects: { id: {...} },
  //   events: [ TV animation events ], log: [ text lines ], seq
  // }
  function pickRandom(rng) {
    var r = typeof rng === "function" ? rng() : Math.random();
    if (!(r >= 0 && r < 1)) r = 0;
    return GADGET_IDS[Math.floor(r * GADGET_IDS.length)];
  }

  function initState(players, opts) {
    opts = opts || {};
    var st = {
      opts: { mineFullRound: !!opts.mineFullRound, startGadget: opts.startGadget === "mine" ? "mine" : "random", rng: opts.rng },
      players: {}, order: [], pending: [], effects: {}, events: [], log: [], seq: 0, roundNo: 0
    };
    (players || []).forEach(function (p, i) {
      var id = String(p && p.id != null ? p.id : "p" + i);
      var held = [st.opts.startGadget === "mine" ? "mine" : pickRandom(st.opts.rng)];
      var depthM = null;
      if (p && typeof p.depthM === "number") depthM = p.depthM;
      else if (p && typeof p.pts === "number") depthM = p.pts * 10;
      st.players[id] = { id: id, name: (p && p.name) || id, team: (p && p.team) || null, held: held, streak: 0, shield: false, depthM: depthM };
      st.order.push(id);
      st.effects[id] = freshEffects();
    });
    return st;
  }
  function freshEffects() { return { mine: null, ink: null, torpedoHits: [], deflected: [] }; }

  function getPlayer(st, id) { return st && st.players ? st.players[String(id)] || null : null; }

  function giveGadget(st, pl, reason) {
    if (pl.held.length >= MAX_HELD) return null;
    var g = pickRandom(st.opts.rng);
    pl.held.push(g);
    return { playerId: pl.id, gadget: g, reason: reason };
  }

  // roundResult: { pts (final round points, >0 means a right answer), answerName, pop | rarity,
  //                clashed, prompt (optional Fathom prompt object to look up pop by answerName) }
  function rarityOf(rr) {
    if (!rr) return null;
    if (typeof rr.pop === "number") return rr.pop;
    if (typeof rr.rarity === "number") return rr.rarity;
    if (rr.prompt && Array.isArray(rr.prompt.answers) && rr.answerName) {
      for (var i = 0; i < rr.prompt.answers.length; i++) {
        var a = rr.prompt.answers[i];
        if (a && a.name === rr.answerName && typeof a.pop === "number") return a.pop;
      }
    }
    return null;
  }

  function awardGadgetIfEarned(state, playerId, roundResult) {
    var pl = getPlayer(state, playerId);
    var out = { awarded: [], streak: pl ? pl.streak : 0, rare: false, correct: false };
    if (!pl) return out;
    var rr = roundResult || {};
    var correct = !rr.clashed && ((typeof rr.pts === "number" && rr.pts > 0) || (!("pts" in rr) && !!rr.answerName));
    out.correct = correct;
    pl.streak = correct ? pl.streak + 1 : 0;
    out.streak = pl.streak;
    if (!correct) return out;
    var rar = rarityOf(rr);
    out.rare = rar !== null && rar <= RARE_MAX_POP;
    var streakHit = pl.streak > 0 && pl.streak % 2 === 0;
    // one gadget per round at most, even if both rare and streak trigger together
    if (out.rare || streakHit) {
      var g = giveGadget(state, pl, out.rare ? "rare" : "streak");
      if (g) out.awarded.push(g);
      else out.full = true;
    }
    return out;
  }

  // Queue a gadget use during the reveal window. Nothing is resolved until resolveGadgets().
  function useGadget(state, fromId, targetId, gadgetId) {
    var from = getPlayer(state, fromId);
    var g = GADGETS[gadgetId];
    if (!from) return { ok: false, reason: "unknown-player" };
    if (!g) return { ok: false, reason: "unknown-gadget" };
    var idx = from.held.indexOf(gadgetId);
    if (idx < 0) return { ok: false, reason: "not-held" };
    if (state.pending.some(function (a) { return a.from === from.id; })) return { ok: false, reason: "already-used" };
    var target;
    if (gadgetId === "shield") {
      target = from;
      if (from.shield) return { ok: false, reason: "shield-already-up" };
    } else {
      target = getPlayer(state, targetId);
      if (!target) return { ok: false, reason: "unknown-target" };
      if (target.id === from.id) return { ok: false, reason: "no-self-target" };
    }
    from.held.splice(idx, 1);
    var action = { from: from.id, target: target.id, gadget: gadgetId, seq: state.seq++ };
    state.pending.push(action);
    return { ok: true, queued: action };
  }

  // Resolve all queued gadgets: shields go up first (so tap order never matters), then attacks.
  // depthOf(id) / optional depths: current depth in meters for each player (torpedo uses it).
  // Returns { results: [...], depths: {id: meters}, events: [...] }
  function resolveGadgets(state, depths) {
    var results = [], newEvents = [];
    var d = {};
    state.order.forEach(function (id) {
      var pl = state.players[id];
      if (depths && typeof depths[id] === "number") d[id] = depths[id];
      else if (typeof pl.depthM === "number") d[id] = pl.depthM;
      else d[id] = 0;
    });
    var pend = state.pending.slice();
    state.pending = [];
    function ev(kind, from, target, extra) {
      var e = Object.assign({ kind: kind, from: from, target: target, seq: state.seq++ }, extra || {});
      state.events.push(e); newEvents.push(e); return e;
    }
    // shields first
    pend.filter(function (a) { return a.gadget === "shield"; }).forEach(function (a) {
      var pl = state.players[a.from];
      pl.shield = true;
      results.push({ from: a.from, target: a.from, gadget: "shield", outcome: "shield-up" });
      ev("shield", a.from, a.from);
      state.log.push(pl.name + (state.afterDark ? " knocked back a Shot Glass." : " raised a Sonar Shield."));
    });
    pend.filter(function (a) { return a.gadget !== "shield"; }).forEach(function (a) {
      var tgt = state.players[a.target], src = state.players[a.from];
      var fx = state.effects[a.target];
      var blockable = a.gadget === "mine" || a.gadget === "torpedo";
      if (blockable && tgt.shield) {
        tgt.shield = false;
        fx.deflected.push({ gadget: a.gadget, from: a.from });
        results.push({ from: a.from, target: a.target, gadget: a.gadget, outcome: "deflected" });
        ev(a.gadget, a.from, a.target, { deflected: true });
        ev("deflect", a.from, a.target, { gadget: a.gadget });
        state.log.push(tgt.name + (state.afterDark ? "'s Shot Glass splash blocked " : "'s Sonar Shield deflected ") + src.name + "'s " + gadgetsFor(state.afterDark)[a.gadget].name + "!");
        return;
      }
      if (a.gadget === "mine") {
        fx.mine = { from: a.from, fullRound: !!state.opts.mineFullRound };
        results.push({ from: a.from, target: a.target, gadget: "mine", outcome: "hit", fullRound: fx.mine.fullRound });
        ev("mine", a.from, a.target);
        state.log.push(src.name + (state.afterDark ? " gave Chlamydia to " : " dropped a Sea Mine on ") + tgt.name + ".");
      } else if (a.gadget === "ink") {
        fx.ink = { from: a.from };
        results.push({ from: a.from, target: a.target, gadget: "ink", outcome: "hit" });
        ev("ink", a.from, a.target);
        state.log.push(src.name + (state.afterDark ? " hit " + tgt.name + " with White Splatter." : " splashed Squid Ink on " + tgt.name + "."));
      } else if (a.gadget === "torpedo") {
        var before = d[a.target];
        var after = Math.max(0, before - TORPEDO_M);
        d[a.target] = after;
        var lost = before - after;
        fx.torpedoHits.push({ from: a.from, lostM: lost });
        results.push({ from: a.from, target: a.target, gadget: "torpedo", outcome: "hit", lostM: lost, depthBefore: before, depthAfter: after });
        ev("torpedo", a.from, a.target, { lostM: lost });
        state.log.push(src.name + (state.afterDark ? " flicked a Cigarette at " : " fired a Torpedo at ") + tgt.name + " (-" + Math.round(lost) + "m).");
      }
    });
    state.order.forEach(function (id) { state.players[id].depthM = d[id]; });
    return { results: results, depths: d, events: newEvents };
  }

  function getActiveEffectsForRound(state, playerId) {
    var id = String(playerId);
    var fx = (state.effects && state.effects[id]) || freshEffects();
    var pl = getPlayer(state, id);
    var stunned = !!fx.mine;
    var full = stunned && !!fx.mine.fullRound;
    return {
      stunned: stunned,
      stunFullRound: full,
      stunMs: stunned ? (full ? Infinity : STUN_MS) : 0,
      stunLabel: stunned ? (full ? "STUNNED BY " + (state.afterDark ? "CHLAMYDIA" : "SEA MINE") + ": WHOLE ROUND" : "STUNNED BY " + (state.afterDark ? "CHLAMYDIA" : "SEA MINE") + ": 6s") : "",
      afterDark: !!state.afterDark,
      inked: !!fx.ink,
      hideAutocomplete: !!fx.ink,
      torpedoHits: fx.torpedoHits.slice(),
      torpedoLossM: fx.torpedoHits.reduce(function (s, h) { return s + h.lostM; }, 0),
      deflected: fx.deflected.slice(),
      shieldUp: !!(pl && pl.shield)
    };
  }

  // Call at the end of each round (after the reveal). Round effects expire; an unused shield stays up.
  function clearRoundEffects(state) {
    state.order.forEach(function (id) { state.effects[id] = freshEffects(); });
    state.events = [];
    state.roundNo++;
    return state;
  }

  // Stun countdown helper: elapsedMs since the answer phase began.
  function stunStatus(effect, elapsedMs, opts) {
    var who = ((effect && effect.afterDark) || isAD(opts)) ? "CHLAMYDIA" : "SEA MINE";
    if (!effect || !effect.stunned) return { locked: false, leftMs: 0, label: "" };
    if (effect.stunFullRound) return { locked: true, leftMs: Infinity, label: "STUNNED BY " + who + ": WHOLE ROUND" };
    var left = Math.max(0, STUN_MS - (elapsedMs || 0));
    return { locked: left > 0, leftMs: left, label: left > 0 ? "STUNNED BY " + who + ": " + Math.ceil(left / 1000) + "s" : "" };
  }

  // =====================================================================
  // 2. DUPLICATE ANSWER CLASH
  // =====================================================================
  // entries: [{ id, name, canonical | answerName, pts, ... }]
  function resolveClashes(entries, opts) {
    opts = opts || {};
    var list = (entries || []).map(function (e) { return Object.assign({}, e, { clashed: false, clashWith: [] }); });
    if (!opts.clashEnabled) return { entries: list, clashes: [], summary: [] };
    var groups = new Map();
    list.forEach(function (e, i) {
      var canon = e.canonical != null ? e.canonical : e.answerName;
      var key = normAns(canon);
      var matched = key !== "" && (typeof e.pts !== "number" || e.pts > 0 || (typeof e.origPts === "number" && e.origPts > 0));
      if (!matched) return;
      if (!groups.has(key)) groups.set(key, { key: key, canonical: String(canon), idx: [] });
      groups.get(key).idx.push(i);
    });
    var clashes = [], summary = [];
    groups.forEach(function (g) {
      if (g.idx.length < 2) return;
      var ids = g.idx.map(function (i) { return list[i].id; });
      g.idx.forEach(function (i) {
        var e = list[i];
        if (typeof e.origPts !== "number") e.origPts = e.pts;
        e.pts = 0;
        e.clashed = true;
        e.clashWith = ids.filter(function (x) { return x !== e.id; });
      });
      var names = g.idx.map(function (i) { return list[i].name; });
      clashes.push({ canonical: g.canonical, ids: ids, names: names, count: ids.length });
      summary.push("CLASH! Same answer! " + names.join(", ") + " all said " + g.canonical + ".");
    });
    return { entries: list, clashes: clashes, summary: summary };
  }

  // =====================================================================
  // 3. FINAL TRENCH WAGER
  // =====================================================================
  function initWagers(opts) {
    opts = opts || {};
    return { enabled: opts.wagerEnabled !== false, rounds: opts.rounds, wagers: {}, locked: false };
  }
  function isEndlessRounds(rounds) { return !rounds || rounds === "endless" || rounds === 0; }
  // roundIdx is 0-based (multiplayer.js LR.roundIdx / PP.roundIdx). Wager happens right before the last round.
  function isWagerRound(wstate, roundIdx, totalRounds) {
    var total = totalRounds != null ? totalRounds : wstate.rounds;
    if (!wstate.enabled || isEndlessRounds(total)) return false;
    return roundIdx === total - 1;
  }
  function normPct(pct) {
    var p = Number(pct);
    if (p > 1) p = p / 100; // accept 25 / 50 as well as 0.25 / 0.5
    for (var i = 0; i < WAGER_PCTS.length; i++) if (Math.abs(WAGER_PCTS[i] - p) < 1e-9) return WAGER_PCTS[i];
    return null;
  }
  function setWager(state, playerId, pct) {
    if (!state.enabled) return { ok: false, reason: "disabled" };
    if (state.locked) return { ok: false, reason: "locked" };
    var p = normPct(pct);
    if (p === null) return { ok: false, reason: "bad-pct" };
    state.wagers[String(playerId)] = p;
    return { ok: true, pct: p };
  }
  function getWager(state, playerId) {
    var v = state.wagers[String(playerId)];
    return typeof v === "number" ? v : 0;
  }
  // currentDepth: meters BEFORE the final round points are added. roundPts: final round points
  // (0 for a miss or a clash). Returns the depth change from the wager only.
  function applyFinalWager(state, playerId, currentDepth, roundPts) {
    var depth = Math.max(0, Number(currentDepth) || 0);
    var pct = state && state.enabled ? getWager(state, playerId) : 0;
    var amount = Math.round(depth * pct);
    var won = Number(roundPts) > 0;
    var delta = pct === 0 ? 0 : (won ? amount : -amount);
    var newDepth = Math.max(0, depth + delta);
    return { playerId: String(playerId), pct: pct, amount: amount, delta: newDepth - depth, won: won, depthBefore: depth, depthAfter: newDepth };
  }

  // =====================================================================
  // 4. TV CANVAS OVERLAY
  // =====================================================================
  // subs: [{ id?, name?, x, y, color? }]  x,y in the same pixel space as ctx (center of each sub).
  // If subs lack id, they are matched to state.order by index; if they lack name, by name.
  var FX_MS = { mine: 2200, torpedo: 1800, ink: 2600, shield: 999999, deflect: 1600 };
  var tvClock = { start: null };

  function subFor(state, subs, id) {
    var i;
    for (i = 0; i < subs.length; i++) if (subs[i] && subs[i].id != null && String(subs[i].id) === id) return subs[i];
    var pl = state.players[id];
    if (pl) for (i = 0; i < subs.length; i++) if (subs[i] && subs[i].name && String(subs[i].name).toLowerCase() === String(pl.name).toLowerCase()) return subs[i];
    var k = state.order.indexOf(id);
    return k >= 0 && subs[k] ? subs[k] : null;
  }
  function px(ctx, x, y, w, h, col) { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
  function ring(ctx, cx, cy, r, col, thick) {
    ctx.fillStyle = col;
    var step = 2;
    for (var a = 0; a < Math.PI * 2; a += step / Math.max(4, r)) {
      ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), thick || 2, thick || 2);
    }
  }
  function label(ctx, text, x, y, col, size) {
    ctx.save();
    ctx.font = "700 " + (size || 12) + "px Silkscreen, 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "#02060f"; ctx.fillText(text, Math.round(x) + 1, Math.round(y) + 1);
    ctx.fillStyle = col; ctx.fillText(text, Math.round(x), Math.round(y));
    ctx.restore();
  }
  function drawMine(ctx, x, y, t) {
    var s = 3;
    for (var a = 0; a < 8; a++) {
      var ang = a * Math.PI / 4;
      px(ctx, x + Math.cos(ang) * 11 - 1, y + Math.sin(ang) * 11 - 1, 3, 3, "#1a1f2b");
    }
    px(ctx, x - 6, y - 6, 12, 12, "#2b3242");
    px(ctx, x - 7, y - 3, 14, 6, "#2b3242");
    px(ctx, x - 3, y - 7, 6, 14, "#2b3242");
    px(ctx, x - 4, y - 4, 3, 3, "#6b7690");
    if ((t / 180 | 0) % 2) px(ctx, x + 1, y - 9, 2, 2, "#ff4d5a");
  }
  function drawExplosion(ctx, x, y, p) {
    var r = 6 + p * 26;
    var cols = ["#fff6c2", "#ffd36b", "#ff934f", "#ff4d5a"];
    for (var i = 0; i < 12; i++) {
      var ang = i * Math.PI / 6 + p;
      var rr = r * (0.7 + 0.3 * ((i % 3) / 2));
      px(ctx, x + Math.cos(ang) * rr - 2, y + Math.sin(ang) * rr - 2, 4, 4, cols[Math.min(3, (p * 4 | 0) + (i % 2))]);
    }
    if (p < 0.35) { px(ctx, x - 6, y - 6, 12, 12, "#ffffff"); }
  }
  function drawTorpedo(ctx, x, y, dx, dy) {
    var horiz = Math.abs(dx) >= Math.abs(dy);
    var dir = horiz ? (dx >= 0 ? 1 : -1) : (dy >= 0 ? 1 : -1);
    ctx.save();
    ctx.shadowColor = "#ffd36b"; ctx.shadowBlur = 8;
    if (horiz) {
      px(ctx, x - 7, y - 2, 14, 4, "#ffd36b");
      px(ctx, x + dir * 7 - (dir > 0 ? 0 : 3), y - 2, 3, 4, "#ff5c3a");
      px(ctx, x - dir * 9 - (dir > 0 ? 2 : 0), y - 1, 3, 2, "#9fe8ff");
    } else {
      px(ctx, x - 2, y - 7, 4, 14, "#ffd36b");
      px(ctx, x - 2, y + dir * 7 - (dir > 0 ? 0 : 3), 4, 3, "#ff5c3a");
    }
    ctx.restore();
  }
  function drawInk(ctx, x, y, p, now) {
    var blobs = [[0, 0, 16], [-14, 6, 10], [13, -5, 11], [6, 12, 9], [-8, -11, 8], [16, 9, 7]];
    var grow = Math.min(1, p * 4);
    var fade = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = 0.88 * fade;
    blobs.forEach(function (b, i) {
      var wob = Math.sin(now / 300 + i) * 1.5;
      var r = b[2] * grow;
      px(ctx, x + b[0] - r + wob, y + b[1] - r * 0.7, r * 2, r * 1.4, i % 2 ? "#0a0614" : "#140b22");
    });
    ctx.restore();
  }
  // ---------- After Dark TV art ----------
  function drawGerm(ctx, x, y, t) {
    var pulse = (t / 160 | 0) % 2;
    ctx.save();
    ctx.shadowColor = pulse ? "#7dff3f" : "#ff3fb4"; ctx.shadowBlur = 10;
    for (var a = 0; a < 8; a++) {
      var ang = a * Math.PI / 4 + (t / 900);
      var ex = x + Math.cos(ang) * 10, ey = y + Math.sin(ang) * 10;
      px(ctx, x + Math.cos(ang) * 6, y + Math.sin(ang) * 6, 2, 2, "#39d353");
      px(ctx, ex - 1, ey - 1, 3, 3, a % 2 ? "#ff3fb4" : "#7dff3f");
    }
    px(ctx, x - 5, y - 6, 10, 12, "#39d353");
    px(ctx, x - 6, y - 5, 12, 10, "#39d353");
    px(ctx, x - 4, y - 4, 3, 3, "#d8ffb0");
    px(ctx, x - 3, y - 2, 2, 3, "#12041a");
    px(ctx, x + 2, y - 2, 2, 3, "#12041a");
    px(ctx, x - 2, y + 3, 5, 1, "#12041a");
    ctx.restore();
  }
  function drawGermBurst(ctx, x, y, p) {
    var r = 6 + p * 26;
    var cols = ["#eaffd0", "#7dff3f", "#ff3fb4", "#39d353"];
    for (var i = 0; i < 12; i++) {
      var ang = i * Math.PI / 6 + p;
      var rr = r * (0.7 + 0.3 * ((i % 3) / 2));
      px(ctx, x + Math.cos(ang) * rr - 2, y + Math.sin(ang) * rr - 2, 4, 4, cols[Math.min(3, (p * 4 | 0) + (i % 2))]);
    }
    if (p < 0.35) { px(ctx, x - 6, y - 6, 12, 12, "#ffffff"); }
  }
  function drawCigarette(ctx, x, y, dx, dy, now) {
    var horiz = Math.abs(dx) >= Math.abs(dy);
    var dir = horiz ? (dx >= 0 ? 1 : -1) : (dy >= 0 ? 1 : -1);
    ctx.save();
    if (horiz) {
      px(ctx, x - dir * 9 - (dir > 0 ? 0 : 4), y - 2, 4, 4, "#d9a35b");   // tan filter
      px(ctx, x - 6, y - 2, 12, 4, "#f7f7f2");                             // white paper
      px(ctx, x + dir * 6 - (dir > 0 ? 0 : 3), y - 2, 3, 4, (now / 90 | 0) % 2 ? "#ff7a1a" : "#ffb347"); // ember
      px(ctx, x + dir * 8 - (dir > 0 ? 0 : 1), y - 1, 1, 2, "#fff1b0");
      for (var b = 1; b <= 4; b++) {
        var sx = x - dir * (10 + b * 5), sy = y - 3 - b * 3 + ((b + (now / 120 | 0)) % 2) * 2;
        px(ctx, sx, sy, 2 + (b >> 1), 2 + (b >> 1), "rgba(225,225,230," + (0.7 - b * 0.13).toFixed(2) + ")");
      }
    } else {
      px(ctx, x - 2, y - dir * 9 - (dir > 0 ? 0 : 4), 4, 4, "#d9a35b");
      px(ctx, x - 2, y - 6, 4, 12, "#f7f7f2");
      px(ctx, x - 2, y + dir * 6 - (dir > 0 ? 0 : 3), 4, 3, (now / 90 | 0) % 2 ? "#ff7a1a" : "#ffb347");
      for (var c = 1; c <= 4; c++) px(ctx, x + ((c + (now / 120 | 0)) % 2) * 2 - 1, y - dir * (10 + c * 5), 2, 2, "rgba(225,225,230," + (0.7 - c * 0.13).toFixed(2) + ")");
    }
    ctx.restore();
  }
  function drawWhiteSplatter(ctx, x, y, p, now) {
    var blobs = [[0, 0, 16], [-14, 6, 10], [13, -5, 11], [6, 12, 9], [-8, -11, 8], [16, 9, 7], [-18, -4, 5], [3, -15, 5]];
    var grow = Math.min(1, p * 4);
    var fade = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = 0.92 * fade;
    blobs.forEach(function (b, i) {
      var wob = Math.sin(now / 300 + i) * 1.5;
      var r = b[2] * grow;
      px(ctx, x + b[0] - r + wob + 1, y + b[1] - r * 0.7 + 1, r * 2, r * 1.4, "rgba(190,185,175,.85)");
      px(ctx, x + b[0] - r + wob, y + b[1] - r * 0.7, r * 2, r * 1.4, i % 2 ? "#ffffff" : "#f4f2ec");
    });
    ctx.restore();
  }
  function drawShotGlass(ctx, x, y, s) {
    // small pixel shot glass with amber liquor
    px(ctx, x - 4 * s, y - 5 * s, 8 * s, 10 * s, "rgba(210,240,255,.55)");
    px(ctx, x - 3 * s, y - 1 * s, 6 * s, 5 * s, "#e8a32a");
    px(ctx, x - 3 * s, y - 1 * s, 6 * s, 1 * s, "#ffd98a");
    px(ctx, x - 4 * s, y + 4 * s, 8 * s, 2 * s, "rgba(230,245,255,.85)");
    px(ctx, x - 3 * s, y - 4 * s, 1 * s, 3 * s, "#ffffff");
  }
  function drawShotAura(ctx, x, y, now) {
    var pulse = Math.sin(now / 260) * 2;
    ctx.save();
    ctx.shadowColor = "#ffb52e"; ctx.shadowBlur = 10;
    ring(ctx, x, y, 20 + pulse, "rgba(255,181,46,.95)", 2);
    ring(ctx, x, y, 24 + pulse, "rgba(255,214,110,.5)", 2);
    for (var i = 0; i < 6; i++) {
      var ang = i * Math.PI / 3 + now / 700;
      px(ctx, x + Math.cos(ang) * (27 + pulse), y + Math.sin(ang) * (27 + pulse), 2, 2, i % 2 ? "#ffd98a" : "#e8a32a");
    }
    drawShotGlass(ctx, x, y - 30, 1);
    ctx.restore();
  }

  function drawShield(ctx, x, y, now) {
    var pulse = Math.sin(now / 260) * 2;
    ctx.save();
    ctx.shadowColor = "#4ffcff"; ctx.shadowBlur = 10;
    ring(ctx, x, y, 20 + pulse, "rgba(79,252,255,.95)", 2);
    ring(ctx, x, y, 24 + pulse, "rgba(79,216,255,.45)", 2);
    ctx.restore();
  }

  // drawTVEffects(ctx, w, h, subs, now, state?)  state defaults to the last state passed to setActiveState/initState
  var activeState = null;
  function setActiveState(st) { activeState = st; tvClock.start = null; }
  function drawTVEffects(ctx, w, h, subs, now, state, opts) {
    var st = state || activeState;
    if (!ctx || !st || !subs || !subs.length) return;
    var ad = (opts && typeof opts === "object" && "afterDark" in opts) ? !!opts.afterDark : (st.afterDark != null ? !!st.afterDark : adThemeOn);
    now = typeof now === "number" ? now : Date.now();
    if (tvClock.start == null || now < tvClock.start) tvClock.start = now;
    var t = now - tvClock.start;
    ctx.save();
    // persistent shield rings
    st.order.forEach(function (id) {
      if (!st.players[id].shield) return;
      var s = subFor(st, subs, id);
      if (s) { if (ad) drawShotAura(ctx, s.x, s.y, now); else drawShield(ctx, s.x, s.y, now); }
    });
    // persistent mine markers on stunned subs
    st.order.forEach(function (id) {
      var fx = st.effects[id];
      if (fx && fx.mine) {
        var s = subFor(st, subs, id);
        if (s) { if (ad) drawGerm(ctx, s.x + 18, s.y - 12, now); else drawMine(ctx, s.x + 18, s.y - 12, now); }
      }
    });
    st.events.forEach(function (e, i) {
      var start = (e._t0 == null) ? (e._t0 = t + i * 250) : e._t0;
      var age = t - start;
      var dur = FX_MS[e.kind] || 2000;
      if (e.kind === "shield") return;
      if (age < 0 || age > dur) return;
      var p = age / dur;
      var tgt = subFor(st, subs, e.target), src = subFor(st, subs, e.from);
      if (!tgt) return;
      if (e.kind === "mine") {
        if (e.deflected) { if (ad) drawGerm(ctx, tgt.x + 18 - p * 30, tgt.y - 12 - p * 20, now); else drawMine(ctx, tgt.x + 18 - p * 30, tgt.y - 12 - p * 20, now); return; }
        if (p < 0.45) {
          var q = p / 0.45;
          var sx = src ? src.x : tgt.x, sy = src ? src.y - 10 : -10;
          var mx = sx + (tgt.x + 18 - sx) * q, my = sy + (tgt.y - 12 - sy) * q - Math.sin(q * Math.PI) * 30;
          if (ad) drawGerm(ctx, mx, my, now); else drawMine(ctx, mx, my, now);
        } else {
          if (ad) drawGermBurst(ctx, tgt.x + 6, tgt.y, (p - 0.45) / 0.55); else drawExplosion(ctx, tgt.x + 6, tgt.y, (p - 0.45) / 0.55);
          if (p < 0.9) { if (ad) label(ctx, "CHLAMYDIA!", tgt.x, tgt.y - 30, "#7dff3f", 11); else label(ctx, "SEA MINE!", tgt.x, tgt.y - 30, "#ff934f", 11); }
        }
      } else if (e.kind === "torpedo") {
        var ax = src ? src.x : 0, ay = src ? src.y : tgt.y;
        var dx = tgt.x - ax, dy = tgt.y - ay;
        if (p < 0.7 && !e.deflected) {
          var q2 = p / 0.7;
          if (ad) drawCigarette(ctx, ax + dx * q2, ay + dy * q2, dx, dy, now); else drawTorpedo(ctx, ax + dx * q2, ay + dy * q2, dx, dy);
          for (var b = 1; ad ? false : b <= 3; b++) px(ctx, ax + dx * q2 - Math.sign(dx || 1) * b * 6, ay + dy * q2 + ((b + (now / 90 | 0)) % 2) * 2 - 1, 2, 2, "rgba(190,235,255,.7)");
        } else if (p < 0.7 && e.deflected) {
          var q3 = p / 0.7;
          if (ad) drawCigarette(ctx, ax + dx * q3 * 0.8, ay + dy * q3 * 0.8, dx, dy, now); else drawTorpedo(ctx, ax + dx * q3 * 0.8, ay + dy * q3 * 0.8, dx, dy);
        } else if (!e.deflected) {
          drawExplosion(ctx, tgt.x, tgt.y, (p - 0.7) / 0.3);
          label(ctx, "-" + Math.round(e.lostM != null ? e.lostM : TORPEDO_M) + "m", tgt.x, tgt.y - 32 - (p - 0.7) * 30, "#ff5c8a", 13);
        }
      } else if (e.kind === "ink") {
        if (ad) drawWhiteSplatter(ctx, tgt.x, tgt.y, p, now); else drawInk(ctx, tgt.x, tgt.y, p, now);
        if (p > 0.15 && p < 0.8) { if (ad) label(ctx, "WHITE SPLATTER!", tgt.x, tgt.y - 30, "#ffffff", 11); else label(ctx, "SQUID INK!", tgt.x, tgt.y - 30, "#c9a8ff", 11); }
      } else if (e.kind === "deflect" && ad) {
        ring(ctx, tgt.x, tgt.y, 22 + p * 16, "rgba(255,200,90," + (1 - p).toFixed(2) + ")", 3);
        label(ctx, "BLOCKED!", tgt.x, tgt.y - 34 - p * 14, "#ffd98a", 13);
      } else if (e.kind === "deflect") {
        ring(ctx, tgt.x, tgt.y, 22 + p * 16, "rgba(160,255,255," + (1 - p).toFixed(2) + ")", 3);
        label(ctx, "DEFLECTED!", tgt.x, tgt.y - 34 - p * 14, "#7cf9ff", 13);
      }
    });
    ctx.restore();
  }

  // =====================================================================
  // 5. PHONE / UI HELPERS
  // =====================================================================
  var stylesDone = false;
  function ensureStyles() {
    if (stylesDone || typeof document === "undefined") return;
    stylesDone = true;
    var css = [
      ".fp-ink{position:absolute;inset:0;z-index:50;display:flex;align-items:flex-end;justify-content:center;touch-action:manipulation;cursor:pointer;overflow:hidden;background:radial-gradient(ellipse at 30% 30%,#140b22 0%,#0a0614 45%,#05030a 100%)}",
      ".fp-ink .fp-ink-blob{position:absolute;background:#0d0818;border-radius:40% 60% 55% 45%}",
      ".fp-ink .fp-ink-tip{position:relative;margin:0 0 22px;padding:8px 12px;background:rgba(255,255,255,.08);border:2px solid #c9a8ff;color:#efe6ff;font:700 12px var(--pixel,monospace);text-align:center}",
      ".fp-gadgets{display:flex;flex-direction:column;gap:8px}",
      ".fp-g-row{display:flex;flex-wrap:wrap;gap:6px}",
      ".fp-g-btn{font:700 12px var(--pixel,monospace);padding:8px 10px;border:2px solid var(--rim,#2a4a7a);background:#06122b;color:var(--ink,#e8f4ff);cursor:pointer}",
      ".fp-g-btn.active{border-color:#ffd36b;color:#ffd36b}",
      ".fp-g-btn:disabled{opacity:.45;cursor:default}",
      ".fp-g-desc{font-size:12px;color:var(--dim,#9fb3d1)}",
      ".fp-wager{display:flex;flex-direction:column;gap:8px}",
      ".fp-w-row{display:flex;gap:6px;flex-wrap:wrap}",
      ".fp-w-btn{flex:1;min-width:90px;font:700 12px var(--pixel,monospace);padding:10px 6px;border:2px solid var(--rim,#2a4a7a);background:#06122b;color:var(--ink,#e8f4ff);cursor:pointer}",
      ".fp-w-btn small{display:block;font:500 11px var(--mono,monospace);margin-top:4px;color:var(--dim,#9fb3d1)}",
      ".fp-clash{border:2px solid #ff5c8a;padding:8px 10px;margin-top:8px;color:#ffd6e2;font-weight:600}",
      ".fp-stun{display:inline-block;padding:6px 10px;border:2px solid #ff934f;color:#ffd36b;background:#1a0f06;font:700 12px var(--pixel,monospace);animation:fpShake .18s infinite}",
      ".fp-ink.fp-ink-ad{background:radial-gradient(ellipse at 30% 30%,#ffffff 0%,#f3f1ea 45%,#e6e3da 100%)}",
      ".fp-ink.fp-ink-ad .fp-ink-blob{background:#ffffff;box-shadow:0 0 10px rgba(255,255,255,.9),inset 0 0 6px rgba(210,205,190,.8)}",
      ".fp-ink.fp-ink-ad .fp-ink-tip{background:rgba(40,10,30,.85);border-color:#ff3fb4;color:#fff}",
      ".fp-gadgets.fp-ad .fp-g-btn{border-color:#ff3fb4;background:#1a0514}",
      ".fp-gadgets.fp-ad .fp-g-btn.active{border-color:#ffd36b;color:#ffd36b}",
      ".fp-stun.fp-stun-ad{border-color:#7dff3f;color:#ff7ad9;background:#12041a;box-shadow:0 0 10px rgba(125,255,63,.6)}",
      "@keyframes fpShake{0%{transform:translate(0,0)}25%{transform:translate(-2px,1px)}50%{transform:translate(2px,-1px)}75%{transform:translate(-1px,-1px)}100%{transform:translate(0,0)}}"
    ].join("\n");
    var el = document.createElement("style");
    el.id = "fpStyles";
    el.textContent = css;
    document.head.appendChild(el);
  }

  // Squid Ink overlay on the target's phone. Tap 3 times to wipe, or it clears itself after 5s.
  // Returns { el, remove, taps } ; opts: { taps, autoMs, onClear, now/timers injectable }
  function renderInkOverlay(container, opts) {
    if (!container) return null;
    opts = opts || {};
    ensureStyles();
    var need = opts.taps || INK_TAPS;
    var autoMs = opts.autoMs != null ? opts.autoMs : INK_AUTO_MS;
    var doc = container.ownerDocument || document;
    if (doc.defaultView && doc.defaultView.getComputedStyle) {
      var pos = doc.defaultView.getComputedStyle(container).position;
      if (pos === "static") container.style.position = "relative";
    }
    var ad = isAD(opts);
    var el = doc.createElement("div");
    el.className = ad ? "fp-ink fp-ink-ad" : "fp-ink";
    el.setAttribute("data-ink", ad ? "white" : "dark");
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", ad ? "White splatter. Tap to wipe it away." : "Squid ink. Tap to wipe it away.");
    [[4, 6, 38, 30], [55, 2, 40, 34], [20, 45, 55, 36], [62, 58, 34, 32], [2, 66, 30, 28]].forEach(function (b) {
      var blob = doc.createElement("i");
      blob.className = "fp-ink-blob";
      blob.style.left = b[0] + "%"; blob.style.top = b[1] + "%"; blob.style.width = b[2] + "%"; blob.style.height = b[3] + "%";
      el.appendChild(blob);
    });
    var tip = doc.createElement("div");
    tip.className = "fp-ink-tip";
    el.appendChild(tip);
    var taps = 0, cleared = false, timer = null;
    function update() {
      var left = need - taps;
      tip.textContent = (ad ? "WHITE SPLATTER! Tap " : "SQUID INK! Tap ") + left + " more time" + (left === 1 ? "" : "s") + " to wipe it away";
      el.style.opacity = String(1 - taps * (0.28 / Math.max(1, need - 1)) * (need > 1 ? 1 : 0));
    }
    function remove(reason) {
      if (cleared) return;
      cleared = true;
      if (timer) clearTimeout(timer);
      if (el.parentNode) el.parentNode.removeChild(el);
      if (typeof opts.onClear === "function") opts.onClear(reason || "manual");
    }
    function tap(ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      if (cleared) return;
      taps++;
      if (taps >= need) remove("wiped"); else update();
    }
    el.addEventListener("pointerdown", tap);
    update();
    container.appendChild(el);
    if (autoMs > 0) timer = setTimeout(function () { remove("timeout"); }, autoMs);
    return { el: el, remove: remove, get taps() { return taps; }, tap: tap };
  }

  // Gadget picker for the reveal window. heldGadgets: ["mine","shield"], rivals: [{id,name,color,team}]
  // onPick(gadgetId, targetId). opts: { myTeam, blockTeammates, disabled }
  function renderGadgetPicker(container, heldGadgets, rivals, onPick, opts) {
    if (!container) return null;
    opts = opts || {};
    ensureStyles();
    var doc = container.ownerDocument || document;
    var held = (heldGadgets || []).filter(function (g) { return GADGETS[g]; });
    var ad = isAD(opts);
    var GD = gadgetsFor(ad);
    var wrap = doc.createElement("div");
    wrap.className = ad ? "fp-gadgets fp-ad" : "fp-gadgets";
    if (ad) wrap.setAttribute("data-theme", "afterdark");
    var title = doc.createElement("div");
    title.className = "label";
    title.textContent = held.length ? "Your gadgets: pick one to use before the next round" : "No gadgets right now. Land a rare answer or a 2-round streak to earn one!";
    wrap.appendChild(title);
    var row = doc.createElement("div");
    row.className = "fp-g-row";
    wrap.appendChild(row);
    var desc = doc.createElement("div");
    desc.className = "fp-g-desc";
    wrap.appendChild(desc);
    var targets = doc.createElement("div");
    targets.className = "fp-g-row";
    wrap.appendChild(targets);
    var chosen = null, used = false;
    function rivalsOk() {
      return (rivals || []).filter(function (r) {
        return !(opts.blockTeammates && opts.myTeam && r.team && r.team === opts.myTeam);
      });
    }
    function pick(g, targetId) {
      if (used) return;
      used = true;
      wrap.querySelectorAll("button").forEach(function (b) { b.disabled = true; });
      if (typeof onPick === "function") onPick(g, targetId);
    }
    function showTargets() {
      targets.innerHTML = "";
      if (!chosen) return;
      desc.textContent = GD[chosen].desc;
      if (chosen === "shield") {
        var sb = doc.createElement("button");
        sb.type = "button"; sb.className = "fp-g-btn"; sb.textContent = ad ? "Knock Back a Shot Glass" : "Raise Sonar Shield";
        sb.onclick = function () { pick("shield", null); };
        targets.appendChild(sb);
        return;
      }
      var list = rivalsOk();
      if (!list.length) { targets.textContent = "No rivals to target."; return; }
      list.forEach(function (r) {
        var b = doc.createElement("button");
        b.type = "button"; b.className = "fp-g-btn";
        b.textContent = "Target " + r.name;
        if (r.color) b.style.borderColor = r.color;
        b.onclick = function () { pick(chosen, r.id); };
        targets.appendChild(b);
      });
    }
    held.forEach(function (g, i) {
      var b = doc.createElement("button");
      b.type = "button"; b.className = "fp-g-btn"; b.setAttribute("data-gadget", g);
      b.textContent = GD[g].icon + " " + GD[g].name;
      if (opts.disabled) b.disabled = true;
      b.onclick = function () {
        chosen = g;
        row.querySelectorAll("button").forEach(function (x) { x.classList.toggle("active", x === b); });
        showTargets();
      };
      row.appendChild(b);
      void i;
    });
    container.appendChild(wrap);
    return { el: wrap };
  }

  // Stun badge with live countdown. Returns { el, stop }.
  function renderStunBadge(container, effect, opts) {
    if (!container || !effect || !effect.stunned) return null;
    opts = opts || {};
    ensureStyles();
    var doc = container.ownerDocument || document;
    var el = doc.createElement("div");
    el.className = ((effect && effect.afterDark) || isAD(opts)) ? "fp-stun fp-stun-ad" : "fp-stun";
    container.appendChild(el);
    var t0 = Date.now(), iv = null;
    function upd() {
      var s = stunStatus(effect, Date.now() - t0 + (opts.elapsedMs || 0), opts);
      el.textContent = s.label || "";
      if (!s.locked) { stop(); if (typeof opts.onDone === "function") opts.onDone(); }
    }
    function stop() { if (iv) { clearInterval(iv); iv = null; } }
    upd();
    if (!effect.stunFullRound) iv = setInterval(upd, 200);
    return { el: el, stop: stop };
  }

  // Wager picker: 0% Safe, 25% Bold, 50% All-In of current depth (meters).
  function renderWagerPicker(container, currentDepth, onPick) {
    if (!container) return null;
    ensureStyles();
    var doc = container.ownerDocument || document;
    var depth = Math.max(0, Number(currentDepth) || 0);
    var wrap = doc.createElement("div");
    wrap.className = "fp-wager";
    var title = doc.createElement("div");
    title.className = "label";
    title.textContent = "Final Trench Wager: you are at " + fmtM(depth) + ". Pick how much to wager on the last prompt.";
    wrap.appendChild(title);
    var row = doc.createElement("div");
    row.className = "fp-w-row";
    wrap.appendChild(row);
    var picked = false;
    [[0, "Safe"], [0.25, "Bold"], [0.5, "All-In"]].forEach(function (o) {
      var amt = Math.round(depth * o[0]);
      var b = doc.createElement("button");
      b.type = "button"; b.className = "fp-w-btn"; b.setAttribute("data-pct", String(o[0]));
      b.innerHTML = escHtml(Math.round(o[0] * 100) + "% " + o[1]) + "<small>" + escHtml(o[0] === 0 ? "No risk" : "+/- " + fmtM(amt)) + "</small>";
      b.onclick = function () {
        if (picked) return;
        picked = true;
        row.querySelectorAll("button").forEach(function (x) { x.disabled = true; x.classList.toggle("active", x === b); });
        if (typeof onPick === "function") onPick(o[0]);
      };
      row.appendChild(b);
    });
    container.appendChild(wrap);
    return { el: wrap };
  }

  // "CLASH! Same answer!" list for TV and reveal screens. summary = resolveClashes(...).summary
  function renderClashSummary(container, summary) {
    if (!container || !summary || !summary.length) return null;
    ensureStyles();
    var doc = container.ownerDocument || document;
    var el = doc.createElement("div");
    el.className = "fp-clash";
    el.innerHTML = summary.map(function (s) { return "<div>" + escHtml(s) + "</div>"; }).join("");
    container.appendChild(el);
    return { el: el };
  }

  var api = {
    VERSION: "party-stage1",
    GADGETS: GADGETS, GADGETS_AD: GADGETS_AD, GADGET_IDS: GADGET_IDS.slice(),
    setAfterDark: setAfterDark, isAfterDark: function () { return adThemeOn; }, gadgetsFor: gadgetsFor,
    MAX_HELD: MAX_HELD, RARE_MAX_POP: RARE_MAX_POP, STUN_MS: STUN_MS, TORPEDO_M: TORPEDO_M,
    INK_TAPS: INK_TAPS, INK_AUTO_MS: INK_AUTO_MS,
    // sabotage
    initState: initState, awardGadgetIfEarned: awardGadgetIfEarned, useGadget: useGadget,
    resolveGadgets: resolveGadgets, getActiveEffectsForRound: getActiveEffectsForRound,
    clearRoundEffects: clearRoundEffects, stunStatus: stunStatus, getPlayer: getPlayer,
    // clash
    resolveClashes: resolveClashes,
    // wager
    initWagers: initWagers, isWagerRound: isWagerRound, setWager: setWager, getWager: getWager, applyFinalWager: applyFinalWager,
    // rendering
    setActiveState: setActiveState, drawTVEffects: drawTVEffects,
    renderInkOverlay: renderInkOverlay, renderGadgetPicker: renderGadgetPicker,
    renderStunBadge: renderStunBadge, renderWagerPicker: renderWagerPicker, renderClashSummary: renderClashSummary
  };
  if (root) root.FathomParty = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null));
