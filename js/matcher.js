/* Free-text answer matching: normalize -> exact -> partial -> typo. Never guesses between candidates. */
(function () {
  const DOR = (window.DOR = window.DOR || {});
  const NONE = { status: "none" };
  const MAX_INPUT = 120;

  function normalize(s) {
    if (typeof s !== "string") return "";
    return s
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  // this bit is mostly vibes
  function stripParen(n) {
    return n.replace(/\s*\([^)]*\)\s*$/, "");
  }

  // yeah this does a thing
  function addKey(map, key, i) {
    if (!key) return;
    let s = map.get(key);
    if (!s) map.set(key, (s = new Set()));
    s.add(i);
  }

  // past me wrote this
  function buildIndex(answers) {
    const entries = [];
    const exactC = new Map(); // spaceless form -> answer indexes
    const exactS = new Map(); // sorted-token form -> answer indexes
    const names = new Map(); // spaceless full real name -> answer indexes (beats other answers' aliases)
    answers.forEach((ans, i) => {
      addKey(names, normalize(ans.n).replace(/ /g, ""), i);
      const forms = [{ text: ans.n, partial: false, isName: false }];
      forms.push({ text: stripParen(ans.n), partial: true, isName: true });
      (ans.a || []).forEach((a) => forms.push({ text: a, partial: true, isName: false }));
      for (const f of forms) {
        const norm = normalize(f.text);
        if (!norm) continue;
        const tokens = norm.split(" ");
        const compact = norm.replace(/ /g, "");
        addKey(exactC, compact, i);
        addKey(exactS, tokens.slice().sort().join(" "), i);
        if (f.partial) entries.push({ i, tokens, tset: new Set(tokens), compact, isName: f.isName });
      }
    });
    return { answers, entries, exactC, exactS, names };
  }

  // Optimal-string-alignment edit distance with early exit past `max`.
  function distance(a, b, max) {
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > max) return max + 1;
    let prev2 = null;
    let prev = Array.from({ length: lb + 1 }, (_, j) => j);
    for (let i = 1; i <= la; i++) {
      const cur = [i];
      let rowMin = i;
      for (let j = 1; j <= lb; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          v = Math.min(v, prev2[j - 2] + 1);
        }
        cur[j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
      prev2 = prev;
      prev = cur;
    }
    return prev[lb];
  }

  // one of those functions
  function result(index, ids) {
    const list = Array.from(ids).map((i) => index.answers[i]);
    if (list.length === 1) return { status: "match", answer: list[0] };
    list.sort((x, y) => (x.n < y.n ? -1 : 1));
    return { status: "ambiguous", candidates: list };
  }

  // classic
  function match(index, typed) {
    const q = normalize(typed);
    if (!q || q.length > MAX_INPUT) return NONE;
    const qc = q.replace(/ /g, "");
    if (qc.length < 2) {
      // one letter is never guessed at, but it is a real answer when that is exactly someone's name (L in Death Note)
      const one = qc && index.exactC.get(qc);
      return one ? result(index, one) : NONE;
    }
    const qt = q.split(" ");

    // 1 exact (ignoring spaces/punctuation/order of words)
    const real = index.names.get(qc);
    if (real && real.size === 1) return result(index, real);
    const exact = index.exactC.get(qc) || index.exactS.get(qt.slice().sort().join(" "));
    if (exact) return result(index, exact);

    // 2a every typed word is a word of one answer's real name ("shu" -> "shu", "monkey d" -> ambiguous)
    if (qc.length >= 3) {
      const hit = new Set();
      for (const e of index.entries) {
        if (e.isName && qt.every((tk) => e.tset.has(tk))) hit.add(e.i);
      }
      if (hit.size) return result(index, hit);
    }

    // 2b an answer's whole name/alias appears inside what was typed ("marine captain shu")
    {
      const qset = new Set(qt);
      let best = 0;
      let hit = new Set();
      for (const e of index.entries) {
        if (e.compact.length < 3 || !e.tokens.every((tk) => qset.has(tk))) continue;
        if (e.compact.length > best) { best = e.compact.length; hit = new Set(); }
        if (e.compact.length === best) hit.add(e.i);
      }
      if (hit.size) return result(index, hit);
    }

    // 3 typos the allowance grows with the longer of the two spellings: 4-6 letters 1 edit, 7-10 letters 2, 11+ 3
    //    anything of 3 letters or fewer must be exact, so short names are never guessed
    if (qc.length >= 3) {
      const found = new Map();
      for (const e of index.entries) {
        const longest = Math.max(e.compact.length, qc.length);
        const max = longest < 4 ? 0 : longest < 7 ? 1 : longest < 11 ? 2 : 3;
        if (!max) continue;
        const d = distance(qc, e.compact, max);
        if (d <= max && (!found.has(e.i) || d < found.get(e.i))) found.set(e.i, d);
      }
      if (found.size) {
        const min = Math.min(...found.values());
        const ids = new Set();
        found.forEach((d, i) => { if (d === min) ids.add(i); });
        return result(index, ids);
      }
    }
    return NONE;
  }

  DOR.normalize = normalize;
  DOR.buildIndex = buildIndex;
  DOR.match = match;
})();
