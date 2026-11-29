// Jourdan: house.js. House-specific timeline for house.html?id=SLUG (signed-in people only).
// General CIUP steps (Official, ciup-verified-info.md) + this house's route (journey-data.js) + any real house-specific
// deadline / committee / document found by scripts/extract-houses.js, each with its source. Nothing is invented.
// All text is set with textContent (never as HTML). Checklist ticks are saved in localStorage, per house.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const link = (text, href, cls) => { const a = el("a", cls || "", text); a.href = href; if (/^https?:/.test(href)) { a.target = "_blank"; a.rel = "noopener"; } return a; };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const niceDate = (iso) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || ""); return m ? Number(m[3]) + " " + MON[Number(m[2]) - 1] + " " + m[1] : ""; };
  const cut = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);
  const APPLY_EN = "https://www.ciup.fr/en/apply-for-accommodation/";
  const FORM = "https://bienvenue.ciup.fr/questionnaire/";

  const official = (txt) => el("span", "label label--official", txt || "Official");
  const unverified = () => el("span", "tag tag--unknown", "Not verified yet");
  function srcLine(label, href, text) { const p = el("p", "src"); if (label) p.appendChild(label); p.append(" "); p.appendChild(link(text, href)); return p; }
  function quote(q) {
    const w = el("div", "hquote");
    w.appendChild(el("blockquote", "quote", "“" + cut(q.sentence, 320) + "”"));
    const f = el("p", "hquote__src");
    f.appendChild(unverified()); f.append(" ");
    f.appendChild(link(q.official === "ciup" ? "From the official ciup.fr page ↗" : "From the house's official site ↗", q.sourceUrl));
    w.appendChild(f);
    return w;
  }

  function section(n, title, id) {
    const s = el("section", "hsec"); s.id = id || "step-" + n; s.tabIndex = -1;
    s.setAttribute("aria-labelledby", s.id + "-t");
    const h = el("h2", "", (n ? "Step " + n + " · " : "") + title); h.id = s.id + "-t";
    s.appendChild(h);
    return s;
  }

  function build(m) {
    document.title = "Jourdan · " + m.name + " timeline";
    $("hName").textContent = m.name;
    const tags = $("hTags"); tags.textContent = "";
    if (m.route.type === "national" && m.route.countries.length) tags.appendChild(el("span", "tag tag--national", "National house · " + m.route.countries.join(", ")));
    else if (m.route.type === "school") tags.appendChild(el("span", "tag", "School house"));
    else tags.appendChild(el("span", "tag tag--unknown", "Route: not verified yet"));
    const steps = [];
    const box = $("hSteps"); box.textContent = "";

    // 1. eligibility
    let s = section(1, "Check you can apply");
    let p = el("p", ""); p.appendChild(official()); p.append(" Students need to be enrolled in a Master's or doctorate (Bac+4 or equivalent) at a French public or private higher-education institution, preferably in Île-de-France. Researchers, artists and passing guests have their own conditions.");
    s.appendChild(p);
    s.appendChild(srcLine(null, "eligibility.html", "See all four profiles →"));
    if (m.extraConditions.length) {
      s.appendChild(el("h3", "", "Extra conditions for this house"));
      const ul = el("ul", "hlist");
      m.extraConditions.forEach((c) => { const li = el("li", "", c.text + " "); li.appendChild(official()); li.append(" "); li.appendChild(link("Source ↗", c.source)); if (c.checked) li.append(" (checked " + niceDate(c.checked) + ")"); ul.appendChild(li); });
      s.appendChild(ul);
    } else s.appendChild(el("p", "muted", "Some houses have additional conditions on their own pages. We found none written for this house: check its official page."));
    box.appendChild(s); steps.push([1, "Check you can apply"]);

    // 2. route
    s = section(2, "Your route");
    p = el("p", ""); p.appendChild(official()); p.append(" ");
    if (m.route.type === "national") p.append("This is the national house for " + m.route.countries.join(", ") + ". If you are from there, it is your point of contact. Admission then covers the whole Cité, and you can be placed in another house (CIUP calls this “brassage”).");
    else if (m.route.type === "school") p.append("This is a school house: its point of contact is that house only, for students of that school.");
    else p.append("The official country list does not link this house to a country, so we can't tell you its route yet (not verified). Ask the house, or use the central admissions service, which is open to everyone else.");
    s.appendChild(p);
    if (m.route.type !== "unknown") s.appendChild(srcLine(null, m.routeSources[0] || "https://www.ciup.fr/maisons-liste/", "Source: ciup.fr official list" + (m.route.checked ? " (checked " + niceDate(m.route.checked) + ")" : "") + " ↗"));
    else s.appendChild(el("p", "", "Route: not verified yet"));
    box.appendChild(s); steps.push([2, "Your route"]);

    // 3. documents
    s = section(3, "Prepare your documents");
    p = el("p", ""); p.appendChild(official()); p.append(" CIUP's application page lists two documents: a copy of your passport or ID card, and an ID photo. No other document is listed there.");
    s.appendChild(p);
    p = el("p", ""); p.append("Your tick-list is below. ");
    const toCl = el("button", "linkbtn", "Go to my checklist ↓"); toCl.type = "button"; toCl.addEventListener("click", () => goTo("checklist"));
    p.appendChild(toCl); s.appendChild(p);
    box.appendChild(s); steps.push([3, "Prepare your documents"]);

    // 4. apply
    s = section(4, "Apply online");
    p = el("p", ""); p.appendChild(official()); p.append(" Applications are online only. Fill in the form for your profile, create a username and password, then click “send”. You should get an automatic acknowledgement email; if you don't, submit again.");
    s.appendChild(p);
    s.appendChild(srcLine(null, FORM, "Open the official form ↗"));
    if (m.applicationNotes.length) m.applicationNotes.forEach((n) => { const q = el("p", ""); q.appendChild(official()); q.append(" " + n.text + " "); q.appendChild(link("Source ↗", n.source)); s.appendChild(q); });
    if (m.applyAll.length) {
      s.appendChild(el("h3", "", "What this house says about applying"));
      s.appendChild(el("p", "muted", "Quotes copied from the page, in the original language. They are not rules or steps: read the page."));
      m.applyAll.forEach((q) => s.appendChild(quote(q)));
    } else s.appendChild(el("p", "muted", "This house has no application details of its own on the pages we read."));
    box.appendChild(s); steps.push([4, "Apply online"]);

    // 5. committee
    s = section(5, "Committees review your request");
    p = el("p", ""); p.appendChild(official()); p.append(" Admissions committees meet several times a year. No processing time is published. There is no deadline: new residents are accepted throughout the academic year. For a September arrival, the French page says to apply from April and the English page says requests must be completed in April: the two differ, so check with CIUP.");
    s.appendChild(p);
    s.appendChild(srcLine(null, APPLY_EN, "Source: ciup.fr, Apply for accommodation ↗"));
    if (m.deadlines.length) {
      s.appendChild(el("h3", "", "Deadlines or committee dates found for this house"));
      m.deadlines.forEach((q) => s.appendChild(quote(q)));
    } else s.appendChild(el("p", "muted", "We found no house-specific deadline or committee date written on this house's pages."));
    box.appendChild(s); steps.push([5, "Committees review"]);

    // 6. answer
    s = section(6, "You get your answer");
    p = el("p", ""); p.appendChild(official()); p.append(" The result is sent by email to the address in your application, whatever the outcome. If you have no accommodation offer 15 days before your desired arrival date, your application has not been accepted.");
    s.appendChild(p);
    s.appendChild(srcLine(null, APPLY_EN, "Source: ciup.fr ↗"));
    box.appendChild(s); steps.push([6, "Your answer"]);

    // steps navigation
    const nav = $("hStepsNav"); nav.textContent = "";
    steps.forEach(([n, t]) => {
      const li = el("li", ""); const b = el("button", "hstep-btn"); b.type = "button";
      b.appendChild(el("span", "hstep-btn__n", String(n))); b.appendChild(el("span", "", t));
      b.addEventListener("click", () => goTo("step-" + n));
      li.appendChild(b); nav.appendChild(li);
    });

    buildChecklist(m);
    buildLinks(m);
  }

  function goTo(id) {
    const t = $(id); if (!t) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    t.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    t.focus({ preventScroll: true });
  }

  // ---------- checklist (ticks saved per house in localStorage) ----------
  function buildChecklist(m) {
    const KEY = "jourdanChecklist:" + m.id;
    let ticked = [];
    try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) ticked = v; } catch (e) { /* none saved */ }
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ticked)); } catch (e) { /* storage blocked */ } };
    const items = [
      { key: "id-copy", text: "A copy of your passport or an official ID card", label: "Official" },
      { key: "id-photo", text: "An ID photo", label: "Official" }
    ];
    m.documents.forEach((d, i) => items.push({ key: "doc-" + i, text: cut(d.sentence, 240), quote: d }));
    $("clSub").textContent = "Official: the ID copy and the ID photo are the only documents listed on CIUP's application page. Individual houses may ask for more.";
    const list = $("clList"); list.textContent = "";
    const count = $("clCount");
    const update = () => { count.textContent = ticked.length + " of " + items.length + " ticked"; };
    items.forEach((it, i) => {
      const li = el("li", "checklist__item");
      const lab = el("label", "check");
      const inp = el("input", ""); inp.type = "checkbox"; inp.id = "cl-" + i; inp.checked = ticked.includes(it.key);
      inp.addEventListener("change", () => { ticked = ticked.filter((k) => k !== it.key); if (inp.checked) ticked.push(it.key); save(); update(); });
      lab.appendChild(inp);
      const t = el("span", "");
      t.append(it.text + " ");
      if (it.label) t.appendChild(official(it.label));
      lab.appendChild(t);
      li.appendChild(lab);
      if (it.quote) {
        const f = el("p", "hquote__src");
        f.append("From the house's site: "); f.appendChild(unverified()); f.append(" ");
        f.appendChild(link(it.quote.official === "ciup" ? "ciup.fr ↗" : "Source ↗", it.quote.sourceUrl));
        li.appendChild(f);
      }
      list.appendChild(li);
    });
    update();
    const hh = $("clHouse"); hh.textContent = "";
    if (!m.documents.length) {
      const b = el("div", "notice");
      b.appendChild(el("strong", "", "This house doesn't publish its document list online → contact it. "));
      if (m.email) { b.append("Email: "); b.appendChild(link(m.email.value, "mailto:" + m.email.value)); b.append("."); }
      else { b.append("No contact email is published on the pages we read: use the official page "); b.appendChild(link(m.ciupUrl.replace("https://www.", "") + " ↗", m.ciupUrl)); b.append("."); }
      hh.appendChild(b);
    } else {
      hh.appendChild(el("p", "muted", "The extra items above are quotes from the house's pages. They are not verified and may be out of date: confirm them with the house."));
    }
    $("startBtn").onclick = () => goTo("checklist");
  }

  // ---------- links (always shown, even when the house's own website could not be read) ----------
  function buildLinks(m) {
    const ul = $("lkList"); ul.textContent = "";
    const add = (node) => { const li = el("li", ""); li.appendChild(node); ul.appendChild(li); return li; };
    add(link("This house's official page on ciup.fr ↗", m.ciupUrl));
    if (m.site) add(link("The house's own website ↗ (" + m.site.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") + ")", m.site));
    add(link("Central CIUP application form ↗", FORM));
    if (m.email) { const li = add(el("span", "", "Contact email: ")); li.appendChild(link(m.email.value, "mailto:" + m.email.value)); }
    else add(el("span", "muted", "Contact email: not published on the pages we read."));
    if (m.contact && (m.contact.phone || m.contact.address)) {
      const parts = [m.contact.address, m.contact.phone].filter(Boolean).join(" · ");
      const li = add(el("span", "", "Address and phone: " + parts + " ")); li.appendChild(official()); if (m.contact.source) { li.append(" "); li.appendChild(link("Source ↗", m.contact.source)); }
    }
    if (m.siteProblem) {
      const why = m.siteProblem.kind === "no-admissions-link"
        ? "We opened this house's own website but found no admissions page there, so none of its text is used here. Please check it by hand."
        : "We could not read this house's own website automatically (" + (m.siteProblem.status ? "HTTP " + m.siteProblem.status : (m.siteProblem.error || "no answer")) + "). Please check it by hand.";
      add(el("span", "muted", why));
    } else if (!m.site) add(el("span", "muted", "The ciup.fr page of this house links to no website of its own."));
  }

  // ---------- load: login first, then the data ----------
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
      fetch("data/houses.json", { cache: "no-cache" })
        .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then((D) => {
          loading.hidden = true;
          const M = window.HouseModel.build(window.JOURNEY_DATA, D).houses;
          const m = M.find((h) => h.id === id);
          if (!m) { $("houseMissing").hidden = false; return; }
          build(m);
          $("houseBody").hidden = false;
        })
        .catch(() => { loading.textContent = "We couldn't load the house data. Check your connection and reload the page."; });
    });
  }
  window.JourdanHouse = { build };
  if ($("houseRoot")) gate();
})();
