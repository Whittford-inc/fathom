/*!
 * FathomUpgrades - Unlockable Submarine Skins & Trophy Field Guide.
 * Persists state in localStorage key "fathom_upgrades_v1".
 */
(function (root) {
  "use strict";

  var KEY = "fathom_upgrades_v1";

  var ZONE_THRESHOLDS = [
    { zone: "Sunlit Zone", minDepth: 1, xmas: false },
    { zone: "Twilight Zone", minDepth: 200, xmas: false },
    { zone: "Midnight Zone", minDepth: 1000, xmas: false },
    { zone: "Abyssal Zone", minDepth: 4000, xmas: false },
    { zone: "Hadal Trench", minDepth: 6000, xmas: false },
    { zone: "Earth Crust & Gems", minDepth: 10935, xmas: false },
    { zone: "Mantle & Lava", minDepth: 16000, xmas: false },
    { zone: "Earth's Core", minDepth: 24000, xmas: false },
    { zone: "Arctic Christmas", minDepth: 1, xmas: true }
  ];

  function fmtM(n) { return Math.round(Math.max(0, n || 0)).toLocaleString("en-US"); }
  function depthProg(best, goal) {
    var b = Math.max(0, best || 0);
    return { cur: Math.min(goal, b), max: goal, pct: Math.round(Math.min(1, b / goal) * 100), label: "Best: " + fmtM(b) + " / " + fmtM(goal) + " m" };
  }
  function countProg(cur, goal, unit) {
    var c = Math.max(0, cur || 0);
    return { cur: Math.min(goal, c), max: goal, pct: Math.round(Math.min(1, c / goal) * 100), label: fmtM(c) + " / " + fmtM(goal) + " " + unit };
  }
  function bestOf(a, b) {
    var pa = a || {}, pb = b || {};
    return { pct: Math.max(pa.pct || 0, pb.pct || 0), label: (pa.label || "") + " | " + (pb.label || "") };
  }
  function discCount(st) { return Array.isArray(st.discovered) ? st.discovered.length : 0; }

  var SKINS = [
    {
      id: "classic",
      name: "Classic Yellow",
      desc: "The trusty yellow research submarine built for every ocean zone.",
      reqText: "Unlocked by default",
      body: "#f2b33d", hi: "#ffd36b", accent: "#48e6ff",
      check: function () { return true; },
      progress: function () { return { cur: 1, max: 1, pct: 100, label: "Unlocked" }; }
    },
    {
      id: "shark",
      name: "Shark Sub",
      desc: "Armored steel-grey hull with a dorsal fin and painted shark teeth.",
      reqText: "Reach 2,500 m in a single dive",
      body: "#6d8398", hi: "#9eb4c8", accent: "#ffffff",
      check: function (st) { return (st.bestDepth || 0) >= 2500; },
      progress: function (st) { return depthProg(st.bestDepth, 2500); }
    },
    {
      id: "ghost",
      name: "Ghost Sub",
      desc: "Spectral cyan-white hull that glows softly and trails phantom wisps.",
      reqText: "Score a perfect 7/7 dive with zero misses or skips",
      body: "#9ef6ff", hi: "#e8ffff", accent: "#ffffff",
      check: function (st) { return !!st.perfect7; },
      progress: function (st) {
        return st.perfect7 ? { pct: 100, label: "Perfect 7/7 dive complete" } : { pct: 0, label: "0 / 1 perfect 7/7 dive" };
      }
    },
    {
      id: "magma",
      name: "Magma Drill",
      desc: "Obsidian volcanic hull with glowing lava vents and a blazing drill nose.",
      reqText: "Reach 2,500 m in a single 10-Second Blitz dive",
      body: "#2b222a", hi: "#523a44", accent: "#ff6a1a",
      check: function (st) { return (st.bestBlitz || 0) >= 2500; },
      progress: function (st) { var p = depthProg(st.bestBlitz, 2500); p.label = "Blitz " + p.label.toLowerCase(); return p; }
    },
    {
      id: "golden",
      name: "Golden Sub",
      desc: "Gleaming royal gold explorer that leaves shimmering sparkle trails.",
      reqText: "Survive a 10+ round streak in Sudden Death",
      body: "#e8b923", hi: "#fff2a6", accent: "#ffffff",
      check: function (st) { return (st.bestSudden || 0) >= 10; },
      progress: function (st) { return countProg(st.bestSudden, 10, "round Sudden Death streak"); }
    },
    {
      id: "candy",
      name: "Candy Sub",
      desc: "Festive peppermint-striped submarine straight from the North Pole dock.",
      reqText: "Discover 15+ Field Guide creatures",
      body: "#e0303f", hi: "#ffffff", accent: "#3ee06a",
      check: function (st) { return discCount(st) >= 15; },
      progress: function (st) { return countProg(discCount(st), 15, "Field Guide creatures"); }
    },
    {
      id: "sleigh",
      name: "Arctic Sleigh",
      desc: "Crimson and gold holiday steel with candy-cane trim and golden sleigh runners, built for Krampus hunters.",
      reqText: "Reach 4,500 m in a Christmas Dive (Regular or Endless)",
      body: "#b3122b", hi: "#ffd36b", accent: "#ffffff",
      check: function (st) { return (st.bestChristmas || 0) >= 4500; },
      progress: function (st) { var p = depthProg(st.bestChristmas, 4500); p.label = "Christmas " + p.label.toLowerCase(); return p; }
    },
    {
      id: "reefshark",
      name: "Reef Shark",
      desc: "Sleek ocean-blue and white shark-nose hull with a tall dorsal fin.",
      reqText: "Reach 4,500 m in a Summer Ocean Dive (Regular or Endless)",
      body: "#1f6fd1", hi: "#f4fbff", accent: "#7fe3ff",
      check: function (st) { return (st.bestSummer || 0) >= 4500; },
      progress: function (st) { var p = depthProg(st.bestSummer, 4500); p.label = "Summer " + p.label.toLowerCase(); return p; }
    },
    {
      id: "ambermeg",
      name: "Amber Megalodon",
      desc: "Ancient obsidian hull plated in glowing amber bone with fossil teeth.",
      reqText: "Reach 4,500 m in a Jurassic Trench Dive (Regular or Endless)",
      body: "#1c1620", hi: "#ffb02e", accent: "#ffd98a",
      check: function (st) { return (st.bestJurassic || 0) >= 4500; },
      progress: function (st) { var p = depthProg(st.bestJurassic, 4500); p.label = "Jurassic " + p.label.toLowerCase(); return p; }
    },
    {
      id: "mariana",
      name: "Mariana Gold",
      desc: "Burnished 24k gold bathyscaphe with a bright cyan deep-sea spotlight.",
      reqText: "Reach 10,935 m (Challenger Deep) in a single Endless dive",
      body: "#d4a017", hi: "#fff1a8", accent: "#3ff0ff",
      check: function (st) { return (st.bestEndless || 0) >= 10935; },
      progress: function (st) { var p = depthProg(st.bestEndless, 10935); p.label = "Endless " + p.label.toLowerCase(); return p; }
    },
    {
      id: "magmacore",
      name: "Magma Core",
      desc: "Molten volcanic black hull with glowing lava-orange core vents.",
      reqText: "Reach 15,000 m (into the Oceanic Crust) in a single Endless dive",
      body: "#171013", hi: "#ff7a1a", accent: "#ffd23b",
      check: function (st) { return (st.bestEndless || 0) >= 15000; },
      progress: function (st) { var p = depthProg(st.bestEndless, 15000); p.label = "Endless " + p.label.toLowerCase(); return p; }
    },
    {
      id: "biolume",
      name: "Bioluminescent Ghost",
      desc: "Translucent deep-sea spectral hull glowing neon cyan and violet.",
      reqText: "Land 3+ ultra-rare answers (3% rarity or less) in one dive, or 10+ lifetime",
      body: "#3ad8ff", hi: "#c9a3ff", accent: "#ffffff",
      check: function (st) { return (st.bestUltraRareDive || 0) >= 3 || (st.ultraRareLife || 0) >= 10; },
      progress: function (st) {
        return bestOf(countProg(st.bestUltraRareDive, 3, "ultra-rare in one dive"), countProg(st.ultraRareLife, 10, "ultra-rare lifetime"));
      }
    },
    {
      id: "cyber",
      name: "Cyber Matrix",
      desc: "Jet black hull traced with electric neon-green circuit glow.",
      reqText: "Reach 3,500 m in a Cyber dive, or score a perfect 7/7 Cyber dive",
      body: "#0b0f0c", hi: "#39ff7a", accent: "#b8ffd0",
      check: function (st) { return (st.bestCyber || 0) >= 3500 || !!st.cyberPerfect; },
      progress: function (st) {
        var p = depthProg(st.bestCyber, 3500);
        p.label = "Cyber " + p.label.toLowerCase() + " | Perfect Cyber: " + (st.cyberPerfect ? "1 / 1" : "0 / 1");
        if (st.cyberPerfect) p.pct = 100;
        return p;
      }
    },
    {
      id: "nautilus",
      name: "Steampunk Nautilus",
      desc: "Riveted antique brass and copper hull with emerald portholes and a brass periscope.",
      reqText: "Complete 25+ total dives across any mode",
      body: "#b0793a", hi: "#e3a35a", accent: "#2fe08a",
      check: function (st) { return (st.totalDives || 0) >= 25; },
      progress: function (st) { return countProg(st.totalDives, 25, "dives"); }
    },
    {
      id: "polyglot",
      name: "Polyglot Explorer",
      desc: "Royal sapphire hull with a white compass rose painted on the conning tower.",
      reqText: "Reach 3,500 m in a Language Dive",
      body: "#1d3fa8", hi: "#ffffff", accent: "#ffd36b",
      check: function (st) { return (st.bestLanguage || 0) >= 3500; },
      progress: function (st) { var p = depthProg(st.bestLanguage, 3500); p.label = "Language " + p.label.toLowerCase(); return p; }
    },
    {
      id: "crown",
      name: "Abyssal Crown",
      desc: "The ultimate endgame sub: pitch-black void steel crowned with a shimmering magenta and gold glow.",
      reqText: "Earn 10+ Achievements AND dive 50,000 m in total depth",
      body: "#07070c", hi: "#ff4fd8", accent: "#ffd36b",
      check: function (st) { return (st.achievements || 0) >= 10 && (st.totalDepth || 0) >= 50000; },
      progress: function (st) {
        var a = countProg(st.achievements, 10, "achievements"), d = countProg(st.totalDepth, 50000, "m total depth");
        return { pct: Math.round((a.pct + d.pct) / 2), label: a.label + " | " + d.label };
      }
    }
  ];

  var TROPHIES = [
    // Sunlit Zone (0 - 200m)
    { id: "reef_fish", zone: "Sunlit Zone", name: "Reef Fish School", depth: 70, depthLabel: "70 m", color: "#ffce5c", icon: "><>", fact: "Brightly colored reef fish dart in synchronized schools near sunlit waves." },
    { id: "sea_turtle", zone: "Sunlit Zone", name: "Green Sea Turtle", depth: 120, depthLabel: "120 m", color: "#55c97a", icon: "o=o", fact: "Glides effortlessly across open currents and can hold its breath for hours." },
    { id: "manta_ray", zone: "Sunlit Zone", name: "Giant Manta Ray", depth: 170, depthLabel: "170 m", color: "#5a82be", icon: "/V\\", fact: "Graceful ocean glider with a wingspan wider than a small boat." },

    // Twilight Zone (200 - 1,000m)
    { id: "moon_jelly", zone: "Twilight Zone", name: "Moon Jellyfish", depth: 330, depthLabel: "330 m", color: "#dcaaff", icon: "(@)", fact: "Translucent drifter that pulses gently through the dim blue twilight." },
    { id: "reef_shark", zone: "Twilight Zone", name: "Twilight Shark", depth: 470, depthLabel: "470 m", color: "#7aa0c4", icon: ">^>", fact: "Silent cruiser patrolling the border where sunlight begins to fade." },

    // Midnight Zone (1,000 - 4,000m)
    { id: "anglerfish", zone: "Midnight Zone", name: "Deep-Sea Anglerfish", depth: 1300, depthLabel: "1,300 m", color: "#fff3a0", icon: "*<o", fact: "Uses a glowing bioluminescent lure to light up the pitch-black water." },
    { id: "giant_squid", zone: "Midnight Zone", name: "Giant Squid", depth: 1750, depthLabel: "1,750 m", color: "#d65a6e", icon: "=<=", fact: "Legendary deep-ocean cephalopod with dinner-plate sized eyes." },

    // Abyssal Zone (4,000 - 6,000m)
    { id: "gulper_eel", zone: "Abyssal Zone", name: "Gulper Eel", depth: 4400, depthLabel: "4,400 m", color: "#78ffe1", icon: "~<=", fact: "Unmistakable abyssal swimmer with a glowing tail tip and huge jaw." },
    { id: "sea_serpent", zone: "Abyssal Zone", name: "Abyssal Sea Serpent", depth: 5100, depthLabel: "5,100 m", color: "#42b883", icon: "~~~", fact: "Undulating deep-water leviathan spotted only by the bravest divers." },
    { id: "deep_kraken", zone: "Abyssal Zone", name: "Deep Kraken", depth: 5800, depthLabel: "5,800 m", color: "#b668ff", icon: "(W)", fact: "Six-tentacled guardian lurking near the edge of the hadal drop-off." },

    // Hadal Trench (6,000 - 10,935m)
    { id: "trench_leviathan", zone: "Hadal Trench", name: "Trench Kraken", depth: 8200, depthLabel: "8,200 m", color: "#ff5c8a", icon: "{M}", fact: "Colossal trench dweller thriving under crushing hadal pressure." },
    { id: "challenger_floor", zone: "Hadal Trench", name: "Challenger Deep Floor", depth: 10935, depthLabel: "10,935 m", color: "#9eb4c8", icon: "=== ", fact: "The deepest known point on Earth's seabed, where the drill engages." },

    // Earth Crust & Gems (10,935 - 16,000m)
    { id: "emerald_vein", zone: "Earth Crust & Gems", name: "Emerald Crystal Vein", depth: 11200, depthLabel: "11,200 m", color: "#34f59a", icon: "<*>", fact: "Shimmering green crystal embedded inside dark oceanic basalt." },
    { id: "sapphire_geode", zone: "Earth Crust & Gems", name: "Sapphire Geode", depth: 12500, depthLabel: "12,500 m", color: "#4fd8ff", icon: "<*>", fact: "Brilliant blue gem cavity carved deep beneath the ocean crust." },
    { id: "amethyst_cluster", zone: "Earth Crust & Gems", name: "Amethyst Cluster", depth: 13800, depthLabel: "13,800 m", color: "#c97bff", icon: "<*>", fact: "Violet quartz formations glowing in the submarine's drill lamp." },
    { id: "ruby_heart", zone: "Earth Crust & Gems", name: "Ruby Heart Stone", depth: 15000, depthLabel: "15,000 m", color: "#ff4f7b", icon: "<*>", fact: "Rare crimson crystal forged right above the boundary of the mantle." },

    // Mantle & Lava (16,000 - 36,000m)
    { id: "upper_magma", zone: "Mantle & Lava", name: "Upper Mantle Magma", depth: 16500, depthLabel: "16,500 m", color: "#ff7a2a", icon: "^^^", fact: "Superheated molten rock glowing bright orange around the drill shaft." },
    { id: "lava_river", zone: "Mantle & Lava", name: "Lower Mantle Lava River", depth: 25000, depthLabel: "25,000 m", color: "#ff9a30", icon: "~~~", fact: "Slow-churning currents of incandescent magma deep inside the planet." },

    // Earth's Core (36,000m+)
    { id: "outer_core", zone: "Earth's Core", name: "Molten Iron Outer Core", depth: 36500, depthLabel: "36,500 m", color: "#ffd060", icon: "(O)", fact: "Swirling liquid iron that generates Earth's protective magnetic field." },
    { id: "inner_core", zone: "Earth's Core", name: "Crystalline Inner Core", depth: 52000, depthLabel: "52,000 m", color: "#fff4c0", icon: "(*)", fact: "The blinding golden heart of the planet, hotter than the sun's surface." },

    // Arctic Christmas (Christmas Dive)
    { id: "arctic_penguin", zone: "Arctic Christmas", name: "Festive Penguin", depth: 45, depthLabel: "45 m (Christmas)", color: "#e2303f", icon: "vVv", xmas: true, fact: "Dapper swimmer wearing a cozy red-and-green scarf under the ice." },
    { id: "polar_bear", zone: "Arctic Christmas", name: "Arctic Polar Bear", depth: 90, depthLabel: "90 m (Christmas)", color: "#f4fbff", icon: "O_O", xmas: true, fact: "Powerful icy-water swimmer spotted gliding beneath the North Pole floes." },
    { id: "harp_seal", zone: "Arctic Christmas", name: "Harp Seal", depth: 190, depthLabel: "190 m (Christmas)", color: "#cfd8e3", icon: "o.o", xmas: true, fact: "Playful Arctic seal with a bright red Rudolph nose." },
    { id: "candy_narwhal", zone: "Arctic Christmas", name: "Candy-Cane Narwhal", depth: 260, depthLabel: "260 m (Christmas)", color: "#ff5c8a", icon: "--=>", xmas: true, fact: "Unicorn of the Arctic sea sporting a peppermint-striped tusk." },
    { id: "beluga_whale", zone: "Arctic Christmas", name: "Beluga Whale", depth: 420, depthLabel: "420 m (Christmas)", color: "#eaf6ff", icon: "( )", xmas: true, fact: "Friendly white whale known as the canary of the sea." },
    { id: "festive_jelly", zone: "Arctic Christmas", name: "Ornament Jellyfish", depth: 760, depthLabel: "760 m (Christmas)", color: "#3ee06a", icon: "{*}", xmas: true, fact: "Glowing holiday jellyfish pulsing in festive red, green, and blue." },
    { id: "krampus_encounter", zone: "Arctic Christmas", name: "Krampus of the North", depth: -1, depthLabel: "0 m Christmas", color: "#ff4f7b", icon: "Y_Y", xmas: true, special: true, fact: "Rises from the icy deep if a solo Christmas Dive finishes at 0 m." }
  ];

  var ZONES_ORDER = [
    "Sunlit Zone",
    "Twilight Zone",
    "Midnight Zone",
    "Abyssal Zone",
    "Hadal Trench",
    "Earth Crust & Gems",
    "Mantle & Lava",
    "Earth's Core",
    "Arctic Christmas"
  ];

  function defaultState() {
    return {
      skin: "classic",
      totalDepth: 0,
      bestDepth: 0,
      bestStreak: 0,
      perfect7k: false,
      ultraRareFound: false,
      burrowed: false,
      christmasCompleted: false,
      modesCleared: [],
      discovered: [],
      earned: [],
      earnedInit: false,
      perfect7: false,
      bestBlitz: 0,
      bestSudden: 0,
      bestChristmas: 0,
      bestSummer: 0,
      bestJurassic: 0,
      bestEndless: 0,
      bestCyber: 0,
      bestLanguage: 0,
      cyberPerfect: false,
      bestUltraRareDive: 0,
      ultraRareLife: 0,
      totalDives: 0,
      achievements: 0
    };
  }

  var NUM_FIELDS = ["bestBlitz", "bestSudden", "bestChristmas", "bestSummer", "bestJurassic", "bestEndless", "bestCyber", "bestLanguage", "bestUltraRareDive", "ultraRareLife", "totalDives", "achievements"];

  // Skins unlocked under the original (easier) rules are kept forever once earned.
  function legacyUnlocked(id, st) {
    var mc = st.modesCleared ? st.modesCleared.length : 0;
    if (id === "shark") return st.bestDepth >= 1500 || st.totalDepth >= 1500 || mc >= 2;
    if (id === "ghost") return (st.bestStreak || 0) >= 3 || st.bestDepth >= 2500 || st.totalDepth >= 4000;
    if (id === "magma") return !!st.burrowed || st.bestDepth > 10984 || st.totalDepth >= 10000 || mc >= 4;
    if (id === "golden") return !!st.perfect7k || !!st.ultraRareFound || st.totalDepth >= 25000 || mc >= 6;
    if (id === "candy") return !!st.christmasCompleted;
    return false;
  }
  function addEarned(id) {
    if (!Array.isArray(state.earned)) state.earned = [];
    if (id && state.earned.indexOf(id) === -1) { state.earned.push(id); return true; }
    return false;
  }

  function loadState() {
    var st = defaultState();
    try {
      var raw = root.localStorage && root.localStorage.getItem(KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          if (typeof parsed.skin === "string") st.skin = parsed.skin;
          if (typeof parsed.totalDepth === "number" && isFinite(parsed.totalDepth)) st.totalDepth = Math.max(0, parsed.totalDepth);
          if (typeof parsed.bestDepth === "number" && isFinite(parsed.bestDepth)) st.bestDepth = Math.max(0, parsed.bestDepth);
          if (typeof parsed.bestStreak === "number" && isFinite(parsed.bestStreak)) st.bestStreak = Math.max(0, parsed.bestStreak);
          st.perfect7k = !!parsed.perfect7k;
          st.ultraRareFound = !!parsed.ultraRareFound;
          st.burrowed = !!parsed.burrowed;
          st.christmasCompleted = !!parsed.christmasCompleted;
          if (Array.isArray(parsed.modesCleared)) {
            st.modesCleared = parsed.modesCleared.filter(function (x) { return typeof x === "string"; });
          }
          if (Array.isArray(parsed.discovered)) {
            st.discovered = parsed.discovered.filter(function (x) { return typeof x === "string"; });
          }
          NUM_FIELDS.forEach(function (k) {
            if (typeof parsed[k] === "number" && isFinite(parsed[k])) st[k] = Math.max(0, parsed[k]);
          });
          st.perfect7 = !!parsed.perfect7;
          st.cyberPerfect = !!parsed.cyberPerfect;
          if (Array.isArray(parsed.earned)) st.earned = parsed.earned.filter(function (x) { return typeof x === "string"; });
          st.earnedInit = !!parsed.earnedInit;
          if (!st.earnedInit) {
            // First run of the prestige skin update: grandfather skins earned under the old rules,
            // plus whatever skin the player had equipped.
            ["shark", "ghost", "magma", "golden", "candy"].forEach(function (id) {
              if (legacyUnlocked(id, st) && st.earned.indexOf(id) === -1) st.earned.push(id);
            });
            if (st.skin && st.skin !== "classic" && st.earned.indexOf(st.skin) === -1) st.earned.push(st.skin);
            st.earnedInit = true;
            st._needsSave = true;
          }
        }
      }
    } catch (e) {}
    return st;
  }

  function saveStateSafe() { try { if (root.localStorage) root.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  var state = loadState();
  if (state._needsSave) { delete state._needsSave; saveStateSafe(); }
  var toastQueue = [];
  var toastActive = false;
  var modalOpen = null; // "skins" | "guide" | null

  function saveState() {
    try {
      if (root.localStorage) root.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function addModeCleared(mode) {
    if (!mode || typeof mode !== "string" || mode === "practice") return false;
    if (state.modesCleared.indexOf(mode) === -1) {
      state.modesCleared.push(mode);
      return true;
    }
    return false;
  }

  function unlockZonesUpTo(depthMeters, isChristmas, silent) {
    if (typeof depthMeters !== "number" || !isFinite(depthMeters) || depthMeters < 1) return [];
    var newlyUnlockedZones = [];
    for (var z = 0; z < ZONE_THRESHOLDS.length; z++) {
      var zt = ZONE_THRESHOLDS[z];
      if (!!zt.xmas !== !!isChristmas) continue;
      if (depthMeters < zt.minDepth) continue;
      var addedInZone = [];
      for (var i = 0; i < TROPHIES.length; i++) {
        var tr = TROPHIES[i];
        if (tr.special) continue;
        if (tr.zone !== zt.zone) continue;
        if (state.discovered.indexOf(tr.id) === -1) {
          state.discovered.push(tr.id);
          addedInZone.push(tr);
        }
      }
      if (addedInZone.length) {
        newlyUnlockedZones.push({ zone: zt.zone, items: addedInZone });
      }
    }
    if (newlyUnlockedZones.length) {
      saveState();
      updateHomeBadges();
      if (!silent) {
        try { if (root.FathomSound && root.FathomSound.discover) root.FathomSound.discover(); } catch (e) {}
        newlyUnlockedZones.forEach(function (entry) {
          var first = entry.items[0];
          if (entry.items.length === 1) {
            showToast("Field Guide Discovery!", first.name + " (" + entry.zone + ")", first.color);
          } else {
            showToast("Zone Discovered: " + entry.zone + "!", "Logged " + entry.items.length + " Field Guide entries", first.color);
          }
        });
      }
    }
    return newlyUnlockedZones;
  }

  function reconcileFromStorage() {
    var changed = false;
    try {
      var ls = root.localStorage;
      if (ls) {
        var rawStats = ls.getItem("fathom_stats_v1");
        if (rawStats) {
          var stObj = JSON.parse(rawStats);
          if (stObj && typeof stObj === "object") {
            var bs = Math.max(stObj.bestDailyStreak || 0, stObj.dailyStreak || 0);
            if (bs > state.bestStreak) { state.bestStreak = bs; changed = true; }
            if (typeof stObj.totalMeters === "number" && stObj.totalMeters > state.totalDepth) {
              state.totalDepth = Math.round(stObj.totalMeters);
              changed = true;
            }
            if (stObj.modeBests && typeof stObj.modeBests === "object") {
              Object.keys(stObj.modeBests).forEach(function (mk) {
                var mb = stObj.modeBests[mk];
                if (mb && mb.meters > 0) {
                  if (addModeCleared(mk)) changed = true;
                  if (mb.meters > state.bestDepth) { state.bestDepth = Math.round(mb.meters); changed = true; }
                  if (mk === "christmas" && !state.christmasCompleted) { state.christmasCompleted = true; changed = true; }
                }
              });
            }
          }
        }
        var legacyBest = Number(JSON.parse(ls.getItem("fathom-best") || "0")) * 10;
        if (legacyBest > state.bestDepth) { state.bestDepth = Math.round(legacyBest); changed = true; }
        var xmasBest = Number(JSON.parse(ls.getItem("fathom-best-christmas") || "0")) * 10;
        if (xmasBest > 0 && !state.christmasCompleted) { state.christmasCompleted = true; changed = true; }
      }
    } catch (e) {}
    try {
      var ls2 = root.localStorage;
      if (ls2) {
        var rawStats2 = ls2.getItem("fathom_stats_v1");
        var stObj2 = rawStats2 ? JSON.parse(rawStats2) : null;
        if (stObj2 && typeof stObj2 === "object") {
          if (typeof stObj2.totalDives === "number" && stObj2.totalDives > state.totalDives) { state.totalDives = stObj2.totalDives; changed = true; }
          var mb2 = stObj2.modeBests && typeof stObj2.modeBests === "object" ? stObj2.modeBests : {};
          var seed = function (field, keys) {
            var v = 0;
            keys.forEach(function (k) { if (mb2[k] && typeof mb2[k].meters === "number") v = Math.max(v, mb2[k].meters); });
            if (v > (state[field] || 0)) { state[field] = Math.round(v); changed = true; }
          };
          seed("bestBlitz", ["blitz"]);
          seed("bestChristmas", ["christmas", "christmas_endless"]);
          seed("bestSummer", ["summer", "summer_endless"]);
          seed("bestJurassic", ["jurassic", "jurassic_endless"]);
          seed("bestEndless", ["endless", "christmas_endless", "summer_endless", "jurassic_endless"]);
          seed("bestCyber", ["cyber"]);
          seed("bestLanguage", ["language"]);
          if (Array.isArray(stObj2.rarestAnswers)) {
            var ur = stObj2.rarestAnswers.filter(function (e) { return e && typeof e.pop === "number" && e.pop <= 3; }).length;
            if (ur > (state.ultraRareLife || 0)) { state.ultraRareLife = ur; changed = true; }
          }
        }
        var rawAch = ls2.getItem("fathom_achievements_v1");
        var achObj = rawAch ? JSON.parse(rawAch) : null;
        if (achObj && achObj.unlocked && typeof achObj.unlocked === "object") {
          var ac = Object.keys(achObj.unlocked).filter(function (k) { return !!achObj.unlocked[k]; }).length;
          if (ac !== state.achievements) { state.achievements = ac; changed = true; }
        }
      }
    } catch (e) {}
    if (state.bestDepth > 10984 && !state.burrowed) { state.burrowed = true; changed = true; }
    if (!state.earnedInit) {
      ["shark", "ghost", "magma", "golden", "candy"].forEach(function (id) {
        if (legacyUnlocked(id, state)) addEarned(id);
      });
      if (state.skin && state.skin !== "classic") addEarned(state.skin);
      state.earnedInit = true;
      changed = true;
    }
    if (changed) saveState();
    rememberEarned();
    if (state.bestDepth >= 1) unlockZonesUpTo(state.bestDepth, false, true);
    if (state.christmasCompleted) unlockZonesUpTo(100, true, true);
    updateHomeBadges();
  }

  function reloadFromStorage() {
    state = loadState();
    reconcileFromStorage();
    if (modalOpen) renderModalBody();
  }

  function skinUnlockedIn(sk, st) {
    if (!sk) return false;
    if (sk.check(st)) return true;
    return Array.isArray(st.earned) && st.earned.indexOf(sk.id) !== -1;
  }

  function isSkinUnlocked(skinId) {
    var sk = SKINS.find(function (s) { return s.id === skinId; });
    return skinUnlockedIn(sk, state);
  }

  function rememberEarned() {
    var changed = false;
    SKINS.forEach(function (s) { if (s.check(state) && addEarned(s.id)) changed = true; });
    if (changed) saveState();
  }

  function getSelectedSkin() {
    if (!isSkinUnlocked(state.skin)) return "classic";
    return state.skin;
  }

  function setSelectedSkin(skinId) {
    if (!isSkinUnlocked(skinId)) return false;
    state.skin = skinId;
    saveState();
    updateHomeBadges();
    return true;
  }

  function unlockedSkinCount() {
    return SKINS.filter(function (s) { return skinUnlockedIn(s, state); }).length;
  }

  function getUnlockedSet() {
    var set = {};
    SKINS.forEach(function (s) { if (skinUnlockedIn(s, state)) set[s.id] = true; });
    return set;
  }

  function showToast(title, sub, accent) {
    if (!root.document || !root.document.body) return;
    toastQueue.push({ title: title, sub: sub, accent: accent || "#4fd8ff" });
    if (!toastActive) drainToast();
  }

  function drainToast() {
    if (!toastQueue.length) { toastActive = false; return; }
    toastActive = true;
    var item = toastQueue.shift();
    var el = root.document.getElementById("fathomToast");
    if (!el) {
      el = root.document.createElement("div");
      el.id = "fathomToast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      root.document.body.appendChild(el);
    }
    el.style.borderColor = item.accent;
    el.innerHTML = '<div class="ft-title" style="color:' + item.accent + '">' + esc(item.title) + '</div><div class="ft-sub">' + esc(item.sub) + '</div>';
    el.classList.add("show");
    setTimeout(function () {
      el.classList.remove("show");
      setTimeout(drainToast, 300);
    }, 2600);
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function discoverTrophy(id, silent) {
    if (state.discovered.indexOf(id) !== -1) return false;
    var tr = TROPHIES.find(function (t) { return t.id === id; });
    if (!tr) return false;
    state.discovered.push(id);
    saveState();
    updateHomeBadges();
    if (!silent) {
      try { if (root.FathomSound && root.FathomSound.discover) root.FathomSound.discover(); } catch (e) {}
      showToast("Field Guide Discovery!", tr.name + " (" + tr.zone + ")", tr.color);
    }
    return true;
  }

  function checkDepth(depthMeters, isChristmas) {
    if (typeof depthMeters !== "number" || !isFinite(depthMeters) || depthMeters < 1) return;
    var beforeSkins = getUnlockedSet();
    var changed = false;
    if (depthMeters > state.bestDepth) {
      state.bestDepth = Math.round(depthMeters);
      changed = true;
    }
    if (depthMeters > 10984 && !state.burrowed) {
      state.burrowed = true;
      changed = true;
    }
    if (changed) saveState();
    unlockZonesUpTo(depthMeters, !!isChristmas, false);
    announceNewSkins(beforeSkins);
  }

  function announceNewSkins(beforeSkins) {
    var after = getUnlockedSet();
    SKINS.forEach(function (s) {
      if (after[s.id] && !beforeSkins[s.id]) {
        showToast("New Sub Skin Unlocked!", s.name + " is ready in Sub Skins", s.hi || "#ffd36b");
      }
    });
    updateHomeBadges();
  }

  function recordDiveComplete(info) {
    if (!info || info.mode === "practice") return;
    var beforeSkins = getUnlockedSet();
    var depth = Math.max(0, Math.round(info.depth || 0));
    state.totalDepth += depth;
    if (depth > state.bestDepth) state.bestDepth = depth;
    if (depth > 10984) state.burrowed = true;
    if (typeof info.bestAnswerPop === "number" && info.bestAnswerPop <= 10) state.ultraRareFound = true;
    if (info.isChristmas && depth > 0) state.christmasCompleted = true;
    if (depth > 0 && info.mode) addModeCleared(info.mode);
    if (typeof info.dailyStreak === "number" && info.dailyStreak > state.bestStreak) {
      state.bestStreak = info.dailyStreak;
    }
    if (info.perfect7k || (info.roundsTotal === 7 && info.roundsCorrect === 7 && depth >= 5500)) {
      state.perfect7k = true;
    }
    var mode = typeof info.mode === "string" ? info.mode : "";
    var rt = Number(info.roundsTotal) || 0, rc = Number(info.roundsCorrect) || 0;
    var perfect7 = rt === 7 && rc === 7;
    state.totalDives = (state.totalDives || 0) + 1;
    if (perfect7) state.perfect7 = true;
    if (mode === "blitz" && depth > state.bestBlitz) state.bestBlitz = depth;
    if (mode === "sudden") {
      var sudden = Math.max(rc, Number(info.bestStreak) || 0);
      if (sudden > state.bestSudden) state.bestSudden = sudden;
    }
    var isEndlessMode = mode === "endless" || mode === "christmas_endless" || mode === "summer_endless" || mode === "jurassic_endless";
    if (isEndlessMode && depth > state.bestEndless) state.bestEndless = depth;
    if ((mode === "christmas" || mode === "christmas_endless" || info.isChristmas) && depth > state.bestChristmas) state.bestChristmas = depth;
    if ((mode === "summer" || mode === "summer_endless") && depth > state.bestSummer) state.bestSummer = depth;
    if ((mode === "jurassic" || mode === "jurassic_endless") && depth > state.bestJurassic) state.bestJurassic = depth;
    if (mode === "cyber") {
      if (depth > state.bestCyber) state.bestCyber = depth;
      if (perfect7) state.cyberPerfect = true;
    }
    if ((mode === "language" || info.isLanguage) && depth > state.bestLanguage) state.bestLanguage = depth;
    if (Array.isArray(info.results)) {
      var urDive = info.results.filter(function (r) {
        return r && r.pts > 0 && typeof r.pop === "number" && isFinite(r.pop) && r.pop <= 3;
      }).length;
      if (urDive > state.bestUltraRareDive) state.bestUltraRareDive = urDive;
      state.ultraRareLife = (state.ultraRareLife || 0) + urDive;
    } else if (typeof info.bestAnswerPop === "number" && info.bestAnswerPop <= 3) {
      state.ultraRareLife = (state.ultraRareLife || 0) + 1;
      if (state.bestUltraRareDive < 1) state.bestUltraRareDive = 1;
    }
    saveState();
    reconcileFromStorage();
    rememberEarned();

    if (info.isChristmas && info.krampus) {
      discoverTrophy("krampus_encounter", false);
    }
    if (depth >= 1) checkDepth(depth, !!info.isChristmas);
    announceNewSkins(beforeSkins);
  }

  // ---------- Pixel-art Submarine Skin Renderer ----------
  function drawSubSkin(lx, x0, y0, skinId, isDrilling, subDepth, t, ts, reduce) {
    var sk = skinId || getSelectedSkin();
    var lampTop = y0 + 12;
    if (isDrilling) {
      for (var i = 0; i < 16; i++) {
        var w = 2 + Math.floor(i * 0.45);
        lx.fillStyle = sk === "magma"
          ? "rgba(255,130,50," + (0.3 - i * 0.016).toFixed(3) + ")"
          : "rgba(255,214,120," + (0.26 - i * 0.014).toFixed(3) + ")";
        lx.fillRect(x0 + 9 - w, lampTop + i, w * 2, 1);
      }
    }
    if (subDepth > 150) {
      var beamCol = sk === "ghost" ? "160,255,255" : sk === "magma" ? "255,150,70" : "255,240,170";
      lx.fillStyle = "rgba(" + beamCol + "," + Math.min(0.16, (subDepth - 150) / 2000) + ")";
      for (var j = 0; j < 40; j++) lx.fillRect(x0 + 19 + j, y0 + 2 - ((j * 0.3) | 0), 1, 2 + ((j * 0.6) | 0));
    }

    if (sk === "ghost") {
      // Translucent spectral cyan-white glow + wisps
      var pulse = reduce ? 0.72 : (0.62 + 0.16 * Math.sin(t * 4));
      lx.fillStyle = "rgba(120,245,255," + (pulse * 0.25).toFixed(2) + ")";
      lx.fillRect(x0 - 2, y0 - 2, 22, 10);
      lx.fillStyle = "rgba(160,250,255," + pulse.toFixed(2) + ")";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillStyle = "rgba(235,255,255," + Math.min(0.95, pulse + 0.2).toFixed(2) + ")";
      lx.fillRect(x0 + 7, y0 - 3, 5, 3);
      lx.fillRect(x0 + 3, y0 + 1, 12, 1);
      lx.fillRect(x0 + 10, y0 - 6, 1, 3);
      lx.fillRect(x0 + 10, y0 - 6, 3, 1);
      // Glowing cyan eyes/portholes
      lx.fillStyle = "#ffffff";
      lx.fillRect(x0 + 12, y0 + 2, 2, 2);
      lx.fillRect(x0 + 8, y0 + 2, 2, 2);
      // Floating spectral wisps behind tail
      var wOff = reduce ? 0 : Math.round(Math.sin(t * 5));
      lx.fillStyle = "rgba(170,255,255,0.55)";
      lx.fillRect(x0 - 4, y0 + 1 + wOff, 2, 2);
      lx.fillRect(x0 - 7, y0 + 3 - wOff, 2, 1);
      lx.fillRect(x0 - 5, y0 + 4, 1, 1);
    } else if (sk === "shark") {
      // Grey shark-fin hull with dorsal fin and white teeth stripe
      lx.fillStyle = "#1a1a2e";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      // Shark dorsal fin
      lx.fillRect(x0 + 6, y0 - 5, 6, 5);
      lx.fillStyle = "#6d8398";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillRect(x0 + 7, y0 - 4, 4, 4);
      lx.fillRect(x0 + 8, y0 - 5, 2, 1);
      // Light belly + top highlight
      lx.fillStyle = "#c8d8e6";
      lx.fillRect(x0 + 3, y0 + 4, 12, 2);
      lx.fillStyle = "#9eb4c8";
      lx.fillRect(x0 + 3, y0 + 1, 11, 1);
      // Teeth stripe on nose
      lx.fillStyle = "#ffffff";
      lx.fillRect(x0 + 13, y0 + 4, 1, 1);
      lx.fillRect(x0 + 15, y0 + 4, 1, 1);
      lx.fillRect(x0 + 17, y0 + 4, 1, 1);
      // Fierce eye + porthole
      lx.fillStyle = "#ff5c8a";
      lx.fillRect(x0 + 13, y0 + 2, 2, 1);
      lx.fillStyle = "#48e6ff";
      lx.fillRect(x0 + 8, y0 + 2, 2, 2);
      // Tail fin
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#526577" : "#8aa0b5";
      lx.fillRect(x0 - 3, y0, 2, 6);
    } else if (sk === "magma") {
      // Obsidian hull with glowing orange vents & fiery drill nose
      lx.fillStyle = "#120d12";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 6, y0 - 4, 7, 4);
      lx.fillStyle = "#2b222a";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillStyle = "#523a44";
      lx.fillRect(x0 + 7, y0 - 3, 5, 3);
      lx.fillRect(x0 + 3, y0 + 1, 12, 1);
      // Glowing lava cracks & nose drill
      var glow = reduce ? "#ff7a1a" : (((ts / 140 | 0) % 2) ? "#ff7a1a" : "#ffbe3b");
      lx.fillStyle = glow;
      lx.fillRect(x0 + 18, y0 + 2, 2, 2);
      lx.fillRect(x0 + 20, y0 + 2, 1, 1);
      lx.fillRect(x0 + 4, y0 + 3, 2, 1);
      lx.fillRect(x0 + 12, y0 + 2, 2, 2);
      lx.fillRect(x0 + 8, y0 + 2, 2, 2);
      // Periscope
      lx.fillStyle = "#120d12";
      lx.fillRect(x0 + 10, y0 - 6, 1, 3);
      lx.fillRect(x0 + 10, y0 - 6, 3, 1);
      // Lava sparks behind propeller
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#ff5a1a" : "#ffbe3b";
      lx.fillRect(x0 - 3, y0 + 1, 2, 4);
      if (!reduce && ((ts / 120 | 0) % 2 === 0)) {
        lx.fillStyle = "#ffd36b";
        lx.fillRect(x0 - 5, y0 + 2, 1, 1);
      }
    } else if (sk === "golden") {
      // Gleaming gold hull with animated sparkles
      lx.fillStyle = "#3a2806";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 6, y0 - 4, 7, 4);
      lx.fillStyle = "#e8b923";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillStyle = "#fff2a6";
      lx.fillRect(x0 + 7, y0 - 3, 5, 3);
      lx.fillRect(x0 + 3, y0 + 1, 12, 1);
      lx.fillStyle = "#3a2806";
      lx.fillRect(x0 + 10, y0 - 6, 1, 3);
      lx.fillRect(x0 + 10, y0 - 6, 3, 1);
      lx.fillStyle = "#ffffff";
      lx.fillRect(x0 + 12, y0 + 2, 2, 2);
      lx.fillRect(x0 + 8, y0 + 2, 2, 2);
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#c99614" : "#fff2a6";
      lx.fillRect(x0 - 3, y0 + 1, 2, 4);
      // Shimmering sparkles around hull
      if (!reduce) {
        var sp = (ts / 180 | 0) % 3;
        lx.fillStyle = "#ffffff";
        if (sp === 0) { lx.fillRect(x0 + 16, y0 - 2, 1, 1); lx.fillRect(x0 - 2, y0 + 6, 1, 1); }
        else if (sp === 1) { lx.fillRect(x0 + 4, y0 - 3, 1, 1); lx.fillRect(x0 + 19, y0 + 5, 1, 1); }
        else { lx.fillRect(x0 + 11, y0 + 7, 1, 1); lx.fillRect(x0 + 1, y0 - 1, 1, 1); }
      }
    } else if (sk === "candy") {
      // Peppermint red-and-white striped hull
      lx.fillStyle = "#2b0c12";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 6, y0 - 4, 7, 4);
      lx.fillStyle = "#e0303f";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      // White peppermint stripes
      lx.fillStyle = "#ffffff";
      for (var st = 2; st <= 14; st += 4) {
        lx.fillRect(x0 + st, y0, 2, 6);
      }
      lx.fillRect(x0 + 7, y0 - 3, 5, 3);
      lx.fillStyle = "#e0303f";
      lx.fillRect(x0 + 9, y0 - 3, 2, 3);
      lx.fillStyle = "#2b0c12";
      lx.fillRect(x0 + 10, y0 - 6, 1, 3);
      lx.fillRect(x0 + 10, y0 - 6, 3, 1);
      // Mint green portholes
      lx.fillStyle = "#3ee06a";
      lx.fillRect(x0 + 12, y0 + 2, 2, 2);
      lx.fillRect(x0 + 8, y0 + 2, 2, 2);
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#e0303f" : "#ffffff";
      lx.fillRect(x0 - 3, y0 + 1, 2, 4);
    } else if (sk === "sleigh") {
      // Crimson and gold holiday steel with candy-cane trim and sleigh runners
      lx.fillStyle = "#3a0710";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 6, y0 - 4, 7, 4);
      lx.fillStyle = "#b3122b";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      // Gold trim band and nose
      lx.fillStyle = "#ffd36b";
      lx.fillRect(x0 + 2, y0 + 4, 14, 1);
      lx.fillRect(x0 + 17, y0 + 1, 1, 4);
      lx.fillStyle = "#e8a92a";
      lx.fillRect(x0 + 7, y0 - 3, 5, 1);
      // Candy-cane striped tower
      lx.fillStyle = "#ffffff";
      lx.fillRect(x0 + 7, y0 - 2, 5, 2);
      lx.fillStyle = "#e0303f";
      lx.fillRect(x0 + 8, y0 - 2, 1, 2);
      lx.fillRect(x0 + 10, y0 - 2, 1, 2);
      lx.fillStyle = "#3a0710";
      lx.fillRect(x0 + 10, y0 - 6, 1, 3);
      lx.fillRect(x0 + 10, y0 - 6, 3, 1);
      // Warm portholes
      lx.fillStyle = "#fff4c2";
      lx.fillRect(x0 + 12, y0 + 2, 2, 2);
      lx.fillRect(x0 + 8, y0 + 2, 2, 2);
      // Golden sleigh runners
      lx.fillStyle = "#ffd36b";
      lx.fillRect(x0 + 1, y0 + 7, 16, 1);
      lx.fillRect(x0 + 17, y0 + 6, 1, 1);
      lx.fillRect(x0 + 18, y0 + 5, 1, 1);
      lx.fillRect(x0 + 3, y0 + 6, 1, 1);
      lx.fillRect(x0 + 13, y0 + 6, 1, 1);
      // Snowy propeller
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#ffffff" : "#ffd36b";
      lx.fillRect(x0 - 3, y0 + 1, 2, 4);
    } else if (sk === "reefshark") {
      // Ocean-blue shark-nose hull with white belly and tall dorsal fin
      lx.fillStyle = "#071a3a";
      lx.fillRect(x0 - 1, y0, 21, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 19, y0 + 2, 2, 3);
      // Tall swept dorsal fin
      lx.fillRect(x0 + 5, y0 - 6, 5, 6);
      lx.fillStyle = "#1f6fd1";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillRect(x0 + 18, y0 + 2, 2, 2);
      lx.fillRect(x0 + 6, y0 - 5, 3, 5);
      lx.fillRect(x0 + 7, y0 - 6, 1, 1);
      lx.fillStyle = "#4f9bf0";
      lx.fillRect(x0 + 3, y0 + 1, 11, 1);
      // White belly
      lx.fillStyle = "#f4fbff";
      lx.fillRect(x0 + 2, y0 + 4, 15, 2);
      lx.fillRect(x0 + 18, y0 + 4, 1, 1);
      // Gill slits and grin
      lx.fillStyle = "#0d3d80";
      lx.fillRect(x0 + 12, y0 + 2, 1, 2);
      lx.fillRect(x0 + 14, y0 + 2, 1, 2);
      lx.fillRect(x0 + 16, y0 + 3, 3, 1);
      // Eye
      lx.fillStyle = "#0a0a14";
      lx.fillRect(x0 + 16, y0 + 1, 1, 1);
      // Cyan porthole
      lx.fillStyle = "#7fe3ff";
      lx.fillRect(x0 + 7, y0 + 2, 2, 2);
      // Tail fin (top and bottom lobes)
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#1557a8" : "#4f9bf0";
      lx.fillRect(x0 - 3, y0 - 1, 2, 3);
      lx.fillRect(x0 - 3, y0 + 4, 2, 3);
    } else if (sk === "ambermeg") {
      // Obsidian hull with glowing amber bone plates and fossil teeth
      lx.fillStyle = "#0a070c";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 6, y0 - 4, 7, 4);
      lx.fillStyle = "#1c1620";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillStyle = "#3a2a3a";
      lx.fillRect(x0 + 7, y0 - 3, 5, 3);
      // Amber bone plates
      var amb = reduce ? "#ffb02e" : (((ts / 200 | 0) % 2) ? "#ffb02e" : "#ffd98a");
      lx.fillStyle = amb;
      lx.fillRect(x0 + 3, y0 + 1, 2, 1);
      lx.fillRect(x0 + 6, y0, 2, 1);
      lx.fillRect(x0 + 10, y0 + 1, 2, 1);
      lx.fillRect(x0 + 2, y0 + 4, 3, 1);
      lx.fillRect(x0 + 7, y0 + 5, 3, 1);
      lx.fillRect(x0 + 12, y0 + 4, 2, 1);
      // Fossil teeth on the jaw
      lx.fillStyle = "#fff1cf";
      lx.fillRect(x0 + 15, y0 + 4, 1, 1);
      lx.fillRect(x0 + 17, y0 + 4, 1, 1);
      lx.fillRect(x0 + 16, y0 + 5, 1, 1);
      // Amber eye
      lx.fillStyle = "#ffcf5a";
      lx.fillRect(x0 + 14, y0 + 2, 2, 1);
      lx.fillStyle = "#0a070c";
      lx.fillRect(x0 + 10, y0 - 6, 1, 3);
      lx.fillRect(x0 + 10, y0 - 6, 3, 1);
      // Bone tail
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#8a5a1a" : "#ffb02e";
      lx.fillRect(x0 - 3, y0, 2, 6);
    } else if (sk === "mariana") {
      // Burnished gold bathyscaphe with cyan spotlight
      lx.fillStyle = "#3d2a04";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 5, y0 - 4, 8, 4);
      lx.fillStyle = "#d4a017";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillStyle = "#fff1a8";
      lx.fillRect(x0 + 6, y0 - 3, 6, 3);
      lx.fillRect(x0 + 3, y0 + 1, 12, 1);
      lx.fillStyle = "#a87a0c";
      lx.fillRect(x0 + 2, y0 + 4, 14, 1);
      // Rivets
      lx.fillStyle = "#6b4c06";
      lx.fillRect(x0 + 3, y0 + 3, 1, 1);
      lx.fillRect(x0 + 15, y0 + 3, 1, 1);
      // Cyan portholes and spotlight lamp on the nose
      lx.fillStyle = "#3ff0ff";
      lx.fillRect(x0 + 11, y0 + 2, 2, 2);
      lx.fillRect(x0 + 7, y0 + 2, 2, 2);
      lx.fillStyle = "#d8ffff";
      lx.fillRect(x0 + 18, y0 + 2, 1, 2);
      lx.fillStyle = "rgba(63,240,255,0.35)";
      for (var mb = 0; mb < 6; mb++) lx.fillRect(x0 + 19 + mb, y0 + 2 - ((mb * 0.3) | 0), 1, 2 + ((mb * 0.6) | 0));
      lx.fillStyle = "#3d2a04";
      lx.fillRect(x0 + 9, y0 - 6, 1, 3);
      lx.fillRect(x0 + 9, y0 - 6, 3, 1);
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#a87a0c" : "#fff1a8";
      lx.fillRect(x0 - 3, y0 + 1, 2, 4);
    } else if (sk === "magmacore") {
      // Molten black hull with lava-orange core glow
      lx.fillStyle = "#050304";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 6, y0 - 4, 7, 4);
      lx.fillStyle = "#171013";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillStyle = "#3a1a12";
      lx.fillRect(x0 + 7, y0 - 3, 5, 3);
      lx.fillRect(x0 + 2, y0, 14, 1);
      // Glowing molten core band
      var lava = reduce ? "#ff7a1a" : (((ts / 130 | 0) % 3) === 0 ? "#ffd23b" : "#ff7a1a");
      lx.fillStyle = lava;
      lx.fillRect(x0 + 2, y0 + 3, 14, 1);
      lx.fillRect(x0 + 5, y0 + 2, 1, 3);
      lx.fillRect(x0 + 11, y0 + 2, 1, 3);
      lx.fillStyle = "#ff3b0a";
      lx.fillRect(x0 + 17, y0 + 1, 1, 4);
      // Molten portholes
      lx.fillStyle = "#ffd23b";
      lx.fillRect(x0 + 8, y0 + 2, 1, 1);
      lx.fillRect(x0 + 13, y0 + 2, 1, 1);
      lx.fillStyle = "#050304";
      lx.fillRect(x0 + 10, y0 - 6, 1, 3);
      lx.fillRect(x0 + 10, y0 - 6, 3, 1);
      lx.fillStyle = lava;
      lx.fillRect(x0 + 12, y0 - 6, 1, 1);
      // Ember trail
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#ff3b0a" : "#ffd23b";
      lx.fillRect(x0 - 3, y0 + 1, 2, 4);
      if (!reduce && ((ts / 110 | 0) % 2 === 0)) { lx.fillStyle = "#ff9a3b"; lx.fillRect(x0 - 5, y0 + 3, 1, 1); lx.fillRect(x0 - 6, y0 + 1, 1, 1); }
    } else if (sk === "biolume") {
      // Translucent neon cyan and violet spectral hull
      var bp = reduce ? 0.75 : (0.62 + 0.18 * Math.sin(t * 3.5));
      lx.fillStyle = "rgba(170,110,255," + (bp * 0.3).toFixed(2) + ")";
      lx.fillRect(x0 - 2, y0 - 2, 22, 11);
      lx.fillStyle = "rgba(58,216,255," + bp.toFixed(2) + ")";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillStyle = "rgba(201,163,255," + Math.min(0.95, bp + 0.15).toFixed(2) + ")";
      lx.fillRect(x0 + 6, y0 - 4, 7, 4);
      lx.fillRect(x0 + 3, y0 + 1, 12, 1);
      // Bioluminescent spots
      lx.fillStyle = "#ffffff";
      lx.fillRect(x0 + 12, y0 + 2, 2, 2);
      lx.fillRect(x0 + 8, y0 + 2, 2, 2);
      lx.fillStyle = "#e0c8ff";
      lx.fillRect(x0 + 4, y0 + 3, 1, 1);
      lx.fillRect(x0 + 16, y0 + 3, 1, 1);
      lx.fillRect(x0 + 6, y0 + 4, 1, 1);
      lx.fillStyle = "rgba(201,163,255,0.9)";
      lx.fillRect(x0 + 10, y0 - 6, 1, 2);
      lx.fillStyle = "#ffffff";
      lx.fillRect(x0 + 10, y0 - 7, 1, 1);
      // Violet wisps
      var bw = reduce ? 0 : Math.round(Math.sin(t * 4));
      lx.fillStyle = "rgba(190,140,255,0.6)";
      lx.fillRect(x0 - 4, y0 + 2 + bw, 2, 2);
      lx.fillRect(x0 - 7, y0 + 1 - bw, 1, 2);
      lx.fillStyle = "rgba(120,240,255,0.6)";
      lx.fillRect(x0 - 6, y0 + 4, 2, 1);
    } else if (sk === "cyber") {
      // Jet black hull with neon-green circuit traces
      lx.fillStyle = "#020403";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 6, y0 - 4, 7, 4);
      lx.fillStyle = "#0b0f0c";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillStyle = "#14261a";
      lx.fillRect(x0 + 7, y0 - 3, 5, 3);
      // Circuit traces
      var cg = reduce ? "#39ff7a" : (((ts / 160 | 0) % 2) ? "#39ff7a" : "#b8ffd0");
      lx.fillStyle = "#1fbf5a";
      lx.fillRect(x0 + 2, y0 + 4, 14, 1);
      lx.fillRect(x0 + 3, y0 + 1, 1, 3);
      lx.fillRect(x0 + 5, y0, 6, 1);
      lx.fillRect(x0 + 15, y0 + 1, 1, 3);
      lx.fillStyle = cg;
      lx.fillRect(x0 + 3, y0 + 1, 1, 1);
      lx.fillRect(x0 + 10, y0, 1, 1);
      lx.fillRect(x0 + 15, y0 + 4, 1, 1);
      // Green square portholes
      lx.fillStyle = cg;
      lx.fillRect(x0 + 12, y0 + 2, 2, 2);
      lx.fillRect(x0 + 8, y0 + 2, 2, 2);
      // Antenna with blinking tip
      lx.fillStyle = "#1fbf5a";
      lx.fillRect(x0 + 10, y0 - 7, 1, 4);
      lx.fillStyle = cg;
      lx.fillRect(x0 + 10, y0 - 8, 1, 1);
      // Data trail
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#1fbf5a" : "#39ff7a";
      lx.fillRect(x0 - 3, y0 + 2, 2, 2);
      if (!reduce) { lx.fillStyle = "#b8ffd0"; lx.fillRect(x0 - 5 - ((ts / 150 | 0) % 2), y0 + ((ts / 150 | 0) % 2 ? 1 : 4), 1, 1); }
    } else if (sk === "nautilus") {
      // Riveted antique brass and copper hull with emerald portholes
      lx.fillStyle = "#2e1c0a";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 6, y0 - 5, 7, 5);
      lx.fillStyle = "#b0793a";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillStyle = "#e3a35a";
      lx.fillRect(x0 + 3, y0 + 1, 12, 1);
      lx.fillRect(x0 + 7, y0 - 4, 5, 3);
      // Copper bands
      lx.fillStyle = "#c8642e";
      lx.fillRect(x0 + 4, y0, 1, 6);
      lx.fillRect(x0 + 14, y0, 1, 6);
      // Rivets
      lx.fillStyle = "#f2cf8a";
      lx.fillRect(x0 + 2, y0 + 1, 1, 1);
      lx.fillRect(x0 + 2, y0 + 4, 1, 1);
      lx.fillRect(x0 + 16, y0 + 1, 1, 1);
      lx.fillRect(x0 + 16, y0 + 4, 1, 1);
      // Emerald portholes
      lx.fillStyle = "#2fe08a";
      lx.fillRect(x0 + 11, y0 + 2, 2, 2);
      lx.fillRect(x0 + 6, y0 + 2, 2, 2);
      // Brass periscope
      lx.fillStyle = "#e3a35a";
      lx.fillRect(x0 + 10, y0 - 7, 1, 3);
      lx.fillRect(x0 + 10, y0 - 7, 3, 1);
      // Propeller
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#7a4f20" : "#e3a35a";
      lx.fillRect(x0 - 3, y0 + 1, 2, 4);
    } else if (sk === "polyglot") {
      // Royal sapphire hull with white compass tower
      lx.fillStyle = "#08143d";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 5, y0 - 5, 8, 5);
      lx.fillStyle = "#1d3fa8";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillStyle = "#4f74e0";
      lx.fillRect(x0 + 3, y0 + 1, 12, 1);
      // White stripe and compass tower
      lx.fillStyle = "#ffffff";
      lx.fillRect(x0 + 2, y0 + 4, 14, 1);
      lx.fillRect(x0 + 6, y0 - 4, 6, 4);
      // Compass rose
      lx.fillStyle = "#d8263c";
      lx.fillRect(x0 + 8, y0 - 4, 2, 1);
      lx.fillStyle = "#1d3fa8";
      lx.fillRect(x0 + 8, y0 - 2, 2, 1);
      lx.fillRect(x0 + 7, y0 - 3, 1, 1);
      lx.fillRect(x0 + 10, y0 - 3, 1, 1);
      lx.fillStyle = "#ffd36b";
      lx.fillRect(x0 + 8, y0 - 3, 2, 1);
      // Gold portholes
      lx.fillStyle = "#ffd36b";
      lx.fillRect(x0 + 12, y0 + 2, 2, 2);
      lx.fillRect(x0 + 5, y0 + 2, 2, 2);
      lx.fillStyle = "#08143d";
      lx.fillRect(x0 + 9, y0 - 6, 1, 2);
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#122a78" : "#ffffff";
      lx.fillRect(x0 - 3, y0 + 1, 2, 4);
    } else if (sk === "crown") {
      // Pitch-black void steel with shimmering magenta and gold crown
      lx.fillStyle = "#000000";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 6, y0 - 4, 7, 4);
      lx.fillStyle = "#07070c";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillStyle = "#1a1426";
      lx.fillRect(x0 + 7, y0 - 3, 5, 3);
      lx.fillRect(x0 + 3, y0 + 1, 12, 1);
      // Magenta edge glow
      var mg = reduce ? "#ff4fd8" : (((ts / 170 | 0) % 2) ? "#ff4fd8" : "#ff9bec");
      lx.fillStyle = mg;
      lx.fillRect(x0 + 2, y0 + 5, 14, 1);
      lx.fillRect(x0 + 18, y0 + 1, 1, 4);
      // Gold and magenta crown above the tower
      lx.fillStyle = "#ffd36b";
      lx.fillRect(x0 + 5, y0 - 5, 9, 1);
      lx.fillRect(x0 + 5, y0 - 7, 1, 2);
      lx.fillRect(x0 + 9, y0 - 8, 1, 3);
      lx.fillRect(x0 + 13, y0 - 7, 1, 2);
      lx.fillStyle = mg;
      lx.fillRect(x0 + 7, y0 - 5, 1, 1);
      lx.fillRect(x0 + 11, y0 - 5, 1, 1);
      lx.fillStyle = "#ffffff";
      lx.fillRect(x0 + 9, y0 - 8, 1, 1);
      // Glowing portholes
      lx.fillStyle = mg;
      lx.fillRect(x0 + 12, y0 + 2, 2, 2);
      lx.fillRect(x0 + 8, y0 + 2, 2, 2);
      // Void trail with sparkles
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#3a1a3a" : "#ff4fd8";
      lx.fillRect(x0 - 3, y0 + 1, 2, 4);
      if (!reduce) {
        var cs = (ts / 200 | 0) % 3;
        lx.fillStyle = "#ffd36b";
        lx.fillRect(x0 - 5 - cs, y0 + 1 + cs * 2, 1, 1);
        lx.fillStyle = "#ff9bec";
        lx.fillRect(x0 + 3 + cs * 5, y0 - 2, 1, 1);
      }
    } else {
      // Classic Yellow
      lx.fillStyle = "#1a1a2e";
      lx.fillRect(x0 - 1, y0, 20, 6);
      lx.fillRect(x0 + 1, y0 - 1, 16, 8);
      lx.fillRect(x0 + 6, y0 - 4, 7, 4);
      lx.fillStyle = "#f2b33d";
      lx.fillRect(x0, y0 + 1, 18, 4);
      lx.fillRect(x0 + 2, y0, 14, 6);
      lx.fillStyle = "#ffd36b";
      lx.fillRect(x0 + 7, y0 - 3, 5, 3);
      lx.fillRect(x0 + 3, y0 + 1, 12, 1);
      lx.fillStyle = "#1a1a2e";
      lx.fillRect(x0 + 10, y0 - 6, 1, 3);
      lx.fillRect(x0 + 10, y0 - 6, 3, 1);
      lx.fillStyle = "#48e6ff";
      lx.fillRect(x0 + 12, y0 + 2, 2, 2);
      lx.fillRect(x0 + 8, y0 + 2, 2, 2);
      lx.fillStyle = ((t * 12 | 0) % 2) ? "#8a6a2a" : "#c9a24a";
      lx.fillRect(x0 - 3, y0 + 1, 2, 4);
    }

    // Drill head when burrowing past Mariana Trench floor
    if (isDrilling) {
      var f = reduce ? 0 : (ts / 90 | 0) % 3, cx = x0 + 9;
      lx.fillStyle = "#1a1a2e";
      lx.fillRect(cx - 4, y0 + 7, 8, 1);
      lx.fillStyle = sk === "magma" ? "#ff6a1a" : "#6d7480";
      lx.fillRect(cx - 3, y0 + 8, 6, 1);
      for (var r = 0; r < 4; r++) {
        var ww = 3 - Math.floor(r * 0.75), yy = y0 + 9 + r;
        for (var xx = -ww; xx <= ww; xx++) {
          if (sk === "magma") {
            lx.fillStyle = ((xx + r + f) % 3 === 0) ? "#fff1b0" : ((xx + r + f) % 3 === 1) ? "#ff7a1a" : "#9a2a0a";
          } else {
            lx.fillStyle = ((xx + r + f) % 3 === 0) ? "#eef2f6" : ((xx + r + f) % 3 === 1) ? "#9aa3ad" : "#5b626c";
          }
          lx.fillRect(cx + xx, yy, 1, 1);
        }
      }
      lx.fillStyle = sk === "magma" ? "#fff1b0" : "#eef2f6";
      lx.fillRect(cx, y0 + 13, 1, 1);
    }
  }

  // ---------- Modal UI (Sub Skins & Trophy Field Guide) ----------
  function injectStyles() {
    if (!root.document || root.document.getElementById("fathomUpgradesCss")) return;
    var st = root.document.createElement("style");
    st.id = "fathomUpgradesCss";
    st.textContent = [
      "#fathomToast{position:fixed;left:50%;top:calc(104px + env(safe-area-inset-top,0px));transform:translate(-50%,-20px);opacity:0;pointer-events:none;z-index:95;background:rgba(7,16,40,.96);border:2px solid var(--rim);padding:10px 14px;min-width:240px;max-width:92vw;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.6);transition:opacity .25s,transform .25s}",
      "#fathomToast.show{opacity:1;transform:translate(-50%,0)}",
      "#fathomToast .ft-title{font:700 12px var(--pixel);letter-spacing:.12em;text-transform:uppercase}",
      "#fathomToast .ft-sub{font-size:12px;color:var(--ink);margin-top:3px}",
      ".upg-modal{position:fixed;inset:0;z-index:75;background:rgba(3,9,24,.88);display:flex;align-items:center;justify-content:center;padding:12px}",
      ".upg-card{background:rgba(7,16,40,.97);border:2px solid var(--rim);box-shadow:0 0 0 2px rgba(0,0,0,.5);width:100%;max-width:520px;max-height:88vh;display:flex;flex-direction:column;overflow:hidden}",
      ".upg-head{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #23417a}",
      ".upg-head h2{font:700 16px var(--pixel);letter-spacing:.08em;text-transform:uppercase}",
      ".upg-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px 14px 0}",
      ".upg-tabs button{padding:8px 10px;font-size:11px;border-color:#2b4a80;color:var(--dim)}",
      ".upg-tabs button.active{border-color:var(--gold);color:var(--gold);background:#12254d}",
      ".upg-body{padding:12px 14px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:10px}",
      ".upg-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:8px 10px;background:rgba(4,11,31,.8);border:1px solid #23417a;font-size:12px}",
      ".upg-stats .v{font:700 15px var(--pixel);color:var(--gold)}",
      ".skin-grid{display:flex;flex-direction:column;gap:8px}",
      ".skin-item{display:grid;grid-template-columns:72px 1fr auto;gap:10px;align-items:center;padding:10px;background:rgba(4,11,31,.88);border:2px solid #23417a}",
      ".skin-item.equipped{border-color:var(--gold);background:rgba(20,38,76,.9)}",
      ".skin-item.locked{opacity:.88}",
      ".skin-cv{width:72px;height:42px;background:#081a3d;border:1px solid #2b4a80;image-rendering:pixelated}",
      ".skin-name{font:700 13px var(--pixel);color:var(--ink)}",
      ".skin-desc{font-size:11px;color:var(--dim);margin-top:2px;line-height:1.35}",
      ".skin-req{font-size:11px;color:#ffd36b;margin-top:4px;line-height:1.3}",
      ".skin-prog-wrap{margin-top:5px}",
      ".skin-prog-bar{height:6px;background:#0e2147;border:1px solid #23417a;overflow:hidden}",
      ".skin-prog-bar b{display:block;height:100%;background:linear-gradient(90deg,#4fd8ff,#ffd36b)}",
      ".skin-prog-lbl{font-size:10px;color:#9fc4e8;margin-top:2px;overflow-wrap:anywhere}",
      ".skin-item>div{min-width:0}",
      ".skin-btn{padding:8px 10px;font-size:11px;min-width:86px}",
      ".skin-btn.eq{border-color:var(--gold);color:var(--gold)}",
      ".guide-zone{font:700 11px var(--pixel);letter-spacing:.16em;color:var(--rim);text-transform:uppercase;margin-top:6px;padding-bottom:4px;border-bottom:1px solid #1c3566}",
      ".guide-grid{display:grid;grid-template-columns:1fr;gap:6px}",
      ".guide-item{display:grid;grid-template-columns:46px 1fr;gap:10px;align-items:center;padding:8px 10px;background:rgba(4,11,31,.88);border:1px solid #23417a}",
      ".guide-item.undisc{opacity:.65}",
      ".guide-icon{width:46px;height:36px;display:flex;align-items:center;justify-content:center;font:700 13px var(--pixel);background:#091938;border:1px solid #2b4a80}",
      ".guide-name{font:700 12px var(--pixel);color:var(--ink)}",
      ".guide-depth{font-size:11px;color:var(--gold);margin-left:6px}",
      ".guide-fact{font-size:11px;color:var(--dim);margin-top:2px;line-height:1.35}",
      "@media (max-width:440px){.skin-item{grid-template-columns:60px 1fr;grid-template-rows:auto auto}.skin-btn{grid-column:1/-1;width:100%}.upg-stats{grid-template-columns:1fr 1fr}}"
    ].join("\n");
    root.document.head.appendChild(st);
  }

  function ensureModal() {
    injectStyles();
    var m = root.document.getElementById("upgradesModal");
    if (!m) {
      m = root.document.createElement("div");
      m.id = "upgradesModal";
      m.className = "upg-modal";
      m.hidden = true;
      m.setAttribute("role", "dialog");
      m.setAttribute("aria-modal", "true");
      m.setAttribute("aria-labelledby", "upgTitle");
      m.innerHTML = [
        '<div class="upg-card">',
        '  <div class="upg-head">',
        '    <h2 id="upgTitle">Submarine Hangar</h2>',
        '    <button type="button" id="upgClose" style="padding:6px 10px;font-size:11px">Close</button>',
        '  </div>',
        '  <div class="upg-tabs">',
        '    <button type="button" id="upgTabSkins">Sub Skins</button>',
        '    <button type="button" id="upgTabGuide">Field Guide</button>',
        '  </div>',
        '  <div class="upg-body" id="upgBody"></div>',
        '</div>'
      ].join("");
      root.document.body.appendChild(m);
      m.addEventListener("click", function (ev) { if (ev.target === m) closeModal(); });
      root.document.getElementById("upgClose").onclick = closeModal;
      root.document.getElementById("upgTabSkins").onclick = function () { openModal("skins"); };
      root.document.getElementById("upgTabGuide").onclick = function () { openModal("guide"); };
    }
    return m;
  }

  function renderSkinPreview(canvas, skinId) {
    if (!canvas) return;
    canvas.width = 24;
    canvas.height = 14;
    var ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#081a3d";
    ctx.fillRect(0, 0, 24, 14);
    drawSubSkin(ctx, 4, 6, skinId, false, 0, 0, 0, true);
  }

  function renderModalBody() {
    var body = root.document.getElementById("upgBody");
    var title = root.document.getElementById("upgTitle");
    var tabSkins = root.document.getElementById("upgTabSkins");
    var tabGuide = root.document.getElementById("upgTabGuide");
    if (!body) return;
    tabSkins.classList.toggle("active", modalOpen === "skins");
    tabGuide.classList.toggle("active", modalOpen === "guide");

    if (modalOpen === "skins") {
      title.textContent = "Submarine Skins (" + unlockedSkinCount() + " / " + SKINS.length + ")";
      var sel = getSelectedSkin();
      var html = [
        '<div class="upg-stats">',
        '  <div><div class="label">Total depth</div><div class="v num">' + Math.round(state.totalDepth).toLocaleString() + ' m</div></div>',
        '  <div><div class="label">Deepest dive</div><div class="v num">' + Math.round(state.bestDepth).toLocaleString() + ' m</div></div>',
        '  <div><div class="label">Modes cleared</div><div class="v num">' + state.modesCleared.length + ' / 6</div></div>',
        '</div>',
        '<div class="skin-grid">'
      ];
      SKINS.forEach(function (sk) {
        var unlocked = skinUnlockedIn(sk, state);
        var equipped = unlocked && sel === sk.id;
        var prog = sk.progress(state);
        var pct = unlocked ? 100 : Math.max(0, Math.min(100, prog.pct || 0));
        html.push(
          '<div class="skin-item ' + (equipped ? "equipped" : "") + (unlocked ? "" : " locked") + '" data-skin="' + sk.id + '">' +
            '<canvas class="skin-cv" data-preview="' + sk.id + '"></canvas>' +
            '<div>' +
              '<div class="skin-name">' + esc(sk.name) + (equipped ? ' <span style="color:var(--gold);font-size:10px">[ACTIVE]</span>' : '') + '</div>' +
              '<div class="skin-desc">' + esc(sk.desc) + '</div>' +
              (!unlocked
                ? '<div class="skin-req">Unlock: ' + esc(sk.reqText) + '</div>' +
                  '<div class="skin-prog-wrap"><div class="skin-prog-bar"><b style="width:' + pct + '%"></b></div><div class="skin-prog-lbl">' + esc(prog.label) + '</div></div>'
                : '') +
            '</div>' +
            '<button type="button" class="skin-btn ' + (equipped ? "eq" : "") + '" data-equip="' + sk.id + '" ' + (unlocked ? "" : "disabled") + '>' +
              (equipped ? "Equipped" : unlocked ? "Equip" : "Locked") +
            '</button>' +
          '</div>'
        );
      });
      html.push("</div>");
      body.innerHTML = html.join("");

      body.querySelectorAll("canvas[data-preview]").forEach(function (cv) {
        renderSkinPreview(cv, cv.getAttribute("data-preview"));
      });
      body.querySelectorAll("button[data-equip]").forEach(function (btn) {
        btn.onclick = function () {
          var id = btn.getAttribute("data-equip");
          if (setSelectedSkin(id)) {
            try { if (root.FathomSound && root.FathomSound.tap) root.FathomSound.tap(); } catch (e) {}
            renderModalBody();
          }
        };
      });
    } else {
      var discSet = {};
      state.discovered.forEach(function (id) { discSet[id] = true; });
      var foundCount = TROPHIES.filter(function (t) { return discSet[t.id]; }).length;
      title.textContent = "Field Guide (" + foundCount + " / " + TROPHIES.length + ")";
      var gHtml = [
        '<div class="upg-stats">',
        '  <div><div class="label">Discovered</div><div class="v num">' + foundCount + ' / ' + TROPHIES.length + '</div></div>',
        '  <div><div class="label">Deepest dive</div><div class="v num">' + Math.round(state.bestDepth).toLocaleString() + ' m</div></div>',
        '  <div><div class="label">Modes cleared</div><div class="v num">' + state.modesCleared.length + '</div></div>',
        '</div>'
      ];
      ZONES_ORDER.forEach(function (z) {
        var items = TROPHIES.filter(function (t) { return t.zone === z; });
        var zFound = items.filter(function (t) { return discSet[t.id]; }).length;
        gHtml.push('<div class="guide-zone">' + esc(z) + ' (' + zFound + ' / ' + items.length + ')</div>');
        gHtml.push('<div class="guide-grid">');
        items.forEach(function (tr) {
          var got = !!discSet[tr.id];
          gHtml.push(
            '<div class="guide-item ' + (got ? "" : "undisc") + '">' +
              '<div class="guide-icon" style="color:' + (got ? tr.color : "#4c6a99") + ';border-color:' + (got ? tr.color : "#23417a") + '">' +
                (got ? esc(tr.icon) : "???") +
              '</div>' +
              '<div>' +
                '<div class="guide-name">' + (got ? esc(tr.name) : "Undiscovered") + '<span class="guide-depth">' + esc(tr.depthLabel) + '</span></div>' +
                '<div class="guide-fact">' + (got ? esc(tr.fact) : "Reach " + esc(tr.zone) + " (" + esc(tr.depthLabel) + ") to unlock.") + '</div>' +
              '</div>' +
            '</div>'
          );
        });
        gHtml.push("</div>");
      });
      body.innerHTML = gHtml.join("");
    }
  }

  function openModal(tab) {
    modalOpen = tab === "guide" ? "guide" : "skins";
    var m = ensureModal();
    renderModalBody();
    m.hidden = false;
    try { if (root.FathomSound && root.FathomSound.tap) root.FathomSound.tap(); } catch (e) {}
  }

  function closeModal() {
    var m = root.document.getElementById("upgradesModal");
    if (m) m.hidden = true;
    modalOpen = null;
  }

  function updateHomeBadges() {
    if (!root.document) return;
    var sBtn = root.document.getElementById("openSkinsBtn");
    var gBtn = root.document.getElementById("openGuideBtn");
    if (sBtn) sBtn.textContent = "Sub Skins (" + unlockedSkinCount() + "/" + SKINS.length + ")";
    if (gBtn) {
      var discSet = {};
      state.discovered.forEach(function (id) { discSet[id] = true; });
      var foundCount = TROPHIES.filter(function (t) { return discSet[t.id]; }).length;
      gBtn.textContent = "Field Guide (" + foundCount + "/" + TROPHIES.length + ")";
    }
  }

  function init() {
    injectStyles();
    reconcileFromStorage();
    updateHomeBadges();
    var sBtn = root.document.getElementById("openSkinsBtn");
    var gBtn = root.document.getElementById("openGuideBtn");
    if (sBtn) sBtn.onclick = function () { openModal("skins"); };
    if (gBtn) gBtn.onclick = function () { openModal("guide"); };
    if (root.document && !init.escWired) {
      init.escWired = true;
      root.document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape" && modalOpen) closeModal();
      });
    }
  }

  var api = {
    KEY: KEY,
    SKINS: SKINS,
    TROPHIES: TROPHIES,
    ZONE_THRESHOLDS: ZONE_THRESHOLDS,
    getState: function () { return state; },
    getSelectedSkin: getSelectedSkin,
    setSelectedSkin: setSelectedSkin,
    isSkinUnlocked: isSkinUnlocked,
    drawSubSkin: drawSubSkin,
    checkDepth: checkDepth,
    recordDiveComplete: recordDiveComplete,
    discoverTrophy: discoverTrophy,
    showToast: showToast,
    reconcileFromStorage: reconcileFromStorage,
    reloadFromStorage: reloadFromStorage,
    openModal: openModal,
    closeModal: closeModal,
    updateHomeBadges: updateHomeBadges,
    init: init
  };

  root.FathomUpgrades = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
