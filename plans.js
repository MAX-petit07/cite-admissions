// Jourdan: plans.js. Exactly three plans from the saved quiz answers + the real house data.
// Rules: match ONLY on real fields (house-model.js: data/houses.json + journey-data.js). Prices are shown as written
// (never estimated or converted). If no real house fits a plan, the card says so and points to the central CIUP application.
// Only signed-in people see results. All text is set with textContent (never as HTML).
(function () {
  "use strict";
  const J = window.Jourdan, UI = window.HouseUI, t = (k, v) => J.t(k, v);
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const link = (text, href, cls) => { const a = el("a", cls || "", text); a.href = href; if (/^https?:/.test(href)) { a.target = "_blank"; a.rel = "noopener"; } return a; };

  const SESSION_KEY = "jourdanQuiz";
  const BUDGET_MAX = { u500: 500, "500-700": 700, "700plus": Infinity, unsure: null };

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

    // All residences are candidates — national houses for other nationalities are included but ranked lower
    const pool = models.filter((m) => m.kind === "residence");
    // Lower priority: house gives priority to a nationality other than the student's
    const lowerPriority = (m) => m.route.type === "national" && !m.route.countries.includes(country);
    // each house is judged room type by room type: a card never claims a bathroom or kitchen that belongs to another room type
    const offerOk = (m, o) => M.filter((p) => (p === "mycountry" ? tests.mycountry(m) : o.features.includes(p)));
    const rows = pool.map((m) => {
      const cands = m.offers.length ? m.offers.map((o) => ({ o, ok: offerOk(m, o) })) : [{ o: null, ok: M.filter((p) => p === "mycountry" && tests.mycountry(m)) }];
      cands.sort((x, y) => y.ok.length - x.ok.length || ((x.o && x.o.min) == null) - ((y.o && y.o.min) == null) || ((x.o && x.o.min) || 0) - ((y.o && y.o.min) || 0));
      const best = cands[0];
      const priced = cands.filter((c) => c.ok.length === best.ok.length && c.o && c.o.min != null).sort((x, y) => x.o.min - y.o.min)[0];
      const pick = priced || best;
      const lp = lowerPriority(m);
      return { m, ok: pick.ok, missing: M.filter((p) => !pick.ok.includes(p)), price: pick.o && pick.o.min != null ? pick.o.min : null, offer: pick.o && pick.o.min != null ? pick.o : (pick.o || null), lp };
    });
    // Sort: priority-1 (open/national match) before priority-2 (national for others), then price ascending
    const byPriorityThenPrice = (a, b) => (a.lp ? 1 : 0) - (b.lp ? 1 : 0) || (a.price == null) - (b.price == null) || (a.price - b.price) || a.m.name.localeCompare(b.m.name);
    const within = (r) => max == null || max === Infinity || (r.price != null && r.price <= max);

    // Plan A: highest-priority, all prefs matched, lowest price
    // Plan C: next candidate with all prefs matched AND equal chances (lp=false) — never a lower-priority house
    // Plan B: best within-budget option with partial match (or cheapest if no prefs); may be lp
    const all = rows.filter((r) => r.missing.length === 0).sort(byPriorityThenPrice);
    const A_ = all[0] || null;
    const C_ = all.find((r) => r !== A_ && !r.lp) || null;
    let B_ = null;
    if (M.length) {
      B_ = rows.filter((r) => r !== A_ && r !== C_ && r.missing.length >= 1 && within(r)).sort((a, b) => (a.lp ? 1 : 0) - (b.lp ? 1 : 0) || b.ok.length - a.ok.length || byPriorityThenPrice(a, b))[0] || null;
    } else {
      B_ = rows.filter((r) => r !== A_ && r !== C_ && within(r)).sort(byPriorityThenPrice)[0] || null;
    }
    const flag = (r) => (r ? Object.assign({ aboveBudget: max != null && max !== Infinity && r.price != null && r.price > max }, r) : null);
    return { A: flag(A_), B: flag(B_), C: flag(C_), M, cannot, max, country, poolSize: pool.length };
  }

  // ------------------------------------------------------------ cards
  const TAG = { A: "plans.tagA", B: "plans.tagB", C: "plans.tagC" };

  // the room type the plan is based on: its structured record (same order as m.offers)
  function roomOf(r) {
    if (!r.offer || !r.m.s) return null;
    const i = r.m.offers.indexOf(r.offer);
    return i >= 0 ? r.m.s.roomTypes[i] || null : null;
  }
  // "Why this house": 2-3 short lines, never long sentences
  function whyItems(r, plan, ctx) {
    const items = [];
    r.ok.forEach((p) => { if (p === "bathroom") items.push(["ok", t("plans.why.bathroom")]); else if (p === "kitchen") items.push(["ok", t("plans.why.kitchen")]); else if (p === "mycountry") items.push(["ok", t("plans.why.national")]); });
    if (!r.ok.includes("mycountry") && r.m.route.type === "national" && r.m.route.countries.includes(ctx.country)) items.push(["ok", t("plans.why.national")]);
    r.missing.forEach((p) => { if (p === "bathroom") items.push(["no", t("plans.why.noBathroom")]); else if (p === "kitchen") items.push(["no", t("plans.why.noKitchen")]); else if (p === "mycountry") items.push(["no", t("plans.why.noNational")]); });
    if (r.aboveBudget) items.push(["no", t("plans.why.above")]);
    else if (ctx.max != null && ctx.max !== Infinity && r.price != null) items.push(["ok", t("plans.why.budget")]);
    if (!items.length) items.push(["ok", t("plans.why.option")]);
    return items.slice(0, 3);
  }

  function noHouseCard(plan) {
    const box = UI.el("div", "plan__none");
    box.appendChild(UI.el("p", "", t("plans.none")));
    box.appendChild(UI.link(t("plans.central") + " ↗", "https://bienvenue.ciup.fr/questionnaire/", "btn btn--light btn--sm"));
    return box;
  }

  function planCard(plan, r, ctx) {
    const li = UI.el("li", "plan plan--" + plan.toLowerCase());
    const head = UI.el("div", "plan__head");
    head.appendChild(UI.el("span", "plan__letter", plan, { "aria-hidden": "true" }));
    const tt = UI.el("div", "plan__title");
    tt.appendChild(UI.el("h2", "", t("plans.plan", { letter: plan })));
    tt.appendChild(UI.el("p", "", t(TAG[plan])));
    head.appendChild(tt); li.appendChild(head);
    if (!r) { li.appendChild(noHouseCard(plan)); return li; }

    li.appendChild(UI.pic(r.m));
    const body = UI.el("div", "plan__body");
    body.appendChild(UI.el("h3", "plan__name", r.m.name, { title: r.m.name }));
    const bw = UI.el("div"); bw.appendChild(UI.badge(r.m)); body.appendChild(bw);
    const rt = roomOf(r), f = [];
    if (r.price != null) f.push(["euro", UI.priceText(r.price, rt ? rt.pricePeriod : null)]);
    if (rt) { f.push(["bed", UI.roomName(rt.key)]); if (rt.sizeM2) f.push(["ruler", UI.sizeText(rt.sizeM2)]); }
    if (f.length) body.appendChild(UI.factList(f));
    const why = UI.el("div", "plan__why");
    why.appendChild(UI.el("h4", "", t("plans.why")));
    const ul = UI.el("ul");
    whyItems(r, plan, ctx).forEach(([kind, text]) => { const w = UI.el("li", "why why--" + kind); w.appendChild(J.icon(kind === "ok" ? "check" : "dash")); w.appendChild(UI.el("span", "", text)); ul.appendChild(w); });
    why.appendChild(ul); body.appendChild(why);
    // Flag lower-priority houses (give priority to other nationalities)
    if (r.lp) {
      const warn = UI.el("p", "plan__lowprio");
      warn.textContent = t("plans.lowPrio"); // TO CONFIRM wording
      body.appendChild(warn);
    }
    li.appendChild(body);
    const foot = UI.el("div", "plan__foot");
    const a = UI.link(t("plans.timeline"), "house.html?id=" + encodeURIComponent(r.m.id), "btn btn--mint btn--block", false);
    a.appendChild(J.icon("arrow", "icon icon--dir"));
    foot.appendChild(a); li.appendChild(foot);
    return li;
  }

  let last = null;
  function render(A, models) {
    last = { A, models };
    const P = buildPlans(A, models);
    const list = $("planCards"); list.textContent = "";
    const ctx = { A, M: P.M, country: P.country, max: P.max };
    ["A", "B", "C"].forEach((k) => list.appendChild(planCard(k, P[k], ctx)));
    // one small note when quiet/lively were chosen but we have no data for them
    // TODO: add quiet/lively data to house-model.js FEATURES array when CIUP publishes noise/community information
    const cl = $("cannotLine"); cl.hidden = !P.cannot.length;
    if (P.cannot.length) cl.textContent = t("plans.cannotMatch");
    // one small line when the nationality has a national house
    const mine = models.filter((m) => m.route.type === "national" && m.route.countries.includes(P.country));
    const nl = $("natLine"); nl.textContent = ""; nl.hidden = !mine.length;
    const ne = $("natExplain"); if (ne) { ne.hidden = !mine.length; ne.textContent = J.t("plans.natExplain"); }
    if (mine.length) {
      const parts = t("plans.nationalLine", { house: "\u0000" }).split("\u0000");
      nl.append(parts[0]);
      mine.forEach((m, i) => { if (i) nl.append(", "); nl.appendChild(UI.link(m.name, "maisons.html#h-" + m.id, "", false)); });
      nl.append(parts[1] || "");
    }
  }

  // ------------------------------------------------------------ loading + saving the answers (Supabase, table quiz_answers)
  function complete(a) { return !!(a && a.budget && a.study && a.nationality && a.arrival && a.arrival.month && a.arrival.year); }
  function readSession() { try { const q = JSON.parse(sessionStorage.getItem(SESSION_KEY)); return q && q.done && complete(q.answers) ? q.answers : null; } catch (e) { return null; } }

  async function loadAnswers(client, user) {
    const fresh = readSession();
    if (fresh) {
      // just finished the quiz: save it (this replaces the old answers), then forget the temporary copy
      const res = await client.from("quiz_answers").upsert({ user_id: user.id, answers: fresh, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (res.error) return { answers: fresh, error: "save" };
      try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* storage blocked */ }
      return { answers: fresh };
    }
    const res = await client.from("quiz_answers").select("answers").eq("user_id", user.id).maybeSingle();
    if (res.error) return { error: "load" };
    return { answers: res.data && complete(res.data.answers) ? res.data.answers : null };
  }
  const showError = (key) => { const e = $("plansError"); e.dataset.key = key; e.querySelector("span").textContent = t(key); e.hidden = false; };

  async function main(user) {
    const body = $("plansBody");
    try {
      const [out, D] = await Promise.all([
        loadAnswers(window.CiteAuth.client, user),
        fetch("data/houses.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      ]);
      if (out.error && !out.answers) { showError(out.error === "save" ? "plans.errSave" : "plans.errLoad"); body.hidden = false; return; }
      if (!out.answers) { $("plansEmpty").hidden = false; return; }
      const models = window.HouseModel.build(window.JOURNEY_DATA, D).houses;
      body.hidden = false;
      if (out.error) showError("plans.errSave");
      render(out.answers, models);
    } catch (e) {
      showError("plans.errLoad"); body.hidden = false;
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

  window.JourdanPlans = { buildPlans, lowestOffer };   // for the tests
  J.init(() => {
    if (last) render(last.A, last.models);
    const e = $("plansError"); if (e && e.dataset.key) e.querySelector("span").textContent = t(e.dataset.key);
  });
  if ($("plansRoot")) J.ready.then(gate);
})();
