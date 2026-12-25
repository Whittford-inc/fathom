(function(){
"use strict";

if (typeof window === "undefined" || !window.FATHOM) return;
const F = window.FATHOM;
const $ = id => document.getElementById(id);

const SUB_COLORS = ["#4fd8ff","#ff5c8a","#ffd36b","#34f59a","#c97bff","#ff934f","#7ce8ff","#ff7eb6"];
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const POOLS = {
  general: { label: "General", get: () => F.CORE },
  medical: { label: "Medical", get: () => F.MEDICAL },
  ent:     { label: "ENT",     get: () => F.ENTP },
  cyber:   { label: "Cyber & Tech", get: () => F.CYBER },
  christmas: { label: "Christmas", get: () => F.XMAS || [] },
  afterdark: { label: "After Dark (18+)", get: () => F.AFTERDARK || [] },
};

/* ---------- Hidden After Dark (18+) unlock, Multiplayer only ---------- */
const AD_KEY = "fathom-after-dark";
let mpAdPool = null; // pool key of the multiplayer match currently on screen (for After Dark theming)
function adUnlocked(){
  try { return localStorage.getItem(AD_KEY) === "1"; } catch (e) { return false; }
}
function adSetUnlocked(on){
  try { if (on) localStorage.setItem(AD_KEY, "1"); else localStorage.removeItem(AD_KEY); } catch (e) {}
}
function adThemeApi(){ return typeof window !== "undefined" ? window.FathomAfterDarkTheme : null; }
function adAudioApi(){ return typeof window !== "undefined" ? window.FathomAfterDarkAudio : null; }
function adSetTheme(on){
  on = !!on;
  const T = adThemeApi(), A = adAudioApi(), party = P();
  try { if (T) { if (!!T.active !== on) T.setActive(on); if (!on && T.clearEffects) T.clearEffects(); } } catch (e) {}
  try { if (A) { if (on) { if (!A.wanted && A.startMusic) A.startMusic(); } else if (A.stopMusic) A.stopMusic(); } } catch (e) {}
  try { if (party && party.setAfterDark) party.setAfterDark(on); } catch (e) {}
  try { if (document.body) document.body.classList.toggle("after-dark-mode", on); } catch (e) {}
}
/* Own answers (After Dark, optional): a line that isn't on the list still counts, for 100m. If the match has
   voting and everyone picks it, it is worth the full 1,000m. Open-ended prompts take it straight away; on
   prompts with real answers, or for a single odd word, the player sends it a second time to confirm. */
const OWN_PTS = 10, OWN_MAX_PTS = 100, OWN_KEY = "fathom-own-answers";
let adOpenSet = null, ownAsked = "";
function ownSaved(){ try { return localStorage.getItem(OWN_KEY) !== "0"; } catch (e) { return true; } }
function ownOn(p){
  const on = PP ? PP.ownEnabled : (LR && LR.settings && LR.settings.ownEnabled);
  return !!on && !!p && p.cat === "afterdark";
}
function ownAnswer(p, typed){
  const text = String(typed || "").trim().replace(/\s+/g, " ").slice(0, 60);
  return ownOn(p) && /[a-z0-9]/i.test(text) ? { name: text[0].toUpperCase() + text.slice(1), pts: OWN_PTS, own: true } : null;
}
function mpMatch(p, typed){
  const hit = F.match(p, typed);
  if (hit || !ownOn(p)) return hit;
  if (!adOpenSet) {
    const open = new Set(window.AFTER_DARK_OPEN || []);
    adOpenSet = new Set(F.PROMPTS.filter(x => x.cat === "afterdark").filter((_, k) => open.has(k)).map(x => x.q));
  }
  if (!adOpenSet.has(p.q)) return null;
  const words = String(typed || "").toLowerCase().replace(/['\u2019]/g, "").match(/[a-z]+/g) || [];
  const real = words.filter(w => (w === "i" || w === "a" || w.length > 1) && /[aeiouy]/.test(w) && !/[^aeiouy]{5}/.test(w) && !/(.)\1\1/.test(w));
  if (words.length < 2 || real.length < 2 || real.length < words.length * .7 || real.join("").length < 5) return null;
  return ownAnswer(p, typed);
}
// What happens when the player hits Send: a listed answer, an own answer, or null (ask again).
function mpSubmit(p, typed){
  const hit = mpMatch(p, typed);
  if (hit) { ownAsked = ""; return hit; }
  const own = ownAnswer(p, typed);
  if (!own) return null;
  const key = p.q + "|" + own.name.toLowerCase();
  if (ownAsked === key) { ownAsked = ""; return own; }
  ownAsked = key;
  return null;
}
function mpRejected(p, typed){
  const own = !!ownAnswer(p, typed);
  $("mpFeedback").textContent = own
    ? "Not on the list. Hit Send again to play it as your own answer (100m)."
    : "\u201c" + String(typed).trim() + "\u201d isn't on the list. Try another.";
  if (!own) $("mpAnswer").value = "";
  else { try { $("mpAnswer").select(); } catch (e) {} } // typing replaces it, Send plays it
}
function ownToggleHtml(prefix, st){
  if (!mpPoolKeys().includes("afterdark")) return "";
  return `
    <div class="mp-chaos-box">
      <label class="mp-toggle">
        <input type="checkbox" id="${prefix}Own" ${st.ownEnabled ? "checked" : ""}>
        <span><b>Write your own answers</b> (After Dark: anything goes for 100m, or 1,000m if everyone votes for it)</span>
      </label>
    </div>`;
}
function wireOwnToggle(prefix, st){
  if ($(prefix + "Own")) $(prefix + "Own").onchange = e => {
    st.ownEnabled = !!e.target.checked;
    try { localStorage.setItem(OWN_KEY, st.ownEnabled ? "1" : "0"); } catch (x) {}
  };
}
function mpAfterDarkOn(){
  return mpAdPool === "afterdark";
}
function mpSyncAfterDark(){
  const on = mpAfterDarkOn();
  adSetTheme(on);
  try {
    const ps = (PP && PP.partyState) || (LR && LR.partyState) || null;
    if (ps) ps.afterDark = on;
  } catch (e) {}
  return on;
}
function adRenderHideBtn(){
  const pane = $("mpPlayPane");
  if (!pane) return;
  let btn = $("adHideBtn");
  if (!adUnlocked()) { if (btn && btn.parentNode) btn.parentNode.removeChild(btn); return; }
  if (!btn) {
    btn = document.createElement("button");
    btn.type = "button";
    btn.id = "adHideBtn";
    btn.className = "ad-hide-btn";
    btn.textContent = "Hide After Dark";
    btn.onclick = () => {
      adSetUnlocked(false);
      adRenderHideBtn();
      adRefreshSetupPills();
    };
    pane.appendChild(btn);
  }
}
function adRefreshSetupPills(){
  try {
    const act = $("ppPools") ? $("ppPools").querySelector("button.active") : null;
    if ($("ppPools")) openPassSetup({ poolKey: act ? act.getAttribute("data-pool") : undefined });
  } catch (e) {}
}
function adCloseModal(){
  const m = $("adModal");
  if (m && m.parentNode) m.parentNode.removeChild(m);
}
function adShowModal(){
  adCloseModal();
  const unlocked = adUnlocked();
  const wrap = document.createElement("div");
  wrap.id = "adModal";
  wrap.className = "ad-modal-backdrop";
  wrap.setAttribute("role", "dialog");
  wrap.setAttribute("aria-modal", "true");
  wrap.setAttribute("aria-labelledby", "adModalTitle");
  wrap.innerHTML = unlocked ? `
    <div class="ad-modal">
      <div class="ad-modal-title" id="adModalTitle">After Dark is unlocked</div>
      <p>After Dark (18+) is available as a deck in Pass &amp; play and Live Room / TV Mode.</p>
      <div class="ad-modal-actions">
        <button type="button" class="ad-btn-main" id="adModalHide">Hide After Dark</button>
        <button type="button" class="mp-back" id="adModalCancel">Cancel</button>
      </div>
    </div>` : `
    <div class="ad-modal">
      <div class="ad-modal-title" id="adModalTitle">After Dark (18+)</div>
      <p>Confirm you are 18+ to unlock After Dark. This adults-only pack has crude, raunchy party humor.</p>
      <div class="ad-modal-actions">
        <button type="button" class="ad-btn-main" id="adModalUnlock">Unlock After Dark</button>
        <button type="button" class="mp-back" id="adModalCancel">Cancel</button>
      </div>
    </div>`;
  document.body.appendChild(wrap);
  wrap.addEventListener("click", e => { if (e.target === wrap) adCloseModal(); });
  const cancel = $("adModalCancel");
  if (cancel) cancel.onclick = adCloseModal;
  const unlock = $("adModalUnlock");
  if (unlock) unlock.onclick = () => { adSetUnlocked(true); adCloseModal(); adRenderHideBtn(); adRefreshSetupPills(); };
  const hide = $("adModalHide");
  if (hide) hide.onclick = () => { adSetUnlocked(false); adCloseModal(); adRenderHideBtn(); adRefreshSetupPills(); };
  try { (unlock || hide || cancel).focus({ preventScroll: true }); } catch (e) {}
}
(function adInitSecret(){
  const st = document.createElement("style");
  st.id = "adUnlockStyles";
  st.textContent = `
.ad-modal-backdrop{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(4,2,10,.78);padding:16px}
.ad-modal{width:100%;max-width:380px;border:3px solid #ff3fb4;background:linear-gradient(180deg,#2a0620,#12030f);color:#ffe6f7;padding:18px 16px;box-shadow:0 0 24px rgba(255,63,180,.6);font-family:var(--mono,monospace)}
.ad-modal-title{font:700 18px var(--pixel,monospace);color:#ff7ad9;text-shadow:0 0 10px #ff3fb4;margin-bottom:8px}
.ad-modal p{font-size:14px;line-height:1.45;margin:0 0 14px}
.ad-modal-actions{display:flex;gap:8px;flex-wrap:wrap}
.ad-modal-actions button{flex:1;min-width:120px}
.ad-btn-main{font:700 13px var(--pixel,monospace);padding:10px 12px;border:2px solid #ff3fb4;background:#ff3fb4;color:#1a0212;cursor:pointer}
.ad-hide-btn{display:block;margin:12px 0 0 auto;font:500 11px var(--mono,monospace);padding:4px 8px;border:1px solid rgba(255,122,217,.45);background:transparent;color:rgba(255,182,230,.8);cursor:pointer}
#homePaneMulti .mp-subtab{user-select:none;-webkit-user-select:none}
`;
  (document.head || document.documentElement).appendChild(st);
  // Secret unlock: alternate taps between the Play and ? TV Mode Help sub-tabs,
  // 5 alternating taps with the 1st and 5th less than 3 seconds apart.
  // Tapping the same sub-tab twice in a row restarts the sequence from that tap.
  let seq = []; // [{ id, t }]
  function subTap(id){
    const now = Date.now();
    if (seq.length && now - seq[0].t >= 3000) seq = [];
    if (seq.length && seq[seq.length - 1].id === id) seq = [];
    seq.push({ id: id, t: now });
    if (seq.length >= 5) {
      const span = now - seq[0].t;
      seq = [];
      if (span < 3000) adShowModal();
    }
  }
  const subPlay = $("mpSubPlay"), subHelp = $("mpSubHelp");
  if (subPlay) subPlay.addEventListener("click", () => subTap("play"));
  if (subHelp) subHelp.addEventListener("click", () => subTap("help"));
  adRenderHideBtn();
})();

/* ---------- Party Chaos, Endless Boss Rounds, & Custom Pack helpers ---------- */
let activeCustomPack = null; // { title, pack, prompts, encoded }
function P(){ return typeof window !== "undefined" ? window.FathomParty : null; }
function B(){ return typeof window !== "undefined" && window.FathomPacks ? window.FathomPacks.boss : null; }
function CP(){ return typeof window !== "undefined" && window.FathomPacks ? window.FathomPacks.custom : null; }

function mpClearAutocompleteLock(){
  try {
    if (typeof window !== "undefined" && window.FathomAutocomplete && typeof window.FathomAutocomplete.setDisabled === "function") {
      window.FathomAutocomplete.setDisabled(false);
    }
  } catch (e) {}
}

function mpPoolKeys(){
  const ks = Object.keys(POOLS).filter(k => k !== "afterdark" || adUnlocked());
  if (activeCustomPack && activeCustomPack.prompts && activeCustomPack.prompts.length) ks.push("custom");
  return ks;
}
function mpPoolLabel(k){
  if (k === "custom") return activeCustomPack ? ("Custom: " + activeCustomPack.title) : "Custom Pack";
  return POOLS[k] ? POOLS[k].label : "General";
}
function mpPoolIndices(k, customPrompts){
  if (k === "custom") {
    const arr = customPrompts || (activeCustomPack && activeCustomPack.prompts) || [];
    return arr.map((_, i) => i);
  }
  return POOLS[k] ? POOLS[k].get() : F.CORE;
}
function mpGetPrompt(poolKey, idx, customPrompts){
  if (poolKey === "custom") {
    const arr = customPrompts || (activeCustomPack && activeCustomPack.prompts) || [];
    return arr[idx] || arr[0] || F.PROMPTS[0];
  }
  return F.PROMPTS[idx];
}
function mpBuildOrderFor(poolKey, rounds, customPrompts){
  if (poolKey === "custom") {
    const arr = customPrompts || (activeCustomPack && activeCustomPack.prompts) || [];
    const base = arr.map((_, i) => i);
    if (!base.length) return mpBuildOrder(F.CORE, rounds);
    if (mpIsEndless(rounds)) return base.slice();
    const out = [];
    while (out.length < rounds) out.push(...base);
    return out.slice(0, rounds);
  }
  return mpBuildOrder(mpPoolIndices(poolKey), rounds);
}
function mpCheckBoss(rounds, roundIdx, bossEnabled){
  if (!mpIsEndless(rounds)) return null;
  if (bossEnabled === false) return null;
  if (typeof F.isBossEnabled === "function" && !F.isBossEnabled() && bossEnabled === undefined) return null;
  const boss = B();
  if (!boss || !boss.isBossRound("endless", roundIdx + 1)) return null;
  return boss.getBossConfig(roundIdx + 1, { afterDark: mpAfterDarkOn() });
}
function mpDefaultChaos(){
  return { chaosEnabled: true, sabotageEnabled: true, clashEnabled: true, wagerEnabled: true, bossEnabled: true, ownEnabled: ownSaved() };
}
function mpCustomBannerHtml(prefix){
  if (!activeCustomPack || !activeCustomPack.prompts || !activeCustomPack.prompts.length) return "";
  return `
    <div class="mp-custom-banner" id="${prefix}CustomBanner">
      <div>
        <div class="label" style="color:var(--gold)">Custom Pack Loaded</div>
        <div style="font-weight:700;margin-top:2px">${esc(activeCustomPack.title)} (${activeCustomPack.prompts.length} prompts)</div>
      </div>
      <button type="button" class="mp-back" id="${prefix}ClearCustom">Clear</button>
    </div>
  `;
}
function mpChaosTogglesHtml(prefix, st, rounds){
  const endless = mpIsEndless(rounds);
  const subOff = !st.chaosEnabled;
  const clashOn = !subOff && !!st.clashEnabled;
  return `
    <div class="mp-chaos-box">
      <label class="mp-toggle mp-chaos-master">
        <input type="checkbox" id="${prefix}ChaosMaster" ${st.chaosEnabled ? "checked" : ""}>
        <span><b>Party Chaos</b> (mines, ink, torpedoes, clashes, bets)</span>
      </label>
      <div class="mp-chaos-subs ${subOff ? "off" : ""}" id="${prefix}ChaosSubs">
        <label class="mp-toggle">
          <input type="checkbox" id="${prefix}Sabotage" ${st.sabotageEnabled ? "checked" : ""} ${subOff ? "disabled" : ""}>
          <span>Sub Sabotage (Sea Mines, Squid Ink, Torpedoes, Sonar Shield)</span>
        </label>
        <label class="mp-toggle">
          <input type="checkbox" id="${prefix}Clash" ${st.clashEnabled ? "checked" : ""} ${subOff ? "disabled" : ""}>
          <span>Duplicate Clash (same answers cancel to 0m)</span>
        </label>
        <label class="mp-toggle ${endless ? "dim" : ""}">
          <input type="checkbox" id="${prefix}Wager" ${st.wagerEnabled && !endless ? "checked" : ""} ${subOff || endless ? "disabled" : ""}>
          <span>Final Trench Wager (bet 0%, 25%, or 50% on final round${endless ? " - disabled in Endless" : ""})</span>
        </label>
      </div>
      ${endless ? `
        <label class="mp-toggle" style="margin-top:4px;border-top:1px solid rgba(79,216,255,.2);padding-top:8px">
          <input type="checkbox" id="${prefix}Boss" ${st.bossEnabled ? "checked" : ""}>
          <span>Endless Boss Rounds (2x depth and faster clock every 10th round)</span>
        </label>
      ` : ""}
      <label class="mp-toggle ${clashOn ? "dim" : ""}" style="margin-top:2px">
        <input type="checkbox" id="${prefix}Dup" ${!clashOn && st.dupPenalty ? "checked" : ""} ${clashOn ? "disabled" : ""}>
        <span>Classic Duplicate penalty (halve points${clashOn ? " - replaced by Clash" : ""})</span>
      </label>
    </div>
  `;
}
function wireMpChaosToggles(prefix, st, getRounds, onRerender){
  const m = $(prefix + "ChaosMaster");
  const sab = $(prefix + "Sabotage");
  const cl = $(prefix + "Clash");
  const wg = $(prefix + "Wager");
  const bs = $(prefix + "Boss");
  const dp = $(prefix + "Dup");
  if (m) m.onchange = e => {
    const on = !!e.target.checked;
    st.chaosEnabled = on;
    st.sabotageEnabled = on;
    st.clashEnabled = on;
    st.wagerEnabled = on;
    onRerender();
  };
  if (sab) sab.onchange = e => {
    st.sabotageEnabled = !!e.target.checked;
    st.chaosEnabled = !!(st.sabotageEnabled || st.clashEnabled || st.wagerEnabled);
    onRerender();
  };
  if (cl) cl.onchange = e => {
    st.clashEnabled = !!e.target.checked;
    st.chaosEnabled = !!(st.sabotageEnabled || st.clashEnabled || st.wagerEnabled);
    onRerender();
  };
  if (wg) wg.onchange = e => {
    st.wagerEnabled = !!e.target.checked;
    st.chaosEnabled = !!(st.sabotageEnabled || st.clashEnabled || st.wagerEnabled);
    onRerender();
  };
  if (bs) bs.onchange = e => { st.bossEnabled = !!e.target.checked; };
  if (dp) dp.onchange = e => { st.dupPenalty = !!e.target.checked; };
}

/* ---------- Arctic Christmas theme for multiplayer Christmas pools ---------- */
let mpXmasPool = null; // pool key of the multiplayer game currently on screen
function xmasMpTheme(poolKey){
  mpXmasPool = poolKey || null;
  mpAdPool = poolKey || null;
  mpSyncAfterDark();
  const on = poolKey === "christmas";
  try { if (typeof F.xmasThemeOn === "function") F.xmasThemeOn(on); } catch (e) {}
  try { if (on && typeof F.xmasMusic === "function") F.xmasMusic(true); } catch (e) {}
}
function xmasMpReveal(poolKey, entries){
  if (poolKey === "afterdark") {
    try {
      const T = adThemeApi(), A = adAudioApi();
      if (T && T.active) {
        const anyCorrect = (entries || []).some(e => e && e.pts > 0);
        if (anyCorrect) { if (T.spawnPartyBurst) T.spawnPartyBurst(); if (A && A.playPartyBurst) A.playPartyBurst(); }
        else { if (T.spawnHangover) T.spawnHangover(); if (A && A.playHangover) A.playHangover(); }
      }
    } catch (e) {}
    return;
  }
  if (poolKey !== "christmas") return;
  try {
    const anyCorrect = (entries || []).some(e => e && e.pts > 0);
    if (typeof F.xmasOutcome === "function") F.xmasOutcome(anyCorrect ? 1 : 0);
    if (typeof F.xmasSleigh === "function") F.xmasSleigh();
  } catch (e) {}
}
function xmasMpFinale(poolKey){
  mpAdPool = null;
  adSetTheme(false);
  if (poolKey !== "christmas") return;
  try {
    if (typeof F.xmasMusic === "function") F.xmasMusic(false);
    if (typeof F.xmasSleigh === "function") F.xmasSleigh();
  } catch (e) {}
}

/* ---------- inject multiplayer + TV styles ---------- */
const styleEl = document.createElement("style");
styleEl.id = "mpStyles";
styleEl.textContent = `
.mp-home{display:flex;flex-direction:column;gap:8px;padding:12px}
.mp-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.mp-grid .mp-tv-btn{grid-column:1/-1;border-color:var(--gold);color:var(--gold);font-size:15px;padding:14px}
.mp-grid .mp-live-btn{grid-column:1/-1}
#mpView{display:flex;flex-direction:column;gap:12px}
.mp-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.mp-head h2{font:700 20px var(--pixel);letter-spacing:.08em;color:#fff}
.mp-head-btns{display:flex;gap:8px;align-items:center}
.mp-back{padding:6px 10px;font-size:11px}
.mp-leave-bar{display:flex;justify-content:flex-end;position:sticky;top:6px;z-index:25;margin-bottom:-4px}
.mp-leave-bar button{background:rgba(7,16,40,.94);box-shadow:0 0 0 2px rgba(0,0,0,.35)}
.mp-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.mp-tabs button.active{background:#143068;border-color:var(--gold);color:var(--gold)}
.mp-field{display:flex;flex-direction:column;gap:5px}
.mp-field input[type="text"]{font:500 16px var(--mono);color:var(--ink);background:#040b1f;border:2px solid var(--rim);padding:10px 12px;width:100%}
.mp-pills{display:flex;flex-wrap:wrap;gap:6px}
.mp-pills button{flex:1;min-width:72px;padding:9px 8px;font-size:12px}
.mp-pills button.active{background:#143068;border-color:var(--gold);color:var(--gold)}
.mp-toggle{display:flex;align-items:center;gap:10px;cursor:pointer;font-size:13px;color:var(--ink);padding:4px 0}
.mp-toggle input{width:18px;height:18px;accent-color:var(--rim);cursor:pointer}
.mp-toggle.dim{opacity:.48}
.mp-chaos-box{display:flex;flex-direction:column;gap:4px;padding:10px 12px;background:rgba(4,11,31,.68);border:1px solid rgba(79,216,255,.38)}
.mp-chaos-master{border-bottom:1px solid rgba(79,216,255,.22);padding-bottom:8px;margin-bottom:4px;color:var(--gold)}
.mp-chaos-subs{display:flex;flex-direction:column;gap:2px;padding-left:10px;transition:opacity .15s}
.mp-chaos-subs.off{opacity:.42}
.mp-custom-banner{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;background:rgba(255,211,107,.1);border:2px solid var(--gold)}
.mp-badge.clash{border-color:#ff5c8a;color:#ff9ab8;background:rgba(120,16,44,.55)}
.mp-badge.wager-win{border-color:#34f59a;color:#34f59a;background:rgba(12,68,44,.55)}
.mp-badge.wager-loss{border-color:#ff5c8a;color:#ff9ab8;background:rgba(120,16,44,.55)}
.mp-badge.boss{border-color:#ffd36b;color:#ffd36b;background:rgba(120,24,18,.7)}
.mp-sab-log{display:flex;flex-direction:column;gap:4px;margin-top:8px;padding:8px 10px;background:rgba(4,11,31,.75);border:1px solid rgba(79,216,255,.35);font-size:12px;color:#d6f5ff}
.mp-row{display:flex;align-items:center;gap:10px}
.mp-swatch{width:14px;height:14px;flex:0 0 14px;border:2px solid rgba(255,255,255,.55)}
.mp-code-box{text-align:center;padding:14px;background:rgba(4,11,31,.88);border:2px solid var(--gold)}
.mp-code{font:700 clamp(38px,9vw,64px)/1 var(--pixel);letter-spacing:.22em;color:var(--gold);margin:6px 0}
.mp-qr-wrap{display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:8px}
.mp-qr-wrap canvas{background:#fff;padding:10px;border:3px solid var(--rim);image-rendering:pixelated;max-width:210px;width:100%;height:auto}
.mp-players{display:flex;flex-direction:column;gap:6px}
.mp-player{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;background:rgba(4,11,31,.88);border:1px solid #23417a}
.mp-player-l{display:flex;align-items:center;gap:8px;min-width:0}
.mp-player-name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mp-badge{font:700 10px var(--pixel);letter-spacing:.1em;padding:3px 6px;border:1px solid var(--rim);color:var(--rim);text-transform:uppercase;white-space:nowrap}
.mp-badge.vote{border-color:var(--gold);color:var(--gold)}
.mp-ballot{display:flex;flex-direction:column;gap:10px}
.mp-vote-card{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:56px;padding:12px 14px;text-align:left;font:600 17px/1.3 var(--mono);letter-spacing:0;text-transform:none;white-space:normal;overflow-wrap:anywhere;color:var(--ink);background:#040b1f;border:2px solid var(--rim)}
.mp-vote-card em{flex:none;font:700 10px var(--pixel);letter-spacing:.1em;text-transform:uppercase;color:var(--dim)}
.mp-vote-card[disabled]{opacity:.5}
.mp-vote-card.show[disabled]{opacity:1}
.mp-vote-card.picked,.mp-vote-card.picked[disabled]{opacity:1;border-color:var(--gold);color:var(--gold)}
.mp-badge.done{border-color:#34f59a;color:#34f59a}
.mp-badge.dup{border-color:var(--pink);color:var(--pink)}
.mp-badge.relay{border-color:#34f59a;color:#34f59a;background:rgba(52,245,154,.08)}
.tb-board{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tb-side{padding:10px 12px;background:rgba(4,11,31,.92);border:2px solid #2b4a80;display:flex;flex-direction:column;gap:3px}
.tb-side.red{border-color:#ff4d5a;box-shadow:inset 0 0 18px rgba(255,77,90,.16)}
.tb-side.blue{border-color:#3aa8ff;box-shadow:inset 0 0 18px rgba(58,168,255,.16)}
.tb-side .tb-name{font:700 12px var(--pixel);letter-spacing:.12em;text-transform:uppercase}
.tb-side.red .tb-name{color:#ff6b76}
.tb-side.blue .tb-name{color:#66beff}
.tb-side .tb-depth{font:700 clamp(20px,4vw,28px) var(--pixel);color:#fff}
.tb-side .tb-meta{font-size:11px;color:var(--dim)}
.tb-badge{display:inline-block;font:700 9px var(--pixel);letter-spacing:.1em;padding:2px 5px;border:1px solid;margin-left:4px;vertical-align:middle}
.tb-badge.red{color:#ff6b76;border-color:#ff4d5a;background:rgba(255,77,90,.15)}
.tb-badge.blue{color:#66beff;border-color:#3aa8ff;background:rgba(58,168,255,.15)}
.tb-switch{padding:5px 8px;font-size:10px;border-color:#4fd8ff;color:#bfeaff}
.mp-badge.ctrl{border-color:var(--gold);color:var(--gold)}
.mp-msg{font-size:13px;color:var(--dim)}
.mp-err{font-size:13px;color:var(--pink);background:rgba(255,92,138,.12);border:1px solid var(--pink);padding:10px}
.mp-handoff{text-align:center;padding:24px 16px;display:flex;flex-direction:column;align-items:center;gap:14px}
.mp-handoff .big-name{font:700 clamp(26px,7vw,38px)/1.1 var(--pixel);letter-spacing:.06em}
.mp-reveal-list{display:flex;flex-direction:column;gap:6px}
.mp-rev-item{display:grid;grid-template-columns:14px 1fr auto;gap:10px;align-items:center;padding:10px;background:rgba(4,11,31,.9);border:1px solid #23417a}
.mp-rev-item .ans-line{font-size:13px;color:var(--dim)}
.mp-rev-item .ans-line b{color:var(--ink)}
.mp-rev-item .gain{font:700 16px var(--pixel);text-align:right}
.mp-podium{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.mp-pod-card{padding:14px;background:rgba(4,11,31,.92);border:2px solid #23417a;text-align:center;display:flex;flex-direction:column;gap:4px;align-items:center}
.mp-pod-card.first{border-color:var(--gold)}
.mp-pod-rank{font:700 12px var(--pixel);color:var(--dim)}
.mp-pod-card.first .mp-pod-rank{color:var(--gold)}
.mp-pod-depth{font:700 22px var(--pixel);color:#fff}
.mp-compare{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}
.mp-compare-box{padding:10px;background:rgba(4,11,31,.92);border:1px solid #23417a;text-align:center}
.mp-compare-box .v{font:700 24px var(--pixel);margin-top:4px}
.mp-compare-verdict{font:700 16px var(--pixel);letter-spacing:.1em;text-align:center;padding:8px;margin-top:8px;border:2px solid var(--rim)}
.mp-compare-verdict.win{border-color:#34f59a;color:#34f59a}
.mp-compare-verdict.loss{border-color:var(--pink);color:var(--pink)}
.mp-compare-verdict.tie{border-color:var(--gold);color:var(--gold)}
.mp-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.mp-actions .wide{grid-column:1/-1}
.mp-ctrl-bar{display:flex;flex-direction:column;gap:8px;margin-top:8px}
/* True 16:9 widescreen living-room TV layout */
.mp-react{--rc:var(--rim);border-color:var(--rc)}
.mp-react .label{color:var(--rc);margin-bottom:8px}
.mp-react-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.mp-react-grid button{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:64px;padding:8px 4px;border-color:var(--rc);font:600 12px/1.2 var(--mono);letter-spacing:0;text-transform:none;touch-action:manipulation}
.mp-react-grid button .e{font-size:26px;line-height:1}
.mp-react-grid button .n{position:absolute;top:3px;right:6px;font:700 11px var(--pixel);color:var(--rc)}
.mp-react-grid button:active{background:var(--rc);color:#040b1f}
#mpReactFx{position:fixed;inset:0;z-index:60;pointer-events:none;overflow:hidden}
.mp-react-pop{position:absolute;bottom:14%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:2px;text-align:center;animation:mpReactUp 2.6s ease-out both}
.mp-react-pop .e{font-size:46px;line-height:1.1}
.mp-react-pop .t{font:700 12px/1.3 var(--mono);color:#fff;background:rgba(4,11,31,.88);border:2px solid var(--pc,#fff);padding:2px 7px;white-space:nowrap}
body.tv-mode .mp-react-pop .e{font-size:clamp(60px,7vw,110px)}
body.tv-mode .mp-react-pop .t{font-size:clamp(15px,1.5vw,24px)}
@keyframes mpReactUp{0%{opacity:0;transform:translate(-50%,40px) scale(.4)}12%{opacity:1;transform:translate(-50%,0) scale(1.15)}20%{transform:translate(-50%,-14px) scale(1)}75%{opacity:1}100%{opacity:0;transform:translate(-50%,-46vh) scale(1)}}
body.tv-mode #app{max-width:min(1400px,96vw);padding:14px 20px 24px}
body.tv-mode .panel{background:rgba(7,16,40,.82)}
.tv-layout{display:grid;grid-template-columns:1fr;gap:14px}
@media (min-width:860px){
  body.tv-mode .tv-layout{grid-template-columns:1.45fr 1fr;align-items:start}
  body.tv-mode .tv-prompt{font-size:clamp(24px,3vw,40px)!important;line-height:1.25!important}
  body.tv-mode .tv-secs{font-size:clamp(28px,3.5vw,48px)!important}
  body.tv-mode .mp-code{font-size:clamp(48px,6vw,84px)}
  body.tv-mode .mp-qr-wrap canvas{max-width:260px}
  body.tv-mode .mp-player{padding:11px 14px;font-size:17px}
  body.tv-mode .mp-rev-item{padding:13px 14px;font-size:17px}
  body.tv-mode .mp-rev-item .gain{font-size:22px}
  body.tv-mode .mp-pod-depth{font-size:30px}
}
`;
document.head.appendChild(styleEl);

/* ---------- helpers ---------- */
function esc(s){
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function baseUrl(){
  if (location.protocol === "file:") return "https://whittford-inc.github.io/fathom/";
  return location.origin + location.pathname;
}
function makeRoomCode(){
  let out = "";
  for (let i = 0; i < 4; i++) out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return out;
}
async function copyText(text, btn, doneLabel){
  const orig = btn ? btn.textContent : "";
  let ok = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch (e) {}
  if (!ok) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand("copy");
      document.body.removeChild(ta);
    } catch (e) {}
  }
  if (btn) {
    btn.textContent = ok ? (doneLabel || "Copied!") : "Copy failed";
    setTimeout(() => { if (btn) btn.textContent = orig; }, 1800);
  }
  return ok;
}
function b64uEncode(obj){
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64uDecode(str){
  try {
    let b64 = str.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (e) { return null; }
}
function getSavedName(){
  return F.store("fathom-player-name") || "";
}
function saveName(name){
  const clean = (name || "").trim().slice(0, 18);
  if (clean) F.store("fathom-player-name", clean);
  return clean;
}
function applyDuplicatePenalty(entries, enabled){
  const counts = new Map();
  if (enabled) {
    entries.forEach(e => {
      if (e.answerName && e.pts > 0) counts.set(e.answerName, (counts.get(e.answerName) || 0) + 1);
    });
  }
  return entries.map(e => {
    const isDup = enabled && e.answerName && e.pts > 0 && (counts.get(e.answerName) || 0) >= 2;
    const finalPts = isDup ? Math.round(e.pts / 2) : e.pts;
    return Object.assign({}, e, { origPts: e.pts, pts: finalPts, dup: !!isDup });
  });
}
/* ---------- Reactions (Live Room): each deck has its own set, shown on the reveal and the podium ---------- */
const REACTIONS = {
  general:   { color: "#4fd8ff", set: [["\u{1F93F}", "Deep!"], ["\u{1F9E0}", "Big brain"], ["\u{1F988}", "Savage"], ["\u{1F419}", "Weird one"], ["\u{1F41F}", "Small fry"], ["\u2693\uFE0F", "Dead weight"]] },
  medical:   { color: "#34f59a", set: [["\u{1FA7A}", "Healthy!"], ["\u{1F9E0}", "Paging Dr. Genius"], ["\u{1F489}", "Stat!"], ["\u{1F691}", "Call 911"], ["\u{1F48A}", "Take two"], ["\u{1F480}", "Flatlined"]] },
  ent:       { color: "#ff934f", set: [["\u{1F50A}", "Loud & clear"], ["\u{1F443}", "Sniffed it out"], ["\u{1F62E}", "Say ahh"], ["\u{1F442}", "Say what?"], ["\u{1F927}", "Bless you"], ["\u{1F637}", "Hard to swallow"]] },
  cyber:     { color: "#5dff7a", set: [["\u{1F4A5}", "Zero-day!"], ["\u{1F513}", "Pwned"], ["\u{1F6E1}\uFE0F", "Blocked"], ["\u{1F3A3}", "Got phished"], ["\u{1F6A8}", "False positive"], ["\u{1F916}", "404 brain"]] },
  christmas: { color: "#ff6b76", set: [["\u{1F381}", "Nice list"], ["\u{1F608}", "Naughty list"], ["\u{1F98C}", "Sleighed it"], ["\u{1F385}", "Ho ho ho"], ["\u26C4\uFE0F", "Snow way"], ["\u{1F976}", "Ice cold"]] },
};
const REACT_GAP = 500, REACT_BATCH = 350, REACT_MAX_POPS = 24;
function reactPool(){ return (LR.settings && LR.settings.poolKey) || "general"; }
function reactSet(){
  const T = reactPool() === "afterdark" ? window.FathomAfterDarkReactions : null;
  return T || REACTIONS[reactPool()] || REACTIONS.general;
}
function reactOpen(){ return LR.phase === "reveal" || LR.phase === "podium"; }
function reactBarHtml(){
  const r = reactSet();
  return `
    <div class="panel mp-react" id="mpReact" style="--rc:${r.color}">
      <div class="label">React</div>
      <div class="mp-react-grid">
        ${r.set.map((x, i) => `<button type="button" data-react="${i}" aria-label="React: ${esc(x[1])}"><span class="e" aria-hidden="true">${x[0]}</span><span>${esc(x[1])}</span><span class="n num"></span></button>`).join("")}
      </div>
    </div>`;
}
function wireReactBar(){
  LR.reactCount = {};
  document.querySelectorAll("#mpReact button[data-react]").forEach(b => {
    b.onclick = () => {
      const now = Date.now(), k = +b.dataset.react;
      if (!reactOpen() || now - (LR.reactAt || 0) < REACT_GAP) return;
      LR.reactAt = now;
      try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {}
      if (LR.role === "client") {
        showReaction(k, LR.myId);
        try { LR.hostConn.send({ type: "react", k }); } catch (e) {}
      } else hostReact("host", k);
    };
  });
}
function showReaction(k, id){
  const x = reactSet().set[k], pl = LR.players.find(q => q.id === id);
  if (!x || !pl) return;
  const c = LR.reactCount || (LR.reactCount = {});
  c[k] = (c[k] || 0) + 1;
  const n = document.querySelector('#mpReact button[data-react="' + k + '"] .n');
  if (n) n.textContent = c[k];
  let fx = $("mpReactFx");
  if (!fx) { fx = document.createElement("div"); fx.id = "mpReactFx"; fx.setAttribute("aria-hidden", "true"); document.body.appendChild(fx); }
  while (fx.children.length >= REACT_MAX_POPS) fx.firstChild.remove();
  const el = document.createElement("div");
  el.className = "mp-react-pop";
  el.style.left = (22 + Math.random() * 56) + "%";
  el.style.setProperty("--pc", pl.color);
  el.innerHTML = `<span class="e">${x[0]}</span><span class="t">${esc(pl.name)}: ${esc(x[1])}</span>`;
  fx.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}
// The host checks each tap, then sends them out in small batches so a busy room does not flood the relay.
function hostReact(id, k){
  if (!reactOpen() || !Number.isInteger(k) || !reactSet().set[k] || !LR.players.some(q => q.id === id)) return;
  const at = LR.reactLast || (LR.reactLast = {}), now = Date.now();
  if (now - (at[id] || 0) < REACT_GAP * 0.6) return;
  at[id] = now;
  showReaction(k, id);
  const room = LR;
  (room.reactQueue || (room.reactQueue = [])).push([id, k]);
  if (room.reactTimer) return;
  room.reactTimer = setTimeout(() => {
    const r = room.reactQueue; room.reactQueue = []; room.reactTimer = null;
    if (room === LR && reactOpen()) broadcast({ type: "react", r });
  }, REACT_BATCH);
}
/* ---------- Voting (optional, 3+ players): 20% depth, 80% share of the votes ---------- */
const VOTE_MIN = 3, VOTE_DEPTH = 0.2, VOTE_MS = 30000;
function voteToggleHtml(prefix, st, count){
  const off = typeof count === "number" && count < VOTE_MIN;
  return `
    <div class="mp-chaos-box">
      <label class="mp-toggle ${off ? "dim" : ""}">
        <input type="checkbox" id="${prefix}Vote" ${st.voteEnabled && !off ? "checked" : ""} ${off ? "disabled" : ""}>
        <span><b>Vote on the best answer</b> (votes count 80%, depth 20%${off ? " - pick 3 or more players" : typeof count === "number" ? "" : ", starts once 3 divers are in"})</span>
      </label>
    </div>`;
}
function wireVoteToggle(prefix, st){
  if ($(prefix + "Vote")) $(prefix + "Vote").onchange = e => { st.voteEnabled = !!e.target.checked; };
}
// One card per different answer. Clashed and missing answers are already worth 0m, so they stay off the ballot.
function voteCards(entries){
  const cards = [];
  entries.forEach(e => {
    if (!e.answerName || e.clashed) return;
    const c = cards.find(x => x.name.toLowerCase() === e.answerName.toLowerCase());
    if (c) c.owners.push(e.id); else cards.push({ name: e.answerName, owners: [e.id] });
  });
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards;
}
// Card numbers a player may not pick: their own, plus a teammate's in Team Battle.
function voteBlocked(cards, voter, players){
  const mates = voter.team ? players.filter(x => x.team === voter.team).map(x => x.id) : [];
  return cards.map((c, i) => c.owners.includes(voter.id) || c.owners.some(o => mates.includes(o)) ? i : -1).filter(i => i >= 0);
}
function voteCanPick(cards, voter, players){ return voteBlocked(cards, voter, players).length < cards.length; }
// votes: Map of voter id -> card number
function applyVotes(entries, cards, votes, players){
  if (!cards || !cards.length || (cards.length > 1 && !votes.size)) return entries; // nobody voted: plain depth scoring
  entries.forEach(e => {
    const k = cards.findIndex(c => c.owners.includes(e.id));
    if (k < 0) return;
    let got = 0, of = 0;
    votes.forEach((v, id) => {
      const voter = players.find(x => x.id === id);
      if (!voter || voteBlocked(cards, voter, players).includes(k)) return; // could not have voted for this one
      of++; if (v === k) got++;
    });
    const share = cards.length === 1 ? 1 : of ? got / of : 0;
    if (typeof e.origPts !== "number") e.origPts = e.pts;
    e.votes = got; e.voteOf = of; e.voteDepth = e.pts;
    if (e.own) { // own answers: all or nothing. Every vote (at least 2) makes it 1,000m
      if (cards.length > 1 && of >= 2 && got === of) { e.pts = OWN_MAX_PTS; e.unanimous = true; }
      return;
    }
    e.pts = Math.round(e.pts * VOTE_DEPTH + 100 * share * (1 - VOTE_DEPTH));
  });
  return entries;
}
function voteBadgeHtml(e){
  const own = e.own ? '<span class="mp-badge">OWN ANSWER</span> ' : "";
  if (typeof e.votes !== "number") return own;
  return own + (e.unanimous ? '<span class="mp-badge done">UNANIMOUS!</span> ' : "") + `<span class="mp-badge vote">${e.voteOf ? e.votes + " OF " + e.voteOf + " VOTES" : "ONLY ANSWER"}</span>`;
}
function voteListHtml(cards, blocked){
  return `<div class="mp-ballot">${cards.map((c, i) => `
    <button type="button" class="mp-vote-card" data-vote="${i}" ${blocked === null || blocked.includes(i) ? "disabled" : ""}>
      <span>${esc(c.name)}</span>${blocked && blocked.includes(i) ? "<em>" + (isTeamBattle() ? "Your team" : "Yours") + "</em>" : ""}
    </button>`).join("")}</div>`;
}
// Taps are ignored for a moment so a double tap on the last screen can't cast a vote.
function wireBallot(onPick){
  const ready = performance.now() + 350;
  let used = false;
  document.querySelectorAll("#mpView .mp-vote-card:not([disabled])").forEach(b => {
    b.onclick = () => {
      if (used || performance.now() < ready) return;
      used = true;
      b.classList.add("picked");
      document.querySelectorAll("#mpView .mp-vote-card").forEach(x => { x.disabled = true; });
      onPick(+b.getAttribute("data-vote"));
    };
  });
}
function voteCountdown(ms, isLive, onEnd){
  const end = performance.now() + ms;
  (function step(){
    if (!isLive()) return;
    const left = Math.max(0, end - performance.now());
    if ($("mpVoteSecs")) $("mpVoteSecs").textContent = Math.ceil(left / 1000);
    if (left <= 0) { if (onEnd) onEnd(); return; }
    mpSetTimeout(step, 250);
  })();
}
function wireFullscreenBtn(btn){
  if (!btn) return;
  const update = () => { btn.textContent = document.fullscreenElement ? "Exit fullscreen" : "Fullscreen"; };
  update();
  btn.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    } catch (e) {}
    update();
  };
}

/* ---------- pure-JS QR Code generator (Byte mode, ECC Level M, Versions 1-10) ---------- */
const QR = (function(){
  const SPECS = [
    null,
    [26, 10, 1, 16, 0, 0, []],
    [44, 16, 1, 28, 0, 0, [6,18]],
    [70, 26, 1, 44, 0, 0, [6,22]],
    [100, 18, 2, 32, 0, 0, [6,26]],
    [134, 24, 2, 43, 0, 0, [6,30]],
    [172, 16, 4, 27, 0, 0, [6,34]],
    [196, 18, 4, 31, 0, 0, [6,22,38]],
    [242, 22, 2, 38, 2, 39, [6,24,42]],
    [292, 22, 3, 36, 2, 37, [6,26,46]],
    [346, 26, 4, 43, 1, 44, [6,28,50]],
  ];
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = x; LOG[x] = i;
    x <<= 1; if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  function gfMul(a, b){ return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]]; }
  function rsGenPoly(deg){
    let p = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(p.length + 1).fill(0);
      const root = EXP[i];
      for (let j = 0; j < p.length; j++) {
        next[j] ^= p[j];
        next[j + 1] ^= gfMul(p[j], root);
      }
      p = next;
    }
    return p;
  }
  function rsEncode(data, ecLen){
    const gen = rsGenPoly(ecLen);
    const out = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ out[0];
      for (let j = 0; j < ecLen - 1; j++) out[j] = out[j + 1];
      out[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) out[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return out;
  }
  function encode(text){
    const bytes = new TextEncoder().encode(text);
    let ver = 1;
    for (; ver <= 10; ver++) {
      const sp = SPECS[ver];
      const cap = sp[2] * sp[3] + sp[4] * sp[5];
      const hdrBytes = ver < 10 ? 2 : 3;
      if (bytes.length + hdrBytes <= cap) break;
    }
    if (ver > 10) ver = 10;
    const sp = SPECS[ver];
    const dataCap = sp[2] * sp[3] + sp[4] * sp[5];
    const bits = [];
    const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    pushBits(0b0100, 4);
    pushBits(bytes.length, ver < 10 ? 8 : 16);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
    const maxBits = dataCap * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    const data = new Uint8Array(dataCap);
    let di = 0;
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      data[di++] = b;
    }
    for (let pad = 0; di < dataCap; pad++) data[di++] = (pad % 2 === 0) ? 0xEC : 0x11;

    const blocks = [], ecs = [];
    let offset = 0;
    for (let b = 0; b < sp[2]; b++) {
      const blk = data.slice(offset, offset + sp[3]); offset += sp[3];
      blocks.push(blk); ecs.push(rsEncode(blk, sp[1]));
    }
    for (let b = 0; b < sp[4]; b++) {
      const blk = data.slice(offset, offset + sp[5]); offset += sp[5];
      blocks.push(blk); ecs.push(rsEncode(blk, sp[1]));
    }
    const codewords = [];
    const maxDataLen = Math.max(sp[3], sp[5]);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < blocks.length; b++) if (i < blocks[b].length) codewords.push(blocks[b][i]);
    }
    for (let i = 0; i < sp[1]; i++) {
      for (let b = 0; b < ecs.length; b++) codewords.push(ecs[b][i]);
    }

    const size = ver * 4 + 17;
    const mat = Array.from({ length: size }, () => new Int8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
    const setF = (r, c, v) => { if (r >= 0 && r < size && c >= 0 && c < size) { mat[r][c] = v ? 1 : 0; isFunc[r][c] = 1; } };

    const finder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
        const rr = r0 + r, cc = c0 + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const on = (r >= 0 && r <= 6 && c >= 0 && c <= 6) && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setF(rr, cc, on);
      }
    };
    finder(0, 0); finder(0, size - 7); finder(size - 7, 0);

    const ac = sp[6];
    for (let i = 0; i < ac.length; i++) for (let j = 0; j < ac.length; j++) {
      const r0 = ac[i], c0 = ac[j];
      if ((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === size - 7) || (r0 === size - 7 && c0 === 6)) continue;
      for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) {
        setF(r0 + r, c0 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
      }
    }

    for (let i = 8; i < size - 8; i++) {
      setF(6, i, i % 2 === 0);
      setF(i, 6, i % 2 === 0);
    }
    setF(size - 8, 8, 1);
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) isFunc[8][i] = 1;
      if (!isFunc[i][8]) isFunc[i][8] = 1;
    }
    for (let i = 0; i < 8; i++) {
      isFunc[8][size - 1 - i] = 1;
      isFunc[size - 1 - i][8] = 1;
    }
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      const vbits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = (vbits >>> i) & 1;
        const a = size - 11 + (i % 3), b = Math.floor(i / 3);
        setF(a, b, bit); setF(b, a, bit);
      }
    }

    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      const upward = ((right + 1) & 2) === 0;
      for (let step = 0; step < size; step++) {
        const r = upward ? (size - 1 - step) : step;
        for (let lr = 0; lr < 2; lr++) {
          const c = right - lr;
          if (!isFunc[r][c]) {
            const v = bitIdx < totalBits ? ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) : 0;
            mat[r][c] = v;
            bitIdx++;
          }
        }
      }
    }

    const mask = 0;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (!isFunc[r][c] && ((r + c) % 2 === 0)) mat[r][c] ^= 1;
    }
    const fmtData = (0b00 << 3) | mask;
    let rem = fmtData;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const fmtBits = ((fmtData << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) mat[8][i] = (fmtBits >>> (14 - i)) & 1;
    mat[8][7] = (fmtBits >>> 8) & 1;
    mat[8][8] = (fmtBits >>> 7) & 1;
    mat[7][8] = (fmtBits >>> 6) & 1;
    for (let i = 9; i < 15; i++) mat[14 - i][8] = (fmtBits >>> (14 - i)) & 1;
    for (let i = 0; i < 8; i++) mat[8][size - 1 - i] = (fmtBits >>> i) & 1;
    for (let i = 8; i < 15; i++) mat[size - 15 + i][8] = (fmtBits >>> i) & 1;

    return { size, mat };
  }
  function draw(canvas, text, scale){
    const qr = encode(text);
    const qz = 4;
    const sc = scale || 6;
    const dim = (qr.size + qz * 2) * sc;
    canvas.width = dim;
    canvas.height = dim;
    const c = canvas.getContext("2d");
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, dim, dim);
    c.fillStyle = "#06112b";
    for (let r = 0; r < qr.size; r++) {
      for (let col = 0; col < qr.size; col++) {
        if (qr.mat[r][col]) c.fillRect((col + qz) * sc, (r + qz) * sc, sc, sc);
      }
    }
    return qr;
  }
  return { encode, draw };
})();

