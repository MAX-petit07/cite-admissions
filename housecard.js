// Jourdan: housecard.js. Shared house pieces: picture, badge, facts, card, detail sheet.
// Used by maisons.js (list) and plans.js (plan cards). Every visible word comes from t(); all text is set with textContent.
(function () {
  "use strict";
  const J = window.Jourdan, t = (k, v) => J.t(k, v);
  const el = (tag, cls, text, attrs) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (attrs) Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k]));
    return e;
  };
  const link = (text, href, cls, ext) => { const a = el("a", cls || "", text, { href }); if (ext !== false && /^https?:/.test(href)) { a.target = "_blank"; a.rel = "noopener"; } return a; };
  const GENERIC = /^(maison|fondation|residence|résidence|college|collège|de|du|des|la|le|les|l'|d'|et|of|the|des|etudiants|étudiants|international|internationale|universitaire)$/i;

  // ---- picture: the official image only when it is credited and stored; otherwise a designed placeholder with initials
  function tone(id) { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return h % 6; }
  function initials(name) {
    const words = String(name).replace(/[’']/g, "' ").split(/[\s-]+/).map((w) => w.replace(/'$/, "")).filter((w) => w && !GENERIC.test(w));
    const pick = words.length ? words : String(name).split(/\s+/);
    if (pick.length === 1) return pick[0].slice(0, 2).toUpperCase();
    return (pick[0][0] + pick[pick.length - 1][0]).toUpperCase();
  }
  function pic(m, cls) {
    const img = m.raw && m.raw.image;
    const credited = img && img.downloaded && img.credit && img.credit.value;
    const p = el("div", "pic" + (cls ? " " + cls : ""), null, { "data-tone": String(tone(m.id)) });
    if (credited && img.localPath) {
      const i = el("img", "", null, { src: img.localPath, alt: m.name, loading: "lazy", width: "320", height: "200" });
      p.appendChild(i);
      p.appendChild(el("span", "pic__credit", "© CIUP"));
    } else {
      p.appendChild(el("span", "pic__ini", initials(m.name), { "aria-hidden": "true" }));
    }
    return p;
  }

  // ---- badge: National house · Country / School house / Foundation (plus the few other kinds the official list has)
  function badgeText(m) {
    if (m.kind === "holiday-house") return t("badge.holiday");
    if (m.kind === "services-house") return t("badge.services");
    if (m.kind === "virtual-programme") return t("badge.virtual");
    if (m.route.type === "national" && m.route.countries.length) {
      const c = m.route.countries.map((x) => J.countryName(x));
      return t("badge.national", { country: c.length > 2 ? c.slice(0, 2).join(", ") + " +" + (c.length - 2) : c.join(", ") });
    }
    if (m.route.type === "school") return t("badge.school");
    if (/^fondation|^maison de la fondation/i.test(m.name) || /fondation/i.test(m.name)) return t("badge.foundation");
    return t("badge.house");
  }
  function badge(m) { return el("span", "badge", badgeText(m)); }

  // ---- numbers and words
  function priceText(price, period) { return t("price.from" + (period ? "." + period : ""), { price: J.fmtPrice(price) }); }
  function sizeText(sz) { return sz ? t("size.m2", { range: J.fmtRange(sz.min, sz.max) }) : null; }
  const roomName = (k) => t("roomType." + k);
  function deadlineText(d) { return d ? t("card.deadline", { date: J.fmtDayMonth(d.day, d.month, d.year) }) : null; }

  function facts(m) {
    const s = m.s || {};
    const out = [];
    if (m.rooms) out.push(["bed", t("card.rooms", { count: m.rooms.value })]);
    if (m.nationalities) out.push(["people", t("card.nationalities", { count: m.nationalities.value })]);
    if (s.lowestPrice != null) out.push(["euro", priceText(s.lowestPrice, s.lowestPricePeriod)]);
    if (s.deadline) out.push(["cal", deadlineText(s.deadline)]);
    return out;
  }
  function factList(items) {
    const ul = el("ul", "facts");
    items.forEach(([ic, text]) => { const li = el("li", "fact"); li.appendChild(J.icon(ic)); li.appendChild(el("span", "", text)); ul.appendChild(li); });
    return ul;
  }
  function chips(keys, max) {
    const wrap = el("div", "chips");
    keys.slice(0, max).forEach((k) => wrap.appendChild(el("span", "chip", t("chip." + k))));
    if (keys.length > max) wrap.appendChild(el("span", "chip chip--more", "+" + (keys.length - max)));
    return wrap;
  }

  // ---- list card
  function card(m, onView) {
    const c = el("article", "hcard", null, { "data-id": m.id });
    c.appendChild(pic(m));
    const main = el("div", "hcard__main");
    main.appendChild(el("h3", "hcard__name", m.name, { title: m.name }));
    const b = el("div", "hcard__badge"); b.appendChild(badge(m)); main.appendChild(b);
    main.appendChild(factList(facts(m)));
    main.appendChild(chips((m.s && m.s.featureChips) || [], 3));
    c.appendChild(main);
    const btns = el("div", "hcard__btns");
    const v = el("button", "btn btn--mint btn--block", t("card.view"), { type: "button", "aria-label": t("card.view") + ": " + m.name });
    v.addEventListener("click", () => onView(m, v));
    btns.appendChild(v);
    const o = link(t("card.official") + " ↗", m.ciupUrl, "btn btn--light btn--block");
    o.setAttribute("aria-label", t("card.official") + ": " + m.name);
    btns.appendChild(o);
    c.appendChild(btns);
    return c;
  }

  // ---- detail sheet
  let open = null;
  function closeDetail() {
    if (!open) return;
    open.back.remove(); document.body.classList.remove("noscroll");
    const f = open.from; open = null;
    if (/^#h-/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
    if (f && document.contains(f)) f.focus();
  }
  const naLine = (m) => { const d = el("span", "dl__na"); d.append(t("detail.na") + " "); d.appendChild(link(t("detail.seeOfficial") + " ↗", m.ciupUrl)); return d; };
  function row(k, v) { const r = el("div", "dl__row"); r.appendChild(el("span", "dl__k", k)); const d = el("span", "dl__v"); if (typeof v === "string") d.textContent = v; else d.appendChild(v); r.appendChild(d); return r; }

  function detailBody(m) {
    const s = m.s || {}, frag = document.createDocumentFragment();
    const wrapPic = el("div", "sheet__pic"); wrapPic.appendChild(pic(m)); frag.appendChild(wrapPic);
    const top = el("div", "sheet__top");
    top.appendChild(el("h2", "", m.name, { id: "detailTitle" }));
    const b = el("div"); b.appendChild(badge(m)); top.appendChild(b);
    const links = el("div", "sheet__links");
    const tl = link(t("detail.timeline"), "house.html?id=" + encodeURIComponent(m.id), "btn btn--mint btn--block", false);
    const ar = J.icon("arrow", "icon icon--dir"); tl.appendChild(ar);
    links.appendChild(tl);
    links.appendChild(link(t("card.official") + " ↗", m.ciupUrl, "btn btn--light btn--block"));
    top.appendChild(links);
    frag.appendChild(top);

    // at a glance: five rows — when 2+ are unpublished, merge into one note instead of repeating "Not published"
    const g = el("section", "dsec"); g.appendChild(el("h3", "", t("detail.glance")));
    const dl = el("div", "dl");
    const procLink = s.hasApplicationProcess ? (() => { const sp = el("span"); sp.appendChild(link(t("detail.processYes") + " ↗", ((m.apply[0] || m.applyAll[0] || {}).sourceUrl) || m.ciupUrl)); return sp; })() : null;
    const rowDefs = [
      { label: t("detail.rooms"),        val: m.rooms      ? J.fmtNum(m.rooms.value)                                                            : null },
      { label: t("detail.nationalities"),val: m.nationalities ? J.fmtNum(m.nationalities.value)                                                 : null },
      { label: t("detail.deadline"),     val: s.deadline   ? J.fmtDayMonth(s.deadline.day, s.deadline.month, s.deadline.year)                   : null },
      { label: t("detail.process"),      val: procLink },
      { label: t("detail.contact"),      val: m.email      ? link(m.email.value, "mailto:" + m.email.value, "", false)                           : null },
    ];
    const naCount = rowDefs.filter((r) => r.val === null).length;
    rowDefs.forEach((r) => {
      if (r.val !== null) dl.appendChild(row(r.label, r.val));
      else if (naCount < 2) dl.appendChild(row(r.label, naLine(m)));
    });
    if (naCount >= 2) { const p = el("p", "dl__na"); p.append(t("detail.someNa") + " "); p.appendChild(link(t("detail.seeOfficial") + " ↗", m.ciupUrl)); dl.appendChild(p); }
    g.appendChild(dl); frag.appendChild(g);

    // rooms and prices
    const rp = el("section", "dsec"); rp.appendChild(el("h3", "", t("detail.roomsPrices")));
    const types = s.roomTypes || [];
    if (!types.length) { const p = el("p", "dl__na"); p.append(t("detail.na") + " "); p.appendChild(link(t("detail.seeOfficial") + " ↗", m.ciupUrl)); rp.appendChild(p); }
    // House-level price range shown once — CIUP publishes one range per house, not per room type
    const pricedOffers = m.offers.filter((o) => o.min != null);
    if (pricedOffers.length && types.length) {
      const lo = Math.min(...pricedOffers.map((o) => o.min));
      const hi = Math.max(...pricedOffers.map((o) => o.min));
      const ps = [...new Set(pricedOffers.map((o) => o.period).filter(Boolean))];
      const period = ps.length === 1 ? ps[0] : null;
      const nums = lo === hi ? J.fmtPrice(lo) : J.fmtPrice(lo) + "–" + J.fmtPrice(hi);
      const range = period ? nums + "/" + period : nums;
      rp.appendChild(el("p", "rt__house-range", t("detail.houseRange", { range })));
    } else if (!pricedOffers.length && types.length) {
      const p = el("p", "dl__na"); p.append(t("detail.priceNa") + " "); p.appendChild(link(t("detail.seeOfficial") + " ↗", m.ciupUrl)); rp.appendChild(p);
    }
    types.forEach((r) => {
      const box = el("div", "rt");
      const head = el("div", "rt__head");
      head.appendChild(el("span", "rt__name", roomName(r.key)));
      // Price is shown at house level above, not per room type
      box.appendChild(head);
      const sz = sizeText(r.sizeM2); if (sz) box.appendChild(el("span", "rt__size", sz));
      if (r.equipment.length) box.appendChild(chips(r.equipment, 8));
      rp.appendChild(box);
    });
    frag.appendChild(rp);

    // original text: only show when there is real French text to display
    const F = (m.raw && m.raw.fields) || {};
    const origBody = el("div", "orig__body", null, { lang: "fr", dir: "ltr" });
    let origHasContent = false;
    [F.roomsCount, F.nationalitiesCount].forEach((f) => { if (f && f.sentence) { origBody.appendChild(el("p", "", f.sentence)); origHasContent = true; } });
    types.forEach((r) => { const raw = m.offers.find((x) => x.type === r.rawName); const line = raw ? raw.line : ""; if (r.rawName || line) { const p = el("p"); if (r.rawName) { p.appendChild(el("strong", "", r.rawName)); p.append(" · "); } p.append(line); origBody.appendChild(p); if (line) origHasContent = true; } });
    (m.extraPrice || []).forEach((x) => { const p = el("p", "", x.sentence); origBody.appendChild(p); origHasContent = true; });
    if (origHasContent) {
      origBody.appendChild(el("p", "orig__date", t("detail.checked", { date: J.fmtDate(m.checked) }), { lang: J.lang() }));
      const o = el("section", "dsec"); const det = el("details", "orig"); det.appendChild(el("summary", "", t("detail.orig"))); det.appendChild(origBody); o.appendChild(det); frag.appendChild(o);
    }
    return frag;
  }

  function openDetail(m, from) {
    closeDetail();
    const back = el("div", "sheetback");
    const sheet = el("div", "sheet", null, { role: "dialog", "aria-modal": "true", "aria-labelledby": "detailTitle" });
    const bar = el("div", "sheet__bar");
    bar.appendChild(el("h2", "", m.name));
    const x = el("button", "iconbtn", null, { type: "button", "aria-label": t("common.close") }); x.appendChild(J.icon("close"));
    x.addEventListener("click", closeDetail); bar.appendChild(x);
    sheet.appendChild(bar);
    sheet.appendChild(detailBody(m));
    back.appendChild(sheet); document.body.appendChild(back); document.body.classList.add("noscroll");
    back.addEventListener("mousedown", (e) => { if (e.target === back) closeDetail(); });
    back.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); closeDetail(); return; }
      if (e.key === "Tab") {
        const f = [...sheet.querySelectorAll("a[href], button, summary")].filter((n) => n.offsetParent !== null);
        if (!f.length) return; const a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    });
    open = { back, from, m };
    x.focus();
  }
  // language changed while the sheet is open: redraw it in place
  J.onLang(() => { if (open) { const { m, from } = open; const sc = open.back.querySelector(".sheet").scrollTop; openDetail(m, from); const s = open.back.querySelector(".sheet"); s.scrollTop = sc; } });

  window.HouseUI = { pic, badge, badgeText, priceText, sizeText, roomName, facts, factList, chips, card, openDetail, closeDetail, initials, el, link };
})();
