/* Shared core: the original calculator maths and saved state, behind a small API.
   Every concept below only draws a different interface on top of this. */
const Dough = (() => {
  const STORAGE_KEY = "dough-ratio-assistant:v1";
  const DEFAULTS = {
    mode: "sourdough",
    sourdough: { loaves: 1, flour: 400, hydration: 70, starterPct: 5 },
    instant: { loaves: 1, flour: 400, hydration: 70 },
    pizza: { ballWeight: 300, balls: 8, hydration: 64, yeastType: "instant", proof: "nextDay", instantYeastPct: { sameDay: 0.5, nextDay: 0.11 } }
  };
  const PIZZA_BALL_WEIGHT = 300, PIZZA_SALT_PCT = 2, PIZZA_STARTER_PCT = { sameDay: 25, nextDay: 20 };
  const clampNumber = (v, min, max, fb) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb; };

  /* ---- original calculations, unchanged ---- */
  function calculateSourdough({ flour, hydration, starterPct }) {
    const starter = flour * starterPct / 100, starterFlour = starter / 2, starterWater = starter / 2;
    const totalFlour = flour + starterFlour;
    const water = Math.max(0, totalFlour * hydration / 100 - starterWater);
    const salt = totalFlour * 0.02;
    return { totalDough: flour + starter + water + salt, water, starter, salt, finalHydration: (water + starterWater) / totalFlour * 100 };
  }
  function calculateInstant({ flour, hydration }) {
    const water = flour * hydration / 100, salt = flour * 0.02, yeast = flour * 0.007;
    return { totalDough: flour + water + salt + yeast, water, yeast, salt, finalHydration: hydration };
  }
  function calculatePizzaInstant({ balls, ballWeight=PIZZA_BALL_WEIGHT, hydration, yeastPct }) {
    const target = balls * ballWeight, h = hydration / 100, y = yeastPct / 100, s = PIZZA_SALT_PCT / 100;
    const flour = target / (1 + h + s + y);
    return { totalDough: target, flour, water: flour * h, yeast: flour * y, salt: flour * s, finalHydration: hydration };
  }
  function calculatePizzaSourdough({ balls, ballWeight=PIZZA_BALL_WEIGHT, hydration, starterPct }) {
    const target = balls * ballWeight, h = hydration / 100, st = starterPct / 100, s = PIZZA_SALT_PCT / 100;
    const totalFlour = target / (1 + h + s);
    const starter = totalFlour * st, starterWater = starter / 2, starterFlour = starter / 2;
    const water = Math.max(0, totalFlour * h - starterWater);
    return { totalDough: target, flour: totalFlour - starterFlour, water, starter, salt: totalFlour * s, finalHydration: (water + starterWater) / totalFlour * 100 };
  }
  function calculatePizza(p) {
    return p.yeastType === "sourdough"
      ? calculatePizzaSourdough({ balls: p.balls, ballWeight:p.ballWeight, hydration: p.hydration, starterPct: PIZZA_STARTER_PCT[p.proof] })
      : calculatePizzaInstant({ balls: p.balls, ballWeight:p.ballWeight, hydration: p.hydration, yeastPct: p.instantYeastPct[p.proof] });
  }
  function bakeManualText(mode, p) {
    if (mode === "pizza") {
      if (p.yeastType === "instant" && p.proof === "sameDay") return "Mix, knead, rest 4h at room temp, divide, let it double, prep, and bake.";
      if (p.yeastType === "instant") return "Mix, knead, chill 24h, rest 2h at room temp, divide, let it double, prep, and bake.";
      if (p.proof === "sameDay") return "Mix, knead, rest 4h at room temp, divide, let it double, prep, and bake.";
      return "Mix, knead, rest 2h at room temp, divide, chill 24h, let it double, prep, and bake.";
    }
    if (mode === "sourdough") return "Mix, knead, rest 4h at room temp, put into a basket, prep, and bake.";
    return "Mix, knead, rest 1-2h at room temp, put into a basket for a short time, prep, and bake.";
  }

  /* Preserve all active recipe fields, including pizza hydration and yeast. */
  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      const sp = saved && saved.pizza;
      return {
        ...DEFAULTS, ...saved,
        sourdough: { ...DEFAULTS.sourdough, ...(saved && saved.sourdough) },
        instant: { ...DEFAULTS.instant, ...(saved && saved.instant) },
        pizza: {
          ...DEFAULTS.pizza,
          ballWeight: sp?.ballWeight ?? PIZZA_BALL_WEIGHT,
          balls: sp && sp.balls ? sp.balls : DEFAULTS.pizza.balls,
          yeastType: sp && sp.yeastType ? sp.yeastType : DEFAULTS.pizza.yeastType,
          proof: sp && sp.proof ? sp.proof : DEFAULTS.pizza.proof,
          hydration: sp?.hydration ?? DEFAULTS.pizza.hydration,
          instantYeastPct: { ...DEFAULTS.pizza.instantYeastPct, ...sp?.instantYeastPct }
        }
      };
    } catch { return structuredClone(DEFAULTS); }
  }
  let state = loadState();
  if (!["sourdough", "instant", "pizza"].includes(state.mode)) state.mode = "sourdough";
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }

  /* ---- field specs: what the UI may edit, with limits and presets ---- */
  const SPEC = {
    flour:          { label: "Flour",        unit: "g", min: 1,    max: 10000, step: 1,    drag: 10,   dec: 0, presets: [1, 2, 3] },
    hydration:      { label: "Hydration",    unit: "%", min: 40,   max: 100,   step: 1,    drag: 1,    dec: 0, presets: [65, 70] },
    starterPct:     { label: "Starter",      unit: "%", min: 0,    max: 100,   step: 0.5,  drag: 0.5,  dec: 1, presets: [5, 10] },
    balls:          { label: "Dough balls",  unit: "",  min: 1,    max: 48,    step: 1,    drag: 1,    dec: 0, presets: [4, 8, 12] },
    pizzaHydration: { label: "Hydration",    unit: "%", min: 50,   max: 80,    step: 1,    drag: 1,    dec: 0, presets: [60, 64, 70] },
    yeastPct:       { label: "Yeast",        unit: "%", min: 0.01, max: 2,     step: 0.01, drag: 0.01, dec: 2, presets: [] }
  };
  const CHOICES = {
    yeastType: { label: "Leavening", options: [["instant", "Instant yeast"], ["sourdough", "Sourdough"]] },
    proof:     { label: "Proofing",  options: [["sameDay", "Same day"], ["nextDay", "Next day"]] }
  };
  const MODES = [["sourdough", "Sourdough"], ["instant", "Instant yeast"], ["pizza", "Pizza"]];
  const MODE_TITLE = { sourdough: "Sourdough bread", instant: "Instant yeast bread", pizza: "Neapolitan pizza" };

  const MAX_LOAVES=48;
  const validLoaves=n=>Number.isInteger(n) && n>=1 && n<=MAX_LOAVES;
  function breadValues(source=state) {
    const cur = source[source.mode];
    return {
      loaves: validLoaves(cur.loaves) ? cur.loaves : 1,
      flour: clampNumber(cur.flour, 1, 10000, 500),
      hydration: clampNumber(cur.hydration, 40, 100, 70),
      starterPct: clampNumber(source.sourdough?.starterPct, 0, 100, 5)
    };
  }
  function pizzaValues(source=state) {
    const p = source.pizza;
    return {
      ballWeight: Math.round(clampNumber(p.ballWeight, 50, 1500, PIZZA_BALL_WEIGHT)),
      balls: clampNumber(p.balls, 1, 48, 8),
      hydration: clampNumber(p.hydration, 50, 80, 64),
      yeastType: p.yeastType === "sourdough" ? "sourdough" : "instant",
      proof: p.proof === "sameDay" ? "sameDay" : "nextDay",
      instantYeastPct: {
        sameDay: clampNumber(p.instantYeastPct.sameDay, 0.01, 2, 0.5),
        nextDay: clampNumber(p.instantYeastPct.nextDay, 0.01, 2, 0.11)
      }
    };
  }

  function fieldKeys() {
    if (state.mode === "pizza") return ["balls", "pizzaHydration"].concat(pizzaValues().yeastType === "instant" ? ["yeastPct"] : []);
    return state.mode === "sourdough" ? ["flour", "hydration", "starterPct"] : ["flour", "hydration"];
  }
  function valueOf(key) {
    if (state.mode === "pizza") {
      const p = pizzaValues();
      return { balls: p.balls, pizzaHydration: p.hydration, yeastPct: p.instantYeastPct[p.proof] }[key];
    }
    return breadValues()[key];
  }

  /* Baking plan */
  function timeline(mode, p, loaves) {
    const T = (label, hours, text, fridge, fold) => ({ label, hours: hours || null, text: text || (hours ? hours + " h" : ""), fridge: !!fridge, fold: !!fold });
    if (mode !== "pizza") {
      const rest=mode==="sourdough"?T("Rest",4,"",false,true):T("Rest",1.5,"1-2 h");
      return [T("Mix"),rest,...(loaves>1?[T("Divide")]:[]),T("Basket"),T("Bake",null,"235 °C, 45 min")];
    }
    const sd = p.yeastType === "sourdough", next = p.proof === "nextDay";
    if (!next) return [T("Mix"), T("Rest", 4, "", false, sd), T("Divide"), T("Double"), T("Bake")];
    if (!sd) return [T("Mix"), T("Chill", 24, "24 h", true), T("Rest", 2), T("Divide"), T("Double"), T("Bake")];
    return [T("Mix"), T("Rest", 2, "", false, true), T("Divide"), T("Chill", 24, "24 h", true), T("Double"), T("Bake")];
  }

  function recipeModel(source) {
    const mode = source.mode, pizza = mode === "pizza";
    const p = pizza ? pizzaValues(source) : null, v = pizza ? null : breadValues(source);
    const r = pizza ? calculatePizza(p) : mode === "sourdough" ? calculateSourdough(v) : calculateInstant(v);
    const hasStarter = pizza ? p.yeastType === "sourdough" : mode === "sourdough";
    const hasYeast = pizza ? p.yeastType === "instant" : mode === "instant";
    const parts = [{ id: "flour", label: "Flour", g: pizza ? r.flour : v.flour }, { id: "water", label: "Water", g: r.water }];
    if (hasStarter) parts.push({ id: "starter", label: "Starter", g: r.starter });
    if (hasYeast) parts.push({ id: "yeast", label: "Yeast", g: r.yeast });
    parts.push({ id: "salt", label: "Salt", g: r.salt });
    return {
      mode, title: MODE_TITLE[mode], pizza: p, total: r.totalDough, finalHydration: r.finalHydration, parts,
      plan: bakeManualText(mode, p),
      timeline: timeline(mode, p, v?.loaves),
      pieces: pizza ? p.balls : v.loaves
    };
  }
  function model(){
    const recipe=recipeModel(state);
    return {...recipe,
      fields:fieldKeys().map(k=>({key:k,...SPEC[k],value:valueOf(k)})),
      choices:recipe.pizza?Object.entries(CHOICES).map(([k,c])=>({key:k,...c,value:recipe.pizza[k]})):[]
    };
  }

  const subs = new Set();
  const emit = () => { saveState(); const m = model(); subs.forEach(fn => fn(m)); };

  function set(key, raw) {
    const sp = SPEC[key];
    let val = clampNumber(raw, sp.min, sp.max, valueOf(key));
    val = Math.round(val * 10 ** sp.dec) / 10 ** sp.dec;
    if (key === "balls") state.pizza.balls = val;
    else if (key === "pizzaHydration") state.pizza.hydration = val;
    else if (key === "yeastPct") { const p = pizzaValues(); state.pizza = { ...state.pizza, instantYeastPct: { ...p.instantYeastPct, [p.proof]: val } }; }
    else if (key === "starterPct") state.sourdough.starterPct = val;
    else state[state.mode][key] = val;
    emit();
  }
  function pickLoaves(count,grams=null) {
    if(state.mode==="pizza" || !validLoaves(count))return;
    state[state.mode].loaves=count;
    if(grams===null)emit();
    else set("flour",count*grams);
  }
  function portion(model) {
    return model.total/(model.pieces||1);
  }
  function choose(key, val) {
    if (key === "mode") {
      if(state.mode!=="pizza")state.breadMode=state.mode;
      state.mode=val==="bread"?(state.breadMode==="instant"?"instant":"sourdough"):val;
    }
    else { state.pizza = { ...pizzaValues(), instantYeastPct: { ...pizzaValues().instantYeastPct } }; state.pizza[key] = val;
    }
    emit();
  }

  /* ---- formatting ---- */
  const fmtG = g => (g < 10 ? String(Math.round(g * 10) / 10) : Math.round(g).toLocaleString()) + " g";
  const fmtNum = (v, dec) => String(Number(v.toFixed(dec)));
  const fmtVal = f => fmtNum(f.value, f.dec) + (f.unit ? (f.unit === "g" ? " g" : f.unit) : "");

  /* ---- drag helper: pointer drags change a field in whole steps; a short press is a tap ---- */
  const haptic = (key, val) => { if (window.__tick) return window.__tick(key, val); try { navigator.vibrate && navigator.vibrate(6); } catch {} };
  function drag(el, { key, axis = "x", pxPerStep, onTap, onStart, onDragStart, onEnd, onMove }) {
    let start = null;
    const capture = id => { try { el.setPointerCapture(id); } catch {} };
    el.style.touchAction = axis === "x" ? "pan-y" : "pan-x";
    el.addEventListener("pointerdown", e => {
      if (e.button || !e.isPrimary) return;
      const k = typeof key === "function" ? key(e) : key;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY, k, target: e.target, v: 0, last: 0, moved: false };
      // Let a tap inside the editor place the caret. Capture only once it becomes a drag.
      if (!e.target.matches("input")) capture(e.pointerId);
      onStart && onStart(k, e);
    });
    el.addEventListener("pointermove", e => {
      if (!start || e.pointerId !== start.id || !start.k) return;
      const d = axis === "x" ? e.clientX - start.x : start.y - e.clientY;
      if (!start.moved) {
        if (Math.abs(d) < 8 || (axis==="x" && Math.abs(e.clientY-start.y)>Math.abs(d))) return;
        capture(e.pointerId);
        onDragStart && onDragStart();
        start.v = valueOf(start.k);
        start.moved = true;
      }
      const raw = d / pxPerStep(start.k), steps = Math.round(raw);
      if (steps !== start.last) {
        start.last = steps;
        const before = valueOf(start.k);
        set(start.k, start.v + steps * SPEC[start.k].drag);
        const after = valueOf(start.k);
        if (after !== before) haptic(start.k, after);
      }
      onMove && onMove(raw - steps, start.k);   // the part of a step between two values, so a wheel can follow the finger smoothly
    });
    const end = e => {
      if (!start || e.pointerId !== start.id) return;
      const s = start; start = null;
      if (!s.moved && e.type === "pointerup") onTap && onTap(s.target);
      onEnd && onEnd(s.k, s.moved);
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  const step = (key, dir) => set(key, valueOf(key) + dir * SPEC[key].step);
  /* ---- saved recipes: a snapshot is everything needed to rebuild the screen ---- */
  function snapshot() {
    const p = pizzaValues();
    return { mode: state.mode, sourdough: { ...state.sourdough }, instant: { ...state.instant },
             pizza: { balls: p.balls, ballWeight:p.ballWeight, hydration: p.hydration, yeastType: p.yeastType, proof: p.proof, instantYeastPct: { ...p.instantYeastPct } } };
  }
  function restore(s) {
    if (!s || !["sourdough", "instant", "pizza"].includes(s.mode)) return false;
    if(state.mode!=="pizza")state.breadMode=state.mode;
    state.mode = s.mode;
    state.sourdough = { ...DEFAULTS.sourdough, ...s.sourdough };
    state.instant = { ...DEFAULTS.instant, ...s.instant };
    state.pizza = { ...DEFAULTS.pizza, ...s.pizza, instantYeastPct: { ...DEFAULTS.pizza.instantYeastPct, ...(s.pizza && s.pizza.instantYeastPct) } };
    emit(); return true;
  }

  return { PIZZA_BALL_WEIGHT, PIZZA_STARTER_PCT, validLoaves, pickLoaves, portion, model, recipeModel, set, choose, step, snapshot, restore, spec: SPEC, modes: MODES, drag, fmtG, fmtNum, fmtVal, subscribe: fn => { subs.add(fn); fn(model()); },
           api: { calculateSourdough, calculateInstant, calculatePizza } };
})();
window.DoughRatioAssistant = Dough.api;

/* ---- Game helpers for the canvas concepts ---- */
const Game = (() => {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = { out: t => 1 - Math.pow(1 - t, 3), inOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, back: t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); } };
  // critically damped-ish spring on o[key]; velocity kept in o[key + "V"]
  function spring(o, key, target, dt, k = 220, d = 22) {
    const v = (o[key + "V"] || 0) + (target - o[key]) * k * dt;
    o[key + "V"] = v * Math.max(0, 1 - d * dt);
    o[key] += o[key + "V"] * dt;
    return o[key];
  }
  function canvas(el, draw) {
    const ctx = el.getContext("2d");
    let w = 1, h = 1, dpr = 1, last = performance.now(), t = 0, raf = 0;
    function resize() { const r = el.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 3); w = Math.max(1, Math.round(r.width)); h = Math.max(1, Math.round(r.height)); el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
    new ResizeObserver(resize).observe(el); resize();
    function frame(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw(ctx, w, h, dt, t); raf = requestAnimationFrame(frame); }
    raf = requestAnimationFrame(frame);
    document.addEventListener("visibilitychange", () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } });
    return { ctx, size: () => ({ w, h }) };
  }
  function pointer(el, hd) {
    el.style.touchAction = "none";
    const pos = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener("pointerdown", e => { if (e.button) return; try { el.setPointerCapture(e.pointerId); } catch {} hd.down && hd.down(...pos(e), e); });
    el.addEventListener("pointermove", e => { hd.move && hd.move(...pos(e), e); });
    const up = e => { hd.up && hd.up(...pos(e), e); };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  }
  // simple particle pool
  function particles() {
    const ps = [];
    return {
      burst(x, y, n, o = {}) { for (let i = 0; i < n; i++) { const a = (o.angle ?? -Math.PI / 2) + (Math.random() - 0.5) * (o.spread ?? Math.PI * 2), s = (o.speed ?? 120) * (0.4 + Math.random() * 0.8); ps.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: (o.life ?? 0.7) * (0.6 + Math.random() * 0.6), r: (o.r ?? 3) * (0.6 + Math.random() * 0.8), c: o.color || "#fff", g: o.gravity ?? 300 }); } },
      update(dt) { for (let i = ps.length - 1; i >= 0; i--) { const p = ps[i]; p.life += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.life >= p.max) ps.splice(i, 1); } },
      draw(ctx) { for (const p of ps) { ctx.globalAlpha = Math.max(0, 1 - p.life / p.max); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill(); } ctx.globalAlpha = 1; }
    };
  }
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return { clamp, lerp, ease, spring, canvas, pointer, particles, css };
})();

/* ---- Accessibility layer for canvas concepts: every field and choice as real, visually hidden controls ---- */
Dough.a11y = function () {
  const st = document.createElement("style");
  st.textContent = ".dough-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.dough-sr:focus-within{position:fixed;left:8px;right:8px;bottom:8px;width:auto;height:auto;clip:auto;white-space:normal;background:#fff;color:#000;border:2px solid #000;border-radius:12px;padding:10px;z-index:1000;display:grid;gap:8px;font:16px system-ui}.dough-sr label{display:grid;gap:2px}.dough-sr input,.dough-sr button{font:inherit;min-height:40px}";
  document.head.append(st);
  const root = document.createElement("div"); root.className = "dough-sr"; root.setAttribute("role", "group"); root.setAttribute("aria-label", "Dough calculator controls"); document.body.append(root);
  const live = document.createElement("div"); live.setAttribute("aria-live", "polite");
  let sig = "";
  Dough.subscribe(m => {
    const s = m.mode + m.fields.map(f => f.key).join() + m.choices.map(c => c.key).join();
    if (s !== sig) {
      sig = s; root.replaceChildren();
      const modes = document.createElement("div");
      Dough.modes.forEach(([v, l]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = l; b.setAttribute("aria-pressed", String(m.mode === v)); b.onclick = () => Dough.choose("mode", v); modes.append(b); });
      root.append(modes);
      m.fields.forEach(f => { const lab = document.createElement("label"); lab.textContent = `${f.label} (${f.unit || "count"})`; const i = document.createElement("input"); i.type = "number"; i.min = f.min; i.max = f.max; i.step = f.step; i.dataset.key = f.key; i.addEventListener("change", () => Dough.set(f.key, parseFloat(i.value))); lab.append(i); root.append(lab); });
      m.choices.forEach(c => { const g = document.createElement("div"); g.setAttribute("role", "group"); g.setAttribute("aria-label", c.label); c.options.forEach(([v, l]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = l; b.dataset.k = c.key; b.dataset.v = v; b.onclick = () => Dough.choose(c.key, v); g.append(b); }); root.append(g); });
      root.append(live);
    }
    m.fields.forEach(f => { const i = root.querySelector(`input[data-key="${f.key}"]`); if (i && document.activeElement !== i) i.value = f.value; });
    m.choices.forEach(c => root.querySelectorAll(`button[data-k="${c.key}"]`).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === c.value))));
    root.querySelectorAll("div > button:not([data-k])").forEach((b, i) => b.setAttribute("aria-pressed", String(Dough.modes[i] && Dough.modes[i][0] === m.mode)));
    live.textContent = `${m.title}. Total dough ${Dough.fmtG(m.total)}. ` + m.parts.map(p => `${p.label} ${Dough.fmtG(p.g)}`).join(", ") + ".";
  });
};

/* ---- Shared UI helpers: mode tabs, results table, plan line (styled with the concept's --ink, --muted, --line vars) ---- */
Dough.ui = (() => {
  const css = ".dough-res{display:grid;grid-template-columns:1fr 1fr;column-gap:16px;color:var(--ink)}.dough-res .l{display:flex;justify-content:space-between;align-items:baseline;padding:5px 0;border-bottom:1px solid var(--line)}.dough-res .l span:last-child{font-weight:600;font-variant-numeric:tabular-nums}.dough-res .tot{grid-column:1/-1;border:0;padding-top:6px}.dough-res .tot span:first-child{font-size:1.125rem}.dough-res .tot span:last-child{font:700 40px/1 ui-monospace,'SF Mono',Consolas,monospace;letter-spacing:-.03em}";
  let injected = false;
  const inject = () => { if (injected) return; injected = true; const s = document.createElement("style"); s.textContent = css; document.head.append(s); };
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  return {
    el,
    tabs(root) { Dough.subscribe(m => { root.setAttribute("role", "tablist"); root.replaceChildren(...Dough.modes.map(([v, l]) => { const b = el("button", null, l); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(m.mode === v)); b.onclick = () => Dough.choose("mode", v); return b; })); }); },
    results(root, opts = {}) {
      inject(); root.classList.add("dough-res"); root.setAttribute("aria-live", "polite");
      Dough.subscribe(m => {
        root.replaceChildren();
        m.parts.filter(p => opts.flour || m.mode === "pizza" || p.id !== "flour").forEach(p => { const d = el("div", "l"); d.append(el("span", null, p.label === "Yeast" ? "Instant yeast" : p.label), el("span", null, Dough.fmtG(p.g))); root.append(d); });
        const h = el("div", "l"); h.append(el("span", null, "Final hydration"), el("span", null, Dough.fmtNum(m.finalHydration, 1) + "%")); root.append(h);
        const t = el("div", "l tot"); t.append(el("span", null, "Total dough"), el("span", null, Dough.fmtG(m.total))); root.append(t);
      });
    },
    plan(root) { Dough.subscribe(m => { root.textContent = m.plan; }); },
    // field range used to turn a value into a position on a dial or rail (flour is logarithmic)
    range: { flour: { min: 100, max: 5000, log: true }, hydration: { min: 40, max: 100 }, starterPct: { min: 0, max: 30 }, balls: { min: 1, max: 24 }, pizzaHydration: { min: 50, max: 80 }, yeastPct: { min: 0.01, max: 1 } },
    toT(k, v) { const r = this.range[k]; const t = r.log ? Math.log(Math.max(v, r.min) / r.min) / Math.log(r.max / r.min) : (v - r.min) / (r.max - r.min); return Math.min(1, Math.max(0, t)); },
    toV(k, t) { const r = this.range[k]; return r.log ? r.min * Math.pow(r.max / r.min, t) : r.min + (r.max - r.min) * t; }
  };
})();

