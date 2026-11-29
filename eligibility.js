// Jourdan: eligibility.js. Nationality search -> the house(s) linked to it on the official country list.
// Data: data/houses.json + journey-data.js (merged by house-model.js). All text is set with textContent.
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const input = $("#natInput"), list = $("#natList"), out = $("#natResult");
  if (!input || !window.JOURDAN_COUNTRIES) return;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const link = (text, href, cls) => { const a = el("a", cls || "", text); a.href = href; if (/^https?:/.test(href)) { a.target = "_blank"; a.rel = "noopener"; } return a; };
  const clean = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const niceDate = (iso) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || ""); return m ? Number(m[3]) + " " + MON[Number(m[2]) - 1] + " " + m[1] : ""; };

  window.JOURDAN_COUNTRIES.forEach((c) => { const o = document.createElement("option"); o.value = c; list.appendChild(o); });

  // signed in? (only a look at the browser's storage, no request)
  try {
    if (Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k))) {
      const cta = $("[data-auth-cta]");
      if (cta) { cta.setAttribute("href", "plans.html"); cta.firstChild.textContent = "See my plans "; }
    }
  } catch (e) { /* storage blocked */ }

  let houses = null;

  function houseItem(m) {
    const li = el("li", "nathouse");
    li.appendChild(el("strong", "", m.name));
    const links = el("span", "nathouse__links");
    links.appendChild(link("See the house card →", "maisons.html#h-" + m.id));
    links.appendChild(link("Official page ↗", m.ciupUrl));
    li.appendChild(links);
    return li;
  }

  function show(country) {
    out.textContent = "";
    if (!houses) { out.appendChild(el("p", "muted", "The house data could not be loaded. Please check the official country list on ciup.fr/maisons-liste.")); return; }
    const mine = houses.filter((m) => m.route.type === "national" && m.route.countries.includes(country));
    const box = el("div", "natout");
    box.appendChild(el("h3", "", "Nationality: " + country));
    if (mine.length) {
      box.appendChild(el("p", "", mine.length === 1 ? "The official country list links this house to your nationality:" : "The official country list links these houses to your nationality:"));
      const ul = el("ul", "nathouses"); mine.forEach((m) => ul.appendChild(houseItem(m))); box.appendChild(ul);
      const src = el("p", "src");
      src.appendChild(el("span", "label label--official", "Official"));
      src.append(" ");
      src.appendChild(link("Source: ciup.fr/maisons-liste, country filter (checked " + niceDate(mine[0].route.checked) + ") ↗", "https://www.ciup.fr/maisons-liste/"));
      box.appendChild(src);
    } else {
      box.appendChild(el("p", "", "No national house is listed for this nationality on the official country list. Apply through the central admissions service."));
      const p = el("p", "");
      p.appendChild(link("Open the online application form ↗", "https://bienvenue.ciup.fr/questionnaire/", "btn btn--light btn--sm"));
      box.appendChild(p);
    }
    const others = houses.filter((m) => m.route.type === "unknown");
    const schools = houses.filter((m) => m.route.type === "school");
    const d = el("details", "natmore");
    d.appendChild(el("summary", "", "Other houses: " + others.length + " with no country on the official list"));
    d.appendChild(el("p", "muted", "Which nationalities these houses accept is not verified yet: ciup.fr does not say on the list. Ask the house or CIUP's central admissions service."));
    const ul = el("ul", "nathouses"); others.forEach((m) => ul.appendChild(houseItem(m))); d.appendChild(ul);
    box.appendChild(d);
    if (schools.length) box.appendChild(el("p", "muted", "School houses (only for students of that school): " + schools.map((m) => m.name).join(", ") + "."));
    out.appendChild(box);
  }

  const byName = {}; window.JOURDAN_COUNTRIES.forEach((c) => { byName[clean(c)] = c; });
  function onInput() {
    const c = byName[clean(input.value)];
    if (c) show(c); else out.textContent = "";
  }
  input.addEventListener("input", onInput);
  input.addEventListener("change", onInput);

  fetch("data/houses.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then((D) => { houses = window.HouseModel.build(window.JOURNEY_DATA, D).houses; onInput(); })
    .catch(() => { houses = null; onInput(); });
})();
