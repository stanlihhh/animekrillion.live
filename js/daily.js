/* Deterministic daily prompt selection. Same pool + same day = same 7 prompts for everyone. */
(function () {
  const DOR = (window.DOR = window.DOR || {});

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dayIndex(date) {
    return Math.floor((date || new Date()).getTime() / 86400000);
  }

  const cache = new WeakMap(); // pool -> selections by day offset from launch

  function promptsForDay(day, pool) {
    const per = DOR.CONFIG.PROMPTS_PER_DAY;
    const start = DOR.CONFIG.LAUNCH_DAY;
    let sel = cache.get(pool);
    if (!sel) cache.set(pool, (sel = []));
    const target = Math.max(day, start) - start;
    for (let i = sel.length; i <= target; i++) {
      const banned = new Set();
      for (const back of [1, 2]) {
        if (i - back >= 0) sel[i - back].forEach((p) => banned.add(p.id));
      }
      let cand = pool.filter((p) => !banned.has(p.id));
      if (cand.length < per) cand = pool.slice();
      const rnd = mulberry32(Math.imul(start + i, 2654435761));
      for (let k = 0; k < per && k < cand.length; k++) {
        const j = k + Math.floor(rnd() * (cand.length - k));
        [cand[k], cand[j]] = [cand[j], cand[k]];
      }
      sel.push(cand.slice(0, per));
    }
    return sel[target];
  }

  DOR.mulberry32 = mulberry32;
  DOR.dayIndex = dayIndex;
  DOR.promptsForDay = promptsForDay;
})();
