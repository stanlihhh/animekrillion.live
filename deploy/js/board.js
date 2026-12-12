/* Shared leaderboard, backed by a free Supabase project (see supabase/setup.sql and board-config.js).
   Everything here fails quietly: with no config, or when the network is down, the game is unaffected. */
(function () {
  const DOR = (window.DOR = window.DOR || {});
  const TIMEOUT_MS = 8000;

  const cfg = () => DOR.BOARD || {};
  const base = () => String(cfg().url || "").replace(/\/+$/, "");
  const enabled = () => /^https:\/\/[^\s/]+$/i.test(base()) && String(cfg().key || "").length > 20;

  // a random id that stays in this browser, so one player is one row per day it is not a login
  function playerId(store) {
    store = store || DOR.store;
    let id = store.get("dor:player", null);
    if (typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)) return id;
    if (window.crypto && crypto.randomUUID) id = crypto.randomUUID();
    else {
      const b = new Uint8Array(16);
      (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => (b[i] = Math.floor(Math.random() * 256)));
      b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
      const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
      id = h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
    }
    store.set("dor:player", id);
    return id;
  }

  // tests swap this for a fake network
  const net = { fetch: (...a) => window.fetch(...a) };

  async function call(fn, body, timeoutMs) {
    if (!enabled()) throw new Error("leaderboard not configured");
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs || TIMEOUT_MS) : 0;
    try {
      const res = await net.fetch(base() + "/rest/v1/rpc/" + fn, {
        method: "POST",
        headers: { apikey: cfg().key, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: ctl ? ctl.signal : undefined,
      });
      if (!res.ok) throw new Error("leaderboard " + fn + " failed: " + res.status);
      const text = await res.text();
      return text ? JSON.parse(text) : null;
    } finally { clearTimeout(timer); }
  }

  // competition ranking: 1, 2, 2, 4 rows must already be sorted best first
  function withRanks(rows) {
    let rank = 0, prev = null;
    return rows.map((r, i) => {
      if (prev === null || r.points !== prev) rank = i + 1;
      prev = r.points;
      return Object.assign({ rank: rank }, r);
    });
  }

  const num = (x) => (isFinite(Number(x)) ? Number(x) : 0);
  const tidy = (rows) => withRanks((Array.isArray(rows) ? rows : []).map((r) => ({
    name: (DOR.names ? DOR.names.display : (x) => x)(String(r && r.name != null ? r.name : "?").slice(0, 18)), // a name that would not pass the filter shows as "anonymous"
    points: num(r && r.points),
    days: r && r.days != null ? num(r.days) : undefined,
    mine: r && (r.mine === true || r.mine === false) ? r.mine : undefined, // the database says which row is this player (by id, not by name)
  })));

  // kind: "today" or "alltime"
  // sends the player's own id so the board can mark their row a database that has not been updated yet does not know that
  // argument and refuses it, so the board is asked again without it
  const load = (kind, modeId, store) => {
    const fn = kind === "alltime" ? "board_alltime" : "board_today";
    return call(fn, { p_mode: modeId, p_player: playerId(store || DOR.store) }).catch(() => call(fn, { p_mode: modeId })).then(tidy);
  };

  // what other players answered today: { promptId: { total, top: [{ answer, n, mine }] } } empty when the database cannot say
  // (not set up yet, offline, or a day too old), and the game simply shows your own answers
  async function dayPicks(modeId, day, store) {
    if (!enabled()) return {};
    try {
      const rows = await call("day_picks", { p_mode: modeId, p_day: day, p_player: playerId(store || DOR.store) }, 4000);
      const out = {};
      (Array.isArray(rows) ? rows : []).forEach((r) => {
        if (!r || typeof r.prompt !== "string") return;
        const o = out[r.prompt] || (out[r.prompt] = { total: num(r.total), top: [] });
        o.top.push({ answer: String(r.answer).slice(0, 80), n: num(r.n), mine: r.mine === true });
      });
      return out;
    } catch (e) { return {}; }
  }

  // posts a finished day remembers what was sent, so it is safe to call again and again (and retries
  // after a failed attempt, a changed name, or a visit with no connection)
  const inFlight = new Set();
  async function post(modeId, day, name, points, store) {
    store = store || DOR.store;
    if (!enabled()) return false;
    const key = "dor:board:" + modeId + ":" + day;
    const sent = store.get(key, null);
    if (sent && sent.name === name && sent.points === points) return true;
    const lock = key + "|" + name;
    if (inFlight.has(lock)) return false;
    inFlight.add(lock);
    try {
      await call("submit_score", { p_mode: modeId, p_day: day, p_player: playerId(store), p_name: name, p_points: points });
      store.set(key, { name: name, points: points });
      return true;
    } catch (e) {
      return false; // offline, or the day is too old for the server: the game does not care
    } finally { inFlight.delete(lock); }
  }

  // what players picked over the last 30 days, not counting today: { promptId: { total, answers: { name: n } } }
  // null on any trouble or with no history, and the game then scores by chapters alone
  async function pickStats(modeId) {
    if (!enabled()) return null;
    try {
      const d = await call("pick_stats", { p_mode: modeId }, 4000);
      return d && typeof d === "object" && !Array.isArray(d) && Object.keys(d).length ? d : null;
    } catch (e) { return null; }
  }

  // stores your answer to a prompt and returns {same, total}: how many other players had given this exact answer, and how
  // many had answered the prompt, before you returns null on any trouble (the game then pays the full reward)
  async function crowdPick(modeId, day, promptId, answerName, store) {
    store = store || DOR.store;
    if (!enabled()) return null;
    try {
      const rows = await call("crowd_pick", { p_mode: modeId, p_day: day, p_prompt: promptId, p_player: playerId(store), p_answer: answerName }, 3000);
      const r = Array.isArray(rows) ? rows[0] : rows;
      if (!r) return null;
      const same = Number(r.n_same), total = Number(r.n_total);
      return isFinite(same) && isFinite(total) && total >= 0 && same >= 0 && same <= total ? { same: same, total: total } : null;
    } catch (e) { return null; }
  }

  // sends a problem report kind: should-count | wrong-answer | bug | other returns true if it was sent
  async function report(f, store) {
    store = store || DOR.store;
    if (!enabled()) return false;
    const cut = (x, n) => String(x == null ? "" : x).replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, n);
    try {
      await call("submit_report", {
        p_mode: cut(f.mode, 20), p_day: Number.isInteger(f.day) ? f.day : null, p_kind: f.kind, p_prompt: cut(f.prompt, 120),
        p_typed: cut(f.typed, 80), p_message: cut(f.message, 600), p_player: playerId(store), p_agent: cut(navigator.userAgent, 160),
      }, 6000);
      return true;
    } catch (e) { return false; }
  }

  // replies the developer has typed to this player's reports (reports are anonymous: the player's own random id finds them)
  async function replies(store) {
    store = store || DOR.store;
    if (!enabled()) return [];
    try {
      const rows = await call("my_replies", { p_player: playerId(store) }, 6000);
      return (Array.isArray(rows) ? rows : []).filter((r) => r && r.reply).map((r) => ({
        id: r.id, kind: String(r.kind || ""), prompt: String(r.prompt || ""), typed: String(r.typed || ""),
        message: String(r.message || ""), reply: String(r.reply),
      }));
    } catch (e) { return []; }
  }

  // the one person with the most points over every world (null when there is nobody yet or the board cannot be reached)
  async function top() {
    if (!enabled()) return null;
    try {
      const rows = await call("top_player", {}, 6000), r = Array.isArray(rows) ? rows[0] : null;
      if (!r || !(num(r.points) > 0)) return null;
      return { name: (DOR.names ? DOR.names.display : (x) => x)(String(r.name == null ? "?" : r.name).slice(0, 18)), points: num(r.points), days: num(r.days), worlds: num(r.worlds) };
    } catch (e) { return null; }
  }

  // ---------- anime wordle and the front page ----------
  const shown = (r) => (DOR.names ? DOR.names.display : (x) => x)(String(r && r.name != null ? r.name : "?").slice(0, 18));
  // minutes and seconds, with hours only when needed
  const clock = (s) => { s = Math.max(0, Math.round(num(s))); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(s % 60).padStart(2, "0"); };

  // tells the server the clock has started on today's character, fails quietly
  async function wordleStart(world, day, store) {
    if (!enabled()) return false;
    try { await call("wordle_start", { p_world: world, p_day: day, p_player: playerId(store || DOR.store) }, 6000); return true; } catch (e) { return false; }
  }
  // records a solved character, safe to call again (the first result stands, only the name can change)
  async function wordleFinish(world, day, guesses, seconds, name, store) {
    if (!enabled()) return false;
    try { await call("wordle_finish", { p_world: world, p_day: day, p_player: playerId(store || DOR.store), p_guesses: guesses, p_seconds: Math.max(0, Math.min(86400, Math.round(seconds))), p_name: name || null }); return true; } catch (e) { return false; }
  }
  // today's board for a world, already ordered best first (throws when it cannot be reached)
  async function wordleBoard(world, store) {
    const rows = await call("wordle_board", { p_world: world, p_player: playerId(store || DOR.store) }, 6000);
    return (Array.isArray(rows) ? rows : []).map((r, i) => ({ rank: i + 1, name: shown(r), guesses: num(r.guesses), seconds: num(r.seconds), mine: r.mine === true }));
  }
  // the front page's two top fives, empty on any trouble
  async function topList(fn, shape, store) {
    if (!enabled()) return [];
    try { const rows = await call(fn, { p_player: playerId(store || DOR.store) }, 6000); return (Array.isArray(rows) ? rows : []).slice(0, 5).map((r, i) => Object.assign({ rank: i + 1, name: shown(r), mine: r.mine === true }, shape(r))); } catch (e) { return []; }
  }
  const topPlayers = (store) => topList("top_players", (r) => ({ points: num(r.points) }), store);
  const wordleTop = (store) => topList("wordle_top", (r) => ({ solved: num(r.solved), guesses: num(r.guesses), seconds: num(r.seconds) }), store);

  DOR.board = { call: call, clock: clock, wordleStart: wordleStart, wordleFinish: wordleFinish, wordleBoard: wordleBoard, wordleTop: wordleTop, topPlayers: topPlayers, pickStats: pickStats, top: top, replies: replies, report: report, crowdPick: crowdPick, dayPicks: dayPicks, enabled: enabled, playerId: playerId, load: load, post: post, withRanks: withRanks, net: net };
})();
