/* Fathom: sunny Summer Ocean Dive canvas theme (Stage 1 staging build).
 * Self-contained pixel-art theme for <canvas id="sea">. Nothing is drawn unless
 * window.FathomSummerTheme.active is true (or setActive(true) was called).
 *
 * Integration (same conventions as christmas_theme.js), with
 *   env = { lx, lw, lh, sy, mpp, cam, t, ts, reduce }
 *   1. after the sky/water/surface rows are painted:  FathomSummerTheme.drawBackground(env)   (alias drawBackdrop)
 *   2. after marine snow, before the submarine:      FathomSummerTheme.drawScene(env)
 *   3. right after each drawSubSprite(x0,y0,...):     FathomSummerTheme.drawSub({ lx, lw, lh, x0, y0, t, ts, reduce, index })
 *      (draw the player's submarine only when !FathomSummerTheme.isSubEaten())
 *   4. zone label:                                   FathomSummerTheme.zoneAt(depth)
 *
 * Summer effects:
 *   right answer:  FathomSummerTheme.spawnDiscovery()    marine life + beach toy drift past the sub
 *   missed answer: FathomSummerTheme.spawnPeeWater()     warm yellowish-green cloud drifts past the sub
 *   finale, zero correct: FathomSummerTheme.triggerSharkEat()       great white chomps and swallows the sub
 *   finale, >= 1 correct: FathomSummerTheme.triggerSummerVictory()  dolphins arc across with beach balls
 *   FathomSummerTheme.clearEffects() removes all of them.
 *   Effects are drawn automatically right after drawSub (solo and multiplayer).
 * Audio: FathomSummerAudio.startMusic() / stopMusic() / playDiscovery() / playPeeWater() /
 *        playSharkChomp() / playVictory().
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
  function sprW(rows) { return rows[0].length; }
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function mix(a, b, f) { return "rgb(" + a.map(function (c, j) { return Math.round(c + (b[j] - c) * f); }).join(",") + ")"; }
  function mixArr(a, b, f) { return a.map(function (c, j) { return Math.round(c + (b[j] - c) * f); }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(p) { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  var nowMs = function () { return (W.performance && W.performance.now) ? W.performance.now() : Date.now(); };
  var FLOOR = 10935;

  function reducedNow(flag) {
    if (flag) return true;
    try { if (W.FathomSettings && W.FathomSettings.isReducedMotion && W.FathomSettings.isReducedMotion()) return true; } catch (e) {}
    return false;
  }

  // ---------- palettes ----------
  // Sunny tropical sky: bright cyan overhead warming to pale gold near the horizon
  var SKY_TOP = [78, 186, 240], SKY_HOR = [196, 238, 250];
  // Sunlit turquoise shallows deepening to cobalt, then deep reef blue
  var WATER = [[0, [46, 206, 214]], [40, [30, 186, 208]], [200, [20, 156, 196]], [1000, [14, 112, 172]],
    [4000, [10, 70, 136]], [6000, [7, 42, 100]], [7600, [4, 24, 66]], [FLOOR, [3, 16, 48]]];
  function waterRGB(d) {
    for (var i = 1; i < WATER.length; i++) if (d <= WATER[i][0]) { var a = WATER[i - 1], b = WATER[i]; return mixArr(a[1], b[1], (d - a[0]) / (b[0] - a[0])); }
    return WATER[WATER.length - 1][1].slice();
  }
  var PALETTE = {
    skyTop: SKY_TOP, skyHorizon: SKY_HOR, water: WATER,
    sand: "#f6e3a8", sun: "#ffe27a", foam: "#eafcff",
    peeCore: "rgba(214,206,70,.55)", peeEdge: "rgba(170,190,60,.28)"
  };

  // ---------- sprites (all drawn facing right unless noted) ----------
  var SPR = {
    turtle: [
      ".................ggg...",
      ".......oooooo....gkgk..",
      ".....ooggggggoo..ggggg.",
      "....oggooggooggo.gggg..",
      "...oggggggggggggo.gg...",
      "..oogggooggoogggoo.....",
      "...ooyyyyyyyyyyoo......",
      "....gg.......gg........",
      "...ggg......ggg........"],
    dolphin: [
      "..........dd........",
      ".........dddd.......",
      "..d....dddddddddd...",
      ".dddddddddddddddddd.",
      "..ddddddddddddddddkd",
      "....dddwwwwwwwddddd.",
      ".......wwwwwww......"],
    dolphinArc: [
      ".............ddd....",
      "...........dddddd...",
      ".........ddddddddd..",
      "........dddddddddkd.",
      ".......ddddddddddd..",
      "......ddddwwwwwwd...",
      ".....dddd.wwwww.....",
      "....dddd............",
      "...dddd.............",
      "..dddd..............",
      ".ddd................",
      "dd.................."],
    clownfish: [
      "......kkkkk.......",
      "....kkooooookk....",
      ".k.koowwooowwook..",
      "kkk.oowwooowwoook.",
      ".k.koowwooowwook..",
      "....kkooooookk....",
      "......kkkkk......."],
    manta: [
      "..........mmm...........",
      "........mmmmmmm.........",
      "......mmmmmmmmmmm.......",
      "....mmmmmmmmmmmmmmm.....",
      "..mmmmmmmmmmmmmmmmmmm.mm",
      "mmmmmmmmmmmmmmmmmmmmmmmm",
      "..mmmmmwwwwwwwwwmmmmm...",
      "....mmmmwwwwwwwmmmm.....",
      "......mmmwwwwwmmm.......",
      "........mmmmmmm........."],
    octopus: [
      "....pppppp....",
      "..pppppppppp..",
      ".pppppppppppp.",
      ".ppwkppppwkpp.",
      ".pppppppppppp.",
      "..pppppppppp..",
      ".p.pp.pp.pp.p.",
      "p..p..p..p..p.",
      ".p..p...p..p.."],
    jelly: [
      "...ppppp...",
      "..pPpppPp..",
      ".ppppppppp.",
      ".pPpppppPp.",
      ".wwwwwwwww.",
      "..t.t.t.t..",
      ".t..t.t..t.",
      "..t.t..t.t.",
      ".t...t..t..",
      "..t.t..t..."],
    starfish: [
      ".....oo.....",
      ".....oo.....",
      "....oooo....",
      "oooooooooooo",
      ".oooooooooo.",
      "..ooo..ooo..",
      ".ooo....ooo.",
      "oo........oo"],
    beachball: [
      "...rrwwbb...",
      "..rrrwwbbb..",
      ".rrrrwwbbbb.",
      "rrrrrwwbbbbb",
      "yyyyywwggggg",
      "yyyyywwggggg",
      ".yyyywwgggg.",
      "..yyywwggg..",
      "...yywwgg..."],
    duck: [
      ".....yyyy....",
      "....yyyyyy...",
      "....ykyyyyo..",
      ".....yyyyooo.",
      "..yyyyyyyyy..",
      ".yyyyyyyyyy..",
      "..yyyyyyyy...",
      "...yyyyyy...."],
    pail: [
      "....hhhh....",
      "...h....h...",
      "..rrrrrrrr..",
      "..rRrrrrRr..",
      "..rrrrrrrr..",
      "...rrrrrr...",
      "...rRrrRr...",
      "...rrrrrr...",
      ".........yy.",
      "........yy..",
      ".......yy...",
      "......yy...."],
    flamingo: [
      ".......ppp....",
      "......pkppk...",
      ".......ppk....",
      "......pp......",
      "......pp......",
      ".ppppppppp....",
      "pppppppppppp..",
      ".ppppppppppp..",
      "..pppppppp...."],
    surfboard: [
      "..........nnn...",
      ".......nnnwwwnn.",
      "....nnnwwwwwwwnn",
      ".nnnwwwwwwwwwwn.",
      "nnwwwwwwwwwwwn..",
      ".nnnwwwwwwwnn...",
      "....nnnnnnn....."],
    snorkel: [
      "y.........",
      "y.........",
      "y.........",
      "y.........",
      "y.........",
      "yy........",
      ".yyyyyy...",
      ".....bbbbb",
      ".....bwwwb",
      ".....bbbbb"],
    sunglasses: [
      "kkkk...kkkk",
      "kbbk...kbbk",
      "kbBk...kBbk",
      ".kkk...kkk."],
    flipflop: [
      "..ffff....ffff..",
      ".ffffff..ffffff.",
      ".fsffsf..fsffsf.",
      ".ffssff..ffssff.",
      ".ffffff..ffffff.",
      "..ffff....ffff..",
      "..ffff....ffff..",
      "...ff......ff..."],
    palm: [
      "....g..gg..g....",
      "..gggg.gg.gggg..",
      ".gg..gggggg..gg.",
      "g.....gttg.....g",
      ".......tt.......",
      "......tt........",
      "......tt........",
      ".....tt.........",
      ".....tt.........",
      "....tt.........."],
    coralPink: [
      "..p...p...",
      "..p.p.p.p.",
      "p.p.p.p.p.",
      "p.ppp.ppp.",
      ".pp.ppp.p.",
      "..p..p.p..",
      "...p.pp...",
      "....pp....",
      "....pp...."],
    coralFan: [
      "..o.o.o.o..",
      ".o.o.o.o.o.",
      "o.o.o.o.o.o",
      ".oo.o.o.oo.",
      "..oo.o.oo..",
      "...ooooo...",
      "....ooo....",
      ".....o.....",
      ".....o....."],
    kelp: [
      "..g..",
      ".gg..",
      ".ggg.",
      "..gg.",
      "..ggg",
      "..gg.",
      ".gg..",
      ".ggg.",
      "..gg.",
      "..gg.",
      ".gg..",
      ".ggg.",
      "..gg.",
      "..ggg",
      "..gg."],
    sharkClosed: [
      "....................................d...............",
      "...................................ddd..............",
      "..................................ddddd.............",
      "..................................dddddd............",
      ".............d...................dddddddd...........",
      "............ddd..........ddddddddddddddddddddd......",
      "...d......ddddddd...ddddddddddddddddddddddddddddd...",
      "..ddd...ddddddddddddddddddddddddddddddddddddkddddd..",
      ".dddddddddddddddddddddddddddddddg.g.g.dddddddddddd..",
      "..ddddddddddddddddddddddddddddddg.g.g.ddddddddddd...",
      "....dddddwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww.....",
      ".......wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww.........",
      "..........wwwwwwwwwwwwwwwwwwwwwwwwwwwww.............",
      ".................dd.................................",
      "................dddd................................",
      ".................ddd................................"],
    sharkOpen: [
      "....................................d...............",
      "...................................ddd..............",
      "..................................ddddd.............",
      "..................................dddddd............",
      ".............d...................dddddddd...........",
      "............ddd..........ddddddddddddddddddddd......",
      "...d......ddddddd...ddddddddddddddddddddddddddddd...",
      "..ddd...ddddddddddddddddddddddddddddddddddddkddddd..",
      ".dddddddddddddddddddddddddddddddg.g.g.ddddddddddddd.",
      "..ddddddddddddddddddddddddddddddg.g.g.ddddddddddddd.",
      "....dddddwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww..",
      ".......wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwpwpwpwpwpw...",
      "..........wwwwwwwwwwwwwwwwwwwwwwwwwwwwppppppppp.....",
      ".................dd..................ppppppppp......",
      "................dddd.................wpwpwpwpww.....",
      ".................ddd................wwwwwwwwwww.....",
      ".....................................wwwwwwwww......",
      ".......................................wwwww........"]
  };
  var PAL = {
    turtle: { g: "#7cc46a", o: "#2f7d4f", y: "#d8e8a0", k: "#14202a" },
    dolphin: { d: "#6f8fb5", w: "#e6f1f8", k: "#14202a" },
    clownfish: { o: "#ff8a2a", w: "#ffffff", k: "#1b1b22" },
    manta: { m: "#2d3f66", w: "#dfe8f2" },
    octopus: { p: "#9b59c9", k: "#14202a", w: "#ffffff" },
    jelly: { p: "rgba(236,150,230,.85)", P: "rgba(255,210,250,.95)", w: "rgba(255,240,255,.9)", t: "rgba(240,180,240,.7)" },
    starfish: { o: "#ff7a45" },
    beachball: { r: "#f2453d", w: "#ffffff", b: "#2f7fe0", y: "#ffd93b", g: "#3cc46a" },
    duck: { y: "#ffd93b", o: "#ff8a2a", k: "#1b1b22" },
    pail: { r: "#e83a3a", R: "#ff7a7a", h: "#c9ced6", y: "#ffd93b" },
    flamingo: { p: "#ff7ab8", k: "#1b1b22" },
    surfboard: { n: "#39e07a", w: "#f4fff8" },
    snorkel: { y: "#ffe14a", b: "#2f7fe0", w: "#bfefff" },
    sunglasses: { k: "#1b1b22", b: "#2a4a7a", B: "#7fb0ff" },
    flipflop: { f: "#ff5fa2", s: "#7a2a55" },
    palm: { g: "#2faa55", t: "#8a5a32" },
    coralPink: { p: "#ff6f91" },
    coralFan: { o: "#ff9a3c" },
    kelp: { g: "#1f8a5a" },
    shark: { d: "#5d6f80", w: "#f1f5f7", g: "#3b4a57", k: "#0d1218", p: "#e0708a" }
  };

  var MARINE = ["turtle", "dolphin", "clownfish", "manta", "octopus", "jelly", "starfish"];
  var TOYS = ["beachball", "duck", "pail", "flamingo", "surfboard", "snorkel", "sunglasses", "flipflop"];

  // ambient summer sea life lanes: [depth meters, kind, xFrac, dir, speed]
  var LIFE = [
    [35, "clownfish", .2, 1, 3], [70, "turtle", .7, -1, 1.6], [120, "beachball", .45, 1, 1.2],
    [180, "dolphin", .3, 1, 3.2], [250, "jelly", .6, -1, .5], [330, "manta", .4, 1, 1.8],
    [420, "duck", .75, -1, 1.1], [520, "octopus", .25, 1, 1.2], [640, "turtle", .6, 1, 1.5],
    [760, "starfish", .35, -1, .6], [900, "clownfish", .8, -1, 2.6], [1100, "jelly", .2, 1, .5],
    [1300, "manta", .55, -1, 1.6], [1600, "dolphin", .3, 1, 2.6], [1900, "octopus", .7, 1, 1.1],
    [2300, "turtle", .4, -1, 1.3], [2700, "jelly", .65, 1, .5], [3200, "manta", .25, 1, 1.4],
    [3700, "starfish", .6, 1, .5], [4300, "jelly", .35, -1, .5], [5000, "octopus", .7, -1, 1],
    [5800, "manta", .45, 1, 1.2], [6600, "jelly", .2, 1, .5], [7500, "turtle", .6, -1, 1],
    [8500, "jelly", .5, -1, .5], [9500, "manta", .3, 1, 1], [10400, "jelly", .7, 1, .5]
  ];

  // ---------- background: sunny sky, sun, tropical water, surface ----------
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
        lx.fillStyle = mix(waterRGB(Math.floor(d / 30) * 30), waterRGB(Math.floor(d / 30) * 30), 0);
      }
      lx.fillRect(0, y, lw, 1);
    }
    if (sy > 2) drawSky(lx, lw, lh, sy, t);
    drawSurface(lx, lw, lh, sy, t);
    drawRays(lx, lw, lh, sy, mpp, t);
  }

  function drawSky(lx, lw, lh, sy, t) {
    // big bright summer sun
    var sx = Math.round(lw * .18), sunY = Math.round(Math.max(5, sy - lh * .4));
    if (sunY < sy - 5) {
      lx.fillStyle = "rgba(255,236,150,.22)"; lx.fillRect(sx - 8, sunY - 5, 16, 10); lx.fillRect(sx - 5, sunY - 8, 10, 16);
      lx.fillStyle = "rgba(255,226,122,.45)"; lx.fillRect(sx - 6, sunY - 4, 12, 8); lx.fillRect(sx - 4, sunY - 6, 8, 12);
      lx.fillStyle = "#ffe27a"; lx.fillRect(sx - 4, sunY - 3, 8, 6); lx.fillRect(sx - 3, sunY - 4, 6, 8);
      lx.fillStyle = "#fff6c8"; lx.fillRect(sx - 2, sunY - 2, 3, 3);
      // rotating sun rays
      lx.fillStyle = "rgba(255,236,150,.7)";
      for (var r = 0; r < 8; r++) {
        var a = r * Math.PI / 4 + t * .15, rr = 9 + (r % 2);
        lx.fillRect(Math.round(sx + Math.cos(a) * rr), Math.round(sunY + Math.sin(a) * rr), 1, 1);
      }
    }
    // soft fluffy clouds drifting
    var clouds = [[.45, .55, 14], [.72, .3, 10], [.9, .7, 12]];
    for (var i = 0; i < clouds.length; i++) {
      var cw = clouds[i][2], cx = Math.round(((clouds[i][0] * lw + t * (1 + i * .3)) % (lw + cw + 10)) - cw);
      var cy = Math.round(sy * clouds[i][1]);
      if (cy + 3 >= sy) continue;
      lx.fillStyle = "rgba(255,255,255,.9)";
      lx.fillRect(cx, cy + 1, cw, 2); lx.fillRect(cx + 2, cy, cw - 5, 1); lx.fillRect(cx + 5, cy - 1, cw - 9 > 0 ? cw - 9 : 2, 1);
      lx.fillStyle = "rgba(210,236,250,.8)"; lx.fillRect(cx + 1, cy + 3, cw - 2, 1);
    }
    // a tiny distant gull or two
    lx.fillStyle = "rgba(40,60,90,.6)";
    for (var g = 0; g < 2; g++) {
      var gx = Math.round(((lw * (.55 + g * .2) - t * (2 + g)) % lw + lw) % lw), gy = Math.round(sy * (.35 + g * .25)) + ((Math.floor(t * 3 + g) % 2));
      if (gy >= sy - 1) continue;
      lx.fillRect(gx, gy, 1, 1); lx.fillRect(gx - 1, gy - 1, 1, 1); lx.fillRect(gx + 1, gy - 1, 1, 1);
    }
  }

  function drawSurface(lx, lw, lh, sy, t) {
    if (sy < -30 || sy > lh + 30) return;
    var base = Math.round(sy);
    // sandy tropical islet with a palm tree on the right, and a beach umbrella on the left
    if (sy > 6) {
      var ix = Math.round(lw * .7), iw = Math.max(18, Math.round(lw * .22));
      for (var j = 0; j < 4; j++) {
        lx.fillStyle = j === 0 ? "#fbeab6" : j === 3 ? "#e2c684" : "#f6e3a8";
        lx.fillRect(ix + j * 2, base - 4 + j, iw - j * 4, 1);
      }
      putSpr(lx, SPR.palm, PAL.palm, ix + Math.round(iw / 2) - 6, base - 4 - 10, false);
      var ux = Math.round(lw * .08);
      lx.fillStyle = "#b07a45"; lx.fillRect(ux + 5, base - 9, 1, 7);
      for (var u = 0; u < 4; u++) {
        var uw = 3 + u * 3;
        lx.fillStyle = u % 2 ? "#ffffff" : "#f2453d";
        lx.fillRect(ux + 5 - Math.round(uw / 2), base - 12 + u, uw, 1);
      }
    }
    // rippling bright waterline with sparkles
    for (var x = 0; x < lw; x++) {
      var yy = sy + Math.round(Math.sin(x * .18 + t * 1.8) * .8 + Math.sin(x * .07 - t * 1.1) * .5);
      lx.fillStyle = "#eafcff"; lx.fillRect(x, yy | 0, 1, 1);
    }
    lx.fillStyle = "rgba(255,255,255,.4)";
    for (var x2 = (t * 6 | 0) % 14; x2 < lw; x2 += 14) lx.fillRect(x2, (sy + 3) | 0, 5, 1);
    // sun glitter on the surface
    for (var s = 0; s < 10; s++) {
      var gx2 = Math.round(hash(s * 3.3) * lw), on = Math.sin(t * 4 + s * 1.7) > .2;
      if (on) { lx.fillStyle = "rgba(255,250,210,.9)"; lx.fillRect(gx2, base + 1 + (s % 2), 2, 1); }
    }
  }

  // shimmering golden sunbeams (god rays) slanting down from the rippling surface
  function drawRays(lx, lw, lh, sy, mpp, t) {
    var top = Math.max(0, Math.round(sy) + 2);
    if (top >= lh) return;
    var rays = [[.12, 5], [.3, 8], [.5, 4], [.66, 7], [.86, 5]];
    for (var r = 0; r < rays.length; r++) {
      var x0 = rays[r][0] * lw + Math.sin(t * .5 + r * 1.3) * 3, wdt = rays[r][1];
      for (var y = top; y < lh; y++) {
        var d = (y - sy) * mpp;
        if (d >= FLOOR) break;
        var fade = Math.max(0, 1 - d / 2600);
        if (fade <= 0) break;
        var xr = x0 + (y - top) * .38;
        var shimmer = .7 + .3 * Math.sin(y * .12 - t * 1.6 + r);
        var a = .16 * fade * shimmer;
        for (var k = 0; k < wdt; k++) {
          var xx = Math.round(xr + k);
          if (xx < 0 || xx >= lw) continue;
          var edge = (k === 0 || k === wdt - 1) ? .5 : 1;
          lx.fillStyle = "rgba(255,244,190," + (a * edge).toFixed(3) + ")";
          lx.fillRect(xx, y, 1, 1);
        }
      }
    }
    // shimmering caustic ripples just under the surface
    if (sy < lh) {
      for (var c = 0; c < lw; c += 2) {
        var cy = sy + 5 + Math.sin(c * .25 + t * 2) * 1.5 + (c % 6 === 0 ? 2 : 0);
        if (cy < 0 || cy >= lh) continue;
        lx.fillStyle = "rgba(220,255,250,.28)";
        lx.fillRect(c, Math.round(cy), 2, 1);
      }
    }
  }

  // ---------- scene: bubbles, ambient marine life and toys, reef silhouettes ----------
  function drawScene(env) {
    if (!T.active || !env || !env.lx) return;
    var lx = env.lx, lw = env.lw, lh = env.lh, sy = env.sy, mpp = env.mpp, cam = env.cam || 0;
    var t = env.reduce ? 0 : (env.t || 0);
    // gentle rising bubbles
    for (var i = 0; i < 34; i++) {
      var sp = 5 + hash(i * 1.7) * 7;
      var y = ((hash(i + 3) * lh - t * sp) % lh + lh) % lh;
      var x = ((hash(i * 2.3) * lw + Math.sin(t * 1.2 + i) * 1.5) % lw + lw) % lw;
      if (y <= sy + 2) continue;
      var d = (y - sy) * mpp; if (d > FLOOR) continue;
      if (hash(i * 4.1) > .7) bubble(lx, x, y, true, .55); else bubble(lx, x, y, false, .5);
    }
    // ambient summer sea life
    for (var k = 0; k < LIFE.length; k++) {
      var L = LIFE[k], ly = Math.round(sy + L[0] / mpp);
      if (ly < -14 || ly > lh + 14 || L[0] >= FLOOR - 40) continue;
      var dir = L[4 - 1] > 0 ? L[3] : L[3];
      var span = lw + 40;
      var lx0 = ((L[2] * lw + t * L[4] * dir) % span + span) % span - 20;
      var bob = Math.round(Math.sin(t * 1.5 + k) * (L[1] === "jelly" ? 2 : 1));
      var rows = SPR[L[1]], pal = PAL[L[1]] || PAL.turtle;
      if (L[1] === "dolphin") bob = Math.round(Math.sin(t * 2.2 + k) * 2);
      putSpr(lx, rows, pal, Math.round(lx0), ly + bob, dir < 0);
    }
    // swaying coral and kelp silhouettes on the deep reef near the ocean floor
    var fy = sy + FLOOR / mpp;
    if (fy > -40 && fy < lh + 60) {
      var base = Math.round(fy);
      for (var s = 0; s < 9; s++) {
        var cx = Math.round(hash(s * 5.9) * lw), kind = s % 3;
        var sway = Math.round(Math.sin(t * .9 + s) * 1.2);
        lx.globalAlpha = .55;
        if (kind === 0) putSpr(lx, SPR.kelp, { g: "#0f4a3a" }, cx + sway, base - 15, false);
        else if (kind === 1) putSpr(lx, SPR.coralPink, { p: "#7a2f55" }, cx + sway, base - 9, false);
        else putSpr(lx, SPR.coralFan, { o: "#7a4a22" }, cx + sway, base - 9, false);
        lx.globalAlpha = 1;
      }
    }
    // shallower coral patches along the sides
    for (var q = 0; q < 6; q++) {
      var cd = 300 + q * 520, cy2 = Math.round(sy + cd / mpp);
      if (cy2 < -10 || cy2 > lh + 10) continue;
      var side = q % 2 ? lw - 9 : 1, sw = Math.round(Math.sin(t + q) * .8);
      lx.globalAlpha = .5;
      putSpr(lx, q % 2 ? SPR.coralFan : SPR.coralPink, q % 2 ? { o: "#b5652a" } : { p: "#b8466a" }, side + sw, cy2, false);
      lx.globalAlpha = 1;
    }
  }

  function bubble(lx, x, y, big, a) {
    x = Math.round(x); y = Math.round(y);
    lx.fillStyle = "rgba(225,250,255," + (a == null ? .8 : a) + ")";
    if (big) { lx.fillRect(x, y, 2, 2); lx.fillStyle = "rgba(255,255,255,.95)"; lx.fillRect(x, y, 1, 1); }
    else lx.fillRect(x, y, 1, 1);
  }

  // ---------- submarine decoration: a little snorkel on the conning tower ----------
  var subsSeen = [], lastSubs = [];
  function drawSub(o) {
    if (!T.active || !o || !o.lx) return;
    var lx = o.lx, x0 = Math.round(o.x0), y0 = Math.round(o.y0);
    if (!isSubEaten()) {
      // yellow snorkel tube rising from the back of the tower
      lx.fillStyle = "#ffe14a"; lx.fillRect(x0 + 4, y0 - 8, 1, 5); lx.fillRect(x0 + 4, y0 - 8, 3, 1);
      lx.fillStyle = "#2f7fe0"; lx.fillRect(x0 + 6, y0 - 7, 1, 2);
    }
    var idx = o.index || 0;
    if (idx === 0) { if (subsSeen.length) lastSubs = subsSeen.filter(Boolean); subsSeen = []; }
    subsSeen[idx] = { x0: x0, y0: y0 };
    try { drawEffects(o); } catch (e) { /* never break the game render */ }
  }

  // ---------- summer depth zones ----------
  function zoneAt(d) {
    return d < 1 ? "SUNNY BEACH" : d < 200 ? "SUNLIT LAGOON" : d < 1000 ? "CORAL REEF" : d < 4000 ? "TURQUOISE DROP OFF" :
      d < 6000 ? "COBALT REEF DEEP" : d < FLOOR ? "DEEP BLUE TRENCH" : d < 16000 ? "SANDSTONE SHELF" :
      d < 36000 ? "WARM MANTLE" : d < 52000 ? "SUNSTONE CORE" : "SUMMER CORE";
  }

  var T = {
    active: false,
    palette: PALETTE,
    setActive: function (v) { T.active = !!v; T.refreshZone(); },
    zoneAt: zoneAt,
    drawBackground: drawBackground,
    drawBackdrop: drawBackground,
    drawScene: drawScene,
    drawSub: drawSub,
    sprites: SPR,
    refreshZone: function () {}
  };

  // ======================================================================
  // Summer effects
  // ======================================================================
  var discoveries = [];  // right answers
  var peeClouds = [];    // missed answers
  var shark = null;      // 0-score finale
  var victory = null;    // winning finale
  var discCount = 0, peeSide = 0, shakeX = 0, shakeY = 0;

  function spawnDiscovery(opts) {
    opts = opts || {};
    var n = discCount++;
    var marine = opts.marine || MARINE[n % MARINE.length];
    var toy = opts.toy || TOYS[(n * 3 + Math.floor(n / MARINE.length)) % TOYS.length];
    discoveries.push({ start: nowMs(), marine: marine, toy: toy, dir: n % 2 ? -1 : 1, seed: Math.floor(Math.random() * 1000), swap: n % 2 === 1 });
    if (discoveries.length > 6) discoveries.shift();
    return true;
  }
  function spawnPeeWater(opts) {
    opts = opts || {};
    var side = opts.side === "left" ? -1 : opts.side === "right" ? 1 : (peeSide++ % 2 ? -1 : 1);
    peeClouds.push({ start: nowMs(), side: side, seed: Math.floor(Math.random() * 1000) });
    if (peeClouds.length > 4) peeClouds.shift();
    return true;
  }
  function triggerSharkEat(opts) {
    shark = { start: nowMs(), sub: null, reduce: !!(opts && opts.reduce) };
    victory = null;
    return true;
  }
  function triggerSummerVictory(opts) {
    if (shark) return false;
    victory = { start: nowMs(), seed: Math.floor(Math.random() * 100) };
    return true;
  }
  function sharkAge() { return shark ? nowMs() - shark.start : -1; }
  var SH_APPROACH = 1900, SH_CHOMP = 2350, SH_SWALLOW = 3100, SH_GONE = 5600, SH_END = 7600;
  function isSubEaten() { return !!shark && sharkAge() >= SH_CHOMP; }
  function sharkActive() { return !!shark; }
  function clearEffects() { discoveries = []; peeClouds = []; shark = null; victory = null; shakeX = 0; shakeY = 0; }

  var DISC_DUR = 4600, PEE_DUR = 4200, VICTORY_DUR = 8000;

  function anchorFor(o) {
    var lx = o.lx, lw = o.lw || (lx.canvas && lx.canvas.width) || 130, lh = o.lh || (lx.canvas && lx.canvas.height) || 281;
    var subs = subsSeen.length ? subsSeen.filter(Boolean) : lastSubs;
    var a = subs.length ? subs[0] : { x0: Math.round(o.x0 != null ? o.x0 : lw / 2 - 9), y0: Math.round(o.y0 != null ? o.y0 : lh * .62) };
    return { sub: a, lw: lw, lh: lh };
  }

  // right answer: a marine creature and a beach toy drift past the submarine
  function drawDiscovery(lx, it, sub, lw, lh, now, reduce) {
    var age = now - it.start;
    if (age < 0 || age > DISC_DUR) return false;
    var p = age / DISC_DUR, t = reduce ? 0 : age / 1000;
    var fade = p > .82 ? 1 - (p - .82) / .18 : (p < .08 ? p / .08 : 1);
    lx.globalAlpha = clamp(fade, 0, 1);
    var items = [
      { kind: it.marine, lane: it.swap ? 1 : 0 },
      { kind: it.toy, lane: it.swap ? 0 : 1 }
    ];
    for (var i = 0; i < items.length; i++) {
      var kind = items[i].kind, rows = SPR[kind]; if (!rows) continue;
      var pal = PAL[kind], w = sprW(rows), h = rows.length;
      var dir = i === 0 ? it.dir : -it.dir;
      var prog = i === 0 ? p : clamp((p - .1) / .9, 0, 1);
      // travel across the screen, passing close beside the submarine
      var x = dir > 0 ? lerp(-w - 4, lw + 4, prog) : lerp(lw + 4, -w - 4, prog);
      var laneY = items[i].lane === 0 ? sub.y0 - h - 5 : sub.y0 + 11;
      var bob = kind === "jelly" ? Math.sin(t * 3 + i) * 2 : Math.sin(t * 2.4 + i * 1.7 + it.seed) * 1.5;
      var y = Math.round(laneY + bob + (items[i].lane === 1 ? prog * 6 : -prog * 3));
      if (kind === "dolphin") y += Math.round(Math.sin(prog * Math.PI * 2) * 3);
      if (kind === "beachball") y += Math.round(Math.abs(Math.sin(t * 3)) * -2);
      putSpr(lx, rows, pal, Math.round(x), y, dir < 0);
      // sparkle near newly discovered friends
      if (!reduce && Math.floor(t * 6 + i) % 3 === 0) {
        lx.fillStyle = "#fff8c8"; var spx = Math.round(x + w / 2), spy = y - 2;
        lx.fillRect(spx, spy, 1, 1);
      }
      for (var b = 0; b < 2; b++) {
        var bp = ((t * .9 + b / 2 + it.seed % 5 / 5) % 1);
        bubble(lx, x + w / 2 + (dir > 0 ? -w / 2 - 2 : w / 2 + 2), y + h / 2 - bp * 6 + 2, b === 0, .6 * (1 - bp));
      }
    }
    lx.globalAlpha = 1;
    return true;
  }

  // missed answer: warm yellowish-green pee water cloud drifting past the submarine
  var PEE_PUFFS = [[0, 0, 6], [-6, 1, 5], [6, 1, 5], [-3, -4, 4], [3, -4, 4.5], [-9, -2, 3], [9, -2, 3.5], [0, 4, 5], [-5, 4, 3.5], [5, 4, 3.5], [0, -6, 3]];
  function drawPee(lx, it, sub, lw, lh, now, reduce) {
    var age = now - it.start;
    if (age < 0 || age > PEE_DUR) return false;
    var p = age / PEE_DUR, t = reduce ? 0 : age / 1000;
    var fade = p > .8 ? 1 - (p - .8) / .2 : (p < .1 ? p / .1 : 1);
    var cx = it.side > 0 ? lerp(lw + 16, -16, p) : lerp(-16, lw + 16, p);
    // pass right beside the sub, slightly above its middle
    var cy = sub.y0 + 1 + Math.sin(t * 1.6 + it.seed) * 2;
    for (var i = 0; i < PEE_PUFFS.length; i++) {
      var pf = PEE_PUFFS[i];
      var wob = Math.sin(t * 3 + i * 1.3 + it.seed) * 1.1;
      var px = cx + pf[0] + wob * .6, py = cy + pf[1] + wob;
      var r = pf[2] * (.75 + .25 * fade) + Math.sin(t * 2.5 + i) * .4;
      disc(lx, px, py, r + 1.5, "rgba(160,184,52," + (.22 * fade).toFixed(3) + ")");
      disc(lx, px, py, r, "rgba(214,206,64," + (.42 * fade).toFixed(3) + ")");
      disc(lx, px - r * .25, py - r * .25, r * .55, "rgba(240,226,96," + (.38 * fade).toFixed(3) + ")");
    }
    // wavy shimmer streaks through the cloud
    for (var s = 0; s < 4; s++) {
      var syy = Math.round(cy - 4 + s * 3 + Math.sin(t * 4 + s) * 1);
      lx.fillStyle = "rgba(255,240,120," + (.35 * fade).toFixed(3) + ")";
      for (var k = -10; k <= 10; k += 2) lx.fillRect(Math.round(cx + k + Math.sin(t * 5 + k * .5 + s) * 1.5), syy, 1, 1);
    }
    // tiny bubbles rising out of the cloud
    for (var b = 0; b < 5; b++) {
      var bp = ((t * .7 + b / 5 + it.seed % 7 / 7) % 1);
      bubble(lx, cx - 8 + b * 4 + Math.sin(bp * 6 + b) * 1.5, cy - 4 - bp * 12, b % 2 === 0, .7 * fade * (1 - bp * .6));
    }
    return true;
  }
  function disc(lx, cx, cy, r, col) {
    lx.fillStyle = col;
    var R = Math.round(r);
    for (var j = -R; j <= R; j++) {
      var hw = Math.floor(Math.sqrt(Math.max(0, r * r - j * j)));
      if (hw <= 0) continue;
      lx.fillRect(Math.round(cx - hw), Math.round(cy + j), hw * 2, 1);
    }
  }

  // 0-score finale: a massive great white charges in, chomps and swallows the submarine
  function sharkMouthOpen(a) {
    if (a < 900) return 0;
    if (a < SH_APPROACH) return (a - 900) / (SH_APPROACH - 900);
    if (a < SH_CHOMP - 120) return 1;
    if (a < SH_CHOMP + 80) return 1 - (a - (SH_CHOMP - 120)) / 200;
    return 0;
  }
  function drawSharkScene(lx, lw, lh, subs, reduce) {
    var a = sharkAge(); if (a < 0) return;
    var t = reduce ? 0 : a / 1000;
    var sub = shark.sub || (subs.length ? subs[0] : { x0: Math.round(lw / 2 - 9), y0: Math.round(lh * .62) });
    if (!shark.sub && subs.length) shark.sub = { x0: subs[0].x0, y0: subs[0].y0 };
    var rows = sharkMouthOpen(a) > .35 ? SPR.sharkOpen : SPR.sharkClosed;
    var sw = sprW(SPR.sharkClosed), sh = SPR.sharkOpen.length;
    // mouth centre is around column 44, row 12 of the sprite (shark faces left)
    var subCx = sub.x0 + 9, subCy = sub.y0 + 3;
    var biteX = subCx + 6; // shark mouth centre when chomping the sub
    var mx, my = subCy + Math.round(Math.sin(t * 6) * (a < SH_APPROACH ? 1 : 0));
    if (a < SH_APPROACH) {
      mx = lerp(lw + sw, biteX + 4, ease(a / SH_APPROACH));
    } else if (a < SH_CHOMP) {
      mx = lerp(biteX + 4, biteX, (a - SH_APPROACH) / (SH_CHOMP - SH_APPROACH));
    } else if (a < SH_SWALLOW + 700) {
      mx = biteX + Math.round(Math.sin(t * 18) * (a < SH_SWALLOW ? 1 : 0));
    } else {
      var q = ease((a - SH_SWALLOW - 700) / (SH_GONE - SH_SWALLOW - 700));
      mx = lerp(biteX, -sw - 10, q);
      my = subCy + Math.round(Math.sin(q * Math.PI) * -6);
    }
    // screen shake at the chomp
    shakeX = 0; shakeY = 0;
    if (!reduce && a >= SH_CHOMP - 60 && a < SH_CHOMP + 520) {
      var amp = 2.2 * (1 - (a - SH_CHOMP + 60) / 580);
      shakeX = Math.round(Math.sin(a * .09) * amp); shakeY = Math.round(Math.cos(a * .13) * amp);
    }
    // suspense tint while the shark approaches
    if (a < SH_CHOMP) {
      lx.fillStyle = "rgba(4,20,50," + (.22 * clamp(a / SH_APPROACH, 0, 1)).toFixed(3) + ")";
      lx.fillRect(0, 0, lw, lh);
      // dorsal fin wake bubbles trailing behind the shark
      for (var w = 0; w < 5; w++) bubble(lx, mx + 8 + w * 3, my - 2 + (w % 2), w % 2 === 0, .5);
    }
    var kx = Math.round(mx - (sw - 1 - 44)) + shakeX, ky = Math.round(my - 12) + shakeY;
    // tail sway: shift tail pixels a touch by redrawing isn't needed; bob whole body
    var bob = Math.round(Math.sin(t * 7) * .8);
    putSpr(lx, rows, PAL.shark, kx, ky + bob, true); // mirrored so the shark faces left, toward the submarine
    // chomp burst: white foam and bubbles
    if (a >= SH_CHOMP - 40 && a < SH_CHOMP + 1100) {
      var bp = (a - SH_CHOMP + 40) / 1140;
      var bx = subCx + shakeX, by = subCy + shakeY;
      for (var i = 0; i < 26; i++) {
        var ang = i * Math.PI * 2 / 26 + hash(i) * .3, rr = 3 + bp * (14 + hash(i * 3) * 10);
        var fx = Math.round(bx + Math.cos(ang) * rr), fy = Math.round(by + Math.sin(ang) * rr * .8 - bp * 6);
        lx.fillStyle = i % 3 === 0 ? "rgba(255,255,255," + (1 - bp).toFixed(2) + ")" : "rgba(215,245,255," + (.85 * (1 - bp)).toFixed(2) + ")";
        lx.fillRect(fx, fy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
      }
      if (bp < .25) { lx.fillStyle = "rgba(255,255,255," + (1 - bp * 4).toFixed(2) + ")"; lx.fillRect(bx - 6, by - 4, 12, 8); }
    }
    // satisfied burp bubble after swallowing
    if (a >= SH_SWALLOW + 200 && a < SH_SWALLOW + 1700) {
      var gp = (a - SH_SWALLOW - 200) / 1500;
      var gx = Math.round(mx - 6 - gp * 6), gy = Math.round(my - 8 - gp * 16);
      var gr = 1 + Math.round(gp * 3);
      lx.fillStyle = "rgba(225,250,255," + (.9 * (1 - gp * .7)).toFixed(2) + ")";
      for (var j = -gr; j <= gr; j++) { var hw = Math.floor(Math.sqrt(Math.max(0, gr * gr - j * j))); lx.fillRect(gx - hw, gy + j, hw * 2 + 1, 1); }
      lx.fillStyle = "#ffffff"; lx.fillRect(gx - Math.max(0, gr - 2), gy - Math.max(0, gr - 2), 1, 1);
    }
  }

  // winning finale: dolphins arc across the sunlit water with beach balls and bubbles
  function drawVictory(lx, lw, lh, subs, now, reduce) {
    var age = now - victory.start;
    if (age < 0 || age > VICTORY_DUR) return false;
    var t = reduce ? 0 : age / 1000, p = age / VICTORY_DUR;
    var fade = p > .88 ? 1 - (p - .88) / .12 : 1;
    lx.globalAlpha = clamp(fade, 0, 1);
    var sub = subs.length ? subs[0] : { x0: Math.round(lw / 2 - 9), y0: Math.round(lh * .62) };
    var baseY = Math.max(16, sub.y0 - 26);
    for (var i = 0; i < 3; i++) {
      var dp = ((p * 1.35) - i * .16);
      if (dp < 0 || dp > 1.2) continue;
      var x = lerp(-24, lw + 8, dp / 1.2);
      var arc = Math.sin(clamp(dp / 1.2, 0, 1) * Math.PI * 2 + i * .6);
      var y = Math.round(baseY - 8 + i * 7 - arc * 7);
      var rows = arc > .15 ? SPR.dolphinArc : SPR.dolphin;
      putSpr(lx, rows, PAL.dolphin, Math.round(x), y, false);
      if (arc > .2) for (var s = 0; s < 3; s++) bubble(lx, x - 2 - s * 2, y + rows.length + 1 + s, s === 0, .6);
    }
    // floating beach balls bobbing up
    var balls = [[.18, 0], [.5, .3], [.8, .15]];
    for (var b = 0; b < balls.length; b++) {
      var bxp = balls[b][0] * lw + Math.sin(t * 1.3 + b) * 3;
      var byp = lh + 10 - ((p * 1.1 + balls[b][1]) % 1.3) * (lh + 20);
      putSpr(lx, SPR.beachball, PAL.beachball, Math.round(bxp), Math.round(byp), false);
    }
    // rising celebration bubbles
    for (var c = 0; c < 22; c++) {
      var cp = ((t * .35 + hash(c * 2.1)) % 1);
      bubble(lx, hash(c * 3.7) * lw + Math.sin(t * 2 + c), lh - cp * (lh + 10), c % 3 === 0, .7 * (1 - cp * .5));
    }
    // sparkles
    for (var k = 0; k < 8; k++) {
      if (Math.floor(t * 4 + k) % 3 === 0) continue;
      lx.fillStyle = k % 2 ? "#fff6b0" : "#ffffff";
      var kx = Math.round(hash(k * 7.3) * lw), ky = Math.round(hash(k * 4.9) * lh * .8);
      lx.fillRect(kx, ky, 1, 1); lx.fillRect(kx - 1, ky, 3, 1); lx.fillRect(kx, ky - 1, 1, 3);
    }
    lx.globalAlpha = 1;
    return true;
  }

  function drawEffects(o) {
    if (!T.active || !o || !o.lx) return;
    var lx = o.lx, an = anchorFor(o), now = nowMs(), reduce = reducedNow(o.reduce);
    var subs = subsSeen.length ? subsSeen.filter(Boolean) : lastSubs;
    discoveries = discoveries.filter(function (it) { return drawDiscovery(lx, it, an.sub, an.lw, an.lh, now, reduce); });
    peeClouds = peeClouds.filter(function (it) { return drawPee(lx, it, an.sub, an.lw, an.lh, now, reduce); });
    if (victory && !drawVictory(lx, an.lw, an.lh, subs.length ? subs : [an.sub], now, reduce)) victory = null;
    if (shark) { try { drawSharkScene(lx, an.lw, an.lh, subs, reduce); } catch (e) {} }
  }

  T.drawEffects = drawEffects;
  T.drawOverlay = drawEffects;
  T.update = function () { var now = nowMs(); discoveries = discoveries.filter(function (it) { return now - it.start <= DISC_DUR; }); peeClouds = peeClouds.filter(function (it) { return now - it.start <= PEE_DUR; }); if (victory && now - victory.start > VICTORY_DUR) victory = null; };
  T.spawnDiscovery = spawnDiscovery;
  T.spawnPeeWater = spawnPeeWater;
  T.triggerOutcome = function (kind) { kind = String(kind || "").toLowerCase(); return (kind === "hit" || kind === "correct" || kind === "discovery" || kind === "present") ? spawnDiscovery() : spawnPeeWater(); };
  T.triggerSharkEat = triggerSharkEat;
  T.triggerSummerVictory = triggerSummerVictory;
  T.isSubEaten = isSubEaten;
  T.hideSub = isSubEaten;
  T.sharkActive = sharkActive;
  T.sharkPhase = function () { var a = sharkAge(); if (a < 0) return "none"; return a < SH_APPROACH ? "approach" : a < SH_CHOMP ? "open" : a < SH_SWALLOW ? "chomp" : a < SH_GONE ? "swimOff" : "done"; };
  T.clearEffects = clearEffects;
  T.effectCounts = function () { return { discoveries: discoveries.length, peeClouds: peeClouds.length, shark: !!shark, victory: !!victory }; };

  // ---------- optional no-edit hook (same approach as christmas_theme.js) ----------
  T.install = function () {
    if (T._installed || typeof document === "undefined") return T._installed;
    var sea = document.getElementById("sea"); if (!sea) return false;
    var C = W.CanvasRenderingContext2D; if (!C) return false;
    var st = T._st = { cam: 0, anc: .62, lastT: 0 };
    var reduce = false; try { reduce = W.matchMedia && W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
    function depthLabel() { var el = document.getElementById("depth"); if (!el) return null; var v = parseFloat(String(el.textContent).replace(/[^0-9.]/g, "")); return isFinite(v) ? v : null; }
    var proto = C.prototype, origDraw = proto.drawImage;
    proto.drawImage = function (src) {
      if (arguments.length === 5 && this.canvas === sea && src && src !== sea && src.getContext) {
        if (T.active) {
          try {
            var lo = src, lx = lo.getContext("2d"), lw = lo.width, lh = lo.height;
            var now = nowMs(), dt = Math.min(.1, (now - st.lastT) / 1000 || 0); st.lastT = now;
            var dl = depthLabel(); if (dl !== null) st.cam = dl;
            var mpp = 520 / lh, sy = lh * st.anc - st.cam / mpp, t = reduce ? 0 : now / 1000;
            var env = { lx: lx, lw: lw, lh: lh, sy: sy, mpp: mpp, cam: st.cam, t: t, ts: now, reduce: reduce };
            drawBackground(env); drawScene(env);
            var bob = st.cam < 5 ? Math.round(Math.sin(t * 1.8)) : 0, x0 = (lw / 2 - 9) | 0, y0 = ((lh * st.anc - 3 + bob) | 0);
            drawSub({ lx: lx, lw: lw, lh: lh, x0: x0, y0: y0, t: t, reduce: reduce, index: 0 });
          } catch (e) { /* never break the game render */ }
        }
      }
      return origDraw.apply(this, arguments);
    };
    T._installed = true;
    return true;
  };

  T.refreshZone = function () {
    if (typeof document === "undefined") return;
    var z = document.getElementById("zone"), dEl = document.getElementById("depth");
    if (!z || !dEl || !T.active) return;
    var v = parseFloat(String(dEl.textContent).replace(/[^0-9.]/g, ""));
    if (isFinite(v)) { var name = zoneAt(v); if (z.textContent !== name) z.textContent = name; }
  };

  W.FathomSummerTheme = T;

  // ======================================================================
  // 8-bit summer audio engine (Web Audio API), window.FathomSummerAudio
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
    function sfxLevel() {
      try { if (W.FathomSound && typeof W.FathomSound.getVolume === "function") { var v = +W.FathomSound.getVolume(); if (isFinite(v)) return Math.max(0, Math.min(1, v)); } } catch (e) {}
      return 1;
    }
    function savedMusicLevel() {
      try {
        var raw = W.localStorage && W.localStorage.getItem("fathom_settings_v1");
        if (raw) { var s = JSON.parse(raw); if (s && isFinite(+s.musicVolume)) return clamp(+s.musicVolume / 100, 0, 1); }
      } catch (e) {}
      return null;
    }
    function ensure() {
      if (A.ctx) return A.ctx;
      var Ctor = W.AudioContext || W.webkitAudioContext;
      if (!Ctor) return null;
      try {
        A.ctx = new Ctor();
        A.master = A.ctx.createGain();
        var mv = savedMusicLevel(); if (mv !== null) A.volume = mv;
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
        if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, midi(o.n + o.slide)), t0 + o.dur);
        var v = o.vol || 0.05, att = o.att || 0.008;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(v, t0 + att);
        g.gain.setValueAtTime(v, t0 + Math.max(att, o.dur * (o.hold || 0.7)));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
        osc.connect(g); g.connect(o.out || A.master);
        osc.start(t0); osc.stop(t0 + o.dur + 0.05);
      } catch (e) {}
    }
    // steel-drum-ish tone: sine fundamental plus a soft octave partial with quick decay
    function steel(c, t0, n, dur, vol, out) {
      voice(c, { t: t0, n: n, type: "sine", dur: dur, vol: vol, att: 0.004, hold: 0.15, out: out });
      voice(c, { t: t0, n: n + 12, type: "triangle", dur: dur * 0.55, vol: vol * 0.35, att: 0.003, hold: 0.1, out: out });
      voice(c, { t: t0, n: n + 19, type: "sine", dur: dur * 0.25, vol: vol * 0.12, att: 0.003, hold: 0.1, out: out });
    }
    function marimba(c, t0, n, dur, vol, out) {
      voice(c, { t: t0, n: n, type: "triangle", dur: dur, vol: vol, att: 0.003, hold: 0.08, out: out });
      voice(c, { t: t0, n: n + 24, type: "sine", dur: dur * 0.3, vol: vol * 0.2, att: 0.002, hold: 0.05, out: out });
    }
    function noise(c) {
      if (A.noiseBuf && A.noiseBuf.sampleRate === c.sampleRate) return A.noiseBuf;
      var len = Math.floor(c.sampleRate * 1.0), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      A.noiseBuf = b; return b;
    }
    function noiseHit(c, t0, o) {
      try {
        var src = c.createBufferSource(); src.buffer = noise(c);
        var f = c.createBiquadFilter(); f.type = o.filter || "bandpass"; f.Q.value = o.q || 1;
        f.frequency.setValueAtTime(o.from || 1000, t0);
        if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + o.dur);
        var g = c.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(o.vol || 0.05, t0 + (o.att || 0.005));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
        src.connect(f); f.connect(g); g.connect(o.out);
        src.start(t0); src.stop(t0 + o.dur + 0.05);
      } catch (e) {}
    }
    // shaker: very short high-passed noise
    function shaker(c, t0, vol, out) { noiseHit(c, t0, { filter: "highpass", from: 6000, dur: 0.06, vol: vol, out: out }); }

    // Original breezy tropical loop, eighth-note steps: [midi or 0 = rest, length in steps]; bass roots per bar
    var SONG = { name: "Sunny Lagoon", bass: [48, 53, 55, 48, 45, 53, 55, 48], seq: [
      [72, 1], [76, 1], [79, 2], [76, 1], [74, 1], [72, 2], [74, 1], [77, 1], [81, 2], [79, 2],
      [79, 1], [77, 1], [76, 2], [74, 1], [72, 1], [74, 2], [76, 2], [72, 4],
      [69, 1], [72, 1], [76, 2], [72, 1], [71, 1], [69, 2], [72, 1], [76, 1], [77, 2], [76, 2],
      [74, 1], [76, 1], [77, 2], [79, 2], [74, 2], [71, 2], [72, 4]
    ] };
    var STEP = 60 / 112 / 2; // eighth note at 112 bpm
    function songSteps() { var n = 0; SONG.seq.forEach(function (e) { n += e[1]; }); return n; }
    function noteAt(step) {
      var acc = 0;
      for (var i = 0; i < SONG.seq.length; i++) { if (step < acc + SONG.seq[i][1]) return step === acc ? SONG.seq[i] : null; acc += SONG.seq[i][1]; }
      return null;
    }
    function scheduleStep(c, step, t) {
      var out = A.master;
      var note = noteAt(step);
      if (note && note[0]) steel(c, t, note[0], STEP * note[1] * 1.3, 0.07, out);
      var inBar = step % 8;
      var root = SONG.bass[Math.floor(step / 8) % SONG.bass.length];
      if (inBar === 0 || inBar === 3 || inBar === 6) voice(c, { t: t, n: root - 12, type: "triangle", dur: STEP * 1.8, vol: 0.1, out: out });
      if (inBar === 2 || inBar === 5) marimba(c, t, root + 7, STEP * 1.2, 0.035, out);
      if (inBar === 4) marimba(c, t, root + 12, STEP * 1.2, 0.03, out);
      shaker(c, t, inBar % 2 ? 0.03 : 0.015, out);
      // gentle surf wash at the start of every other bar
      if (step % 16 === 0) noiseHit(c, t, { filter: "lowpass", from: 500, to: 1800, dur: STEP * 12, vol: 0.025, att: STEP * 5, out: out });
    }
    function tick() {
      try {
        var c = A.ctx; if (!c || !A.musicOn) return;
        if (soundMuted()) { stopMusicInternal(false); return; }
        var mv = savedMusicLevel(); if (mv !== null && Math.abs(mv - A.volume) > 0.001) { A.volume = mv; try { A.master.gain.value = mv; } catch (e) {} }
        while (A.nextTime < c.currentTime + 0.25) {
          var len = songSteps(), ls = A.step % len;
          if (A.nextTime >= c.currentTime - 0.05) scheduleStep(c, ls, Math.max(A.nextTime, c.currentTime));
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
          else if (!A.musicOn) { A.musicWanted = false; startMusic(); }
        } catch (e) {}
      }, 300);
    }
    function stopMusicInternal(clearWanted) {
      try { if (A.timer) clearInterval(A.timer); } catch (e) {}
      A.timer = null; A.musicOn = false;
      if (clearWanted) { A.musicWanted = false; try { if (A.watch) clearInterval(A.watch); } catch (e) {} A.watch = null; }
      try {
        if (A.ctx && A.master) {
          var old = A.master, t = A.ctx.currentTime;
          old.gain.cancelScheduledValues(t); old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0.0001, t + 0.15);
          var g = A.ctx.createGain(); g.gain.value = A.volume; g.connect(A.ctx.destination);
          A.master = g;
          setTimeout(function () { try { old.disconnect(); } catch (e) {} }, 400);
        }
      } catch (e) {}
    }
    function stopMusic() { stopMusicInternal(true); return true; }

    function sfxOut(c) {
      var lvl = sfxLevel(); if (lvl <= 0) return null;
      var out = c.createGain(); out.gain.value = lvl; out.connect(c.destination);
      return out;
    }
    function sfxStart() {
      if (soundMuted()) return null;
      var c = ensure(); if (!c) return null;
      resume(c);
      var out = sfxOut(c); if (!out) return null;
      return { c: c, out: out, t: c.currentTime + 0.02 };
    }
    function later(out, ms) { setTimeout(function () { try { out.disconnect(); } catch (e) {} }, ms); }

    // bright marimba + splash chime
    function playDiscovery() {
      try {
        var s = sfxStart(); if (!s) return false;
        [72, 76, 79, 84, 88].forEach(function (n, i) { marimba(s.c, s.t + i * 0.06, n, 0.28, 0.07, s.out); });
        noiseHit(s.c, s.t, { filter: "bandpass", from: 900, to: 4000, dur: 0.35, vol: 0.06, att: 0.02, out: s.out });
        for (var b = 0; b < 5; b++) voice(s.c, { t: s.t + 0.12 + b * 0.07, n: 78 + b * 2 + Math.floor(Math.random() * 3), type: "sine", dur: 0.08, vol: 0.035, slide: 5, out: s.out });
        later(s.out, 1500);
        return true;
      } catch (e) { return false; }
    }
    // funny warm bubbly squelch
    function playPeeWater() {
      try {
        var s = sfxStart(); if (!s) return false;
        for (var i = 0; i < 7; i++) {
          var tt = s.t + i * 0.11;
          voice(s.c, { t: tt, n: 50 - i * 1.5 + (i % 2) * 3, type: "sawtooth", dur: 0.12, vol: 0.035, slide: (i % 2 ? -5 : 4), out: s.out });
          voice(s.c, { t: tt + 0.03, n: 62 + Math.floor(Math.random() * 6), type: "sine", dur: 0.09, vol: 0.05, slide: 7, out: s.out });
        }
        noiseHit(s.c, s.t, { filter: "lowpass", from: 700, to: 250, dur: 0.8, vol: 0.05, att: 0.05, out: s.out });
        // little descending "bloop" finish
        voice(s.c, { t: s.t + 0.8, n: 55, type: "sine", dur: 0.25, vol: 0.06, slide: -10, out: s.out });
        later(s.out, 1800);
        return true;
      } catch (e) { return false; }
    }
    // Jaws-style two-note tension pulse, then a big comedic crunch and bubble gulp
    function playSharkChomp() {
      try {
        var s = sfxStart(); if (!s) return false;
        var c = s.c, out = s.out, t = s.t;
        var gap = 0.5;
        for (var i = 0; i < 8; i++) {
          gap = Math.max(0.16, 0.5 - i * 0.045);
          var tt = t + (i === 0 ? 0 : (function () { var acc = 0, g = 0.5; for (var k = 0; k < i; k++) { acc += g; g = Math.max(0.16, 0.5 - k * 0.045); } return acc; })());
          voice(c, { t: tt, n: 40, type: "sawtooth", dur: 0.13, vol: 0.06, out: out });
          voice(c, { t: tt + 0.07, n: 41, type: "sawtooth", dur: 0.13, vol: 0.06, out: out });
          voice(c, { t: tt, n: 28, type: "triangle", dur: 0.14, vol: 0.06, out: out });
        }
        var chomp = t + 2.35;
        // crunch: low thud + noisy bite + snapping clicks
        voice(c, { t: chomp, n: 34, type: "square", dur: 0.3, vol: 0.12, slide: -14, out: out });
        noiseHit(c, chomp, { filter: "lowpass", from: 3000, to: 300, dur: 0.35, vol: 0.22, out: out });
        for (var k = 0; k < 6; k++) noiseHit(c, chomp + 0.03 + k * 0.045, { filter: "bandpass", from: 1800 + k * 300, dur: 0.05, vol: 0.12, out: out });
        // bubble burst
        for (var b = 0; b < 16; b++) voice(c, { t: chomp + 0.08 + b * 0.05, n: 60 + Math.floor(Math.random() * 14), type: "sine", dur: 0.08, vol: 0.04, slide: 6, out: out });
        // gulp
        voice(c, { t: chomp + 0.75, n: 48, type: "sine", dur: 0.22, vol: 0.09, slide: -12, out: out });
        voice(c, { t: chomp + 0.95, n: 40, type: "sine", dur: 0.25, vol: 0.08, slide: -8, out: out });
        // satisfied burp
        var burp = chomp + 1.5;
        for (var r = 0; r < 6; r++) voice(c, { t: burp + r * 0.06, n: 38 - r, type: "sawtooth", dur: 0.07, vol: 0.05, slide: -2, out: out });
        voice(c, { t: burp + 0.4, n: 70, type: "sine", dur: 0.3, vol: 0.04, slide: 12, out: out });
        later(out, 6000);
        return true;
      } catch (e) { return false; }
    }
    // sunny tropical fanfare
    function playVictory() {
      try {
        var s = sfxStart(); if (!s) return false;
        var c = s.c, out = s.out, t = s.t;
        [[72, 0], [76, 0.12], [79, 0.24], [84, 0.36], [83, 0.6], [84, 0.72], [88, 0.9]].forEach(function (n) {
          steel(c, t + n[1], n[0], n[0] === 88 ? 0.9 : 0.25, 0.09, out);
        });
        [[48, 0], [53, 0.36], [55, 0.72], [48, 0.9]].forEach(function (n) { voice(c, { t: t + n[1], n: n[0], type: "triangle", dur: 0.35, vol: 0.08, out: out }); });
        [76, 79, 84].forEach(function (n) { voice(c, { t: t + 0.9, n: n, type: "sine", dur: 0.9, vol: 0.03, out: out }); });
        for (var i = 0; i < 10; i++) shaker(c, t + i * 0.12, 0.03, out);
        for (var b = 0; b < 8; b++) voice(c, { t: t + 1.1 + b * 0.08, n: 74 + b * 2, type: "sine", dur: 0.08, vol: 0.03, slide: 5, out: out });
        later(out, 3000);
        return true;
      } catch (e) { return false; }
    }

    W.FathomSummerAudio = {
      startMusic: startMusic,
      stopMusic: stopMusic,
      playDiscovery: playDiscovery,
      playPeeWater: playPeeWater,
      playSharkChomp: playSharkChomp,
      playVictory: playVictory,
      isMusicPlaying: function () { return !!A.musicOn; },
      isMuted: soundMuted,
      setVolume: function (v) { try { A.volume = Math.max(0, Math.min(1, +v || 0)); if (A.master) A.master.gain.value = A.volume; } catch (e) {} },
      getVolume: function () { return A.volume; },
      songs: [SONG.name]
    };
  })();
})();
