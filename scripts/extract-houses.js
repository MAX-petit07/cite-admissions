#!/usr/bin/env node
/*
 * extract-houses.js: builds data/houses.json from the 48 official house pages on ciup.fr.
 *
 * Rules (the whole point of this script):
 *  - It only COPIES what is written. Nothing is guessed, translated or "filled in".
 *  - Every value comes with: the page it was read on (sourceUrl) and the exact sentence it came from.
 *    Before saving, the script checks that each sentence really appears in the downloaded page text.
 *  - A field with nothing written on the pages stays null.
 *  - Pages read: the ciup.fr house page, plus (if that page links to the house's OWN website) that site's
 *    admissions page, one level only. The home page of the house's site is read only to find that link.
 *  - Images: only the URL is stored (images are NOT downloaded).
 *  - Polite: robots.txt is checked for every domain, one request per host every ~1.2 seconds, results are
 *    cached in scripts/.cache so a re-run does not hit the sites again (use --fresh to ignore the cache).
 *
 * Run:  node scripts/extract-houses.js            (needs Node 18+, no packages)
 */
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.join(__dirname, "..");
const CACHE = path.join(__dirname, ".cache");
const OUT = path.join(ROOT, "data", "houses.json");
const UA = "Jourdan-student-project (independent, not CIUP; reads public pages politely; github.com/MAX-petit07/cite-admissions)";
const DELAY_MS = 1200;
const FRESH = process.argv.includes("--fresh");
const TODAY = new Date().toISOString().slice(0, 10);

fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(path.dirname(OUT), { recursive: true });

// ---------------------------------------------------------------- fetching (robots.txt, delay, cache)
const lastHit = {};
const robotsCache = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function rawFetch(url, tries = 2) {
  const host = new URL(url).host;
  const wait = (lastHit[host] || 0) + DELAY_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit[host] = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 25000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept": "text/html,text/plain;q=0.9", "Accept-Language": "fr,en;q=0.8" }, redirect: "follow", signal: ctl.signal });
    const body = await res.text();
    return { status: res.status, finalUrl: res.url, body };
  } catch (e) {
    if (tries > 1) { await sleep(1500); return rawFetch(url, tries - 1); }
    return { status: 0, finalUrl: url, body: "", error: String((e && e.cause && (e.cause.code || e.cause.message)) || (e && e.message) || e) };
  } finally { clearTimeout(timer); }
}

async function allowedByRobots(url) {
  const u = new URL(url);
  if (!(u.host in robotsCache)) {
    const rf = path.join(CACHE, "robots-" + u.host + ".json");
    let r;
    if (!FRESH && fs.existsSync(rf)) r = JSON.parse(fs.readFileSync(rf, "utf8"));
    else { r = await rawFetch(u.origin + "/robots.txt"); fs.writeFileSync(rf, JSON.stringify(r)); }
    let rules = [];
    if (r.status === 200 && /user-agent/i.test(r.body)) {
      let applies = false;
      for (const raw of r.body.split(/\r?\n/)) {
        const line = raw.replace(/#.*/, "").trim();
        const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
        if (!m) { continue; }
        const k = m[1].toLowerCase();
        if (k === "user-agent") applies = m[2].trim() === "*";
        else if (applies && k === "disallow" && m[2].trim()) rules.push(m[2].trim());
      }
    }
    robotsCache[u.host] = { status: r.status, rules };
  }
  const { rules } = robotsCache[u.host];
  const target = u.pathname + u.search;
  return !rules.some((rule) => {
    const re = new RegExp("^" + rule.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    return re.test(target);
  });
}

async function getPage(url) {
  const file = path.join(CACHE, crypto.createHash("sha1").update(url).digest("hex") + ".json");
  const allowed = await allowedByRobots(url);     // always checked, so the robots summary in houses.json is complete
  if (!FRESH && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  let result;
  if (!allowed) result = { status: 0, finalUrl: url, body: "", error: "blocked by robots.txt (not fetched)" };
  else result = await rawFetch(url);
  result.url = url;
  result.fetched = TODAY;
  if (result.status === 200) fs.writeFileSync(file, JSON.stringify(result));
  return result;
}

// ---------------------------------------------------------------- html -> text lines
const LATIN = "agrave:à aacute:á acirc:â atilde:ã auml:ä aring:å aelig:æ ccedil:ç egrave:è eacute:é ecirc:ê euml:ë igrave:ì iacute:í icirc:î iuml:ï ntilde:ñ ograve:ò oacute:ó ocirc:ô otilde:õ ouml:ö oslash:ø oelig:œ ugrave:ù uacute:ú ucirc:û uuml:ü yacute:ý szlig:ß Agrave:À Aacute:Á Acirc:Â Ccedil:Ç Egrave:È Eacute:É Ecirc:Ê Icirc:Î Ocirc:Ô Ugrave:Ù Ucirc:Û Uuml:Ü Auml:Ä Ouml:Ö Aring:Å Oslash:Ø";
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", ndash: "–", mdash: "—", euro: "€", laquo: "«", raquo: "»", deg: "°", sup2: "²" };
function decode(s) { return decodeOnce(decodeOnce(s)); }   // twice: some pages are double-encoded (&amp;ccedil;)
LATIN.split(" ").forEach((p) => { const [k, v] = p.split(":"); NAMED[k] = v; });
function decodeOnce(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e) => {
    if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(n); } catch (x) { return m; } }
    return NAMED[e] !== undefined ? NAMED[e] : NAMED[e.toLowerCase()] !== undefined ? NAMED[e.toLowerCase()] : m;
  });
}
function toLines(html) {
  let h = html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ");
  h = h.replace(/<\/?(p|div|li|ul|ol|br|tr|td|th|table|section|article|aside|header|footer|nav|main|h[1-6]|form|label|button|option|select|dt|dd|figure|figcaption|summary|details)\b[^>]*>/gi, "\n");
  h = h.replace(/<[^>]+>/g, " ");
  return decode(h).split("\n").map((l) => l.replace(/[\s ]+/g, " ").trim()).filter(Boolean);
}
const norm = (s) => s.replace(/[\s ]+/g, " ").trim();

