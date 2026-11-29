// Jourdan: scripts/structure-houses.js
// Adds a language-neutral `structured` block to every house in data/houses.json.
// Input: the raw sentences already in houses.json (+ journey-data.js where houses.json has no room list).
// Rule: a value that is not clearly written is null. A price period is set ONLY when the text names it.
// Run: node scripts/structure-houses.js
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
const file = path.join(root, "data", "houses.json");
const D = JSON.parse(fs.readFileSync(file, "utf8"));
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, "journey-data.js"), "utf8"), ctx);
const HM = require(path.join(root, "house-model.js"));
const M = HM.build(ctx.window.JOURNEY_DATA, D);
const byId = {}; M.houses.forEach((m) => { byId[m.id] = m; });

// ---- room type key (translated in the language files: roomType.<key>)
function typeKey(name) {
  const n = String(name || "").toUpperCase();
  if (/APPARTEMENT/.test(n)) return "apartment";
  if (/STUDIO/.test(n)) return /DOUBLE/.test(n) ? "double_studio" : "studio";
  if (/DOUBLE/.test(n)) return /INDIVIDUELLE|SIMPLE/.test(n) ? "room" : "double_room";
  if (/CHAMBRE|ROOM/.test(n)) return /INDIVIDUELLE|INVIDUELLE|SIMPLE|STANDARD|CONFORT|CLASSIQUE|ETUDIANT|ÉTUDIANT/.test(n) ? "single_room" : "room";
  return "room";
}
// ---- size in m2: only from the first segment, which must contain "m"
function sizeOf(line) {
  const first = String(line).split("|")[0];
  if (!/\bm\s*(2|²)/i.test(first) || /tarif/i.test(first)) return null;
  const nums = (first.replace(/m\s*(2|²)/gi, "m").match(/\d+(?:[.,]\d+)?/g) || []).map((x) => parseFloat(x.replace(",", ".")));
  if (!nums.length || nums.some((v) => v < 5 || v > 120)) return null;
  const lo = Math.min(...nums), hi = Math.max(...nums);
  return lo === hi ? { min: lo, max: lo } : { min: lo, max: hi };
}
// ---- equipment keys (what the line literally mentions)
const EQ = [
  ["private_bathroom", (t) => HM.FEATURES.find((f) => f.key === "bathroom").test(t)],
  ["kitchen", (t) => HM.FEATURES.find((f) => f.key === "kitchen").test(t)],
  ["wifi", (t) => /(wifi|wi-fi|internet|ethernet)/i.test(t)],
  ["fridge", (t) => /(frigo|réfrigérateur|refrigerateur|fridge)/i.test(t)],
  ["desk", (t) => /bureau/i.test(t)],
  ["balcony", (t) => /balcon/i.test(t)],
  ["accessible", (t) => /(mobilité réduite|\bPMR\b|accessible)/i.test(t)]
];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function deadlineOf(F) {
  for (const s of (F.deadlines && F.deadlines.sources) || []) {
    const m = new RegExp("\\b(\\d{1,2}|1er)\\s+(" + MONTHS.join("|") + ")(?:\\s+(20\\d\\d))?", "i").exec(s.sentence);
    if (m) return { day: m[1] === "1er" ? 1 : +m[1], month: MONTHS.indexOf(m[2].toLowerCase()) + 1, year: m[3] ? +m[3] : null, sourceUrl: s.sourceUrl, sentence: s.sentence };
  }
  return null;
}

const stats = { complete: 0, partial: 0, missing: 0, roomsUnparsed: [], noSize: 0, noPrice: 0, rooms: 0 };
for (const d of D.houses) {
  const m = byId[d.id];
  const roomTypes = m.offers.map((o) => {
    const line = o.line || "";
    const am = HM.amountsOf(line).filter((a) => !a.perPerson && !a.nightly);
    const price = am.length ? Math.min(...am.map((a) => a.value)) : null;
    const eq = EQ.filter(([, f]) => f((o.type || "") + " " + line)).map(([k]) => k);
    const size = sizeOf(line);
    stats.rooms++; if (!size) stats.noSize++; if (price == null) stats.noPrice++;
    return { key: typeKey(o.type), sizeM2: size, priceFrom: price, pricePeriod: HM.periodOf(line), equipment: eq, rawName: o.type || null, source: o.from };
  });
  const prices = roomTypes.filter((r) => r.priceFrom != null);
  const lowest = prices.length ? prices.reduce((a, b) => (b.priceFrom < a.priceFrom ? b : a)) : null;
  const chips = EQ.map(([k]) => k).filter((k) => roomTypes.some((r) => r.equipment.includes(k)));
  d.structured = {
    roomTypes,
    lowestPrice: lowest ? lowest.priceFrom : null,
    lowestPricePeriod: lowest ? lowest.pricePeriod : null,
    featureChips: chips,
    deadline: deadlineOf(d.fields),
    hasApplicationProcess: !!(d.fields.applicationProcess && d.fields.applicationProcess.value != null && (d.fields.applicationProcess.sources || []).length),
    sourceTextField: "fields (raw text stays there, untouched)"
  };
  if (!roomTypes.length) { stats.missing++; stats.roomsUnparsed.push(d.id + " (no room list)"); }
  else if (roomTypes.every((r) => r.priceFrom != null && r.sizeM2)) stats.complete++; else stats.partial++;
}
D.meta.structured = { generated: new Date().toISOString().slice(0, 10), script: "scripts/structure-houses.js", note: "structured.* is derived from the raw sentences in fields.*. null = not clearly written. pricePeriod is set only when the text states it." };
fs.writeFileSync(file, JSON.stringify(D, null, 1) + "\n");
console.log(JSON.stringify(stats, null, 1));
console.log("period stated:", D.houses.filter((d) => d.structured.lowestPricePeriod).length, "of", D.houses.filter((d) => d.structured.lowestPrice != null).length, "with a price");
