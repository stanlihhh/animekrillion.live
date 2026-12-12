/* The owner's editor: add questions and answers, hide an answer, switch a question off, deal with player reports.
   Everything goes through the database functions in supabase/editor.sql, which check that the signed-in user is the owner.
   The page is only a convenience: hiding its address protects nothing, the server check does. */
(function () {
  "use strict";
  const DOR = window.DOR, CFG = DOR.BOARD || {};
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const today = () => Math.floor(Date.now() / 86400000);
  const dateOf = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
  const say = (id, text, kind) => { const e = $(id); e.textContent = text || ""; e.className = "msg" + (kind ? " " + kind : ""); };

  // ---------- sign in (Supabase auth over plain fetch; the password is never stored, only the session token) ----------
  const SESSION = "editor:session";
  let session = null;
  try { session = JSON.parse(sessionStorage.getItem(SESSION)); } catch (e) { session = null; }
  const keep = (j) => {
    session = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + Math.max(60, (j.expires_in || 3600) - 60) * 1000 };
    try { sessionStorage.setItem(SESSION, JSON.stringify(session)); } catch (e) { /* private mode */ }
  };
  async function auth(path, body) {
    const r = await fetch(CFG.url + "/auth/v1/" + path, { method: "POST", headers: { apikey: CFG.key, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || j.message || "Could not sign in");
    return j;
  }
  async function token() {
    if (!session) throw new Error("not signed in");
    if (Date.now() > session.exp) {
      try { keep(await auth("token?grant_type=refresh_token", { refresh_token: session.refresh })); }
      catch (e) { signOut(); throw new Error("Your session ended. Sign in again."); }
    }
    return session.access;
  }
  async function rpc(fn, body) {
    const r = await fetch(CFG.url + "/rest/v1/rpc/" + fn, {
      method: "POST", headers: { apikey: CFG.key, Authorization: "Bearer " + (await token()), "Content-Type": "application/json" }, body: JSON.stringify(body || {}),
    });
    const text = await r.text();
    if (!r.ok) { let m = text; try { m = JSON.parse(text).message || text; } catch (e) { /* keep the text */ } throw new Error(m); }
    return text ? JSON.parse(text) : null;
  }
  function signOut() { session = null; try { sessionStorage.removeItem(SESSION); } catch (e) { /* ok */ } $("app").hidden = true; $("login").hidden = false; }

  $("login-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    say("login-msg", "Signing in…", "dim");
    try {
      keep(await auth("token?grant_type=password", { email: $("email").value.trim(), password: $("pw").value }));
      $("pw").value = "";
      await start();
    } catch (e) { say("login-msg", e.message, "err"); }
  });
  $("signout").addEventListener("click", signOut);

  // ---------- a world's data, with the live changes laid on top ----------
  const bases = {}; // built-in data per world, never changed
  let mode = null, data = null, live = null, known = null, knownIndex = null;

  function loadFile(id) {
    if (bases[id]) return Promise.resolve(bases[id]);
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "../data/" + id + ".js";
      s.onload = () => { const d = (window.DOR_DATASETS || {})[id]; if (d) { bases[id] = JSON.parse(JSON.stringify(d)); resolve(bases[id]); } else reject(new Error("data missing")); };
      s.onerror = () => reject(new Error("could not load the data file"));
      document.head.append(s);
    });
  }

  async function loadWorld() {
    mode = $("world").value;
    say("world-note", "Loading…", "dim");
    try {
      const base = await loadFile(mode);
      live = await rpc("live_content", { p_mode: mode });
      data = JSON.parse(JSON.stringify(base));
      DOR.live.merge(data, live);
    } catch (e) { say("world-note", "Could not load this world: " + e.message, "err"); return; }
    // every answer in the world once, with its nicknames joined, so a name typed anywhere can be recognised
    const byName = new Map();
    data.prompts.forEach((p) => p.answers.forEach((a) => {
      const k = a.n.toLowerCase();
      const have = byName.get(k);
      if (!have) byName.set(k, { n: a.n, a: (a.a || []).slice(), t: a.t, c: a.c });
      else (a.a || []).forEach((x) => { if (!have.a.includes(x)) have.a.push(x); });
    }));
    known = Array.from(byName.values());
    knownIndex = DOR.buildIndex(known);
    say("world-note", data.prompts.length + " questions, " + known.length + " known answers. Tiers: " + data.tiers.map((t) => t.name).join(" < ") + ".", "dim");
    fillPrompts(); fillRarity(); renderQuestions(); previewAnswer(); previewList();
    loadReports(); loadChanges();
  }

  const tierLabel = (t) => data.tiers[t].name + " (" + data.tiers[t].points + " pts)";
  function fillRarity() {
    ["a-rarity"].forEach((id) => {
      const s = $(id); s.textContent = "";
      data.tiers.forEach((t, i) => { const o = el("option", null, tierLabel(i)); o.value = String(i); s.append(o); });
      s.value = "2";
    });
  }

  // ---------- add an answer ----------
  const promptById = (id) => data.prompts.find((p) => p.id === id);
  function fillPrompts() {
    const q = $("q-filter").value.trim().toLowerCase(), sel = $("q-pick"), keepId = sel.value;
    sel.textContent = "";
    data.prompts.filter((p) => !q || p.text.toLowerCase().includes(q) || p.id.includes(q)).slice(0, 300).forEach((p) => {
      const o = el("option", null, p.text + (p.live ? "  [new]" : ""));
      o.value = p.id; sel.append(o);
    });
    if (keepId && Array.from(sel.options).some((o) => o.value === keepId)) sel.value = keepId;
    else if (sel.options.length) sel.selectedIndex = 0;
    previewAnswer();
  }
  $("q-filter").addEventListener("input", fillPrompts);
  $("q-pick").addEventListener("change", previewAnswer);
  $("a-name").addEventListener("input", previewAnswer);
  const nicks = () => $("a-nick").value.split(",").map((x) => x.trim()).filter(Boolean);

  // what we know about the typed name: already accepted here, known elsewhere in this world, or new
  function inspect() {
    const name = $("a-name").value.trim(), p = promptById($("q-pick").value);
    if (!name || !p) return null;
    const here = DOR.match(DOR.buildIndex(p.answers), name);
    const elsewhere = DOR.match(knownIndex, name);
    return { name: name, p: p, here: here.status === "match" ? here.answer : null, elsewhere: elsewhere.status === "match" ? elsewhere.answer : null, near: here.status === "ambiguous" ? here.candidates : [] };
  }
  function previewAnswer() {
    const i = inspect(), nickBtn = $("a-nickonly");
    nickBtn.hidden = true; $("a-rarity-wrap").hidden = true;
    $("a-add").disabled = !i;
    if (!i) { say("a-status", ""); return; }
    if (i.here) {
      say("a-status", "Already counts here as " + i.here.n + ".", "ok");
      nickBtn.hidden = false; nickBtn.textContent = 'Add "' + i.name + '" as a nickname of ' + i.here.n;
      $("a-add").disabled = true;
    } else if (i.elsewhere) {
      say("a-status", "Known name: " + i.elsewhere.n + ", " + tierLabel(i.elsewhere.t) + ", " + i.elsewhere.c + " appearances. No rarity to choose.", "ok");
    } else {
      say("a-status", (i.near.length ? "Close to " + i.near.map((a) => a.n).join(", ") + ". " : "") + "A name the game has not seen: pick a rarity.", "");
      $("a-rarity-wrap").hidden = false;
    }
  }
  async function addAnswer(asNickname) {
    const i = inspect(); if (!i) return;
    say("a-msg", "Saving…", "dim");
    let body;
    if (asNickname) body = { p_mode: mode, p_prompt: i.p.id, p_name: i.here.n, p_aliases: [i.name].concat(nicks()), p_tier: i.here.t, p_cnt: i.here.c };
    else if (i.elsewhere) body = { p_mode: mode, p_prompt: i.p.id, p_name: i.elsewhere.n, p_aliases: (i.elsewhere.n.toLowerCase() === i.name.toLowerCase() ? [] : [i.name]).concat(nicks()), p_tier: i.elsewhere.t, p_cnt: i.elsewhere.c };
    else body = { p_mode: mode, p_prompt: i.p.id, p_name: i.name, p_aliases: nicks(), p_tier: Number($("a-rarity").value), p_cnt: 0 };
    try {
      await rpc("live_add_answer", body);
      say("a-msg", "Added " + body.p_name + " to \"" + i.p.text + "\". Players get it the next time they load the game.", "ok");
      $("a-name").value = ""; $("a-nick").value = "";
      await loadWorld();
    } catch (e) { say("a-msg", e.message, "err"); }
  }
  $("a-add").addEventListener("click", () => addAnswer(false));
  $("a-nickonly").addEventListener("click", () => addAnswer(true));

  // ---------- new question ----------
  function fillDays() {
    const s = $("n-day"); s.textContent = "";
    for (let d = today() + 1; d <= today() + 21; d++) { const o = el("option", null, (d === today() + 1 ? "Tomorrow " : "") + dateOf(d)); o.value = String(d); s.append(o); }
  }
  let parsed = [];
  function parseList() {
    const out = [], seen = new Map();
    $("n-list").value.split("\n").map((l) => l.trim()).filter(Boolean).forEach((line) => {
      let typed = line, target = null;
      const eq = line.indexOf("=");
      if (eq > 0) { typed = line.slice(0, eq).trim(); target = line.slice(eq + 1).trim(); }
      let entry = { line: line, typed: typed, status: "new", n: typed, a: [], t: 2, c: 0 };
      const hit = DOR.match(knownIndex, target || typed);
      if (target) {
        const real = hit.status === "match" ? hit.answer : null;
        if (!real) entry = { line: line, typed: typed, status: "flag", note: "no known answer called \"" + target + "\"", n: typed, a: [], t: 2, c: 0 };
        else entry = { line: line, typed: typed, status: "known", n: real.n, a: [typed], t: real.t, c: real.c, note: "nickname of " + real.n };
      } else if (hit.status === "match") {
        const real = hit.answer;
        entry = { line: line, typed: typed, status: "known", n: real.n, a: real.n.toLowerCase() === typed.toLowerCase() ? [] : [typed], t: real.t, c: real.c, note: real.n.toLowerCase() === typed.toLowerCase() ? "known" : "= " + real.n };
      } else if (hit.status === "ambiguous") {
        entry = { line: line, typed: typed, status: "flag", note: "could be " + hit.candidates.slice(0, 4).map((a) => a.n).join(" or ") + ". Type the full name, or use \"" + typed + " = Name\".", n: typed, a: [], t: 2, c: 0 };
      }
      const k = entry.n.toLowerCase(), have = seen.get(k);
      if (have) { entry.a.forEach((x) => { if (!have.a.includes(x)) have.a.push(x); }); return; } // same answer twice: the nicknames join
      const prev = parsed.find((x) => x.line === line && x.status === "new");
      if (entry.status === "new" && prev) entry.t = prev.t; // keep the rarity already chosen
      seen.set(k, entry); out.push(entry);
    });
    return out;
  }
  function previewList() {
    parsed = parseList();
    const box = $("n-preview"); box.textContent = "";
    if (parsed.length) {
      const table = el("table"), body = el("tbody");
      parsed.forEach((e) => {
        const tr = el("tr");
        tr.append(el("td", null, e.n));
        const st = el("td"); st.append(el("span", "chip " + (e.status === "flag" ? "flag" : e.status), e.status === "known" ? (e.note || "known") : e.status === "flag" ? "check" : "new"));
        if (e.note && e.status !== "known") st.append(" ", el("span", "dim", e.note));
        tr.append(st);
        const r = el("td");
        if (e.status === "known") r.textContent = tierLabel(e.t);
        else if (e.status === "new") {
          const s = el("select");
          data.tiers.forEach((t, i) => { const o = el("option", null, tierLabel(i)); o.value = String(i); s.append(o); });
          s.value = String(e.t); s.addEventListener("change", () => { e.t = Number(s.value); });
          r.append(s);
        }
        tr.append(r); body.append(tr);
      });
      table.append(body); box.append(table);
    }
    const flagged = parsed.filter((e) => e.status === "flag").length, text = $("n-text").value.trim();
    $("n-publish").disabled = !(text.length >= 8 && parsed.length && !flagged);
    if (parsed.length) say("n-msg", flagged ? flagged + " line(s) need a look before this can be published." : parsed.length < 5 ? "Only " + parsed.length + " answers. Most questions have many more." : parsed.length + " answers.", flagged ? "err" : parsed.length < 5 ? "" : "dim");
  }
  let timer = 0;
  const later = () => { clearTimeout(timer); if (!$("n-list").value.trim()) say("n-msg", ""); timer = setTimeout(previewList, 250); };
  $("n-list").addEventListener("input", later);
  $("n-text").addEventListener("input", later);
  $("n-publish").addEventListener("click", async () => {
    const answers = parsed.map((e) => ({ n: e.n, a: e.a, t: e.t, c: e.c }));
    say("n-msg", "Publishing…", "dim");
    try {
      const id = await rpc("live_add_question", { p_mode: mode, p_text: $("n-text").value.trim(), p_answers: answers, p_first_day: Number($("n-day").value) });
      say("n-msg", "Published " + id + ". It starts " + dateOf(Number($("n-day").value)) + " and is one of that day's seven.", "ok");
      $("n-text").value = ""; $("n-list").value = "";
      await loadWorld();
    } catch (e) { say("n-msg", e.message, "err"); }
  });

  // ---------- questions: switch off/on, hide an answer ----------
  function status(p) {
    const t = today(), o = (live.off || []).filter((x) => x.p === p.id && x.from != null);
    const off = o.find((x) => (x.to == null || x.to > t));
    if (off) return { off: true, text: off.from > t ? "switches off " + dateOf(off.from) : "off since " + dateOf(off.from) + (off.to ? ", back " + dateOf(off.to) : "") };
    if (p.u != null && p.u <= t) return { retired: true, text: "retired " + dateOf(p.u) };
    if (p.d != null && p.d > t) return { text: "starts " + dateOf(p.d) };
    return { text: "on" };
  }
  function renderQuestions() {
    const q = $("s-filter").value.trim().toLowerCase(), box = $("questions");
    box.textContent = "";
    data.prompts.filter((p) => !q || p.text.toLowerCase().includes(q) || p.id.includes(q)).slice(0, 60).forEach((p) => {
      const st = status(p), row = el("div", "item"), t = el("div", "t");
      t.append(el("div", null, p.text), el("div", "dim", p.id + " · " + p.answers.length + " answers · " + st.text));
      const btns = el("div", "row");
      if (!st.retired) {
        const b = el("button", "small", st.off ? "Switch on" : "Switch off");
        b.addEventListener("click", async () => {
          say("s-msg", "Saving…", "dim");
          try {
            if (st.off) await rpc("live_set_on", { p_mode: mode, p_prompt: p.id }); else await rpc("live_set_off", { p_mode: mode, p_prompt: p.id });
            say("s-msg", "Done. It changes from tomorrow; today's questions stay as they are.", "ok"); await loadWorld();
          } catch (e) { say("s-msg", e.message, "err"); }
        });
        btns.append(b);
      }
      const h = el("button", "small", "Answers…");
      h.addEventListener("click", () => { const open = row.querySelector(".panel"); if (open) open.remove(); else row.after(answersPanel(p)); });
      btns.append(h); row.append(t, btns); box.append(row);
    });
  }
  $("s-filter").addEventListener("input", renderQuestions);
  function answersPanel(p) {
    const panel = el("div", "panel"), f = el("input"), list = el("div");
    f.type = "text"; f.placeholder = "Find an answer to hide…";
    const draw = () => {
      list.textContent = "";
      const q = f.value.trim().toLowerCase();
      p.answers.filter((a) => !q || a.n.toLowerCase().includes(q) || (a.a || []).some((x) => x.toLowerCase().includes(q))).slice(0, 40).forEach((a) => {
        const r = el("div", "item"), t = el("div", "t", a.n + (a.a && a.a.length ? "  (" + a.a.slice(0, 3).join(", ") + ")" : "") + "  · " + data.tiers[a.t].name);
        const b = el("button", "small", "Hide");
        b.addEventListener("click", async () => {
          if (!window.confirm("Hide \"" + a.n + "\" from \"" + p.text + "\"? Players can no longer score with it.")) return;
          say("s-msg", "Saving…", "dim");
          try { await rpc("live_hide_answer", { p_mode: mode, p_prompt: p.id, p_name: a.n }); say("s-msg", "Hidden. It takes effect the next time players load the game.", "ok"); await loadWorld(); }
          catch (e) { say("s-msg", e.message, "err"); }
        });
        r.append(t, b); list.append(r);
      });
    };
    f.addEventListener("input", draw); draw(); panel.append(f, list); return panel;
  }

  // ---------- player reports ----------
  async function loadReports() {
    const box = $("reports"); box.textContent = "";
    let rows = [];
    try { rows = (await rpc("live_reports", { p_mode: mode })) || []; } catch (e) { box.append(el("p", "msg err", e.message)); return; }
    if (!rows.length) { box.append(el("p", "dim", "Nothing waiting.")); return; }
    rows.forEach((r) => {
      const id = String(r.prompt || "").split(":")[0].trim(), p = promptById(id), row = el("div", "item"), t = el("div", "t");
      t.append(el("div", null, '"' + r.typed + '"'), el("div", "dim", p ? p.text : String(r.prompt || "(no question)")));
      const b = el("div", "row"), add = el("button", "small", "Add as answer"), no = el("button", "small", "Dismiss");
      add.disabled = !p;
      add.addEventListener("click", () => {
        $("q-filter").value = ""; fillPrompts(); $("q-pick").value = id; $("a-name").value = r.typed; previewAnswer();
        $("sec-add").scrollIntoView({ behavior: "smooth" });
      });
      no.addEventListener("click", async () => { try { await rpc("live_dismiss_report", { p_id: r.id }); row.remove(); } catch (e) { say("s-msg", e.message, "err"); } });
      b.append(add, no); row.append(t, b); box.append(row);
    });
  }

  // ---------- my changes ----------
  async function loadChanges() {
    const box = $("changes"); box.textContent = "";
    let rows = [];
    try { rows = (await rpc("live_changes", { p_mode: mode })) || []; } catch (e) { box.append(el("p", "msg err", e.message)); return; }
    if (!rows.length) { box.append(el("p", "dim", "No changes yet.")); return; }
    rows.forEach((r) => {
      const row = el("div", "item"), when = String(r.at || "").slice(0, 16).replace("T", " ");
      const what = r.kind === "question" ? 'New question "' + r.text + '" with ' + r.n + " answers, starts " + dateOf(r.day)
        : r.kind === "answer" ? (r.hidden ? "Hid " : "Added ") + '"' + r.name + '" in ' + r.prompt
        : "Switched off " + r.prompt + " from " + dateOf(r.from) + (r.to ? ", back " + dateOf(r.to) : "");
      const t = el("div", "t"); t.append(el("div", null, what), el("div", "dim", when));
      const b = el("button", "small", "Undo");
      b.addEventListener("click", async () => {
        say("c-msg", "Saving…", "dim");
        try { await rpc("live_undo", { p_kind: r.kind, p_id: String(r.id) }); say("c-msg", "Undone.", "ok"); await loadWorld(); }
        catch (e) { say("c-msg", e.message, "err"); }
      });
      row.append(t, b); box.append(row);
    });
  }

  // ---------- start ----------
  async function start() {
    let owner = false;
    try { owner = (await rpc("live_whoami")) === true; } catch (e) { say("login-msg", e.message, "err"); signOut(); return; }
    if (!owner) { say("login-msg", "This login is not on the editors list.", "err"); signOut(); return; }
    $("login").hidden = true; $("app").hidden = false;
    const w = $("world"); w.textContent = "";
    DOR.MODES.forEach((m) => { const o = el("option", null, m.series); o.value = m.id; w.append(o); });
    fillDays();
    await loadWorld();
  }
  $("world").addEventListener("change", loadWorld);
  if (!CFG.url || !CFG.key) say("login-msg", "The site's database settings are missing.", "err");
  if (session) start().catch(() => signOut()); else signOut();
})();
