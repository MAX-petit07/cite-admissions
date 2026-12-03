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

  // --- Calendar export ---
  (function () {
    const gate = $("#calAuthGate"), calForm = $("#calAuthForm");
    const btnGoogle = $("#calBtnGoogle"), btnIcs = $("#calBtnIcs");
    const inp = $("#calDate"), evPanel = $("#calEvents");
    if (!gate || !calForm) return;

    function drawCalGate() {
      const signed = J.signed();
      gate.hidden = signed;
      calForm.hidden = !signed;
    }
    drawCalGate();
    document.addEventListener("jourdan:signed", drawCalGate);

    if (!btnGoogle || !inp) return;
    inp.min = new Date().toISOString().slice(0, 10);

    // Pre-fill from quiz answers if available (#16)
    (function () {
      try {
        const q = JSON.parse(sessionStorage.getItem("jourdanQuiz"));
        if (q && q.answers && q.answers.arrival) {
          const { month, year } = q.answers.arrival;
          if (month && year) {
            const val = year + "-" + String(month).padStart(2, "0") + "-01";
            if (val >= inp.min) inp.value = val;
          }
        }
      } catch (e) { /* storage blocked or no quiz */ }
    })();

    function pad(n) { return String(n).padStart(2, "0"); }
    function fmt(d) { return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()); }
    function shift(d, days) { const r = new Date(d); r.setDate(r.getDate() + days); return r; }
    function esc(s) { return s.replace(/[,;\\]/g, "\\$&").replace(/\n/g, "\\n"); }
    function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2) + "@jourdan.ciup"; }

    function getEvents(arrival) {
      const now = new Date();
      const isSep = arrival.getMonth() === 8;
      let applyBy = isSep ? new Date(arrival.getFullYear(), 3, 1) : shift(arrival, -90);
      if (applyBy < now) applyBy = new Date(now);
      const answerBy = shift(arrival, -15);
      return [
        { date: now,      title: "Start CIUP application – Steps 1–3",        desc: "Check eligibility, choose your route and prepare your ID copy and photo.", url: "https://www.ciup.fr/en/apply-for-accommodation/" },
        { date: applyBy,  title: "Complete CIUP application", desc: "Submit at bienvenue.ciup.fr/questionnaire." + (isSep ? " September arrivals: check the April deadline on ciup.fr." : ""), url: "https://bienvenue.ciup.fr/questionnaire/" },
        { date: answerBy, title: "Last day to receive an offer",               desc: "If no offer arrives by 15 days before your arrival date, the application was likely not accepted. Check ciup.fr/contact.", url: "https://www.ciup.fr/contact/" },
        { date: arrival,  title: "Target arrival at CIUP – Paris",             desc: "Target move-in at the Cite internationale universitaire de Paris, 17 boulevard Jourdan, 75014 Paris.", url: "https://www.ciup.fr" },
      ];
    }

    function googleCalUrl(ev) {
      const p = new URLSearchParams({
        action: "TEMPLATE",
        text: ev.title,
        dates: fmt(ev.date) + "/" + fmt(shift(ev.date, 1)),
        details: ev.desc + "\n\n" + (ev.url || ""),
      });
      return "https://calendar.google.com/calendar/render?" + p.toString();
    }

    function vevent(ev) {
      return [
        "BEGIN:VEVENT",
        "UID:" + uid(),
        "DTSTART;VALUE=DATE:" + fmt(ev.date),
        "DTEND;VALUE=DATE:" + fmt(shift(ev.date, 1)),
        "SUMMARY:" + esc(ev.title),
        "DESCRIPTION:" + esc(ev.desc),
        ev.url ? "URL:" + ev.url : "",
        "END:VEVENT",
      ].filter(Boolean).join("\r\n");
    }

    function buildICS(events) {
      return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Jourdan//CIUP Application Timeline//EN","CALSCALE:GREGORIAN","METHOD:PUBLISH",
        ...events.map(vevent),
        "END:VCALENDAR"].join("\r\n");
    }

    function getArrival() {
      if (!inp.value) {
        // Show a message pointing to the date field rather than silently focusing (#16)
        const msg = document.getElementById("calDateMsg");
        if (msg) { msg.hidden = false; }
        inp.focus(); return null;
      }
      const d = new Date(inp.value + "T12:00:00");
      return isNaN(d) ? null : d;
    }

    // "1 Sept 2027" format (#16)
    function fmtDisplay(d) {
      return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    }

    // Google Calendar: show individual event links in a panel
    btnGoogle.addEventListener("click", function () {
      const arrival = getArrival(); if (!arrival) return;
      const events = getEvents(arrival);
      evPanel.innerHTML = "";
      const heading = document.createElement("p");
      heading.className = "cal-events__head";
      heading.textContent = "Click each event to add it to Google Calendar:";
      evPanel.appendChild(heading);
      const list = document.createElement("ul");
      list.className = "cal-events__list";
      events.forEach(function (ev) {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = googleCalUrl(ev);
        a.target = "_blank";
        a.rel = "noopener";
        a.className = "cal-event-link";
        a.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>'
          + "<span><strong>" + ev.title + "</strong><em>" + fmtDisplay(ev.date) + "</em></span>";
        li.appendChild(a);
        list.appendChild(li);
      });
      evPanel.appendChild(list);
      evPanel.hidden = false;
    });

    // Apple / Outlook: download .ics
    btnIcs.addEventListener("click", function () {
      const arrival = getArrival(); if (!arrival) return;
      evPanel.hidden = true;
      const blob = new Blob([buildICS(getEvents(arrival))], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "ciup-timeline.ics";
      document.body.appendChild(a); a.click();
      document.body.removeChild(a); URL.revokeObjectURL(url);
    });

    // Hide panel and empty-message when date changes
    inp.addEventListener("change", function () {
      evPanel.hidden = true;
      const msg = document.getElementById("calDateMsg");
      if (msg) msg.hidden = true;
    });
  })();
})();