/* ---------- PeerJS loader ---------- */
let peerLoadPromise = null;
function ensurePeerJS(){
  if (typeof window.Peer !== "undefined") return Promise.resolve(window.Peer);
  if (peerLoadPromise) return peerLoadPromise;
  peerLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-peerjs]');
    const timer = setTimeout(() => {
      peerLoadPromise = null;
      reject(new Error("Timed out loading PeerJS signaling library. Check your network connection or try Pass & Play / Challenge Links."));
    }, 8000);
    const done = () => {
      clearTimeout(timer);
      if (typeof window.Peer !== "undefined") resolve(window.Peer);
      else { peerLoadPromise = null; reject(new Error("PeerJS loaded but Peer constructor was unavailable.")); }
    };
    const fail = () => {
      clearTimeout(timer);
      peerLoadPromise = null;
      reject(new Error("Could not load PeerJS (network may block unpkg.com). Pass & Play and Challenge Links work without a server."));
    };
    if (existing) {
      existing.addEventListener("load", done, { once: true });
      existing.addEventListener("error", fail, { once: true });
      return;
    }
    const sc = document.createElement("script");
    sc.src = "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js";
    sc.setAttribute("data-peerjs", "1");
    sc.onload = done;
    sc.onerror = fail;
    document.head.appendChild(sc);
  });
  return peerLoadPromise;
}

