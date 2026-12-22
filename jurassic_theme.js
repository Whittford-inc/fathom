/* Fathom: Jurassic Trench Dive canvas theme (primeval prehistoric ocean).
 * Self-contained pixel-art theme for <canvas id="sea">. Nothing is drawn unless
 * window.FathomJurassicTheme.active is true (or setActive(true) was called).
 * Architecture, draw hooks and audio conventions mirror christmas_theme.js.
 *
 * Integration (preferred, exact): call these from index.html's render(), passing
 *   env = { lx, lw, lh, sy, mpp, cam, t, ts, reduce }
 *   1. after the sky/water/surface rows are painted:  FathomJurassicTheme.drawBackground(env)
 *   2. after marine snow, before the submarine:      FathomJurassicTheme.drawScene(env)
 *   3. before each drawSubSprite(x0,y0,...):         skip the submarine when FathomJurassicTheme.isSubEaten() is true
 *   4. right after each drawSubSprite(x0,y0,...):    FathomJurassicTheme.drawSub({ lx, x0, y0, t, ts, reduce, index, lw, lh })
 *   5. zone label:                                   FathomJurassicTheme.zoneAt(depth)
 *
 * Integration (no-edit fallback): FathomJurassicTheme.install() wraps the upscale
 * drawImage onto #sea and paints the prehistoric scene on the low-res buffer.
 *
 * Jurassic effects:
 *   right answer:  FathomJurassicTheme.spawnDiscovery()    prehistoric marine life / fossils drift past the sub
 *   missed answer: FathomJurassicTheme.spawnVolcanicAsh()  volcanic ash and sulfur plume drifts past the sub
 *   (or FathomJurassicTheme.triggerOutcome('discovery' | 'ash'))
 *   finale, 0 correct (correct === 0 || t === 0): FathomJurassicTheme.triggerMegalodonEat()
 *   finale, 1 or more correct:                   FathomJurassicTheme.triggerJurassicVictory()
 *   FathomJurassicTheme.clearEffects() removes everything.
 *   Effects are drawn automatically right after drawSub (solo and multiplayer, both integrations).
 * Audio: FathomJurassicAudio.startMusic() / stopMusic() / playDiscovery() / playVolcanicAsh() /
 *        playMegalodonChomp() / playVictory().
 */
