/* Two scenes in one file. The treasure vault (Hunter x Hunter, and the old gold look): a pixel-art stone cellar that starts bare and fills with treasure as you answer.
   The dive (the All Blue): a vertical ocean your line sinks into, deeper with every answer. See "the dive" below.
   Each of the 7 prompts owns a station (chest, shelf or floor heap). A strong answer fills its station
   with coins and gems; the strongest also add a devil fruit.
   Part 1 is pure and tested (makeHeap, coinX, vault, fillLevel). Part 2 paints it on low-resolution canvases that
   the browser scales up with hard pixel edges. */
(function () {
  const DOR = (window.DOR = window.DOR || {});

  // ---------------- pile (pure) ----------------
  // Each coin rests on the surface profile (a squashed disc, so coins overlap like a real heap), is nudged by a
  // small deterministic scatter, then rolls downhill while the slope is steep, which builds a mound, not a tower.
  // Heights are measured upward from the pile's base line.
  function makeHeap(width, r, stepArg) {
    const step = stepArg || 2, cols = Math.ceil(width / step) + 1, h = new Float32Array(cols), squash = 0.55, ROLL = 0.12;
    const restY = (x) => {
      let m = 0;
      for (let c = Math.max(0, Math.floor((x - r) / step)); c <= Math.min(cols - 1, Math.ceil((x + r) / step)); c++) {
        const dx = c * step - x;
        if (Math.abs(dx) > r) continue;
        const v = h[c] + squash * Math.sqrt(r * r - dx * dx);
        if (v > m) m = v;
      }
      return Math.max(m, squash * r);
    };
    return {
      width: width, r: r, count: 0, heights: h, step: step,
      drop(x) {
        const jitter = (((this.count * 2654435761) >>> 0) % 1000) / 1000 - 0.5;
        x = Math.max(r, Math.min(width - r, x + jitter * 3.2 * r));
        let y = restY(x);
        for (let it = 0; it < 80; it++) {
          const xl = Math.max(r, x - r * 0.5), xr = Math.min(width - r, x + r * 0.5);
          const yl = restY(xl), yr = restY(xr);
          const dl = (y - yl) / (r * 0.5), dr = (y - yr) / (r * 0.5);
          if (dl > ROLL && dl >= dr && xl < x) { x = xl; y = yl; }
          else if (dr > ROLL && xr > x) { x = xr; y = yr; }
          else break;
        }
        for (let cx = x - r; cx <= x + r; cx += step) {
          const c = Math.round(cx / step);
          if (c < 0 || c >= cols) continue;
          const dx = (cx - x) / r;
          const hh = y + Math.sqrt(Math.max(0, 1 - dx * dx)) * r * squash;
          if (hh > h[c]) h[c] = hh;
        }
        this.count++;
        return { x: x, y: y };
      },
      topAt(x) {
        const c = Math.max(0, Math.min(cols - 1, Math.round(x / step)));
        let m = 0;
        for (let i = Math.max(0, c - 2); i <= Math.min(cols - 1, c + 2); i++) if (h[i] > m) m = h[i];
        return m;
      },
    };
  }
  // Where coin number k is aimed (deterministic, so a reloaded game rebuilds the identical pile).
  const coinX = (k, width) => width / 2 + (DOR.mulberry32(k * 7919 + 13)() - 0.5) * width * 0.5;
  DOR.makeHeap = makeHeap;
  DOR.coinX = coinX;

  // How full a station gets for an answer that earned `coins` coins (the top tier fills it completely).
  const fillLevel = (coins) => Math.min(1, (coins || 0) / 20);
  DOR.fillLevel = fillLevel;

  // The vault's layout in logical pixels, for a room lw x lh. Seven stations in prompt order, left to right:
  // chest, wall shelf, floor heap, pedestal chest, floor heap, wall shelf, chest.
  function vault(lw, lh) {
    const fy = Math.round(lh * 0.68); // where the back wall meets the floor
    const u = Math.max(12, Math.min(34, lw * 0.09));
    const yF = lh - 5, yB = Math.round(fy + (lh - fy) * 0.42);
    const fx = [0.15, 0.27, 0.38, 0.5, 0.62, 0.73, 0.85];
    const spec = [["chest", 0], ["shelf", 2], ["heap", 0], ["chest", 1], ["heap", 0], ["shelf", 2], ["chest", 0]];
    const stations = spec.map((sp, i) => {
      const type = sp[0], row = sp[1], x = Math.round(lw * fx[i]);
      if (type === "chest") { const w = Math.round(u * (row ? 1.35 : 1.7)); return { type: type, row: row, x: x, y: row ? yB : yF, w: w, h: Math.round(w * 0.5) }; }
      if (type === "heap") { const w = Math.round(u * 2.3); return { type: type, row: row, x: x, y: yF, w: w, h: Math.round(w * 0.45) }; }
      return { type: type, row: row, x: x, y: fy - 3, w: Math.round(u * 1.5), h: Math.round(u * 1.9) };
    });
    return { fy: fy, stations: stations };
  }
  DOR.vault = vault;

  // ---------------- painting ----------------
  const GEMS = ["#e0334a", "#2fbf71", "#3b82f6", "#f472b6", "#22d3ee", "#a855f7"];
  const COIN = ["#f2b90f", "#e9a90b", "#fbd23a"];
  const FRUIT_COLORS = [["#9b59b6", "#5b2c7a"], ["#f39c12", "#a65f00"], ["#2ecc71", "#17703c"], ["#1abc9c", "#0b6b5a"]];
  const FRUIT_MASK = [
    "....g....", "...gg....", "..PPPPP..", ".PPPPPPP.", "PPPsPPPPP", "PPsPsPPPP",
    "PPPsPPPPP", "PPPPPPsPP", ".PPPPsPP.", "..PPPPP..", "...PPP...",
  ];

  // Two looks for the same room. "sea" is the One Piece treasure vault; "dark" is the cooler Hunter x Hunter one,
  // with violet torchlight and Greed Island cards, Jenny and cash bundles for loot.
  const THEMES = {
    sea: {
      loot: "gold", wallBase: "#3f3328", bricks: ["#5d4d3b", "#66553f", "#54463a", "#6e5c45", "#4e4033"],
      archOut: "#2a190c", archMid: "#8a5a30", archHi: "#b07a4a",
      pillar: "#7d776b", pillarLight: "#a39d8f", pillarDark: "#4f4a42", cap: "#8b8578", capShadow: "#3d3a34", base: "#8b8578", baseLight: "#b3ad9f",
      doorFrame: "#9a8f7a", doorDark: "#100b07", doorInner: "#1c140d",
      floorBase: "#4a443b", tiles: ["#6a6256", "#5f574c", "#736a5d", "#665e52"],
      flame: ["#ff7a1a", "#ffd34d", "#ff9d2e"], glow: "255,170,70", glowEdge: "255,140,40", stationGlow: "255,205,90", stationEdge: "255,170,40",
      vignette: 0.45,
    },
    dark: {
      loot: "cards", wallBase: "#232838", bricks: ["#3d4358", "#444b63", "#363c50", "#4b526b", "#30364a"],
      archOut: "#10142a", archMid: "#3b4876", archHi: "#6f82c4",
      pillar: "#5b6076", pillarLight: "#868cab", pillarDark: "#363a4e", cap: "#6a7090", capShadow: "#262a3c", base: "#6a7090", baseLight: "#8f95b5",
      doorFrame: "#6b7191", doorDark: "#06070f", doorInner: "#0c0e1c",
      floorBase: "#2f3345", tiles: ["#4a4f63", "#434759", "#515670", "#3d4254"],
      flame: ["#7a5cff", "#c6b8ff", "#9bf6ff"], glow: "130,110,255", glowEdge: "110,90,240", stationGlow: "170,150,255", stationEdge: "130,110,255",
      vignette: 0.55,
    },
    // The All Blue is not a room but a dive (see "the dive" below): no walls or stations, so only the flags live here.
    allblue: { dive: true, journey: "dive", loot: "fish" },
    // Naruto climbs the cliffs above the Hidden Leaf towards sunrise; Bleach runs across the worlds to Las Noches.
    // Their scenery lives in journeys.js and registers itself in DOR.sceneKit.journeys.
    naruto: { dive: true, smooth: true, pixel: true, journey: "climb", loot: "scroll" },
    bleach: { dive: true, smooth: true, pixel: true, journey: "rise", loot: "mask" },
    hxh: { dive: true, smooth: true, pixel: true, journey: "sail", loot: "cards" },
    deathnote: { dive: true, smooth: true, pixel: true, journey: "fall", loot: "apple" },
    dragonball: { dive: true, smooth: true, pixel: true, journey: "ascend", loot: "ball" },
    jjk: { dive: true, smooth: true, pixel: true, journey: "descend", loot: "flame" },
    // "pixel: true" draws the illustrated painter at full size and then squeezes it into a chunky, dithered, limited-colour pixel picture.
  };
  const P = () => THEMES[S.theme] || THEMES.sea;
  const CARDS = ["#e63946", "#3a86ff", "#2a9d8f", "#f4a261", "#9b5de5"];

  const S = {
    theme: "sea", scene: null, fx: null, ctx: null, fxctx: null, px: 4, lw: 0, lh: 0, fy: 0, st: [], layers: {},
    spec: [], coins: [], sparks: [], fruits: [], glow: [], raf: 0, mode: "sea", reduce: false, ready: false, t0: 0,
  };

  function mk(w, h) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const x = c.getContext("2d");
    x.imageSmoothingEnabled = false;
    return { c: c, x: x };
  }
  const R = (x, c, X, Y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(X), Math.round(Y), w, h); };

  function microCoin(c, x, y, k) {
    const X = Math.round(x) - 1, Y = Math.round(y) - 1;
    if (k % 9 === 4) { // every ninth item is a gem (an aura orb in the dark theme)
      const col = GEMS[Math.floor(k / 9) % GEMS.length];
      R(0, c, X, Y, 3, 3, col); R(0, c, X, Y, 1, 1, "#ffffff"); R(0, c, X + 2, Y + 2, 1, 1, "rgba(0,0,0,.35)");
      return;
    }
    if (P().loot === "cards" && k % 3 !== 0) { // Greed Island cards, in rank colours
      R(0, c, X, Y, 3, 3, CARDS[k % CARDS.length]); R(0, c, X, Y, 3, 1, "#ffffffcc"); R(0, c, X + 2, Y + 1, 1, 2, "rgba(0,0,0,.4)");
      return;
    }
    R(0, c, X, Y, 3, 3, COIN[k % 3]); R(0, c, X, Y, 2, 1, "#fff3a8"); R(0, c, X + 2, Y + 2, 1, 1, "#a26a00");
  }

  function bar(c, x, y, k) { // a gold bar (a banded bundle of banknotes in the dark theme, a big fish in the All Blue), 7x3
    if (P().loot === "cards") {
      R(0, c, x, y, 7, 3, "#3f9b5a"); R(0, c, x, y, 7, 1, "#7fd69a"); R(0, c, x + 3, y, 1, 3, "#e8e2b8"); R(0, c, x + 6, y + 1, 1, 2, "#256a3a");
      return;
    }
    R(0, c, x, y, 7, 3, "#d79a0a"); R(0, c, x, y, 7, 1, "#ffe27a"); R(0, c, x + 6, y + 1, 1, 2, "#8f5c00");
    if (k % 3 === 1) R(0, c, x + 2, y + 1, 2, 1, "#fff3a8");
  }

  function drawMask(c, mask, col, x, y) {
    mask.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === ".") continue;
        const empty = (a, b) => !mask[b] || !mask[b][a] || mask[b][a] === ".";
        const edge = ch !== "g" && (empty(i - 1, j) || empty(i + 1, j) || empty(i, j - 1) || empty(i, j + 1));
        R(0, c, x + i, y + j, 1, 1, ch === "g" ? "#3d9d2a" : edge ? "#2b1a0e" : ch === "s" ? col[1] : col[0]);
        if (ch === "P" && i < 3 && j > 2 && j < 5) R(0, c, x + i, y + j, 1, 1, "#ffffffaa");
      }
    });
  }

  // ----- the room: bricks, arches, pillars, a doorway and a flagstone floor -----
  function paintRoom(c, lw, lh, fy) {
    const T = P(), rnd = DOR.mulberry32(77);
    R(0, c, 0, 0, lw, lh, T.wallBase);
    for (let y = 0, r = 0; y < fy + 2; y += 6, r++) {
      let x = -((r % 2) * 7);
      while (x < lw) {
        const w = 10 + Math.floor(rnd() * 9);
        R(0, c, x + 1, y + 1, w - 1, 5, T.bricks[Math.floor(rnd() * T.bricks.length)]);
        R(0, c, x + 1, y + 1, w - 1, 1, "rgba(255,230,190,.08)");
        x += w;
      }
    }
    const nb = lw >= 220 ? 3 : 2, bw = lw / nb, pw = Math.max(7, Math.round(lw * 0.05)), spring = Math.round(fy * 0.5);
    const g = c.createLinearGradient(0, 0, 0, spring + 6); g.addColorStop(0, "rgba(10,6,3,.78)"); g.addColorStop(1, "rgba(10,6,3,0)");
    c.fillStyle = g; c.fillRect(0, 0, lw, spring + 6);
    for (let k = 0; k < nb; k++) { // arches
      const cx = (k + 0.5) * bw, Rr = bw / 2 - pw / 2;
      c.save(); c.lineCap = "butt";
      c.strokeStyle = T.archOut; c.lineWidth = 8; c.beginPath(); c.arc(cx, spring, Rr - 3.5, Math.PI, 0); c.stroke();
      c.strokeStyle = T.archMid; c.lineWidth = 5; c.beginPath(); c.arc(cx, spring, Rr - 3.5, Math.PI, 0); c.stroke();
      c.strokeStyle = T.archHi; c.lineWidth = 1; c.beginPath(); c.arc(cx, spring, Rr - 5.5, Math.PI, 0); c.stroke();
      c.restore();
    }
    for (let k = 0; k <= nb; k++) { // pillars
      const x = Math.round(k * bw - pw / 2), top = spring - 4;
      R(0, c, x, top, pw, fy + 4 - top, T.pillar); R(0, c, x, top, 1, fy + 4 - top, T.pillarLight); R(0, c, x + pw - 2, top, 2, fy + 4 - top, T.pillarDark);
      R(0, c, x - 2, top, pw + 4, 4, T.cap); R(0, c, x - 2, top + 3, pw + 4, 1, T.capShadow);
      R(0, c, x - 2, fy, pw + 4, 5, T.base); R(0, c, x - 2, fy, pw + 4, 1, T.baseLight);
    }
    if (nb === 3) { // a doorway in the middle bay, when there is room for one
      const cx = Math.round(1.5 * bw), dw = Math.round(bw * 0.34), top = fy - Math.round(dw * 1.35);
      R(0, c, cx - dw / 2 - 3, top - 3, dw + 6, fy - top + 5, T.doorFrame);
      c.fillStyle = T.doorFrame; c.beginPath(); c.arc(cx, top, dw / 2 + 3, Math.PI, 0); c.fill();
      c.fillStyle = T.doorDark; c.fillRect(cx - dw / 2, top, dw, fy - top + 2); c.beginPath(); c.arc(cx, top, dw / 2, Math.PI, 0); c.fill();
      c.fillStyle = T.doorInner; c.fillRect(cx - dw / 2 + 3, top + 4, dw - 6, fy - top - 2);
    }
    R(0, c, 0, fy, lw, lh - fy, T.floorBase); // the flagstone floor
    for (let y = fy, r = 0; y < lh; r++) {
      const rh = Math.round(4 + (y - fy) * 0.12), tw = Math.round(14 + (y - fy) * 0.55);
      let x = -((r % 2) * Math.round(tw / 2));
      while (x < lw) {
        R(0, c, x + 1, y + 1, tw - 1, rh - 1, T.tiles[Math.floor(rnd() * T.tiles.length)]);
        R(0, c, x + 1, y + 1, tw - 1, 1, "rgba(255,240,210,.1)");
        x += tw;
      }
      y += rh;
    }
    const fg = c.createLinearGradient(0, fy, 0, fy + 8); fg.addColorStop(0, "rgba(0,0,0,.55)"); fg.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = fg; c.fillRect(0, fy, lw, 8);
    return { nb: nb, bw: bw, pw: pw, spring: spring };
  }

  // ----- station furniture -----
  function paintStationBack(c, s) {
    if (s.type === "heap") { c.fillStyle = "rgba(0,0,0,.28)"; c.beginPath(); c.ellipse(s.x, s.y + 1, s.w * 0.55, 2.5, 0, 0, 7); c.fill(); return; }
    if (s.type === "chest") {
      const x0 = s.x - Math.floor(s.w / 2), top = s.y - s.h;
      if (s.row === 1) { // a stone pedestal under the back chest
        R(0, c, x0 - 3, s.y, s.w + 6, 6, "#7d776b"); R(0, c, x0 - 3, s.y, s.w + 6, 1, "#b3ad9f"); R(0, c, x0 - 3, s.y + 5, s.w + 6, 1, "#3d3a34");
      } else { c.fillStyle = "rgba(0,0,0,.3)"; c.beginPath(); c.ellipse(s.x, s.y + 1, s.w * 0.62, 2.8, 0, 0, 7); c.fill(); }
      const lidH = Math.round(s.h * 0.95);
      R(0, c, x0 + 1, top - lidH + Math.round(s.h * 0.5), s.w - 2, lidH, "#4a2c15");           // the raised lid
      R(0, c, x0 + 1, top - lidH + Math.round(s.h * 0.5), s.w - 2, 1, "#8a5a30");
      R(0, c, x0 + 3, top - lidH + Math.round(s.h * 0.5) + 2, s.w - 6, lidH - 3, "#2e1a0b");  // its dark inside
      R(0, c, x0 + Math.round(s.w * 0.22), top - lidH + Math.round(s.h * 0.5), 2, lidH, "#8f8f9a"); R(0, c, x0 + Math.round(s.w * 0.74), top - lidH + Math.round(s.h * 0.5), 2, lidH, "#8f8f9a");
      R(0, c, x0 + 1, top + Math.round(s.h * 0.5) - 1, s.w - 2, Math.round(s.h * 0.55), "#150c06"); // dark interior
      return;
    }
    // a wall shelf: a stone alcove with planks
    const x0 = s.x - Math.floor(s.w / 2), top = s.y - s.h;
    R(0, c, x0 - 2, top - 2, s.w + 4, s.h + 3, "#8b8578"); R(0, c, x0 - 2, top - 2, s.w + 4, 1, "#b3ad9f");
    R(0, c, x0, top, s.w, s.h, "#1b120a");
    [0.36, 0.7].forEach((f) => { const py = s.y - Math.round(s.h * f); R(0, c, x0, py, s.w, 2, "#6b4423"); R(0, c, x0, py + 2, s.w, 1, "#2a170a"); });
    R(0, c, x0, s.y - 2, s.w, 2, "#6b4423");
  }

  function paintStationFront(c, s) {
    if (s.type !== "chest") return;
    const x0 = s.x - Math.floor(s.w / 2), py = s.y - Math.round(s.h * 0.4), ph = Math.round(s.h * 0.4);
    R(0, c, x0, py, s.w, ph, "#7a4a22"); R(0, c, x0, py, s.w, 1, "#b0773a");
    for (let i = 1; i < 3; i++) R(0, c, x0, py + Math.round((ph * i) / 3), s.w, 1, "#4a2c12");
    R(0, c, x0, py, 1, ph, "#2a170a"); R(0, c, x0 + s.w - 1, py, 1, ph, "#2a170a"); R(0, c, x0, s.y - 1, s.w, 1, "#2a170a");
    R(0, c, x0 - 1, py - 1, s.w + 2, 2, "#a8a8b4"); // iron rim
    R(0, c, x0 + 2, py, 2, ph, "#8f8f9a"); R(0, c, x0 + s.w - 4, py, 2, ph, "#8f8f9a");
    R(0, c, s.x - 2, py + 1, 4, 4, "#e3bb52"); R(0, c, s.x - 1, py + 2, 1, 2, "#3b2406");
  }

  // ----- targets: how much goes where for a given fill level -----
  function targets(s, level) {
    if (s.type === "chest") return { inner: Math.round(level * 0.045 * Math.pow(s.w * 0.78, 2)), spill: Math.round((Math.max(0, level - 0.4) / 0.6) * 0.03 * s.w * s.w), bars: 0 };
    if (s.type === "heap") return { inner: 0, spill: Math.round(level * 0.04 * s.w * s.w), bars: 0 };
    return { inner: 0, spill: 0, bars: Math.round(level * 12) };
  }
  function heapGeom(s) { // where each station's heaps live, in logical pixels
    if (s.type === "chest") {
      const iw = Math.max(8, s.w - 6);
      return {
        inner: { x0: s.x - iw / 2, base: s.y - Math.round(s.h * 0.34), w: iw },
        spill: { x0: s.x - s.w * 0.6, base: s.y - 1, w: Math.round(s.w * 1.2) },
      };
    }
    return { inner: null, spill: { x0: s.x - s.w / 2, base: s.y - 1, w: s.w } };
  }

  function barSpot(s, k) { // bar k sits left to right, bottom shelf first
    const x0 = s.x - Math.floor(s.w / 2), per = Math.max(1, Math.floor((s.w - 1) / 8)), row = Math.floor(k / per), col = k % per;
    const ys = [s.y - 5, s.y - Math.round(s.h * 0.36) - 4, s.y - Math.round(s.h * 0.7) - 4];
    return { x: x0 + 1 + col * 8, y: ys[row % 3] };
  }

  function buildStations(spec) {
    const v = vault(S.lw, S.lh);
    S.fy = v.fy;
    S.st = v.stations.map((s, i) => {
      const sp = spec[i], level = sp ? fillLevel(sp.coins) : 0, g = heapGeom(s), tg = targets(s, level);
      return {
        s: s, i: i, level: level, tg: tg, geom: g, fruit: sp ? sp.fruit : 0, tier: -1,
        inner: g.inner ? makeHeap(g.inner.w, 1.6, 1) : null, spill: g.spill ? makeHeap(g.spill.w, 1.6, 1) : null,
        nInner: 0, nSpill: 0, bars: 0,
      };
    });
  }

  // micro coin k of station st: where it lands, and on which layer
  function dropMicro(st, k) {
    const toInner = k < st.tg.inner;
    const heap = toInner ? st.inner : st.spill, geom = toInner ? st.geom.inner : st.geom.spill;
    const kk = toInner ? k : k - st.tg.inner;
    const spot = heap.drop(coinX(kk + 31 * st.i, geom.w));
    return { x: geom.x0 + spot.x, y: geom.base - spot.y, layer: toInner ? "pileB" : "pileF", k: k };
  }

  function drawFruitAt(st, c) {
    const heap = st.spill && st.s.type !== "chest" ? st.spill : st.inner || st.spill;
    const geom = st.s.type !== "chest" ? st.geom.spill : st.geom.inner;
    const top = heap.topAt(geom.w / 2), x = Math.round(st.s.x), y = Math.round(geom.base - top);
    if (P().loot === "cards") { // a Hunter License: a dark card with a gold rim and a diamond
      const X = x - 6, Y = y - 8;
      R(0, c, X, Y, 12, 8, "#e3bb52"); R(0, c, X + 1, Y + 1, 10, 6, "#1d1538");
      R(0, c, X + 5, Y + 2, 2, 1, "#e3bb52"); R(0, c, X + 4, Y + 3, 4, 2, "#e3bb52"); R(0, c, X + 5, Y + 5, 2, 1, "#e3bb52");
      R(0, c, X + 1, Y + 1, 10, 1, "#ffffff55");
      return;
    }
    drawMask(c, FRUIT_MASK, FRUIT_COLORS[(st.fruit - 1) % 4], x - 4, y - 10);
  }

  function setPiles(spec) {
    S.spec = spec || [];
    if (P().dive) { S.coins = []; S.sparks = []; S.fruits = []; S.st = []; S.glow = []; diveSet(S.spec); redraw(); return; }
    S.coins = []; S.sparks = []; S.fruits = [];
    buildStations(S.spec);
    S.glow = S.st.map(() => 0);
    const L = S.layers;
    L.pileB = mk(S.lw, S.lh); L.pileF = mk(S.lw, S.lh);
    S.st.forEach((st) => {
      const total = st.tg.inner + st.tg.spill;
      for (let k = 0; k < total; k++) { const m = dropMicro(st, k); microCoin(L[m.layer].x, m.x, m.y, k); }
      st.nInner = st.tg.inner; st.nSpill = st.tg.spill;
      for (let b = 0; b < st.tg.bars; b++) { const p = barSpot(st.s, b); bar(L.pileB.x, p.x, p.y, b); }
      st.bars = st.tg.bars;
      if (st.fruit) S.fruits.push({ st: st, appearAt: 0, popped: true });
    });
    redraw();
  }

  function layout() {
    if (!S.scene) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    // A hidden or still-sizing window can report 0x0: wait for a real size (the resize handler tries again).
    if (!(vw >= 150 && vh >= 150)) { S.ready = false; return; }
    // Pixel-art themes draw on a tiny canvas that the browser scales up with hard edges. Smooth themes (illustrated
    // worlds) draw at full resolution (sharp on high-DPI screens) in CSS pixels, with antialiasing and soft glows.
    const smooth = !!P().smooth;
    S.smooth = smooth;
    S.pixel = smooth && !!P().pixel;
    S.cell = Math.max(3, Math.min(7, Math.round(vw / 230))); // the size of one pixel of pixel art, in screen pixels
    S.dpr = smooth && !S.pixel ? Math.min(2, window.devicePixelRatio || 1) : 1;
    S.px = smooth ? 1 : Math.max(3, Math.min(6, Math.round(vw / 300)));
    S.lw = smooth ? vw : Math.ceil(vw / S.px); S.lh = smooth ? vh : Math.ceil(vh / S.px);
    [S.scene, S.fx].forEach((cv) => {
      cv.width = Math.round(S.lw * S.dpr); cv.height = Math.round(S.lh * S.dpr);
      cv.style.width = S.lw * S.px + "px"; cv.style.height = S.lh * S.px + "px";
    });
    S.ctx = S.scene.getContext("2d"); S.fxctx = S.fx.getContext("2d");
    [S.ctx, S.fxctx].forEach((x) => { x.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); x.imageSmoothingEnabled = smooth && !S.pixel; });
    document.body.dataset.smooth = smooth && !S.pixel ? "1" : "";
    if (P().dive) { S.layers = {}; S.ready = true; setPiles(S.spec); return; }
    const v = vault(S.lw, S.lh);
    const back = mk(S.lw, S.lh), front = mk(S.lw, S.lh);
    S.room = paintRoom(back.x, S.lw, S.lh, v.fy);
    v.stations.forEach((s) => { paintStationBack(back.x, s); paintStationFront(front.x, s); });
    S.layers = { back: back, front: front };
    S.ready = true;
    setPiles(S.spec);
  }

  // ----- the dynamic pass: flames and their glow -----
  function flame(c, x, y, t, seed) {
    const f = Math.floor(t * 9 + seed) % 3, h = f === 1 ? 6 : 5, fl = P().flame;
    R(0, c, x - 1, y - h, 3, h, fl[0]); R(0, c, x, y - h + 1, 1, h - 1, fl[1]);
    if (f !== 2) R(0, c, x, y - h - 1, 1, 1, fl[2]);
  }
  function lights() {
    const nb = S.room.nb, out = [];
    for (let k = 1; k < nb; k++) out.push({ x: Math.round(k * S.room.bw), y: Math.round(S.room.spring + 14), torch: true });
    out.push({ x: Math.round(S.lw * 0.035), y: S.lh - 12, stand: true }, { x: Math.round(S.lw * 0.965), y: S.lh - 12, stand: true });
    return out;
  }

  // ---------------- the dive ----------------
  // The All Blue world is not a room: your line sinks deeper with every answer, the rarer the answer the deeper,
  // from sunlit shallows into the dark and finally into the glowing All Blue. Part 1 is pure and tested.
  const M_PER_POINT = 7;      // metres of depth per point: a perfect 700-point day reaches 4,900 m
  const FLOOR_M = 5100;       // the sea floor of the All Blue
  const VIEW_M = 800;         // how many metres of water fit on screen
  const HOOK_AT = 0.38;       // the hook sits this far down the screen
  const ZONES_BY = {
    allblue: [[0, "Sunlit shallows"], [200, "Twilight zone"], [1000, "Midnight zone"], [2500, "The abyss"], [3500, "The All Blue"]],
    naruto: [[0, "Hidden Leaf Village"], [400, "Over the Land of Fire"], [1000, "Through the clouds"], [1900, "Above the clouds"], [2900, "The open sky"], [3800, "The edge of the sky"], [4500, "The Infinite Tsukuyomi"]],
    bleach: [[0, "Karakura Town"], [600, "Dangai Precipice World"], [1200, "Rukongai"], [2000, "Seireitei"], [2800, "Hueco Mundo"], [3600, "The Wandenreich"], [4300, "The Royal Palace"]],
    hxh: [[0, "Lake Mobius"], [600, "The open sea"], [1400, "Kakin waters"], [2200, "The storm"], [3000, "Starlit waters"], [3800, "The Dark Continent"]],
    deathnote: [[0, "Tokyo at night"], [600, "The Task Force tower"], [1200, "Beneath the city"], [1900, "The portal"], [2700, "The Shinigami Realm"], [3700, "The King of Death"]],
    dragonball: [[0, "Mount Paozu"], [600, "Kami's Lookout"], [1300, "Snake Way"], [2000, "King Kai's planet"], [2800, "Grand Kai's planet"], [3600, "The Sacred World of the Kai"], [4400, "Zeno's Palace"]],
    jjk: [[0, "Tokyo Jujutsu High"], [600, "Shibuya Station"], [1300, "The Culling Game"], [2100, "Unlimited Void"], [3000, "Coffin of the Iron Mountain"], [3800, "Malevolent Shrine"]],
  };
  const ZONES = ZONES_BY.allblue;
  const depthOf = (points) => Math.max(0, Math.round((points || 0) * M_PER_POINT));
  // The zone at a depth (or height, or distance); the theme defaults to the one on screen.
  const zoneAt = (m, theme) => { const zs = ZONES_BY[theme || S.theme] || ZONES; let z = zs[0][1]; zs.forEach((e) => { if (m >= e[0]) z = e[1]; }); return z; };
  // How deep the hook is after each answer: a running total (a miss adds nothing).
  function diveDepths(spec) { let d = 0; return (spec || []).map((s) => (d += depthOf(s && s.pts))); }
  // Water colour by depth: bright turquoise at the top, darker and darker, then the All Blue glows beneath the abyss.
  const WATER = [[0, [95, 208, 240]], [150, [42, 159, 216]], [400, [21, 101, 168]], [900, [11, 58, 116]], [1600, [7, 39, 84]],
    [2500, [4, 15, 42]], [3300, [3, 10, 30]], [3800, [8, 70, 120]], [4400, [18, 165, 184]], [5100, [63, 224, 200]]];
  function waterColor(m) {
    if (m <= WATER[0][0]) return WATER[0][1].slice();
    for (let i = 1; i < WATER.length; i++) {
      if (m <= WATER[i][0]) {
        const a = WATER[i - 1], b = WATER[i], f = (m - a[0]) / (b[0] - a[0]);
        return a[1].map((v, k) => Math.round(v + (b[1][k] - v) * f));
      }
    }
    return WATER[WATER.length - 1][1].slice();
  }
  // The depth at the top of the screen while the hook is at depth h (the sky shows a little at the start).
  const CLIMB_AT = 0.6, RUN_AT = 0.3; // where the climber (down the screen) and the runner (across it) stay
  const camFor = (h, journey) => ((journey === "climb" || journey === "rise" || journey === "fall" || journey === "ascend" || journey === "descend") ? h + CLIMB_AT * VIEW_M : (journey === "run" || journey === "sail") ? h - RUN_AT * VIEW_M
    : Math.max(-0.2 * VIEW_M, Math.min(FLOOR_M - 0.9 * VIEW_M, h - HOOK_AT * VIEW_M)));
  DOR.dive = {
    depthOf: depthOf, zoneAt: zoneAt, diveDepths: diveDepths, waterColor: waterColor, camFor: camFor,
    M_PER_POINT: M_PER_POINT, FLOOR_M: FLOOR_M, ZONES: ZONES, ZONES_BY: ZONES_BY, VIEW_M: VIEW_M,
    fmt: (m) => Math.round(m).toLocaleString("en-US") + " m",
  };

  // ---------------- the title screen: the world itself, full screen, with the camera drifting slowly through it ----------------
  const SHOWCASE = { allblue: [0, 420], naruto: [0, 2000], bleach: [0, 2300], hxh: [0, 2100], deathnote: [0, 3300], dragonball: [0, 3200], jjk: [0, 3400] }; // metres the menu camera drifts through
  function titleFrame(c, now, t) {
    const r = SHOWCASE[S.theme] || [0, 400], s = S.reduce ? 0.15 : 0.5 - 0.5 * Math.cos((t + (S.tOff || 0)) * 0.05), hv = r[0] + (r[1] - r[0]) * s;
    const keep = { hook: D.hook, from: D.from, to: D.to, t0: D.t0, dur: D.dur, cam: D.cam, last: D.last, catches: D.catches }; // the game's own state is put back afterwards
    D.catches = []; D.hook = D.from = D.to = hv; D.dur = 0; D.cam = camFor(hv, P().journey); D.last = 0;
    drawDive(c, now, t);
    Object.assign(D, keep);
  }

  // ---------------- pixel art from a painter: squeeze, limit the colours, dither, enlarge with hard edges ----------------
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function pixelate(c, w, h) {
    const cell = S.cell, pw = Math.ceil(w / cell), ph = Math.ceil(h / cell);
    if (!S.pxc || S.pxc.width !== pw || S.pxc.height !== ph) { S.pxc = document.createElement("canvas"); S.pxc.width = pw; S.pxc.height = ph; S.pxx = S.pxc.getContext("2d", { willReadFrequently: true }); }
    const x = S.pxx; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(S.scene, 0, 0, w, h, 0, 0, pw, ph);
    const im = x.getImageData(0, 0, pw, ph), d = im.data, step = 32;
    for (let y = 0; y < ph; y++) for (let xx = 0; xx < pw; xx++) {
      const i = (y * pw + xx) * 4, b = (BAYER[(y & 3) * 4 + (xx & 3)] / 16 - 0.47) * step * 0.9;
      d[i] = Math.max(0, Math.min(255, Math.round((d[i] + b) / step) * step)); d[i + 1] = Math.max(0, Math.min(255, Math.round((d[i + 1] + b) / step) * step)); d[i + 2] = Math.max(0, Math.min(255, Math.round((d[i + 2] + b) / step) * step));
    }
    x.putImageData(im, 0, 0);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; c.drawImage(S.pxc, 0, 0, pw, ph, 0, 0, pw * cell, ph * cell); c.restore();
  }

  // ---------------- the dive (painting) ----------------
  const D = { hook: 0, from: 0, to: 0, t0: 0, dur: 0, cam: camFor(0), last: 0, catches: [], snow: null, beasts: null, txt: "" };
  const BRIGHT = ["#ff8a3d", "#ffd23f", "#4de2ff", "#ff5d73", "#7be0a0", "#c77dff"];
  const JELLY = ["#b66dff", "#4de2ff", "#ff7ac8"];
  // len/h: size of the fish on the line, by tier (Sardine, Mackerel, Tuna, Sea King, All Blue)
  const FISH_T = [
    { len: 6, h: 3, body: "#c9d6e2", belly: "#eef5fa", fin: "#8c9bab" },
    { len: 9, h: 4, body: "#4aa8b8", belly: "#bfe9ee", fin: "#2c7683" },
    { len: 12, h: 5, body: "#6f86a8", belly: "#d6e0ee", fin: "#d1495b" },
    { len: 16, h: 7, body: "#2fbf9a", belly: "#c2f2e2", fin: "#157a60", out: "#0b3d3a" },
    { len: 20, h: 9, body: "#ffd23a", belly: "#e8a912", fin: "#ffe27a", out: "#8f5c00", gold: true },
  ];

  function diveWorld() { // the scenery is built once from a fixed seed, so a reload shows the same ocean
    if (D.snow) return;
    const r = DOR.mulberry32(4242);
    D.snow = Array.from({ length: 260 }, () => ({ x: r(), d: r() * 5400, sp: 2 + r() * 4, a: 0.25 + r() * 0.5 }));
    D.beasts = [];
    for (let d = 120; d < 4950; d += 55 + r() * 70) {
      const roll = r();
      const kind = d < 650 ? "school" : d < 1300 ? (roll < 0.55 ? "jelly" : "ray") : d < 3300 ? (roll < 0.4 ? "jelly" : roll < 0.7 ? "angler" : "lantern") : "rainbow";
      D.beasts.push({ kind: kind, d: d, x: r(), dir: r() < 0.5 ? 1 : -1, sp: 2 + r() * 5, ph: r() * 6.28, i: D.beasts.length });
    }
    [1800, 2500, 3000, 4100].forEach((d, k) => D.beasts.push({ kind: "seaking", d: d, x: r(), dir: k % 2 ? 1 : -1, sp: 3 + r() * 2, ph: r() * 6, i: 100 + k }));
  }

  // A fish seen from the side, centred on (cx, cy). left = it faces left.
  function drawFish(c, cx, cy, f, left, s) {
    const len = Math.max(2, Math.round(f.len * s)), h = Math.max(1, Math.round(f.h * s)), dir = left ? -1 : 1;
    for (let dy = -Math.floor(h / 2); dy <= Math.floor(h / 2); dy++) {
      const hw = Math.max(1, Math.round((len / 2) * Math.sqrt(Math.max(0, 1 - (dy * dy) / Math.pow(h / 2 + 0.6, 2)))));
      const belly = dy > 0 || (h < 4 && dy === Math.floor(h / 2));
      for (let dx = -hw; dx <= hw; dx++) {
        const edge = f.out && (Math.abs(dx) === hw || Math.abs(dy) === Math.floor(h / 2));
        R(0, c, cx + dx, cy + dy, 1, 1, edge ? f.out : belly ? f.belly : f.body);
      }
    }
    const tx = cx - dir * (Math.round(len / 2) + 1); // forked tail on the far side from the head
    for (let i = 0; i < Math.max(2, Math.round(h * 0.8)); i++) { R(0, c, tx - dir * Math.min(i, 2), cy - i, 1, 1, f.fin); R(0, c, tx - dir * Math.min(i, 2), cy + i, 1, 1, f.fin); }
    if (h >= 3) R(0, c, cx - dir, cy - Math.floor(h / 2) - 1, Math.max(2, Math.round(len / 4)), 1, f.fin); // dorsal fin
    R(0, c, cx + dir * (Math.round(len / 2) - 2), cy - (h >= 4 ? 1 : 0), 1, 1, "#10202c"); // eye
    if (f.gold) { R(0, c, cx + dir * 2, cy - 2, 2, 1, "#fff6b8"); R(0, c, cx - 3, cy - 1, 1, 3, "#fff6b8"); }
  }

  function glow(c, x, y, r, rgb, a) {
    c.save(); c.globalCompositeOperation = "lighter";
    const g = c.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, "rgba(" + rgb + "," + a + ")"); g.addColorStop(1, "rgba(" + rgb + ",0)");
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
  }

  function beast(c, b, x, y, t) {
    const dir = b.dir;
    if (b.kind === "school" || b.kind === "rainbow") {
      for (let k = 0; k < (b.kind === "rainbow" ? 9 : 6); k++) {
        const fx = x + ((k * 5) % 13) - 6 + Math.round(Math.sin(t * 2 + k) * 1), fy = y + ((k * 3) % 9) - 4;
        const col = b.kind === "rainbow" ? BRIGHT[(k + b.i) % BRIGHT.length] : "#cfe0ee";
        R(0, c, fx, fy, 3, 1, col); R(0, c, fx - dir, fy - (k % 2), 1, 2, col); R(0, c, fx + dir * 2, fy, 1, 1, "#10202c");
      }
      if (b.kind === "rainbow") glow(c, x, y, 18, "120,255,230", 0.12);
    } else if (b.kind === "jelly") {
      const col = JELLY[b.i % JELLY.length], pulse = Math.round(Math.sin(t * 2.2 + b.ph));
      R(0, c, x - 2, y - 3, 5, 1, col); R(0, c, x - 3, y - 2, 7, 2 + (pulse > 0 ? 1 : 0), col); R(0, c, x - 1, y - 2, 2, 1, "#ffffffaa");
      for (let k = -2; k <= 2; k += 2) for (let j = 0; j < 5; j++) R(0, c, x + k + Math.round(Math.sin(t * 2 + j * 0.8 + k) * 1), y + 1 + j + (pulse > 0 ? 1 : 0), 1, 1, col);
      glow(c, x, y, 13, b.i % 3 === 0 ? "190,110,255" : b.i % 3 === 1 ? "77,226,255" : "255,122,200", 0.22);
    } else if (b.kind === "ray") {
      const flap = Math.round(Math.sin(t * 1.6 + b.ph) * 1.5);
      R(0, c, x - 2, y - 1, 5, 3, "#0b2c52"); R(0, c, x - 9, y + flap, 7, 1, "#0b2c52"); R(0, c, x + 3, y + flap, 7, 1, "#0b2c52");
      R(0, c, x - 6, y - 1 + flap, 3, 1, "#0b2c52"); R(0, c, x + 4, y - 1 + flap, 3, 1, "#0b2c52"); R(0, c, x - dir * 4, y + 1, 1, 1, "#1d4f86");
      for (let j = 0; j < 8; j++) R(0, c, x - dir * (3 + j), y + 1 + (j % 2), 1, 1, "#0b2c52");
    } else if (b.kind === "angler") {
      R(0, c, x - 5, y - 3, 11, 7, "#0a1426"); R(0, c, x - 6, y - 1, 13, 4, "#0a1426"); R(0, c, x - 4, y - 4, 7, 1, "#16294a");
      R(0, c, x + dir * 5 - (dir < 0 ? 0 : 0), y - 1, 1, 1, "#ffcf4a"); // eye
      for (let k = 0; k < 4; k++) R(0, c, x + dir * (4 + (k % 2)) - (dir < 0 ? 0 : 0), y + 1 + (k > 1 ? 1 : 0), 1, 1, "#e8eef5");
      R(0, c, x - dir * 5, y - 2, 3, 3, "#07101f");
      const lx = x + dir * 8, ly = y - 8 + Math.round(Math.sin(t * 2 + b.ph));
      R(0, c, x + dir * 2, y - 5, 1, 2, "#16294a"); R(0, c, x + dir * 4, y - 7, 1, 2, "#16294a"); R(0, c, lx - 1, ly, 3, 3, "#ffe27a"); R(0, c, lx, ly, 1, 1, "#ffffff");
      glow(c, lx, ly + 1, 16, "255,220,110", 0.32);
    } else if (b.kind === "lantern") {
      for (let k = 0; k < 6; k++) { R(0, c, x + k * 3 - 8, y + Math.round(Math.sin(t + k + b.ph)), 1, 1, "#7ff0ff"); }
      glow(c, x, y, 14, "110,230,255", 0.1);
    } else if (b.kind === "seaking") { // a Sea King: huge, dark, slow, with a glowing eye
      for (let k = 0; k < 30; k++) {
        const sx = x - dir * k * 2, sy = y + Math.round(Math.sin(t * 1.1 + k * 0.28 + b.ph) * 3), rad = k < 4 ? 4 : Math.max(1, Math.round(4 - (k - 4) * 0.1));
        R(0, c, sx, sy - rad + 1, 2, rad * 2 - 1, "#040c1a"); R(0, c, sx, sy - rad + 1, 2, 1, "#11284a");
        if (k % 5 === 2) R(0, c, sx, sy - rad - 1, 1, 2, "#0a1d3a");
      }
      R(0, c, x + dir * 2, y - 3, 3, 2, "#ffcf4a"); R(0, c, x + dir * 3, y - 3, 1, 1, "#7a1f00");
      R(0, c, x + dir * 2, y + 1, 6, 1, "#e8eef5");
      glow(c, x + dir * 3, y - 2, 10, "255,200,70", 0.18);
    }
  }

  function drawDive(c, now, t) {
    diveWorld();
    const w = S.lw, h = S.lh, mpp = VIEW_M / h;
    const dt = D.last ? Math.min(0.1, (now - D.last) / 1000) : 0; D.last = now;
    // the hook eases from where it was to its new depth
    if (D.dur > 0 && now < D.t0 + D.dur) {
      const u = Math.max(0, (now - D.t0) / D.dur), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      D.hook = D.from + (D.to - D.from) * e;
    } else D.hook = D.to;
    const camT = camFor(D.hook, P().journey);
    D.cam = dt ? D.cam + (camT - D.cam) * (1 - Math.exp(-dt * 3)) : camT;
    const cam = D.cam, Y = (m) => (m - cam) / mpp;
    const lineX = Math.round(Math.max(26, w * 0.12));

    const jn = P().journey;
    if (jn !== "dive" && KIT.journeys[jn]) { // Naruto and Bleach paint their own world
      KIT.journeys[jn](c, now, t, { w: w, h: h, mpp: VIEW_M / h, cam: cam, hook: D.hook, catches: D.catches, ay: S.mode === "title" ? 0.8 : 0, hx: S.mode === "title" ? 0.5 : 0 }); // on the title screen the marker sits low and central, out of the way of the page
      if (S.pixel) pixelate(c, w, h);
      readout();
      return;
    }

    // water (and sky above it) in banded rows, like old pixel art
    for (let y = 0; y < h; y += 2) {
      const m = cam + (y + 1) * mpp;
      let col;
      if (m < 0) { const f = Math.min(1, -m / 200); col = [Math.round(205 - 70 * f), Math.round(238 - 40 * f), 255]; } else col = waterColor(m);
      c.fillStyle = "rgb(" + Math.round(col[0] / 4) * 4 + "," + Math.round(col[1] / 4) * 4 + "," + Math.round(col[2] / 4) * 4 + ")";
      c.fillRect(0, y, w, 2);
    }
    const sy = Math.round(Y(0));

    // light rays from the surface, fading with depth
    if (sy > -h * 0.7) {
      c.save(); c.globalCompositeOperation = "lighter";
      for (let i = 0; i < 6; i++) {
        const x = ((i + 0.4) * w) / 6 + Math.sin(t * 0.25 + i * 1.7) * 8, y0 = Math.max(0, sy), len = 520 / mpp;
        const g = c.createLinearGradient(0, y0, 0, y0 + len); g.addColorStop(0, "rgba(190,240,255,.16)"); g.addColorStop(1, "rgba(190,240,255,0)");
        c.fillStyle = g; c.beginPath(); c.moveTo(x - 4, y0); c.lineTo(x + 8, y0); c.lineTo(x + 32, y0 + len); c.lineTo(x + 6, y0 + len); c.closePath(); c.fill();
      }
      c.restore();
    }

    // the ship and the surface, while they are on screen
    if (sy > -30) {
      for (let k = 0; k < 2; k++) { const cx = Math.round(((k * 0.55 + 0.15) * w + t * (2 + k)) % (w + 40)) - 20, cy = Math.round(sy - 38 - k * 14); if (cy > 0) { R(0, c, cx, cy, 14, 3, "#ffffffcc"); R(0, c, cx + 3, cy - 2, 8, 2, "#ffffffcc"); } }
      const bob = Math.round(Math.sin(t * 1.2)), x0 = lineX - 22, by = sy + bob;
      R(0, c, x0, by - 4, 21, 4, "#c26a1d"); R(0, c, x0, by - 5, 21, 1, "#f0c25a"); R(0, c, x0 + 21, by - 4, 2, 2, "#c26a1d");
      R(0, c, x0 + 1, by - 9, 5, 4, "#d8832b"); R(0, c, x0 + 9, by - 17, 1, 12, "#7a4a1f");
      R(0, c, x0 + 4, by - 16, 6, 8, "#fffaf0"); R(0, c, x0 + 6, by - 13, 2, 2, "#222"); R(0, c, x0 + 11, by - 13, 5, 6, "#fffaf0");
      R(0, c, x0 + 9, by - 19, 5, 2, "#1d1d1d");
      for (let i = 0; i < 8; i++) R(0, c, x0 + 19 + Math.round((i * (lineX - x0 - 19)) / 7), by - 5 - i, 1, 1, "#3a1d08");
      for (let x = 0; x < w; x++) { const wy = sy + Math.round(Math.sin(x * 0.35 + t * 2) * 1); R(0, c, x, wy, 1, 1, "#e8fbff"); if (x % 3 === 0) R(0, c, x, wy + 1, 1, 1, "#ffffff66"); }
    }

    // marine snow drifting down, thicker in the deep
    for (const p of D.snow) {
      const d = (p.d + t * p.sp) % 5400, y = Y(d);
      if (y < 0 || y >= h) continue;
      c.fillStyle = "rgba(225,242,255," + (p.a * (0.25 + Math.min(1, d / 2000) * 0.75)) + ")";
      c.fillRect(Math.round(p.x * w + Math.sin(t * 0.5 + p.d) * 2), Math.round(y), 1, 1);
    }

    // the sea floor of the All Blue
    const fy = Math.round(Y(FLOOR_M));
    if (fy < h) {
      R(0, c, 0, fy, w, h - fy, "#d9e8b4"); R(0, c, 0, fy, w, 2, "#f4ffd8");
      const rr = DOR.mulberry32(99);
      for (let k = 0; k < 16; k++) {
        const cx = Math.round(rr() * w), hh = 6 + Math.round(rr() * 12), col = ["#ff7aa8", "#ffb347", "#c77dff", "#4de2ff"][k % 4];
        for (let j = 0; j < hh; j++) { R(0, c, cx + Math.round(Math.sin(t + k + j * 0.3) * 1), fy - j, 2, 1, col); if (j > 3 && j % 3 === 0) { R(0, c, cx - 2, fy - j, 2, 1, col); R(0, c, cx + 3, fy - j - 1, 2, 1, col); } }
      }
      glow(c, w / 2, fy - 10, w * 0.6, "150,255,225", 0.25);
    }

    // creatures at their own depths
    const span = w + 80;
    for (const b of D.beasts) {
      const y = Math.round(Y(b.d) + Math.sin(t * 0.7 + b.ph) * 2);
      if (y < -30 || y > h + 30) continue;
      const x = Math.round((((b.x * span + t * b.sp * b.dir) % span) + span) % span) - 40;
      beast(c, b, x, y, t);
    }

    // the depth ruler down the left edge
    for (let m = Math.ceil(Math.max(0, cam) / 100) * 100; m < cam + VIEW_M; m += 100) R(0, c, 0, Math.round(Y(m)), m % 500 === 0 ? 6 : 3, 1, "rgba(255,255,255,.4)");

    // the line, with every catch hanging from it
    const hy = Math.round(Y(D.hook)), tipY = sy - 13;
    for (let y = Math.max(0, tipY); y < hy; y++) R(0, c, lineX + Math.round(Math.sin(y * 0.06 + t * 1.1) * 0.9 * Math.min(1, (y - tipY) / 40)), y, 1, 1, "rgba(240,250,255,.85)");
    D.catches.forEach((k, i) => {
      if (!k || k.tier < 0 || now < k.born - 250) return;
      const y = Math.round(Y(k.d));
      if (y < -12 || y > h + 12) return;
      const f = FISH_T[k.tier], s = k.born && now < k.born ? Math.max(0.2, 1 - (k.born - now) / 250) : 1, left = i % 2 === 0;
      const off = Math.round(f.len * s / 2) + 4;
      const fx = lineX + (left ? -off : off);
      if (k.born && !k.popped && now >= k.born) { k.popped = true; burst(fx, y, k.tier >= 3 ? 10 : 4, k.tier >= 3); }
      if (f.gold) glow(c, fx, y, 22, "255,215,90", 0.3);
      R(0, c, left ? fx : lineX, y - 1, Math.abs(lineX - fx), 1, "rgba(240,250,255,.7)");
      drawFish(c, fx, y, f, !left, s);
    });

    // your lantern and hook
    const dark = Math.min(1, Math.max(0, D.hook / 500));
    glow(c, lineX, hy, 30, "255,236,170", 0.12 + 0.28 * dark);
    R(0, c, lineX - 1, hy - 7, 3, 3, "#ffe27a"); R(0, c, lineX, hy - 7, 1, 1, "#ffffff");
    R(0, c, lineX, hy, 1, 4, "#e8eef5"); R(0, c, lineX - 1, hy + 4, 1, 1, "#e8eef5"); R(0, c, lineX - 2, hy + 3, 1, 1, "#e8eef5"); R(0, c, lineX - 2, hy + 2, 1, 1, "#e8eef5");

    const vg = c.createRadialGradient(w / 2, h * 0.5, h * 0.4, w / 2, h * 0.5, Math.max(w, h) * 0.78);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,8,24,.38)");
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
    readout();
  }

  // The depth readout (a normal page element, so it stays crisp text).
  function readout() {
    const el = document.getElementById("depth");
    if (!el) return;
    const on = !!P().dive && S.mode === "hold";
    el.hidden = !on;
    if (!on) return;
    const txt = DOR.dive.fmt(D.hook), key = txt + "|" + S.theme; // the world is part of the key: every world starts at 0 m
    if (key !== D.txt) {
      D.txt = key;
      document.getElementById("depth-m").textContent = txt;
      document.getElementById("depth-zone").textContent = zoneAt(D.hook);
    }
  }

  // Show exactly this many answers' worth of depth, with no animation.
  function diveSet(spec) {
    diveWorld();
    const ds = diveDepths(spec);
    D.catches = spec.map((s, i) => ({ d: ds[i], tier: s && s.coins ? DOR.COINS.indexOf(s.coins) : -1, born: 0 }));
    D.to = D.from = D.hook = ds.length ? ds[ds.length - 1] : 0;
    D.dur = 0; D.cam = camFor(D.hook, P().journey); D.last = 0;
  }

  // Sink the hook for answer `index`, which was worth `pts` points: deeper for rarer answers.
  function divePour(index, tier, pts) {
    const now = performance.now(), to = D.to + depthOf(pts);
    D.from = D.hook; D.to = to; D.t0 = now;
    D.dur = S.reduce ? 0 : 1300 + tier * 220;
    D.catches[index] = { d: to, tier: tier, born: S.reduce ? 0 : now + D.dur, popped: S.reduce };
    for (let i = 0; i < index; i++) if (!D.catches[i]) D.catches[i] = { d: 0, tier: -1, born: 0 };
    kick();
    return FLIGHT;
  }

  function redraw(time) {
    if (!S.ctx || (S.mode !== "hold" && S.mode !== "title") || !S.ready) return;
    const c = S.ctx, now = performance.now(), t = (time == null ? now : time) / 1000;
    c.clearRect(0, 0, S.lw, S.lh);
    if (S.mode === "title") { if (P().dive) titleFrame(c, now, t); return; }
    if (P().dive) { drawDive(c, now, t); return; }
    c.drawImage(S.layers.back.c, 0, 0);
    const lt = lights();
    c.save(); c.globalCompositeOperation = "lighter"; // warm light from the torches, and from fresh treasure
    lt.forEach((l, i) => {
      const gr = l.stand ? 26 : 34, a = 0.2 + 0.05 * Math.sin(t * 7 + i * 2);
      const g = c.createRadialGradient(l.x, l.y - 4, 2, l.x, l.y - 4, gr);
      g.addColorStop(0, "rgba(" + P().glow + "," + a + ")"); g.addColorStop(1, "rgba(" + P().glowEdge + ",0)");
      c.fillStyle = g; c.fillRect(l.x - gr, l.y - 4 - gr, gr * 2, gr * 2);
    });
    S.st.forEach((st, i) => {
      const g0 = S.glow[i];
      if (g0 > 0.02) {
        const gr = st.s.w * (0.9 + g0 * 0.4), gy = st.s.y - st.s.h * 0.6;
        const g = c.createRadialGradient(st.s.x, gy, 2, st.s.x, gy, gr);
        g.addColorStop(0, "rgba(" + P().stationGlow + "," + 0.4 * Math.min(1, g0) + ")"); g.addColorStop(1, "rgba(" + P().stationEdge + ",0)");
        c.fillStyle = g; c.fillRect(st.s.x - gr, gy - gr, gr * 2, gr * 2);
      }
    });
    c.restore();
    c.drawImage(S.layers.pileB.c, 0, 0);
    c.drawImage(S.layers.front.c, 0, 0);
    c.drawImage(S.layers.pileF.c, 0, 0);
    S.fruits.forEach((f) => {
      if (now < f.appearAt) return;
      const u = f.appearAt ? Math.min(1, (now - f.appearAt) / 300) : 1;
      if (u < 1) { c.save(); c.globalAlpha = u; }
      drawFruitAt(f.st, c);
      if (u < 1) c.restore();
    });
    lt.forEach((l, i) => { // flames, torch brackets and candle stands
      if (l.stand) { R(0, c, l.x, l.y - 2, 1, 14, "#caa24a"); R(0, c, l.x - 4, l.y + 12, 9, 2, "#8a6a2a"); [-4, 0, 4].forEach((dx, j) => { R(0, c, l.x + dx - 1, l.y - 8 + (dx ? 2 : 0), 3, 4, "#efe4c8"); flame(c, l.x + dx, l.y - 8 + (dx ? 2 : 0), t, i * 3 + j); }); }
      else { R(0, c, l.x - 1, l.y - 1, 3, 5, "#2a1a0c"); R(0, c, l.x - 2, l.y + 2, 5, 1, "#2a1a0c"); flame(c, l.x, l.y - 2, t, i); }
    });
    const vg = c.createRadialGradient(S.lw / 2, S.lh * 0.55, S.lh * 0.35, S.lw / 2, S.lh * 0.55, Math.max(S.lw, S.lh) * 0.75); // darker corners
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0," + P().vignette + ")");
    c.fillStyle = vg; c.fillRect(0, 0, S.lw, S.lh);
  }

  // ----- fx: coins in flight and sparkles, above the page -----
  function coin5(c, x, y) {
    const X = Math.round(x), Y = Math.round(y);
    R(0, c, X - 2, Y - 1, 5, 3, "#f2b90f"); R(0, c, X - 1, Y - 2, 3, 5, "#f2b90f");
    R(0, c, X - 1, Y - 1, 2, 1, "#fff3a8"); R(0, c, X + 1, Y + 1, 1, 1, "#a26a00");
  }
  function sparkle(c, x, y, a) {
    const X = Math.round(x), Y = Math.round(y);
    if (S.pixel) { // a square pixel of light
      const col = P().loot === "scroll" ? ((X + Y) % 2 ? "255,160,70" : "150,220,100") : P().loot === "mask" ? ((X + Y) % 2 ? "255,170,70" : "170,225,255") : "235,246,255", cs = S.cell;
      c.fillStyle = "rgba(" + col + "," + Math.min(1, a * 1.2) + ")"; c.fillRect(Math.round(x / cs) * cs, Math.round(y / cs) * cs, cs, cs);
      return;
    }
    if (S.smooth) { // a soft glowing mote: a leaf-green or orange spark for Naruto, reiatsu orange and blue for Bleach
      const col = P().loot === "scroll" ? ((X + Y) % 2 ? "255,160,70" : "150,220,100") : P().loot === "mask" ? ((X + Y) % 2 ? "255,170,70" : "170,225,255") : "235,246,255";
      const r = 7, g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(" + col + "," + Math.min(1, a * 1.1) + ")"); g.addColorStop(0.4, "rgba(" + col + "," + a * 0.5 + ")"); g.addColorStop(1, "rgba(" + col + ",0)");
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      return;
    }
    if (P().loot === "fish") { // a bubble
      c.fillStyle = "rgba(210,245,255," + a + ")";
      c.fillRect(X - 1, Y - 2, 3, 1); c.fillRect(X - 1, Y + 2, 3, 1); c.fillRect(X - 2, Y - 1, 1, 3); c.fillRect(X + 2, Y - 1, 1, 3);
      return;
    }
    if (P().loot === "scroll") { // a leaf on the wind
      c.fillStyle = (X + Y) % 2 ? "rgba(255,150,60," + a + ")" : "rgba(130,210,90," + a + ")";
      c.fillRect(X - 1, Y, 3, 1); c.fillRect(X, Y - 1, 1, 3);
      return;
    }
    if (P().loot === "mask") { // a spark of reiatsu
      c.fillStyle = (X + Y) % 2 ? "rgba(255,170,70," + a + ")" : "rgba(150,220,255," + a + ")";
      c.fillRect(X, Y - 2, 1, 5); c.fillRect(X - 2, Y, 5, 1);
      return;
    }
    c.fillStyle = "rgba(255,240,160," + a + ")";
    c.fillRect(X, Y - 2, 1, 5); c.fillRect(X - 2, Y, 5, 1);
  }
  function drawFx() {
    const c = S.fxctx; if (!c) return;
    c.clearRect(0, 0, S.lw, S.lh);
    const now = performance.now();
    for (const k of S.coins) {
      if (now < k.start) continue;
      const u = Math.max(0, Math.min(1, (now - k.start) / k.D)), mx = (k.x0 + k.x1) / 2, my = Math.min(k.y0, k.y1) - 14;
      coin5(c, (1 - u) * (1 - u) * k.x0 + 2 * (1 - u) * u * mx + u * u * k.x1, (1 - u) * (1 - u) * k.y0 + 2 * (1 - u) * u * my + u * u * k.y1);
    }
    for (const s of S.sparks) sparkle(c, s.x, s.y, Math.max(0, s.life / s.max));
  }

  function burst(x, y, n, big) {
    const k = S.smooth ? 3.6 : 1; // a pixel-art unit is about 3-6 screen pixels
    for (let i = 0; i < n; i++) S.sparks.push({ x: x + (Math.random() - 0.5) * 14 * k, y: y - Math.random() * 8 * k, vx: (Math.random() - 0.5) * (big ? 40 : 20) * k, vy: (-8 - Math.random() * (big ? 26 : 14)) * k, g: 30 * k, life: 0.8, max: 0.8 });
  }

  function landCoin(k) {
    k.state = "done";
    const st = k.st;
    k.micro.forEach((m) => microCoin(S.layers[m.layer].x, m.x, m.y, m.k));
    for (let b = k.barRange[0]; b < k.barRange[1]; b++) { const p = barSpot(st.s, b); bar(S.layers.pileB.x, p.x, p.y, b); }
    S.glow[st.i] = Math.min(1.2, S.glow[st.i] + 0.06 * (k.tier + 1));
    if (k.tier >= 3 && Math.random() < 0.5) burst(k.x1, k.y1, 2, false);
  }

  function frame(ts) {
    const now = performance.now();
    for (const k of S.coins) if (k.state === "fly" && now - k.start >= k.D) landCoin(k);
    S.coins = S.coins.filter((k) => k.state === "fly");
    S.fruits.forEach((f) => { if (!f.popped && now >= f.appearAt) { f.popped = true; burst(f.st.s.x, f.st.s.y - f.st.s.h, 12, true); } });
    const dt = 1 / 60;
    S.sparks.forEach((p) => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 30) * dt; });
    S.sparks = S.sparks.filter((p) => p.life > 0);
    for (let i = 0; i < S.glow.length; i++) { S.glow[i] *= Math.pow(0.55, dt * 2); if (S.glow[i] < 0.02) S.glow[i] = 0; }
    redraw(ts);
    drawFx();
    if ((S.mode === "hold" || S.mode === "title") && !document.hidden) S.raf = requestAnimationFrame(frame); else S.raf = 0;
  }
  function kick() {
    if (S.reduce) { redraw(); drawFx(); return; }
    if (!S.raf && (S.mode === "hold" || S.mode === "title")) S.raf = requestAnimationFrame(frame);
  }

  // Pour a tier's coins from `origin` (screen px) into the station of prompt `index`. Coin i is released at the same
  // moment as clink i and lands FLIGHT seconds later, carrying its share of the station's treasure.
  const FLIGHT = 0.42;
  function pour(index, tier, fruit, origin, pts) {
    if (P().dive) return S.ready && tier != null ? divePour(index, tier, pts) : 0;
    const st = S.st[index];
    if (!S.ready || tier == null || !st) return 0;
    const times = DOR.audio.coinTimes(tier), now = performance.now();
    const level = fillLevel(DOR.COINS[tier]);
    st.level = level; st.tg = targets(st.s, level); st.fruit = fruit || 0;
    const total = st.tg.inner + st.tg.spill, n = times.length;
    const o = { x: (origin ? origin.x : window.innerWidth / 2) / S.px, y: (origin ? origin.y : window.innerHeight * 0.3) / S.px };
    times.forEach((t, j) => {
      const a = Math.round((j * total) / n), b = Math.round(((j + 1) * total) / n), micro = [];
      for (let q = a; q < b; q++) micro.push(dropMicro(st, q));
      const last = micro[micro.length - 1];
      const b0 = Math.round((j * st.tg.bars) / n), b1 = Math.round(((j + 1) * st.tg.bars) / n); // this coin's gold bars
      const bp = b1 > b0 ? barSpot(st.s, b1 - 1) : null;
      const k = {
        st: st, tier: tier, micro: micro, barRange: [b0, b1],
        state: "fly", x0: o.x + (Math.random() - 0.5) * 8, y0: o.y + (Math.random() - 0.5) * 6,
        x1: last ? last.x : bp ? bp.x + 3 : st.s.x, y1: last ? last.y : bp ? bp.y : st.s.y - st.s.h / 2,
        start: now + t * 1000, D: FLIGHT * 1000,
      };
      if (S.reduce) landCoin(k); else S.coins.push(k);
    });
    if (fruit) S.fruits.push({ st: st, appearAt: S.reduce ? 0 : now + (times[times.length - 1] + FLIGHT) * 1000 + 60, popped: S.reduce });
    kick();
    return FLIGHT;
  }

  function setMode(mode) {
    const title = mode === "title"; // the title screen shows the world full screen, behind the page
    S.mode = mode;
    document.body.dataset.scene = title ? "sea" : mode;
    document.body.classList.toggle("titlescene", title);
    [S.scene, S.fx].forEach((cv) => { if (cv) cv.hidden = !(mode === "hold" || title); });
    if (mode === "hold" || title) { if (!S.ready) layout(); redraw(); kick(); }
    readout();
  }

  // Make the vault show exactly these answers (a no-op when it already does, so live pours are never disturbed).
  function sync(spec) {
    if (!S.ready) { S.spec = spec; return; }
    const same = S.spec.length === spec.length && spec.every((sp, i) => S.spec[i] && S.spec[i].coins === sp.coins && S.spec[i].fruit === sp.fruit && S.spec[i].pts === sp.pts);
    if (!same) setPiles(spec);
  }

  // Tell the scene what the vault now holds after a live pour, so the next sync() does not rebuild needlessly.
  function note(spec) { S.spec = spec; }

  // Pick which look the vault has. A change rebuilds the room the next time it is shown.
  function setTheme(name) {
    if (!THEMES[name] || name === S.theme) return;
    S.theme = name;
    S.ready = false;
    document.body.dataset.smooth = P().smooth ? "1" : "";
    readout();
  }

  function init(scene, fx) {
    S.scene = scene; S.fx = fx;
    S.reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    let t = 0;
    window.addEventListener("resize", () => {
      clearTimeout(t);
      t = setTimeout(() => { if (S.mode === "hold" || S.mode === "title") layout(); else S.ready = false; }, 150);
    });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); });
  }

  // What the other scenery files (journeys.js) may use.
  const KIT = (DOR.sceneKit = {
    R: R, glow: glow, S: S, D: D, P: P, journeys: {}, burst: (x, y, n, big) => burst(x, y, n, big),
    VIEW_M: VIEW_M, camFor: camFor, zoneAt: zoneAt, smooth: () => !!S.smooth,
  });

  DOR.scene = { init: init, setTheme: setTheme, setMode: setMode, sync: sync, note: note, pour: pour, FLIGHT: FLIGHT, state: S };
})();
