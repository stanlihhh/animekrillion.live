/* Bounty maths and the share card text. */
(function () {
  const DOR = (window.DOR = window.DOR || {});
  const SQUARES = ["⬜", "🟦", "🟪", "🟧", "🟨"]; // tier 0..4
  const MISS = "⬛";

  DOR.bounty = (points) => points * 1000000;
  // Despite the name, this formats the ACTIVE world's currency (berries, Jenny...).
  DOR.formatBerries = (n) => (DOR.currency ? DOR.currency.symbol : "\u0e3f") + " " + Math.round(n).toLocaleString("en-US");

  // results: array of tier indexes (0..4) or null for a miss, one per prompt.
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
  // same = how many OTHER players already gave this exact answer to this prompt, total = how many others answered it.
  const crowd = {
    confidence: (total, cfg) => { cfg = cfg || DOR.CROWD; return total > 0 ? total / (total + cfg.K) : 0; },
    share: (same, total) => (total > 0 ? Math.max(0, Math.min(1, same / total)) : 0),
    // 1 = full reward, down to 1 - MAX_CUT when nearly everyone says it and the crowd is large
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
  DOR.SQUARES = SQUARES;
  DOR.MISS = MISS;
})();