/* ---------- shared multiplayer view lifecycle ---------- */
let activeTimers = [];
let activeRaf = 0;
function clearMpTimers(){
  activeTimers.forEach(id => { clearTimeout(id); clearInterval(id); });
  activeTimers = [];
  if (activeRaf) { cancelAnimationFrame(activeRaf); activeRaf = 0; }
}
function mpSetTimeout(fn, ms){ const id = setTimeout(fn, ms); activeTimers.push(id); return id; }

/* Sound hooks (safe no-ops if sound.js is missing) */
function sfx(name, ...args){
  try { const S0 = window.FathomSound; if (S0 && typeof S0[name] === "function") S0[name](...args); } catch (e) {}
}
let mpLastTickSec = -1;
function mpCountdownTick(left){
  const s = Math.ceil(left / 1000);
  if (s !== mpLastTickSec) {
    if (s >= 1 && s <= 5 && mpLastTickSec !== -1) sfx("tick", s <= 2);
    mpLastTickSec = s;
  }
}

/* Every multiplayer screen gets a visible Surface / Leave control so nobody is stuck mid-round. */
const LEAVE_RE = /surface|leave|close room|end game/i;
function ensureMpLeave(){
  const v = $("mpView");
  if (!v) return;
  const has = [...v.querySelectorAll("button")].some(b => LEAVE_RE.test(b.textContent || ""));
  if (has) return;
  const bar = document.createElement("div");
  bar.className = "mp-leave-bar";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "mp-back";
  btn.id = "mpLeaveNow";
  btn.textContent = LR && LR.role === "client" ? "Leave room" : "Surface / Leave";
  btn.setAttribute("aria-label", "Leave this game and return to the home screen");
  btn.onclick = surfaceFromMatch;
  bar.appendChild(btn);
  v.insertBefore(bar, v.firstChild);
}
function enterMpView(html, showHud){
  clearMpTimers();
  const v = $("mpView");
  v.innerHTML = html;
  ensureMpLeave();
  F.show("mpView");
  if (v.querySelector("#mpAnswer")) { mpLastTickSec = -1; sfx("ping"); }
  $("hud").hidden = !showHud;
  window.scrollTo(0, 0);
}

let LR = {
  role: null, peer: null, conns: new Map(), hostConn: null,
  code: "", settings: null, players: [], order: [], roundIdx: 0,
  submissions: new Map(), myId: null, phase: "idle",
};

function cleanupLiveRoom(){
  clearMpTimers();
  document.body.classList.remove("tv-mode");
  if (LR.peer) {
    try { LR.peer.destroy(); } catch (e) {}
  }
  LR = { role: null, peer: null, conns: new Map(), hostConn: null, code: "", settings: null, players: [], order: [], roundIdx: 0, submissions: new Map(), myId: null, phase: "idle" };
}

function exitToHome(){
  PP = null;
  mpAdPool = null;
  adSetTheme(false);
  mpClearAutocompleteLock();
  try { if (P()) P().setActiveState(null); } catch (e) {}
  cleanupLiveRoom();
  F.setMultiSubs(null);
  F.goHome();
}

/* ---------- Endless multiplayer ----------
   rounds === 0 means Endless: prompts shuffle and loop with no fixed end, labels show "Round N",
   and Surface ends the match with the final standings once at least 1 round is complete. */
function mpIsEndless(rounds){ return !rounds || rounds === "endless"; }
function mpRoundText(idx, rounds){ return mpIsEndless(rounds) ? "Round " + (idx + 1) : "Prompt " + (idx + 1) + " / " + rounds; }
function mpRevealText(idx, rounds){ return "Round " + (idx + 1) + (mpIsEndless(rounds) ? "" : " / " + rounds) + " reveal"; }
function mpRoundsText(rounds){ return mpIsEndless(rounds) ? "Endless" : rounds + " prompts"; }
function mpBuildOrder(pool, rounds){
  const all = F.shufflePool(Math.random, pool);
  return mpIsEndless(rounds) ? all : all.slice(0, rounds);
}
const MP_ROUND_PILLS = [5, 7, 10].map(n => ({ r: n, label: n + " prompts" })).concat([{ r: 0, label: "Endless" }]);
function mpPillsHtml(rounds){
  return MP_ROUND_PILLS.map(o => '<button type="button" data-r="' + o.r + '" class="' + (o.r === rounds ? "active" : "") + '">' + o.label + "</button>").join("");
}
function ppCompletedRounds(){
  if (!PP) return 0;
  return PP.roundIdx + (PP.phase === "reveal" ? 1 : 0);
}
function lrCompletedRounds(){
  if (!LR) return 0;
  if (LR.phase === "podium") return LR.roundIdx + 1;
  return LR.roundIdx + (LR.phase === "reveal" ? 1 : 0);
}
function surfaceFromMatch(){
  // Endless match with at least 1 completed round: Surface shows the final standings instead of leaving
  try {
    if (PP && mpIsEndless(PP.rounds) && PP.phase !== "podium" && ppCompletedRounds() >= 1) {
      PP.phase = "podium";
      PP.phase = "podium";
      showPodium(PP.players, "Pass & play complete", () => {
        const fresh = PP.players.map(pl => Object.assign({}, pl, { pts: 0, bestAns: "", bestPts: 0 }));
        startPassGame({ players: fresh, poolKey: PP.poolKey, rounds: PP.rounds, dupPenalty: PP.dupPenalty, voteEnabled: PP.voteEnabled, ownEnabled: PP.ownEnabled });
      });
      return;
    }
    if (LR && LR.role === "host" && LR.settings && mpIsEndless(LR.settings.rounds) && LR.phase !== "podium" && LR.phase !== "lobby" && lrCompletedRounds() >= 1) {
      clearMpTimers();
      LR.phase = "podium";
      const finalStandings = publicPlayers();
      broadcast({ type: "podium", players: finalStandings, controllerId: controllerId() });
      showPodium(LR.players, "TV Room " + LR.code + " · Dive complete", hostStartNewDive, { isTv: LR.settings.displayMode === "tv", teamBattle: !!LR.settings.teamBattle });
      return;
    }
  } catch (e) {}
  exitToHome();
}

F.onGoHome = () => {
  clearMpTimers();
  mpAdPool = null;
  adSetTheme(false);
  mpClearAutocompleteLock();
  try { if (P()) P().setActiveState(null); } catch (e) {}
  document.body.classList.remove("tv-mode");
  F.setMultiSubs(null);
};

/* ========================================================================
   MODE 2: CHALLENGE LINK MODE (Async "Challenge a friend")
   ======================================================================== */
function makeChallengeUrl(poolKey, seed, name, depthMeters){
  const payload = { v: 1, s: seed, p: poolKey };
  if (name) payload.n = name.slice(0, 18);
  if (typeof depthMeters === "number" && isFinite(depthMeters)) payload.d = Math.round(depthMeters);
  return baseUrl() + "?challenge=" + b64uEncode(payload);
}

function parseChallengeToken(tok){
  const d = b64uDecode(tok);
  if (!d || typeof d.s !== "number" || !POOLS[d.p] || d.p === "afterdark") return null;
  return {
    seed: d.s >>> 0,
    pool: d.p,
    name: typeof d.n === "string" ? d.n.slice(0, 18) : "",
    depth: typeof d.d === "number" && isFinite(d.d) ? Math.round(d.d) : null,
  };
}

function openChallengeSetup(){
  let poolKey = "general";
  let seed = (Math.floor(Math.random() * 2147483646) + 1) >>> 0;
  const savedName = getSavedName();

  enterMpView(`
    <div class="panel">
      <div class="mp-head">
        <h2>Challenge a friend</h2>
        <button class="mp-back" id="mpBackHome">Surface</button>
      </div>
      <p class="mp-msg" style="margin:8px 0 0">Lock in 7 prompts with a shared seed. Play first to bake your score into the link, or share a blank challenge right away.</p>
    </div>
    <div class="panel" style="display:flex;flex-direction:column;gap:12px">
      <div class="mp-field">
        <label class="label" for="chalName">Your name (optional)</label>
        <input id="chalName" type="text" maxlength="18" placeholder="Captain" value="${esc(savedName)}">
      </div>
      <div class="mp-field">
        <span class="label">Question pool</span>
        <div class="mp-pills" id="chalPools">
          ${Object.keys(POOLS).filter(k => k !== "afterdark").map(k => `<button type="button" data-pool="${k}" class="${k === poolKey ? "active" : ""}">${esc(POOLS[k].label)}</button>`).join("")}
        </div>
      </div>
      <div class="mp-actions">
        <button class="big wide" id="chalPlayFirst">&#9660; Play now &amp; share with my score &#9660;</button>
        <button class="wide" id="chalCopyBlank">Copy blank challenge link</button>
      </div>
    </div>
  `, false);

  $("mpBackHome").onclick = exitToHome;
  $("chalPools").querySelectorAll("button").forEach(b => {
    b.onclick = () => {
      poolKey = b.getAttribute("data-pool");
      $("chalPools").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
    };
  });
  $("chalPlayFirst").onclick = () => {
    const nm = saveName($("chalName").value);
    F.startSeeded(poolKey, seed, { creatorMode: true, name: nm, pool: poolKey, seed, targetDepth: null });
  };
  $("chalCopyBlank").onclick = () => {
    const nm = saveName($("chalName").value);
    const url = makeChallengeUrl(poolKey, seed, nm, null);
    copyText(url, $("chalCopyBlank"), "Challenge link copied!");
  };
}

function openIncomingChallenge(chal){
  const poolLabel = POOLS[chal.pool].label;
  const title = chal.name ? `${esc(chal.name)} challenged you!` : "You've been challenged!";
  const sub = chal.depth !== null
    ? `${esc(poolLabel)} dive (7 prompts) · Target to beat: ${F.fm(chal.depth)}`
    : `Seeded 7-prompt ${esc(poolLabel)} dive`;

  enterMpView(`
    <div class="panel" style="display:flex;flex-direction:column;gap:12px;text-align:center">
      <div class="label">Fathom Challenge</div>
      <h2 style="font:700 26px var(--pixel);color:var(--gold)">${title}</h2>
      <div style="font-size:15px;color:var(--ink)">${sub}</div>
      <p class="mp-msg" style="margin:0">You will get the exact same 7 prompts in the exact same order.</p>
      <button class="big" id="chalStartBtn">&#9660; Start challenge dive &#9660;</button>
      <button id="chalHomeBtn">Surface</button>
    </div>
  `, false);

  $("chalStartBtn").onclick = () => {
    F.startSeeded(chal.pool, chal.seed, {
      creatorMode: false,
      challengerName: chal.name || "Challenger",
      targetDepth: chal.depth,
      pool: chal.pool,
      seed: chal.seed,
    });
  };
  $("chalHomeBtn").onclick = () => {
    try { history.replaceState(null, "", location.pathname); } catch (e) {}
    exitToHome();
  };
}

F.onFinale = () => {
  const S = F.getState();
  const chalBtn = $("chalFromFinal");
  const cmpBox = $("fChalCompare");
  const isStandard7 = S && !F.isExtended(S.mode) && S.order && S.order.length === 7 && typeof S.seed === "number";

  if (chalBtn) {
    chalBtn.hidden = !isStandard7;
    if (isStandard7) {
      const poolKey = S.poolKey || (S.mode === "medical" ? "medical" : S.mode === "ent" ? "ent" : S.mode === "cyber" ? "cyber" : "general");
      chalBtn.textContent = "Challenge a friend with these 7 prompts";
      chalBtn.onclick = () => {
        const nm = getSavedName();
        const depth = S.results.reduce((a, r) => a + r.pts, 0) * 10;
        const url = makeChallengeUrl(poolKey, S.seed, nm, depth);
        copyText(url, chalBtn, "Challenge link copied!");
      };
    }
  }

  if (cmpBox) {
    const ch = S && S.challenge;
    if (ch && !ch.creatorMode && ch.targetDepth !== null) {
      const myDepth = S.results.reduce((a, r) => a + r.pts, 0) * 10;
      const diff = myDepth - ch.targetDepth;
      const cls = diff > 0 ? "win" : diff < 0 ? "loss" : "tie";
      const verdict = diff > 0
        ? `YOU WON BY +${F.fm(diff)}`
        : diff < 0
          ? `${esc(ch.challengerName).toUpperCase()} WINS BY +${F.fm(-diff)}`
          : "DEAD HEAT TIE!";
      cmpBox.hidden = false;
      cmpBox.innerHTML = `
        <div class="label">Head-to-head challenge</div>
        <div class="mp-compare">
          <div class="mp-compare-box">
            <div class="label">You</div>
            <div class="v num">${F.fm(myDepth)}</div>
          </div>
          <div class="mp-compare-box">
            <div class="label">${esc(ch.challengerName)}</div>
            <div class="v num">${F.fm(ch.targetDepth)}</div>
          </div>
        </div>
        <div class="mp-compare-verdict ${cls}">${verdict}</div>
        <div class="mp-actions" style="margin-top:10px">
          <button id="chalReplySame">Copy my score link</button>
          <button id="chalReplyNew">Send fresh challenge</button>
        </div>
      `;
      $("chalReplySame").onclick = () => {
        const url = makeChallengeUrl(ch.pool, ch.seed, getSavedName() || "Friend", myDepth);
        copyText(url, $("chalReplySame"), "Reply link copied!");
      };
      $("chalReplyNew").onclick = () => {
        const newSeed = (Math.floor(Math.random() * 2147483646) + 1) >>> 0;
        const url = makeChallengeUrl(ch.pool, newSeed, getSavedName() || "Friend", null);
        copyText(url, $("chalReplyNew"), "Fresh challenge copied!");
      };
    } else {
      cmpBox.hidden = true;
      cmpBox.innerHTML = "";
    }
  }
};

