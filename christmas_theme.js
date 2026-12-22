/* Fathom: holly-jolly Arctic Christmas Dive canvas theme.
 * Self-contained pixel-art theme for <canvas id="sea">. Nothing is drawn unless
 * window.FathomChristmasTheme.active is true (or setActive(true) was called).
 *
 * Integration (preferred, exact): call these from index.html's render(), passing
 *   env = { lx, lw, lh, sy, mpp, cam, t, ts, reduce }
 *   1. after the sky/water/surface rows are painted:  FathomChristmasTheme.drawBackground(env)
 *   2. after marine snow, before the submarine:      FathomChristmasTheme.drawScene(env)
 *   3. right after each drawSubSprite(x0,y0,...):     FathomChristmasTheme.drawSub({ lx, x0, y0, t, ts, reduce, index })
 *   4. zone label:                                   FathomChristmasTheme.zoneAt(depth)
 *
 * Integration (no-edit fallback): FathomChristmasTheme.install() wraps the upscale
 * drawImage onto #sea, repaints the Arctic scene on the low-res buffer and paints the
 * Santa hat + lights on every submarine (solo and multiplayer). See README notes below.
 *
 * Christmas effects: FathomChristmasTheme.triggerOutcome('coal' | 'present') on a miss / hit,
 *   triggerSleigh() at the end of a round or on the summary, clearEffects() to remove them.
 *   They are drawn automatically right after drawSub (solo and multiplayer, both integrations).
 * Audio: FathomChristmasAudio.startMusic() / stopMusic() / playSantaHoHoHo().
 */
