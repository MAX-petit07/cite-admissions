// Jourdan — the quiz: 6 questions, one per screen. Answers are saved in this browser (localStorage).
// All text is set with textContent (never innerHTML).
(function () {
  "use strict";
  const J = window.Jourdan, t = (k, v) => J.t(k, v);
  let started = false;
  const KEY = "jourdanQuiz";   // sessionStorage: answers live only in this tab until you are signed in
  const TOTAL = 6;

  // The names of the 31 countries that have a national house on ciup.fr are written exactly as in journey-data.js,
  // so the plans page can compare them (for example "Korea" is how CIUP names it).
  const OTHER = "Other / stateless";   // stored value, shown translated
  const COUNTRIES = window.JOURDAN_COUNTRIES.slice();

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let data = { answers: {}, step: 1, done: false };
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (saved && typeof saved === "object" && saved.answers) data = { answers: saved.answers, step: Number(saved.step) || 1, done: saved.done === true };
  } catch (e) { /* no saved answers */ }
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage blocked */ } };
  try { localStorage.removeItem("maniQuiz"); } catch (e) { /* older versions kept answers in localStorage: removed, results are only for signed-in people */ }
  const signedIn = () => { try { return Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k)); } catch (e) { return false; } };
  const qs = new URLSearchParams(location.search);
  if (qs.get("edit") === "1") { data.done = false; data.step = 1; save(); }
  if (qs.get("retake") === "1") { Object.keys(data.answers).forEach((k) => delete data.answers[k]); data.step = 1; data.done = false; save(); }   // retaking replaces the saved answers once finished
  if (qs.get("need") === "1") { const n = document.getElementById("qNeed"); if (n) n.hidden = false; }

  const form = $("#quizForm");
  const steps = $$(".qstep");
  let A = data.answers;

  // ---------- build the country list, the month and the year pickers ----------
  const list = $("#countryList");
  const month = $("#arrMonth"), year = $("#arrYear");
  const nameOf = (c) => (c === OTHER ? t("q.other") : J.countryName(c));
  function buildLists() {
    const cur = $('input[name="nationality"]:checked');
    const keep = cur ? cur.value : A.nationality;
    list.textContent = "";
    const sorted = COUNTRIES.map((c) => ({ c, n: nameOf(c) })).sort((a, b) => a.n.localeCompare(b.n, J.lang())).concat([{ c: OTHER, n: nameOf(OTHER) }]);
    sorted.forEach(({ c, n }) => {
      const label = document.createElement("label");
      label.className = "answer";
      const input = document.createElement("input");
      input.type = "radio"; input.name = "nationality"; input.value = c;
      if (c === keep) input.checked = true;
      const mark = document.createElement("span");
      mark.className = "answer__mark"; mark.setAttribute("aria-hidden", "true");
      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg"); svg.setAttribute("viewBox", "0 0 24 24");
      const path = document.createElementNS(svgNS, "path"); path.setAttribute("d", "m5 12.5 4.5 4.5L19 7.5");
      svg.appendChild(path); mark.appendChild(svg);
      const text = document.createElement("span"); text.textContent = n;
      label.append(input, mark, text);
      list.appendChild(label);
    });
    const mv = month.value, yv = year.value;
    while (month.options.length > 1) month.options[1].replaceWith();
    for (let i = 1; i <= 12; i++) {
      const o = document.createElement("option"); o.value = String(i);
      try { o.textContent = new Intl.DateTimeFormat(J.lang() === "zh" ? "zh-Hans" : J.lang(), { month: "long" }).format(new Date(2027, i - 1, 1)); } catch (e) { o.textContent = String(i); }
      month.appendChild(o);
    }
    // Populate years from current year forward (never past years) (#14)
    const nowY = new Date().getFullYear();
    if (year.options.length < 2) {
      for (let y = nowY; y <= nowY + 2; y++) { const o = document.createElement("option"); o.value = String(y); o.textContent = String(y); year.appendChild(o); }
    }
    // Filter months: if the selected year is the current year, hide past months
    const selYear = Number(yv) || nowY;
    const nowM = new Date().getMonth() + 1; // 1-12
    [...month.options].forEach((o, idx) => { if (idx === 0) return; o.hidden = selYear === nowY && Number(o.value) < nowM; });
    month.value = mv; year.value = yv;
    filterCountries();
  }

  // ---------- put saved answers back ----------
  function restore() {
    ["budget", "payer", "study", "nationality"].forEach((k) => {
      const el = $(`input[name="${k}"][value="${CSS.escape(A[k] || "")}"]`);
      if (el) el.checked = true;
    });
    (A.prefs || []).forEach((v) => { const el = $(`input[name="prefs"][value="${v}"]`); if (el) el.checked = true; });
    if (A.arrival) { month.value = String(A.arrival.month || ""); year.value = String(A.arrival.year || ""); }
    updateNotes();
  }

  function collect() {
    ["budget", "payer", "study", "nationality"].forEach((k) => {
      const el = $(`input[name="${k}"]:checked`);
      if (el) A[k] = el.value; else delete A[k];
    });
    A.prefs = $$('input[name="prefs"]:checked').map((e) => e.value);
    if (month.value && year.value) A.arrival = { month: Number(month.value), year: Number(year.value) };
    else if (month.value || year.value) A.arrival = { month: Number(month.value) || 0, year: Number(year.value) || 0 };
    else delete A.arrival;
  }

  function updateNotes() {
    $("#payerNote").hidden = !(A.payer === "scholarship" || A.payer === "mix");
    $("#studyNote").hidden = A.study !== "other";
  }

  // ---------- showing a step ----------
  function show(n, focus = true) {
    data.step = n; save();
    steps.forEach((s) => s.classList.toggle("is-active", Number(s.dataset.q) === n));
    $("#qcount").textContent = t("q.count", { n: J.fmtNum(n), total: J.fmtNum(TOTAL) });
    const track = $("#qtrack");
    track.setAttribute("aria-valuenow", String(n));
    track.firstElementChild.style.setProperty("--p", String(n / TOTAL));
    $("#qBack").hidden = n === 1;
    $("#qNext").textContent = t(n === TOTAL ? "q.seeResult" : "q.next");
    $$(".qerror").forEach((e) => { e.hidden = true; });
    if (focus) {
      const h = $(`.qstep[data-q="${n}"] h2`);
      if (h) h.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" });
    }
  }

  // The end of the quiz: nobody sees results here. Signed-in people go straight to their plans (plans.html checks the login),
  // everybody else sees the "create an account or log in" screen. The answers stay in sessionStorage meanwhile.
  function showResult() {
    if (signedIn()) { location.replace("plans.html"); return; }
    $("#quizForm").hidden = true;
    $("#qprogress").hidden = true;
    $("#qresult").hidden = false;
    const h = $("#qrt");
    if (h) h.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" });
  }

  function problem(n) {
    if (n === 1 && !A.budget) return t("q.err.choose");
    if (n === 2 && !A.payer) return t("q.err.choose");
    if (n === 3 && !A.study) return t("q.err.choose");
    if (n === 4 && !A.nationality) return t("q.err.country");
    if (n === 5 && !(A.arrival && A.arrival.month && A.arrival.year)) return t("q.err.date");
    return "";
  }

  // ---------- events ----------
  // Re-filter months when year changes so past months are hidden (#14)
  year.addEventListener("change", () => { buildLists(); collect(); save(); });
  form.addEventListener("change", () => {
    collect(); updateNotes(); save();
    // Clear the validation error for the current step as soon as an answer is selected (#12)
    const err = $(`.qstep[data-q="${data.step}"] .qerror`);
    if (err) err.hidden = true;
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    collect(); save();
    const n = data.step;
    const msg = problem(n);
    const err = $(`.qstep[data-q="${n}"] .qerror`);
    if (msg) { err.textContent = msg; err.hidden = false; return; }
    err.hidden = true;
    if (n < TOTAL) show(n + 1);
    else { data.done = true; save(); showResult(); }
  });
  $("#qBack").addEventListener("click", () => { collect(); save(); if (data.step > 1) show(data.step - 1); });
  $("#qEdit").addEventListener("click", () => { data.done = false; save(); $("#quizForm").hidden = false; $("#qprogress").hidden = false; $("#qresult").hidden = true; show(1); });
  $("#qRestart").addEventListener("click", () => {
    Object.keys(A).forEach((k) => delete A[k]);   // keep the same object, so later answers are still saved
    data.step = 1; data.done = false;
    save();
    form.reset();
    $$(".countries .answer").forEach((l) => { l.hidden = false; });
    $("#countrySearch").value = "";
    countCountries();
    updateNotes();
    $("#quizForm").hidden = false;
    $("#qprogress").hidden = false;
    $("#qresult").hidden = true;
    show(1);
  });

  // searchable country list
  const norm = (x) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  function countCountries() {
    const shown = $$(".countries .answer").filter((l) => !l.hidden).length;
    $("#countryCount").textContent = shown === 0 ? t("q.noCountry") : t("q.countries", { count: shown });
  }
  function filterCountries() {
    const q = norm($("#countrySearch").value.trim());
    $$(".countries .answer").forEach((l) => { l.hidden = !norm($("span:last-child", l).textContent).includes(q); });
    countCountries();
  }
  $("#countrySearch").addEventListener("input", filterCountries);
  // pressing Enter in the search box must not submit the form
  $("#countrySearch").addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });

  // ---------- start ----------
  J.init(() => {
    buildLists(); restore(); countCountries();
    if (!started) {
      started = true;
      if (data.done) { show(data.step || TOTAL, false); showResult(); }
      else show(Math.min(Math.max(data.step, 1), TOTAL), false);
    } else show(data.step, false);
  });
})();
