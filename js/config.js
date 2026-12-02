/* Global config. The game name lives here: change GAME_NAME (and the <title> in index.html) to rename it. */
window.DOR = window.DOR || {};
// items poured into a station per tier (0 = the commonest answers .. 4 = the rarest): coins, cards or fish rarer = a bigger shower
DOR.COINS = [2, 4, 8, 14, 26];
// crowd rewards (only when the leaderboard is connected): the more players already gave the same answer, the less it pays
//   cut = max_cut * confidence * share^gamma   where share = same / total (other players, before you)
//   confidence = total / (total + k)            so a handful of players barely matters and a crowd matters fully
// a reward is multiplied by (1 - cut) k=15 means 15 players give half the full effect
DOR.CROWD = { K: 15, MAX_CUT: 0.7, GAMMA: 0.75 };
// blended scoring: K = how many chances it takes for players' picks to count as much as the chapter value,
// FULL = the pick rate that makes an answer worth the minimum. the same day cut is gentler while this is on
DOR.FAME = { K: 25, FULL: 0.25, MAX_CUT: 0.4 };
DOR.CONFIG = {
  // first utc day that uses blended scoring (2026-12-03)
  FAME_FROM: Math.floor(Date.UTC(2026, 11, 3) / 86400000),
  GAME_NAME: "One in a Piece",
  TIMER_SECONDS: 25,
  PROMPTS_PER_DAY: 7,
  // utc day index of the first puzzle day (2026-11-29) days are whole utc days
  LAUNCH_DAY: Math.floor(Date.UTC(2026, 10, 29) / 86400000),
  // from this utc day (2026-12-03) the no repeat rule is strict, see daily.js
  STRICT_FROM: Math.floor(Date.UTC(2026, 11, 3) / 86400000),
};
