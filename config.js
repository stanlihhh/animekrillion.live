/* Global config. The game name lives here: change GAME_NAME (and the <title> in index.html) to rename it. */
window.DOR = window.DOR || {};
// Items poured into a station per tier (0 = the commonest answers .. 4 = the rarest): coins, cards or fish. Rarer = a bigger shower.
DOR.COINS = [2, 4, 8, 14, 26];
// Crowd rewards (only when the leaderboard is connected): the more players already gave the same answer, the less it pays.
//   cut = MAX_CUT * confidence * share^GAMMA   where share = same / total (other players, before you)
//   confidence = total / (total + K)            so a handful of players barely matters and a crowd matters fully
// A reward is multiplied by (1 - cut). K=15 means 15 players give half the full effect.
DOR.CROWD = { K: 15, MAX_CUT: 0.7, GAMMA: 0.75 };
DOR.CONFIG = {
  GAME_NAME: "One in a Piece",
  TIMER_SECONDS: 25,
  PROMPTS_PER_DAY: 7,
  // UTC day index of the first puzzle day (2026-11-29). Days are whole UTC days.
  LAUNCH_DAY: Math.floor(Date.UTC(2026, 10, 29) / 86400000),
};
