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
        how3: "The <b>rarer</b> your answer is, the more it's worth and the farther you go. Rarity is how often that character, place or thing shows up in the story.",
      },
      creditsHtml:
        'Unofficial fan project. Not affiliated with or endorsed by Shueisha, Toei Animation or Eiichiro Oda. One Piece is © Eiichiro Oda / Shueisha. ' +
        'Data from the <a href="https://onepiece.fandom.com" target="_blank" rel="noopener">One Piece Wiki</a> (CC-BY-SA), through chapter <span class="chap"></span>. ' +
        'The ship, the seabed and the sounds are original and made in the browser.',
    },
    {
      id: "naruto",
      name: "Leaf Ascent", // a placeholder name
      series: "Naruto",
      blurb: "Rise from the Hidden Leaf into the night sky: the rarer your answer, the higher you go, all the way to the Infinite Tsukuyomi.",
      dataFile: "data/naruto.js",
      theme: "naruto",
      dive: { stat: "Height reached", icon: "\ud83c\udf19", suffix: "high" },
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
        tagline: ["Seven questions. One answer each.", "The rarer your answer, the higher you rise."],
        voyage: "Rise", nextVoyage: "Next rise in", newVoyage: "A new rise is ready. Refresh to play it.",
        play: "Begin the rise", seeToday: "See today's rise", seeMy: "See my rise",
        nameEyebrow: "Your bounty is", namePlaceholder: "Your ninja name", namePost: "Enter the Bingo Book",
        nameHint: "Your name goes in the Bingo Book.",
        posterTop: "NINJA", posterTag: "listed in the Bingo Book for knowing the rarest secrets of the Hidden Leaf",
        logTitle: "Your rise", best: "Best bounty so far:", file: "bingo", streakIcon: "🍥",
        rewardWord: "bounty",
        how3: "The <b>rarer</b> your answer is, the more it's worth and the farther you go. Rarity is how often that character, place or thing shows up in the story.",
      },
      creditsHtml:
        'Unofficial fan project. Not affiliated with or endorsed by Shueisha, TV Tokyo, Pierrot or Masashi Kishimoto. Naruto is © Masashi Kishimoto / Shueisha. ' +
        'Data from <a href="https://naruto.fandom.com" target="_blank" rel="noopener">Narutopedia</a> (CC-BY-SA), counting <span class="chap"></span> chapter and episode synopses. ' +
        'The art and sounds are original and made in the browser.',
    },
    {
      id: "bleach",
      name: "Soul Ascent", // a placeholder name
      series: "Bleach",
      blurb: "Float a Soul Reaper badge up from Karakura Town through the realms to the Royal Palace: the rarer your answer, the higher you rise.",
      dataFile: "data/bleach.js",
      theme: "bleach",
      dive: { stat: "Height reached", icon: "\ud83d\udc80", suffix: "high" },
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
        tagline: ["Seven questions. One answer each.", "The rarer your answer, the higher you rise."],
        voyage: "Ascent", nextVoyage: "Next ascent in", newVoyage: "A new ascent is ready. Refresh to play it.",
        play: "Begin the ascent", seeToday: "See today's ascent", seeMy: "See my ascent",
        nameEyebrow: "Your reiatsu is worth", namePlaceholder: "Your Soul Reaper name", namePost: "Register with the Gotei 13",
        nameHint: "Your name goes on your Shinigami ID.",
        posterTop: "REAPER", posterTag: "registered by the Gotei 13 for knowing the rarest secrets of the Soul Society",
        logTitle: "Your ascent", best: "Best score so far:", file: "shinigami", streakIcon: "⚔",
        rewardWord: "reiatsu",
        how3: "The <b>rarer</b> your answer is, the more it's worth and the farther you go. Rarity is how often that character, place or thing shows up in the story.",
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
      blurb: "Ride the Black Whale out of Lake Mobius: the rarer your answer, the closer you sail to the Dark Continent.",
      dataFile: "data/hxh.js",
      theme: "hxh",
      dive: { stat: "Distance sailed", icon: "\ud83d\udc0b", suffix: "sailed" },
      audioStyle: "water",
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
        tagline: ["Seven questions. One answer each.", "The rarer your answer, the farther the whale sails."],
        voyage: "Hunt", nextVoyage: "Next hunt in", newVoyage: "A new hunt is ready. Refresh to play it.",
        play: "Board the Black Whale", seeToday: "See today's voyage", seeMy: "See my voyage",
        nameEyebrow: "Your reward is", namePlaceholder: "Your hunter name", namePost: "Claim my license",
        nameHint: "Your name goes on your Hunter License.",
        posterTop: "HUNTER", posterTag: "licensed to hunt the rarest things beyond the Dark Continent",
        logTitle: "Your voyage", best: "Best reward so far:", file: "license", streakIcon: "★",
        rewardWord: "reward",
        how3: "The <b>rarer</b> your answer is, the more it's worth and the farther you go. Rarity is how often that character, place or thing shows up in the story.",
      },
      creditsHtml:
        'Unofficial fan project. Not affiliated with or endorsed by Shueisha, Madhouse, Nippon Animation or Yoshihiro Togashi. Hunter × Hunter is © Yoshihiro Togashi / Shueisha. ' +
        'Data from <a href="https://hunterxhunter.fandom.com" target="_blank" rel="noopener">Hunterpedia</a> (CC-BY-SA), through chapter <span class="chap"></span>. ' +
        'The art and sounds are original and made in the browser.',
    },
    {
      id: "deathnote",
      name: "Kira's Descent", // a placeholder name
      series: "Death Note",
      blurb: "Drop a Death Note out of Tokyo's night: the rarer your answer, the deeper it falls, all the way to the King of Death.",
      dataFile: "data/deathnote.js",
      theme: "deathnote",
      dive: { stat: "Depth reached", icon: "\ud83c\udf4e", suffix: "deep" },
      audioStyle: "spirit",
      counts: { unit: "chapter and episode summaries", unit1: "summary", zero: "never named in a summary", deepCut: "Never named in a summary. Deep cut!" },
      icon: "logo-deathnote.svg",
      emoji: "📓",
      currency: { symbol: "¥", unit: "yen" },
      defaultName: "Nameless Detective",
      ranks: [
        [600, "God of the New World"], [480, "Kira's heir"], [360, "Task Force detective"],
        [240, "Wammy's House genius"], [120, "Kira supporter"], [0, "Innocent bystander"],
      ],
      text: {
        tagline: ["Seven questions. One name each.", "The rarer your answer, the deeper the notebook falls."],
        voyage: "Fall", nextVoyage: "Next fall in", newVoyage: "A new fall is ready. Refresh to play it.",
        play: "Drop the notebook", seeToday: "See today's fall", seeMy: "See my fall",
        nameEyebrow: "Your name in the notebook", namePlaceholder: "Write your name", namePost: "Write it down",
        nameHint: "Your name goes in the Death Note.",
        posterTop: "NOTE", posterTag: "written in the Death Note for knowing the rarest names of the Kira case",
        logTitle: "Your fall", best: "Best score so far:", file: "deathnote", streakIcon: "📓",
        rewardWord: "reward",
        how3: "The <b>rarer</b> your answer is, the more it's worth and the farther you go. Rarity is how often that character, place or thing shows up in the story.",
      },
      creditsHtml:
        'Unofficial fan project. Not affiliated with or endorsed by Shueisha, Madhouse, Nippon TV or Tsugumi Ohba and Takeshi Obata. Death Note is © Tsugumi Ohba / Takeshi Obata / Shueisha. ' +
        'Data from the <a href="https://deathnote.fandom.com" target="_blank" rel="noopener">Death Note Wiki</a> (CC-BY-SA), counting the plot summaries of <span class="chap"></span> chapters and episodes. ' +
        'The art and sounds are original and made in the browser.',
    },
    {
      id: "dragonball",
      name: "Dragon Radar", // a placeholder name
      series: "Dragon Ball",
      blurb: "Follow a Dragon Ball up from Mount Paozu through the otherworld to Zeno's Palace: the rarer your answer, the higher it floats.",
      dataFile: "data/dragonball.js",
      theme: "dragonball",
      dive: { stat: "Height reached", icon: "\ud83d\udc09", suffix: "high" },
      audioStyle: "gold",
      counts: { unit: "chapters", unit1: "chapter", zero: "never in a chapter's cast list", deepCut: "Never in a chapter's cast list. Deep cut!" },
      icon: "logo-dragonball.svg",
      emoji: "🐉",
      currency: { symbol: "Z", unit: "zeni" },
      defaultName: "Nameless Fighter",
      ranks: [
        [600, "Super Saiyan God"], [480, "Super Saiyan"], [360, "Z Fighter"],
        [240, "Tournament fighter"], [120, "Martial arts student"], [0, "Farmer"],
      ],
      text: {
        tagline: ["Seven questions. One answer each.", "The rarer your answer, the higher the ball floats."],
        voyage: "Hunt", nextVoyage: "Next hunt in", newVoyage: "A new hunt is ready. Refresh to play it.",
        play: "Start the hunt", seeToday: "See today's hunt", seeMy: "See my hunt",
        nameEyebrow: "Your power level is", namePlaceholder: "Your fighter name", namePost: "Enter the tournament",
        nameHint: "Your name goes on the tournament board.",
        posterTop: "FIGHTER", posterTag: "wished for by Shenron for knowing the rarest secrets of the Dragon Ball world",
        logTitle: "Your hunt", best: "Best power level so far:", file: "tournament", streakIcon: "🐉",
        rewardWord: "power",
        how3: "The <b>rarer</b> your answer is, the more it's worth and the farther you go. Rarity is how often that character, place or thing shows up in the story.",
      },
      creditsHtml:
        'Unofficial fan project. Not affiliated with or endorsed by Shueisha, Toei Animation or Akira Toriyama. Dragon Ball is © Bird Studio / Akira Toriyama / Shueisha / Toei Animation. ' +
        'Data from the <a href="https://dragonball.fandom.com" target="_blank" rel="noopener">Dragon Ball Wiki</a> (CC-BY-SA), counting the cast lists of <span class="chap"></span> manga chapters. ' +
        'The art and sounds are original and made in the browser.',
    },
    {
      id: "jjk",
      name: "Finger Descent", // a placeholder name
      series: "Jujutsu Kaisen",
      blurb: "Sink one of Sukuna's fingers through Shibuya and the domains to the Malevolent Shrine: the rarer your answer, the deeper it falls.",
      dataFile: "data/jjk.js",
      theme: "jjk",
      dive: { stat: "Depth reached", icon: "\u2620\ufe0f", suffix: "deep" },
      audioStyle: "spirit",
      counts: { unit: "chapter and episode summaries", unit1: "summary", zero: "never named in a summary", deepCut: "Never named in a summary. Deep cut!" },
      icon: "logo-jjk.svg",
      emoji: "👁️",
      currency: { symbol: "CE", unit: "cursed energy" },
      defaultName: "Nameless Sorcerer",
      ranks: [
        [600, "King of Curses"], [480, "Special Grade"], [360, "Grade 1 sorcerer"],
        [240, "Grade 2 sorcerer"], [120, "Grade 3 sorcerer"], [0, "Non-sorcerer"],
      ],
      text: {
        tagline: ["Seven questions. One answer each.", "The rarer your answer, the deeper the finger sinks."],
        voyage: "Descent", nextVoyage: "Next descent in", newVoyage: "A new descent is ready. Refresh to play it.",
        play: "Begin the descent", seeToday: "See today's descent", seeMy: "See my descent",
        nameEyebrow: "Your cursed energy is", namePlaceholder: "Your sorcerer name", namePost: "Register at Jujutsu High",
        nameHint: "Your name goes on the Jujutsu High roll.",
        posterTop: "CURSED", posterTag: "registered at Jujutsu High for knowing the rarest secrets of the curses",
        logTitle: "Your descent", best: "Best score so far:", file: "sorcerer", streakIcon: "👁",
        rewardWord: "energy",
        how3: "The <b>rarer</b> your answer is, the more it's worth and the farther you go. Rarity is how often that character, place or thing shows up in the story.",
      },
      creditsHtml:
        'Unofficial fan project. Not affiliated with or endorsed by Shueisha, MAPPA or Gege Akutami. Jujutsu Kaisen is © Gege Akutami / Shueisha / MAPPA. ' +
        'Data from the <a href="https://jujutsu-kaisen.fandom.com" target="_blank" rel="noopener">Jujutsu Kaisen Wiki</a> (CC-BY-SA), counting the plot summaries of <span class="chap"></span> chapters and episodes. ' +
        'The art and sounds are original and made in the browser.',
    },
  ];

  const byId = (id) => MODES.find((m) => m.id === id) || null;

  // saved-data keys one piece keeps its original keys, so nobody's streak or progress is lost; other worlds are prefixed
  const key = (mode, name) => (mode.id === "onepiece" ? "dor:" + name : "dor:" + mode.id + ":" + name);

  // loads a world's data file once resolves with the data, or rejects if the file is missing or malformed
  const loading = {};
  function loadFile(mode) {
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

  // the data file, then whatever the editor page has added on top (see live.js; a failure there leaves the file as it is)
  const loaded = {};
  function loadMode(mode) {
    if (loaded[mode.id]) return loaded[mode.id];
    const p = loadFile(mode).then((d) => (DOR.live ? DOR.live.apply(mode.id, d).then(() => d) : d));
    loaded[mode.id] = p;
    p.catch(() => { delete loaded[mode.id]; });
    return p;
  }

  // makes a world the active one: its name, ranks, emoji, default name and currency are what the rest of the code reads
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
  applyMode(MODES[0]); // one piece is the default world
})();