(function () {
  "use strict";
  var W = typeof window !== "undefined" ? window : globalThis;

  // ---------- helpers ----------
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function putSpr(lx, rows, pal, x, y, flip) {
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
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function mix(a, b, f) { return "rgb(" + a.map(function (c, j) { return Math.round(c + (b[j] - c) * f); }).join(",") + ")"; }
  var FLOOR = 10935;

  // ---------- palettes ----------
  // Arctic sky: deep twilight indigo at the top, soft pink-lavender glow at the horizon
  var SKY_TOP = [14, 20, 58], SKY_HOR = [150, 128, 190];
  // Frosty icy turquoise Arctic water, deepening with depth
  var WATER = [[0, [92, 196, 214]], [60, [58, 164, 196]], [200, [36, 124, 168]], [1000, [20, 76, 128]], [4000, [10, 40, 84]], [6000, [6, 22, 56]], [7600, [3, 10, 32]], [FLOOR, [3, 10, 32]]];
  function waterCol(d) {
    for (var i = 1; i < WATER.length; i++) if (d <= WATER[i][0]) { var a = WATER[i - 1], b = WATER[i]; return mix(a[1], b[1], (d - a[0]) / (b[0] - a[0])); }
    return "rgb(3,10,32)";
  }
  var LIGHTS = ["#ff3b4a", "#ffd34a", "#3ee06a", "#4aa8ff", "#ff7ad0"];

  // ---------- sprites ----------
  var SPR = {
    penguin: [
      "....rr.....",
      "...rrrrw...",
      "....kkkk...",
      "...kkkkkk..",
      "..kkwkkwkk.",
      "..kkwwwwkk.",
      ".gkkwooowkg",
      ".rkwwooowkr",
      ".gkwwwwwwkg",
      "..kwwwwwwk.",
      "..kwwwwwwk.",
      "...kkkkkk..",
      "...oo..oo.."],
    penguinChick: [
      "...rr...",
      "..rrrw..",
      "..gggg..",
      ".gwwwwg.",
      ".gwkwkg.",
      ".gwwoow.",
      ".gwwwwwg",
      "..gwwgg.",
      "..oo.oo."],
    narwhal: [
      "..............k...w...k...w..",
      "...............k..w..k..w....",
      "................k.w.k.w......",
      "....................kw.......",
      "..........bbbbbbbbbb.........",
      "..b.....bbbbbbbbbbbbbb.......",
      ".bbb..bbbbbbbbbbbbbbbbbe.....",
      "..bbbbbbbbbbbbbbbbbbbbbb.....",
      "....bbbbwwwwwwwwwwbbbbb......",
      ".........wwwwwwwww..........."],
    polarBear: [
      "..........ww.ww......",
      ".........wwwwwww.....",
      "..wwwwwwwwwwwwwwwk...",
      ".wwwwwwwwwwwwwwwwww..",
      ".wwwwwwwwwwwwwwwww...",
      "..ww...www....ww.....",
      "..ww.....w....ww....."],
    seal: [
      "..................ssss....",
      "..s.............sssssss...",
      ".sss...ssssssssssssssse...",
      "..sssssssssssssssssssssr..",
      "....sssssssswwwwwwwwwss...",
      "........wwwwwwwwwwww......"],
    beluga: [
      "..........wwwwwww.........",
      ".......wwwwwwwwwwww.......",
      "..w..wwwwwwwwwwwwwwww.....",
      ".wwwwwwwwwwwwwwwwwwwwe....",
      "..wwwwwwwwwwwwwwwwwwww....",
      "....wwwwwwwwwwwwwwww......"],
    jelly: [
      "...ggg...",
      "..rrRrr..",
      ".rRrrrrr.",
      ".rrrrrwr.",
      ".rrRrrrr.",
      "..ggggg..",
      "..y.y.y..",
      ".y..y..y.",
      "..y.y.y..",
      ".y...y..y"],
    jelly2: [
      "...ggg...",
      "..ggGgg..",
      ".gGggggg.",
      ".gggggwg.",
      ".ggGgggg.",
      "..ggggg..",
      ".y.y.y...",
      "..y..y.y.",
      ".y.y..y..",
      "y..y...y."],
    candy: [
      "..rw.",
      ".rw..",
      ".wr..",
      "rw...",
      "wr...",
      "rw...",
      "wr...",
      "rw..."],
    holly: [
      ".g..g.",
      "gGggGg",
      ".grrg.",
      "gGrrGg",
      ".g..g."],
    present: [
      ".y.y.",
      "ryyyr",
      "yyyyy",
      "ryyyr",
      "ryyyr"],
    pine: [
      "...g...",
      "..gwg..",
      "..ggg..",
      ".ggwgg.",
      ".ggggg.",
      "gggwggg",
      "...t...",
      "...t..."],
    signpost: [
      ".rw..",
      "rw.rw",
      "w..rw",
      "rw.w.",
      ".rw..",
      "..rw.",
      "..rw.",
      "..rw.",
      "..rw.",
      "..rw.",
      "..rw."],
    hat: [
      "........ww..",
      ".......wwww.",
      "........ww..",
      "......rrr...",
      ".....rrrrr..",
      "....rrrrrr..",
      "...rrrrrrr..",
      "..rrrrrrrr..",
      ".wwwwwwwww..",
      ".wwwwwwwww.."]
  };
  var PAL = {
    penguin: { k: "#1c2340", w: "#f4fbff", o: "#ffb13b", r: "#e2303f", g: "#2faa55" },
    chick: { r: "#e2303f", g: "#8b8f9e", w: "#f4fbff", k: "#1c2340", o: "#ffb13b" },
    narwhal: { k: "#e2303f", w: "#ffffff", b: "#8fb8dc", e: "#1c2340" },
    bear: { w: "#f3f8fc", k: "#1c2340" },
    seal: { s: "#a9b4c4", w: "#dfe6ee", e: "#1c2340", r: "#ff2a2a" },
    beluga: { w: "#f7fbff", e: "#1c2340" },
    jellyR: { g: "#f2c14e", r: "rgba(235,60,80,.85)", R: "rgba(255,140,150,.95)", w: "#ffffff", y: "rgba(255,226,140,.8)" },
    jellyG: { g: "#f2c14e", r: "rgba(50,190,110,.85)", R: "rgba(140,240,180,.95)", w: "#ffffff", y: "rgba(255,226,140,.8)", G: "rgba(170,255,200,.95)" },
    jellyB: { g: "#f2c14e", r: "rgba(70,130,240,.85)", R: "rgba(150,190,255,.95)", w: "#ffffff", y: "rgba(255,226,140,.8)" },
    candy: { r: "#e83a4a", w: "#ffffff" },
    holly: { g: "#1f8a45", G: "#3fc46a", r: "#e2303f" },
    present: { y: "#ffd34a", r: "#e2303f" },
    pine: { g: "#1f7a45", w: "#eef8ff", t: "#6b4423" },
    sign: { r: "#e2303f", w: "#ffffff" },
    hat: { r: "#e62a3b", w: "#ffffff" }
  };
  // fix jellyG palette keys: jelly2 uses G
  PAL.jellyG.G = "rgba(170,255,200,.95)";

  // creature lanes: [depth meters, kind, xFrac, dir, speed]
  var LIFE = [
    [45, "penguin", .25, 1, 3], [90, "bear", .7, -1, 1.6], [140, "chick", .5, 1, 2.2],
    [190, "seal", .3, -1, 2.6], [260, "narwhal", .6, 1, 2.4], [340, "penguin", .8, -1, 3],
    [420, "beluga", .2, 1, 1.8], [520, "seal", .65, 1, 2.4], [640, "narwhal", .35, -1, 2.2],
    [760, "jellyR", .5, 1, .5], [900, "bear", .25, 1, 1.4], [1050, "beluga", .7, -1, 1.8],
    [1250, "jellyG", .3, -1, .5], [1450, "penguin", .55, 1, 2.6], [1700, "narwhal", .75, 1, 2],
    [2000, "jellyB", .2, 1, .5], [2300, "seal", .45, -1, 2.2], [2700, "jellyR", .65, -1, .5],
    [3100, "beluga", .3, 1, 1.6], [3500, "jellyG", .8, 1, .5], [3900, "narwhal", .4, -1, 1.8],
    [4400, "jellyB", .55, -1, .5], [4900, "penguin", .3, 1, 2.2], [5400, "jellyR", .7, 1, .5],
    [6000, "beluga", .5, -1, 1.5], [6600, "jellyG", .25, 1, .5], [7200, "narwhal", .6, 1, 1.6],
    [7900, "jellyB", .4, -1, .5], [8600, "seal", .7, 1, 1.8], [9300, "jellyR", .3, 1, .5],
    [10000, "jellyG", .6, -1, .5], [10600, "jellyB", .45, 1, .5]
  ];

  // ---------- background: sky, aurora, water, ice surface ----------
  function drawBackground(env) {
    if (!T.active || !env || !env.lx) return;
    var lx = env.lx, lw = env.lw, lh = env.lh, sy = env.sy, mpp = env.mpp, t = env.reduce ? 0 : (env.t || 0);
    for (var y = 0; y < lh; y++) {
      if (y < sy) {
        var f = Math.min(1, (sy - y) / (lh * .62));
        lx.fillStyle = mix(SKY_HOR, SKY_TOP, f);
      } else {
        var d = (y - sy) * mpp;
        if (d >= FLOOR) continue; // leave the Earth interior as the game drew it
        lx.fillStyle = waterCol(Math.floor(d / 30) * 30);
      }
      lx.fillRect(0, y, lw, 1);
    }
    if (sy > 2) drawSky(lx, lw, lh, sy, t);
    drawIceSurface(lx, lw, lh, sy, t);
    // snowflakes in the sky and drifting down through the water
    drawSnow(env, true);
  }

  function drawSky(lx, lw, lh, sy, t) {
    // stars
    var skyH = Math.max(1, sy);
    for (var i = 0; i < 46; i++) {
      var sx = hash(i * 3.7) * lw | 0, yy = hash(i * 9.1 + 4) * skyH * .9 | 0;
      if (yy >= sy - 1) continue;
      var tw = .45 + .55 * Math.max(0, Math.sin(t * 1.7 + i));
      lx.fillStyle = "rgba(255,255,240," + tw.toFixed(2) + ")";
      lx.fillRect(sx, yy, 1, 1);
    }
    // moon
    var mx = lw * .82 | 0, my = Math.max(4, sy - lh * .42) | 0;
    if (my < sy - 4) {
      lx.fillStyle = "rgba(255,250,220,.25)"; lx.fillRect(mx - 5, my - 3, 10, 6); lx.fillRect(mx - 3, my - 5, 6, 10);
      lx.fillStyle = "#fff6d0"; lx.fillRect(mx - 3, my - 2, 6, 4); lx.fillRect(mx - 2, my - 3, 4, 6);
      lx.fillStyle = "#e6dcb0"; lx.fillRect(mx, my - 1, 1, 1); lx.fillRect(mx - 2, my + 1, 1, 1);
    }
    // aurora borealis curtains
    var bands = [[0, "80,255,170"], [1, "120,255,210"], [2, "230,110,220"], [3, "170,120,255"]];
    for (var b = 0; b < bands.length; b++) {
      var col = bands[b][1];
      for (var x = 0; x < lw; x++) {
        var wave = Math.sin(x * .07 + t * .6 + b * 1.9) * skyH * .08 + Math.sin(x * .021 - t * .35 + b) * skyH * .06;
        var top = skyH * (.08 + b * .07) + wave;
        var len = skyH * (.28 + .1 * Math.sin(x * .11 + t * .9 + b * 2));
        var flick = .18 + .16 * (.5 + .5 * Math.sin(x * .3 + t * 2.2 + b));
        for (var s = 0; s < len; s++) {
          var ay = Math.round(top + s);
          if (ay < 0 || ay >= sy - 1) continue;
          var a = flick * (1 - s / len) * (s < 2 ? .6 : 1);
          lx.fillStyle = "rgba(" + col + "," + a.toFixed(3) + ")";
          lx.fillRect(x, ay, 1, 1);
        }
      }
    }
  }

  function iceberg(lx, x, base, w, h) {
    // snowy iceberg rising above the waterline `base`, with a pale blue underwater foot
    for (var j = 0; j < h; j++) {
      var ww = Math.round(w * (0.35 + 0.65 * (j / h)));
      var x0 = x + Math.round((w - ww) / 2) + (j % 3 === 0 ? 1 : 0);
      lx.fillStyle = j < 2 ? "#ffffff" : (j % 3 === 1 ? "#dff3fb" : "#eef9ff");
      lx.fillRect(x0, base - h + j, ww, 1);
      lx.fillStyle = "#bfe4f2"; lx.fillRect(x0 + ww - 1, base - h + j, 1, 1);
    }
    lx.fillStyle = "rgba(170,225,240,.55)"; lx.fillRect(x - 1, base, w + 2, 3);
    lx.fillStyle = "rgba(120,200,225,.35)"; lx.fillRect(x + 1, base + 3, w - 2, 2);
  }

  function drawIceSurface(lx, lw, lh, sy, t) {
    if (sy < -30 || sy > lh + 30) return;
    var base = Math.round(sy);
    // floating icebergs
    var bergs = [[.06, 22, 12], [.36, 14, 8], [.66, 26, 14]];
    for (var i = 0; i < bergs.length; i++) {
      var bx = Math.round(bergs[i][0] * lw), bw = bergs[i][1], bh = bergs[i][2];
      iceberg(lx, bx, base, bw, bh);
      // tiny snow-dusted pine tree on the iceberg
      if (bw >= 20) putSpr(lx, SPR.pine, PAL.pine, bx + Math.round(bw / 2) - 3 - (i === 2 ? 5 : 0), base - bh - 6, false);
      if (i === 2) putSpr(lx, SPR.pine, PAL.pine, bx + Math.round(bw / 2) + 3, base - bh - 5, true);
    }
    // candy-cane North Pole signpost on the middle-left iceberg
    var sx0 = Math.round(.36 * lw) + 5;
    putSpr(lx, SPR.signpost, PAL.sign, sx0, base - 8 - 11, false);
    lx.fillStyle = "#fff8e0"; lx.fillRect(sx0 + 5, base - 18, 9, 4);
    lx.fillStyle = "#e2303f"; lx.fillRect(sx0 + 6, base - 17, 1, 1); lx.fillRect(sx0 + 8, base - 17, 1, 1); lx.fillRect(sx0 + 10, base - 17, 1, 1); lx.fillRect(sx0 + 12, base - 17, 1, 1);
    lx.fillStyle = "#2faa55"; lx.fillRect(sx0 + 7, base - 16, 6, 1);
    // icy waterline with sparkles
    for (var x = 0; x < lw; x++) {
      var yy = sy + Math.round(Math.sin(x * .18 + t * 1.5) * .8);
      lx.fillStyle = "#e8fbff"; lx.fillRect(x, yy | 0, 1, 1);
    }
    lx.fillStyle = "rgba(255,255,255,.35)";
    for (var x2 = (t * 5 | 0) % 12; x2 < lw; x2 += 12) lx.fillRect(x2, (sy + 3) | 0, 4, 1);
    // floating ice floes on the surface
    lx.fillStyle = "#f4fcff";
    [0.2, 0.52, 0.9].forEach(function (f, k) {
      var fx = Math.round(((f * lw + t * (k % 2 ? .6 : -.5)) % lw + lw) % lw);
      lx.fillRect(fx, base + 1, 5, 1); lx.fillRect(fx + 1, base, 3, 1);
    });
  }

  // ---------- snow ----------
  function drawSnow(env, fromBackground) {
    if (!T.active || !env || !env.lx) return;
    if (!fromBackground && env.skipSnow) return;
    var lx = env.lx, lw = env.lw, lh = env.lh, sy = env.sy, mpp = env.mpp, cam = env.cam || 0;
    var t = env.reduce ? 0 : (env.t || 0);
    var n = Math.round(lw * lh / 380);
    for (var i = 0; i < n; i++) {
      var sp = 3 + hash(i * 1.3) * 5;
      var y = ((hash(i + 7) * lh + t * sp) % lh + lh) % lh;
      var x = ((hash(i * 2.9) * lw + Math.sin(t * .8 + i) * 2 + t * .6) % lw + lw) % lw;
      var inWater = y > sy + 1;
      if (inWater) {
        var d = (y - sy) * mpp;
        if (d > FLOOR) continue;
        var fade = Math.max(.25, 1 - d / 9000);
        var sparkle = ((Math.floor(t * 4 + i) % 7) === 0);
        lx.fillStyle = sparkle ? "rgba(255,255,255," + Math.min(1, fade + .3).toFixed(2) + ")" : "rgba(225,245,255," + (.55 * fade).toFixed(2) + ")";
      } else {
        lx.fillStyle = "rgba(255,255,255,.9)";
      }
      lx.fillRect(x | 0, y | 0, 1, 1);
      if (!inWater && hash(i * 5.5) > .85) { lx.fillRect((x | 0) + 1, y | 0, 1, 1); lx.fillRect(x | 0, (y | 0) + 1, 1, 1); }
    }
  }

  // ---------- festive creatures and decorations ----------
  function drawScene(env) {
    if (!T.active || !env || !env.lx) return;
    var lx = env.lx, lw = env.lw, lh = env.lh, sy = env.sy, mpp = env.mpp;
    var t = env.reduce ? 0 : (env.t || 0);
    // polar bear resting on the big right iceberg (visible near the surface)
    if (sy > -30 && sy < lh + 30) {
      var fleeS = krampusFlee();
      var bx = Math.round(.66 * lw) + 6 + Math.round(fleeS * (lw + 40));
      if (fleeS < 1) putSpr(lx, SPR.polarBear, PAL.bear, bx, Math.round(sy) - 14 - 7, false);
      // little penguin waving from the left iceberg
      var pcx = Math.round(.06 * lw) + 12 - Math.round(fleeS * (lw + 40));
      if (fleeS < 1) putSpr(lx, SPR.penguinChick, PAL.chick, pcx, Math.round(sy) - 12 - 9, true);
      if (fleeS > 0 && fleeS < 1) { drawPanicMark(lx, bx + 8, Math.round(sy) - 26, t); drawPanicMark(lx, pcx + 2, Math.round(sy) - 26, t); }
    }
    for (var i = 0; i < LIFE.length; i++) {
      var d = LIFE[i][0], kind = LIFE[i][1], fx = LIFE[i][2], dir = LIFE[i][3], sp = LIFE[i][4];
      var y = Math.round(sy + d / mpp); if (y < -20 || y > lh + 10) continue;
      var span = lw + 70, mv = t * sp * dir;
      var x = Math.round(((fx * span + mv) % span + span) % span) - 35;
      var flip = dir < 0;
      var flee = krampusFlee();
      if (flee >= 1) continue;
      if (flee > 0) {
        var base = fleeBase[i];
        if (!base) { base = fleeBase[i] = { x: x, dir: x + 17 < lw / 2 ? -1 : 1 }; }
        x = Math.round(base.x + base.dir * flee * (lw + 70));
        flip = base.dir < 0;
        if (x < -40 || x > lw + 40) continue;
        drawPanicMark(lx, x + 8, y - 6, t);
      }
      var bob = Math.round(Math.sin(t * 1.6 + i) * .9);
      if (kind === "penguin") { putSpr(lx, SPR.penguin, PAL.penguin, x, y + bob + ((Math.floor(t * 4 + i) % 2) ? 0 : 1), flip); }
      else if (kind === "chick") { putSpr(lx, SPR.penguinChick, PAL.chick, x, y + bob, flip); }
      else if (kind === "bear") { putSpr(lx, SPR.polarBear, PAL.bear, x, y + bob, flip); }
      else if (kind === "narwhal") { putSpr(lx, SPR.narwhal, PAL.narwhal, x, y + bob, flip); }
      else if (kind === "seal") {
        putSpr(lx, SPR.seal, PAL.seal, x, y + bob, flip);
        var nx = flip ? x + 1 : x + 24, ny = y + bob + 3;
        var glow = .25 + .2 * (.5 + .5 * Math.sin(t * 3 + i));
        lx.fillStyle = "rgba(255,60,60," + glow.toFixed(2) + ")"; lx.fillRect(nx - 1, ny - 1, 3, 3);
      }
      else if (kind === "beluga") {
        putSpr(lx, SPR.beluga, PAL.beluga, x, y + bob, flip);
        // festive red bow on top of the head
        var hx = flip ? x + 3 : x + 15, hy = y + bob - 1;
        lx.fillStyle = "#e2303f"; lx.fillRect(hx - 2, hy - 1, 2, 2); lx.fillRect(hx + 1, hy - 1, 2, 2);
        lx.fillStyle = "#ff7080"; lx.fillRect(hx, hy, 1, 1);
      }
      else if (kind.indexOf("jelly") === 0) {
        var ph = Math.sin(t * 1.8 + i);
        var pal = kind === "jellyR" ? PAL.jellyR : kind === "jellyG" ? PAL.jellyG : PAL.jellyB;
        var rows = ph > 0 ? SPR.jelly : SPR.jelly2;
        if (kind === "jellyG") rows = rows.map(function (r) { return r.replace(/R/g, "G"); });
        var glow2 = .12 + .1 * (.5 + .5 * Math.sin(t * 2.5 + i));
        lx.fillStyle = rgba(kind === "jellyR" ? [255, 90, 110] : kind === "jellyG" ? [90, 255, 160] : [110, 160, 255], glow2.toFixed(2));
        lx.fillRect(x - 2, y - 1, 13, 9);
        putSpr(lx, rows, pal, x, y + Math.round(ph * 1.2), false);
        if ((Math.floor(t * 3 + i) % 4) === 0) { lx.fillStyle = "#ffffff"; lx.fillRect(x + 6, y + 1, 1, 1); }
      }
    }
    // floating candy canes, holly leaves, presents and sparkle bubbles deeper down
    for (var k = 0; k < 40; k++) {
      var dd = 300 + k * 265 + hash(k * 3.3) * 150; if (dd > FLOOR - 60) break;
      var yy = Math.round(sy + dd / mpp); if (yy < -12 || yy > lh + 4) continue;
      var xx = Math.round(((hash(k * 7.7) * lw + Math.sin(t * .5 + k) * 4) % lw + lw) % lw);
      var kindN = k % 4;
      if (kindN === 0) putSpr(lx, SPR.candy, PAL.candy, xx, yy, k % 8 === 0);
      else if (kindN === 1) putSpr(lx, SPR.holly, PAL.holly, xx, yy, false);
      else if (kindN === 2) putSpr(lx, SPR.present, PAL.present, xx, yy, false);
      else {
        lx.fillStyle = "rgba(255,255,255,.55)"; lx.fillRect(xx, yy, 2, 2); lx.fillRect(xx + 3, yy - 3, 1, 1);
        lx.fillStyle = LIGHTS[k % LIGHTS.length]; lx.fillRect(xx + 1, yy + 3, 1, 1);
      }
    }
  }

  // ---------- submarine makeover: Santa hat + twinkling lights ----------
  function drawSub(o) {
    if (!T.active || !o || !o.lx) return;
    var lx = o.lx, x0 = Math.round(o.x0), y0 = Math.round(o.y0);
    var t = o.reduce ? 0 : (o.t || 0), idx = o.index || 0;
    // Santa hat sitting jauntily on the conning tower (tower spans x0+6..x0+12, top at y0-4)
    if (!krampusHidesSub()) {
    putSpr(lx, SPR.hat, PAL.hat, x0 + 3, y0 - 13, false);
    // bobbing pom-pom
    var pb = Math.round(Math.sin(t * 3 + idx) * .9);
    lx.fillStyle = "#ffffff"; lx.fillRect(x0 + 11, y0 - 14 + pb, 2, 1);
    // twinkling Christmas lights draped along the hull
    var step = Math.floor(t * 4 + idx * 2);
    for (var i = 0; i < 6; i++) {
      var lxp = x0 + 1 + i * 3, lyp = y0 + 5 + (i % 2);
      var on = ((step + i) % 3) !== 0 || o.reduce;
      var col = LIGHTS[(i + idx) % LIGHTS.length];
      lx.fillStyle = "#2b5a2b"; lx.fillRect(lxp, lyp - 1, 1, 1);
      lx.fillStyle = on ? col : "#5a5a6a";
      lx.fillRect(lxp, lyp, 1, 1);
      if (on) { lx.globalAlpha = .25; lx.fillStyle = col; lx.fillRect(lxp - 1, lyp, 3, 1); lx.fillRect(lxp, lyp + 1, 1, 1); lx.globalAlpha = 1; }
    }
    }
    if ((o.index || 0) === 0 && tseq) { try { drawTorpedoScene({ lx: lx, lw: o.lw, lh: o.lh, reduce: o.reduce }); } catch (e) {} }
    afterSub(o);
    if ((o.index || 0) === 0 && krampus) { try { drawKrampusScene({ lx: lx, lw: o.lw, lh: o.lh, reduce: o.reduce }); } catch (e) {} }
  }

  // ---------- festive depth zones ----------
  function zoneAt(d) {
    return d < 1 ? "NORTH POLE" : d < 200 ? "NORTH POLE ICE" : d < 1000 ? "AURORA SHALLOWS" : d < 4000 ? "CANDY CANE REEF" :
      d < 6000 ? "GINGERBREAD TRENCH" : d < FLOOR ? "SANTA'S WORKSHOP DEEP" : d < 16000 ? "ELF TUNNEL" :
      d < 36000 ? "GINGERBREAD MANTLE" : d < 52000 ? "CANDY CANE CORE" : "NORTH POLE CORE";
  }

  var T = {
    active: false,
    setActive: function (v) { T.active = !!v; T.refreshZone(); },
    zoneAt: zoneAt,
    drawBackground: drawBackground,
    drawScene: drawScene,
    drawSnow: function (env) { drawSnow(env, false); },
    drawSub: drawSub,
    drawEffects: drawEffects,
    triggerOutcome: triggerOutcome,
    triggerSleigh: triggerSleigh,
    clearEffects: clearEffects,
    triggerKrampus: triggerKrampus,
    krampusActive: krampusActive,
    krampusHidesSub: krampusHidesSub,
    triggerKrampusTorpedo: triggerKrampusTorpedo,
    torpedoActive: torpedoActive,
    torpedoPhase: torpedoPhase,
    sprites: SPR,
    refreshZone: function () {}
  };

  // ---------- optional no-edit hook ----------
  // The game draws into an offscreen low-res canvas and upscales it onto #sea every frame.
  // install() wraps that upscale: just before it happens, if the theme is active, the Arctic
  // scene is painted onto the low-res buffer. Camera depth and anchor are mirrored from
  // window.FATHOM (view / setCamTarget) and the multiplayer submarine list is mirrored from
  // setMultiSubs. Falls back to reading the #depth label if FATHOM is unavailable.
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
          else { st.ancT = .76; try { st.camT = F.getState && F.isExtended ? null : st.camT; } catch (e) {} }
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
    var now = (W.performance && W.performance.now) ? W.performance.now() : Date.now();
    var dt = Math.min(.1, (now - st.lastT) / 1000 || 0); st.lastT = now;
    var dl = depthLabel();
    // Mirror the game's camera easing. When the depth label is available, trust it once settled.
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
    // submarine decorations
    var FLOORd = FLOOR;
    if (st.subs && st.subs.length) {
      var n = st.subs.length;
      for (var i = 0; i < n; i++) {
        var ms = st.subs[i], subD = typeof ms.dispDepth === "number" ? ms.dispDepth : ms.depth;
        var frac = n === 1 ? .5 : (.16 + .68 * (i / (n - 1)));
        var sbob = subD < 5 ? Math.round(Math.sin(t * 1.8 + i)) : 0;
        var sx0 = (Math.round(lw * frac) - 9), rawY = Math.round(sy + subD / mpp) - 3 + sbob;
        var sy0 = Math.max(8, Math.min(lh - 18, rawY));
        drawSub({ lx: lx, x0: sx0, y0: sy0, t: t + i * .3, reduce: reduce, index: i });
      }
    } else {
      var bob = cam < 5 ? Math.round(Math.sin(t * 1.8)) : 0, x0 = (lw / 2 - 9) | 0, y0 = ((lh * st.anc - 3 + bob) | 0);
      drawSub({ lx: lx, x0: x0, y0: y0, t: t, reduce: reduce, index: 0 });
    }
    T.refreshZone();
  }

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
  // Christmas Dive outcome effects: sinking coal, sinking present, Santa flyover
  // ======================================================================
  var nowMs = function () { return (W.performance && W.performance.now) ? W.performance.now() : Date.now(); };
  var FX = {
    coal: [
      "..ccc...",
      ".ccCcc..",
      "cCccccd.",
      "cccdcccd",
      "cdccccdc",
      ".dcccdd.",
      "..ddd..."],
    present: [
      "..b...b..",
      ".bBb.bBb.",
      "..bBbBb..",
      ".rrrbrrr.",
      "rrrrbrrrr",
      "bbbbbbbbb",
      "rrrrbrrrr",
      "rrrrbrrrr",
      "rrrrbrrrr",
      ".rrrrrrr."],
    deer: [
      "..a.....a....",
      ".a.a...a.a...",
      ".aa.a.a.aa...",
      "..aa...aa....",
      "...aaaaa.....",
      "....hhhhh....",
      "....hhkhhn...",
      "....hhhhhhn..",
      "whhhhhhhh....",
      "whhhhhhhhh...",
      ".hhhhhhhh....",
      "..hh..hh.....",
      "..h....h.....",
      ".hh....hh...."],
    deer2: [
      "..a.....a....",
      ".a.a...a.a...",
      ".aa.a.a.aa...",
      "..aa...aa....",
      "...aaaaa.....",
      "....hhhhh....",
      "....hhkhhn...",
      "....hhhhhhn..",
      "whhhhhhhh....",
      "whhhhhhhhh...",
      ".hhhhhhhh....",
      "...hhhh......",
      "..hh..hh.....",
      "..h.....hh..."],
    sleigh: [
      "......y.........",
      ".....gyg........",
      "....ggygg.......",
      "....rrrrr.......",
      "....rrrrrr......",
      "...rrrrwww......",
      "...rrrwwwwk.....",
      "ww.rrrwwwww.....",
      "gGgrrrwwwww.....",
      "gGgkrrrrrrr.....",
      "gggkrrrrrrrr.s..",
      ".ggkRrrrrrrrRs..",
      ".RRRRRRRRRRRRs..",
      "..ssssssssssss..",
      ".s..........s..."],
    puff: [
      ".b.",
      "bwb",
      ".b."]
  };
  var FX_PAL = {
    coal: { c: "#3b3d47", C: "#6a6d7c", d: "#23242c" },
    deer: { a: "#e0b060", h: "#a8683a", w: "#f4e6cc", k: "#1c2340", n: "#3a2218" },
    rudolph: { a: "#e0b060", h: "#a8683a", w: "#f4e6cc", k: "#1c2340", n: "#ff2a2a" },
    sleigh: { y: "#ffe27a", g: "#2faa55", G: "#7be08f", r: "#e2303f", R: "#a81c2c", w: "#ffffff", k: "#ffd1b0", s: "#f2c14e", b: "#f2c14e", B: "#fff3b0" }
  };
  var PRESENT_STYLES = [
    { r: "#e2303f", b: "#ffd34a", B: "#fff3b0" },
    { r: "#2faa55", b: "#e2303f", B: "#ff8a96" },
    { r: "#3a78e0", b: "#ffd34a", B: "#fff3b0" }
  ];
  // tiny 3x5 pixel font for the Santa speech bubble
  var FONT = {
    A: ".#.|#.#|###|#.#|#.#", C: ".##|#..|#..|#..|.##", E: "###|#..|##.|#..|###",
    H: "#.#|#.#|###|#.#|#.#", I: "###|.#.|.#.|.#.|###", M: "#.#|###|###|#.#|#.#",
    O: "###|#.#|#.#|#.#|###", R: "##.|#.#|##.|#.#|#.#", S: ".##|#..|.#.|..#|##.",
    T: "###|.#.|.#.|.#.|.#.", Y: "#.#|#.#|.#.|.#.|.#.", "!": ".#.|.#.|.#.|...|.#.",
    " ": "...|...|...|...|..."
  };
  function textWidth(s) { return s.length * 4 - 1; }
  function drawText(lx, s, x, y, col) {
    lx.fillStyle = col;
    for (var k = 0; k < s.length; k++) {
      var g = FONT[s.charAt(k)]; if (!g) continue;
      var rows = g.split("|");
      for (var j = 0; j < 5; j++) for (var i = 0; i < 3; i++) if (rows[j].charAt(i) === "#") lx.fillRect(x + k * 4 + i, y + j, 1, 1);
    }
  }

  var fxItems = [];      // active coal / present
  var sleigh = null;     // active sleigh flyover
  var presentCount = 0;
  var sideFlip = 0;
  var subsSeen = [];     // submarine positions recorded by drawSub this frame
  var lastSubs = [];
  var lastDrawKey = null;
  var BUB = "rgba(225,245,255,.85)", BUBW = "rgba(255,255,255,.95)";

  function bubble(lx, x, y, big) {
    x = Math.round(x); y = Math.round(y);
    if (big) { lx.fillStyle = BUB; lx.fillRect(x, y, 2, 2); lx.fillStyle = BUBW; lx.fillRect(x, y, 1, 1); }
    else { lx.fillStyle = BUB; lx.fillRect(x, y, 1, 1); }
  }

  function triggerOutcome(kind, opts) {
    kind = String(kind || "").toLowerCase();
    if (kind !== "coal" && kind !== "present") return false;
    opts = opts || {};
    var side = opts.side === "left" ? -1 : opts.side === "right" ? 1 : (sideFlip++ % 2 ? -1 : 1);
    // coal drifts to the left by default, presents to the right, so both read clearly
    if (opts.side === undefined) side = kind === "coal" ? -1 : 1;
    var style = kind === "present" ? (opts.style !== undefined ? opts.style % 3 : presentCount++ % 3) : 0;
    fxItems.push({ kind: kind, start: nowMs(), side: side, style: style, seed: Math.floor(Math.random() * 1000) });
    if (fxItems.length > 8) fxItems.shift();
    return true;
  }
  function triggerSleigh(opts) {
    opts = opts || {};
    sleigh = { start: nowMs(), text: opts.text || "HO HO HO! MERRY CHRISTMAS!", deer: opts.deer === 4 ? 4 : 5 };
    return true;
  }
  function clearEffects() { fxItems = []; sleigh = null; krampus = null; tseq = null; fleeBase = {}; lastDrawKey = null; }
  function drawPanicMark(lx, x, y, t) {
    x = Math.round(x); y = Math.round(y) + (Math.floor(t * 10) % 2);
    lx.fillStyle = "#ffe14a"; lx.fillRect(x, y, 1, 3); lx.fillRect(x, y + 4, 1, 1);
    lx.fillStyle = "rgba(220,245,255,.8)"; lx.fillRect(x + 2, y + 2, 1, 1); lx.fillRect(x - 2, y + 3, 1, 1);
  }

  var COAL_DUR = 3600, PRESENT_DUR = 4000, SLEIGH_DUR = 7000;

  function drawFalling(lx, it, sub, lw, lh, now, reduce) {
    var age = now - it.start, dur = it.kind === "coal" ? COAL_DUR : PRESENT_DUR;
    if (age < 0 || age > dur) return false;
    var p = age / dur, t = reduce ? 0 : age / 1000;
    var fade = p > .8 ? 1 - (p - .8) / .2 : 1;
    var rows = it.kind === "coal" ? FX.coal : FX.present;
    var sw = rows[0].length, sh = rows.length;
    // start just above the submarine's midline, beside the hull, and sink down past it
    var x = sub.x0 + (it.side < 0 ? -sw - 5 : 19 + 5) + Math.round(Math.sin(t * 2.2 + it.seed) * 1.5);
    if (x < 1) x = 1; if (x + sw > lw - 1) x = lw - 1 - sw;
    var y = Math.round(sub.y0 - 4 + p * p * 10 + p * 34);
    if (fade < .35 && (Math.floor(age / 60) % 2)) return true; // gentle blink-out
    var cx = x + sw / 2, cy = y + sh / 2;
    if (it.kind === "coal") {
      // tumbling: rotate in crisp 90 degree steps
      var turns = reduce ? 0 : Math.floor(t * 1.6) % 4;
      for (var j = 0; j < sh; j++) for (var i = 0; i < sw; i++) {
        var c = rows[j].charAt(i); if (c === ".") continue;
        var px = i, py = j, ww = sw, hh = sh;
        for (var r = 0; r < turns; r++) { var ni = hh - 1 - py; py = px; px = ni; var tmp = ww; ww = hh; hh = tmp; }
        lx.fillStyle = FX_PAL.coal[c]; lx.fillRect(Math.round(cx - ww / 2) + px, Math.round(cy - hh / 2) + py, 1, 1);
      }
      // little sink bubbles trailing above the coal
      for (var b = 0; b < 3; b++) {
        var bp = ((t * .9 + b / 3 + it.seed % 7 / 7) % 1);
        bubble(lx, cx - 1 + Math.sin(bp * 6 + b) * 2, cy - sh / 2 - 1 - bp * 9, b === 0);
      }
    } else {
      var pal = PRESENT_STYLES[it.style];
      var rock = reduce ? 0 : Math.round(Math.sin(t * 3) * 1);
      putSpr(lx, rows, pal, x + (rock > 0 ? 1 : 0), y, rock < 0);
      // sparkles twinkling around the present
      var SPK = ["#ffffff", "#fff3b0", "#ffd34a", "#bff6ff"];
      for (var s = 0; s < 4; s++) {
        var ph = Math.floor(t * 5 + s * 1.7 + it.seed);
        if (ph % 3 === 2) continue;
        var sx = x + [-3, sw + 2, -2, sw + 1][s] + (s % 2 ? 0 : 0), syy = y + [1, 3, sh - 1, sh - 3][s];
        lx.fillStyle = SPK[(ph + s) % SPK.length];
        lx.fillRect(sx, syy, 1, 1);
        if (ph % 3 === 0) { lx.fillRect(sx - 1, syy, 3, 1); lx.fillRect(sx, syy - 1, 1, 3); }
      }
      for (var b2 = 0; b2 < 3; b2++) {
        var bp2 = ((t * .8 + b2 / 3 + it.seed % 5 / 5) % 1);
        bubble(lx, cx + Math.sin(bp2 * 6 + b2) * 3, cy - sh / 2 - 2 - bp2 * 8, b2 === 1);
      }
    }
    
    return true;
  }

  var DEER_GAP = 15, TEAM_W = 0;
  function drawSleigh(lx, sl, subs, lw, lh, now, reduce) {
    var age = now - sl.start;
    if (age < 0 || age > SLEIGH_DUR) return false;
    var p = age / SLEIGH_DUR, t = reduce ? age / 1000 : age / 1000;
    var n = sl.deer;
    // formation width: sleigh (16) + gap + n reindeer
    var sleighW = 16, total = sleighW + 6 + n * DEER_GAP;
    var x = Math.round(-total - 4 + p * (lw + total + 10));
    // ride right over the submarine: above the Santa hat of the highest submarine
    var topY = subs[0].y0;
    subs.forEach(function (s) { if (s.y0 < topY) topY = s.y0; });
    var baseY = topY - 19;            // reindeer feet / sleigh runner line
    if (baseY < 24) baseY = Math.min(topY - 4, 24);
    if (baseY < 20) baseY = 20;
    var bob = Math.round(Math.sin(t * 3) * 1);
    var y = baseY + bob;
    var fade = p > .92 ? (1 - p) / .08 : (p < .04 ? p / .04 : 1);
    if (fade < .35 && (Math.floor(age / 60) % 2)) return true;

    var sleighX = x, sleighY = y - 12;
    // reindeer positions (front of the team is to the right)
    var deer = [];
    for (var d = 0; d < n; d++) deer.push(sleighX + sleighW + 6 + d * DEER_GAP);
    // glowing reins: sleigh front to each pair
    var reinY = y - 6;
    for (var q = sleighX + sleighW; q < deer[n - 1] + 2; q++) {
      var on = ((q + Math.floor(t * 8)) % 4) !== 0;
      lx.fillStyle = on ? "#ffe27a" : "#f2c14e";
      lx.fillRect(q, reinY + (q % 6 < 3 ? 0 : 1), 1, 1);
    }
    // sleigh + Santa
    putSpr(lx, FX.sleigh, FX_PAL.sleigh, sleighX, sleighY, false);
    // Santa blink
    if (Math.floor(t * 2) % 5 === 4) { lx.fillStyle = "#ffd1b0"; lx.fillRect(sleighX + 12, sleighY + 6, 1, 1); }
    // little sparkle trail behind the sleigh
    for (var s = 0; s < 4; s++) {
      var sp = ((t * .7 + s / 4) % 1);
      lx.fillStyle = ["#fff3b0", "#ffffff", "#ffd34a", "#bff6ff"][s];
      lx.fillRect(Math.round(sleighX - 2 - sp * 8), Math.round(sleighY + 4 + Math.sin(sp * 5 + s) * 3), 1, 1);
    }
    // reindeer
    for (var k = 0; k < n; k++) {
      var lead = k === n - 1;
      var dy = y - 13 + Math.round(Math.sin(t * 6 + k * 1.3) * 1);
      var frame = (Math.floor(t * 6 + k) % 2) ? FX.deer2 : FX.deer;
      var dx = deer[k];
      // harness glow at the reindeer's neck
      lx.fillStyle = "#e2303f"; lx.fillRect(dx + 4, dy + 8, 2, 1);
      lx.fillStyle = "#ffd34a"; lx.fillRect(dx + 5, dy + 9, 1, 1);
      if (lead) {
        // Rudolph: blinking red nose with a pulsing warm glow
        var blinkOn = reduce ? true : (Math.floor(t * 3) % 2 === 0);
        var pulse = .5 + .5 * Math.sin(t * 9);
        var nx = dx + 10, ny = dy + 7;
        if (blinkOn) {
          lx.fillStyle = "rgba(255,60,50," + (.16 + .16 * pulse).toFixed(2) + ")";
          lx.fillRect(nx - 3, ny - 2, 7, 5); lx.fillRect(nx - 2, ny - 3, 5, 7);
          lx.fillStyle = "rgba(255,70,60," + (.28 + .22 * pulse).toFixed(2) + ")";
          lx.fillRect(nx - 2, ny - 1, 5, 3); lx.fillRect(nx - 1, ny - 2, 3, 5);
          lx.fillStyle = "rgba(255,90,70," + (.35 + .3 * pulse).toFixed(2) + ")";
          lx.fillRect(nx - 1, ny - 1, 3, 3);
          lx.fillStyle = "rgba(255,140,90," + (.25 + .2 * pulse).toFixed(2) + ")";
          lx.fillRect(nx - 3, ny, 1, 1); lx.fillRect(nx + 3, ny, 1, 1); lx.fillRect(nx, ny - 3, 1, 1); lx.fillRect(nx, ny + 3, 1, 1);
        }
        putSpr(lx, frame, blinkOn ? FX_PAL.rudolph : FX_PAL.deer, dx, dy, false);
        if (blinkOn) { lx.fillStyle = "#ff3b3b"; lx.fillRect(nx, ny, 2, 1); lx.fillRect(nx + 1, ny - 1, 1, 1); lx.fillStyle = "#ffd8cc"; lx.fillRect(nx, ny, 1, 1); }
      } else {
        putSpr(lx, frame, FX_PAL.deer, dx, dy, false);
      }
      // every reindeer blows little rising bubbles from its nose / mouth
      for (var b = 0; b < 3; b++) {
        var bp = ((t * .85 + b / 3 + k * .37) % 1);
        var bx = dx + 12 + bp * 3 + Math.sin(bp * 7 + k) * 1.2;
        var by = dy + 6 - bp * 12;
        if (bp < .92) bubble(lx, bx, by, bp < .55 && b === 0);
      }
    }
    // speech bubble: "HO HO HO! MERRY CHRISTMAS!" floating above the sleigh
    var txt = sl.text, tw = textWidth(txt);
    var bw = tw + 6, bh = 9;
    var bx0 = Math.round(sleighX + sleighW / 2 - bw / 2 + 6);
    if (bx0 < 1) bx0 = 1; if (bx0 + bw > lw - 1) bx0 = lw - 1 - bw;
    var by0 = sleighY - bh - 4 + Math.round(Math.sin(t * 2.4) * 1);
    if (by0 < 1) by0 = 1;
    if (age < 120) return true;
    lx.fillStyle = "#1c2340"; lx.fillRect(bx0 + 1, by0, bw - 2, bh); lx.fillRect(bx0, by0 + 1, bw, bh - 2);
    lx.fillStyle = "#fffdf2"; lx.fillRect(bx0 + 1, by0 + 1, bw - 2, bh - 2);
    // tail pointing down toward Santa
    var tailX = Math.max(bx0 + 2, Math.min(bx0 + bw - 4, sleighX + 11));
    lx.fillStyle = "#1c2340"; lx.fillRect(tailX, by0 + bh, 2, 1); lx.fillRect(tailX + 1, by0 + bh + 1, 1, 1);
    lx.fillStyle = "#fffdf2"; lx.fillRect(tailX + 1, by0 + bh - 1, 1, 1);
    drawText(lx, txt, bx0 + 3, by0 + 2, "#c8202f");
    
    return true;
  }

  // Draws all active Christmas effects. Called automatically after drawSub.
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
      // follows the submarine so it stays beside it at any depth
      return drawFalling(lx, it, anchor, lw, lh, now, reduce);
    });
    if (sleigh && !drawSleigh(lx, sleigh, subs, lw, lh, now, reduce)) sleigh = null;
  }

  function afterSub(o) {
    var idx = o.index || 0;
    if (idx === 0) { if (subsSeen.length) lastSubs = subsSeen.filter(Boolean); subsSeen = []; }
    subsSeen[idx] = { x0: Math.round(o.x0), y0: Math.round(o.y0) };
    if (!fxItems.length && !sleigh) return;
    // synchronous so the effects are on the low-res buffer before the game upscales it;
    // redrawing on each submarine of a multiplayer frame is harmless (opaque pixels)
    try { drawEffects(o); } catch (e) { /* never break the game render */ }
  }


  // ======================================================================
  // 8-bit arcade Christmas audio engine (Web Audio API), window.FathomChristmasAudio
  // ======================================================================
  (function () {
    var A = {
      musicWanted: false, musicOn: false, ctx: null, master: null, timer: null, watch: null,
      nextTime: 0, step: 0, volume: 0.55, lastHo: 0, noiseBuf: null
    };
    function soundMuted() {
      try {
        if (W.FathomSound && typeof W.FathomSound.isEnabled === "function") return !W.FathomSound.isEnabled();
        var s = W.localStorage, v = s && s.getItem("fathom-sound");
        if (v != null) { v = String(v).trim().toLowerCase(); return v === "off" || v === "false" || v === "0" || v === "muted"; }
      } catch (e) {}
      return false;
    }
    function ensure() {
      if (A.ctx) return A.ctx;
      var Ctor = W.AudioContext || W.webkitAudioContext;
      if (!Ctor) return null;
      try {
        A.ctx = new Ctor();
        A.master = A.ctx.createGain();
        A.master.gain.value = A.volume;
        A.master.connect(A.ctx.destination);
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
        if (o.slide) osc.frequency.exponentialRampToValueAtTime(midi(o.n + o.slide), t0 + o.dur);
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
      var len = Math.floor(c.sampleRate * 0.5), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      A.noiseBuf = b; return b;
    }
    // soft sleigh-bell tap: short band-passed noise plus two tiny high metallic pings
    function bell(c, t0, vol, out) {
      try {
        var src = c.createBufferSource(); src.buffer = noise(c);
        var bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 6500; bp.Q.value = 1.2;
        var g = c.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
        src.connect(bp); bp.connect(g); g.connect(out || A.master);
        src.start(t0); src.stop(t0 + 0.12);
        [88, 93].forEach(function (n, k) { voice(c, { t: t0 + k * 0.012, n: n, type: "triangle", dur: 0.07, vol: vol * 0.35, out: out }); });
      } catch (e) {}
    }

    // Songs as eighth-note steps: [midi or 0 = rest, length in steps]. Bass roots per bar.
    var SONGS = [
      { name: "Jingle Bells", bass: [48, 48, 43, 48, 48, 48, 43, 43], seq: [
        [64, 2], [64, 2], [64, 4], [64, 2], [64, 2], [64, 4], [64, 2], [67, 2], [60, 3], [62, 1], [64, 8],
        [65, 2], [65, 2], [65, 3], [65, 1], [65, 2], [64, 2], [64, 2], [64, 1], [64, 1], [64, 2], [62, 2], [62, 2], [64, 2], [62, 4], [67, 4]] },
      { name: "Deck the Halls", bass: [48, 43, 48, 43, 48, 43, 48, 43], seq: [
        [67, 3], [65, 1], [64, 2], [62, 2], [60, 2], [62, 2], [64, 2], [60, 2], [62, 1], [64, 1], [65, 1], [62, 1], [64, 3], [62, 1], [60, 2], [59, 2], [60, 4],
        [67, 3], [65, 1], [64, 2], [62, 2], [60, 2], [62, 2], [64, 2], [60, 2], [62, 1], [64, 1], [65, 1], [62, 1], [64, 3], [62, 1], [60, 2], [59, 2], [60, 4]] },
      { name: "We Wish You a Merry Christmas", bass: [43, 48, 50, 43, 48, 48, 43, 48], seq: [
        [55, 2], [60, 2], [60, 1], [62, 1], [60, 1], [59, 1], [57, 2], [57, 2], [57, 2], [62, 2], [62, 1], [64, 1], [62, 1], [60, 1], [59, 2], [55, 2], [55, 2],
        [64, 2], [64, 1], [65, 1], [64, 1], [62, 1], [60, 2], [57, 2], [55, 1], [55, 1], [57, 2], [62, 2], [59, 2], [60, 4]] }
    ];
    var STEP = 60 / 132 / 2; // eighth note at 132 bpm
    function songSteps(song) { var n = 0; song.seq.forEach(function (e) { n += e[1]; }); return n; }
    function noteAt(song, step) {
      var acc = 0;
      for (var i = 0; i < song.seq.length; i++) { if (step < acc + song.seq[i][1]) return step === acc ? song.seq[i] : null; acc += song.seq[i][1]; }
      return null;
    }
    function scheduleStep(c, song, step, t) {
      var note = noteAt(song, step);
      if (note && note[0]) voice(c, { t: t, n: note[0], type: "square", dur: STEP * note[1] * 0.9, vol: 0.045 });
      var inBar = step % 8;
      var root = song.bass[Math.floor(step / 8) % song.bass.length];
      if (inBar === 0 || inBar === 4) voice(c, { t: t, n: root, type: "triangle", dur: STEP * 3.6, vol: 0.09 });
      else if (inBar === 2 || inBar === 6) voice(c, { t: t, n: root + 7, type: "triangle", dur: STEP * 1.6, vol: 0.05 });
      if (inBar % 2 === 1) bell(c, t, 0.035);
    }
    function tick() {
      try {
        var c = A.ctx; if (!c || !A.musicOn) return;
        if (soundMuted()) { stopMusicInternal(false); return; }
        // locate song and local step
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
          else if (!A.musicOn) { A.musicWanted = false; startMusic(); } // resume after unmuting
        } catch (e) {}
      }, 300);
    }
    function stopMusicInternal(clearWanted) {
      try { if (A.timer) clearInterval(A.timer); } catch (e) {}
      A.timer = null; A.musicOn = false;
      if (clearWanted) { A.musicWanted = false; try { if (A.watch) clearInterval(A.watch); } catch (e) {} A.watch = null; }
      try {
        if (A.ctx && A.master) {
          // fade the music bus quickly, then swap in a fresh gain so later jingles still play
          var old = A.master, t = A.ctx.currentTime;
          old.gain.cancelScheduledValues(t); old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0.0001, t + 0.15);
          var g = A.ctx.createGain(); g.gain.value = A.volume; g.connect(A.ctx.destination);
          A.master = g;
          setTimeout(function () { try { old.disconnect(); } catch (e) {} }, 400);
        }
      } catch (e) {}
    }
    function stopMusic() { stopMusicInternal(true); return true; }

    function playSantaHoHoHo() { return false; }

    function playKrampusAudio() {
      try {
        if (soundMuted()) return false;
        var c = ensure(); if (!c) return false;
        resume(c);
        var t = c.currentTime + 0.03;
        // low dread drone (sawtooth + triangle), slowly sinking
        [[33, "sawtooth", 0.05], [34, "sawtooth", 0.035], [21, "triangle", 0.09]].forEach(function (d) {
          voice(c, { t: t, n: d[0], type: d[1], dur: 6.2, vol: d[2], att: 0.6, slide: -2 });
        });
        // descending minor-second / tritone sting as Krampus rises (around 1.4s)
        [[64, 1.4], [63, 1.75], [58, 2.1], [57, 2.45]].forEach(function (n) {
          voice(c, { t: t + n[1], n: n[0], type: "square", dur: 0.32, vol: 0.045 });
          voice(c, { t: t + n[1], n: n[0] - 12, type: "triangle", dur: 0.36, vol: 0.05 });
        });
        // metallic chain rattle
        for (var i = 0; i < 26; i++) {
          var tt = t + 1.5 + i * 0.17 + (i % 3) * 0.02;
          var src = c.createBufferSource(); src.buffer = noise(c);
          var hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 3200 + (i % 4) * 600;
          var g = c.createGain();
          g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.05, tt + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.06);
          src.connect(hp); hp.connect(g); g.connect(c.destination);
          src.start(tt); src.stop(tt + 0.08);
        }
        // churning bubble rumble while the sub is dragged down (2.6s onward)
        for (var j = 0; j < 40; j++) {
          var tb = t + 2.6 + j * 0.095;
          voice(c, { t: tb, n: 40 + Math.floor(Math.random() * 14), type: "sine", dur: 0.08, vol: 0.05, slide: 7 });
        }
        var rb = c.createBufferSource(); rb.buffer = noise(c); rb.loop = true;
        var lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420;
        var rg = c.createGain();
        rg.gain.setValueAtTime(0.0001, t + 2.6); rg.gain.exponentialRampToValueAtTime(0.08, t + 3.2);
        rg.gain.setValueAtTime(0.08, t + 5.8); rg.gain.exponentialRampToValueAtTime(0.0001, t + 6.5);
        rb.connect(lp); lp.connect(rg); rg.connect(c.destination);
        rb.start(t + 2.6); rb.stop(t + 6.6);
        return true;
      } catch (e) { return false; }
    }

    function sfxLevel() {
      try { if (W.FathomSound && typeof W.FathomSound.getVolume === "function") { var v = +W.FathomSound.getVolume(); if (isFinite(v)) return Math.max(0, Math.min(1, v)); } } catch (e) {}
      return 1;
    }
    function playTorpedoSequence() {
      try {
        if (soundMuted()) return false;
        var lvl = sfxLevel(); if (lvl <= 0) return false;
        var c = ensure(); if (!c) return false;
        resume(c);
        var out = c.createGain(); out.gain.value = lvl; out.connect(c.destination);
        var t = c.currentTime + 0.03;
        function launch(at) {
          voice(c, { t: t + at, n: 62, type: "square", dur: 0.55, vol: 0.05, slide: 19, out: out });
          voice(c, { t: t + at, n: 50, type: "triangle", dur: 0.5, vol: 0.05, slide: 14, out: out });
          var src = c.createBufferSource(); src.buffer = noise(c);
          var bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.2;
          bp.frequency.setValueAtTime(500, t + at); bp.frequency.exponentialRampToValueAtTime(3800, t + at + 0.55);
          var g = c.createGain();
          g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(0.09, t + at + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.6);
          src.connect(bp); bp.connect(g); g.connect(out); src.start(t + at); src.stop(t + at + 0.65);
          for (var b = 0; b < 6; b++) voice(c, { t: t + at + 0.08 + b * 0.08, n: 70 + b * 2 + Math.floor(Math.random() * 3), type: "sine", dur: 0.07, vol: 0.035, slide: 6, out: out });
        }
        function boom(at, big) {
          var k = big ? 1.6 : 1;
          voice(c, { t: t + at, n: big ? 33 : 36, type: "triangle", dur: big ? 0.7 : 0.45, vol: 0.16 * k / 1.2, slide: -14, out: out });
          voice(c, { t: t + at, n: big ? 45 : 48, type: "square", dur: 0.18, vol: 0.05 * k, slide: -12, out: out });
          var src = c.createBufferSource(); src.buffer = noise(c);
          var lp = c.createBiquadFilter(); lp.type = "lowpass";
          lp.frequency.setValueAtTime(big ? 2600 : 1800, t + at); lp.frequency.exponentialRampToValueAtTime(120, t + at + (big ? 0.8 : 0.5));
          var g = c.createGain(); var dur = big ? 0.85 : 0.55;
          g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(Math.min(0.5, 0.22 * k), t + at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
          src.connect(lp); lp.connect(g); g.connect(out); src.start(t + at); src.stop(t + at + dur + 0.05);
          for (var i = 0; i < (big ? 10 : 6); i++) voice(c, { t: t + at + 0.03 + i * 0.035, n: 80 - i * 3, type: "square", dur: 0.04, vol: 0.025 * k, slide: -5, out: out });
        }
        launch(0.9);
        boom(1.55, false);
        launch(1.9);
        boom(2.55, true);
        voice(c, { t: t + 2.75, n: 84, type: "sine", dur: 1.8, vol: 0.07, slide: -30, att: 0.05, out: out });
        voice(c, { t: t + 2.75, n: 72, type: "triangle", dur: 1.8, vol: 0.03, slide: -30, att: 0.05, out: out });
        for (var j = 0; j < 22; j++) {
          var tb = t + 2.8 + j * 0.085;
          voice(c, { t: tb, n: 64 - j * 1.3 + Math.floor(Math.random() * 3), type: "sine", dur: 0.08, vol: 0.045, slide: 5, out: out });
        }
        [[72, 0], [76, 0.1], [79, 0.2], [84, 0.3]].forEach(function (n) { voice(c, { t: t + 5.0 + n[1], n: n[0], type: "square", dur: 0.12, vol: 0.035, out: out }); });
        setTimeout(function () { try { out.disconnect(); } catch (e) {} }, 7000);
        return true;
      } catch (e) { return false; }
    }
    W.FathomChristmasAudio = {
      playTorpedoSequence: playTorpedoSequence,
      playKrampusAudio: playKrampusAudio,
      startMusic: startMusic,
      stopMusic: stopMusic,
      playSantaHoHoHo: playSantaHoHoHo,
      isMusicPlaying: function () { return !!A.musicOn; },
      isMuted: soundMuted,
      setVolume: function (v) { try { A.volume = Math.max(0, Math.min(1, +v || 0)); if (A.master) A.master.gain.value = A.volume; } catch (e) {} },
      songs: SONGS.map(function (s) { return s.name; })
    };
  })();


  // ======================================================================
  // Krampus 0-score ending (Christmas Dive finished with zero correct answers)
  //   phase 1 (0.0-1.4s): eerie darken, Arctic animals flee off the edges
  //   phase 2 (1.4-2.6s): Krampus rises from below and grabs the submarine
  //   phase 3 (2.6-6.5s): Krampus drags the sub down off screen in a bubble storm,
  //                       the Santa hat pops off and floats gently upward
  // ======================================================================
  var krampus = null;
  var KR_P1 = 1400, KR_P2 = 2600, KR_END = 6500;
  var fleeBase = {};   // animal index -> { x, y, t, dir } captured at trigger time
  function triggerKrampus() {
    krampus = { start: nowMs(), sub: null, hat: null };
    sleigh = null;
    tseq = null;
    fxItems = [];
    return true;
  }
  function krampusAge() { return krampus ? nowMs() - krampus.start : -1; }
  function krampusActive() { return !!krampus; }
  function krampusHidesSub() { return !!krampus && krampusAge() >= KR_P2 - 150; }
  function krampusFlee() {
    if (!krampus) return 0;
    var a = krampusAge();
    if (a <= 0) return 0;
    var p = Math.min(1, a / KR_P1);
    return p * p; // accelerating panic
  }

  var KR_SPR = [
    "....h..............h....",
    "...hh..............hh...",
    "...hh..............hh...",
    "....hh............hh....",
    "....hhh..........hhh....",
    ".....hhh........hhh.....",
    "......hhffffffffhh......",
    ".......ffffffffff.......",
    "......ffffffffffff......",
    "......frrffffrrfff......",
    "......ffffffffffff......",
    "......fffwwwwwwfff......",
    ".......ffwfwfwfff.......",
    "......ffffffffffff......",
    ".....ffffffffffffff.....",
    "....ffffffffffffffff....",
    "...ffffffffffffffffff...",
    "..fff.ffffffffffff.fff..",
    ".ffff.ffffffffffff.ffff.",
    ".ffff.ffffccccffff.ffff.",
    ".fff..ffffccccffff..fff.",
    ".kfk..ffffffffffff..kfk.",
    ".kkk..ffffffffffff..kkk.",
    "..k...fffccccccfff...k..",
    "......fffccccccfff......",
    ".....ffffccccccffff.....",
    ".....ffffccccccffff.....",
    ".....fffffccccfffff.....",
    ".....ffffffffffffff.....",
    "......fffff..fffff......",
    "......ffff....ffff......",
    "......fff......fff......",
    "......fff......fff......",
    ".....ffff......ffff.....",
    ".....kkkk......kkkk....."
  ];
  var KR_PAL = { h: "#d9c9a0", f: "#2a1d24", r: "#ff2a2a", w: "#f4f0e0", c: "#8d8f99", k: "#6b6d78" };

  function drawKrampusBody(lx, kx, ky, t, grab) {
    // kx, ky: top-left of the sprite
    putSpr(lx, KR_SPR, KR_PAL, Math.round(kx), Math.round(ky), false);
    // glowing eyes pulse
    if (Math.floor(t * 6) % 5 !== 0) {
      lx.fillStyle = "rgba(255,40,40,.35)";
      lx.fillRect(Math.round(kx) + 5, Math.round(ky) + 8, 4, 3);
      lx.fillRect(Math.round(kx) + 14, Math.round(ky) + 8, 4, 3);
    }
    // rattling chains hanging from the wrists
    var sway = Math.round(Math.sin(t * 14) * 1.2);
    for (var s = 0; s < 2; s++) {
      var cx = Math.round(kx) + (s ? 21 : 1) + (s ? sway : -sway);
      for (var j = 0; j < 7; j++) {
        lx.fillStyle = j % 2 ? "#b8bcc8" : "#6e7280";
        lx.fillRect(cx + (j % 2), Math.round(ky) + 23 + j * 2, 2, 1);
      }
    }
  }

  function drawGrabbedSub(lx, x0, y0, t) {
    lx.fillStyle = "#1a1a2e"; lx.fillRect(x0 - 1, y0, 20, 6); lx.fillRect(x0 + 1, y0 - 1, 16, 8); lx.fillRect(x0 + 6, y0 - 4, 7, 4);
    lx.fillStyle = "#f2b33d"; lx.fillRect(x0, y0 + 1, 18, 4); lx.fillRect(x0 + 2, y0, 14, 6); lx.fillStyle = "#ffd36b"; lx.fillRect(x0 + 7, y0 - 3, 5, 3); lx.fillRect(x0 + 3, y0 + 1, 12, 1);
    lx.fillStyle = "#1a1a2e"; lx.fillRect(x0 + 10, y0 - 6, 1, 3); lx.fillRect(x0 + 10, y0 - 6, 3, 1);
    lx.fillStyle = "#48e6ff"; lx.fillRect(x0 + 12, y0 + 2, 2, 2); lx.fillRect(x0 + 8, y0 + 2, 2, 2);
    lx.fillStyle = "#c9a24a"; lx.fillRect(x0 - 3, y0 + 1, 2, 4);
    // Santa hat still on until it pops off at the start of phase 3
    putSpr(lx, SPR.hat, PAL.hat, x0 + 3, y0 - 13, false);
    lx.fillStyle = "#ffffff"; lx.fillRect(x0 + 11, y0 - 14, 2, 1);
  }

  function drawKrampusScene(o) {
    if (!T.active || !krampus || !o || !o.lx) return;
    var lx = o.lx, lw = o.lw || lx.canvas.width, lh = o.lh || lx.canvas.height;
    var a = krampusAge(), reduce = !!o.reduce, t = reduce ? 0 : a / 1000;
    if (a > KR_END + 1500) { krampus = null; return; }
    var subs = lastSubs.length ? lastSubs : [{ x0: Math.round(lw / 2 - 9), y0: Math.round(lh * .62) }];
    if (!krampus.sub) krampus.sub = { x0: subs[0].x0, y0: subs[0].y0 };
    var sub = krampus.sub;
    // eerie dark crimson tint, fading in during phase 1 and staying
    var dark = Math.min(1, a / KR_P1) * .62;
    if (a > KR_END) dark *= Math.max(0, 1 - (a - KR_END) / 1500);
    lx.fillStyle = "rgba(28,2,8," + dark.toFixed(3) + ")";
    lx.fillRect(0, 0, lw, lh);
    if (a < KR_P2 - 150) return; // phase 1 (+ rise starts at 1.4s, grab at ~2.45s)
    var cx = sub.x0 + 9;
    var shake = 0;
    if (!reduce && a >= KR_P2 - 150 && a < KR_P2 + 350) shake = (Math.floor(a / 50) % 2) ? 1 : -1;
    var kx, ky, sy2 = sub.y0;
    var kxLeft = cx - 12 + shake;
    if (a < KR_P2) {
      // phase 2: rise from below the screen up to just under the submarine
      var p = (a - KR_P1) / (KR_P2 - 150 - KR_P1);
      p = Math.max(0, Math.min(1, p));
      var ease = 1 - (1 - p) * (1 - p);
      ky = lh + 6 - ease * (lh + 6 - (sub.y0 + 6));
      kx = kxLeft;
      drawKrampusBody(lx, kx, ky, t, false);
      return;
    }
    // phase 3: drag down
    var q = Math.min(1, (a - KR_P2) / (KR_END - KR_P2));
    var drop = q * q * (lh - sub.y0 + 50);
    sy2 = sub.y0 + drop;
    ky = sy2 + 6;
    kx = kxLeft;
    // churning column of rising bubbles around Krampus and the sub
    for (var i = 0; i < 46; i++) {
      var bx = cx - 16 + hash(i * 1.7) * 32 + Math.sin(t * 3 + i) * 1.5;
      var span = lh + 20;
      var by = ((hash(i * 5.3) * span - (reduce ? 0 : t * (28 + hash(i) * 30))) % span + span) % span - 10;
      if (by < sy2 - 30) continue;
      var big = hash(i * 2.9) > .6;
      lx.fillStyle = hash(i * 4.1) > .5 ? "rgba(235,250,255,.85)" : "rgba(140,230,255,.8)";
      lx.fillRect(Math.round(bx), Math.round(by), big ? 2 : 1, big ? 2 : 1);
    }
    if (sy2 < lh + 8) {
      drawGrabbedSub(lx, Math.round(sub.x0 + shake), Math.round(sy2), t);
      drawKrampusBody(lx, kx, ky + 1, t, true);
      // claws wrapping over the hull
      lx.fillStyle = "#2a1d24";
      lx.fillRect(Math.round(sub.x0 + shake) - 1, Math.round(sy2) + 2, 3, 3);
      lx.fillRect(Math.round(sub.x0 + shake) + 17, Math.round(sy2) + 2, 3, 3);
    }
    // Santa hat pops off and floats gently upward, bobbing side to side
    var hp = Math.min(1, (a - KR_P2) / 3200);
    var hx = sub.x0 + 3 + Math.sin((a - KR_P2) / 420) * 5;
    var hy = sub.y0 - 13 - hp * (sub.y0 + 10);
    if (hy > -12) {
      putSpr(lx, SPR.hat, PAL.hat, Math.round(hx), Math.round(hy), false);
      lx.fillStyle = "#ffffff"; lx.fillRect(Math.round(hx) + 8, Math.round(hy) - 1, 2, 1);
    }
  }


