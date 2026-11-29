// Jourdan: maisons.js. House cards + filters. All text is set with textContent (never as HTML).
// Data: data/houses.json (read from the official pages) merged with journey-data.js by house-model.js.
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const grid = $("#maisonGrid"), naGrid = $("#naGrid"), naBox = $("#maisonNa"), empty = $("#maisonEmpty"), count = $("#maisonCount"), form = $("#filters");
  if (!grid || !window.HouseModel || !window.JOURNEY_DATA) return;

  const el = (tag, cls, text, attrs) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (attrs) Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k]));
    return e;
  };
  const link = (text, href, cls) => el("a", cls || "", text, { href, target: "_blank", rel: "noopener" });
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const niceDate = (iso) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || ""); return m ? Number(m[3]) + " " + MON[Number(m[2]) - 1] + " " + m[1] : "date not recorded"; };
  const clean = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } };
  const cut = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);

  let models = null;

  // ------------------------------------------------------------ one card
  function row(label, ...content) {
    const r = el("div", "hcard__row");
    r.appendChild(el("span", "hcard__k", label));
    const v = el("div", "hcard__v");
    content.forEach((c) => v.append(c));
    r.appendChild(v);
    return r;
  }
  function offerLine(o) {
    const li = el("li", "offer");
    const head = el("strong", "", o.type ? o.type.charAt(0) + o.type.slice(1).toLowerCase() : "Room");
    li.appendChild(head);
    if (o.typeEn) li.append(" (" + o.typeEn + ")");
    li.append(": ");
    li.append(el("span", "offer__line", o.line));
    if (o.min != null && !o.period) li.appendChild(el("span", "offer__note", " (as written on ciup.fr)"));
    return li;
  }
  function card(m) {
    const c = el("article", "hcard");
    c.dataset.id = m.id;
    if (!m._card) c.id = "h-" + m.id;   // anchor for links such as maisons.html#h-maison-du-japon
    c.appendChild(el("h3", "", m.name));

    // route (journey-data.js, official country list)
    const tags = el("div", "hcard__tags");
    if (m.route.type === "national" && m.route.countries.length) tags.appendChild(el("span", "tag tag--national", "National house · " + m.route.countries.join(", ")));
    else if (m.route.type === "school") tags.appendChild(el("span", "tag", "School house"));
    else tags.appendChild(el("span", "tag tag--unknown", "Route: not verified yet"));
    const kinds = { "holiday-house": "Holiday house", "services-house": "Services house", "virtual-programme": "Virtual programme" };
    if (kinds[m.kind]) tags.appendChild(el("span", "tag", kinds[m.kind]));
    c.appendChild(tags);

    const body = el("div", "hcard__body");
    if (m.rooms) body.appendChild(row("Rooms", el("span", "", m.rooms.value + " rooms")));
    if (m.nationalities) body.appendChild(row("Nationalities", el("span", "", m.nationalities.value + " nationalities")));

    if (m.offers.length) {
      const ul = el("ul", "offers");
      m.offers.slice(0, 2).forEach((o) => ul.appendChild(offerLine(o)));
      const v = el("div", "");
      v.appendChild(ul);
      if (m.offers.length > 2) {
        const d = el("details", "more");
        d.appendChild(el("summary", "", "+ " + (m.offers.length - 2) + " more room type" + (m.offers.length - 2 > 1 ? "s" : "")));
        const ul2 = el("ul", "offers");
        m.offers.slice(2).forEach((o) => ul2.appendChild(offerLine(o)));
        d.appendChild(ul2);
        v.appendChild(d);
      }
      const r = row("Rooms and prices");
      r.lastChild.appendChild(v);
      body.appendChild(r);
    }
    m.extraPrice.forEach((p) => {
      const q = el("blockquote", "quote", "“" + cut(p.sentence, 200) + "”");
      const r = row("Price, on the house's site", q);
      r.lastChild.appendChild(link("Source ↗", p.sourceUrl, "quote__src"));
      body.appendChild(r);
    });
    if (m.features.length) {
      const wrap = el("div", "chips");
      const labels = {}; window.HouseModel.FEATURES.forEach((f) => { labels[f.key] = f.label; });
      m.features.forEach((k) => wrap.appendChild(el("span", "chip", labels[k])));
      body.appendChild(row("Mentioned for at least one room type", wrap));
    }
    if (m.email) {
      body.appendChild(row("Contact", link(m.email.value, "mailto:" + m.email.value)));
    }
    if (m.site) body.appendChild(row("House website", link(host(m.site) + " ↗", m.site)));
    c.appendChild(body);

    // what the house's site says about applying: quotes only, never turned into steps
    if (m.apply.length) {
      const d = el("details", "apply");
      const sum = el("summary", "", "What the house says about applying");
      sum.appendChild(el("span", "tag tag--unknown", "Not verified yet"));
      d.appendChild(sum);
      m.apply.forEach((a) => {
        d.appendChild(el("blockquote", "quote", "“" + cut(a.sentence, 220) + "”"));
        d.appendChild(link(a.official === "ciup" ? "From the official ciup.fr page ↗" : "From the house's official site ↗", a.sourceUrl, "quote__src"));
      });
      d.appendChild(el("p", "apply__note", "Quotes copied from the page, in the original language. They are not rules or steps: read the page."));
      c.appendChild(d);
    }

    const foot = el("div", "hcard__foot");
    const checked = m.usedJourney.length ? "Checked " + niceDate(m.checked) + " (some data from the official list, checked " + niceDate(m.journeyChecked) + ")" : "Read on ciup.fr, checked " + niceDate(m.checked) + (m.route.type === "national" && m.route.checked ? " · route checked " + niceDate(m.route.checked) : "");
    foot.appendChild(el("p", "hcard__date", checked));
    foot.appendChild(link("More details on the official page →", m.ciupUrl, "hcard__link"));
    c.appendChild(foot);
    return c;
  }

  // ------------------------------------------------------------ filters
  const F = { name: $("#fName"), country: $("#fCountry"), rMin: $("#fRoomsMin"), rMax: $("#fRoomsMax"), pMin: $("#fPriceMin"), pMax: $("#fPriceMax") };
  const num = (inp) => (inp.value.trim() === "" ? null : Number(inp.value));
  const inRange = (v, lo, hi) => (lo == null || v >= lo) && (hi == null || v <= hi);

  // returns "yes" (has data and matches), "no" (has data, does not match) or "na" (the information is not published)
  function judge(m, st) {
    const res = [];
    if (st.name) res.push(clean(m.name).includes(st.name) ? "yes" : "no");
    if (st.country) res.push(m.route.type === "unknown" ? "na" : (m.route.type === "national" && m.route.countries.includes(st.country)) ? "yes" : "no");
    if (st.rMin != null || st.rMax != null) res.push(m.rooms == null ? "na" : inRange(m.rooms.value, st.rMin, st.rMax) ? "yes" : "no");
    if (st.pMin != null || st.pMax != null) res.push(m.priceFrom == null ? "na" : inRange(m.priceFrom, st.pMin, st.pMax) ? "yes" : "no");
    if (st.feats.length) res.push(!m.offers.length ? "na" : st.feats.every((k) => m.features.includes(k)) ? "yes" : "no");
    return { no: res.includes("no"), na: res.includes("na") };
  }
  function activeNames(st) {
    const n = [];
    if (st.country) n.push("nationality");
    if (st.rMin != null || st.rMax != null) n.push("number of rooms");
    if (st.pMin != null || st.pMax != null) n.push("price");
    if (st.feats.length) n.push("room features");
    return n;
  }

  function apply() {
    const st = { name: clean(F.name.value.trim()), country: F.country.value, rMin: num(F.rMin), rMax: num(F.rMax), pMin: num(F.pMin), pMax: num(F.pMax), feats: [...document.querySelectorAll("#featureList input:checked")].map((i) => i.value) };
    let shown = 0, na = 0;
    const naNames = activeNames(st);
    models.forEach((m) => {
      const j = judge(m, st);
      m._card.hidden = true; m._naCard.hidden = true;
      if (j.no) return;
      if (j.na) { m._naCard.hidden = false; na++; } else { m._card.hidden = false; shown++; }
    });
    naBox.hidden = na === 0;
    $("#naWhy").textContent = na ? "These " + na + " house" + (na > 1 ? "s do" : " does") + " not publish the information needed for the " + naNames.join(" / ") + " filter, so we can't tell if they match. They are listed here instead of being hidden." : "";
    empty.hidden = shown + na !== 0;
    count.textContent = "Showing " + shown + " of " + models.length + " houses" + (na ? " · " + na + " more with information not available" : "");
  }

  function init(D) {
    const M = window.HouseModel.build(window.JOURNEY_DATA, D);
    models = M.houses;
    window.JOURDAN_HOUSES = M;                 // used by the tests and later pages
    grid.textContent = ""; grid.removeAttribute("data-static");
    models.forEach((m) => { m._card = card(m); m._naCard = card(m); grid.appendChild(m._card); naGrid.appendChild(m._naCard); m._naCard.hidden = true; });
    M.countries.forEach((c) => F.country.appendChild(el("option", "", c)).setAttribute("value", c));
    const list = $("#featureList");
    M.featureCounts.forEach((f) => {
      const lab = el("label", "check");
      const inp = el("input", "", null, { type: "checkbox", value: f.key });
      lab.append(inp, el("span", "", f.label + " (" + f.count + ")"));
      list.appendChild(lab);
    });
    form.hidden = false;
    form.addEventListener("input", apply);
    form.addEventListener("change", apply);
    form.addEventListener("submit", (e) => e.preventDefault());
    form.addEventListener("reset", () => setTimeout(apply, 0));
    apply();
    jumpToHash();
  }

  function jumpToHash() {
    const m = /^#h-(.+)$/.exec(location.hash);
    if (!m) return;
    const t = document.getElementById("h-" + decodeURIComponent(m[1]));
    if (!t) return;
    t.hidden = false;
    t.scrollIntoView({ block: "start" });
    t.classList.add("hcard--flash");
  }

  fetch("data/houses.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(init)
    .catch(() => {
      // the plain list of 48 names and official links stays on the page
      count.textContent = "";
      const note = el("p", "notice", "The detailed cards could not be loaded. Here is the plain list of houses; each one links to its official page.");
      form.replaceWith(note);
    });
})();
