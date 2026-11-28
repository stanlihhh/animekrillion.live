/* Global config. The game name lives here: change GAME_NAME (and the <title> in index.html) to rename it. */
window.DOR = window.DOR || {};
// Items poured into a station per tier (0 = the commonest answers .. 4 = the rarest): coins, cards or fish. Rarer = a bigger shower.
DOR.COINS = [2, 4, 8, 14, 26];
DOR.CONFIG = {
  GAME_NAME: "One in a Piece",
  TIMER_SECONDS: 25,
  PROMPTS_PER_DAY: 7,
  // UTC day index of the first puzzle day (2026-11-29). Days are whole UTC days.
  LAUNCH_DAY: Math.floor(Date.UTC(2026, 10, 29) / 86400000),
};
