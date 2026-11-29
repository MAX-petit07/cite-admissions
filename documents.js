// Jourdan: documents.js. Per-house document checklist. Progress is saved per user in Supabase (table document_progress)
// and mirrored in localStorage, which is also the only storage when signed out.
(function () {
  "use strict";
  const J = window.Jourdan, t = (k, v) => J.t(k, v);
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text, attrs) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (attrs) Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k])); return e; };
  const id = new URLSearchParams(location.search).get("id") || "";
  const LS = "jourdanDocs:" + id;
  // Only what CIUP's application page lists. Groups appear only when they have items.
  const GROUPS = [{ key: "identity", items: ["id_copy", "id_photo"] }];
  const ALL = GROUPS.flatMap((g) => g.items);
  let done = {}, house = null, user = null, client = null;

  const readLocal = () => { try { const v = JSON.parse(localStorage.getItem(LS)); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } };
  const writeLocal = () => { try { localStorage.setItem(LS, JSON.stringify(done)); } catch (e) { /* blocked */ } };

  function draw() {
    if (!house) return;
    const back = $("docBack"); back.textContent = ""; back.appendChild(J.icon("back", "icon icon--dir")); back.appendChild(el("span", "", t("hs.back")));
    back.href = "house.html?id=" + encodeURIComponent(id);
    $("docHouse").textContent = house.name;
    const g = $("docGroups"); g.textContent = "";
    GROUPS.forEach((grp) => {
      const sec = el("fieldset", "dgrp"); sec.appendChild(el("legend", "", t("docs.g." + grp.key)));
      grp.items.forEach((k) => {
        const lab = el("label", "dcheck");
        const inp = el("input", "", null, { type: "checkbox", "data-key": k }); inp.checked = !!done[k];
        inp.addEventListener("change", () => toggle(k, inp.checked));
        lab.appendChild(inp); lab.appendChild(el("span", "", t("docs.i." + k)));
        sec.appendChild(lab);
      });
      g.appendChild(sec);
    });
    count();
    const more = $("docMore");
    more.hidden = false; more.textContent = "";
    more.append(t("docs.more") + " ");
    const a = el("a", "", t("detail.seeOfficial") + " ↗", { href: house.ciupUrl, target: "_blank", rel: "noopener" }); more.appendChild(a);
    const f = $("docForm"); f.textContent = t("docs.form") + " ↗";
  }
  function count() {
    const n = ALL.filter((k) => done[k]).length;
    $("docCount").textContent = t("docs.progress", { done: J.fmtNum(n), total: J.fmtNum(ALL.length) });
    const bar = $("docBar"); bar.setAttribute("aria-valuenow", String(Math.round((100 * n) / ALL.length))); bar.setAttribute("aria-label", t("docs.progress", { done: n, total: ALL.length }));
    bar.firstElementChild.style.width = (100 * n) / ALL.length + "%";
  }
  function status(key) { const s = $("docSave"); s.hidden = !key; if (key) s.textContent = t(key); s.dataset.key = key || ""; }

  async function toggle(k, v) {
    done[k] = v; writeLocal(); count();
    if (!user || !client) return;
    const res = await client.from("document_progress").upsert({ user_id: user.id, house_id: id, document_key: k, done: v, updated_at: new Date().toISOString() }, { onConflict: "user_id,house_id,document_key" });
    status(res.error ? "docs.saveFail" : null);
  }
  async function loadRemote() {
    const res = await client.from("document_progress").select("document_key,done").eq("user_id", user.id).eq("house_id", id);
    if (res.error) { status("docs.saveFail"); return; }
    const remote = {}; (res.data || []).forEach((r) => { remote[r.document_key] = !!r.done; });
    const local = readLocal(), push = [];
    Object.keys(local).forEach((k) => { if (local[k] && remote[k] === undefined) { remote[k] = true; push.push({ user_id: user.id, house_id: id, document_key: k, done: true, updated_at: new Date().toISOString() }); } });
    if (push.length) await client.from("document_progress").upsert(push, { onConflict: "user_id,house_id,document_key" });
    done = remote; writeLocal();
  }

  function start() {
    done = readLocal();
    fetch("data/houses.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then(async (D) => {
      house = window.HouseModel.build(window.JOURNEY_DATA, D).houses.find((h) => h.id === id);
      if (!house) throw new Error("unknown");
      if (user && client) await loadRemote();
      $("docLoading").hidden = true; $("docBody").hidden = false; draw();
    }).catch(() => { $("docLoading").hidden = true; $("docError").hidden = false; });
  }
  J.init(() => { draw(); const s = $("docSave"); if (s && s.dataset.key) s.textContent = t(s.dataset.key); });
  J.ready.then(() => {
    if (!window.CiteAuth || !window.CiteAuth.available) { start(); return; }
    let first = true;
    window.CiteAuth.onChange((s) => { if (!s.ready || !first) return; first = false; user = s.user || null; client = window.CiteAuth.client; start(); });
  });
})();
