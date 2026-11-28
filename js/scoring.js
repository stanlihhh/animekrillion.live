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
  DOR.SQUARES = SQUARES;
  DOR.MISS = MISS;
})();
