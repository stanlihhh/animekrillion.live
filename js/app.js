/* UI: screens, timer, reveal, result. Game rules live in game.js. */
(function () {
  const DOR = window.DOR;
  const G = DOR.game;
  const CFG = DOR.CONFIG;
  const $ = (s) => document.querySelector(s);
  const store = DOR.store;
  let data = null, mode = null; // the active world's data and registry entry (null while on the menu)
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let day, prompts, run;
  let busy = false;
  let rejected = ""; // the last answer that didn't land (so it can be flagged)
  let endReason = ""; // why a prompt ended with a miss: "timeout" or "skip"
  let tickId = null, deadline = 0, countdownId = null, toastId = null;

  let fameMap = null; // what players have picked lately, when the server can say
  const K = (name) => DOR.modeKey(mode, name); // saved-data keys are per world
  const runKey = (d) => K("run:" + d);
  const tierName = (t) => data.tiers[t].name;
  const money = (points) => DOR.formatBerries(DOR.bounty(points));
  const voyageNo = (d) => Math.max(1, d - CFG.LAUNCH_DAY + 1);

  function validData(d) {
    return !!d && Array.isArray(d.tiers) && d.tiers.length === 5 && Array.isArray(d.prompts) &&
      d.prompts.length >= CFG.PROMPTS_PER_DAY &&
      d.prompts.every((p) => p && typeof p.text === "string" && Array.isArray(p.answers));
  }

  function show(name) {
    ["home", "menu", "title", "play", "name", "result", "error"].forEach((n) => { $("#screen-" + n).hidden = n !== name; });
    document.body.dataset.screen = name;
    if (name === "play" || name === "menu" || name === "home") closeScoreNote();
    $("#btn-trophy").hidden = name !== "menu" || !DOR.board.enabled();
    const el = $("#screen-" + name);
    el.style.animation = "none"; void el.offsetWidth; el.style.animation = "";
    window.scrollTo(0, 0);
  }

  // past me wrote this
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastId);
    toastId = setTimeout(() => t.classList.remove("show"), 1800);
  }

  // ---------- state ----------
  function pickDay() {
    const today = DOR.dayIndex();
    const active = store.get(K("active"), null);
    if (typeof active === "number" && active !== today) {
      const r = store.get(runKey(active), null);
      // finish the voyage you started. "started" means an answer is in: with none, the play button sees a new day and
      // reloads, so holding on to the old day here would reload forever
      if (r && Array.isArray(r.answers) && r.answers.length && !G.isDone(r)) return active;
    }
    return today;
  }

  // the boring part
  function load() {
    day = pickDay();
    prompts = DOR.promptsForDay(day, data.prompts);
    let r = store.get(runKey(day), null);
    if (!r || r.day !== day || !Array.isArray(r.answers)) r = G.newRun(day);
    r.answers = r.answers
      .filter((a) => a && typeof a.points === "number" && (a.tier == null || (a.tier >= 0 && a.tier < data.tiers.length)))
      .slice(0, prompts.length);
    run = r;
  }
  const save = () => store.set(runKey(day), run);
  const relaxed = () => store.get("dor:relaxed", false) === true;

  // ---------- title ----------
  function buildStatic() {
    const T = mode.text;
    document.title = CFG.GAME_NAME;
    $("#brand").textContent = CFG.GAME_NAME;
    $("#title-logo").src = mode.icon;
    const tg = $("#tagline");
    tg.textContent = "";
    tg.append(T.tagline[0], document.createElement("br"), T.tagline[1]);
    $("#poster-top").textContent = T.posterTop;
    $("#poster-tag").textContent = T.posterTag;
    $("#name-eyebrow").textContent = T.nameEyebrow;
    $("#name-input").placeholder = T.namePlaceholder;
    $("#btn-name-post").textContent = T.namePost;
    $("#name-hint").textContent = T.nameHint; $("#name-hint").classList.remove("name-bad");
    $("#log-title").textContent = T.logTitle;
    $("#next-label").textContent = T.nextVoyage;
    $("#dlg-credits").innerHTML = mode.creditsHtml; // our own constant text, never player input
    $("#how-reward").innerHTML = T.how3; // likewise our own constant text
    $("#how-crowd").hidden = !DOR.board.enabled();
    DOR.audio.setStyle(mode.audioStyle);
    $("#dlg-credits .chap").textContent = data.chapter.toLocaleString("en-US");
    $(".poster-foot").textContent = CFG.GAME_NAME.toUpperCase();
    // the lion figurehead's sun-shaped mane: a 12-spike star
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const ang = (i * Math.PI) / 12, rad = i % 2 ? 19 : 28;
      pts.push((Math.cos(ang) * rad).toFixed(1) + "," + (Math.sin(ang) * rad).toFixed(1));
    }
    $("#mane").setAttribute("points", pts.join(" "));
    const legend = $("#legend");
    legend.innerHTML = "";
    for (let t = data.tiers.length - 1; t >= 0; t--) {
      const li = document.createElement("li");
      li.dataset.tier = t;
      const dot = document.createElement("span"); dot.className = "dot";
      const nm = document.createElement("span"); nm.textContent = data.tiers[t].name;
      const pt = document.createElement("span"); pt.className = "pts"; pt.textContent = data.tiers[t].points + " pts";
      li.append(dot, nm, pt);
      legend.append(li);
    }
  }

  // this is where it gets weird
  function renderTitle() {
    const T = mode.text;
    $("#title-day").textContent = T.voyage + " #" + voyageNo(day);
    $("#chk-relaxed").checked = relaxed();
    const s = G.activeStreak(store.get(K("streak"), null), DOR.dayIndex());
    const el = $("#title-streak");
    el.hidden = s < 1;
    el.textContent = T.streakIcon + " " + s + "-day streak";
    const play = $("#btn-play");
    if (G.isDone(run)) play.textContent = T.seeToday;
    else if (run.answers.length) play.textContent = "Continue — prompt " + (run.answers.length + 1);
    else play.textContent = T.play;
    $("#btn-board").hidden = !DOR.board.enabled();
    DOR.scene.setMode("title");
    DOR.audio.ambience(0.26);
    show("title");
  }

  // ---------- play ----------
  function renderHud() {
    const pips = $("#pips");
    pips.innerHTML = "";
    for (let i = 0; i < prompts.length; i++) {
      const p = document.createElement("span");
      p.className = "pip";
      if (i < run.answers.length) {
        p.classList.add("done");
        const t = run.answers[i].tier;
        if (t != null) p.dataset.tier = t;
      } else if (i === run.answers.length) p.classList.add("now");
      pips.append(p);
    }
    $("#hud-bounty").textContent = money(G.totalPoints(run));
  }

  // small but it matters
  function clearTimers() { clearInterval(tickId); tickId = null; }

  // this bit is mostly vibes
  function showPrompt() {
    busy = false;
    const i = G.nextIndex(run);
    const p = prompts[i];
    store.set(K("active"), day);
    $("#play-count").textContent = "Prompt " + (i + 1) + " of " + prompts.length;
    $("#prompt-text").textContent = p.text;
    $("#play-ask").hidden = false;
    $("#play-reveal").hidden = true;
    $("#hint").textContent = "";
    $("#btn-flag-try").hidden = true;
    rejected = "";
    const input = $("#answer");
    input.value = "";
    renderHud();
    DOR.scene.sync(G.pileSpec(run));
    DOR.scene.setMode("hold");
    DOR.audio.ambience(0.12);
    show("play");
    // a reload must not reset the clock: the start time is stored with the run
    if (!run.t0 || run.ti !== i) {
      run.t0 = Date.now(); run.ti = i; run.timed = !relaxed();
      save();
    }
    startTimer();
    input.focus({ preventScroll: true });
  }

  // small but it matters
  function startTimer() {
    clearTimers();
    const timer = $("#timer"), secs = $("#secs");
    timer.classList.remove("run", "off");
    if (!run.timed) {
      timer.classList.add("off");
      secs.textContent = "Take your time";
      return;
    }
    const dur = CFG.TIMER_SECONDS;
    const elapsed = Math.max(0, (Date.now() - run.t0) / 1000);
    if (elapsed >= dur) { submitText($("#answer").value, true, "timeout"); return; }
    timer.style.setProperty("--dur", dur + "s");
    timer.style.setProperty("--delay", -elapsed + "s");
    void timer.offsetWidth;
    timer.classList.add("run");
    deadline = run.t0 + dur * 1000;
    tick();
    tickId = setInterval(tick, 250);
  }

  // kinda proud of this one
  function tick() {
    if (busy) return;
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    $("#secs").textContent = left + "s";
    if (Date.now() >= deadline) submitText($("#answer").value, true, "timeout");
  }

  // `auto` = the clock ran out: ambiguous or empty text is recorded as a miss.
  function submitText(typed, auto, why) {
    if (busy) return;
    const p = prompts[G.nextIndex(run)];
    const ev = G.evaluate(p, typed);
    const hint = $("#hint");
    if (!auto) {
      if (!String(typed).trim()) {
        hint.textContent = "Type an answer first, or skip this one.";
        return;
      }
      if (ev.kind === "ambiguous") {
        DOR.audio.nope();
        hint.textContent = "That fits " + ev.count + " different answers. Be more specific!";
        const f = $(".field"); f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake");
        return;
      }
      if (ev.kind === "miss") {
        // a wrong answer is never recorded: tell them and let them try again only the clock (or skipping) scores 0
        DOR.audio.nope();
        hint.textContent = "That didn't land. Try another answer!";
        rejected = String(typed).trim();
        $("#btn-flag-try").hidden = false;
        const f = $(".field"); f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake");
        return;
      }
    }
    endReason = auto ? why || "timeout" : "";
    busy = true;
    DOR.audio.lock(); // the snap of locking in, the instant you commit
    clearTimers();
    const settle = (crowd) => { // (a reload during the short wait is safe: nothing was recorded yet)
      const entry = G.record(run, typed, ev, data.tiers, crowd, ev.kind === "match" && fameMap ? fameMap.get(ev.answer.n) : null);
      save();
      showReveal(entry);
    };
    if (ev.kind === "match" && DOR.board.enabled()) {
      // ask the crowd first: the more players gave this answer before you, the less it pays
      $("#hint").textContent = "Checking with the crowd\u2026";
      DOR.board.crowdPick(mode.id, day, p.id, ev.answer.n).then(settle);
    } else settle(null);
  }

  // bit of a mess but ok
  function countUp(el, to, ms, fmt) {
    if (reduceMotion || to === 0) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    (function step(now) {
      const k = Math.min(1, (now - t0) / ms);
      el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }

  // Counts a points total from `from` to `to`, shown as berries, over `ms`.
  function countTo(el, from, to, ms, fmt) {
    if (reduceMotion || ms <= 0 || from === to) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    el.textContent = fmt(from);
    (function step(now) {
      const k = Math.min(1, (now - t0) / ms);
      el.textContent = fmt(Math.round(from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }

  // what the crowd did to this reward, in words (empty when the leaderboard was not involved)
  function crowdLine(entry) {
    if (!entry.crowd) return "";
    const { same, total } = entry.crowd, cut = DOR.crowd.cutPercent(entry.base, entry.points);
    if (total === 0) return "You're the first to answer this today. Full reward!";
    const pct = Math.round((100 * same) / total);
    const who = total === 1 ? "1 other player" : total.toLocaleString("en-US") + " other players";
    if (same === 0) return "Nobody else said this (of " + who + "). Full reward!";
    return pct + "% of " + who + " said this too" + (cut > 0 ? " · \u2212" + cut + "% for the crowd" : "");
  }

  function showReveal(entry) {
    const hit = entry.tier != null;
    const box = $("#play-reveal"), seal = $("#seal");
    $("#play-ask").hidden = true;
    $("#timer").classList.add("off");
    box.hidden = false;
    box.dataset.tier = hit ? entry.tier : "";
    seal.dataset.tier = hit ? entry.tier : "";
    seal.classList.toggle("miss", !hit);
    for (const el of box.children) { el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; }
    $("#tier-name").textContent = hit ? tierName(entry.tier) : "Lost at sea";
    $("#reveal-name").textContent = hit ? entry.name : entry.typed ? "“" + entry.typed + "”" : "No answer";
    let sub;
    if (!hit) sub = endReason === "skip" ? "You skipped this one." : "The clock ran out.";
    else if (entry.c === 0) sub = mode.counts.deepCut;
    else sub = "In " + entry.c + " of " + data.chapter.toLocaleString("en-US") + " " + mode.counts.unit;
    if (hit && entry.story != null && Math.abs(entry.base - entry.story) >= 5) {
      sub += entry.base > entry.story ? " · players rarely pick this one (+" + (entry.base - entry.story) + ")" : " · a popular pick (−" + (entry.story - entry.base) + ")";
    }
    $("#reveal-sub").textContent = sub;
    $("#reveal-crowd").textContent = hit ? crowdLine(entry) : "";
    const flag = $("#btn-flag");
    flag.hidden = hit || !entry.typed.trim();
    flag.dataset.idx = run.answers.length - 1;
    countUp($("#seal-pts"), entry.points, 650, String);
    countUp($("#reveal-gain"), entry.points, 650, (v) => "+" + money(v));
    renderHud();
    const total = G.totalPoints(run);
    const idx = run.answers.length - 1, spec = G.pileSpec(run);
    let pourSecs = 0;
    if (hit) {
      // this answer's berries pour onto its own spot on the floor of the hold; strong ones add a devil fruit
      const sr = seal.getBoundingClientRect();
      DOR.scene.pour(idx, entry.tier, spec[idx].fruit, { x: sr.left + sr.width / 2, y: sr.top + sr.height / 2 }, spec[idx].pts);
      const times = DOR.audio.coinTimes(entry.tier);
      pourSecs = DOR.scene.FLIGHT + times[times.length - 1];
    }
    DOR.scene.note(spec);
    DOR.audio.play(hit ? entry.tier : null, hit ? DOR.scene.FLIGHT : 0);
    countTo($("#hud-bounty"), total - entry.points, total, pourSecs * 1000, money);
    const last = run.answers.length >= prompts.length;
    const next = $("#btn-next");
    next.textContent = last ? mode.text.seeMy : "Next prompt";
    next.focus({ preventScroll: true });
  }

  // you get the idea
  function next() {
    if (G.isDone(run)) showName(); else showPrompt();
  }

  // ---------- name + wanted poster ----------
  // after the last prompt the pirate gets a name, which goes on a procedurally drawn wanted poster
  function showName() {
    DOR.scene.sync(G.pileSpec(run));
    DOR.scene.setMode("hold");
    DOR.audio.ambience(0.12);
    const input = $("#name-input");
    input.value = run.name || store.get("dor:name", "") || "";
    $("#name-total").textContent = money(G.totalPoints(run));
    show("name");
    input.focus({ preventScroll: true });
    input.select();
  }

  // locks the day in: saves the name, updates the streak, the best bounty and the hall of rarest catches (once)
  function finishRun(name) {
    run.name = G.cleanName(name);
    store.set("dor:name", run.name);
    store.set(K("streak"), G.nextStreak(store.get(K("streak"), null), day));
    store.set(K("hall"), G.hallAdd(store.get(K("hall"), []), run, prompts, day, 10));
    store.set(K("best"), Math.max(store.get(K("best"), 0) || 0, G.totalPoints(run)));
    store.set(K("active"), null);
    save();
  }

  // honestly could be shorter
  function submitName(name) {
    if (!DOR.names.isClean(name)) { // a name that is not fit for a leaderboard is not accepted
      const h = $("#name-hint"); h.textContent = DOR.names.MESSAGE; h.classList.add("name-bad"); $("#name-input").focus(); return;
    }
    $("#name-hint").classList.remove("name-bad");
    if (!run.name) { finishRun(name); } else { run.name = G.cleanName(name); store.set("dor:name", run.name); save(); } // renaming later
    renderResult();
  }

  const TIER_COLORS = ["#8b8174", "#2f7fd1", "#8b4fc9", "#e0652b", "#e2b020"];

  function stat(label, value, sub) {
    const li = document.createElement("li");
    const l = document.createElement("span"); l.className = "sl"; l.textContent = label;
    const v = document.createElement("span"); v.className = "sv"; v.textContent = value;
    li.append(l, v);
    if (sub) { const s = document.createElement("span"); s.className = "ss"; s.textContent = sub; li.append(s); }
    return li;
  }

  const chaptersText = (c) => (c === 0 ? mode.counts.zero : c === 1 ? "in 1 " + mode.counts.unit1 : "in " + c + " " + mode.counts.unit);

  // ---------- result ----------
  // Under each of your answers: how many other players gave the same one, and what the most common answers were.
  // The server can only say this for today and yesterday; if it cannot (or nobody else played), the lines just stay hidden.
  async function fillCrowd(rows) {
    const note = $("#rows-note"); note.hidden = true;
    const shownDay = day, shownMode = mode;
    const picks = await DOR.board.dayPicks(mode.id, day);
    if (shownDay !== day || shownMode !== mode || document.body.dataset.screen !== "result") return; // the player moved on
    let any = false;
    Array.from(rows.children).forEach((li, i) => {
      const info = prompts[i] && picks[prompts[i].id];
      const cw = li.querySelector(".cw");
      if (!info || !info.total || !cw) return;
      const pct = (n) => Math.max(1, Math.round((n / info.total) * 100)) + "%";
      const you = info.top.find((t) => t.mine);
      const parts = [];
      if (you) parts.push(info.total === 1 ? "you were the first to answer this" : you.n === 1 ? "no one else said this" : pct(you.n) + " said this too");
      if (info.total > 1) parts.push("most said: " + info.top.slice(0, 3).map((t) => t.answer + " " + pct(t.n)).join(", ")); // the server lists the top three first, then yours if it is not among them
      if (!parts.length) return;
      cw.textContent = parts.join(" · "); cw.hidden = false; any = true;
    });
    note.hidden = !any;
  }

  function renderResult() {
    const model = G.posterModel(run, run.name, prompts, data.tiers, day);
    const sum = G.summary(run);

    // the poster
    $("#poster-name").textContent = model.name;
    $("#poster-sub").textContent = model.title;
    $("#poster-bounty").textContent = model.bounty;
    $("#poster-rank").textContent = model.rank;
    const sq = $("#poster-squares");
    sq.innerHTML = "";
    model.squares.forEach((t) => {
      const i = document.createElement("i");
      if (t != null) { i.dataset.tier = t; i.title = tierName(t); } else i.title = "Lost at sea";
      sq.append(i);
    });
    const pr = $("#poster-rarest");
    pr.textContent = model.rarest ? "Rarest catch: " + model.rarest.name + ", " + chaptersText(model.rarest.chapters) : "";
    pr.hidden = !model.rarest;

    // the voyage log
    const stats = $("#stats");
    stats.innerHTML = "";
    stats.append(stat("Catches", sum.hits + " of " + prompts.length, sum.misses ? sum.misses + " lost at sea" : "a clean sweep"));
    if (mode.dive) { const ds = DOR.dive.diveDepths(G.pileSpec(run)), deep = ds.length ? ds[ds.length - 1] : 0; stats.append(stat(mode.dive.stat, DOR.dive.fmt(deep), DOR.dive.zoneAt(deep))); }
    if (sum.rarest) stats.append(stat("Rarest catch", sum.rarest.entry.name, prompts[sum.rarest.index].text + " · " + chaptersText(sum.rarest.entry.c)));
    if (sum.commonest && sum.hits > 1) stats.append(stat("Most obvious", sum.commonest.entry.name, chaptersText(sum.commonest.entry.c)));
    if (sum.avgChapters != null) stats.append(stat("Average answer", "in " + Math.round(sum.avgChapters) + " " + mode.counts.unit, "lower is rarer"));
    const tally = $("#tally");
    tally.innerHTML = "";
    sum.tierCounts.forEach((n, t) => {
      if (!n) return;
      const chip = document.createElement("span");
      chip.dataset.tier = t; chip.textContent = n + " × " + tierName(t);
      tally.append(chip);
    });
    const best = store.get(K("best"), 0) || 0;
    $("#best-line").textContent = best ? mode.text.best + " " + money(best) : "";

    // every catch, one by one
    const rows = $("#rows");
    rows.innerHTML = "";
    run.answers.forEach((a, i) => {
      const li = document.createElement("li");
      if (a.tier != null) li.dataset.tier = a.tier;
      li.style.animationDelay = 0.15 + i * 0.06 + "s";
      const n = document.createElement("span"); n.className = "n"; n.textContent = i + 1;
      const mid = document.createElement("span");
      const q = document.createElement("span"); q.className = "q"; q.textContent = prompts[i] ? prompts[i].text : "";
      const ans = document.createElement("span"); ans.className = "a";
      ans.textContent = a.name ? a.name + " · " + tierName(a.tier) + (a.crowd && a.base && a.points < a.base ? " · crowd \u2212" + DOR.crowd.cutPercent(a.base, a.points) + "%" : "") : "Lost at sea";
      const cw = document.createElement("span"); cw.className = "cw"; cw.hidden = true; // what other players said; filled in below if the server can tell us
      mid.append(q, ans, cw);
      const p = document.createElement("span"); p.className = "p"; p.textContent = a.points ? "+" + a.points : "0";
      li.append(n, mid, p);
      rows.append(li);
    });
    fillCrowd(rows);

    // the hall of rarest catches (this browser only)
    const hall = store.get(K("hall"), []);
    const hl = $("#hall");
    hl.innerHTML = "";
    hall.slice(0, 5).forEach((h) => {
      const li = document.createElement("li");
      li.dataset.tier = h.tier;
      const a = document.createElement("span"); a.className = "a"; a.textContent = h.name;
      const q = document.createElement("span"); q.className = "q"; q.textContent = h.prompt + " · " + chaptersText(h.c) + " · " + mode.text.voyage.toLowerCase() + " #" + Math.max(1, h.day - CFG.LAUNCH_DAY + 1);
      li.append(a, q);
      hl.append(li);
    });
    $("#hall-box").hidden = hall.length === 0;

    const s = G.activeStreak(store.get(K("streak"), null), DOR.dayIndex());
    const se = $("#result-streak");
    se.hidden = s < 1;
    se.textContent = mode.text.streakIcon + " " + s + "-day streak";
    $("#btn-share").hidden = !navigator.share;
    $("#btn-flags").hidden = store.get(K("flags"), []).length === 0;
    // the leaderboard sits beside the poster: send the day first so your own row is on it, then read it
    $("#result-board").hidden = !DOR.board.enabled();
    if (DOR.board.enabled()) {
      $("#rb-world").textContent = mode.series;
      Promise.resolve(postScore()).then(() => showBoard("today", inlineUi()));
    }
    startCountdown();
    DOR.scene.sync(G.pileSpec(run));
    DOR.scene.setMode("hold");
    DOR.audio.ambience(0.12);
    show("result");
  }

  // ---------- saving the poster as a picture ----------
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img); img.onerror = reject; img.src = src;
    });
  }

  // tiny thing but needed
  async function drawPoster() {
    const m = G.posterModel(run, run.name, prompts, data.tiers, day);
    // give the web fonts a moment, but never hang on a slow connection: system fonts are the fallback
    try {
      await Promise.race([
        Promise.all([document.fonts.load('96px "Pirata One"'), document.fonts.load('32px "Alegreya"')]),
        new Promise((res) => setTimeout(res, 1500)),
      ]);
    } catch (e) { /* fall back to system fonts */ }
    const W = 800, H = 900, c = document.createElement("canvas");
    c.width = W; c.height = H;
    const x = c.getContext("2d");
    const display = '"Pirata One", Georgia, serif', body = '"Alegreya", Georgia, serif';
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#f6ecd0"); g.addColorStop(1, "#e6d4a2");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = "rgba(120,80,30,.07)"; x.lineWidth = 2;
    for (let y = 6; y < H; y += 6) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
    x.strokeStyle = "#3a1d08"; x.lineWidth = 10; x.strokeRect(22, 22, W - 44, H - 44);
    x.strokeStyle = "#8a6a3a"; x.lineWidth = 3; x.setLineDash([10, 8]); x.strokeRect(44, 44, W - 88, H - 88); x.setLineDash([]);
    x.textAlign = "center"; x.fillStyle = "#2a1c10";
    x.font = "150px " + display; x.fillText(mode.text.posterTop, W / 2, 190);
    x.font = "italic 30px " + body; x.fillStyle = "#5b4631"; x.fillText(mode.text.posterTag, W / 2, 236, 700);
    // an ornamental rule where a picture would have gone
    x.strokeStyle = "#3a1d08"; x.lineWidth = 4;
    x.beginPath(); x.moveTo(120, 300); x.lineTo(350, 300); x.moveTo(450, 300); x.lineTo(680, 300); x.stroke();
    x.fillStyle = "#b3322a"; x.font = "44px " + body; x.fillText("\u2605", W / 2, 314);
    x.fillStyle = "#2a1c10"; x.font = "92px " + display; x.fillText(m.name, W / 2, 440, 680);
    x.fillStyle = "#b3322a"; x.font = "104px " + display; x.fillText(m.bounty, W / 2, 560, 700);
    x.fillStyle = "#5b4631"; x.font = "italic 36px " + body; x.fillText(m.rank, W / 2, 616);
    // the seven answers as coloured squares
    const sqw = 62, gap = 14, total = 7 * sqw + 6 * gap;
    m.squares.forEach((t, i) => {
      x.fillStyle = t == null ? "#2a3640" : TIER_COLORS[t];
      const sx = (W - total) / 2 + i * (sqw + gap);
      x.fillRect(sx, 668, sqw, sqw); x.strokeStyle = "#3a1d08"; x.lineWidth = 3; x.strokeRect(sx, 668, sqw, sqw);
    });
    x.fillStyle = "#2a1c10"; x.font = "700 30px " + body;
    if (m.rarest) x.fillText("Rarest catch: " + m.rarest.name + ", " + chaptersText(m.rarest.chapters), W / 2, 790, 690);
    x.fillStyle = "#8a6a3a"; x.font = "20px " + body; x.fillText(m.title.toUpperCase() + "  ·  UNOFFICIAL FAN PROJECT", W / 2, 836);
    return c;
  }

  // idk man it works
  async function savePoster() {
    const btn = $("#btn-save");
    btn.disabled = true;
    try {
      const canvas = await drawPoster();
      const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
      const file = new File([blob], mode.text.file + "-" + G.cleanName(run.name).replace(/[^\w]+/g, "-").toLowerCase() + ".png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
        await navigator.share({ files: [file], text: shareString() });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = file.name;
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        toast("Poster saved!");
      }
    } catch (e) {
      if (!(e && e.name === "AbortError")) toast("Couldn't save the poster");
    }
    btn.disabled = false;
  }

  function startCountdown() {
    clearInterval(countdownId);
    const el = $("#countdown");
    const today = DOR.dayIndex();
    if (day < today) {
      $("#next-label").textContent = mode.text.newVoyage;
      el.textContent = "";
      return;
    }
    $("#next-label").textContent = mode.text.nextVoyage;
    const upd = () => {
      const ms = (today + 1) * 86400000 - Date.now();
      if (ms <= 0) { location.reload(); return; }
      const s = Math.floor(ms / 1000);
      const pad = (n) => String(n).padStart(2, "0");
      el.textContent = pad(Math.floor(s / 3600)) + ":" + pad(Math.floor((s % 3600) / 60)) + ":" + pad(s % 60);
    };
    upd();
    countdownId = setInterval(upd, 1000);
  }

  // players can flag a rejected answer they think is valid; the owner adds confirmed ones to overrides.json
  function pushFlag(p, typed) {
    if (!p || !typed) return;
    // tell the people who run the game too (anonymous), when the board is connected
    DOR.board.report({ mode: mode && mode.id, day: day, kind: "should-count", prompt: p.id + ": " + p.text, typed: typed, message: "" });
    const flags = store.get(K("flags"), []);
    if (!flags.some((f) => f.prompt === p.id && f.typed === typed)) {
      flags.push({ prompt: p.id, typed: typed });
      store.set(K("flags"), flags);
    }
  }

  function flagAnswer() {
    const i = Number($("#btn-flag").dataset.idx);
    const entry = run.answers[i];
    if (!entry) return;
    pushFlag(prompts[i], entry.typed);
    $("#btn-flag").hidden = true;
    toast("Flagged. Copy your flags from the result screen");
  }

  // nothing fancy here
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.append(ta); ta.select();
      try { document.execCommand("copy"); } catch (e2) { /* ignore */ }
      ta.remove();
    }
  }

  // the text people paste into chats: world, result squares, bounty and rank, depth, streak, and the link back to the game
  function shareString() {
    const total = G.totalPoints(run);
    const lines = DOR.shareText(day, run.answers.map((a) => a.tier), total).split("\n");
    lines[0] = lines[0].replace(/ #(\d+)$/, " (" + mode.series + ") #$1"); // "all blue angler (one piece) #3"
    const rank = G.posterModel(run, run.name, prompts, data.tiers, day).rank;
    if (rank) lines[2] += " · " + rank;
    if (mode.dive) { const ds = DOR.dive.diveDepths(G.pileSpec(run)); lines.push(mode.dive.icon + " " + DOR.dive.fmt(ds.length ? ds[ds.length - 1] : 0) + " " + mode.dive.suffix); }
    const streak = G.activeStreak(store.get(K("streak"), null), DOR.dayIndex());
    if (streak >= 2) lines.push(mode.text.streakIcon + " " + streak + "-day streak");
    lines.push("Can you beat me? https://animekrillion.live/#" + mode.id); // a full link, so chats make it clickable; it opens this world
    return lines.join("\n");
  }

  let copiedTimer = 0;
  async function copyResult() {
    await copyText(shareString());
    toast("Copied! Paste it in the chat");
    const b = $("#btn-copy"); b.textContent = "Copied!";
    clearTimeout(copiedTimer); copiedTimer = setTimeout(() => { b.textContent = "Copy result"; }, 2000);
  }

  // pretty sure this is fine
  async function copyFlags() {
    const flags = store.get(K("flags"), []);
    await copyText(flags.map((f) => f.prompt + ": " + f.typed).join("\n"));
    toast("Copied " + flags.length + " flagged answer" + (flags.length === 1 ? "" : "s"));
  }

  // ---------- sound ----------
  function setupSound() {
    const btn = $("#btn-sound");
    const vol = $("#vol");
    const paint = (silent, v) => {
      btn.setAttribute("aria-pressed", String(silent));
      btn.setAttribute("aria-label", silent ? "Unmute sound" : "Mute sound");
      const pct = silent ? 0 : Math.round(v * 100);
      vol.value = String(pct);
      vol.style.setProperty("--fill", pct + "%");
      vol.setAttribute("aria-valuetext", pct + " percent");
    };
    paint(DOR.audio.isMuted(), DOR.audio.getVolume());
    DOR.audio.onMute(paint);
    btn.addEventListener("click", () => { DOR.audio.unlock(); DOR.audio.setMuted(!DOR.audio.isMuted()); });
    vol.addEventListener("input", () => { DOR.audio.unlock(); DOR.audio.setVolume(Number(vol.value) / 100); });
    // let go of the slider and you hear what you just set (a soft knock)
    vol.addEventListener("change", () => DOR.audio.knock());
    // browsers only allow audio after a gesture, so the first tap or key press wakes the ocean up
    const first = () => DOR.audio.unlock();
    document.addEventListener("pointerdown", first, { once: true });
    document.addEventListener("keydown", first, { once: true });
    document.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest(".btn");
      if (b && b.id !== "btn-submit") DOR.audio.knock(); // locking in an answer has its own, snappier sound
    });
  }

  // ---------- problem reports ----------
  let reportCtx = null;
  // the prompt you are on is attached to the report, so we know which question it was about
  function currentPrompt() {
    if (!mode || !prompts || !run || !prompts.length) return null;
    const scr = document.body.dataset.screen;
    if (scr !== "play" && scr !== "name" && scr !== "result") return null;
    return prompts[Math.min(G.nextIndex(run), prompts.length - 1)] || null;
  }
  function syncReportForm() {
    const k = $("#report-kind").value;
    $("#report-ctx").textContent = reportCtx ? "About: " + reportCtx.text + (mode ? " (" + mode.name + ")" : "") : "";
    $("#report-typed-label").textContent = k === "should-count" ? "What did you type?" : k === "wrong-answer" ? "Which answer shouldn't be there?" : "Which answer (if any)?";
  }
  function openReport() {
    reportCtx = currentPrompt();
    $("#report-status").textContent = "";
    $("#report-send").disabled = false;
    $("#report-msg").value = ""; $("#report-typed").value = "";
    syncReportForm();
    const d = $("#dlg-report");
    if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", "");
  }
  async function sendReport(e) {
    e.preventDefault();
    const kind = $("#report-kind").value, typed = $("#report-typed").value, msg = $("#report-msg").value;
    if (!typed.trim() && !msg.trim()) { $("#report-status").textContent = "Write a little something first."; return; }
    $("#report-send").disabled = true; $("#report-status").textContent = "Sending\u2026";
    const ok = await DOR.board.report({ mode: mode ? mode.id : "menu", day: day || DOR.dayIndex(), kind: kind, prompt: reportCtx ? reportCtx.id + ": " + reportCtx.text : "", typed: typed, message: msg });
    if (ok) { $("#report-status").textContent = "Sent. Thank you!"; setTimeout(() => { const d = $("#dlg-report"); if (d.open) d.close(); }, 900); }
    else { $("#report-status").textContent = "Couldn't send that. Check your connection and try again."; $("#report-send").disabled = false; }
  }

  // ---------- leaderboard ----------
  // sends a finished day to the shared board safe to repeat: it remembers what the server already has
  function postScore() {
    if (!mode || !run || !G.isDone(run) || !run.name) return Promise.resolve(false);
    return DOR.board.post(mode.id, day, run.name, G.totalPoints(run));
  }

  // two places show a board: the popup (from the title screen and the menu) and the panel beside the poster on the result screen
  let boardMode = null; // popup only: the world shown (from the menu it is picked with the tabs)
  const boardState = { dlg: { kind: "today", ticket: 0 }, inline: { kind: "today", ticket: 0 } };
  const dlgUi = () => ({ id: "dlg", list: $("#board-list"), msg: $("#board-msg"), retry: $("#board-retry"), foot: $("#board-foot"), tToday: $("#tab-today"), tAll: $("#tab-alltime") });
  const inlineUi = () => ({ id: "inline", list: $("#rb-list"), msg: $("#rb-msg"), retry: $("#rb-retry"), foot: $("#rb-foot"), tToday: $("#rb-today"), tAll: $("#rb-alltime") });
  async function showBoard(kind, ui) {
    ui = ui || dlgUi();
    const st = boardState[ui.id]; st.kind = kind;
    const bm = ui.id === "inline" ? mode : (boardMode || mode); // the world shown: from the menu it is picked with the tabs, in a game it is the one being played
    const fmt = (p) => (bm === mode ? money(p) : moneyFor(bm, p));
    const ticket = ++st.ticket; // a slow answer to an old tab must not overwrite the new one
    const list = ui.list, msg = ui.msg, retry = ui.retry;
    ui.tToday.setAttribute("aria-pressed", String(kind === "today"));
    ui.tAll.setAttribute("aria-pressed", String(kind === "alltime"));
    ui.foot.textContent = kind === "today"
      ? "Everyone plays the same prompts. Resets at midnight UTC. Characters from the series play along."
      : "Total " + bm.currency.unit + " over every day played. Characters from the series play along.";
    list.innerHTML = ""; retry.hidden = true; msg.textContent = "Checking the board…";
    let rows;
    try { rows = await DOR.board.load(kind, bm.id); } catch (e) {
      if (ticket !== st.ticket) return;
      msg.textContent = "Couldn't reach the board. Check your connection and try again.";
      retry.hidden = false;
      return;
    }
    if (ticket !== st.ticket) return;
    if (!rows.length) {
      msg.textContent = kind === "today" ? "No one has posted today yet. Finish the day to be first!" : "Nothing posted yet.";
      return;
    }
    msg.textContent = "";
    const mine = mode && bm === mode && run && G.isDone(run) && run.name ? { name: run.name, points: G.totalPoints(run) } : null;
    const serverMarks = rows.some((r) => r.mine !== undefined);
    rows.forEach((r) => {
      const li = document.createElement("li");
      if (r.rank <= 3) li.dataset.medal = r.rank;
      // the database marks the player's own row by id; only an old database without that falls back to matching the name
      if (serverMarks ? r.mine === true : (mine && r.name === mine.name && (kind === "alltime" || r.points === mine.points))) li.classList.add("me");
      const n = document.createElement("span"); n.className = "rk"; n.textContent = r.rank;
      const mid = document.createElement("span"); mid.className = "who";
      const nm = document.createElement("span"); nm.className = "nm"; nm.textContent = r.name;
      mid.append(nm);
      if (kind === "alltime" && r.days) {
        const d = document.createElement("span"); d.className = "dy"; d.textContent = r.days + (r.days === 1 ? " day" : " days");
        mid.append(d);
      }
      const v = document.createElement("span"); v.className = "pt"; v.textContent = fmt(r.points);
      li.append(n, mid, v);
      list.append(li);
    });
  }

  function openBoard() {
    if (!mode) return;
    boardMode = null;
    $("#board-worlds").hidden = true;
    $("#board-world").textContent = CFG.GAME_NAME;
    const d = $("#dlg-board");
    if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", "");
    postScore(); // in case the last attempt failed, so you appear on the board you are looking at
    showBoard("today");
  }

  // the same board, opened from the menu: a row of small world tabs picks which world's board to read
  function openMenuBoard() {
    const tabs = $("#board-worlds");
    tabs.hidden = false; tabs.innerHTML = "";
    const pick = (m) => {
      boardMode = m;
      $("#board-world").textContent = m.series;
      tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m.id)));
      showBoard(boardState.dlg.kind);
    };
    DOR.MODES.forEach((m) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "wtab"; b.dataset.mode = m.id; b.title = m.series; b.setAttribute("aria-label", m.series);
      const img = document.createElement("img"); img.src = m.icon; img.alt = ""; img.width = 28; img.height = 28;
      b.append(img); b.addEventListener("click", () => pick(m)); tabs.append(b);
    });
    const d = $("#dlg-board");
    if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", "");
    boardState.dlg.kind = "today";
    pick(DOR.MODES[0]);
  }

  // something did not load right after an update a browser can hold a mix of old and new files for a few minutes,
  // so reload once on its own before showing the error screen
  function failed(e) {
    console.error(e);
    let again = true;
    try { again = sessionStorage.getItem("dor:retried") !== "1"; sessionStorage.setItem("dor:retried", "1"); } catch (err) { again = false; }
    if (again) { location.reload(); return; }
    show("error");
  }

  // ---------- worlds and the menu ----------
  const BANNERS = { onepiece: "one-piece-trivia", naruto: "naruto-trivia", bleach: "bleach-trivia", hxh: "hunter-x-hunter-trivia", deathnote: "death-note-trivia", dragonball: "dragon-ball-trivia", jjk: "jujutsu-kaisen-trivia" };
  const moneyFor = (m, points) => m.currency.symbol + " " + Math.round(DOR.bounty(points)).toLocaleString("en-US");

  function afterDone() { if (run.name) renderResult(); else showName(); }

  // what a world's menu card says about today, read straight from saved data (no need to load the world)
  function modeStatus(m) {
    const today = DOR.dayIndex();
    const r = store.get(DOR.modeKey(m, "run:" + today), null);
    const n = r && Array.isArray(r.answers) ? r.answers.length : 0;
    const streak = G.activeStreak(store.get(DOR.modeKey(m, "streak"), null), today);
    let line = "New questions today";
    if (n >= CFG.PROMPTS_PER_DAY) line = "Done today \u00b7 " + moneyFor(m, r.answers.reduce((t, a) => t + (a.points || 0), 0));
    else if (n > 0) line = "In progress \u00b7 " + n + " of " + CFG.PROMPTS_PER_DAY;
    return { line: line, streak: streak, done: n >= CFG.PROMPTS_PER_DAY };
  }

  // the front page: pick a game, with the bulletin board under it
  function showHome() {
    clearTimers(); clearInterval(countdownId); busy = false;
    mode = null;
    document.body.dataset.mode = "menu"; // shares the night sky with the world menu
    document.title = "animekrillion | Daily anime trivia: One Piece, Naruto, Bleach, Hunter x Hunter";
    $("#menu-bg").innerHTML = "";
    showGames();
    DOR.scene.setTheme(DOR.MODES[DOR.dayIndex() % DOR.MODES.length].theme); // a different world's pixel scene each day
    DOR.scene.setMode("title");
    DOR.audio.ambience(0.26);
    show("home");
  }
  // the games as the same strips the world menu uses, the live pixel scene stays behind them
  function showGames() {
    const strips = DOR.strips($("#games"), null);
    const go = (id, then) => () => { try { localStorage.setItem("dor:lastGame", id); } catch (e) { /* private mode */ } then(); };
    const k = strips.add({
      id: "krillion", icon: "logo.svg", name: "Anime Krillion", vname: "Krillion", series: DOR.MODES.length + " worlds",
      blurb: "Seven questions a day. The rarer your answer, the bigger your reward.", status: "New questions daily",
      banner: "banners/one-piece-trivia", pick: go("krillion", () => navigate("krillion")),
    });
    const w = strips.add({
      id: "wordle", icon: "logo-wordle.svg", name: "Anime Wordle", vname: "Wordle", series: "4 worlds",
      blurb: "Find the mystery character, guess as much as you like. One Piece, Naruto, Bleach and Dragon Ball.", status: "New characters daily",
      banner: "banners/naruto-trivia", pick: go("wordle", () => { location.href = "wordle/"; }),
    });
    strips.add({
      id: "party", icon: "logo-ninjatag.svg", name: "Ninja Tag", vname: "Party", series: "Multiplayer",
      blurb: "Play with friends. Name an answer nobody has said before the shuriken goes off.", status: "All anime and manga",
      banner: "banners/ninja-tag", pick: go("party", () => { location.href = "party/"; }),
    });
    const tiles = document.createElement("span"); tiles.className = "mc-tiles"; tiles.setAttribute("aria-hidden", "true");
    ["g", "r", "y", "g", "q"].forEach((c) => { const t = document.createElement("i"); t.className = c; if (c === "q") t.textContent = "?"; tiles.append(t); });
    w.append(tiles);
    // the best players of each game, on its strip
    if (DOR.board.enabled() && DOR.strips.wide.matches) {
      DOR.board.topPlayers().then((rows) => k.setTop("Top players", rows.map((r) => Object.assign({ value: r.points.toLocaleString("en-US") + " pts" }, r))));
      DOR.board.wordleTop().then((rows) => w.setTop("Top players", rows.map((r) => Object.assign({ value: r.solved + " solved \u00b7 " + r.guesses + " avg" }, r))));
    }
    let last = null;
    try { last = localStorage.getItem("dor:lastGame"); } catch (e) { /* private mode */ }
    strips.start(last || "krillion");
  }
  function giveFeedback() {
    openReport();
    reportCtx = { id: "scoring", text: "The new scoring" };
    $("#report-kind").value = "other"; syncReportForm();
  }

  function showMenu() {
    clearTimers(); clearInterval(countdownId); busy = false;
    mode = null;
    document.body.dataset.mode = "menu";
    document.title = "animekrillion | Daily anime trivia: One Piece, Naruto, Bleach, Hunter x Hunter";
    // the page background fades to the world whose strip is open (wide screens)
    const strips = DOR.strips($("#modes"), $("#menu-bg"));
    DOR.MODES.forEach((m) => {
      const st = modeStatus(m);
      const b = strips.add({
        id: m.id, icon: m.icon, name: m.name, vname: m.series, series: m.series, blurb: m.blurb, done: st.done,
        status: st.line + (st.streak > 0 ? " \u00b7 " + m.text.streakIcon + " " + st.streak + "-day streak" : ""),
        banner: "banners/" + (BANNERS[m.id] || "one-piece-trivia"),
        pick: () => { try { localStorage.setItem("dor:lastWorld", m.id); } catch (e) { /* private mode */ } navigate(m.id); },
      });
      // today's top five, read at most once a minute per world
      let topAt = 0;
      b.onOpen = () => {
        if (!DOR.board.enabled() || !DOR.strips.wide.matches || Date.now() - topAt < 60000) return;
        topAt = Date.now();
        DOR.board.load("today", m.id).then((rows) => b.setTop("Top 5 today", (rows || []).map((r) => ({ rank: r.rank, name: r.name, mine: r.mine, value: moneyFor(m, r.points) })))).catch(() => { topAt = 0; });
      };
    });
    let last = null;
    try { last = localStorage.getItem("dor:lastWorld"); } catch (e) { /* private mode */ }
    DOR.scene.setMode("sea");
    DOR.audio.ambience(0.26);
    show("menu");
    strips.start(last);
    showTopPlayer();
  }

  // a small pill under the menu title naming the player with the most points over every world; hidden if there is none
  async function showTopPlayer() {
    const box = $("#top-player"); if (!box) return;
    const t = await DOR.board.top();
    if (!t || document.body.dataset.screen !== "menu") return;
    box.textContent = "";
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg"); icon.setAttribute("viewBox", "0 0 24 24"); icon.setAttribute("aria-hidden", "true"); icon.classList.add("tp-crown");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path"); path.setAttribute("d", "M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"); icon.append(path);
    const label = document.createElement("span"); label.className = "tp-label"; label.textContent = "Top player";
    const name = document.createElement("b"); name.className = "tp-name"; name.textContent = t.name;
    const pts = document.createElement("span"); pts.className = "tp-pts"; pts.textContent = t.points.toLocaleString("en-US") + " pts";
    box.title = t.worlds + (t.worlds === 1 ? " world" : " worlds") + ", " + t.days + (t.days === 1 ? " day" : " days") + " played";
    box.append(icon, label, name, pts); box.hidden = false;
  }

  async function enterMode(id) {
    const m = DOR.modeById(id);
    if (!m) { showMenu(); return; }
    let d;
    try { d = await DOR.loadMode(m); } catch (e) { failed(e); return; }
    if (!validData(d)) { failed(new Error("bad data for " + id)); return; }
    clearTimers(); clearInterval(countdownId); busy = false;
    mode = m; data = d;
    DOR.applyMode(m);
    document.body.dataset.mode = m.id;
    DOR.scene.setTheme(m.theme);
    buildStatic();
    load();
    // resume: a finished day goes straight to the poster; a half-played one waits on the title screen
    if (G.isDone(run)) afterDone(); else renderTitle();
    loadFame(m);
  }

  // ---------- blended scoring ----------
  function loadFame(m) {
    fameMap = null;
    if (day < CFG.FAME_FROM || !DOR.board.enabled()) return;
    DOR.board.pickStats(m.id).then((stats) => {
      if (!stats || mode !== m) return;
      fameMap = DOR.fame.build(stats, data.prompts);
      $("#how-reward").append(" Points also learn from what players actually pick, so a big name nobody thinks of can pay well.");
      scoreNote();
    });
  }
  const closeScoreNote = () => { const n = $("#score-note"); if (n) n.remove(); };
  // a small corner card, shown until it is answered once, never over a question
  function scoreNote() {
    if (store.get("dor:scoreNote", false) || $("#score-note") || document.body.dataset.screen === "play") return;
    const el = (tag, text) => { const e = document.createElement(tag); if (text) e.textContent = text; return e; };
    const box = el("aside"); box.id = "score-note"; box.setAttribute("aria-label", "New scoring");
    const done = () => { store.set("dor:scoreNote", true); closeScoreNote(); };
    const ok = el("button", "Got it"); ok.type = "button"; ok.className = "linkish";
    ok.addEventListener("click", done);
    const fb = el("button", "Tell me what you think"); fb.type = "button"; fb.className = "linkish";
    fb.addEventListener("click", () => { done(); giveFeedback(); });
    const row = el("div"); row.append(fb, ok);
    box.append(el("strong", "Scoring has changed"), el("p", "Points start from how often an answer shows up in the story, then shift with what players actually pick. Rarely picked means worth more."), row);
    document.body.appendChild(box);
  }

  // the address decides where we are: "#hxh" is a link straight into that world, "#krillion" the world menu, no hash the front page
  function route() {
    const id = location.hash.slice(1);
    if (DOR.modeById(id)) enterMode(id); else if (id === "krillion") showMenu(); else showHome();
  }
  function navigate(id) {
    history.pushState(null, "", id ? "#" + id : location.pathname + location.search);
    route();
  }

  // ---------- startup ----------
  function boot() {
    DOR.audio.init();
    DOR.scene.init($("#scene"), $("#fx"));
    setupSound();

    $("#btn-play").addEventListener("click", () => {
      // a tab left open past midnight (utc) still holds yesterday's prompts: refresh into the new day,
      // unless a voyage is half-played, which always finishes on the day it started
      const halfPlayed = run.answers.length > 0 && !G.isDone(run);
      if (DOR.dayIndex() > day && !halfPlayed) { location.reload(); return; }
      if (G.isDone(run)) afterDone(); else showPrompt();
    });
    $("#btn-menu").addEventListener("click", () => navigate("krillion"));
    $("#btn-menu2").addEventListener("click", () => navigate("krillion"));
    $("#btn-home").addEventListener("click", () => navigate(""));
    $("#btn-feedback").hidden = !DOR.board.enabled(); // feedback travels over the same connection as reports
    $("#btn-feedback").addEventListener("click", giveFeedback);
    window.addEventListener("popstate", route);
    $("#name-form").addEventListener("submit", (e) => { e.preventDefault(); submitName($("#name-input").value); });
    $("#btn-save").addEventListener("click", savePoster);
    $("#btn-rename").addEventListener("click", showName);
    const openHow = () => {
      const d = $("#dlg-how");
      if (d.showModal) d.showModal(); else d.setAttribute("open", "");
    };
    $("#btn-how").addEventListener("click", openHow);
    $("#btn-board").addEventListener("click", openBoard);
    $("#btn-trophy").addEventListener("click", openMenuBoard);
    $("#top-player").addEventListener("click", openMenuBoard);
    $("#tab-today").addEventListener("click", () => showBoard("today"));
    $("#tab-alltime").addEventListener("click", () => showBoard("alltime"));
    $("#board-retry").addEventListener("click", () => showBoard(boardState.dlg.kind));
    $("#rb-today").addEventListener("click", () => showBoard("today", inlineUi()));
    $("#rb-alltime").addEventListener("click", () => showBoard("alltime", inlineUi()));
    $("#rb-retry").addEventListener("click", () => showBoard(boardState.inline.kind, inlineUi()));
    $("#btn-credits").addEventListener("click", openHow);
    $("#report-wrap").hidden = !DOR.board.enabled(); // reports travel over the same connection as the leaderboard
    $("#btn-report").addEventListener("click", openReport);
    $("#report-cancel").addEventListener("click", () => $("#dlg-report").close());
    $("#report-kind").addEventListener("change", syncReportForm);
    $("#report-form").addEventListener("submit", sendReport);
    $("#chk-relaxed").addEventListener("change", (e) => store.set("dor:relaxed", e.target.checked));
    $("#answer-form").addEventListener("submit", (e) => { e.preventDefault(); submitText($("#answer").value, false); });
    $("#answer").addEventListener("input", () => { $("#hint").textContent = ""; $("#btn-flag-try").hidden = true; });
    $("#btn-flag-try").addEventListener("click", () => {
      pushFlag(prompts[G.nextIndex(run)], rejected);
      $("#btn-flag-try").hidden = true;
      toast("Flagged. Copy your flags from the result screen");
    });
    $("#btn-skip").addEventListener("click", () => submitText("", true, "skip"));
    $("#btn-next").addEventListener("click", next);
    $("#btn-copy").addEventListener("click", copyResult);
    $("#btn-flag").addEventListener("click", flagAnswer);
    $("#btn-flags").addEventListener("click", copyFlags);
    $("#btn-share").addEventListener("click", () => {
      navigator.share({ text: shareString() }).catch(() => {});
    });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && tickId) tick(); });

    route();
  }

  try { boot(); } catch (e) {
    failed(e);
  }
})();