(function () {
  "use strict";
  var W = typeof window !== "undefined" ? window : globalThis;

  // ---------- helpers ----------
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function putSpr(lx, rows, pal, x, y, flip) {
    x = Math.round(x); y = Math.round(y);
    for (var j = 0; j < rows.length; j++) {
      var r = rows[j];
      for (var i = 0; i < r.length; i++) {
        var c = r[flip ? r.length - 1 - i : i];
        if (c === "." || c === " ") continue;
        var col = pal[c]; if (!col) continue;
        lx.fillStyle = col; lx.fillRect(x + i, y + j, 1, 1);
      }
    }
  }
  function px(lx, col, x, y, w, h) { lx.fillStyle = col; lx.fillRect(Math.round(x), Math.round(y), w || 1, h || 1); }
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function mix(a, b, f) { return "rgb(" + a.map(function (c, j) { return Math.round(c + (b[j] - c) * f); }).join(",") + ")"; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(p) { p = clamp(p, 0, 1); return 1 - (1 - p) * (1 - p); }
  var FLOOR = 10935;
  var nowMs = function () { return (W.performance && W.performance.now) ? W.performance.now() : Date.now(); };

  // ---------- palettes ----------
  // Hazy primeval sky: warm amber haze at the horizon, dusky teal above
  var SKY_TOP = [46, 84, 92], SKY_HOR = [236, 176, 96];
  // Emerald-teal shallows deepening into volcanic amber-obsidian in the trench
  var WATER = [
    [0, [38, 160, 142]], [60, [26, 136, 126]], [200, [16, 110, 108]], [1000, [10, 82, 86]],
    [4000, [8, 58, 64]], [6000, [12, 40, 44]], [7600, [24, 26, 26]], [9200, [34, 22, 16]],
    [FLOOR, [40, 20, 12]], [FLOOR + 1, [40, 20, 12]]
  ];
  function waterRGB(d) {
    for (var i = 1; i < WATER.length; i++) if (d <= WATER[i][0]) { var a = WATER[i - 1], b = WATER[i]; var f = (d - a[0]) / (b[0] - a[0]); return a[1].map(function (c, j) { return c + (b[1][j] - c) * f; }); }
    return WATER[WATER.length - 1][1];
  }

  // ---------- sprites ----------
  var SPR = {
    plesiosaur: [
      "..........................dddd....",
      ".........................dddddd...",
      ".........................ddeddd...",
      "..........................dddd....",
      "..........................ddd.....",
      ".........................ddd......",
      "........................ddd.......",
      ".......................ddd........",
      "..........dddd........ddd.........",
      ".......dddddddddd....ddd..........",
      ".....dddddddddddddddddd...........",
      "..ddddmmmmmmmmmmmmmmmdd...........",
      ".dddmmmmmmmmmmmmmmmmmmmdd.........",
      "..dmmmmmmmmmmmmmmmmmmmmmdd........",
      "...ddmmmmmmmmmmmmmmmmmmdd.........",
      ".....dddddddddddddddddd...........",
      ".......dd..........dd.............",
      "......dd............dd............"],
    ammonite: [
      "....rrrrr....",
      "..rrsssssrr..",
      ".rssrrrrrssr.",
      ".rsr.ddd.rsr.",
      "rsr.drrrd.dsr",
      "rsr.dr.rd.dsr",
      "rsr.drrrd.dsr",
      ".rsr.ddd.dsr.",
      ".rssr...dssr.",
      "..rsssssssr..",
      "tt.rrrrrrr...",
      ".tt.........."],
    trilobite: [
      ".....kkkkk.....",
      "...kkkkkkkkk...",
      "..kbbkkkkkbbk..",
      ".kkkkkhkhkkkkk.",
      ".kskkskskskksk.",
      "kkskkskskskkskk",
      ".kskkskskskksk.",
      "kkskkskskskkskk",
      ".kskkskskskksk.",
      ".kkkkskskkkkkk.",
      "..kkkkkkkkkkk..",
      "...k.k...k.k..."],
    dunkleosteus: [
      "d............................",
      "dd...........................",
      ".dd..........aaaaaa..........",
      "..dd......aaaaaaaaaaaa.......",
      "ddddd..aaaaaaaaaaaaaaaaaa....",
      ".ddddaaaaaaaaaaaaaaaaaaaaaa..",
      "..ddaaaaaaaaaaaaaaaeaaaaaaaa.",
      ".dddddaaaaaaaaaaaaaaaaaawwww.",
      "ddddd.aaaaaaaaaaaaaaaaww.www.",
      "..dd...sssssssssssssswwwww...",
      ".dd.....ssssssssssssss.......",
      "dd........ssssssssss.........",
      "d............................"],
    ichthyosaur: [
      "........dd..............",
      "........ddd.............",
      ".......ddddd............",
      "dd......ddd.............",
      "ddd..dddddddddd.........",
      ".dddddddddddddddddd.....",
      "ddddddbbbbbbbbddddddddd.",
      ".ddddbbbbbbbbbbbbedddd..",
      "ddd...bbbbbbbbbbbdd.....",
      "dd......dddddddddd......",
      "..........dd...dd......."],
    eurypterid: [
      "p.p.....p.p......",
      ".p.p...p.p.......",
      "..ppppppppp......",
      ".ppkkkkkkkkpp....",
      "pppkeekkkkkpppp..",
      ".ppkkkkkkkkpp.pp.",
      "..ppsssssspp...pp",
      "...ppsssspp.....p",
      "....ppsspp.......",
      ".....pppp........",
      "......ss.........",
      "......ss.........",
      ".......s.........",
      ".......ss........"],
    amber: [
      "....aaaa....",
      "..aaaaaaaa..",
      ".aaawwaaaaa.",
      ".aawaaaaaaa.",
      "aaaaaiiaaaaa",
      "aaaaiiiiiaaa",
      "aaaaii.iiaaa",
      ".aaaiiiiiaa.",
      ".aaaaiiiaaa.",
      "..aaaaaaaa..",
      "....aaaa...."],
    trexSkull: [
      "......bbbbbbbbbbb........",
      "....bbbbbbbbbbbbbbbb.....",
      "...bbbkkbbbbbbbbbbbbbb...",
      "..bbbbbbbbbbbbbbbbbbbbbb.",
      "..bbbbbbbbbbbbbbbbbbbbbbb",
      "...bbbbbbbbbbbbbbbwbwbwbb",
      "....bbbbbbbbbbbbbwwwwwww.",
      ".....bbbbbbbbb....w.w.w..",
      ".......bbbbbb............",
      "......rrrrrrrrrrrrrrrr...",
      ".....rrrrrrrrrrrrrrrrr...",
      "....rrrrrrrrrrrrrrrrrr..."],
    coelacanth: [
      "..........b.......b........",
      "..........bb.....bb........",
      "b..........bbbbbbb.........",
      "bb......bbbbbbbbbbbbb......",
      ".bbbbbbbbbwbbbbwbbbbbbbb...",
      "bb.bbbbbbbbbbbbbbbbebbbbbb.",
      ".bb.bbbbbbbwbbbbwbbbbbbb...",
      "bb......bbbbbbbbbbbbb......",
      "b..........bb...bb.........",
      "...........b.....b........."],
    fern: [
      "l...l...l",
      ".l..l..l.",
      ".ll.l.ll.",
      "..l.l.l..",
      "..lllll..",
      "....l....",
      "...l.....",
      "...l....."]
  };
  var PAL = {
    plesiosaur: { d: "#3f7f86", m: "#bfe3d6", e: "#101820" },
    plesiosaurGold: { d: "#3f8f7a", m: "#d8f0d0", e: "#101820" },
    ammonite: { r: "#d9a05b", s: "#f1d39a", d: "#8a5a2b", t: "#e8c9a0" },
    ammoniteGold: { r: "#f0c14e", s: "#fff0b0", d: "#a8741e", t: "#ffe7a0" },
    trilobite: { k: "#6b5a4a", s: "#8c7862", b: "#2a2320", h: "#c9b08a" },
    dunkleosteus: { d: "#4b5a52", a: "#7d8a78", s: "#a9b39a", e: "#ffe08a", w: "#f4f0e0" },
    ichthyosaur: { d: "#2f5f8a", b: "#cfe6f2", e: "#101820" },
    eurypterid: { p: "#7a4a2a", k: "#9a6238", s: "#b8804a", e: "#1a1010" },
    amber: { a: "#f0a830", w: "#ffe6a0", i: "#4a2a10" },
    trexSkull: { b: "#e8dcc0", k: "#2a2018", w: "#fffaf0", r: "#6b5a48" },
    coelacanth: { b: "#3a5a8c", w: "#d8e6f4", e: "#ffe08a" },
    fern: { l: "#1f6a3a" }
  };

  // ambient creature lanes: [depth meters, kind, xFrac, dir, speed]
  var LIFE = [
    [60, "ichthyosaur", .25, 1, 3.2], [120, "ammonite", .7, -1, .8], [190, "plesiosaur", .5, 1, 2],
    [270, "trilobite", .3, -1, .6], [360, "coelacanth", .6, 1, 2.2], [450, "eurypterid", .8, -1, 1.2],
    [560, "ammonite", .2, 1, .8], [680, "ichthyosaur", .65, -1, 3], [820, "plesiosaur", .35, -1, 1.8],
    [980, "dunkleosteus", .5, 1, 2.2], [1150, "trilobite", .75, 1, .6], [1350, "ammonite", .3, -1, .8],
    [1600, "coelacanth", .55, -1, 2], [1900, "plesiosaur", .2, 1, 1.6], [2200, "eurypterid", .7, 1, 1.2],
    [2550, "ichthyosaur", .45, 1, 2.6], [2900, "amber", .8, -1, .5], [3300, "dunkleosteus", .25, -1, 2],
    [3700, "ammonite", .6, 1, .7], [4200, "plesiosaur", .4, -1, 1.5], [4700, "trilobite", .65, -1, .5],
    [5200, "coelacanth", .3, 1, 1.8], [5800, "ammonite", .5, -1, .7], [6400, "eurypterid", .75, 1, 1],
    [7000, "dunkleosteus", .35, 1, 1.8], [7600, "amber", .55, 1, .5], [8200, "plesiosaur", .25, 1, 1.4],
    [8900, "ammonite", .7, -1, .6], [9600, "trilobite", .45, 1, .5], [10300, "coelacanth", .6, -1, 1.6]
  ];

  // effect state
  var fxItems = [];        // discovery + ash items
  var mega = null;         // megalodon finale
  var victory = null;      // victory parade
  var sideFlip = 0, discCount = 0;
  var subsSeen = [], lastSubs = [];
  var shakeX = 0, shakeY = 0;

  // ---------- background ----------
  function updateShake(reduce) {
    shakeX = 0; shakeY = 0;
    if (!mega || reduce) return;
    var a = megaAge();
    if (a >= MG_P2 && a < MG_P2 + 700) { var k = 1 - (a - MG_P2) / 700; shakeX = ((Math.floor(a / 40) % 2) ? 1 : -1) * Math.round(3 * k + 1); shakeY = ((Math.floor(a / 55) % 2) ? 1 : -1) * Math.round(2 * k); }
  }
  function drawBackground(env) {
    if (!T.active || !env || !env.lx) return;
    updateShake(!!env.reduce);
    var lx = env.lx, lw = env.lw, lh = env.lh, sy = env.sy, mpp = env.mpp, t = env.reduce ? 0 : (env.t || 0);
    lx.save();
    if (shakeX || shakeY) lx.translate(shakeX, shakeY);
    for (var y = 0; y < lh; y++) {
      if (y < sy) {
        var f = Math.min(1, (sy - y) / (lh * .62));
        lx.fillStyle = mix(SKY_HOR, SKY_TOP, f);
      } else {
        var d = (y - sy) * mpp;
        if (d >= FLOOR) continue; // leave the Earth interior as the game drew it
        var c = waterRGB(Math.floor(d / 30) * 30);
        // warm volcanic glow rising from the trench floor
        if (d > 7000) { var g = (d - 7000) / (FLOOR - 7000) * (.10 + .05 * Math.sin(t * 1.3 + y * .2)); c = [c[0] + 90 * g, c[1] + 30 * g, c[2]]; }
        lx.fillStyle = "rgb(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + ")";
      }
      lx.fillRect(0, y, lw, 1);
    }
    if (sy > 2) drawSky(lx, lw, lh, sy, t);
    drawSurface(lx, lw, lh, sy, t);
    drawVents(lx, lw, lh, sy, mpp, t);
    drawKelp(lx, lw, lh, sy, mpp, t);
    drawSpores(lx, lw, lh, sy, mpp, t);
    lx.restore();
  }

  function drawSky(lx, lw, lh, sy, t) {
    // hazy prehistoric sun
    var sx = lw * .22 | 0, syc = Math.max(5, sy - lh * .38) | 0;
    if (syc < sy - 5) {
      lx.fillStyle = "rgba(255,210,120,.22)"; lx.fillRect(sx - 8, syc - 5, 16, 10); lx.fillRect(sx - 5, syc - 8, 10, 16);
      lx.fillStyle = "#ffe2a0"; lx.fillRect(sx - 4, syc - 3, 8, 6); lx.fillRect(sx - 3, syc - 4, 6, 8);
      lx.fillStyle = "#fff4cc"; lx.fillRect(sx - 2, syc - 2, 4, 4);
    }
    // distant smoking volcano on the horizon
    if (sy > 14) {
      var vx = Math.round(lw * .7), base = Math.round(sy);
      for (var j = 0; j < 12; j++) {
        var ww = 4 + j * 2;
        lx.fillStyle = j < 2 ? "#3a2420" : (j % 3 === 0 ? "#4a2e26" : "#3e2822");
        lx.fillRect(vx - Math.round(ww / 2), base - 12 + j, ww, 1);
      }
      lx.fillStyle = "#ff7a2a"; lx.fillRect(vx - 2, base - 12, 4, 1);
      for (var s = 0; s < 9; s++) {
        var py = base - 14 - s * 2 - ((t * 3 + s) % 2);
        var pxx = vx + Math.round(Math.sin(t * .7 + s * .8) * (1 + s * .6)) + s;
        if (py < 0) break;
        lx.fillStyle = "rgba(90,80,80," + (.55 - s * .05).toFixed(2) + ")";
        lx.fillRect(pxx, py | 0, 2 + (s >> 1), 2);
      }
    }
    // a couple of distant pterosaur silhouettes gliding
    if (sy > 10) {
      for (var p = 0; p < 2; p++) {
        var gx = ((hash(p + 3) * lw + t * (5 + p * 2)) % (lw + 20)) - 10;
        var gy = sy * (.25 + p * .22) + Math.sin(t * 1.2 + p) * 2;
        var flap = Math.sin(t * 4 + p) > 0 ? 1 : 0;
        lx.fillStyle = "#2a2420";
        lx.fillRect(gx | 0, gy | 0, 2, 1);
        lx.fillRect((gx - 3) | 0, (gy - flap) | 0, 3, 1); lx.fillRect((gx + 2) | 0, (gy - flap) | 0, 3, 1);
      }
    }
  }

  function drawSurface(lx, lw, lh, sy, t) {
    if (sy < -30 || sy > lh + 30) return;
    var base = Math.round(sy);
    // fern-covered rocky islets
    [[.05, 20, 6], [.48, 14, 4], [.86, 18, 5]].forEach(function (b, i) {
      var bx = Math.round(b[0] * lw), bw = b[1], bh = b[2];
      for (var j = 0; j < bh; j++) {
        var ww = Math.round(bw * (.55 + .45 * j / bh));
        lx.fillStyle = j === 0 ? "#4f7a3a" : (j % 2 ? "#5a4636" : "#4a3a2c");
        lx.fillRect(bx + Math.round((bw - ww) / 2), base - bh + j, ww, 1);
      }
      putSpr(lx, SPR.fern, PAL.fern, bx + Math.round(bw / 2) - 4, base - bh - 7, i === 1);
    });
    // warm shimmering waterline
    for (var x = 0; x < lw; x++) {
      var yy = sy + Math.round(Math.sin(x * .18 + t * 1.5) * .8);
      lx.fillStyle = "#bff3dc"; lx.fillRect(x, yy | 0, 1, 1);
    }
    lx.fillStyle = "rgba(255,230,170,.35)";
    for (var x2 = (t * 5 | 0) % 12; x2 < lw; x2 += 12) lx.fillRect(x2, (sy + 3) | 0, 4, 1);
  }

  // hydrothermal vent columns rising from the trench floor
  var VENTS = [[.12, 9], [.38, 12], [.63, 8], [.88, 11]];
  function drawVents(lx, lw, lh, sy, mpp, t) {
    var floorY = sy + FLOOR / mpp;
    if (floorY < -10) return;
    for (var v = 0; v < VENTS.length; v++) {
      var vx = Math.round(VENTS[v][0] * lw), hgt = VENTS[v][1];
      var top = Math.min(floorY, lh + 4);
      if (top < -20) continue;
      // chimney
      for (var j = 0; j < hgt; j++) {
        var yy = top - j;
        if (yy < -2 || yy > lh + 2) continue;
        var ww = j > hgt - 3 ? 5 : 3;
        lx.fillStyle = j === hgt - 1 ? "#2a2220" : (j % 2 ? "#3a302c" : "#4a3c34");
        lx.fillRect(vx - (ww >> 1), yy | 0, ww, 1);
      }
      // glowing mouth
      lx.fillStyle = "rgba(255,140,40,.9)"; lx.fillRect(vx - 1, (top - hgt) | 0, 2, 1);
      // rising plume: wobbling column of orange-amber pixels fading upward
      var plume = Math.round(Math.min(lh, 90) * (v % 2 ? .8 : 1));
      for (var s = 1; s < plume; s++) {
        var py = top - hgt - s;
        if (py < -2) break;
        if (py > lh + 2) continue;
        var spread = 1 + s * .05;
        var wob = Math.sin(s * .18 - t * 2.2 + v * 1.7) * spread;
        var a = Math.max(0, .55 * (1 - s / plume));
        var flick = ((Math.floor(t * 8 + s * .7 + v) % 5) === 0);
        lx.fillStyle = flick ? "rgba(255,190,80," + Math.min(1, a + .25).toFixed(2) + ")" : "rgba(255,120,40," + a.toFixed(2) + ")";
        lx.fillRect(Math.round(vx + wob), py | 0, s > plume * .5 ? 2 : 1, 1);
        if (s % 3 === 0) { lx.fillStyle = "rgba(255,90,30," + (a * .5).toFixed(2) + ")"; lx.fillRect(Math.round(vx + wob - spread - 1), py | 0, 1, 1); lx.fillRect(Math.round(vx + wob + spread + 1), (py - 1) | 0, 1, 1); }
      }
      // glow pool around the chimney base
      lx.fillStyle = "rgba(255,110,30,.12)"; lx.fillRect(vx - 8, (top - hgt - 6) | 0, 16, hgt + 6);
    }
  }

  // ancient giant kelp and crinoid silhouettes anchored to the floor / rock shelves
  function drawKelp(lx, lw, lh, sy, mpp, t) {
    for (var k = 0; k < 26; k++) {
      var d = 120 + k * 420 + hash(k * 2.3) * 200; if (d > FLOOR - 20) break;
      var baseY = sy + d / mpp + 40;
      if (baseY < -10 || baseY - 60 > lh + 10) continue;
      var x = Math.round(hash(k * 5.1) * lw);
      var hgt = 22 + Math.round(hash(k * 7.7) * 26);
      var crinoid = k % 3 === 2;
      for (var j = 0; j < hgt; j++) {
        var yy = baseY - j; if (yy < -2 || yy > lh + 2) continue;
        var sway = Math.sin(t * .9 + j * .14 + k) * (j / hgt) * 3;
        lx.fillStyle = crinoid ? "rgba(60,30,40,.55)" : "rgba(8,50,36,.6)";
        lx.fillRect(Math.round(x + sway), yy | 0, 1, 1);
        if (!crinoid && j % 4 === 2) { lx.fillStyle = "rgba(14,70,46,.55)"; lx.fillRect(Math.round(x + sway + (j % 8 === 2 ? 1 : -2)), yy | 0, 2, 1); }
      }
      if (crinoid) { // feathery crinoid crown
        var cy = baseY - hgt, cx = x + Math.sin(t * .9 + k) * 3;
        lx.fillStyle = "rgba(90,40,50,.6)";
        for (var a = -3; a <= 3; a++) { lx.fillRect(Math.round(cx + a), Math.round(cy - 3 + Math.abs(a) * .6), 1, 3); }
      }
    }
  }

  // drifting prehistoric spore / bubble specks
  function drawSpores(lx, lw, lh, sy, mpp, t) {
    var n = Math.round(lw * lh / 420);
    for (var i = 0; i < n; i++) {
      var sp = 2 + hash(i * 1.3) * 5;
      var y = ((hash(i + 7) * lh - t * sp) % lh + lh) % lh; // bubbles and spores rise
      var x = ((hash(i * 2.9) * lw + Math.sin(t * .7 + i) * 2) % lw + lw) % lw;
      if (y < sy + 1) { lx.fillStyle = "rgba(255,226,160,.55)"; lx.fillRect(x | 0, y | 0, 1, 1); continue; }
      var d = (y - sy) * mpp; if (d > FLOOR) continue;
      var warm = d > 6500;
      var sparkle = ((Math.floor(t * 3 + i) % 9) === 0);
      if (warm) lx.fillStyle = sparkle ? "rgba(255,200,110,.95)" : "rgba(255,150,70,.45)";
      else lx.fillStyle = sparkle ? "rgba(220,255,230,.9)" : (i % 4 === 0 ? "rgba(190,240,170,.5)" : "rgba(200,245,235,.45)");
      lx.fillRect(x | 0, y | 0, 1, 1);
    }
  }

  // ---------- ambient prehistoric creatures ----------
  function drawScene(env) {
    if (!T.active || !env || !env.lx) return;
    var lx = env.lx, lw = env.lw, lh = env.lh, sy = env.sy, mpp = env.mpp;
    var t = env.reduce ? 0 : (env.t || 0);
    lx.save();
    if (shakeX || shakeY) lx.translate(shakeX, shakeY);
    for (var i = 0; i < LIFE.length; i++) {
      var d = LIFE[i][0], kind = LIFE[i][1], fx = LIFE[i][2], dir = LIFE[i][3], sp = LIFE[i][4];
      var y = Math.round(sy + d / mpp); if (y < -24 || y > lh + 10) continue;
      var span = lw + 80, mv = t * sp * dir;
      var x = Math.round(((fx * span + mv) % span + span) % span) - 40;
      var bob = Math.round(Math.sin(t * 1.5 + i) * .9);
      drawCreature(lx, kind, x, y + bob, dir < 0, t, i);
    }
    lx.restore();
  }

  function drawCreature(lx, kind, x, y, flip, t, i) {
    if (kind === "ammonite") {
      putSpr(lx, SPR.ammonite, PAL.ammonite, x, y, flip);
    } else if (kind === "trilobite") {
      putSpr(lx, SPR.trilobite, PAL.trilobite, x, y + ((Math.floor(t * 3 + i) % 2) ? 0 : 1), flip);
    } else if (kind === "amber") {
      var glow = .15 + .12 * (.5 + .5 * Math.sin(t * 2.2 + i));
      lx.fillStyle = "rgba(255,180,60," + glow.toFixed(2) + ")"; lx.fillRect(x - 2, y - 2, 16, 15);
      putSpr(lx, SPR.amber, PAL.amber, x, y, flip);
    } else if (kind === "plesiosaur") {
      var rows = SPR.plesiosaur;
      putSpr(lx, rows, PAL.plesiosaur, x, y, flip);
    } else {
      putSpr(lx, SPR[kind], PAL[kind], x, y, flip);
    }
  }

  // ---------- submarine: small prehistoric flair (amber porthole glow) ----------
  function drawSub(o) {
    if (!T.active || !o || !o.lx) return;
    afterSub(o);
  }

  // ---------- depth zones ----------
  function zoneAt(d) {
    return d < 1 ? "PRIMEVAL SHORE" : d < 200 ? "FERN LAGOON" : d < 1000 ? "AMMONITE SHALLOWS" : d < 4000 ? "PLESIOSAUR REEF" :
      d < 6000 ? "TRILOBITE TRENCH" : d < FLOOR ? "MEGALODON DEPTHS" : d < 16000 ? "VOLCANIC VENTS" :
      d < 36000 ? "PRIMORDIAL MANTLE" : d < 52000 ? "MOLTEN CORE" : "EARTH'S CORE";
  }

  var T = {
    active: false,
    setActive: function (v) { T.active = !!v; if (!v) clearEffects(); T.refreshZone(); },
    zoneAt: zoneAt,
    drawBackground: drawBackground,
    drawScene: drawScene,
    drawSub: drawSub,
    sprites: SPR,
    refreshZone: function () {}
  };

  // ---------- optional no-edit hook (same approach as christmas_theme.js) ----------
  T.install = function () {
    if (T._installed || typeof document === "undefined") return T._installed;
    var sea = document.getElementById("sea"); if (!sea) return false;
    var C = W.CanvasRenderingContext2D; if (!C) return false;
    var st = T._st = { cam: 0, camT: 0, anc: .62, ancT: .62, lastT: 0, subs: null, hooked: false };
    var reduce = false; try { reduce = W.matchMedia && W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
    function hookFathom() {
      if (st.hooked || !W.FATHOM) return;
      st.hooked = true;
      var F = W.FATHOM;
      if (typeof F.view === "function") {
        var ov = F.view;
        F.view = function (home) {
          var r = ov.apply(this, arguments);
          if (home) { var h = document.getElementById("how"), H = W.innerHeight; st.ancT = (!h || document.getElementById("home").hidden) ? .6 : Math.min(.72, Math.max(.38, (h.getBoundingClientRect().top + W.scrollY - 16) / H)); st.camT = 0; }
          else { st.ancT = .76; }
          return r;
        };
      }
      if (typeof F.setCamTarget === "function") {
        var os = F.setCamTarget;
        F.setCamTarget = function (m, anchor) { st.camT = m; if (anchor !== undefined) st.ancT = anchor; return os.apply(this, arguments); };
      }
      if (typeof F.setMultiSubs === "function") {
        var om = F.setMultiSubs;
        F.setMultiSubs = function (subs) { st.subs = subs; return om.apply(this, arguments); };
      }
    }
    function depthLabel() { var el = document.getElementById("depth"); if (!el) return null; var v = parseFloat(String(el.textContent).replace(/[^0-9.]/g, "")); return isFinite(v) ? v : null; }
    var proto = C.prototype, origDraw = proto.drawImage;
    proto.drawImage = function (src) {
      if (arguments.length === 5 && this.canvas === sea && src && src !== sea && src.getContext) {
        hookFathom();
        if (T.active) { try { paintLow(src, st, reduce); } catch (e) { /* never break the game render */ } }
      }
      return origDraw.apply(this, arguments);
    };
    T._installed = true;
    return true;
  };

  function paintLow(lo, st, reduce) {
    var lx = lo.getContext("2d"), lw = lo.width, lh = lo.height;
    var now = nowMs();
    var dt = Math.min(.1, (now - st.lastT) / 1000 || 0); st.lastT = now;
    var dl = depthLabelSafe();
    if (dl !== null && Math.abs(dl - st.cam) > 1.5 && !st.subs) { st.cam = dl; }
    st.cam += (st.camT - st.cam) * Math.min(1, dt * 1.6);
    st.anc += (st.ancT - st.anc) * Math.min(1, dt * 2.5);
    if (Math.abs(st.camT - st.cam) < .5) st.cam = st.camT;
    if (dl !== null && !st.subs && Math.abs(dl - st.cam) <= 1.5) st.cam = dl;
    var cam = st.cam;
    if (st.subs && st.subs.length) { var m0 = 0; st.subs.forEach(function (s) { m0 += (typeof s.dispDepth === "number" ? s.dispDepth : s.depth) || 0; }); cam = m0 / st.subs.length; }
    var mpp = 520 / lh, sy = lh * st.anc - cam / mpp, t = reduce ? 0 : now / 1000;
    var env = { lx: lx, lw: lw, lh: lh, sy: sy, mpp: mpp, cam: cam, t: t, ts: now, reduce: reduce };
    drawBackground(env);
    drawScene(env);
    subsSeen = [];
    if (st.subs && st.subs.length) {
      var n = st.subs.length;
      for (var i = 0; i < n; i++) {
        var ms = st.subs[i], subD = typeof ms.dispDepth === "number" ? ms.dispDepth : ms.depth;
        var frac = n === 1 ? .5 : (.16 + .68 * (i / (n - 1)));
        var sbob = subD < 5 ? Math.round(Math.sin(t * 1.8 + i)) : 0;
        subsSeen[i] = { x0: (Math.round(lw * frac) - 9), y0: Math.max(8, Math.min(lh - 18, Math.round(sy + subD / mpp) - 3 + sbob)) };
      }
    } else {
      var bob = cam < 5 ? Math.round(Math.sin(t * 1.8)) : 0;
      subsSeen[0] = { x0: (lw / 2 - 9) | 0, y0: ((lh * st.anc - 3 + bob) | 0) };
    }
    lastSubs = subsSeen.filter(Boolean);
    try { drawEffects({ lx: lx, lw: lw, lh: lh, reduce: reduce, index: 0 }); } catch (e) {}
    T.refreshZone();
  }
  function depthLabelSafe() { try { var el = document.getElementById("depth"); if (!el) return null; var v = parseFloat(String(el.textContent).replace(/[^0-9.]/g, "")); return isFinite(v) ? v : null; } catch (e) { return null; } }

  T.refreshZone = function () {
    if (typeof document === "undefined") return;
    var z = document.getElementById("zone"), dEl = document.getElementById("depth");
    if (!z || !dEl) return;
    if (T.active) {
      var v = parseFloat(String(dEl.textContent).replace(/[^0-9.]/g, ""));
      if (isFinite(v)) { var name = zoneAt(v); if (z.textContent !== name) z.textContent = name; }
    }
  };

  // ======================================================================
  // Jurassic outcome effects: discoveries (right), volcanic ash (miss)
  // ======================================================================
  var DISCOVERIES = ["plesiosaur", "ammonite", "trilobite", "dunkleosteus", "ichthyosaur", "eurypterid", "amber", "trexSkull", "coelacanth"];
  var DISC_DUR = 4600, ASH_DUR = 4000;

  function spawnDiscovery(opts) {
    opts = opts || {};
    var kind = opts.kind && DISCOVERIES.indexOf(opts.kind) >= 0 ? opts.kind : DISCOVERIES[discCount++ % DISCOVERIES.length];
    var side = opts.side === "left" ? -1 : opts.side === "right" ? 1 : (sideFlip++ % 2 ? -1 : 1);
    fxItems.push({ kind: "disc", what: kind, start: nowMs(), side: side, seed: Math.floor(Math.random() * 1000) });
    if (fxItems.length > 8) fxItems.shift();
    return true;
  }
  function spawnVolcanicAsh(opts) {
    opts = opts || {};
    var side = opts.side === "left" ? -1 : opts.side === "right" ? 1 : (sideFlip++ % 2 ? -1 : 1);
    fxItems.push({ kind: "ash", start: nowMs(), side: side, seed: Math.floor(Math.random() * 1000) });
    if (fxItems.length > 8) fxItems.shift();
    return true;
  }
  function triggerOutcome(kind, opts) {
    kind = String(kind || "").toLowerCase();
    if (kind === "discovery" || kind === "hit" || kind === "present" || kind === "right") return spawnDiscovery(opts);
    if (kind === "ash" || kind === "miss" || kind === "coal" || kind === "wrong") return spawnVolcanicAsh(opts);
    return false;
  }
  function clearEffects() { fxItems = []; mega = null; victory = null; shakeX = 0; shakeY = 0; }

  function sprSize(kind) { var r = SPR[kind]; return [r[0].length, r.length]; }

  function drawDiscovery(lx, it, sub, lw, lh, now, reduce) {
    var age = now - it.start;
    if (age < 0 || age > DISC_DUR) return false;
    var p = age / DISC_DUR, t = reduce ? 0 : age / 1000;
    var fade = p > .82 ? 1 - (p - .82) / .18 : (p < .08 ? p / .08 : 1);
    if (fade < .35 && (Math.floor(age / 60) % 2)) return true;
    var sz = sprSize(it.what), sw = sz[0], sh = sz[1];
    // swims / drifts across past the submarine, from one side to the other
    var travel = lw + sw + 20;
    var x = it.side > 0 ? (-sw - 10 + p * travel) : (lw + 10 - p * travel);
    var flip = it.side < 0; // sprites face right by default; flip when moving left
    if (it.what === "ammonite" || it.what === "amber" || it.what === "trexSkull" || it.what === "trilobite") flip = false;
    var yBase = sub.y0 - sh - 5 - (it.seed % 3) * 3;
    var y = yBase + Math.sin(t * 2.4 + it.seed) * 2 + (it.what === "amber" || it.what === "ammonite" ? -Math.sin(p * Math.PI) * 6 : 0);
    if (it.what === "trexSkull") y = sub.y0 + 10; // resting on a rock shelf below the sub
    lx.save();
    lx.globalAlpha = 1;
    if (it.what === "trexSkull") {
      // rock shelf
      px(lx, "#4a3a2c", x - 4, y + sh, sw + 8, 3); px(lx, "#5e4a38", x - 2, y + sh - 1, sw + 4, 1);
      px(lx, "#3a2c22", x - 6, y + sh + 3, sw + 12, 2);
    }
    if (it.what === "amber") { var glow = .18 + .12 * Math.sin(t * 5); lx.fillStyle = "rgba(255,180,60," + glow.toFixed(2) + ")"; lx.fillRect(Math.round(x) - 3, Math.round(y) - 3, sw + 6, sh + 6); }
    var pal = PAL[it.what];
    putSpr(lx, SPR[it.what], pal, x, y, flip);
    // sparkles around the discovery
    var SPK = ["#ffffff", "#fff0b0", "#ffd34a", "#bff6d8"];
    for (var s = 0; s < 4; s++) {
      var ph = Math.floor(t * 5 + s * 1.7 + it.seed);
      if (ph % 3 === 2) continue;
      var sx = x + [-3, sw + 2, -2, sw + 1][s], syy = y + [1, 3, sh - 1, sh - 3][s];
      lx.fillStyle = SPK[(ph + s) % SPK.length];
      lx.fillRect(Math.round(sx), Math.round(syy), 1, 1);
      if (ph % 3 === 0) { lx.fillRect(Math.round(sx) - 1, Math.round(syy), 3, 1); lx.fillRect(Math.round(sx), Math.round(syy) - 1, 1, 3); }
    }
    // trail bubbles
    for (var b = 0; b < 3; b++) {
      var bp = ((t * .8 + b / 3 + it.seed % 5 / 5) % 1);
      lx.fillStyle = "rgba(220,250,240,.7)";
      lx.fillRect(Math.round(x + sw / 2 + Math.sin(bp * 6 + b) * 3), Math.round(y - 2 - bp * 9), b === 1 ? 2 : 1, b === 1 ? 2 : 1);
    }
    lx.restore();
    return true;
  }

  function drawAsh(lx, it, sub, lw, lh, now, reduce) {
    var age = now - it.start;
    if (age < 0 || age > ASH_DUR) return false;
    var p = age / ASH_DUR, t = reduce ? 0 : age / 1000;
    var fade = p > .8 ? 1 - (p - .8) / .2 : (p < .1 ? p / .1 : 1);
    if (fade < .35 && (Math.floor(age / 60) % 2)) return true;
    var pw = 30, ph = 22;
    var travel = lw + pw + 20;
    var cx = it.side < 0 ? (lw + 10 - p * travel) + pw / 2 : (-pw - 10 + p * travel) + pw / 2;
    var cy = sub.y0 + 2 + Math.sin(t * 1.6 + it.seed) * 1.5 - p * 6;
    // billowing dark charcoal-slate clouds
    var blobs = [[0, 0, 9, 6], [-8, 2, 6, 5], [8, 1, 7, 5], [-3, -5, 6, 5], [4, -6, 5, 4], [-11, -2, 4, 3], [12, -3, 4, 3], [1, 5, 8, 4]];
    for (var layer = 0; layer < 2; layer++) {
      for (var b = 0; b < blobs.length; b++) {
        var bl = blobs[b];
        var bx = cx + bl[0] + Math.sin(t * 2 + b * 1.3 + it.seed) * 1.2 + (it.side < 0 ? p * 4 : -p * 4);
        var by = cy + bl[1] + Math.cos(t * 1.7 + b) * .8 - layer * 1;
        var rw = bl[2] - layer * 2, rh = bl[3] - layer;
        if (rw <= 0 || rh <= 0) continue;
        lx.fillStyle = layer ? (b % 2 ? "rgba(70,72,82,.92)" : "rgba(58,60,70,.92)") : (b % 3 === 0 ? "rgba(34,35,42,.95)" : "rgba(44,46,54,.95)");
        for (var j = -rh; j <= rh; j++) {
          var half = Math.round(rw * Math.sqrt(Math.max(0, 1 - (j * j) / (rh * rh))));
          lx.fillRect(Math.round(bx - half), Math.round(by + j), half * 2 + 1, 1);
        }
      }
    }
    // glowing ember flecks
    for (var e = 0; e < 12; e++) {
      var ep = ((t * .9 + e / 12 + it.seed % 7 / 7) % 1);
      var ex = cx + (hash(e * 3.1 + it.seed) - .5) * pw + Math.sin(t * 3 + e) * 1.5;
      var ey = cy + ph / 2 - ep * (ph + 10);
      var on = ((Math.floor(t * 10 + e * 3) % 4) !== 0);
      if (!on) continue;
      lx.fillStyle = e % 3 === 0 ? "#ffd060" : (e % 3 === 1 ? "#ff9a30" : "#ff6a1a");
      lx.fillRect(Math.round(ex), Math.round(ey), 1, 1);
    }
    // rising heat bubbles
    for (var h = 0; h < 5; h++) {
      var hp = ((t * .7 + h / 5 + it.seed % 3 / 3) % 1);
      lx.fillStyle = "rgba(255,170,90,.55)";
      lx.fillRect(Math.round(cx + (hash(h * 4.7 + it.seed) - .5) * (pw - 6)), Math.round(cy - 6 - hp * 16), h % 2 ? 2 : 1, h % 2 ? 2 : 1);
    }
    return true;
  }

  // ======================================================================
  // Victory finale: prehistoric sea life parades across the trench
  // ======================================================================
  var VIC_END = 7500;
  function triggerJurassicVictory(opts) {
    opts = opts || {};
    victory = { start: nowMs() };
    mega = null;
    return true;
  }
  function victoryActive() { return !!victory && (nowMs() - victory.start) < VIC_END; }

  function drawVictory(lx, lw, lh, subs, reduce) {
    if (!victory) return;
    var a = nowMs() - victory.start;
    if (a > VIC_END) { victory = null; return; }
    var t = reduce ? 0 : a / 1000;
    var fade = a > VIC_END - 900 ? (VIC_END - a) / 900 : 1;
    if (fade < .35 && (Math.floor(a / 60) % 2)) return;
    var topY = subs[0].y0; subs.forEach(function (s) { if (s.y0 < topY) topY = s.y0; });
    var p = a / VIC_END;
    // parade lane above the submarine, and a second lane below
    var laneA = Math.max(20, topY - 30), laneB = Math.min(lh - 24, topY + 26);
    var parade = [
      ["plesiosaur", 0, laneA, 1], ["ammonite", .12, laneA + 8, 1], ["plesiosaur", .26, laneB, 1],
      ["ammonite", .38, laneB - 6, 1], ["coelacanth", .48, laneA + 4, 1], ["ichthyosaur", .6, laneB + 2, 1],
      ["ammonite", .72, laneA - 4, 1], ["plesiosaur", .84, laneA + 12, 1]
    ];
    for (var i = 0; i < parade.length; i++) {
      var pr = parade[i], kind = pr[0];
      var sz = sprSize(kind), sw = sz[0];
      var x = -sw - 10 - pr[1] * (lw + 60) + p * (lw + sw + 40 + pr[1] * (lw + 60)) * 1.15;
      if (x > lw + 10 || x < -sw - 60) continue;
      var y = pr[2] + Math.sin(t * 2.2 + i * 1.1) * 2.5;
      if (kind === "plesiosaur") putSpr(lx, SPR.plesiosaur, PAL.plesiosaurGold, x, y, false);
      else if (kind === "ammonite") putSpr(lx, SPR.ammonite, PAL.ammoniteGold, x, y, false);
      else putSpr(lx, SPR[kind], PAL[kind], x, y, false);
      // sparkle trail
      if ((Math.floor(t * 6 + i) % 3) !== 0) { lx.fillStyle = "#ffe9a0"; lx.fillRect(Math.round(x) - 3, Math.round(y + sz[1] / 2), 1, 1); }
    }
    // golden hydrothermal bubbles rising everywhere
    for (var b = 0; b < 40; b++) {
      var bp = ((t * (.25 + hash(b) * .25) + hash(b * 3.3)) % 1);
      var bx = hash(b * 7.1) * lw + Math.sin(t * 2 + b) * 2;
      var by = lh - bp * (lh + 10);
      lx.fillStyle = b % 3 === 0 ? "rgba(255,220,120,.9)" : "rgba(255,180,70,.75)";
      lx.fillRect(Math.round(bx), Math.round(by), b % 4 === 0 ? 2 : 1, b % 4 === 0 ? 2 : 1);
    }
  }

  // ======================================================================
  // Megalodon 0-score finale (Jurassic Trench Dive finished with zero correct)
  //   phase 1 (0.0-1.2s): water darkens, distant shadow, warning rumble
  //   phase 2 (1.2-3.0s): colossal Megalodon surges out of the deep right toward the sub, jaws opening
  //   phase 3 (3.0-3.5s): CHOMP, screen shake, foam and ember bubble burst; submarine swallowed
  //   phase 4 (3.5-6.5s): jaws shut, Megalodon turns and swims off into the deep, bubbles trail
  // ======================================================================
  var MG_P1 = 1200, MG_P2 = 3000, MG_CHOMP = 3450, MG_END = 6800;
  function triggerMegalodonEat(opts) {
    mega = { start: nowMs(), sub: null };
    victory = null; fxItems = [];
    return true;
  }
  function megaAge() { return mega ? nowMs() - mega.start : -1; }
  function megalodonActive() { return !!mega; }
  function isSubEaten() { return !!mega && megaAge() >= MG_P2; }
  function megalodonPhase() {
    if (!mega) return "none";
    var a = megaAge();
    if (a < MG_P1) return "shadow";
    if (a < MG_P2) return "surge";
    if (a < MG_CHOMP) return "chomp";
    if (a < MG_END) return "swallow";
    return "done";
  }

  // Draw a colossal Megalodon. ox, oy = nose tip when facing left (flip=false means facing LEFT).
  // open: 0 closed .. 1 fully open. Body extends to the right of the nose when facing left.
  var MG_SCALE = 2; // pixel scale: each sprite pixel is 2x2 low-res pixels
  // Base silhouette (facing left), rows are half-res "blocks"; drawn at MG_SCALE.
  var MG_BODY = [
    ".........................................d................",
    "........................................dd................",
    ".......................................ddd................",
    "......................................ddddd...............",
    ".....................................dddddd...............",
    "....................................dddddddd...........d..",
    "..................................ddddddddddd.........dd..",
    "...............................ddddddddddddddd.......ddd..",
    "........................ddddddddddddddddddddddd.....dddd..",
    "....................ddddddddddddddddddddddddddddd..ddddd..",
    "................dddddddddddddddddddddddddddddddddddddddd..",
    ".............ddddddddddddddddddddddddddddddddddddddddddd..",
    "..........dddddddddddddddddddddddddddddddddddddddddddddd..",
    ".......ddddddddddddddddddddddddddddddddddddddddddddddddd..",
    "....dddddddddddddddddddddddddddddddddddddddddddddddddddd..",
    "..ddddddddddddddddddddddddddddddddddddddddddddddddddddd...",
    ".dddddddddddddddddddddddddddddddddddddddddddddddddddddd...",
    "ddddddddddddddddddddddddddddddddddddddddddddddddddddddd...",
    "dddddddddddddddddddddddddddddddddddddddddddddddddddddddd..",
    ".ddddddddddddddddddddddddddddddddddddddddddddddddddddddd..",
    "..dddddddddddddddddddddddddddddddddddddddddddddddddddddd..",
    ".....ddddddddddddddddddddddddddddddddddddddddddddddddddd..",
    "........dddddddddddddddddddddddddd..ddddddddddddddddddd...",
    "............dddddddddddddddddddd......ddddddddddddddddd...",
    "..................ddddddddddddd........ddddddddddddddd....",
    "........................................ddddddddddddd.....",
    "..........................................dddddddddd......",
    "............................................ddddddd.......",
    "..............................................dddd........"
  ];
  function drawMegalodon(lx, noseX, noseY, open, t, faceRight, o) {
    o = o || {};
    var S = MG_SCALE;
    var cols = MG_BODY[0].length, rowsN = MG_BODY.length;
    var W2 = cols * S;
    // local coordinate: u along body from nose (0) to tail, v down from top
    function put(u, v, col, w, h) {
      var X = faceRight ? noseX - (u + (w || 1)) * S : noseX + u * S;
      lx.fillStyle = col; lx.fillRect(Math.round(X), Math.round(noseY + v * S), (w || 1) * S, (h || 1) * S);
    }
    var flash = o.flash || 0;
    var body = flash > 0 ? "#6a6f7a" : "#3a4049", bodyD = "#262b33", back = "#2c313a", belly = "#c9cdd2", bellyD = "#9aa0a8";
    // body
    for (var j = 0; j < rowsN; j++) {
      var r = MG_BODY[j];
      for (var i = 0; i < cols; i++) {
        if (r.charAt(i) !== "d") continue;
        var col = body;
        if (j <= 10 && i > 12) col = back;
        if (j >= 19 && i < 40) col = belly;
        if (j >= 22 && i < 40) col = bellyD;
        if (flash > 0 && (i + j) % 2 === 0) col = "#8a909a";
        put(i, j, col, 1, 1);
      }
    }
    // countershading line and gill slits
    for (var g = 0; g < 5; g++) put(17 + g * 2, 14 + (g % 2), bodyD, 1, 3);
    // battle scars
    put(24, 9, "#5a606a", 4, 1); put(27, 10, "#5a606a", 1, 2); put(30, 12, "#5a606a", 3, 1);
    put(22, 16, "#7a808a", 1, 3); put(23, 17, "#7a808a", 2, 1);
    put(33, 8, "#585e68", 2, 1); put(35, 9, "#585e68", 2, 1);
    // pectoral fin
    for (var pf = 0; pf < 5; pf++) put(20 + pf, 21 + pf, bodyD, 4 - (pf >> 1) + 1, 1);
    // tail shading
    put(50, 4, bodyD, 2, 4); put(52, 22, bodyD, 2, 4);

    // ---------- head and jaws ----------
    // head front occupies u 0..16. Mouth opens by rotating lower jaw down and upper jaw up.
    var gap = Math.round(open * 6); // in blocks
    // clear the mouth area by repainting dark maw
    if (open > 0.02) {
      for (var mv = 13 - Math.round(open * 3); mv <= 20 + gap; mv++) {
        var mu0 = 0, mu1 = 15 - Math.abs(mv - 16) * 0;
        for (var mu = mu0; mu <= mu1; mu++) {
          // triangular mouth cavity widening toward the nose? keep inside head outline
          if (mu > 14) continue;
          if (mv < 11 || mv > 26) continue;
          put(mu, mv, mv > 19 + gap / 2 ? "#5a1a22" : "#3a0c14", 1, 1);
        }
      }
      // throat darkness deeper inside
      for (var tv = 15 - Math.round(open * 2); tv <= 19 + gap; tv++) for (var tu = 7; tu <= 14; tu++) put(tu, tv, "#22060c", 1, 1);
    }
    // upper jaw (moves up as mouth opens)
    var upShift = -Math.round(open * 3);
    // snout top
    for (var uj = 0; uj < 5; uj++) {
      var uStart = [6, 3, 1, 0, 0][uj];
      for (var uu = uStart; uu <= 15; uu++) put(uu, 11 + uj + upShift, uj < 2 ? back : body, 1, 1);
    }
    // upper jaw gum line
    for (var ug = 0; ug <= 14; ug++) put(ug, 16 + upShift, "#8a8f98", 1, 1);
    // upper teeth: double row of white triangles pointing down
    for (var ut = 0; ut < 7; ut++) {
      var ux = 1 + ut * 2;
      put(ux, 17 + upShift, "#ffffff", 1, 2); put(ux + 1, 17 + upShift, "#e8e8e8", 1, 1);
      if (open > .3) { put(ux + 1, 16 + upShift, "#f4f4f4", 1, 1); }
    }
    if (open > .3) for (var ut2 = 0; ut2 < 6; ut2++) put(2 + ut2 * 2, 16 + upShift, "#dcdcdc", 1, 1);
    // lower jaw (moves down)
    var loShift = gap;
    for (var lj = 0; lj < 4; lj++) {
      var lStart = [1, 0, 1, 3][lj];
      for (var lu = lStart; lu <= 15; lu++) put(lu, 19 + lj + loShift - (open > .02 ? 0 : 2), lj > 1 ? bellyD : belly, 1, 1);
    }
    var ljTop = 19 + loShift - (open > .02 ? 0 : 2);
    // lower teeth pointing up
    for (var lt = 0; lt < 7; lt++) { var lx2 = 1 + lt * 2; put(lx2, ljTop - 2, "#ffffff", 1, 2); put(lx2 + 1, ljTop - 1, "#e8e8e8", 1, 1); }
    if (open > .3) for (var lt2 = 0; lt2 < 6; lt2++) put(2 + lt2 * 2, ljTop - 1, "#dcdcdc", 1, 1);

    // ---------- eye: glowing prehistoric amber ----------
    var eyeU = 12, eyeV = 12 + upShift;
    var pulse = .6 + .4 * (.5 + .5 * Math.sin(t * 6));
    put(eyeU - 1, eyeV - 1, "rgba(255,170,40," + (.35 * pulse).toFixed(2) + ")", 4, 4);
    put(eyeU, eyeV, "#ffb020", 2, 2);
    put(eyeU + (faceRight ? 0 : 1), eyeV, "#1a0c04", 1, 2);
    put(eyeU, eyeV, "#ffe08a", 1, 1);
    // nostril
    put(3, 13 + upShift, bodyD, 1, 1);
  }

  function drawFoamBurst(lx, cx, cy, p, t, n, spread, ember) {
    for (var i = 0; i < n; i++) {
      var ang = hash(i * 2.7) * Math.PI * 2, dist = (4 + hash(i * 5.3) * spread) * (0.3 + p * 1.4);
      var bx = cx + Math.cos(ang) * dist, by = cy + Math.sin(ang) * dist * .8 - p * 10 * hash(i * 1.9);
      var big = hash(i * 3.7) > .6;
      if (ember && i % 4 === 0) lx.fillStyle = i % 8 === 0 ? "#ffd060" : "#ff8a2a";
      else lx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,.95)" : "rgba(210,240,245,.85)";
      lx.fillRect(Math.round(bx), Math.round(by), big ? 2 : 1, big ? 2 : 1);
    }
  }

  function drawMegalodonScene(o) {
    if (!T.active || !mega || !o || !o.lx) return;
    var lx = o.lx, lw = o.lw || lx.canvas.width, lh = o.lh || lx.canvas.height;
    var a = megaAge(), reduce = !!o.reduce, t = reduce ? 0 : a / 1000;
    if (a > MG_END + 1200) { mega = null; shakeX = 0; shakeY = 0; return; }
    var subs = lastSubs.length ? lastSubs : [{ x0: Math.round(lw / 2 - 9), y0: Math.round(lh * .62) }];
    if (!mega.sub) mega.sub = { x0: subs[0].x0, y0: subs[0].y0 };
    var sub = mega.sub;
    var subCX = sub.x0 + 9, subCY = sub.y0 + 3;
    updateShake(reduce);

    // darkening deep water
    var dark = Math.min(1, a / MG_P1) * .5;
    if (a > MG_END) dark *= Math.max(0, 1 - (a - MG_END) / 1200);
    lx.fillStyle = "rgba(10,4,2," + dark.toFixed(3) + ")";
    lx.fillRect(0, 0, lw, lh);

    var S = MG_SCALE, bodyLen = 58 * S, bodyH = 29 * S;
    // mouth sits around v=17 blocks -> 34 px from the top of the sprite; nose at u=0
    var mouthV = 17 * S;
    var targetNoseX = subCX - 14;          // nose stops left of the sub so the open mouth surrounds it (facing left)
    var targetNoseY = subCY - mouthV;
    var noseX, noseY, open, faceRight = false;

    if (a < MG_P1) {
      // distant shadow gliding in from the right edge
      var sp = a / MG_P1;
      lx.fillStyle = "rgba(12,14,18," + (.25 + .25 * sp).toFixed(2) + ")";
      var shx = lw - sp * 30;
      lx.fillRect(Math.round(shx), Math.round(subCY - 10), 40, 22);
      lx.fillRect(Math.round(shx + 12), Math.round(subCY - 22), 6, 12);
      return;
    }
    if (a < MG_P2) {
      // surge from the deep right toward the submarine, jaws opening
      var p = ease((a - MG_P1) / (MG_P2 - MG_P1));
      var startX = lw + bodyLen * .75;
      noseX = startX + (targetNoseX - startX) * p;
      noseY = targetNoseY + (1 - p) * 26 + Math.sin(t * 5) * 1.5;
      open = clamp((p - .35) / .6, 0, 1);
      // wake bubbles behind (to the right)
      for (var w = 0; w < 14; w++) {
        lx.fillStyle = "rgba(220,245,245,.6)";
        lx.fillRect(Math.round(noseX + bodyLen * .6 + hash(w * 2.1) * 30 + p * 10), Math.round(noseY + 10 + hash(w * 4.3) * (bodyH - 10)), 1, 1);
      }
      drawMegalodon(lx, noseX, noseY, open, t, false, {});
      drawCaughtSub(lx, sub.x0, sub.y0); // the sub stays visible (and is hidden by the game only once the jaws snap)
      return;
    }
    if (a < MG_CHOMP) {
      // CHOMP: jaws snap shut on the submarine
      var q = (a - MG_P2) / (MG_CHOMP - MG_P2);
      noseX = targetNoseX - Math.sin(q * Math.PI) * 3;
      noseY = targetNoseY + shakeY;
      open = q < .45 ? 1 : Math.max(0, 1 - (q - .45) / .4);
      // submarine is drawn inside the mouth until swallowed (the game hides its own sprite via isSubEaten)
      drawMegalodon(lx, noseX + shakeX, noseY, open, t, false, { flash: q < .2 ? 1 : 0 });
      if (q < .45) drawCaughtSub(lx, sub.x0 + shakeX, sub.y0 + shakeY); // visible inside the open jaws until they snap shut
      if (q >= .35) drawFoamBurst(lx, subCX, subCY, (q - .35) / .65, t, 46, 26, true);
      // impact flash ring
      if (q < .35) { lx.fillStyle = "rgba(255,240,200," + (.6 * (1 - q / .35)).toFixed(2) + ")"; lx.fillRect(subCX - 14, subCY - 1, 28, 2); lx.fillRect(subCX - 1, subCY - 12, 2, 24); }
      return;
    }
    // swallow: jaws shut, Megalodon turns and swims off into the deep right, sinking slightly
    var r = clamp((a - MG_CHOMP) / (MG_END - MG_CHOMP), 0, 1);
    var gulp = Math.sin(Math.min(1, r * 4) * Math.PI) * 1;
    if (r < .22) {
      // brief pause with a gulp, facing left
      noseX = targetNoseX + r * 20; noseY = targetNoseY + gulp;
      drawMegalodon(lx, noseX, noseY, 0, t, false, {});
    } else {
      var rr = (r - .22) / .78;
      // swim away to the right, facing right: nose leads on the right side
      var noseRight = targetNoseX + 30 + rr * rr * (lw + bodyLen + 40);
      noseY = targetNoseY + 6 + rr * 30 + Math.sin(t * 3) * 1.5;
      drawMegalodon(lx, noseRight, noseY, 0, t, true, {});
      // bubble trail
      for (var b = 0; b < 22; b++) {
        var bxp = noseRight - bodyLen * .2 - hash(b * 3.3) * 40 - rr * 20;
        var byp = noseY + bodyH * .5 + (hash(b * 1.7) - .5) * 20 - ((t * 12 + b * 3) % 20);
        lx.fillStyle = b % 3 ? "rgba(220,245,245,.7)" : "rgba(255,190,100,.6)";
        lx.fillRect(Math.round(bxp), Math.round(byp), b % 4 === 0 ? 2 : 1, b % 4 === 0 ? 2 : 1);
      }
    }
    if (r < .5) drawFoamBurst(lx, subCX, subCY - r * 20, .6 + r, t, 24, 20, true);
  }

  function drawCaughtSub(lx, x0, y0) {
    lx.fillStyle = "#1a1a2e"; lx.fillRect(x0 - 1, y0, 20, 6); lx.fillRect(x0 + 1, y0 - 1, 16, 8); lx.fillRect(x0 + 6, y0 - 4, 7, 4);
    lx.fillStyle = "#f2b33d"; lx.fillRect(x0, y0 + 1, 18, 4); lx.fillRect(x0 + 2, y0, 14, 6); lx.fillStyle = "#ffd36b"; lx.fillRect(x0 + 7, y0 - 3, 5, 3); lx.fillRect(x0 + 3, y0 + 1, 12, 1);
    lx.fillStyle = "#1a1a2e"; lx.fillRect(x0 + 10, y0 - 6, 1, 3); lx.fillRect(x0 + 10, y0 - 6, 3, 1);
    lx.fillStyle = "#48e6ff"; lx.fillRect(x0 + 12, y0 + 2, 2, 2); lx.fillRect(x0 + 8, y0 + 2, 2, 2);
    lx.fillStyle = "#c9a24a"; lx.fillRect(x0 - 3, y0 + 1, 2, 4);
  }

  // Draws all active Jurassic effects. Called automatically after drawSub.
  function drawEffects(o) {
    if (!T.active || !o || !o.lx) return;
    var lx = o.lx;
    var lw = o.lw || (lx.canvas && lx.canvas.width) || 130, lh = o.lh || (lx.canvas && lx.canvas.height) || 281;
    var now = nowMs();
    var subs = subsSeen.length ? subsSeen : (lastSubs.length ? lastSubs : [{ x0: Math.round(o.x0 || (lw / 2 - 9)), y0: Math.round(o.y0 || lh * .62) }]);
    var reduce = !!o.reduce;
    var anchor = subs[0];
    if (o.index !== undefined && subs[o.index]) anchor = subs[o.index];
    fxItems = fxItems.filter(function (it) {
      return it.kind === "ash" ? drawAsh(lx, it, anchor, lw, lh, now, reduce) : drawDiscovery(lx, it, anchor, lw, lh, now, reduce);
    });
    if (victory) drawVictory(lx, lw, lh, subs, reduce);
    if (mega) drawMegalodonScene({ lx: lx, lw: lw, lh: lh, reduce: reduce });
    else { shakeX = 0; shakeY = 0; }
  }

  var drawnFrame = -1;
  function afterSub(o) {
    var idx = o.index || 0;
    if (idx === 0) { if (subsSeen.length) lastSubs = subsSeen.filter(Boolean); subsSeen = []; }
    subsSeen[idx] = { x0: Math.round(o.x0), y0: Math.round(o.y0) };
    if (!fxItems.length && !victory && !mega) return;
    if (idx !== 0) return; // draw once per frame, anchored on the first submarine
    try { drawEffects(o); } catch (e) { /* never break the game render */ }
  }

  T.spawnDiscovery = spawnDiscovery;
  T.spawnVolcanicAsh = spawnVolcanicAsh;
  T.triggerOutcome = triggerOutcome;
  T.triggerMegalodonEat = triggerMegalodonEat;
  T.isSubEaten = isSubEaten;
  T.megalodonHidesSub = isSubEaten;
  T.megalodonActive = megalodonActive;
  T.megalodonPhase = megalodonPhase;
  T.triggerJurassicVictory = triggerJurassicVictory;
  T.victoryActive = victoryActive;
  T.clearEffects = clearEffects;
  T.drawEffects = drawEffects;
  T.discoveries = DISCOVERIES.slice();

  // ======================================================================
  // 8-bit prehistoric adventure audio engine (Web Audio API), window.FathomJurassicAudio
  // ======================================================================
  (function () {
    var A = {
      musicWanted: false, musicOn: false, ctx: null, master: null, musicBus: null, timer: null, watch: null,
      nextTime: 0, step: 0, volume: 0.55, noiseBuf: null
    };
    function soundMuted() {
      try {
        if (W.FathomSound && typeof W.FathomSound.isEnabled === "function") return !W.FathomSound.isEnabled();
        var s = W.localStorage, v = s && s.getItem("fathom-sound");
        if (v != null) { v = String(v).trim().toLowerCase(); return v === "off" || v === "false" || v === "0" || v === "muted"; }
      } catch (e) {}
      return false;
    }
    // music volume: explicit setVolume wins; otherwise follow the saved Music Volume setting
    var volumeSet = false;
    function settingsMusicVolume() {
      try {
        var raw = W.localStorage && W.localStorage.getItem("fathom_settings_v1");
        if (raw) { var o = JSON.parse(raw); if (o && isFinite(+o.musicVolume)) return Math.max(0, Math.min(1, +o.musicVolume / 100)); }
      } catch (e) {}
      return null;
    }
    function syncMusicVolume() {
      if (volumeSet) return;
      var v = settingsMusicVolume();
      if (v !== null && v !== A.volume) { A.volume = v; try { if (A.musicBus) A.musicBus.gain.value = A.volume; } catch (e) {} }
    }
    function sfxLevel() {
      try { if (W.FathomSound && typeof W.FathomSound.getVolume === "function") { var v = +W.FathomSound.getVolume(); if (isFinite(v)) return Math.max(0, Math.min(1, v)); } } catch (e) {}
      return 1;
    }
    function ensure() {
      if (A.ctx) return A.ctx;
      var Ctor = W.AudioContext || W.webkitAudioContext;
      if (!Ctor) return null;
      try {
        A.ctx = new Ctor();
        A.master = A.ctx.createGain(); A.master.gain.value = 1; A.master.connect(A.ctx.destination);
        A.musicBus = A.ctx.createGain(); A.musicBus.gain.value = A.volume; A.musicBus.connect(A.master);
        syncMusicVolume();
      } catch (e) { A.ctx = null; }
      return A.ctx;
    }
    function resume(c) { try { if (c.state === "suspended" && c.resume) { var p = c.resume(); if (p && p.catch) p.catch(function () {}); } } catch (e) {} }
    function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
    function voice(c, o) {
      try {
        var t0 = o.t, osc = c.createOscillator(), g = c.createGain();
        osc.type = o.type || "square";
        osc.frequency.setValueAtTime(midi(o.n), t0);
        if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, midi(o.n + o.slide)), t0 + o.dur);
        var v = o.vol || 0.05, att = o.att || 0.008;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(v, t0 + att);
        g.gain.setValueAtTime(v, t0 + Math.max(att, o.dur * 0.7));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
        osc.connect(g); g.connect(o.out || A.master);
        osc.start(t0); osc.stop(t0 + o.dur + 0.05);
      } catch (e) {}
    }
    function noise(c) {
      if (A.noiseBuf && A.noiseBuf.sampleRate === c.sampleRate) return A.noiseBuf;
      var len = Math.floor(c.sampleRate * 1.0), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      A.noiseBuf = b; return b;
    }
    // filtered noise burst helper
    function burst(c, t0, dur, type, f0, f1, vol, out, q) {
      try {
        var src = c.createBufferSource(); src.buffer = noise(c); src.loop = true;
        var flt = c.createBiquadFilter(); flt.type = type || "lowpass"; flt.Q.value = q || 1;
        flt.frequency.setValueAtTime(f0, t0); if (f1) flt.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
        var g = c.createGain();
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.05, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(flt); flt.connect(g); g.connect(out || A.master);
        src.start(t0); src.stop(t0 + dur + 0.05);
      } catch (e) {}
    }
    // tribal drum: low tom (pitch drop) or dry tap
    function drum(c, t0, low, vol, out) {
      if (low) { voice(c, { t: t0, n: 43, type: "sine", dur: 0.22, vol: vol, slide: -12, att: 0.003, out: out }); burst(c, t0, 0.06, "lowpass", 900, 200, vol * 0.5, out); }
      else burst(c, t0, 0.05, "bandpass", 1800, 900, vol * 0.8, out, 1.5);
    }

    // Songs as eighth-note steps: [midi or 0 = rest, length in steps]. Bass roots per bar. D minor / D dorian adventure feel.
    var SONGS = [
      { name: "Primeval Trench", bass: [38, 38, 34, 36, 38, 38, 41, 36], seq: [
        [62, 1], [65, 1], [69, 2], [67, 1], [65, 1], [64, 2], [62, 1], [65, 1], [69, 1], [72, 1], [70, 2], [69, 2],
        [67, 1], [69, 1], [70, 2], [69, 1], [67, 1], [65, 2], [64, 1], [62, 1], [64, 2], [62, 4]] },
      { name: "Ammonite Drift", bass: [34, 34, 41, 36, 34, 38, 41, 36], seq: [
        [69, 2], [70, 1], [72, 1], [74, 2], [72, 2], [70, 1], [69, 1], [67, 4],
        [65, 2], [67, 1], [69, 1], [70, 2], [69, 2], [67, 1], [65, 1], [64, 2], [62, 2]] },
      { name: "Volcano March", bass: [36, 36, 39, 41, 36, 36, 34, 36], seq: [
        [60, 1], [60, 1], [63, 2], [67, 2], [65, 1], [63, 1], [62, 2], [60, 2],
        [63, 1], [65, 1], [67, 2], [70, 2], [68, 1], [67, 1], [65, 2], [63, 2], [60, 4]] }
    ];
    var STEP = 60 / 112 / 2; // eighth note at 112 bpm
    function songSteps(song) { var n = 0; song.seq.forEach(function (e) { n += e[1]; }); return n; }
    function noteAt(song, step) {
      var acc = 0;
      for (var i = 0; i < song.seq.length; i++) { if (step < acc + song.seq[i][1]) return step === acc ? song.seq[i] : null; acc += song.seq[i][1]; }
      return null;
    }
    function scheduleStep(c, song, step, t) {
      var out = A.musicBus;
      var note = noteAt(song, step);
      if (note && note[0]) {
        voice(c, { t: t, n: note[0], type: "square", dur: STEP * note[1] * 0.85, vol: 0.04, out: out });
        voice(c, { t: t, n: note[0] - 12, type: "triangle", dur: STEP * note[1] * 0.6, vol: 0.025, out: out });
      }
      var inBar = step % 8;
      var root = song.bass[Math.floor(step / 8) % song.bass.length];
      if (inBar === 0 || inBar === 3 || inBar === 6) voice(c, { t: t, n: root, type: "triangle", dur: STEP * 1.8, vol: 0.09, out: out });
      else if (inBar === 4) voice(c, { t: t, n: root + 7, type: "triangle", dur: STEP * 1.4, vol: 0.05, out: out });
      // tribal percussion: deep drum on 0 and 3, 6; taps on the off beats
      if (inBar === 0 || inBar === 3 || inBar === 6) drum(c, t, true, 0.12, out);
      if (inBar === 2 || inBar === 5 || inBar === 7) drum(c, t, false, 0.05, out);
    }
    function tick() {
      try {
        var c = A.ctx; if (!c || !A.musicOn) return;
        if (soundMuted()) { stopMusicInternal(false); return; }
        syncMusicVolume();
        while (A.nextTime < c.currentTime + 0.25) {
          var total = 0, idx = 0, local = A.step;
          for (idx = 0; idx < SONGS.length; idx++) { var n = songSteps(SONGS[idx]) + 4; if (local < total + n) break; total += n; }
          if (idx >= SONGS.length) { A.step = 0; total = 0; idx = 0; local = 0; }
          var ls = local - total, len = songSteps(SONGS[idx]);
          if (ls < len && A.nextTime >= c.currentTime - 0.05) scheduleStep(c, SONGS[idx], ls, Math.max(A.nextTime, c.currentTime));
          A.nextTime += STEP; A.step++;
        }
      } catch (e) {}
    }
    function startMusic() {
      try {
        A.musicWanted = true;
        if (soundMuted()) { watchMute(); return false; }
        var c = ensure(); if (!c) return false;
        resume(c);
        if (A.musicOn) return true;
        A.musicOn = true; A.step = 0; A.nextTime = c.currentTime + 0.08;
        try { A.musicBus.gain.cancelScheduledValues(c.currentTime); A.musicBus.gain.setValueAtTime(A.volume, c.currentTime); } catch (e) {}
        A.timer = setInterval(tick, 60); tick();
        watchMute();
        return true;
      } catch (e) { return false; }
    }
    function watchMute() {
      if (A.watch) return;
      A.watch = setInterval(function () {
        try {
          if (!A.musicWanted) { clearInterval(A.watch); A.watch = null; return; }
          if (soundMuted()) { if (A.musicOn) stopMusicInternal(false); }
          else if (!A.musicOn) { A.musicWanted = false; startMusic(); }
        } catch (e) {}
      }, 300);
    }
    function stopMusicInternal(clearWanted) {
      try { if (A.timer) clearInterval(A.timer); } catch (e) {}
      A.timer = null; A.musicOn = false;
      if (clearWanted) { A.musicWanted = false; try { if (A.watch) clearInterval(A.watch); } catch (e) {} A.watch = null; }
      try {
        if (A.ctx && A.musicBus) {
          var t = A.ctx.currentTime, b = A.musicBus;
          b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(0.0001, t + 0.15);
        }
      } catch (e) {}
    }
    function stopMusic() { stopMusicInternal(true); return true; }

    function sfxOut(c) { var lvl = sfxLevel(); if (lvl <= 0) return null; var g = c.createGain(); g.gain.value = lvl; g.connect(c.destination); return g; }
    function ready() { if (soundMuted()) return null; var c = ensure(); if (!c) return null; resume(c); return c; }

    // resonant ancient stone / marimba discovery chime: rising pentatonic with wooden knock
    function playDiscovery() {
      try {
        var c = ready(); if (!c) return false;
        var out = sfxOut(c); if (!out) return false;
        var t = c.currentTime + 0.02;
        burst(c, t, 0.05, "bandpass", 1200, 600, 0.08, out, 2);
        [[74, 0], [77, 0.09], [81, 0.18], [86, 0.27]].forEach(function (n) {
          voice(c, { t: t + n[1], n: n[0], type: "sine", dur: 0.55, vol: 0.09, att: 0.004, out: out });
          voice(c, { t: t + n[1], n: n[0] + 12, type: "triangle", dur: 0.18, vol: 0.02, att: 0.003, out: out });
        });
        voice(c, { t: t + 0.36, n: 89, type: "sine", dur: 0.9, vol: 0.05, att: 0.01, out: out });
        setTimeout(function () { try { out.disconnect(); } catch (e) {} }, 2000);
        return true;
      } catch (e) { return false; }
    }
    // low rumbling volcanic hiss
    function playVolcanicAsh() {
      try {
        var c = ready(); if (!c) return false;
        var out = sfxOut(c); if (!out) return false;
        var t = c.currentTime + 0.02;
        // rumble
        burst(c, t, 2.2, "lowpass", 260, 70, 0.22, out);
        voice(c, { t: t, n: 28, type: "sawtooth", dur: 2.0, vol: 0.05, att: 0.3, slide: -4, out: out });
        voice(c, { t: t, n: 35, type: "triangle", dur: 1.8, vol: 0.04, att: 0.2, slide: -3, out: out });
        // hiss of ash and steam
        burst(c, t + 0.1, 1.8, "bandpass", 2400, 5200, 0.07, out, 0.8);
        // crackling ember pops
        for (var i = 0; i < 14; i++) burst(c, t + 0.2 + i * 0.11 + Math.random() * 0.05, 0.035, "highpass", 3000, 0, 0.05, out);
        // heat bubbles
        for (var b = 0; b < 8; b++) voice(c, { t: t + 0.4 + b * 0.17, n: 48 + Math.floor(Math.random() * 8), type: "sine", dur: 0.08, vol: 0.03, slide: 6, out: out });
        setTimeout(function () { try { out.disconnect(); } catch (e) {} }, 3000);
        return true;
      } catch (e) { return false; }
    }
    // deep ominous 2-note bass pulse into a huge prehistoric crunch + rumble
    function playMegalodonChomp() {
      try {
        var c = ready(); if (!c) return false;
        var out = sfxOut(c); if (!out) return false;
        var t = c.currentTime + 0.02;
        // two-note bass pulse (dum... dum...) repeating and rising in tension until the chomp at ~3.0s
        var pulses = [0.0, 0.45, 1.2, 1.6, 2.1, 2.45, 2.75];
        pulses.forEach(function (at, i) {
          var n = i % 2 ? 29 : 31;
          voice(c, { t: t + at, n: n, type: "sine", dur: 0.38, vol: 0.16, att: 0.01, slide: -2, out: out });
          voice(c, { t: t + at, n: n + 12, type: "triangle", dur: 0.3, vol: 0.04, att: 0.01, out: out });
        });
        // low dread drone as it surges in
        voice(c, { t: t + 1.2, n: 26, type: "sawtooth", dur: 1.8, vol: 0.035, att: 0.5, slide: 3, out: out });
        burst(c, t + 1.2, 1.8, "lowpass", 300, 900, 0.08, out); // rushing water
        // CHOMP at 3.0s: huge crunch
        var ch = t + 3.0;
        voice(c, { t: ch, n: 30, type: "square", dur: 0.25, vol: 0.12, slide: -10, out: out });
        burst(c, ch, 0.35, "lowpass", 3500, 200, 0.4, out);
        burst(c, ch + 0.03, 0.18, "bandpass", 1500, 500, 0.25, out, 1.2);
        for (var k = 0; k < 8; k++) burst(c, ch + 0.02 + k * 0.025, 0.04, "highpass", 2500, 0, 0.12, out); // bone-crunch crackle
        // deep roar
        voice(c, { t: ch + 0.05, n: 33, type: "sawtooth", dur: 1.3, vol: 0.09, att: 0.05, slide: -7, out: out });
        voice(c, { t: ch + 0.05, n: 40, type: "square", dur: 1.1, vol: 0.035, att: 0.05, slide: -6, out: out });
        // rumble fading as it swims off
        burst(c, ch + 0.2, 2.6, "lowpass", 500, 60, 0.22, out);
        voice(c, { t: ch + 0.3, n: 24, type: "triangle", dur: 2.4, vol: 0.08, att: 0.1, slide: -3, out: out });
        for (var b = 0; b < 18; b++) voice(c, { t: ch + 0.5 + b * 0.1, n: 50 + Math.floor(Math.random() * 10) - b * 0.5, type: "sine", dur: 0.08, vol: 0.035, slide: 6, out: out });
        setTimeout(function () { try { out.disconnect(); } catch (e) {} }, 7500);
        return true;
      } catch (e) { return false; }
    }
    // heroic 8-bit adventure fanfare
    function playVictory() {
      try {
        var c = ready(); if (!c) return false;
        var out = sfxOut(c); if (!out) return false;
        var t = c.currentTime + 0.02, e = 0.13;
        var mel = [[62, 1], [67, 1], [70, 1], [74, 2], [72, 1], [74, 1], [77, 3], [74, 1], [77, 1], [79, 4]];
        var at = 0;
        mel.forEach(function (n) {
          voice(c, { t: t + at * e, n: n[0], type: "square", dur: e * n[1] * 0.9, vol: 0.055, out: out });
          voice(c, { t: t + at * e, n: n[0] - 12, type: "triangle", dur: e * n[1] * 0.9, vol: 0.05, out: out });
          at += n[1];
        });
        for (var d = 0; d < 8; d++) drum(c, t + d * e * 2, d % 2 === 0, 0.1, out);
        [62, 67, 70, 74].forEach(function (n) { voice(c, { t: t + 12 * e, n: n, type: "square", dur: 1.2, vol: 0.03, out: out }); });
        setTimeout(function () { try { out.disconnect(); } catch (e) {} }, 4500);
        return true;
      } catch (e) { return false; }
    }

    W.FathomJurassicAudio = {
      startMusic: startMusic,
      stopMusic: stopMusic,
      playDiscovery: playDiscovery,
      playVolcanicAsh: playVolcanicAsh,
      playMegalodonChomp: playMegalodonChomp,
      playVictory: playVictory,
      isMusicPlaying: function () { return !!A.musicOn; },
      isMuted: soundMuted,
      setVolume: function (v) { try { volumeSet = true; A.volume = Math.max(0, Math.min(1, +v || 0)); if (A.musicBus) A.musicBus.gain.value = A.volume; } catch (e) {} },
      getVolume: function () { syncMusicVolume(); return A.volume; },
      songs: SONGS.map(function (s) { return s.name; })
    };
  })();

  W.FathomJurassicTheme = T;
})();