/* ---- Recipe store (separate from the live values; survives reloads) ---- */
Dough.recipes = (() => {
  const KEY = "dough-ratio-assistant:recipes:v1";
  // Some views block browser storage (previews, sandboxed frames, private modes). Detect that, and keep recipes in memory for the session instead of failing silently.
  let persistent = (() => { try { localStorage.setItem("__dough_probe", "1"); localStorage.removeItem("__dough_probe"); return true; } catch { return false; } })();
  let mem = [];
  const read = () => { if (!persistent) return mem.slice(); try { const a = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(a) ? a : []; } catch { return mem.slice(); } };
  const write = a => { mem = a.slice(); if (!persistent) return; try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { persistent = false; } };
  const listeners = new Set();
  const notify = () => listeners.forEach(fn => fn(read()));
  const selectedKey = KEY + ":selected";
  let preferred;
  try { preferred = localStorage.getItem(selectedKey); } catch {}
  let incoming;
  try{incoming=JSON.parse(sessionStorage.getItem("bake:incoming"))}catch{}
  function useShared(value){
    incoming=value;
    try{
      if(value)sessionStorage.setItem("bake:incoming",JSON.stringify(value));
      else sessionStorage.removeItem("bake:incoming");
    }catch{}
  }
  function prefer(id) {
    useShared(null);
    preferred = id;
    try { localStorage.setItem(selectedKey,id); } catch {}
  }
  // Saved snapshots also include the other tabs. Compare only ingredients
  // and choices used in the active calculation.
  function matches(s, current) {
    if (s?.mode !== current.mode) return false;
    const a=s[current.mode], b=current[current.mode];
    if (!a || a.hydration!==b.hydration) return false;
    if (current.mode!=="pizza") return a.flour===b.flour && (a.loaves??1)===(b.loaves??1) &&
      (current.mode!=="sourdough" || a.starterPct===b.starterPct);
    return a.balls===b.balls && (a.ballWeight??Dough.PIZZA_BALL_WEIGHT)===(b.ballWeight??Dough.PIZZA_BALL_WEIGHT) && a.proof===b.proof && a.yeastType===b.yeastType &&
      (b.yeastType!=="instant" || a.instantYeastPct?.[b.proof]===b.instantYeastPct[b.proof]);
  }
  function matchingRecipes() {
    const current=Dough.snapshot();
    const recipes=read().filter(r=>r?.name && matches(r.snap,current));
    recipes.sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred));
    return recipes;
  }
  function matchingNames() {
    return [...new Set(matchingRecipes().map(r=>r.name))];
  }
  return {
    list: read, matchingRecipes, matchingNames, matches,
    imported:()=>incoming && matches(incoming.snap,Dough.snapshot())?incoming:null,
    useShared(recipe){useShared(recipe);notify()},
    persistent: () => persistent,
    subscribe(fn) { listeners.add(fn); fn(read()); },
    save(name, snap, room=22) { const current = !snap; snap ||= Dough.snapshot(); const a = read(); const r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: (name || "").trim().slice(0, 40) || "Recipe", at: Date.now(), snap, room }; a.unshift(r); write(a); if (current || matches(snap,Dough.snapshot())) prefer(r.id); notify(); return r; },
    setRoom(id,room) {
      const recipes=read(), recipe=recipes.find(r=>r.id===id);
      if(!recipe)return;
      recipe.room=room;
      write(recipes);
      notify();
    },
    update(id,name,snap,room){
      const all=read(),r=all.find(r=>r.id===id);
      if(!r)return;
      Object.assign(r,{name,snap,room,at:Date.now()});
      write(all);notify();return r;
    },
    remove(id) {
      const rows=read(),index=rows.findIndex(r=>r.id===id);
      if(index<0)return;
      const [removed]=rows.splice(index,1);
      write(rows);notify();
      return ()=>{
        const current=read();
        if(current.some(r=>r.id===id))return;
        current.splice(index,0,removed);
        write(current);notify();
      };
    },
    load(id) { const r = read().find(r => r.id === id); if (!r || !Dough.restore({...Dough.snapshot(),mode:r.snap.mode,[r.snap.mode]:r.snap[r.snap.mode]})) return false; prefer(id); notify(); return true; },
    summary(snap) {
      if (snap.mode === "pizza") { const p = snap.pizza; return `Pizza, ${p.balls} balls, ${p.hydration}%, ${p.yeastType === "sourdough" ? "sourdough" : "yeast"}, ${p.proof === "nextDay" ? "next day" : "same day"}`; }
      const c = snap[snap.mode]; return `${snap.mode === "sourdough" ? "Sourdough" : "Instant yeast"}, ${c.flour} g, ${c.hydration}%` + (snap.mode === "sourdough" ? `, ${snap.sourdough.starterPct}% starter` : "");
    }
  };
})();

/* Bake: language, theme and version. Settings live in this browser only. */
window.BK = (() => {
  const VERSION = "1.38.0";
  const SL = {
    "Loaves":"Število hlebcev", "One fewer loaf":"En hlebec manj", "One more loaf":"En hlebec več",
    "Portions":"Hlebci in pica", "Flour per loaf":"Moka na hlebec", "Pizza ball weight":"Teža hlebčka za pico", "Per loaf":"Na hlebec",
    "Privacy policy": "Zasebnost",
    "Alarm duration": "Trajanje zvonjenja", "Until silenced": "Do utišanja", "Fold done": "Pregib opravljen", "Stop timer": "Zaključi časovnik",
    "View recipe":"Prikaži recept","Recipe":"Recept","Started":"Začetek","Other timers":"Drugi časovniki",
    "Display":"Prikaz","Baking":"Peka","Weight":"Teža","Temperature":"Temperatura","Sliders":"Drsniki",
    "Delete recipe?":"Izbrišem recept?","Swipe to remove":"Podrsaj za odstranitev","Cancel":"Prekliči",
    "Discard guided bake":"Opustim vodeno peko?","Discard progress? Timers will keep running.":"Napredek bo izbrisan. Časovniki ostanejo vključeni.","Discard progress":"Izbriši napredek",
    "Bread": "Kruh", "Pizza": "Pica", "Recipes": "Recepti", "Flour": "Moka", "Hydration": "Hidracija", "Starter": "Droži", "Dough balls": "Hlebčki",
    "Yeast": "Kvas", "Instant yeast": "Kvas", "Leavening": "Vzhajalno sredstvo", "Proofing": "Čas priprave", "Sourdough": "Droži",
    "Same day": "Isti dan", "Next day": "Naslednji dan", "Water": "Voda", "Salt": "Sol", "Total dough": "Teža testa",
    "Mix": "Mešaj", "Rest": "Počitek", "Basket": "Košara", "Bake": "Peka", "Divide": "Delitev", "Double": "Vzhaja", "Chill": "Hladi",
    "Sourdough bread": "Kruh z drožmi", "Instant yeast bread": "Kruh s kvasom", "Neapolitan pizza": "Neapeljska pica",
    "Name this recipe": "Poimenuj recept", "Recipe name": "Ime recepta", "Save": "Shrani", "Saved": "Shranjeno", "Saved for this session": "Shranjeno za to sejo",
    "No saved recipes.": "Ni shranjenih receptov.", "Timer": "Časovnik", "Start timer": "Zaženi časovnik", "Restart": "Znova", "Stop": "Ustavi", "Add to calendar": "Dodaj v koledar", "Fold": "Prepogibanje", "Done": "Končano", "OK": "V redu", "A reminder follows your phone's sound settings. For something that must wake you, use the alarm in the Clock app.": "Opomnik sledi zvoku telefona. Za nekaj, kar te mora zbuditi, uporabi budilko v aplikaciji Ura.", "Load": "Naloži", "Delete": "Izbriši", "Sure?": "Res?", "Saved recipes": "Shranjeni recepti",
    "Your browser blocks storage in this view, so recipes only last until you close the page. Open this file in a normal browser tab to keep them.": "Brskalnik v tem pogledu blokira shranjevanje, zato recepti obstanejo le do zaprtja strani. Odpri stran v navadnem zavihku, da jih obdržiš.",
    "Dough type": "Vrsta testa", "Proportions of the dough": "Razmerja v testu",
    "Install Bake": "Namesti Bake", "Works offline, too.": "Deluje tudi brez povezave.", "Dismiss install banner": "Skrij pasico za namestitev",
    "In Safari, choose File → Add to Dock.": "V Safariju izberi Datoteka → Dodaj v Dock.",
    "In Chrome or Edge, select the install icon in the address bar. In Chrome you can also use the menu → Cast, save, and share → Install page as app.": "V Chromu ali Edgeu izberi ikono za namestitev v naslovni vrstici. V Chromu lahko tudi v meniju za shranjevanje in deljenje izbereš namestitev strani kot aplikacije.",
    "Settings": "Nastavitve", "App": "Aplikacija", "Install app": "Namesti aplikacijo", "Installed": "Nameščeno", "In Safari, tap Share → Add to Home Screen, then Add.": "V Safariju tapni Deli → Dodaj na začetni zaslon, nato Dodaj.", "Open the browser menu and choose Install app or Add to Home screen.": "V meniju brskalnika izberi Namesti aplikacijo ali Dodaj na začetni zaslon.", "Drag to adjust": "Povleci za nastavitev", "Sound": "Zvok", "Haptics": "Vibriranje", "On": "Vklopljeno", "Off": "Izklopljeno", "Language": "Jezik", "Theme": "Videz", "System": "Sistem", "Light": "Svetel", "Dark": "Temen", "Version": "Različica"
  };
  const KEY = "dough-ratio-assistant:settings:v1";
  const prefs = { loafFlour:400, mass:"g", degrees:"C", room:null, lang: null, theme: "system", sound: true, haptics: true, hinted: false };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch {}
  // Before per-batch overrides, the last ball weight was also the default.
  if(prefs.ballWeight==null){
    prefs.ballWeight=Dough.snapshot().pizza.ballWeight;
    try{localStorage.setItem(KEY,JSON.stringify(prefs))}catch{}
  }
  const languages={de:"Deutsch",en:"English",es:"Español",fr:"Français",it:"Italiano",pt:"Português",sl:"Slovenščina"};
  const requested=new URLSearchParams(location.search).get("lang");
  const valid=code=>Object.prototype.hasOwnProperty.call(languages,code);
  const preferred=(navigator.languages||[navigator.language]).map(s=>s.split("-")[0]).find(valid);
  let lang=valid(prefs.lang)?prefs.lang:valid(requested)?requested:preferred||"en";
  const subs = [];
  const tr = (key,...args) => {
    const text=(lang==="sl"?SL:window.BakeWords?.[lang])?.[key]??window.BakeWords?.[lang]?.[key]??key;
    return args.length?text.replace(/\{(\d+)\}/g,(_,n)=>args[n]):text;
  };
  const loc = s => lang !== "en" ? String(s).replace(".", ",") : String(s);
  const grp = (i, sep) => i.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  // Recipes and the calculator always store grams. Only convert at the UI boundary.
  const ounce=28.349523125;
  const oz=x=>Number((x/ounce).toFixed(x<1?4:x<10?3:2));
  const weight=x=>prefs.mass==="oz"?oz(x):x;
  const temp=c=>prefs.degrees==="F"?Math.round(c*1.8+32)+" °F":loc(Math.round(c*10)/10)+" °C";
  const g = x => {
    if(prefs.mass==="oz") return loc(oz(x))+" oz";
    if(lang!=="sl" && lang!=="en") return new Intl.NumberFormat(lang,{maximumFractionDigits:x<10?1:0}).format(x)+" g";
    const v = x < 10 ? Math.round(x * 10) / 10 : Math.round(x), [i, d] = String(v).split(".");
    return (lang === "sl" ? (i.length >= 5 ? grp(i, ".") : i) : grp(i, ",")) + (d ? (lang === "sl" ? "," : ".") + d : "") + " g";
  };
  const n = (v, d) => loc(Dough.fmtNum(v, d));
  const unit = u => lang === "sl" && u === "%" ? " %" : u;
  // typed numbers: "1.200" and "1,5" both mean what a Slovenian reader expects
  const parse = s => { s = String(s).trim().replace(/\s/g, ""); if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); return parseFloat(s); };
  function summary(snap) {
    const v=snap[snap.mode];
    const flour=v.loaves>1?" · "+g(v.flour)+(lang==="sl"?" moke":tr(" flour")):"";
    return BakePages.type(snap)+" · "+BakePages.describe(snap)+flour;
  }
  // Merge just the changed setting. Another tab may have newer preferences,
  // even when the only thing this tab is saving is a first-use hint.
  function save(key){
    let latest;
    try{latest=JSON.parse(localStorage.getItem(KEY))}catch{}
    try{localStorage.setItem(KEY,JSON.stringify({...latest,[key]:prefs[key]}))}catch{}
  }
  addEventListener("storage",e=>{
    if(e.key!==KEY || window.BakeAndroid)return;
    try{
      const latest=JSON.parse(localStorage.getItem(KEY))?.ringSeconds??120;
      if(prefs.ringSeconds!==latest){
        prefs.ringSeconds=latest;
        if(!$("#preferences").inert)drawSettings();
      }
    }catch{}
  });
  const root = document.documentElement;
  const barColors = { light: "#e6e3db", dark: "#141412" };
  function applyTheme() {
    if (window.BakeAndroid?.theme) {
      BakeAndroid.language?.(lang);
      root.dataset.theme = BakeAndroid.theme(prefs.theme,lang==="sl") ? "dark" : "light";
      return;
    }
    if (prefs.theme === "light" || prefs.theme === "dark") root.dataset.theme = prefs.theme; else delete root.dataset.theme;
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => {   // the browser bar follows the chosen theme
      if (!m.dataset.auto) { m.dataset.auto = m.content; m.dataset.media = m.media; }
      m.content = prefs.theme === "light" || prefs.theme === "dark" ? barColors[prefs.theme] : m.dataset.auto;
      if (prefs.theme === "light" || prefs.theme === "dark") m.removeAttribute("media"); else if (m.dataset.media) m.setAttribute("media", m.dataset.media);
    });
  }
  const $ = s => document.querySelector(s);
  function applyStatic() {
    root.lang = lang;
    $("#tabs").setAttribute("aria-label", tr("Dough type")); $("#bar").setAttribute("aria-label", tr("Proportions of the dough"));
    $("#drawer").setAttribute("aria-label", tr("Saved recipes")); $("#dname").setAttribute("aria-label", tr("Recipe name")); $("#dname").placeholder = tr("Name this recipe");
    $("#dgo").textContent = tr("Save"); $("#dnote").textContent = tr("Your browser blocks storage in this view, so recipes only last until you close the page. Open this file in a normal browser tab to keep them.");
    $("#sb").setAttribute("aria-label", tr("Settings")); $("#settings").setAttribute("aria-label", tr("Settings"));
  }
  function seg(label, options, current, pick) {
    const wrap = document.createElement("div"); wrap.className = "set";
    const l = document.createElement("div"); l.className = "lab"; l.textContent = label;
    const grp = document.createElement("div"); grp.className = "seg"; grp.setAttribute("role", "group"); grp.setAttribute("aria-label", label); grp.style.setProperty("--n", options.length);
    const themes=pick===setTheme;
    grp.classList.add(themes?"themes":"units");
    for(const [v,t] of options){
      const button=document.createElement("button");
      button.type="button";
      if(themes){
        const art=ovenArt();
        art.classList.add(v);
        button.append(art);
      }
      button.append(t);
      button.setAttribute("aria-pressed",String(v===current));
      button.onclick=()=>{
        if(v===current)return;
        current=v;
        for(const item of grp.children)item.setAttribute("aria-pressed",String(item===button));
        pick(v);
      };
      grp.append(button);
    }
    wrap.append(l, grp); return wrap;
  }
  // ---- install as an app ----
  const displayMode = matchMedia("(display-mode: standalone)");
  const embedded = window.self !== window.top;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const macSafari = !ios && /Macintosh/.test(navigator.userAgent) && /Version\/.*Safari/.test(navigator.userAgent);
  const banner = $("#install-banner");
  let deferred = null, installed = false, prompting = false;

  function instructions() {
    if (ios) return tr("In Safari, tap Share → Add to Home Screen, then Add.");
    if (/android/i.test(navigator.userAgent)) return tr("Open the browser menu and choose Install app or Add to Home screen.");
    if (macSafari) return tr("In Safari, choose File → Add to Dock.");
    return tr("In Chrome or Edge, select the install icon in the address bar. In Chrome you can also use the menu → Cast, save, and share → Install page as app.");
  }
  function bindInstall(button, help) {
    button.disabled = prompting;
    help.textContent = instructions();
    help.hidden = true;
    if (deferred) {
      button.removeAttribute("aria-controls");
      button.removeAttribute("aria-expanded");
    } else {
      button.setAttribute("aria-controls", help.id);
      button.setAttribute("aria-expanded", "false");
    }
    button.onclick = async () => {
      if (prompting) return;
      if (!deferred) {
        help.hidden = !help.hidden;
        button.setAttribute("aria-expanded", String(!help.hidden));
        return;
      }
      const offer = deferred;
      deferred = null;
      prompting = true;
      button.disabled = true;
      let failed = false;
      try {
        await offer.prompt();
        if ((await offer.userChoice).outcome === "accepted") installed = true;
      } catch {
        // A revoked browser prompt falls back to the manual steps.
        failed = true;
      } finally {
        prompting = false;
        drawSettings();
      }
      if (failed && !installed && !deferred) {
        const fallback = document.getElementById(help.id);
        if (fallback) {
          fallback.hidden = false;
          document.querySelector('[aria-controls="' + help.id + '"]').setAttribute("aria-expanded", "true");
        }
      }
    };
  }
  function installRow() {
    const canOffer = !window.BakeAndroid && !embedded && !displayMode.matches && !navigator.standalone && window.isSecureContext && /^https?:$/.test(location.protocol);
    banner.hidden = !canOffer || installed || !!prefs.hideInstall;
    if (!canOffer) return null;
    $("#install-label").textContent = tr("Install Bake");
    $("#install-benefit").textContent = tr("Works offline, too.");
    $("#install-dismiss").setAttribute("aria-label", tr("Dismiss install banner"));
    bindInstall($("#install-action"), $("#install-help"));
    const wrap = document.createElement("div"); wrap.className = "set";
    const l = document.createElement("div"); l.className = "lab"; l.textContent = tr("App");
    if (installed) { const done = document.createElement("div"); done.className = "note"; done.textContent = tr("Installed"); wrap.append(l, done); return wrap; }
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "installbtn"; btn.textContent = tr("Install app");
    const note = document.createElement("p"); note.className = "note"; note.id = "settings-install-help";
    bindInstall(btn, note);
    wrap.append(l, btn, note); return wrap;
  }
  $("#install-dismiss").onclick = () => {
    prefs.hideInstall = true;
    save("hideInstall");
    banner.hidden = true;
    $("#sb").focus();
  };
  addEventListener("beforeinstallprompt", event => {
    if (embedded || displayMode.matches || navigator.standalone) return;
    event.preventDefault();
    deferred = event;
    drawSettings();
  });
  addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    prefs.hideInstall = true;
    save("hideInstall");
    drawSettings();
  });
  displayMode.addEventListener("change", drawSettings);
  function preference(key,value) {
    prefs[key]=value;
    save(key);
    if(key==="mass"){
      $("#loaf-flour").closest(".portion-setting").replaceWith(portionSetting(true));
      $("#ball-weight").closest(".portion-setting").replaceWith(portionSetting(false));
    }
    subs.forEach(f=>f());
  }

  // The dialog lives outside the timer sheet so it can also open over a recipe.
  const picker=$("#choice-sheet"), choices=$("#choice-list"), grip=picker.querySelector("header");
  let dragStart=null;
  function dismissChoice(){
    picker.close();
  }
  picker.querySelector("header button").onclick=dismissChoice;
  picker.onclick=e=>{
    if(e.target!==picker)return;
    const r=picker.getBoundingClientRect();
    if(e.clientY<r.top || e.clientX<r.left || e.clientX>r.right)dismissChoice();
  };
  grip.onpointerdown=e=>{
    if(e.button || !e.isPrimary || e.target.closest("button"))return;
    grip.setPointerCapture(e.pointerId);
    dragStart=e.clientY;
  };
  grip.onpointermove=e=>{
    if(dragStart!==null && e.isPrimary)picker.style.translate="0 "+Math.max(0,e.clientY-dragStart)+"px";
  };
  grip.onpointerup=e=>{
    if(dragStart!==null && e.isPrimary && e.clientY-dragStart>60)dismissChoice();
  };
  grip.onlostpointercapture=()=>{dragStart=null;picker.style.translate=""};
  choices.onkeydown=e=>{
    const i=[...choices.children].indexOf(document.activeElement);
    const target={ArrowDown:i+1,ArrowUp:i-1,ArrowLeft:i-1,
      ArrowRight:i+1,Home:0,End:choices.childElementCount-1}[e.key];
    if(typeof target==="number"){e.preventDefault();choices.children[target]?.focus()}
  };
  function choice(id,title,options,value,change){
    const button=document.createElement("button");
    button.id=id;
    button.className="choice-trigger";
    button.setAttribute("aria-haspopup","dialog");
    button.setAttribute("aria-controls","choice-sheet");
    const display=()=>{
      button.textContent=options.find(([key])=>key===value)[1];
      button.setAttribute("aria-label",title+", "+button.textContent);
    };
    display();
    button.onclick=()=>{
      $("#choice-title").textContent=title;
      grip.querySelector("button").setAttribute("aria-label",lang==="sl"?"Zapri":tr("Close"));
      choices.replaceChildren();
      for(const [key,text] of options){
        const item=document.createElement("button");
        item.textContent=text;
        if(id==="language")item.lang=key;
        item.setAttribute("aria-pressed",String(key===value));
        item.autofocus=key===value;
        item.onclick=()=>{
          dismissChoice();
          if(key===value)return;
          value=key;
          display();
          change(key);
          document.getElementById(id)?.focus({preventScroll:true});
        };
        choices.append(item);
      }
      picker.showModal();
      const active=choices.querySelector("[aria-pressed=true]");
      choices.scrollTop=active.offsetTop-(choices.clientHeight-active.offsetHeight)/2;
    };
    return button;
  }
  // The number previews while dragging. Only a completed gesture changes a recipe.
  function ruler(slider,{title,min,max,step,spacing=12,key,format,preview,commit}){
    slider.tabIndex=0;
    slider.setAttribute("role","slider");
    slider.setAttribute("aria-label",title);
    slider.style.setProperty("--tick",spacing+"px");
    let current,drag;
    const clamp=n=>Math.max(Math.min(min,current),Math.min(Math.max(max,current),n));
    function position(n){
      slider.style.setProperty("--shift",-(n/step*spacing)+"px");
    }
    function display(n){
      slider.setAttribute("aria-valuemin",Math.min(min,n));
      slider.setAttribute("aria-valuemax",Math.max(max,n));
      slider.setAttribute("aria-valuenow",n);
      slider.setAttribute("aria-valuetext",format(n));
      position(n);
      preview(n);
    }
    function set(n){
      current=n;
      display(n);
    }
    slider.onpointerdown=e=>{
      if(!e.isPrimary || e.button!==0)return;
      if(document.activeElement?.matches("input"))document.activeElement.blur();
      slider.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,value:current,moved:false};
    };
    slider.onpointermove=e=>{
      if(!drag || drag.id!==e.pointerId)return;
      const dx=e.clientX-drag.x;
      if(!drag.moved && (Math.abs(dx)<8 || Math.abs(dx)<Math.abs(e.clientY-drag.y)))return;
      drag.moved=true;
      const raw=dx/spacing;
      const next=clamp(current+Math.round(raw)*step);
      if(next!==drag.value){
        drag.value=next;
        display(next);
        tick(key,next);
      }
      position(clamp(current+raw*step));
    };
    slider.onpointerup=slider.onpointercancel=slider.onlostpointercapture=e=>{
      if(!drag || drag.id!==e.pointerId)return;
      const value=drag.value;
      drag=null;
      if(e.type==="pointerup" && value!==current){set(value);commit(value)}
      else display(current);
    };
    slider.onkeydown=e=>{
      const target={ArrowRight:current+step,ArrowUp:current+step,ArrowLeft:current-step,
        ArrowDown:current-step,PageUp:current+10*step,PageDown:current-10*step,Home:min,End:max}[e.key];
      if(typeof target!=="number")return;
      e.preventDefault();
      const next=clamp(target);
      if(next!==current){set(next);commit(next);tick(key,next)}
    };
    return set;
  }
  function roomChoice(model,update){
    const title=lang==="sl"?"Sobna temperatura":tr("Room temperature");
    const fahrenheit=prefs.degrees==="F";
    const row=document.createElement("div"),value=document.createElement("b");
    row.className="recipe-room";
    row.id="room-temp";
    row.append(title,value);
    const format=n=>n+(fahrenheit?" °F":" °C");
    const set=ruler(row,{
      title,min:fahrenheit?59:15,max:fahrenheit?86:30,step:1,spacing:16,key:"temperature",format,
      preview:n=>value.textContent=format(n),
      commit:n=>{
        // Keep whole Celsius equivalents exact when switching between units.
        const c=fahrenheit?(n-32)/1.8:n;
        model.room=temp(Math.round(c))===format(n)?Math.round(c):c;
        update();
      }
    });
    set(Math.round(fahrenheit?model.room*1.8+32:model.room));
    return row;
  }
  function portionSetting(bread,override,onEdit) {
    const row=document.createElement("div"), head=document.createElement("label");
    const number=document.createElement("input"), unitText=document.createElement("span");
    const slider=document.createElement("div"), presets=document.createElement("div");
    const title=tr(bread?"Flour per loaf":"Pizza ball weight");
    const choices=bread?[350,400,500]:[250,280,300];
    let current=bread?prefs.loafFlour:(override??prefs.ballWeight);
    row.className="portion-setting";
    number.id=onEdit?"batch-weight":bread?"loaf-flour":"ball-weight";
    number.inputMode="decimal";
    number.setAttribute("aria-label",title+" ("+prefs.mass+")");
    number.enterKeyHint="done";
    number.onfocus=()=>number.select();
    unitText.textContent=prefs.mass;
    head.append(title,number,unitText);
    slider.className="scale";
    presets.className="portion-presets";
    const display=ruler(slider,{
      title,min:bread?250:180,max:bread?750:400,step:5,key:"flour",format:g,commit,
      preview:grams=>{
        number.value=loc(weight(grams));
        for(const [i,button] of Array.from(presets.children).entries())
          button.setAttribute("aria-pressed",String(choices[i]===grams));
      }
    });
    function commit(grams){
      if(!Number.isFinite(grams) || grams<(bread?100:50) || grams>1500)grams=current;
      display(grams);
      if(grams===current)return;
      const prev=current;
      current=grams;
      if(onEdit){onEdit(grams);return}
      if(!bread){
        prefs.ballWeight=grams;
        save("ballWeight");
        if(Dough.snapshot().pizza.ballWeight===prev)Dough.choose("ballWeight",grams);
        return;
      }
      prefs.loafFlour=grams;
      save("loafFlour");
      const model=Dough.model();
      if(!model.pizza && model.pieces<=3 && model.parts[0].g===prev*model.pieces)Dough.pickLoaves(model.pieces,grams);
      else subs.forEach(fn=>fn());
    }
    number.onblur=()=>{
      const value=Number(number.value.trim().replace(",","."));
      commit(Math.round(prefs.mass==="oz"?value*ounce:value));
    };
    number.onkeydown=e=>{
      if(e.key==="Escape")display(current);
      if(e.key==="Enter" || e.key==="Escape")number.blur();
    };
    for(const grams of choices){
      const button=document.createElement("button");
      button.type="button";
      button.textContent=g(grams);
      button.onclick=()=>{commit(grams);tick("flour",grams)};
      presets.append(button);
    }
    display(current);
    row.append(head,slider,presets);
    if(bread){
      const help=document.createElement("small");
      help.textContent=tr("Sets the flour shortcuts for 1, 2 and 3 loaves.");
      row.append(help);
    }
    return row;
  }
  function ovenArt(){
    return $("#oven-art").content.firstElementChild.cloneNode(true);
  }
  function bakeryMark(){
    const button=document.createElement("button"), art=ovenArt();
    button.className="toss";
    button.setAttribute("aria-label","Bake");
    button.append(art);
    button.onclick=()=>{
      if(!art.animate || art.getAnimations?.({subtree:true}).length)return;
      const toss=(part,frames)=>art.querySelector(part).animate(frames,{duration:760});
      toss(".bun",[
        {transform:"none",offset:0},
        {transform:"translateY(3px) scale(1.12,.76)",offset:.15,easing:"ease-out"},
        {transform:"translateY(-31px) rotate(175deg)",offset:.48,easing:"ease-in"},
        {transform:"translateY(2px) rotate(360deg) scale(1.12,.78)",offset:.8,easing:"ease-out"},
        {transform:"translateY(-2px) rotate(360deg) scale(.98,1.06)",offset:.91},
        {transform:"rotate(360deg)"}
      ]);
      toss(".shelf",{transform:["none","scaleX(.55)","none"],opacity:[1,.45,1]});
      toss(".steam",{opacity:[.65,0,0,0,.65],transform:["none","translateY(-9px)","translateY(4px)","none"]});
    };
    return button;
  }
  function drawSettings() {
    const el=$("#settings");
    const language=document.createElement("div");
    language.className="choice";
    language.append(tr("Language"),choice("language",tr("Language"),Object.entries(languages),lang,setLang));
    function group(title,...rows){
      const section=document.createElement("section"), h=document.createElement("h2");
      h.textContent=tr(title);
      section.append(h,...rows);
      return section;
    }
    function toggle(key,label){
      const row=document.createElement("label"),input=document.createElement("input");
      input.type="checkbox";input.checked=prefs[key];input.setAttribute("role","switch");
      input.onchange=()=>{prefs[key]=input.checked;save(key);if(input.checked)tick("flour",100)};
      row.className="choice";
      row.append(tr(label),input);
      return row;
    }
    el.replaceChildren(
      group("Display",language,seg(tr("Theme"),["system","light","dark"].map((v,i)=>[v,tr(["System","Light","Dark"][i])]),prefs.theme,setTheme)),
      group("Baking",seg(tr("Weight"),[["g","g"],["oz","oz"]],prefs.mass,v=>preference("mass",v)),
        seg(tr("Temperature"),[["C","°C"],["F","°F"]],prefs.degrees,v=>preference("degrees",v))),
      group("Portions",portionSetting(true),portionSetting(false)),
      group("Sliders",toggle("sound","Sound"),toggle("haptics","Haptics")));
    const duration=document.createElement("div");
    duration.className="choice";
    const times=[30,60,120,300,0].map(n=>[n,n===0?tr("Until silenced"):n===30?"30 s":n/60+" min"]);
    times.push([-300,tr("30 s every 5 min")]);
    const seconds=window.BakeAndroid?.ringDuration()??prefs.ringSeconds;
    duration.append(tr("Alarm duration"),choice("ring-duration",tr("Alarm duration"),times,
      times.some(([n])=>n===seconds)?seconds:120,n=>{
        prefs.ringSeconds=n;save("ringSeconds");
        window.BakeAndroid?.setRingDuration(n);
      }));
    const alarmsGroup=group("Alarm",duration);
    el.append(alarmsGroup);
    if (window.BakeAndroid) {
      const alarms = document.createElement("button");
      alarms.className = "bake-action";
      alarms.textContent = lang === "sl" ? "Alarmi in preizkus" : tr("Alarms & test");
      alarms.onclick = () => BakePermissions.open();
      alarmsGroup.append(alarms);
      if (window.BakeAndroid.alarmLog) {
        const log=document.createElement("details"), summary=document.createElement("summary");
        log.className="alarm-log";
        summary.textContent=tr("Alarm log");
        const rows=document.createElement("div"), clear=document.createElement("button");
        clear.textContent=tr("Clear log");
        clear.className="bake-action";
        const render=()=>{
          const events=JSON.parse(window.BakeAndroid.alarmLog());
          rows.replaceChildren();
          clear.hidden=!events.length;
          if(!events.length) rows.textContent=tr("No alarms yet");
          for(const e of events.reverse()){
            const row=document.createElement("p"), meta=document.createElement("small");
            const date=new Date(e.time).toLocaleString(lang);
            const end=new Date(e.end).toLocaleTimeString(lang);
            row.textContent=tr(e.event)+" · "+date;
            meta.textContent=[e.id,end,tr("Volume")+" "+e.volume,
              e.dnd>1?tr("Do not disturb"):"",e.error].filter(Boolean).join(" · ");
            row.append(meta);
            rows.append(row);
          }
        };
        log.ontoggle=()=>{if(log.open)render()};
        clear.onclick=()=>{window.BakeAndroid.clearAlarmLog();render()};
        log.append(summary,rows,clear);
        alarmsGroup.append(log);
      }
    }
    const inst = installRow(); if (inst) el.append(inst);
    const privacy = document.createElement("button");
    privacy.id = "show-privacy";
    privacy.className = "bake-action";
    privacy.textContent = tr("Privacy policy") + (["en","sl"].includes(lang) ? "" : " (EN)");
    privacy.onclick = showPrivacy;
    el.append(privacy,bakeryMark());
    el.querySelectorAll("section").forEach((section,i)=>section.style.setProperty("--arrival",i*35+"ms"));
    const ver = document.createElement("p"); ver.className = "ver"; ver.textContent = `${tr("Version")} ${VERSION}`; el.append(ver);
  }
  async function showPrivacy() {
    const dialog = $("#privacy");
    const content = dialog.querySelector("article");
    const close = dialog.querySelector("button");
    const locale = lang === "sl" ? "sl" : "en";
    close.textContent = locale === "sl" ? "Zapri" : "Close";
    close.onclick = () => dialog.close();
    content.lang = locale;
    content.textContent = "…";
    dialog.showModal();
    try {
      const response = await fetch(window.BakeAndroid ? "/privacy/index.html" : "/privacy/");
      if (!response.ok) throw Error("Privacy page unavailable");
      const doc = new DOMParser().parseFromString(await response.text(), "text/html");
      const section = doc.getElementById(locale);
      content.replaceChildren(...Array.from(section.children, node => {
        const part = document.createElement(["H1","H2"].includes(node.tagName) ? node.tagName : "p");
        part.textContent = node.textContent;
        return part;
      }));
      content.scrollTop = 0;
    } catch {
      content.textContent = "https://bake.juringari.com/privacy/";
    }
  }
  function setLang(v) { lang = v; prefs.lang = v; save("lang"); applyTheme(); applyStatic(); drawSettings(); subs.forEach(f => f()); }
  function setTheme(v) { prefs.theme = v; save("theme"); applyTheme(); }
  /* ---- clicks: a short mechanical tick for every step of a wheel, a heavier one on the round numbers ---- */
  let ac = null, last = 0, iosSwitch = null;   // ac: null = not made yet, false = not available
  const MAJOR = { temperature: 5, flour: 100, hydration: 5, pizzaHydration: 5, starterPct: 1, balls: 4, yeastPct: 0.2 };
  let master = null, lastBody = 0;
  // Real speakers (desktop, laptop) play the low body of the click as a thud. A phone speaker cannot, and there the body is what makes the click feel deep, so only a touch screen gets it.
  const deep = () => matchMedia("(pointer: coarse)").matches;
  // Creating an audio context can block the page for a few hundred milliseconds on a phone. Do it once the page is idle, never in the middle of a tap.
  function ensure() {
    if (ac === null) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = 0.6; master.connect(ac.destination);
      } catch { ac = false; }
    }
    return ac;
  }
  function audio() { const a = ensure(); if (a && a.state === "suspended") a.resume(); return a; }
  function click(major) {
    const a = ensure();
    if (!a) return;
    if (a.state !== "running") { a.resume(); return; }   // still asleep: ask again on every step, the first one that is allowed wakes it
    const t = a.currentTime + 0.005, jitter = 1 + (Math.random() - 0.5) * 0.08;
    const len = Math.floor(a.sampleRate * 0.03), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) * Math.min(1, i / 24);   // a decaying noise burst is the "tick"; the first samples fade in so it starts without a pop
    const src = a.createBufferSource(); src.buffer = buf;
    const bp = a.createBiquadFilter(); bp.type = "bandpass"; const warm = deep();
    bp.frequency.value = (warm ? (major ? 1500 : 2200) : (major ? 2000 : 2800)) * jitter; bp.Q.value = warm ? 1.1 : 1.4;
    const hp = a.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = warm ? 90 : 700;   // nothing below 700 Hz on a desktop: no thud, only the tick
    const g = a.createGain(); g.gain.setValueAtTime(major ? 0.42 : 0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + (major ? 0.05 : 0.03));
    src.connect(hp).connect(bp).connect(g).connect(master); src.start(t);
    // a small low body under the click, but never stacked: at most one every 60 ms, and only a little
    if (warm && (major || t - lastBody > 0.06)) {
      lastBody = t;
      const o = a.createOscillator(), og = a.createGain();
      // a triangle wave: phone speakers cannot play the low note itself, but its upper harmonics make the click sound deep, in a browser and in a WebView alike
      o.type = "triangle"; o.frequency.setValueAtTime((major ? 190 : 250) * jitter, t); o.frequency.exponentialRampToValueAtTime(95, t + 0.05);
      og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(major ? 0.22 : 0.12, t + 0.003); og.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      o.connect(og).connect(master); o.start(t); o.stop(t + 0.07);
    }
  }
  // the sound of a finished timer: a short run of beeps (and a long vibration), clearly not a tick
  const beeps=new Set();
  function hush(){
    for(const beep of beeps)beep.stop();
    beeps.clear();
    try {navigator.vibrate?.(0)}catch{}
  }
  function ring() {
    if (navigator.vibrate) { try { navigator.vibrate([300, 150, 300, 150, 300]); } catch {} }
    const a = ensure(); if (!a || a.state!=="running") return;
    const t0 = a.currentTime + 0.05;
    for (let i = 0; i < 6; i++) { const o = a.createOscillator(), g = a.createGain(), t = t0 + i * 0.32; o.type = "sine"; o.frequency.value = i % 2 ? 1175 : 880; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28); o.connect(g).connect(master); beeps.add(o);o.onended=()=>beeps.delete(o);o.start(t); o.stop(t + 0.3); }
  }
  // On a fresh page Chromium grants touch activation at pointerup. Confirm the
  // final position once, without replaying the ticks from the entire drag.
  let pendingPulse = 0;
  addEventListener("pointercancel", () => { pendingPulse = 0; }, true);
  addEventListener("pointerup", () => {
    const pulse = pendingPulse;
    pendingPulse = 0;
    if (pulse && prefs.haptics) {
      try { navigator.vibrate(pulse); } catch {}
    }
  }, true);
  function buzz(major) {
    if (window.BakeAndroid?.sliderTick) {
      try { window.BakeAndroid.sliderTick(major); return; } catch {}
    }
    if (navigator.vibrate) {
      const pulse = major ? 22 : 14;
      if (navigator.userActivation?.hasBeenActive === false) pendingPulse = pulse;
      else {
        pendingPulse = 0;
        try { navigator.vibrate(pulse); } catch {}
      }
      return;
    }
    // iOS Safari has no vibrate(); toggling a switch input gives a light haptic tap there (17.4 and later)
    if (!iosSwitch) { const l = document.createElement("label"); l.setAttribute("aria-hidden", "true"); l.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none"; const i = document.createElement("input"); i.type = "checkbox"; i.setAttribute("switch", ""); i.tabIndex = -1; l.append(i); document.body.append(l); iosSwitch = l; }
    iosSwitch.click();
  }
  function tick(key, val) {
    // Give each pulse time to settle. Sound and touch share the same gate.
    const now = performance.now();
    if (now - last < 28) return;
    last = now;
    const m = MAJOR[key], major = !!m && Math.abs(val / m - Math.round(val / m)) < 1e-6;
    if (prefs.sound) click(major);
    if (prefs.haptics) buzz(major);
  }
  window.__tick = tick;
  // a browser only lets audio start after a gesture it counts as "activation": a mouse press, but on a touch screen only the lifting of the finger. So ask on every one of them.
  ["pointerdown", "pointerup", "touchend", "click", "keydown"].forEach(ev => addEventListener(ev, () => { if (prefs.sound || !window.BakeAndroid) { const a = ensure(); if (a && a.state !== "running") a.resume(); } }, { capture: true, passive: true }));
  setTimeout(() => { if (prefs.sound) ensure(); }, 150);   // made a moment after load, so the first touch only has to wake it

  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { if (m.media) m.dataset.media = m.media; });
  if (!window.BakeAndroid && "serviceWorker" in navigator && /^https?:$/.test(location.protocol) && location.pathname === "/" && !embedded) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  function editBallWeight(){
    const dialog=$("#ball-editor");
    let grams=Dough.snapshot().pizza.ballWeight;
    const fields=portionSetting(false,grams,v=>grams=v);
    fields.querySelector(".scale").setAttribute("autofocus","");
    const apply=document.createElement("button"),cancel=document.createElement("button");
    cancel.textContent=tr("Cancel");
    cancel.onclick=()=>dialog.close();
    apply.textContent=tr("Apply");
    apply.onclick=()=>{
      fields.querySelector("input").blur();
      Dough.choose("ballWeight",grams);
      dialog.close();
    };
    const reset=document.createElement("button");
    reset.textContent=tr("Default")+" · "+g(prefs.ballWeight);
    reset.onclick=()=>{
      Dough.choose("ballWeight",prefs.ballWeight);
      dialog.close();
    };
    const actions=document.createElement("footer");
    actions.append(cancel,apply);
    dialog.replaceChildren(fields,reset,actions);
    dialog.setAttribute("aria-label",tr("Pizza ball weight"));
    dialog.showModal();
  }
  applyTheme(); applyStatic(); drawSettings();
  return { VERSION, editBallWeight, get loafFlour(){return prefs.loafFlour}, weight, temp, roomChoice, get legacyRoom(){return prefs.room}, get mass(){return prefs.mass},
    grams:v=>prefs.mass==="oz"?Math.round(v*ounce):v, ring, hush, get ringSeconds(){return prefs.ringSeconds??120}, hint: { done: () => !!prefs.hinted, mark: () => { prefs.hinted = true; save("hinted"); } }, tick, tr, loc, g, n, unit, parse, summary, onChange: f => subs.push(f), get lang() { return lang; } };
})();

