/* the character guessing test: pick the day's secret, compare each guess clue by clue, over the same pixel scenes as the games */
(function () {
  "use strict";
  const DOR = window.DOR;
  const HINT_AFTER = 8; // wrong guesses before the hint opens up
  const TRIM_DAY = 20791; // 4 dec 2026, when the daily answers dropped the really deep cuts
  const SHARE_ROWS = 8; // a long hunt only copies its last few rows, so the message stays pasteable
  const WORLDS = {
    onepiece: { title: "Wanted", tagline: "Find today's pirate (or marine, or anyone). Guess as much as you like.", card: "Wanted", wiki: ["One Piece Wiki", "https://onepiece.fandom.com"] },
    naruto: { title: "Bingo Book", tagline: "Find today's shinobi. Guess as much as you like.", card: "Bingo Book", wiki: ["Narutopedia", "https://naruto.fandom.com"] },
    bleach: { title: "Soul Search", tagline: "Find today's soul. Guess as much as you like.", card: "Soul Register", wiki: ["Bleach Wiki", "https://bleach.fandom.com"] },
    dragonball: { title: "Dragon Radar", tagline: "Find today's fighter. Guess as much as you like.", card: "Radar Scan", wiki: ["Dragon Ball Wiki", "https://dragonball.fandom.com"] },
  };
  const worldId = location.hash.slice(1);
  const world = WORLDS[worldId], mode = world && DOR.modeById(worldId);
  window.addEventListener("hashchange", () => location.reload()); // each world is its own data and scenery

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };

  // ---------- sound, same corner controls and background noise as the other game ----------
  let bed = 0.26; // the background sits a bit lower while you are mid hunt
  DOR.audio.init(); // the mute and volume choice is shared with the main game
  if (mode) DOR.audio.setStyle(mode.audioStyle);
  function wake() { DOR.audio.unlock(); DOR.audio.ambience(bed); } // browsers only allow sound after a click or key press
  (function () {
    const btn = $("btn-sound"), vol = $("vol");
    const paint = (silent, v) => {
      btn.setAttribute("aria-pressed", String(silent));
      btn.setAttribute("aria-label", silent ? "Unmute sound" : "Mute sound");
      const pct = silent ? 0 : Math.round(v * 100);
      vol.value = String(pct); vol.style.setProperty("--fill", pct + "%"); vol.setAttribute("aria-valuetext", pct + " percent");
    };
    paint(DOR.audio.isMuted(), DOR.audio.getVolume()); DOR.audio.onMute(paint);
    btn.addEventListener("click", () => { wake(); DOR.audio.setMuted(!DOR.audio.isMuted()); });
    vol.addEventListener("input", () => { wake(); DOR.audio.setVolume(Number(vol.value) / 100); });
    vol.addEventListener("change", () => DOR.audio.knock());
    document.addEventListener("pointerdown", wake, { once: true });
    document.addEventListener("keydown", wake, { once: true });
    // buttons knock like wood, except guess which has its own dings
    document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest(".btn"); if (b && !b.closest("#form")) DOR.audio.knock(); });
  })();

  // ---------- the world menu, shown when the address names no world ----------
  const BANNERS = { onepiece: "one-piece-trivia", naruto: "naruto-trivia", bleach: "bleach-trivia", dragonball: "dragon-ball-trivia" };
  function pickWorld() {
    document.body.dataset.mode = document.body.dataset.screen = "menu";
    $("screen-pick").hidden = false;
    const today = Math.floor(Date.now() / 86400000);
    const strips = DOR.strips($("modes"), $("menu-bg"));
    Object.keys(WORLDS).forEach((id) => {
      const m = DOR.modeById(id), saved = read("wanted:daily:" + id);
      const n = saved && saved.day === today ? saved.guesses.length : 0, done = n > 0 && !!saved.done;
      const b = strips.add({
        id: id, icon: "../" + m.icon, name: WORLDS[id].title, vname: m.series, series: m.series, blurb: WORLDS[id].tagline, done: done,
        status: done ? "Done today" : n ? "In progress \u00b7 " + n + (n === 1 ? " guess" : " guesses") : "New character today",
        banner: "../banners/" + BANNERS[id],
        pick: () => { write("wanted:lastWorld", id); location.hash = id; },
      });
      let topAt = 0;
      b.onOpen = () => {
        if (!DOR.board.enabled() || !DOR.strips.wide.matches || Date.now() - topAt < 60000) return;
        topAt = Date.now();
        DOR.board.wordleBoard(id).then((rows) => b.setTop("Top 5 today", rows.map((r) => ({ rank: r.rank, name: r.name, mine: r.mine, value: r.guesses + (r.guesses === 1 ? " guess" : " guesses") + " \u00b7 " + DOR.board.clock(r.seconds) })))).catch(() => { topAt = 0; });
      };
    });
    DOR.scene.init($("scene"), $("fx"));
    strips.start(read("wanted:lastWorld"));
  }
  if (!world) { pickWorld(); return; }

  // ---------- dressing the page like the world's own game ----------
  $("screen-game").hidden = false;
  DOR.applyMode(mode);
  document.body.dataset.mode = worldId;
  $("logo").src = $("marker").src = "../" + mode.icon;
  $("brand").textContent = world.title;
  $("tagline").textContent = world.tagline;
  const link = el("a", null, world.wiki[0]); link.href = world.wiki[1]; link.rel = "noopener"; link.target = "_blank";
  $("credit").append("Unofficial fan project. Data from the ", link, " (CC-BY-SA).");
  DOR.scene.init($("scene"), $("fx"));
  DOR.scene.setTheme(mode.theme);
  DOR.scene.setMode("title");

  const script = document.createElement("script");
  script.src = "data-" + worldId + ".js";
  script.onload = () => play(window.WORDLE_DATA);
  script.onerror = () => { $("status").textContent = "Couldn't load this world. Refresh to try again."; };
  document.body.appendChild(script);

  // ---------- the game ----------
  function play(data) {
    const ALL = data.characters, COLS = data.cols;
    const byName = new Map(ALL.map((c) => [c.n, c]));
    const index = DOR.buildIndex(ALL);
    const secrets = ALL.filter((c) => c.secret);
    const untrimmed = ALL.filter((c) => c.secret || c.was); // the longer list, only for days before the trim
    const day = Math.floor(Date.now() / 86400000);
    const saveKey = "wanted:daily:" + worldId;

    // a fixed shuffle of the possible secrets, walked one per day, so nobody repeats until all have had a turn
    function secretFor(d) {
      const pool = d < TRIM_DAY ? untrimmed : secrets;
      let a = (0x51ab3 + worldId.length * 977) ^ Math.floor(d / pool.length);
      const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const order = pool.slice();
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      return order[d % pool.length];
    }

    // ---------- comparing (each column says how, see tools/build_wordle.py) ----------
    const berries = (b) => "฿" + (b >= 1e9 ? +(b / 1e9).toFixed(2) + "B" : b >= 1e6 ? +(b / 1e6).toFixed(1) + "M" : b >= 1e3 ? +(b / 1e3).toFixed(1) + "K" : b);
    const show = (col, v) => (col.fmt === "berries" ? berries(v) : col.fmt === "cm" ? v + " cm" : String(v));
    const dirOf = (mine, theirs) => (theirs > mine ? "up" : "down");

    function clue(col, g, t) {
      const mine = g[col.k], theirs = t[col.k];
      switch (col.type) {
        case "same":
        case "kind": {
          if (mine == null || theirs == null) return { v: mine == null ? "?" : mine, s: "u" };
          const near = col.type === "kind" && mine !== "None" && theirs !== "None";
          return { v: mine, s: mine === theirs ? "g" : near ? "y" : "r" };
        }
        case "first":
          if (!mine.length) return { v: "?", s: "u" };
          return { v: mine[0], s: mine[0] === theirs[0] ? "g" : mine.some((x) => theirs.includes(x)) ? "y" : "r" };
        case "set": {
          const blank = col.empty || "?";
          if (!col.empty && (!mine.length || !theirs.length)) return { v: mine.join(" ") || blank, s: "u" };
          return { v: mine.join(" ") || blank, s: mine.join() === theirs.join() ? "g" : mine.some((x) => theirs.includes(x)) ? "y" : "r" };
        }
        case "num": {
          if (mine == null || theirs == null) {
            // having none (like no bounty) counts as lower than any number, so it still gets an arrow
            if (col.empty) return { v: mine == null ? col.empty : show(col, mine), s: mine === theirs ? "g" : "r", d: mine === theirs ? undefined : dirOf(mine == null ? 0 : mine, theirs == null ? 0 : theirs) };
            return { v: mine == null ? "?" : show(col, mine), s: "u" };
          }
          if (mine === theirs) return { v: show(col, mine), s: "g" };
          const near = Math.abs(mine - theirs) <= (col.ratio ? theirs * col.ratio : col.near);
          return { v: show(col, mine), s: near ? "y" : "r", d: dirOf(mine, theirs) };
        }
        default: // story arc: [number, name, saga]
          if (!mine || !theirs) return { v: mine ? mine[1] : "?", s: "u" };
          if (mine[0] === theirs[0]) return { v: mine[1], s: "g" };
          return { v: mine[1], s: mine[2] === theirs[2] ? "y" : "r", d: dirOf(mine[0], theirs[0]) };
      }
    }
    const compare = (g, t) => COLS.map((c) => [c.label, clue(c, g, t)]);

    // ---------- state ----------
    let practice = false, target, guesses;
    let started = 0, ended = 0, startCall = Promise.resolve(), showBoardNow = false, renaming = false, hintOpen = false, gaveUp = false, sureTimer = 0;
    const online = DOR.board.enabled();
    const wide = window.matchMedia("(min-width: 960px)"); // room for the board to sit beside the game
    document.body.classList.toggle("has-side", online);
    const myName = () => { const n = String(DOR.store.get("dor:name", "") || "").trim().slice(0, 18); return n && DOR.names.isClean(n) ? n : ""; };
    const seconds = () => Math.max(0, Math.round(((ended || Date.now()) - started) / 1000));
    const save = () => { if (!practice) write(saveKey, { day: day, guesses: guesses.map((g) => g.n), done: over(), gaveUp: gaveUp, started: started, ended: ended }); };
    function start(isPractice) {
      practice = isPractice; started = ended = 0; showBoardNow = renaming = hintOpen = gaveUp = false;
      unsure();
      if (practice) { target = secrets[Math.floor(Math.random() * secrets.length)]; guesses = []; }
      else {
        target = secretFor(day);
        const saved = read(saveKey);
        const today = saved && saved.day === day;
        guesses = today ? saved.guesses.map((n) => byName.get(n)).filter(Boolean) : [];
        if (today) { started = saved.started || 0; ended = saved.ended || 0; gaveUp = !!saved.gaveUp; }
        if (today && saved.done && !gaveUp && !won()) { ended = 0; save(); } // ran out back when there was a limit: carry on
      }
      $("daily").hidden = !practice;
      $("guesses").textContent = "";
      guesses.forEach((g, i) => draw(g, i, false));
      refresh();
      submit(); // a solve that never reached the board (offline) goes up on the next visit
    }
    const won = () => guesses.some((g) => g.n === target.n);
    const over = () => won() || gaveUp; // guesses are unlimited, finding them or giving up ends it

    // giving up takes two presses, so a slip of the thumb does not end the day
    function unsure() { clearTimeout(sureTimer); sureTimer = 0; $("giveup").textContent = "Give up"; }
    function giveUp() {
      if (over()) return;
      if (!sureTimer) { $("giveup").textContent = "Press again to give up"; sureTimer = setTimeout(unsure, 4000); return; }
      unsure();
      gaveUp = true; if (started) ended = Date.now();
      save(); refresh();
      $("end").scrollIntoView({ block: "center", behavior: "smooth" });
    }

    function guess(c) {
      if (!c || over() || guesses.some((g) => g.n === c.n)) return;
      if (!guesses.length) { started = Date.now(); ended = 0; if (!practice) startCall = DOR.board.wordleStart(worldId, day); }
      guesses.push(c);
      if (over() && started) ended = Date.now();
      save();
      const marks = compare(c, target).map(([, r]) => r.s);
      draw(c, guesses.length - 1, true);
      refresh();
      react(marks, c.n === target.n);
      if (over()) submit();
    }

    // ---------- the leaderboard ----------
    const postable = () => online && !practice && won() && started > 0 && ended > 0;
    let loads = 0;
    async function loadBoard() {
      const ticket = ++loads, rows = $("lb-rows"), hint = $("lb-hint");
      if ($("lb").hidden) return;
      if (!rows.childElementCount) hint.textContent = "Checking the board…";
      let got;
      try { got = await DOR.board.wordleBoard(worldId); } catch (e) { if (ticket === loads) hint.textContent = "Couldn't reach the board. Check your connection and try again."; return; }
      if (ticket !== loads) return;
      rows.textContent = "";
      got.forEach((r) => {
        const li = el("li", r.mine ? "me" : null); if (r.rank <= 3) li.dataset.medal = r.rank;
        li.append(el("span", "rk", r.rank), el("span", "nm", r.name), el("span", "pt", r.guesses + (r.guesses === 1 ? " guess" : " guesses") + " · " + DOR.board.clock(r.seconds)));
        rows.append(li);
      });
      hint.textContent = !practice && gaveUp ? "Only solved characters go on the board." : got.length ? "" : "No one is on today's board yet.";
    }
    async function submit() {
      if (!postable()) return;
      await startCall;
      await DOR.board.wordleFinish(worldId, day, guesses.length, seconds(), myName());
      loadBoard();
    }
    function paintBoard() {
      const always = wide.matches || (over() && !practice); // desktop keeps it open, phones until you ask or finish
      $("lb-toggle").hidden = !online || always;
      $("lb").hidden = !online || !(always || showBoardNow);
      const ask = postable() && (renaming || !myName());
      $("lb-form").hidden = !ask;
      $("lb-rename").hidden = !postable() || ask;
      if (ask && !$("lb-name").value) $("lb-name").value = myName();
      loadBoard();
    }
    setInterval(() => { if (target && started && !over()) status(); }, 1000);
    function status() {
      const n = guesses.length;
      $("status").textContent = (practice ? "Practice · " : "") + (over() ? "All done" : (n ? n + (n === 1 ? " guess" : " guesses") : "Unlimited guesses") + (started ? " · " + DOR.board.clock(seconds()) : ""));
    }

    // ---------- feedback: a wrong guess stings, everything it got right dings as its tile flips over ----------
    const FLIP_START = 0.18, FLIP_GAP = 0.12; // seconds, keep in step with .fresh .tile in wordle.css
    function react(marks, solved) {
      DOR.audio.guess(DOR.audio.guessPlan(marks, solved, FLIP_START + 0.2, FLIP_GAP));
      if (solved) return;
      const hits = marks.filter((m) => m === "g").length;
      const pain = 1 - hits / marks.length; // the less you got right, the harder it hurts
      const page = $("app"), flash = $("ouch");
      page.style.setProperty("--pain", pain.toFixed(2));
      flash.style.setProperty("--pain", pain.toFixed(2));
      [page, flash].forEach((n) => { n.classList.remove("ouch"); void n.offsetWidth; n.classList.add("ouch"); }); // restart the animation
    }
    $("app").addEventListener("animationend", (e) => { if (e.target === $("app")) $("app").classList.remove("ouch"); });

    // ---------- drawing ----------
    // the fonts draw the berry sign tiny and muddy, so we draw our own: a chunky b with two bars like on a wanted poster
    function berryIcon() {
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path");
      svg.setAttribute("class", "berry"); svg.setAttribute("viewBox", "0 0 17 16"); svg.setAttribute("aria-hidden", "true");
      path.setAttribute("d", "M4 1h7q4.5 0 4.5 3.7q0 2.2-1.8 3.1q2.5.8 2.5 3.4q0 3.8-4.7 3.8H4zM7.4 3.6v3h3.2q1.6 0 1.6-1.5t-1.6-1.5zM7.4 9v3.4h3.6q1.7 0 1.7-1.7t-1.7-1.7zM0 4.4h4v2H0zM0 9.4h4v2H0z");
      path.setAttribute("fill-rule", "evenodd");
      svg.append(path);
      return svg;
    }
    function valueOf(r) {
      const value = el("span", "value"), text = String(r.v);
      if (text.charAt(0) === "฿") value.append(berryIcon(), text.slice(1));
      else value.append(text);
      if (r.d) value.append(" ", el("b", "arrow", r.d === "up" ? "▲" : "▼"));
      return value;
    }

    function draw(c, i, animate) {
      const card = el("li", "panel guess" + (animate ? " fresh" : "") + (c.n === target.n ? " hit" : ""));
      card.append(el("p", "eyebrow", world.card + " · guess " + (i + 1)), el("h3", null, c.n));
      const grid = el("ul", "clues");
      compare(c, target).forEach(([label, r], k) => {
        const tile = el("li", "tile " + r.s);
        tile.style.setProperty("--i", k);
        const words = { g: "right", y: "close", r: "wrong", u: "unknown" }[r.s] + (r.d ? (r.d === "up" ? ", the answer is higher or later" : ", the answer is lower or earlier") : "");
        tile.setAttribute("aria-label", label + ": " + r.v + ", " + words);
        tile.append(el("span", "label", label), valueOf(r));
        grid.append(tile);
      });
      card.append(grid);
      $("guesses").prepend(card);
    }

    const closeness = (g) => compare(g, target).reduce((n, [, r]) => n + (r.s === "g" ? 1 : r.s === "y" ? 0.5 : 0), 0) / COLS.length;

    // the hint is the opening of their wiki page with the name blanked out (see tools/hints.py)
    function paintHint() {
      const left = HINT_AFTER - guesses.length;
      $("hint").hidden = over() || !target.h;
      $("hint-btn").hidden = hintOpen;
      $("hint-btn").disabled = left > 0;
      $("hint-btn").textContent = left > 0 ? "Hint in " + left + (left === 1 ? " wrong guess" : " wrong guesses") : "Show a hint";
      $("hint-text").hidden = !hintOpen;
      $("hint-text").textContent = hintOpen ? target.h : "";
    }

    function refresh() {
      const best = won() ? 1 : Math.min(0.92, guesses.reduce((m, g) => Math.max(m, closeness(g)), 0));
      $("marker").style.left = "calc(" + best * 100 + "% - " + best * 40 + "px)";
      status();
      bed = guesses.length && !over() ? 0.12 : 0.26;
      DOR.audio.ambience(bed);
      paintBoard();
      $("form").hidden = over();
      $("giveup").hidden = over() || !guesses.length;
      paintHint();
      $("end").hidden = !over();
      if (!over()) return;
      const count = guesses.length + (guesses.length === 1 ? " guess" : " guesses");
      $("end-title").textContent = won() ? "Found!" : "Got away!";
      $("end-text").textContent = won() ? "You found " + target.n + " in " + count + (ended ? ", " + DOR.board.clock(seconds()) : "") + "." : "It was " + target.n + ". You gave up after " + count + ".";
      $("copy").textContent = "Copy result";
    }

    function shareText() {
      const sq = { g: "🟩", y: "🟨", r: "🟥", u: "⬜" };
      const date = new Date(day * 864e5).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }); // a date reads better than a raw day number
      const head = mode.emoji + " " + world.title + " " + (practice ? "(practice)" : date) + ": " + (won() ? "" : "gave up after ") + guesses.length + (guesses.length === 1 ? " guess" : " guesses") + (ended && won() ? " in " + DOR.board.clock(seconds()) : "");
      const rows = guesses.slice(-SHARE_ROWS).map((g) => compare(g, target).map(([, r]) => sq[r.s]).join(""));
      if (guesses.length > SHARE_ROWS) rows.unshift("+" + (guesses.length - SHARE_ROWS) + " earlier");
      return head + "\n" + rows.join("\n") + "\nanimekrillion.live";
    }

    // ---------- search box ----------
    const input = $("q"), list = $("list");
    let shown = [], active = 0;
    const forms = ALL.map((c) => [c.n].concat(c.a).map(DOR.normalize));

    function suggest(text) {
      const q = DOR.normalize(text);
      if (!q) return [];
      const used = new Set(guesses.map((g) => g.n));
      const found = [];
      ALL.forEach((c, at) => {
        if (used.has(c.n)) return;
        let rank = 9, via = "";
        forms[at].forEach((f, i) => {
          const r = f === q ? 0 : f.startsWith(q) ? 1 : (" " + f).includes(" " + q) ? 2 : 9;
          const score = r + (i ? 0.5 : 0);
          if (r < 9 && score < rank) { rank = score; via = i ? c.a[i - 1] : ""; }
        });
        if (rank < 9) found.push({ c, rank, via });
      });
      found.sort((a, b) => a.rank - b.rank || b.c.c - a.c.c);
      if (!found.length) { const m = DOR.match(index, text); if (m.status === "match" && !used.has(m.answer.n)) found.push({ c: m.answer, via: "" }); } // a typo
      return found.slice(0, 8);
    }

    function paint() {
      list.textContent = "";
      shown.forEach((s, i) => {
        const li = el("li", i === active ? "on" : null, s.c.n);
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", i === active);
        if (s.via) li.append(el("small", null, s.via));
        li.addEventListener("mousedown", (e) => { e.preventDefault(); pick(i); });
        list.append(li);
      });
      if (!shown.length && DOR.normalize(input.value).length > 1) list.append(el("li", "none", "No character by that name (or already guessed)"));
      list.hidden = !list.childElementCount;
    }

    function pick(i) {
      const s = shown[i];
      if (!s) return;
      wake();
      input.value = ""; shown = []; paint(); guess(s.c);
      if (!over()) input.focus({ preventScroll: true });
    }

    input.addEventListener("input", () => { shown = suggest(input.value); active = 0; paint(); });
    input.addEventListener("blur", () => { list.hidden = true; });
    input.addEventListener("focus", paint);
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (shown.length) { active = (active + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length; paint(); } }
      else if (e.key === "Escape") { shown = []; paint(); }
    });
    $("form").addEventListener("submit", (e) => { e.preventDefault(); pick(active); });
    $("lb-toggle").addEventListener("click", () => { showBoardNow = !showBoardNow; paintBoard(); });
    $("lb-rename").addEventListener("click", () => { renaming = true; $("lb-name").value = myName(); paintBoard(); $("lb-name").focus(); });
    $("lb-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("lb-name").value.trim().slice(0, 18);
      if (!name) return;
      if (!DOR.names.isClean(name)) { $("lb-hint").textContent = DOR.names.MESSAGE; return; }
      DOR.store.set("dor:name", name); renaming = false; paintBoard(); submit();
    });
    $("hint-btn").addEventListener("click", () => { hintOpen = true; paintHint(); });
    $("giveup").addEventListener("click", giveUp);
    $("practice").addEventListener("click", () => start(true));
    $("daily").addEventListener("click", () => start(false));
    $("copy").addEventListener("click", () => {
      const done = (ok) => { $("copy").textContent = ok ? "Copied!" : "Could not copy"; };
      if (navigator.clipboard) navigator.clipboard.writeText(shareText()).then(() => done(true), () => done(false)); else done(false);
    });

    wide.addEventListener("change", () => { if (target) paintBoard(); });

    window.WANTED = { compare, secretFor, suggest, saveKey }; // handy for poking at it from the console
    start(false);
  }
})();
