/* UI: screens, timer, reveal, result. Game rules live in game.js. */
(function () {
  const DOR = window.DOR;
  const G = DOR.game;
  const CFG = DOR.CONFIG;
  const $ = (s) => document.querySelector(s);
  const store = DOR.store;
  const data = window.DOR_DATA;
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let day, prompts, run;
  let busy = false;
  let rejected = ""; // the last answer that didn't land (so it can be flagged)
  let endReason = ""; // why a prompt ended with a miss: "timeout" or "skip"
  let tickId = null, deadline = 0, countdownId = null, toastId = null;

  const runKey = (d) => "dor:run:" + d;
  const tierName = (t) => data.tiers[t].name;
  const money = (points) => DOR.formatBerries(DOR.bounty(points));
  const voyageNo = (d) => Math.max(1, d - CFG.LAUNCH_DAY + 1);

  function validData(d) {
    return !!d && Array.isArray(d.tiers) && d.tiers.length === 5 && Array.isArray(d.prompts) &&
      d.prompts.length >= CFG.PROMPTS_PER_DAY &&
      d.prompts.every((p) => p && typeof p.text === "string" && Array.isArray(p.answers));
  }

  function show(name) {
    ["title", "play", "name", "result", "error"].forEach((n) => { $("#screen-" + n).hidden = n !== name; });
    document.body.dataset.screen = name;
    const el = $("#screen-" + name);
    el.style.animation = "none"; void el.offsetWidth; el.style.animation = "";
    window.scrollTo(0, 0);
  }

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastId);
    toastId = setTimeout(() => t.classList.remove("show"), 1800);
  }

  // ---------- state ----------
  function pickDay() {
    const today = DOR.dayIndex();
    const active = store.get("dor:active", null);
    if (typeof active === "number" && active !== today) {
      const r = store.get(runKey(active), null);
      if (r && Array.isArray(r.answers) && !G.isDone(r)) return active; // finish the voyage you started
    }
    return today;
  }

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
    document.title = CFG.GAME_NAME;
    $("#brand").textContent = CFG.GAME_NAME;
    $(".poster-foot").textContent = CFG.GAME_NAME.toUpperCase();
    // the lion figurehead's sun-shaped mane: a 12-spike star
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const ang = (i * Math.PI) / 12, rad = i % 2 ? 19 : 28;
      pts.push((Math.cos(ang) * rad).toFixed(1) + "," + (Math.sin(ang) * rad).toFixed(1));
    }
    $("#mane").setAttribute("points", pts.join(" "));
    $("#dlg-chapter").textContent = data.chapter;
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

  function renderTitle() {
    $("#title-day").textContent = "Voyage #" + voyageNo(day);
    $("#chk-relaxed").checked = relaxed();
    const s = G.activeStreak(store.get("dor:streak", null), DOR.dayIndex());
    const el = $("#title-streak");
    el.hidden = s < 1;
    el.textContent = "⚓ " + s + "-day streak";
    const play = $("#btn-play");
    if (G.isDone(run)) play.textContent = "See today's bounty";
    else if (run.answers.length) play.textContent = "Continue — prompt " + (run.answers.length + 1);
    else play.textContent = "Set sail";
    DOR.scene.setMode("sea");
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

  function clearTimers() { clearInterval(tickId); tickId = null; }

  function showPrompt() {
    busy = false;
    const i = G.nextIndex(run);
    const p = prompts[i];
    store.set("dor:active", day);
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
    // A reload must not reset the clock: the start time is stored with the run.
    if (!run.t0 || run.ti !== i) {
      run.t0 = Date.now(); run.ti = i; run.timed = !relaxed();
      save();
    }
    startTimer();
    input.focus({ preventScroll: true });
  }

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
        // A wrong answer is never recorded: tell them and let them try again. Only the clock (or skipping) scores 0.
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
    const entry = G.record(run, typed, ev, data.tiers);
    save();
    showReveal(entry);
  }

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
    else if (entry.c === 0) sub = "Never in a chapter's cast list. Deep cut!";
    else sub = "In " + entry.c + " of " + data.chapter + " chapters";
    $("#reveal-sub").textContent = sub;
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
      DOR.scene.pour(idx, entry.tier, spec[idx].fruit, { x: sr.left + sr.width / 2, y: sr.top + sr.height / 2 });
      const times = DOR.audio.coinTimes(entry.tier);
      pourSecs = DOR.scene.FLIGHT + times[times.length - 1];
    }
    DOR.scene.note(spec);
    DOR.audio.play(hit ? entry.tier : null, hit ? DOR.scene.FLIGHT : 0);
    countTo($("#hud-bounty"), total - entry.points, total, pourSecs * 1000, money);
    const last = run.answers.length >= prompts.length;
    const next = $("#btn-next");
    next.textContent = last ? "See my bounty" : "Next prompt";
    next.focus({ preventScroll: true });
  }

  function next() {
    if (G.isDone(run)) showName(); else showPrompt();
  }

  // ---------- name + wanted poster ----------
  // After the last prompt the pirate gets a name, which goes on a procedurally drawn wanted poster.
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

  // Locks the day in: saves the name, updates the streak, the best bounty and the hall of rarest catches (once).
  function finishRun(name) {
    run.name = G.cleanName(name);
    store.set("dor:name", run.name);
    store.set("dor:streak", G.nextStreak(store.get("dor:streak", null), day));
    store.set("dor:hall", G.hallAdd(store.get("dor:hall", []), run, prompts, day, 10));
    store.set("dor:best", Math.max(store.get("dor:best", 0) || 0, G.totalPoints(run)));
    store.set("dor:active", null);
    save();
  }

  function submitName(name) {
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

  const chaptersText = (c) => (c === 0 ? "never in a chapter's cast list" : c === 1 ? "in 1 chapter" : "in " + c + " chapters");

  // ---------- result ----------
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
    if (sum.rarest) stats.append(stat("Rarest catch", sum.rarest.entry.name, prompts[sum.rarest.index].text + " · " + chaptersText(sum.rarest.entry.c)));
    if (sum.commonest && sum.hits > 1) stats.append(stat("Most obvious", sum.commonest.entry.name, chaptersText(sum.commonest.entry.c)));
    if (sum.avgChapters != null) stats.append(stat("Average answer", "in " + Math.round(sum.avgChapters) + " chapters", "lower is rarer"));
    const tally = $("#tally");
    tally.innerHTML = "";
    sum.tierCounts.forEach((n, t) => {
      if (!n) return;
      const chip = document.createElement("span");
      chip.dataset.tier = t; chip.textContent = n + " × " + tierName(t);
      tally.append(chip);
    });
    const best = store.get("dor:best", 0) || 0;
    $("#best-line").textContent = best ? "Best bounty so far: " + money(best) : "";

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
      ans.textContent = a.name ? a.name + " · " + tierName(a.tier) : "Lost at sea";
      mid.append(q, ans);
      const p = document.createElement("span"); p.className = "p"; p.textContent = a.points ? "+" + a.points : "0";
      li.append(n, mid, p);
      rows.append(li);
    });

    // the hall of rarest catches (this browser only)
    const hall = store.get("dor:hall", []);
    const hl = $("#hall");
    hl.innerHTML = "";
    hall.slice(0, 5).forEach((h) => {
      const li = document.createElement("li");
      li.dataset.tier = h.tier;
      const a = document.createElement("span"); a.className = "a"; a.textContent = h.name;
      const q = document.createElement("span"); q.className = "q"; q.textContent = h.prompt + " · " + chaptersText(h.c) + " · voyage #" + Math.max(1, h.day - CFG.LAUNCH_DAY + 1);
      li.append(a, q);
      hl.append(li);
    });
    $("#hall-box").hidden = hall.length === 0;

    const s = G.activeStreak(store.get("dor:streak", null), DOR.dayIndex());
    const se = $("#result-streak");
    se.hidden = s < 1;
    se.textContent = "⚓ " + s + "-day streak";
    $("#btn-share").hidden = !navigator.share;
    $("#btn-flags").hidden = store.get("dor:flags", []).length === 0;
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

  async function drawPoster() {
    const m = G.posterModel(run, run.name, prompts, data.tiers, day);
    // Give the web fonts a moment, but never hang on a slow connection: system fonts are the fallback.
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
    x.font = "150px " + display; x.fillText("WANTED", W / 2, 190);
    x.font = "italic 30px " + body; x.fillStyle = "#5b4631"; x.fillText("for catching the rarest things on the Grand Line", W / 2, 236);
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

  async function savePoster() {
    const btn = $("#btn-save");
    btn.disabled = true;
    try {
      const canvas = await drawPoster();
      const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
      const file = new File([blob], "bounty-" + G.cleanName(run.name).replace(/[^\w]+/g, "-").toLowerCase() + ".png", { type: "image/png" });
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
    const nextEl = $(".next-in");
    const today = DOR.dayIndex();
    if (day < today) {
      nextEl.textContent = "A new voyage is ready. Refresh to play it.";
      return;
    }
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

  // Players can flag a rejected answer they think is valid; the owner adds confirmed ones to overrides.json.
  function pushFlag(p, typed) {
    if (!p || !typed) return;
    const flags = store.get("dor:flags", []);
    if (!flags.some((f) => f.prompt === p.id && f.typed === typed)) {
      flags.push({ prompt: p.id, typed: typed });
      store.set("dor:flags", flags);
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

  function shareString() {
    return DOR.shareText(day, run.answers.map((a) => a.tier), G.totalPoints(run));
  }

  async function copyResult() {
    await copyText(shareString());
    toast("Copied! Paste it in the chat");
  }

  async function copyFlags() {
    const flags = store.get("dor:flags", []);
    await copyText(flags.map((f) => f.prompt + ": " + f.typed).join("\n"));
    toast("Copied " + flags.length + " flagged answer" + (flags.length === 1 ? "" : "s"));
  }

  // ---------- sound ----------
  function setupSound() {
    const btn = $("#btn-sound");
    const paint = (muted) => btn.setAttribute("aria-pressed", String(muted));
    paint(DOR.audio.isMuted());
    DOR.audio.onMute(paint);
    btn.addEventListener("click", () => { DOR.audio.unlock(); DOR.audio.setMuted(!DOR.audio.isMuted()); });
    // Browsers only allow audio after a gesture, so the first tap or key press wakes the ocean up.
    const first = () => DOR.audio.unlock();
    document.addEventListener("pointerdown", first, { once: true });
    document.addEventListener("keydown", first, { once: true });
    document.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest(".btn");
      if (b && b.id !== "btn-submit") DOR.audio.knock(); // locking in an answer has its own, snappier sound
    });
  }

  // ---------- init ----------
  function init() {
    if (!validData(data)) { show("error"); return; }
    DOR.audio.init();
    DOR.scene.init($("#scene"), $("#fx"));
    setupSound();
    buildStatic();
    load();

    const afterDone = () => (run.name ? renderResult() : showName());
    $("#btn-play").addEventListener("click", () => {
      // A tab left open past midnight (UTC) still holds yesterday's prompts: refresh into the new day,
      // unless a voyage is half-played, which always finishes on the day it started.
      const halfPlayed = run.answers.length > 0 && !G.isDone(run);
      if (DOR.dayIndex() > day && !halfPlayed) { location.reload(); return; }
      if (G.isDone(run)) afterDone(); else showPrompt();
    });
    $("#name-form").addEventListener("submit", (e) => { e.preventDefault(); submitName($("#name-input").value); });
    $("#btn-save").addEventListener("click", savePoster);
    $("#btn-rename").addEventListener("click", showName);
    const openHow = () => {
      const d = $("#dlg-how");
      if (d.showModal) d.showModal(); else d.setAttribute("open", "");
    };
    $("#btn-how").addEventListener("click", openHow);
    $("#btn-credits").addEventListener("click", openHow);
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

    // Resume: a finished day goes straight to the poster; a half-played one to its next prompt.
    if (G.isDone(run)) afterDone();
    else renderTitle();
  }

  try { init(); } catch (e) {
    console.error(e);
    show("error");
  }
})();