function stepIcon(name) {
  const ns="http://www.w3.org/2000/svg";
  const icon=document.createElementNS(ns,"svg"),use=document.createElementNS(ns,"use");
  icon.setAttribute("class","guide-icon");
  icon.setAttribute("aria-hidden","true");
  use.setAttribute("href","#"+name);
  icon.append(use);
  return icon;
}
// Q10 is a rough scheduling aid for room-temperature fermentation only.
// Keep the recipe and every already scheduled alarm independent of the estimate.
const DEFAULT_ROOM_C=22;
function riseMinutes(base,room) {
  return room==null?base:5*Math.round(base*Math.pow(2,(DEFAULT_ROOM_C-room)/10)/5);
}
function smallYeast(part){
  if(part.id!=="yeast" || part.g<=0 || part.g>=1)return "";
  return BK.loc(part.g.toFixed(part.g<0.1?3:2))+" g";
}
function partWeight(part){
  return (BK.mass==="g" && smallYeast(part)) || BK.g(part.g);
}
function planSteps(model) {
  const sl=BK.lang==="sl",pizza=model.mode==="pizza";
  const meta={
    Autolyse:["Avtoliza","Autolyse","Avtoliza","Autolyse","step:Autolyse","30 min"],
    Mix:["Zamesi","Mix",model.mode==="sourdough"?"Dodaj droži in sol":"Zamesi testo",model.mode==="sourdough"?"Add starter and salt":"Mix the dough",null,""],
    Rest:["Počitek","Rest","Počitek testa","Rest the dough","step:Rest"],
    Basket:["Košarica","Proof","Vzhajanje v košarici","Proof in the basket","step:Proof","60 min"],
    Divide:["Razdeli","Divide",pizza?"Oblikuj hlebčke":"Razdeli testo",pizza?"Shape the balls":"Divide the dough",null,model.pieces+" × "+BK.g(Dough.portion(model))],
    Double:["Vzhajaj","Proof","Končno vzhajanje","Final proof","step:Proof","60 min"],
    Chill:["Hladi","Chill","Hladno vzhajanje","Cold proof","step:Chill"],
    Bake:["Peci","Bake","Peka","Bake","step:Bake",pizza?"10 min":"45 min"]
  };
  const steps=model.mode==="sourdough"?[{label:"Autolyse"},...model.timeline]:model.timeline;
  return steps.map(step=>{
    const m=meta[step.label];
    const roomRise=step.label==="Basket" || step.label==="Double" ||
      (step.label==="Rest" && !model.timeline.slice(0,model.timeline.indexOf(step)).some(s=>s.fridge));
    const base=step.label==="Rest"?step.hours*60:60;
    const estimate=roomRise?riseMinutes(base,model.room):null;
    let caption=m[5]??step.text;
    if(roomRise && model.room!=null && estimate!==base){
      const h=Math.floor(estimate/60),r=estimate%60;
      caption=h?(r?h+":"+String(r).padStart(2,"0")+" h":h+" h"):r+" min";
    }
    return {...step,roomRise,estimate,short:sl?m[0]:BK.tr(m[1]),title:sl?m[2]:BK.tr(m[3]),timer:m[4],caption};
  });
}
(() => {
  const $ = s => document.querySelector(s);
  const H = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const k in attrs) { if (k === "text") e.textContent = attrs[k]; else if (k.startsWith("on")) e.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k] === true ? "" : attrs[k]); } kids.forEach(c => e.append(c)); return e; };
  const PX = { flour: 7, hydration: 22, pizzaHydration: 22, starterPct: 26, balls: 30, yeastPct: 14 };
  // each wheel has its own scale: pixels per step, a small tick every n steps, a tall tick every m steps
  const RL = { flour: [2, 10], hydration: [1, 5], pizzaHydration: [1, 5], starterPct: [1, 2], balls: [1, 4], yeastPct: [1, 10] };
  const frac = {};
  function rulerStyle(ruler, key) {
    const px = PX[key] || 10, [mi, ma] = RL[key] || [1, 5];
    ruler.style.backgroundImage = "linear-gradient(90deg, var(--ink) 0 1px, transparent 1px), linear-gradient(90deg, var(--ink) 0 2px, transparent 2px)";
    ruler.style.backgroundSize = `${px * mi}px 55%, ${px * ma}px 100%`; ruler.style.backgroundRepeat = "repeat-x";
  }
  // The percentage in background-position is relative to the free space,
  // so add half the tile width to anchor both tick patterns at the centre.
  function rulerPosition(key,x){
    const px=PX[key]||10;
    return RL[key].map(period=>"calc(50% + "+(x+period*px/2)+"px) 100%").join(", ");
  }
  function rulerPos(row, f) {
    const ruler=row.querySelector(".ruler");
    const x=-(f.value/f.drag+(frac[f.key]||0))*PX[f.key];
    if(ruler._x===x)return;
    const far=ruler._x!=null && Math.abs(x-ruler._x)>300;
    ruler._x=x;
    if(far)ruler.style.transition="none";
    ruler.style.backgroundPosition=rulerPosition(f.key,x);
    if(far)requestAnimationFrame(()=>{ruler.style.transition=""});
  }
  let m = null, structKey = "";
  Dough.a11y();

  // Bread and Pizza are the two top tabs. Sourdough or yeast is a choice inside each, so bread has it too, just like pizza.
  function groupsOf(model) {
    if (model.mode === "pizza") return model.choices.map(c => ({ ...c, options: c.key === "yeastType" ? [...c.options].sort((a, b) => (b[0] === "sourdough") - (a[0] === "sourdough")) : c.options, apply: v => Dough.choose(c.key, v) }));
    return [{ label: "Leavening", options: [["sourdough", "Sourdough"], ["instant", "Yeast"]], value: model.mode, apply: v => switchBread(v) }];
  }
  function switchBread(to) {
    const snap=Dough.snapshot();
    if(snap.mode===to)return;
    const {flour,hydration,loaves}=snap[snap.mode];
    snap[to]={...snap[to],flour,hydration,loaves};
    Dough.restore({...snap,mode:to});
  }
  function goTop(v) {
    if((v==="pizza")!==(Dough.model().mode==="pizza"))Dough.choose("mode",v);
  }
  function build(model) {
    const isPizza = model.mode === "pizza";
    $("#tabs").replaceChildren(...[["bread", "Bread"], ["pizza", "Pizza"]].map(([v, l]) => H("button", { type: "button", role: "tab", text: BK.tr(l), "aria-selected": String((v === "pizza") === isPizza), onclick: () => goTop(v) })));
    const inputs = $("#inputs"); inputs.replaceChildren(); inputs.classList.toggle("ounces",BK.mass==="oz");
    model.fields.forEach(f => {
      const num = H("button", { type: "button", class: "num", role: "spinbutton", "aria-label": BK.tr(f.label), "aria-valuenow": f.value, "aria-valuemin": f.min, "aria-valuemax": f.max, "data-key": f.key });
      const val = H("span", { class: "val" }), unit = H("small", { text: f.unit==="g"?BK.mass:f.unit });
      num.append(val, unit);
      const ruler = H("div", { class: "ruler", "aria-hidden": "true" });
      rulerStyle(ruler, f.key);
      const pre = H("div", { class: "pre" }, ...f.presets.map(p => H("button", { type: "button", "data-p": p, text: f.key==="flour"?BK.g(p*BK.loafFlour):p+BK.unit(f.unit), onclick: () => {
        if(f.key==="flour"){
          Dough.pickLoaves(p,BK.loafFlour);
          const hint=$("#inputs [data-key=flour] .lab");
          hint.textContent=BK.tr("Flour")+" · "+p+" × "+BK.g(BK.loafFlour);
          clearTimeout(hint.timeout);
          hint.timeout=setTimeout(()=>hint.textContent=BK.tr("Total flour"),1800);
        }
        else Dough.set(f.key,p);
        BK.tick(f.key,p);
      } })));
      const row = H("div", { class: "in", "data-key": f.key }, H("div", {}, H("div", { class: "lab", text: BK.tr(f.key==="flour"?"Total flour":f.label) }), pre), num, ruler);
      if(f.key==="balls"){
        const weight=H("button",{type:"button",class:"batch-weight",onclick:BK.editBallWeight,"aria-haspopup":"dialog"});
        weight.addEventListener("pointerdown",e=>e.stopPropagation());
        row.querySelector(".lab").append(weight);
      }
      inputs.append(row);
      Dough.drag(row, {
        key: f.key, pxPerStep: () => PX[f.key] || 10,
        onTap: target => { if (num.contains(target) && !target.matches("input")) edit(num, f); },
        onStart: () => row.classList.add("live"),
        onDragStart: () => {
          // Commit the active draft before the drag reads its starting value.
          const active = document.activeElement;
          if (active && active.matches(".num input")) active.blur();
        },
        onMove: r => {
          const cur = valueOf(f.key);
          frac[f.key] = cur <= f.min || cur >= f.max ? 0 : r;
          rulerPos(row, { key: f.key, drag: f.drag, value: cur });
        },
        onEnd: () => {
          row.classList.remove("live");
          frac[f.key] = 0;
          rulerPos(row, { key: f.key, drag: f.drag, value: valueOf(f.key) });
        }
      });
      num.addEventListener("keydown", e => {
        if (e.target !== num) return;
        const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
        if (dir) { e.preventDefault(); Dough.step(f.key, dir); }
        if (e.key === "Enter") { e.preventDefault(); edit(num, f); }
      });
    });
    const groups = groupsOf(model);
    const ch = $("#choices"); ch.hidden = !groups.length; ch.replaceChildren();
    groups.forEach(g => ch.append(H("div", { class: "grp", role: "group", "aria-label": BK.tr(g.label) },
      ...g.options.map(([v, l]) => H("button", { type: "button", text: v==="nextDay"?(BK.lang==="sl"?"Jutri":BK.tr("Tomorrow")):v==="sameDay"?(BK.lang==="sl"?"Danes":BK.tr("Today")):BK.tr(l==="Instant yeast"?"Yeast":l), "data-v": v, "aria-pressed": String(g.value === v), onclick: () => g.apply(v) })))));
  }

  function edit(num, f) {
    const val = num.querySelector(".val"); if (num.querySelector("input")) return;
    const input = H("input", { type: "text", inputmode: "decimal", "aria-label": BK.tr(f.label), value: f.unit==="g"?BK.loc(BK.weight(valueOf(f.key))):BK.n(valueOf(f.key), f.dec) });
    input.style.width = "4.2ch";
    val.replaceChildren(input); input.focus(); input.select();
    const done = () => {
      const v = f.unit==="g"?BK.grams(Number(input.value.trim().replace(",","."))||NaN):BK.parse(input.value);
      input.remove();
      if (Number.isFinite(v)) Dough.set(f.key, v); else paint(m);
    };
    input.addEventListener("blur", done);
    input.addEventListener("keydown", e => { if (e.key === "Enter") input.blur(); if (e.key === "Escape") { input.value = ""; input.blur(); } });
    input.addEventListener("dragstart", e => e.preventDefault());
  }
  const valueOf = key => m.fields.find(f => f.key === key).value;

  function flourLabel(n) {
    if(BK.lang==="sl")return ["","Moka za 1 hlebec","Moka za 2 hlebca","Moka za 3 hlebce"][n];
    return BK.tr(n===1?"Flour for 1 loaf":"Flour for {0} loaves",n);
  }
  function paint(model) {
    m = model;
    model.fields.forEach(f => {
      const row = $(`.in[data-key="${f.key}"]`); if (!row) return;
      const val = row.querySelector(".val");
      if (!val.querySelector("input")) val.textContent = f.unit==="g"?BK.loc(BK.weight(f.value)):BK.n(f.value, f.dec);
      const num=row.querySelector(".num");
      num.setAttribute("aria-valuenow", f.unit==="g"?BK.weight(f.value):f.value);
      if(f.unit==="g"){
        num.setAttribute("aria-valuetext",BK.g(f.value));
        num.setAttribute("aria-valuemin",BK.weight(f.min));
        num.setAttribute("aria-valuemax",BK.weight(f.max));
      }
      rulerPos(row, f);
      if(f.key==="balls"){
        const b=row.querySelector(".batch-weight"),value=BK.g(model.pizza.ballWeight);
        if(b.textContent!==value)b.textContent=value;
        b.setAttribute("aria-label",BK.tr("Pizza ball weight")+" · "+value);
      }
      const bread=f.key==="flour";

      row.querySelectorAll(".pre button").forEach(b=>{
        const count=Number(b.dataset.p);
        const amount=bread?count*BK.loafFlour:count;
        if(bread){
          const label=BK.g(amount);
          if(b.textContent!==label)b.textContent=label;
          b.setAttribute("aria-label",flourLabel(count)+" · "+label);
        }
        b.setAttribute("aria-pressed",String(amount===f.value));
      });
    });
    groupsOf(model).forEach(g => document.querySelectorAll(`#choices [role=group][aria-label="${BK.tr(g.label)}"] button`).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === g.value))));

    // proportion bar
    const bar = $("#bar");
    if (bar.children.length !== model.parts.length || [...bar.children].some((s, i) => s.dataset.id !== model.parts[i].id)) {
      bar.replaceChildren(...model.parts.map(p => H("span", { "data-id": p.id, text: BK.tr(p.label) })));
    }
    model.parts.forEach((p, i) => { const s = bar.children[i]; s.style.flexGrow = p.g; s.style.flexBasis = "0"; s.textContent = p.g / model.total > 0.07 ? BK.tr(p.label) : ""; });

    // outputs
    const out = $("#out");
    // Water, starter or yeast, and salt are what you pour and scoop, so they are highlighted; water and the leavening lead. Total comes last.
    const shown = model.parts.filter(p => model.mode === "pizza" || p.id !== "flour");
    const big = p => p.id === "water" || p.id === "starter" || p.id === "yeast" || (model.mode === "pizza" && p.id === "flour");   // pizza also leads with its flour
    const hero = shown.filter(big).sort((a, b) => (a.id === "flour") - (b.id === "flour")), rest = shown.filter(p => !hero.includes(p));
    const layout=[model.mode,BK.lang,...shown.map(p=>p.id)].join("/");
    if(out.dataset.layout!==layout){
      out.dataset.layout=layout;
      out.replaceChildren();
      out.dataset.hero = String(hero.length);
      out.dataset.small = String((rest.length + 1) % 3 === 0 ? 3 : 2);
      hero.forEach(p => out.append(H("div", { class: "cell hero", "data-id": p.id }, H("small", { text: BK.tr(p.label) }), H("b", { text: BK.g(p.g) }))));
      rest.forEach(p => out.append(H("div", { class: p.id === "salt" ? "cell hero sm" : "cell", "data-id": p.id }, H("small", { text: BK.tr(p.label === "Yeast" ? "Instant yeast" : p.label) }), H("b", { text: BK.g(p.g) }))));
      if(!model.pizza){
        const counter=H("div",{class:"loaf-count",role:"group","aria-label":BK.tr("Loaves")});
        const adjust=delta=>{
          const button=H("button",{type:"button",text:delta<0?"−":"+",
            "aria-label":BK.tr(delta<0?"One fewer loaf":"One more loaf"),
            onclick:()=>{
              const count=m.pieces+delta;
              const keyboard=button.matches(":focus-visible");
              Dough.pickLoaves(count);
              BK.tick("balls",count);
              if(keyboard){
                const controls=out.querySelectorAll(".loaf-count button");
                const next=controls[delta<0?0:1];
                (next.disabled?out.querySelector(".loaf-count button:enabled"):next).focus({preventScroll:true});
              }
            }});
          return button;
        };
        counter.append(adjust(-1),H("span",{text:model.pieces}),adjust(1));
        out.append(H("div",{class:"cell total"},H("div",{class:"loaf-mass"},
          H("small",{text:BK.tr("Per loaf")}),H("b",{text:BK.g(Dough.portion(model))})),
          H("div",{class:"split-control"},H("small",{text:BK.tr("Split into")}),counter)));
      }
    }
    function updateText(node,value){
      if(node.textContent!==value)node.textContent=value;
    }
    for(const part of shown)updateText(out.querySelector('[data-id="'+part.id+'"] b'),partWeight(part));
    const yeast=shown.find(p=>p.id==="yeast");
    if(yeast){
      const metric=smallYeast(yeast);
      const label=BK.tr(yeast.label)+(metric && BK.mass==="oz"?" · "+metric:"");
      const cell=out.querySelector('[data-id="yeast"]');
      cell.classList.toggle("fine",!!metric && BK.mass==="oz");
      updateText(cell.querySelector("small"),label);
    }
    if(!model.pizza){
      const counter=out.querySelector(".loaf-count");
      updateText(counter.querySelector("span"),String(model.pieces));
      counter.firstChild.disabled=model.pieces===1;
      counter.lastChild.disabled=!Dough.validLoaves(model.pieces+1);
      updateText(out.querySelector(".loaf-mass b"),BK.g(Dough.portion(model)));
    }
    updateText($(".batch-total"),BK.g(model.total));
    // A drag can deliver several samples before a frame. Fit the last values once.
    if(!fitFrame)fitFrame=requestAnimationFrame(fitAmounts);
  }
  let fitFrame=0;
  function fitAmounts(){
    fitFrame=0;
    const out=$("#out"),portion=out.querySelector(".loaf-mass b");
    const bigs=[...out.querySelectorAll(".cell.hero:not(.sm) b")];
    const max=innerHeight<=690?(innerHeight<=610?21:25):m.pizza?36:52;
    if(portion)portion.style.removeProperty("font-size");
    for(const b of bigs)b.style.setProperty("font-size",max+"px","important");
    const ratio=b=>b.clientWidth/Math.max(1,b.scrollWidth);
    const scale=Math.min(...bigs.map(ratio));
    const perLoaf=portion && ratio(portion);
    const base=perLoaf && perLoaf<1?parseFloat(getComputedStyle(portion).fontSize):0;
    if(base)portion.style.setProperty("font-size",Math.max(12,Math.floor(base*perLoaf))+"px","important");
    if(scale && scale<1)for(const b of bigs)b.style.setProperty("font-size",Math.max(16,Math.floor(max*scale))+"px","important");
  }

  // First visit only: a quiet hint that the cards are wheels. The ruler of the first wheel drifts a little each way and a small caption fades in; the first touch ends it.
  function hintOnce() {
    if (BK.hint.done()) return;
    BK.hint.mark();
    const row = document.querySelector(".in:not([data-key=balls])"); if (!row) return;
    const tip = H("span", { class: "hint", text: BK.tr("Drag to adjust") });
    row.querySelector(".lab").append(tip);
    requestAnimationFrame(() => tip.classList.add("on"));
    const ruler = row.querySelector(".ruler"); let anim = null;
    if (ruler && ruler.animate && ruler._x != null && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const at = d => rulerPosition(row.dataset.key,ruler._x+d);
      anim = ruler.animate([{ backgroundPosition: at(0) }, { backgroundPosition: at(-26) }, { backgroundPosition: at(26) }, { backgroundPosition: at(0) }], { duration: 2200, delay: 500, easing: "ease-in-out" });
    }
    let timer = 0;
    const stop = () => { clearTimeout(timer); document.removeEventListener("pointerdown", stop, true); if (anim) anim.cancel(); tip.classList.remove("on"); setTimeout(() => tip.remove(), 500); };
    document.addEventListener("pointerdown", stop, true);
    timer = setTimeout(stop, 6500);
  }
  new ResizeObserver(()=>{if(m)paint(m)}).observe($("#tabs"));
  let hintTimer = 0;
  Dough.subscribe(model => {
    // only a change in which wheels exist rebuilds them; picking Same day or Kvas just updates the values, so the other wheels stay still
    const key = model.mode + "|" + model.fields.map(f => f.key).join();
    const fresh = key !== structKey, switching=fresh && !!structKey;
    if (fresh) { structKey = key; $("#inputs").classList.add("fresh"); build(model); }
    paint(model);
    if (!hintTimer) hintTimer = setTimeout(hintOnce, 1000);
    if(switching && !$("#dough").inert){
      $("#inputs").getAnimations().forEach(anim=>anim.cancel());
      $("#inputs").animate([{opacity:.5,transform:"translateY(5px)"},{opacity:1,transform:"none"}],{duration:160,easing:"ease-out"});
    }
    if (fresh) requestAnimationFrame(() => requestAnimationFrame(() => $("#inputs").classList.remove("fresh")));
  });
  BK.onChange(() => { if (m) { build(m); paint(m); } });
})();

