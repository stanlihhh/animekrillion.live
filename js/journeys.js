/* The scenery for the two journeys that are not the sea: Naruto's climb up the cliffs above the Hidden Leaf (towards a
   sunrise) and Bleach's run across the worlds (Karakura Town, the Dangai, Soul Society, Hueco Mundo, Las Noches).
   scene.js owns the camera, the hook easing and the catches; each painter here gets the camera and draws the world.
   Everything is deterministic from fixed seeds, so a reload shows the same world. */
(function () {
  const DOR = (window.DOR = window.DOR || {});
  const K = DOR.sceneKit;
  if (!K) return;
  const R = K.R, glow = K.glow, rng = DOR.mulberry32;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mixC = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
  const rgb = (c) => "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")";
  const q4 = (c) => c.map((v) => Math.min(255, Math.round(v / 4) * 4)); // banded, like old pixel art

  // Colour at position m in a keyframe table [[m, colour], ...] (colour is an [r,g,b] or any array that mixes).
  function ramp(table, m) {
    if (m <= table[0][0]) return table[0][1].slice();
    for (let i = 1; i < table.length; i++) {
      if (m <= table[i][0]) return mixC(table[i - 1][1], table[i][1], (m - table[i - 1][0]) / (table[i][0] - table[i - 1][0]));
    }
    return table[table.length - 1][1].slice();
  }

  // Calls fn for every catch that exists, with its pop-in scale, and tells it when it has just landed.
  function eachCatch(catches, now, fn) {
    catches.forEach((k, i) => {
      if (!k || k.tier < 0 || now < k.born - 250) return;
      const s = k.born && now < k.born ? Math.max(0.2, 1 - (k.born - now) / 250) : 1;
      const pop = !!(k.born && !k.popped && now >= k.born);
      if (pop) k.popped = true;
      fn(k, i, s, pop);
    });
  }

  // ============================================================ NARUTO: the climb ============================================================
  const SKY = [[0, [12, 14, 40]], [300, [20, 22, 60]], [900, [46, 34, 88]], [1700, [96, 52, 108]], [2500, [176, 84, 110]],
    [3200, [240, 132, 92]], [3900, [255, 184, 104]], [4500, [255, 220, 150]], [5200, [250, 238, 196]]];
  const SCROLL = { len: [7, 8, 9, 11, 13], rib: ["#9aa4b0", "#4aa8ff", "#a266ff", "#ff8a3d", "#e0381a"] };
  let CL = null;

  function climbWorld() {
    if (CL) return CL;
    const r = rng(777);
    CL = {
      stars: Array.from({ length: 150 }, () => ({ x: r(), m: 250 + r() * 3300, a: 0.3 + r() * 0.7, ph: r() * 6 })),
      clouds: Array.from({ length: 30 }, (_, k) => ({ m: 1800 + k * 105 + r() * 50, x: r(), sz: 7 + Math.floor(r() * 11), sp: 1 + r() * 3 })),
      birds: Array.from({ length: 12 }, (_, k) => ({ m: 600 + k * 330 + r() * 120, x: r(), sp: 6 + r() * 6, ph: r() * 6 })),
      leaves: Array.from({ length: 80 }, () => ({ x: r(), m: r() * 5400, sp: 3 + r() * 5, c: r() < 0.5 })),
      ledges: Array.from({ length: 30 }, (_, k) => ({ m: 90 + k * 170 + r() * 70, pine: r() < 0.75 })),
      roofs: Array.from({ length: 40 }, () => ({ h: 5 + Math.floor(r() * 9), w: 9 + Math.floor(r() * 8), red: r() < 0.3, win: r(), ph: r() * 6 })),
    };
    return CL;
  }
  // x of the cliff's right-hand edge at height m
  const edgeAt = (m, w) => Math.round(w * 0.3 + Math.sin(m * 0.021) * w * 0.03 + Math.sin(m * 0.057 + 1.3) * w * 0.015);

  function face(c, cx, top, fw, kind) { // one carved Hokage: rock relief, hat, eyes, nose, mouth
    const hw = Math.max(6, fw - 4), hat = Math.max(2, Math.round(fw * 0.26)), hh = Math.max(7, Math.round(fw * 0.95));
    const x0 = Math.round(cx - hw / 2);
    if (kind === 3) for (let i = 0; i < 4; i++) R(0, c, x0 + i * Math.max(1, Math.floor(hw / 4)), top - 2, 1, 2, "#8a7c70"); // spiky hair under the hat
    R(0, c, x0, top + hat, hw, hh, "#b8a898"); // face
    R(0, c, x0 + hw - 2, top + hat, 2, hh, "#8c7e72"); // shade
    R(0, c, x0 - 1, top, hw + 2, hat, "#8f8174"); R(0, c, x0 - 1, top + hat - 1, hw + 2, 1, "#6a5d52"); // hat and brim
    if (kind === 1) { R(0, c, x0 - 1, top + hat, 1, hh, "#8f8174"); R(0, c, x0 + hw, top + hat, 1, hh, "#8f8174"); } // long hair
    if (kind === 4) { R(0, c, x0 - 2, top + hat + 1, 2, hh, "#8f8174"); R(0, c, x0 + hw, top + hat + 1, 2, hh, "#8f8174"); R(0, c, x0 + Math.floor(hw / 2), top + hat + 1, 1, 1, "#7a4a5a"); }
    const ey = top + hat + Math.round(hh * 0.3);
    R(0, c, x0 + 1, ey, 2, 1, "#4a4038"); R(0, c, x0 + hw - 3, ey, 2, 1, "#4a4038");
    R(0, c, x0 + Math.floor(hw / 2), ey + 1, 1, Math.max(2, Math.round(hh * 0.25)), "#8c7e72");
    R(0, c, x0 + Math.floor(hw / 2) - 1, top + hat + hh - 3, 3, 1, "#6a5d52");
    if (kind === 2) R(0, c, x0 + 1, top + hat + hh - 2, hw - 2, 1, "#8c7e72"); // a moustache-line
    R(0, c, x0 - 1, top + hat + hh, hw + 2, 2, "#5a4d44"); // shoulders in shadow
  }

  function scroll(c, x, y, tier, s) { // a ninja scroll pinned to the rope
    const len = Math.max(3, Math.round(SCROLL.len[tier] * s));
    R(0, c, x, y - 2, len, 4, tier === 4 ? "#ffe9a0" : "#f2e4b8"); R(0, c, x, y + 1, len, 1, tier === 4 ? "#e8c46a" : "#d6c48c");
    R(0, c, x - 1, y - 2, 1, 4, "#8a5a2b"); R(0, c, x + len, y - 2, 1, 4, "#8a5a2b");
    R(0, c, x + Math.floor(len / 2) - 1, y - 2, 2, 4, SCROLL.rib[tier]);
    if (tier >= 3) R(0, c, x + 1, y - 3, 2, 1, SCROLL.rib[tier]);
    if (tier === 4) glow(c, x + len / 2, y, 22, "255,205,110", 0.32);
  }

  function climb(c, now, t, g) {
    const w = g.w, h = g.h, mpp = g.mpp, cam = g.cam, W = climbWorld();
    const Y = (m) => (cam - m) / mpp;
    const y0 = Math.round(Y(0));
    // sky, banded; below the ground line it is the dark earth of the village
    for (let y = 0; y < h; y += 2) {
      const m = cam - (y + 1) * mpp;
      c.fillStyle = m < 0 ? "#0b0816" : rgb(q4(ramp(SKY, m)));
      c.fillRect(0, y, w, 2);
    }
    // stars, only while it is still night
    for (const s of W.stars) {
      const y = Math.round(Y(s.m));
      if (y < 0 || y >= h) continue;
      const a = s.a * clamp((3000 - s.m) / 1400, 0, 1) * (0.6 + 0.4 * Math.sin(t * 2 + s.ph));
      if (a > 0.05) { c.fillStyle = "rgba(255,255,255," + a + ")"; c.fillRect(Math.round(s.x * w), y, 1, 1); }
    }
    // the moon
    const my = Math.round(Y(1000));
    if (my > -20 && my < h + 20) {
      glow(c, w * 0.78, my, 26, "230,230,255", 0.22);
      c.fillStyle = "#f2efe0"; c.beginPath(); c.arc(w * 0.78, my, 6, 0, 7); c.fill();
      c.fillStyle = "#d8d3c0"; c.fillRect(Math.round(w * 0.78) - 2, my - 2, 2, 2); c.fillRect(Math.round(w * 0.78) + 1, my + 1, 2, 1);
    }
    // the rising sun
    const sy = Math.round(Y(4350));
    if (sy > -60 && sy < h + 60) {
      glow(c, w * 0.72, sy, Math.max(46, w * 0.34), "255,200,110", 0.4);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + t * 0.05;
        c.strokeStyle = "rgba(255,230,160,.18)"; c.lineWidth = 2; c.beginPath();
        c.moveTo(w * 0.72 + Math.cos(a) * 14, sy + Math.sin(a) * 14); c.lineTo(w * 0.72 + Math.cos(a) * 60, sy + Math.sin(a) * 60); c.stroke();
      }
      c.fillStyle = "#ffe08a"; c.beginPath(); c.arc(w * 0.72, sy, 12, 0, 7); c.fill();
      c.fillStyle = "#fff6c8"; c.beginPath(); c.arc(w * 0.72, sy, 8, 0, 7); c.fill();
    }
    // distant mountains, only near the ground
    if (y0 > -40) {
      [[0.07, 0.19, 260, 70, "#1a1236"], [0.11, 0.31, 150, 52, "#120d2a"]].forEach((L) => {
        c.fillStyle = L[4];
        for (let x = 0; x < w; x++) {
          const mm = L[2] + (Math.sin(x * L[0]) + Math.sin(x * L[1] + 2) * 0.5) * L[3] + L[3] * 0.7;
          const yy = Math.round(Y(mm));
          if (yy < h) c.fillRect(x, Math.max(0, yy), 1, h - Math.max(0, yy));
        }
      });
    }
    // clouds, tinted by the dawn
    for (const cl of W.clouds) {
      const y = Math.round(Y(cl.m));
      if (y < -8 || y > h + 8) continue;
      const x = Math.round(((cl.x * (w + 60) + t * cl.sp) % (w + 60)) - 30);
      c.fillStyle = cl.m < 2600 ? "rgba(214,160,196,.78)" : cl.m < 3500 ? "rgba(255,198,152,.85)" : "rgba(255,238,204,.9)";
      c.fillRect(x, y, cl.sz, 3); c.fillRect(x + 2, y - 2, Math.max(2, cl.sz - 5), 2); c.fillRect(x + Math.floor(cl.sz * 0.3), y + 3, Math.floor(cl.sz * 0.6), 1);
    }
    // birds
    for (const b of W.birds) {
      const y = Math.round(Y(b.m) + Math.sin(t * 0.8 + b.ph) * 3);
      if (y < -4 || y > h + 4) continue;
      const x = Math.round(((b.x * (w + 40) + t * b.sp) % (w + 40)) - 20), f = Math.round(Math.sin(t * 6 + b.ph));
      c.fillStyle = b.m > 2600 ? "rgba(90,50,60,.8)" : "rgba(10,8,24,.8)";
      c.fillRect(x - 2, y - (f > 0 ? 1 : 0), 2, 1); c.fillRect(x, y, 1, 1); c.fillRect(x + 1, y - (f > 0 ? 1 : 0), 2, 1);
    }

    // the Hidden Leaf village at the foot of the cliff
    if (y0 < h + 30) {
      let k = 0;
      for (let x = 2; x < w; x += 13, k++) {
        if (x < w * 0.3) continue; // the cliff stands there
        const b = W.roofs[k % W.roofs.length], by = y0 + 1;
        R(0, c, x, by - b.h, b.w, b.h, "#1b1634"); R(0, c, x - 1, by - b.h - 2, b.w + 2, 2, b.red ? "#8a2a3a" : "#3a2150");
        if (b.win > 0.35 && Math.sin(t * 0.7 + b.ph) > -0.6) { R(0, c, x + 2, by - b.h + 3, 2, 2, "#ffd36b"); if (b.w > 12) R(0, c, x + 7, by - b.h + 3, 2, 2, "#ffd36b"); }
        if (k % 4 === 1) { R(0, c, x + b.w, by - b.h - 4, 1, 4, "#3a2a2a"); R(0, c, x + b.w - 1, by - b.h - 3, 3, 2, "#e0662a"); } // a lantern
      }
      const tx = Math.round(w * 0.62); // the Hokage tower: a round red roof
      R(0, c, tx, y0 - 16, 14, 16, "#2a1f48"); R(0, c, tx - 2, y0 - 20, 18, 4, "#a02a3a"); R(0, c, tx + 3, y0 - 24, 8, 4, "#a02a3a"); R(0, c, tx + 6, y0 - 27, 2, 3, "#ffd36b");
      R(0, c, tx + 4, y0 - 12, 2, 2, "#ffd36b"); R(0, c, tx + 9, y0 - 12, 2, 2, "#ffd36b");
      glow(c, w * 0.5, y0 - 4, w * 0.5, "255,170,90", 0.1);
    }

    // the cliff, row by row: strata, light creeping up it with the dawn
    for (let y = 0; y < h; y++) {
      const m = cam - y * mpp, ex = edgeAt(m, w), lit = clamp(m / 4600, 0, 1);
      const base = mixC([46, 38, 58], [168, 120, 104], lit), strata = Math.floor(m / 9) % 3 === 0 ? 14 : 0;
      c.fillStyle = rgb(q4([base[0] + strata, base[1] + strata, base[2] + strata]));
      c.fillRect(0, y, ex, 1);
      c.fillStyle = rgb(q4(mixC(base, [255, 210, 170], 0.45))); c.fillRect(ex - 1, y, 1, 1); // sunlit edge
      if ((Math.floor(m / 3) * 7919) % 11 === 0) { c.fillStyle = "rgba(0,0,0,.18)"; c.fillRect(Math.max(0, ex - 6 - ((m * 13) % 9)), y, 2, 1); }
    }
    // rock slabs, cracks and speckles on top of the strata, fixed to the world so they scroll with it
    for (let k = Math.floor((cam - h * mpp) / 50) - 1; k <= Math.floor(cam / 50) + 1; k++) {
      const r = rng(k * 131 + 7);
      for (let j = 0; j < 4; j++) {
        const sm = k * 50 + r() * 50, yy = Math.round(Y(sm)), ex = edgeAt(sm, w), lit = clamp(sm / 4600, 0, 1);
        const sx = Math.round(r() * Math.max(2, ex - 18)), sw = 7 + Math.round(r() * 16), sh = 3 + Math.round(r() * 5);
        const b = mixC([46, 38, 58], [168, 120, 104], lit);
        const kind = r();
        if (kind < 0.45) { R(0, c, sx, yy, sw, sh, rgb(q4(b.map((v) => Math.min(255, v + 20))))); R(0, c, sx, yy + sh, sw, 1, rgb(q4(b.map((v) => Math.max(0, v - 22))))); }
        else if (kind < 0.7) { R(0, c, sx, yy, sw, sh, rgb(q4(b.map((v) => Math.max(0, v - 16))))); }
        else { for (let q = 0; q < 2 + Math.round(r() * 5); q++) R(0, c, sx + (q % 2), yy + q * 2, 1, 2, rgb(q4(b.map((v) => Math.max(0, v - 30))))); } // a crack
      }
    }
    for (const L of W.ledges) { // pines and bushes on the ledges
      const y = Math.round(Y(L.m));
      if (y < -10 || y > h + 10) continue;
      const x = edgeAt(L.m, w) - 2, frost = L.m > 2600, g1 = frost ? "#7fa08c" : "#2f7a4a", g2 = frost ? "#a8c4b0" : "#4aa05f";
      if (L.pine) { R(0, c, x, y - 3, 1, 3, "#4a3328"); R(0, c, x - 2, y - 5, 5, 2, g1); R(0, c, x - 1, y - 7, 3, 2, g2); R(0, c, x, y - 9, 1, 2, g2); }
      else { R(0, c, x - 2, y - 2, 5, 2, g1); R(0, c, x - 1, y - 3, 3, 1, g2); }
    }
    // the Hokage Monument, carved into the cliff
    const fy = Math.round(Y(1500));
    if (fy > -50 && fy < h + 50) {
      const ex = edgeAt(1500, w), fw = Math.max(9, Math.floor((ex - 6) / 5));
      for (let i = 0; i < 5; i++) face(c, 3 + fw * i + fw / 2, fy - Math.round(fw * 0.7), fw, i);
      glow(c, ex / 2, fy, ex * 0.7, "255,190,140", clamp(0.04 + 0.1 * (1 - Math.abs(fy - h * 0.4) / h), 0, 0.14));
    }

    // leaves on the wind
    for (const lf of W.leaves) {
      const m = (lf.m + t * lf.sp * 9) % 5400, y = Math.round(Y(m));
      if (y < 0 || y >= h) continue;
      c.fillStyle = lf.c ? "#5aa24a" : "#e0762a";
      c.fillRect(Math.round(lf.x * w + Math.sin(t + lf.m) * 7), y, 2, 1);
    }

    // the rope, the scrolls hanging from it, and the climber
    const hy = Math.round(Y(g.hook)), cx = edgeAt(g.hook, w) + 3;
    for (let y = Math.max(0, hy); y < Math.min(h, y0 + 3); y++) {
      const m = cam - y * mpp;
      R(0, c, edgeAt(m, w) + 2 + Math.round(Math.sin(y * 0.07 + t) * 0.6), y, 1, 1, "rgba(255,236,200,.85)");
    }
    eachCatch(g.catches, now, (k, i, s, pop) => {
      const y = Math.round(Y(k.d));
      if (y < -10 || y > h + 10) return;
      const x = edgeAt(k.d, w) + 4;
      scroll(c, x, y, k.tier, s);
      if (pop) K.burst(x + 4, y, k.tier >= 3 ? 10 : 4, k.tier >= 3);
    });
    glow(c, cx + 2, hy - 8, 44, "255,190,110", 0.12 + 0.2 * clamp(g.hook / 800, 0, 1));
    glow(c, cx, hy + 3, 16, "110,220,255", 0.32); // chakra under the feet
    const going = K.D.dur > 0 && now < K.D.t0 + K.D.dur; // still climbing
    const step = Math.sin(t * (going ? 9 : 2)) > 0 ? 1 : 0;
    c.save(); c.translate(cx, hy); c.scale(2, 2); // the climber is drawn at 2x around his feet
    R(0, c, -1, -9, 4, 4, "#f1c27d"); R(0, c, -1, -11, 4, 2, "#ffd23a"); R(0, c, -2, -11, 1, 1, "#ffd23a"); R(0, c, 2, -12, 1, 1, "#ffd23a");
    R(0, c, -1, -8, 4, 1, "#2a4aa8"); R(0, c, 0, -8, 2, 1, "#c0c8d0"); R(0, c, -1, -7, 1, 1, "#3a2418");
    R(0, c, 0, -5, 4, 5, "#ff7a1a"); R(0, c, 0, -5, 4, 1, "#1b3a8a"); R(0, c, -2, -4, 2, 1, "#ff7a1a"); R(0, c, -3, -5, 1, 2, "#f1c27d");
    R(0, c, 0, 0, 2, 3, "#1b3a8a"); R(0, c, -2 + step, 1, 2, 2, "#1b3a8a"); R(0, c, 2, 0, 2, 3, "#1b3a8a"); R(0, c, -1 + step, 3, 2, 1, "#222");
    c.restore();

    const vg = c.createRadialGradient(w / 2, h * 0.5, h * 0.4, w / 2, h * 0.5, Math.max(w, h) * 0.8);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(10,6,30,.3)");
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
  }
  K.journeys.climb = climb;

  // ============================================================ BLEACH: the run ============================================================
  // [distance, top of the sky, bottom of the sky, ground]
  const WORLD = [
    [0, [8, 10, 36], [30, 44, 96], [34, 36, 52]], [540, [8, 10, 36], [30, 44, 96], [34, 36, 52]],
    [700, [3, 3, 10], [16, 16, 30], [10, 10, 20]], [1000, [3, 3, 10], [16, 16, 30], [10, 10, 20]],
    [1200, [70, 44, 96], [238, 142, 84], [138, 106, 72]], [1900, [88, 70, 120], [244, 170, 100], [150, 116, 80]],
    [2100, [110, 176, 236], [222, 242, 255], [216, 220, 232]], [2700, [110, 176, 236], [222, 242, 255], [216, 220, 232]],
    [2900, [4, 4, 10], [26, 26, 40], [206, 206, 216]], [4100, [4, 4, 10], [26, 26, 40], [206, 206, 216]],
    [4300, [2, 2, 6], [40, 40, 62], [190, 194, 218]], [5200, [2, 2, 6], [44, 44, 68], [196, 200, 224]],
  ];
  const wcol = (m, k) => ramp(WORLD.map((e) => [e[0], e[k]]), m);
  const MASK = { w: [6, 7, 9, 12, 15], h: [7, 9, 12, 15, 19] };
  let RN = null;

  function runWorld() {
    if (RN) return RN;
    const r = rng(2024);
    RN = {
      petals: Array.from({ length: 60 }, () => ({ x: r(), y: r(), sp: 5 + r() * 9, ph: r() * 6 })),
      motes: Array.from({ length: 50 }, () => ({ x: r(), y: r(), sp: 2 + r() * 4, ph: r() * 6 })),
      streaks: Array.from({ length: 40 }, () => ({ y: r(), x: r(), len: 6 + Math.floor(r() * 16), sp: 40 + r() * 80 })),
    };
    return RN;
  }

  // Draws fn(k, x, m, rnd) for each tile of a parallax layer: f = how fast it slides (1 = with the ground).
  function layer(g, hx, f, tileM, fn) {
    const m0 = g.hook + (-24 - hx) * g.mpp / f, m1 = g.hook + (g.w + 24 - hx) * g.mpp / f;
    for (let k = Math.floor(m0 / tileM); k <= Math.floor(m1 / tileM); k++) {
      const m = k * tileM;
      fn(k, Math.round(hx + ((m - g.hook) * f) / g.mpp), m, rng(k * 7919 + Math.round(f * 100)));
    }
  }

  function mask(c, x, y, tier, s) { // a hollow mask on a stake: bigger and more fearsome for rarer answers
    const mw = Math.max(3, Math.round(MASK.w[tier] * s)), mh = Math.max(4, Math.round(MASK.h[tier] * s));
    R(0, c, x, y, 1, 18, "#6a4a32");
    const x0 = x - Math.floor(mw / 2), y0 = y - mh + 2;
    if (tier === 4) glow(c, x, y0 + mh / 2, 26, "150,220,255", 0.32);
    if (tier >= 1) { R(0, c, x0 - 1, y0 - 2, 1, 3, "#e8e2d4"); R(0, c, x0 + mw, y0 - 2, 1, 3, "#e8e2d4"); } // horns
    R(0, c, x0, y0, mw, mh, tier === 4 ? "#fff6dc" : "#f4f1ea"); R(0, c, x0, y0 + mh - 1, mw, 1, "#c9c2b0");
    R(0, c, x0 + 1, y0 + Math.floor(mh * 0.3), 1, 2, "#10101a"); R(0, c, x0 + mw - 2, y0 + Math.floor(mh * 0.3), 1, 2, "#10101a"); // eyes
    if (tier >= 2) { R(0, c, x0 + Math.floor(mw / 2) - 1, y0, 2, 2, "#d2332a"); R(0, c, x0, y0 + 1, 1, mh - 3, "#d2332a"); R(0, c, x0 + mw - 1, y0 + 1, 1, mh - 3, "#d2332a"); } // red marks
    if (tier >= 2) for (let i = 1; i < mw - 1; i += 2) R(0, c, x0 + i, y0 + mh - 2, 1, 1, "#10101a"); // teeth
    if (tier === 4) for (let i = 0; i < 3; i++) R(0, c, x0 + 1 + i * Math.floor((mw - 2) / 2), y0 - 3 - (i === 1 ? 1 : 0), 1, 3, "#ffd23a"); // a golden crown
  }

  function runner(c, x, y, t, moving, alpha) {
    const f = moving ? Math.round(Math.sin(t * 16)) : 0, bob = moving ? 0 : Math.round(Math.sin(t * 2.2));
    c.save(); c.globalAlpha = alpha; c.translate(x, y); c.scale(2, 2); x = 0; y = 0;
    const yy = y + bob;
    R(0, c, x - 6, yy - 13, 1, 10, "#cfd6e8"); R(0, c, x - 7, yy - 4, 3, 1, "#2a2a3a"); // Zangetsu on his back
    R(0, c, x - 2, yy - 7, 6, 7, "#101018"); R(0, c, x - 1, yy - 7, 4, 1, "#ffffff"); R(0, c, x - 2, yy - 3, 6, 1, "#ffffff"); // black shihakushō
    R(0, c, x - 2, yy - 11, 5, 4, "#f1c27d"); R(0, c, x - 3, yy - 13, 7, 3, "#ff8a2a"); R(0, c, x - 2, yy - 14, 2, 1, "#ff8a2a"); R(0, c, x + 1, yy - 15, 2, 2, "#ff8a2a"); // spiky orange hair
    R(0, c, x + 1, yy - 9, 1, 1, "#10101a"); R(0, c, x - 1, yy - 8, 1, 1, "#3a2418");
    R(0, c, x + 3, yy - 6, 3, 1, "#101018"); // arm
    R(0, c, x - 2, yy, 2, 3 + (f > 0 ? 1 : 0), "#101018"); R(0, c, x + 1, yy, 2, 3 + (f > 0 ? 0 : 1), "#101018"); // legs
    c.restore();
  }

  function run(c, now, t, g) {
    const w = g.w, h = g.h, mpp = g.mpp, hook = g.hook, N = runWorld();
    const hx = Math.round((hook - g.cam) / mpp), gy = Math.round(h * 0.74);
    const moving = K.D.dur > 0 && now < K.D.t0 + K.D.dur;
    const X = (m, f) => Math.round(hx + ((m - hook) * f) / mpp);

    // sky and ground, in 4-px strips so the colours change along the way
    for (let x = 0; x < w; x += 4) {
      const m = hook + (x - hx) * mpp, top = wcol(m, 1), bot = wcol(m, 2);
      const gr = c.createLinearGradient(0, 0, 0, gy);
      gr.addColorStop(0, rgb(q4(top))); gr.addColorStop(1, rgb(q4(bot)));
      c.fillStyle = gr; c.fillRect(x, 0, 4, gy);
      c.fillStyle = rgb(q4(wcol(m, 3))); c.fillRect(x, gy, 4, h - gy);
    }
    const inZone = (m, a, b) => m >= a && m < b;

    // Hueco Mundo's crescent moon (fixed in the sky, fading in as you arrive) and stars
    const night = clamp((hook - 2500) / 500, 0, 1) * (hook < 4400 ? 1 : clamp((4700 - hook) / 300, 0.5, 1));
    if (night > 0) {
      for (let i = 0; i < 60; i++) { const sx = (i * 53) % w, sy2 = (i * 37) % Math.floor(gy * 0.8); c.fillStyle = "rgba(255,255,255," + (0.3 + 0.4 * Math.sin(t + i)) * night + ")"; c.fillRect(sx, sy2, 1, 1); }
      c.save(); c.globalAlpha = night;
      const mx = Math.round(w * 0.72), my = Math.round(gy * 0.3), mr = Math.max(8, Math.round(h * 0.07));
      glow(c, mx, my, mr * 3, "220,230,255", 0.18);
      c.fillStyle = "#f4f4ff"; c.beginPath(); c.arc(mx, my, mr, 0, 7); c.fill();
      c.fillStyle = "rgb(4,4,10)"; c.beginPath(); c.arc(mx + mr * 0.45, my - mr * 0.1, mr * 0.88, 0, 7); c.fill();
      c.restore();
    }
    // Karakura's full moon
    if (hook < 900) { const a = clamp((700 - hook) / 400, 0, 1); glow(c, w * 0.8 - hook * 0.01, gy * 0.22, 30, "240,240,255", 0.2 * a); c.fillStyle = "rgba(244,244,236," + a + ")"; c.beginPath(); c.arc(w * 0.8 - hook * 0.01, gy * 0.22, 6, 0, 7); c.fill(); }

    // far layer (slow): city towers, Seireitei's pagodas, Hueco Mundo's dead forest, the dome of Las Noches
    layer(g, hx, 0.45, 46, (k, x, m, r) => {
      if (inZone(m, 0, 700)) { // Karakura Town
        const bh = 14 + Math.floor(r() * 30), bw = 16 + Math.floor(r() * 14);
        R(0, c, x, gy - bh, bw, bh, "#10143a"); for (let j = 0; j < 6; j++) if (r() < 0.45) R(0, c, x + 2 + (j % 3) * 5, gy - bh + 3 + Math.floor(j / 3) * 6, 2, 3, "#ffd36b");
      } else if (inZone(m, 1100, 2100)) { // Rukongai's rooftops in the dusk
        R(0, c, x, gy - 12, 26, 12, "#7a5a42"); R(0, c, x - 2, gy - 17, 30, 5, "#4a3322");
      } else if (inZone(m, 2100, 2900)) { // Seireitei's white towers and blue roofs
        const th = 28 + Math.floor(r() * 36);
        R(0, c, x, gy - th, 10, th, "#f4f4ff"); R(0, c, x - 3, gy - th - 4, 16, 4, "#3a5a9a"); R(0, c, x + 1, gy - th - 8, 8, 4, "#3a5a9a"); R(0, c, x + 4, gy - th - 12, 2, 4, "#c8d4ee");
        R(0, c, x + 8, gy - th, 2, th, "#d6dcee");
      } else if (inZone(m, 2900, 4300)) { // the forest of Menos: bone-white trees
        const th = 20 + Math.floor(r() * 30);
        R(0, c, x + 3, gy - th, 3, th, "#8a8a9a"); R(0, c, x - 2, gy - th + 6, 6, 2, "#8a8a9a"); R(0, c, x + 6, gy - th + 12, 6, 2, "#8a8a9a"); R(0, c, x - 4, gy - th + 4, 2, 4, "#8a8a9a");
      }
    });
    // Las Noches: a vast white fortress and its dome
    if (hook > 3600) {
      const fx = X(4700, 0.6), fw = Math.round(w * 0.7);
      glow(c, fx, gy - 40, fw * 0.8, "190,200,255", 0.12);
      R(0, c, fx - fw / 2, gy - 34, fw, 34, "#e4e6f4"); R(0, c, fx - fw / 2, gy - 34, fw, 3, "#ffffff"); R(0, c, fx - fw / 2, gy - 10, fw, 10, "#aeb2cc");
      R(0, c, fx - fw / 2, gy - 34, 3, 34, "#c8cce2"); R(0, c, fx + fw / 2 - 3, gy - 34, 3, 34, "#9ea2bf");
      for (let i = -fw / 2 + 12; i < fw / 2 - 8; i += 14) { R(0, c, fx + i, gy - 26, 5, 9, "#2a2e4c"); R(0, c, fx + i + 1, gy - 28, 3, 2, "#2a2e4c"); } // arched windows
      c.fillStyle = "#f4f6ff"; c.beginPath(); c.arc(fx, gy - 34, fw * 0.2, Math.PI, 0); c.fill();
      c.fillStyle = "#c8cce2"; c.beginPath(); c.arc(fx, gy - 34, fw * 0.2, Math.PI * 1.55, Math.PI * 2); c.lineTo(fx, gy - 34); c.fill();
      for (let i = -3; i <= 3; i++) { R(0, c, fx + i * Math.round(fw / 8), gy - 34, 5, 34, "#d0d4ea"); R(0, c, fx + i * Math.round(fw / 8) + 3, gy - 34, 2, 34, "#a8acc6"); R(0, c, fx + i * Math.round(fw / 8) - 1, gy - 36, 7, 2, "#ffffff"); }
      R(0, c, fx - 8, gy - 24, 16, 24, "#14162a"); R(0, c, fx - 6, gy - 26, 12, 2, "#14162a"); // the gate
    }
    // the Dangai: faint paper panels and speeding streaks
    const dang = clamp((hook - 450) / 250, 0, 1) * clamp((1300 - hook) / 250, 0, 1);
    if (dang > 0) {
      layer(g, hx, 0.7, 30, (k, x, m, r) => { if (inZone(m, 650, 1150)) { c.fillStyle = "rgba(220,230,255," + 0.07 * dang + ")"; c.fillRect(x, 4, 10, gy - 4); c.fillStyle = "rgba(255,210,120," + 0.5 * dang + ")"; c.fillRect(x + 4, 8 + Math.floor(r() * 20), 2, 2); } });
      for (const s of N.streaks) { const sx = Math.round(((s.x * w - ((moving ? now : 0) * s.sp) / 700 - hook * 0.9 / mpp) % w + w) % w); c.fillStyle = "rgba(200,220,255," + 0.35 * dang + ")"; c.fillRect(sx, Math.round(s.y * gy), s.len, 1); }
    }

    // near layer (moves with the ground): houses and walls
    layer(g, hx, 1, 40, (k, x, m, r) => {
      if (inZone(m, 0, 650)) { // houses and street lamps
        if (r() < 0.55) { const bh = 12 + Math.floor(r() * 12); R(0, c, x, gy - bh, 22, bh, "#161a42"); R(0, c, x - 1, gy - bh - 2, 24, 2, "#0c0e2a"); if (r() < 0.6) R(0, c, x + 4, gy - bh + 4, 3, 3, "#ffd36b"); if (r() < 0.5) R(0, c, x + 13, gy - bh + 4, 3, 3, "#ffd36b"); }
        else { R(0, c, x + 8, gy - 16, 1, 16, "#2a2d3a"); R(0, c, x + 6, gy - 17, 5, 2, "#ffe9a8"); glow(c, x + 8, gy - 14, 14, "255,225,150", 0.25); }
      } else if (inZone(m, 1150, 2100)) { // Rukongai: wooden houses, paper lanterns
        const bh = 10 + Math.floor(r() * 8);
        R(0, c, x, gy - bh, 30, bh, "#b8946a"); R(0, c, x - 3, gy - bh - 5, 36, 5, "#6a4a32"); R(0, c, x + 11, gy - bh - 8, 12, 3, "#6a4a32");
        R(0, c, x + 4, gy - bh + 3, 5, 6, "#3a2a1a"); R(0, c, x + 20, gy - bh + 4, 6, 4, "#f4e6b0");
        if (r() < 0.6) { R(0, c, x + 14, gy - bh + 1, 2, 3, "#d2332a"); glow(c, x + 15, gy - bh + 2, 8, "255,120,80", 0.3); }
      } else if (inZone(m, 2100, 2900)) { // Seireitei: a long white wall with a tiled roof, and gates
        R(0, c, x, gy - 20, 42, 20, "#f4f4ff"); R(0, c, x, gy - 20, 42, 2, "#c8d4ee"); R(0, c, x - 2, gy - 25, 46, 5, "#3a5a9a"); R(0, c, x - 2, gy - 25, 46, 1, "#6a8ad0");
        if (k % 3 === 0) { R(0, c, x + 12, gy - 14, 18, 14, "#2a3050"); R(0, c, x + 14, gy - 16, 14, 2, "#c8d4ee"); }
      } else if (inZone(m, 2900, 4300)) { // dunes' dead trees
        if (r() < 0.45) { R(0, c, x + 4, gy - 16, 2, 16, "#f0f0f6"); R(0, c, x, gy - 12, 5, 1, "#f0f0f6"); R(0, c, x + 6, gy - 9, 5, 1, "#f0f0f6"); R(0, c, x - 1, gy - 13, 1, 2, "#f0f0f6"); }
      } else if (inZone(m, 4300, 5300)) { // the pillars before Las Noches
        R(0, c, x + 6, gy - 22, 6, 22, "#e0e0ee"); R(0, c, x + 4, gy - 24, 10, 2, "#ffffff"); R(0, c, x + 6, gy - 22, 1, 22, "#ffffff");
      }
    });

    // ground details: road lines, rails, paving
    for (let x = 0; x < w; x += 4) {
      const m = hook + (x - hx) * mpp;
      let line = null;
      if (inZone(m, 0, 650) && Math.floor(m / 14) % 2 === 0) line = "rgba(255,255,255,.55)";
      else if (inZone(m, 650, 1150)) line = "rgba(127,208,255,.9)";
      else if (inZone(m, 2100, 2900) && Math.floor(m / 24) % 2 === 0) line = "rgba(120,140,190,.5)";
      else if (inZone(m, 2900, 4300) && Math.floor(m / 31) % 3 === 0) line = "rgba(150,150,170,.5)";
      if (line) { c.fillStyle = line; c.fillRect(x, gy + Math.round((h - gy) * 0.35), 4, 1); }
    }
    c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(0, gy, w, 1);

    // petals in Seireitei, spirit motes in the dark, ash in the Dangai
    const pet = clamp((hook - 1700) / 300, 0, 1) * clamp((3100 - hook) / 300, 0, 1);
    if (pet > 0) for (const p of N.petals) { const px = Math.round((((p.x * w - t * p.sp * (moving ? 3 : 1) - hook / mpp * 0.4) % w) + w) % w), py = Math.round(((p.y * gy + t * 3 + Math.sin(t + p.ph) * 4) % gy + gy) % gy); c.fillStyle = "rgba(255,150,190," + 0.85 * pet + ")"; c.fillRect(px, py, 2, 1); c.fillRect(px + 1, py + 1, 1, 1); }
    if (night > 0) for (const p of N.motes) { const px = Math.round(p.x * w + Math.sin(t * 0.6 + p.ph) * 4), py = Math.round(gy - ((p.y * gy + t * p.sp * 4) % gy)); c.fillStyle = "rgba(150,210,255," + 0.6 * night + ")"; c.fillRect(px, py, 1, 1); }

    // the trail of masks, each on its own stake
    eachCatch(g.catches, now, (k, i, s, pop) => {
      const x = X(k.d, 1) - 26; // planted just behind him as he passes
      if (x < -20 || x > w + 20) return;
      mask(c, x, gy - 18, k.tier, s);
      if (pop) K.burst(x, gy - 22, k.tier >= 3 ? 10 : 4, k.tier >= 3);
    });

    // the runner: afterimages while he is moving, a reiatsu aura always
    glow(c, hx, gy - 14, 36, "255,150,70", moving ? 0.34 : 0.18);
    if (moving) {
      for (let i = 3; i >= 1; i--) runner(c, hx - i * 16, gy, t - i * 0.03, true, 0.14 * (4 - i));
      for (let i = 0; i < 5; i++) R(0, c, hx - 30 - i * 9 - Math.round(Math.random() * 4), gy - 4 - i * 4, 9, 1, "rgba(255,200,120," + (0.5 - i * 0.08) + ")");
      if (Math.random() < 0.5) K.burst(hx - 8, gy - 2, 1, false);
    }
    runner(c, hx, gy, t, moving, 1);

    const vg = c.createRadialGradient(w / 2, h * 0.5, h * 0.4, w / 2, h * 0.5, Math.max(w, h) * 0.8);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,10,.35)");
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
  }
  K.journeys.run = run;
  DOR.journeys = { ramp: ramp, wcol: wcol, SKY: SKY, WORLD: WORLD, edgeAt: edgeAt, clamp: clamp };
})();