/* ========================================================================
   MODE 3: LOCAL PASS-AND-PLAY MODE (2 to 4 players on one device)
   ======================================================================== */
let PP = null;

function openPassSetup(opts){
  let count = 2;
  let poolKey = (opts && opts.poolKey) || (activeCustomPack ? "custom" : "general");
  if (poolKey === "custom" && !activeCustomPack) poolKey = "general";
  let rounds = (opts && opts.rounds !== undefined) ? opts.rounds : (poolKey === "custom" && activeCustomPack ? Math.min(10, activeCustomPack.prompts.length) : 7);
  const st = Object.assign(mpDefaultChaos(), { dupPenalty: false });
  const names = ["Player 1", "Player 2", "Player 3", "Player 4"];

  function renderSetup(){
    const pKeys = mpPoolKeys();
    if (!pKeys.includes(poolKey)) poolKey = "general";
    enterMpView(`
      <div class="panel">
        <div class="mp-head">
          <h2>Pass &amp; play</h2>
          <button class="mp-back" id="mpBackHome">Surface</button>
        </div>
        <p class="mp-msg" style="margin:8px 0 0">2 to 4 players share one device. Everyone answers the same prompt in secret before the combined reveal.</p>
      </div>
      ${mpCustomBannerHtml("pp")}
      <div class="panel" style="display:flex;flex-direction:column;gap:12px">
        <div class="mp-field">
          <span class="label">Players</span>
          <div class="mp-pills" id="ppCount">
            ${[2,3,4].map(n => `<button type="button" data-n="${n}" class="${n===count?"active":""}">${n} players</button>`).join("")}
          </div>
        </div>
        <div class="mp-field" id="ppNamesWrap">
          <span class="label">Player names</span>
          ${Array.from({length: count}, (_, i) => `
            <div class="mp-row">
              <span class="mp-swatch" style="background:${SUB_COLORS[i]}"></span>
              <input type="text" data-pidx="${i}" maxlength="16" value="${esc(names[i])}" placeholder="Player ${i+1}">
            </div>
          `).join("")}
        </div>
        <div class="mp-field">
          <span class="label">Question pool</span>
          <div class="mp-pills" id="ppPools">
            ${pKeys.map(k => `<button type="button" data-pool="${k}" class="${k===poolKey?"active":""}">${esc(mpPoolLabel(k))}</button>`).join("")}
          </div>
        </div>
        <div class="mp-field">
          <span class="label">Prompts</span>
          <div class="mp-pills" id="ppRounds">
            ${mpPillsHtml(rounds)}
          </div>
        </div>
        ${ownToggleHtml("pp", st)}
        ${voteToggleHtml("pp", st, count)}
        ${mpChaosTogglesHtml("pp", st, rounds)}
        <button class="big" id="ppStart">&#9660; Start pass &amp; play &#9660;</button>
      </div>
    `, false);

    $("mpBackHome").onclick = exitToHome;
    if ($("ppClearCustom")) $("ppClearCustom").onclick = () => { activeCustomPack = null; if (poolKey === "custom") poolKey = "general"; renderSetup(); };
    $("ppCount").querySelectorAll("button").forEach(b => {
      b.onclick = () => { count = +b.getAttribute("data-n"); renderSetup(); };
    });
    $("ppNamesWrap").querySelectorAll("input").forEach(inp => {
      inp.oninput = () => { names[+inp.getAttribute("data-pidx")] = inp.value; };
    });
    $("ppPools").querySelectorAll("button").forEach(b => {
      b.onclick = () => {
        poolKey = b.getAttribute("data-pool");
        $("ppPools").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
      };
    });
    $("ppRounds").querySelectorAll("button").forEach(b => {
      b.onclick = () => {
        rounds = +b.getAttribute("data-r");
        renderSetup();
      };
    });
    wireMpChaosToggles("pp", st, () => rounds, renderSetup);
    wireVoteToggle("pp", st);
    wireOwnToggle("pp", st);
    $("ppStart").onclick = () => {
      const players = Array.from({length: count}, (_, i) => ({
        id: "p" + i,
        name: (names[i] || "").trim().slice(0, 16) || ("Player " + (i + 1)),
        color: SUB_COLORS[i],
        pts: 0,
        bestAns: "",
        bestPts: 0,
      }));
      const effectiveRounds = (poolKey === "custom" && activeCustomPack && !mpIsEndless(rounds))
        ? Math.min(rounds, activeCustomPack.prompts.length) : rounds;
      startPassGame({
        players,
        poolKey,
        rounds: effectiveRounds,
        dupPenalty: !st.clashEnabled && !!st.dupPenalty,
        chaosEnabled: !!st.chaosEnabled,
        sabotageEnabled: !!(st.chaosEnabled && st.sabotageEnabled),
        clashEnabled: !!(st.chaosEnabled && st.clashEnabled),
        wagerEnabled: !!(st.chaosEnabled && st.wagerEnabled && !mpIsEndless(effectiveRounds)),
        bossEnabled: !!st.bossEnabled,
        voteEnabled: !!st.voteEnabled && count >= VOTE_MIN,
        ownEnabled: !!st.ownEnabled,
        customPrompts: poolKey === "custom" && activeCustomPack ? activeCustomPack.prompts : null,
      });
    };
  }
  renderSetup();
}

const TEAM_META = {
  red: { name: "Red Sub", color: "#ff4d5a", badge: "RED" },
  blue: { name: "Blue Sub", color: "#3aa8ff", badge: "BLUE" },
};
function isTeamBattle(){
  return !!(LR && LR.settings && LR.settings.teamBattle);
}
function nextBalancedTeam(players){
  let r = 0, b = 0;
  (players || []).forEach(p => { if (p.team === "blue") b++; else if (p.team === "red") r++; });
  return r <= b ? "red" : "blue";
}
function computeTeamScores(players){
  const red = { members: [], totalPts: 0, avgPts: 0 };
  const blue = { members: [], totalPts: 0, avgPts: 0 };
  (players || []).forEach(p => {
    const t = p.team === "blue" ? blue : red;
    t.members.push(p);
    t.totalPts += (p.pts || 0);
  });
  red.avgPts = red.members.length ? Math.round(red.totalPts / red.members.length) : 0;
  blue.avgPts = blue.members.length ? Math.round(blue.totalPts / blue.members.length) : 0;
  return { red, blue };
}
function teamBadgeHtml(team){
  if (team !== "red" && team !== "blue") return "";
  return '<span class="tb-badge ' + team + '">' + TEAM_META[team].badge + '</span>';
}
function teamScoreboardHtml(players){
  const ts = computeTeamScores(players);
  return `
    <div class="tb-board" id="tbScoreboard">
      <div class="tb-side red">
        <div class="tb-name">RED SUB (${ts.red.members.length})</div>
        <div class="tb-depth num">${F.fm(ts.red.avgPts * 10)}</div>
        <div class="tb-meta">Avg depth · Total ${F.fm(ts.red.totalPts * 10)}</div>
      </div>
      <div class="tb-side blue">
        <div class="tb-name">BLUE SUB (${ts.blue.members.length})</div>
        <div class="tb-depth num">${F.fm(ts.blue.avgPts * 10)}</div>
        <div class="tb-meta">Avg depth · Total ${F.fm(ts.blue.totalPts * 10)}</div>
      </div>
    </div>
  `;
}

function syncSubs(players, activeId, forceTeamBattle){
  const useTeams = forceTeamBattle === true || (forceTeamBattle !== false && isTeamBattle());
  if (useTeams) {
    const ts = computeTeamScores(players);
    const subs = [
      { name: "RED SUB", color: TEAM_META.red.color, depth: ts.red.avgPts * 10, active: false },
      { name: "BLUE SUB", color: TEAM_META.blue.color, depth: ts.blue.avgPts * 10, active: false },
    ];
    F.setMultiSubs(subs);
    const target = Math.max(ts.red.avgPts * 10, ts.blue.avgPts * 10);
    F.setCamTarget(target, 0.76);
    $("score").textContent = Math.round(target / 10);
    return;
  }
  const subs = players.map(p => ({
    id: p.id,
    name: p.name,
    color: p.color,
    depth: p.pts * 10,
    active: activeId ? p.id === activeId : false,
  }));
  F.setMultiSubs(subs);
  let target = 0;
  if (activeId) {
    const ap = players.find(p => p.id === activeId);
    target = ap ? ap.pts * 10 : 0;
  } else {
    target = players.reduce((m, p) => Math.max(m, p.pts * 10), 0);
  }
  F.setCamTarget(target, 0.76);
  $("score").textContent = Math.round(target / 10);
}

function startPassGame(cfg){
  if (LR) LR.phase = "idle";
  const customPrompts = cfg.customPrompts || (cfg.poolKey === "custom" && activeCustomPack ? activeCustomPack.prompts : null);
  const order = mpBuildOrderFor(cfg.poolKey, cfg.rounds, customPrompts);
  const party = P();
  const sabotageOn = !!cfg.sabotageEnabled && !!party;
  const wagerOn = !!cfg.wagerEnabled && !mpIsEndless(cfg.rounds) && !!party;
  const partyState = sabotageOn ? party.initState(cfg.players, { startGadget: "random" }) : null;
  if (partyState) partyState.afterDark = cfg.poolKey === "afterdark";
  const wagerState = wagerOn ? party.initWagers({ wagerEnabled: true, rounds: cfg.rounds }) : null;
  if (party) party.setActiveState(partyState);
  PP = {
    players: cfg.players,
    poolKey: cfg.poolKey,
    rounds: cfg.rounds,
    phase: "round",
    dupPenalty: !!cfg.dupPenalty,
    chaosEnabled: !!cfg.chaosEnabled,
    sabotageEnabled: sabotageOn,
    clashEnabled: !!cfg.clashEnabled,
    wagerEnabled: wagerOn,
    bossEnabled: cfg.bossEnabled !== false,
    voteEnabled: !!cfg.voteEnabled && cfg.players.length >= VOTE_MIN,
    ownEnabled: !!cfg.ownEnabled,
    customPrompts,
    partyState,
    wagerState,
    lastSabotageLog: [],
    curBoss: null,
    order,
    roundIdx: 0,
    turnIdx: 0,
    roundAnswers: [],
  };
  syncSubs(PP.players, PP.players[0].id);
  xmasMpTheme(cfg.poolKey);
  showPassHandoff();
}

function showPassHandoff(){
  const pl = PP.players[PP.turnIdx];
  syncSubs(PP.players, pl.id);
  const party = P();
  const isWager = !!(PP.wagerState && party && party.isWagerRound(PP.wagerState, PP.roundIdx, PP.rounds));
  enterMpView(`
    <div class="panel mp-handoff">
      <div class="label">${mpRoundText(PP.roundIdx, PP.rounds)}</div>
      <div style="display:flex;align-items:center;gap:10px">
        <span class="mp-swatch" style="background:${pl.color};width:20px;height:20px"></span>
        <span class="big-name" style="color:${pl.color}">${esc(pl.name)}</span>
      </div>
      <div style="font-size:15px">Pass the device to <b>${esc(pl.name)}</b></div>
      <div class="mp-msg">Previous answers stay hidden until everyone finishes this prompt.</div>
      ${isWager ? '<div id="ppWagerSlot" style="width:100%"></div>' : ""}
      <button class="big" id="ppReady" style="width:100%;max-width:300px">&#9660; Ready &#9660;</button>
      <button class="mp-back" id="ppAbort">Surface / Leave</button>
    </div>
  `, true);
  if (isWager && $("ppWagerSlot") && party) {
    party.renderWagerPicker($("ppWagerSlot"), pl.pts * 10, pct => {
      party.setWager(PP.wagerState, pl.id, pct);
    });
  }
  $("ppReady").onclick = startPassTurn;
  $("ppAbort").onclick = surfaceFromMatch;
  try { $("ppReady").focus({ preventScroll: true }); } catch (e) {}
}

function startPassTurn(){
  const pl = PP.players[PP.turnIdx];
  const p = mpGetPrompt(PP.poolKey, PP.order[PP.roundIdx], PP.customPrompts);
  const party = P();
  const boss = B();
  const bossCfg = mpCheckBoss(PP.rounds, PP.roundIdx, PP.bossEnabled);
  PP.curBoss = bossCfg;
  const roundLimitMs = bossCfg ? Math.max(4000, Math.round(F.LIMIT * bossCfg.timeMultiplier)) : F.LIMIT;
  const eff = (PP.partyState && party) ? party.getActiveEffectsForRound(PP.partyState, pl.id) : null;
  syncSubs(PP.players, pl.id);

  enterMpView(`
    <div class="panel" id="mpPlayPanel" style="position:relative">
      <div class="qhead">
        <span class="label" style="display:flex;align-items:center;gap:6px">
          <span class="mp-swatch" style="background:${pl.color};width:10px;height:10px"></span>
          ${esc(pl.name)} · ${mpRoundText(PP.roundIdx, PP.rounds)}
        </span>
        <span class="num" id="mpSecs" style="font:700 22px var(--pixel)">3</span>
      </div>
      <div id="mpBossBadge"></div>
      <div id="mpStunSlot"></div>
      <h2 id="mpPrompt" style="font:600 20px/1.35 var(--mono);min-height:2.7em;margin:4px 0 12px">${esc(p.q)}</h2>
      <div class="bar" id="mpBar"><b id="mpBarFill"></b></div>
      <div class="label phase" id="mpPhase">Read the prompt</div>
      <form class="entry" id="mpEntry" autocomplete="off">
        <input id="mpAnswer" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" placeholder="Type one answer" aria-label="Your answer" style="flex:1;min-width:0;font:500 18px var(--mono);color:var(--ink);background:#040b1f;border:2px solid var(--rim);padding:12px">
        <button id="mpSend" type="submit" disabled>Send</button>
      </form>
      <div id="mpFeedback" role="status" style="min-height:1.5em;color:var(--pink);font-size:13px;margin-top:8px"></div>
    </div>
  `, true);

  if (bossCfg && boss) {
    boss.renderBossBadge($("mpBossBadge"), bossCfg);
    if (PP.turnIdx === 0) { try { boss.playBossAlarm(); } catch (e) {} }
  }
  let inkHandle = null;
  let stunHandle = null;
  let stunLocked = false;
  if (eff && eff.inked && party) {
    try { if (window.FathomAutocomplete && window.FathomAutocomplete.setDisabled) window.FathomAutocomplete.setDisabled(true); } catch (e) {}
    inkHandle = party.renderInkOverlay($("mpPlayPanel"), { taps: 3, autoMs: 5000, afterDark: mpAfterDarkOn(), onClear: () => mpClearAutocompleteLock() });
  }

  let phase = "preview";
  let t0 = performance.now();
  let done = false;

  function lockAnswer(ans, typed){
    if (done) return;
    done = true;
    mpClearAutocompleteLock();
    if (inkHandle && inkHandle.remove) try { inkHandle.remove(); } catch (e) {}
    if (stunHandle && stunHandle.stop) try { stunHandle.stop(); } catch (e) {}
    if (ans) sfx("score", F.tierOf(ans.pts)[2], ans.pts); else sfx("wrong");
    clearMpTimers();
    PP.roundAnswers.push({
      id: pl.id,
      name: pl.name,
      color: pl.color,
      answerName: ans ? ans.name : "",
      own: !!(ans && ans.own),
      pop: ans && typeof ans.pop === "number" ? ans.pop : null,
      typed: (typed || "").trim(),
      pts: ans ? ans.pts : 0,
      tier: ans ? F.tierOf(ans.pts) : [0, "Missed", 0],
    });
    showPassLocked(!!ans);
  }

  $("mpEntry").addEventListener("submit", e => {
    e.preventDefault();
    if (phase !== "answer" || done || stunLocked) return;
    const v = $("mpAnswer").value;
    if (!v.trim()) return;
    const a = mpSubmit(p, v);
    if (a) { lockAnswer(a, v); return; }
    mpRejected(p, v);
    sfx("wrong");
    $("mpAnswer").classList.remove("shake");
    void $("mpAnswer").offsetWidth;
    $("mpAnswer").classList.add("shake");
  });

  try { $("mpAnswer").focus({ preventScroll: true }); } catch (e) {}

  function tick(){
    if (done) return;
    const now = performance.now(), el = now - t0;
    if (phase === "preview") {
      $("mpBarFill").style.transform = "scaleX(1)";
      $("mpSecs").textContent = Math.max(1, Math.ceil((F.PREVIEW - el) / 1000));
      if (el >= F.PREVIEW) {
        phase = "answer"; t0 = now;
        $("mpPhase").textContent = "Answer now";
        if (eff && eff.stunned && party) {
          stunLocked = true;
          $("mpAnswer").disabled = true;
          $("mpSend").disabled = true;
          stunHandle = party.renderStunBadge($("mpStunSlot"), eff, {
            onDone: () => {
              stunLocked = false;
              if (!done && phase === "answer") {
                $("mpAnswer").disabled = false;
                $("mpSend").disabled = false;
                try { $("mpAnswer").focus({ preventScroll: true }); } catch (e) {}
              }
            }
          });
        } else {
          $("mpSend").disabled = false;
        }
      }
    } else if (phase === "answer") {
      if (eff && eff.stunned && party && stunLocked) {
        const stStat = party.stunStatus(eff, el);
        if (!stStat.locked) {
          stunLocked = false;
          $("mpAnswer").disabled = false;
          $("mpSend").disabled = false;
        }
      }
      const left = Math.max(0, roundLimitMs - el);
      $("mpBarFill").style.transform = "scaleX(" + (left / roundLimitMs) + ")";
      $("mpSecs").textContent = Math.ceil(left / 1000);
      mpCountdownTick(left);
      $("mpBar").classList.toggle("low", left < 6000);
      if (left <= 0) {
        const v = $("mpAnswer").value;
        lockAnswer(v.trim() ? mpMatch(p, v) : null, v);
        return;
      }
    }
    activeRaf = requestAnimationFrame(tick);
  }
  activeRaf = requestAnimationFrame(tick);
}

function showPassLocked(accepted){
  const pl = PP.players[PP.turnIdx];
  const isLastPlayer = PP.turnIdx >= PP.players.length - 1;
  enterMpView(`
    <div class="panel mp-handoff">
      <div class="label">${mpRoundText(PP.roundIdx, PP.rounds)}</div>
      <h2 style="font:700 24px var(--pixel);color:${accepted ? "#34f59a" : "var(--pink)"}">${accepted ? "Answer locked in!" : "Time up!"}</h2>
      <div class="mp-msg">${esc(pl.name)}'s turn is complete. Results stay hidden until everyone goes.</div>
      <button class="big" id="ppNextTurn" style="width:100%;max-width:320px">${isLastPlayer ? (PP.voteEnabled ? "&#9660; Vote &#9660;" : "&#9660; Reveal round &#9660;") : "&#9660; Pass to next player &#9660;"}</button>
    </div>
  `, true);
  $("ppNextTurn").onclick = () => {
    if (isLastPlayer) {
      if (!startPassVote()) showPassReveal();
    } else {
      PP.turnIdx++;
      showPassHandoff();
    }
  };
  try { $("ppNextTurn").focus({ preventScroll: true }); } catch (e) {}
}

function buildRevealExtrasHtml(p){
  const sorted = [...p.answers].sort((a, b) => b.pop - a.pop);
  const rare = sorted.filter(a => a.pts >= 85).slice(-3).map(a => a.name);
  const listItems = [...sorted].reverse().map(a => {
    const t = F.tierOf(a.pts);
    return `<li><i class="t${t[2]}"></i><span>${esc(a.name)}</span><span>${F.fm(a.pts * 10)}</span></li>`;
  }).join("");
  return `
    <div class="panel reveal">
      <div>Most common answer: <b>${esc(sorted[0].name)}</b></div>
      ${rare.length ? `<div>Deep finds: <b>${esc(rare.join(", "))}</b></div>` : ""}
    </div>
    <details class="all panel">
      <summary>&#9656; All ${p.answers.length} accepted answers, rarest first</summary>
      <ol>${listItems}</ol>
    </details>
  `;
}

function passScored(){
  const party = P();
  if (PP.clashEnabled && party) {
    const cr = party.resolveClashes(PP.roundAnswers, { clashEnabled: true });
    return { scored: cr.entries, clashSummary: cr.summary || [] };
  }
  return { scored: applyDuplicatePenalty(PP.roundAnswers, PP.dupPenalty), clashSummary: [] };
}

function startPassVote(){
  PP.ballot = null;
  if (!PP.voteEnabled) return false;
  const cards = voteCards(passScored().scored);
  if (!cards.length) return false;
  PP.ballot = { cards, votes: new Map(), queue: cards.length > 1 ? PP.players.filter(v => voteCanPick(cards, v, PP.players)) : [] };
  if (!PP.ballot.queue.length) return false;
  showPassVoteHandoff();
  return true;
}