// ======================================================================
// Winning Christmas Dive finale: 2 torpedoes sink Krampus (automatic)
//   0.0-0.9s  Krampus swims in from the right, facing the sub, glaring
//   0.9-1.7s  Torpedo #1 launch -> impact (~1.55s), Krampus recoils, flashes, stunned
//   1.9-2.7s  Torpedo #2 launch -> bigger direct hit (~2.55s)
//   2.7-5.8s  Krampus flips upside-down and sinks off the bottom in rising bubbles
//   then celebratory bubbles drift up for a few seconds
// Santa's sleigh (triggerSleigh) can fly overhead at the same time.
// ======================================================================
var tseq = null;
var TP_END = 9200;
function triggerKrampusTorpedo() {
  tseq = { start: nowMs(), sub: null, kx: null, ky: null };
  krampus = null;
  return true;
}
function torpedoActive() { return !!tseq && (nowMs() - tseq.start) < TP_END; }
function torpedoPhase() {
  if (!tseq) return "none";
  var a = nowMs() - tseq.start;
  if (a < 900) return "appear";
  if (a < 1550) return "torpedo1";
  if (a < 1900) return "hit1";
  if (a < 2550) return "torpedo2";
  if (a < 2700) return "hit2";
  if (a < 5800) return "sink";
  if (a < TP_END) return "bubbles";
  return "done";
}
function px(lx, col, x, y, w, h) { lx.fillStyle = col; lx.fillRect(Math.round(x), Math.round(y), w || 1, h || 1); }
function ring(lx, cx, cy, rad, col) {
  if (rad <= 0) return;
  var n = Math.max(8, Math.round(rad * 5));
  lx.fillStyle = col;
  for (var i = 0; i < n; i++) {
    var an = (i / n) * Math.PI * 2;
    lx.fillRect(Math.round(cx + Math.cos(an) * rad), Math.round(cy + Math.sin(an) * rad * 0.85), 1, 1);
  }
}
function drawTorpedoSpr(lx, tx, ty) {
  // bright pixel torpedo pointing right, glowing nose
  px(lx, "#9aa3b5", tx - 2, ty - 1, 1, 3);
  px(lx, "#c8cedb", tx - 1, ty - 1, 6, 3);
  px(lx, "#eef3ff", tx, ty - 1, 4, 1);
  px(lx, "#ff5c3a", tx + 5, ty - 1, 2, 3);
  px(lx, "#fff27a", tx + 6, ty, 1, 1);
  lx.fillStyle = "rgba(255,230,120,.35)"; lx.fillRect(Math.round(tx) + 5, Math.round(ty) - 2, 3, 5);
}
function drawBlast(lx, cx, cy, p, big) {
  // p: 0..1 progress of the explosion
  var scale = big ? 1.45 : 1;
  var R = (3 + p * 11) * scale;
  var fade = 1 - p;
  if (p < 0.35) {
    lx.fillStyle = "rgba(255,255,230," + (1 - p / 0.35).toFixed(2) + ")";
    var fr = Math.round((big ? 7 : 5) * (1 - p));
    lx.fillRect(Math.round(cx) - fr, Math.round(cy) - fr, fr * 2 + 1, fr * 2 + 1);
  }
  for (var i = 0; i < (big ? 34 : 22); i++) {
    var an = hash(i * 3.1) * Math.PI * 2, rr = R * (0.35 + hash(i * 7.7) * 0.75);
    var ex = cx + Math.cos(an) * rr, ey = cy + Math.sin(an) * rr * 0.9 - p * 3;
    var h = hash(i * 1.3);
    lx.globalAlpha = Math.max(0, fade);
    px(lx, h < .3 ? "#fff4b0" : h < .6 ? "#ffd23a" : h < .85 ? "#ff8a1f" : "#e23b1c", ex, ey, h > .7 ? 2 : 1, h > .7 ? 2 : 1);
  }
  lx.globalAlpha = Math.max(0, fade * 0.9);
  ring(lx, cx, cy, (2 + p * 16) * scale, "#ffe9a8");
  if (big) ring(lx, cx, cy, (1 + p * 11) * scale, "#ff9a3a");
  lx.globalAlpha = 1;
  // bubble burst
  for (var b = 0; b < (big ? 26 : 14); b++) {
    var ba = hash(b * 2.3 + 9) * Math.PI * 2, br = p * (big ? 20 : 13) * (0.4 + hash(b) * 0.8);
    var bx = cx + Math.cos(ba) * br, by = cy + Math.sin(ba) * br - p * (big ? 14 : 8);
    px(lx, hash(b * 5.1) > .5 ? "rgba(240,252,255,.9)" : "rgba(150,230,255,.85)", bx, by, hash(b * 3.3) > .6 ? 2 : 1, hash(b * 3.3) > .6 ? 2 : 1);
  }
}
function drawTorpedoKrampus(lx, kx, ky, t, o) {
  // o: { flash, flip, stun, recoilAngle }
  lx.save();
  var cx = kx + 12, cy = ky + 17;
  lx.translate(Math.round(cx), Math.round(cy));
  if (o.rot) lx.rotate(o.rot);
  if (o.wobble) lx.rotate(o.wobble);
  putSpr(lx, KR_SPR, KR_PAL, -12, -17, true); // mirrored so he faces left toward the sub
  if (!o.flash) {
    if (Math.floor(t * 6) % 5 !== 0) { lx.fillStyle = "rgba(255,40,40,.35)"; lx.fillRect(-7, -9, 4, 3); lx.fillRect(2, -9, 4, 3); }
  } else {
    // flash white / red on impact
    for (var j = 0; j < KR_SPR.length; j++) {
      var r = KR_SPR[j];
      for (var i = 0; i < r.length; i++) {
        var c = r[r.length - 1 - i];
        if (c === "." || c === " ") continue;
        lx.fillStyle = o.flash; lx.fillRect(-12 + i, -17 + j, 1, 1);
      }
    }
  }
  var sway = Math.round(Math.sin(t * 14) * 1.2);
  for (var s = 0; s < 2; s++) {
    var chx = (s ? 9 : -12) + (s ? sway : -sway);
    for (var k = 0; k < 7; k++) { lx.fillStyle = k % 2 ? "#b8bcc8" : "#6e7280"; lx.fillRect(chx + (k % 2), 6 + k * 2, 2, 1); }
  }
  if (o.stun) {
    // dizzy stars circling above the horns
    for (var q = 0; q < 3; q++) {
      var sa = t * 7 + q * 2.1;
      lx.fillStyle = q % 2 ? "#fff27a" : "#ffffff";
      lx.fillRect(Math.round(Math.cos(sa) * 6), -22 + Math.round(Math.sin(sa) * 2), 1, 1);
    }
    // X eyes
    lx.fillStyle = "#fff27a"; lx.fillRect(-7, -9, 1, 1); lx.fillRect(-5, -9, 1, 1); lx.fillRect(-6, -8, 1, 1); lx.fillRect(-7, -7, 1, 1); lx.fillRect(-5, -7, 1, 1);
  }
  lx.restore();
}
function drawTorpedoScene(o) {
  if (!T.active || !tseq || !o || !o.lx) return;
  var lx = o.lx, lw = o.lw || lx.canvas.width, lh = o.lh || lx.canvas.height;
  var a = nowMs() - tseq.start, reduce = !!o.reduce, t = reduce ? 0 : a / 1000;
  if (a > TP_END) { tseq = null; return; }
  var subs = lastSubs.length ? lastSubs : [{ x0: Math.round(lw / 2 - 9), y0: Math.round(lh * .62) }];
  if (!tseq.sub) tseq.sub = { x0: subs[0].x0, y0: subs[0].y0 };
  var sub = tseq.sub;
  var homeX = Math.max(sub.x0 + 34, lw - 30);
  homeX = Math.min(homeX, lw - 26);
  var homeY = Math.max(34, Math.min(lh - 44, sub.y0 - 14));

  // celebratory bubbles drifting up after Krampus is gone
  if (a >= 2700) {
    var cf = a > TP_END - 1500 ? Math.max(0, (TP_END - a) / 1500) : 1;
    lx.globalAlpha = cf;
    for (var c = 0; c < 22; c++) {
      var span = lh + 20;
      var cbx = homeX - 6 + hash(c * 1.9) * 36 + Math.sin(t * 2 + c) * 1.5;
      var cby = ((hash(c * 4.7) * span - (reduce ? 0 : (a - 2700) / 1000 * (14 + hash(c * 2.2) * 18))) % span + span) % span - 10;
      var cbig = hash(c * 3.7) > .6;
      px(lx, hash(c * 6.1) > .5 ? "rgba(235,250,255,.8)" : "rgba(140,230,255,.75)", cbx, cby, cbig ? 2 : 1, cbig ? 2 : 1);
    }
    lx.globalAlpha = 1;
  }

  var kx, ky, rot = 0, flash = null, stun = false, wobble = 0;
  if (a < 900) {
    var p = a / 900, ease = 1 - (1 - p) * (1 - p);
    kx = lw + 6 - ease * (lw + 6 - homeX);
    ky = homeY + 10 - ease * 10 + Math.sin(t * 9) * 1.2;
  } else {
    kx = homeX; ky = homeY + Math.sin(t * 5) * (reduce ? 0 : 1);
  }
  if (a >= 1550 && a < 1900) {
    var r1 = (a - 1550) / 350;
    kx += Math.round((1 - r1) * 5 + 2);
    flash = Math.floor(a / 70) % 2 ? "#ffffff" : "#ff4a4a";
  }
  if (a >= 1900 && a < 2550) { stun = true; wobble = Math.sin(t * 10) * 0.08; kx += 2; }
  if (a >= 2550 && a < 2700) {
    kx += Math.round(4 + (a - 2550) / 150 * 2);
    flash = Math.floor(a / 60) % 2 ? "#ffffff" : "#ff3a3a";
  }
  if (a >= 2700) {
    var s0 = Math.min(1, (a - 2700) / 3100);
    rot = Math.min(1, (a - 2700) / 900) * Math.PI + (reduce ? 0 : Math.sin(t * 6) * 0.12);
    ky = homeY + s0 * s0 * (lh - homeY + 44);
    kx = homeX + 5 + Math.sin(t * 3) * 2;
  }
  // bubbles around Krampus while present
  if (ky < lh + 20) {
    var nb = a >= 2700 ? 30 : 10;
    for (var i = 0; i < nb; i++) {
      var bx = kx + 12 - 14 + hash(i * 1.7) * 28 + Math.sin(t * 3 + i) * 1.5;
      var sp = 50;
      var by = ky + 36 - (((hash(i * 5.3) * sp + (reduce ? 0 : t * (18 + hash(i) * 22))) % sp));
      var big = hash(i * 2.9) > .6;
      px(lx, hash(i * 4.1) > .5 ? "rgba(235,250,255,.85)" : "rgba(140,230,255,.8)", bx, by, big ? 2 : 1, big ? 2 : 1);
    }
    drawTorpedoKrampus(lx, kx, ky, t, { flash: flash, rot: rot, stun: stun, wobble: wobble });
  }

  // torpedoes
  var sx = sub.x0 + 18, sy = sub.y0 + 3;
  var txT = homeX - 1, tyT = homeY + 16;
  function torpedo(t0, tHit, targetX, targetY) {
    if (a < t0 || a >= tHit) return;
    var q = (a - t0) / (tHit - t0);
    var x = sx + (targetX - sx) * q, y = sy + (targetY - sy) * q + Math.sin(q * Math.PI) * -2;
    drawTorpedoSpr(lx, Math.round(x), Math.round(y));
    for (var b = 1; b <= 7; b++) {
      var bq = q - b * 0.045;
      if (bq < 0) continue;
      var bx = sx + (targetX - sx) * bq - 3, by = sy + (targetY - sy) * bq + Math.sin(b * 1.7 + t * 12) * 1.5;
      px(lx, b % 2 ? "rgba(245,252,255,.9)" : "rgba(170,235,255,.8)", bx, by + (b % 3 === 0 ? 1 : 0), b < 3 && b % 2 ? 2 : 1, b < 3 && b % 2 ? 2 : 1);
    }
  }
  torpedo(900, 1550, txT, tyT);
  torpedo(1900, 2550, homeX + 3, tyT);
  if (a >= 1550 && a < 2150) drawBlast(lx, homeX + 1, tyT, (a - 1550) / 600, false);
  if (a >= 2550 && a < 3250) drawBlast(lx, homeX + 4, tyT, (a - 2550) / 700, true);
  // muzzle flash at the sub's bow on each launch
  [[900], [1900]].forEach(function (m) {
    var d = a - m[0];
    if (d >= 0 && d < 160) {
      lx.globalAlpha = 1 - d / 160;
      px(lx, "#fff4b0", sx, sy - 1, 2, 3); px(lx, "#ff9a3a", sx + 2, sy, 1, 1);
      lx.globalAlpha = 1;
    }
  });
}

  W.FathomChristmasTheme = T;
})();
