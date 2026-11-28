/* The treasure vault: a pixel-art stone cellar that starts bare and fills with treasure as you answer.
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

  const S = {
    scene: null, fx: null, ctx: null, fxctx: null, px: 4, lw: 0, lh: 0, fy: 0, st: [], layers: {},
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
    if (k % 9 === 4) { // every ninth "coin" is a gem
      const col = GEMS[Math.floor(k / 9) % GEMS.length];
      R(0, c, X, Y, 3, 3, col); R(0, c, X, Y, 1, 1, "#ffffff"); R(0, c, X + 2, Y + 2, 1, 1, "rgba(0,0,0,.35)");
      return;
    }
    R(0, c, X, Y, 3, 3, COIN[k % 3]); R(0, c, X, Y, 2, 1, "#fff3a8"); R(0, c, X + 2, Y + 2, 1, 1, "#a26a00");
  }

  function bar(c, x, y, k) { // a gold bar, 7x3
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
    const rnd = DOR.mulberry32(77);
    R(0, c, 0, 0, lw, lh, "#3f3328");
    const bricks = ["#5d4d3b", "#66553f", "#54463a", "#6e5c45", "#4e4033"];
    for (let y = 0, r = 0; y < fy + 2; y += 6, r++) {
      let x = -((r % 2) * 7);
      while (x < lw) {
        const w = 10 + Math.floor(rnd() * 9);
        R(0, c, x + 1, y + 1, w - 1, 5, bricks[Math.floor(rnd() * bricks.length)]);
        R(0, c, x + 1, y + 1, w - 1, 1, "rgba(255,230,190,.08)");
        x += w;
      }
    }
    const nb = lw >= 220 ? 3 : 2, bw = lw / nb, pw = Math.max(7, Math.round(lw * 0.05)), spring = Math.round(fy * 0.5);
    const g = c.createLinearGradient(0, 0, 0, spring + 6); g.addColorStop(0, "rgba(10,6,3,.78)"); g.addColorStop(1, "rgba(10,6,3,0)");
    c.fillStyle = g; c.fillRect(0, 0, lw, spring + 6);
    // arches
    for (let k = 0; k < nb; k++) {
      const cx = (k + 0.5) * bw, Rr = bw / 2 - pw / 2;
      c.save(); c.lineCap = "butt";
      c.strokeStyle = "#2a190c"; c.lineWidth = 8; c.beginPath(); c.arc(cx, spring, Rr - 3.5, Math.PI, 0); c.stroke();
      c.strokeStyle = "#8a5a30"; c.lineWidth = 5; c.beginPath(); c.arc(cx, spring, Rr - 3.5, Math.PI, 0); c.stroke();
      c.strokeStyle = "#b07a4a"; c.lineWidth = 1; c.beginPath(); c.arc(cx, spring, Rr - 5.5, Math.PI, 0); c.stroke();
      c.restore();
    }
    // pillars
    for (let k = 0; k <= nb; k++) {
      const x = Math.round(k * bw - pw / 2), top = spring - 4;
      R(0, c, x, top, pw, fy + 4 - top, "#7d776b"); R(0, c, x, top, 1, fy + 4 - top, "#a39d8f"); R(0, c, x + pw - 2, top, 2, fy + 4 - top, "#4f4a42");
      R(0, c, x - 2, top, pw + 4, 4, "#8b8578"); R(0, c, x - 2, top + 3, pw + 4, 1, "#3d3a34");
      R(0, c, x - 2, fy, pw + 4, 5, "#8b8578"); R(0, c, x - 2, fy, pw + 4, 1, "#b3ad9f");
    }
    // doorway in the middle bay (only when there is room for one)
    if (nb === 3) {
      const cx = Math.round(1.5 * bw), dw = Math.round(bw * 0.34), top = fy - Math.round(dw * 1.35);
      R(0, c, cx - dw / 2 - 3, top - 3, dw + 6, fy - top + 5, "#9a8f7a");
      c.fillStyle = "#9a8f7a"; c.beginPath(); c.arc(cx, top, dw / 2 + 3, Math.PI, 0); c.fill();
      c.fillStyle = "#100b07"; c.fillRect(cx - dw / 2, top, dw, fy - top + 2); c.beginPath(); c.arc(cx, top, dw / 2, Math.PI, 0); c.fill();
      c.fillStyle = "#1c140d"; c.fillRect(cx - dw / 2 + 3, top + 4, dw - 6, fy - top - 2);
    }
    // floor
    R(0, c, 0, fy, lw, lh - fy, "#4a443b");
    for (let y = fy, r = 0; y < lh; r++) {
      const rh = Math.round(4 + (y - fy) * 0.12), tw = Math.round(14 + (y - fy) * 0.55);
      let x = -((r % 2) * Math.round(tw / 2));
      const tiles = ["#6a6256", "#5f574c", "#736a5d", "#665e52"];
      while (x < lw) {
        R(0, c, x + 1, y + 1, tw - 1, rh - 1, tiles[Math.floor(rnd() * tiles.length)]);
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
    const top = heap.topAt(geom.w / 2);
    drawMask(c, FRUIT_MASK, FRUIT_COLORS[(st.fruit - 1) % 4], Math.round(st.s.x) - 4, Math.round(geom.base - top) - 10);
  }

  function setPiles(spec) {
    S.spec = spec || [];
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
    S.px = Math.max(3, Math.min(6, Math.round(vw / 300)));
    S.lw = Math.ceil(vw / S.px); S.lh = Math.ceil(vh / S.px);
    [S.scene, S.fx].forEach((cv) => { cv.width = S.lw; cv.height = S.lh; cv.style.width = S.lw * S.px + "px"; cv.style.height = S.lh * S.px + "px"; });
    S.ctx = S.scene.getContext("2d"); S.fxctx = S.fx.getContext("2d");
    S.ctx.imageSmoothingEnabled = false; S.fxctx.imageSmoothingEnabled = false;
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
    const f = Math.floor(t * 9 + seed) % 3, h = f === 1 ? 6 : 5;
    R(0, c, x - 1, y - h, 3, h, "#ff7a1a"); R(0, c, x, y - h + 1, 1, h - 1, "#ffd34d");
    if (f !== 2) R(0, c, x, y - h - 1, 1, 1, "#ff9d2e");
  }
  function lights() {
    const nb = S.room.nb, out = [];
    for (let k = 1; k < nb; k++) out.push({ x: Math.round(k * S.room.bw), y: Math.round(S.room.spring + 14), torch: true });
    out.push({ x: Math.round(S.lw * 0.035), y: S.lh - 12, stand: true }, { x: Math.round(S.lw * 0.965), y: S.lh - 12, stand: true });
    return out;
  }

  function redraw(time) {
    if (!S.ctx || S.mode !== "hold" || !S.ready) return;
    const c = S.ctx, now = performance.now(), t = (time == null ? now : time) / 1000;
    c.clearRect(0, 0, S.lw, S.lh);
    c.drawImage(S.layers.back.c, 0, 0);
    const lt = lights();
    c.save(); c.globalCompositeOperation = "lighter"; // warm light from the torches, and from fresh treasure
    lt.forEach((l, i) => {
      const gr = l.stand ? 26 : 34, a = 0.2 + 0.05 * Math.sin(t * 7 + i * 2);
      const g = c.createRadialGradient(l.x, l.y - 4, 2, l.x, l.y - 4, gr);
      g.addColorStop(0, "rgba(255,170,70," + a + ")"); g.addColorStop(1, "rgba(255,140,40,0)");
      c.fillStyle = g; c.fillRect(l.x - gr, l.y - 4 - gr, gr * 2, gr * 2);
    });
    S.st.forEach((st, i) => {
      const g0 = S.glow[i];
      if (g0 > 0.02) {
        const gr = st.s.w * (0.9 + g0 * 0.4), gy = st.s.y - st.s.h * 0.6;
        const g = c.createRadialGradient(st.s.x, gy, 2, st.s.x, gy, gr);
        g.addColorStop(0, "rgba(255,205,90," + 0.4 * Math.min(1, g0) + ")"); g.addColorStop(1, "rgba(255,170,40,0)");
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
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.45)");
    c.fillStyle = vg; c.fillRect(0, 0, S.lw, S.lh);
  }

  // ----- fx: coins in flight and sparkles, above the page -----
  function coin5(c, x, y) {
    const X = Math.round(x), Y = Math.round(y);
    R(0, c, X - 2, Y - 1, 5, 3, "#f2b90f"); R(0, c, X - 1, Y - 2, 3, 5, "#f2b90f");
    R(0, c, X - 1, Y - 1, 2, 1, "#fff3a8"); R(0, c, X + 1, Y + 1, 1, 1, "#a26a00");
  }
  function sparkle(c, x, y, a) {
    c.fillStyle = "rgba(255,240,160," + a + ")";
    const X = Math.round(x), Y = Math.round(y);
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
    for (let i = 0; i < n; i++) S.sparks.push({ x: x + (Math.random() - 0.5) * 14, y: y - Math.random() * 8, vx: (Math.random() - 0.5) * (big ? 40 : 20), vy: -8 - Math.random() * (big ? 26 : 14), life: 0.8, max: 0.8 });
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
    S.sparks.forEach((p) => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 30 * dt; });
    S.sparks = S.sparks.filter((p) => p.life > 0);
    for (let i = 0; i < S.glow.length; i++) { S.glow[i] *= Math.pow(0.55, dt * 2); if (S.glow[i] < 0.02) S.glow[i] = 0; }
    redraw(ts);
    drawFx();
    if (S.mode === "hold" && !document.hidden) S.raf = requestAnimationFrame(frame); else S.raf = 0;
  }
  function kick() {
    if (S.reduce) { redraw(); drawFx(); return; }
    if (!S.raf && S.mode === "hold") S.raf = requestAnimationFrame(frame);
  }

  // Pour a tier's coins from `origin` (screen px) into the station of prompt `index`. Coin i is released at the same
  // moment as clink i and lands FLIGHT seconds later, carrying its share of the station's treasure.
  const FLIGHT = 0.42;
  function pour(index, tier, fruit, origin) {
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
    S.mode = mode;
    document.body.dataset.scene = mode;
    [S.scene, S.fx].forEach((cv) => { if (cv) cv.hidden = mode !== "hold"; });
    if (mode === "hold") { if (!S.ready) layout(); redraw(); kick(); }
  }

  // Make the vault show exactly these answers (a no-op when it already does, so live pours are never disturbed).
  function sync(spec) {
    if (!S.ready) { S.spec = spec; return; }
    const same = S.spec.length === spec.length && spec.every((sp, i) => S.spec[i] && S.spec[i].coins === sp.coins && S.spec[i].fruit === sp.fruit);
    if (!same) setPiles(spec);
  }

  // Tell the scene what the vault now holds after a live pour, so the next sync() does not rebuild needlessly.
  function note(spec) { S.spec = spec; }

  function init(scene, fx) {
    S.scene = scene; S.fx = fx;
    S.reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    let t = 0;
    window.addEventListener("resize", () => {
      clearTimeout(t);
      t = setTimeout(() => { if (S.mode === "hold") layout(); else S.ready = false; }, 150);
    });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); });
  }

  DOR.scene = { init: init, setMode: setMode, sync: sync, note: note, pour: pour, FLIGHT: FLIGHT, state: S };
})();