// The calculator stays mounted so returning to a page preserves edits and scroll.
const BakePages = (() => {
  const tabs=[...document.querySelectorAll("#rail button")];
  const pages=tabs.map(t=>document.getElementById(t.getAttribute("aria-controls")));
  let current=pages.findIndex(p=>!p.inert);
  // Let a gesture settle even if the user taps another tab midway through it.
  function animateIcon(tab) {
    const svg=tab.querySelector("svg");
    if(!svg.animate || svg.getAnimations?.({subtree:true}).length)return;
    const move=(part,frames,duration,delay=0)=>svg.querySelector(part).animate(
      frames.map(([offset,transform,opacity=1])=>({offset,transform,opacity,easing:"ease-in-out"})),
      {duration,delay}
    );
    switch(tab.getAttribute("aria-controls")){
      case "dough":
        move(".loaf",[[0,"scale(1)"],[.21,"scale(1.09,.83)"],[.58,"scale(.95,1.16)"],
          [.83,"scale(1.02,.97)"],[1,"scale(1)"]],490);
        move(".scores",[[0,"translateY(0)"],[.4,"translateY(1px)",.45],[1,"translateY(0)"]],340);
        break;
      case "drawer":
        svg.querySelector(".leaf").animate({
          transform:["scaleX(1)","scaleX(-1)"],
          opacity:[0,1,1,1,0]
        },{duration:480,easing:"ease-in-out"});
        break;
      case "timer-page":
        move(".crown",[[0,"translateY(0)"],[.44,"translateY(2px)"],[1,"translateY(0)"]],210);
        move(".hand",[[0,"rotate(0deg)"],[.78,"rotate(378deg)"],[1,"rotate(360deg)"]],465,75);
        break;
      case "preferences":
        move("path",[[0,"rotate(0deg)"],[.66,"rotate(99deg)"],[.86,"rotate(88deg)"],
          [1,"rotate(90deg)"]],510);
        move("circle",[[0,"scale(1)"],[.42,"scale(.68)"],[1,"scale(1)"]],370);
    }
  }
  function go(id) {
    const index=pages.findIndex(p=>p.id===id);
    if(index<0 || index===current)return;
    const previous=pages[current],next=pages[index];
    const controls=document.querySelector(".dough-sr");
    if(controls)controls.inert=id!=="dough";
    // CSS reverses an interrupted transition from its current position.
    previous.inert=true;
    tabs[current].removeAttribute("aria-current");
    next.inert=false;
    tabs[index].setAttribute("aria-current","page");
    current=index;
    pages.forEach((page,i)=>page.style.setProperty("--offset",i<index?"-14px":"14px"));
    identity();
    next.dispatchEvent(new Event("page-open"));
  }
  function labels() {
    const sl=BK.lang==="sl";
    const text=sl?["Testo","Recepti","Peka","Nastavitve"]:["Dough","Recipes","Baking","Settings"].map(k=>BK.tr(k));
    tabs.forEach((t,i)=>{
      t.querySelector("b").textContent=text[i];
      pages[i].setAttribute("aria-label",text[i]);
    });
    document.querySelector("#rail").setAttribute("aria-label",sl?"Glavni meni":BK.tr("Main navigation"));
  }
  tabs.forEach(t=>t.onclick=()=>{
    animateIcon(t);
    go(t.getAttribute("aria-controls"));
  });
  const type=s=>s.mode==="pizza"?BK.tr("Pizza"):BK.tr(s.mode==="instant"?"Instant yeast bread":"Sourdough bread");
  function describe(s,includeDay=true) {
    const sl=BK.lang==="sl", x=s[s.mode], pizza=s.mode==="pizza";
    const yeast=pizza?x.yeastType==="instant":s.mode==="instant";
    const model=Dough.recipeModel(s);
    const amount=model.pieces+" × "+BK.g(Dough.portion(model));
    const hydration=BK.loc(x.hydration)+(sl?" % vode":BK.tr("% hydration"));
    const pct=pizza?(yeast?x.instantYeastPct[x.proof]:Dough.PIZZA_STARTER_PCT[x.proof]):x.starterPct;
    const leaven=pct==null?BK.tr("Instant yeast"):BK.loc(pct)+(sl?(yeast?" % kvasa":" % droži"):(yeast?BK.tr("% yeast"):BK.tr("% starter")));
    return [amount,hydration,leaven,...(pizza && includeDay?[BK.tr(x.proof==="sameDay"?"Same day":"Next day")]:[])].join(" · ");
  }
  function snapshot() {
    const s=Dough.snapshot();
    return {mode:s.mode,[s.mode]:s[s.mode]};
  }
  const link=document.querySelector("#recipe-link");
  function identity() {
    const page=pages.findIndex(p=>!p.inert);
    link.disabled=page>=2;
    if(link.disabled){
      link.className="saved";
      link.querySelector("b").textContent=tabs[page].querySelector("b").textContent;
      link.querySelector("small").textContent="";
      link.removeAttribute("aria-label");link.title="";return;
    }
    const snap=Dough.snapshot(), name=(Dough.recipes.imported()||Dough.recipes.matchingRecipes()[0])?.name;
    const label=name||(snap.mode==="pizza" ? type(snap)+" · "+BK.tr(snap.pizza.proof==="sameDay"?"Same day":"Next day") : type(snap));
    link.classList.toggle("saved",!!name);
    link.classList.toggle("long",label.length>18);
    link.classList.toggle("longer",label.length>31);
    link.querySelector("b").textContent=label;
    link.querySelector("small").textContent=name?"":describe(snap,false);
    const action=name?BK.tr("Saved recipes"):BK.tr("Name this recipe");
    link.setAttribute("aria-label",label+" · "+action);
    link.title=action;
  }
  link.onclick=()=>{
    go("drawer");
    document.querySelector("#drawer").scrollTop=0;
    if (!Dough.recipes.matchingNames().length) document.querySelector("#dname").focus();
  };
  Dough.subscribe(identity);
  Dough.recipes.subscribe(identity);
  labels();BK.onChange(()=>{labels();identity()});
  function stamp(at){
    const date=new Date(at);
    if(!at||isNaN(date))return "";
    return date.toLocaleString(BK.lang,{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
  }
  function savedRecipe(){
    return Dough.recipes.imported()||Dough.recipes.matchingRecipes()[0];
  }
  return {go,type,describe,snapshot,stamp,savedRecipe};
})();

// A vertical gesture belongs to the page, including when it starts on a button.
// Touch browsers can suppress the first synthesized click after a swipe.
// Only accept a fresh, stationary tap that starts and ends on the same button.
function bindStationaryTap(button){
  let start;
  button.addEventListener("touchstart",e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true});
  button.addEventListener("touchmove",e=>{
    const point=e.touches[0];
    if(start && (e.touches.length!==1 || Math.hypot(point.clientX-start.clientX,point.clientY-start.clientY)>=10))start=null;
  },{passive:true});
  button.addEventListener("touchcancel",()=>{start=null});
  button.addEventListener("touchend",e=>{
    const from=start,to=e.changedTouches[0];
    start=null;
    if(!from || !to || from.identifier!==to.identifier || !e.cancelable)return;
    e.preventDefault();
    if(Math.hypot(to.clientX-from.clientX,to.clientY-from.clientY)<10 &&
       button.contains(document.elementFromPoint(to.clientX,to.clientY)))button.click();
  },{passive:false});
}
document.querySelectorAll("#remove-item button").forEach(bindStationaryTap);
function removable(row,name,guided,remove) {
  const title=BK.tr(guided?"Discard guided bake":"Delete recipe?");
  row.classList.add("removable");
  row.setAttribute("aria-keyshortcuts","Delete");
  row.title=BK.tr("Swipe to remove");
  row.setAttribute("aria-description",row.title);
  let drag,blocked=false;
  function reset(){
    drag=null;
    row.classList.remove("swiping");
    row.style.removeProperty("translate");
  }
  function ask(){
    reset();
    const dialog=document.querySelector("#remove-item");
    if(dialog.open)return;
    dialog.querySelector("h2").textContent=title;
    dialog.querySelector("b").textContent=name;
    const note=dialog.querySelector("p");
    note.hidden=!guided;
    note.textContent=BK.tr("Discard progress? Timers will keep running.");
    const [cancel,confirm]=dialog.querySelectorAll("button");
    cancel.textContent=BK.tr("Cancel");
    confirm.textContent=BK.tr(guided?"Discard progress":"Delete");
    cancel.onclick=()=>dialog.close();
    confirm.onclick=()=>{dialog.close();remove()};
    dialog.showModal();
  }
  row.addEventListener("pointerdown",e=>{
    if(!e.isPrimary || e.button!==0)return;
    blocked=false;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0};
  });
  row.addEventListener("pointermove",e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(!blocked){
      if(Math.max(Math.abs(x),Math.abs(y))<10)return;
      if(Math.abs(x)<1.4*Math.abs(y)){reset();return}
      blocked=true;
      row.setPointerCapture(e.pointerId);
      row.classList.add("swiping");
    }
    drag.dx=x;
    row.style.translate=Math.max(-120,Math.min(x,120))+"px";
  });
  row.addEventListener("pointerup",e=>{
    if(drag?.id!==e.pointerId)return;
    if(Math.abs(drag.dx)>=Math.min(84,row.clientWidth*.22)){reset();setTimeout(()=>{if(row.isConnected)ask()},0)}
    else reset();
  });
  row.addEventListener("pointercancel",reset);
  row.addEventListener("lostpointercapture",e=>{if(e.target===row)reset()});
  row.addEventListener("click",e=>{
    if(blocked && e.detail){e.preventDefault();e.stopImmediatePropagation()}
  },true);
  row.addEventListener("contextmenu",e=>{e.preventDefault();blocked=true;ask()});
  row.addEventListener("ask-delete",ask);
  row.addEventListener("keydown",e=>{if(e.key==="Delete"){e.preventDefault();ask()}});
  return row;
}

(() => {
  const $ = s => document.querySelector(s), vib = p => { try { navigator.vibrate?.(p); } catch {} };
  let flash=0;
  $("#drawer").addEventListener("recipe-applied",()=>BakePages.go("dough"));
  $("#drawer").addEventListener("page-open",markCurrent);
  addEventListener("storage",e=>{
    if(e.key==="dough-ratio-assistant:recipes:v1" || e.key===null)draw(Dough.recipes.list());
  });
  $("#dsave").addEventListener("submit", e => {
    e.preventDefault(); const m = Dough.model();
    if (!$("#dname").value.trim() && Dough.recipes.matchingNames().length) { $("#dname").focus(); return; }
    const name = $("#dname").value.trim() || (BK.tr(m.title) + ", " + BK.loc(Dough.fmtVal(m.fields[0])));
    Dough.recipes.save(name,undefined,BakePages.savedRecipe()?.room); $("#dname").value = ""; vib(10);
    $("#dl").textContent = BK.tr(Dough.recipes.persistent() ? "Saved" : "Saved for this session"); clearTimeout(flash); flash = setTimeout(() => { $("#dl").textContent=recipeCount(visibleRecipes.length); }, 1500);
  });
  const recipeCount=n=>(BK.lang==="sl"?"Shranjeni recepti":BK.tr("Saved recipes"))+(n?" · "+n:"");
  let visibleRecipes=[];
  function markCurrent(){
    const matched=BakePages.savedRecipe();
    $("#dname").placeholder=matched?(BK.lang==="sl"?"Ime nove kopije":BK.tr("Name a copy")):BK.tr("Name this recipe");
    for(const {li,r} of visibleRecipes)
      li.classList.toggle("current",r.id===matched?.id);
  }
  const undo=$("#recipe-undo");
  let undoTimer;
  function deleteRecipe(r){
    const restore=Dough.recipes.remove(r.id);
    if(!restore)return;
    const button=document.createElement("button");
    button.textContent=BK.tr("Undo");
    button.onclick=()=>{restore();undo.hidden=true};
    undo.replaceChildren(document.createTextNode(BK.tr("Deleted")+" · "+r.name),button);
    undo.hidden=false;
    clearTimeout(undoTimer);
    undoTimer=setTimeout(()=>undo.hidden=true,12000);
  }
  function manage(r,li){
    const dialog=$("#manage"),form=dialog.querySelector("form"),input=form.querySelector("input");
    const [save,copy,del,cancel]=form.querySelectorAll("button");
    dialog.querySelector("h2").textContent=BK.tr("Recipe name");
    input.value=r.name;
    [save,copy,del,cancel].forEach((b,i)=>b.textContent=BK.tr(["Rename","Duplicate","Delete","Cancel"][i]));
    form.onsubmit=e=>{
      e.preventDefault();
      const name=input.value.trim();
      if(!name)return input.focus();
      Dough.recipes.update(r.id,name,r.snap,r.room??DEFAULT_ROOM_C);
      dialog.close();
    };
    copy.onclick=()=>{
      const title=input.value.trim()||r.name;
      Dough.recipes.save(title===r.name?title.slice(0,36)+" · 2":title,r.snap,r.room??DEFAULT_ROOM_C);
      dialog.close();
    };
    del.onclick=()=>{dialog.close();li.dispatchEvent(new Event("ask-delete"))};
    cancel.onclick=()=>dialog.close();
    dialog.showModal();
    input.select();
  }
  function draw(list) {
    visibleRecipes=[];
    $("#dl").textContent = recipeCount(list.length);
    $("#dnote").hidden = Dough.recipes.persistent();
    const ul = $("#dlist"); ul.replaceChildren();
    if (!list.length) { markCurrent(); const li = document.createElement("li"); li.className = "empty"; li.textContent = BK.tr("No saved recipes.");
      const view=document.createElement("button");
      view.textContent=BK.tr("View current recipe");
      view.onclick=()=>$("#view-recipe").click();
      li.append(view);ul.append(li);return; }
    list.forEach(r => {
      const li = document.createElement("li");
      visibleRecipes.push({li,r});
      const t = document.createElement("div"); const b = document.createElement("b"); b.textContent = r.name; const s = document.createElement("span"); s.textContent = BakePages.describe(r.snap)+" · "+BK.temp(r.room??DEFAULT_ROOM_C);
      const when = r.at ? document.createElement("span") : null;
      if (when) {when.className="when";when.textContent=BK.tr("Saved")+" · "+BakePages.stamp(r.at)}
      t.append(b, s); if (when) t.append(when);
      const load = document.createElement("button"); load.type = "button"; load.className = "load"; load.textContent = BK.tr("Load"); load.setAttribute("aria-label", BK.tr("Load") + " " + r.name);
      load.onclick = () => { Dough.recipes.load(r.id); $("#dname").value=""; BakePages.go("dough"); vib(10); };
      const view=document.createElement("button");
      view.type="button";view.className="load";load.className="";
      view.textContent=BK.tr("View recipe");
      view.onclick=()=>$("#drawer").dispatchEvent(new CustomEvent("preview",{detail:r}));
      const more=document.createElement("button");
      more.className="manage";more.textContent="•••";
      more.setAttribute("aria-label",BK.tr("Edit")+" · "+r.name);
      more.onclick=()=>manage(r,li);
      t.prepend(more);
      li.append(t,load,view); ul.append(removable(li,r.name,false,()=>deleteRecipe(r)));
    });
    markCurrent();
  }
  Dough.recipes.subscribe(draw);
  BK.onChange(() => draw(Dough.recipes.list()));
})();

