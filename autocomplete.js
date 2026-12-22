/*!
 * FathomAutocomplete - tap-to-complete suggestion chips for Fathom answer inputs.
 * Anti-spoiler: suggestions come from a global dictionary of canonical answer names
 * across ALL prompts (never filtered to the current prompt).
 *
 * Usage (integration):
 *   FathomAutocomplete.init({ prompts: PROMPTS });   // auto-attaches #answer and #mpAnswer (incl. dynamic ones)
 *   FathomAutocomplete.attach(inputEl, containerEl); // manual attach
 *   FathomAutocomplete.setDisabled(true|false);      // e.g. when language mode starts/ends
 *   FathomAutocomplete.setModeGetter(function(){ return mode; });
 *   FathomAutocomplete.rebuild();                    // after prompts change
 */
(function (root) {
  "use strict";

  var COMMON_SHORT = { th:1, an:1, "in":1, of:1, to:1, is:1, it:1, on:1, at:1, "or":1, as:1, be:1, by:1,
    we:1, he:1, so:1, "if":1, me:1, my:1, up:1, "do":1, no:1, us:1, am:1 };

  function norm(s) {
    s = String(s == null ? "" : s).toLowerCase();
    if (/^[a-z0-9]+$/.test(s)) return s;
    return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/\+/g, " plus ").replace(/#/g, " sharp ").replace(/&/g, " and ").replace(/['\u2019`.]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }

  var state = {
    dict: [], built: false, prompts: null, disabled: false, modeGetter: null,
    maxItems: 5, instances: [], observing: false, styleInjected: false
  };

  function getPrompts(opts) {
    if (opts && Array.isArray(opts.prompts)) return opts.prompts;
    if (Array.isArray(state.prompts)) return state.prompts;
    try { if (typeof PROMPTS !== "undefined" && Array.isArray(PROMPTS)) return PROMPTS; } catch (e) {}
    if (root.PROMPTS && Array.isArray(root.PROMPTS)) return root.PROMPTS;
    return [];
  }

  function buildDictionary(prompts) {
    var map = new Map();
    (prompts || []).forEach(function (p) {
      if (!p) return;
      var answers = Array.isArray(p.answers) ? p.answers : [];
      answers.forEach(function (a) {
        var name = typeof a === "string" ? a : (a && a.name);
        if (!name) return;
        name = String(name).trim();
        var n = norm(name);
        if (!n) return;
        var pop = (a && typeof a === "object" && isFinite(a.pop)) ? +a.pop : 10;
        var cur = map.get(n);
        if (cur) { cur.count++; if (pop > cur.pop) cur.pop = pop; }
        else map.set(n, { name: name, n: n, words: n.split(" "), pop: pop, count: 1 });
      });
    });
    return Array.from(map.values());
  }

  // The dictionary is filled in small steps while the page is idle, and looked up by the first two letters
  // of each word, so typing stays quick even with 150,000+ names.
  function addPrompt(p) {
    var isAd = !!p && p.cat === "afterdark"; // 18+ names never show up in the regular game
    (Array.isArray(p && p.answers) ? p.answers : []).forEach(function (a) {
      var name = typeof a === "string" ? a : (a && a.name);
      if (!name) return;
      name = String(name).trim();
      var n = norm(name);
      if (!n) return;
      var pop = (a && typeof a === "object" && isFinite(a.pop)) ? +a.pop : 10;
      var cur = state.map.get(n);
      if (cur) { cur.count++; if (pop > cur.pop) cur.pop = pop; if (!isAd) { cur.ad = false; cur.name = cur.wasAd ? name : cur.name; cur.wasAd = false; } return; }
      cur = { name: name, n: n, words: n.split(" "), pop: pop, count: 1, ad: isAd, wasAd: isAd };
      state.map.set(n, cur); state.dict.push(cur);
      var seen = {};
      cur.words.forEach(function (w) {
        var k = w.slice(0, 2);
        if (k.length < 2 || seen[k]) return;
        seen[k] = 1;
        var l = state.byPrefix.get(k);
        if (l) l.push(cur); else state.byPrefix.set(k, [cur]);
      });
    });
  }

  function fill(until) {
    while (state.next < state.source.length && (!until || root.performance.now() < until)) addPrompt(state.source[state.next++]);
    state.built = state.next >= state.source.length;
    return state.built;
  }

  function begin(prompts) {
    state.dict = []; state.map = new Map(); state.byPrefix = new Map();
    state.source = prompts || getPrompts(); state.next = 0; state.built = false;
  }

  function rebuild(prompts) {
    begin(prompts);
    fill();
    return state.dict.length;
  }

  function rebuildIdle(prompts) {
    begin(prompts);
    var mine = state.map;
    var idle = root.requestIdleCallback ? function (fn) { root.requestIdleCallback(fn, { timeout: 400 }); } : function (fn) { root.setTimeout(fn, 30); };
    (function step() { if (state.map === mine && !fill(root.performance.now() + 7)) idle(step); })();
  }

  function isLanguageActive() {
    if (state.disabled) return true;
    try {
      if (state.modeGetter) {
        var m = state.modeGetter();
        if (m && /^lang/i.test(String(m))) return true;
      }
    } catch (e) {}
    try {
      var d = root.document;
      if (d && d.body) {
        var dm = d.body.getAttribute("data-mode") || (d.documentElement && d.documentElement.getAttribute("data-mode"));
        if (dm && /lang/i.test(dm)) return true;
        if (d.body.classList && (d.body.classList.contains("language-mode") || d.body.classList.contains("lang-mode"))) return true;
      }
    } catch (e) {}
    return false;
  }

  // ---------- After Dark: suggestions that fit the question on screen, crudest first ----------
  function adOn() {
    var b = root.document && root.document.body;
    return !!(b && b.classList && b.classList.contains("after-dark-mode"));
  }
  function adPrompt(input) {
    if (!adOn() || !input || !input.closest) return null;
    var panel = input.closest(".panel"), h = panel && panel.querySelector("h2");
    if (!h) return null;
    if (!state.adMap) {
      state.adMap = new Map();
      var k = 0, open = {};
      (root.AFTER_DARK_OPEN || []).forEach(function (i) { open[i] = 1; });
      getPrompts().forEach(function (p) { if (p && p.cat === "afterdark") { state.adMap.set(p.q, { p: p, open: !!open[k] }); k++; } });
    }
    return state.adMap.get(h.textContent) || null;
  }
  function pickSome(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }
  // Only about 5% of suggestions may be worth the full 1,000m: in about 1 turn in 3, one of the 8 is.
  // Players can still type any 1,000m answer themselves; it just isn't offered.
  var TOP_TURNS = 0.35;
  function adTurn(inst, ad) {
    if (inst.adFor === ad) return;
    var top = [], mid = [], low = [];
    ad.p.answers.forEach(function (a) { if (a.name.length <= 60) (a.pts >= 100 ? top : a.pts >= 80 ? mid : low).push(a.name); });
    inst.adFor = ad;
    inst.top = Math.random() < TOP_TURNS && top.length ? pickSome(top)[0] : null;
    inst.extras = (inst.top ? [inst.top] : []).concat(pickSome(mid), pickSome(low)).slice(0, 8); // same extras for the whole turn
  }
  // Half match the typing, half are extras, dealt alternately. Prompts with real answers only get matches.
  function adMix(inst, ad, query) {
    if (!norm(query)) return []; // nothing until typing starts
    adTurn(inst, ad);
    if (!ad.open) return adSuggest(ad.p, query, 8, false, inst.top);
    var hit = adSuggest(ad.p, query, 4, true, inst.top), q = norm(query);
    var ex = inst.extras.filter(function (x) { return hit.indexOf(x) < 0 && norm(x) !== q; }).slice(0, 8 - hit.length), out = [];
    while (hit.length || ex.length) { if (hit.length) out.push(hit.shift()); if (ex.length) out.push(ex.shift()); }
    return out;
  }
  // Typing: this question's own answers first (any word, nicknames too), then the general list.
  function adSuggest(p, query, limit, ownOnly, topName) {
    var q = norm(query), hits = [];
    if (!q || (q.length < 2 && !ownOnly)) return [];
    var hidden = {};
    p.answers.forEach(function (a) {
      var n = norm(a.name); if (a.pts >= 100 && a.name !== topName) { hidden[n] = 1; return; }
      if (n === q) return;
      var own = (" " + n).indexOf(" " + q) >= 0;
      if (own || (a.keys || []).some(function (k) { return (" " + k).indexOf(" " + q) >= 0; })) hits.push({ name: a.name, s: a.pts + (own ? 30 : 0) });
    });
    hits.sort(function (a, b) { return b.s - a.s; });
    var res = hits.slice(0, limit).map(function (h) { return h.name; }), seen = {};
    res.forEach(function (x) { seen[norm(x)] = 1; });
    if (!ownOnly && !COMMON_SHORT[q]) suggest(query, limit).forEach(function (x) { if (res.length < limit && !seen[norm(x)] && !hidden[norm(x)]) res.push(x); });
    return res;
  }

  // Best-known names first, with a lift for a whole word typed and for names that start with what was typed.
  function suggest(query, limit) {
    if (!state.source) rebuild();
    limit = limit || state.maxItems;
    var q = norm(query);
    if (q.length < 2) return [];
    if (q.length === 2 && COMMON_SHORT[q]) return [];
    var out = [], list = state.byPrefix.get(q.slice(0, 2)) || [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i], at;
      if (e.n === q) continue; // already fully typed
      if (e.ad && !adOn()) continue;
      if (e.n.indexOf(q) === 0) at = 0;
      else { at = e.n.indexOf(" " + q); if (at < 0) continue; at++; }
      var end = e.n.charAt(at + q.length);
      out.push({ e: e, score: e.pop + (at === 0 ? 15 : 0) + (end === "" || end === " " ? 15 : 0) });
    }
    out.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (a.e.n.length !== b.e.n.length) return a.e.n.length - b.e.n.length;
      return a.e.n < b.e.n ? -1 : 1;
    });
    var seen = {}, res = [];
    for (var k = 0; k < out.length && res.length < limit; k++) {
      var nm = out[k].e.name;
      if (seen[nm.toLowerCase()]) continue;
      seen[nm.toLowerCase()] = 1;
      res.push(nm);
    }
    return res;
  }

  var CSS = "" +
    ".fathom-ac{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;min-height:0}" +
    ".fathom-ac[hidden]{display:none!important}" +
    ".fathom-ac-chip{appearance:none;-webkit-appearance:none;cursor:pointer;min-height:36px;padding:6px 12px;" +
    "border-radius:10px;border:1.5px solid var(--rim,#4fd8ff);color:var(--ink,#eaf6ff);" +
    "background:linear-gradient(180deg,rgba(10,26,58,.92),rgba(4,11,31,.92));" +
    "box-shadow:0 0 0 1px rgba(79,216,255,.18) inset,0 2px 0 rgba(0,0,0,.45);" +
    "font:600 14px/1.2 var(--mono,'IBM Plex Mono',ui-monospace,monospace);letter-spacing:.01em;" +
    "touch-action:manipulation;-webkit-tap-highlight-color:transparent;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".fathom-ac-wrap .fathom-ac-chip{white-space:normal;text-align:left}" +
    ".fathom-ac-chip:hover,.fathom-ac-chip:focus-visible{background:rgba(79,216,255,.18);outline:none}" +
    ".fathom-ac-chip:active{transform:translateY(1px);box-shadow:none}" +
    ".fathom-ac-chip mark{background:transparent;color:var(--gold,#ffd36b);font-weight:700}";

  function injectStyle() {
    if (state.styleInjected || !root.document) return;
    var s = root.document.createElement("style");
    s.id = "fathom-ac-style";
    s.textContent = CSS;
    (root.document.head || root.document.documentElement).appendChild(s);
    state.styleInjected = true;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function highlight(name, query) {
    var q = String(query || "").trim();
    if (!q) return escapeHtml(name);
    var idx = name.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return escapeHtml(name);
    return escapeHtml(name.slice(0, idx)) + "<mark>" + escapeHtml(name.slice(idx, idx + q.length)) + "</mark>" + escapeHtml(name.slice(idx + q.length));
  }

  function attach(input, container, opts) {
    opts = opts || {};
    if (!input || !root.document) return null;
    for (var i = 0; i < state.instances.length; i++) if (state.instances[i].input === input) return state.instances[i];
    injectStyle();
    if (!container) {
      container = root.document.createElement("div");
      var anchor = input.form || input.parentNode;
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(container, anchor.nextSibling);
      else input.parentNode.appendChild(container);
    }
    container.classList.add("fathom-ac");
    container.setAttribute("role", "listbox");
    container.setAttribute("aria-label", "Answer suggestions");
    container.hidden = true;

    var inst = { input: input, container: container, hide: hide, refresh: refresh, destroy: destroy };

    function hide() { container.hidden = true; container.innerHTML = ""; }

    function refresh() {
      if (isLanguageActive() || input.disabled || input.readOnly) return hide();
      var ad = adPrompt(input);
      var list = ad ? adMix(inst, ad, input.value) : suggest(input.value, opts.maxItems || state.maxItems);
      container.classList.toggle("fathom-ac-wrap", !!ad);
      if (!list.length) return hide();
      var html = "";
      for (var j = 0; j < list.length; j++) {
        html += '<button type="button" class="fathom-ac-chip" role="option" data-ac="' + escapeHtml(list[j]) + '">' + highlight(list[j], input.value) + "</button>";
      }
      container.innerHTML = html;
      container.hidden = false;
    }

    function onInput() { refresh(); }
    function onFocus() { refresh(); }
    function onKey(ev) {
      if (ev.key === "Escape") hide();
      if (ev.key === "Enter") setTimeout(hide, 0);
    }
    // pointerdown keeps focus in the input (keyboard stays up on phones) and never submits the form.
    function onPick(ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest(".fathom-ac-chip") : null;
      if (!btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      input.value = btn.getAttribute("data-ac");
      try { input.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {
        var evt = root.document.createEvent("Event"); evt.initEvent("input", true, true); input.dispatchEvent(evt);
      }
      if (ev.type === "pointerdown" || ev.type === "touchstart") armGhostGuard(ev); else hide();
      try { input.focus({ preventScroll: true }); } catch (e) { try { input.focus(); } catch (e2) {} }
      try { var L = input.value.length; input.setSelectionRange(L, L); } catch (e) {}
      if (typeof opts.onPick === "function") opts.onPick(input.value, input);
      if (root.FathomSound && typeof root.FathomSound.tap === "function") { try { root.FathomSound.tap(); } catch (e) {} }
    }
    function onSubmit() { hide(); }

    // Ghost-click guard: a tap on a chip used to hide the suggestion bar on pointerdown, so the bar
    // collapsed and the synthetic click fired on touchend hit whatever button slid up underneath.
    // Now the bar stays in place until the tap finishes, and any click right after a pick is swallowed.
    var pickedAt = 0, hideTimer = 0;
    function armGhostGuard(ev) {
      pickedAt = Date.now();
      var px = ev && typeof ev.clientX === "number" ? ev.clientX : null;
      var py = ev && typeof ev.clientY === "number" ? ev.clientY : null;
      var doc = root.document;
      function block(e) {
        if (Date.now() - pickedAt > 450) { cleanup(); return; }
        var near = px === null || typeof e.clientX !== "number" || (e.clientX === 0 && e.clientY === 0) ||
          (Math.abs(e.clientX - px) < 60 && Math.abs(e.clientY - py) < 60);
        if (!near) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        cleanup();
        hide();
      }
      function cleanup() {
        doc.removeEventListener("click", block, true);
        doc.removeEventListener("touchend", swallowTouchEnd, true);
      }
      function swallowTouchEnd(e) {
        // keep the synthetic click from being retargeted; do not cancel scrolling elsewhere
        if (Date.now() - pickedAt > 450) { doc.removeEventListener("touchend", swallowTouchEnd, true); return; }
        var t = e.target;
        if (t && t.closest && (t.closest(".fathom-ac-chip") || t === input)) { if (e.cancelable) e.preventDefault(); }
      }
      doc.addEventListener("click", block, true);
      doc.addEventListener("touchend", swallowTouchEnd, { capture: true, passive: false });
      clearTimeout(hideTimer);
      hideTimer = setTimeout(function () { cleanup(); hide(); }, 480);
    }

    input.addEventListener("input", onInput);
    input.addEventListener("focus", onFocus);
    input.addEventListener("keydown", onKey);
    container.addEventListener("pointerdown", onPick);
    container.addEventListener("mousedown", function (ev) { ev.preventDefault(); });
    container.addEventListener("click", function (ev) { if (ev.detail === 0) onPick(ev); }); // keyboard activation
    if (input.form) input.form.addEventListener("submit", onSubmit);

    function destroy() {
      input.removeEventListener("input", onInput);
      input.removeEventListener("focus", onFocus);
      input.removeEventListener("keydown", onKey);
      container.removeEventListener("pointerdown", onPick);
      hide();
      state.instances = state.instances.filter(function (x) { return x !== inst; });
    }
    state.instances.push(inst);
    return inst;
  }

  var SELECTOR = "#answer, #mpAnswer, input[data-fathom-answer]";

  function scan() {
    if (!root.document) return;
    var list = root.document.querySelectorAll(SELECTOR);
    for (var i = 0; i < list.length; i++) attach(list[i]);
    state.instances.slice().forEach(function (inst) {
      if (inst.input.isConnected === false) inst.destroy();
    });
  }

  function init(opts) {
    opts = opts || {};
    if (opts.prompts) state.prompts = opts.prompts;
    if (opts.modeGetter) state.modeGetter = opts.modeGetter;
    if (opts.maxItems) state.maxItems = opts.maxItems;
    rebuildIdle();
    scan();
    if (!state.observing && root.MutationObserver && root.document && root.document.body) {
      var pending = false;
      var mo = new root.MutationObserver(function () {
        if (pending) return; pending = true;
        (root.requestAnimationFrame || root.setTimeout)(function () { pending = false; scan(); }, 16);
      });
      mo.observe(root.document.body, { childList: true, subtree: true });
      state.observing = true;
    }
    return api;
  }

  function hideAll() { state.instances.forEach(function (i) { i.hide(); }); }
  function refreshAll() { state.instances.forEach(function (i) { i.refresh(); }); }

  var api = {
    init: init,
    attach: attach,
    suggest: suggest,
    rebuild: rebuild,
    scan: scan,
    hideAll: hideAll,
    refreshAll: refreshAll,
    setDisabled: function (v) { state.disabled = !!v; if (state.disabled) hideAll(); else refreshAll(); },
    setModeGetter: function (fn) { state.modeGetter = fn; },
    isLanguageActive: isLanguageActive,
    dictionarySize: function () { if (!state.built) rebuild(); return state.dict.length; },
    norm: norm,
    _buildDictionary: buildDictionary
  };
  root.FathomAutocomplete = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
