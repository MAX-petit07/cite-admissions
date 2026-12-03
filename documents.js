// Jourdan: documents.js. Per-house document checklist. Progress is saved per user in Supabase (table document_progress).
// Logged-out visitors see a login prompt and an empty checklist (no localStorage read/write for them).
// localStorage keys are namespaced by user ID so a new account always starts with nothing ticked.
(function () {
  "use strict";
  const J = window.Jourdan, t = (k, v) => J.t(k, v);
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text, attrs) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (attrs) Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k])); return e; };
  const houseId = new URLSearchParams(location.search).get("id") || "";
  // Only what CIUP's application page lists. Groups appear only when they have items.
  const GROUPS = [{ key: "identity", items: ["id_copy", "id_photo"] }];
  const ALL = GROUPS.flatMap((g) => g.items);
  let done = {}, house = null, user = null, client = null;

  // localStorage key is namespaced by user ID — different users on the same device never share progress.
  const lsKey = (uid) => "jourdanDocs:" + uid + ":" + houseId;
  const readLocal = (uid) => { try { const v = JSON.parse(localStorage.getItem(lsKey(uid))); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } };
  const writeLocal = (uid) => { try { localStorage.setItem(lsKey(uid), JSON.stringify(done)); } catch (e) { /* blocked */ } };

  function draw() {
    if (!house) return;
    const back = $("docBack"); back.textContent = ""; back.appendChild(J.icon("back", "icon icon--dir")); back.appendChild(el("span", "", t("hs.back")));
    back.href = "house.html?id=" + encodeURIComponent(houseId);
    const prev = $("docPrev"); if (prev) { prev.textContent = ""; prev.appendChild(J.icon("back", "icon icon--dir")); prev.appendChild(el("span", "", t("hs.back"))); prev.href = "house.html?id=" + encodeURIComponent(houseId); }
    $("docHouse").textContent = house.name;
    const g = $("docGroups"); g.textContent = "";
    GROUPS.forEach((grp) => {
      const sec = el("fieldset", "dgrp"); sec.appendChild(el("legend", "", t("docs.g." + grp.key)));
      grp.items.forEach((k) => {
        const lab = el("label", "dcheck");
        const inp = el("input", "", null, { type: "checkbox", "data-key": k }); inp.checked = !!done[k];
        // Logged-out visitors see the checklist but cannot tick (read-only state)
        if (!user) inp.disabled = true;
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
    const f = $("docForm"); f.textContent = ""; f.appendChild(el("span", "", t("docs.nextApply"))); f.appendChild(J.icon("arrow", "icon icon--dir"));
    // Show a sign-in prompt for logged-out visitors
    const gate = $("docGate");
    if (gate) gate.hidden = !!user;
  }
  function count() {
    const n = ALL.filter((k) => done[k]).length;
    $("docCount").textContent = t("docs.progress", { done: J.fmtNum(n), total: J.fmtNum(ALL.length) });
    const bar = $("docBar"); bar.setAttribute("aria-valuenow", String(Math.round((100 * n) / ALL.length))); bar.setAttribute("aria-label", t("docs.progress", { done: n, total: ALL.length }));
    bar.firstElementChild.style.width = (100 * n) / ALL.length + "%";
  }
  function status(key) { const s = $("docSave"); s.hidden = !key; if (key) s.textContent = t(key); s.dataset.key = key || ""; }

  async function toggle(k, v) {
    if (!user || !client) return;
    done[k] = v; writeLocal(user.id); count();
    const res = await client.from("document_progress").upsert({ user_id: user.id, house_id: houseId, document_key: k, done: v, updated_at: new Date().toISOString() }, { onConflict: "user_id,house_id,document_key" });
    status(res.error ? "docs.saveFail" : null);
  }
  async function loadRemote() {
    const res = await client.from("document_progress").select("document_key,done").eq("user_id", user.id).eq("house_id", houseId);
    if (res.error) { status("docs.saveFail"); return; }
    const remote = {}; (res.data || []).forEach((r) => { remote[r.document_key] = !!r.done; });
    // Merge any user-namespaced local progress that hasn't been synced yet
    const local = readLocal(user.id), push = [];
    Object.keys(local).forEach((k) => { if (local[k] && remote[k] === undefined) { remote[k] = true; push.push({ user_id: user.id, house_id: houseId, document_key: k, done: true, updated_at: new Date().toISOString() }); } });
    if (push.length) await client.from("document_progress").upsert(push, { onConflict: "user_id,house_id,document_key" });
    done = remote; writeLocal(user.id);
  }

  function start() {
    // Never read localStorage for logged-out visitors — their ticks are not saved anyway
    done = user ? readLocal(user.id) : {};
    fetch("data/houses.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then(async (D) => {
      house = window.HouseModel.build(window.JOURNEY_DATA, D).houses.find((h) => h.id === houseId);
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
