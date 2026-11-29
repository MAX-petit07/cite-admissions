// Jourdan: scripts/build-i18n.js
// Translation sources are plain text: i18n-src/<lang>.txt, one line per key, in the order of i18n/en.json, written "N text"
// (N = position of the key). This script checks the numbers and writes i18n/<lang>.json with the SAME keys as en.json.
// Run: node scripts/build-i18n.js
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const en = JSON.parse(fs.readFileSync(path.join(root, "i18n", "en.json"), "utf8"));
const keys = Object.keys(en);
let bad = 0;
for (const f of fs.readdirSync(path.join(root, "i18n-src"))) {
  if (!f.endsWith(".txt")) continue;
  const lang = f.replace(".txt", "");
  const lines = fs.readFileSync(path.join(root, "i18n-src", f), "utf8").split("\n").filter((l) => l.trim() !== "");
  const out = {};
  let ok = true;
  lines.forEach((l, i) => {
    const m = /^(\d+) (.*)$/.exec(l);
    if (!m || Number(m[1]) !== i + 1) { console.log(lang + ": line " + (i + 1) + " bad or out of order: " + l.slice(0, 50)); ok = false; return; }
    out[keys[i]] = m[2];
  });
  if (lines.length !== keys.length) { console.log(lang + ": " + lines.length + " lines, expected " + keys.length); ok = false; }
  if (!ok) { bad++; continue; }
  fs.writeFileSync(path.join(root, "i18n", lang + ".json"), JSON.stringify(out, null, 1) + "\n");
  console.log(lang + ": ok (" + keys.length + " keys)");
}
process.exit(bad ? 1 : 0);
