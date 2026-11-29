/* The worlds you can play. Everything that differs between them lives here: the name, the currency, the words on
   the buttons and the poster, the rank titles, the credits, and which theme to paint.
   To add one: add an entry below, build its data (python -m tools.build_data <id>), and add its art/theme in CSS. */
(function () {
  const DOR = (window.DOR = window.DOR || {});

  const MODES = [
    {
      id: "onepiece",
      name: "All Blue Angler", // a placeholder name; the id stays "onepiece" so saved games, links and leaderboards keep working
      series: "One Piece",
      blurb: "Dive into the All Blue: the rarer your answer, the deeper you go.",
      dataFile: "data/onepiece.js",
      theme: "allblue",
      dive: { stat: "Depth reached", icon: "\ud83c\udf0a", suffix: "deep" },
      audioStyle: "water",
      counts: { unit: "chapters", unit1: "chapter", zero: "never in a chapter's cast list", deepCut: "Never in a chapter's cast list. Deep cut!" },
      icon: "logo-allblue.svg",
      emoji: "🎣",
      currency: { symbol: "฿", unit: "berries" },
      defaultName: "Nameless Pirate",
      ranks: [
        [600, "Sanji's dream come true"], [480, "Master of the All Blue"], [360, "Sea King slayer"],
        [240, "Seasoned angler"], [120, "Rookie with a rod"], [0, "Fell in the water"],
      ],
      text: {
        tagline: ["Seven questions. One catch each.", "The rarer your answer, the deeper you dive."],
        voyage: "Dive", nextVoyage: "Next dive in", newVoyage: "A new dive is ready. Refresh to play it.",
        play: "Start the dive", seeToday: "See today's dive", seeMy: "See my dive",
        nameEyebrow: "Your haul is worth", namePlaceholder: "Your pirate name", namePost: "Post my bounty",
        nameHint: "Your name goes on the wanted poster.",
        posterTop: "WANTED", posterTag: "for diving deepest into the All Blue",
        logTitle: "Your dive", best: "Best haul so far:", file: "bounty", streakIcon: "🎣",
        rewardWord: "bounty",
        how3: "The <b>rarer</b> your answer is, the deeper your line sinks into the sea, and the bigger the fish on your hook. A perfect day reaches 4,900 m, and past 3,500 m you find the All Blue itself. Rarity is how often that character or thing appears across the manga's chapters.",
      },
      creditsHtml:
        'Unofficial fan project. Not affiliated with or endorsed by Shueisha, Toei Animation or Eiichiro Oda. One Piece is © Eiichiro Oda / Shueisha. ' +
        'Data from the <a href="https://onepiece.fandom.com" target="_blank" rel="noopener">One Piece Wiki</a> (CC-BY-SA), through chapter <span class="chap"></span>. ' +
        'The ship, the seabed and the sounds are original and made in the browser.',
    },
    {
      id: "naruto",
      name: "Hokage Climb", // a placeholder name
      series: "Naruto",
      blurb: "Climb the cliffs above the Hidden Leaf: the rarer your answer, the higher you leap.",
      dataFile: "data/naruto.js",
      theme: "naruto",
      dive: { stat: "Height reached", icon: "\u26f0\ufe0f", suffix: "high" },
      audioStyle: "scroll",
      counts: { unit: "chapter and episode synopses", unit1: "synopsis", zero: "never named in a synopsis", deepCut: "Never named in a synopsis. Deep cut!" },
      icon: "logo-naruto.svg",
      emoji: "🍥",
      currency: { symbol: "Ryō", unit: "ryō" },
      defaultName: "Nameless Ninja",
      ranks: [
        [600, "Hokage material"], [480, "Kage-level shinobi"], [360, "Elite Jōnin"],
        [240, "Chūnin material"], [120, "Fresh Genin"], [0, "Academy dropout"],
      ],
      text: {
        tagline: ["Seven questions. One answer each.", "The rarer your answer, the higher you climb."],
        voyage: "Climb", nextVoyage: "Next climb in", newVoyage: "A new climb is ready. Refresh to play it.",
        play: "Start climbing", seeToday: "See today's climb", seeMy: "See my climb",
        nameEyebrow: "Your bounty is", namePlaceholder: "Your ninja name", namePost: "Enter the Bingo Book",
        nameHint: "Your name goes in the Bingo Book.",
        posterTop: "NINJA", posterTag: "listed in the Bingo Book for knowing the rarest secrets of the Hidden Leaf",
        logTitle: "Your climb", best: "Best bounty so far:", file: "bingo", streakIcon: "🍥",
        rewardWord: "bounty",
        how3: "The <b>rarer</b> your answer is, the higher you climb above the Hidden Leaf, and the more scrolls you carry. A perfect day reaches 4,900 m, and past 3,500 m you reach the sunrise summit. Rarity is how many of the manga's 701 chapter synopses and the anime's 720 episode synopses name that character, jutsu, tool or place.",
      },
      creditsHtml:
        'Unofficial fan project. Not affiliated with or endorsed by Shueisha, TV Tokyo, Pierrot or Masashi Kishimoto. Naruto is © Masashi Kishimoto / Shueisha. ' +
        'Data from <a href="https://naruto.fandom.com" target="_blank" rel="noopener">Narutopedia</a> (CC-BY-SA), counting <span class="chap"></span> chapter and episode synopses. ' +
        'The art and sounds are original and made in the browser.',
    },
    {
      id: "bleach",
      name: "Shunpo Run", // a placeholder name
      series: "Bleach",
      blurb: "Flash-step from Karakura Town to Las Noches: the rarer your answer, the farther you run.",
      dataFile: "data/bleach.js",
      theme: "bleach",
      dive: { stat: "Distance run", icon: "\ud83d\udca8", suffix: "run" },
      audioStyle: "spirit",
      counts: { unit: "episodes", unit1: "episode", zero: "never in an episode's cast list", deepCut: "Never in an episode's cast list. Deep cut!" },
      icon: "logo-bleach.svg",
      emoji: "⚔️",
      currency: { symbol: "Kan", unit: "kan" },
      defaultName: "Nameless Soul",
      ranks: [
        [600, "Soul King's equal"], [480, "Captain-class reiatsu"], [360, "Lieutenant-class"],
        [240, "Seated officer"], [120, "Academy graduate"], [0, "Lost soul"],
      ],
      text: {
        tagline: ["Seven questions. One answer each.", "The rarer your answer, the farther you run."],
        voyage: "Run", nextVoyage: "Next run in", newVoyage: "A new run is ready. Refresh to play it.",
        play: "Begin the run", seeToday: "See today's run", seeMy: "See my run",
        nameEyebrow: "Your reiatsu is worth", namePlaceholder: "Your Soul Reaper name", namePost: "Register with the Gotei 13",
        nameHint: "Your name goes on your Shinigami ID.",
        posterTop: "REAPER", posterTag: "registered by the Gotei 13 for knowing the rarest secrets of the Soul Society",
        logTitle: "Your run", best: "Best score so far:", file: "shinigami", streakIcon: "⚔",
        rewardWord: "reiatsu",
        how3: "The <b>rarer</b> your answer is, the farther you flash-step, from Karakura Town through the Dangai and the Soul Society to Hueco Mundo, and the more fearsome the hollow mask you leave behind. A perfect day reaches 4,900 m, and past 4,200 m you stand before Las Noches. Rarity is how many of the anime's 416 episodes list that character, or mention that technique, item or place.",
      },
      creditsHtml:
        'Unofficial fan project. Not affiliated with or endorsed by Shueisha, TV Tokyo, Pierrot or Tite Kubo. Bleach is © Tite Kubo / Shueisha. ' +
        'Data from the <a href="https://bleach.fandom.com" target="_blank" rel="noopener">Bleach Wiki</a> (CC-BY-SA), counting the casts of the anime\'s <span class="chap"></span> episodes. ' +
        'The art and sounds are original and made in the browser.',
    },
    {
      id: "hxh",
      name: "Black Whale Hunt",
      series: "Hunter x Hunter",
      blurb: "Hunt the rarest answers on the way to the Dark Continent.",
      dataFile: "data/hxh.js",
      theme: "dark",
      counts: { unit: "chapters", unit1: "chapter", zero: "never in a chapter's cast list", deepCut: "Never in a chapter's cast list. Deep cut!" },
      icon: "logo-hxh.svg",
      emoji: "🐋",
      currency: { symbol: "J", unit: "Jenny" },
      defaultName: "Nameless Hunter",
      ranks: [
        [600, "Chairman material"], [480, "Star Hunter"], [360, "Pro Hunter"],
        [240, "Rookie Hunter"], [120, "Exam survivor"], [0, "Failed the Exam"],
      ],
      text: {
        tagline: ["Seven questions. One answer each.", "The rarer your answer, the greater your reward."],
        voyage: "Hunt", nextVoyage: "Next hunt in", newVoyage: "A new hunt is ready. Refresh to play it.",
        play: "Board the Black Whale", seeToday: "See today's reward", seeMy: "See my reward",
        nameEyebrow: "Your reward is", namePlaceholder: "Your hunter name", namePost: "Claim my license",
        nameHint: "Your name goes on your Hunter License.",
        posterTop: "HUNTER", posterTag: "licensed to hunt the rarest things beyond the Dark Continent",
        logTitle: "Your hunt", best: "Best reward so far:", file: "license", streakIcon: "★",
        rewardWord: "reward",
        how3: "The <b>rarer</b> your answer is, the more it's worth, and the more treasure fills the vault. Rarity is how often that character or thing appears across the manga's chapters.",
      },
      creditsHtml:
        'Unofficial fan project. Not affiliated with or endorsed by Shueisha, Madhouse, Nippon Animation or Yoshihiro Togashi. Hunter × Hunter is © Yoshihiro Togashi / Shueisha. ' +
        'Data from <a href="https://hunterxhunter.fandom.com" target="_blank" rel="noopener">Hunterpedia</a> (CC-BY-SA), through chapter <span class="chap"></span>. ' +
        'The art, vault and sounds are original and made in the browser.',
    },
  ];

  const byId = (id) => MODES.find((m) => m.id === id) || null;

  // Saved-data keys. One Piece keeps its original keys, so nobody's streak or progress is lost; other worlds are prefixed.
  const key = (mode, name) => (mode.id === "onepiece" ? "dor:" + name : "dor:" + mode.id + ":" + name);

  // Loads a world's data file once. Resolves with the data, or rejects if the file is missing or malformed.
  const loading = {};
  function loadMode(mode) {
    const have = () => (window.DOR_DATASETS || {})[mode.id];
    if (have()) return Promise.resolve(have());
    if (loading[mode.id]) return loading[mode.id];
    loading[mode.id] = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = mode.dataFile;
      s.onload = () => (have() ? resolve(have()) : reject(new Error("data missing for " + mode.id)));
      s.onerror = () => { delete loading[mode.id]; reject(new Error("could not load " + mode.dataFile)); };
      document.head.append(s);
    });
    return loading[mode.id];
  }

  // Makes a world the active one: its name, ranks, emoji, default name and currency are what the rest of the code reads.
  function applyMode(mode) {
    const C = DOR.CONFIG;
    C.GAME_NAME = mode.name; C.RANKS = mode.ranks; C.DEFAULT_NAME = mode.defaultName; C.EMOJI = mode.emoji;
    DOR.currency.symbol = mode.currency.symbol;
  }

  DOR.MODES = MODES;
  DOR.applyMode = applyMode;
  DOR.modeById = byId;
  DOR.modeKey = key;
  DOR.loadMode = loadMode;
  DOR.currency = { symbol: MODES[0].currency.symbol };
  applyMode(MODES[0]); // One Piece is the default world
})();
