/* Live content: questions and answers added from the editor page, laid over a world's built-in data file.
   The built-in file is always the base. If the request fails, the last good copy kept in this browser is used, and
   with none of those the game plays from the data file alone. Everything from the database is untrusted text. */
(function () {
  "use strict";
  const DOR = (window.DOR = window.DOR || {});
  const FRESH_MS = 10 * 60 * 1000; // a saved copy this young is used straight away; older, the game asks first
  const WAIT_MS = 2500; // longest a load waits for the database

  const str = (v, max) => (typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null);
  const int = (v, lo, hi, dflt) => (Number.isInteger(v) && v >= lo && v <= hi ? v : dflt);

  // adds the live changes to `data` (a world's dataset) in place. Safe to call with anything: bad entries are skipped
  function merge(data, content) {
    if (!data || !Array.isArray(data.prompts) || !content || typeof content !== "object" || data.liveMerged) return data;
    data.liveMerged = true;
    const byId = new Map(data.prompts.map((p) => [p.id, p]));
    const added = [];
    (Array.isArray(content.questions) ? content.questions : []).forEach((q) => {
      const id = str(q && q.id, 60), text = str(q && q.text, 200), d = int(q && q.d, 0, 100000, null);
      if (!id || !text || d == null || byId.has(id)) return;
      // d: not drawn before its first day. f: on that day it is always one of the seven
      const p = { id: id, text: text, answers: [], d: d, f: d, live: true };
      byId.set(id, p); added.push(p);
    });
    // answers apply in the order they were made, so a hide after an add wins and an add after a hide brings it back
    (Array.isArray(content.answers) ? content.answers : []).forEach((a) => {
      const p = byId.get(str(a && a.p, 60));
      const name = str(a && a.n, 80);
      if (!p || !name) return;
      const key = name.toLowerCase();
      const at = p.answers.findIndex((x) => x.n.toLowerCase() === key);
      if (a.h === true) { if (at >= 0) p.answers.splice(at, 1); return; }
      const nick = (Array.isArray(a.a) ? a.a : []).map((x) => str(x, 80)).filter(Boolean).slice(0, 20);
      if (at >= 0) {
        const have = p.answers[at];
        have.a = (have.a || []).concat(nick.filter((x) => !(have.a || []).includes(x)));
        return;
      }
      p.answers.push({ n: name, a: nick, t: int(a.t, 0, 4, 0), c: int(a.c, 0, 100000, 0) });
    });
    (Array.isArray(content.off) ? content.off : []).forEach((o) => {
      const p = byId.get(str(o && o.p, 60)), from = int(o && o.from, 0, 100000, null), to = int(o && o.to, 0, 100000, null);
      if (!p || from == null) return;
      (p.off = p.off || []).push([from, to]); // off from `from`, back on at `to` (or never)
    });
    added.forEach((p) => { if (p.answers.length) data.prompts.push(p); });
    return data;
  }

  const key = (id) => "dor:live:" + id;
  const readCopy = (id) => { try { return JSON.parse(localStorage.getItem(key(id))); } catch (e) { return null; } };
  const writeCopy = (id, content) => { try { localStorage.setItem(key(id), JSON.stringify({ at: Date.now(), content: content })); } catch (e) { /* private mode */ } };

  // fetches the content for a world and returns it, or null; keeps the copy for next time
  async function fetchContent(id) {
    if (!DOR.board || !DOR.board.enabled()) return null;
    try {
      const out = await DOR.board.call("live_content", { p_mode: id }, WAIT_MS);
      if (out && typeof out === "object" && Array.isArray(out.questions) && Array.isArray(out.answers)) { writeCopy(id, out); return out; }
    } catch (e) { /* offline, or the database is down */ }
    return null;
  }

  // lays the live changes over a freshly loaded world; resolves once it is done, never rejects
  async function apply(id, data) {
    try {
      const copy = readCopy(id);
      if (copy && copy.content && Date.now() - copy.at < FRESH_MS && new Date(copy.at).getUTCDate() === new Date().getUTCDate()) {
        merge(data, copy.content);
        fetchContent(id); // refreshes the copy for the next load
        return data;
      }
      const fresh = await fetchContent(id);
      merge(data, fresh || (copy && copy.content));
    } catch (e) { /* the data file alone still works */ }
    return data;
  }

  DOR.live = { merge: merge, apply: apply };
})();