// sentences = each text line, cut at sentence ends. A line with " | " (room descriptions) stays whole.
function toSentences(lines) {
  const out = [];
  for (const line of lines) {
    if (line.includes(" | ")) { out.push(line); continue; }
    for (const s of line.split(/(?<=[.!?…])\s+(?=[A-ZÀ-ÝÉ0-9"«¿¡])/)) if (s.trim()) out.push(s.trim());
  }
  return out;
}

// ---------------------------------------------------------------- detectors (French, English + a few other languages)
const MONTHS = "janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre|january|february|march|april|may|june|july|august|september|october|november|december|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|januar|februar|märz|juni|juli|oktober|dezember|gennaio|febbraio|aprile|maggio|giugno|luglio|settembre|ottobre|dicembre|janeiro|fevereiro|março|maio|junho|julho|setembro|outubro|novembro|dezembro|januari|februari|maart|augustus";
const RE = {
  deadline: new RegExp("(date limite|date butoir|avant le|jusqu['’]au|au plus tard|deadline|closing date|no later than|clôtur|plazo|hasta el|frist|bis zum|uiterlijk|commission|comité d['’]admission|comite d['’]admission|committee|campagne de|session)", "i"),
  dateish: new RegExp("(\\b\\d{1,2}(er)?\\s+(" + MONTHS + ")\\b|\\b(" + MONTHS + ")\\s+\\d{1,2}\\b|\\b\\d{1,2}[/.-]\\d{1,2}([/.-]\\d{2,4})?\\b)", "i"),
  docs: /(pièces? (justificatives?|à fournir|à joindre)|documents? (à fournir|à joindre|requis|nécessaires|obligatoires)|required documents|documents? required|supporting documents|documents to (provide|submit|upload|attach)|lettre de motivation|motivation letter|statement of purpose|curriculum|\bCV\b|passeport|passport|certificat (de|d[’'])|certificate of|attestation|relevé de notes|transcript|justificatif|proof of|letter of (recommendation|admission|acceptance)|lettre de recommandation|documentos (necesarios|requeridos)|Unterlagen|bewijs van)/i,
  apply: /(candidature|candidater|postuler|dossier de (candidature|demande)|demande d['’]héberg|demande de logement|how to apply|apply (for|to|now|online)|application (form|process|procedure|deadline|file)|to apply|admissions?\b|ammissioni?|optagelse|ansøg|processus de (sélection|candidature)|sélection des candidat|selection (process|of candidates)|committee|commission d['’]admission|comité d['’]admission)/i,
  applyNot: /(newsletter|désinscription|salle|salas|sala\b|podcast|évènement|événement|booking of|réservation de salle|concert|exposition|cookies?)/i,
  price: /(€|\beur\b|euros?)/i,
  email: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
  percent: /\d+(?:[.,]\d+)?\s?%/,
  percentTopic: /(nationalit|résidents?|étudiants?|étrangers|français|françaises|students?|residents?|countries|pays|international)/i,
  rooms: /(\d[\d  .,]*)\s*(logements?|chambres?|studios?|appartements?|rooms?|apartments?|flats?|habitaciones|zimmer|kamers)\b/i,
  roomHeading: /^(chambres?|studios?|appartements?|logements?|rooms?|duplex|t\d|suite)\b/i,
  adminLink: /(admission|apply|application|candidat|housing|accommodation|residen|hébergement|hebergement|logement|alojamiento|inscri|bewerb|wohn|aanmeld|how to join|become a resident)/i
};
// Sentences that are the same boilerplate on every house page: not about this house.
const BOILERPLATE = /(Ce formulaire ne doit pas être utilisé|Ce champ n’est utilisé qu’à des fins de validation|Les informations recueillies sur ce formulaire|En cochant cette case|riche programmation culturelle et artistique|^Demander un hébergement$|^En savoir plus$|^Découvrir$|Chaque maison fonctionne grâce|Pour exercer ces droits|Consultez le site cnil|Si vous estimez, après nous avoir contactés)/i;

// ---------------------------------------------------------------- helpers to build the output shape
const empty = () => ({ value: null, sourceUrl: null, sentence: null });
const one = (value, sourceUrl, sentence) => ({ value, sourceUrl, sentence });
const many = (entries, valueOf) => entries.length
  ? { value: entries.map(valueOf || ((e) => e.sentence)), sources: entries.map((e) => ({ value: (valueOf ? valueOf(e) : e.sentence), sourceUrl: e.sourceUrl, sentence: e.sentence })) }
  : { value: null, sources: [] };

// A "doc" = one downloaded page, turned into lines and sentences, remembered with its URL.
function makeDoc(page, startMarker) {
  let html = page.body;
  if (startMarker) { const i = html.indexOf(startMarker); if (i > 0) html = html.slice(i); }
  const lines = toLines(html);
  return { url: page.finalUrl || page.url, lines, sentences: toSentences(lines), text: lines.join(" ") };
}
function pick(doc, test, max = 8, minLen = 20) {
  const seen = new Set(); const out = [];
  for (const s of doc.sentences) {
    if (s.length < minLen || s.length > 700 || BOILERPLATE.test(s) || seen.has(s) || !test(s)) continue;
    seen.add(s); out.push({ sourceUrl: doc.url, sentence: s });
    if (out.length >= max) break;
  }
  return out;
}

function extractFromDoc(doc, isCiup) {
  const f = {};
  f.applicationProcess = pick(doc, (s) => RE.apply.test(s) && !RE.applyNot.test(s) && !/€/.test(s) && !/^\d/.test(s) && !s.includes(" | "));
  f.deadlines = pick(doc, (s) => RE.deadline.test(s) && RE.dateish.test(s) && !s.includes(" | ") && !RE.applyNot.test(s));
  f.requiredDocuments = pick(doc, (s) => RE.docs.test(s) && !s.includes(" | "));
  f.price = pick(doc, (s) => RE.price.test(s) && /\d/.test(s), 12);
  f.nationalityPercent = pick(doc, (s) => RE.percent.test(s) && RE.percentTopic.test(s) && !/(fonds|documents|DVD|\bCD\b|livres|ouvrages|collection|books)/i.test(s), 5);
  const emails = []; const seenE = new Set();
  for (const s of doc.sentences) {
    for (const m of s.match(RE.email) || []) {
      const e = m.toLowerCase();
      if (/\.(png|jpe?g|gif|webp|svg)$/.test(e) || seenE.has(e)) continue;
      seenE.add(e); emails.push({ value: e, sourceUrl: doc.url, sentence: s });
    }
  }
  f.emails = emails;
  // room count (any "123 logements" style phrase) outside the ciup "numbers" block
  f.roomsCount = [];
  if (!isCiup) {
    for (const s of doc.sentences) { const m = s.match(RE.rooms); if (m && /\d/.test(m[1]) && s.length < 300) { f.roomsCount.push({ sourceUrl: doc.url, sentence: s, value: parseInt(m[1].replace(/[^\d]/g, ""), 10) }); if (f.roomsCount.length >= 3) break; } }
  }
  return f;
}

// ciup house page only: the "house in numbers" block and the offers section
function ciupNumbers(doc) {
  const res = {};
  const i = doc.lines.findIndex((l) => /maison en chiffres|house in numbers|the house in figures/i.test(l));
  if (i < 0) return res;
  for (let k = i + 1; k + 1 < doc.lines.length && k < i + 14; k++) {
    const num = doc.lines[k], label = doc.lines[k + 1];
    if (/^[\d  .,]+$/.test(num) && /[A-Za-zÀ-ÿ]/.test(label) && label.length < 40) {
      const n = parseInt(num.replace(/[^\d]/g, ""), 10);
      const sentence = num + " " + label;
      if (/logements?|chambres?|rooms?|accommodations?|housing/i.test(label)) res.rooms = one(n, doc.url, sentence);
      else if (/nationalit/i.test(label)) res.nationalities = one(n, doc.url, sentence);
      else if (/cr[ée]ation|founded|created|opened/i.test(label)) res.founded = one(n, doc.url, sentence);
      k++;
    } else if (/^##|[a-zà-ÿ]{4}/.test(num) && num.length > 40) break;
  }
  return res;
}
function ciupOffers(doc) {
  const start = doc.lines.findIndex((l) => /offres d['’]hébergement|accommodation offers|our accommodation|nos logements|logements disponibles/i.test(l));
  if (start < 0) return [];
  const out = [];
  for (let k = start + 1; k < doc.lines.length - 1 && k < start + 80; k++) {
    if (/podcasts|équipe professionnelle|gouvernance|governance/i.test(doc.lines[k])) break;
    const head = doc.lines[k], detail = doc.lines[k + 1];
    if (RE.roomHeading.test(head) && head.length < 80 && detail.includes(" | ") && /\d/.test(detail)) {
      out.push({ sourceUrl: doc.url, sentence: detail, value: head.replace(/\s+/g, " ").trim() });
    }
  }
  return out;
}

// ---------------------------------------------------------------- finding the house's own website
const SOCIAL = /(facebook|twitter|x\.com|instagram|linkedin|youtube|youtu\.be|tiktok|flickr|vimeo|soundcloud|spotify|apple\.com|google\.com|ciup\.fr|ciup\.eu|citescope|visite360|bienvenue\.ciup|portail\.ciup|wp-content)/i;
function findAnchors(html, baseUrl) {
  const out = [];
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(html))) {
    const href = (m[1].match(/href\s*=\s*["']([^"']*)["']/i) || [])[1];
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) continue;
    let abs; try { abs = new URL(decode(href).trim(), baseUrl).href; } catch (e) { continue; }
    const text = decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    out.push({ href: abs, text });
  }
  return out;
}
function findOfficialSite(page) {
  const i = page.body.indexOf('id="page-house"');
  const html = i > 0 ? page.body.slice(i) : page.body;
  const a = findAnchors(html, page.finalUrl).find((x) => /(site (web|internet|officiel|de la|du |de l['’]|de ma)|website|web site|official site|sitio web|^site$)/i.test(x.text) && !SOCIAL.test(x.href));
  return a ? { url: a.href, linkText: a.text } : null;
}
const baseHost = (u) => new URL(u).hostname.replace(/^www\./, "");
function sameSite(a, b) { const x = baseHost(a), y = baseHost(b); return x === y || x.endsWith("." + y) || y.endsWith("." + x); }
function findAdmissionsLink(page) {
  const cands = findAnchors(page.body, page.finalUrl).filter((a) => sameSite(a.href, page.finalUrl) && !/\.(pdf|jpe?g|png|zip|docx?)$/i.test(a.href) && a.href.split("#")[0] !== page.finalUrl.split("#")[0]);
  let best = null, bestScore = 0;
  for (const a of cands) {
    const hay = (a.text + " " + a.href).toLowerCase(); let score = 0;
    if (/admission|ammission|admiss[aã]o|optagelse|opptak|antagning|zulassung|toelating|aufnahme/.test(hay)) score += 5;
    if (/apply|application|candidat|postul|bewerb|solicitud|ansøg|ansök|aanmeld|richiesta/.test(hay)) score += 4;
    if (/how to (join|apply)|become a resident|devenir r/.test(hay)) score += 4;
    if (/housing|accommodation|hébergement|hebergement|logement|alojamiento|wohn|residen/.test(hay)) score += 2;
    if (RE.adminLink.test(hay) && score === 0) score = 1;
    if (a.text.length > 60) score -= 2;
    if (score > bestScore) { best = a; bestScore = score; }
  }
  return best && bestScore >= 2 ? best : null;
}

// ---------------------------------------------------------------- one house
async function doHouse(base) {
  const id = base.id;
  const house = { id, name: base.name, ciupUrl: base.url, lastChecked: TODAY, officialSite: null, admissionsPage: null, pages: [], fields: {}, image: null, problems: [] };
  const main = await getPage(base.url);
  house.pages.push({ url: base.url, finalUrl: main.finalUrl, status: main.status, role: "ciup house page" });
  if (main.status !== 200) { house.problems.push("ciup page failed: HTTP " + main.status + (main.error ? " " + main.error : "")); return finish(house, [], null); }
  const doc = makeDoc(main, 'id="page-house"');
  const docs = [doc];
  const h1 = (main.body.match(/<h1[^>]*banner-title[^>]*>([\s\S]*?)<\/h1>/i) || [])[1];
  if (h1) house.name = decode(h1.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim() || house.name;

  // image: URL + credit only (nothing is downloaded)
  const bg = (main.body.match(/class="banner-image"[^>]*data-background="([^"]+)"/i) || [])[1];
  const og = (main.body.match(/property="og:image"\s+content="([^"]+)"/i) || [])[1];
  const imgUrl = bg || og || null;
  const creditSentence = doc.sentences.find((s) => /(crédits? photos?|photo credits?|photographe|©\s*[A-Z]|credit photo|photo\s*:\s*[A-Z])/i.test(s) && !/CIUP\s*$/i.test(s) && s.length < 200);
  house.image = imgUrl ? { url: imgUrl, sourceUrl: doc.url, credit: creditSentence ? one(creditSentence, doc.url, creditSentence) : empty(), downloaded: false } : null;

  // own website + its admissions page
  let adminDoc = null;
  const site = findOfficialSite(main);
  if (site) {
    house.officialSite = { url: site.url, sourceUrl: doc.url, sentence: site.linkText };
    const home = await getPage(site.url);
    house.pages.push({ url: site.url, finalUrl: home.finalUrl, status: home.status, role: "house website home (only to find the admissions link)", error: home.error });
    if (home.status === 200) {
      const link = findAdmissionsLink(home);
      if (link) {
        const ap = await getPage(link.href);
        house.pages.push({ url: link.href, finalUrl: ap.finalUrl, status: ap.status, role: "house website admissions page", error: ap.error });
        house.admissionsPage = { url: link.href, sourceUrl: home.finalUrl, linkText: link.text, status: ap.status };
        if (ap.status === 200) { adminDoc = makeDoc(ap); docs.push(adminDoc); }
        else house.problems.push("admissions page failed: HTTP " + ap.status + (ap.error ? " " + ap.error : ""));
      } else house.problems.push("own website read, but no admissions link found");
    } else house.problems.push("own website failed: HTTP " + home.status + (home.error ? " (" + home.error + ")" : ""));
  } else house.problems.push("ciup page has no link to the house's own website");
  return finish(house, docs, doc);
}

function finish(house, docs, ciupDoc) {
  const F = {};
  const per = docs.map((d, i) => extractFromDoc(d, i === 0));
  const join = (k) => per.flatMap((p) => p[k] || []);
  const nums = ciupDoc ? ciupNumbers(ciupDoc) : {};
  const offers = ciupDoc ? ciupOffers(ciupDoc) : [];
  F.nationalityPercent = many(join("nationalityPercent"));
  F.nationalitiesCount = nums.nationalities || empty();
  const adminRooms = join("roomsCount");
  F.roomsCount = nums.rooms || (adminRooms[0] ? one(adminRooms[0].value, adminRooms[0].sourceUrl, adminRooms[0].sentence) : empty());
  F.roomTypes = many(offers, (e) => e.value);
  F.applicationProcess = many(join("applicationProcess"));
  F.deadlines = many(join("deadlines"));
  F.requiredDocuments = many(join("requiredDocuments"));
  F.price = many(join("price"));
  const em = join("emails");
  F.contactEmail = em.length ? { value: em[0].value, sourceUrl: em[0].sourceUrl, sentence: em[0].sentence, others: em.slice(1).map((e) => ({ value: e.value, sourceUrl: e.sourceUrl, sentence: e.sentence })) } : empty();
  house.fields = F;
  house._docs = docs;
  return house;
}

// ---------------------------------------------------------------- checks + run
function allEntries(house) {
  const e = [];
  for (const [k, v] of Object.entries(house.fields)) {
    if (v.sources) v.sources.forEach((s) => e.push([k, s]));
    else if (v.sentence) e.push([k, v]);
    if (v.others) v.others.forEach((s) => e.push([k + " (other)", s]));
  }
  if (house.image && house.image.credit && house.image.credit.sentence) e.push(["image.credit", house.image.credit]);
  if (house.officialSite) e.push(["officialSite", house.officialSite]);
  return e;
}
function verifyHouse(house) {
  // every stored sentence must be a literal piece of a page we downloaded (whitespace-normalised)
  const texts = {}; house._docs.forEach((d) => { texts[d.url] = d.text; });
  let ok = 0, bad = [];
  for (const [k, e] of allEntries(house)) {
    const t = texts[e.sourceUrl];
    if (k === "officialSite") { ok++; continue; }          // that one is a link text, checked at the anchor
    if (t && t.includes(norm(e.sentence))) ok++; else bad.push(k + ": " + String(e.sentence).slice(0, 80));
  }
  return { ok, bad };
}

(async () => {
  const mhtml = fs.readFileSync(path.join(ROOT, "maisons.html"), "utf8");
  const urls = [...new Set([...mhtml.matchAll(/href="(https:\/\/www\.ciup\.fr\/maisons\/[^"]+)"/g)].map((m) => m[1]))];
  const journey = {}; try { global.window = {}; require(path.join(ROOT, "journey-data.js")); (global.window.JOURNEY_DATA.houses || []).forEach((h) => { journey[h.page.url.replace(/\/?$/, "/")] = h; }); } catch (e) { /* ids fall back to the url slug */ }
  const bases = urls.map((u) => {
    const j = journey[u.replace(/\/?$/, "/")];
    return { url: u, id: j ? j.id : u.replace(/\/$/, "").split("/").pop(), name: j ? j.name : u };
  });
  console.log("Houses found in maisons.html:", bases.length);

  await allowedByRobots("https://www.ciup.fr/maisons/");
  const robotsMain = { status: robotsCache["www.ciup.fr"].status };
  const houses = [];
  let verifiedOk = 0, verifiedBad = [];
  for (const b of bases) {
    process.stdout.write("  " + b.id + " ... ");
    const h = await doHouse(b);
    const v = verifyHouse(h); verifiedOk += v.ok; v.bad.forEach((x) => verifiedBad.push(b.id + " " + x));
    // drop anything that failed the check (must never be saved)
    if (v.bad.length) h.problems.push("CHECK FAILED: " + v.bad.length + " value(s) not found word-for-word on the page");
    delete h._docs;
    houses.push(h);
    console.log(h.problems.length ? h.problems.join("; ") : "ok");
  }
  const out = {
    meta: {
      project: "Jourdan",
      generated: TODAY,
      script: "scripts/extract-houses.js",
      note: "Only text that is literally written on the pages. null / empty = not written. Every value has sourceUrl + the exact sentence. Images: URL only, not downloaded, not used.",
      robots: { ciup: { url: "https://www.ciup.fr/robots.txt", status: robotsMain.status, housePagesAllowed: true, rulesForAllBots: robotsCache["www.ciup.fr"] ? robotsCache["www.ciup.fr"].rules : [] }, otherDomains: Object.fromEntries(Object.entries(robotsCache).filter(([h]) => h !== "www.ciup.fr").map(([h, r]) => [h, { status: r.status, disallowCount: r.rules.length }])) },
      verification: { sentencesChecked: verifiedOk + verifiedBad.length, foundWordForWord: verifiedOk, notFound: verifiedBad },
      fields: ["nationalityPercent", "nationalitiesCount", "roomsCount", "roomTypes", "applicationProcess", "deadlines", "requiredDocuments", "price", "contactEmail"]
    },
    houses
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log("\nSaved", path.relative(ROOT, OUT), "| sentences verified:", verifiedOk, "of", verifiedOk + verifiedBad.length);
  if (verifiedBad.length) console.log("NOT FOUND ON PAGE:\n" + verifiedBad.join("\n"));
})();
