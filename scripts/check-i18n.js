// Jourdan: scripts/check-i18n.js
// 1) every language file has exactly the same keys as en.json (reports missing / extra)
// 2) every key used in the HTML (data-i18n, data-i18n-attr) and in the JS (t("key"), "meta.<page>.title") exists in en.json
// Run: node scripts/check-i18n.js   (exit code 1 if anything is wrong)
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const LANGS = "en fr es pt de it nl pl uk ru tr ar fa he hi bn ur zh ja ko vi th id sw".split(" ");
const load = (l) => JSON.parse(fs.readFileSync(path.join(root, "i18n", l + ".json"), "utf8"));
const en = load("en");
let bad = 0;
const enKeys = Object.keys(en);
for (const l of LANGS) {
  const f = path.join(root, "i18n", l + ".json");
  if (!fs.existsSync(f)) { console.log("MISSING FILE", l); bad++; continue; }
  const d = load(l), keys = new Set(Object.keys(d));
  const missing = enKeys.filter((k) => !keys.has(k)), extra = [...keys].filter((k) => !(k in en));
  // placeholders must match: {count}, {date}...
  const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(",");
  const phBad = enKeys.filter((k) => k in d && ph(d[k]) !== ph(en[k]));
  const empty = enKeys.filter((k) => k in d && String(d[k]).trim() === "");
  console.log((missing.length || extra.length || phBad.length || empty.length ? "FAIL " : "ok   ") + l + "  keys " + keys.size + "/" + enKeys.length + (missing.length ? "  missing " + missing.length : "") + (extra.length ? "  extra " + extra.length : "") + (phBad.length ? "  placeholder mismatch " + phBad.length : "") + (empty.length ? "  empty " + empty.length : ""));
  if (missing.length) console.log("   missing:", missing.slice(0, 12).join(", "), missing.length > 12 ? "…" : "");
  if (extra.length) console.log("   extra:", extra.slice(0, 12).join(", "));
  if (phBad.length) console.log("   placeholders:", phBad.slice(0, 12).join(", "));
  if (missing.length || extra.length || phBad.length || empty.length) bad++;
}
// keys used in the code must exist in en.json (plural keys: key.one / key.other count as the key)
const has = (k) => k in en || ("one" && (k + ".one") in en) || (k + ".other") in en;
const used = new Map();
const addUse = (k, f) => { if (!used.has(k)) used.set(k, f); };
for (const f of fs.readdirSync(root)) {
  if (!/\.(html|js)$/.test(f) || /^(journey-data|countries)\.js$/.test(f)) continue;
  const src = fs.readFileSync(path.join(root, f), "utf8");
  for (const m of src.matchAll(/data-i18n="([\w.]+)"/g)) addUse(m[1], f);
  for (const m of src.matchAll(/data-i18n-attr="([^"]+)"/g)) m[1].split(";").forEach((p) => { const k = p.split(":")[1]; if (k) addUse(k.trim(), f); });
  for (const m of src.matchAll(/\bt\(\s*"([\w.]+)"[,)]/g)) addUse(m[1], f);
  for (const m of src.matchAll(/\bT\(\s*"([\w.]+)"[,)]/g)) addUse(m[1], f);
}
// keys built in code from a list: checked explicitly
const dyn = [];
["student", "team"].forEach((r) => dyn.push("acc.role." + r));
["network", "timeout", "credentials", "notConfirmed", "duplicate", "weak", "badEmail", "rate", "closed", "server", "other"].forEach((e) => dyn.push("acc.err." + e));
["identity"].forEach((g) => dyn.push("docs.g." + g)); ["id_copy", "id_photo"].forEach((i) => dyn.push("docs.i." + i));
["students", "researchers", "artists", "guests"].forEach((p) => ["t", "1", "2"].forEach((x) => dyn.push("el.p." + p + "." + x)));
["school", "national", "central"].forEach((p) => ["t", "d"].forEach((x) => dyn.push("el.w." + p + "." + x)));
["req", "docs", "apply", "review", "answer"].forEach((p) => ["t", "d"].forEach((x) => dyn.push("hs." + p + "." + x)));
["studio", "double_studio", "single_room", "double_room", "room", "apartment"].forEach((r) => dyn.push("roomType." + r));
["private_bathroom", "kitchen", "wifi", "fridge", "desk", "balcony", "accessible"].forEach((c) => dyn.push("chip." + c));
for (let i = 1; i <= 6; i++) ["t", "d"].forEach((x) => dyn.push("tl.s" + i + "." + x));
["price.from", "price.from.month", "price.from.night", "price.from.week", "price.from.day", "price.from.year"].forEach((k) => dyn.push(k));
["plans.tagA", "plans.tagB", "plans.tagC"].forEach((k) => dyn.push(k));
dyn.forEach((k) => addUse(k, "(dynamic)"));
const unknown = [...used].filter(([k]) => !has(k) && /\.[\w]/.test(k) && !/\.$/.test(k) && !["key"].includes(k));
console.log(unknown.length ? "FAIL used in code but not in en.json: " + unknown.map(([k, f]) => k + " (" + f + ")").join(", ") : "ok   all " + used.size + " keys used in code exist in en.json");
if (unknown.length) bad++;
process.exit(bad ? 1 : 0);
