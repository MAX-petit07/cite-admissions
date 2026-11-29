// Jourdan: house-model.js
// Merges data/houses.json (read from the house pages, checked 29 Nov 2026) with journey-data.js (checked 24 Nov 2026)
// into one simple object per house. Pure functions only, so the same code runs in the browser and in Node tests.
// Rules: nothing is invented. Every value keeps its source URL and check date. If the two files disagree the NEWER
// one is shown and the disagreement is listed in `conflicts`. Prices are never given a period that is not written.
(function (root) {
  "use strict";

  // ---- what is written about the period of a price (never assumed) ----
  const PERIOD = [
    ["night", /(par nuit|per night|la nuit|€ ?\/ ?nuit|nightly)/i],
    ["week", /(par semaine|per week|€ ?\/ ?semaine|weekly)/i],
    ["day", /(par jour|per day|€ ?\/ ?jour)/i],
    ["year", /(par an\b|per year|annuel|€ ?\/ ?an\b)/i],
    ["month", /(par mois|per month|a month|€ ?\/ ?mois|€ ?mois|mensuel|monthly)/i]
  ];
  function periodOf(text) {
    for (const [k, re] of PERIOD) if (re.test(text)) return k;
    return null;
  }

  // every "123 €" in a text, flagged when it is per person or per night
  function amountsOf(text) {
    const out = [];
    const num = "(\\d[\\d\u00a0 .]*(?:,\\d+)?)";
    const re = new RegExp(num + "\\s*(?:(?:€\\s*)?(?:à|et|to|-|–|—)\\s*" + num + ")?\\s*€", "g"); let m;
    const clean = (x) => parseFloat(x.replace(/[\s\u00a0.]/g, "").replace(",", "."));
    while ((m = re.exec(text))) {
      const before = text.slice(Math.max(0, m.index - 3), m.index);
      if (/\+\s*$/.test(before)) continue;                    // "+100 € avec conjoint" is a supplement, not the price
      const end = m.index + m[0].length;
      const after = text.slice(end, end + 28);
      const lead = text.slice(Math.max(0, m.index - 70), m.index).split("|").pop();
      const perPerson = /^\s*(soit|par (étudiant|personne|résident)|per (student|person)|chacun|each)/i.test(after) || /(par (étudiant|personne|résident)|per (student|person))/i.test(lead);
      const nightly = /^\s*(par nuit|per night|la nuit|\/ ?nuit|par jour|per day)/i.test(after);
      for (const g of [m[1], m[2]]) { if (g == null) continue; const value = clean(g); if (isFinite(value)) out.push({ value, perPerson, nightly }); }
    }
    return out;
  }

  // ---- room features: only words that are written in the official description ----
  const SHARED = /(commun|collectif|collectifs|partag|à l['’]étage|a l['’]etage|à chaque étage|shared|per floor|on each floor)/i;
  const FEATURES = [
    { key: "kitchen", label: "Own kitchen or kitchenette", test: (t) => /(cuisine|kitchenette|kitchen|coin cuisine)/i.test(t) && !(SHARED.test(t) && !/(kitchenette|coin cuisine|cuisine équipée|cuisine-séjour)/i.test(t)) },
    { key: "bathroom", label: "Private bathroom (shower / WC)", test: (t) => /(salle de bain|salle d['’]eau|douche|sanitaire|toilettes? privatives?|wc privatifs?|bathroom|shower)/i.test(t) && !/sans (douche|salle|sanitaire|wc)/i.test(t) && !/(douches?|wc|toilettes|sanitaires?|salles? de bain)[^.;|]{0,30}(commun|collectif|partag|à l['’]étage|shared)/i.test(t) },
    { key: "accessible", label: "Accessible (reduced mobility)", test: (t) => /(mobilité réduite|\bPMR\b|accessible|handicap|fauteuil|wheelchair|reduced mobility)/i.test(t) },
    { key: "studio", label: "Studio", test: (t) => /\bstudios?\b/i.test(t) },
    { key: "double", label: "Double room or double bed", test: (t) => /(chambre double|lit double|double room|double bed)/i.test(t) }
  ];
  const TYPE_EN = [[/^chambre individuelle$/i, "single room"], [/^chambre double$/i, "double room"], [/^chambre$/i, "room"], [/^appartement$/i, "apartment"], [/^logement$/i, "accommodation"]];
  const typeEn = (t) => { const x = String(t || "").trim(); for (const [re, en] of TYPE_EN) if (re.test(x)) return en; return null; };

  const isCiup = (u) => /^https?:\/\/(www\.)?ciup\.fr\//i.test(u || "");
  const lc = (s) => String(s || "");

  // application sentences: keep real sentences, drop page titles ("Optagelse - Det danske Studenterhus")
  function usableQuote(s) {
    const words = s.split(/\s+/).length;
    if (words < 6) return false;
    if (/\s[-–|]\s[A-ZÀ-Ý][^.]{0,60}$/.test(s) && !/[.!?:]$/.test(s) && words < 16) return false;
    return true;
  }

  function build(J, D) {
    const jById = {}; (J.houses || []).forEach((h) => { jById[h.id] = h; });
    const slug = (u) => String(u || "").replace(/\/$/, "").split("/").pop();
    const countries = (J.countries || []).filter((c) => c && c.en);
    const conflicts = [];
    const houses = [];

    for (const d of D.houses) {
      const fin = (d.pages && d.pages[0] && d.pages[0].finalUrl) || d.ciupUrl;   // some pages redirect (Lucien Paye)
      const j = jById[d.id] || jById[slug(fin)] || null;
      const F = d.fields || {};
      const m = {
        id: d.id,
        name: (j && j.name) || d.name,
        ciupUrl: d.ciupUrl,
        checked: d.lastChecked,                         // when houses.json was made
        journeyChecked: j && j.page ? j.page.checked : null,
        kind: j && j.kind ? j.kind.type : "residence",
        route: { type: j ? j.route.type : "unknown", countries: j && Array.isArray(j.countries) ? j.countries.map((c) => c.en) : [], source: j ? (j.route.sources || [])[0] : null, checked: j ? j.route.checked : null },
        rooms: null, nationalities: null, offers: [], priceFrom: null, priceNote: null, extraPrice: [],
        features: [], email: null, site: d.officialSite ? d.officialSite.url : null,
        apply: [], siteProblem: null, usedJourney: [],
        s: d.structured || null, raw: d              // language-neutral structured fields, and the untouched source record
      };

      if (F.roomsCount && F.roomsCount.value != null) m.rooms = { value: F.roomsCount.value, sentence: F.roomsCount.sentence, sourceUrl: F.roomsCount.sourceUrl, checked: d.lastChecked };
      if (F.nationalitiesCount && F.nationalitiesCount.value != null) m.nationalities = { value: F.nationalitiesCount.value, sentence: F.nationalitiesCount.sentence, sourceUrl: F.nationalitiesCount.sourceUrl, checked: d.lastChecked };

      // offers (room types): houses.json first (newer), journey-data.js only where houses.json has none
      const types = (F.roomTypes && F.roomTypes.sources) || [];
      for (const t of types) {
        const am = amountsOf(t.sentence).filter((a) => !a.perPerson && !a.nightly);
        m.offers.push({ type: t.value, typeEn: typeEn(t.value), line: t.sentence, period: periodOf(t.sentence), min: am.length ? Math.min(...am.map((a) => a.value)) : null, features: FEATURES.filter((f) => f.test(t.value + " " + t.sentence)).map((f) => f.key), sourceUrl: t.sourceUrl, checked: d.lastChecked, from: "houses.json" });
      }
      if (!m.offers.length && j && j.price && j.price.offers && j.price.offers.length) {
        for (const o of j.price.offers) {
          const am = (o.amounts || []).filter((a) => a.kind !== "night" && a.kind !== "perPerson" && a.kind !== "nightly");
          m.offers.push({ type: o.roomType, typeEn: typeEn(o.roomType || ""), line: o.rawLine, period: periodOf(o.rawLine || ""), min: am.length ? Math.min(...am.map((a) => a.value)) : null, features: FEATURES.filter((f) => f.test((o.roomType || "") + " " + (o.rawLine || ""))).map((f) => f.key), sourceUrl: o.source || (j.price && j.price.source), checked: o.checked || (j.price && j.price.checked), from: "journey-data.js" });
        }
        if (m.offers.length) m.usedJourney.push("rooms and prices");
      }
      // price for the filter: lowest as-written amount that is not per person / per night. Period is NOT assumed.
      const mins = m.offers.map((o) => o.min).filter((v) => v != null);
      const dayish = m.offers.some((o) => o.period && o.period !== "month");
      if (mins.length) {
        m.priceFrom = Math.min(...mins);
        const periods = new Set(m.offers.filter((o) => o.min != null).map((o) => o.period || "unstated"));
        m.priceNote = periods.has("unstated") ? "period not stated" : null;
        m.pricePeriodClear = !periods.has("unstated") && periods.size === 1 && periods.has("month");
        m.priceMixedUnits = dayish;
      } else m.pricePeriodClear = false;

      // other price sentences found on the house's own website (shown as written, with their source)
      const px = (F.price && F.price.sources) || [];
      const have = new Set(m.offers.map((o) => o.line));
      m.extraPrice = px.filter((s) => !isCiup(s.sourceUrl) && !have.has(s.sentence)).slice(0, 2).map((s) => ({ sentence: s.sentence, sourceUrl: s.sourceUrl, checked: d.lastChecked }));

      // features
      const fs = new Set(); m.offers.forEach((o) => o.features.forEach((f) => fs.add(f))); m.features = [...fs];

      // contact email
      if (F.contactEmail && F.contactEmail.value) m.email = { value: F.contactEmail.value, sentence: F.contactEmail.sentence, sourceUrl: F.contactEmail.sourceUrl };

      // application sentences: shown only as quotes, labelled "Not verified yet"
      const ap = (F.applicationProcess && F.applicationProcess.sources) || [];
      m.apply = ap.filter((s) => usableQuote(s.sentence)).slice(0, 3).map((s) => ({ sentence: s.sentence, sourceUrl: s.sourceUrl, official: isCiup(s.sourceUrl) ? "ciup" : "house-site" }));

      // house-specific deadlines / committee dates and documents found in the text (quotes with their source), plus what journey-data.js knows
      const keep = (list) => ((list && list.sources) || []).filter((x) => x.sentence && x.sentence.length > 15).slice(0, 6).map((x) => ({ sentence: x.sentence, sourceUrl: x.sourceUrl, official: isCiup(x.sourceUrl) ? "ciup" : "house-site" }));
      m.deadlines = keep(F.deadlines);
      m.documents = keep(F.requiredDocuments);
      m.applyAll = ap.filter((s) => usableQuote(s.sentence)).slice(0, 6).map((s) => ({ sentence: s.sentence, sourceUrl: s.sourceUrl, official: isCiup(s.sourceUrl) ? "ciup" : "house-site" }));
      m.extraConditions = j && j.extraConditions && j.extraConditions.status === "found" ? j.extraConditions.items : [];
      m.applicationNotes = j && j.applicationNotes && j.applicationNotes.status === "found" ? j.applicationNotes.items : [];
      m.contact = j && j.contact ? j.contact : null;
      m.routeBasis = j && j.route ? j.route.basis : null;
      m.routeSources = j && j.route ? (j.route.sources || []) : [];

      // sites that could not be read
      const failedPage = (d.pages || []).find((p) => p.role !== "ciup house page" && p.status !== 200);
      if (failedPage) m.siteProblem = { kind: "failed", url: failedPage.url, status: failedPage.status, error: failedPage.error || null };
      else if (d.officialSite && !d.admissionsPage) m.siteProblem = { kind: "no-admissions-link", url: d.officialSite.url, status: 200, error: null };

      // journey-data.js fallbacks and conflicts (price)
      if (j && j.price && j.price.status === "published" && j.price.priceFrom != null && m.priceFrom != null && m.offers[0] && m.offers[0].from === "houses.json" && j.price.priceFrom !== m.priceFrom) {
        conflicts.push({ house: m.name, id: m.id, field: "lowest price", shown: { value: m.priceFrom, source: m.offers[0].sourceUrl, checked: d.lastChecked }, other: { value: j.price.priceFrom, source: j.price.source || (j.page && j.page.url), checked: j.price.checked, file: "journey-data.js" } });
      }
      houses.push(m);
    }

    const countryList = countries.map((c) => c.en).sort((a, b) => a.localeCompare(b, "en"));
    const featureCounts = FEATURES.map((f) => ({ key: f.key, label: f.label, count: houses.filter((h) => h.features.includes(f.key)).length })).filter((f) => f.count > 0);
    return { houses, conflicts, countries: countryList, featureCounts };
  }

  root.HouseModel = { build, periodOf, amountsOf, FEATURES };
  if (typeof module !== "undefined" && module.exports) module.exports = root.HouseModel;
})(typeof window !== "undefined" ? window : globalThis);
