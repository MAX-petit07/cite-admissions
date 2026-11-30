// Jourdan: timeline.js. The public timeline: one stepper, six steps. Text comes from the language files.
(function () {
  "use strict";
  const J = window.Jourdan, $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function draw() {
    const ol = $("#stepper"); ol.textContent = "";
    for (let i = 1; i <= 6; i++) {
      const li = el("li", "step");
      li.appendChild(el("span", "step__n", J.fmtNum(i)));
      const b = el("div", "step__t");
      b.appendChild(el("strong", "", J.t("tl.s" + i + ".t")));
      b.appendChild(el("span", "", J.t("tl.s" + i + ".d")));
      if (i === 4) b.appendChild(el("span", "step__note", J.t("tl.s4.note")));
      li.appendChild(b); ol.appendChild(li);
    }
    const signed = J.signed();
    const btn = $("#tlBtn"); btn.textContent = J.t(signed ? "tl.ctaPlans" : "nav.signup"); btn.setAttribute("href", signed ? "plans.html" : "account.html");
  }
  J.init(draw);
  document.addEventListener("jourdan:signed", draw);
})();
