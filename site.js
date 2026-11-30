// Jourdan: site.js. Loaded first on every page.
// 1) language engine: t("key", {vars}), plurals, Intl formatting, one JSON file per language in /i18n
// 2) shared header (menu, language selector) and footer, drawn here so every page is identical
// All text is set with textContent, never as HTML.
(function () {
  "use strict";
  const LANGS = [
    ["en", "English", "ltr"], ["fr", "Français", "ltr"], ["es", "Español", "ltr"], ["pt", "Português", "ltr"], ["de", "Deutsch", "ltr"], ["it", "Italiano", "ltr"],
    ["nl", "Nederlands", "ltr"], ["pl", "Polski", "ltr"], ["uk", "Українська", "ltr"], ["ru", "Русский", "ltr"], ["tr", "Türkçe", "ltr"], ["ar", "العربية", "rtl"],
    ["fa", "فارسی", "rtl"], ["he", "עברית", "rtl"], ["hi", "हिन्दी", "ltr"], ["bn", "বাংলা", "ltr"], ["ur", "اردو", "rtl"], ["zh", "简体中文", "ltr"],
    ["ja", "日本語", "ltr"], ["ko", "한국어", "ltr"], ["vi", "Tiếng Việt", "ltr"], ["th", "ไทย", "ltr"], ["id", "Bahasa Indonesia", "ltr"], ["sw", "Kiswahili", "ltr"]
  ];
  const HTML_LANG = { zh: "zh-Hans" };
  // fonts are only loaded for the languages that need them, so English stays fast
  const FONT = { ar: "Noto+Sans+Arabic", fa: "Noto+Sans+Arabic", ur: "Noto+Sans+Arabic", he: "Noto+Sans+Hebrew", hi: "Noto+Sans+Devanagari", bn: "Noto+Sans+Bengali", zh: "Noto+Sans+SC", ja: "Noto+Sans+JP", ko: "Noto+Sans+KR", th: "Noto+Sans+Thai" };
  const CODES = LANGS.map((l) => l[0]);
  const KEY = "jourdanLang";
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, text, attrs) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (attrs) Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k]));
    return e;
  };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* blocked */ } }
  };

  const J = (window.Jourdan = window.Jourdan || {});
  J.LANGS = LANGS.map((l) => ({ code: l[0], name: l[1], dir: l[2] }));
  const dicts = {};
  let lang = "en";
  const warned = {};
  const listeners = [];
  let readyRes; J.ready = new Promise((r) => { readyRes = r; });

  // ---------- which language ----------
  function fromBrowser() {
    const list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "en"]);
    for (const l of list) {
      const c = String(l).toLowerCase().split("-")[0];
      if (CODES.includes(c)) return c;
      if (c === "no" || c === "nb") continue;
    }
    return null;
  }
  J.browserLang = () => fromBrowser() || "en";
  const stored = store.get(KEY);
  const startLang = CODES.includes(stored) ? stored : fromBrowser() || "en";
  J.hasChosen = () => CODES.includes(store.get(KEY));

  // ---------- strings ----------
  function load(code) {
    if (dicts[code]) return Promise.resolve(dicts[code]);
    return fetch("i18n/" + code + ".json").then((r) => { if (!r.ok) throw new Error(code + " HTTP " + r.status); return r.json(); }).then((d) => (dicts[code] = d)).catch((e) => { console.warn("[i18n] cannot load", code, e.message); return (dicts[code] = {}); });
  }
  function raw(key) {
    const d = dicts[lang];
    if (d && d[key] != null) return d[key];
    if (dicts.en && dicts.en[key] != null) {
      if (lang !== "en" && !warned[key]) { warned[key] = 1; console.warn("[i18n] missing key in " + lang + ": " + key); }
      return dicts.en[key];
    }
    if (!warned[key]) { warned[key] = 1; console.warn("[i18n] unknown key: " + key); }
    return null;
  }
  J.t = function (key, vars) {
    let s = null;
    if (vars && vars.count != null) {
      const rule = new Intl.PluralRules(HTML_LANG[lang] || lang).select(vars.count);
      s = raw(key + "." + rule);
      if (s == null) s = raw(key + ".other");
    }
    if (s == null) s = raw(key);
    if (s == null) return key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
    return s;
  };
  const t = J.t;
  J.has = (key) => raw(key) != null;
  J.lang = () => lang;
  J.dir = () => (J.LANGS.find((l) => l.code === lang) || { dir: "ltr" }).dir;
  J.isRtl = () => J.dir() === "rtl";
  const loc = () => HTML_LANG[lang] || lang;
  J.fmtPrice = (n) => { try { return new Intl.NumberFormat(loc(), { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n); } catch (e) { return "€" + n; } };
  J.fmtNum = (n) => { try { return new Intl.NumberFormat(loc()).format(n); } catch (e) { return String(n); } };
  J.fmtRange = (a, b) => (a === b ? J.fmtNum(a) : J.fmtNum(a) + "–" + J.fmtNum(b));
  J.fmtDate = (iso) => { const d = new Date(iso + (iso.length === 10 ? "T12:00:00" : "")); try { return new Intl.DateTimeFormat(loc(), { day: "numeric", month: "short", year: "numeric" }).format(d); } catch (e) { return iso; } };
  J.fmtDayMonth = (day, month, year) => { try { return new Intl.DateTimeFormat(loc(), year ? { day: "numeric", month: "long", year: "numeric" } : { day: "numeric", month: "long" }).format(new Date(year || 2000, month - 1, day, 12)); } catch (e) { return day + "/" + month; } };
  J.langName = (code) => { const l = J.LANGS.find((x) => x.code === code); return l ? l.name : code; };

  // country names in the current language: the data has English names, so match them to ISO region codes once
  let regionMap = null;
  function regions() {
    if (regionMap) return regionMap;
    regionMap = {};
    try {
      const en = new Intl.DisplayNames(["en"], { type: "region" });
      for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
        const code = String.fromCharCode(a, b);
        const n = en.of(code);
        if (n && n !== code) regionMap[n] = code;
      }
      const alias = { "Côte d'Ivoire": "CI", "Ivory Coast": "CI", "Czech Republic": "CZ", "Czechia": "CZ", "Myanmar": "MM", "Burma": "MM", "Turkey": "TR", "Türkiye": "TR", "South Korea": "KR", "North Korea": "KP", "Russia": "RU", "Vietnam": "VN", "Laos": "LA", "Syria": "SY", "Iran": "IR", "Palestine": "PS", "Macedonia": "MK", "North Macedonia": "MK", "Cape Verde": "CV", "Swaziland": "SZ", "Eswatini": "SZ", "United States of America": "US", "USA": "US", "United States": "US", "United Kingdom": "GB", "UK": "GB", "Congo": "CG", "Democratic Republic of the Congo": "CD", "Hong Kong": "HK", "Taiwan": "TW", "Bolivia": "BO", "Venezuela": "VE", "Tanzania": "TZ", "Moldova": "MD", "Brunei": "BN", "East Timor": "TL", "Timor-Leste": "TL", "Kosovo": "XK" };
      Object.keys(alias).forEach((k) => { regionMap[k] = alias[k]; });
    } catch (e) { /* old browser: English names */ }
    return regionMap;
  }
  J.countryName = (en) => {
    if (lang === "en") return en;
    try { const c = regions()[en]; if (c) return new Intl.DisplayNames([loc()], { type: "region" }).of(c) || en; } catch (e) { /* keep English */ }
    return en;
  };

  // ---------- apply the strings to the page ----------
  function applyDom(root) {
    (root || document).querySelectorAll("[data-i18n]").forEach((n) => { n.textContent = t(n.getAttribute("data-i18n")); });
    (root || document).querySelectorAll("[data-i18n-attr]").forEach((n) => {
      n.getAttribute("data-i18n-attr").split(";").forEach((pair) => { const [a, k] = pair.split(":"); if (a && k) n.setAttribute(a.trim(), t(k.trim())); });
    });
  }
  J.applyDom = applyDom;
  function setMeta() {
    const page = document.body.getAttribute("data-page");
    if (!page) return;
    if (J.has("meta." + page + ".title")) document.title = t("meta." + page + ".title");
    const d = $('meta[name="description"]');
    if (d && J.has("meta." + page + ".desc")) d.setAttribute("content", t("meta." + page + ".desc"));
    const og = $('meta[property="og:title"]'); if (og) og.setAttribute("content", document.title);
  }
  function setFont() {
    document.documentElement.classList.remove("font-extra");
    if (!FONT[lang]) return;
    const id = "font-" + lang;
    if (!document.getElementById(id)) {
      const l = el("link", "", null, { id, rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=" + FONT[lang] + ":wght@400;500;600;700;800&display=swap" });
      document.head.appendChild(l);
    }
    document.documentElement.setAttribute("data-script", lang);
  }

  function render() {
    const html = document.documentElement;
    html.setAttribute("lang", HTML_LANG[lang] || lang);
    html.setAttribute("dir", J.dir());
    if (FONT[lang]) setFont(); else html.removeAttribute("data-script");
    setMeta();
    drawHeader();
    drawFooter();
    applyDom();
    listeners.forEach((f) => { try { f(lang); } catch (e) { console.error(e); } });
  }
  J.onLang = (fn) => { listeners.push(fn); };
  // run fn once strings are ready, and again after every language change
  J.init = (fn) => { J.ready.then(() => { fn(lang); J.onLang(fn); }); };

  // setLang: instant, no reload. opts.remote = false when the change came from the saved account value
  J.setLang = function (code, opts) {
    if (!CODES.includes(code)) code = "en";
    return Promise.all([load("en"), load(code)]).then(() => {
      lang = code;
      store.set(KEY, code);
      render();
      if (!opts || opts.remote !== false) document.dispatchEvent(new CustomEvent("jourdan:langchosen", { detail: { lang: code } }));
    });
  };

  // ---------- signed-in state (set by auth.js, guessed from storage until then) ----------
  let signed = false;
  try { signed = Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k)); } catch (e) { /* ignore */ }
  J.signed = () => signed;
  J.setSigned = (v) => { if (signed !== !!v) { signed = !!v; drawHeader(); document.dispatchEvent(new CustomEvent("jourdan:signed")); } };

  // ---------- header ----------
  const ICON_GLOBE = '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.400 5.600 12 3z"/>';
  function svg(inner, cls) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    s.setAttribute("class", cls || "icon");
    s.innerHTML = inner;   // constant strings only
    return s;
  }
  J.svg = svg;
  const ICONS = {
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.600 2.600 3.900 5.600 3.900 9s-1.300 6.400-3.900 9c-2.600-2.600-3.900-5.600-3.900-9S9.400 5.600 12 3z"/>',
    bed: '<path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.600"/>',
    people: '<circle cx="9" cy="8" r="3.200"/><path d="M3 20c0-3.400 2.700-5.500 6-5.500s6 2.100 6 5.500M16 5.200a3 3 0 0 1 0 5.600M18 14.800c1.900.7 3 2.300 3 5.200"/>',
    euro: '<path d="M17.500 6.500A6.500 6.500 0 1 0 17.500 17.500M4 10h9M4 14h9"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
    dash: '<path d="M6 12h12"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
    ruler: '<path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
    bath: '<path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM6 12V6a2 2 0 0 1 3.400-1.400"/>',
    list: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="m3.500 6 1.500 1.500L7.500 5M3.500 12l1.500 1.500L7.500 11M3.500 18l1.500 1.500 2.500-2.500"/>'
  };
  J.icon = (name, cls) => svg(ICONS[name] || "", cls || "icon");
  const LOGO = '<svg class="logo__icon" viewBox="0 0 48 48" fill="none" stroke-width="5" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M13 43V23a11 11 0 0 1 22 0v20" stroke="currentColor"/><path class="logo__j" d="M29 28v6a5 5 0 0 1-10 0"/></svg><span class="logo__text"><strong>Jourdan</strong><span class="logo__dot" aria-hidden="true">.</span></span>';
  const NAV = [["maisons.html", "nav.houses", "houses"], ["eligibility.html", "nav.eligibility", "eligibility"], ["timeline.html", "nav.timeline", "timeline"]];

  function drawHeader() {
    const host = document.getElementById("siteHeader");
    if (!host) return;
    const page = document.body.getAttribute("data-page") || "";
    const open = $("#topnav") && $("#topnav").classList.contains("is-open");
    const hero = host.getAttribute("data-hero") !== null;
    host.textContent = "";
    if (host.hasAttribute("data-quiz")) {   // the quiz has its own slim bar
      const bar = el("header", "qbar"), qi = el("div", "container qbar__inner");
      const lg = el("a", "logo", null, { href: "index.html", "aria-label": t("nav.homeLabel") }); lg.innerHTML = LOGO; qi.appendChild(lg);
      const rt = el("div", "topbar__right"); rt.appendChild(langButton());
      const cl = el("a", "qclose", null, { href: "index.html" }); cl.appendChild(el("span", "", "✕", { "aria-hidden": "true" })); cl.appendChild(el("span", "", t("q.closeQuiz")));
      rt.appendChild(cl); qi.appendChild(rt); bar.appendChild(qi); host.appendChild(bar);
      return;
    }
    const header = el("header", "topbar" + (hero ? " topbar--hero" : ""), null, { id: "topbar" });
    const inner = el("div", "container topbar__inner");
    const logo = el("a", "logo", null, { href: "index.html", "aria-label": t("nav.homeLabel") });
    logo.innerHTML = LOGO;   // constant markup
    inner.appendChild(logo);
    const right = el("div", "topbar__right");
    const nav = el("nav", "topnav" + (open ? " is-open" : ""), null, { id: "topnav", "aria-label": t("nav.main") });
    const links = NAV.slice();
    if (signed) links.push(["plans.html", "nav.plans", "plans"]);
    links.forEach(([href, key, id]) => {
      const a = el("a", "topnav__link" + (page === id ? " is-active" : ""), t(key), { href });
      if (page === id) a.setAttribute("aria-current", "page");
      nav.appendChild(a);
    });
    nav.appendChild(langButton());
    if (signed) nav.appendChild(el("a", "topnav__link topnav__out", t("nav.logout"), { href: "account.html?logout=1", "data-auth-out": "" }));
    right.appendChild(nav);
    if (!signed) right.appendChild(el("a", "btn btn--mint btn--sm topbar__start" + (page === "account" ? " is-current" : ""), t("nav.signup"), { href: "account.html", "data-auth-link": "" }));
    const mb = el("button", "menu-btn", null, { type: "button", id: "menuBtn", "aria-label": t(open ? "nav.closeMenu" : "nav.openMenu"), "aria-expanded": String(!!open), "aria-controls": "topnav" });
    mb.appendChild(svg(open ? '<path d="M6 6l12 12M18 6 6 18"/>' : '<path d="M4 7h16M4 12h16M4 17h16"/>', "icon icon--menu"));
    right.appendChild(mb);
    inner.appendChild(right);
    header.appendChild(inner);
    host.appendChild(header);
    wireMenu(header, nav, mb);
    if (hero) heroScroll(header);
  }

  function wireMenu(header, nav, btn) {
    const set = (open) => {
      nav.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", String(open));
      btn.setAttribute("aria-label", t(open ? "nav.closeMenu" : "nav.openMenu"));
      btn.textContent = ""; btn.appendChild(svg(open ? '<path d="M6 6l12 12M18 6 6 18"/>' : '<path d="M4 7h16M4 12h16M4 17h16"/>', "icon icon--menu"));
      header.classList.toggle("is-open", open);
      if (header.classList.contains("topbar--hero")) header.dispatchEvent(new Event("menu"));
    };
    btn.addEventListener("click", () => set(!nav.classList.contains("is-open")));
    nav.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
    header.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("is-open")) { set(false); btn.focus(); } });
  }
  function heroScroll(bar) {
    const hero = document.getElementById("top");
    if (!hero) return;
    const nav = $("#topnav", bar);
    const update = () => bar.classList.toggle("is-solid", window.scrollY > hero.offsetHeight - bar.offsetHeight - 8 || nav.classList.contains("is-open"));
    if (!J._heroBound) { J._heroBound = true; let w = false; window.addEventListener("scroll", () => { if (!w) { w = true; requestAnimationFrame(() => { w = false; const b = $("#topbar"); if (b && b.classList.contains("topbar--hero")) { const n = $("#topnav", b); const h = document.getElementById("top"); b.classList.toggle("is-solid", window.scrollY > h.offsetHeight - b.offsetHeight - 8 || n.classList.contains("is-open")); } }); } }, { passive: true }); }
    bar.addEventListener("menu", update);
    update();
  }

  // ---------- language selector ----------
  function langButton() {
    const b = el("button", "langbtn", null, { type: "button", "aria-haspopup": "dialog", "aria-label": t("lang.change") + ": " + J.langName(lang) });
    b.appendChild(svg(ICON_GLOBE));
    b.appendChild(el("span", "", lang.toUpperCase()));
    b.addEventListener("click", () => openPicker({ mode: "menu", from: b }));
    return b;
  }
  let picker = null;
  // opts.mode: "menu" (popover / bottom sheet, closes on pick) or "first" (full screen choose-your-language, first login)
  function openPicker(opts) {
    closePicker(true);
    const first = opts.mode === "first";
    let chosen = first ? (opts.preselect || J.browserLang()) : lang;
    const back = el("div", "langback" + (first ? " langback--first" : ""));
    const box = el("div", "langpanel" + (first ? " langpanel--first" : ""), null, { role: "dialog", "aria-modal": "true", "aria-labelledby": "langTitle" });
    const head = el("div", "langpanel__head");
    head.appendChild(el("h2", "", t(first ? "lang.chooseTitle" : "lang.change"), { id: "langTitle" }));
    if (!first) { const x = el("button", "langpanel__x", null, { type: "button", "aria-label": t("common.close") }); x.appendChild(svg('<path d="M6 6l12 12M18 6 6 18"/>')); x.addEventListener("click", () => closePicker()); head.appendChild(x); }
    box.appendChild(head);
    if (first) box.appendChild(el("p", "langpanel__sub", t("lang.chooseSub")));
    const search = el("input", "langpanel__search", null, { type: "search", "aria-label": t("lang.search"), placeholder: t("lang.search"), autocomplete: "off", enterkeyhint: "search" });
    box.appendChild(search);
    const list = el("ul", "langlist");
    const items = J.LANGS.map((l) => {
      const li = el("li");
      const b = el("button", "langitem", null, { type: "button", lang: l.code, dir: l.dir });
      b.appendChild(el("span", "langitem__name", l.name));
      b.appendChild(el("span", "langitem__code", l.code.toUpperCase(), { dir: "ltr" }));
      b.addEventListener("click", () => {
        if (first) { chosen = l.code; mark(); J.setLang(l.code, { remote: false }); }
        else { J.setLang(l.code).then(() => closePicker()); }
      });
      li.appendChild(b); list.appendChild(li);
      return { l, b, li };
    });
    function mark() { items.forEach((it) => { const on = it.l.code === (first ? chosen : lang); it.b.classList.toggle("is-on", on); if (on) it.b.setAttribute("aria-current", "true"); else it.b.removeAttribute("aria-current"); }); }
    mark();
    const norm = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    search.addEventListener("input", () => {
      const q = norm(search.value.trim());
      let n = 0;
      items.forEach((it) => { const hit = !q || norm(it.l.name).includes(q) || it.l.code.includes(q) || norm(new Intl.DisplayNames(["en"], { type: "language" }).of(it.l.code === "zh" ? "zh-Hans" : it.l.code) || "").includes(q); it.li.hidden = !hit; if (hit) n++; });
      none.hidden = n !== 0;
    });
    box.appendChild(list);
    const none = el("p", "langpanel__none", t("lang.none")); none.hidden = true; box.appendChild(none);
    if (first) {
      const go = el("button", "btn btn--mint btn--lg langpanel__go", t("common.continue"), { type: "button" });
      go.addEventListener("click", () => { closePicker(); document.dispatchEvent(new CustomEvent("jourdan:firstlang", { detail: { lang: chosen } })); if (opts.done) opts.done(chosen); });
      const foot = el("div", "langpanel__foot"); foot.appendChild(go); box.appendChild(foot);
    }
    back.appendChild(box);
    document.body.appendChild(back);
    document.body.classList.add("noscroll");
    picker = { back, from: opts.from, first };
    if (!first) back.addEventListener("mousedown", (e) => { if (e.target === back) closePicker(); });
    back.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !first) { e.preventDefault(); closePicker(); return; }
      if (e.key === "Tab") {   // keep focus inside the dialog
        const f = [...back.querySelectorAll("button:not([hidden]), input")].filter((x) => !x.closest("[hidden]"));
        if (!f.length) return;
        const a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    });
    const cur = items.find((it) => it.b.classList.contains("is-on"));
    if (window.matchMedia("(min-width: 700px)").matches) search.focus(); else (cur ? cur.b : search).focus();
    if (cur) cur.li.scrollIntoView({ block: "nearest" });
  }
  function closePicker(silent) {
    if (!picker) return;
    picker.back.remove();
    document.body.classList.remove("noscroll");
    const f = picker.from; picker = null;
    if (!silent) { const b = $(".langbtn"); (f && document.contains(f) ? f : b) && (f && document.contains(f) ? f : b).focus(); }
  }
  J.openLanguagePicker = openPicker;
  J.closeLanguagePicker = closePicker;

  // ---------- footer ----------
  function drawFooter() {
    const host = document.getElementById("siteFooter");
    if (!host) return;
    host.textContent = "";
    const f = el("footer", "footer");
    const inner = el("div", "container footer__inner");
    const brand = el("div", "footbrand");
    const logo = el("a", "logo logo--sm", null, { href: "index.html", "aria-label": t("nav.homeLabel") }); logo.innerHTML = LOGO;
    brand.appendChild(logo);
    const p = el("p"); p.appendChild(document.createTextNode(t("footer.tagline"))); p.appendChild(document.createElement("br")); p.appendChild(document.createTextNode(t("footer.project")));
    brand.appendChild(p);
    inner.appendChild(brand);
    const off = el("div", "official");
    const a = el("a", "official__logo", null, { href: "https://www.ciup.fr", target: "_blank", rel: "noopener", "aria-label": t("footer.ciupLink") });
    const img = el("img", "", null, { src: "images/ciup-logo.png", alt: "Cité internationale universitaire de Paris", loading: "lazy" });
    img.addEventListener("error", () => img.replaceWith(document.createTextNode("ciup.fr")));
    a.appendChild(img); off.appendChild(a); inner.appendChild(off);
    const d = el("p", "footer__disclaimer"); d.appendChild(document.createTextNode(t("footer.disclaimer") + " "));
    d.appendChild(el("a", "", "ciup.fr", { href: "https://www.ciup.fr", target: "_blank", rel: "noopener" })); d.appendChild(document.createTextNode("."));
    inner.appendChild(d);
    if (lang !== "en") {
      const tr = el("p", "footer__translated"); tr.appendChild(document.createTextNode(t("footer.translated") + " "));
      const b = el("button", "linkbtn linkbtn--footer", t("footer.switchEn"), { type: "button", lang: "en", dir: "ltr" });
      b.addEventListener("click", () => J.setLang("en"));
      tr.appendChild(b); inner.appendChild(tr);
    }
    f.appendChild(inner); host.appendChild(f);
  }

  // ---------- language saved in the account, on pages that do not load the sign-in library ----------
  // auth.js does the same (plus the first-login screen) on account, plans and house pages. Here: a plain REST call with the saved session.
  const CFG = () => window.CITE_SUPABASE || { url: "https://eewgdqcleicbnhlwvggs.supabase.co", publishableKey: "sb_publishable_2ZgWLN4PiQYdTXfc9b_d3w_A75q4h4a" };
  function sessionToken() {
    try { const k = Object.keys(localStorage).find((x) => /^sb-.+-auth-token$/.test(x)); const v = k && JSON.parse(localStorage.getItem(k)); return v && v.access_token ? { token: v.access_token, uid: v.user && v.user.id } : null; } catch (e) { return null; }
  }
  function rest(method, path, token, body) {
    const c = CFG();
    return fetch(c.url + "/rest/v1/" + path, { method, headers: { apikey: c.publishableKey, Authorization: "Bearer " + token, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" }, body: body ? JSON.stringify(body) : undefined });
  }
  document.addEventListener("jourdan:langchosen", (e) => {
    if (window.CiteAuth) return;                       // auth.js saves it
    const s = sessionToken(); if (!s || !s.uid || !e.detail) return;
    rest("POST", "user_settings?on_conflict=user_id", s.token, { user_id: s.uid, language: e.detail.lang, updated_at: new Date().toISOString() }).catch(() => {});
  });
  function lightSync() {
    if (window.CiteAuth) return;
    const s = sessionToken(); if (!s || !s.uid) return;
    try { if (sessionStorage.getItem("jourdanLangSynced")) return; sessionStorage.setItem("jourdanLangSynced", "1"); } catch (e) { /* ignore */ }
    rest("GET", "user_settings?select=language&user_id=eq." + s.uid, s.token).then((r) => (r.ok ? r.json() : [])).then((rows) => {
      if (rows && rows[0] && CODES.includes(rows[0].language) && rows[0].language !== lang) J.setLang(rows[0].language, { remote: false });
    }).catch(() => {});
  }

  // ---------- start ----------
  Promise.all([load("en"), load(startLang)]).then(() => {
    lang = startLang;
    const go = () => { render(); readyRes(); setTimeout(lightSync, 0); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
  });
})();
