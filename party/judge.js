/* Ninja Tag: the questions, and deciding whether a typed answer fits one.
   "ours" questions use the site's own world data and matcher. "any anime" questions are looked up on AniList one answer at
   a time (nothing is collected or kept). Everything that comes back from outside is used as plain text only. */
(function () {
  "use strict";
  const DOR = (window.DOR = window.DOR || {});
  const norm = (s) => DOR.normalize(s);
  const compact = (s) => norm(s).replace(/ /g, "");

  // ------------------------------------------------------------------------------------------- questions from our seven worlds
  const WORLDS = {
    onepiece: { name: "One Piece", qs: "df-users fruits swordsmen marines pirate-captains female deceased any-place any-crew any-villain any-weapon-user any-haki arc-wano arc-marineford arc-egghead" },
    naruto: { name: "Naruto", qs: "any-jutsu konoha female deceased any-clan-member any-outsider tools taijutsu jonin" },
    bleach: { name: "Bleach", qs: "any-technique-or-spell shinigami female deceased any-gear any-hollow-or-quincy" },
    hxh: { name: "Hunter x Hunter", qs: "any-nen-user antagonists hunters locations any-item deceased" },
    jjk: { name: "Jujutsu Kaisen", qs: "any-technique sorcerers cursed-techniques" },
    dragonball: { name: "Dragon Ball", qs: "any-technique any-place villains martial-artists transformations aliens" },
    deathnote: { name: "Death Note", qs: "deceased male-dead alive-humans" },
  };

  // ------------------------------------------------------------------------------------------- questions about any anime or manga
  const genre = (g) => (m) => (m.genres || []).indexOf(g) >= 0;
  const tag = (...names) => (m) => (m.tags || []).some((t) => names.indexOf(t.name) >= 0 && t.rank >= 40);
  const either = (...fs) => (m) => fs.some((f) => f(m));
  const decade = (y) => (m) => !!m.startDate && m.startDate.year >= y && m.startDate.year < y + 10;
  const before = (y) => (m) => !!m.startDate && !!m.startDate.year && m.startDate.year < y;
  const both = (f, g) => (m) => f(m) && g(m);
  const all = both;
  const woman = (c) => c.gender === "Female", man = (c) => c.gender === "Male";
  const titled = (re) => (m) => [m.title && m.title.romaji, m.title && m.title.english].some((t) => t && re.test(t));

  // [id, words after "Name an anime or manga", test]
  const MEDIA = [
    ["isekai", "that is an isekai", tag("Isekai")], ["sports", "about a sport", genre("Sports")],
    ["romance", "with romance at its heart", genre("Romance")], ["horror", "that is horror", genre("Horror")],
    ["mecha", "with giant robots", either(genre("Mecha"), tag("Real Robot", "Super Robot"))], ["slice", "that is slice of life", genre("Slice of Life")],
    ["mystery", "that is a mystery", genre("Mystery")], ["comedy", "that is a comedy", genre("Comedy")],
    ["psych", "that is psychological", genre("Psychological")], ["thriller", "that is a thriller", genre("Thriller")],
    ["scifi", "that is sci-fi", genre("Sci-Fi")], ["music", "about music or idols", either(genre("Music"), tag("Idol", "Band"))],
    ["school", "set at a school", tag("School")], ["magic", "with magic", either(tag("Magic"), genre("Mahou Shoujo"))],
    ["vampire", "with vampires", tag("Vampire")], ["time", "with time travel or time loops", tag("Time Manipulation", "Time Loop")],
    ["military", "about war or the military", tag("Military", "War")], ["powers", "with superpowers", tag("Super Power", "Superhero")],
    ["samurai", "with samurai or swordplay", tag("Samurai", "Swordplay")], ["shounen", "that is shounen", tag("Shounen")],
    ["seinen", "that is seinen", tag("Seinen")], ["shoujo", "that is shoujo or josei", tag("Shoujo", "Josei")],
    ["food", "about food or cooking", tag("Food")], ["martial", "about martial arts or fighting", tag("Martial Arts")],
    ["demons", "with demons", tag("Demons")], ["gods", "with gods", either(tag("Gods"), titled(/^jojo/i))], // JoJo's god stands, players count it
    ["apoc", "set after the world falls apart", tag("Post-Apocalyptic")], ["space", "set in space", tag("Space")],
    ["reinc", "where someone is reincarnated", tag("Reincarnation")], ["games", "about video games", tag("Video Games", "Virtual World", "E-Sports")],
    ["detective", "with a detective", tag("Detective")], ["heroine", "with a female lead", tag("Female Protagonist")],
    ["revenge", "about revenge", tag("Revenge")], ["survival", "about survival or a death game", tag("Survival", "Death Game")],
    ["yokai", "with yokai, spirits or ghosts", tag("Youkai", "Ghost")], ["nineties", "that started in the 1990s", decade(1990)],
    ["noughties", "that started in the 2000s", decade(2000)], ["tens", "that started in the 2010s", decade(2010)],
    ["number", "with a number in its title", titled(/[0-9]|\b(one|two|three|four|five|six|seven|eight|nine|ten|hundred|zero)\b/i)],
    ["oneword", "with a one word title", titled(/^[^\s]+$/)],
  ];
  // two things at once, a bit harder
  const COMBOS = [
    ["school-romance", "that is a romance set at a school", both(genre("Romance"), tag("School"))],
    ["isekai-heroine", "that is an isekai with a female lead", both(tag("Isekai"), tag("Female Protagonist"))],
    ["action-heroine", "with lots of action and a female lead", both(genre("Action"), tag("Female Protagonist"))],
    ["old-mecha", "with giant robots that started before 2000", both(either(genre("Mecha"), tag("Real Robot", "Super Robot")), before(2000))],
    ["old-scifi", "that is sci-fi and started before 2000", both(genre("Sci-Fi"), before(2000))],
    ["new-sports", "about a sport that started after 2010", both(genre("Sports"), decade(2010))],
    ["fantasy-comedy", "that is a fantasy comedy", both(genre("Fantasy"), genre("Comedy"))],
    ["dark-school", "set at a school with horror or psychological dread", both(either(genre("Horror"), genre("Psychological")), tag("School"))],
    ["magic-school", "with a school for magic", both(tag("Magic"), tag("School"))],
    ["sad-romance", "that is a tragic romance", both(genre("Romance"), tag("Tragedy"))],
  ];
  // tropes, sports and other things people like to argue about
  const FUN = [
    ["ninja", "with ninjas", tag("Ninja")], ["pirates", "with pirates", tag("Pirates")], ["dragons", "with dragons", tag("Dragons")],
    ["zombies", "with zombies", tag("Zombie")], ["tsundere", "with a tsundere", tag("Tsundere")], ["yandere", "with a yandere", tag("Yandere")],
    ["triangle", "with a love triangle", tag("Love Triangle")], ["gambling", "about gambling", tag("Gambling")], ["villainess", "starring a villainess", tag("Villainess")],
    ["maids", "with maids", tag("Maids")], ["elves", "with elves", tag("Elf")], ["aliens", "with aliens", tag("Aliens")], ["witches", "with witches", tag("Witch")],
    ["cyberpunk", "that is cyberpunk", tag("Cyberpunk")], ["timeskip", "with a time skip", tag("Time Skip")], ["basketball", "about basketball", tag("Basketball")],
    ["ring", "about boxing or wrestling", tag("Boxing", "Wrestling")],
    ["antihero", "with an anti-hero", tag("Anti-Hero")], ["gore", "that gets seriously bloody", tag("Gore")],
    ["harem", "that is a harem", tag("Female Harem", "Male Harem", "Mixed Gender Harem")], ["mafia", "with the mafia or yakuza", tag("Mafia", "Yakuza")],
    ["delinquents", "with delinquents", tag("Delinquents")], ["monsterfolk", "with monster girls or monster boys", tag("Monster Girl", "Monster Boy")],
    ["kaiju", "with giant monsters", tag("Kaiju")], ["assassins", "with assassins", tag("Assassins")], ["swap", "with body swapping or gender bending", tag("Body Swapping", "Gender Bending")],
    ["animalears", "with animal ears or animal people", tag("Kemonomimi", "Nekomimi")], ["work", "about adults at work", tag("Work", "Office")],
    ["dystopia", "set in a dystopia", tag("Dystopian")], ["chuuni", "with a chuunibyou", tag("Chuunibyou")], ["angels", "with angels", tag("Angels")],
    ["twins", "with twins", tag("Twins")], ["water", "about swimming or diving", tag("Swimming", "Scuba Diving")], ["dungeon", "with dungeons", tag("Dungeon")],
    ["undead", "with skeletons or necromancy", tag("Skeleton", "Necromancy")], ["wheels", "about cars or motorbikes", tag("Cars", "Motorcycles")],
    ["tabletop", "about board or card games", tag("Shogi", "Go", "Mahjong", "Card Battle", "Board Game", "Karuta")], ["cosy", "that is cosy and healing", tag("Iyashikei")],
  ];
  const fromMedia = (test) => (c) => (c.media && c.media.nodes || []).some((m) => !m.isAdult && test(m));
  // [id, the whole question, test on a character]
  const CHARS = [
    ["c-sports", "Name a character from a sports series", fromMedia(genre("Sports"))],
    ["c-isekai", "Name a character from an isekai", fromMedia(tag("Isekai"))],
    ["c-romance", "Name a character from a romance series", fromMedia(genre("Romance"))],
    ["c-horror", "Name a character from a horror series", fromMedia(genre("Horror"))],
    ["c-mecha", "Name a character from a mecha series", fromMedia(either(genre("Mecha"), tag("Real Robot", "Super Robot")))],
    ["c-slice", "Name a character from a slice of life series", fromMedia(genre("Slice of Life"))],
    ["c-school", "Name a character from a school series", fromMedia(tag("School"))],
    ["c-sports-f", "Name a female character from a sports series", all(woman, fromMedia(genre("Sports")))],
    ["c-horror-f", "Name a female character from a horror series", all(woman, fromMedia(genre("Horror")))],
    ["c-shoujo-m", "Name a male character from a shoujo series", all(man, fromMedia(tag("Shoujo")))],
    ["c-mecha-f", "Name a female character from a mecha series", all(woman, fromMedia(either(genre("Mecha"), tag("Real Robot", "Super Robot"))))],
    ["c-old", "Name a character from a series that started before 2000", fromMedia(before(2000))],
    ["c-ninja", "Name a character from a series with ninjas", fromMedia(tag("Ninja"))],
    ["c-pirates", "Name a character from a series with pirates", fromMedia(tag("Pirates"))],
    ["c-dragons", "Name a character from a series with dragons", fromMedia(tag("Dragons"))],
    ["c-vampire", "Name a character from a series with vampires", fromMedia(tag("Vampire"))],
    ["c-idol", "Name a character from a series about music or idols", fromMedia(either(genre("Music"), tag("Idol", "Band")))],
    ["c-shounen-f", "Name a female character from a shounen series", all(woman, fromMedia(tag("Shounen")))],
    ["c-romance-m", "Name a male character from a romance series", all(man, fromMedia(genre("Romance")))],
    ["c-isekai-f", "Name a female character from an isekai", all(woman, fromMedia(tag("Isekai")))],
    ["c-gods", "Name a character from a series with gods", fromMedia(tag("Gods"))],
  ];
  const SHOWS = [
    ["aot", "Attack on Titan", /^(attack on titan|shingeki no kyoj)/i], ["mha", "My Hero Academia", /^(my hero academia|boku no hero)/i],
    ["ds", "Demon Slayer", /^(demon slayer|kimetsu no yaiba)/i], ["ft", "Fairy Tail", /^fairy ?tail/i],
    ["gintama", "Gintama", /^gintama/i], ["csm", "Chainsaw Man", /^chainsaw ?man/i],
    ["fma", "Fullmetal Alchemist", /^(fullmetal alchemist|hagane no renkinjutsushi)/i], ["clover", "Black Clover", /^black clover/i],
    ["haikyu", "Haikyu!!", /^(haikyu|haikyuu)/i], ["jojo", "JoJo's Bizarre Adventure", /(^jojo|jojo no kimyou)/i],
    ["yyh", "Yu Yu Hakusho", /^(yu ?yu hakusho|yuu yuu hakusho)/i], ["geass", "Code Geass", /^code geass/i],
    ["tg", "Tokyo Ghoul", /^tokyo ghoul/i], ["opm", "One-Punch Man", /^one[- ]punch man/i],
  ];
  const ANIME = new Map();
  const GENERAL = "General knowledge";
  // how well known the subject is, from counting well-known series that fit: 1 easy (anyone), 2 medium, 3 hard (fans)
  const EASY = new Set("isekai romance slice comedy scifi school vampire shounen reinc heroine dragons tsundere yandere triangle maids magic mecha sports horror ninja demons gods mystery thriller martial food psych elves witches aliens zombies dungeon antihero detective powers apoc cyberpunk".split(" "));
  const HARD = new Set("basketball ring water tabletop gambling villainess cosy".split(" "));
  const lvlOf = (id, cat) => (cat === "combos" ? 3 : cat === "chars" ? 2 : EASY.has(id) ? 1 : HARD.has(id) ? 3 : 2);
  const media = (cat) => ([id, words, test]) => ANIME.set("m-" + id, { badge: GENERAL, text: "Name an anime or manga " + words, kind: "media", test: test, cat: cat, lvl: lvlOf(id, cat) });
  MEDIA.forEach(media("genres"));
  COMBOS.forEach(media("combos"));
  FUN.forEach(media("fun"));
  CHARS.forEach(([id, text, test]) => ANIME.set(id, { badge: GENERAL, text: text, kind: "char", test: test, cat: "chars", lvl: 2 }));
  SHOWS.forEach(([id, name, re]) => ANIME.set("s-" + id, { badge: name, text: "Name a character from " + name, kind: "char", test: fromMedia(titled(re)), cat: "shows", lvl: /^(aot|mha|ds|opm|jojo|csm|fma|clover|tg)$/.test(id) ? 1 : 2 }));

  // the kinds of question, as the host sees them
  const CATEGORIES = [["genres", "Genres"], ["fun", "Tropes and sports"], ["combos", "Tricky combos"], ["chars", "Characters"], ["shows", "Specific shows"]];

  // ------------------------------------------------------------------------------------------- the deck
  // everything a host can switch on or off: one unit per question, and one per world of ours (its questions go together)
  const LEVELS = [[1, "Easy"], [2, "Medium"], [3, "Hard"]];
  const WORLD_LVL = { onepiece: 1, naruto: 1, dragonball: 1, deathnote: 1, bleach: 2, jjk: 2, hxh: 2 };
  function units() {
    const list = [];
    ANIME.forEach((v, k) => list.push({ key: k, cat: v.cat, lvl: v.lvl, badge: v.badge, text: v.text, ids: ["a:" + k] }));
    Object.keys(WORLDS).forEach((w) => {
      const ids = WORLDS[w].qs.split(" ").map((q) => "o:" + w + ":" + q);
      list.push({ key: "w:" + w, cat: "shows", lvl: WORLD_LVL[w] || 2, badge: WORLDS[w].name, text: WORLDS[w].name + " (" + ids.length + " questions)", ids: ids });
    });
    return list;
  }
  function shuffle(list, rand) {
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = list[i]; list[i] = list[j]; list[j] = t; }
    return list;
  }
  // the order of questions for one game: it takes turns between the kinds that are switched on
  // opts: { cats: kinds switched on, lvls: difficulties on, off: units switched off, count: how many questions }. a plain list means kinds.
  function pool(opts) {
    const cats = (opts.cats && opts.cats.length ? opts.cats : CATEGORIES.map((c) => c[0])), lvls = opts.lvls && opts.lvls.length ? opts.lvls : [1, 2, 3], off = opts.off || [];
    return units().filter((u) => cats.indexOf(u.cat) >= 0 && lvls.indexOf(u.lvl) >= 0 && off.indexOf(u.key) < 0);
  }
  function deck(opts, rand) {
    rand = rand || Math.random;
    opts = Array.isArray(opts) ? { cats: opts } : opts || {};
    let use = pool(opts);
    if (use.reduce((n, u) => n + u.ids.length, 0) < 5) use = pool({}); // a filter that leaves nothing is ignored, so there is always a game
    const limit = Math.max(5, Math.min(80, Number(opts.count) || 60));
    const kinds = CATEGORIES.map((c) => c[0]).filter((c) => use.some((u) => u.cat === c));
    const piles = kinds.map((c) => shuffle(use.filter((u) => u.cat === c).flatMap((u) => u.ids), rand)), out = [];
    for (let i = 0; out.length < limit && piles.some((p) => i < p.length); i++) piles.forEach((p) => { if (i < p.length && out.length < limit) out.push(p[i]); });
    return out;
  }

  // what to show for a prompt id: { badge, text }
  function describe(id) {
    const [src, a, b] = String(id).split(":");
    if (src === "a" && ANIME.has(a)) return { badge: ANIME.get(a).badge, text: ANIME.get(a).text, general: ANIME.get(a).badge === "General knowledge" };
    const w = src === "o" && WORLDS[a];
    if (!w) return { badge: "?", text: "Loading..." };
    const data = (window.DOR_DATASETS || {})[a], p = data && data.prompts.find((x) => x.id === b);
    return { badge: w.name, text: p ? p.text : "Loading..." };
  }

  // ------------------------------------------------------------------------------------------- our worlds
  const loads = new Map();
  function loadWorld(w) {
    if (!loads.has(w)) {
      loads.set(w, new Promise((resolve, reject) => {
        if ((window.DOR_DATASETS || {})[w]) return resolve();
        const s = document.createElement("script");
        s.src = "../data/" + w + ".js";
        s.onload = resolve;
        s.onerror = () => { loads.delete(w); s.remove(); reject(new Error("no data")); };
        document.head.appendChild(s);
      }).then(async () => {
        const data = window.DOR_DATASETS[w];
        if (DOR.live) await DOR.live.apply(w, data); // answers added from the editor count too
        return data;
      }));
    }
    return loads.get(w);
  }

  const indexes = new Map();
  function indexFor(data, key, qid) {
    if (!indexes.has(key)) {
      const seen = new Map();
      data.prompts.filter((p) => p.id === qid).forEach((p) => p.answers.forEach((a) => { if (!seen.has(a.n)) seen.set(a.n, a); }));
      indexes.set(key, DOR.buildIndex(Array.from(seen.values())));
    }
    return indexes.get(key);
  }

  // 0 ordinary, 1 rare, 2 super rare, 3 one of a kind. Super rare and up also gives a life back
  const rarity = (tier) => ({ tier: tier, rare: tier >= 2 });
  const under = (n, a, b, c) => (n < a ? 3 : n < b ? 2 : n < c ? 1 : 0);

  async function judgeOurs(w, qid, typed) {
    const data = await loadWorld(w);
    const r = DOR.match(indexFor(data, w + ":" + qid, qid), typed);
    if (r.status === "match") return { ok: true, key: "w:" + w + ":" + compact(r.answer.n), label: r.answer.n, ...rarity(r.answer.t >= 4 ? (r.answer.c === 0 ? 3 : 2) : r.answer.t === 3 ? 1 : 0) };
    if (r.status === "ambiguous") return { ok: false, why: "Which one? Be more specific." };
    return { ok: false, why: "That doesn't fit this one." };
  }

  // ------------------------------------------------------------------------------------------- any anime (AniList)
  const net = { fetch: (...a) => window.fetch(...a) }; // tests swap this for a fake
  const MEDIA_FIELDS = "id popularity isAdult genres tags{name rank} startDate{year} synonyms title{romaji english native}";
  const CHAR_FIELDS = "id favourites gender name{full native alternative} media(sort:POPULARITY_DESC,perPage:8){nodes{isAdult startDate{year} genres tags{name rank} title{romaji english}}}";
  const query = (kind) => {
    const f = kind === "media" ? "media" : "characters", sel = kind === "media" ? MEDIA_FIELDS : CHAR_FIELDS;
    const sort = kind === "media" ? "POPULARITY_DESC" : "FAVOURITES_DESC";
    return "query($s:String){a:Page(perPage:10){r:" + f + "(search:$s){" + sel + "}} b:Page(perPage:8){r:" + f + "(search:$s,sort:[" + sort + "]){" + sel + "}}}";
  };

  async function search(kind, text) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 6000);
    try {
      const res = await net.fetch("https://graphql.anilist.co", {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query: query(kind), variables: { s: text } }), signal: ctl.signal,
      });
      if (res.status === 429) throw new Error("busy");
      if (!res.ok) throw new Error("lookup " + res.status);
      const data = (await res.json()).data;
      const all = new Map();
      [].concat(data.a.r, data.b.r).forEach((x) => all.set(x.id, x));
      return Array.from(all.values());
    } finally { clearTimeout(timer); }
  }

  const SEASON = /\s*(\(\d{4}\)|:?\s*(the )?final season|\s(\d+(st|nd|rd|th)|second|third) season|\sseason \d+|\spart \d+|\s(ii|iii|iv|v))\s*$/i;
  // the title without a subtitle or a season number, so "Attack on Titan Season 2" is still Attack on Titan
  function baseTitle(t) {
    let s = String(t || "").split(/: | - | -(?=[A-Z])/)[0];
    for (let i = 0; i < 3; i++) s = s.replace(SEASON, "");
    return s.trim() || String(t || "");
  }

  function forms(kind, x) {
    const out = [];
    if (kind === "media") {
      const t = x.title || {};
      [t.english, t.romaji].forEach((v) => {
        if (!v) return;
        out.push(v, baseTitle(v));
        const after = v.split(/: | - /).slice(1).join(" "); // "Kaguya-sama: Love is War" is Love is War to most people
        if (after && !/^(the )?(movie|final season|season|part|ova|special)/i.test(after)) out.push(after);
      });
      if (t.native) out.push(t.native);
      (x.synonyms || []).forEach((v) => out.push(v));
    } else {
      const n = x.name || {};
      if (n.full) {
        out.push(n.full);
        const parts = n.full.split(/\s+/);
        if (parts.length > 1) out.push(parts.slice().reverse().join(" "), ...parts.filter((p) => p.length >= 3));
      }
      (n.alternative || []).forEach((v) => v && out.push(v));
    }
    return out.map(compact).filter(Boolean);
  }

  // 0 = exactly a name of this one, 1 = a typo of one, null = not it
  function closeness(q, list) {
    if (list.indexOf(q) >= 0) return 0;
    const fix = (s) => s.replace(/ou/g, "o").replace(/uu/g, "u").replace(/oo/g, "o"); // gojou / gojo, yuuji / yuji
    const fq = fix(q);
    for (const f of list) {
      if (fix(f) === fq) return 0;
    }
    for (const f of list) {
      const longest = Math.max(f.length, q.length), max = longest < 5 ? 0 : longest < 8 ? 1 : longest < 13 ? 2 : 3;
      if (max && within(q, f, max)) return 1;
    }
    return null;
  }

  // edit distance (swapped letters count once) no bigger than `max`
  function within(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return false;
    let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
        cur[j] = v;
      }
      prev2 = prev; prev = cur;
    }
    return prev[b.length] <= max;
  }

  const fame = (kind, x) => (kind === "media" ? x.popularity : x.favourites) || 0;
  const titleOf = (kind, x) => (kind === "media" ? (x.title.english || x.title.romaji) : x.name.full) || "?";

  // picks the answer the player meant out of search results: the closest spelling that fits, then the best known
  function pick(prompt, typed, results) {
    const q = compact(typed);
    const found = results.filter((x) => !x.isAdult).map((x) => ({ x: x, d: closeness(q, forms(prompt.kind, x)) })).filter((e) => e.d !== null);
    if (!found.length) return null;
    const best = Math.min(...found.map((e) => e.d));
    const near = found.filter((e) => e.d === best).sort((a, b) => fame(prompt.kind, b.x) - fame(prompt.kind, a.x));
    const fits = near.find((e) => prompt.test(e.x));
    if (!fits) return { ok: false, why: titleOf(prompt.kind, near[0].x).slice(0, 60) + " doesn't fit this one." };
    const x = fits.x, label = titleOf(prompt.kind, x);
    if (prompt.kind === "char") return { ok: true, key: "c:" + x.id, label: label.slice(0, 90), ...rarity(under(fame("char", x), 15, 100, 500)) };
    const series = compact(baseTitle(x.title.english || x.title.romaji)).slice(0, 110);
    return { ok: true, key: "m:" + series, label: baseTitle(label).slice(0, 90), ...rarity(under(fame("media", x), 2500, 12000, 40000)) };
  }

  const NICKNAMES = {
    eva: "Neon Genesis Evangelion", evangelion: "Neon Genesis Evangelion", jojo: "JoJo's Bizarre Adventure", tensura: "That Time I Got Reincarnated as a Slime",
    loveiswar: "Kaguya-sama: Love is War", aot: "Attack on Titan", mha: "My Hero Academia", bnha: "My Hero Academia", hxh: "Hunter x Hunter", jjk: "Jujutsu Kaisen",
    opm: "One-Punch Man", sao: "Sword Art Online", csm: "Chainsaw Man", dbz: "Dragon Ball Z", fmab: "Fullmetal Alchemist: Brotherhood", fma: "Fullmetal Alchemist",
  };

  async function judgeAnime(id, typed) {
    const prompt = ANIME.get(id);
    if (!prompt) return { ok: false, why: "That doesn't fit this one." };
    if (prompt.kind === "media") typed = NICKNAMES[compact(typed)] || typed;
    // the search does not forgive typos, so when the whole text finds nothing, try its longest words, then a shorter start
    const words = norm(typed).split(" ").filter((w) => w.length >= 3).sort((a, b) => b.length - a.length);
    const tries = [typed.trim()].concat(words.slice(0, 2));
    if (words[0] && words[0].length > 5) tries.push(words[0].slice(0, 4));
    const seen = new Set();
    for (const t of tries) {
      if (seen.has(t.toLowerCase())) continue;
      seen.add(t.toLowerCase());
      let results;
      try { results = await search(prompt.kind, t); }
      catch (e) { return { ok: false, why: e.message === "busy" ? "Too many lookups, wait a few seconds." : "Couldn't check that, try again." }; }
      const got = pick(prompt, typed, results);
      if (got) return got;
    }
    return { ok: false, why: "Couldn't find that one. Check the spelling?" };
  }

  // resolves to { ok: true, key, label, rare } or { ok: false, why }
  async function judge(id, typed) {
    typed = String(typed || "").slice(0, 120);
    if (compact(typed).length < 1) return { ok: false, why: "Type an answer." };
    const [src, a, b] = String(id).split(":");
    try {
      if (src === "o" && WORLDS[a]) return await judgeOurs(a, b, typed);
      if (src === "a") return await judgeAnime(a, typed);
    } catch (e) { return { ok: false, why: "Couldn't check that, try again." }; }
    return { ok: false, why: "That doesn't fit this one." };
  }

  // gets a question's data ready before anyone types
  function prepare(id) {
    const [src, a] = String(id).split(":");
    return src === "o" && WORLDS[a] ? loadWorld(a).catch(() => {}) : Promise.resolve();
  }

  DOR.party = { categories: CATEGORIES, levels: LEVELS, units: units, pool: pool, deck: deck, describe: describe, judge: judge, prepare: prepare, pick: pick, baseTitle: baseTitle, prompts: ANIME, worlds: WORLDS, net: net };
})();
