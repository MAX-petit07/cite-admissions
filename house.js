// Jourdan: house.js. Vertical timeline for house.html?id=SLUG (signed-in people only).
// Steps: Requirements, Documents, Apply, Review, Answer. General CIUP steps (official, ciup-verified-info.md) plus what is
// really known for THIS house (route, deadline, contact). Missing = "Not published for this house". Nothing is invented.
// Every visible word comes from the language files; house names, emails and the original-text block stay as published.
(function () {
  "use strict";
  const J = window.Jourdan, UI = window.HouseUI, t = (k, v) => J.t(k, v);
  const $ = (id) => document.getElementById(id);
  const el = UI.el, link = UI.link;
  const APPLY_EN = "https://www.ciup.fr/en/apply-for-accommodation/";
  const FORM = "https://bienvenue.ciup.fr/questionnaire/";
  let house = null, openIdx = -1, sheet = null, opener = null;

  // ---------- the five steps (data only; words come from t())
  function steps(m) {
    const s = m.s || {};
    const apply = { key: "apply", timing: s.deadline ? t("hs.time.deadline", { date: J.fmtDayMonth(s.deadline.day, s.deadline.month, s.deadline.year) }) : null };
    return [
      { key: "req", timing: null },
      { key: "docs", timing: null },
      apply,
      { key: "review", timing: null },
      { key: "answer", timing: t("hs.time.answer") }
    ];
  }
  const na = (m) => { const p = el("p", "dl__na"); p.append(t("hs.na") + " "); p.appendChild(link(t("detail.seeOfficial") + " ↗", m.ciupUrl)); return p; };

  // ---------- detail of one step: short bullets, max ~120 words
  function detail(m, st) {
    const box = el("div", "sd");
    const ul = el("ul", "sd__list");
    const li = (txt) => { const x = el("li", "", txt); ul.appendChild(x); return x; };
    const extra = el("div", "sd__extra");
    if (st.key === "req") {
      li(t("hs.req.1")); li(t("hs.req.2")); li(t("hs.req.3"));
      if (m.extraConditions.length) li(t("hs.req.extra"));
      box.appendChild(ul);
      extra.appendChild(link(t("hs.req.profiles") + " →", "eligibility.html", "sd__link", false));
    } else if (st.key === "docs") {
      li(t("hs.docs.1")); li(t("hs.docs.2")); li(t("hs.docs.3"));
      box.appendChild(ul);
      if (!m.documents.length) extra.appendChild(na(m));
      extra.appendChild(link(t("hs.docs.open"), "documents.html?id=" + encodeURIComponent(m.id), "btn btn--light btn--sm", false));
    } else if (st.key === "apply") {
      li(t("hs.apply.1")); li(t("hs.apply.2")); li(t("hs.apply.3"));
      const route = m.route.type === "national" ? t("hs.apply.national") : m.route.type === "school" ? t("hs.apply.school") : t("hs.apply.unknown");
      li(route);
      if (m.email) { const x = li(t("hs.apply.contact") + " "); x.appendChild(link(m.email.value, "mailto:" + m.email.value, "", false)); }
      box.appendChild(ul);
      if (m.s && m.s.deadline) extra.appendChild(el("p", "sd__timing", t("hs.time.deadline", { date: J.fmtDayMonth(m.s.deadline.day, m.s.deadline.month, m.s.deadline.year) })));
      else extra.appendChild(na(m));
      extra.appendChild(link(t("hs.apply.form") + " ↗", FORM, "btn btn--light btn--sm"));
    } else if (st.key === "review") {
      li(t("hs.review.1")); li(t("hs.review.2")); li(t("hs.review.3")); li(t("hs.review.4"));
      box.appendChild(ul);
    } else {
      li(t("hs.answer.1")); li(t("hs.answer.2"));
      box.appendChild(ul);
    }
    if (extra.children.length) box.appendChild(extra);
    // original text: only here, only collapsed
    const orig = [];
    if (st.key === "req") m.extraConditions.forEach((c) => orig.push(c.text));
    if (st.key === "docs") m.documents.forEach((d) => orig.push(d.sentence));
    if (st.key === "apply" && m.s && m.s.deadline) orig.push(m.s.deadline.sentence);
    if (orig.length) {
      const d = el("details", "orig"); d.appendChild(el("summary", "", t("detail.orig")));
      const b = el("div", "orig__body", null, { lang: st.key === "req" ? "en" : "fr" });
      orig.forEach((x) => b.appendChild(el("p", "", x)));
      b.appendChild(el("p", "orig__date", t("detail.checked", { date: J.fmtDate(m.checked) })));
      d.appendChild(b); box.appendChild(d);
    }
    box.appendChild(el("p", "srcline sd__src")).appendChild(link(t("hs.source"), st.key === "req" || st.key === "docs" || st.key === "apply" || st.key === "review" || st.key === "answer" ? APPLY_EN : m.ciupUrl));
    return box;
  }

  function openStep(i, from) {
    const list = steps(house); if (i < 0 || i >= list.length) return;
    closeSheet(true);
    openIdx = i; opener = from || opener;
    const st = list[i];
    const back = el("div", "sheetback");
    const sh = el("div", "sheet sheet--step", null, { role: "dialog", "aria-modal": "true", "aria-labelledby": "stepTitle" });
    const bar = el("div", "sheet__bar");
    const bk = el("button", "btn btn--light btn--sm sheet__back", null, { type: "button" });
    bk.appendChild(J.icon("back", "icon icon--dir")); bk.appendChild(el("span", "", t("hs.back")));
    bk.addEventListener("click", () => closeSheet());
    bar.appendChild(bk);
    const nav = el("div", "sheet__nav");
    const pv = el("button", "iconbtn", null, { type: "button", "aria-label": t("hs.prev") }); pv.appendChild(J.icon("back", "icon icon--dir")); pv.disabled = i === 0; pv.addEventListener("click", () => openStep(i - 1));
    const nx = el("button", "iconbtn", null, { type: "button", "aria-label": t("hs.next") }); nx.appendChild(J.icon("arrow", "icon icon--dir")); nx.disabled = i === list.length - 1; nx.addEventListener("click", () => openStep(i + 1));
    nav.appendChild(pv); nav.appendChild(nx); bar.appendChild(nav);
    sh.appendChild(bar);
    const body = el("div", "sheet__content");
    body.appendChild(el("p", "sd__step", t("hs.step", { n: J.fmtNum(i + 1), total: J.fmtNum(list.length) })));
    body.appendChild(el("h2", "sd__title", t("hs." + st.key + ".t"), { id: "stepTitle" }));
    body.appendChild(detail(house, st));
    if (i < list.length - 1) {
      const nextSt = list[i + 1];
      const nb = el("button", "btn btn--mint btn--block sd__next", null, { type: "button" });
      nb.appendChild(el("span", "sd__next-label", t("hs.next") + ":"));
      nb.appendChild(el("strong", "", t("hs." + nextSt.key + ".t")));
      nb.appendChild(J.icon("arrow", "icon icon--dir"));
      nb.addEventListener("click", () => openStep(i + 1, nb));
      body.appendChild(nb);
    }
    sh.appendChild(body);
    back.appendChild(sh); document.body.appendChild(back); document.body.classList.add("noscroll");
    back.addEventListener("mousedown", (e) => { if (e.target === back) closeSheet(); });
    back.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); closeSheet(); return; }
      if (e.key === "Tab") {
        const f = [...sh.querySelectorAll("a[href], button:not([disabled]), summary")].filter((n) => n.offsetParent !== null);
        if (!f.length) return; const a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    });
    sheet = back; bk.focus();
  }
  function closeSheet(silent) {
    if (!sheet) return;
    sheet.remove(); sheet = null; document.body.classList.remove("noscroll");
    if (!silent) { const b = document.querySelector('.vt__btn[data-i="' + openIdx + '"]') || opener; if (b) b.focus(); openIdx = -1; }
  }

  // ---------- page
  function draw() {
    if (!house) return;
    const m = house;
    document.title = "Jourdan · " + m.name;
    $("hPic").textContent = ""; $("hPic").appendChild(UI.pic(m, "pic--sm"));
    $("hName").textContent = m.name;
    $("hBadge").textContent = ""; $("hBadge").appendChild(UI.badge(m));
    const back = $("hBack"); back.textContent = ""; back.appendChild(J.icon("back", "icon icon--dir")); back.appendChild(el("span", "", t("house.back")));
    const off = $("hOfficial"); off.textContent = t("card.official") + " ↗"; off.href = m.ciupUrl;
    const list = steps(m), vt = $("vt"); vt.textContent = "";
    list.forEach((st, i) => {
      const li = el("li", "vt__item" + (i === 0 ? " is-current" : ""));
      const b = el("button", "vt__btn", null, { type: "button", "data-i": String(i) });
      b.appendChild(el("span", "vt__n", J.fmtNum(i + 1), { "aria-hidden": "true" }));
      const tx = el("span", "vt__txt");
      tx.appendChild(el("strong", "", t("hs." + st.key + ".t")));
      tx.appendChild(el("span", "vt__d", t("hs." + st.key + ".d")));
      if (st.timing) tx.appendChild(el("span", "vt__time", st.timing));
      b.appendChild(tx);
      b.appendChild(J.icon("chev", "icon icon--dir vt__chev"));
      b.addEventListener("click", () => openStep(i, b));
      li.appendChild(b); vt.appendChild(li);
    });
    const s = $("startBtn"); s.textContent = t("hs.start"); s.appendChild(J.icon("arrow", "icon icon--dir")); s.href = "documents.html?id=" + encodeURIComponent(m.id);
    if (sheet) openStep(openIdx);
  }

  function gate() {
    const loading = $("houseLoading");
    const id = new URLSearchParams(location.search).get("id") || "";
    const lock = () => { loading.hidden = true; $("houseLocked").hidden = false; };
    if (!window.CiteAuth || !window.CiteAuth.available) { lock(); return; }
    let done = false;
    window.CiteAuth.onChange((s) => {
      if (!s.ready || done) return;
      done = true;
      if (!s.user) { lock(); return; }
      load(id);
    });
    function load(id) {
      loading.hidden = false; $("houseError").hidden = true;
      fetch("data/houses.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then((D) => {
        loading.hidden = true;
        house = window.HouseModel.build(window.JOURNEY_DATA, D).houses.find((h) => h.id === id);
        if (!house) { $("houseMissing").hidden = false; return; }
        $("houseBody").hidden = false; draw();
      }).catch(() => { loading.hidden = true; $("houseError").hidden = false; });
    }
    $("houseRetry").addEventListener("click", () => load(id));
  }
  J.init(() => { draw(); });
  if ($("houseRoot")) J.ready.then(gate);
})();