// A finger that slides a little still taps. The browser would call that a drag and drop the click, which felt like the button not responding.
(() => {
  const SEL = "#tabs button, .pre button, #choices button";
  let down = null, handled = null;
  document.addEventListener("pointerdown", e => { handled = null; const b = e.target.closest && e.target.closest(SEL); down = b && !b.disabled ? { b, id: e.pointerId, t: performance.now(), x: e.clientX } : null; }, true);
  document.addEventListener("pointerup", e => {
    if (!down || e.pointerId !== down.id) return;
    const d = down; down = null;
    if (d.b.closest(".pre") && Math.abs(e.clientX - d.x) >= 8) { handled = { b: d.b, t: performance.now() }; return; }   // a preset dragged sideways turned the wheel: it is not a tap
    if (performance.now() - d.t > 900) return;
    const r = d.b.getBoundingClientRect(), m = 24;
    if (e.clientX < r.left - m || e.clientX > r.right + m || e.clientY < r.top - m || e.clientY > r.bottom + m) return;
    handled = { b: d.b, t: performance.now() };
    d.b.click();
  }, true);
  document.addEventListener("click", e => {   // the browser's own click for the same tap would count twice
    if (e.isTrusted && e.detail > 0 && handled && performance.now() - handled.t < 700 && e.target.closest && (e.target.closest(SEL) === handled.b || !handled.b.isConnected)) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
})();

// The native alarm store owns Android deadlines. Browsers keep local reminders.
(() => {
  const KEY = "dough-ratio-assistant:timers:v1", $ = s => document.querySelector(s), tr = s => BK.tr(s);

  const H = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const k in attrs) { if (k === "text") e.textContent = attrs[k]; else if (k.startsWith("on")) e.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k]); } kids.forEach(c => e.append(c)); return e; };
  let mem = [];
  const read = () => { try { const a = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(a) ? a : []; } catch { return mem.slice(); } };
  const phone = window.BakeAndroid;
  const nativeTimers = () => JSON.parse(phone.list());
  let list = phone ? nativeTimers() : read(), timer=0;
  const save = () => { mem = list.slice(); try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };
  const p2 = n => String(n).padStart(2, "0");
  const fmt = ms => { let s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); s %= 60; return h ? `${h}:${p2(m)}:${p2(s)}` : `${m}:${p2(s)}`; };
  const find = id => list.find(t=>t.id===id);
  const dur = ms => {
    const m=Math.round(ms/60000), h=Math.floor(m/60);
    return [h?h+" h":"",m%60?m%60+" min":""].filter(Boolean).join(" ")||"0 min";
  };
  function calendar(t) {
    const z = d => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""), title = "Bake: " + name(t).replace(/[\r\n]/g," ") + " " + dur(t.total), begin = t.end - t.total, uid = t.id.replace(/\W/g, "") + t.end;
    // two events: the whole stretch of time, and a short one that starts exactly when the timer ends and carries the alert. Calendar apps agree on an alert "at the start" of an event, and differ on every other kind.
    const text = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Bake//bake.juringari.com//EN",
      "BEGIN:VEVENT", "UID:" + uid + "@bake.juringari.com", "DTSTAMP:" + z(Date.now()), "DTSTART:" + z(begin), "DTEND:" + z(t.end), "SUMMARY:" + title, "TRANSP:TRANSPARENT", "END:VEVENT",
      "BEGIN:VEVENT", "UID:" + uid + "-end@bake.juringari.com", "DTSTAMP:" + z(Date.now()), "DTSTART:" + z(t.end), "DTEND:" + z(t.end + 60000), "SUMMARY:" + title + ", " + tr("Done"),
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + title + ", " + tr("Done"), "TRIGGER:-PT0S", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n") + "\r\n";
    const url = URL.createObjectURL(new Blob([text], { type: "text/calendar" })), a = document.createElement("a");
    a.href = url; a.download = "bake-" + t.kind + "-" + t.step.toLowerCase() + ".ics"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  const sheet = $("#timersheet"), hub = $("#timers"), running=$("#running");
  const sl = () => BK.lang==="sl";
  const l = (a,b,...args) => sl()?a:BK.tr(b,...args);
  const phases = {
    "step:Autolyse":["Avtoliza","Autolyse",[20,30,45,60],30],
    "fold:Rest":["Pregibi","Folds",[15,20,30,45],30],
    "step:Rest":["Počitek","Rest",[30,60,120,240],240],
    "step:Chill":["Na hladnem","Cold proof",[480,720,1440,2880],1440],
    "step:Proof":["Vzhajanje","Final proof",[30,45,60,90],60],
    "step:Bake":["Peka","Bake",[10,20,35,45],45]
  };
  const phase = id => id.split("@")[0];
  const title = id => id==="test"?l("Preizkus alarma","Test alarm"):(sl()?phases[phase(id)]?.[0]:tr(phases[phase(id)]?.[1])) || tr("Timer");
  const phaseLabel = t => title(t.id)+(t.count>1?" "+t.round+"/"+t.count:"");
  const name = t => (t.batch?t.batch+" · ":"")+phaseLabel(t);
  let draft="", expanded=null, matching=[], allSteps=false, timerRecipe=null, durationEdited=false;
  // Keep the bake independent of the live calculator, including its ingredients
  // and fermentation stages. Timer deadlines stay in the regular alarm store.
  const walkKey="bake:guided:v1";
  let walks=[],walk=null,canSave=true;
  function readWalks(){
    try {
      const saved=JSON.parse(localStorage.getItem(walkKey)||"[]");
      return saved.filter(w=>w?.snap?.[w.snap.mode] && Array.isArray(w.checked) &&
      Array.isArray(w.model?.parts) && Array.isArray(w.model.timeline) && Number.isInteger(w.index));
    } catch {return []}
  }
  walks=readWalks();
  // Preserve the estimate of bakes started before temperatures became per-recipe.
  if(walks.some(w=>w.model.room==null)){
    for(const w of walks){
      if(w.model.room===undefined)w.model.room=BK.legacyRoom;
      w.model.room??=DEFAULT_ROOM_C;
    }
    saveWalks();
  }
  const workingModel=()=>walk?walk.model:{...Dough.model(),room:timerRecipe?.room??DEFAULT_ROOM_C};
  const workingSnap=()=>walk?walk.snap:BakePages.snapshot();
  const walkName=w=>w.name||BakePages.type(w.snap);
  function newBakeId(){
    return Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
  }
  // Old bakes have no timestamp. Give them a stable identity without inventing a start time.
  if(walks.some(w=>!w.id)){
    for(const w of walks)w.id ||= newBakeId();
    try {localStorage.setItem(walkKey,JSON.stringify(walks))}catch{canSave=false}
  }
  function walkLabels(){
    $("#history").textContent=tr("Bake history");
    $("#ingredients-title").textContent=l("Sestavine","Ingredients");
    $("#view-recipe span").textContent=tr("View recipe");
  }
  function saveWalks(){
    try {localStorage.setItem(walkKey,JSON.stringify(walks));canSave=true}
    catch {canSave=false}
  }
  function keepWalk(){
    saveWalks();
    walkLabels();
    overview();
  }
  function openWalk(existing){
    if(closing)return;
    pinnedAlarm=null;
    walk=existing;
    openSheet();
    walkStep(walk.index);
  }
  // Plan forward from the current step. Folds and preheating overlap the main rise.
  function forecast(bake,now){
    const steps=planSteps(bake.model),pizza=!!bake.model.pizza;
    const length={Autolyse:30,Mix:15,Divide:pizza?10:20,Bake:pizza?10:45};
    const rows=[];
    let cursor=now;
    const first=Math.max(0,(bake.index||0)-1);
    for(const [i,step] of steps.entries()){
      if(i<first)continue;
      let minutes=step.estimate??length[step.label]??step.hours*60;
      if(bake.index && i===first){
        const timer=step.timer && timerFor(bake,step.timer);
        const end=timer?timer.end:(bake.entered||now)+minutes*60000;
        minutes=Math.max(0,(end-now)/60000);
      }
      if(step.label==="Bake" && i>first){
        // Even a shortened proof needs a full preheat. Anchor it to the
        // proof start so recomputing the schedule never restarts the oven.
        const earliest=bake.index && i===first+1?(bake.entered||now):now;
        const at=Math.max(earliest,cursor-1800000);
        rows.push({preheat:true,title:tr("Preheat"),minutes:30,at});
        cursor=at+1800000;
      }
      rows.push({title:step.title,minutes,at:cursor});
      cursor+=minutes*60000;
    }
    if(!pizza){
      rows.push({title:tr("Cool"),minutes:60,at:cursor});
      cursor+=3600000;
    }
    return {rows:rows.sort((a,b)=>a.at-b.at),end:Math.ceil(cursor/60000)*60000,duration:cursor-now};
  }
  function when(at){
    return new Date(at).toLocaleString(BK.lang,{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
  }
  function localDate(at){
    const d=new Date(at);
    return new Date(at-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
  }
  // Calendar events carry only a localized action and time, never private batch data.
  function addReminder(at,label){
    if(phone?.calendar){phone.calendar(at,label);return}
    const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
    const text=label.replace(/[\\;,]/g,c=>"\\"+c).replace(/[\r\n]/g," ");
    const event=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Bake//Guide//EN","BEGIN:VEVENT",
      "UID:"+newBakeId()+"@bake.juringari.com","DTSTAMP:"+stamp(Date.now()),"DTSTART:"+stamp(at),
      "DTEND:"+stamp(at+5*60000),"SUMMARY:Bake · "+text,"BEGIN:VALARM","ACTION:DISPLAY",
      "DESCRIPTION:"+text,"TRIGGER:PT0S","END:VALARM","END:VEVENT","END:VCALENDAR",""].join("\r\n");
    const url=URL.createObjectURL(new Blob([event],{type:"text/calendar;charset=utf-8"}));
    const a=H("a",{href:url,download:"bake-reminder.ics"});
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  }
  function oven(model){
    return model.pizza?BK.tr("Home oven · {0}. Preheat a tray on the middle rack. For a pizza oven, follow its heat and timing guide.",BK.temp(250)):
      BK.tr("Preheat the oven to {0} with a tray on the middle rack.",BK.temp(235));
  }
  function timingCue(bake){
    const box=H("aside",{class:"timing-cue"});
    const heading=H("b"),detail=H("small");
    let at,label;
    const remind=btn(tr("Add to calendar"),()=>{
      box.update();
      if(!box.hidden && at>Date.now())addReminder(at,label);
    });
    const early=H("strong",{class:"early-finish",hidden:true});
    box.append(heading,detail,remind,early);
    box.update=()=>{
      const now=Date.now(),steps=planSteps(bake.model),step=steps[bake.index-1];
      const preheat=step?.timer==="step:Proof";
      if(!preheat && (step || !bake.target)){box.hidden=true;return}
      const {rows,duration,end}=forecast(bake,now);
      at=preheat?rows.find(r=>r.preheat).at:bake.target-duration;
      box.hidden=!preheat && at<=now;
      if(box.hidden)return;
      label=preheat?tr("Preheat"):steps[0].title;
      const today=new Date(at).toDateString()===new Date(now).toDateString();
      heading.textContent=label+" · "+(at<=now?tr("Now"):today?formatTime(at):when(at));
      detail.textContent=preheat?oven(bake.model):tr("Serve at")+" · "+when(bake.target);
      remind.hidden=at<=now;
      early.hidden=preheat || bake.index!==0 || end>=bake.target;
      if(!early.hidden){
        const finishDay=new Date(end).toDateString();
        const sameDay=finishDay===new Date(now).toDateString() && finishDay===new Date(bake.target).toDateString();
        const day=new Date(end).toLocaleDateString(BK.lang,{day:"numeric",month:"short"});
        const finish=formatTime(end)+(sameDay?"":" ("+day+")");
        const key=bake.model.pizza?"Start now and the first pizza will be ready at {0}":"Start now and the bread will be ready at {0}";
        early.textContent=BK.tr(key,finish)+" · "+BK.tr("{0} early",dur(bake.target-end)).replaceAll(" ","\u00a0");
      }
    };
    box.update();
    return box;
  }
  function pizzaWindow(bake,change){
    if(!bake.model.pizza || bake.model.pieces<2)return null;
    const count=bake.model.pieces;
    const box=H("div",{class:"pizza-window"});
    const toggle=H("input",{type:"checkbox"});
    toggle.checked=!!bake.oven;
    const controls=H("div"),result=H("output");
    const config={capacity:1,interval:10,...bake.oven};
    function commit(){
      bake.oven=toggle.checked?{...config}:null;
      change();
    }
    function counter(key,title,max){
      const label=tr(title);
      const input=H("input",{type:"number",min:1,max,value:config[key],inputmode:"numeric","aria-label":label});
      const adjust=n=>{
        if(!Number.isInteger(n) || n<1 || n>max)n=config[key];
        config[key]=n;
        input.value=n;
        minus.disabled=n===1;plus.disabled=n===max;
      };
      const minus=btn("−",()=>{adjust(config[key]-1);commit()},{"aria-label":label+" −"});
      const plus=btn("+",()=>{adjust(config[key]+1);commit()},{"aria-label":label+" +"});
      input.oninput=()=>{
        if(input.value && input.validity.valid){
          config[key]=input.valueAsNumber;
          minus.disabled=config[key]===1;plus.disabled=config[key]===max;
          commit();
        }
      };
      input.onblur=()=>adjust(config[key]);
      input.onkeydown=e=>{if(e.key==="Enter")input.blur()};
      adjust(config[key]);
      return line(H("span",{text:label}),H("div",{class:"oven-count"},minus,input,plus));
    }
    controls.append(counter("capacity","Pizzas per batch",count),counter("interval","Minutes between batches",180),result);
    toggle.onchange=commit;
    box.append(H("label",{},toggle,tr("Plan oven batches")),controls);
    box.update=first=>{
      controls.hidden=!toggle.checked;
      if(controls.hidden)return;
      const batches=Math.ceil(count/config.capacity);
      const last=first+(batches-1)*config.interval*60000;
      result.replaceChildren(line(tr("First pizza ready"),H("b",{text:when(first)})),
        line(tr("Last pizza ready"),H("b",{text:when(last)})));
    };
    return box;
  }
  // Keep the draft in local wall time until Apply. Native datetime-local
  // dialogs use the host language even when the app language changes.
  function chooseMeal(title,initial,commit){
    const dialog=$("#meal-picker"),lang=BK.lang;
    const original=new Date(initial);
    const noon=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate(),12);
    let date=noon(original),preferredDay=date.getDate();
    const twelve=new Intl.DateTimeFormat(lang,{hour:"numeric"}).resolvedOptions().hour12;
    const selected=H("strong",{"aria-live":"polite"});
    const heading=H("b",{"aria-live":"polite"});
    const days=H("div",{class:"meal-days",role:"group"});
    const weekdays=H("div",{class:"meal-week","aria-hidden":"true"});
    const weekStart=lang==="en"?0:1;
    const full=new Intl.DateTimeFormat(lang,{dateStyle:"full"});
    for(let i=0;i<7;i++){
      const label=new Date(2024,0,7+weekStart+i).toLocaleDateString(lang,{weekday:"short"});
      weekdays.append(H("span",{text:label.replace(/\.$/,"")}));
    }
    const error=H("small",{role:"alert",hidden:true});
    function pick(d,focus=false){
      date=noon(d);preferredDay=date.getDate();
      error.hidden=true;
      draw(focus);
    }
    function browse(n,focus=false){
      // Keep the intended day when browsing through shorter months.
      const last=new Date(date.getFullYear(),date.getMonth()+n+1,0,12);
      last.setDate(Math.min(preferredDay,last.getDate()));
      date=last;
      error.hidden=true;
      draw(focus);
    }
    function draw(focus=false){
      selected.textContent=date.toLocaleDateString(lang,{weekday:"short",day:"numeric",month:"short",year:"numeric"});
      const year=date.getFullYear(),month=date.getMonth();
      const start=new Date(year,month,1,12);
      heading.textContent=start.toLocaleDateString(lang,{month:"long",year:"numeric"});
      days.setAttribute("aria-label",heading.textContent);
      const offset=(start.getDay()-weekStart+7)%7;
      const count=new Date(year,month+1,0).getDate();
      days.replaceChildren();
      for(let n=1;n<=count;n++){
        const d=new Date(year,month,n,12);
        const chosen=+d===+date;
        const day=btn(String(n),()=>pick(d,true),{"aria-label":full.format(d),"aria-pressed":String(chosen),
          "data-date":localDate(+d).slice(0,10),tabindex:chosen?0:-1});
        if(n===1)day.style.gridColumnStart=offset+1;
        day.onkeydown=e=>{
          const move={ArrowRight:1,ArrowLeft:-1,ArrowDown:7,ArrowUp:-7}[e.key];
          if(move){
            e.preventDefault();
            pick(new Date(year,month,n+move,12),true);
          }else if(e.key==="PageUp"||e.key==="PageDown"){
            e.preventDefault();
            browse((e.shiftKey?12:1)*(e.key==="PageUp"?-1:1),true);
          }
        };
        days.append(day);
      }
      markToday();
      if(focus)days.querySelector('[aria-pressed=true]').focus();
    }
    function markToday(){
      days.querySelector("[aria-current]")?.removeAttribute("aria-current");
      const key=localDate(Date.now()).slice(0,10);
      days.querySelector('[data-date="'+key+'"]')?.setAttribute("aria-current","date");
    }
    const nav=H("div",{class:"meal-month"},btn("‹",()=>browse(-1),{"aria-label":tr("Previous month")}),
      heading,btn("›",()=>browse(1),{"aria-label":tr("Next month")}));
    let pm=original.getHours()>=12;
    const period=btn(pm?"PM":"AM",()=>{pm=!pm;period.textContent=pm?"PM":"AM";error.hidden=true});
    function adjust(label,value,min,max,step){
      const field=H("input",{value:p2(value),inputmode:"numeric",maxlength:2,"aria-label":label,autocomplete:"off"});
      field.onfocus=()=>field.select();
      field.oninput=()=>{error.hidden=true};
      const valid=()=>/^\d{1,2}$/.test(field.value) && +field.value>=min && +field.value<=max;
      field.onblur=()=>{if(valid())field.value=p2(field.value)};
      function change(delta){
        if(!valid())field.value=p2(value);
        shiftTime(delta*(max===59?1:60));
      }
      field.onkeydown=e=>{
        if(e.key==="ArrowUp"||e.key==="ArrowDown"){
          e.preventDefault();change(e.key==="ArrowUp"?step:-step);
        }
      };
      const group=H("div",{class:"meal-unit"},btn("−",()=>change(-step),{"aria-label":label+" −"+step}),field,
        btn("+",()=>change(step),{"aria-label":label+" +"+step}));
      return {field,group,valid};
    }
    const hours=adjust(tr("Hours"),twelve?original.getHours()%12||12:original.getHours(),twelve?1:0,twelve?12:23,1);
    const minutes=adjust(tr("Minutes"),original.getMinutes(),0,59,5);
    const clock=H("div",{class:"meal-clock"},hours.group,H("b",{text:":"}),minutes.group);
    if(twelve)clock.append(period);
    const hour24=()=>twelve?+hours.field.value%12+(pm?12:0):+hours.field.value;
    function shiftTime(delta){
      if(!hours.valid()||!minutes.valid()){showError();return}
      const total=hour24()*60+Number(minutes.field.value)+delta;
      const days=Math.floor(total/1440);
      if(days)pick(new Date(date.getFullYear(),date.getMonth(),date.getDate()+days,12));
      const time=total-days*1440,h=Math.floor(time/60);
      hours.field.value=p2(twelve?h%12||12:h);
      minutes.field.value=p2(time%60);
      pm=h>=12;
      period.textContent=pm?"PM":"AM";
      error.hidden=true;
    }
    function showError(){
      error.textContent=tr("Choose a valid time.");error.hidden=false;
      (hours.valid()&&!minutes.valid()?minutes:hours).field.focus();
    }
    function apply(){
      const h=hour24(),m=+minutes.field.value;
      const at=new Date(date);
      at.setHours(h,m,0,0);
      // A time skipped by the spring clock change must not silently roll forward.
      if(!hours.valid()||!minutes.valid()||at.getHours()!==h||at.getMinutes()!==m){
        showError();
        return;
      }
      dialog.close();
      commit(+date===+noon(original) && h===original.getHours() && m===original.getMinutes()?initial:+at);
    }
    clock.onkeydown=e=>{if(e.key==="Enter" && e.target.matches("input")){e.preventDefault();apply()}};
    const head=H("header",{},H("div",{},H("span",{id:"meal-title",text:title}),selected),
      btn(tr("Today"),()=>pick(new Date())));
    let startY=null;
    head.onpointerdown=e=>{
      if(!e.isPrimary || e.button || e.target.closest("button"))return;
      head.setPointerCapture(e.pointerId);
      startY=e.clientY;
    };
    head.onpointermove=e=>{
      if(startY!==null && e.isPrimary)dialog.style.translate="0 "+Math.max(0,e.clientY-startY)+"px";
    };
    head.onpointerup=e=>{
      if(startY!==null && e.isPrimary && e.clientY-startY>60)dialog.close();
    };
    head.onlostpointercapture=()=>{startY=null;dialog.style.translate=""};
    const actions=H("footer",{},btn(tr("Cancel"),()=>dialog.close()),btn(tr("Apply"),apply,{class:"meal-apply"}));
    dialog.replaceChildren(head,nav,weekdays,days,clock,error,actions);
    dialog.onclick=e=>{
      if(e.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)dialog.close();
    };
    draw();
    dialog.showModal();
    dialog.scrollTop=0;
    let midnight;
    function scheduleMidnight(){
      const next=new Date();
      next.setHours(24,0,0,0);
      midnight=setTimeout(()=>{markToday();scheduleMidnight()},Math.max(1,next-Date.now()));
    }
    scheduleMidnight();
    dialog.addEventListener("close",()=>clearTimeout(midnight),{once:true});
  }
  function planner(bake,save){
    const box=H("details",{class:"planner"});
    const windowPlan=pizzaWindow(bake,()=>{box.recalculate();save()});
    const heading=H("summary"),list=H("ol"),note=H("small",{role:"status"});
    const title=tr(bake.model.pizza?"First pizza ready":"Serve at");
    const field=btn("",()=>chooseMeal(title,bake.target||forecast(bake,Date.now()).end,set),
      {class:"meal-trigger","aria-haspopup":"dialog","aria-controls":"meal-picker"});
    function set(at){
      bake.target=Number.isFinite(at)?at:null;
      if(bake.index===0 && !Object.keys(bake.elapsed||{}).length){
        if(bake.target)bake.startedAt=null;
        else bake.startedAt??=Date.now();
      }
      box.recalculate();
      save();
    }
    const clear=btn(tr("Clear"),()=>set(null));
    const earliest=btn(tr("Use earliest time"),()=>set(forecast(bake,Date.now()).end));
    const slots=H("div",{class:"meal-slots"});
    for(const hour of [12,18,20]){
      const button=btn("",()=>set(Number(button.dataset.at)));
      button.dataset.hour=hour;
      slots.append(button);
    }
    box.recalculate=()=>{
      const now=Date.now(),{rows,end,duration}=forecast(bake,now);

      const active=!!bake.index;
      const target=bake.target;
      const shift=target && !active?Math.max(0,target-(now+duration)):0;
      const firstPizza=bake.model.pizza && bake.index===planSteps(bake.model).length?
        bake.firstPizzaAt || timerFor(bake,"step:Bake")?.end || bake.entered+600000:null;
      const late=bake.target && bake.target<(firstPizza||end)-60000;
      windowPlan?.update(firstPizza || (shift?target:end));
      const eta=tr(bake.model.pizza?"First pizza ready":"Estimated finish")+" · "+when(firstPizza||end);
      const requested=target?tr("Serve at")+" · "+when(target):"";
      box.closest(".walk")?.querySelector(".timing-cue")?.update();
      heading.textContent=late?tr("Target missed")+" · "+when(firstPizza||end):
        active?eta:target && bake.model.pizza?tr("First pizza ready")+" · "+when(target):requested||tr("When do you want to eat?")+" · ≈ "+dur(duration);
      if(late || (active && target)){
        const gap=target-(firstPizza||end);
        if(gap>=60000)heading.append(" · "+BK.tr("{0} early",dur(gap)));
        heading.append(H("small",{text:requested}));
      }
      if(!active && bake.model.pizza && !target)heading.append(H("small",{text:eta}));
      box.classList.toggle("late",!!late);
      field.dataset.value=target?localDate(target):"";
      field.textContent=target?new Date(target).toLocaleString(BK.lang,{dateStyle:"medium",timeStyle:"short"}):tr("Choose date and time");
      field.setAttribute("aria-label",title+", "+field.textContent);
      for(const b of slots.children){
        const next=new Date(end);
        next.setHours(Number(b.dataset.hour),0,0,0);
        if(next.getTime()<end)next.setDate(next.getDate()+1);
        b.dataset.at=next.getTime();
        b.textContent=next.toLocaleString(BK.lang,{weekday:"short",hour:"numeric",minute:"2-digit"});
      }
      clear.hidden=!target;
      earliest.hidden=!late;
      note.textContent=(late?tr("Start time has passed")+" · ":"")+
        (active?eta:tr("Earliest from now")+" ≈ "+when(end));
      list.replaceChildren(...rows.map(r=>H("li",{},H("time",{text:when(r.at+shift)}),
        H("span",{text:r.title}),H("small",{text:dur(r.minutes*60000)}))));
    };
    box.ontoggle=()=>{if(box.open)box.recalculate()};
    box.append(heading,H("div",{class:"meal-target"},title,field),slots,note,line(earliest,clear));
    if(windowPlan)box.append(windowPlan);
    box.append(list,
      H("small",{text:tr("Estimates include mixing and shaping. Preheat during proof.")+" "+(bake.model.pizza?"":tr("Includes 1 h to cool."))}));
    box.recalculate();
    return box;
  }
  const historyKey="bake:history:v1";
  function records(){
    try{
      const data=JSON.parse(localStorage.getItem(historyKey));
      return Array.isArray(data)?data:[];
    }catch{return []}
  }
  function writeHistory(rows){
    try{localStorage.setItem(historyKey,JSON.stringify(rows));return true}
    catch{return false}
  }
  function trackStep(w,index,now){
    if(w.index===index)return;
    const step=planSteps(w.model)[w.index-1];
    if(step && w.entered){
      w.elapsed??={};
      w.elapsed[step.label]=(w.elapsed[step.label]||0)+Math.max(0,now-w.entered);
    }
    delete w.firstPizzaAt;
    w.entered=now;
  }
  function notesFor(w,change){
    const box=H("textarea",{rows:3,maxlength:1500,placeholder:tr("Notes"),"aria-label":tr("Notes")});
    box.value=w.notes||"";
    box.oninput=()=>{w.notes=box.value;change()};
    return box;
  }
  function finishWalk(){
    const owner=walk;
    list=phone?nativeTimers():read();
    const timers=()=>list.filter(t=>recipeOf(t)?.bakeId===owner.id);
    const pending=timers();
    if(!pending.length)return completeWalk();
    const dialog=$("#finish-choice"),cancel=btn(tr("Cancel"),()=>dialog.close());
    function decide(stopAll){
      dialog.close();
      if(walk!==owner || !sheet.open || owner.index!==planSteps(owner.model).length)return;
      list=phone?nativeTimers():read();
      if(stopAll && timers().some(t=>!pending.some(p=>p.id===t.id && p.end===t.end)))return finishWalk();
      completeWalk(stopAll?timers():[]);
    }
    dialog.replaceChildren(H("h2",{id:"finish-title",text:tr("Timers still running")}),
      H("b",{text:walkName(owner)}),
      ...pending.map(t=>line(phaseLabel(t),H("b",{text:t.done||t.ringing?tr("Done"):finish(t.end)}))),
      btn(tr("Stop timers and finish"),()=>decide(true),{class:"primary"}),
      btn(tr("Keep timers and finish"),()=>decide(false)),cancel);
    dialog.showModal();
  }
  function completeWalk(stopTimers=[]){
    const at=Date.now();
    const finished={...walk,elapsed:{...walk.elapsed}};
    trackStep(finished,-1,at);
    const record={id:walk.id,recipeId:walk.recipeId,name:walkName(walk),startedAt:walk.startedAt,at,snap:walk.snap,
      room:walk.model.room,elapsed:finished.elapsed,notes:walk.notes||""};
    if(!writeHistory([record,...records().filter(r=>r.id!==record.id)])){
      if(!sheet.querySelector(".history-error"))sheet.querySelector(".walk-nav").prepend(H("p",{class:"history-error",role:"alert",text:tr("Could not save history")}));
      return;
    }
    for(const t of stopTimers){
      if(phone)phone.stop(t.id);
      else list=list.filter(item=>item!==t);
    }
    if(stopTimers.length){if(!phone)save();tick()}
    sheet.addEventListener("close",()=>showHistory(record.id),{once:true});
    endWalk();
  }
  function confirmAction(question,action,accept){
    const dialog=$("#remove-item");
    if(dialog.open)return;
    dialog.querySelector("h2").textContent=question;
    dialog.querySelector("b").textContent="";
    dialog.querySelector("p").hidden=true;
    const [cancel,ok]=dialog.querySelectorAll("button");
    cancel.textContent=tr("Cancel");ok.textContent=action;
    cancel.onclick=()=>dialog.close();
    ok.onclick=()=>{dialog.close();accept()};
    dialog.showModal();
  }
  function showHistory(activeId){
    const dialog=$("#journal"),body=dialog.querySelector("article");
    dialog.querySelector("h2").textContent=tr("Bake history");
    const close=dialog.querySelector("header button");
    close.textContent=tr("Close");
    close.onclick=()=>dialog.close();
    body.replaceChildren();
    const rows=records();
    if(!rows.length)body.append(H("p",{text:tr("Finished bakes will appear here.")}));
    for(const entry of rows){
      const section=H("details");
      section.open=entry.id===activeId;
      section.append(H("summary",{},H("b",{text:entry.name}),H("small",{text:when(entry.at)+" · "+BK.temp(entry.room)})),
        H("p",{text:BakePages.describe(entry.snap)}));
      const steps=planSteps(Dough.recipeModel(entry.snap));
      const times=H("dl");
      for(const s of steps){
        const ms=entry.elapsed?.[s.label];
        if(ms!=null)times.append(H("dt",{text:s.title}),H("dd",{text:ms<60000?"< 1 min":dur(ms)}));
      }
      if(times.childElementCount)section.append(H("small",{text:tr("Time on each step")}),times);
      const status=H("small",{role:"status"});
      const notes=notesFor(entry,()=>{
        const data=records(),found=data.find(r=>r.id===entry.id);
        if(found)found.notes=entry.notes;
        status.textContent=found && writeHistory(data)?tr("Saved"):tr("Could not save history");
      });
      const again=btn(tr("Bake again"),()=>{
        dialog.close();
        const original=Dough.recipes.list().find(r=>r.id===entry.recipeId && r.name===entry.name &&
          (r.room??DEFAULT_ROOM_C)===entry.room && Dough.recipes.matches(r.snap,entry.snap));
        previewRecipe(original||{snap:entry.snap,name:entry.name,room:entry.room,source:entry.id});
      });
      const remove=btn(tr("Delete"),()=>{
        confirmAction(tr("Delete")+" · "+entry.name+"?",tr("Delete"),()=>{
          if(writeHistory(records().filter(r=>r.id!==entry.id)))showHistory();
          else status.textContent=tr("Could not save history");
        });
      });
      section.append(notes,status,line(again,remove));
      body.append(section);
    }
    if(!dialog.open)dialog.showModal();
    body.scrollTop=0;
  }
  $("#history").onclick=()=>showHistory();
  function endWalk(){
    walks=walks.filter(w=>w!==walk);
    walk=null;
    keepWalk();
    dismiss();
  }
  function currentTimers(owner,phaseId){
    list=phone?nativeTimers():read();
    return list.filter(t=>phase(t.id)===phaseId && recipeOf(t)?.bakeId===owner.id);
  }
  function previewStep(owner,steps,index){
    const dialog=$("#finish-choice"),step=steps[index-1],next=steps[index];
    const pending=step?.timer?currentTimers(owner,step.timer):[];
    const valid=()=>walk===owner && sheet.open && walk.index===index;
    const close=btn(tr("Back"),()=>dialog.close());
    const intro=H("small",{text:tr("Preview")+" · "+(index+2)+" / "+(steps.length+1)});
    const directions=H("div",{class:"preview-copy"});
    appendDirections(directions,next,{...owner.model,timeline:steps},dialog);
    dialog.replaceChildren(intro,H("h2",{id:"finish-title",text:next.title}),directions);
    if(pending.length){
      dialog.append(H("b",{text:step.title+" · "+pending.map(t=>finish(t.end)).join(", ")}));
      dialog.append(btn(tr("End timer and continue"),()=>{
        dialog.close();
        if(!valid())return;
        const live=currentTimers(owner,step.timer);
        if(live.length!==pending.length || live.some(t=>!pending.some(p=>p.id===t.id && p.end===t.end)))
          return previewStep(owner,steps,index);
        const running=live.filter(t=>t.end>Date.now() && !t.done && !t.ringing);
        for(const t of live)stop(t);
        const previous={entered:owner.entered,elapsed:{...owner.elapsed}};
        walkStep(index+1);
        if(running.length)offerUndo(owner,index,previous,running);
      },{class:"primary end-phase"}));
    }
    dialog.append(close);
    dialog.showModal();
    dialog.scrollTop=0;
    close.focus({preventScroll:true});
  }
  function offerUndo(owner,index,previous,timers){
    const nav=sheet.querySelector(".walk-nav");
    const undo=btn(tr("Undo"),()=>{
      if(walk!==owner || walk.index!==index+1)return;
      list=phone?nativeTimers():read();
      let restored=true;
      for(const t of timers){
        const left=t.end-Date.now();
        if(left<1000 || find(t.id)){restored=false;continue}
        if(phone){
          if(!phone.schedule(t.id,left,sl(),1,t.batch||"",t.recipe||""))restored=false;
        }else list.push(t);
      }
      if(!phone)save();
      Object.assign(owner,previous,{index});
      walkStep(index);
      tick();
      if(!restored)sheet.querySelector(".walk-nav").prepend(H("small",{role:"alert",text:tr("Check the timer. It could not be restored.")}));
    });
    const row=line(H("small",{text:tr("Timer stopped")}),undo);
    row.classList.add("undo-phase");
    nav.prepend(row);
    setTimeout(()=>row.remove(),10000);
  }
  function walkStep(index,persist=true){
    selected=null;
    const steps=planSteps(walk.model);
    index=Math.max(0,Math.min(index,steps.length));
    const direction=Math.sign(index-walk.index);
    if(persist && !walk.index && index>0 && (!walk.startedAt || isPlanned(walk)))walk.startedAt=Date.now();
    if(persist)trackStep(walk,index,Date.now());
    walk.index=index;
    if(persist)keepWalk();
    const step=steps[index-1],last=index===steps.length;
    const name=walkName(walk);
    const head=line(H("div",{},H("b",{text:name}),H("small",{text:BakePages.describe(walk.snap)})),
      btn("",dismiss,{class:"leave","aria-label":l("Zapri in nadaljuj pozneje","Close and resume later")}));
    head.classList.add("sheet-head");
    const track=H("div",{class:"track","aria-hidden":"true"});
    for(let i=0;i<=steps.length;i++)track.append(H("i",{class:i<index?"passed":i===index?"now":""}));
    const body=H("div",{class:"walk-body"});
    const count=H("div",{class:"count",text:l("Korak ","Step ")+(index+1)+l(" od "," of ")+(steps.length+1)});
    const title=H("h2",{tabindex:"-1",text:step?step.title:l("Stehtaj sestavine","Weigh ingredients")});
    if(!last){
      const look=btn(tr("Preview"),()=>previewStep(walk,steps,index),{class:"look-ahead"});
      body.append(line(count,look));
    }else body.append(count);
    body.append(title);
    if(!canSave)body.append(H("p",{text:l("Napredek bo na voljo samo do zaprtja aplikacije.","Progress is available only until you close the app.")}));
    const plan=planner(walk,keepWalk);
    if(step?.timer==="step:Proof")body.append(timingCue(walk));
    if(!step){
      body.append(BK.roomChoice(walk.model,()=>{plan.recalculate();keepWalk()}),plan,ingredients(walk,saveWalks));
    }else{
      const model={...walk.model,timeline:steps};
      if(step.label==="Autolyse" || step.label==="Mix"){
        const parts=H("div",{class:"step-parts"});
        for(const part of model.parts){
          const dryOrWater=part.id==="flour"||part.id==="water";
          if(model.mode==="sourdough" && dryOrWater!==(step.label==="Autolyse"))continue;
          const value=H("div",{},tr(part.label),H("b",{text:partWeight(part)}));
          const metric=smallYeast(part);
          if(metric)value.append(H("small",{class:"fine-weight",text:(BK.mass==="oz"?metric+" · ":"")+tr("Use a precision scale.")}));
          parts.append(value);
        }
        body.append(parts);
      }
      const dividing=step.label==="Divide" && !model.pizza;
      if(dividing && model.pieces<=6)body.append(portions(walk));
      appendDirections(body,step,model);
      if(dividing && model.pieces>6)body.append(portions(walk));
      const times=H("div",{class:"walk-times"});
      function live(id,label){
        const button=btn("",()=>{
          const t=timerFor(walk,id);
          if(!t)return create(id,defaultMinutes(id,walk.model)*60000,id==="fold:Rest"?3:1);
          expanded=t.id;
          overview();
          focusTimer(t.id);
        },{"data-live":id,"data-label":label});
        button.append(hub.querySelector("svg").cloneNode(true),H("span"));
        const edit=btn(tr("Edit"),()=>begin(id),{class:"edit-time","aria-label":tr("Edit")+" · "+label});
        times.append(line(button,edit));
      }
      if(step.timer)live(step.timer,tr("Start")+" · "+dur(defaultMinutes(step.timer,walk.model)*60000));
      if(step.fold)live("fold:Rest",l("Pregibi","Folds")+" · 3 × 30 min");
      if(times.childElementCount){
        if(!phone)body.append(H("small",{class:"web-reminder",text:tr("Keep this page open for reminders. Use your phone alarm to wake up.")}));
        body.append(times);
      }
    }
    if(step)body.append(plan);
    const notes=H("details",{class:"bake-notes"},H("summary",{text:tr("Notes")}),notesFor(walk,saveWalks));
    body.append(notes);
    const nav=H("div",{class:"walk-nav"});
    const status=btn("",()=>{dismiss();BakePages.go("timer-page")},{class:"quiet walk-status"});
    const next=btn(last?l("Zaključi peko","Finish bake"):l("Naprej","Next")+" · "+steps[index].short,()=>{
      if(last)return finishWalk();
      if(step?.timer && currentTimers(walk,step.timer).length)return previewStep(walk,steps,index);
      walkStep(index+1);
    },{class:"primary"});
    if(!step){
      const cue=timingCue(walk);
      const update=cue.update;
      cue.update=()=>{
        update();
        next.textContent=(cue.hidden?l("Naprej","Next"):tr("Start now"))+" · "+steps[index].short;
      };
      cue.update();nav.append(cue);
    }
    const back=btn(index?l("Nazaj","Back"):l("Zapri","Close"),()=>index?walkStep(index-1):dismiss());
    bindStationaryTap(next);
    bindStationaryTap(back);
    nav.append(status,line(back,next));
    const reset=btn(l("Opusti vodeno peko","Discard guided bake"),()=>{
      const note=H("p",{text:l("Izbrišem napredek? Časovniki ostanejo vključeni.","Discard progress? Timers will keep running.")});
      body.replaceChildren(title,note,line(btn(l("Prekliči","Cancel"),()=>walkStep(index)),btn(l("Izbriši napredek","Discard progress"),endWalk)));
      nav.remove();sheet.scrollTop=0;
    },{class:"discard"});
    if(!step)body.append(reset);
    sheet.classList.add("walk");
    sheet.replaceChildren(head,track,body,nav);
    if(direction)body.animate([{opacity:.4,transform:"translateX("+direction*12+"px)"},{opacity:1,transform:"none"}],
      {duration:185,easing:"cubic-bezier(.2,.8,.2,1)"});
    sheet.scrollTop=0;
    sheet.setAttribute("aria-label",l("Vodena peka","Guided bake"));
    title.focus({preventScroll:true});
    paint();
  }
  function isPlanned(w){
    // Older builds stamped a start even when only planning at the weighing step.
    if(w.index!==0 || !w.target)return false;
    return !w.startedAt || (!Object.keys(w.elapsed||{}).length &&
      w.startedAt<w.target-forecast(w,Date.now()).duration);
  }
  function bakeCard(w,timers){
    const steps=planSteps(w.model),step=steps[w.index-1];
    const section=H("section",{class:"bake-card","data-bake":w.id});
    const b=btn("",()=>openWalk(w),{class:"resume"});
    const info=H("div",{},H("b",{text:walkName(w)}),H("small",{text:BakePages.describe(w.snap)+" · "+BK.temp(w.model.room)}));
    const planned=isPlanned(w);
    const duration=planned?forecast(w,Date.now()).duration:0;
    const startAt=planned?w.target-duration:null;
    const status=planned?H("strong",{class:"planned"}):null;
    if(planned){
      info.append(status,H("small",{text:tr(w.model.pizza?"First pizza ready":"Serve at")+" · "+when(w.target)}));
    }
    if(!planned && w.startedAt)info.append(H("small",{text:l("Začetek","Started")+" · "+finish(w.startedAt),title:BakePages.stamp(w.startedAt)}));
    b.append(stepIcon(step?.label||"Mix"),info);
    const track=H("div",{class:"track","aria-hidden":"true"});
    for(let i=0;i<=steps.length;i++)track.append(H("i",{class:i<w.index?"passed":i===w.index?"now":""}));
    const progress=btn("",()=>openWalk(w),{class:"step-progress"});
    progress.append(H("span",{text:(w.index+1)+" / "+(steps.length+1)+" · "+(step?.title||l("Tehtanje","Weighing"))}),track);
    section.append(b);
    if(!planned)section.append(progress);
    for(const t of timers)section.append(active(t,true));
    const add=btn("+ "+tr("Timer"),()=>{walk=w;begin(step?.timer)},{class:"batch-add"});
    const resume=btn(planned?tr("Open plan"):step?tr("Resume")+" · "+step.short:l("Nadaljuj peko","Resume baking"),()=>openWalk(w),{class:"batch-resume"});
    if(planned){
      const tools=H("div",{class:"batch-tools"});
      const reminder=btn(tr("Add to calendar"),()=>{
        if(startAt>Date.now())addReminder(startAt,steps[0].title);
        else section.updatePlan();
      },{class:"batch-add"});
      section.updatePlan=()=>{
        const now=Date.now();
        reminder.hidden=startAt<=now;
        const text=now>startAt+60000?
          tr("Start time has passed")+" · "+tr("Earliest from now")+" ≈ "+when(now+duration):
          tr("Planned")+" · "+(reminder.hidden?tr("Now"):when(startAt));
        if(status.textContent!==text)status.textContent=text;
      };
      section.updatePlan();
      tools.append(reminder,resume);section.append(tools);
    }
    if(!planned && !timers.some(t=>t.done||t.ringing))section.append(H("div",{class:"batch-tools"},add,resume));
    return removable(section,walkName(w),true,()=>{
      walks=walks.filter(item=>item!==w);
      keepWalk();
    });
  }

  // Recipe previews never write to the calculator. Only the explicit Load action does.
  function portions(bake) {
    const {total,pieces}=bake.model;
    const block=H("div",{class:"loaf-parts"+(pieces>6?" compact":"")});
    block.style.setProperty("--columns",pieces===2 || pieces===4?2:3);
    // Divide in whole scale units so the displayed pieces add up to the batch.
    const scale=BK.mass==="oz"?100:1;
    const units=Math.round(BK.weight(total)*scale);
    for(let i=0;i<pieces;i++){
      const id="loaf-"+i;
      const weight=(Math.floor(units/pieces)+(i<units%pieces?1:0))/scale;
      const label=scale===1?BK.g(weight):BK.loc(weight)+" oz";
      const part=btn("",()=>{
        if(bake.checked.includes(id))bake.checked=bake.checked.filter(k=>k!==id);
        else bake.checked.push(id);
        part.setAttribute("aria-pressed",String(bake.checked.includes(id)));
        saveWalks();
      },{"aria-pressed":String(bake.checked.includes(id)),"aria-label":(i+1)+" / "+pieces+" · "+label});
      part.append($("#identity .mark").cloneNode(true),H("b",{text:label}));
      block.append(part);
    }
    return block;
  }
  function ingredients(bake,onChange){
    const block=H("div",{class:"ingredients"});
    for(const part of bake.model.parts){
      const id=part.id;
      const row=btn(tr(part.label),()=>{
        if(bake.checked.includes(id))bake.checked=bake.checked.filter(k=>k!==id);
        else bake.checked.push(id);
        row.setAttribute("aria-pressed",String(bake.checked.includes(id)));
        onChange();
      },{class:"weigh","aria-pressed":String(bake.checked.includes(id))});
      row.prepend(H("span",{class:"weigh-mark","aria-hidden":"true"}));
      // Preview contact immediately. Only a click commits, so a scroll never checks an item.
      row.addEventListener("pointerdown",e=>{
        if(e.isPrimary && e.button===0)row.classList.add("touching");
      });
      const release=()=>row.classList.remove("touching");
      for(const event of ["pointerup","pointercancel","pointerleave"])row.addEventListener(event,release);
      row.append(H("b",{text:partWeight(part)}));
      block.append(row);
      const metric=smallYeast(part);
      if(metric)block.append(H("small",{class:"fine-weight",text:(BK.mass==="oz"?metric+" · ":"")+tr("Use a precision scale.")}));
    }
    const sum=line(tr("Total dough"),H("b",{text:BK.g(bake.model.total)}));
    sum.classList.add("sum");
    block.append(sum);
    return block;
  }
  // Session drafts follow a particular saved recipe and exact quantities, never another batch.
  const drafts=new Map();
  function draftKey(snap,saved){
    const model=Dough.recipeModel(snap);
    return JSON.stringify([saved?.id,snap.mode,model.pieces,model.parts,model.pizza?.proof]);
  }
  function draftFor(key){
    try{return drafts.get(key)||JSON.parse(sessionStorage.getItem("bake:draft:"+key))}catch{return null}
  }
  function storeDraft(key,value){
    if(value)drafts.set(key,value);else drafts.delete(key);
    try{
      if(value)sessionStorage.setItem("bake:draft:"+key,JSON.stringify(value));
      else sessionStorage.removeItem("bake:draft:"+key);
    }catch{}
  }
  $("#drawer").addEventListener("recipe-applied",e=>{
    const {s,name,room}=e.detail;
    Dough.recipes.useShared({snap:s,name,room,imported:true,source:newBakeId()});
  });
  function previewRecipe(saved,immediate=false){
    if(closing || sheet.open)return;
    const source=saved?.snap||BakePages.snapshot();
    const replay=saved && !saved.id?saved:null;
    if(replay)saved=null;
    const snap={mode:source.mode,[source.mode]:source[source.mode]};
    const model=Dough.recipeModel(snap);
    let key=draftKey(snap,saved)+(replay?"-"+replay.source:"");
    const draft=draftFor(key)||replay;
    model.room=draft?.room??saved?.room??replay?.room??DEFAULT_ROOM_C;
    const preview={snap,model,checked:draft?.checked||[],target:draft?.target||null,oven:draft?.oven||null};
    const suggested=saved?.name||replay?.name||BakePages.type(snap)+" · "+(model.pizza?
      model.pieces+" × "+BK.g(Dough.portion(model)):BK.g(model.parts[0].g));
    const input=H("input",{maxlength:40,class:"recipe-name",value:draft?.name||suggested,"aria-label":tr("Recipe name")});
    const recipeName=()=>input.value.trim()||suggested;
    const head=line(H("h2",{text:l("Recept","Recipe")}),btn("",dismiss,{class:"leave","aria-label":l("Zapri","Close")}));
    head.classList.add("sheet-head");
    const note=H("small",{class:"saved-date",role:"status"});
    const saveButton=btn(tr("Save"),()=>saveRecipe());
    const copy=btn(tr("Save as copy"),()=>saveRecipe(true),{class:"save-copy"});
    const share=btn("",()=>BakeRecipes.share(snap,recipeName(),model.room));
    const reset=btn(tr("Reset draft"),()=>{
      storeDraft(key,null);
      input.value=saved?.name||suggested;
      model.room=saved?.room??replay?.room??DEFAULT_ROOM_C;
      preview.checked=[];
      preview.target=null;
      preview.oven=null;
      temperature.replaceWith(temperature=roomControl());
      weights.replaceWith(weights=ingredients(preview,remember));
      schedule.replaceWith(schedule=planner(preview,remember));
      schedule.recalculate();
      refresh();renderMethod();
    },{class:"reset-draft"});
    function refresh(){
      const same=saved?.name===recipeName() && (saved.room??DEFAULT_ROOM_C)===model.room;
      saveButton.textContent=same?tr("Saved"):saved?tr("Update recipe"):tr("Save");
      saveButton.disabled=same;
      const edited=saved && !same;
      note.textContent=same?(Dough.recipes.persistent()?BakePages.stamp(saved.at):tr("Saved for this session")):
        edited?tr("Unsaved changes")+"\n"+tr("Saved version")+" · "+saved.name+" · "+BK.temp(saved.room??DEFAULT_ROOM_C):"";
      copy.hidden=!edited;
      share.textContent=tr(same?"Share saved recipe":"Share draft");
      reset.hidden=!preview.checked.length && !preview.target && !preview.oven && input.value===(saved?.name||suggested) &&
        model.room===(saved?.room??replay?.room??DEFAULT_ROOM_C);
    }
    function remember(){
      const changes={};
      if(input.value!==(saved?.name||suggested))changes.name=input.value;
      if(model.room!==(saved?.room??replay?.room??DEFAULT_ROOM_C))changes.room=model.room;
      if(preview.checked.length)changes.checked=preview.checked;
      if(preview.target)changes.target=preview.target;
      if(preview.oven)changes.oven=preview.oven;
      storeDraft(key,Object.keys(changes).length?changes:null);
      refresh();
    }
    function saveRecipe(asCopy=false){
      let name=recipeName();
      if(asCopy && name===saved.name){
        const names=new Set(Dough.recipes.list().map(r=>r.name));
        let n=2;
        while(names.has(name))name=recipeName().slice(0,32)+" · "+n++;
      }
      saved=(!asCopy && saved && Dough.recipes.update(saved.id,name,snap,model.room))||Dough.recipes.save(name,snap,model.room);
      storeDraft(key,null);
      key=draftKey(snap,saved);
      input.value=name;
      remember();
      return saved;
    }
    input.oninput=remember;
    input.onkeydown=e=>{
      if(e.key==="Enter" && !e.isComposing){
        e.preventDefault();
        input.blur();
        if(!saved && !saveButton.disabled)saveRecipe();
      }
    };
    function syncSaved(e){
      if(!saved || (e.key!==null && e.key!=="dough-ratio-assistant:recipes:v1"))return;
      const latest=Dough.recipes.list().find(r=>r.id===saved.id);
      if(!latest || !Dough.recipes.matches(latest.snap,snap)){
        storeDraft(key,null);
        saved=null;
        key=draftKey(snap,null)+"-detached-"+newBakeId();
      }else saved=latest;
      remember();
    }
    addEventListener("storage",syncSaved);
    const detach=()=>removeEventListener("storage",syncSaved);
    sheet.addEventListener("close",detach,{once:true});
    refresh();
    head.insertBefore(reset,head.lastChild);
    const actions=line(saveButton,share,copy);
    actions.classList.add("recipe-tools");
    const identity=H("div",{class:"recipe-identity"},input,H("small",{text:BakePages.describe(snap)}),note,actions);
    const method=H("ol",{class:"guide"});
    function renderMethod(){
      method.replaceChildren();
      const steps=planSteps(model);
      for(const [i,s] of steps.entries()){
        const item=H("li",{class:"chosen"});
        const heading=H("div",{class:"step-title"},stepIcon(s.label),H("b",{text:(i+1)+". "+s.title}),H("small",{text:s.caption}));
        item.append(heading);
        appendDirections(item,s,{...model,timeline:steps});
        method.append(item);
      }
    }
    let schedule=planner(preview,remember);
    let weights=ingredients(preview,remember);
    let temperature;
    function roomControl(){
      return BK.roomChoice(model,()=>{remember();renderMethod();schedule.recalculate()});
    }
    temperature=roomControl();
    renderMethod();
    function startGuide(){
      // Starting a batch must not overwrite an existing recipe's kitchen settings.
      detach();
      const recipe=saved||saveRecipe();
      storeDraft(key,null);
      const names=new Set(walks.map(walkName));
      for(const timer of list)if(timer.batch)names.add(timer.batch);
      let name=recipeName(), n=2;
      while(names.has(name))name=recipeName().slice(0,34)+" · "+n++;
      const bake={...preview,id:newBakeId(),startedAt:preview.target?null:Date.now(),entered:Date.now(),recipeId:recipe.id,name,index:0};
      walks.unshift(bake);
      sheet.classList.remove("recipe-view");
      BakePages.go("timer-page");
      $("#timer-page").scrollTop=0;
      openWalk(bake);
    }
    if(immediate){startGuide();return}
    const beginBake=btn(l("Začni vodeno peko","Start guided bake"),startGuide,{class:"primary",id:"guided"});
    bindStationaryTap(beginBake);
    const body=H("div",{class:"walk-body"},identity,temperature,schedule,H("h3",{text:l("Sestavine","Ingredients")}),
      weights,H("h3",{text:l("Postopek","Method")}),method);
    sheet.classList.add("walk","recipe-view");
    sheet.replaceChildren(head,body,H("div",{class:"walk-nav"},timingCue(preview),beginBake));
    sheet.setAttribute("aria-label",l("Recept","Recipe"));
    openSheet();
    sheet.scrollTop=0;
  }
  bindStationaryTap($("#view-recipe"));
  $("#view-recipe").onclick=()=>previewRecipe(BakePages.savedRecipe());
  $("#drawer").addEventListener("preview",e=>previewRecipe(e.detail));

  function appendDirections(item,s,model,previewRoot=null){
    const scene=s.fold?"fold":s.label==="Basket"?"poke":model.mode==="pizza" && s.label==="Bake"?"stretch":null;
    if (scene) item.append(methodClip(scene,l,false,previewRoot));
    let copy=instructions(s,model);
    if(walk && !previewRoot && s.label==="Autolyse")copy=l(
      "Zmešaj moko in vodo. Z dna sklede poberi še zadnje suhe koščke moke. Skledo pokrij in pusti počivati na sobni temperaturi.",
      "Mix the flour and water. Scrape the bottom of the bowl to work in any dry patches. Cover and rest at room temperature.");
    if(walk && !previewRoot && s.label==="Mix")copy=model.mode==="sourdough"?l(
      "Po testu razporedi aktivne droži in dodaj sol. Z mokro roko stiskaj in prepogibaj testo, dokler se droži ne porazdelijo enakomerno. Zdaj se začne prvo vzhajanje.",
      "Spread the active starter over the dough and add the salt. With a wet hand, squeeze and fold until the starter is evenly mixed in. Bulk fermentation starts now."):
      l("Zmešaj vse štiri sestavine. Gneti, dokler ni testo gladko. Če se lepi na roke, jih rahlo zmoči.",
        "Mix all four ingredients. Knead until smooth. If the dough sticks to your hands, dampen them slightly.");
    if(s.label==="Bake" && model.pizza)copy=oven(model)+"\n\n"+copy;
    if(s.roomRise){
      const room=model.room==null?"":BK.temp(model.room);
      copy+="\n\n"+(room?
        l("Čas pri "+room+" je ocena. Če je testo hladnejše od prostora, bo morda potrebovalo več časa.",
          "The time at {0} is an estimate. Dough cooler than the room may need longer.",room):
        l("Čas je okviren. Toplo testo vzhaja hitreje, hladno počasneje.",
          "Timing is a guide. Warm dough rises faster, cool dough more slowly."));
    }
    item.append(H("p",{text:copy}));
  }
  function suggestedSteps() {
    const model=workingModel(), ids=[];
    if (model.mode==="sourdough") ids.push("step:Autolyse");
    for (const step of model.timeline) {
      if (step.fold) ids.push("fold:Rest");
      if (step.label==="Rest" || step.label==="Chill") ids.push("step:"+step.label);
    }
    return [...ids,"step:Proof","step:Bake"];
  }
  function instructions(step,model) {
    const pizza=model.mode==="pizza", sd=model.mode==="sourdough" || model.pizza?.yeastType==="sourdough";
    const g=id=>partWeight(model.parts.find(p=>p.id===id));
    const cold=model.timeline.findIndex(s=>s.fridge);
    switch(step.label) {
      case "Autolyse":return l(
        `Zmešaj samo ${g("flour")} moke in ${g("water")} vode. Z dna sklede poberi še zadnje suhe koščke moke. Skledo pokrij in pusti počivati na sobni temperaturi.\n\nMed počitkom moka vpije vodo in testo se lažje razteza.`,
        "Mix just {0} flour and {1} water. Scrape the bottom of the bowl to work in any dry patches. Cover and rest at room temperature.\n\nAs the flour absorbs the water, the dough becomes easier to stretch.",g("flour"),g("water"));
      case "Mix": {
        const flour=g("flour"), water=g("water"), salt=g("salt"), leaven=g(sd?"starter":"yeast");
        if (model.mode==="sourdough") return l(
          `Po avtolizi razporedi po testu ${leaven} aktivnih droži in dodaj ${salt} soli. Z mokro roko stiskaj in prepogibaj testo, dokler v njem ni več prog droži.\n\nZ dodatkom droži se začne prvo vzhajanje. V koraku »Počitek« zaženi časovnik.`,
          "After the autolyse, spread {0} active starter over the dough and sprinkle on {1} salt. With a wet hand, squeeze and fold the dough until no streaks of starter remain.\n\nBulk fermentation starts when you add the starter. Start the timer in the Rest step.",leaven,salt);
        return l(
          `Zmešaj ${flour} moke, ${water} vode, ${leaven} ${sd?"aktivnih droži":"instant kvasa"} in ${salt} soli. Gneti, dokler ni testo gladko. Če se lepi na roke, jih rahlo zmoči.`,
          "Mix {0} flour, {1} water, {2} {3} and {4} salt. Knead until smooth. If the dough sticks to your hands, dampen them slightly.",flour,water,leaven,sd?tr("active starter"):tr("instant yeast"),salt);
      }
      case "Rest":
        if (step.fold) return l(
          "Z eno roko pridrži skledo. Z drugo, mokro roko sezi pod rob testa. Počasi ga dvigni in zapogni čez sredino. Obrni skledo za četrt obrata. V eni seriji prepogni vse štiri strani.\n\nMed serijami testo pokrij. Ko drži obliko, ga pusti vzhajati. Ob robu sklede poišči mehurčke.",
          "Steady the bowl with one hand. Slide your other wet hand under the dough, lift the edge and fold it across the centre. Turn the bowl a quarter turn and repeat on the other three sides to complete one set.\n\nCover between sets. Once the dough holds its shape, leave it to rise. Look for bubbles along the sides of the bowl.");
        return cold>=0 && cold<model.timeline.indexOf(step)?
          l("Pokrito testo vzemi iz hladilnika in ga pusti na sobni temperaturi. Ko se ogreje, bo mehkejše in ga bo lažje razdeliti.",
            "Take the covered dough out of the fridge. Let it warm up at room temperature until it feels soft and easy to divide."):
          l("Skledo pokrij in na zunanji strani označi višino testa. Pusti ga vzhajati na sobni temperaturi. Ko opazno naraste in se ob rahlem premiku sklede zatrese, je pripravljeno za oblikovanje.",
            "Cover the bowl and mark the dough level on the outside. Let it rise at room temperature. When it has grown noticeably and jiggles as you move the bowl, it’s ready to shape.");
      case "Basket":return l(
        "Robove testa zapogni proti sredini. Hlebec obrni in ga nežno povleci k sebi, da se površina napne. Položi ga s spojem navzgor v pomokano košarico in pokrij.\n\nS pomokanim prstom rahlo pritisni v testo. Če se takoj poravna, naj še vzhaja. Ko se vdolbinica počasi vrača in ostane plitva sled, je čas za peko.",
        "Fold the edges towards the centre. Turn the loaf over and gently pull it towards you to tighten the surface. Place it seam up in a floured basket and cover.\n\nPress lightly with a floured finger. If the dough springs straight back, give it longer. When it comes back slowly and a shallow dent remains, it’s ready to bake.");
      case "Chill":return sd?
        l("Hlebčke razporedi v posodo s prostorom med njimi, da se med vzhajanjem ne sprimejo. Dobro pokrij in postavi v hladilnik.","Space the balls apart in a container so they can expand without sticking together. Cover tightly and refrigerate."):
        l("Testo prestavi v posodo, v kateri bo imelo dovolj prostora za vzhajanje. Dobro jo pokrij in postavi v hladilnik, da se na testu ne naredi skorjica.","Put the dough in a container with room to rise. Cover tightly to keep the surface soft and refrigerate.");
      case "Divide":if(!pizza) {
        const mass=BK.g(Dough.portion(model));
        return l(`Testo zvrni na rahlo pomokan pult. S strgalom ga razdeli na ${model.pieces} ${model.pieces===2?"dela":model.pieces<5?"dele":"delov"}. Vsak naj tehta približno ${mass}. Kose nežno zaokroži, pokrij in pusti počivati 15 minut. Nato oblikuj vsak hlebec posebej.`,
          "Turn the dough onto a lightly floured counter. Use a scraper to divide it into {0} pieces of about {1} each. Round them gently, cover and rest for 15 minutes. Shape each loaf separately.",model.pieces,mass);
      }
      return l(
        `Testo razdeli na porcije (${model.pieces} × ${BK.g(Dough.portion(model))}). Robove vsake porcije spodvihaj in spodaj stisni skupaj. Z dlanjo jo v majhnih krogih povaljaj po pultu, da nastane gladek hlebček. Hlebčke pokrij.`,
        "Portion the dough ({0} × {1}). Tuck the edges under and pinch the seam closed. Cup your hand around each piece and roll it in small circles on the counter until smooth. Cover the balls.",model.pieces,BK.g(Dough.portion(model)));
      case "Double":return l(
        "Pokrite hlebčke pusti na sobni temperaturi, da približno podvojijo prostornino. Če se testo pri raztegovanju krči nazaj, ga spet pokrij in mu daj še malo časa.",
        "Leave the balls covered at room temperature until roughly doubled. If the dough springs back as you stretch it, cover it again and give it a little longer.");
      case "Bake":return pizza?l(
        "Na pomokani površini s konicami prstov potiskaj zrak od sredine proti robu. Pusti ozek rob nedotaknjen, da se rob med peko napihne.\n\nPico obloži in peci, dokler rob ne porjavi. Privzdigni jo in preveri, ali je zapečena tudi spodaj.",
        "On a floured surface, press outwards from the centre with your fingertips. Leave a narrow rim untouched so the rim can puff up.\n\nAdd toppings and bake until the rim browns. Lift an edge to check the underside has browned too."):
        l("Pečico segrej na "+BK.temp(235)+". Hlebec zvrni na papir za peko, da bo spoj spodaj. Z ostrim rezilom ga po dolžini zareži, da se bo med peko tam odprl.\n\nPeci približno 45 minut. Pred rezanjem naj se kruh na rešetki povsem ohladi.",
          "Preheat the oven to {0}. Turn the loaf onto baking paper, seam down. Score lengthwise with a sharp blade to give it room to expand.\n\nBake for about 45 minutes. Cool completely on a rack before slicing.",BK.temp(235));
    }
  }
  function openSheet() {
    if (!sheet.open) {
      sheet.showModal();
      sheet.style.transform="translateY(100%)";
      slide("translateY(0)",300);
      previewTimer=setInterval(()=>{
        sheet.querySelector(".edit")?.updateFinish();
        sheet.querySelector(".planner")?.recalculate();
      },15000);
    }
  }
  function begin(id) {
    openSheet();
    sheet.classList.remove("walk");
    matching=walk?[]:Dough.recipes.matchingRecipes();
    if(!walk && Dough.recipes.imported())matching.unshift(Dough.recipes.imported());
    timerRecipe=matching[0];
    draft=timerRecipe?.name||"";
    allSteps=false;
    const steps=suggestedSteps();
    select(id || (steps[0]==="step:Chill"?"step:Chill":"step:Rest"));
  }
  function create(id,total,count,confirmed=false) {
    if(!confirmed && walk && timerFor(walk,id)){
      const owner=walk;
      return confirmAction(tr("Start another timer for this step?"),tr("Start"),()=>{
        if(owner===walk && sheet.open && selected===id)create(id,total,count,true);
      });
    }
    let key=id, n=1;
    while (find(key)) key=id+"@"+(++n);
    let batch=walk?walkName(walk):draft.trim();
    const matches=list.filter(t=>phase(t.id)===id && Dough.recipes.matches(recipeOf(t),workingSnap()));
    const base=batch||BakePages.type(workingSnap());
    let suffix=2;
    while (!walk && matches.some(t=>(t.batch||base)===(batch||base))) batch=base.slice(0,34)+" "+suffix++;
    // Bake identity travels with the recipe through Android alarms, folds and reminders.
    const snapshot=workingSnap();
    const meta=walk?{bakeId:walk.id,bakeName:walkName(walk),startedAt:walk.startedAt}:
      {recipeId:timerRecipe?.id};
    start(key,total,count,1,batch,JSON.stringify({...snapshot,...meta}));
  }
  const formatTime = n => new Date(n).toLocaleTimeString(BK.lang,{hour:"2-digit",minute:"2-digit"});
  const btn = (text,onclick,attrs={}) => H("button",{type:"button",text,onclick,...attrs});
  const line = (...nodes) => H("div",{class:"line"},...nodes);
  const priority=t=>t.ringing||t.done?(t.muted?3:t.repeatAt?1:0):2;
  const ordered = () => list.slice().sort((a,b)=>priority(a)-priority(b)||a.end-b.end);
  let selected = null, minutes = 0, rounds = 3;
  function defaultMinutes(id,model){
    const step=planSteps(model).find(s=>s.timer===id);
    if(step?.estimate!=null)return step.estimate;
    if(step?.hours)return step.hours*60;
    return id==="step:Bake" && model.mode==="pizza"?10:phases[id][3];
  }
  function select(id) {
    durationEdited=false;
    selected = id;
    minutes=defaultMinutes(id,workingModel());
    render();
    sheet.scrollTop=0;
  }
  function start(id,total,count=1,round=1,batch="",recipe="") {
    if (phone) {
      if (window.BakePermissions?.needed(() => start(id,total,count,round,batch,recipe),total)) return;
      if (!phone.schedule(id,total,sl(),count,batch,recipe)) return;
    } else {
      const [kind,step] = phase(id).split(":");
      list = list.filter(t=>t.id!==id);
      list.push({id,kind,step,total,end:Date.now()+total,count,round,batch,recipe,interval:total});
      save();
    }
    // Later rounds use the same timer, but must not move the first pizza.
    if(walk?.model.pizza && phase(id)==="step:Bake" && planSteps(walk.model)[walk.index-1]?.label==="Bake"){
      if(!walk.firstPizzaAt || walk.firstPizzaAt>Date.now()){
        walk.firstPizzaAt=Date.now()+total;
        saveWalks();
      }
    }
    selected=null; expanded=null; draft="";
    if(!phone && !walk)overview();
    tick();
    if (walk && sheet.open) {walkStep(walk.index);return}
    if (sheet.open) dismiss();
    BakePages.go("timer-page");
    $("#timer-page").scrollTop=0;
  }
  function stop(t) {
    if (phone) phone.stop(t.id);
    else { list=list.filter(x=>x!==t); save(); }
    tick();
    render();
  }
  function finish(ms) {
    const end = new Date(ms);
    const day = end.toDateString()===new Date().toDateString()?"":end.toLocaleDateString(BK.lang,{weekday:"short"})+" ";
    return day+formatTime(end);
  }
  function editor(id) {
    const card = H("div",{class:"edit"});
    const picks = H("div",{class:"picks"});
    const dough=workingSnap();
    const presets=id==="step:Rest" && dough.mode==="instant" ? [30,60,90,120] :
      id==="step:Bake" && dough.mode==="pizza" ? [5,8,10,15] : phases[id][2];
    const field = (label,max) => H("input",{type:"text",inputmode:"numeric",maxlength:2,"aria-label":label,
      onfocus:e=>e.target.select(),oninput:e=>{
        const f=e.target;
        f.value=f.value.replace(/\D/g,"").slice(0,2);
        if (+f.value>max) f.value=max;
        durationEdited=true;
        minutes=+hours.value*60 + +mins.value;
        refresh();
      },onblur:()=>fill()});
    const hours=field(l("Ure","Hours"),72), mins=field(l("Minute","Minutes"),59);
    const fold=id==="fold:Rest";
    const hint=H("p");
    const suggested=()=>planSteps(workingModel()).find(s=>s.timer===id)?.estimate;
    let estimate=suggested();
    card.updateRecipe=()=>{
      estimate=suggested();
      if(!durationEdited && estimate!=null)minutes=estimate;
      fill();
    };
    const go=btn("",()=>create(id,minutes*60000,fold?rounds:1),{class:"primary"});
    card.updateFinish=()=>{ if (card.isConnected) refresh(); };
    function refresh() {
      scale.style.setProperty("--shift",-(minutes/unit*12)+"px");
      scale.setAttribute("aria-valuenow",minutes);
      scale.setAttribute("aria-valuetext",dur(minutes*60000));
      go.disabled=minutes<1 || minutes>4320;
      go.textContent=go.disabled?l("Izberi čas do 72 ur","Choose up to 72 hours"):
        l("Zaženi","Start")+"  ·  "+l("konec ","ends ")+finish(Date.now()+minutes*60000);
      hint.textContent=estimate?l("Ocena pri ","Estimate at ")+BK.temp(workingModel().room)+" · "+dur(estimate*60000):
        fold && rounds>1 ? l("Po vsaki seriji potrdi začetek naslednjega intervala.","Confirm each set to start the next interval.") :
        id==="step:Autolyse"?l("Zmešaj moko in vodo ter pusti testo počivati.","Mix the flour and water, then let the dough rest.") :
        id==="step:Bake" && workingSnap().mode!=="pizza" ? l("Kruh peci pri "+BK.temp(235)+".","Bake the bread at {0}.",BK.temp(235)) :
        id==="step:Chill"?l("Za testo, ki vzhaja v hladilniku.","For dough proofing in the fridge."):"";
      hint.hidden=!hint.textContent;
      [...picks.children].forEach((b,i)=>b.setAttribute("aria-pressed",String(presets[i]===minutes)));
    }
    function fill() {
      hours.value=p2(Math.floor(minutes/60)); mins.value=p2(minutes%60); refresh();
    }
    for (const n of presets) picks.append(btn(n%60?n+" min":n/60+" h",()=>{durationEdited=true;minutes=n;fill()}));
    const scale=H("div",{class:"scale",role:"slider",tabindex:0,"aria-label":l("Trajanje","Duration"),"aria-valuemin":1,"aria-valuemax":4320});
    const unit=id==="step:Chill"?30:id==="step:Bake"?1:5;
    let drag;
    function adjust(value) {
      const next=Math.max(1,Math.min(4320,value));
      if (next!==minutes) { durationEdited=true;minutes=next; fill(); BK.tick("duration",minutes); }
    }
    scale.onpointerdown=e=>{
      if (!e.isPrimary || e.button!==0) return;
      scale.setPointerCapture(e.pointerId);
      drag={x:e.clientX,initial:minutes};
    };
    scale.onpointermove=e=>{
      if (!drag || !scale.hasPointerCapture(e.pointerId)) return;
      adjust(drag.initial+Math.round((e.clientX-drag.x)/12)*unit);
    };
    scale.onlostpointercapture=()=>drag=null;
    scale.onkeydown=e=>{
      if (!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) return;
      e.preventDefault();adjust(minutes+(["ArrowUp","ArrowRight"].includes(e.key)?unit:-unit));
    };
    card.append(picks,H("div",{class:"digits"},hours,"h",mins,"min"),scale);
    if (fold) {
      const qty=H("b");
      const fewer=btn("−",()=>change(-1)),more=btn("+",()=>change(1));
      function change(by){
        rounds=Math.max(1,Math.min(6,rounds+by));
        fewer.disabled=rounds===1;
        more.disabled=rounds===6;
        qty.textContent=rounds;
        if(by)BK.tick("balls",rounds);
        refresh();
      }
      const control=line(l("Serije pregibov","Sets of folds"),line(fewer,qty,more));
      control.classList.add("quantity"); card.append(control); change(0);
    }
    fill();
    card.append(hint,go);
    return card;
  }
  function recipeOf(t) {
    try { return t.recipe?JSON.parse(t.recipe):null; } catch { return null; }
  }
  let pinnedAlarm=null;
  function respond(t,action){
    if(action===-2)pinnedAlarm=t.id;
    else if(t.id===pinnedAlarm)pinnedAlarm=null;
    if(phone){phone.respond(t.id,t.end,action);return}
    if(action===0){stop(t);return}
    delete t.repeatAt;
    delete t.soundingSince;
    if(action===-2)t.muted=true;
    else {
      if(action===-1)t.round++;
      t.total=action===-1?t.interval:action*60000;
      t.end=Date.now()+t.total;
      t.done=t.muted=false;
    }
    save();tick();overview();
  }
  function alarmCard(t) {
    const snap=recipeOf(t), pizza=snap?.mode==="pizza";
    const fold=t.kind==="fold", more=fold && t.round<t.count;
    const card=H("section",{class:"alarm-card"+(t.muted?" quiet":t.repeatAt?" waiting":""),"data-id":t.id});
    const batch=snap?.bakeName||t.batch|| (snap?BakePages.type(snap):"");
    if(batch)card.append(H("b",{class:"alert-batch",text:batch}));
    const label=H("div",{class:"alarm-label"},H("i"),t.id==="test"?l("Alarm","Alarm"):phaseLabel(t));
    if(t.muted)label.append(H("span",{text:l("Utišano","Silenced")}));
    else if(t.repeatAt)label.append(H("span",{text:BK.tr("Next reminder")+" "+new Date(t.repeatAt).toLocaleTimeString(BK.lang,{hour:"2-digit",minute:"2-digit"})}));
    const titles={
      "fold:Rest":l("Prepogni testo","Fold the dough"),
      "step:Autolyse":l("Dodaj droži in sol","Add starter and salt"),
      "step:Chill":l("Vzemi testo iz hladilnika","Take the dough out of the fridge"),
      "step:Rest":pizza?l("Oblikuj hlebčke","Shape the dough balls"):l("Preveri testo","Check the dough"),
      "step:Proof":pizza?l("Raztegni testo","Stretch the dough"):l("Preveri vzhajanje","Check the rise"),
      "step:Bake":pizza?l("Preveri pico","Check the pizza"):l("Preveri kruh","Check the bread")
    };
    const heading=t.title||titles[phase(t.id)]||title(t.id);
    card.append(label,H("h3",{text:heading}));
    if(phase(t.id)==="step:Autolyse" && snap?.mode==="sourdough" && snap.sourdough){
      const amounts=H("div",{class:"alarm-amounts"});
      for(const p of Dough.recipeModel(snap).parts.filter(p=>p.id==="starter"||p.id==="salt"))
        amounts.append(line(tr(p.label),H("b",{text:BK.g(p.g)})));
      card.append(amounts);
    }
    const actions=H("div",{class:"alarm-actions"});
    if(!t.muted)actions.append(btn(l("Utišaj","Silence"),()=>respond(t,-2),{class:"silence"}));
    const clip=t.clip||(!phone && (fold?"fold":t.step==="Proof"?(pizza?"stretch":"poke"):null));
    if(clip)card.append(methodClip(clip,l,true));
    const instruction=t.instruction || (fold?l("Z mokro roko dvigni rob testa in ga zapogni čez sredino. Ponovi še na drugih treh straneh.",
      "Lift one edge with a wet hand and fold it over the centre. Repeat on the other three sides."):"");
    if(instruction)card.append(H("p",{text:instruction}));
    const next=more?l("Naslednji pregib","Next fold")+" · "+dur(t.interval):t.next;
    if(next && (more || phase(t.id)!=="step:Autolyse"))card.append(H("strong",{text:next}));
    const owner=walks.find(w=>w.id===snap?.bakeId);
    if(owner && !more){
      const steps=planSteps(owner.model);
      const ix=steps.findIndex(s=>s.timer===phase(t.id));
      const following=steps[ix+1];
      if(ix>=0 && following && owner.index===ix+1){
        actions.append(btn(l("Naprej","Next")+" · "+following.short,()=>{
          respond(t,0);
          openWalk(owner);
          walkStep(ix+2);
        },{class:"continue-step"}));
      }
    }
    const reminders=H("div",{class:"later"});
    for(const n of [5,10,15])reminders.append(btn(n+" min",()=>respond(t,n)));
    card.append(H("small",{text:l("Ponovno me opomni čez","Remind me in")}),reminders);
    card.append(actions);
    card.append(btn(fold?tr("Fold done"):l("Zaključi časovnik","Stop timer"),()=>respond(t,more?-1:0),{class:"complete"}));
    if(more)card.append(btn(l("Končaj pregibe","End folds"),()=>respond(t,0),{class:"end-folds"}));
    return card;
  }
  function active(t,grouped=false) {
    if(t.ringing || t.done)return alarmCard(t);
    const card=H("div",{class:"active","data-id":t.id});
    const confirmStop = e => {
      const b=e.currentTarget;
      if (b.dataset.confirm) return stop(t);
      b.dataset.confirm="1"; b.textContent=l("Res?","Sure?");
      setTimeout(()=>{delete b.dataset.confirm;b.textContent=tr("Stop")},3000);
    };
    const action=btn(tr("Stop"),confirmStop);
    const snap=recipeOf(t);
    const details=btn("",()=>{
      expanded=expanded===t.id?null:t.id;
      for(const row of running.querySelectorAll(".active")){
        const show=row.dataset.id===expanded;
        if(show===row.classList.contains("expanded"))continue;
        row.classList.toggle("expanded",show);
        row.querySelector(".details").setAttribute("aria-expanded",String(show));
        row.querySelector(".timer-tools").inert=!show;
        const stopButton=row.querySelector("[data-confirm]");
        if(stopButton){delete stopButton.dataset.confirm;stopButton.textContent=tr("Stop")}
      }
    },{class:"details","aria-expanded":String(expanded===t.id)});
    const label=H("div",{class:"label"},H("b",{text:phaseLabel(t)}),H("small",{text:finish(t.end)}));
    if(grouped && t.batch && t.batch!==snap?.bakeName)label.prepend(H("small",{text:t.batch}));
    details.append(label,H("output"));
    card.append(details,H("progress",{max:t.total,value:0}));
    const open=expanded===t.id;
    card.classList.toggle("expanded",open);
    const extend=btn("+5 min",()=>{
      if (phone) {
        if (window.BakePermissions?.needed(() => extend.click(),0)) return;
        if (!phone.extend(t.id)) {extend.textContent=l("Ni podaljšano","Not extended");return}
      } else { t.end+=300000;t.total+=300000;save() }
      tick(); render();
    });
    const extra=phone?btn(l("V Uri","Clock"),()=>clock(t.id,t.end-Date.now())):
      btn(tr("Add to calendar"),()=>calendar(t));
    const actions=H("div",{class:"actions"},extend,extra,action);
    card.append(H("div",{class:"timer-tools",inert:!open},H("div",{},actions)));
    return card;
  }
  function clock(id,ms) {
    if (ms>86400000) alert(l("V Uri nastavi čas ročno.","Set this duration manually in Clock."));
    else phone.clock(id,ms);
  }
  function refreshPlans(){
    for(const card of running.querySelectorAll(".bake-card"))card.updatePlan?.();
  }
  let planRefresh;
  function overview() {
    const groups=new Map(walks.map(w=>[w.id,{walk:w,timers:[]}]));
    const other=new Map();
    const sorted=ordered();
    const pin=sorted.find(t=>t.id===pinnedAlarm && (t.done||t.ringing));
    if(!pin)pinnedAlarm=null;
    if(pin && pin.muted){
      sorted.splice(sorted.indexOf(pin),1);
      const firstQuiet=sorted.findIndex(t=>priority(t)!==0);
      sorted.splice(firstQuiet<0?sorted.length:firstQuiet,0,pin);
    }
    for(const t of sorted){
      const snap=recipeOf(t);
      const group=groups.get(snap?.bakeId);
      if(group){group.timers.push(t);continue}
      // Preserve remaining timers when their guide or original recipe is removed.
      const key=snap?.bakeId || JSON.stringify([t.batch,snap]);
      if(!other.has(key))other.set(key,{snap,name:snap?.bakeName||t.batch,timers:[]});
      other.get(key).timers.push(t);
    }
    const cards=[...groups.values()].sort((a,b)=>(a.timers[0]?.end??Infinity)-(b.timers[0]?.end??Infinity))
      .map(g=>bakeCard(g.walk,g.timers));
    for(const {snap,name,timers} of other.values()){
      const section=H("section",{class:"bake-card standalone"});
      if(name||snap)section.append(H("b",{text:name||BakePages.type(snap)}));
      if(snap)section.append(H("small",{class:"composition",text:BakePages.describe(snap)}));
      for(const t of timers)section.append(active(t,!!snap?.bakeId));
      cards.push(section);
    }
    if (!cards.length) cards.push(H("div",{class:"empty"},hub.querySelector("svg").cloneNode(true),
      H("p",{text:l("Ni aktivnih časovnikov.","No active timers.")}),
      btn(l("Začni vodeno peko","Start guided bake"),()=>previewRecipe(BakePages.savedRecipe(),true),{class:"empty-guide"})));
    // Keep an alert with its own recipe, even when it is a standalone timer.
    const rank=card=>card.querySelector(".alarm-card:not(.quiet,.waiting)")?0:card.querySelector(".alarm-card.waiting")?1:
      pin && [...card.querySelectorAll(".alarm-card")].some(el=>el.dataset.id===pin.id)?1:card.querySelector(".active")?2:3;
    cards.sort((a,b)=>rank(a)-rank(b));
    if(groups.size && other.size && cards.slice(groups.size).every(c=>c.classList.contains("standalone"))){
      cards.splice(groups.size,0,H("h3",{text:tr("Other timers")}));
    }
    clearInterval(planRefresh);
    if(cards.some(c=>c.updatePlan))planRefresh=setInterval(()=>{
      if(!document.hidden && !$("#timer-page").inert)refreshPlans();
    },15000);
    running.replaceChildren(...cards,btn("+ "+l("Dodaj časovnik","Add timer"),()=>begin(),{class:"primary add"}));
    if (!phone) running.append(H("p",{text:l("Za opomnike pusti stran odprto. Za bujenje uporabi alarm v telefonu.","Keep this page open for reminders. Use your phone alarm to wake up.")}));
    paint();
  }
  function render() {
    if (!sheet.open || !selected) {overview();return}
    const heading=H("h2",{text:l("Nov časovnik","New timer")});
    const header=line(heading);
    if(walk)header.prepend(btn("‹ "+l("Vodena peka","Guided bake"),()=>walkStep(walk.index),{class:"guide-back"}));
    header.classList.add("sheet-head");
    sheet.replaceChildren(header);
    const snap=workingSnap();
    const context=H("div",{class:"dough-context"});
    if(walk)context.append(H("b",{text:walkName(walk)}));
    context.append(BakePages.type(snap)+" · "+BakePages.describe(snap));
    sheet.append(context);
    if(!walk){
      const placeholder=l("Ime testa (neobvezno)","Batch name (optional)");
      function rename(name,recipe=matching.find(r=>r.name===name.trim())){
        draft=name;
        if(recipe!==timerRecipe){
          timerRecipe=recipe;
          sheet.querySelector(".edit").updateRecipe();
        }
      }
      const input=H("input",{class:"batch",maxlength:40,placeholder,"aria-label":placeholder,value:draft,oninput:e=>rename(e.target.value)});
      sheet.append(input);
      const recent=H("div",{class:"recent"});
      const names=new Set(matching.map(r=>r.name));
      const extraNames=new Set(ordered().filter(t=>t.batch && !names.has(t.batch) &&
        !recipeOf(t)?.bakeId && Dough.recipes.matches(recipeOf(t),snap)).map(t=>t.batch));
      if(matching.length+extraNames.size>1 || !matching.length){
        for(const recipe of matching){
          const duplicate=matching.some(r=>r!==recipe && r.name===recipe.name);
          const label=recipe.name+(duplicate?" · "+BK.temp(recipe.room??DEFAULT_ROOM_C):"");
          recent.append(btn(label,()=>{input.value=recipe.name;rename(input.value,recipe)}));
        }
        for(const batch of extraNames)recent.append(btn(batch,()=>{input.value=batch;rename(batch)}));
      }
      if (recent.children.length) sheet.append(recent);
    }
    const choices=H("div",{class:"phases"});
    const suggested=suggestedSteps();
    const extra=Object.keys(phases).filter(id=>!suggested.includes(id));
    function drawChoices() {
      choices.replaceChildren();
      const ids=allSteps?[...suggested,...extra]:suggested;
      for (const id of ids) choices.append(btn(title(id),()=>select(id),{"data-phase":id,"aria-pressed":String(id===selected)}));
      if (extra.length) choices.append(btn(allSteps?l("Predlagani","Suggested"):l("Vsi koraki","All steps"),()=>{
        allSteps=!allSteps;
        if (!allSteps && extra.includes(selected)) select("step:Rest");
        else drawChoices();
      },{class:"more-steps","aria-expanded":String(allSteps)}));
    }
    drawChoices();
    sheet.append(choices,editor(selected));
    if (phone) {
      const opts=H("div",{class:"options"},btn(l("Alarmi in preizkus","Alarms & test"),()=>BakePermissions.open()));
      if (selected) opts.append(btn(l("Odpri v Uri","Open in Clock"),()=>clock(selected,minutes*60000)));
      sheet.append(opts);
    } else sheet.append(H("p",{text:l("Pusti stran odprto. Za bujenje uporabi alarm v telefonu.","Keep this page open. Use your phone alarm to wake up.")}));
    paint();
  }
  function timerFor(w,id){
    return ordered().find(t=>phase(t.id)===id && recipeOf(t)?.bakeId===w.id);
  }
  function paint() {
    const now=Date.now(), first=ordered()[0];
    const left=t=>t.done||t.ringing?tr("Done"):fmt(t.end-now);
    hub.classList.toggle("running",!!first);
    hub.classList.toggle("long",!!first && left(first).length>5);

    // A timer takes precedence. Multiple bakes have no single step to show.
    const active=first?[]:walks.filter(w=>!isPlanned(w));
    let badge="",description="";
    if(first){
      badge=left(first);
      description=list.length+" · "+name(first)+" "+badge;
    }else if(active.length===1){
      const w=active[0],step=w.index+1,total=planSteps(w.model).length+1;
      badge=step+"/"+total;
      description=walkName(w)+" · "+l("Korak ","Step ")+step+l(" od "," of ")+total;
    }else if(active.length){
      badge="×"+active.length;
      description=BK.tr("Bakes in progress")+" · "+active.length;
    }
    hub.classList.toggle("has-progress",!!active.length);
    const indicator=hub.querySelector("span");
    if(indicator.textContent!==badge)indicator.textContent=badge;
    hub.setAttribute("aria-label",l("Peka","Baking")+(description?" · "+description:""));
    const status=sheet.querySelector(".walk-status");
    if(walk && status){
      for(const button of sheet.querySelectorAll("[data-live]")){
        const t=timerFor(walk,button.dataset.live);
        button.classList.toggle("live",!!t);
        button.nextElementSibling.hidden=!!t;
        button.querySelector("span").textContent=t?phaseLabel(t)+" · "+left(t)+" ›":button.dataset.label;
      }
      const timers=ordered().filter(t=>recipeOf(t)?.bakeId===walk.id);
      const t=timers[0];
      status.hidden=!t || (timers.length===1 && [...sheet.querySelectorAll("[data-live]")].some(b=>b.dataset.live===phase(t.id)));
      if(t)status.textContent=phaseLabel(t)+" · "+left(t)+(timers.length>1?"  +"+(timers.length-1):"")+" ›";
    }
    for (const card of running.querySelectorAll(".active")) {
      const t=find(card.dataset.id);
      if (!t) continue;
      card.querySelector("output").textContent=left(t);
      card.querySelector("progress").value=Math.max(0,t.end-now);
    }
  }
  if(phone)addEventListener("bake-timers",tick);
  let lastBeep=0;
  function tick() {
    let changed=false;
    if (phone) {
      const next=nativeTimers();
      changed=JSON.stringify(next)!==JSON.stringify(list);
      list=next;
    } else {
      const now=Date.now();
      for(const t of list)if(now>=t.end){
        if(t.muted || t.repeatAt>now)continue;
        if(!t.done || t.repeatAt){
          t.done=true;t.soundingSince=now;delete t.repeatAt;changed=true;
        }
        const since=t.soundingSince??t.end;
        const seconds=BK.ringSeconds===-300?30:BK.ringSeconds;
        if(seconds && now-since>=seconds*1000){
          if(BK.ringSeconds===-300){
            if(now>=since+300000)t.soundingSince=now;
            else t.repeatAt=since+300000;
          }else t.muted=true;
          changed=true;
        }
      }
      if(changed)save();
      if(list.some(t=>t.done && !t.muted && !t.repeatAt)){
        if(now-lastBeep>=4000){BK.ring();lastBeep=now}
      }else if(lastBeep){BK.hush();lastBeep=0}
    }
    const done=ordered().find(t=>(t.done||t.ringing)&&!t.muted);
    const banner=$("#tdone");
    const key=done?JSON.stringify([done.id,name(done),BK.lang]):"";
    const previous=banner.dataset.timer;
    if (previous!==key) {
      banner.dataset.timer=key;
      if(!done)banner.replaceChildren();
      else banner.replaceChildren(H("strong",{text:name(done)}),btn(l("Odpri časovnike","View timers"),()=>focusTimer(done.id)));
    }
    banner.hidden=!done || !$("#timer-page").inert;
    const alert=sheet.querySelector(".sheet-alert");
    if(alert && (alert.dataset.key!==key || !done))alert.remove();
    if(sheet.open && done && !sheet.querySelector(".sheet-alert")){
      const jump=btn(name(done)+"  ›",()=>focusTimer(done.id),{class:"sheet-alert","data-key":key});
      sheet.querySelector(".sheet-head")?.append(jump);
    }
    if (changed) {
      sheet.querySelector(".planner")?.recalculate();
      overview();
      if(done && !sheet.open && !$("#timer-page").inert && key!==previous){
        [...running.querySelectorAll(".alarm-card")].find(el=>el.dataset.id===done.id)?.scrollIntoView({block:"nearest"});
      }
    }
    paint();
    if (!list.length) { clearInterval(timer); timer=0; }
    else if (!timer) timer=setInterval(tick,1000);
  }
  // Keep the dialog modal until the slide finishes so the release cannot
  // activate a calculator control underneath it.
  let motion, drag, closing=false;
  function slide(to,ms,finish) {
    const from=getComputedStyle(sheet).transform;
    motion?.cancel();
    sheet.style.transform=to;
    motion=sheet.animate([{transform:from},{transform:to}],{
      duration:ms,easing:closing?"cubic-bezier(.4,0,.8,.55)":"cubic-bezier(.2,.8,.2,1)"
    });
    motion.onfinish=()=>{ motion=null; finish?.(); };
  }
  function dismiss() {
    if (!sheet.open || closing) return;
    drag=null;
    closing=true;
    sheet.classList.add("leaving");
    slide("translateY(100%)",200,()=>{
      sheet.close();
      sheet.style.transform="";
      sheet.classList.remove("leaving");
      closing=false;
    });
  }
  function grab(e,point) {
    const header=e.target.closest(".sheet-head");
    if (closing || e.target.closest("input,[role=slider]") || (!header && sheet.scrollTop>0) ||
        point.clientY<sheet.getBoundingClientRect().top) return;
    drag={x:point.clientX,y:point.clientY,last:0,time:e.timeStamp,speed:0,active:false};
  }
  function move(e,point) {
    if (!drag) return;
    const dy=point.clientY-drag.y;
    if (!drag.active) {
      if (Math.max(Math.abs(dy),Math.abs(point.clientX-drag.x))<6) return;
      if (dy<0 || dy<Math.abs(point.clientX-drag.x) || !e.cancelable) { drag=null; return; }
      drag.active=true;
      motion?.cancel();
    }
    if (e.cancelable) e.preventDefault();
    const y=Math.max(0,dy);
    drag.speed=(y-drag.last)/Math.max(1,e.timeStamp-drag.time);
    drag.last=y;
    drag.time=e.timeStamp;
    sheet.style.transform="translateY("+y+"px)";
  }
  function release(e,cancel=false) {
    const d=drag;
    drag=null;
    if (!d?.active) return;
    if (e.cancelable) e.preventDefault();
    const flick=d.last>32 && d.speed>0.6 && e.timeStamp-d.time<100;
    if (!cancel && (flick || d.last>Math.min(130,sheet.offsetHeight*.24))) dismiss();
    else slide("translateY(0)",210);
  }
  sheet.addEventListener("touchstart",e=>{
    if (e.touches.length===1) grab(e,e.touches[0]);
    else release(e,true);
  },{passive:true});
  sheet.addEventListener("touchmove",e=>move(e,e.touches[0]),{passive:false});
  sheet.addEventListener("touchend",release,{passive:false});
  sheet.addEventListener("touchcancel",e=>release(e,true));
  sheet.addEventListener("pointerdown",e=>{
    if (e.pointerType==="touch" || e.button!==0 || !e.target.closest(".sheet-head") || e.target.closest("button")) return;
    grab(e,e);
    if (drag) sheet.setPointerCapture(e.pointerId);
  });
  sheet.addEventListener("pointermove",e=>{ if (e.pointerType!=="touch") move(e,e); });
  sheet.addEventListener("pointerup",e=>{ if (e.pointerType!=="touch") release(e); });
  sheet.addEventListener("pointercancel",e=>{ if (e.pointerType!=="touch") release(e,true); });
  function sheetBack(){
    if(walk && selected)walkStep(walk.index);
    else dismiss();
  }
  sheet.addEventListener("cancel",e=>{e.preventDefault();sheetBack()});
  let previewTimer;
  sheet.addEventListener("close",()=>{clearInterval(previewTimer);selected=null;walk=null;sheet.classList.remove("walk","recipe-view");sheet.setAttribute("aria-label","Bake")});
  $("#timer-page").addEventListener("page-open",()=>{
    if(!running.childElementCount)overview();
    else {refreshPlans();paint()}
  });
  document.querySelectorAll(".page").forEach(page=>page.addEventListener("page-open",()=>{
    if(page.id!=="timer-page" && pinnedAlarm){pinnedAlarm=null;overview()}
    $("#tdone").hidden=page.id==="timer-page" || !list.some(t=>(t.done||t.ringing)&&!t.muted);
  }));
  sheet.addEventListener("click",e=>{
    const rect=sheet.getBoundingClientRect();
    if (e.target===sheet && (e.clientY<rect.top || e.clientX<rect.left || e.clientX>rect.right)) dismiss();
  });

  walkLabels();
  BK.onChange(()=>{walkLabels();render();paint()});
  addEventListener("storage",e=>{
    if(!phone && e.key===KEY){list=read();tick();overview();sheet.querySelector(".planner")?.recalculate()}
    if(e.key!==walkKey || !canSave)return;
    walks=readWalks();
    if(walk){
      const updated=walks.find(w=>w.id===walk.id);
      if(!updated){$("#finish-choice").close();$("#choice-sheet").close();$("#meal-picker").close();walk=null;dismiss()}
      else {
        if(walk.index!==updated.index)$("#finish-choice").close();
        const roomChanged=walk.model.room!==updated.model.room;
        const changed=roomChanged || walk.target!==updated.target || JSON.stringify(walk.oven)!==JSON.stringify(updated.oven) || walk.index!==updated.index || JSON.stringify(walk.checked)!==JSON.stringify(updated.checked);
        // Keep the model captured by the picker attached even on unrelated storage events.
        const notes=sheet.querySelector(".bake-notes textarea");
        if(notes && updated.notes!==walk.notes)notes.value=updated.notes||"";
        Object.assign(walk,{...updated,model:Object.assign(walk.model,updated.model)});
        walks[walks.indexOf(updated)]=walk;
        if(changed && sheet.open && !closing){
          if(!selected){
            $("#choice-sheet").close();$("#meal-picker").close();
            walkStep(walk.index,false);
          }else if(roomChanged)sheet.querySelector(".edit")?.updateRecipe();
        }
      }
    }
    overview();
  });
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden)return;
    tick();
    refreshPlans();
    // Background tabs can miss the planned start while intervals are suspended.
    if(sheet.open)sheet.querySelector(".planner")?.recalculate();
  });
  function focusTimer(id){
    for(const dialog of document.querySelectorAll("dialog[open]"))if(dialog!==sheet)dialog.close();
    if(sheet.open)dismiss();
    BakePages.go("timer-page");
    const target=[...running.querySelectorAll("[data-id]")].find(el=>el.dataset.id===id);
    if(target)target.scrollIntoView({block:"center"});
    else $("#timer-page").scrollTop=0;
  }
  // Keep one history entry while an overlay is visible. Back dismisses the
  // topmost layer and leaves a running bake on its own tab.
  function installBackNavigation(){
    const layers=[];
    const native=window.BakeAndroid?.pickerOpen;
    let leaving=false;
    const token=history.state?.bakeOverlay || newBakeId();
    const ours=()=>history.state?.bakeOverlay===token;
    function sync(){
      if(native){phone.pickerOpen(!!layers.length);return}
      if(leaving)return;
      if(layers.length && !ours()){
        try{history.pushState({bakeOverlay:token},"")}catch{}
      }
      else if(!layers.length && ours()){
        leaving=true;
        history.back();
      }
    }
    function back(){
      const top=layers.at(-1);
      if(!top)return;
      if(top!==sheet){top.close();return}
      sheetBack();
    }
    function observe(dialog){
      if(dialog.open)layers.push(dialog);
      new MutationObserver(()=>{
        const i=layers.indexOf(dialog);
        if(i!==-1)layers.splice(i,1);
        if(dialog.open)layers.push(dialog);
        sync();
      }).observe(dialog,{attributes:true,attributeFilter:["open"]});
    }
    document.querySelectorAll("dialog").forEach(observe);
    sync();
    if(native)window.closeBakePicker=back;
    else addEventListener("popstate",()=>{
      if(leaving){leaving=false;sync();return}
      if(ours() || !layers.length)return;
      back();
      if(!closing && layers.at(-1)?.open)sync();
    });
  }
  function incoming() {
    const route=location.hash.match(/^#timers(?:\/(.+))?$/);
    if(route){history.replaceState(null,"",location.pathname+location.search);tick();focusTimer(route[1])}
  }
  addEventListener("hashchange",incoming);
  // recipes.js registers its dialog after this script.
  document.addEventListener("DOMContentLoaded",installBackNavigation,{once:true});
  tick(); incoming();
})();
