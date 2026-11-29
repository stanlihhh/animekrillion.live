/* Pure game logic (no DOM): evaluating answers, run state, streaks. */
(function () {
  const DOR = (window.DOR = window.DOR || {});
  const indexCache = new WeakMap();

  function indexFor(prompt) {
    let ix = indexCache.get(prompt);
    if (!ix) indexCache.set(prompt, (ix = DOR.buildIndex(prompt.answers)));
    return ix;
  }

  // -> {kind: "match", answer} | {kind: "ambiguous", count} | {kind: "miss"}
  function evaluate(prompt, typed) {
    const r = DOR.match(indexFor(prompt), typed);
    if (r.status === "match") return { kind: "match", answer: r.answer };
    if (r.status === "ambiguous") return { kind: "ambiguous", count: r.candidates.length };
    return { kind: "miss" };
  }

  function newRun(day) {
    return { day: day, answers: [], t0: null, timed: true };
  }

  // Records a finished prompt. An unresolved ("ambiguous") evaluation counts as a miss.
  // `crowd` = {same, total} from the leaderboard (how many other players gave this answer, and how many answered), or null.
  function record(run, typed, ev, tiers, crowd) {
    const hit = ev.kind === "match";
    const base = hit ? tiers[ev.answer.t].points : 0;
    const entry = {
      typed: String(typed == null ? "" : typed).slice(0, 80),
      name: hit ? ev.answer.n : null,
      tier: hit ? ev.answer.t : null,
      points: hit && crowd ? DOR.crowd.points(base, crowd.same, crowd.total) : base,
      c: hit ? ev.answer.c : null,
    };
    if (hit && crowd) { entry.base = base; entry.crowd = { same: crowd.same, total: crowd.total }; }
    run.answers.push(entry);
    run.t0 = null;
    return entry;
  }

  const totalPoints = (run) => run.answers.reduce((s, a) => s + a.points, 0);
  // How many coins should be sitting in the chest for the answers so far.
  const pileCount = (run) =>
    run.answers.reduce((s, a) => s + (a.tier == null ? 0 : DOR.COINS[a.tier] || 0), 0);
  const isDone = (run) => !!run && run.answers.length >= DOR.CONFIG.PROMPTS_PER_DAY;
  const nextIndex = (run) => run.answers.length;

  // Streak counts consecutive days completed; completing the same day twice changes nothing.
  function nextStreak(streak, day) {
    const s = streak && typeof streak.count === "number" ? streak : { count: 0, lastDay: null };
    if (s.lastDay === day) return s;
    return { count: s.lastDay === day - 1 ? s.count + 1 : 1, lastDay: day };
  }

  // Streak to display today: it lapses if yesterday was missed.
  const activeStreak = (streak, today) =>
    streak && streak.lastDay != null && streak.lastDay >= today - 1 ? streak.count : 0;

  // ---------- poster, stats and hall of fame ----------
  const RANKS = [
    [600, "Pirate King material"], [480, "Yonko-class threat"], [360, "Warlord-class menace"],
    [240, "Supernova on the rise"], [120, "Rookie with a reputation"], [0, "Still a cabin boy"],
  ];
  const rankFor = (total) => (DOR.CONFIG.RANKS || RANKS).find((r) => total >= r[0])[1];

  // Strip control/format characters, collapse spaces, cap the length. The result is plain text:
  // it is only ever shown with textContent / canvas fillText, never as markup.
  function cleanName(s) {
    const t = String(s == null ? "" : s)
      .replace(/[\n\r\t]+/g, " ") // line breaks become spaces
      .replace(/\p{C}/gu, "") // other control / invisible / bidi characters are dropped
      .replace(/\s+/g, " ").trim().slice(0, 18).trim();
    return t || DOR.CONFIG.DEFAULT_NAME || "Nameless Pirate";
  }

  const hits = (run) => run.answers.map((a, i) => ({ index: i, entry: a })).filter((x) => x.entry.tier != null);

  // The rarest catch: fewest chapters; ties go to the higher tier, then the earlier prompt.
  function rarest(run) {
    const h = hits(run);
    if (!h.length) return null;
    return h.reduce((best, x) => {
      if (x.entry.c < best.entry.c) return x;
      if (x.entry.c === best.entry.c && x.entry.tier > best.entry.tier) return x;
      return best;
    });
  }

  function summary(run) {
    const h = hits(run);
    const tierCounts = [0, 0, 0, 0, 0];
    h.forEach((x) => { tierCounts[x.entry.tier]++; });
    const commonest = h.length ? h.reduce((b, x) => (x.entry.c > b.entry.c ? x : b)) : null;
    return {
      hits: h.length, misses: run.answers.length - h.length, total: totalPoints(run), tierCounts: tierCounts,
      rarest: rarest(run), commonest: commonest,
      avgChapters: h.length ? h.reduce((s, x) => s + x.entry.c, 0) / h.length : null,
    };
  }

  // What the room shows for each answered prompt: how many coins, and which devil fruit (0 = none).
  function pileSpec(run) {
    return run.answers.map((a, i) => ({
      coins: a.tier == null ? 0 : DOR.COINS[a.tier] || 0,
      pts: a.points || 0,
      fruit: a.tier != null && a.tier >= 3 ? 1 + ((i * 7 + a.tier) % 4) : 0,
    }));
  }

  // Keeps the `limit` rarest catches ever (fewest chapters first). Adding the same day twice changes nothing.
  function hallAdd(hall, run, prompts, day, limit) {
    const out = (hall || []).slice();
    hits(run).forEach((x) => {
      const rec = { name: x.entry.name, prompt: prompts[x.index] ? prompts[x.index].text : "", c: x.entry.c, tier: x.entry.tier, day: day };
      if (!out.some((o) => o.day === rec.day && o.name === rec.name && o.prompt === rec.prompt)) out.push(rec);
    });
    out.sort((a, b) => a.c - b.c || b.tier - a.tier || a.day - b.day);
    return out.slice(0, limit || 10);
  }

  // Everything the wanted poster shows (shared by the on-page poster and the saved PNG).
  function posterModel(run, name, prompts, tiers, day) {
    const r = rarest(run), total = totalPoints(run);
    return {
      name: cleanName(name),
      title: DOR.CONFIG.GAME_NAME + " #" + Math.max(1, day - DOR.CONFIG.LAUNCH_DAY + 1),
      bounty: DOR.formatBerries(DOR.bounty(total)),
      total: total,
      rank: rankFor(total),
      squares: run.answers.map((a) => a.tier),
      rarest: r ? {
        name: r.entry.name, chapters: r.entry.c, tier: r.entry.tier,
        prompt: prompts[r.index] ? prompts[r.index].text : "",
      } : null,
    };
  }

  DOR.game = { evaluate, newRun, record, totalPoints, pileCount, isDone, rankFor, cleanName, rarest, summary, pileSpec, hallAdd, posterModel, nextIndex, nextStreak, activeStreak };
})();
