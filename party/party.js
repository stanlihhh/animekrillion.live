/* Ninja Tag: the screens. The room itself lives in the database (supabase/party.sql); this page asks it what is going on
   about once a second and draws that. Names and answers from other players are only ever put on screen as plain text. */
(function () {
  "use strict";
  const DOR = window.DOR, P = DOR.party;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const remember = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  // the seat is kept per tab, so a refresh gets it back and two tabs can be two players
  const SEAT = "party:seat";
  const seat = (v) => {
    try {
      if (v === undefined) return JSON.parse(sessionStorage.getItem(SEAT));
      if (v === null) sessionStorage.removeItem(SEAT); else sessionStorage.setItem(SEAT, JSON.stringify(v));
    } catch (e) { return null; }
  };

  let room = null;        // { code, key } while sitting in one
  let state = null;       // the last view the database sent
  let asked = 0, shown = 0, pollTimer = 0, ends = 0, opens = 0, lastSeq = 0, checking = false, prompted = "";

  const call = (fn, body) => DOR.board.call(fn, body);
  function view(name) {
    ["home", "lobby", "game", "over"].forEach((v) => { $("view-" + v).hidden = v !== name; });
    $("title").hidden = name === "game"; // the ring needs the room
  }

  // ------------------------------------------------------------------------------------------- scenery and sound
  DOR.audio.init(); // the mute and volume choice is shared with the other games
  DOR.scene.init($("scene"), $("fx"));
  DOR.ninja.mount($("arena"));

  // the backdrop is the world the question is about, and a grassy field for anything else
  let place = null, fadeTimer = 0;
  function scenery(world) {
    const mode = world && DOR.modeById(world), name = mode ? world : "meadow";
    if (name === place) return;
    const first = place === null;
    place = name;
    clearTimeout(fadeTimer);
    const swap = () => {
      document.body.dataset.mode = mode ? world : "party";
      DOR.scene.setTheme(mode ? mode.theme : "meadow");
      DOR.scene.setMode("title");
      DOR.audio.setStyle((mode || DOR.MODES[0]).audioStyle);
      $("scene").style.opacity = "1";
    };
    if (first) return swap();
    $("scene").style.opacity = "0";
    fadeTimer = setTimeout(swap, 260);
  }

  const wake = () => { DOR.audio.unlock(); DOR.audio.ambience(0.2); }; // browsers only allow sound after a click or key press
  function paintSound() {
    const muted = DOR.audio.isMuted();
    $("btn-sound").setAttribute("aria-pressed", String(muted));
    $("btn-sound").setAttribute("aria-label", muted ? "Turn sound on" : "Mute sound");
    $("vol").value = Math.round(DOR.audio.getVolume() * 100);
    $("vol").style.setProperty("--fill", (muted ? 0 : $("vol").value) + "%");
  }
  DOR.audio.onMute(paintSound);
  paintSound();
  $("btn-sound").onclick = () => { wake(); DOR.audio.setMuted(!DOR.audio.isMuted()); };
  $("vol").oninput = () => { wake(); DOR.audio.setVolume(Number($("vol").value) / 100); paintSound(); };
  document.addEventListener("click", (e) => { wake(); if (e.target.closest && e.target.closest(".btn")) DOR.audio.knock(); }, true);

  // ------------------------------------------------------------------------------------------- front door
  $("name").value = remember("party:name") || "";
  const invited = (location.hash.match(/^#([A-Za-z]{4})$/) || [])[1];
  if (invited) $("code").value = invited.toUpperCase();

  function myName() {
    const n = $("name").value.trim().replace(/\s+/g, " ").slice(0, 18);
    if (!n) { $("home-msg").textContent = "Pick a name first."; $("name").focus(); return null; }
    if (DOR.names && !DOR.names.isClean(n)) { $("home-msg").textContent = DOR.names.MESSAGE; $("name").focus(); return null; }
    remember("party:name", n);
    return n;
  }

  let entering = false;
  async function enter(fn, body) {
    if (entering) return;
    entering = true;
    $("home-msg").textContent = "";
    try {
      const out = await call(fn, body);
      if (out.error) $("home-msg").textContent = out.error;
      else sit({ code: out.code, key: out.key });
    } catch (e) { $("home-msg").textContent = "Couldn't reach the server. Try again."; }
    entering = false;
  }
  const join = (code) => { const n = myName(); if (n) enter("party_join", { p_code: code, p_name: n }); };
  const make = (isPublic) => { const n = myName(); if (n) enter("party_create", { p_name: n, p_public: isPublic, p_settings: {} }); };
  $("make-private").onclick = () => make(false);
  $("make-public").onclick = () => make(true);
  $("join-form").onsubmit = (e) => {
    e.preventDefault();
    const code = $("code").value.trim().toUpperCase();
    if (code.length !== 4) { $("home-msg").textContent = "A code is 4 letters."; return; }
    join(code);
  };

  let listTimer = 0;
  async function listRooms() {
    clearTimeout(listTimer);
    if (room) return;
    if (!document.hidden) {
      try {
        const rooms = await call("party_list", {});
        if (room) return;
        $("rooms").replaceChildren(...rooms.map((r) => {
          const li = el("li"), info = el("span", "", DOR.names.display(String(r.host)) + "'s room"), b = el("button", "btn ghost small", "Join");
          const s = r.settings || {};
          info.appendChild(el("small", "", r.n + "/" + s.max + " players, " + s.lives + " lives"));
          b.onclick = () => join(r.code);
          li.append(info, b);
          return li;
        }));
        $("rooms-empty").textContent = rooms.length ? "" : "No open rooms right now. Make one!";
      } catch (e) { $("rooms-empty").textContent = "Couldn't load rooms."; }
    }
    listTimer = setTimeout(listRooms, 4000);
  }

  // ------------------------------------------------------------------------------------------- in a room
  function sit(where) {
    room = where; state = null; lastSeq = 0; prompted = ""; shown = asked;
    seat(where);
    clearTimeout(listTimer);
    history.replaceState(null, "", "#" + where.code);
    act("state");
  }

  function stand(why) {
    room = null; state = null;
    seat(null);
    clearTimeout(pollTimer);
    history.replaceState(null, "", location.pathname);
    $("home-msg").textContent = why || "";
    view("home");
    scenery(null);
    DOR.ninja.reset();
    listRooms();
  }

  async function act(what, arg) {
    const here = room;
    if (!here) return null;
    clearTimeout(pollTimer);
    const n = ++asked;
    let out = null;
    try { out = await call("party_act", { p_code: here.code, p_key: here.key, p_do: what, p_arg: arg || {} }); }
    catch (e) { $("game-msg").textContent = "Connection trouble, retrying..."; }
    if (room !== here) return out;
    if (out) {
      if (out.error === "gone") { stand("That room is closed, or you were away too long."); return out; }
      if (n > shown && out.phase) { shown = n; draw(out); } // an older reply arriving late is ignored
    }
    if (n === asked) pollTimer = setTimeout(() => act("state"), state && state.phase === "play" ? 800 : 1500);
    return out;
  }

  const leave = () => { const here = room; if (!here) return; call("party_act", { p_code: here.code, p_key: here.key, p_do: "leave", p_arg: {} }).catch(() => {}); stand(""); };
  $("leave-lobby").onclick = $("leave-over").onclick = leave;
  $("leave-game").onclick = () => { if (confirm("Leave the game?")) leave(); };

  // ------------------------------------------------------------------------------------------- waiting room
  function options(select, values, label) {
    values.forEach((v) => { const o = el("option", "", label ? label(v) : String(v)); o.value = v; select.appendChild(o); });
  }
  options($("set-lives"), [1, 2, 3, 4, 5]);
  options($("set-start"), [10, 15, 20, 25, 30], (v) => v + " seconds");
  options($("set-min"), [5, 6, 7, 8, 9, 10], (v) => v + " seconds");
  options($("set-max"), [2, 3, 4, 5, 6, 7, 8, 9, 10], (v) => v + " players");
  const SETTINGS = ["lives", "start", "min", "max"];

  // what the host wants asked: kinds, how hard, single questions to leave out, and how many. kept in this browser, the deck is built from it at the start
  const list = (k) => (remember(k) || "").split(",").filter(Boolean);
  const ALL_CATS = P.categories.map((c) => c[0]), ALL_LVLS = P.levels.map((l) => l[0]);
  let pickCats = list("party:cats").filter((c) => ALL_CATS.indexOf(c) >= 0), pickLvls = list("party:lvls").map(Number).filter((l) => ALL_LVLS.indexOf(l) >= 0), pickOff = list("party:off");
  if (!pickCats.length) pickCats = ALL_CATS.slice();
  if (!pickLvls.length) pickLvls = ALL_LVLS.slice();
  const COUNTS = [10, 20, 30, 40, 60, 80];
  options($("set-count"), COUNTS);
  $("set-count").value = COUNTS.indexOf(Number(remember("party:count"))) >= 0 ? remember("party:count") : "60";
  const deckOpts = () => ({ cats: pickCats, lvls: pickLvls, off: pickOff, count: Number($("set-count").value) });
  const save = () => { remember("party:cats", pickCats.join(",")); remember("party:lvls", pickLvls.join(",")); remember("party:off", pickOff.join(",")); remember("party:count", $("set-count").value); };

  // a row of tap to switch off chips
  function chips(box, items, on, flip) {
    box.replaceChildren(...items.map(([id, name]) => {
      const label = el("label"), b = el("input");
      b.type = "checkbox"; b.checked = on().indexOf(id) >= 0;
      b.onchange = () => { flip(id, b.checked); b.checked = on().indexOf(id) >= 0; save(); drawPicks(); };
      label.append(b, el("span", "", name));
      return label;
    }));
  }
  const flipIn = (arr, id, yes, min) => { const at = arr.indexOf(id); if (yes && at < 0) arr.push(id); else if (!yes && at >= 0 && arr.length > min) arr.splice(at, 1); };
  function drawChips() {
    chips($("set-cats"), P.categories, () => pickCats, (id, yes) => flipIn(pickCats, id, yes, 1));
    chips($("set-lvls"), P.levels, () => pickLvls, (id, yes) => flipIn(pickLvls, id, yes, 1));
  }
  const PRESETS = [
    ["Everything", () => ({ cats: ALL_CATS, lvls: ALL_LVLS })], ["Easy", () => ({ cats: ALL_CATS, lvls: [1] })], ["Hard", () => ({ cats: ALL_CATS, lvls: [3] })],
    ["Characters", () => ({ cats: ["chars", "shows"], lvls: ALL_LVLS })], ["Tropes", () => ({ cats: ["fun", "combos"], lvls: ALL_LVLS })],
  ];
  $("presets").replaceChildren(...PRESETS.map(([name, get]) => {
    const b = el("button", "", name); b.type = "button";
    b.onclick = () => { const v = get(); pickCats = v.cats.slice(); pickLvls = v.lvls.slice(); pickOff = []; save(); drawChips(); drawPicks(); };
    return b;
  }));
  // every question, grouped by kind, so single ones can be left out
  function drawPicks() {
    const use = P.pool({ cats: pickCats, lvls: pickLvls, off: pickOff }), n = use.reduce((a, u) => a + u.ids.length, 0);
    $("deck-n").textContent = n < 5 ? "Too few questions picked, so everything will be used." : n + " questions in play. Each game uses up to " + Math.min(n, Number($("set-count").value)) + ".";
    if (!$("pick").open) return;
    const find = $("pick-find").value.trim().toLowerCase(), nodes = [];
    P.categories.forEach(([cat, name]) => {
      const rows = P.units().filter((u) => u.cat === cat && (!find || (u.badge + " " + u.text).toLowerCase().indexOf(find) >= 0));
      if (!rows.length) return;
      nodes.push(el("h4", "", name));
      rows.forEach((u) => {
        const label = el("label", pickCats.indexOf(cat) < 0 || pickLvls.indexOf(u.lvl) < 0 ? "dim" : ""), b = el("input");
        b.type = "checkbox"; b.checked = pickOff.indexOf(u.key) < 0;
        b.onchange = () => { flipIn(pickOff, u.key, !b.checked, -1); save(); drawPicks(); };
        label.append(b, el("span", "", u.text.replace(/^Name an anime or manga /, "Anime or manga ")), el("span", "lvl lvl" + u.lvl, P.levels[u.lvl - 1][1]));
        nodes.push(label);
      });
    });
    $("pick-list").replaceChildren(...nodes);
  }
  $("pick").ontoggle = drawPicks;
  $("pick-find").oninput = drawPicks;
  $("set-count").onchange = () => { save(); drawPicks(); };
  drawChips(); drawPicks();
  document.querySelector(".settings").onchange = () => {
    const out = { public: $("set-public").value };
    SETTINGS.forEach((k) => { out[k] = $("set-" + k).value; });
    act("settings", out);
  };
  $("start").onclick = async () => {
    if (!state) return;
    const out = await act("start", { deck: P.deck(deckOpts()) });
    if (out && out.error) $("lobby-msg").textContent = out.error;
  };
  $("copy").onclick = async () => {
    const link = location.origin + location.pathname + "#" + room.code;
    try { await navigator.clipboard.writeText(link); $("copy").textContent = "Copied!"; }
    catch (e) { $("copy").textContent = link; }
    setTimeout(() => { $("copy").textContent = "Copy invite link"; }, 2500);
  };
  $("again").onclick = () => act("again");

  function drawLobby(s) {
    const host = s.host === s.me;
    $("lobby-code").textContent = s.code;
    $("lobby-kind").textContent = s.public ? "Public room" : "Private room";
    $("lobby-count").textContent = s.players.length + " / " + s.settings.max;
    $("lobby-players").replaceChildren(...s.players.map((p) => el("li", p.id === s.me ? "me" : "", DOR.names.display(p.name) + (p.id === s.host ? " (host)" : ""))));
    $("settings-who").textContent = host ? "" : "(the host picks)";
    SETTINGS.concat("public").forEach((k) => {
      const box = $("set-" + k);
      box.disabled = !host;
      if (document.activeElement !== box) box.value = String(k === "public" ? s.public : s.settings[k]);
    });
    $("cats-wrap").hidden = !host;
    $("start").hidden = !host;
    $("start").disabled = s.players.length < 2;
    if (s.players.length >= 2 && /two players/.test($("lobby-msg").textContent)) $("lobby-msg").textContent = "";
  }

  // ------------------------------------------------------------------------------------------- the game
  function spot(i, n, mine) {
    // seats round an oval, with your own seat at the bottom
    const a = Math.PI / 2 + ((i - mine) * 2 * Math.PI) / n;
    return { x: 50 + 39 * Math.cos(a), y: 50 + 37 * Math.sin(a) };
  }

  const COLOURS = ["#c23b2c", "#2f7fd1", "#2f8f4e", "#8b4fc9", "#e0652b", "#0f8a8a", "#c98f10", "#c2447f", "#5b6076", "#7a4a1f"];
  const restart = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }; // replay a CSS animation
  const shake = () => restart($("arena"), "shake");
  const RARITY = ["", "rare", "super rare", "one of a kind"];
  const tierOf = (e) => Math.min(3, Math.max(0, Number(e.tier) || 0));

  // losing a life has to be unmissable: loudest and reddest for the one who lost it
  function damage(who) {
    const mine = who === state.me, veil = $("danger");
    DOR.audio.hurt(mine ? 1 : 0.6);
    veil.classList.remove("beat", "hit", "other");
    restart(veil, mine ? "hit" : "other");
    if (mine && navigator.vibrate) navigator.vibrate([120, 60, 200]);
    shake();
  }

  // a little tag over the guesser's head saying how rare that answer was
  function praise(who, tier) {
    const li = $("seats").querySelector('[data-id="' + Number(who) + '"]');
    if (!li || !tier) return;
    li.querySelectorAll(".tag").forEach((t) => t.remove());
    const tag = el("span", "tag t" + tier, RARITY[tier]);
    tag.addEventListener("animationend", () => tag.remove());
    li.appendChild(tag);
  }

  // names are filtered on the way in; what people type mid-turn is filtered here, before it reaches anyone's screen
  function bubble(li, text) {
    let say = li.querySelector(".say");
    if (!text) { if (say) say.remove(); return; }
    if (!say) { say = el("span", "say"); li.appendChild(say); }
    say.textContent = DOR.names && !DOR.names.isClean(text) ? "\u2022\u2022\u2022" : text;
  }

  // a new question gets its own card in the middle of the screen, for as long as the "ready" count runs
  function announce(s, d) {
    const card = $("announce");
    $("announce-head").textContent = s.pi === 0 ? "First question!" : "New question!";
    $("announce-badge").textContent = d.badge;
    $("announce-badge").classList.toggle("general", !!d.general);
    $("announce-text").textContent = d.text;
    card.hidden = false;
    restart(card, "drop");
    restart(document.querySelector("#view-game .prompt"), "fresh");
    DOR.audio.turnover();
  }

  function drawGame(s) {
    const id = s.deck[s.pi % s.deck.length], key = s.pi + ":" + id;
    const d = P.describe(id);
    scenery(id.startsWith("o:") ? id.split(":")[1] : null);
    $("badge").textContent = d.badge;
    $("badge").classList.toggle("general", !!d.general);
    $("question").textContent = d.text;
    if (key !== prompted) {
      prompted = key;
      $("game-msg").textContent = "";
      $("answer").value = "";
      if (s.wait > 500) announce(s, d);
      P.prepare(id).then(() => { if (prompted === key) $("question").textContent = $("announce-text").textContent = P.describe(id).text; });
      P.prepare(s.deck[(s.pi + 1) % s.deck.length]);
    }

    const news = s.log.filter((e) => e.n > lastSeq);
    const n = s.players.length, mine = Math.max(0, s.players.findIndex((p) => p.id === s.me));
    const seats = $("seats");
    const keep = new Set(), where = new Map();
    s.players.forEach((p, i) => {
      let li = seats.querySelector('[data-id="' + Number(p.id) + '"]');
      if (!li) {
        li = el("li"); li.dataset.id = p.id;
        li.append(el("div", "face"), el("span", "who"), el("span", "hearts"));
        seats.appendChild(li);
      }
      keep.add(li);
      const at = spot(i, n, mine), name = DOR.names.display(p.name);
      where.set(p.id, at);
      li.style.left = at.x + "%"; li.style.top = at.y + "%";
      li.style.setProperty("--c", COLOURS[(Number(p.id) - 1) % COLOURS.length]);
      li.children[0].textContent = Array.from(name)[0] || "?";
      li.children[1].textContent = name;
      li.children[2].textContent = p.lives > 0 ? "\u2665".repeat(p.lives) : "out";
      li.classList.toggle("turn", p.id === s.turn);
      li.classList.toggle("me", p.id === s.me);
      li.classList.toggle("out", s.out.indexOf(p.id) >= 0 && p.lives > 0);
      li.classList.toggle("dead", p.lives <= 0);
      bubble(li, p.id === s.turn && p.id !== s.me ? String(s.typing || "") : "");
    });
    Array.from(seats.children).forEach((li) => { if (!keep.has(li)) li.remove(); });

    // the shuriken stops just short of whoever holds it
    const towards = (at, k) => ({ x: (50 + (at.x - 50) * k) / 100, y: (50 + (at.y - 50) * k) / 100 });
    news.forEach((e) => {
      const at = where.get(e.who);
      if (!at) return;
      if (e.what === "burst") { DOR.ninja.boom(towards(at, 0.85)); damage(e.who); }
      else { DOR.audio.play([1, 2, 3, 4][tierOf(e)], 0); praise(e.who, tierOf(e)); if (e.rare) DOR.ninja.cheer(towards(at, 0.9)); }
    });
    const holder = where.get(s.turn);
    if (holder) DOR.ninja.aim(towards(holder, 0.55), s.turn + ":" + s.pi + ":" + s.seq);
    DOR.ninja.wake();

    const names = new Map(s.players.map((p) => [p.id, DOR.names.display(p.name)]));
    $("log").replaceChildren(...s.log.slice().reverse().map((e) => {
      const who = names.get(e.who) || "Someone";
      if (e.what === "burst") return el("li", "burst", "💥 The shuriken went off on " + who);
      const tier = tierOf(e);
      return el("li", tier ? "rare" : "", who + ": " + e.text + (tier ? " ✨ " + RARITY[tier] : "") + (e.life ? ", +1 life" : ""));
    }));
    lastSeq = s.seq;

    const myTurn = s.turn === s.me;
    const input = $("answer");
    const was = input.disabled;
    input.disabled = !myTurn;
    $("send").disabled = !myTurn || checking;
    const me = s.players[mine];
    input.placeholder = myTurn ? "your answer..." : me && me.lives <= 0 ? "you're out, watch the rest" : s.out.indexOf(s.me) >= 0 ? "you sit this one out" : (names.get(s.turn) || "someone") + " is up";
    if (myTurn && was) { input.focus({ preventScroll: true }); if (navigator.vibrate) navigator.vibrate(60); }
    if (!myTurn && !checking) $("game-msg").textContent = "";
    tick();
  }

  // the fuse burns smoothly between updates from the database
  const PRESSURE = 6000; // the last this many milliseconds feel urgent
  let nextBeat = 0;
  function tick() {
    if (!state || state.phase !== "play") return;
    const now = performance.now(), left = Math.max(0, ends - now), frac = Math.min(1, left / state.fuse);
    const waiting = opens > now;
    $("fuse").style.transform = "scaleX(" + (waiting ? 1 : frac) + ")";
    if (!waiting) $("announce").hidden = true;
    else $("announce-count").textContent = Math.ceil((opens - now) / 1000);
    const low = !waiting && left < PRESSURE && left > 0, mine = state.turn === state.me, secs = Math.ceil(left / 1000);
    DOR.ninja.hot(low);
    $("fuse").parentNode.classList.toggle("low", low);
    $("centre").classList.toggle("low", low);
    $("centre").textContent = waiting ? "Ready... " + Math.ceil((opens - now) / 1000) : mine ? "Your turn!" + (low ? " " + secs : "") : low ? String(secs) : "";
    // a heartbeat that quickens as the time runs out, loud and red-edged when it is you on the spot
    if (!low) { nextBeat = 0; return; }
    if (now < nextBeat) return;
    const near = 1 - left / PRESSURE;
    nextBeat = now + 850 - 570 * near;
    DOR.audio.beat(mine ? 1 : 0.35, near);
    if (mine) { $("danger").classList.remove("hit", "other"); restart($("danger"), "beat"); }
  }
  setInterval(tick, 100);

  // share what is being typed, a few times a second at most, and always the latest
  let typingTimer = 0, typedAt = 0;
  function shareTyping() {
    typingTimer = 0;
    const here = room, s = state;
    if (!here || !s || s.phase !== "play" || s.turn !== s.me) return;
    typedAt = performance.now();
    call("party_act", { p_code: here.code, p_key: here.key, p_do: "typing", p_arg: { text: $("answer").value.slice(0, 40) } }).catch(() => {});
  }
  $("answer").addEventListener("input", () => { if (!typingTimer) typingTimer = setTimeout(shareTyping, Math.max(0, typedAt + 450 - performance.now())); });

  $("answer-form").onsubmit = async (e) => {
    e.preventDefault();
    const s = state, typed = $("answer").value.trim();
    if (!s || s.phase !== "play" || s.turn !== s.me || checking || !typed) return;
    if (opens > performance.now()) return;
    const id = s.deck[s.pi % s.deck.length], pi = s.pi, msg = $("game-msg");
    checking = true; $("send").disabled = true;
    msg.textContent = "";
    if (id.startsWith("a:")) { msg.textContent = "Checking..."; act("hold", { pi: pi }); }
    const got = await P.judge(id, typed);
    let error = got.ok ? "" : got.why;
    if (got.ok) {
      const out = await act("answer", { pi: pi, key: got.key, label: got.label, rare: got.rare, tier: got.tier });
      error = !out ? "Couldn't send that, try again." : out.error || "";
    }
    checking = false;
    if (!state || state.phase !== "play") return;
    msg.textContent = error;
    $("send").disabled = state.turn !== state.me;
    if (!error) $("answer").value = "";
    else if (state.turn === state.me) $("answer").select();
  };

  // ------------------------------------------------------------------------------------------- drawing
  function draw(s) {
    const was = state && state.phase;
    state = s;
    ends = performance.now() + s.left;
    opens = performance.now() + s.wait;
    if (s.phase === "lobby") {
      view("lobby");
      drawLobby(s);
      lastSeq = 0; prompted = "";
      scenery(null);
      DOR.ninja.reset();
    } else if (s.phase === "play") {
      if (was !== "play") { $("seats").replaceChildren(); $("lobby-msg").textContent = ""; lastSeq = s.seq; }
      view("game");
      drawGame(s);
    } else {
      // the blow that ended the game still needs its sound
      if (was === "play" && s.log.some((e) => e.n > lastSeq && e.what === "burst")) damage(s.log.filter((e) => e.what === "burst").pop().who);
      lastSeq = s.seq;
      view("over");
      DOR.ninja.reset();
      const w = s.players.find((p) => p.id === s.winner);
      $("winner").textContent = w ? DOR.names.display(w.name) : "Nobody";
      $("over-hint").textContent = s.winner === s.me ? "That's you!" : s.host === s.me ? "" : "Waiting for the host...";
      $("again").hidden = s.host !== s.me;
    }
  }

  scenery(null);
  const kept = seat();
  if (kept && kept.code && kept.key && (!invited || invited.toUpperCase() === kept.code)) sit(kept);
  else { view("home"); listRooms(); }
})();
