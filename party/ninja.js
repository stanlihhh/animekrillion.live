/* The ninja in the middle of the ring. Drawn with simple shapes, then put through the same kind of pixel filter as the
   world scenes (shrunk, colours stepped, hard edges, a dark outline), so it needs no hand placed pixels.
   He stands and breathes, and throws a shuriken at whoever's turn it is. When time runs out it goes off in smoke. */
(function () {
  "use strict";
  const DOR = (window.DOR = window.DOR || {});
  const TAU = Math.PI * 2;
  const OUT = [26, 16, 8];

  let cv = null, x2 = null, big = null, bx = null, cell = 4, W = 0, H = 0, raf = 0;
  let target = null, from = null, thrownAt = -1e9, hot = false, puffs = [];
  const still = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // shrinks what `paint` draws into hard pixels of `px` screen pixels, and puts it on the arena at (x, y)
  function stamp(x, y, w, h, paint) {
    const pw = Math.ceil(w / cell), ph = Math.ceil(h / cell);
    big.width = pw; big.height = ph;
    bx.setTransform(1 / cell, 0, 0, 1 / cell, 0, 0);
    paint(bx);
    bx.setTransform(1, 0, 0, 1, 0, 0);
    const im = bx.getImageData(0, 0, pw, ph), d = im.data, solid = new Uint8Array(pw * ph);
    for (let i = 0; i < pw * ph; i++) {
      const k = i * 4;
      solid[i] = d[k + 3] > 110 ? 1 : 0;
      if (solid[i]) { for (let c = 0; c < 3; c++) d[k + c] = Math.min(255, Math.round(d[k + c] / 24) * 24); d[k + 3] = 255; }
      else d[k + 3] = 0;
    }
    for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
      const at = j * pw + i;
      if (!solid[at] && ((i && solid[at - 1]) || (i < pw - 1 && solid[at + 1]) || (j && solid[at - pw]) || (j < ph - 1 && solid[at + pw]))) {
        const k = at * 4; d[k] = OUT[0]; d[k + 1] = OUT[1]; d[k + 2] = OUT[2]; d[k + 3] = 255;
      }
    }
    bx.putImageData(im, 0, 0);
    x2.drawImage(big, Math.round(x / cell), Math.round(y / cell));
  }

  const blob = (c, col, x, y, rx, ry) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };
  const limb = (c, col, pts, wd) => { c.strokeStyle = col; c.lineWidth = wd; c.lineCap = "round"; c.lineJoin = "round"; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); };

  // an original little ninja, 100 by 130 units, feet at the bottom
  function ninja(c, t, throwing, face) {
    const breathe = Math.sin(t * 2.4) * 2.2, blink = t % 3.7 < 0.14;
    const suit = "#2e3f73", dark = "#1d2850", red = "#d2463a";
    // scarf tails, streaming behind
    for (let k = 0; k < 2; k++) {
      const wob = Math.sin(t * 5 + k * 1.7) * 6;
      limb(c, k ? "#9c2f27" : red, [[50 - face * 8, 56 + breathe], [50 - face * 28, 54 + k * 8 + wob * 0.6 + breathe], [50 - face * 46, 58 + k * 12 + wob + breathe]], 7);
    }
    // sword across the back
    limb(c, "#6b4120", [[50 - face * 22, 30 + breathe], [50 + face * 16, 84 + breathe]], 6);
    limb(c, "#d6a021", [[50 - face * 26, 24 + breathe], [50 - face * 20, 33 + breathe]], 8);
    // legs
    limb(c, dark, [[43, 90], [34, 106], [33, 122]], 12);
    limb(c, dark, [[57, 90], [66, 106], [67, 122]], 12);
    blob(c, "#e8dcc0", 33, 120, 7, 4); blob(c, "#e8dcc0", 67, 120, 7, 4);
    // body and belt
    blob(c, suit, 50, 75 + breathe, 18, 22);
    limb(c, red, [[35, 84 + breathe], [65, 84 + breathe]], 7);
    // arms: one at the side, the other folded, or flung out after a throw
    limb(c, suit, [[50 - face * 14, 66 + breathe], [50 - face * 24, 80 + breathe], [50 - face * 20, 92 + breathe]], 10);
    blob(c, "#f0c9a0", 50 - face * 20, 93 + breathe, 5, 5);
    const hand = throwing ? [50 + face * 42, 54 + breathe] : [50 + face * 7, 72 + breathe];
    limb(c, suit, [[50 + face * 14, 66 + breathe], throwing ? [50 + face * 28, 60 + breathe] : [50 + face * 25, 77 + breathe], hand], 10);
    blob(c, "#f0c9a0", hand[0], hand[1], 6, 6);
    // head: hood, the strip of face, headband with a metal plate
    const hy = 36 + breathe * 1.3;
    blob(c, suit, 50, hy, 25, 23);
    blob(c, "#f0c9a0", 50 + face * 4, hy + 3, 17, 8);
    c.fillStyle = dark; c.fillRect(30, hy + 9, 40, 9);
    c.fillStyle = red; c.fillRect(25, hy - 13, 50, 10);
    c.fillStyle = "#cfd8e2"; c.fillRect(41 + face * 4, hy - 12, 18, 8);
    c.fillStyle = "#1a1008";
    [-7, 7].forEach((dx) => c.fillRect(50 + face * 4 + dx - 3, hy + (blink ? 3 : 0), 6, blink ? 2 : 7));
  }

  function shuriken(c, x, y, r, ang, col) {
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8, rr = i % 2 ? r * 0.36 : r; c[i ? "lineTo" : "moveTo"](Math.cos(a) * rr, Math.sin(a) * rr); }
    c.closePath(); c.fill();
    c.fillStyle = "#1a1008"; c.beginPath(); c.arc(0, 0, r * 0.18, 0, TAU); c.fill();
    c.restore();
  }

  const FLY_MS = 420;
  function frame(ts) {
    raf = 0;
    if (!cv || !cv.isConnected || !cv.offsetParent) return; // the game screen is not showing
    const host = cv.parentElement, w = host.clientWidth, h = host.clientHeight, t = still() ? 0 : ts / 1000;
    cell = (DOR.scene && DOR.scene.state && DOR.scene.state.cell) || 4;
    cell = Math.max(3, Math.min(4, cell)); // small sprites turn to mush in the biggest pixels
    const cw = Math.ceil(w / cell), ch = Math.ceil(h / cell);
    if (cw !== W || ch !== H) { W = cw; H = ch; cv.width = W; cv.height = H; cv.style.width = W * cell + "px"; cv.style.height = H * cell + "px"; }
    x2.clearRect(0, 0, W, H);
    x2.imageSmoothingEnabled = false;

    const size = Math.min(150, h * 0.46, w * 0.36), s = size / 130, cx = w / 2, cy = h / 2;
    const tx = target ? target.x * w : cx, ty = target ? target.y * h : cy;
    const face = target && tx < cx - 4 ? -1 : 1;
    const throwing = ts - thrownAt < 340;

    x2.fillStyle = "rgba(10,6,3,.35)"; x2.beginPath(); x2.ellipse(cx / cell, (cy + size * 0.48) / cell, (size * 0.3) / cell, (size * 0.07) / cell, 0, 0, TAU); x2.fill();
    stamp(cx - 70 * s, cy - size / 2 - 5 * s, 140 * s, size + 12 * s, (c) => { c.translate(20 * s, 5 * s); c.scale(s, s); ninja(c, t, throwing, face); });

    if (target) {
      const u = still() ? 1 : Math.min(1, (ts - thrownAt) / FLY_MS);
      const sx = from ? from.x * w : cx + face * size * 0.33, sy = from ? from.y * h : cy - size * 0.06;
      const x = sx + (tx - sx) * u, y = sy + (ty - sy) * u - Math.sin(u * Math.PI) * 26 + (u === 1 ? Math.sin(t * 4) * 3 : 0);
      const r = Math.max(15, size * 0.17);
      const ang = t * (u < 1 ? 22 : hot ? 16 : 2.5);
      const jitter = hot && !still() ? Math.sin(t * 50) * 2 : 0;
      if (hot && Math.floor(t * 8) % 2) { x2.fillStyle = "rgba(255,120,60,.45)"; x2.beginPath(); x2.arc(x / cell, y / cell, (r * 1.5) / cell, 0, TAU); x2.fill(); }
      stamp(x - r * 1.3 + jitter, y - r * 1.3, r * 2.6, r * 2.6, (c) => shuriken(c, r * 1.3, r * 1.3, r, ang, hot ? "#ff9a5c" : "#dfe8f2"));
    }

    // smoke, sparks: square puffs that drift apart and thin out
    puffs = puffs.filter((p) => ts - p.born < p.life);
    for (const p of puffs) {
      const u = (ts - p.born) / p.life;
      x2.globalAlpha = 1 - u * u;
      x2.fillStyle = p.col;
      const px = p.x * w + p.vx * u, py = p.y * h + p.vy * u - 14 * u, sz = Math.max(1, Math.round((p.size * (1 - u * 0.5)) / cell));
      x2.fillRect(Math.round(px / cell - sz / 2), Math.round(py / cell - sz / 2), sz, sz);
    }
    x2.globalAlpha = 1;
    if (!still()) raf = requestAnimationFrame(frame);
  }

  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  function puff(at, n, cols, reach) {
    const born = performance.now();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, d = reach * (0.3 + Math.random() * 0.7);
      puffs.push({ x: at.x, y: at.y, vx: Math.cos(a) * d, vy: Math.sin(a) * d, born: born, life: 500 + Math.random() * 400, size: 8 + Math.random() * 14, col: cols[i % cols.length] });
    }
  }

  DOR.ninja = {
    mount(host) {
      cv = document.createElement("canvas"); cv.className = "ninja-canvas"; cv.setAttribute("aria-hidden", "true");
      x2 = cv.getContext("2d");
      big = document.createElement("canvas"); bx = big.getContext("2d", { willReadFrequently: true });
      host.appendChild(cv);
    },
    // at: { x, y } as fractions of the arena. A new target gets a fresh throw, from the ninja or from the last player
    aim(at, key) {
      if (target && target.key === key) { target.x = at.x; target.y = at.y; }
      else { target = { x: at.x, y: at.y, key: key }; from = null; thrownAt = performance.now(); }
      kick();
    },
    hot(on) { hot = !!on; },
    boom(at) { puff(at, 34, ["#f4f1ea", "#b8b2a8", "#7d776b", "#ff9a3d", "#ffd23f"], 70); kick(); },
    cheer(at) { puff(at, 16, ["#fff3a8", "#ffd23f", "#ffffff"], 46); kick(); },
    reset() { target = null; puffs = []; hot = false; },
    wake: kick,
  };
})();
