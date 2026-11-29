// Jourdan: plans.js. Exactly three plans from the saved quiz answers + the real house data.
// Rules: match ONLY on real fields (house-model.js: data/houses.json + journey-data.js). Prices are shown as written
// (never estimated or converted). If no real house fits a plan, the card says so and points to the central CIUP application.
// Only signed-in people see results. All text is set with textContent (never as HTML).
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const link = (text, href, cls) => { const a = el("a", cls || "", text); a.href = href; if (/^https?:/.test(href)) { a.target = "_blank"; a.rel = "noopener"; } return a; };

  const SESSION_KEY = "jourdanQuiz";
  const BUDGET_LABEL = { u500: "Budget: under €500", "500-700": "Budget: €500 to €700", "700plus": "Budget: €700 or more", unsure: "Budget: not sure yet" };
  const BUDGET_MAX = { u500: 500, "500-700": 700, "700plus": Infinity, unsure: null };
  const PAYER_LABEL = { independent: "Independent", family: "Family pays", scholarship: "Scholarship", mix: "A mix" };
  const STUDY_LABEL = { master: "Master's", phd: "Doctorate / PhD", arts: "Arts programme", other: "Other studies" };
  const PREF_LABEL = { price: "Lowest price", bathroom: "Private bathroom", kitchen: "Kitchen", quiet: "Quiet place to study", lively: "Lively community", mycountry: "People from my country" };
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  // ------------------------------------------------------------ the matching (pure: also used by the tests)
  function testsFor(country) {
    return {
      bathroom: (m) => m.features.includes("bathroom"),
      kitchen: (m) => m.features.includes("kitchen"),
      mycountry: (m) => m.route.type === "national" && m.route.countries.includes(country)
    };
  }

  function lowestOffer(m) {
    let best = null;
    m.offers.forEach((o) => { if (o.min != null && (best == null || o.min < best.min)) best = o; });
    return best;
  }

  function buildPlans(A, models) {
    const country = A.nationality;
    const prefs = Array.isArray(A.prefs) ? A.prefs : [];
    const tests = testsFor(country);
    const M = prefs.filter((p) => tests[p]);                       // preferences we can really check
    const cannot = prefs.filter((p) => p === "quiet" || p === "lively");
    const max = BUDGET_MAX[A.budget] === undefined ? null : BUDGET_MAX[A.budget];

    // candidates: the national house for your country, plus houses with no country on the official list. Never school houses.
    const pool = models.filter((m) => m.kind === "residence" && (m.route.type === "unknown" || (m.route.type === "national" && m.route.countries.includes(country))));
    // each house is judged room type by room type: a card never claims a bathroom or kitchen that belongs to another room type
    const offerOk = (m, o) => M.filter((p) => (p === "mycountry" ? tests.mycountry(m) : o.features.includes(p)));
    const rows = pool.map((m) => {
      const cands = m.offers.length ? m.offers.map((o) => ({ o, ok: offerOk(m, o) })) : [{ o: null, ok: M.filter((p) => p === "mycountry" && tests.mycountry(m)) }];
      cands.sort((x, y) => y.ok.length - x.ok.length || ((x.o && x.o.min) == null) - ((y.o && y.o.min) == null) || ((x.o && x.o.min) || 0) - ((y.o && y.o.min) || 0));
      const best = cands[0];
      const priced = cands.filter((c) => c.ok.length === best.ok.length && c.o && c.o.min != null).sort((x, y) => x.o.min - y.o.min)[0];
      const pick = priced || best;
      return { m, ok: pick.ok, missing: M.filter((p) => !pick.ok.includes(p)), price: pick.o && pick.o.min != null ? pick.o.min : null, offer: pick.o && pick.o.min != null ? pick.o : (pick.o || null) };
    });
    const byPrice = (a, b) => (a.price == null) - (b.price == null) || (a.price - b.price) || a.m.name.localeCompare(b.m.name);
    const within = (r) => max == null || max === Infinity || (r.price != null && r.price <= max);

    const all = rows.filter((r) => r.missing.length === 0).sort(byPrice);
    const A_ = all[0] || null;
    const C_ = all.find((r) => r !== A_) || null;
    let B_ = null;
    if (M.length) {
      B_ = rows.filter((r) => r !== A_ && r !== C_ && r.missing.length >= 1 && within(r)).sort((a, b) => b.ok.length - a.ok.length || byPrice(a, b))[0] || null;
    } else {
      B_ = rows.filter((r) => r !== A_ && r !== C_ && within(r)).sort(byPrice)[0] || null;
    }
    const flag = (r) => (r ? Object.assign({ aboveBudget: max != null && max !== Infinity && r.price != null && r.price > max }, r) : null);
    return { A: flag(A_), B: flag(B_), C: flag(C_), M, cannot, max, country, poolSize: pool.length };
  }

  // ------------------------------------------------------------ cards
  const STOP = /^(maison|fondation|residence|résidence|college|collège|pavillon|des|de|du|la|le|les|l|d|et|the)$/i;
  function initials(name) {
    const words = name.replace(/[’']/g, " ").split(/[\s-]+/).filter(Boolean);
    const sig = words.filter((w) => !STOP.test(w));
    return (sig.length ? sig : words).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("");
  }

  function reasonText(r, plan, ctx) {
    const parts = [];
    if (r.m.route.type === "national" && r.m.route.countries.includes(ctx.country)) parts.push("it is the national house for " + ctx.country + " on the official list");
    r.ok.forEach((p) => {
      if (p === "bathroom") parts.push("the room type shown mentions a private bathroom");
      else if (p === "kitchen") parts.push("the room type shown mentions a kitchen or kitchenette");
    });
    if (r.price != null) parts.push("the price written for it starts at " + r.price + " €"); else parts.push("it has no published price on its page");
    let lead;
    if (plan === "A") lead = ctx.M.length ? "Matches " + (ctx.M.length === 1 ? "your preference" : "all " + ctx.M.length + " of your preferences we can check") : "Nothing in your answers needs a special match";
    else if (plan === "C") lead = ctx.M.length ? "Also matches all your preferences we can check" : "Another option";
    else lead = ctx.M.length ? (r.ok.length ? "Matches " + r.ok.length + " of " + ctx.M.length + " preferences we can check" : "Within your budget, but its text does not mention your preference") : "Within your budget";
    let s = lead + ": " + parts.join("; ") + ".";
    if (plan === "B" && r.missing.length) s += " Not mentioned in its text: " + r.missing.map((p) => PREF_LABEL[p].toLowerCase()).join(", ") + ".";
    return s;
  }

  const SUB = { A: "Your preferences, lowest price", B: "Fewer preferences, within budget", C: "All your preferences, may cost more" };

  function noHouseCard(plan) {
    const box = el("div", "plan3__none");
    const why = { A: "No house in our data matches all your preferences.", B: "No house in our data matches some of your preferences while staying within your budget.", C: "No other house in our data matches all your preferences." }[plan];
    box.appendChild(el("p", "", why));
    box.appendChild(el("p", "muted", "That does not mean you can't get a room: the central CIUP application is open to everyone."));
    const p = el("p", "");
    p.appendChild(link("Central CIUP application ↗", "https://bienvenue.ciup.fr/questionnaire/", "btn btn--light btn--sm"));
    box.appendChild(p);
    if (plan === "C") {
      box.appendChild(el("p", "muted", "As a backup outside the Cité, you can also look at CROUS student residences or private residences (prices not shown here)."));
      const q = el("p", ""); q.appendChild(link("CROUS Paris ↗", "https://www.crous-paris.fr/")); box.appendChild(q);
    }
    return box;
  }

  function planCard(plan, r, ctx) {
    const li = el("li", "plan3__card plan3__card--" + plan.toLowerCase());
    const head = el("div", "plan3__head");
    head.appendChild(el("span", "plan3__badge", plan));
    const t = el("div", "");
    t.appendChild(el("h2", "", "Plan " + plan));
    t.appendChild(el("p", "plan3__sub", SUB[plan]));
    head.appendChild(t);
    li.appendChild(head);
    if (!r) { li.appendChild(noHouseCard(plan)); return li; }

    const who = el("div", "plan3__who");
    const ini = el("span", "plan3__ini", initials(r.m.name)); ini.setAttribute("aria-hidden", "true");
    who.appendChild(ini);
    who.appendChild(el("h3", "", r.m.name));
    li.appendChild(who);
    li.appendChild(el("p", "plan3__why", reasonText(r, plan, ctx)));

    const info = el("div", "plan3__info");
    if (r.offer) {
      const o = r.offer;
      const room = el("p", "plan3__room");
      room.appendChild(el("strong", "", o.type ? o.type.charAt(0) + o.type.slice(1).toLowerCase() : "Room"));
      if (o.typeEn) room.append(" (" + o.typeEn + ")");
      info.appendChild(room);
      info.appendChild(el("p", "plan3__line", o.line));
      if (r.price != null) info.appendChild(el("p", "plan3__pricenote", "Lowest price written on ciup.fr, period not always stated"));
      else info.appendChild(el("p", "plan3__pricenote", "No price is written for this room type."));
    } else {
      info.appendChild(el("p", "plan3__line", "No price or room description is published on this house's ciup.fr page. Ask the house."));
    }
    if (r.aboveBudget) info.appendChild(el("p", "plan3__warn", "This is above the budget you chose (" + BUDGET_LABEL[ctx.A.budget].replace("Budget: ", "") + ")."));
    li.appendChild(info);

    const foot = el("p", "plan3__foot");
    foot.appendChild(link("View this plan's timeline →", "house.html?id=" + encodeURIComponent(r.m.id), "btn btn--mint"));
    li.appendChild(foot);
    return li;
  }

  function render(A, models) {
    const P = buildPlans(A, models);
    const row = $("answersRow"); row.textContent = "";
    const chips = [BUDGET_LABEL[A.budget], PAYER_LABEL[A.payer], STUDY_LABEL[A.study], A.nationality, A.arrival ? MONTHS[(A.arrival.month || 1) - 1] + " " + A.arrival.year : null].concat((A.prefs || []).map((p) => PREF_LABEL[p]));
    row.appendChild(el("span", "answers-row__k", "Your answers:"));
    chips.filter(Boolean).forEach((c) => row.appendChild(el("span", "chip", c)));
    const notes = [];
    if (P.cannot.length) notes.push("We can't match " + P.cannot.map((p) => PREF_LABEL[p].toLowerCase()).join(" or ") + " yet: the official pages don't say.");
    notes.push("Houses are matched only on what is written on the official pages (read 29 Nov 2026), so a house may offer more than it lists. Prices are copied as written.");
    $("plansNote").textContent = notes.join(" ");
    const list = $("planCards"); list.textContent = "";
    const ctx = { A, M: P.M, country: P.country };
    ["A", "B", "C"].forEach((k) => list.appendChild(planCard(k, P[k], ctx)));
  }

  // ------------------------------------------------------------ loading + saving the answers (Supabase, table quiz_answers)
  function complete(a) { return !!(a && a.budget && a.study && a.nationality && a.arrival && a.arrival.month && a.arrival.year); }
  function readSession() { try { const q = JSON.parse(sessionStorage.getItem(SESSION_KEY)); return q && q.done && complete(q.answers) ? q.answers : null; } catch (e) { return null; } }

  async function loadAnswers(client, user) {
    const fresh = readSession();
    if (fresh) {
      // just finished the quiz: save it (this replaces the old answers), then forget the temporary copy
      const res = await client.from("quiz_answers").upsert({ user_id: user.id, answers: fresh, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (res.error) return { answers: fresh, error: "We couldn't save your answers to your account. Your plans are shown below, but please check your connection and reload." };
      try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* storage blocked */ }
      return { answers: fresh };
    }
    const res = await client.from("quiz_answers").select("answers").eq("user_id", user.id).maybeSingle();
    if (res.error) return { error: "We couldn't load your saved answers. Check your connection and reload the page." };
    return { answers: res.data && complete(res.data.answers) ? res.data.answers : null };
  }

  async function main(user) {
    const body = $("plansBody");
    try {
      const [out, D] = await Promise.all([
        loadAnswers(window.CiteAuth.client, user),
        fetch("data/houses.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      ]);
      if (out.error && !out.answers) { const e = $("plansError"); e.textContent = out.error; e.hidden = false; body.hidden = false; return; }
      if (!out.answers) { $("plansEmpty").hidden = false; return; }
      const models = window.HouseModel.build(window.JOURNEY_DATA, D).houses;
      body.hidden = false;
      if (out.error) { const e = $("plansError"); e.textContent = out.error; e.hidden = false; }
      render(out.answers, models);
    } catch (e) {
      const eb = $("plansError"); eb.textContent = "Something went wrong while loading your plans. Check your connection and reload the page."; eb.hidden = false; body.hidden = false;
    }
  }

  function gate() {
    const loading = $("plansLoading");
    const lock = () => { loading.hidden = true; $("plansLocked").hidden = false; };
    if (!window.CiteAuth || !window.CiteAuth.available) { lock(); return; }
    let done = false;
    window.CiteAuth.onChange((s) => {
      if (!s.ready || done) return;
      done = true;
      loading.hidden = true;
      if (!s.user) lock(); else main(s.user);
    });
  }

  window.JourdanPlans = { buildPlans, lowestOffer, initials };   // for the tests
  if ($("plansRoot")) gate();
})();
