// Jourdan: maisons.js. Houses list: compact filter bar, cards, detail sheet.
// Data: data/houses.json (structured, language-neutral fields) merged with journey-data.js by house-model.js.
(function () {
  "use strict";
  const J = window.Jourdan, UI = window.HouseUI;
  const $ = (s, r = document) => r.querySelector(s);
  const grid = $("#hGrid"), empty = $("#hEmpty"), form = $("#filters");
  const naBoxPrice = $("#naBoxPrice"), naGridPrice = $("#naGridPrice");
  const naBoxOther = $("#naBoxOther"), naGridOther = $("#naGridOther");
  if (!grid || !window.HouseModel) return;
  const el = UI.el, t = (k, v) => J.t(k, v);
  const clean = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  let M = null, models = [], cards = [];
  const st = { name: "", country: "", rMin: null, rMax: null, pMin: null, pMax: null, feats: [], proc: false, dl: false, sort: "price-asc" };
  let filterDefs = [];   // which "More filters" exist (only those with enough data)

  // ---- which filters have enough data? (>= 25% of the houses)
  function defineFilters() {
    const n = models.length, pct = (c) => c / n;
    const cov = {
      rooms: models.filter((m) => m.rooms).length,
      price: models.filter((m) => m.s && m.s.lowestPrice != null).length,
      features: models.filter((m) => m.s && m.s.featureChips.length).length,
      process: models.filter((m) => m.s && m.s.hasApplicationProcess).length,
      deadline: models.filter((m) => m.s && m.s.deadline).length,
      natPercent: models.filter((m) => m.raw.fields.nationalityPercent && m.raw.fields.nationalityPercent.value != null).length,
      available: 0
    };
    filterDefs = [];
    const hidden = [];
    [["rooms", "f.rooms"], ["price", "f.price"], ["features", "f.features"], ["process", "f.process"], ["deadline", "f.deadline"], ["natPercent", "f.natPercent"], ["available", "f.available"]].forEach(([id, label]) => {
      const share = pct(cov[id]);
      if (share >= 0.25 && id !== "natPercent" && id !== "available") filterDefs.push(id); else hidden.push(id + " (" + cov[id] + "/" + n + ")");
    });
    window.JOURDAN_FILTER_COVERAGE = { shown: filterDefs, hidden, counts: cov };
  }

  function judge(m) {
    let no = false, naPrice = false, naOther = false, natMatch = false;
    if (st.name && !clean(m.name).includes(st.name)) { no = true; }
    // nationality filter: exact national-house match sorts to top; all other houses still shown
    if (!no && st.country) {
      natMatch = m.route.type === "national" && m.route.countries.includes(st.country);
    }
    const inR = (v, lo, hi) => (lo == null || v >= lo) && (hi == null || v <= hi);
    if (!no && (st.rMin != null || st.rMax != null)) {
      if (!m.rooms) naOther = true; else if (!inR(m.rooms.value, st.rMin, st.rMax)) no = true;
    }
    if (!no && (st.pMin != null || st.pMax != null)) {
      if (!m.s || m.s.lowestPrice == null) naPrice = true; else if (!inR(m.s.lowestPrice, st.pMin, st.pMax)) no = true;
    }
    if (!no && st.feats.length) {
      if (!m.s || !m.s.roomTypes.length) naOther = true; else if (!st.feats.every((k) => m.s.featureChips.includes(k))) no = true;
    }
    if (!no && st.proc && !(m.s && m.s.hasApplicationProcess)) no = true;
    if (!no && st.dl && !(m.s && m.s.deadline)) no = true;
    if (naPrice) naOther = false; // price na takes priority in display
    return { no, naPrice, naOther, natMatch };
  }
  const activeNames = () => { const n = []; if (st.country) n.push(t("f.nat")); if (st.rMin != null || st.rMax != null) n.push(t("f.rooms")); if (st.pMin != null || st.pMax != null) n.push(t("f.price")); if (st.feats.length) n.push(t("f.features")); return n; };

  function readForm() {
    const num = (id) => { const v = $(id).value.trim(); return v === "" ? null : Number(v); };
    st.name = clean($("#fName").value.trim());
    st.country = $("#fCountry").value;
    st.sort = $("#fSort") ? $("#fSort").value : "price-asc";
    if ($("#fRoomsMin")) { st.rMin = num("#fRoomsMin"); st.rMax = num("#fRoomsMax"); }
    if ($("#fPriceMin")) { st.pMin = num("#fPriceMin"); st.pMax = num("#fPriceMax"); }
    st.feats = [...document.querySelectorAll("#featList input:checked")].map((i) => i.value);
    st.proc = !!($("#fProc") && $("#fProc").checked);
    st.dl = !!($("#fDl") && $("#fDl").checked);
  }

  function sortComparator() {
    const lo = (m) => (m.s && m.s.lowestPrice != null) ? m.s.lowestPrice : null;
    if (st.sort === "price-desc") return (a, b) => { const pa = lo(a), pb = lo(b); return (pa == null) - (pb == null) || (pb - pa) || a.name.localeCompare(b.name); };
    if (st.sort === "alpha") return (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    return (a, b) => { const pa = lo(a), pb = lo(b); return (pa == null) - (pb == null) || (pa - pb) || a.name.localeCompare(b.name); }; // price-asc default
  }

  let shownN = 0;
  function applyFilters() {
    readForm();
    let shown = 0, naPrice = 0, naOther = 0;
    const visibleMain = [], visibleNaPrice = [], visibleNaOther = [];
    const natMatchSet = new Set();
    models.forEach((m, i) => {
      const j = judge(m), c = cards[i];
      c.main.hidden = true; c.naPrice.hidden = true; c.naOther.hidden = true;
      if (j.no) return;
      if (j.natMatch) natMatchSet.add(i);
      if (j.naPrice) { visibleNaPrice.push(i); naPrice++; }
      else if (j.naOther) { visibleNaOther.push(i); naOther++; }
      else { visibleMain.push(i); shown++; }
    });
    // Nationality-matched houses first; within each group sort by the chosen comparator
    const cmp = sortComparator();
    visibleMain.sort((a, b) => (natMatchSet.has(a) ? 0 : 1) - (natMatchSet.has(b) ? 0 : 1) || cmp(models[a], models[b]));
    visibleMain.forEach((i) => { cards[i].main.hidden = false; grid.appendChild(cards[i].main); });
    visibleNaPrice.sort((a, b) => cmp(models[a], models[b]));
    visibleNaPrice.forEach((i) => { cards[i].naPrice.hidden = false; naGridPrice.appendChild(cards[i].naPrice); });
    visibleNaOther.sort((a, b) => cmp(models[a], models[b]));
    visibleNaOther.forEach((i) => { cards[i].naOther.hidden = false; naGridOther.appendChild(cards[i].naOther); });
    const na = naPrice + naOther;
    shownN = shown;
    naBoxPrice.hidden = naPrice === 0;
    naBoxOther.hidden = naOther === 0;
    if (naPrice) $("#naWhyPrice").textContent = t("na.why.price", { count: naPrice });
    if (naOther) $("#naWhyOther").textContent = t("na.why", { count: naOther });
    empty.hidden = shown + na !== 0;
    grid.hidden = shown === 0;
    $("#hCount").textContent = t("f.result", { count: shown }) + (na ? " · " + t("f.resultNa", { count: na }) : "");
    $("#showBtn").textContent = t("f.show", { count: shown });
    const active = !!(st.name || st.country || st.rMin != null || st.rMax != null || st.pMin != null || st.pMax != null || st.feats.length || st.proc || st.dl);
    $("#fReset").disabled = !active; $("#fReset2").disabled = !active;
  }

  // ---- draw (runs again after a language change; filter values are kept)
  function buildMore() {
    const body = $("#moreBody"); body.textContent = "";
    const rangeGroup = (id, label, hintKey) => {
      const g = el("fieldset", "fgroup"); g.appendChild(el("legend", "", label));
      const r = el("div", "range");
      r.appendChild(el("input", "input", null, { type: "number", id: "f" + id + "Min", min: "0", inputmode: "numeric", placeholder: t("f.min"), "aria-label": label + ": " + t("f.min") }));
      r.appendChild(el("span", "", "–", { "aria-hidden": "true" }));
      r.appendChild(el("input", "input", null, { type: "number", id: "f" + id + "Max", min: "0", inputmode: "numeric", placeholder: t("f.max"), "aria-label": label + ": " + t("f.max") }));
      g.appendChild(r); return g;
    };
    if (filterDefs.includes("rooms")) body.appendChild(rangeGroup("Rooms", t("f.rooms")));
    if (filterDefs.includes("price")) body.appendChild(rangeGroup("Price", t("f.price")));
    if (filterDefs.includes("features")) {
      const g = el("fieldset", "fgroup"); g.appendChild(el("legend", "", t("f.features")));
      const w = el("div", "checks", null, { id: "featList" });
      ["private_bathroom", "kitchen", "wifi", "fridge", "desk", "balcony", "accessible"].forEach((k) => {
        if (models.filter((m) => m.s && m.s.featureChips.includes(k)).length < 3) return;
        const lab = el("label", "check"); lab.appendChild(el("input", "", null, { type: "checkbox", value: k })); lab.appendChild(el("span", "", t("chip." + k))); w.appendChild(lab);
      });
      g.appendChild(w); body.appendChild(g);
    }
    if (filterDefs.includes("process") || filterDefs.includes("deadline")) {
      const g = el("fieldset", "fgroup"); g.appendChild(el("legend", "", t("f.other")));
      const w = el("div", "checks");
      if (filterDefs.includes("process")) { const lab = el("label", "check"); lab.appendChild(el("input", "", null, { type: "checkbox", id: "fProc" })); lab.appendChild(el("span", "", t("f.process"))); w.appendChild(lab); }
      if (filterDefs.includes("deadline")) { const lab = el("label", "check"); lab.appendChild(el("input", "", null, { type: "checkbox", id: "fDl" })); lab.appendChild(el("span", "", t("f.deadline"))); w.appendChild(lab); }
      g.appendChild(w); body.appendChild(g);
    }
    // restore state
    const set = (id, v) => { const e = $(id); if (e && v != null) e.value = v; };
    set("#fRoomsMin", st.rMin); set("#fRoomsMax", st.rMax); set("#fPriceMin", st.pMin); set("#fPriceMax", st.pMax);
    document.querySelectorAll("#featList input").forEach((i) => { i.checked = st.feats.includes(i.value); });
    if ($("#fProc")) $("#fProc").checked = st.proc; if ($("#fDl")) $("#fDl").checked = st.dl;
    $("#moreBtn").hidden = !body.children.length;
  }
  function buildCountries() {
    const sel = $("#fCountry"), keep = st.country;
    sel.textContent = "";
    sel.appendChild(el("option", "", t("f.natAny"), { value: "" }));
    M.countries.map((c) => ({ c, n: J.countryName(c) })).sort((a, b) => a.n.localeCompare(b.n, J.lang())).forEach((x) => sel.appendChild(el("option", "", x.n, { value: x.c })));
    sel.value = keep || "";
  }
  function buildSort() {
    const sel = $("#fSort"); if (!sel) return;
    const keep = st.sort;
    sel.textContent = "";
    [["price-asc", t("f.sort.priceLow")], ["price-desc", t("f.sort.priceHigh")], ["alpha", t("f.sort.alpha")]].forEach(([v, label]) => sel.appendChild(el("option", "", label, { value: v })));
    sel.value = keep || "price-asc";
  }
  function draw() {
    if (!M) return;
    grid.textContent = ""; naGridPrice.textContent = ""; naGridOther.textContent = "";
    cards = models.map((m) => ({ main: UI.card(m, UI.openDetail), naPrice: UI.card(m, UI.openDetail), naOther: UI.card(m, UI.openDetail) }));
    cards.forEach((c, i) => { c.main.id = "h-" + models[i].id; c.naPrice.hidden = true; c.naOther.hidden = true; grid.appendChild(c.main); naGridPrice.appendChild(c.naPrice); naGridOther.appendChild(c.naOther); });
    $("#hSub").textContent = t("houses.sub", { count: models.length });
    buildCountries(); buildSort(); buildMore(); applyFilters();
  }

  function jumpToHash() {
    const m = /^#h-(.+)$/.exec(location.hash);
    if (!m) return;
    const mm = models.find((x) => x.id === decodeURIComponent(m[1]));
    if (mm) UI.openDetail(mm, null);
  }

  // ---- panel for "More filters": inline on desktop, bottom sheet on phones
  let backdrop = null;
  const mq = window.matchMedia("(max-width: 799px)");
  function setMore(open) {
    const p = $("#morePanel"), b = $("#moreBtn");
    p.hidden = !open; b.setAttribute("aria-expanded", String(open));
    b.firstElementChild.textContent = t(open && !mq.matches ? "f.less" : "f.more");
    if (backdrop) { backdrop.remove(); backdrop = null; document.body.classList.remove("noscroll"); }
    if (open && mq.matches) {
      backdrop = el("div", "sheetback sheetback--filters"); backdrop.addEventListener("click", () => setMore(false));
      document.body.appendChild(backdrop); document.body.classList.add("noscroll");
      const first = p.querySelector("input"); if (first) first.focus();
    }
  }

  function wire() {
    form.addEventListener("input", applyFilters);
    form.addEventListener("change", applyFilters);
    form.addEventListener("submit", (e) => e.preventDefault());
    form.addEventListener("reset", () => { Object.assign(st, { name: "", country: "", rMin: null, rMax: null, pMin: null, pMax: null, feats: [], proc: false, dl: false, sort: "price-asc" }); setTimeout(() => { buildSort(); applyFilters(); }, 0); });
    $("#moreBtn").addEventListener("click", () => setMore($("#morePanel").hidden));
    $("#moreX").appendChild(J.icon("close"));
    $("#moreX").addEventListener("click", () => { setMore(false); $("#moreBtn").focus(); });
    $("#showBtn").addEventListener("click", () => { setMore(false); $("#moreBtn").focus(); });
    $("#emptyReset").addEventListener("click", () => form.reset());
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#morePanel").hidden && mq.matches) { setMore(false); $("#moreBtn").focus(); } });
    mq.addEventListener("change", () => setMore(false));
    window.addEventListener("hashchange", jumpToHash);
  }

  function load() {
    $("#hLoading").hidden = false; $("#hError").hidden = true;
    return fetch("data/houses.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then((D) => {
      M = window.HouseModel.build(window.JOURNEY_DATA, D);
      models = M.houses; window.JOURDAN_HOUSES = M;
      defineFilters(); wire(); draw();
      $("#hLoading").hidden = true; form.hidden = false;
      jumpToHash();
    }).catch((e) => { console.error(e); $("#hLoading").hidden = true; $("#hError").hidden = false; });
  }

  let started = false;
  J.init(() => { if (!started) { started = true; load(); } else { draw(); buildSort(); const mb = $("#moreBtn"); if (mb) mb.firstElementChild.textContent = t($("#morePanel").hidden ? "f.more" : "f.less"); } });
})();