function showPassVoteHandoff(){
  const voter = PP.ballot.queue[0];
  if (!voter) { showPassReveal(); return; }
  syncSubs(PP.players, voter.id);
  enterMpView(`
    <div class="panel mp-handoff">
      <div class="label">Vote ${PP.ballot.votes.size + 1} / ${PP.ballot.votes.size + PP.ballot.queue.length}</div>
      <div style="display:flex;align-items:center;gap:10px">
        <span class="mp-swatch" style="background:${voter.color};width:20px;height:20px"></span>
        <span class="big-name" style="color:${voter.color}">${esc(voter.name)}</span>
      </div>
      <div style="font-size:15px">Pass the device to <b>${esc(voter.name)}</b> to vote in secret</div>
      <button class="big" id="ppVoteReady" style="width:100%;max-width:300px">&#9660; See the answers &#9660;</button>
    </div>
  `, true);
  $("ppVoteReady").onclick = showPassBallot;
}

function showPassBallot(){
  const voter = PP.ballot.queue[0];
  const p = mpGetPrompt(PP.poolKey, PP.order[PP.roundIdx], PP.customPrompts);
  enterMpView(`
    <div class="panel">
      <div class="label"><span style="color:${voter.color}">${esc(voter.name)}</span> · Pick the best answer</div>
      <h2 style="font:600 20px/1.35 var(--mono);margin:6px 0 12px">${esc(p.q)}</h2>
      ${voteListHtml(PP.ballot.cards, voteBlocked(PP.ballot.cards, voter, PP.players))}
    </div>
  `, true);
  wireBallot(k => {
    sfx("score", 1, 40);
    PP.ballot.votes.set(voter.id, k);
    PP.ballot.queue.shift();
    mpSetTimeout(showPassVoteHandoff, 250);
  });
}

function showPassReveal(){
  const p = mpGetPrompt(PP.poolKey, PP.order[PP.roundIdx], PP.customPrompts);
  const party = P();
  const { scored, clashSummary } = passScored();
  if (PP.ballot) applyVotes(scored, PP.ballot.cards, PP.ballot.votes, PP.players);
  PP.ballot = null;

  const bossCfg = PP.curBoss;
  const isWager = !!(PP.wagerState && party && party.isWagerRound(PP.wagerState, PP.roundIdx, PP.rounds));
  const wagerByPlayer = {};

  scored.forEach(e => {
    if (bossCfg && e.pts > 0) {
      e.pts = Math.round(e.pts * (bossCfg.depthMultiplier || 2));
      e.bossBonus = true;
    }
    const pl = PP.players.find(x => x.id === e.id);
    if (!pl) return;
    let wagerDeltaPts = 0;
    if (isWager && party) {
      const wr = party.applyFinalWager(PP.wagerState, pl.id, pl.pts * 10, e.pts);
      wagerByPlayer[pl.id] = wr;
      wagerDeltaPts = Math.round(wr.delta / 10);
    }
    pl.pts = Math.max(0, pl.pts + e.pts + wagerDeltaPts);
    if (e.pts > pl.bestPts && e.answerName) {
      pl.bestPts = e.pts;
      pl.bestAns = e.answerName;
    }
    if (PP.partyState && party) {
      party.awardGadgetIfEarned(PP.partyState, pl.id, {
        pts: e.pts,
        answerName: e.answerName,
        pop: e.pop,
        clashed: !!e.clashed,
        prompt: p,
      });
    }
  });
  if (PP.partyState && party) {
    party.clearRoundEffects(PP.partyState);
  }
  syncSubs(PP.players, null);
  const standings = [...PP.players].sort((a, b) => b.pts - a.pts);
  PP.phase = "reveal";
  const isFinal = !mpIsEndless(PP.rounds) && PP.roundIdx >= PP.rounds - 1;
  xmasMpReveal(PP.poolKey, scored);

  enterMpView(`
    <div class="panel">
      <div class="label">${mpRevealText(PP.roundIdx, PP.rounds)}${bossCfg ? " · BOSS TRENCH 2X" : ""}</div>
      <div style="font-weight:600;margin-top:4px">${esc(p.q)}</div>
      <div id="mpClashSlot" style="margin-top:8px"></div>
      ${PP.lastSabotageLog && PP.lastSabotageLog.length ? `<div class="mp-sab-log">${PP.lastSabotageLog.map(l => `<div>${esc(l)}</div>`).join("")}</div>` : ""}
      <div class="mp-reveal-list" style="margin-top:12px">
        ${scored.map(e => {
          const basePts = typeof e.origPts === "number" ? e.origPts : e.pts;
          const t = e.pts > 0 ? F.tierOf(basePts) : [0, "Missed", 0];
          const ansText = e.answerName ? `<b>${esc(e.answerName)}</b> (${esc(t[1])})` : (e.typed ? `${esc(e.typed)} (not accepted)` : "No answer");
          const wr = wagerByPlayer[e.id];
          const wBadge = (wr && wr.amount > 0)
            ? `<span class="mp-badge ${wr.won ? "wager-win" : "wager-loss"}">WAGER ${wr.delta >= 0 ? "+" : ""}${F.fm(wr.delta)}</span>`
            : "";
          return `
            <div class="mp-rev-item">
              <span class="mp-swatch" style="background:${e.color}"></span>
              <div>
                <div style="font-weight:600">${esc(e.name)}
                  ${e.clashed ? '<span class="mp-badge clash">CLASH! 0m</span>' : ""}
                  ${e.dup ? '<span class="mp-badge dup">DUPLICATE -50%</span>' : ""}
                  ${e.bossBonus ? '<span class="mp-badge boss">BOSS 2X</span>' : ""}
                  ${voteBadgeHtml(e)}
                  ${wBadge}
                </div>
                <div class="ans-line">${ansText}</div>
              </div>
              <div class="gain num t${t[2]}" style="background:none">+${F.fm(e.pts * 10)}</div>
            </div>
          `;
        }).join("")}
      </div>
    </div>
    ${PP.partyState && !isFinal ? '<div class="panel" id="mpPassGadgets"><div class="label" style="margin-bottom:8px">Sub Sabotage · Queue Gadgets for Next Round</div><div id="mpPassGadgetRows" style="display:flex;flex-direction:column;gap:10px"></div></div>' : ""}
    <div class="panel">
      <div class="label" style="margin-bottom:8px">Standings</div>
      <div class="mp-players">
        ${standings.map((pl, i) => `
          <div class="mp-player">
            <div class="mp-player-l">
              <span class="label num" style="min-width:22px">#${i + 1}</span>
              <span class="mp-swatch" style="background:${pl.color}"></span>
              <span class="mp-player-name">${esc(pl.name)}</span>
            </div>
            <span class="num" style="font:700 16px var(--pixel)">${F.fm(pl.pts * 10)}</span>
          </div>
        `).join("")}
      </div>
    </div>
    ${buildRevealExtrasHtml(p)}
    <button class="big" id="ppNextRound">${isFinal ? "&#9660; See final podium &#9660;" : "&#9660; Next prompt &#9660;"}</button>
  `, true);

  if (clashSummary.length && party && $("mpClashSlot")) {
    party.renderClashSummary($("mpClashSlot"), clashSummary);
  }
  if (PP.partyState && !isFinal && party && $("mpPassGadgetRows")) {
    const rows = $("mpPassGadgetRows");
    PP.players.forEach(pl => {
      const pSt = party.getPlayer(PP.partyState, pl.id);
      const wrap = document.createElement("div");
      wrap.style.cssText = "padding:8px;background:rgba(4,11,31,.65);border:1px solid rgba(79,216,255,.28)";
      const hdr = document.createElement("div");
      hdr.style.cssText = "font:700 12px var(--pixel);margin-bottom:6px;color:" + pl.color;
      hdr.textContent = pl.name;
      const slot = document.createElement("div");
      wrap.append(hdr, slot);
      rows.appendChild(wrap);
      const rivals = PP.players.filter(x => x.id !== pl.id).map(x => ({ id: x.id, name: x.name, team: x.team || null }));
      party.renderGadgetPicker(slot, pSt ? pSt.held : [], rivals, (gadgetId, targetId) => {
        party.useGadget(PP.partyState, pl.id, targetId, gadgetId);
      }, { afterDark: mpAfterDarkOn() });
    });
  }

  $("ppNextRound").onclick = () => {
    if (isFinal) {
      PP.phase = "podium";
      showPodium(PP.players, "Pass & play complete", () => {
        const fresh = PP.players.map(pl => Object.assign({}, pl, { pts: 0, bestAns: "", bestPts: 0 }));
        startPassGame({
          players: fresh,
          poolKey: PP.poolKey,
          rounds: PP.rounds,
          dupPenalty: PP.dupPenalty,
          chaosEnabled: PP.chaosEnabled,
          sabotageEnabled: PP.sabotageEnabled,
          clashEnabled: PP.clashEnabled,
          wagerEnabled: PP.wagerEnabled,
          bossEnabled: PP.bossEnabled,
          voteEnabled: PP.voteEnabled,
          ownEnabled: PP.ownEnabled,
          customPrompts: PP.customPrompts,
        });
      });
    } else {
      PP.lastSabotageLog = [];
      if (PP.partyState && party) {
        const depthsM = {};
        PP.players.forEach(pl => { depthsM[pl.id] = pl.pts * 10; });
        const res = party.resolveGadgets(PP.partyState, depthsM);
        PP.players.forEach(pl => {
          if (typeof res.depths[pl.id] === "number") {
            pl.pts = Math.max(0, Math.round(res.depths[pl.id] / 10));
          }
        });
        PP.lastSabotageLog = (PP.partyState.log || []).slice();
        syncSubs(PP.players, null);
      }
      PP.roundIdx++;
      PP.phase = "round";
      if (mpIsEndless(PP.rounds) && PP.roundIdx >= PP.order.length) {
        PP.order = PP.order.concat(mpBuildOrderFor(PP.poolKey, 0, PP.customPrompts));
      }
      PP.turnIdx = 0;
      PP.roundAnswers = [];
      showPassHandoff();
    }
  };
  try { $("ppNextRound").focus({ preventScroll: true }); } catch (e) {}
}

