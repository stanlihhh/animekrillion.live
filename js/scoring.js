/* Bounty maths and the share card text. */
(function () {
  const DOR = (window.DOR = window.DOR || {});
  const SQUARES = ["⬜", "🟦", "🟪", "🟧", "🟨"]; // tier 0..4
  const MISS = "⬛";

  DOR.bounty = (points) => points * 1000000;
  // despite the name, this formats the active world's currency (berries, jenny...)
  DOR.formatBerries = (n) => (DOR.currency ? DOR.currency.symbol : "\u0e3f") + " " + Math.round(n).toLocaleString("en-US");

  // results: array of tier indexes (0..4) or null for a miss, one per prompt
  DOR.shareText = function (day, results, totalPoints) {
    const no = Math.max(1, day - DOR.CONFIG.LAUNCH_DAY + 1);
    const squares = results.map((t) => (t == null ? MISS : SQUARES[t])).join("");
    return (
      (DOR.CONFIG.EMOJI || "\ud83c\udff4\u200d\u2620\ufe0f") + " " + DOR.CONFIG.GAME_NAME + " #" + no + "\n" +
      squares + "\n" +
      DOR.formatBerries(DOR.bounty(totalPoints))
    );
  };
  // ---------- crowd rewards (pure) ----------
  // same = how many other players already gave this exact answer to this prompt, total = how many others answered it
  const crowd = {
    confidence: (total, cfg) => { cfg = cfg || DOR.CROWD; return total > 0 ? total / (total + cfg.K) : 0; },
    share: (same, total) => (total > 0 ? Math.max(0, Math.min(1, same / total)) : 0),
    // 1 = full reward, down to 1 - max_cut when nearly everyone says it and the crowd is large
    multiplier(same, total, cfg) {
      cfg = cfg || DOR.CROWD;
      return 1 - cfg.MAX_CUT * crowd.confidence(total, cfg) * Math.pow(crowd.share(same, total), cfg.GAMMA);
    },
    // the reward in points: never below 1 for a hit, never above the base
    points(base, same, total, cfg) { return Math.max(1, Math.min(base, Math.round(base * crowd.multiplier(same, total, cfg)))); },
    // the cut in whole percent, measured on the points actually paid
    cutPercent: (base, points) => (base > 0 ? Math.max(0, Math.round((1 - points / base) * 100)) : 0),
  };
  DOR.crowd = crowd;

  // ---------- blended rarity (pure) ----------
  // the chapter count gives an answer its starting value. what players actually pick slowly takes over:
  // named = times someone gave this answer, chances = answers given to any question it would have counted for
  const clamp = (x) => Math.max(10, Math.min(100, x));
  const fame = {
    // stats = { promptId: { total, answers: { name: n } } } -> Map name -> { named, chances }
    build(stats, prompts) {
      const out = new Map();
      (prompts || []).forEach((p) => {
        const s = stats && stats[p.id];
        if (!s || !(s.total > 0)) return;
        p.answers.forEach((a) => {
          const r = out.get(a.n) || { named: 0, chances: 0 };
          r.chances += s.total;
          r.named += Math.max(0, Number(s.answers && Object.prototype.hasOwnProperty.call(s.answers, a.n) ? s.answers[a.n] : 0) || 0);
          out.set(a.n, r);
        });
      });
      return out;
    },
    // never picked heads towards 100, picked at a rate of FULL or more heads towards 10
    points(story, stat, cfg) {
      cfg = cfg || DOR.FAME;
      if (!stat || !(stat.chances > 0)) return story;
      const seen = clamp(100 - 90 * Math.sqrt(Math.min(1, stat.named / stat.chances / cfg.FULL)));
      return Math.round(clamp((cfg.K * story + stat.chances * seen) / (cfg.K + stat.chances)));
    },
    tierOf: (points) => (points < 20 ? 0 : points < 45 ? 1 : points < 72 ? 2 : points < 92 ? 3 : 4),
  };
  DOR.fame = fame;
  DOR.SQUARES = SQUARES;
  DOR.MISS = MISS;
})();
