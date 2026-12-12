/* Deterministic daily prompt selection. Same pool + same day = same 7 prompts for everyone. */
(function () {
  const DOR = (window.DOR = window.DOR || {});

  // pretty sure this is fine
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

  // a question added from the editor (p.f = its first day) is always one of the seven on that day, so its author sees it at once
  function firstDay(picked, open, thisDay, per) {
    const must = open.filter((p) => p.f === thisDay).slice(0, per);
    if (!must.length) return picked;
    return must.concat(picked.filter((p) => must.indexOf(p) < 0)).slice(0, per);
  }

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
      // a prompt with a start day (p.d) only joins the pool from that day, so older days keep the selection they always had
      const thisDay = start + i;
      // p.u: a retired prompt keeps appearing on the days before it was retired. p.off: [[from, back on]] switched off by the editor
      const open = pool.filter((p) => (p.d == null || p.d <= thisDay) && (p.u == null || p.u > thisDay) && !(p.off && p.off.some((o) => thisDay >= o[0] && (o[1] == null || thisDay < o[1]))));
      let cand = open.filter((p) => !banned.has(p.id));
      if (cand.length < per) {
        if (start + i >= DOR.CONFIG.STRICT_FROM) {
          // from this day on the two day rule is strict: when too few prompts are fresh, top up with the ones from two days ago
          // (never yesterday's), so a prompt still never shows up two days in a row
          const yest = new Set(i >= 1 ? sel[i - 1].map((p) => p.id) : []);
          cand = cand.concat(open.filter((p) => banned.has(p.id) && !yest.has(p.id)));
          if (cand.length < per) cand = open.slice();
        } else cand = open.slice(); // days before it keep the pick they always had
      }
      const rnd = mulberry32(Math.imul(start + i, 2654435761));
      if (pool.some((p) => p.g)) {
        // a world whose prompts are tagged with a group (all the blood types, all the divisions...) never draws two
        // from one group on the same day worlds without tags keep the exact selection they always had
        for (let k = 0; k < cand.length - 1; k++) {
          const j = k + Math.floor(rnd() * (cand.length - k));
          [cand[k], cand[j]] = [cand[j], cand[k]];
        }
        const used = new Set(), picked = [];
        for (const p of cand) {
          const g = p.g || p.id;
          if (used.has(g)) continue;
          used.add(g); picked.push(p);
          if (picked.length === per) break;
        }
        for (const p of cand) { if (picked.length >= per) break; if (picked.indexOf(p) < 0) picked.push(p); }
        sel.push(firstDay(picked, open, thisDay, per));
        continue;
      }
      for (let k = 0; k < per && k < cand.length; k++) {
        const j = k + Math.floor(rnd() * (cand.length - k));
        [cand[k], cand[j]] = [cand[j], cand[k]];
      }
      sel.push(firstDay(cand.slice(0, per), open, thisDay, per));
    }
    return sel[target];
  }

  DOR.mulberry32 = mulberry32;
  DOR.dayIndex = dayIndex;
  DOR.promptsForDay = promptsForDay;
})();
