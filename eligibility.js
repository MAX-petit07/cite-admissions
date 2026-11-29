// Jourdan: eligibility.js. Four profiles, nationality search -> linked house(s), three ways to apply.
// Data: data/houses.json + journey-data.js (house-model.js). All text from the language files, set with textContent.
(function () {
  "use strict";
  const J = window.Jourdan, t = (k, v) => J.t(k, v);
  const $ = (s) => document.querySelector(s);
  const input = $("#natInput"), list = $("#natList"), out = $("#natResult");
  if (!input || !window.JOURDAN_COUNTRIES) return;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const clean = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  let houses = null, byName = {};

  function drawStatic() {
    const pc = $("#profileCards"); pc.textContent = "";
    ["students", "researchers", "artists", "guests"].forEach((k) => {
      const li = el("li", "ecard"); li.appendChild(el("h3", "", t("el.p." + k + ".t")));
      li.appendChild(el("p", "", t("el.p." + k + ".1"))); li.appendChild(el("p", "", t("el.p." + k + ".2"))); pc.appendChild(li);
    });
    const wc = $("#wayCards"); wc.textContent = "";
    ["school", "national", "central"].forEach((k) => { const li = el("li", "way"); li.appendChild(el("strong", "", t("el.w." + k + ".t"))); li.appendChild(el("span", "", t("el.w." + k + ".d"))); wc.appendChild(li); });
    const b = $("#eligBtn"); b.textContent = t(J.signed() ? "tl.ctaPlans" : "el.cta"); b.setAttribute("href", J.signed() ? "plans.html" : "account.html");
  }

  function drawList() {
    list.textContent = ""; byName = {};
    window.JOURDAN_COUNTRIES.forEach((c) => { const n = J.countryName(c); byName[clean(n)] = c; byName[clean(c)] = c; const o = document.createElement("option"); o.value = n; list.appendChild(o); });
  }

  function show() {
    out.textContent = "";
    const country = byName[clean(input.value)];
    if (!country) return;
    const box = el("div", "natout");
    if (!houses) { box.appendChild(el("p", "hint", t("el.noData"))); out.appendChild(box); return; }
    const mine = houses.filter((m) => m.route.type === "national" && m.route.countries.includes(country));
    if (mine.length) {
      box.appendChild(el("h3", "", t("el.linked", { count: mine.length })));
      const ul = el("ul", "nathouses");
      mine.forEach((m) => {
        const li = el("li", "nathouse"); li.appendChild(el("strong", "", m.name));
        const a = el("a", "btn btn--light btn--sm", t("el.seeHouse")); a.href = "maisons.html#h-" + m.id; li.appendChild(a); ul.appendChild(li);
      });
      box.appendChild(ul);
      box.appendChild(el("p", "hint", t("el.mix")));
    } else {
      box.appendChild(el("p", "", t("el.noHouse")));
      const a = el("a", "btn btn--light btn--sm", t("el.openForm")); a.href = "https://bienvenue.ciup.fr/questionnaire/"; a.target = "_blank"; a.rel = "noopener"; box.appendChild(a);
    }
    out.appendChild(box);
  }
  input.addEventListener("input", show); input.addEventListener("change", show);

  fetch("data/houses.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(); return r.json(); })
    .then((D) => { houses = window.HouseModel.build(window.JOURNEY_DATA, D).houses; show(); }).catch(() => { houses = null; });
  J.init(() => { drawStatic(); const v = input.value; drawList(); show(); });
  document.addEventListener("jourdan:signed", drawStatic);
})();