function showPodium(players, heading, onPlayAgain, opts){
  sfx("finish");
  xmasMpFinale(mpXmasPool);
  const ranked = [...players].sort((a, b) => b.pts - a.pts);
  const isTeam = !!(opts && opts.teamBattle);
  syncSubs(players, null, isTeam);
  const isTv = opts && opts.isTv;
  const canReact = !!LR.role && LR.phase === "podium" && !isTv;
  if (isTeam) {
    const ts = computeTeamScores(players);
    const redAvg = ts.red.avgPts * 10, blueAvg = ts.blue.avgPts * 10;
    const winHeadline = redAvg > blueAvg ? "RED SUB WINS!" : blueAvg > redAvg ? "BLUE SUB WINS!" : (ts.red.totalPts > ts.blue.totalPts ? "RED SUB WINS!" : ts.blue.totalPts > ts.red.totalPts ? "BLUE SUB WINS!" : "TIE DIVE!");
    const winColor = winHeadline.startsWith("RED") ? "#ff6b76" : winHeadline.startsWith("BLUE") ? "#66beff" : "var(--gold)";
    const mvp = ranked[0] || null;
    enterMpView(`
      <div class="panel" style="text-align:center">
        <div class="mp-head" style="justify-content:center">
          <div class="label">${esc(heading)} · Team Battle</div>
          ${isTv ? '<button class="mp-back" id="lrFsBtn">Fullscreen</button>' : ""}
        </div>
        <h2 style="font:700 clamp(24px,5vw,42px)/1.15 var(--pixel);color:${winColor};margin-top:8px">${esc(winHeadline)}</h2>
        <div class="label" style="margin-top:6px">Deepest team avg: ${F.fm(Math.max(redAvg, blueAvg))} · ${F.zoneAt(Math.max(redAvg, blueAvg))}</div>
        ${mvp ? `<div class="mp-msg" style="margin-top:8px;color:var(--gold)">MVP Diver: <b>${esc(mvp.name)}</b> ${teamBadgeHtml(mvp.team)} (${F.fm(mvp.pts * 10)})</div>` : ""}
      </div>
      ${teamScoreboardHtml(players)}
      <div class="panel">
        <div class="label" style="margin-bottom:8px">Full roster &amp; contributions</div>
        <div class="mp-players">
          ${ranked.map((pl, i) => `
            <div class="mp-player">
              <div class="mp-player-l">
                <span class="label num" style="min-width:22px">#${i + 1}</span>
                <span class="mp-swatch" style="background:${pl.color}"></span>
                <div>
                  <div class="mp-player-name">${esc(pl.name)} ${teamBadgeHtml(pl.team)}</div>
                  <div class="mp-msg" style="font-size:11px">${F.zoneAt(pl.pts * 10)}${pl.bestAns ? " · Best: " + esc(pl.bestAns) : ""}</div>
                </div>
              </div>
              <span class="num" style="font:700 16px var(--pixel)">${F.fm(pl.pts * 10)}</span>
            </div>
          `).join("")}
        </div>
      </div>
      ${canReact ? reactBarHtml() : ""}
    <div class="mp-actions">
        ${onPlayAgain ? `<button class="big wide" id="mpPlayAgain">&#9660; Rematch &#9660;</button>` : ""}
        <button class="wide" id="mpDoneHome">Surface</button>
      </div>
    `, true);
    if (LR.role) wireReactBar();
    if (isTv) wireFullscreenBtn($("lrFsBtn"));
    if (onPlayAgain && $("mpPlayAgain")) $("mpPlayAgain").onclick = onPlayAgain;
    $("mpDoneHome").onclick = exitToHome;
    return;
  }
  const topDepth = ranked.length ? ranked[0].pts * 10 : 0;
  const winners = ranked.filter(p => p.pts * 10 === topDepth);
  const winHeadline = ranked.length === 1
    ? ranked[0].name + " reached " + F.fm(topDepth)
    : winners.length > 1
      ? "Tie: " + winners.map(w => w.name).join(" & ")
      : (winners[0] ? winners[0].name + " wins!" : "Dive complete");

  enterMpView(`
    <div class="panel" style="text-align:center">
      <div class="mp-head" style="justify-content:center">
        <div class="label">${esc(heading)}</div>
        ${isTv ? '<button class="mp-back" id="lrFsBtn">Fullscreen</button>' : ""}
      </div>
      <h2 style="font:700 clamp(24px,5vw,42px)/1.15 var(--pixel);color:var(--gold);margin-top:8px">${esc(winHeadline)}</h2>
      <div class="label" style="margin-top:6px">Deepest depth: ${F.fm(topDepth)} · ${F.zoneAt(topDepth)}</div>
    </div>
    <div class="mp-podium">
      ${ranked.slice(0, 3).map((pl, i) => `
        <div class="mp-pod-card ${i === 0 ? "first" : ""}">
          <div class="mp-pod-rank">#${i + 1}</div>
          <span class="mp-swatch" style="background:${pl.color};width:18px;height:18px"></span>
          <div style="font-weight:600">${esc(pl.name)}</div>
          <div class="mp-pod-depth num">${F.fm(pl.pts * 10)}</div>
          <div class="label">${F.zoneAt(pl.pts * 10)}</div>
          ${pl.bestAns ? `<div class="mp-msg" style="font-size:11px">Best find: ${esc(pl.bestAns)} (+${F.fm(pl.bestPts * 10)})</div>` : ""}
        </div>
      `).join("")}
    </div>
    <div class="panel">
      <div class="label" style="margin-bottom:8px">Full leaderboard</div>
      <div class="mp-players">
        ${ranked.map((pl, i) => `
          <div class="mp-player">
            <div class="mp-player-l">
              <span class="label num" style="min-width:22px">#${i + 1}</span>
              <span class="mp-swatch" style="background:${pl.color}"></span>
              <div>
                <div class="mp-player-name">${esc(pl.name)}</div>
                <div class="mp-msg" style="font-size:11px">${F.zoneAt(pl.pts * 10)}${pl.bestAns ? " · Best: " + esc(pl.bestAns) : ""}</div>
              </div>
            </div>
            <span class="num" style="font:700 16px var(--pixel)">${F.fm(pl.pts * 10)}</span>
          </div>
        `).join("")}
      </div>
    </div>
    ${canReact ? reactBarHtml() : ""}
    <div class="mp-actions">
      ${onPlayAgain ? `<button class="big wide" id="mpPlayAgain">&#9660; Play again &#9660;</button>` : ""}
      <button class="wide" id="mpDoneHome">Surface</button>
    </div>
  `, true);

  if (LR.role) wireReactBar();
  if (isTv) wireFullscreenBtn($("lrFsBtn"));
  if (onPlayAgain && $("mpPlayAgain")) $("mpPlayAgain").onclick = onPlayAgain;
  $("mpDoneHome").onclick = exitToHome;
}

/* ========================================================================
   MODE 1: LIVE ROOM & TV MODE (Jackbox-style TV + phones via PeerJS)
   ======================================================================== */
function openLiveMenu(prefillCode, tvDirect, preferredBroker, opts){
  PP = null;
  cleanupLiveRoom();
  let tab = prefillCode ? "join" : "host";
  let displayMode = tvDirect ? "tv" : "tv";
  let poolKey = (opts && opts.poolKey) || (activeCustomPack ? "custom" : "general");
  if (poolKey === "custom" && !activeCustomPack) poolKey = "general";
  let rounds = (opts && opts.rounds !== undefined) ? opts.rounds : (poolKey === "custom" && activeCustomPack ? Math.min(10, activeCustomPack.prompts.length) : 7);
  const st = Object.assign(mpDefaultChaos(), { dupPenalty: false });
  let teamBattle = false;
  let hostName = getSavedName() || "Host";
  let joinName = getSavedName() || "";
  let joinCode = (prefillCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
  let errMsg = "";
  let busy = false;

  if (tvDirect) document.body.classList.add("tv-mode");

  function renderMenu(){
    document.body.classList.toggle("tv-mode", tab === "host" && displayMode === "tv");
    enterMpView(`
      <div class="panel">
        <div class="mp-head">
          <h2>${tvDirect && tab === "host" ? "TV Mode · Present on TV" : "Live room"}</h2>
          <div class="mp-head-btns">
            ${tab === "host" && displayMode === "tv" ? '<button class="mp-back" id="lrMenuFs">Fullscreen</button>' : ""}
            <button class="mp-back" id="mpBackHome">Surface</button>
          </div>
        </div>
        <div class="mp-tabs" style="margin-top:10px">
          <button type="button" id="tabHost" class="${tab === "host" ? "active" : ""}">Host on TV / screen</button>
          <button type="button" id="tabJoin" class="${tab === "join" ? "active" : ""}">Join from phone</button>
        </div>
      </div>
      ${errMsg ? `<div class="mp-err">${esc(errMsg)}</div>` : ""}
      ${tab === "host" ? `
        <div class="panel" style="display:flex;flex-direction:column;gap:12px">
          <div class="mp-field">
            <span class="label">Room display mode</span>
            <div class="mp-pills" id="lrDisplay">
              <button type="button" data-m="tv" class="${displayMode === "tv" ? "active" : ""}">TV / Spectator host</button>
              <button type="button" data-m="play" class="${displayMode === "play" ? "active" : ""}">Host also plays</button>
            </div>
            <div class="mp-msg">${displayMode === "tv" ? "16:9 TV view: big QR code, submarines, prompts, and leaderboard. Play solo from your phone or with up to 8 friends. Player 1 can drive rounds from the couch." : "Host gets an answer box too alongside everyone else."}</div>
          </div>
          ${displayMode === "play" ? `
            <div class="mp-field">
              <label class="label" for="lrHostName">Your name</label>
              <input id="lrHostName" type="text" maxlength="16" value="${esc(hostName)}" placeholder="Host">
            </div>
          ` : ""}
          <div class="mp-field">
            <span class="label">Battle format</span>
            <div class="mp-pills" id="lrTeamMode">
              <button type="button" data-tb="0" class="${!teamBattle ? "active" : ""}">Free-for-all</button>
              <button type="button" data-tb="1" class="${teamBattle ? "active" : ""}">Team Battle (Red vs Blue)</button>
            </div>
            ${teamBattle ? '<div class="mp-msg">Players split into Red Sub vs Blue Sub and race to the Earth\'s core together! Average depth keeps uneven teams fair.</div>' : ""}
          </div>
          ${mpCustomBannerHtml("lr")}
          <div class="mp-field">
            <span class="label">Question pool</span>
            <div class="mp-pills" id="lrPools">
              ${mpPoolKeys().map(k => `<button type="button" data-pool="${k}" class="${k === poolKey ? "active" : ""}">${esc(mpPoolLabel(k))}</button>`).join("")}
            </div>
          </div>
          <div class="mp-field">
            <span class="label">Prompts</span>
            <div class="mp-pills" id="lrRounds">
              ${mpPillsHtml(rounds)}
            </div>
          </div>
          ${ownToggleHtml("lr", st)}
          ${voteToggleHtml("lr", st)}
          ${mpChaosTogglesHtml("lr", st, rounds)}
          <button class="big" id="lrCreateBtn" ${busy ? "disabled" : ""}>${busy ? "Opening room..." : "&#9660; Open TV room &#9660;"}</button>
        </div>
      ` : `
        <div class="panel" style="display:flex;flex-direction:column;gap:12px">
          <div class="mp-field">
            <label class="label" for="lrJoinName">Your name</label>
            <input id="lrJoinName" type="text" maxlength="16" value="${esc(joinName)}" placeholder="Diver name">
          </div>
          <div class="mp-field">
            <label class="label" for="lrJoinCode">4-letter room code</label>
            <input id="lrJoinCode" type="text" maxlength="4" value="${esc(joinCode)}" placeholder="K9MP" style="text-transform:uppercase;letter-spacing:.25em;font:700 22px var(--pixel)">
          </div>
          <button class="big" id="lrJoinBtn" ${busy ? "disabled" : ""}>${busy ? "Connecting..." : "&#9660; Join room &#9660;"}</button>
        </div>
      `}
    `, false);

    wireFullscreenBtn($("lrMenuFs"));
    $("mpBackHome").onclick = exitToHome;
    $("tabHost").onclick = () => { tab = "host"; errMsg = ""; renderMenu(); };
    $("tabJoin").onclick = () => { tab = "join"; errMsg = ""; renderMenu(); };

    if (tab === "host") {
      $("lrDisplay").querySelectorAll("button").forEach(b => {
        b.onclick = () => { displayMode = b.getAttribute("data-m"); renderMenu(); };
      });
      $("lrTeamMode").querySelectorAll("button").forEach(b => {
        b.onclick = () => { teamBattle = b.getAttribute("data-tb") === "1"; renderMenu(); };
      });
      if ($("lrHostName")) $("lrHostName").oninput = e => { hostName = e.target.value; };
      $("lrPools").querySelectorAll("button").forEach(b => {
        b.onclick = () => {
          poolKey = b.getAttribute("data-pool");
          $("lrPools").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
        };
      });
      if ($("lrClearCustom")) $("lrClearCustom").onclick = () => { activeCustomPack = null; if (poolKey === "custom") poolKey = "general"; renderMenu(); };
      $("lrRounds").querySelectorAll("button").forEach(b => {
        b.onclick = () => {
          rounds = +b.getAttribute("data-r");
          renderMenu();
        };
      });
      wireMpChaosToggles("lr", st, () => rounds, renderMenu);
      wireVoteToggle("lr", st);
      wireOwnToggle("lr", st);
      $("lrCreateBtn").onclick = async () => {
        busy = true; errMsg = ""; renderMenu();
        if (displayMode === "play") saveName(hostName);
        const effectiveRounds = (poolKey === "custom" && activeCustomPack && !mpIsEndless(rounds))
          ? Math.min(rounds, activeCustomPack.prompts.length) : rounds;
        try {
          await startHostRoom({
            displayMode,
            poolKey,
            rounds: effectiveRounds,
            dupPenalty: !st.clashEnabled && !!st.dupPenalty,
            chaosEnabled: !!st.chaosEnabled,
            sabotageEnabled: !!(st.chaosEnabled && st.sabotageEnabled),
            clashEnabled: !!(st.chaosEnabled && st.clashEnabled),
            wagerEnabled: !!(st.chaosEnabled && st.wagerEnabled && !mpIsEndless(effectiveRounds)),
            bossEnabled: !!st.bossEnabled,
            voteEnabled: !!st.voteEnabled,
            ownEnabled: !!st.ownEnabled,
            customPackEncoded: poolKey === "custom" && activeCustomPack ? activeCustomPack.encoded : null,
            customPackTitle: poolKey === "custom" && activeCustomPack ? activeCustomPack.title : null,
            teamBattle,
            hostName: (hostName || "Host").trim().slice(0, 16) || "Host"
          });
        } catch (err) {
          busy = false;
          errMsg = err && err.message ? err.message : "Could not open live room.";
          renderMenu();
        }
      };
    } else {
      $("lrJoinName").oninput = e => { joinName = e.target.value; };
      $("lrJoinCode").oninput = e => {
        joinCode = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
        e.target.value = joinCode;
      };
      $("lrJoinBtn").onclick = async () => {
        const cleanName = saveName(joinName) || "Diver";
        const code = joinCode.trim().toUpperCase();
        if (code.length !== 4) { errMsg = "Enter the 4-letter room code shown on the TV screen."; renderMenu(); return; }
        busy = true; errMsg = ""; renderMenu();
        try {
          await joinLiveRoom(code, cleanName, preferredBroker);
        } catch (err) {
          busy = false;
          errMsg = err && err.message ? err.message : "Could not join room.";
          renderMenu();
        }
      };
      if (prefillCode) {
        try { $("lrJoinName").focus({ preventScroll: true }); } catch (e) {}
      }
    }
  }
  renderMenu();
}

/* --- Host side --- */
function controllerId(){
  if (!LR.settings || LR.settings.displayMode !== "tv") return null;
  const firstRemote = LR.players.find(p => !p.isHost);
  return firstRemote ? firstRemote.id : null;
}

async function openHostViaPeerJS(){
  const PeerCtor = await ensurePeerJS();
  let attempt = 0;
  async function openPeer(){
    const code = makeRoomCode();
    const peerId = "fathom-room-" + code;
    return new Promise((resolve, reject) => {
      const peer = new PeerCtor(peerId, { debug: 0 });
      const timer = setTimeout(() => {
        try { peer.destroy(); } catch (e) {}
        reject(new Error("Timed out connecting to PeerJS signaling server. Your network may block WebRTC signaling."));
      }, 9000);
      peer.on("open", () => { clearTimeout(timer); resolve({ peer, code, transport: "peerjs", brokerIndex: -1, brokerName: "PeerJS" }); });
      peer.on("error", err => {
        clearTimeout(timer);
        try { peer.destroy(); } catch (e) {}
        if (err && err.type === "unavailable-id" && attempt < 4) {
          attempt++;
          openPeer().then(resolve, reject);
        } else {
          reject(new Error("PeerJS signaling error: " + (err && err.type ? err.type : "connection failed") + ". Pass & Play and Challenge Links work offline."));
        }
      });
    });
  }
  return openPeer();
}

async function startHostRoom(settings){
  PP = null;
  let opened = null;
  if (typeof window !== "undefined" && window.FathomRelay && typeof window.FathomRelay.openHost === "function") {
    try {
      const code = makeRoomCode();
      const peer = await window.FathomRelay.openHost(code);
      opened = { peer, code, transport: "relay", brokerIndex: peer.brokerIndex, brokerName: peer.brokerName };
    } catch (relayErr) {
      opened = null;
    }
  }
  if (!opened) {
    opened = await openHostViaPeerJS();
  }

  const { peer, code, transport, brokerIndex, brokerName } = opened;
  LR = {
    role: "host",
    peer,
    transport,
    brokerIndex,
    brokerName,
    conns: new Map(),
    hostConn: null,
    code,
    settings,
    players: [],
    order: [],
    roundIdx: 0,
    submissions: new Map(),
    myId: settings.displayMode === "play" ? "host" : null,
    customPrompts: settings.poolKey === "custom" && activeCustomPack ? activeCustomPack.prompts : null,
    partyState: null,
    wagerState: null,
    lastSabotageLog: [],
    curBoss: null,
    phase: "lobby",
  };
  document.body.classList.toggle("tv-mode", settings.displayMode === "tv");
  if (settings.displayMode === "play") {
    LR.players.push({
      id: "host",
      name: settings.hostName,
      color: settings.teamBattle ? TEAM_META.red.color : SUB_COLORS[0],
      team: settings.teamBattle ? "red" : null,
      pts: 0,
      bestAns: "",
      bestPts: 0,
      isHost: true,
      locked: false,
    });
  }

  peer.on("connection", conn => {
    conn.on("data", msg => handleHostMsg(conn, msg));
    conn.on("close", () => {
      LR.conns.delete(conn.peer);
      LR.players = LR.players.filter(p => p.id !== conn.peer);
      broadcast({ type: "lobby", players: publicPlayers(), settings: LR.settings, controllerId: controllerId() });
      if (LR.phase === "lobby") renderHostLobby();
      else if (LR.phase === "round") {
        updateHostRoundStatus();
        checkHostRoundComplete();
      } else if (LR.phase === "vote") checkHostVoteComplete();
    });
  });

  renderHostLobby();
}

function publicPlayers(){
  const cid = controllerId();
  return LR.players.map(p => ({
    id: p.id, name: p.name, color: p.color, team: p.team || null, pts: p.pts,
    bestAns: p.bestAns, bestPts: p.bestPts, locked: !!p.locked,
    isController: p.id === cid,
  }));
}
function broadcast(msg){
  LR.conns.forEach(c => { try { if (c.open) c.send(msg); } catch (e) {} });
}

function hostStartNewDive(){
  if (LR.players.length < 1) return;
  LR.order = mpBuildOrderFor(LR.settings.poolKey, LR.settings.rounds, LR.customPrompts);
  xmasMpTheme(LR.settings.poolKey);
  LR.roundIdx = 0;
  LR.players.forEach(p => { p.pts = 0; p.bestAns = ""; p.bestPts = 0; p.locked = false; });
  const party = P();
  LR.partyState = (LR.settings.sabotageEnabled && party) ? party.initState(LR.players, { startGadget: "random" }) : null;
  if (LR.partyState) LR.partyState.afterDark = LR.settings.poolKey === "afterdark";
  LR.wagerState = (LR.settings.wagerEnabled && !mpIsEndless(LR.settings.rounds) && party) ? party.initWagers({ wagerEnabled: true, rounds: LR.settings.rounds }) : null;
  LR.lastSabotageLog = [];
  LR.curBoss = null;
  if (party) party.setActiveState(LR.partyState);
  startHostRound();
}

function hostAdvanceFromReveal(){
  if (LR.phase !== "reveal") return;
  const isFinal = !mpIsEndless(LR.settings.rounds) && LR.roundIdx >= LR.settings.rounds - 1;
  if (isFinal) {
    LR.phase = "podium";
    const finalStandings = publicPlayers();
    broadcast({ type: "podium", players: finalStandings, controllerId: controllerId() });
    showPodium(LR.players, "TV Room " + LR.code + " · Dive complete", hostStartNewDive, { isTv: LR.settings.displayMode === "tv", teamBattle: !!LR.settings.teamBattle });
  } else {
    LR.roundIdx++;
    if (mpIsEndless(LR.settings.rounds) && LR.roundIdx >= LR.order.length) LR.order = LR.order.concat(mpBuildOrderFor(LR.settings.poolKey, 0, LR.customPrompts));
    startHostRound();
  }
}

function handleHostMsg(conn, msg){
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "join") {
    if (LR.players.length >= 8) {
      conn.send({ type: "error", message: "Room is full (max 8 players)." });
      return;
    }
    if (LR.phase !== "lobby") {
      conn.send({ type: "error", message: "This dive has already started." });
      return;
    }
    LR.conns.set(conn.peer, conn);
    const team = LR.settings.teamBattle ? nextBalancedTeam(LR.players) : null;
    const usedColors = new Set(LR.players.map(p => p.color));
    const color = team ? TEAM_META[team].color : (SUB_COLORS.find(c => !usedColors.has(c)) || SUB_COLORS[LR.players.length % SUB_COLORS.length]);
    const cleanName = String(msg.name || "Diver").trim().slice(0, 16) || "Diver";
    const pl = { id: conn.peer, name: cleanName, color, team, pts: 0, bestAns: "", bestPts: 0, isHost: false, locked: false };
    LR.players.push(pl);
    sfx("join");
    const cid = controllerId();
    conn.send({ type: "joined", playerId: pl.id, color: pl.color, code: LR.code, settings: LR.settings, players: publicPlayers(), controllerId: cid });
    broadcast({ type: "lobby", players: publicPlayers(), settings: LR.settings, controllerId: cid });
    renderHostLobby();
  } else if (msg.type === "submit" && LR.phase === "round" && msg.round === LR.roundIdx) {
    const pl = LR.players.find(p => p.id === conn.peer);
    if (!pl || LR.submissions.has(pl.id)) return;
    const p = mpGetPrompt(LR.settings.poolKey, LR.order[LR.roundIdx], LR.customPrompts);
    const ans = msg.typed ? mpMatch(p, msg.typed) || (msg.own ? ownAnswer(p, msg.typed) : null) : null;
    LR.submissions.set(pl.id, {
      id: pl.id,
      name: pl.name,
      color: pl.color,
      answerName: ans ? ans.name : "",
      own: !!(ans && ans.own),
      pop: ans && typeof ans.pop === "number" ? ans.pop : null,
      typed: String(msg.typed || "").trim(),
      pts: ans ? ans.pts : 0,
    });
    pl.locked = true;
    broadcast({ type: "status", lockedIds: [...LR.submissions.keys()] });
    updateHostRoundStatus();
    checkHostRoundComplete();
  } else if (msg.type === "vote" && LR.phase === "vote" && msg.round === LR.roundIdx) {
    hostCastVote(conn.peer, msg.k);
  } else if (msg.type === "react") {
    hostReact(conn.peer, msg.k);
  } else if (msg.type === "switchTeam" && LR.phase === "lobby" && LR.settings.teamBattle) {
    const pl = LR.players.find(p => p.id === conn.peer);
    if (!pl) return;
    pl.team = pl.team === "blue" ? "red" : "blue";
    pl.color = TEAM_META[pl.team].color;
    broadcast({ type: "lobby", players: publicPlayers(), settings: LR.settings, controllerId: controllerId() });
    renderHostLobby();
  } else if ((msg.type === "gadget_use" || msg.type === "gadget") && LR.phase === "reveal" && LR.partyState && P()) {
    const pl = LR.players.find(p => p.id === conn.peer);
    if (!pl) return;
    const res = P().useGadget(LR.partyState, pl.id, msg.target, msg.gadget);
    try { conn.send({ type: "gadget_ack", ok: res.ok, reason: res.reason || null }); } catch (e) {}
  } else if ((msg.type === "wager_set" || msg.type === "wager") && LR.wagerState && P()) {
    const pl = LR.players.find(p => p.id === conn.peer);
    if (!pl) return;
    P().setWager(LR.wagerState, pl.id, msg.pct);
  } else if (msg.type === "ctrl") {
    // Allow Player 1 (controller) to drive TV Mode from the couch!
    if (conn.peer !== controllerId()) return;
    if (msg.action === "start" && LR.phase === "lobby") hostStartNewDive();
    else if (msg.action === "next" && LR.phase === "reveal") hostAdvanceFromReveal();
    else if (msg.action === "again" && LR.phase === "podium") hostStartNewDive();
  }
}

function renderHostLobby(){
  LR.phase = "lobby";
  syncSubs(LR.players, null);
  const relaySuffix = (LR.transport === "relay" && LR.brokerIndex > 0) ? "&r=" + LR.brokerIndex : "";
  const joinUrl = baseUrl() + "?room=" + LR.code + relaySuffix;
  const s = LR.settings;
  const isTv = s.displayMode === "tv";
  const cid = controllerId();

  enterMpView(`
    <div class="panel">
      <div class="mp-head">
        <h2>${isTv ? "Fathom TV · Room " + esc(LR.code) : "Live room lobby"}</h2>
          <span class="mp-badge ${LR.transport === "relay" ? "relay" : ""}" id="lrConnBadge">${LR.transport === "relay" ? "Live Relay connected" : "Direct P2P"}</span>
        <div class="mp-head-btns">
          ${isTv ? '<button class="mp-back" id="lrFsBtn">Fullscreen</button>' : ""}
          <button class="mp-back" id="lrClose">Surface / Leave</button>
        </div>
      </div>
      <div class="mp-msg" style="margin-top:6px">
        ${esc(mpPoolLabel(s.poolKey))} · ${mpRoundsText(s.rounds)}${s.teamBattle ? " · Team Battle (Red vs Blue)" : ""}${s.dupPenalty ? " · Duplicate penalty ON" : ""}${s.voteEnabled ? " · Voting ON (3+ divers)" : ""} · ${isTv ? "Solo TV + phone or up to 8 players" : "Host playing"}
      </div>
    </div>
    ${s.teamBattle ? teamScoreboardHtml(LR.players) : ""}
    <div class="tv-layout">
      <div class="panel mp-code-box">
        <div class="label">Scan on your phone or enter code</div>
        <div class="mp-code">${esc(LR.code)}</div>
        <div class="mp-qr-wrap">
          <canvas id="lrQrCanvas" aria-label="QR code to join room ${esc(LR.code)}"></canvas>
          <div class="mp-msg" style="font-size:12px">${esc(joinUrl)}</div>
        </div>
        <button id="lrCopyLink" style="margin-top:10px;width:100%">Copy join link</button>
      </div>
      <div class="panel" style="display:flex;flex-direction:column;gap:10px">
        <div class="mp-head">
          <span class="label">Divers (${LR.players.length} / 8)</span>
          <span class="mp-msg" style="font-size:11px">${isTv ? "1+ player can start" : "Ready when you are"}</span>
        </div>
        <div class="mp-players" id="lrLobbyPlayers">
          ${LR.players.length ? LR.players.map(pl => `
            <div class="mp-player">
              <div class="mp-player-l">
                <span class="mp-swatch" style="background:${pl.color}"></span>
                <span class="mp-player-name">${esc(pl.name)}${s.teamBattle ? teamBadgeHtml(pl.team) : ""}</span>
              </div>
              <div style="display:flex;align-items:center;gap:6px">
                ${s.teamBattle ? `<button type="button" class="tb-switch" data-switch="${esc(pl.id)}">Switch</button>` : ""}
                <span class="mp-badge ${pl.id === cid ? "ctrl" : ""}">${pl.isHost ? "HOST" : pl.id === cid ? "CONTROLLER" : "READY"}</span>
              </div>
            </div>
          `).join("") : `<div class="mp-msg">Scan the QR code with your phone to connect. Player 1 gets Start / Next controls right on their phone.</div>`}
        </div>
        <button class="big" id="lrStartDive" ${LR.players.length < 1 ? "disabled" : ""}>&#9660; Start dive &#9660;</button>
      </div>
    </div>
  `, false);

  wireFullscreenBtn($("lrFsBtn"));
  QR.draw($("lrQrCanvas"), joinUrl, isTv ? 8 : 6);
  $("lrCopyLink").onclick = () => copyText(joinUrl, $("lrCopyLink"), "Join link copied!");
  $("lrClose").onclick = surfaceFromMatch;
  $("lrStartDive").onclick = hostStartNewDive;
  if (s.teamBattle) {
    document.querySelectorAll("button[data-switch]").forEach(btn => {
      btn.onclick = () => {
        const pid = btn.getAttribute("data-switch");
        const pl = LR.players.find(p => p.id === pid);
        if (!pl) return;
        pl.team = pl.team === "blue" ? "red" : "blue";
        pl.color = TEAM_META[pl.team].color;
        broadcast({ type: "lobby", players: publicPlayers(), settings: LR.settings, controllerId: controllerId() });
        renderHostLobby();
      };
    });
  }
}

function startHostRound(){
  LR.phase = "round";
  LR.submissions = new Map();
  LR.players.forEach(p => { p.locked = false; });
  const promptIdx = LR.order[LR.roundIdx];
  const p = mpGetPrompt(LR.settings.poolKey, promptIdx, LR.customPrompts);
  const isTv = LR.settings.displayMode === "tv";
  const party = P();
  const boss = B();

  LR.lastSabotageLog = [];
  const activeEffects = {};
  if (LR.partyState && party) {
    if (LR.roundIdx > 0) {
      const depthsM = {};
      LR.players.forEach(pl => { depthsM[pl.id] = pl.pts * 10; });
      const rRes = party.resolveGadgets(LR.partyState, depthsM);
      LR.players.forEach(pl => {
        if (typeof rRes.depths[pl.id] === "number") {
          pl.pts = Math.max(0, Math.round(rRes.depths[pl.id] / 10));
        }
      });
      LR.lastSabotageLog = (LR.partyState.log || []).slice();
    }
    LR.players.forEach(pl => {
      activeEffects[pl.id] = party.getActiveEffectsForRound(LR.partyState, pl.id);
    });
  }

  const bossCfg = mpCheckBoss(LR.settings.rounds, LR.roundIdx, LR.settings.bossEnabled);
  LR.curBoss = bossCfg;
  const roundLimitMs = bossCfg ? Math.max(4000, Math.round(F.LIMIT * bossCfg.timeMultiplier)) : F.LIMIT;
  const isWagerRound = !!(LR.wagerState && party && party.isWagerRound(LR.wagerState, LR.roundIdx, LR.settings.rounds));

  broadcast({
    type: "round",
    poolKey: LR.settings.poolKey,
    afterDark: LR.settings.poolKey === "afterdark",
    round: LR.roundIdx,
    total: LR.settings.rounds,
    promptIdx,
    q: p.q,
    previewMs: F.PREVIEW,
    limitMs: roundLimitMs,
    bossCfg: bossCfg || null,
    activeEffects,
    isWagerRound,
    controllerId: controllerId(),
  });

  syncSubs(LR.players, null);
  const hostPlays = LR.settings.displayMode === "play";
  const standings = [...LR.players].sort((a, b) => b.pts - a.pts);

  enterMpView(`
    <div class="tv-layout">
      <div class="panel">
        <div class="qhead">
          <span class="label">Room ${esc(LR.code)} · ${mpRoundText(LR.roundIdx, LR.settings.rounds)}</span>
          <div style="display:flex;align-items:center;gap:10px">
            ${isTv ? '<button class="mp-back" id="lrFsBtn">Fullscreen</button>' : ""}
            <span class="num tv-secs" id="mpSecs" style="font:700 24px var(--pixel)">3</span>
          </div>
        </div>
        <div id="mpBossBadge"></div>
        <div id="mpStunSlot"></div>
        <h2 class="tv-prompt" style="font:600 22px/1.35 var(--mono);min-height:2.4em;margin:6px 0 14px">${esc(p.q)}</h2>
        <div class="bar" id="mpBar"><b id="mpBarFill"></b></div>
        <div class="label phase" id="mpPhase">Read the prompt</div>
        ${hostPlays ? `
          <form class="entry" id="mpEntry" autocomplete="off">
            <input id="mpAnswer" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" placeholder="Type one answer" style="flex:1;min-width:0;font:500 18px var(--mono);color:var(--ink);background:#040b1f;border:2px solid var(--rim);padding:12px">
            <button id="mpSend" type="submit" disabled>Send</button>
          </form>
          <div id="mpFeedback" style="min-height:1.5em;color:var(--pink);font-size:13px;margin-top:8px"></div>
        ` : `<div class="mp-msg" style="margin-top:12px">Type your answer on your phone...</div>`}
      </div>
      <div style="display:flex;flex-direction:column;gap:10px">
        ${LR.settings.teamBattle ? teamScoreboardHtml(LR.players) : ""}
      <div class="panel">
        <div class="label" style="margin-bottom:8px">Divers · Live status</div>
        <div class="mp-players" id="lrRoundStatus">
          ${standings.map(pl => `
            <div class="mp-player" data-pid="${esc(pl.id)}">
              <div class="mp-player-l">
                <span class="mp-swatch" style="background:${pl.color}"></span>
                <span class="mp-player-name">${esc(pl.name)}${LR.settings.teamBattle ? teamBadgeHtml(pl.team) : ""}</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px">
                <span class="num" style="font:700 15px var(--pixel)">${F.fm(pl.pts * 10)}</span>
                <span class="mp-badge ${pl.locked ? "done" : ""}">${pl.locked ? "&#10003; LOCKED" : "THINKING"}</span>
              </div>
            </div>
          `).join("")}
        </div>
      </div>
      </div>
    </div>
  `, true);

  if (isTv) wireFullscreenBtn($("lrFsBtn"));
  if (bossCfg && boss) {
    boss.renderBossBadge($("mpBossBadge"), bossCfg);
    try { boss.playBossAlarm(); } catch (e) {}
  }

  let phase = "preview";
  let t0 = performance.now();
  let ended = false;
  let hostStunLocked = false;
  const hostEff = hostPlays ? activeEffects["host"] : null;
  if (hostPlays && hostEff && hostEff.inked && party) {
    try { if (window.FathomAutocomplete && window.FathomAutocomplete.setDisabled) window.FathomAutocomplete.setDisabled(true); } catch (e) {}
    const hostPanel = $("mpBossBadge") ? $("mpBossBadge").parentElement : null;
    if (hostPanel) {
      hostPanel.style.position = "relative";
      party.renderInkOverlay(hostPanel, { taps: 3, autoMs: 5000, afterDark: mpAfterDarkOn(), onClear: () => mpClearAutocompleteLock() });
    }
  }

  if (hostPlays) {
    $("mpEntry").addEventListener("submit", e => {
      e.preventDefault();
      if (phase !== "answer" || LR.submissions.has("host") || hostStunLocked) return;
      const v = $("mpAnswer").value;
      if (!v.trim()) return;
      const ans = mpSubmit(p, v);
      if (ans) {
        mpClearAutocompleteLock();
        const hp = LR.players.find(x => x.id === "host");
        LR.submissions.set("host", { id: "host", name: hp.name, color: hp.color, answerName: ans.name, own: !!ans.own, pop: typeof ans.pop === "number" ? ans.pop : null, typed: v.trim(), pts: ans.pts });
        hp.locked = true;
        sfx("score", F.tierOf(ans.pts)[2], ans.pts);
        $("mpAnswer").disabled = true;
        $("mpSend").disabled = true;
        $("mpFeedback").style.color = "#34f59a";
        $("mpFeedback").textContent = "Locked in! Waiting for other divers...";
        broadcast({ type: "status", lockedIds: [...LR.submissions.keys()] });
        updateHostRoundStatus();
        checkHostRoundComplete();
        return;
      }
      $("mpFeedback").style.color = "var(--pink)";
      mpRejected(p, v);
    sfx("wrong");
      $("mpAnswer").classList.remove("shake");
      void $("mpAnswer").offsetWidth;
      $("mpAnswer").classList.add("shake");
    });
    try { $("mpAnswer").focus({ preventScroll: true }); } catch (e) {}
  }

  function tick(){
    if (ended || LR.phase !== "round") return;
    const now = performance.now(), el = now - t0;
    if (phase === "preview") {
      $("mpBarFill").style.transform = "scaleX(1)";
      $("mpSecs").textContent = Math.max(1, Math.ceil((F.PREVIEW - el) / 1000));
      if (el >= F.PREVIEW) {
        phase = "answer"; t0 = now;
        $("mpPhase").textContent = "Answer now";
        if (hostPlays && !LR.submissions.has("host")) {
          if (hostEff && hostEff.stunned && party) {
            hostStunLocked = true;
            $("mpAnswer").disabled = true;
            $("mpSend").disabled = true;
            party.renderStunBadge($("mpStunSlot"), hostEff, {
              onDone: () => {
                hostStunLocked = false;
                if (LR.phase === "round" && !LR.submissions.has("host")) {
                  $("mpAnswer").disabled = false;
                  $("mpSend").disabled = false;
                }
              }
            });
          } else {
            $("mpSend").disabled = false;
          }
        }
      }
    } else if (phase === "answer") {
      const left = Math.max(0, roundLimitMs - el);
      $("mpBarFill").style.transform = "scaleX(" + (left / roundLimitMs) + ")";
      $("mpSecs").textContent = Math.ceil(left / 1000);
      mpCountdownTick(left);
      $("mpBar").classList.toggle("low", left < 6000);
      if (left <= 0) {
        ended = true;
        if (hostPlays && !LR.submissions.has("host")) {
          const hp = LR.players.find(x => x.id === "host");
          const v = $("mpAnswer").value;
          const ans = v.trim() ? mpMatch(p, v) : null;
          LR.submissions.set("host", { id: "host", name: hp.name, color: hp.color, answerName: ans ? ans.name : "", own: !!(ans && ans.own), typed: v.trim(), pts: ans ? ans.pts : 0 });
          hp.locked = true;
        }
        mpSetTimeout(() => { if (LR.phase === "round") finishHostRound(); }, 1200);
        return;
      }
    }
    activeRaf = requestAnimationFrame(tick);
  }
  activeRaf = requestAnimationFrame(tick);
}

function updateHostRoundStatus(){
  const box = $("lrRoundStatus");
  if (!box) return;
  const standings = [...LR.players].sort((a, b) => b.pts - a.pts);
  box.innerHTML = standings.map(pl => `
    <div class="mp-player">
      <div class="mp-player-l">
        <span class="mp-swatch" style="background:${pl.color}"></span>
        <span class="mp-player-name">${esc(pl.name)}${LR.settings.teamBattle ? teamBadgeHtml(pl.team) : ""}</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px">
        <span class="num" style="font:700 15px var(--pixel)">${F.fm(pl.pts * 10)}</span>
        <span class="mp-badge ${pl.locked ? "done" : ""}">${pl.locked ? "&#10003; LOCKED" : "THINKING"}</span>
      </div>
    </div>
  `).join("");
}

function checkHostRoundComplete(){
  if (LR.phase !== "round") return;
  if (LR.players.length > 0 && LR.players.every(p => LR.submissions.has(p.id))) {
    finishHostRound();
  }
}

function hostScored(){
  const party = P();
  const rawEntries = LR.players.map(pl => {
    const sub = LR.submissions.get(pl.id);
    if (sub) return Object.assign({}, sub, { team: pl.team || null });
    return { id: pl.id, name: pl.name, color: pl.color, team: pl.team || null, answerName: "", pop: null, typed: "", pts: 0 };
  });
  if (LR.settings.clashEnabled && party) {
    const cr = party.resolveClashes(rawEntries, { clashEnabled: true });
    return { scored: cr.entries, clashSummary: cr.summary || [] };
  }
  return { scored: applyDuplicatePenalty(rawEntries, LR.settings.dupPenalty), clashSummary: [] };
}

function startHostVote(){
  LR.ballot = null;
  if (!LR.settings.voteEnabled || LR.players.length < VOTE_MIN) return false;
  const cards = voteCards(hostScored().scored);
  if (!cards.length) return false;
  LR.ballot = { cards, votes: new Map() };
  if (cards.length < 2) return false; // one answer standing: it wins the vote outright
  LR.phase = "vote";
  mpClearAutocompleteLock();
  clearMpTimers();
  const p = mpGetPrompt(LR.settings.poolKey, LR.order[LR.roundIdx], LR.customPrompts);
  const isTv = LR.settings.displayMode === "tv";
  const names = cards.map(c => ({ name: c.name }));
  LR.conns.forEach((c, id) => {
    const pl = LR.players.find(x => x.id === id);
    if (!pl) return;
    try { if (c.open) c.send({ type: "vote", round: LR.roundIdx, q: p.q, cards: names, blocked: voteBlocked(cards, pl, LR.players), ms: VOTE_MS }); } catch (e) {}
  });
  const host = LR.settings.displayMode === "play" ? LR.players.find(x => x.id === "host") : null;
  enterMpView(`
    <div class="panel">
      <div class="qhead">
        <span class="label">Room ${esc(LR.code)} · Vote for the best answer</span>
        <span class="num" id="mpVoteSecs" style="font:700 24px var(--pixel)">${VOTE_MS / 1000}</span>
      </div>
      <h2 class="tv-prompt" style="font:600 22px/1.35 var(--mono);margin:6px 0 14px">${esc(p.q)}</h2>
      ${voteListHtml(cards, host ? voteBlocked(cards, host, LR.players) : null)}
      <div class="mp-msg" id="mpVoteStatus" role="status" style="margin-top:12px"></div>
    </div>
  `, true);
  if (isTv) { const v = $("mpView"); if (v) v.querySelectorAll(".mp-vote-card").forEach(b => b.classList.add("show")); }
  if (host) wireBallot(k => hostCastVote("host", k));
  updateHostVoteStatus();
  const round = LR.roundIdx;
  voteCountdown(VOTE_MS, () => LR.phase === "vote" && LR.roundIdx === round, finishHostRound);
  checkHostVoteComplete();
  return true;
}
function hostVoters(){ return LR.players.filter(v => voteCanPick(LR.ballot.cards, v, LR.players)); }
function updateHostVoteStatus(){
  const text = LR.ballot.votes.size + " / " + hostVoters().length + " votes in";
  if ($("mpVoteStatus")) $("mpVoteStatus").textContent = text;
  broadcast({ type: "voteStatus", text });
}
function hostCastVote(id, k){
  const voter = LR.players.find(x => x.id === id);
  if (LR.phase !== "vote" || !voter || LR.ballot.votes.has(id)) return;
  if (!Number.isInteger(k) || !LR.ballot.cards[k] || voteBlocked(LR.ballot.cards, voter, LR.players).includes(k)) return;
  LR.ballot.votes.set(id, k);
  updateHostVoteStatus();
  checkHostVoteComplete();
}
function checkHostVoteComplete(){
  if (LR.phase === "vote" && hostVoters().every(v => LR.ballot.votes.has(v.id))) finishHostRound();
}

function finishHostRound(){
  if (LR.phase === "round") { if (startHostVote()) return; }
  else if (LR.phase !== "vote") return;
  LR.phase = "reveal";
  mpClearAutocompleteLock();
  clearMpTimers();
  const promptIdx = LR.order[LR.roundIdx];
  const p = mpGetPrompt(LR.settings.poolKey, promptIdx, LR.customPrompts);
  const isTv = LR.settings.displayMode === "tv";
  const party = P();
  const { scored, clashSummary } = hostScored();
  if (LR.ballot) applyVotes(scored, LR.ballot.cards, LR.ballot.votes, LR.players);
  LR.ballot = null;

  const bossCfg = LR.curBoss;
  const isWager = !!(LR.wagerState && party && party.isWagerRound(LR.wagerState, LR.roundIdx, LR.settings.rounds));
  const wagerResults = {};
  const heldGadgets = {};

  scored.forEach(e => {
    if (bossCfg && e.pts > 0) {
      e.pts = Math.round(e.pts * (bossCfg.depthMultiplier || 2));
      e.bossBonus = true;
    }
    const pl = LR.players.find(x => x.id === e.id);
    if (!pl) return;
    let wagerDeltaPts = 0;
    if (isWager && party) {
      const wr = party.applyFinalWager(LR.wagerState, pl.id, pl.pts * 10, e.pts);
      wagerResults[pl.id] = wr;
      wagerDeltaPts = Math.round(wr.delta / 10);
    }
    pl.pts = Math.max(0, pl.pts + e.pts + wagerDeltaPts);
    if (e.pts > pl.bestPts && e.answerName) {
      pl.bestPts = e.pts;
      pl.bestAns = e.answerName;
    }
    if (LR.partyState && party) {
      party.awardGadgetIfEarned(LR.partyState, pl.id, {
        pts: e.pts,
        answerName: e.answerName,
        pop: e.pop,
        clashed: !!e.clashed,
        prompt: p,
      });
    }
  });

  if (LR.partyState && party) {
    party.clearRoundEffects(LR.partyState);
    LR.players.forEach(pl => {
      const pSt = party.getPlayer(LR.partyState, pl.id);
      heldGadgets[pl.id] = pSt ? pSt.held.slice() : [];
    });
  }

  const isFinal = !mpIsEndless(LR.settings.rounds) && LR.roundIdx >= LR.settings.rounds - 1;
  const nextIsWagerRound = !!(LR.wagerState && party && !isFinal && party.isWagerRound(LR.wagerState, LR.roundIdx + 1, LR.settings.rounds));
  const standings = publicPlayers().sort((a, b) => b.pts - a.pts);

  broadcast({
    type: "reveal",
    round: LR.roundIdx,
    total: LR.settings.rounds,
    promptIdx,
    results: scored,
    standings,
    clashSummary,
    wagerResults,
    bossCfg: bossCfg || null,
    heldGadgets,
    sabotageLog: LR.lastSabotageLog || [],
    nextIsWagerRound,
    controllerId: controllerId(),
  });

  syncSubs(LR.players, null);
  xmasMpReveal(LR.settings.poolKey, scored);

  const hostPlays = LR.settings.displayMode === "play";
  enterMpView(`
    <div class="tv-layout">
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="panel">
          <div class="mp-head">
            <div class="label">${mpRevealText(LR.roundIdx, LR.settings.rounds)}${bossCfg ? " · BOSS TRENCH 2X" : ""}</div>
            ${isTv ? '<button class="mp-back" id="lrFsBtn">Fullscreen</button>' : ""}
          </div>
          <div style="font-weight:600;margin-top:6px;font-size:18px">${esc(p.q)}</div>
          <div id="mpClashSlot" style="margin-top:8px"></div>
          ${LR.lastSabotageLog && LR.lastSabotageLog.length ? `<div class="mp-sab-log">${LR.lastSabotageLog.map(l => `<div>${esc(l)}</div>`).join("")}</div>` : ""}
          <div class="mp-reveal-list" style="margin-top:12px">
            ${scored.map(e => {
              const basePts = typeof e.origPts === "number" ? e.origPts : e.pts;
              const t = e.pts > 0 ? F.tierOf(basePts) : [0, "Missed", 0];
              const ansText = e.answerName ? `<b>${esc(e.answerName)}</b> (${esc(t[1])})` : (e.typed ? `${esc(e.typed)} (not accepted)` : "No answer");
              const wr = wagerResults[e.id];
              const wBadge = (wr && wr.amount > 0)
                ? `<span class="mp-badge ${wr.won ? "wager-win" : "wager-loss"}">WAGER ${wr.delta >= 0 ? "+" : ""}${F.fm(wr.delta)}</span>`
                : "";
              return `
                <div class="mp-rev-item">
                  <span class="mp-swatch" style="background:${e.color}"></span>
                  <div>
                    <div style="font-weight:600">${esc(e.name)}${LR.settings.teamBattle ? teamBadgeHtml(e.team) : ""}
                      ${e.clashed ? '<span class="mp-badge clash">CLASH! 0m</span>' : ""}
                      ${e.dup ? '<span class="mp-badge dup">DUPLICATE -50%</span>' : ""}
                      ${e.bossBonus ? '<span class="mp-badge boss">BOSS 2X</span>' : ""}
                  ${voteBadgeHtml(e)}
                      ${wBadge}
                    </div>
                    <div class="ans-line">${ansText}</div>
                  </div>
                  <div class="gain num t${t[2]}" style="background:none">+${F.fm(e.pts * 10)}</div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
        ${hostPlays ? reactBarHtml() : ""}
        ${hostPlays && LR.partyState && !isFinal ? '<div class="panel" id="lrHostGadgetSlot"></div>' : ""}
        ${hostPlays && nextIsWagerRound ? '<div class="panel" id="lrHostWagerSlot"></div>' : ""}
        ${buildRevealExtrasHtml(p)}
      </div>
      <div style="display:flex;flex-direction:column;gap:12px">
        ${LR.settings.teamBattle ? teamScoreboardHtml(LR.players) : ""}
        <div class="panel">
          <div class="label" style="margin-bottom:8px">Leaderboard</div>
          <div class="mp-players">
            ${standings.map((pl, i) => `
              <div class="mp-player">
                <div class="mp-player-l">
                  <span class="label num" style="min-width:22px">#${i + 1}</span>
                  <span class="mp-swatch" style="background:${pl.color}"></span>
                  <span class="mp-player-name">${esc(pl.name)}${LR.settings.teamBattle ? teamBadgeHtml(pl.team) : ""}</span>
                </div>
                <span class="num" style="font:700 18px var(--pixel)">${F.fm(pl.pts * 10)}</span>
              </div>
            `).join("")}
          </div>
        </div>
        ${nextIsWagerRound ? '<div class="panel" style="border-color:var(--gold);color:var(--gold);font-size:13px">Next round is the Final Trench! Players can place their wager on their phones now.</div>' : ""}
        <button class="big" id="lrNextRound">${isFinal ? "&#9660; Final podium &#9660;" : "&#9660; Next prompt &#9660;"}</button>
      </div>
    </div>
  `, true);

  if (clashSummary.length && party && $("mpClashSlot")) {
    party.renderClashSummary($("mpClashSlot"), clashSummary);
  }
  if (hostPlays && LR.partyState && !isFinal && party && $("lrHostGadgetSlot")) {
    const rivals = LR.players.filter(x => x.id !== "host").map(x => ({ id: x.id, name: x.name, team: x.team || null }));
    const hostPl = LR.players.find(x => x.id === "host");
    party.renderGadgetPicker($("lrHostGadgetSlot"), heldGadgets["host"] || [], rivals, (gadgetId, targetId) => {
      party.useGadget(LR.partyState, "host", targetId, gadgetId);
    }, { myTeam: hostPl ? hostPl.team : null, blockTeammates: !!LR.settings.teamBattle, afterDark: mpAfterDarkOn() });
  }
  if (hostPlays && nextIsWagerRound && party && $("lrHostWagerSlot")) {
    const hostPl = LR.players.find(x => x.id === "host");
    party.renderWagerPicker($("lrHostWagerSlot"), (hostPl ? hostPl.pts : 0) * 10, pct => {
      party.setWager(LR.wagerState, "host", pct);
    });
  }

  if (isTv) wireFullscreenBtn($("lrFsBtn"));
  wireReactBar();
  $("lrNextRound").onclick = hostAdvanceFromReveal;
}

/* --- Client (Phone Controller) side --- */
function attachClientConnHandlers(peer, conn, code){
  conn.on("data", msg => handleClientMsg(msg));
  conn.on("close", () => {
    if (LR.role === "client") {
      enterMpView(`
        <div class="panel" style="text-align:center;display:flex;flex-direction:column;gap:12px">
          <div class="label">Disconnected</div>
          <p class="mp-msg" style="margin:0">The host closed room ${esc(code)}.</p>
          <button class="big" id="lrDiscHome">Surface</button>
        </div>
      `, false);
      $("lrDiscHome").onclick = exitToHome;
    }
  });
}

async function joinViaRelayBroker(code, name, brokerIdx, timeoutMs){
  const { peer, conn, brokerIndex, brokerName } = await window.FathomRelay.openClient(code, brokerIdx, { timeoutMs: 4000 });
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { peer.destroy(); } catch (e) {}
      reject(Object.assign(new Error("Relay room timeout on " + brokerName), { fatal: false }));
    }, timeoutMs || 4500);

    function onInitialData(msg){
      if (settled) return;
      if (msg && msg.type === "joined") {
        settled = true;
        clearTimeout(timer);
        conn.off("data", onInitialData);
        LR = {
          role: "client",
          peer,
          transport: "relay",
          brokerIndex,
          brokerName,
          conns: new Map(),
          hostConn: conn,
          code,
          settings: msg.settings,
          players: msg.players,
          order: [],
          roundIdx: 0,
          submissions: new Map(),
          myId: msg.playerId,
          controllerId: msg.controllerId || null,
          customPrompts: (msg.settings && msg.settings.customPackEncoded && CP()) ? CP().toFathomPrompts(CP().decodePack(msg.settings.customPackEncoded)) : null,
          phase: "lobby",
        };
        attachClientConnHandlers(peer, conn, code);
        renderClientLobby();
        resolve();
        return;
      }
      if (msg && msg.type === "error") {
        settled = true;
        clearTimeout(timer);
        conn.off("data", onInitialData);
        try { peer.destroy(); } catch (e) {}
        reject(Object.assign(new Error(msg.message || "Could not join room."), { fatal: true }));
      }
    }

    conn.on("data", onInitialData);
    conn.on("close", () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(Object.assign(new Error("Relay connection closed"), { fatal: false }));
      }
    });
    conn.send({ type: "join", name });
  });
}

