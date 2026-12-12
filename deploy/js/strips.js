// the accordion picker: strips side by side on a computer with a mouse, a plain list everywhere else (see worlds.css)
// used by the front page, the krillion world menu and the wordle world menu so they all feel the same
(function () {
  "use strict";
  const DOR = (window.DOR = window.DOR || {});
  const WIDE = window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 900px)");
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // box holds the strips, bgHost (optional) gets a dimmed page background that follows the open strip
  DOR.strips = function (box, bgHost) {
    box.textContent = "";
    if (bgHost) bgHost.textContent = "";
    const layers = {};
    const setBg = (id) => { Object.keys(layers).forEach((k) => layers[k].classList.toggle("on", k === id)); };

    // o: id, icon, name, series, blurb, status, done, banner (path without .png / .webp), pick()
    function add(o) {
      const b = el("button", "mode-card" + (o.done ? " done" : "")); b.type = "button"; b.dataset.mode = o.id;
      const img = el("img"); img.src = o.icon; img.alt = ""; img.width = 64; img.height = 64;
      const body = el("span", "mc-body");
      body.append(el("strong", null, o.name), el("span", "mc-series", o.series), el("span", "mc-blurb", o.blurb), el("span", "mc-status", o.status));
      const art = el("img", "mc-art"); art.alt = ""; art.src = o.banner + ".png"; art.width = 240; art.height = 126;
      // a short loop recorded from the world's own title scene, it plays while the strip is open (the still is the fallback)
      const anim = el("span", "mc-anim"); anim.setAttribute("aria-hidden", "true");
      const frames = el("i"); anim.append(frames);
      let bgFrames = null;
      if (bgHost) { const layer = el("span", "mb"); bgFrames = el("i"); layer.append(bgFrames); bgHost.append(layer); layers[o.id] = layer; }
      let loaded = false;
      b.loadSheet = () => {
        if (loaded) return; loaded = true;
        const sheet = new Image();
        sheet.onload = () => { const url = "url(" + sheet.src + ")"; frames.style.backgroundImage = url; if (bgFrames) bgFrames.style.backgroundImage = url; b.classList.add("animated"); };
        sheet.src = o.banner + ".webp";
      };
      b.append(art, anim, img, el("span", "mc-vname", o.vname || o.name), body, el("span", "mc-play", "Play"));
      b.open = () => {
        b.loadSheet(); if (b.onOpen) b.onOpen(); if (WIDE.matches) setBg(o.id);
        box.querySelectorAll(".mode-card.open").forEach((x) => x.classList.remove("open"));
        b.classList.add("open");
      };
      // a short pause before a strip opens, so the strips sliding under the mouse do not flicker between neighbours
      let timer = 0;
      b.addEventListener("mouseenter", () => { clearTimeout(timer); timer = setTimeout(b.open, 45); });
      b.addEventListener("mouseleave", () => clearTimeout(timer));
      b.addEventListener("focus", b.open);
      b.addEventListener("click", o.pick);
      // the top five on the open strip (wide screens only), rows: { rank, name, value, mine }
      const top = el("span", "mc-top"); top.setAttribute("aria-hidden", "true"); b.append(top);
      b.setTop = (title, rows) => {
        top.textContent = "";
        b.classList.toggle("has-top", !!(rows && rows.length));
        if (!rows || !rows.length) return;
        top.append(el("span", "mt-head", title));
        rows.slice(0, 5).forEach((r) => {
          const row = el("span", "mt-row" + (r.mine ? " me" : ""));
          row.append(el("b", null, r.rank), el("span", "mt-name", r.name), el("span", "mt-pts", r.value));
          top.append(row);
        });
      };
      box.append(b);
      return b;
    }

    // opens the strip picked last, else the first unfinished one, the other loops load a moment later
    function start(lastId) {
      const first = box.querySelector('.mode-card[data-mode="' + lastId + '"]') || box.querySelector(".mode-card:not(.done)") || box.firstElementChild;
      first.open();
      setTimeout(() => box.querySelectorAll(".mode-card").forEach((c) => c.loadSheet()), 2000);
    }

    return { add: add, start: start };
  };
  DOR.strips.wide = WIDE;
})();
