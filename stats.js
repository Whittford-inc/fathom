/* FathomStats - Daily Dive Streak, Personal Bests by Mode, Rarest Answers Hall of Fame,
 * and One-Tap Shareable Result Card PNG generator.
 */
(function () {
  "use strict";

  const STORAGE_KEY = "fathom_stats_v1";
  const ACH_KEY = "fathom_achievements_v1";

  const ACHIEVEMENTS = [
    { id: "first_plunge",     icon: "01", name: "First Plunge",      desc: "Complete your first dive." },
    { id: "triple_thousand",  icon: "3K", name: "Triple Thousand",   desc: "Hit 1,000 m on 3 prompts in a row." },
    { id: "iron_hull",        icon: "20", name: "Iron Hull",         desc: "Survive 20 rounds in Sudden Death." },
    { id: "perfect_depth",    icon: "7K", name: "Perfect Depth",     desc: "Reach 7,000 m in a single 7-prompt dive." },
    { id: "streak_starter",   icon: "3D", name: "Streak Starter",    desc: "Reach a 3-day Daily Dive streak." },
    { id: "week_of_fathom",   icon: "7D", name: "Week of Fathom",    desc: "Reach a 7-day Daily Dive streak." },
    { id: "through_trench",   icon: "DR", name: "Through the Trench", desc: "Burrow past the Mariana Trench (> 10,984 m)." },
    { id: "earths_core",      icon: "CO", name: "Earth's Core",      desc: "Reach the Inner Core (> 20,000 m)." },
    { id: "blitz_master",     icon: "BZ", name: "Blitz Master",      desc: "Hit a 2.5x streak multiplier in 10-Second Blitz." },
    { id: "high_roller",      icon: "2X", name: "High Roller",       desc: "Win a 2x Risk Dive power-up." },
    { id: "all_terrain",      icon: "5M", name: "All-Terrain Diver", desc: "Clear at least 5 different dive modes." },
    { id: "polyglot",         icon: "LG", name: "Polyglot",          desc: "Complete a Language Dive with over 3,000 m." },
    { id: "holly_jolly",      icon: "XM", name: "Holly Jolly",       desc: "Complete an Arctic Christmas Dive with over 0 m." },
    { id: "krampus_survivor", icon: "KR", name: "Krampus Survivor",  desc: "Trigger the Krampus ending on Christmas Dive." },
  ];

  let activeStatsTab = "overview";

  function loadAchievements() {
    try {
      const raw = localStorage.getItem(ACH_KEY);
      if (!raw) return { unlocked: {} };
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.unlocked && typeof parsed.unlocked === "object") {
        return { unlocked: parsed.unlocked };
      }
      return { unlocked: {} };
    } catch (e) {
      return { unlocked: {} };
    }
  }

  function saveAchievements(ach) {
    try {
      localStorage.setItem(ACH_KEY, JSON.stringify(ach));
    } catch (e) {}
  }

  function unlockedAchievementCount(ach) {
    const data = ach || loadAchievements();
    return ACHIEVEMENTS.filter((a) => !!(data.unlocked && data.unlocked[a.id])).length;
  }

  function notifyAchievement(def) {
    try {
      if (window.FathomSound && typeof window.FathomSound.discover === "function") window.FathomSound.discover();
    } catch (e) {}
    try {
      if (window.FathomUpgrades && typeof window.FathomUpgrades.showToast === "function") {
        window.FathomUpgrades.showToast("Achievement Unlocked!", def.name + ": " + def.desc, "#ffd36b");
      }
    } catch (e) {}
  }

  function unlockAchievement(id, silent) {
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return false;
    const ach = loadAchievements();
    if (ach.unlocked[id]) return false;
    ach.unlocked[id] = localDateKey();
    saveAchievements(ach);
    if (!silent) notifyAchievement(def);
    paintHomeControls();
    return true;
  }

  function hasTripleThousand(results) {
    if (!Array.isArray(results) || results.length < 3) return false;
    let run = 0;
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      if (r && Number(r.pts) >= 100) {
        run++;
        if (run >= 3) return true;
      } else {
        run = 0;
      }
    }
    return false;
  }

  function checkLiveAchievements(ctx) {
    if (!ctx) return [];
    const newly = [];
    const tryUnlock = (id) => { if (unlockAchievement(id, false)) newly.push(id); };
    const meters = Number(ctx.meters) || 0;
    if (meters > 10984) tryUnlock("through_trench");
    if (meters > 20000) tryUnlock("earths_core");
    if (ctx.riskWon) tryUnlock("high_roller");
    if (ctx.blitzMult >= 2.5) tryUnlock("blitz_master");
    if (ctx.mode === "sudden" && (Number(ctx.roundsSurvived) || 0) >= 20) tryUnlock("iron_hull");
    if (hasTripleThousand(ctx.results)) tryUnlock("triple_thousand");
    return newly;
  }

  function checkDiveAchievements(st, info) {
    const newly = [];
    const tryUnlock = (id) => { if (unlockAchievement(id, false)) newly.push(id); };
    const mode = String((info && info.mode) || "random");
    const meters = Math.max(0, Math.round(Number(info && info.meters) || 0));
    const results = Array.isArray(info && info.results) ? info.results : [];
    const roundsSurvived = Math.max(0, Math.round(Number(info && info.roundsSurvived) || 0));
    const bestStreak = Math.max(0, Math.round(Number(info && info.bestStreak) || 0));

    if (st.totalDives >= 1) tryUnlock("first_plunge");
    if (hasTripleThousand(results)) tryUnlock("triple_thousand");
    if (mode === "sudden" && roundsSurvived >= 20) tryUnlock("iron_hull");
    if (results.length === 7 && meters >= 7000) tryUnlock("perfect_depth");
    const maxStreak = Math.max(st.bestDailyStreak || 0, getActiveStreak(st));
    if (maxStreak >= 3) tryUnlock("streak_starter");
    if (maxStreak >= 7) tryUnlock("week_of_fathom");
    if (meters > 10984) tryUnlock("through_trench");
    if (meters > 20000) tryUnlock("earths_core");
    if (mode === "blitz" && bestStreak >= 7) tryUnlock("blitz_master");
    if (info && info.riskWon) tryUnlock("high_roller");
    const clearedModes = Object.keys(st.modeBests || {}).filter((k) => st.modeBests[k] && st.modeBests[k].meters > 0);
    if (clearedModes.length >= 5) tryUnlock("all_terrain");
    if ((mode === "language" || (info && info.isLanguage)) && meters > 3000) tryUnlock("polyglot");
    if (mode === "christmas" && meters > 0) tryUnlock("holly_jolly");
    if (mode === "christmas" && (info && info.krampus)) tryUnlock("krampus_survivor");
    return newly;
  }

  const MODES = [
    { key: "daily",     label: "Daily" },
    { key: "random",    label: "Random" },
    { key: "medical",   label: "Medical" },
    { key: "ent",       label: "ENT" },
    { key: "cyber",     label: "Cyber & Tech" },
    { key: "endless",   label: "Endless" },
    { key: "timed5",    label: "Timed 5m" },
    { key: "timed10",   label: "Timed 10m" },
    { key: "timed15",   label: "Timed 15m" },
    { key: "language",  label: "Language" },
    { key: "christmas", label: "Christmas" },
    { key: "christmas_endless", label: "Endless Christmas" },
    { key: "summer", label: "Summer Ocean" },
    { key: "summer_endless", label: "Endless Summer Ocean" },
    { key: "jurassic", label: "Jurassic Trench" },
    { key: "jurassic_endless", label: "Endless Jurassic Trench" },
    { key: "sudden",    label: "Sudden Death" },
    { key: "blitz",     label: "10-Second Blitz" },
  ];

  const TIER_COLORS = ["#44566e", "#a6e3f7", "#4fb8f0", "#8f7bff", "#ff5c8a", "#ffd36b", "#ffffff"];

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function localDateKey(d) {
    const dt = d || new Date();
    return dt.getFullYear() + "-" + pad2(dt.getMonth() + 1) + "-" + pad2(dt.getDate());
  }

  function yesterdayKey(now) {
    const dt = now ? new Date(now.getTime()) : new Date();
    dt.setDate(dt.getDate() - 1);
    return localDateKey(dt);
  }

  function fm(m) {
    return Math.round(Number(m) || 0).toLocaleString("en-US") + "m";
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function defaultState() {
    return {
      version: 1,
      totalDives: 0,
      totalMeters: 0,
      dailyStreak: 0,
      bestDailyStreak: 0,
      lastDailyDate: "",
      modeBests: {},
      rarestAnswers: [],
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return defaultState();
      return Object.assign(defaultState(), parsed, {
        modeBests: parsed.modeBests && typeof parsed.modeBests === "object" ? parsed.modeBests : {},
        rarestAnswers: Array.isArray(parsed.rarestAnswers) ? parsed.rarestAnswers : [],
      });
    } catch (e) {
      return defaultState();
    }
  }

  function saveState(st) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
    } catch (e) {}
  }

  function getActiveStreak(st) {
    if (!st || !st.lastDailyDate || !st.dailyStreak) return 0;
    const today = localDateKey();
    const yest = yesterdayKey();
    if (st.lastDailyDate === today || st.lastDailyDate === yest) return st.dailyStreak;
    return 0;
  }

  function modeLabelOf(modeKey) {
    const found = MODES.find((m) => m.key === modeKey);
    return found ? found.label : String(modeKey || "Dive");
  }

  function recordDiveComplete(info) {
    const st = loadState();
    const today = localDateKey();
    const yest = yesterdayKey();
    const mode = String((info && info.mode) || "random");
    const modeLabel = (info && info.modeLabel) || modeLabelOf(mode);
    const meters = Math.max(0, Math.round(Number(info && info.meters) || 0));
    const results = Array.isArray(info && info.results) ? info.results : [];
    const isLanguage = !!(info && info.isLanguage);
    const roundsSurvived = Math.max(0, Math.round(Number(info && info.roundsSurvived) || 0));
    const bestStreak = Math.max(0, Math.round(Number(info && info.bestStreak) || 0));

    st.totalDives = (st.totalDives || 0) + 1;
    st.totalMeters = (st.totalMeters || 0) + meters;

    if (mode === "daily") {
      if (st.lastDailyDate === today) {
        st.dailyStreak = Math.max(1, st.dailyStreak || 1);
      } else if (st.lastDailyDate === yest) {
        st.dailyStreak = (st.dailyStreak || 0) + 1;
        st.lastDailyDate = today;
      } else {
        st.dailyStreak = 1;
        st.lastDailyDate = today;
      }
      st.bestDailyStreak = Math.max(st.bestDailyStreak || 0, st.dailyStreak);
    }

    const prev = st.modeBests[mode];
    const prevMeters = prev ? Number(prev.meters) || 0 : 0;
    const isNewBest = meters > 0 && (!prev || meters > prevMeters);

    if (!prev) {
      st.modeBests[mode] = {
        meters,
        date: today,
        roundsSurvived: mode === "sudden" ? roundsSurvived : undefined,
        bestStreak: mode === "blitz" ? bestStreak : undefined,
      };
    } else {
      if (meters > prevMeters) {
        prev.meters = meters;
        prev.date = today;
      }
      if (mode === "sudden") {
        prev.roundsSurvived = Math.max(prev.roundsSurvived || 0, roundsSurvived);
      }
      if (mode === "blitz") {
        prev.bestStreak = Math.max(prev.bestStreak || 0, bestStreak);
      }
    }

    // Rarest Answers Hall of Fame (trivia accepted answers with real rarity %)
    if (!isLanguage && results.length) {
      const byKey = new Map();
      for (const existing of st.rarestAnswers) {
        if (!existing || !existing.answer || !existing.prompt) continue;
        const k = existing.prompt.toLowerCase() + "||" + existing.answer.toLowerCase();
        byKey.set(k, existing);
      }
      for (const r of results) {
        if (!r || !(r.pts > 0) || !r.a || typeof r.pop !== "number" || !isFinite(r.pop)) continue;
        const entry = {
          answer: String(r.a),
          pop: Math.max(0, Math.min(100, Number(r.pop))),
          meters: Math.round(r.pts * 10),
          prompt: String(r.q || ""),
          mode: modeLabel,
          date: today,
        };
        const k = entry.prompt.toLowerCase() + "||" + entry.answer.toLowerCase();
        const cur = byKey.get(k);
        if (!cur || entry.pop < cur.pop || (entry.pop === cur.pop && entry.meters > cur.meters)) {
          byKey.set(k, entry);
        }
      }
      const list = Array.from(byKey.values());
      list.sort((a, b) => (a.pop - b.pop) || (b.meters - a.meters) || (b.date > a.date ? 1 : -1));
      st.rarestAnswers = list.slice(0, 15);
    }

    saveState(st);
    checkDiveAchievements(st, info);
    paintHomeControls();

    return {
      isNewBest,
      prevBest: prevMeters,
      dailyStreak: getActiveStreak(st),
      bestDailyStreak: st.bestDailyStreak || 0,
      state: st,
    };
  }

  /* ---------- Home screen controls & streak pill ---------- */
  function paintHomeControls() {
    const st = loadState();
    const activeStreak = getActiveStreak(st);
    const btn = document.getElementById("openStatsBtn");
    if (btn) {
      btn.textContent = st.totalDives > 0 ? "Stats (" + st.totalDives + ")" : "Stats";
    }
    const pill = document.getElementById("homeStreakPill");
    if (pill) {
      if (activeStreak >= 1) {
        pill.hidden = false;
        pill.textContent = "Daily streak: " + activeStreak + " " + (activeStreak === 1 ? "day" : "days");
      } else {
        pill.hidden = true;
      }
    }
  }

  /* ---------- Modal styles & UI ---------- */
  function injectStyles() {
    if (document.getElementById("statsStyles")) return;
    const style = document.createElement("style");
    style.id = "statsStyles";
    style.textContent = [
      ".streak-pill{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:6px 10px;background:rgba(7,16,40,.92);border:1px solid var(--gold);color:var(--gold);font:700 11px var(--pixel);letter-spacing:.12em;text-transform:uppercase;align-self:center}",
      ".pb-badge{display:inline-block;margin-top:8px;padding:4px 9px;border:2px solid var(--gold);background:rgba(255,211,107,.14);color:var(--gold);font:700 11px var(--pixel);letter-spacing:.14em;text-transform:uppercase}",
      "#statsModal{position:fixed;inset:0;z-index:85;background:rgba(2,7,20,.84);display:flex;align-items:center;justify-content:center;padding:14px}",
      "#statsModal[hidden]{display:none!important}",
      ".stats-card{width:min(680px,100%);max-height:90vh;overflow-y:auto;background:#07142e;border:2px solid var(--rim);padding:16px;display:flex;flex-direction:column;gap:14px;box-shadow:0 18px 50px rgba(0,0,0,.65)}",
      ".stats-head{display:flex;justify-content:space-between;align-items:center;gap:10px}",
      ".stats-head h2{font:700 18px var(--pixel);letter-spacing:.08em;color:#fff;margin:0}",
      ".stats-close{padding:6px 10px;font-size:11px}",
      ".stats-overview{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}",
      "@media(min-width:520px){.stats-overview{grid-template-columns:repeat(4,1fr)}}",
      ".stat-box{background:rgba(4,11,31,.92);border:1px solid #23417a;padding:10px;display:flex;flex-direction:column;gap:3px}",
      ".stat-box .k{font:400 10px var(--pixel);letter-spacing:.12em;text-transform:uppercase;color:var(--dim)}",
      ".stats-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px}",
      ".stats-tabs button{padding:8px 10px;font-size:11px;border-color:#2b4a80;color:var(--dim)}",
      ".stats-tabs button.active{border-color:var(--gold);color:var(--gold);background:#12254d}",
      ".ach-grid{display:grid;grid-template-columns:1fr;gap:7px}",
      ".ach-item{display:grid;grid-template-columns:44px 1fr auto;gap:10px;align-items:center;padding:9px 10px;background:rgba(4,11,31,.92);border:1px solid #23417a}",
      ".ach-item.unlocked{border-color:var(--gold);background:rgba(20,38,76,.88)}",
      ".ach-item.locked{opacity:.68}",
      ".ach-badge{width:44px;height:36px;display:flex;align-items:center;justify-content:center;font:700 12px var(--pixel);background:#091938;border:1px solid #2b4a80;color:var(--dim)}",
      ".ach-item.unlocked .ach-badge{border-color:var(--gold);color:var(--gold);background:#1a2b4d}",
      ".ach-name{font:700 12px var(--pixel);color:#fff}",
      ".ach-desc{font-size:11px;color:var(--dim);margin-top:2px;line-height:1.35}",
      ".ach-date{font:700 10px var(--pixel);color:#34f59a;text-align:right;white-space:nowrap}",
      ".stats-backup-row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:10px;background:rgba(4,11,31,.86);border:1px solid #23417a;font-size:12px;color:var(--dim)}",
      ".stat-box .v{font:700 18px var(--pixel);color:#fff}",
      ".stat-box.gold{border-color:var(--gold)}.stat-box.gold .v{color:var(--gold)}",
      ".stats-daily-bar{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;background:rgba(4,11,31,.92);border:1px solid #23417a;font-size:12px}",
      ".stats-pill-ok{color:#34f59a;font:700 10px var(--pixel);letter-spacing:.1em;text-transform:uppercase}",
      ".stats-pill-wait{color:var(--gold);font:700 10px var(--pixel);letter-spacing:.1em;text-transform:uppercase}",
      ".stats-sec-title{font:700 11px var(--pixel);letter-spacing:.16em;text-transform:uppercase;color:var(--rim);margin-bottom:6px}",
      ".stats-modes{display:grid;grid-template-columns:repeat(2,1fr);gap:6px}",
      "@media(min-width:520px){.stats-modes{grid-template-columns:repeat(3,1fr)}}",
      ".stats-mode-card{background:rgba(4,11,31,.9);border:1px solid #23417a;padding:8px 9px;display:flex;flex-direction:column;gap:2px}",
      ".stats-mode-card.played{border-color:#3a6db8}",
      ".stats-mode-card .mn{font:700 11px var(--pixel);color:var(--ink)}",
      ".stats-mode-card .mv{font:700 15px var(--pixel);color:var(--gold)}",
      ".stats-mode-card .md{font-size:11px;color:var(--dim)}",
      ".stats-hof{display:flex;flex-direction:column;gap:6px}",
      ".stats-hof-item{display:grid;grid-template-columns:30px 1fr auto;gap:8px;align-items:center;padding:8px 10px;background:rgba(4,11,31,.92);border:1px solid #23417a}",
      ".stats-hof-rank{font:700 12px var(--pixel);color:var(--gold)}",
      ".stats-hof-ans{font-weight:600;font-size:14px;color:#fff}",
      ".stats-hof-meta{font-size:11px;color:var(--dim);margin-top:2px}",
      ".stats-hof-score{text-align:right}",
      ".stats-hof-score .m{font:700 13px var(--pixel);color:#34f59a}",
      ".stats-hof-score .p{font-size:11px;color:var(--rim)}",
    ].join("\n");
    document.head.appendChild(style);
  }

  function ensureModal() {
    let modal = document.getElementById("statsModal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "statsModal";
    modal.hidden = true;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "statsModalTitle");
    modal.innerHTML = [
      '<div class="stats-card">',
      '  <div class="stats-head">',
      '    <h2 id="statsModalTitle">Stats &amp; Hall of Fame</h2>',
      '    <button type="button" class="stats-close" id="statsCloseBtn">Close</button>',
      '  </div>',
      '  <div id="statsModalBody"></div>',
      '</div>',
    ].join("\n");
    document.body.appendChild(modal);

    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    const closeBtn = modal.querySelector("#statsCloseBtn");
    if (closeBtn) closeBtn.onclick = closeModal;
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.hidden) closeModal();
    });
    return modal;
  }

  function renderModal() {
    const modal = ensureModal();
    const body = modal.querySelector("#statsModalBody");
    const st = loadState();
    const ach = loadAchievements();
    const achCount = unlockedAchievementCount(ach);
    const today = localDateKey();
    const activeStreak = getActiveStreak(st);
    const doneToday = st.lastDailyDate === today;

    const tabsHtml = [
      '<div class="stats-tabs">',
      '  <button type="button" id="statsTabOverview" class="' + (activeStatsTab === "overview" ? "active" : "") + '">Overview &amp; Hall of Fame</button>',
      '  <button type="button" id="statsTabAch" class="' + (activeStatsTab === "achievements" ? "active" : "") + '">Achievements (' + achCount + '/' + ACHIEVEMENTS.length + ')</button>',
      '</div>',
    ].join("\n");

    if (activeStatsTab === "achievements") {
      const achCards = ACHIEVEMENTS.map((a) => {
        const unlockedDate = ach.unlocked && ach.unlocked[a.id];
        const isUnl = !!unlockedDate;
        return [
          '<div class="ach-item ' + (isUnl ? "unlocked" : "locked") + '" data-ach="' + esc(a.id) + '">',
          '  <div class="ach-badge">' + esc(a.icon) + '</div>',
          '  <div>',
          '    <div class="ach-name">' + esc(a.name) + '</div>',
          '    <div class="ach-desc">' + esc(a.desc) + '</div>',
          '  </div>',
          '  <div class="ach-date">' + (isUnl ? esc(unlockedDate) : "Locked") + '</div>',
          '</div>',
        ].join("");
      }).join("\n");

      body.innerHTML = [
        tabsHtml,
        '<div style="margin-top:12px"><div class="stats-sec-title">Achievements (' + achCount + ' of ' + ACHIEVEMENTS.length + ' unlocked)</div><div class="ach-grid">' + achCards + '</div></div>',
      ].join("\n");
    } else {
      const overviewHtml = [
        '<div class="stats-overview">',
        '  <div class="stat-box gold"><div class="k">Daily streak</div><div class="v num">' + activeStreak + 'd</div></div>',
        '  <div class="stat-box"><div class="k">Best streak</div><div class="v num">' + (st.bestDailyStreak || 0) + 'd</div></div>',
        '  <div class="stat-box"><div class="k">Total dives</div><div class="v num">' + (st.totalDives || 0) + '</div></div>',
        '  <div class="stat-box"><div class="k">Total depth</div><div class="v num">' + fm(st.totalMeters || 0) + '</div></div>',
        '</div>',
        '<div class="stats-daily-bar" style="margin-top:8px">',
        '  <span>Today\x27s Daily Dive (' + esc(today) + ')</span>',
        '  <span class="' + (doneToday ? "stats-pill-ok" : "stats-pill-wait") + '">' + (doneToday ? "Completed today" : "Not played yet") + '</span>',
        '</div>',
      ].join("\n");

      const modeCards = MODES.map((m) => {
        const rec = st.modeBests[m.key];
        if (!rec) {
          return '<div class="stats-mode-card"><div class="mn">' + esc(m.label) + '</div><div class="md">Not played</div></div>';
        }
        let extra = "";
        if (m.key === "sudden" && rec.roundsSurvived) extra = " · " + rec.roundsSurvived + " rnds";
        if (m.key === "blitz" && rec.bestStreak) extra = " · " + rec.bestStreak + " streak";
        return [
          '<div class="stats-mode-card played">',
          '  <div class="mn">' + esc(m.label) + '</div>',
          '  <div class="mv num">' + fm(rec.meters) + '</div>',
          '  <div class="md">' + esc(rec.date || "") + esc(extra) + '</div>',
          '</div>',
        ].join("");
      }).join("\n");

      const hofHtml = st.rarestAnswers.length
        ? st.rarestAnswers.map((item, idx) => {
            const shortQ = item.prompt.length > 68 ? item.prompt.slice(0, 65) + "..." : item.prompt;
            return [
              '<div class="stats-hof-item">',
              '  <div class="stats-hof-rank">#' + (idx + 1) + '</div>',
              '  <div>',
              '    <div class="stats-hof-ans">' + esc(item.answer) + '</div>',
              '    <div class="stats-hof-meta">' + esc(shortQ) + '</div>',
              '    <div class="stats-hof-meta">' + esc(item.mode) + ' · ' + esc(item.date) + '</div>',
              '  </div>',
              '  <div class="stats-hof-score">',
              '    <div class="m num">+' + fm(item.meters) + '</div>',
              '    <div class="p num">' + Number(item.pop).toFixed(item.pop < 1 ? 1 : 0) + '% rarity</div>',
              '  </div>',
              '</div>',
            ].join("");
          }).join("\n")
        : '<div class="stat-box"><div class="md" style="font-size:12px;color:var(--dim)">Complete a trivia dive to log your rarest answers in the Hall of Fame.</div></div>';

      body.innerHTML = [
        tabsHtml,
        '<div style="margin-top:12px"><div class="stats-sec-title">Overview &amp; Daily Streak</div>' + overviewHtml + '</div>',
        '<div style="margin-top:14px"><div class="stats-sec-title">Personal Best by Mode</div><div class="stats-modes">' + modeCards + '</div></div>',
        '<div style="margin-top:14px"><div class="stats-sec-title">Rarest Answers Hall of Fame (Top 15)</div><div class="stats-hof">' + hofHtml + '</div></div>',
        '<div style="margin-top:14px" class="stats-backup-row"><span>Switching devices? Export or restore your save code in Settings.</span><button type="button" id="statsOpenBackupBtn" style="padding:7px 10px;font-size:11px">Transfer / Backup</button></div>',
      ].join("\n");
    }

    const tOv = body.querySelector("#statsTabOverview");
    const tAc = body.querySelector("#statsTabAch");
    const bBk = body.querySelector("#statsOpenBackupBtn");
    if (tOv) tOv.onclick = () => { activeStatsTab = "overview"; renderModal(); };
    if (tAc) tAc.onclick = () => { activeStatsTab = "achievements"; renderModal(); };
    if (bBk) bBk.onclick = () => {
      closeModal();
      if (window.FathomSettings && typeof window.FathomSettings.openModal === "function") {
        window.FathomSettings.openModal("backup");
      }
    };
  }

  function openModal(tab) {
    if (tab === "achievements") activeStatsTab = "achievements";
    else if (tab === "overview") activeStatsTab = "overview";
    injectStyles();
    renderModal();
    const modal = ensureModal();
    modal.hidden = false;
  }

  function closeModal() {
    const modal = document.getElementById("statsModal");
    if (modal) modal.hidden = true;
  }

  function reloadFromStorage() {
    paintHomeControls();
    const modal = document.getElementById("statsModal");
    if (modal && !modal.hidden) renderModal();
  }

  /* ---------- One-Tap Shareable Result Card (PNG Canvas) ---------- */
  function getEquippedSkinColors() {
    const fallback = { name: "Classic Yellow", body: "#f2b33d", hi: "#ffd36b", accent: "#48e6ff" };
    try {
      const U = window.FathomUpgrades;
      if (!U || !Array.isArray(U.SKINS)) return fallback;
      const id = typeof U.getSelectedSkin === "function" ? U.getSelectedSkin() : "classic";
      const found = U.SKINS.find((s) => s.id === id);
      return found || fallback;
    } catch (e) {
      return fallback;
    }
  }

  function drawPixelSub(ctx, x, y, scale, skin) {
    const px = (gx, gy, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x + gx * scale, y + gy * scale, w * scale, h * scale);
    };
    const outline = "#10182c";
    const body = skin.body || "#f2b33d";
    const hi = skin.hi || "#ffd36b";
    const acc = skin.accent || "#48e6ff";

    // Periscope
    px(10, 0, 3, 1, hi);
    px(10, 1, 2, 3, body);
    // Conning tower
    px(7, 3, 7, 4, outline);
    px(8, 4, 5, 3, body);
    px(8, 4, 5, 1, hi);
    // Hull
    px(3, 6, 16, 10, outline);
    px(2, 8, 18, 6, outline);
    px(4, 7, 14, 8, body);
    px(3, 9, 16, 4, body);
    px(4, 7, 14, 2, hi);
    // Propeller
    px(0, 8, 1, 6, "#b4c4d6");
    px(1, 9, 2, 4, outline);
    // Portholes
    px(6, 9, 3, 3, outline);  px(7, 10, 1, 1, acc);
    px(10, 9, 3, 3, outline); px(11, 10, 1, 1, acc);
    px(14, 9, 3, 3, outline); px(15, 10, 1, 1, acc);
    // Nose headlight
    px(19, 10, 1, 2, "#fff5b8");
  }

  function pickRarestResult(results) {
    if (!Array.isArray(results)) return null;
    let best = null;
    for (const r of results) {
      if (!r || !(r.pts > 0) || !r.a) continue;
      if (!best) { best = r; continue; }
      const rPop = typeof r.pop === "number" ? r.pop : (100 - r.pts);
      const bPop = typeof best.pop === "number" ? best.pop : (100 - best.pts);
      if (rPop < bPop || (rPop === bPop && r.pts > best.pts)) best = r;
    }
    return best;
  }

  function renderShareCard(dive) {
    const W = 900;
    const H = 1120;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // Deep ocean gradient background
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#0b2249");
    grad.addColorStop(0.45, "#06112b");
    grad.addColorStop(1, "#020611");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle ocean pixel bubbles
    ctx.fillStyle = "rgba(120, 224, 255, 0.16)";
    const bubbles = [[84,120,8],[132,86,6],[780,140,10],[826,184,6],[96,620,6],[812,680,8],[140,940,6],[760,970,8]];
    for (const [bx, by, bs] of bubbles) ctx.fillRect(bx, by, bs, bs);

    // Outer cyan arcade frame
    ctx.strokeStyle = "#4fd8ff";
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.strokeStyle = "rgba(79, 216, 255, 0.28)";
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, W - 72, H - 72);

    // Header: FATHOM + mode badge
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 62px 'Silkscreen', 'Courier New', monospace";
    ctx.textAlign = "left";
    ctx.fillText("FATHOM", 64, 118);

    ctx.fillStyle = "#4fd8ff";
    ctx.font = "700 18px 'Silkscreen', 'Courier New', monospace";
    ctx.fillText("THE DEEP DIVE", 66, 150);

    const modeBadge = String((dive && dive.modeLabel) || "DIVE").toUpperCase();
    ctx.font = "700 18px 'Silkscreen', 'Courier New', monospace";
    const badgeW = Math.min(340, ctx.measureText(modeBadge).width + 36);
    ctx.fillStyle = "rgba(7, 20, 46, 0.92)";
    ctx.fillRect(W - 64 - badgeW, 74, badgeW, 44);
    ctx.strokeStyle = "#ffd36b";
    ctx.lineWidth = 3;
    ctx.strokeRect(W - 64 - badgeW, 74, badgeW, 44);
    ctx.fillStyle = "#ffd36b";
    ctx.textAlign = "center";
    ctx.fillText(modeBadge, W - 64 - badgeW / 2, 103);

    // Submarine illustration in equipped skin
    const skin = getEquippedSkinColors();
    drawPixelSub(ctx, W - 260, 168, 9, skin);

    // Total Depth & Zone
    ctx.textAlign = "left";
    ctx.fillStyle = "#8fb3d1";
    ctx.font = "700 18px 'Silkscreen', 'Courier New', monospace";
    ctx.fillText("TOTAL DEPTH REACHED", 66, 226);

    const totalMeters = Math.max(0, Math.round(Number(dive && dive.meters) || 0));
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 84px 'Silkscreen', 'Courier New', monospace";
    ctx.fillText(fm(totalMeters), 64, 316);

    const zoneText = String((dive && dive.zone) || "Sunlit Zone");
    ctx.fillStyle = "#4fd8ff";
    ctx.font = "600 26px 'IBM Plex Mono', monospace";
    ctx.fillText(zoneText, 66, 362);

    if (dive && dive.subLine) {
      ctx.fillStyle = "#b9d3ea";
      ctx.font = "500 20px 'IBM Plex Mono', monospace";
      ctx.fillText(String(dive.subLine), 66, 398);
    }

    // Round Depth Bars Panel
    const results = Array.isArray(dive && dive.results) ? dive.results : [];
    ctx.fillStyle = "rgba(4, 11, 31, 0.88)";
    ctx.fillRect(64, 434, W - 128, 300);
    ctx.strokeStyle = "#23417a";
    ctx.lineWidth = 2;
    ctx.strokeRect(64, 434, W - 128, 300);

    ctx.fillStyle = "#4fd8ff";
    ctx.font = "700 16px 'Silkscreen', 'Courier New', monospace";
    ctx.fillText("DIVE PROFILE (" + results.length + " PROMPTS)", 88, 472);

    const shown = results.slice(0, 10);
    const barAreaW = W - 176;
    const barAreaH = 185;
    const barBaseY = 696;
    if (shown.length > 0) {
      const gap = 12;
      const bw = Math.max(18, Math.floor((barAreaW - gap * (shown.length - 1)) / shown.length));
      shown.forEach((r, idx) => {
        const bx = 88 + idx * (bw + gap);
        const pct = Math.max(0.05, Math.min(1, (Number(r.pts) || 0) / 100));
        const bh = Math.round(pct * barAreaH);
        const col = TIER_COLORS[Math.max(0, Math.min(TIER_COLORS.length - 1, Number(r.tier) || 0))];
        ctx.fillStyle = "rgba(35, 65, 122, 0.35)";
        ctx.fillRect(bx, barBaseY - barAreaH, bw, barAreaH);
        ctx.fillStyle = col;
        ctx.fillRect(bx, barBaseY - bh, bw, bh);
        ctx.fillStyle = "#eaf6ff";
        ctx.font = "700 14px 'IBM Plex Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(Math.round((Number(r.pts) || 0) * 10) + "m", bx + bw / 2, barBaseY + 22);
      });
    } else {
      ctx.fillStyle = "#8fb3d1";
      ctx.font = "500 20px 'IBM Plex Mono', monospace";
      ctx.fillText("No prompts recorded.", 88, 560);
    }

    // Rarest Answer Highlight Panel
    const rarest = pickRarestResult(results);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(4, 11, 31, 0.92)";
    ctx.fillRect(64, 766, W - 128, 212);
    ctx.strokeStyle = "#ffd36b";
    ctx.lineWidth = 3;
    ctx.strokeRect(64, 766, W - 128, 212);

    ctx.fillStyle = "#ffd36b";
    ctx.font = "700 16px 'Silkscreen', 'Courier New', monospace";
    ctx.fillText("RAREST ANSWER LANDED", 88, 804);

    if (rarest) {
      const ansText = String(rarest.a || "").slice(0, 34);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 38px 'Silkscreen', 'Courier New', monospace";
      ctx.fillText(ansText, 88, 862);

      const metaParts = ["+" + fm((Number(rarest.pts) || 0) * 10)];
      if (typeof rarest.pop === "number" && isFinite(rarest.pop)) {
        metaParts.push(rarest.pop.toFixed(rarest.pop < 1 ? 1 : 0) + "% rarity");
      } else if (rarest.lang) {
        metaParts.push((rarest.pts || 0) + "% close");
      }
      ctx.fillStyle = "#34f59a";
      ctx.font = "700 22px 'IBM Plex Mono', monospace";
      ctx.fillText(metaParts.join("  |  "), 88, 904);

      const qText = String(rarest.q || "");
      const shortQ = qText.length > 56 ? qText.slice(0, 53) + "..." : qText;
      ctx.fillStyle = "#8fb3d1";
      ctx.font = "500 18px 'IBM Plex Mono', monospace";
      ctx.fillText(shortQ, 88, 946);
    } else {
      ctx.fillStyle = "#8fb3d1";
      ctx.font = "500 22px 'IBM Plex Mono', monospace";
      ctx.fillText("No accepted answers on this dive.", 88, 872);
    }

    // Footer URL & Sub Skin tag
    ctx.fillStyle = "#4fd8ff";
    ctx.font = "700 22px 'IBM Plex Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText("whittford-inc.github.io/fathom", 66, 1044);

    ctx.fillStyle = "#8fb3d1";
    ctx.font = "500 18px 'IBM Plex Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText("Sub: " + (skin.name || "Classic Yellow"), W - 66, 1044);

    return {
      canvas,
      dataUrl: canvas.toDataURL("image/png"),
      toBlob() {
        return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
      },
    };
  }

  async function shareResultCard(dive, btnEl) {
    const origLabel = btnEl ? btnEl.textContent : "Share Card";
    try {
      const card = renderShareCard(dive);
      const blob = await card.toBlob();
      if (!blob) throw new Error("Could not create PNG");

      const file = typeof File === "function" ? new File([blob], "fathom-dive.png", { type: "image/png" }) : null;
      if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            title: "Fathom Dive Result",
            text: (dive && dive.shareText) || "Fathom Dive",
            files: [file],
          });
          if (btnEl) {
            btnEl.textContent = "Shared!";
            setTimeout(() => { btnEl.textContent = origLabel; }, 2200);
          }
          return { shared: true, method: "web-share" };
        } catch (shareErr) {
          if (shareErr && shareErr.name === "AbortError") return { shared: false, method: "cancelled" };
        }
      }

      // Download fallback
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "fathom-dive.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 2500);
      if (btnEl) {
        btnEl.textContent = "Card saved!";
        setTimeout(() => { btnEl.textContent = origLabel; }, 2200);
      }
      return { shared: true, method: "download" };
    } catch (e) {
      if (btnEl) {
        btnEl.textContent = "Card failed";
        setTimeout(() => { btnEl.textContent = origLabel; }, 2200);
      }
      return { shared: false, error: String(e) };
    }
  }

  function init() {
    injectStyles();
    paintHomeControls();
    const btn = document.getElementById("openStatsBtn");
    if (btn) btn.onclick = openModal;
  }

  const api = {
    STORAGE_KEY,
    ACH_KEY,
    ACHIEVEMENTS,
    getAchievements: loadAchievements,
    unlockedAchievementCount,
    unlockAchievement,
    checkLiveAchievements,
    reloadFromStorage,
    MODES,
    init,
    loadState,
    getActiveStreak,
    recordDiveComplete,
    openModal,
    closeModal,
    paintHomeControls,
    renderShareCard,
    shareResultCard,
    pickRarestResult,
  };

  if (typeof window !== "undefined") window.FathomStats = api;
  if (typeof globalThis !== "undefined") globalThis.FathomStats = api;
})();