async function joinViaPeerJS(code, name){
  const PeerCtor = await ensurePeerJS();
  return new Promise((resolve, reject) => {
    const peer = new PeerCtor({ debug: 0 });
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { peer.destroy(); } catch (e) {}
      reject(new Error("Timed out joining room " + code + ". Check that the room code is right and the TV screen is open."));
    }, 9000);

    peer.on("open", () => {
      const conn = peer.connect("fathom-room-" + code, { reliable: true });
      conn.on("open", () => {
        conn.send({ type: "join", name });
      });
      conn.on("data", msg => {
        if (!settled && msg && msg.type === "joined") {
          settled = true;
          clearTimeout(timer);
          LR = {
            role: "client",
            peer,
            transport: "peerjs",
            brokerIndex: -1,
            brokerName: "PeerJS",
            conns: new Map(),
            hostConn: conn,
            code,
            settings: msg.settings,
            players: msg.players,
            order: [],
            roundIdx: 0,
            submissions: new Map(),
            myId: msg.playerId,
            controllerId: msg.controllerId || null,
            phase: "lobby",
          };
          renderClientLobby();
          resolve();
          return;
        }
        if (!settled && msg && msg.type === "error") {
          settled = true;
          clearTimeout(timer);
          try { peer.destroy(); } catch (e) {}
          reject(new Error(msg.message || "Could not join room."));
          return;
        }
        handleClientMsg(msg);
      });
      conn.on("close", () => {
        if (LR.role === "client") {
          enterMpView(`
            <div class="panel" style="text-align:center;display:flex;flex-direction:column;gap:12px">
              <div class="label">Disconnected</div>
              <p class="mp-msg" style="margin:0">The host closed room ${esc(code)}.</p>
              <button class="big" id="lrDiscHome">Surface</button>
            </div>
          `, false);
          $("lrDiscHome").onclick = exitToHome;
        }
      });
      conn.on("error", () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          try { peer.destroy(); } catch (e) {}
          reject(new Error("Room " + code + " not found."));
        }
      });
    });

    peer.on("error", err => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        try { peer.destroy(); } catch (e) {}
        reject(new Error("Could not connect to room " + code + " (" + (err && err.type ? err.type : "network error") + ")."));
      }
    });
  });
}

