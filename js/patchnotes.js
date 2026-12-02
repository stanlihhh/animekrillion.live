// patch notes (a little page icon, top left) and the replies inbox (a footer link that appears when the developer has
// answered one of this player's problem reports) to add notes, put a new entry at the top of notes
(function () {
  "use strict";
  const DOR = (window.DOR = window.DOR || {});

  const NOTES = [
    {
      date: "2 Dec 2026", title: "A new front page and Anime Wordle", items: [
        "The front page now lets you pick between Anime Krillion and the new Anime Wordle.",
        "Anime Wordle: find the mystery character in One Piece, Naruto or Bleach, with unlimited guesses.",
        "Wrong guesses sting and everything you get right dings.",
        "Stuck? A hint opens up after 8 wrong guesses, and there is a give up button. Very obscure characters are gone from the list.",
        "Characters now play along on the Anime Wordle boards, and the Anime Krillion ones are much easier to beat.",
        "A bulletin board on the front page, with a feedback button.",
        "Anime Wordle has a daily leaderboard: fewest guesses, then fastest time from your first guess.",
        "The front page shows the top players of both games.",
      ],
    },
    {
      date: "2 Dec 2026", title: "Scoring that listens to players", items: [
        "Starts 3 December.",
        "Points now start from how often an answer shows up in the story, then shift with what players actually pick. A big name nobody thinks of can pay well.",
        "Popular same day answers are cut less than before.",
        "Tell us how it feels with \"Report a problem\".",
      ],
    },
    {
      date: "1 Dec 2026", title: "A new menu and leaderboards from the menu", items: [
        "On a computer the menu is now a row of strips with the art of each world. Hover one to open it, click to play. Phones keep the list.",
        "New trophy button (top left, next to this one) opens the leaderboards from the menu, with a tab for every world.",
        "Click the top player bar to open them too.",
        "On the menu, the open strip now shows that world's top 5 for today.",
        "The result screen has the leaderboard beside your poster now, with your answers underneath and what other players said.",
        "More answers count now: modified souls like Kon, former Marines like Kuzan, Level 6 prisoners like Ace, Phantom Troupe as a group, and more.",
        "Copy result is the big button, and the copied text has a link back to the game. Save poster is the little arrow on the poster.",
        "Hundreds of new questions in every world, from \"a female Devil Fruit user\" to \"a Konoha shinobi who has died\", so the days feel fresh for a lot longer.",
        "A question never comes back within two days.",
      ],
    },
    {
      date: "30 Nov 2026 (update)", title: "Rivals and a top player", items: [
        "Characters from each series now play along on the leaderboards, so there is always someone to beat.",
        "The menu now shows the top player: the most points over every world, all time.",
        "Your own row on a leaderboard is now highlighted by who you are, not just by your name.",
      ],
    },
    {
      date: "30 Nov 2026", title: "Dragon Ball, Jujutsu Kaisen and a few fixes", items: [
        "New world: Dragon Ball (Dragon Radar). Follow a Dragon Ball up from Mount Paozu to Zeno's Palace.",
        "New world: Jujutsu Kaisen (Finger Descent). Sink Sukuna's finger from Jujutsu High to the Malevolent Shrine.",
        "Leaderboard names are now checked. Please keep them appropriate.",
        "You can now get a reply from the developer when you send a problem report. Look for \"Replies\" at the bottom of the page.",
        "This patch notes button.",
        "Better questions: weak or silly ones (tiny groups, loosely sorted lists) are being retired from 3 December, and new ones built from each character's own details, like grade, hair colour, or the arc they first appeared in.",
      ],
    },
    {
      date: "29 Nov 2026", title: "More questions and a new look", items: [
        "New world: Death Note (Kira's Descent).",
        "Over 100 new questions across every world, including \"names that start with...\" rounds. They start appearing from 3 December, so no one's current day changes.",
        "Every world and every menu is now pixel art, and the menus are full-screen scenes.",
        "Naruto is now a rise from the Hidden Leaf to the Infinite Tsukuyomi, Bleach is a Soul Reaper badge rising to the Royal Palace, and Hunter x Hunter is the Black Whale sailing to the Dark Continent.",
        "Faster, safer pages: fonts now load from this site, and the leaderboard has flood protection.",
      ],
    },
    {
      date: "Earlier", title: "Since launch", items: [
        "Naruto, Bleach and Hunter x Hunter worlds.",
        "Answers that lots of other players gave pay a little less, so copying the crowd costs you.",
        "A leaderboard for each world, and a \"Report a problem\" form.",
      ],
    },
  ];
  DOR.PATCH_NOTES = NOTES;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const seenKey = "dor:notesSeen", repKey = "dor:repliesSeen";
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };

  function build() {
    // --- the page icon, top left ---
    const btn = el("button", "notes-btn"); btn.type = "button"; btn.id = "btn-notes"; btn.setAttribute("aria-label", "Patch notes"); btn.title = "Patch notes";
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h9l5 5v15H6z" fill="currentColor" opacity=".18"/><path d="M6 2h9l5 5v15H6zM15 2v5h5M9 12h8M9 16h8M9 9h3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg><i class="notes-dot" hidden></i>'; // our own constant markup
    document.body.appendChild(btn);
    const dot = btn.querySelector(".notes-dot");
    const latest = NOTES[0].date;
    dot.hidden = read(seenKey, null) === latest;

    const dlg = el("dialog"); dlg.id = "dlg-notes"; dlg.setAttribute("aria-labelledby", "notes-title");
    dlg.append(el("h2", null, "Patch notes")); dlg.firstChild.id = "notes-title";
    const list = el("div", "notes-list");
    NOTES.forEach((n) => {
      const sec = el("section", "note"); const h = el("h3"); h.append(el("span", "nd", n.date), document.createTextNode(" " + n.title));
      const ul = el("ul"); n.items.forEach((t) => ul.append(el("li", null, t))); sec.append(h, ul); list.append(sec);
    });
    dlg.append(list);
    const form = el("form"); form.method = "dialog"; const ok = el("button", "btn primary", "Close"); form.append(ok); dlg.append(form);
    document.body.appendChild(dlg);
    btn.addEventListener("click", () => { dlg.showModal(); write(seenKey, latest); dot.hidden = true; });

    // --- replies from the developer ---
    const foot = document.querySelector(".foot p");
    if (!foot || !DOR.board || !DOR.board.enabled()) return;
    const wrap = el("span"); wrap.hidden = true; wrap.append(document.createTextNode(" · "));
    const link = el("button", "linkish", "Replies"); link.type = "button"; wrap.append(link); foot.append(wrap);
    const rd = el("dialog"); rd.id = "dlg-replies"; rd.setAttribute("aria-labelledby", "replies-title");
    const rh = el("h2", null, "Replies to your reports"); rh.id = "replies-title"; rd.append(rh);
    const rl = el("div", "notes-list"); rd.append(rl);
    const rf = el("form"); rf.method = "dialog"; rf.append(el("button", "btn primary", "Close")); rd.append(rf);
    document.body.appendChild(rd);
    let rows = [];
    function paint() {
      rl.textContent = "";
      rows.forEach((r) => {
        const sec = el("section", "note");
        const you = [r.prompt, r.typed, r.message].filter(Boolean).join(" · ").slice(0, 160);
        sec.append(el("p", "you", "You wrote: " + (you || "(a report)")), el("p", "reply", r.reply)); // always set as text, never as html
        rl.append(sec);
      });
    }
    link.addEventListener("click", () => { paint(); rd.showModal(); write(repKey, rows.map((r) => r.id)); link.textContent = "Replies"; });
    DOR.board.replies().then((got) => {
      rows = got; if (!rows.length) return;
      const seen = read(repKey, []), fresh = rows.filter((r) => seen.indexOf(r.id) < 0).length;
      wrap.hidden = false; link.textContent = fresh ? "Replies (" + fresh + " new)" : "Replies";
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
})();