async function joinLiveRoom(code, name, preferredBroker){
  if (typeof window !== "undefined" && window.FathomRelay && typeof window.FathomRelay.openClient === "function") {
    const order = window.FathomRelay.brokerOrder(preferredBroker);
    for (let i = 0; i < order.length; i++) {
      try {
        await joinViaRelayBroker(code, name, order[i], i === 0 ? 4500 : 3500);
        return;
      } catch (err) {
        if (err && err.fatal) throw err;
      }
    }
  }
  return joinViaPeerJS(code, name);
}

function amController(){
  return LR.role === "client" && LR.controllerId && LR.myId === LR.controllerId;
}
function sendCtrl(action){
  try { if (LR.hostConn && LR.hostConn.open) LR.hostConn.send({ type: "ctrl", action }); } catch (e) {}
}

function handleClientMsg(msg){
  if (!msg || typeof msg !== "object") return;
  if ("controllerId" in msg) LR.controllerId = msg.controllerId;
  if (msg.settings) LR.settings = msg.settings;
  if (msg.type === "lobby") {
    if (LR.phase === "lobby" || LR.phase === "idle") { mpAdPool = null; adSetTheme(false); }
    else if (LR.settings) xmasMpTheme(LR.settings.poolKey);
    LR.players = msg.players || [];
    if (LR.phase === "lobby") renderClientLobby();
  } else if (msg.type === "round") {
    LR.phase = "round";
    LR.roundIdx = msg.round;
    if (msg.poolKey) { LR.settings = Object.assign({}, LR.settings || {}, { poolKey: msg.poolKey }); }
    if (LR.settings) xmasMpTheme(LR.settings.poolKey);
    renderClientRound(msg);
  } else if (msg.type === "status") {
    const set = new Set(msg.lockedIds || []);
    const el = $("lrClientWait");
    if (el) el.textContent = set.size + " / " + LR.players.length + " divers locked in...";
  } else if (msg.type === "vote") {
    LR.phase = "vote";
    renderClientVote(msg);
  } else if (msg.type === "voteStatus") {
    if ($("mpVoteStatus")) $("mpVoteStatus").textContent = msg.text || "";
  } else if (msg.type === "reveal") {
    LR.phase = "reveal";
    LR.players = msg.standings || LR.players;
    renderClientReveal(msg);
  } else if (msg.type === "react") {
    if (reactOpen()) (Array.isArray(msg.r) ? msg.r : []).forEach(x => { if (Array.isArray(x) && x[0] !== LR.myId) showReaction(x[1], x[0]); });
  } else if (msg.type === "podium") {
    LR.phase = "podium";
    LR.players = msg.players || LR.players;
    if (LR.settings) mpXmasPool = LR.settings.poolKey;
    showPodium(LR.players, "Room " + LR.code + " · Dive complete", amController() ? () => sendCtrl("again") : null, { teamBattle: !!(LR.settings && LR.settings.teamBattle) });
  }
}

function renderClientLobby(){
  const me = LR.players.find(p => p.id === LR.myId);
  const ctrl = amController();
  syncSubs(LR.players, LR.myId);
  enterMpView(`
    <div class="panel">
      <div class="mp-head">
        <h2>Room ${esc(LR.code)}</h2>
        <span class="mp-badge ${LR.transport === "relay" ? "relay" : ""}" id="lrConnBadge">${LR.transport === "relay" ? "Live Relay connected" : "Direct P2P"}</span>
        <button class="mp-back" id="lrLeave">Leave room</button>
      </div>
      ${me ? `<div class="mp-row" style="margin-top:8px"><span class="mp-swatch" style="background:${me.color}"></span><span>Diving as <b>${esc(me.name)}</b>${isTeamBattle() ? teamBadgeHtml(me.team) : ""}${ctrl ? ' <span class="mp-badge ctrl">CONTROLLER</span>' : ""}</span></div>` : ""}
      ${isTeamBattle() && me ? `<div style="margin-top:8px"><button type="button" id="lrClientSwitchTeam" style="width:100%">Switch to ${me.team === "blue" ? "Red Sub" : "Blue Sub"}</button></div>` : ""}
      <div class="mp-msg" style="margin-top:6px">${ctrl ? "You have TV remote controls! Start the dive when everyone is in." : "Waiting for the dive to start on TV..."}</div>
      ${ctrl ? '<div class="mp-ctrl-bar"><button class="big" id="lrCtrlStart">&#9660; Start dive on TV &#9660;</button></div>' : ""}
    </div>
    ${isTeamBattle() ? teamScoreboardHtml(LR.players) : ""}
    <div class="panel">
      <div class="label" style="margin-bottom:8px">Divers in room (${LR.players.length})</div>
      <div class="mp-players">
        ${LR.players.map(pl => `
          <div class="mp-player">
            <div class="mp-player-l">
              <span class="mp-swatch" style="background:${pl.color}"></span>
              <span class="mp-player-name">${esc(pl.name)}${pl.id === LR.myId ? " (you)" : ""}</span>
            </div>
            <span class="mp-badge ${pl.isController ? "ctrl" : ""}">${pl.isController ? "CONTROLLER" : "READY"}</span>
          </div>
        `).join("")}
      </div>
    </div>
  `, false);
  $("lrLeave").onclick = exitToHome;
  if ($("lrCtrlStart")) $("lrCtrlStart").onclick = () => sendCtrl("start");
  if ($("lrClientSwitchTeam")) $("lrClientSwitchTeam").onclick = () => { try { LR.hostConn.send({ type: "switchTeam" }); } catch (e) {} };
}

function renderClientRound(msg){
  const p = mpGetPrompt(LR.settings ? LR.settings.poolKey : "general", msg.promptIdx, LR.customPrompts);
  const party = P();
  const boss = B();
  const eff = (msg.activeEffects && LR.myId) ? msg.activeEffects[LR.myId] : null;
  syncSubs(LR.players, LR.myId);

  enterMpView(`
    <div class="panel" id="mpPlayPanel" style="position:relative">
      <div class="qhead">
        <span class="label">Room ${esc(LR.code)} · ${mpRoundText(msg.round, msg.total)}</span>
        <span class="num" id="mpSecs" style="font:700 22px var(--pixel)">3</span>
      </div>
      <div id="mpBossBadge"></div>
      <div id="mpStunSlot"></div>
      <h2 id="mpPrompt" style="font:600 20px/1.35 var(--mono);min-height:2.7em;margin:4px 0 12px">${esc(msg.q || (p && p.q) || "")}</h2>
      <div class="bar" id="mpBar"><b id="mpBarFill"></b></div>
      <div class="label phase" id="mpPhase">Read the prompt</div>
      <form class="entry" id="mpEntry" autocomplete="off">
        <input id="mpAnswer" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" placeholder="Type one answer" aria-label="Your answer" style="flex:1;min-width:0;font:500 18px var(--mono);color:var(--ink);background:#040b1f;border:2px solid var(--rim);padding:12px">
        <button id="mpSend" type="submit" disabled>Send</button>
      </form>
      <div id="mpFeedback" role="status" style="min-height:1.5em;color:var(--pink);font-size:13px;margin-top:8px"></div>
      <div class="mp-msg" id="lrClientWait" style="margin-top:6px"></div>
    </div>
  `, true);

  if (msg.bossCfg && boss) {
    boss.renderBossBadge($("mpBossBadge"), msg.bossCfg);
    try { boss.playBossAlarm(); } catch (e) {}
  }

  let inkHandle = null;
  let stunHandle = null;
  let stunLocked = false;
  if (eff && eff.inked && party) {
    try { if (window.FathomAutocomplete && window.FathomAutocomplete.setDisabled) window.FathomAutocomplete.setDisabled(true); } catch (e) {}
    inkHandle = party.renderInkOverlay($("mpPlayPanel"), { taps: 3, autoMs: 5000, afterDark: mpAfterDarkOn(), onClear: () => mpClearAutocompleteLock() });
  }

  let phase = "preview";
  let t0 = performance.now();
  let locked = false;

  function sendLock(typed, accepted, own){
    if (locked) return;
    locked = true;
    mpClearAutocompleteLock();
    if (inkHandle && inkHandle.remove) try { inkHandle.remove(); } catch (e) {}
    if (stunHandle && stunHandle.stop) try { stunHandle.stop(); } catch (e) {}
    if (accepted) { const a0 = mpMatch(p, typed); sfx("score", a0 ? F.tierOf(a0.pts)[2] : 1, a0 ? a0.pts : 0); }
    $("mpAnswer").disabled = true;
    $("mpSend").disabled = true;
    $("mpFeedback").style.color = accepted ? "#34f59a" : "var(--dim)";
    $("mpFeedback").textContent = accepted ? "Locked in! Waiting for reveal..." : "Time up! Waiting for reveal...";
    try { LR.hostConn.send({ type: "submit", round: msg.round, typed, own: !!own }); } catch (e) {}
  }

  $("mpEntry").addEventListener("submit", e => {
    e.preventDefault();
    if (phase !== "answer" || locked || stunLocked) return;
    const v = $("mpAnswer").value;
    if (!v.trim()) return;
    const a = mpSubmit(p, v);
    if (a) { sendLock(v.trim(), true, !!a.own); return; }
    $("mpFeedback").style.color = "var(--pink)";
    mpRejected(p, v);
    sfx("wrong");
    $("mpAnswer").classList.remove("shake");
    void $("mpAnswer").offsetWidth;
    $("mpAnswer").classList.add("shake");
  });

  try { $("mpAnswer").focus({ preventScroll: true }); } catch (e) {}

  function tick(){
    if (LR.phase !== "round") return;
    const now = performance.now(), el = now - t0;
    if (phase === "preview") {
      $("mpBarFill").style.transform = "scaleX(1)";
      $("mpSecs").textContent = Math.max(1, Math.ceil((msg.previewMs - el) / 1000));
      if (el >= msg.previewMs) {
        phase = "answer"; t0 = now;
        $("mpPhase").textContent = "Answer now";
        if (!locked) {
          if (eff && eff.stunned && party) {
            stunLocked = true;
            $("mpAnswer").disabled = true;
            $("mpSend").disabled = true;
            stunHandle = party.renderStunBadge($("mpStunSlot"), eff, {
              onDone: () => {
                stunLocked = false;
                if (!locked && LR.phase === "round") {
                  $("mpAnswer").disabled = false;
                  $("mpSend").disabled = false;
                }
              }
            });
          } else {
            $("mpSend").disabled = false;
          }
        }
      }
    } else if (phase === "answer") {
      if (eff && eff.stunned && party && stunLocked) {
        const stStat = party.stunStatus(eff, el);
        if (!stStat.locked) {
          stunLocked = false;
          $("mpAnswer").disabled = false;
          $("mpSend").disabled = false;
        }
      }
      const left = Math.max(0, msg.limitMs - el);
      $("mpBarFill").style.transform = "scaleX(" + (left / msg.limitMs) + ")";
      $("mpSecs").textContent = Math.ceil(left / 1000);
      mpCountdownTick(left);
      $("mpBar").classList.toggle("low", left < 6000);
      if (left <= 0) {
        if (!locked) sendLock($("mpAnswer").value.trim(), false);
        return;
      }
    }
    activeRaf = requestAnimationFrame(tick);
  }
  activeRaf = requestAnimationFrame(tick);
}

function renderClientVote(msg){
  mpClearAutocompleteLock();
  const cards = Array.isArray(msg.cards) ? msg.cards : [];
  const blocked = Array.isArray(msg.blocked) ? msg.blocked : [];
  enterMpView(`
    <div class="panel">
      <div class="qhead">
        <span class="label">Pick the best answer</span>
        <span class="num" id="mpVoteSecs" style="font:700 22px var(--pixel)">${Math.ceil((msg.ms || VOTE_MS) / 1000)}</span>
      </div>
      <h2 style="font:600 20px/1.35 var(--mono);margin:6px 0 12px">${esc(msg.q || "")}</h2>
      ${voteListHtml(cards, blocked)}
      <div class="mp-msg" id="mpVoteStatus" role="status" style="margin-top:12px"></div>
    </div>
  `, true);
  wireBallot(k => {
    sfx("score", 1, 40);
    try { LR.hostConn.send({ type: "vote", round: msg.round, k }); } catch (e) {}
  });
  voteCountdown(msg.ms || VOTE_MS, () => LR.phase === "vote" && LR.roundIdx === msg.round, null);
}

function renderClientReveal(msg){
  mpClearAutocompleteLock();
  const p = mpGetPrompt(LR.settings ? LR.settings.poolKey : "general", msg.promptIdx, LR.customPrompts);
  const ctrl = amController();
  const party = P();
  const isFinal = !mpIsEndless(msg.total) && msg.round >= msg.total - 1;
  const myRank = msg.standings.findIndex(pl => pl.id === LR.myId) + 1;
  const myRes = msg.results.find(r => r.id === LR.myId);
  const myPl = msg.standings.find(pl => pl.id === LR.myId);
  const wagerResults = msg.wagerResults || {};
  syncSubs(LR.players, LR.myId);
  if (LR.settings) { mpXmasPool = LR.settings.poolKey; xmasMpReveal(LR.settings.poolKey, msg.results); }

  enterMpView(`
    ${isTeamBattle() ? teamScoreboardHtml(msg.standings) : ""}
    <div class="panel">
      <div class="mp-head">
        <span class="label">${mpRevealText(msg.round, msg.total)}${msg.bossCfg ? " · BOSS TRENCH 2X" : ""}</span>
        ${myRank > 0 ? `<span class="mp-badge">Rank #${myRank}</span>` : ""}
      </div>
      ${myRes ? `<div style="font:700 22px var(--pixel);margin-top:6px;color:${myRes.pts > 0 ? "#34f59a" : "var(--pink)"}">+${F.fm(myRes.pts * 10)}</div>` : ""}
      <div style="font-weight:600;margin-top:4px">${esc(p.q)}</div>
      <div id="mpClashSlot" style="margin-top:8px"></div>
      ${msg.sabotageLog && msg.sabotageLog.length ? `<div class="mp-sab-log">${msg.sabotageLog.map(l => `<div>${esc(l)}</div>`).join("")}</div>` : ""}
      <div class="mp-reveal-list" style="margin-top:12px">
        ${msg.results.map(e => {
          const basePts = typeof e.origPts === "number" ? e.origPts : e.pts;
          const t = e.pts > 0 ? F.tierOf(basePts) : [0, "Missed", 0];
          const ansText = e.answerName ? `<b>${esc(e.answerName)}</b> (${esc(t[1])})` : (e.typed ? `${esc(e.typed)} (not accepted)` : "No answer");
          const wr = wagerResults[e.id];
          const wBadge = (wr && wr.amount > 0)
            ? `<span class="mp-badge ${wr.won ? "wager-win" : "wager-loss"}">WAGER ${wr.delta >= 0 ? "+" : ""}${F.fm(wr.delta)}</span>`
            : "";
          return `
            <div class="mp-rev-item">
              <span class="mp-swatch" style="background:${e.color}"></span>
              <div>
                <div style="font-weight:600">${esc(e.name)}${e.id === LR.myId ? " (you)" : ""}
                  ${e.clashed ? '<span class="mp-badge clash">CLASH! 0m</span>' : ""}
                  ${e.dup ? '<span class="mp-badge dup">DUPLICATE -50%</span>' : ""}
                  ${e.bossBonus ? '<span class="mp-badge boss">BOSS 2X</span>' : ""}
                  ${voteBadgeHtml(e)}
                  ${wBadge}
                </div>
                <div class="ans-line">${ansText}</div>
              </div>
              <div class="gain num t${t[2]}" style="background:none">+${F.fm(e.pts * 10)}</div>
            </div>
          `;
        }).join("")}
      </div>
      ${ctrl
        ? `<div class="mp-ctrl-bar"><button class="big" id="lrCtrlNext">${isFinal ? "&#9660; Show final podium on TV &#9660;" : "&#9660; Next prompt on TV &#9660;"}</button></div>`
        : '<div class="mp-msg" style="margin-top:10px;text-align:center">Waiting for next prompt...</div>'}
    </div>
    ${reactBarHtml()}
    ${LR.settings && LR.settings.sabotageEnabled && !isFinal ? '<div class="panel" id="lrClientGadgetSlot"></div>' : ""}
    ${msg.nextIsWagerRound ? '<div class="panel" id="lrClientWagerSlot"></div>' : ""}
    <div class="panel">
      <div class="label" style="margin-bottom:8px">Standings</div>
      <div class="mp-players">
        ${msg.standings.map((pl, i) => `
          <div class="mp-player">
            <div class="mp-player-l">
              <span class="label num" style="min-width:22px">#${i + 1}</span>
              <span class="mp-swatch" style="background:${pl.color}"></span>
              <span class="mp-player-name">${esc(pl.name)}${pl.id === LR.myId ? " (you)" : ""}</span>
            </div>
            <span class="num" style="font:700 16px var(--pixel)">${F.fm(pl.pts * 10)}</span>
          </div>
        `).join("")}
      </div>
    </div>
    ${buildRevealExtrasHtml(p)}
  `, true);

  if (msg.clashSummary && msg.clashSummary.length && party && $("mpClashSlot")) {
    party.renderClashSummary($("mpClashSlot"), msg.clashSummary);
  }
  if (LR.settings && LR.settings.sabotageEnabled && !isFinal && party && $("lrClientGadgetSlot")) {
    const held = (msg.heldGadgets && msg.heldGadgets[LR.myId]) ? msg.heldGadgets[LR.myId] : [];
    const rivals = msg.standings.filter(x => x.id !== LR.myId).map(x => ({ id: x.id, name: x.name, team: x.team || null }));
    party.renderGadgetPicker($("lrClientGadgetSlot"), held, rivals, (gadgetId, targetId) => {
      try { LR.hostConn.send({ type: "gadget_use", gadget: gadgetId, target: targetId }); } catch (e) {}
    }, { myTeam: myPl ? myPl.team : null, blockTeammates: !!LR.settings.teamBattle, afterDark: mpAfterDarkOn() });
  }
  if (msg.nextIsWagerRound && party && $("lrClientWagerSlot")) {
    party.renderWagerPicker($("lrClientWagerSlot"), (myPl ? myPl.pts : 0) * 10, pct => {
      try { LR.hostConn.send({ type: "wager_set", pct }); } catch (e) {}
    });
  }

  wireReactBar();
  if ($("lrCtrlNext")) $("lrCtrlNext").onclick = () => sendCtrl("next");
}

function hostCustomPack(pack, info){
  const custom = CP();
  const prompts = (info && Array.isArray(info.prompts) && info.prompts.length)
    ? info.prompts
    : (custom ? custom.toFathomPrompts(pack) : []);
  if (!prompts || !prompts.length) return;
  const title = (pack && pack.title ? String(pack.title).trim() : "Custom Pack") || "Custom Pack";
  const encoded = custom ? custom.encodePack(pack) : null;
  activeCustomPack = { title, pack, prompts, encoded };
  if (typeof F.selectHomeTab === "function") try { F.selectHomeTab("multi"); } catch (e) {}
  openLiveMenu("", true, null, { poolKey: "custom", rounds: Math.min(10, prompts.length) });
}

/* ---------- wire home buttons & URL params ---------- */
if ($("mpTvBtn")) $("mpTvBtn").onclick = () => openLiveMenu("", true);
if ($("mpLiveBtn")) $("mpLiveBtn").onclick = () => openLiveMenu("", false);
if ($("mpChalBtn")) $("mpChalBtn").onclick = openChallengeSetup;
if ($("mpPassBtn")) $("mpPassBtn").onclick = openPassSetup;

window.FATHOM_MP = {
  QR,
  makeChallengeUrl,
  parseChallengeToken,
  applyDuplicatePenalty,
  openLiveMenu,
  openChallengeSetup,
  openIncomingChallenge,
  openPassSetup,
  hostCustomPack,
  getActiveCustomPack: () => activeCustomPack,
  makeRoomCode,
  computeTeamScores,
  nextBalancedTeam,
  TEAM_META,
};

try {
  const params = new URLSearchParams(location.search);
  const roomParam = params.get("room");
  const chalParam = params.get("challenge");
  const relayParam = params.get("r");
  if (roomParam) {
    openLiveMenu(roomParam, false, relayParam);
  } else if (chalParam) {
    const parsed = parseChallengeToken(chalParam);
    if (parsed) openIncomingChallenge(parsed);
  }
} catch (e) {}

})();
