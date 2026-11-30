/* The illustrated worlds: Naruto's climb (the view zooms out as you rise, until you can see the nations around the
   Land of Fire) and Bleach's run (a graphic-novel dash through five worlds). Both draw at full resolution with
   gradients, soft glows and layered silhouettes. scene.js owns the camera, the easing and the catches; these painters
   get the camera and paint the world. Everything is deterministic from fixed seeds, so a reload shows the same world. */
(function () {
  const DOR = (window.DOR = window.DOR || {});
  const K = DOR.sceneKit;
  if (!K) return;
  const TAU = Math.PI * 2;
  const rng = DOR.mulberry32;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, f) => a + (b - a) * f;
  const smooth = (e0, e1, x) => { const f = clamp((x - e0) / (e1 - e0), 0, 1); return f * f * (3 - 2 * f); };
  const mixC = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
  const rgb = (c) => "rgb(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + ")";
  const rgba = (c, a) => "rgba(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + "," + a + ")";
  const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };
  const wave = (x) => Math.sin(x) + Math.sin(x * 2.3 + 1.7) * 0.5 + Math.sin(x * 4.1 + 4) * 0.25; // -1.75..1.75

  // Colour at position m in a table [[m, [numbers...]], ...] (any length of number array mixes).
  function ramp(table, m) {
    if (m <= table[0][0]) return table[0][1].slice();
    for (let i = 1; i < table.length; i++) {
      if (m <= table[i][0]) return mixC(table[i - 1][1], table[i][1], (m - table[i - 1][0]) / (table[i][0] - table[i - 1][0]));
    }
    return table[table.length - 1][1].slice();
  }
  function lg(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s) => g.addColorStop(s[0], s[1])); return g; }
  function poly(c, pts, fill) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fillStyle = fill; c.fill(); }
  const glow = (c, x, y, r, col, a) => K.glow(c, x, y, r, col, a);
  const disc = (c, x, y, r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };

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

  // ====================================================================================================================
  //   NARUTO: THE CLIMB
  //   Altitude is in metres. The near world (the cliff, the village, the Hokage faces) is drawn in metres and zoomed about
  //   the climber, so it shrinks as you rise; far layers sink away more slowly, revealing the land and then the nations.
  // ====================================================================================================================
  const SKY = [[0, [8, 8, 30, 22, 18, 58, 56, 34, 86]], [900, [8, 10, 40, 20, 22, 66, 60, 40, 100]], [1800, [6, 8, 36, 16, 20, 62, 70, 48, 112]],
    [2800, [3, 4, 22, 8, 12, 46, 40, 50, 110]], [3800, [2, 3, 14, 6, 8, 32, 28, 30, 80]], [4500, [30, 4, 20, 70, 8, 40, 150, 30, 70]],
    [5200, [60, 6, 28, 130, 14, 50, 210, 50, 80]]]; // top, middle, horizon: a night that deepens, then turns crimson under the moon
  const zoomOf = (h) => 1 / (1 + h / 1400); // 1 at the ground, 0.5 at 1,400 m, about 0.22 at 4,900 m
  const SUMMIT = 0; // there is no mountain any more: you simply rise out of the village into the sky
  const edgeOf = () => 0; // (kept so the rope code stays simple: the line you rise along is straight)
  let CL = null;

  function climbWorld() {
    if (CL) return CL;
    const r = rng(777);
    const tex = document.createElement("canvas"); tex.width = tex.height = 256; // a rock texture, tiled
    const t = tex.getContext("2d");
    t.fillStyle = "#6a5a66"; t.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { t.fillStyle = r() < 0.5 ? "rgba(20,10,30," + (0.04 + r() * 0.08) + ")" : "rgba(255,230,220," + (0.02 + r() * 0.05) + ")"; t.fillRect(r() * 256, r() * 256, 4 + r() * 28, 2 + r() * 9); }
    for (let i = 0; i < 26; i++) { const y = r() * 256; t.fillStyle = "rgba(15,8,26," + (0.1 + r() * 0.12) + ")"; t.fillRect(0, y, 256, 1 + r() * 2); t.fillStyle = "rgba(255,225,210,.06)"; t.fillRect(0, y + 2, 256, 1); }
    for (let i = 0; i < 60; i++) { const x = r() * 256, y = r() * 256; t.strokeStyle = "rgba(10,5,20," + (0.14 + r() * 0.15) + ")"; t.lineWidth = 1; t.beginPath(); t.moveTo(x, y); t.lineTo(x + (r() - 0.5) * 6, y + 6 + r() * 14); t.stroke(); }
    CL = {
      tex: tex,
      stars: Array.from({ length: 170 }, () => ({ x: r(), y: r() * 0.7, a: 0.3 + r() * 0.7, ph: r() * 6, s: 0.6 + r() * 1.2 })),
      clouds: Array.from({ length: 46 }, () => ({ x: r(), m: 700 + r() * 1900, w: 90 + r() * 240, hh: 22 + r() * 40, sp: 0.2 + r() * 0.6 })),
      high: Array.from({ length: 16 }, () => ({ x: r(), y: r(), w: 60 + r() * 130, sp: 4 + r() * 10 })),
      birds: Array.from({ length: 14 }, () => ({ m: 300 + r() * 4200, x: r(), sp: 30 + r() * 40, ph: r() * 6 })),
      leaves: Array.from({ length: 70 }, () => ({ x: r(), y: r(), sp: 8 + r() * 14, c: r() < 0.5, ph: r() * 6, s: 1 + r() * 1.8 })),
      houses: Array.from({ length: 60 }, () => ({ w: 12 + r() * 14, hh: 8 + r() * 12, red: r() < 0.25, lit: r(), ph: r() * 6 })),
      pines: Array.from({ length: 70 }, () => ({ m: r() * 1000, off: 6 + r() * 60, s: 7 + r() * 10 })),
    };
    return CL;
  }

  function scroll(c, x, y, tier, s) { // a ninja scroll tied to the rope, in screen space
    const L = [20, 24, 28, 34, 42][tier] * s, H = [8, 9, 10, 12, 15][tier] * s, rib = ["#9aa4b0", "#4aa8ff", "#a266ff", "#ff8a3d", "#e0381a"][tier];
    if (tier >= 3) glow(c, x + L / 2, y, L * 1.4, tier === 4 ? "255,205,110" : "255,150,70", tier === 4 ? 0.45 : 0.28);
    c.save(); c.translate(x, y); c.rotate(-0.12);
    c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(1, H / 2 + 1, L, 2);
    c.fillStyle = lg(c, 0, -H / 2, 0, H / 2, [[0, tier === 4 ? "#fff1be" : "#fbf0d2"], [1, tier === 4 ? "#e8c46a" : "#d9c698"]]);
    c.beginPath(); if (c.roundRect) c.roundRect(0, -H / 2, L, H, H * 0.45); else c.rect(0, -H / 2, L, H); c.fill();
    c.fillStyle = "#7a4a22"; c.beginPath(); c.arc(0, 0, H * 0.58, 0, TAU); c.arc(L, 0, H * 0.58, 0, TAU); c.fill();
    c.fillStyle = rib; c.fillRect(L * 0.42, -H / 2 - 1, L * 0.16, H + 2);
    c.restore();
  }

  function tsukuyomi(c, x, y, r, a, t) { // the Infinite Tsukuyomi: a Rinnegan on the moon, ripples spreading, a red light falling on the world
    const w = c.canvas.width / (K.S.dpr || 1), h = c.canvas.height / (K.S.dpr || 1);
    poly(c, [[x - r * 0.5, y], [x + r * 0.5, y], [x + r * 1.7, h], [x - r * 1.7, h]], lg(c, 0, y, 0, h, [[0, "rgba(255,40,80," + 0.2 * a + ")"], [1, "rgba(255,40,80,0)"]]));
    c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip();
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(255,60,80," + 0.55 * a + ")"); g.addColorStop(0.6, "rgba(190,20,50," + 0.45 * a + ")"); g.addColorStop(1, "rgba(100,0,30," + 0.55 * a + ")");
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    for (let i = 1; i <= 8; i++) { c.strokeStyle = "rgba(90,6,28," + (0.55 * a) + ")"; c.lineWidth = Math.max(1, r * 0.014); c.beginPath(); c.arc(x, y, r * (i / 8.6) * (1 + 0.012 * Math.sin(t * 1.6 - i * 0.7)), 0, TAU); c.stroke(); } // the Rinnegan's ripples
    c.fillStyle = "rgba(30,0,12," + 0.8 * a + ")"; c.beginPath(); c.arc(x, y, r * 0.1, 0, TAU); c.fill();
    for (let i = 0; i < 3; i++) { // three tomoe on the inner ring
      const an = t * 0.12 + (i * TAU) / 3, tx = x + Math.cos(an) * r * 0.5, ty = y + Math.sin(an) * r * 0.5;
      c.save(); c.translate(tx, ty); c.rotate(an + Math.PI / 2); c.fillStyle = "rgba(24,0,10," + 0.9 * a + ")";
      c.beginPath(); c.arc(0, 0, r * 0.075, 0, TAU); c.fill(); c.beginPath(); c.moveTo(r * 0.06, -r * 0.02); c.quadraticCurveTo(r * 0.16, r * 0.07, r * 0.06, r * 0.16); c.quadraticCurveTo(r * 0.12, r * 0.06, r * 0.03, -r * 0.01); c.fill(); c.restore();
    }
    c.restore();
    glow(c, x, y, r * 1.6, "255,50,90", 0.3 * a * (0.8 + 0.2 * Math.sin(t * 2)));
  }

  function climb(c, now, t, g) {
    const w = g.w, h = g.h, hook = g.hook, W = climbWorld();
    const z = zoomOf(hook), ppm0 = h / 420, k = ppm0 * z;
    const ax = w * (g.hx || 0.36), ay = h * (g.ay || 0.6), cx = edgeOf(hook);
    const p = clamp(hook / 4900, 0, 1);
    const sky = ramp(SKY, hook);
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, rgb(sky.slice(0, 3))], [0.55, rgb(sky.slice(3, 6))], [1, rgb(sky.slice(6, 9))]]);
    c.fillRect(0, 0, w, h);

    // --- the night sky: stars, and a moon that grows as you climb towards it until the Infinite Tsukuyomi appears on it ---
    const starA = clamp(0.5 + hook / 1500, 0, 1);
    for (const s of W.stars) { const a = s.a * starA * (0.6 + 0.4 * Math.sin(t * 1.7 + s.ph)); if (a > 0.04) { c.fillStyle = "rgba(255,255,255," + a + ")"; c.beginPath(); c.arc(s.x * w, s.y * h, s.s, 0, TAU); c.fill(); } }
    const grow = smooth(1500, 4700, hook), tsu = smooth(3700, 4700, hook);
    const mr = h * (0.065 + 0.36 * grow), mx = lerp(w * 0.76, w * 0.62, grow), my = lerp(ay - h * 0.1 + hook * 0.1 * (h / 700), h * 0.34, grow);
    glow(c, mx, my, mr * 3.2, tsu > 0.05 ? "255,70,100" : "225,225,255", 0.26 + 0.2 * tsu);
    c.fillStyle = lg(c, mx - mr, my - mr, mx + mr, my + mr, [[0, rgb(mixC([255, 252, 238], [255, 200, 200], tsu))], [1, rgb(mixC([206, 200, 190], [170, 60, 80], tsu))]]);
    c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill();
    c.fillStyle = "rgba(160,150,150," + 0.4 * (1 - tsu) + ")"; c.beginPath(); c.arc(mx - mr * 0.28, my - mr * 0.2, mr * 0.2, 0, TAU); c.arc(mx + mr * 0.3, my + mr * 0.28, mr * 0.14, 0, TAU); c.arc(mx + mr * 0.05, my - mr * 0.5, mr * 0.09, 0, TAU); c.fill();
    if (tsu > 0.02) tsukuyomi(c, mx, my, mr, tsu, t);
    // high clouds, drifting with the wind (screen space)
    for (const hc of W.high) {
      const y = (hc.y * h * 0.8 + hook * 0.03 * (h / 700)) % (h * 1.1) - h * 0.05, x = ((hc.x * (w + 300) + t * hc.sp) % (w + 300)) - 150;
      c.fillStyle = hook < 3600 ? "rgba(170,160,225,.15)" : "rgba(255,150,180,.18)";
      c.beginPath(); c.ellipse(x, y, hc.w, hc.w * 0.1, 0, 0, TAU); c.fill();
    }

    // --- far layers: they sink more slowly than you rise, so the land below you comes into view ---
    const sink = (f) => ay + hook * (h / 1500) * f; // baseline of a far layer
    const fogC = mixC(sky.slice(6, 9), [255, 220, 200], 0.2);
    const ridge = (f, col, amp, seed, base) => {
      const y0 = sink(f) + base * h;
      if (y0 > h + amp * 2) return;
      c.beginPath(); c.moveTo(-10, h + 10);
      for (let x = -10; x <= w + 10; x += 8) c.lineTo(x, y0 - (wave((x + seed * 90 + hook * 0.02 * f * 90) / (w * 0.09)) * 0.5 + 0.9) * amp);
      c.lineTo(w + 10, h + 10); c.closePath();
      c.fillStyle = lg(c, 0, y0 - amp * 2, 0, y0 + amp, [[0, rgb(col)], [1, rgb(fogC)]]); c.fill();
    };
    if (hook > 600) {
      const reveal = smooth(600, 2400, hook);
      c.save(); c.globalAlpha = reveal;
      ridge(0.28, mixC([54, 34, 82], fogC, 0.45), h * 0.07, 1, 0.14);
      ridge(0.17, mixC([70, 46, 98], fogC, 0.6), h * 0.06, 2, 0.12);
      ridge(0.09, mixC([92, 62, 112], fogC, 0.72), h * 0.05, 3, 0.1);
      c.restore();
      // the Land of Fire below: a valley, with lit villages
      const vy = sink(0.12) + 0.2 * h;
      if (vy < h) {
        c.save(); c.globalAlpha = reveal * 0.9;
        c.fillStyle = lg(c, 0, vy, 0, h, [[0, rgba(mixC([40, 52, 70], fogC, 0.5), 0)], [0.25, rgba(mixC([34, 44, 62], fogC, 0.3), 0.85)], [1, "rgba(20,26,40,.95)"]]); c.fillRect(0, vy, w, h - vy);
        for (let i = 0; i < 60; i++) { const lx = hash(i * 7) * w, ly = vy + 14 + hash(i * 13) * (h - vy - 20); c.fillStyle = "rgba(255,206,120," + (0.35 + 0.35 * Math.sin(t * 1.3 + i)) + ")"; c.fillRect(lx, ly, 2, 2); }
        c.restore();
      }
    }

    // --- the near world, in metres, zoomed about the climber ---
    c.save();
    c.translate(ax - cx * k, ay + hook * k); c.scale(k, k); // world point (x metres, -altitude metres) -> screen
    const top = hook + ay / k + 200, bot = hook - (h - ay) / k - 200; // altitudes on screen
    const left = cx - ax / k - 100, right = cx + (w - ax) / k + 100;

    // the village at the foot of everything
    if (bot < 60) {
      c.fillStyle = lg(c, 0, 0, 0, 500, [[0, "#1c1434"], [1, "#05030a"]]); c.fillRect(left, 0, right - left, 2000); // earth
      c.save(); c.scale(2.2, 2.2); // the village, drawn large so it reads at the start
      c.fillStyle = lg(c, 0, -90, 0, 0, [[0, "rgba(255,150,90,0)"], [1, "rgba(255,150,90,.18)"]]); c.fillRect(left, -90, right - left, 90);
      for (let x = Math.floor(left / 2.2 / 30) * 30, kk = 0; x < right / 2.2; x += 30, kk++) {
        const b = W.houses[Math.abs(Math.round(x / 30)) % W.houses.length];
        if (Math.abs(x - 90) < 30) continue; // room for the Hokage tower
        c.fillStyle = "#1c1636"; c.fillRect(x, -b.hh, b.w, b.hh);
        poly(c, [[x - 3, -b.hh], [x + b.w / 2, -b.hh - b.w * 0.34], [x + b.w + 3, -b.hh]], b.red ? "#8a2a3a" : "#3a2152");
        if (b.lit > 0.3) { c.fillStyle = "rgba(255,214,120," + (0.75 + 0.25 * Math.sin(t * 0.9 + b.ph)) + ")"; c.fillRect(x + 2, -b.hh + 3, 3, 3); c.fillRect(x + b.w - 6, -b.hh + 3, 3, 3); glow(c, x + 3, -b.hh + 4, 14, "255,200,110", 0.18); }
      }
      const tx = 90; // (the tower stands a little to the right of the climber's line) // the Hokage tower with its round red roof
      c.fillStyle = "#26193e"; c.fillRect(tx, -34, 36, 34); poly(c, [[tx - 6, -34], [tx + 18, -48], [tx + 42, -34]], "#a02a3a"); c.fillStyle = "#a02a3a"; c.fillRect(tx + 12, -58, 12, 12); c.fillStyle = "#ffd36b"; c.fillRect(tx + 17, -66, 2, 8);
      c.fillStyle = "rgba(255,214,120,.9)"; c.fillRect(tx + 6, -26, 6, 6); c.fillRect(tx + 24, -26, 6, 6);
      glow(c, tx + 18, -20, 90, "255,170,90", 0.18);
      c.restore();
    }

    // a sea of cloud that you climb out of
    const cs = smooth(300, 1000, hook);
    for (const cl of W.clouds) {
      const x = cx + (cl.x * 4600 - 2300) + Math.sin(t * 0.2 * cl.sp + cl.m) * 18;
      if (cl.m > top || cl.m < bot) continue;
      c.fillStyle = "rgba(176,170,232," + 0.6 * cs + ")";
      c.beginPath(); c.ellipse(x, -cl.m, cl.w, cl.hh, 0, 0, TAU); c.fill();
      c.fillStyle = "rgba(104,96,170," + 0.35 * cs + ")";
      c.beginPath(); c.ellipse(x + cl.w * 0.1, -cl.m + cl.hh * 0.5, cl.w * 0.9, cl.hh * 0.6, 0, 0, TAU); c.fill();
    }

    for (const lf of W.leaves) { // wind-blown leaves near the climber
      const lm = hook + (lf.y - 0.4) * (h / k) * 1.4 - ((t * lf.sp * 3) % 60), lx = cx + 6 + lf.x * 420 + Math.sin(t * 1.3 + lf.ph) * 14 - ((t * lf.sp * 5) % 300);
      c.fillStyle = lf.c ? "rgba(110,190,80,.9)" : "rgba(240,130,50,.9)"; c.beginPath(); c.ellipse(lx, -lm, lf.s * 1.6, lf.s * 0.8, lf.ph + t, 0, TAU); c.fill();
    }
    for (const b of W.birds) { // birds
      const bx = cx + ((b.x * 900 + t * b.sp) % 1400) - 300, by = -b.m + Math.sin(t * 0.8 + b.ph) * 4, f = Math.sin(t * 7 + b.ph) * 2.2;
      if (-by > top || -by < bot) continue;
      c.strokeStyle = "rgba(20,10,30,.8)"; c.lineWidth = 1.2 / Math.max(0.3, k); c.beginPath(); c.moveTo(bx - 4, by - f); c.quadraticCurveTo(bx - 1.5, by - 2 + f * 0.4, bx, by); c.quadraticCurveTo(bx + 1.5, by - 2 + f * 0.4, bx + 4, by - f); c.stroke();
    }
    c.restore();

    // --- the rope, the scrolls hanging from it, and the climber (screen space, constant size) ---
    const wy = (m) => ay + (hook - m) * k;
    c.strokeStyle = "rgba(255,238,206,.75)"; c.lineWidth = 1.6; c.beginPath();
    const ry0 = Math.min(h + 10, wy(0));
    for (let y = ay; y <= ry0; y += 6) { const m = hook - (y - ay) / k, rx = ax + (edgeOf(m) - cx) * k + 5 + Math.sin(y * 0.05 + t) * 0.9; if (y === ay) c.moveTo(rx, y); else c.lineTo(rx, y); }
    c.stroke();
    eachCatch(g.catches, now, (kc, i, s, pop) => {
      const y = wy(kc.d); if (y < -30 || y > h + 30) return;
      const x = ax + (edgeOf(kc.d) - cx) * k + 9;
      scroll(c, x, y, kc.tier, s);
      if (pop) K.burst(x + 14, y, kc.tier >= 3 ? 12 : 5, kc.tier >= 3);
    });
    // No character: the camera itself rises. A whirl of leaves around a soft chakra light marks where you are on the rope.
    const going = K.D.dur > 0 && now < K.D.t0 + K.D.dur, fx = ax + 6, fy = ay;
    glow(c, fx, fy, 190, "255,190,110", 0.12 + 0.2 * (1 - p)); glow(c, fx, fy, 56, "130,225,255", 0.5);
    for (let i = 0; i < 26; i++) {
      const a = t * (going ? 5.5 : 1.7) + i * 0.55, rr = 12 + (i % 6) * 6.5 + Math.sin(t * 1.3 + i) * 2.4, lx = fx + Math.cos(a) * rr, ly = fy + 20 - i * 1.9 + Math.sin(a * 1.0 + i) * 5;
      c.save(); c.translate(lx, ly); c.rotate(a * 1.3); c.fillStyle = i % 2 ? "rgba(120,205,90,.95)" : "rgba(246,140,56,.95)";
      c.beginPath(); c.ellipse(0, 0, 4.2, 2, 0, 0, TAU); c.fill(); c.strokeStyle = "rgba(60,40,20,.35)"; c.lineWidth = 0.7; c.beginPath(); c.moveTo(-4, 0); c.lineTo(4, 0); c.stroke(); c.restore();
    }
    disc(c, fx, fy, 4.5, "rgba(255,255,255,.92)");

    const vg = c.createRadialGradient(w / 2, h * 0.5, h * 0.4, w / 2, h * 0.5, Math.max(w, h) * 0.85);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(8,4,24,.38)");
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
  }
  K.journeys.climb = climb;

  // ====================================================================================================================
  //   BLEACH: THE ASCENT
  //   A Substitute Soul Reaper badge floats up through the realms: Karakura Town, the Dangai, Rukongai, the Seireitei,
  //   Hueco Mundo, the Wandenreich and, at the very top, the Soul King's Royal Palace. Altitude is in metres.
  // ====================================================================================================================
  const ZN = [["kara", -1e9, 600], ["dang", 600, 1200], ["ruku", 1200, 2000], ["seir", 2000, 2800], ["hueco", 2800, 3600], ["wand", 3600, 4300], ["palace", 4300, 1e9]];
  const CEN = { kara: 300, dang: 900, ruku: 1600, seir: 2400, hueco: 3200, wand: 3950, palace: 4800 };
  // sky top, middle, horizon, by altitude
  const WORLD = [
    [-400, [5, 7, 28, 14, 22, 70, 46, 70, 140]], [500, [5, 7, 28, 14, 22, 70, 46, 70, 140]],
    [700, [2, 2, 8, 6, 6, 16, 28, 28, 48]], [1100, [2, 2, 8, 6, 6, 16, 28, 28, 48]],
    [1300, [58, 38, 92, 172, 84, 92, 255, 170, 96]], [1900, [86, 70, 130, 220, 130, 110, 255, 196, 130]],
    [2100, [70, 140, 226, 150, 200, 244, 236, 246, 255]], [2700, [70, 140, 226, 150, 200, 244, 236, 246, 255]],
    [2900, [0, 0, 4, 6, 6, 16, 34, 34, 56]], [3500, [0, 0, 4, 6, 6, 16, 34, 34, 56]],
    [3700, [6, 6, 22, 34, 30, 70, 150, 150, 210]], [4200, [6, 6, 22, 34, 30, 70, 150, 150, 210]],
    [4450, [40, 30, 86, 196, 150, 120, 255, 236, 180]], [5300, [60, 44, 110, 230, 186, 130, 255, 244, 200]],
  ];
  const wcol = (m) => ramp(WORLD, m);
  const MASK = { s: [0.8, 0.9, 1.05, 1.25, 1.5] };
  let RN = null;
  function riseWorld() {
    if (RN) return RN;
    const r = rng(2024);
    RN = {
      stars: Array.from({ length: 200 }, () => ({ x: r(), y: r(), a: 0.3 + r() * 0.7, ph: r() * 6, s: 0.5 + r() * 1.3 })),
      motes: Array.from({ length: 90 }, () => ({ x: r(), y: r(), sp: 6 + r() * 14, ph: r() * 6, s: 1 + r() * 2 })),
      petals: Array.from({ length: 70 }, () => ({ x: r(), y: r(), sp: 20 + r() * 40, ph: r() * 6, s: 2 + r() * 3 })),
      streaks: Array.from({ length: 40 }, () => ({ x: r(), y: r(), len: 60 + r() * 200, sp: 0.6 + r() * 1.6, a: 0.1 + r() * 0.3 })),
      cres: {},
    };
    return RN;
  }
  function zoneWeights(m) { // how much of each realm is around altitude m (they overlap over a short stretch and always add up to 1)
    const B = 200, out = [];
    ZN.forEach((z) => { const a = clamp((m - (z[1] - B / 2)) / B, 0, 1), b = clamp(((z[2] + B / 2) - m) / B, 0, 1), wgt = Math.min(a, b); if (wgt > 0.01) out.push([z[0], wgt]); });
    return out;
  }

  function bareTree(c, x, y, len, ang, wd, depth, seed, col) { // a bone-white dead tree: forked branches
    if (depth === 0 || len < 4) return;
    const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
    c.strokeStyle = col; c.lineWidth = wd; c.lineCap = "round"; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo((x + x2) / 2 + Math.sin(seed * 7) * len * 0.12, (y + y2) / 2, x2, y2); c.stroke();
    const r = hash(seed * 31 + depth);
    bareTree(c, x2, y2, len * (0.68 + r * 0.12), ang - 0.5 - r * 0.3, wd * 0.68, depth - 1, seed * 3 + 1, col);
    bareTree(c, x2, y2, len * (0.62 + r * 0.12), ang + 0.45 + r * 0.35, wd * 0.66, depth - 1, seed * 3 + 2, col);
    if (depth > 3 && r > 0.4) bareTree(c, (x + x2) / 2, (y + y2) / 2, len * 0.5, ang - 0.9, wd * 0.5, depth - 2, seed * 3 + 5, col);
  }

  function hollowMask(c, x, y, s, tier, float) { // a hollow mask (on a stake in the ground, or floating in the air)
    const H = float ? 0 : 120 * s, mw = 52 * s, mh = 66 * s;
    if (!float) {
      c.fillStyle = "rgba(0,0,0,.25)"; c.beginPath(); c.ellipse(x, y, 20 * s, 5 * s, 0, 0, TAU); c.fill();
      c.fillStyle = lg(c, x - 3, 0, x + 3, 0, [[0, "#3a2818"], [1, "#6a4a30"]]); c.fillRect(x - 3 * s, y - H, 6 * s, H);
    }
    const my = float ? y : y - H - mh * 0.35;
    if (tier >= 3 || float) glow(c, x, my, mw * (tier === 4 ? 2.8 : tier >= 3 ? 1.9 : 1.3), tier === 4 ? "255,215,120" : "170,220,255", tier === 4 ? 0.5 : tier >= 3 ? 0.3 : 0.18);
    if (tier >= 1) { c.fillStyle = "#ece7da"; c.beginPath(); c.moveTo(x - mw * 0.4, my - mh * 0.34); c.lineTo(x - mw * 0.62, my - mh * 0.78); c.lineTo(x - mw * 0.18, my - mh * 0.5); c.fill(); c.beginPath(); c.moveTo(x + mw * 0.4, my - mh * 0.34); c.lineTo(x + mw * 0.62, my - mh * 0.78); c.lineTo(x + mw * 0.18, my - mh * 0.5); c.fill(); }
    c.fillStyle = lg(c, x - mw / 2, my, x + mw / 2, my, [[0, "#d8d2c4"], [0.5, tier === 4 ? "#fff6dc" : "#fbf8ef"], [1, "#c8c2b2"]]);
    c.beginPath(); c.ellipse(x, my, mw / 2, mh / 2, 0, 0, TAU); c.fill();
    c.strokeStyle = "rgba(60,50,40,.5)"; c.lineWidth = 1.4 * s; c.stroke();
    c.fillStyle = "#14141c"; c.beginPath(); c.ellipse(x - mw * 0.2, my - mh * 0.06, mw * 0.11, mh * 0.13, -0.45, 0, TAU); c.ellipse(x + mw * 0.2, my - mh * 0.06, mw * 0.11, mh * 0.13, 0.45, 0, TAU); c.fill();
    if (tier >= 2) { c.strokeStyle = "#d2332a"; c.lineWidth = 3.2 * s; c.lineCap = "round"; c.beginPath(); c.moveTo(x - mw * 0.42, my - mh * 0.1); c.quadraticCurveTo(x - mw * 0.34, my + mh * 0.2, x - mw * 0.22, my + mh * 0.42); c.moveTo(x + mw * 0.42, my - mh * 0.1); c.quadraticCurveTo(x + mw * 0.34, my + mh * 0.2, x + mw * 0.22, my + mh * 0.42); c.moveTo(x, my - mh * 0.5); c.lineTo(x, my - mh * 0.24); c.stroke(); }
    c.strokeStyle = "#14141c"; c.lineWidth = 1.5 * s; c.beginPath(); c.moveTo(x - mw * 0.2, my + mh * 0.3); c.quadraticCurveTo(x, my + mh * 0.38, x + mw * 0.2, my + mh * 0.3); c.stroke();
    if (tier >= 2) { c.fillStyle = "#14141c"; for (let i = -2; i <= 2; i++) c.fillRect(x + i * mw * 0.07 - 1, my + mh * 0.3, 2, mh * 0.08); }
    if (tier === 4) { c.fillStyle = "#ffd23a"; for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(x + i * mw * 0.22 - mw * 0.08, my - mh * 0.45); c.lineTo(x + i * mw * 0.22, my - mh * (i === 0 ? 0.95 : 0.78)); c.lineTo(x + i * mw * 0.22 + mw * 0.08, my - mh * 0.45); c.fill(); } }
  }

  // The Substitute Soul Reaper badge: an inverted pentagon of bronze, a black field crossed with two gold bands, and the skull.
  function badge(c, x, y, R, ang) {
    c.save(); c.translate(x, y); c.rotate(ang);
    const pent = (r) => { c.beginPath(); for (let k = 0; k < 5; k++) { const a = Math.PI / 2 + (k * TAU) / 5; (k ? c.lineTo : c.moveTo).call(c, Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); };
    c.strokeStyle = "#4a3a22"; c.lineWidth = R * 0.12; c.lineCap = "round"; c.lineJoin = "round"; // the cord, knotted above
    c.beginPath(); c.moveTo(-R * 0.18, -R * 0.78); c.bezierCurveTo(-R * 0.5, -R * 1.5, R * 0.5, -R * 1.5, R * 0.18, -R * 0.78); c.stroke();
    c.strokeStyle = "#6a5636"; c.lineWidth = R * 0.05; c.stroke();
    pent(R); c.fillStyle = lg(c, -R, -R, R, R, [[0, "#cdb868"], [1, "#7e6c30"]]); c.fill(); c.strokeStyle = "#3d3118"; c.lineWidth = R * 0.04; c.stroke();
    pent(R * 0.84); c.fillStyle = "#0b0a0f"; c.fill();
    c.save(); pent(R * 0.84); c.clip();
    c.lineCap = "butt";
    for (const d of [1, -1]) { // the two gold bands
      c.strokeStyle = lg(c, -R, -R, R, R, [[0, "#d6c06c"], [1, "#8e7b36"]]); c.lineWidth = R * 0.3; c.beginPath(); c.moveTo(-R * d, -R); c.lineTo(R * d, R); c.stroke();
      c.strokeStyle = "#0b0a0f"; c.lineWidth = R * 0.05; c.beginPath(); c.moveTo(-R * d, -R); c.lineTo(R * d, R); c.stroke();
    }
    c.restore();
    c.fillStyle = "#0b0a0f"; c.beginPath(); c.moveTo(-R * 0.5, -R * 0.52); c.lineTo(R * 0.5, -R * 0.52); c.lineTo(R * 0.6, R * 0.12); c.lineTo(R * 0.36, R * 0.5); c.lineTo(-R * 0.36, R * 0.5); c.lineTo(-R * 0.6, R * 0.12); c.closePath(); c.fill(); // the skull's dark rim
    const sk = () => { c.beginPath(); c.moveTo(-R * 0.44, -R * 0.46); c.lineTo(R * 0.44, -R * 0.46); c.lineTo(R * 0.52, R * 0.1); c.lineTo(R * 0.3, R * 0.4); c.lineTo(-R * 0.3, R * 0.4); c.lineTo(-R * 0.52, R * 0.1); c.closePath(); };
    sk(); c.fillStyle = lg(c, 0, -R * 0.5, 0, R * 0.4, [[0, "#e0cb78"], [1, "#9a8640"]]); c.fill();
    c.fillStyle = "#0b0a0f"; c.beginPath(); c.ellipse(-R * 0.22, -R * 0.06, R * 0.17, R * 0.14, -0.25, 0, TAU); c.ellipse(R * 0.22, -R * 0.06, R * 0.17, R * 0.14, 0.25, 0, TAU); c.fill(); // the eyes
    c.beginPath(); c.moveTo(0, R * 0.08); c.lineTo(-R * 0.05, R * 0.2); c.lineTo(R * 0.05, R * 0.2); c.closePath(); c.fill(); // the nose
    c.strokeStyle = "#0b0a0f"; c.lineWidth = R * 0.035; c.beginPath(); c.moveTo(-R * 0.3, R * 0.27); c.lineTo(R * 0.3, R * 0.27); for (let k = -2; k <= 2; k++) { c.moveTo(k * R * 0.12, R * 0.27); c.lineTo(k * R * 0.12, R * 0.4); } c.stroke(); // the teeth
    c.restore();
  }

  function quincyCross(c, x, y, r, a, rot) {
    c.save(); c.translate(x, y); c.rotate(rot);
    c.strokeStyle = "rgba(200,220,255," + 0.6 * a + ")"; c.lineWidth = Math.max(1, r * 0.012);
    c.beginPath(); c.arc(0, 0, r * 1.02, 0, TAU); c.arc(0, 0, r * 0.84, 0, TAU); c.stroke();
    for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); poly(c, [[0, -r * 0.84], [r * 0.09, -r * 0.34], [0, -r * 0.1], [-r * 0.09, -r * 0.34]], "rgba(210,228,255," + 0.5 * a + ")"); }
    c.restore();
  }

  function rise(c, now, t, g) {
    const w = g.w, h = g.h, hook = g.hook, N = riseWorld();
    const ppm = h / 900, ax = w * (g.hx || 0.5), ay = h * (g.ay || 0.6), u = h / 600, going = K.D.dur > 0 && now < K.D.t0 + K.D.dur;
    const Y = (alt, f) => ay - (alt - hook) * ppm * (f == null ? 1 : f); // where an altitude is on screen
    const zw = zoneWeights(hook + 120), wt = (id) => { const z = zw.find((q) => q[0] === id); return z ? z[1] : 0; };
    const night = clamp(wt("kara") + wt("dang") * 0.5 + wt("hueco") + wt("wand") * 0.8, 0, 1);
    const col = wcol(hook + 120);
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, rgb(col.slice(0, 3))], [0.6, rgb(col.slice(3, 6))], [1, rgb(col.slice(6, 9))]]); c.fillRect(0, 0, w, h);
    for (const s of N.stars) { const a = s.a * night * (0.55 + 0.45 * Math.sin(t * 1.6 + s.ph)); if (a > 0.04) { c.fillStyle = "rgba(255,255,255," + a + ")"; c.beginPath(); c.arc(s.x * w, s.y * h * 0.8, s.s, 0, TAU); c.fill(); } }
    const across = (step, off, fn) => { for (let i = 0, x = off - step; x < w + step; x += step, i++) fn(x, rng(i * 97 + (off | 0) + 5), i); };
    const rect = (x, y, bw, bh, f) => { c.fillStyle = f; c.fillRect(x, y, bw, bh); };

    // --- the great things in each realm's sky ---
    const km = wt("kara"); // Karakura's full moon, huge
    if (km > 0.02) { const mx = w * 0.72, my = h * 0.26 + (hook + 400) * ppm * 0.06, r = h * 0.11; glow(c, mx, my, r * 4, "210,220,255", 0.3 * km); c.fillStyle = lg(c, 0, my - r, 0, my + r, [[0, "rgba(255,255,248," + km + ")"], [1, "rgba(222,226,238," + km + ")"]]); c.beginPath(); c.arc(mx, my, r, 0, TAU); c.fill(); c.fillStyle = "rgba(180,186,204," + 0.35 * km + ")"; c.beginPath(); c.arc(mx - r * 0.3, my - r * 0.2, r * 0.18, 0, TAU); c.arc(mx + r * 0.25, my + r * 0.3, r * 0.12, 0, TAU); c.fill(); }
    const sm = wt("ruku") + wt("seir") * 0.5; // the dusk sun over Rukongai
    if (sm > 0.02) { const sx = w * 0.5, sy = h * 0.52 + (hook - 1600) * ppm * 0.18, r = h * 0.09; glow(c, sx, sy, h * 0.8, "255,150,80", 0.35 * sm); glow(c, sx, sy, h * 0.3, "255,225,160", 0.5 * sm); c.fillStyle = "rgba(255,238,200," + 0.95 * sm + ")"; c.beginPath(); c.arc(sx, sy, r, 0, TAU); c.fill(); }
    const hm = wt("hueco"); // Hueco Mundo's crescent: enormous
    if (hm > 0.02) {
      const mx = w * 0.68, my = h * 0.3 + (hook - 3200) * ppm * 0.08, r = Math.round(h * 0.2);
      glow(c, mx, my, r * 3.4, "190,205,255", 0.24 * hm);
      if (!N.cres[r]) { const sh = document.createElement("canvas"); sh.width = Math.ceil(r * 2.4); sh.height = Math.ceil(r * 2.4); const s2 = sh.getContext("2d"), cx0 = sh.width / 2, cy0 = sh.height / 2; s2.fillStyle = lg(s2, cx0 - r, cy0 - r, cx0 + r * 0.4, cy0 + r, [[0, "#ffffff"], [1, "#cfd6f0"]]); s2.beginPath(); s2.arc(cx0, cy0, r, 0, TAU); s2.fill(); s2.globalCompositeOperation = "destination-out"; s2.beginPath(); s2.arc(cx0 + r * 0.42, cy0 - r * 0.08, r * 0.9, 0, TAU); s2.fill(); N.cres[r] = sh; }
      const sh = N.cres[r]; c.save(); c.globalAlpha = hm; c.drawImage(sh, mx - sh.width / 2, my - sh.height / 2); c.restore();
    }
    const qm = wt("wand"); // the Wandenreich's Quincy cross, a pale sun
    if (qm > 0.02) { const qx = w * 0.5, qy = h * 0.3 + (hook - 3950) * ppm * 0.1; glow(c, qx, qy, h * 0.7, "190,205,255", 0.22 * qm); quincyCross(c, qx, qy, h * 0.24, qm, t * 0.05); }
    const pm = wt("palace"); // the Royal Palace: rays of gold out of the top of the sky
    if (pm > 0.02) {
      const rx = w * 0.5, ry = -h * 0.1;
      for (let i = 0; i < 16; i++) { const a = Math.PI / 2 + (i - 7.5) * 0.17 + Math.sin(t * 0.2 + i) * 0.03; poly(c, [[rx, ry], [rx + Math.cos(a - 0.035) * h * 2, ry + Math.sin(a - 0.035) * h * 2], [rx + Math.cos(a + 0.035) * h * 2, ry + Math.sin(a + 0.035) * h * 2]], "rgba(255,236,170," + (0.07 + 0.05 * Math.sin(t * 0.8 + i * 2)) * pm + ")"); }
      glow(c, rx, h * 0.1, h * 0.9, "255,230,160", 0.4 * pm);
    }

    // --- far layers, one per realm, sinking more slowly than you rise; each fades in and out with its realm ---
    const far = {
      kara: (yF, yM) => {
        across(70, 0, (x, r) => { const bh = (0.1 + r() * 0.2) * h, bw = 44 + r() * 30; rect(x, yF - bh, bw, bh + h, lg(c, 0, yF - bh, 0, yF, [[0, "#0d1442"], [1, "#223575"]])); for (let j = 0; j < 8; j++) if (r() < 0.4) rect(x + 6 + (j % 3) * 12, yF - bh + 8 + Math.floor(j / 3) * 15, 4, 6, "rgba(255,226,150,.55)"); });
        across(130, 40, (x, r, i) => { const bh = (0.18 + r() * 0.26) * h, bw = 90 + r() * 50; rect(x, yM - bh, bw, bh + h, lg(c, 0, yM - bh, 0, yM, [[0, "#070b26"], [1, "#101a4a"]])); for (let j = 0; j < 18; j++) if (r() < 0.45) rect(x + 10 + (j % 5) * 16, yM - bh + 14 + Math.floor(j / 5) * 26, 8, 12, r() < 0.7 ? "rgba(255,220,140,.9)" : "rgba(170,210,255,.85)"); if (r() < 0.3) rect(x + bw / 2 - 1, yM - bh - 6, 3, 3, "rgba(255,70,70," + (0.5 + 0.5 * Math.sin(t * 2 + i)) + ")"); });
      },
      dang: (yF, yM) => {
        across(150, 30, (x, r) => { const ph = (0.36 + r() * 0.3) * h; rect(x, yM - ph, 90, ph, "rgba(225,232,255,.07)"); c.strokeStyle = "rgba(225,232,255,.12)"; c.lineWidth = 1; for (let j = 1; j < 6; j++) { c.beginPath(); c.moveTo(x + j * 15, yM - ph); c.lineTo(x + j * 15, yM); c.stroke(); } for (let j = 1; j < 5; j++) { c.beginPath(); c.moveTo(x, yM - ph * j / 5); c.lineTo(x + 90, yM - ph * j / 5); c.stroke(); } });
        for (let i = 0; i < 6; i++) { const bx = (i * 0.19 + 0.05) * w + Math.sin(t * 0.2 + i) * 30; poly(c, [[bx, 0], [bx + 60, 0], [bx + 60 - h * 0.3, h], [bx - h * 0.3, h]], lg(c, bx, 0, bx - h * 0.3, h, [[0, "rgba(220,230,255,.18)"], [1, "rgba(220,230,255,0)"]])); }
      },
      ruku: (yF, yM) => {
        across(200, 0, (x, r) => { c.fillStyle = "rgba(110,64,92,.9)"; c.beginPath(); c.moveTo(x - 10, yF + h); c.lineTo(x - 10, yF); c.quadraticCurveTo(x + 90, yF - h * (0.08 + r() * 0.12), x + 190, yF); c.lineTo(x + 190, yF + h); c.fill(); });
        across(150, 20, (x, r) => { const bh = 60 + r() * 70, bw = 100 + r() * 40; rect(x, yM - bh, bw, bh + h, "#2a1824"); poly(c, [[x - 12, yM - bh], [x + bw / 2, yM - bh - 38], [x + bw + 12, yM - bh]], "#16090f"); rect(x + 14, yM - bh + 16, 16, 20, "rgba(255,196,110,.85)"); rect(x + bw - 30, yM - bh + 16, 16, 20, "rgba(255,196,110,.85)"); glow(c, x + 22, yM - bh + 26, 36, "255,170,90", 0.28); });
      },
      seir: (yF, yM) => {
        across(130, 10, (x, r) => { const th = (0.22 + r() * 0.3) * h, tw = 34 + r() * 14, tx = x + 40; rect(tx, yF - th, tw, th + h, lg(c, tx, 0, tx + tw, 0, [[0, "#cfd9ef"], [1, "#f4f8ff"]])); for (let j = 0; j < 3; j++) { poly(c, [[tx - 12 + j * 3, yF - th + j * 26 + 14], [tx + tw / 2, yF - th + j * 26 - 12], [tx + tw + 12 - j * 3, yF - th + j * 26 + 14]], "#3f66b8"); rect(tx - 10 + j * 3, yF - th + j * 26 + 12, tw + 20 - j * 6, 2, "#6f94dc"); } });
        const wy = yM - h * 0.22; rect(0, wy, w, h * 2, lg(c, 0, wy, 0, wy + h * 0.3, [[0, "#ffffff"], [1, "#d8def0"]])); rect(0, wy - 14, w, 14, "#2c56a6"); rect(0, wy - 14, w, 4, "#4a78cc");
        c.strokeStyle = "rgba(20,40,100,.35)"; c.lineWidth = 1; for (let x = 0; x < w; x += 8.5) { c.beginPath(); c.moveTo(x, wy - 14); c.lineTo(x, wy); c.stroke(); }
        c.fillStyle = "#1c2448"; c.beginPath(); c.moveTo(w * 0.2, wy + h * 0.5); c.lineTo(w * 0.2, wy + 40); c.quadraticCurveTo(w * 0.2 + 40, wy - 10, w * 0.2 + 80, wy + 40); c.lineTo(w * 0.2 + 80, wy + h * 0.5); c.fill();
      },
      hueco: (yF, yM) => {
        across(200, 0, (x, r) => { c.fillStyle = "rgba(120,124,150,.8)"; c.beginPath(); c.moveTo(x - 20, yF + h); c.lineTo(x - 20, yF); c.quadraticCurveTo(x + 80, yF - h * (0.05 + r() * 0.1), x + 180, yF); c.lineTo(x + 180, yF + h); c.fill(); });
        const tx = w * 0.22, th = h * 0.32; // Las Noches' white tower and dome
        rect(tx, yM - th, 50, th + h, lg(c, tx, 0, tx + 50, 0, [[0, "#e6e9fa"], [1, "#b6bbdb"]])); c.fillStyle = "#e0e4f8"; c.beginPath(); c.arc(tx + 25, yM - th, 38, Math.PI, 0); c.fill(); rect(tx - 6, yM - th, 62, 8, "#ffffff"); glow(c, tx + 25, yM - th, 90, "200,210,255", 0.14);
        across(190, 60, (x, r, i) => { if (r() > 0.5) bareTree(c, x + 60, yM, 50 + r() * 40, -Math.PI / 2 + (r() - 0.5) * 0.3, 5, 5, i + 3, "rgba(150,154,176,.8)"); });
      },
      wand: (yF, yM) => {
        across(90, 0, (x, r) => { const sh = (0.14 + r() * 0.3) * h, sw = 18 + r() * 12; rect(x, yF - sh, sw, sh + h, lg(c, x, 0, x + sw, 0, [[0, "#c9cbef"], [1, "#eef0ff"]])); poly(c, [[x - 3, yF - sh], [x + sw / 2, yF - sh - sw * 2.6], [x + sw + 3, yF - sh]], "#dfe2ff"); rect(x + sw / 2 - 1, yF - sh * 0.7, 2, 14, "rgba(120,170,255,.9)"); });
        across(220, 30, (x, r) => { const bh = (0.18 + r() * 0.12) * h; rect(x, yM - bh, 160, bh + h, lg(c, 0, yM - bh, 0, yM, [[0, "#f2f3ff"], [1, "#bcc0e8"]])); c.fillStyle = "#6f74b4"; for (let j = 0; j < 3; j++) { c.beginPath(); c.moveTo(x + 18 + j * 50, yM); c.lineTo(x + 18 + j * 50, yM - bh * 0.5); c.quadraticCurveTo(x + 36 + j * 50, yM - bh * 0.78, x + 54 + j * 50, yM - bh * 0.5); c.lineTo(x + 54 + j * 50, yM); c.fill(); } glow(c, x + 80, yM - bh * 0.8, 60, "170,200,255", 0.2); });
      },
      palace: (yF, yM) => {
        const px = w * 0.74, pw = h * 0.07; // the Soul King's pillar of crystal light
        glow(c, px, yF - h * 0.5, h * 0.7, "255,235,170", 0.3);
        poly(c, [[px - pw, yF], [px - pw * 0.4, yF - h * 1.4], [px + pw * 0.4, yF - h * 1.4], [px + pw, yF]], lg(c, 0, yF - h * 1.4, 0, yF, [[0, "rgba(255,255,240,.95)"], [1, "rgba(255,226,150,.8)"]]));
        for (let j = 1; j < 6; j++) { c.strokeStyle = "rgba(255,214,120," + (0.5 - j * 0.05) + ")"; c.lineWidth = 2; c.beginPath(); c.ellipse(px, yF - h * 0.22 * j, pw * (1.2 - j * 0.06), pw * 0.22, 0, 0, TAU); c.stroke(); }
        across(190, 20, (x) => { rect(x, yM - h * 1.2, 34, h * 1.2 + h, lg(c, x, 0, x + 34, 0, [[0, "#fff8e0"], [1, "#e8d49a"]])); rect(x - 8, yM - h * 1.2, 50, 10, "#ffe9a8"); rect(x - 6, yM - 14, 46, 14, "#ffe9a8"); });
      },
    };
    for (const q of zw) {
      const f = far[q[0]], C = CEN[q[0]]; if (!f || q[1] < 0.02) continue;
      c.save(); c.globalAlpha = q[1];
      f(ay + h * 0.2 + (hook - C) * ppm * 0.35, ay + h * 0.3 + (hook - C) * ppm * 0.65);
      c.restore();
      const hz = wcol(C).slice(6, 9); // haze: far things melt into the horizon
      c.fillStyle = lg(c, 0, h * 0.4, 0, h, [[0, rgba(hz, 0)], [1, rgba(hz, 0.3 * q[1])]]); c.fillRect(0, h * 0.4, w, h * 0.6);
    }

    // --- the platforms you pass: each realm has a floating land of its own, with its buildings on it ---
    const island = (P, colr, rim) => { const y = Y(P); if (y > h + 20 || y < -h * 0.4) return null; c.fillStyle = lg(c, 0, y, 0, y + h * 0.28, [[0, rgba(colr, 0.97)], [1, rgba(colr, 0)]]); c.fillRect(0, y, w, h * 0.28); c.fillStyle = rim; c.fillRect(0, y - 1, w, 2.5); return y; };
    let y0 = Y(0); // Karakura Town: rooftops, a water tower and power lines, down to the ground
    if (y0 < h + 40) {
      rect(0, y0, w, h - y0 + 2, "#0a0e2a");
      across(86, 0, (x, r, i) => { const bh = (22 + r() * 52) * u, bw = 60 + r() * 24; rect(x, y0 - bh, bw, bh + 300, "#10173f"); rect(x, y0 - bh, bw, 3, "#2a3a7a"); for (let j = 0; j < 12; j++) if (r() < 0.4) rect(x + 8 + (j % 3) * 18, y0 - bh + 10 + Math.floor(j / 3) * 18, 7, 9, "rgba(255,226,150,.8)"); });
      const wx = w * 0.82, wb = y0 - 80 * u; rect(wx - 2, wb, 4, 80 * u, "#070a22"); rect(wx + 30 * u, wb, 4, 80 * u, "#070a22"); c.fillStyle = "#070a22"; c.fillRect(wx - 8, wb - 38 * u, 50 * u, 38 * u); poly(c, [[wx - 12, wb - 38 * u], [wx + 17 * u, wb - 54 * u], [wx + 54 * u, wb - 38 * u]], "#070a22");
      const lx = w * 0.14; rect(lx, y0 - 150 * u, 4, 150 * u, "#060820"); rect(lx - 26, y0 - 138 * u, 56, 3, "#060820"); c.strokeStyle = "rgba(6,8,32,.9)"; c.lineWidth = 1.4; for (const dy of [138, 128]) { c.beginPath(); c.moveTo(lx - 24, y0 - dy * u); c.quadraticCurveTo(w * 0.3, y0 - (dy - 18) * u, w * 0.5, y0 - dy * u + 6); c.stroke(); }
    }
    let y1 = island(760, [34, 36, 60], "rgba(160,200,255,.8)"); // the Dangai: a shelf of pale light with shoji panels
    if (y1 != null) across(120, 10, (x, r) => { const ph = (0.18 + r() * 0.22) * h; rect(x, y1 - ph, 60 * u, ph, "rgba(225,235,255,.14)"); c.strokeStyle = "rgba(225,235,255,.4)"; c.lineWidth = 1; c.strokeRect(x, y1 - ph, 60 * u, ph); for (let j = 1; j < 3; j++) { c.beginPath(); c.moveTo(x + j * 20 * u, y1 - ph); c.lineTo(x + j * 20 * u, y1); c.stroke(); } glow(c, x + 30 * u, y1, 60, "170,210,255", 0.2); });
    let y2 = island(1340, [66, 38, 44], "rgba(255,170,110,.8)"); // Rukongai: huts under red lanterns
    if (y2 != null) across(110, 0, (x, r, i) => { const bh = (18 + r() * 24) * u, bw = 70 * u; rect(x, y2 - bh, bw, bh, "#2a1824"); poly(c, [[x - 8, y2 - bh], [x + bw / 2, y2 - bh - 26 * u], [x + bw + 8, y2 - bh]], "#150911"); rect(x + 10, y2 - bh * 0.7, 12, 14, "rgba(255,196,110,.9)"); if (i % 3 === 0) { rect(x + bw + 6, y2 - 70 * u, 3, 70 * u, "#4a3224"); glow(c, x + bw + 7, y2 - 56 * u, 36, "255,110,70", 0.5); c.fillStyle = "#e0402a"; c.beginPath(); c.ellipse(x + bw + 7, y2 - 56 * u, 7, 9, 0, 0, TAU); c.fill(); } });
    let y3 = island(2140, [226, 232, 248], "rgba(70,110,200,.9)"); // the Seireitei: white walls under blue-tiled roofs
    if (y3 != null) across(150, 0, (x, r, i) => { const bh = (24 + r() * 30) * u, bw = 110 * u; rect(x, y3 - bh, bw, bh, "#f6f8ff"); poly(c, [[x - 10, y3 - bh], [x + bw / 2, y3 - bh - 28 * u], [x + bw + 10, y3 - bh]], "#2c56a6"); rect(x - 10, y3 - bh - 2, bw + 20, 4, "#6f94dc"); if (i % 3 === 1) { rect(x + bw + 14, y3 - 100 * u, 22 * u, 100 * u, "#e4eaf8"); for (let j = 0; j < 3; j++) poly(c, [[x + bw + 8, y3 - 100 * u + j * 28 * u + 14], [x + bw + 14 + 11 * u, y3 - 100 * u + j * 28 * u - 8], [x + bw + 20 + 22 * u, y3 - 100 * u + j * 28 * u + 14]], "#3f66b8"); } });
    let y4 = island(2940, [188, 190, 214], "rgba(230,236,255,.9)"); // Hueco Mundo: pale sand and bone-white trees
    if (y4 != null) across(220, 0, (x, r, i) => { bareTree(c, x + 90, y4 + 4, (50 + r() * 60) * u, -Math.PI / 2 + (r() - 0.5) * 0.25, 9 * u, 6, i * 11 + 1, "#eef0fa"); });
    let y5 = island(3740, [206, 208, 238], "rgba(150,190,255,.9)"); // the Wandenreich: white spires and the glow of Quincy light
    if (y5 != null) across(130, 0, (x, r) => { const sh = (50 + r() * 90) * u, sw = 24 * u; rect(x, y5 - sh, sw, sh, lg(c, x, 0, x + sw, 0, [[0, "#d2d4f4"], [1, "#f6f7ff"]])); poly(c, [[x - 4, y5 - sh], [x + sw / 2, y5 - sh - sw * 2.4], [x + sw + 4, y5 - sh]], "#e6e8ff"); rect(x + sw / 2 - 1, y5 - sh * 0.6, 2, 18 * u, "rgba(110,160,255,.95)"); glow(c, x + sw / 2, y5 - sh * 0.5, 40, "130,170,255", 0.25); });
    let y6 = island(4380, [240, 222, 160], "rgba(255,240,170,.95)"); // the Royal Palace: gold, and pillars that go on up
    if (y6 != null) across(170, 0, (x) => { rect(x, y6 - 230 * u, 40 * u, 230 * u, lg(c, x, 0, x + 40 * u, 0, [[0, "#fff8e0"], [1, "#e0c880"]])); rect(x - 8, y6 - 236 * u, 40 * u + 16, 10, "#ffe9a8"); rect(x - 6, y6 - 12, 40 * u + 12, 12, "#ffe9a8"); glow(c, x + 20 * u, y6 - 120 * u, 90, "255,225,150", 0.18); });

    // --- drifting things: petals in the Seireitei, spirit motes elsewhere, golden dust in the palace ---
    const pet = wt("seir"), mot = wt("hueco") + wt("dang") + wt("kara") * 0.2 + wt("wand") * 0.7, gd = wt("palace");
    if (pet > 0.02) for (const p of N.petals) { const px = (((p.x * w - t * p.sp * (going ? 2 : 1)) % w) + w) % w, py = (((p.y * h + t * 24 + Math.sin(t * 1.2 + p.ph) * 14) % h) + h) % h; c.fillStyle = "rgba(255,150,190," + 0.85 * pet + ")"; c.beginPath(); c.ellipse(px, py, p.s, p.s * 0.55, p.ph + t, 0, TAU); c.fill(); }
    if (mot > 0.02) for (const p of N.motes) { const px = p.x * w + Math.sin(t * 0.6 + p.ph) * 12, py = h - ((p.y * h + t * p.sp * 4) % h); glow(c, px, py, 3.4 * p.s, "170,220,255", 0.85 * mot); }
    if (gd > 0.02) for (const p of N.motes) { const px = p.x * w + Math.sin(t * 0.5 + p.ph) * 18, py = h - ((p.y * h + t * p.sp * 3) % h); glow(c, px, py, 3 * p.s, "255,226,140", 0.9 * gd); }

    // --- the thread of reiatsu you rise along, the masks hanging on it, and the badge ---
    const tEnd = Math.min(h + 10, Y(0));
    if (tEnd > ay) { c.strokeStyle = "rgba(190,225,255,.55)"; c.lineWidth = 1.4; c.beginPath(); for (let y = ay; y <= tEnd; y += 6) { const xx = ax + Math.sin(y * 0.04 + t * 1.3) * 1.6; if (y === ay) c.moveTo(xx, y); else c.lineTo(xx, y); } c.stroke(); }
    eachCatch(g.catches, now, (k, i, s, pop) => {
      const y = Y(k.d); if (y < -50 || y > h + 50) return;
      const side = i % 2 ? 1 : -1, x = ax + side * (40 + (i % 3) * 12) * u, by = y + Math.sin(t * 1.2 + i) * 3;
      c.strokeStyle = "rgba(190,225,255,.4)"; c.lineWidth = 1; c.beginPath(); c.moveTo(ax, y); c.lineTo(x, by); c.stroke();
      glow(c, x, by, (10 + k.tier * 6) * u * s, k.tier === 4 ? "255,215,120" : k.tier >= 3 ? "255,170,90" : "170,220,255", 0.55); disc(c, x, by, (2 + k.tier * 0.5) * u * s, "rgba(255,255,255,.9)"); // a small light of reiatsu (no masks)
      if (pop) K.burst(x, by, k.tier >= 3 ? 14 : 6, k.tier >= 3);
    });
    // The badge floats up on its own reiatsu: a pulsing aura, a slow ring of light, wisps that stream down from it and
    // motes that spiral up around it. It drifts gently, and surges when you gain height.
    const R = h * 0.045, drift = Math.sin(t * 0.8) * 5 + Math.sin(t * 1.9) * 1.8, bx = ax + Math.sin(t * 0.55) * 7, by = ay + drift - (going ? 6 : 0);
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.1), surge = going ? 1 : 0;
    glow(c, bx, by + R * 0.4, R * (5 + pulse * 1.2 + surge * 2), "255,150,60", 0.26 + 0.14 * pulse + 0.2 * surge);
    glow(c, bx, by, R * (2.4 + pulse * 0.4), "190,225,255", 0.3 + 0.18 * pulse);
    for (let i = 0; i < 3; i++) { // spirit-energy rings expanding from the badge and fading
      const f = ((t * (0.35 + surge * 0.5) + i / 3) % 1);
      c.strokeStyle = "rgba(190,225,255," + 0.45 * (1 - f) + ")"; c.lineWidth = 1.4; c.beginPath(); c.ellipse(bx, by + R * 0.2, R * (1.2 + f * 3.4), R * (0.38 + f * 1.1), 0, 0, TAU); c.stroke();
    }
    for (let i = 0; i < 9; i++) { // wisps of reiatsu streaming down from the badge, so it reads as rising
      const ph = (t * (0.5 + surge * 0.7) + i * 0.173) % 1, wx = bx + Math.sin(i * 2.3 + t * 1.2) * R * (0.5 + ph * 0.8), wy = by + R * 0.7 + ph * R * (3.2 + surge * 2.5);
      glow(c, wx, wy, R * (0.55 - ph * 0.3), i % 2 ? "255,190,110" : "180,225,255", 0.55 * (1 - ph));
    }
    for (let i = 0; i < 16; i++) { // motes spiralling up around it
      const ph = (t * (0.28 + (i % 4) * 0.06) + i * 0.0625) % 1, ang = ph * 9 + i * 1.7, rr = R * (1.1 + 0.9 * Math.sin(ph * Math.PI)), mx = bx + Math.cos(ang) * rr, my = by + R * 1.3 - ph * R * 4.2 + Math.sin(ang) * rr * 0.25;
      glow(c, mx, my, R * 0.28, i % 3 ? "255,236,190" : "170,220,255", 0.9 * Math.sin(ph * Math.PI));
    }
    if (going) {
      for (const q of N.streaks) { const sy = (((q.y * h * 1.4 - t * 1500 * q.sp) % (h * 1.4)) + h * 1.4) % (h * 1.4); c.fillStyle = "rgba(255,255,255," + q.a * 0.4 + ")"; c.fillRect(q.x * w, h - sy, 1.4, q.len * 0.5); }
      if (Math.random() < 0.8) K.burst(bx + (Math.random() - 0.5) * R * 1.4, by + R * 0.9, 1, false);
    }
    badge(c, bx, by, R, Math.sin(t * 0.9) * 0.09 + Math.sin(t * 1.7) * 0.03 + (going ? Math.sin(t * 6) * 0.03 : 0));

    const vg = c.createRadialGradient(w / 2, h * 0.5, h * 0.35, w / 2, h * 0.5, Math.max(w, h) * 0.8);
    vg.addColorStop(0, "rgba(0,0,10,0)"); vg.addColorStop(1, "rgba(0,0,10,.45)");
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
  }
  K.journeys.rise = rise;

  // ====================================================================================================================
  //   HUNTER x HUNTER: THE VOYAGE
  //   The Black Whale sails out of Lake Mobius, across the open sea and through a storm, under the stars, to the Dark
  //   Continent. The whale is drawn from the same shapes as the title screen. Distance is in metres.
  // ====================================================================================================================
  const ZH = [["lake", -1e9, 600], ["open", 600, 1400], ["kakin", 1400, 2200], ["storm", 2200, 3000], ["star", 3000, 3800], ["dark", 3800, 1e9]];
  // sky top, middle, horizon, then the sea at the surface and in the deep
  const HWORLD = [
    [-400, [70, 90, 160, 190, 150, 190, 255, 200, 160, 70, 110, 150, 26, 50, 86]], [500, [70, 90, 160, 190, 150, 190, 255, 200, 160, 70, 110, 150, 26, 50, 86]],
    [700, [60, 140, 230, 140, 200, 245, 225, 242, 255, 40, 130, 190, 12, 60, 110]], [1300, [60, 140, 230, 140, 200, 245, 225, 242, 255, 40, 130, 190, 12, 60, 110]],
    [1500, [60, 40, 110, 220, 110, 100, 255, 190, 110, 90, 70, 120, 26, 24, 56]], [2100, [60, 40, 110, 220, 110, 100, 255, 190, 110, 90, 70, 120, 26, 24, 56]],
    [2300, [30, 36, 56, 60, 70, 92, 100, 110, 130, 40, 60, 80, 14, 24, 38]], [2900, [30, 36, 56, 60, 70, 92, 100, 110, 130, 40, 60, 80, 14, 24, 38]],
    [3100, [4, 6, 22, 14, 20, 60, 40, 50, 100, 20, 40, 90, 4, 8, 28]], [3700, [4, 6, 22, 14, 20, 60, 40, 50, 100, 20, 40, 90, 4, 8, 28]],
    [3900, [14, 4, 20, 50, 10, 40, 120, 20, 50, 40, 10, 40, 8, 2, 12]], [5300, [14, 4, 20, 50, 10, 40, 120, 20, 50, 40, 10, 40, 8, 2, 12]],
  ];
  const hcol = (m) => ramp(HWORLD, m);
  function hzone(m) {
    const B = 200, out = [];
    ZH.forEach((z) => { const a = clamp((m - (z[1] - B / 2)) / B, 0, 1), b = clamp(((z[2] + B / 2) - m) / B, 0, 1), wgt = Math.min(a, b); if (wgt > 0.01) out.push([z[0], wgt]); });
    return out;
  }
  const CARDC = [["#9aa3b8", "#5d667c"], ["#5aa2ff", "#2a5fb0"], ["#b07cff", "#6a3fb8"], ["#ffa24a", "#b8601a"], ["#ffe074", "#c89a1c"]]; // Greed Island card colours by rarity tier
  let HN = null;
  function sailWorld() {
    if (HN) return HN;
    const r = rng(4242);
    HN = {
      stars: Array.from({ length: 220 }, () => ({ x: r(), y: r() * 0.9, a: 0.3 + r() * 0.7, ph: r() * 6, s: 0.5 + r() * 1.4 })),
      rain: Array.from({ length: 140 }, () => ({ x: r(), y: r(), sp: 0.7 + r() * 0.8, len: 10 + r() * 16 })),
      gulls: Array.from({ length: 9 }, () => ({ x: r(), y: 0.1 + r() * 0.3, sp: 14 + r() * 22, ph: r() * 6 })),
      motes: Array.from({ length: 60 }, () => ({ x: r(), y: r(), sp: 3 + r() * 8, ph: r() * 6, s: 1 + r() * 2 })),
      clouds: Array.from({ length: 14 }, () => ({ x: r(), y: 0.05 + r() * 0.35, w: 90 + r() * 200, sp: 3 + r() * 9 })),
    };
    return HN;
  }
  function hTiles(E, f, tileW, cb) { // far scenery, tile by tile; the 4th value is where the tile sits along the voyage
    const tm = tileW / E.ppm / f;
    const k0 = Math.floor((E.hook - E.hx / E.ppm / f - tm) / tm), k1 = Math.ceil((E.hook + (E.w - E.hx) / E.ppm / f) / tm) + 1;
    for (let k = k0; k <= k1; k++) cb(k, E.hx + (k * tm - E.hook) * E.ppm * f, rng(Math.abs(k) * 7919 + 13), k * tm);
  }
  let WH = null;
  function whalePaths() {
    if (WH) return WH;
    WH = { dome: new Path2D("M22 206 C30 150 84 98 196 94 C292 92 338 150 346 206 Z"), line: new Path2D("M60 132 C100 108 150 98 196 96"), grin: new Path2D("M24 196 C30 186 52 180 74 186 L98 206 L26 206 Z"),
      teeth: new Path2D("M40 186 L42 206 M50 184 L53 206 M60 184 L64 206 M70 186 L75 206 M80 191 L86 206"), ramp: new Path2D("M262 176 L282 176 L292 210 L270 210 Z"), boat: new Path2D("M312 212 q8 6 20 0 l-3 -5 h-14z") };
    return WH;
  }
  function whale(c, lit, t) { // in the title screen's own coordinates (360 x 270); the caller moves and scales them
    const P = whalePaths();
    c.lineJoin = "round"; c.lineCap = "round";
    if (lit > 0.02) { // the lighthouse beam sweeps ahead of the whale at night
      const sw = Math.sin(t * 0.7) * 26;
      poly(c, [[239, 80.5], [-420, 40 + sw], [-420, 120 + sw]], lg(c, 239, 0, -420, 0, [[0, "rgba(255,226,150," + 0.5 * lit + ")"], [1, "rgba(255,226,150,0)"]]));
    }
    c.fillStyle = "#0e1020"; c.strokeStyle = "#05060d"; c.lineWidth = 4; c.fill(P.dome); c.stroke(P.dome);
    c.fillStyle = "rgba(43,49,80,.9)";
    for (const e of [[118, 128, 13, 9, -24], [288, 134, 12, 9, 20]]) { c.beginPath(); c.ellipse(e[0], e[1], e[2], e[3], (e[4] * Math.PI) / 180, 0, TAU); c.fill(); }
    c.strokeStyle = "rgba(43,49,80,.7)"; c.lineWidth = 2; c.stroke(P.line);
    c.fillStyle = "#f4f1fb"; c.strokeStyle = "#05060d"; c.lineWidth = 2.5; c.fill(P.grin); c.stroke(P.grin); c.lineWidth = 1.6; c.stroke(P.teeth);
    c.lineWidth = 2; c.fillStyle = "#fff"; c.beginPath(); c.arc(62, 158, 8, 0, TAU); c.fill(); c.stroke(); c.fillStyle = "#05060d"; c.beginPath(); c.arc(62, 158, 3.6, 0, TAU); c.fill();
    const ring = [[206, 100, 46, 9, "#d9dcec"], [206, 99, 35, 6.4, "#7c84a8"], [206, 98.5, 25, 4.6, "#d9dcec"], [206, 98, 14, 2.8, "#7c84a8"]]; // the terraced city on its back
    ring.forEach((e, i) => { c.fillStyle = e[4]; c.beginPath(); c.ellipse(e[0], e[1], e[2], e[3], 0, 0, TAU); c.fill(); if (i === 0) { c.lineWidth = 2.5; c.stroke(); } });
    if (lit > 0.02) { c.fillStyle = "rgba(255,220,140," + lit + ")"; for (let i = 0; i < 14; i++) c.fillRect(176 + i * 4.4, 97 + ((i * 7) % 3), 1.6, 1.6); }
    c.lineWidth = 2; c.fillStyle = "#ece8f7"; c.fillRect(236, 82, 6, 19); c.strokeRect(236, 82, 6, 19); c.fillStyle = "#8d94b8"; c.fillRect(234, 78, 10, 5); c.strokeRect(234, 78, 10, 5);
    c.fillStyle = "#ffd36b"; c.beginPath(); c.arc(239, 80.5, 1.8, 0, TAU); c.fill();
    if (lit > 0.02) glow(c, 239, 80.5, 26, "255,214,120", 0.8 * lit);
    c.lineWidth = 2.5; c.fillStyle = "#555c7e"; c.fill(P.ramp); c.stroke(P.ramp);
    c.lineWidth = 2; c.fillStyle = "#8d94b8"; c.fillRect(266, 206, 30, 6); c.strokeRect(266, 206, 30, 6);
    c.lineWidth = 1.8; c.fillStyle = "#d9dcec"; c.fill(P.boat); c.stroke(P.boat);
  }
  function gCard(c, x, y, s, tier, t, i) { // a Greed Island card bobbing on the water
    const cw = 20 * s, ch = 28 * s, col = CARDC[tier], bob = Math.sin(t * 1.4 + i) * 2.4 * s;
    c.fillStyle = "rgba(255,255,255,.22)"; c.beginPath(); c.ellipse(x, y + 1, cw * 0.95, cw * 0.22, 0, 0, TAU); c.fill(); // ripple
    if (tier >= 3) glow(c, x, y - ch * 0.6 + bob, cw * (tier === 4 ? 3.4 : 2.4), tier === 4 ? "255,226,120" : "255,170,80", tier === 4 ? 0.55 : 0.32);
    c.save(); c.translate(x, y - ch * 0.45 + bob); c.rotate(Math.sin(t * 0.9 + i * 2) * 0.12);
    c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(-cw / 2 + 1.5, -ch / 2 + 2, cw, ch);
    c.fillStyle = lg(c, 0, -ch / 2, 0, ch / 2, [[0, col[0]], [1, col[1]]]); c.fillRect(-cw / 2, -ch / 2, cw, ch);
    c.strokeStyle = tier === 4 ? "#fff3b8" : "#f6f2e6"; c.lineWidth = 1.6 * s; c.strokeRect(-cw / 2 + 1, -ch / 2 + 1, cw - 2, ch - 2);
    c.fillStyle = "rgba(255,255,255,.85)"; c.beginPath(); c.moveTo(0, -ch * 0.28); c.lineTo(cw * 0.26, 0); c.lineTo(0, ch * 0.28); c.lineTo(-cw * 0.26, 0); c.closePath(); c.fill();
    c.restore();
  }

  function sail(c, now, t, g) {
    const w = g.w, h = g.h, hook = g.hook, N = sailWorld(), W = whalePaths();
    const ppm = w / 900, hx = w * (g.hx || 0.3), gy = Math.round(h * (g.ay ? 0.8 : 0.64)), u = h / 600, going = K.D.dur > 0 && now < K.D.t0 + K.D.dur;
    const E = { w: w, h: h, hook: hook, hx: hx, ppm: ppm };
    const X = (m, f) => hx + (m - hook) * ppm * (f == null ? 1 : f);
    const mid = hook + (w * 0.5 - hx) / ppm, zw = hzone(mid), wt = (id) => { const z = zw.find((q) => q[0] === id); return z ? z[1] : 0; };
    const night = clamp(wt("star") + wt("dark") * 0.7 + wt("storm") * 0.2 + wt("lake") * 0.15, 0, 1);

    for (let x = 0; x < w; x += 6) { // sky, blended along the voyage
      const col = hcol(hook + (x - hx) / ppm);
      c.fillStyle = lg(c, 0, 0, 0, gy, [[0, rgb(col.slice(0, 3))], [0.6, rgb(col.slice(3, 6))], [1, rgb(col.slice(6, 9))]]);
      c.fillRect(x, 0, 6.5, gy + 2);
    }
    for (const s of N.stars) { const a = s.a * night * (0.55 + 0.45 * Math.sin(t * 1.6 + s.ph)); if (a > 0.04) { c.fillStyle = "rgba(255,255,255," + a + ")"; c.beginPath(); c.arc(s.x * w, s.y * gy, s.s, 0, TAU); c.fill(); } }

    // --- the sun, the moons and the weather of each stretch of water ---
    const lk = wt("lake"); // a pale dawn sun over the lake
    if (lk > 0.02) { const sx = w * 0.64, sy = gy - h * 0.1, r = h * 0.07; glow(c, sx, sy, h * 0.7, "255,190,150", 0.4 * lk); c.fillStyle = "rgba(255,244,220," + 0.95 * lk + ")"; c.beginPath(); c.arc(sx, sy, r, 0, TAU); c.fill(); }
    const op = wt("open"); // a bright noon, clouds and gulls
    if (op > 0.02) {
      const sx = w * 0.72, sy = h * 0.17; glow(c, sx, sy, h * 0.5, "255,250,220", 0.5 * op); c.fillStyle = "rgba(255,254,240," + op + ")"; c.beginPath(); c.arc(sx, sy, h * 0.055, 0, TAU); c.fill();
      for (const cl of N.clouds) { const cx = (((cl.x * (w + 300) - t * cl.sp - hook * ppm * 0.1) % (w + 300)) + w + 300) % (w + 300) - 150, cy = cl.y * gy; c.fillStyle = "rgba(255,255,255," + 0.7 * op + ")"; c.beginPath(); c.ellipse(cx, cy, cl.w, cl.w * 0.16, 0, 0, TAU); c.ellipse(cx - cl.w * 0.3, cy + cl.w * 0.02, cl.w * 0.6, cl.w * 0.14, 0, 0, TAU); c.fill(); }
      c.strokeStyle = "rgba(40,50,70," + 0.8 * op + ")"; c.lineWidth = 1.4;
      for (const gl of N.gulls) { const gx = (((gl.x * w - t * gl.sp) % w) + w) % w, gyy = gl.y * gy + Math.sin(t * 0.8 + gl.ph) * 6, f = Math.sin(t * 6 + gl.ph) * 3; c.beginPath(); c.moveTo(gx - 7, gyy - f); c.quadraticCurveTo(gx - 3, gyy - 4 + f * 0.4, gx, gyy); c.quadraticCurveTo(gx + 3, gyy - 4 + f * 0.4, gx + 7, gyy - f); c.stroke(); }
    }
    const kk = wt("kakin"); // a huge sun sinking into the sea
    if (kk > 0.02) { const sx = w * 0.6, sy = gy - h * 0.02, r = h * 0.12; glow(c, sx, sy, h * 0.95, "255,130,80", 0.45 * kk); glow(c, sx, sy, h * 0.4, "255,220,150", 0.5 * kk); c.save(); c.beginPath(); c.rect(0, 0, w, gy); c.clip(); c.fillStyle = "rgba(255,226,170," + 0.95 * kk + ")"; c.beginPath(); c.arc(sx, sy, r, 0, TAU); c.fill(); c.restore(); }
    const st = wt("storm"); // black cloud banks
    if (st > 0.02) { for (let i = 0; i < 9; i++) { const cx = (((i * 0.13 * w - t * (6 + i) - hook * ppm * 0.12) % (w + 400)) + w + 400) % (w + 400) - 200, cy = gy * (0.1 + (i % 4) * 0.13); c.fillStyle = "rgba(24,28,44," + 0.8 * st + ")"; c.beginPath(); c.ellipse(cx, cy, 190, 46, 0, 0, TAU); c.ellipse(cx + 80, cy + 18, 150, 40, 0, 0, TAU); c.fill(); } }
    const sr = wt("star"); // the moon, big and cold, and a river of stars
    if (sr > 0.02) { const mx = w * 0.7, my = h * 0.2, r = h * 0.09; glow(c, mx, my, r * 4, "190,205,255", 0.26 * sr); c.fillStyle = lg(c, 0, my - r, 0, my + r, [[0, "rgba(255,255,248," + sr + ")"], [1, "rgba(206,214,236," + sr + ")"]]); c.beginPath(); c.arc(mx, my, r, 0, TAU); c.fill(); c.fillStyle = "rgba(160,170,196," + 0.35 * sr + ")"; c.beginPath(); c.arc(mx - r * 0.3, my - r * 0.2, r * 0.2, 0, TAU); c.arc(mx + r * 0.3, my + r * 0.3, r * 0.13, 0, TAU); c.fill(); }
    const dk = wt("dark"); // the Dark Continent: a blood-red moon over a land that glares back
    if (dk > 0.02) { const mx = w * 0.62, my = h * 0.24, r = h * 0.16; glow(c, mx, my, r * 3.4, "255,50,70", 0.3 * dk); c.fillStyle = lg(c, 0, my - r, 0, my + r, [[0, "rgba(255,120,110," + dk + ")"], [1, "rgba(150,20,50," + dk + ")"]]); c.beginPath(); c.arc(mx, my, r, 0, TAU); c.fill(); }

    // --- far layers: each tile belongs to a stretch of water by where it sits along the voyage ---
    const ZD = {
      lake: [
        (x, r) => { c.fillStyle = "rgba(70,70,120,.9)"; c.beginPath(); c.moveTo(x - 10, gy); c.quadraticCurveTo(x + 60, gy - h * (0.07 + r() * 0.09), x + 130, gy); c.fill(); },
        (x, r) => { for (let i = 0; i < 4; i++) { const px = x + i * 40 + r() * 16, ph = (24 + r() * 34) * u; c.fillStyle = "#1a2a3e"; poly(c, [[px, gy - ph], [px - 11 * u, gy], [px + 11 * u, gy]], "#1a2a3e"); } },
        (x, r) => { if (r() < 0.5) { c.fillStyle = "#20152c"; c.fillRect(x, gy - 18 * u, 40 * u, 18 * u); poly(c, [[x - 4, gy - 18 * u], [x + 20 * u, gy - 34 * u], [x + 44 * u, gy - 18 * u]], "#10091a"); c.fillStyle = "rgba(255,210,130,.9)"; c.fillRect(x + 10 * u, gy - 12 * u, 6 * u, 6 * u); } },
      ],
      open: [
        (x, r) => { if (r() < 0.55) { c.fillStyle = "rgba(90,150,170,.85)"; c.beginPath(); c.moveTo(x, gy); c.quadraticCurveTo(x + 50, gy - h * (0.03 + r() * 0.05), x + 100, gy); c.fill(); } },
        (x, r) => { if (r() < 0.45) { const sw = 26 * u; c.fillStyle = "#fffdf4"; poly(c, [[x + sw, gy - 56 * u], [x + sw, gy - 6 * u], [x + 2, gy - 6 * u]], "#fffdf4"); poly(c, [[x + sw + 4, gy - 46 * u], [x + sw + 4, gy - 6 * u], [x + sw + 26 * u, gy - 6 * u]], "#e9eefc"); poly(c, [[x, gy - 6 * u], [x + sw + 30 * u, gy - 6 * u], [x + sw + 22 * u, gy]], "#3a2a2a"); } },
        null,
      ],
      kakin: [
        (x, r) => { c.fillStyle = "rgba(70,40,80,.9)"; c.beginPath(); c.moveTo(x - 10, gy); c.lineTo(x + 20, gy - h * (0.05 + r() * 0.1)); c.lineTo(x + 60, gy - h * 0.04); c.lineTo(x + 110, gy - h * (0.04 + r() * 0.1)); c.lineTo(x + 150, gy); c.fill(); },
        (x, r) => { if (r() < 0.6) { const sw = (110 + r() * 60) * u; c.fillStyle = "#1c1228"; c.fillRect(x, gy - 28 * u, sw, 28 * u); c.fillRect(x + sw * 0.2, gy - 50 * u, sw * 0.5, 22 * u); for (let j = 0; j < 9; j++) { c.fillStyle = "rgba(255,206,120,.9)"; c.fillRect(x + 8 + j * (sw - 16) / 9, gy - 20 * u, 4 * u, 4 * u); } c.fillStyle = "rgba(255,206,120,.9)"; c.fillRect(x + sw * 0.3, gy - 44 * u, 5 * u, 5 * u); } },
        (x) => { c.fillStyle = "#1a0e22"; c.fillRect(x, gy - 22 * u, 3, 22 * u); glow(c, x + 1, gy - 24 * u, 26, "255,140,90", 0.6); },
      ],
      storm: [
        (x, r) => { c.fillStyle = "rgba(30,36,52,.9)"; c.beginPath(); c.moveTo(x, gy); c.lineTo(x + 25, gy - h * (0.04 + r() * 0.09)); c.lineTo(x + 50, gy - h * 0.02); c.lineTo(x + 90, gy); c.fill(); },
        (x, r) => { if (r() < 0.7) { const ph = (50 + r() * 60) * u; c.fillStyle = "#10141f"; poly(c, [[x, gy], [x + 8 * u, gy - ph], [x + 18 * u, gy - ph * 0.6], [x + 30 * u, gy]], "#10141f"); } },
        null,
      ],
      star: [
        (x, r) => { if (r() < 0.5) { c.fillStyle = "rgba(20,32,80,.9)"; c.beginPath(); c.moveTo(x, gy); c.quadraticCurveTo(x + 50, gy - h * (0.03 + r() * 0.04), x + 100, gy); c.fill(); } },
        (x, r) => { if (r() < 0.55) { c.fillStyle = "#070c20"; c.beginPath(); c.moveTo(x, gy); c.quadraticCurveTo(x + 40, gy - 34 * u, x + 90, gy); c.fill(); for (let j = 0; j < 3; j++) { c.fillStyle = "rgba(255,226,150,.85)"; c.fillRect(x + 24 + j * 18, gy - 14 * u, 3, 3); } } },
        (x, r, k) => { if (r() < 0.5) glow(c, x + 20, gy - (14 + r() * 40) * u, 22, "120,230,255", 0.35 + 0.25 * Math.sin(t * 1.2 + k)); },
      ],
      dark: [
        (x, r) => { c.fillStyle = "rgba(34,8,30,.95)"; c.beginPath(); c.moveTo(x - 20, gy); c.lineTo(x + 10, gy - h * (0.16 + r() * 0.16)); c.lineTo(x + 40, gy - h * 0.06); c.lineTo(x + 80, gy - h * (0.12 + r() * 0.2)); c.lineTo(x + 130, gy); c.fill(); },
        (x, r, k) => { if (r() < 0.8) bareTree(c, x + 70, gy, (46 + r() * 46) * u, -Math.PI / 2 + (r() - 0.5) * 0.4, 5 * u, 5, k + 7, "rgba(60,12,36,.95)"); },
        (x, r, k) => { if (r() < 0.55) { const ey = gy - (8 + r() * 22) * u; c.fillStyle = "rgba(255,40,70," + (0.55 + 0.45 * Math.sin(t * 2 + k)) + ")"; c.beginPath(); c.ellipse(x + 10, ey, 3.2, 1.6, 0.2, 0, TAU); c.ellipse(x + 24, ey, 3.2, 1.6, -0.2, 0, TAU); c.fill(); glow(c, x + 17, ey, 22, "255,40,70", 0.3); } },
      ],
    };
    const LAYERS = [[0.18, 130], [0.45, 200], [0.8, 300]];
    LAYERS.forEach((L, li) => {
      hTiles(E, L[0], L[1], (k, x, r, mWorld) => {
        for (const q of hzone(mWorld)) { const fn = ZD[q[0]][li]; if (fn) { c.save(); c.globalAlpha = q[1]; fn(x, r, k); c.restore(); } }
      });
      const hz = hcol(mid).slice(6, 9);
      c.fillStyle = lg(c, 0, gy - h * 0.4, 0, gy, [[0, rgba(hz, 0)], [1, rgba(hz, 0.34 - li * 0.1)]]); c.fillRect(0, gy - h * 0.4, w, h * 0.4);
    });
    if (dk > 0.02) { // the Dark Continent's shore and the World Tree, waiting at the end of the voyage
      const fx = X(4800, 0.4), fw = w * 0.9;
      c.save(); c.globalAlpha = dk; c.fillStyle = "#12040f";
      c.beginPath(); c.moveTo(fx - fw / 2, gy); c.lineTo(fx - fw * 0.38, gy - h * 0.2); c.lineTo(fx - fw * 0.2, gy - h * 0.12); c.lineTo(fx, gy - h * 0.3); c.lineTo(fx + fw * 0.22, gy - h * 0.14); c.lineTo(fx + fw * 0.4, gy - h * 0.24); c.lineTo(fx + fw / 2, gy); c.closePath(); c.fill();
      bareTree(c, fx + fw * 0.05, gy - h * 0.2, h * 0.2, -Math.PI / 2, 18 * u, 7, 91, "#0a020a"); glow(c, fx + fw * 0.05, gy - h * 0.46, h * 0.4, "255,60,90", 0.18);
      c.restore();
    }

    // --- the sea ---
    const sc0 = hcol(mid), seaT = sc0.slice(9, 12), seaD = sc0.slice(12, 15), hz2 = sc0.slice(6, 9);
    c.fillStyle = lg(c, 0, gy, 0, h, [[0, rgb(mixC(seaT, hz2, 0.35))], [0.25, rgb(seaT)], [1, rgb(seaD)]]); c.fillRect(0, gy, w, h - gy);
    const waveBand = (f, amp, len, spd, y0, fill, line) => {
      c.beginPath(); c.moveTo(-4, h + 4);
      for (let x = -4; x <= w + 4; x += 8) { const ph = (x + hook * ppm * f) / len; c.lineTo(x, y0 + amp * (Math.sin(ph + t * spd) + 0.5 * Math.sin(ph * 2.3 + t * spd * 1.4 + 1.2))); }
      c.lineTo(w + 4, h + 4); c.closePath(); c.fillStyle = fill; c.fill();
      if (line) { c.strokeStyle = line; c.lineWidth = 1.4; c.beginPath(); for (let x = -4; x <= w + 4; x += 8) { const ph = (x + hook * ppm * f) / len, yy = y0 + amp * (Math.sin(ph + t * spd) + 0.5 * Math.sin(ph * 2.3 + t * spd * 1.4 + 1.2)); if (x === -4) c.moveTo(x, yy); else c.lineTo(x, yy); } c.stroke(); }
    };
    const stormy = 1 + 1.6 * st;
    waveBand(0.7, 3 * u * stormy, 70 * u, 1.1, gy + 8 * u, rgba(mixC(seaT, seaD, 0.25), 0.9), "rgba(255,255,255,.16)");
    const ra = 0.6 * (night + dk) ; for (let i = 0; i < 6; i++) { const rx = ((i * 0.31 * w + t * 4) % w), ry = gy + (10 + i * 6) * u; c.fillStyle = "rgba(255,255,255," + 0.06 + ")"; c.fillRect(rx, ry, 40 * u, 1.4); } void ra;

    // the Black Whale, heading right: the title's own drawing, mirrored, half sunk in the sea
    const sc = Math.min(w * 0.24 / 324, h * 0.3 / 130) * (g.ay ? 1.7 : 1), wy = gy + 10 * u + Math.sin(t * 0.9) * 2.6 * u, roll = Math.sin(t * 0.7) * 0.012 + (going ? Math.sin(t * 3) * 0.008 : 0);
    glow(c, hx, wy - 30 * sc, 190 * sc, "138,108,255", 0.22 * (0.5 + night));
    c.save(); c.translate(hx, wy); c.rotate(roll); c.scale(-sc, sc); c.translate(-190, -206);
    whale(c, clamp(night * 1.2, 0, 1), t);
    c.restore();
    // the wake behind it, and a bow wave in front
    for (let i = 0; i < 26; i++) { const age = ((t * (going ? 1.4 : 0.7) + i * 0.08) % 1), fx = hx - 150 * sc * 0.6 - age * 260 * sc * (going ? 1.5 : 1), fy = wy + 2 * u + Math.sin(i * 3 + t) * 3, fr = (4 + (i % 4) * 2) * sc * (1 + age * 0.6); c.fillStyle = "rgba(255,255,255," + (0.5 * (1 - age)) + ")"; c.beginPath(); c.ellipse(fx, fy, fr * 1.8, fr * 0.5, 0, 0, TAU); c.fill(); }
    c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.ellipse(hx + 160 * sc, wy + 2 * u, 30 * sc * (going ? 1.4 : 1), 5 * sc, 0, 0, TAU); c.fill();
    if (going && Math.random() < 0.8) K.burst(hx + 170 * sc, wy - 6 * u, 1, false);

    // the Greed Island cards you have won, adrift where you won them
    eachCatch(g.catches, now, (k, i, s, pop) => {
      const x = X(k.d, 1) - 30 * u; if (x < -60 || x > w + 60) return;
      const y = gy + (18 + (i % 3) * 14) * u;
      gCard(c, x, y, [0.8, 0.9, 1.05, 1.25, 1.5][k.tier] * s * u * 0.6, k.tier, t, i);
      if (pop) K.burst(x, y - 20 * u, k.tier >= 3 ? 14 : 6, k.tier >= 3);
    });
    waveBand(1.1, 4 * u * stormy, 90 * u, 1.5, gy + 30 * u, rgba(seaD, 0.55), "rgba(255,255,255,.12)");
    waveBand(1.5, 5 * u * stormy, 120 * u, 1.9, gy + 70 * u, rgba(mixC(seaD, [0, 0, 0], 0.4), 0.55), null);

    // --- weather: rain and lightning in the storm, drifting lights in the deep and the dark ---
    if (st > 0.02) {
      c.strokeStyle = "rgba(190,205,230," + 0.4 * st + ")"; c.lineWidth = 1.1; c.beginPath();
      for (const q of N.rain) { const rx = (((q.x * w * 1.2 - t * 140 * q.sp - hook * ppm * 0.2) % (w * 1.2)) + w * 1.2) % (w * 1.2), ry = (((q.y * h + t * 700 * q.sp) % h) + h) % h; c.moveTo(rx, ry); c.lineTo(rx - 5, ry + q.len); }
      c.stroke();
      const ph = t * 1.3 + Math.sin(t * 0.37) * 3, fl = Math.pow(Math.max(0, Math.sin(ph)), 40) * st;
      if (fl > 0.05) {
        c.fillStyle = "rgba(220,230,255," + 0.38 * fl + ")"; c.fillRect(0, 0, w, h);
        const bx = (hash(Math.floor(ph / Math.PI)) * 0.7 + 0.15) * w; c.strokeStyle = "rgba(255,255,255," + fl + ")"; c.lineWidth = 2.4; c.beginPath(); c.moveTo(bx, 0);
        let px = bx, py = 0; for (let j = 0; j < 7; j++) { px += (hash(j * 3 + Math.floor(ph / Math.PI) * 11) - 0.5) * 60; py += gy / 7; c.lineTo(px, py); } c.stroke();
      }
    }
    const mt = wt("star") + wt("dark") * 0.8 + wt("lake") * 0.15;
    if (mt > 0.02) for (const p of N.motes) { const px = (((p.x * w - t * p.sp) % w) + w) % w, py = gy + h * 0.04 + ((p.y * (h - gy) * 0.9 + Math.sin(t * 0.6 + p.ph) * 6)); glow(c, px, py, 3.6 * p.s, dk > 0.3 ? "255,90,110" : "150,220,255", 0.6 * mt); }

    const vg = c.createRadialGradient(w / 2, h * 0.5, h * 0.35, w / 2, h * 0.5, Math.max(w, h) * 0.8);
    vg.addColorStop(0, "rgba(0,0,10,0)"); vg.addColorStop(1, dk > 0.3 ? "rgba(30,0,10,.55)" : "rgba(0,0,12,.4)");
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
  }
  K.journeys.sail = sail;

  // ====================================================================================================================
  //   DEATH NOTE: THE FALL
  //   A Death Note drops out of Tokyo's night, down past the Task Force's tower, under the city, through a red portal,
  //   across the Shinigami Realm and into the pit where the King of Death sits. Depth is in metres, going down.
  // ====================================================================================================================
  // sky top, middle, horizon, by depth
  const DWORLD = [
    [-300, [6, 8, 26, 14, 18, 52, 44, 40, 84]], [450, [6, 8, 26, 14, 18, 52, 44, 40, 84]],
    [750, [8, 14, 34, 18, 28, 62, 40, 62, 108]], [1000, [18, 12, 14, 30, 20, 22, 44, 30, 30]],
    [1500, [8, 6, 10, 20, 12, 18, 34, 18, 26]], [1950, [14, 0, 24, 52, 6, 44, 120, 16, 60]],
    [2500, [24, 8, 36, 64, 30, 70, 130, 60, 96]], [3000, [44, 34, 56, 96, 70, 86, 150, 110, 120]],
    [3750, [30, 6, 10, 80, 10, 20, 150, 30, 30]], [5300, [20, 0, 4, 70, 6, 14, 140, 20, 26]],
  ];
  const dcol = (m) => ramp(DWORLD, m);
  let DN = null;
  function fallWorld() {
    if (DN) return DN;
    const r = rng(1999);
    DN = {
      stars: Array.from({ length: 120 }, () => ({ x: r(), y: r() * 0.5, a: 0.3 + r() * 0.7, ph: r() * 6, s: 0.5 + r() * 1.2 })),
      rain: Array.from({ length: 120 }, () => ({ x: r(), y: r(), sp: 0.8 + r() * 0.8, len: 8 + r() * 14 })),
      motes: Array.from({ length: 80 }, () => ({ x: r(), y: r(), sp: 4 + r() * 10, ph: r() * 6, s: 1 + r() * 2 })),
      pages: Array.from({ length: 26 }, () => ({ x: r(), d: 1800 + r() * 1100, sp: 0.4 + r() * 0.8, ph: r() * 6, s: 10 + r() * 12 })),
    };
    return DN;
  }
  function apple(c, x, y, s, tier, t, i) { // a shinigami's apple; the rarer the answer, the more it glows
    const R = 7 * s, bob = Math.sin(t * 1.3 + i) * 2;
    if (tier >= 2) glow(c, x, y + bob, R * (tier === 4 ? 4 : 2.6), tier === 4 ? "255,226,120" : tier === 3 ? "255,90,60" : "255,120,120", 0.35 + 0.1 * tier);
    c.fillStyle = tier === 4 ? "#ffd23a" : "#d2232a"; c.beginPath(); c.arc(x - R * 0.34, y + bob, R * 0.7, 0, TAU); c.arc(x + R * 0.34, y + bob, R * 0.7, 0, TAU); c.fill();
    c.fillStyle = "rgba(255,255,255,.45)"; c.beginPath(); c.ellipse(x - R * 0.5, y + bob - R * 0.2, R * 0.2, R * 0.3, -0.5, 0, TAU); c.fill();
    c.strokeStyle = "#3a2a14"; c.lineWidth = Math.max(1, R * 0.18); c.beginPath(); c.moveTo(x, y + bob - R * 0.6); c.lineTo(x + R * 0.2, y + bob - R * 1.1); c.stroke();
    c.fillStyle = "#3f9a44"; c.beginPath(); c.ellipse(x + R * 0.55, y + bob - R * 0.95, R * 0.45, R * 0.2, -0.4, 0, TAU); c.fill();
  }
  function notebook(c, x, y, R, ang, t) { // the Death Note: a black notebook, pages fluttering
    c.save(); c.translate(x, y); c.rotate(ang);
    for (let i = 0; i < 3; i++) { c.fillStyle = "rgba(244,240,228," + (0.9 - i * 0.2) + ")"; c.save(); c.rotate(Math.sin(t * 6 + i * 2) * 0.12 + (i - 1) * 0.18); c.fillRect(-R * 0.18, -R * 1.2, R * 0.9, R * 0.5); c.restore(); }
    c.fillStyle = "#0b0b10"; c.fillRect(-R * 0.62, -R * 0.9, R * 1.24, R * 1.8);
    c.fillStyle = "#1c1c26"; c.fillRect(-R * 0.62, -R * 0.9, R * 0.14, R * 1.8);
    c.fillStyle = "#f4f0e4"; c.fillRect(-R * 0.34, -R * 0.55, R * 0.8, R * 0.62);
    c.fillStyle = "#0b0b10"; for (let i = 0; i < 3; i++) c.fillRect(-R * 0.26, -R * 0.45 + i * R * 0.17, R * (0.62 - i * 0.12), R * 0.06);
    c.restore();
  }
  function skullFace(c, x, y, r, a, t) { // the throne of the King of Death: a skull as wide as the pit
    glow(c, x, y, r * 2.4, "255,40,50", 0.28 * a);
    c.fillStyle = lg(c, x, y - r, x, y + r, [[0, "rgba(236,226,214," + a + ")"], [1, "rgba(150,132,126," + a + ")"]]);
    c.beginPath(); c.ellipse(x, y, r, r * 0.9, 0, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(x - r * 0.62, y + r * 0.55); c.lineTo(x - r * 0.5, y + r * 1.15); c.lineTo(x + r * 0.5, y + r * 1.15); c.lineTo(x + r * 0.62, y + r * 0.55); c.fill();
    c.fillStyle = "rgba(20,0,6," + a + ")"; c.beginPath(); c.ellipse(x - r * 0.38, y - r * 0.05, r * 0.24, r * 0.3, -0.2, 0, TAU); c.ellipse(x + r * 0.38, y - r * 0.05, r * 0.24, r * 0.3, 0.2, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(x, y + r * 0.2); c.lineTo(x - r * 0.1, y + r * 0.42); c.lineTo(x + r * 0.1, y + r * 0.42); c.closePath(); c.fill();
    const fl = 0.7 + 0.3 * Math.sin(t * 2);
    glow(c, x - r * 0.38, y - r * 0.05, r * 0.45, "255,40,50", 0.8 * a * fl); glow(c, x + r * 0.38, y - r * 0.05, r * 0.45, "255,40,50", 0.8 * a * fl);
    c.strokeStyle = "rgba(20,0,6," + 0.8 * a + ")"; c.lineWidth = r * 0.04; c.beginPath(); for (let i = -3; i <= 3; i++) { c.moveTo(x + i * r * 0.14, y + r * 0.78); c.lineTo(x + i * r * 0.14, y + r * 1.12); } c.stroke();
  }
  function shinigami(c, x, y, s, t, ph) { // a Shinigami's silhouette: ragged wings, a hunched back, glowing eyes
    c.fillStyle = "#07040a";
    c.beginPath(); c.moveTo(x, y); c.lineTo(x - 34 * s, y - 40 * s + Math.sin(t * 1.4 + ph) * 3); c.lineTo(x - 22 * s, y - 14 * s); c.lineTo(x - 40 * s, y - 20 * s); c.lineTo(x - 10 * s, y + 18 * s); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + 34 * s, y - 40 * s + Math.sin(t * 1.4 + ph) * 3); c.lineTo(x + 22 * s, y - 14 * s); c.lineTo(x + 40 * s, y - 20 * s); c.lineTo(x + 10 * s, y + 18 * s); c.closePath(); c.fill();
    c.beginPath(); c.ellipse(x, y + 4 * s, 12 * s, 20 * s, 0, 0, TAU); c.fill(); c.beginPath(); c.arc(x, y - 18 * s, 9 * s, 0, TAU); c.fill();
    glow(c, x - 3.5 * s, y - 19 * s, 6 * s, "255,60,60", 0.9); glow(c, x + 3.5 * s, y - 19 * s, 6 * s, "255,60,60", 0.9);
  }

  function fall(c, now, t, g) {
    const w = g.w, h = g.h, hook = g.hook, N = fallWorld();
    const ppm = h / 900, ax = w * (g.hx || 0.5), ay = h * (g.ay || 0.36), u = h / 600, going = K.D.dur > 0 && now < K.D.t0 + K.D.dur;
    const Y = (d, f) => ay + (d - hook) * ppm * (f == null ? 1 : f); // where a depth is on screen
    const col = dcol(hook + 200);
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, rgb(col.slice(0, 3))], [0.55, rgb(col.slice(3, 6))], [1, rgb(col.slice(6, 9))]]); c.fillRect(0, 0, w, h);
    const tok = 1 - smooth(500, 1000, hook), und = smooth(450, 800, hook) * (1 - smooth(1700, 2000, hook)), por = smooth(1700, 2100, hook) * (1 - smooth(2500, 2800, hook));
    const rea = smooth(2500, 2900, hook) * (1 - smooth(3500, 3900, hook)), kng = smooth(3500, 3900, hook);

    // --- Tokyo at night: a moon, stars, a far skyline, then towers you fall alongside ---
    if (tok > 0.02) {
      for (const s of N.stars) { const a = s.a * tok * (0.55 + 0.45 * Math.sin(t * 1.6 + s.ph)); c.fillStyle = "rgba(255,255,255," + a + ")"; c.beginPath(); c.arc(s.x * w, Y(0, 0.15) - s.y * h * 0.9, s.s, 0, TAU); c.fill(); }
      const my = Y(0, 0.2) - h * 0.36, mr = h * 0.09; glow(c, w * 0.76, my, mr * 4, "225,225,255", 0.3 * tok); disc(c, w * 0.76, my, mr, "rgba(246,246,255," + tok + ")");
      c.fillStyle = "rgba(18,24,66," + tok + ")"; for (let i = 0; i < 14; i++) { const bh = (0.08 + hash(i * 5) * 0.22) * h, bx = i * (w / 12) - 20; c.fillRect(bx, Y(60, 0.4) - bh, w / 12 - 4, bh + h * 2); }
      const cols = Math.ceil(w / (90 * u)) + 1;
      for (let i = -1; i < cols; i++) { // the near towers
        const bw = (80 + hash(i * 13 + 1) * 40) * u, bx = i * 92 * u, top = Y(hash(i * 7) * 60 - 20), tint = hash(i * 3 + 9) < 0.5 ? [16, 24, 70] : [12, 18, 56];
        const bot = Y(900); if (top > h) continue;
        c.fillStyle = lg(c, 0, top, 0, bot, [[0, rgb(tint)], [1, rgb(tint.map((v) => v * 0.6))]]); c.globalAlpha = tok; c.fillRect(bx, top, bw, bot - top);
        c.fillStyle = "rgba(60,80,150,.5)"; c.fillRect(bx, top, bw, 3);
        const fh = 16 * u, y0 = Math.max(top + 8, Math.floor((0 - Y(0)) / fh) * fh + Y(0));
        for (let ry = 0, wy = top + 10; wy < Math.min(bot, h + fh); wy += fh, ry++) { if (wy < -fh) continue; for (let rx = 0, wx = bx + 8 * u; wx < bx + bw - 8 * u; wx += 14 * u, rx++) { const hh = hash(ry * 31 + rx + i * 97); if (hh < 0.42) { c.fillStyle = hh < 0.3 ? "rgba(255,222,140,.9)" : "rgba(150,200,255,.85)"; c.fillRect(wx, wy, 7 * u, 9 * u); } } }
        void y0;
        if (hash(i * 5 + 2) < 0.4) { const sy = Y(80 + hash(i) * 600); glow(c, bx + bw * 0.5, sy, 40 * u, hash(i * 2) < 0.5 ? "255,60,120" : "80,220,255", 0.5); c.fillStyle = hash(i * 2) < 0.5 ? "#ff4a9a" : "#4ae0ff"; c.fillRect(bx + bw * 0.3, sy - 5 * u, bw * 0.4, 10 * u); }
        c.globalAlpha = 1;
      }
      const hq = smooth(500, 700, hook) * (1 - smooth(1000, 1200, hook)); // the Task Force's tower: a wall of screens
      if (hq > 0.02) { const hx0 = w * 0.18, hw = w * 0.64, ty = Y(560), by = Y(1000); c.fillStyle = "rgba(14,26,50," + hq + ")"; c.fillRect(hx0, ty, hw, by - ty); for (let ry = 0, yy = ty + 14 * u; yy < by - 10; yy += 24 * u, ry++) for (let rx = 0, xx = hx0 + 12 * u; xx < hx0 + hw - 20 * u; xx += 34 * u, rx++) { const hh = hash(ry + rx * 7 + 3); c.fillStyle = hh < 0.5 ? "rgba(90,170,255," + 0.8 * hq + ")" : "rgba(40,60,100," + hq + ")"; c.fillRect(xx, yy, 24 * u, 14 * u); if (hh > 0.93) { c.fillStyle = "rgba(255,60,60," + hq + ")"; c.fillRect(xx + 8 * u, yy + 4 * u, 8 * u, 6 * u); } } glow(c, w / 2, (ty + by) / 2, w * 0.5, "90,170,255", 0.12 * hq); }
      c.strokeStyle = "rgba(190,205,235," + 0.35 * tok + ")"; c.lineWidth = 1; c.beginPath(); // rain
      for (const q of N.rain) { const rx = (((q.x * w * 1.2 - t * 90 * q.sp) % (w * 1.2)) + w * 1.2) % (w * 1.2), ry = (((q.y * h + t * 600 * q.sp) % h) + h) % h; c.moveTo(rx, ry); c.lineTo(rx - 4, ry + q.len); } c.stroke();
      const sy = Y(900); if (sy < h + 40) { c.fillStyle = lg(c, 0, sy, 0, sy + h * 0.5, [[0, "#07080f"], [1, "#1c1216"]]); c.fillRect(0, sy, w, h); c.fillStyle = "rgba(255,230,150,.5)"; for (let x = 0; x < w; x += 34 * u) c.fillRect(x, sy + 14 * u, 18 * u, 3 * u); for (let i = 0; i < 5; i++) { const cx = (((i * 0.23 * w + t * (40 + i * 12) * (i % 2 ? -1 : 1)) % (w + 80)) + w + 80) % (w + 80) - 40; glow(c, cx, sy + 8 * u, 26 * u, i % 2 ? "255,240,200" : "255,60,60", 0.7); } }
    }

    // --- beneath the city: strata, a subway tunnel, roots and red veins ---
    if (und > 0.02 || por > 0.02) {
      c.save(); c.globalAlpha = Math.max(und, por);
      for (let i = 0; i < 16; i++) { const yy = Y(1000 + i * 90 + hash(i) * 40), th = (16 + hash(i * 3) * 26) * u; c.fillStyle = "rgba(" + (24 + hash(i + 4) * 16) + ",18,22,.8)"; c.beginPath(); c.moveTo(0, yy); for (let x = 0; x <= w; x += 20) c.lineTo(x, yy + Math.sin(x * 0.02 + i) * 4 * u); c.lineTo(w, yy + th); c.lineTo(0, yy + th); c.fill(); }
      const ty = Y(1260); if (ty < h + 60 && ty > -80) { c.fillStyle = "#04030a"; c.fillRect(0, ty, w, 60 * u); c.fillStyle = "#3a3a46"; c.fillRect(0, ty + 50 * u, w, 3 * u); const tx = (((t * 140) % (w + 400)) + w + 400) % (w + 400) - 200; glow(c, w - tx, ty + 30 * u, 120 * u, "255,240,200", 0.7); c.fillStyle = "#12121c"; c.fillRect(w - tx - 120 * u, ty + 14 * u, 120 * u, 34 * u); for (let k = 0; k < 6; k++) { c.fillStyle = "rgba(255,230,160,.9)"; c.fillRect(w - tx - 112 * u + k * 19 * u, ty + 22 * u, 12 * u, 10 * u); } }
      for (let i = 0; i < 9; i++) { const x = (i + 0.5) * w / 9 + Math.sin(i * 7) * 20, d0 = 1010 + hash(i * 3) * 160; c.strokeStyle = "#2a1c14"; c.lineWidth = 3 * u; c.beginPath(); c.moveTo(x, Y(d0)); c.quadraticCurveTo(x + 14 * u, Y(d0 + 70), x - 6 * u, Y(d0 + 120 + hash(i) * 60)); c.stroke(); }
      const vein = smooth(1500, 1900, hook); for (let i = 0; i < 8; i++) { const x = (i + 0.5) * w / 8, d0 = 1500 + hash(i * 5) * 200; c.strokeStyle = "rgba(255,40,70," + (0.3 + 0.5 * vein) + ")"; c.lineWidth = 2; c.beginPath(); c.moveTo(x, Y(d0)); let px = x, py = Y(d0); for (let j = 0; j < 6; j++) { px += (hash(i * 9 + j) - 0.5) * 50 * u; py += 40 * u; c.lineTo(px, py); } c.stroke(); glow(c, x, Y(d0 + 120), 50 * u, "255,40,70", 0.25 * vein); }
      c.restore();
    }

    // --- the portal: a spiral of black and red, with pages of names drifting up out of it ---
    if (por > 0.02) {
      const px = w / 2, py = Y(2300), R = Math.max(w, h) * 0.9;
      c.save(); c.globalAlpha = por;
      for (let k = 0; k < 14; k++) { const a0 = t * 0.4 + k * (TAU / 14); c.strokeStyle = k % 2 ? "rgba(120,20,160,.5)" : "rgba(255,40,70,.45)"; c.lineWidth = 5 * u; c.beginPath(); for (let s = 0; s < 40; s++) { const f = s / 40, a = a0 + f * 3.2, rr = R * f * 0.6 + 8; const xx = px + Math.cos(a) * rr, yy = py + Math.sin(a) * rr * 0.8; if (!s) c.moveTo(xx, yy); else c.lineTo(xx, yy); } c.stroke(); }
      glow(c, px, py, R * 0.25, "0,0,0", 0.9); glow(c, px, py, R * 0.5, "255,40,70", 0.25);
      const lt = Math.floor(t * 2.2); if (hash(lt) > 0.55) { c.strokeStyle = "rgba(255,230,240," + (0.8 - (t * 2.2 - lt)) + ")"; c.lineWidth = 2; c.beginPath(); let lx = hash(lt * 3) * w, ly = py - R * 0.4; c.moveTo(lx, ly); for (let j = 0; j < 7; j++) { lx += (hash(lt * 5 + j) - 0.5) * 70; ly += 36 * u; c.lineTo(lx, ly); } c.stroke(); }
      for (const p of N.pages) { const yy = Y(p.d - ((t * 40 * p.sp) % 900) + 450), xx = p.x * w + Math.sin(t * 0.8 + p.ph) * 20; if (yy < -30 || yy > h + 30) continue; c.save(); c.translate(xx, yy); c.rotate(Math.sin(t + p.ph) * 0.6); c.fillStyle = "rgba(244,240,228,.9)"; c.fillRect(-p.s * 0.5, -p.s * 0.65, p.s, p.s * 1.3); c.fillStyle = "rgba(20,20,30,.8)"; for (let j = 0; j < 4; j++) c.fillRect(-p.s * 0.36, -p.s * 0.45 + j * p.s * 0.28, p.s * (0.72 - j * 0.1), p.s * 0.06); c.restore(); }
      c.restore();
    }

    // --- the Shinigami Realm: ash-grey cliffs, bones, skulls and watchers ---
    if (rea > 0.02) {
      c.save(); c.globalAlpha = rea;
      for (let i = 0; i < 7; i++) { const x = ((i * 0.17 + 0.05) % 1) * w, d0 = 2700 + i * 120, rw = (50 + hash(i * 3) * 60) * u, rh = (180 + hash(i) * 160) * u; const yy = Y(d0, 0.7); c.fillStyle = "rgba(58,48,64,.85)"; poly(c, [[x - rw, yy + rh], [x - rw * 0.5, yy], [x + rw * 0.4, yy + 20 * u], [x + rw, yy + rh]], "rgba(58,48,64,.85)"); }
      for (let i = 0; i < 4; i++) { const yy = Y(2760 + i * 230), x = w * (0.25 + 0.5 * hash(i * 5)); c.strokeStyle = "rgba(226,214,200,.85)"; c.lineWidth = 7 * u; c.lineCap = "round"; c.beginPath(); c.arc(x, yy + 90 * u, 90 * u, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); for (let j = 0; j < 4; j++) { const a = Math.PI * (1.2 + j * 0.2); c.beginPath(); c.moveTo(x + Math.cos(a) * 90 * u, yy + 90 * u + Math.sin(a) * 90 * u); c.lineTo(x + Math.cos(a) * 62 * u, yy + 90 * u + Math.sin(a) * 62 * u); c.stroke(); } }
      for (let i = 0; i < 6; i++) { const x = w * (0.1 + 0.8 * hash(i * 11)), yy = Y(2800 + i * 170); c.fillStyle = "#ece4d6"; c.beginPath(); c.arc(x, yy, 12 * u, 0, TAU); c.fill(); c.fillStyle = "#1a121a"; c.beginPath(); c.arc(x - 4 * u, yy - 1, 3 * u, 0, TAU); c.arc(x + 4 * u, yy - 1, 3 * u, 0, TAU); c.fill(); }
      for (let i = 0; i < 3; i++) shinigami(c, w * (i % 2 ? 0.2 : 0.82) + Math.sin(t * 0.4 + i) * 10, Y(3000 + i * 260), (0.8 + 0.3 * i) * u, t, i);
      c.restore();
      for (const p of N.motes) { const mx = (((p.x * w + Math.sin(t * 0.4 + p.ph) * 14 - t * p.sp * 0.6) % w) + w) % w, my = (((p.y * h - t * p.sp * 2) % h) + h) % h; glow(c, mx, my, 3 * p.s, "200,180,170", 0.5 * rea); }
    }

    // --- the King of Death's throne room ---
    if (kng > 0.02) {
      const ky = Y(4350, 0.9); skullFace(c, w / 2, ky, Math.min(w * 0.46, h * 0.5), kng, t);
      for (const p of N.motes) { const mx = (((p.x * w + Math.sin(t * 0.5 + p.ph) * 18) % w) + w) % w, my = h - (((p.y * h + t * p.sp * 3) % h) + h) % h; glow(c, mx, my, 3.2 * p.s, "255,70,70", 0.8 * kng); }
    }

    // --- the line you fall along, the apples on it, and the Death Note ---
    c.strokeStyle = "rgba(255,255,255,.28)"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(ax, Math.max(-10, Y(0))); c.lineTo(ax, ay); c.stroke();
    eachCatch(g.catches, now, (k, i, s, pop) => {
      const y = Y(k.d); if (y < -40 || y > h + 40) return;
      const x = ax + (i % 2 ? 1 : -1) * (30 + (i % 3) * 10) * u;
      c.strokeStyle = "rgba(255,255,255,.22)"; c.lineWidth = 1; c.beginPath(); c.moveTo(ax, y); c.lineTo(x, y); c.stroke();
      apple(c, x, y, [0.8, 0.9, 1, 1.15, 1.3][k.tier] * s * u * 0.8, k.tier, t, i);
      if (pop) K.burst(x, y, k.tier >= 3 ? 14 : 6, k.tier >= 3);
    });
    const R = h * 0.04, sway = Math.sin(t * 1.1) * 0.12 + (going ? Math.sin(t * 7) * 0.05 : 0);
    glow(c, ax, ay, R * 3.6, "255,50,70", 0.22 + (going ? 0.22 : 0.1 * Math.sin(t * 2)));
    for (let i = 0; i < 10; i++) { const ph = (t * (0.5 + (going ? 0.7 : 0)) + i * 0.1) % 1; glow(c, ax + Math.sin(i * 2.1 + t) * R * 0.6, ay - R * 0.8 - ph * R * 3.4, R * 0.35 * (1 - ph), "255,90,90", 0.6 * (1 - ph)); }
    notebook(c, ax, ay, R, sway, t);

    const vg = c.createRadialGradient(w / 2, h * 0.5, h * 0.35, w / 2, h * 0.5, Math.max(w, h) * 0.8);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.5)");
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
  }
  K.journeys.fall = fall;

  // ====================================================================================================================
  //   DRAGON BALL: THE ASCENT
  //   A Dragon Ball floats up out of Mount Paozu, past Kami's Lookout, along Snake Way, over King Kai's tiny planet and
  //   Grand Kai's, through the Sacred World of the Kai, to Zeno's Palace. Altitude is in metres.
  // ====================================================================================================================
  const DBZN = [["paozu", -1e9, 600], ["kami", 600, 1300], ["snake", 1300, 2000], ["kingkai", 2000, 2800], ["grand", 2800, 3600], ["kai", 3600, 4400], ["zeno", 4400, 1e9]];
  const DBW = [ // sky top, middle, horizon by altitude
    [-300, [64, 150, 236, 130, 200, 248, 216, 240, 255]], [500, [64, 150, 236, 130, 200, 248, 216, 240, 255]],
    [750, [40, 110, 220, 110, 180, 245, 200, 232, 255]], [1200, [60, 90, 200, 120, 150, 230, 200, 200, 240]],
    [1450, [14, 8, 40, 40, 18, 80, 100, 50, 120]], [1900, [14, 8, 40, 40, 18, 80, 100, 50, 120]],
    [2150, [6, 10, 40, 14, 22, 76, 40, 70, 130]], [2700, [6, 10, 40, 14, 22, 76, 40, 70, 130]],
    [2950, [250, 200, 120, 255, 226, 150, 255, 244, 200]], [3500, [250, 200, 120, 255, 226, 150, 255, 244, 200]],
    [3750, [60, 160, 170, 140, 210, 200, 230, 250, 235]], [4300, [60, 160, 170, 140, 210, 200, 230, 250, 235]],
    [4550, [255, 246, 220, 255, 250, 235, 255, 255, 250]], [5300, [255, 240, 200, 255, 250, 235, 255, 255, 255]],
  ];
  const dbcol = (m) => ramp(DBW, m);
  function dbWeights(m) {
    const B = 200, out = [];
    DBZN.forEach((z) => { const a = clamp((m - (z[1] - B / 2)) / B, 0, 1), b = clamp(((z[2] + B / 2) - m) / B, 0, 1), wgt = Math.min(a, b); if (wgt > 0.01) out.push([z[0], wgt]); });
    return out;
  }
  let DBN = null;
  function dragonWorld() {
    if (DBN) return DBN;
    const r = rng(777);
    DBN = {
      stars: Array.from({ length: 180 }, () => ({ x: r(), y: r(), a: 0.3 + r() * 0.7, ph: r() * 6, s: 0.5 + r() * 1.3 })),
      motes: Array.from({ length: 70 }, () => ({ x: r(), y: r(), sp: 6 + r() * 14, ph: r() * 6, s: 1 + r() * 2 })),
      clouds: Array.from({ length: 22 }, () => ({ x: r(), alt: r() * 5000, w: 90 + r() * 200, sp: 4 + r() * 10 })),
    };
    return DBN;
  }
  function dragonBall(c, x, y, R, n, glowA) { // an orange ball with n red stars
    if (glowA) glow(c, x, y, R * 2.6, "255,170,40", glowA);
    c.fillStyle = lg(c, x - R, y - R, x + R, y + R, [[0, "#ffd36a"], [0.5, "#ff9a1c"], [1, "#b8560a"]]); c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill();
    c.strokeStyle = "rgba(120,50,0,.6)"; c.lineWidth = Math.max(1, R * 0.08); c.stroke();
    c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.ellipse(x - R * 0.35, y - R * 0.4, R * 0.2, R * 0.12, -0.6, 0, TAU); c.fill();
    c.fillStyle = "#d4202a"; const k = n || 4;
    for (let i = 0; i < k; i++) { const a = (i / k) * TAU + (k === 1 ? 0 : -Math.PI / 2), rr = k === 1 ? 0 : R * 0.42; star(c, x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.9, R * (k > 5 ? 0.16 : 0.2)); }
  }
  function star(c, x, y, r) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; (i ? c.lineTo : c.moveTo).call(c, x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); }

  function ascend(c, now, t, g) {
    const w = g.w, h = g.h, hook = g.hook, N = dragonWorld();
    const ppm = h / 900, ax = w * (g.hx || 0.5), ay = h * (g.ay || 0.6), u = h / 600, going = K.D.dur > 0 && now < K.D.t0 + K.D.dur;
    const Y = (alt, f) => ay - (alt - hook) * ppm * (f == null ? 1 : f);
    const zw = dbWeights(hook + 120), wt = (id) => { const z = zw.find((q) => q[0] === id); return z ? z[1] : 0; };
    const col = dbcol(hook + 120);
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, rgb(col.slice(0, 3))], [0.6, rgb(col.slice(3, 6))], [1, rgb(col.slice(6, 9))]]); c.fillRect(0, 0, w, h);
    const night = clamp(wt("snake") + wt("kingkai"), 0, 1);
    for (const s of N.stars) { const a = s.a * night * (0.55 + 0.45 * Math.sin(t * 1.6 + s.ph)); if (a > 0.04) { c.fillStyle = "rgba(255,255,255," + a + ")"; c.beginPath(); c.arc(s.x * w, s.y * h * 0.85, s.s, 0, TAU); c.fill(); } }
    const across = (step, off, fn) => { for (let i = 0, x = off - step; x < w + step; x += step, i++) fn(x, rng(i * 97 + (off | 0) + 5), i); };
    const rect = (x, y, bw, bh, f) => { c.fillStyle = f; c.fillRect(x, y, bw, bh); };

    // the sun and the great things in the sky of each realm
    const pz = wt("paozu") + wt("kami") * 0.8;
    if (pz > 0.02) { const sx = w * 0.78, sy = h * 0.16 + (hook * ppm) * 0.08; glow(c, sx, sy, h * 0.5, "255,250,210", 0.5 * pz); disc(c, sx, sy, h * 0.06, "rgba(255,254,235," + pz + ")"); }
    const gr = wt("grand"); if (gr > 0.02) { const sx = w * 0.5, sy = h * 0.2; glow(c, sx, sy, h * 0.9, "255,230,150", 0.5 * gr); disc(c, sx, sy, h * 0.09, "rgba(255,250,220," + gr + ")"); }
    const zn = wt("zeno"); if (zn > 0.02) { for (let i = 0; i < 18; i++) { const a = Math.PI / 2 + (i - 8.5) * 0.15 + Math.sin(t * 0.2 + i) * 0.02; poly(c, [[w / 2, -h * 0.1], [w / 2 + Math.cos(a - 0.03) * h * 2, -h * 0.1 + Math.sin(a - 0.03) * h * 2], [w / 2 + Math.cos(a + 0.03) * h * 2, -h * 0.1 + Math.sin(a + 0.03) * h * 2]], "rgba(255,226,150," + (0.1 + 0.05 * Math.sin(t + i)) * zn + ")"); } glow(c, w / 2, h * 0.1, h * 0.8, "255,230,160", 0.45 * zn); }
    // clouds drifting in the bright realms
    const cl = wt("paozu") + wt("kami") + wt("grand") * 0.6 + wt("kai") * 0.7 + wt("zeno") * 0.5;
    for (const k of N.clouds) { const yy = Y(k.alt, 0.8); if (yy < -60 || yy > h + 60 || cl < 0.02) continue; const xx = (((k.x * (w + 300) + t * k.sp) % (w + 300)) + w + 300) % (w + 300) - 150; c.fillStyle = "rgba(255,255,255," + 0.78 * Math.min(1, cl) + ")"; c.beginPath(); c.ellipse(xx, yy, k.w, k.w * 0.17, 0, 0, TAU); c.ellipse(xx - k.w * 0.35, yy + k.w * 0.03, k.w * 0.6, k.w * 0.15, 0, 0, TAU); c.ellipse(xx + k.w * 0.3, yy + k.w * 0.04, k.w * 0.55, k.w * 0.14, 0, 0, TAU); c.fill(); }

    // far layers, one per realm, sinking more slowly than you rise
    const CEN = { paozu: 300, kami: 950, snake: 1650, kingkai: 2400, grand: 3200, kai: 4000, zeno: 4800 };
    const far = {
      paozu: (yF, yM) => { across(220, 0, (x, r) => { c.fillStyle = "#5f9a74"; c.beginPath(); c.moveTo(x - 20, yF + h); c.lineTo(x - 20, yF); c.quadraticCurveTo(x + 100, yF - h * (0.12 + r() * 0.1), x + 220, yF); c.lineTo(x + 220, yF + h); c.fill(); }); across(130, 30, (x, r) => { const hh = (30 + r() * 40) * u; rect(x, yM - hh, 14 * u, hh + h, "#3f7a52"); poly(c, [[x - 12 * u, yM - hh + 8], [x + 7 * u, yM - hh - 36 * u], [x + 26 * u, yM - hh + 8]], "#2c6a40"); }); },
      kami: (yF, yM) => { const tx = w * 0.2; rect(tx, yF - h * 1.2, 20 * u, h * 1.2 + h, "#e8e2d0"); rect(tx - 14 * u, yF - h * 1.2, 48 * u, 14 * u, "#c9c2ac"); across(200, 40, (x) => { c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.ellipse(x + 60, yM, 110, 22, 0, 0, TAU); c.fill(); }); },
      snake: (yF, yM) => { c.strokeStyle = "rgba(255,226,150,.8)"; c.lineWidth = 10 * u; c.lineCap = "round"; c.beginPath(); for (let x = -20; x <= w + 20; x += 12) { const yy = yM - h * 0.1 + Math.sin(x * 0.012) * 60 * u + Math.sin(x * 0.03) * 14 * u; if (x === -20) c.moveTo(x, yy); else c.lineTo(x, yy); } c.stroke(); c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 2; c.stroke(); across(180, 30, (x, r) => glow(c, x + 40, yF - r() * h * 0.5, 18 * u, "255,180,255", 0.4)); },
      kingkai: (yF, yM) => { glow(c, w * 0.3, yM - h * 0.2, h * 0.6, "120,170,255", 0.12); across(260, 20, (x, r) => { const sy = yF - r() * h * 0.6; disc(c, x + 60, sy, (6 + r() * 12) * u, "rgba(180,200,255,.7)"); }); },
      grand: (yF, yM) => { across(240, 0, (x, r) => { c.fillStyle = "rgba(255,226,170,.9)"; c.beginPath(); c.moveTo(x, yF + h); c.lineTo(x, yF); c.quadraticCurveTo(x + 110, yF - h * (0.1 + r() * 0.08), x + 240, yF); c.lineTo(x + 240, yF + h); c.fill(); }); },
      kai: (yF, yM) => { across(300, 10, (x, r) => { c.fillStyle = "rgba(120,200,170,.9)"; c.beginPath(); c.ellipse(x + 80, yM, 120, 24, 0, 0, TAU); c.fill(); c.fillStyle = "rgba(230,250,240,.95)"; c.fillRect(x + 60, yM - (60 + r() * 50) * u, 12 * u, (60 + r() * 50) * u); }); },
      zeno: (yF, yM) => { across(170, 20, (x) => { rect(x, yM - h * 1.3, 36, h * 1.3 + h, lg(c, x, 0, x + 36, 0, [[0, "#fffdf0"], [1, "#efe2b6"]])); rect(x - 8, yM - h * 1.3, 52, 10, "#ffe9a8"); }); },
    };
    for (const q of zw) { const f = far[q[0]], C = CEN[q[0]]; if (!f || q[1] < 0.02) continue; c.save(); c.globalAlpha = q[1]; f(ay + h * 0.22 + (hook - C) * ppm * 0.35, ay + h * 0.32 + (hook - C) * ppm * 0.65); c.restore(); }

    // the lands you pass
    const island = (P, colr, rim) => { const y = Y(P); if (y > h + 20 || y < -h * 0.4) return null; c.fillStyle = lg(c, 0, y, 0, y + h * 0.28, [[0, rgba(colr, 0.97)], [1, rgba(colr, 0)]]); c.fillRect(0, y, w, h * 0.28); c.fillStyle = rim; c.fillRect(0, y - 1, w, 2.5); return y; };
    const y0 = Y(0); // Mount Paozu: grass, a round house and pines, down to the ground
    if (y0 < h + 40) { rect(0, y0, w, h - y0 + 2, "#3f8a48"); rect(0, y0, w, 6 * u, "#6bc45a"); const hx = w * 0.3; c.fillStyle = "#f2e8c8"; c.beginPath(); c.arc(hx, y0, 34 * u, Math.PI, 0); c.fill(); c.fillStyle = "#d63a2b"; c.beginPath(); c.arc(hx, y0 - 8 * u, 38 * u, Math.PI * 1.08, Math.PI * 1.92); c.lineTo(hx, y0 - 20 * u); c.fill(); rect(hx - 8 * u, y0 - 18 * u, 16 * u, 18 * u, "#5a3a22"); across(90, 10, (x, r, i) => { if (i % 3 === 0) return; const th = (24 + r() * 26) * u; rect(x + 14 * u, y0 - th * 0.4, 6 * u, th * 0.4, "#5a3a22"); poly(c, [[x, y0 - th * 0.35], [x + 17 * u, y0 - th * 1.3], [x + 34 * u, y0 - th * 0.35]], "#2c7a3a"); }); }
    let y1 = island(700, [236, 232, 214], "rgba(255,255,255,.9)"); // Kami's Lookout: a white platform with a temple
    if (y1 != null) { const px = w * 0.5; c.fillStyle = "#f6f2e4"; for (let i = -2; i <= 2; i++) rect(px + i * 34 * u - 5 * u, y1 - 70 * u, 10 * u, 70 * u, "#f6f2e4"); poly(c, [[px - 96 * u, y1 - 70 * u], [px, y1 - 120 * u], [px + 96 * u, y1 - 70 * u]], "#3f9a8a"); rect(px - 100 * u, y1 - 74 * u, 200 * u, 6 * u, "#c9c2ac"); across(150, 0, (x, r, i) => { if (i % 3) return; rect(x + 30 * u, y1 - 40 * u, 5 * u, 40 * u, "#7a5a2a"); disc(c, x + 32 * u, y1 - 46 * u, 18 * u, "#3fa05a"); }); }
    let y2 = island(1400, [30, 14, 60], "rgba(255,226,150,.9)"); // Snake Way: a shelf with a signpost
    if (y2 != null) across(200, 0, (x, r) => { rect(x + 60, y2 - 40 * u, 4 * u, 40 * u, "#c9a24a"); rect(x + 40, y2 - 52 * u, 44 * u, 14 * u, "#e8c870"); });
    let y3 = Y(2100); // King Kai's planet: a tiny round world with a house, a tree and a car
    if (y3 < h * 1.6 && y3 > -h * 0.6) { const pr = w * 0.34, pcx = w * 0.5, pcy = y3 + pr; c.fillStyle = lg(c, 0, y3, 0, pcy + pr, [[0, "#7fd05a"], [1, "#2f7a3a"]]); c.beginPath(); c.arc(pcx, pcy, pr, 0, TAU); c.fill(); c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 2; c.stroke(); c.fillStyle = "#f2e8c8"; c.fillRect(pcx - 26 * u, y3 - 34 * u, 52 * u, 34 * u); c.fillStyle = "#c93a2b"; c.beginPath(); c.arc(pcx, y3 - 34 * u, 30 * u, Math.PI, 0); c.fill(); rect(pcx - 6 * u, y3 - 18 * u, 12 * u, 18 * u, "#5a3a22"); rect(pcx + 70 * u, y3 - 22 * u, 6 * u, 22 * u, "#5a3a22"); disc(c, pcx + 73 * u, y3 - 30 * u, 18 * u, "#2c7a3a"); }
    let y4 = island(2900, [255, 226, 160], "rgba(255,250,210,.95)"); // Grand Kai's planet: a big yellow arch building
    if (y4 != null) { const px = w * 0.5; rect(px - 120 * u, y4 - 80 * u, 240 * u, 80 * u, "#ffe8a0"); c.fillStyle = "#f4c84a"; c.beginPath(); c.arc(px, y4 - 80 * u, 60 * u, Math.PI, 0); c.fill(); c.fillStyle = "#3a6ad0"; c.beginPath(); c.moveTo(px - 26 * u, y4); c.lineTo(px - 26 * u, y4 - 40 * u); c.quadraticCurveTo(px, y4 - 62 * u, px + 26 * u, y4 - 40 * u); c.lineTo(px + 26 * u, y4); c.fill(); across(140, 10, (x, r, i) => { if (i % 2) disc(c, x + 40, y4 - 5 * u, 14 * u, "#7fd05a"); }); }
    let y5 = island(3700, [140, 210, 190], "rgba(255,255,255,.95)"); // the Sacred World of the Kai: white stone and floating isles
    if (y5 != null) across(210, 0, (x, r) => { const hh = (40 + r() * 70) * u; rect(x + 30, y5 - hh, 22 * u, hh, "#f4faf4"); poly(c, [[x + 24, y5 - hh], [x + 41 * u / 2 + 30, y5 - hh - 22 * u], [x + 56 * u, y5 - hh]], "#c9e8dc"); });
    let y6 = island(4500, [255, 244, 214], "rgba(255,226,140,1)"); // Zeno's Palace: white and gold, pillars that go on
    if (y6 != null) across(190, 0, (x) => { rect(x, y6 - 260 * u, 42 * u, 260 * u, lg(c, x, 0, x + 42 * u, 0, [[0, "#fffdf0"], [1, "#e8d49a"]])); rect(x - 8, y6 - 266 * u, 42 * u + 16, 10, "#ffe9a8"); rect(x - 6, y6 - 12, 42 * u + 12, 12, "#ffe9a8"); glow(c, x + 20 * u, y6 - 130 * u, 90, "255,226,150", 0.16); });
    const mot = wt("snake") + wt("kingkai") + wt("kai") * 0.7 + wt("zeno");
    if (mot > 0.02) for (const p of N.motes) { const px = p.x * w + Math.sin(t * 0.6 + p.ph) * 14, py = h - ((p.y * h + t * p.sp * 4) % h); glow(c, px, py, 3.2 * p.s, wt("zeno") > 0.3 ? "255,226,150" : "190,210,255", 0.8 * Math.min(1, mot)); }

    // the balls you have found, and the one you ride
    eachCatch(g.catches, now, (k, i, s, pop) => {
      const y = Y(k.d); if (y < -50 || y > h + 50) return;
      const side = i % 2 ? 1 : -1, x = ax + side * (46 + (i % 3) * 14) * u, by = y + Math.sin(t * 1.2 + i) * 3;
      dragonBall(c, x, by, (9 + k.tier * 1.2) * u * s * 0.8, (i % 7) + 1, 0.2 + 0.08 * k.tier);
      if (pop) K.burst(x, by, k.tier >= 3 ? 14 : 6, k.tier >= 3);
    });
    const R = h * 0.04, drift = Math.sin(t * 0.8) * 5 + Math.sin(t * 1.9) * 1.8, bx = ax + Math.sin(t * 0.55) * 6, by = ay + drift - (going ? 6 : 0);
    glow(c, bx, by, R * (4.5 + (going ? 2 : 0)), "255,170,40", 0.25 + (going ? 0.22 : 0.08 * Math.sin(t * 2)));
    for (let i = 0; i < 3; i++) { const f = ((t * (0.35 + (going ? 0.5 : 0)) + i / 3) % 1); c.strokeStyle = "rgba(120,255,160," + 0.5 * (1 - f) + ")"; c.lineWidth = 1.4; c.beginPath(); c.arc(bx, by, R * (1.2 + f * 3.6), 0, TAU); c.stroke(); } // the radar's pings
    for (let i = 0; i < 12; i++) { const ph = (t * (0.3 + (i % 4) * 0.06) + i * 0.083) % 1, a = ph * 9 + i * 1.7, rr = R * (1.1 + 0.8 * Math.sin(ph * Math.PI)); glow(c, bx + Math.cos(a) * rr, by + R * 1.2 - ph * R * 3.6 + Math.sin(a) * rr * 0.25, R * 0.26, i % 3 ? "255,226,150" : "255,255,255", 0.85 * Math.sin(ph * Math.PI)); }
    if (going && Math.random() < 0.8) K.burst(bx + (Math.random() - 0.5) * R * 1.4, by + R * 0.9, 1, false);
    dragonBall(c, bx, by, R, 4, 0);

    const vg = c.createRadialGradient(w / 2, h * 0.5, h * 0.35, w / 2, h * 0.5, Math.max(w, h) * 0.8);
    vg.addColorStop(0, "rgba(0,0,10,0)"); vg.addColorStop(1, "rgba(0,0,10,.35)");
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
  }
  K.journeys.ascend = ascend;

  // ====================================================================================================================
  //   JUJUTSU KAISEN: THE DESCENT
  //   A finger of Sukuna sinks from Tokyo Jujutsu High, through Shibuya Station and the Culling Game's barrier, into Gojo's
  //   Unlimited Void, Jogo's Coffin of the Iron Mountain and, at the bottom, the Malevolent Shrine. Depth is in metres.
  // ====================================================================================================================
  const JW = [ // sky top, middle, horizon by depth
    [-300, [40, 20, 70, 150, 50, 90, 255, 130, 90]], [450, [40, 20, 70, 150, 50, 90, 255, 130, 90]],
    [750, [4, 6, 20, 10, 16, 44, 30, 40, 90]], [1150, [4, 6, 20, 10, 16, 44, 30, 40, 90]],
    [1450, [20, 4, 30, 60, 10, 70, 120, 20, 90]], [2000, [20, 4, 30, 60, 10, 70, 120, 20, 90]],
    [2250, [0, 0, 6, 4, 6, 24, 20, 30, 70]], [2900, [0, 0, 6, 4, 6, 24, 20, 30, 70]],
    [3150, [24, 4, 4, 90, 20, 6, 200, 70, 20]], [3700, [24, 4, 4, 90, 20, 6, 200, 70, 20]],
    [3950, [30, 0, 6, 110, 8, 20, 190, 20, 40]], [5300, [24, 0, 4, 90, 6, 16, 170, 16, 30]],
  ];
  const jcol = (m) => ramp(JW, m);
  let JN = null;
  function descentWorld() {
    if (JN) return JN;
    const r = rng(2018);
    JN = {
      stars: Array.from({ length: 220 }, () => ({ x: r(), y: r(), a: 0.3 + r() * 0.7, ph: r() * 6, s: 0.5 + r() * 1.4 })),
      motes: Array.from({ length: 90 }, () => ({ x: r(), y: r(), sp: 6 + r() * 14, ph: r() * 6, s: 1 + r() * 2 })),
      eyes: Array.from({ length: 24 }, () => ({ x: r(), d: 700 + r() * 1300, ph: r() * 6, s: 0.8 + r() * 0.8 })),
    };
    return JN;
  }
  function finger(c, x, y, R, ang, t) { // Sukuna's finger: a dried finger wrapped in dark flame
    c.save(); c.translate(x, y); c.rotate(ang);
    for (let i = 0; i < 4; i++) { c.fillStyle = "rgba(" + (i % 2 ? "120,20,60" : "30,0,20") + ",.55)"; c.beginPath(); const fl = Math.sin(t * 5 + i * 1.7) * R * 0.2; c.moveTo(-R * 0.4, R * 0.2); c.quadraticCurveTo(-R * (0.7 + i * 0.1), -R * 0.6 + fl, -R * 0.1 + i * R * 0.1, -R * (1.2 + i * 0.2) + fl); c.quadraticCurveTo(R * 0.3, -R * 0.4, R * 0.4, R * 0.2); c.fill(); }
    c.fillStyle = lg(c, -R * 0.3, 0, R * 0.3, 0, [[0, "#6a3a2a"], [0.5, "#a8674a"], [1, "#4a2418"]]);
    c.beginPath(); c.moveTo(-R * 0.3, R * 0.9); c.lineTo(-R * 0.34, -R * 0.3); c.quadraticCurveTo(-R * 0.3, -R * 0.95, 0, -R * 0.95); c.quadraticCurveTo(R * 0.3, -R * 0.95, R * 0.34, -R * 0.3); c.lineTo(R * 0.3, R * 0.9); c.closePath(); c.fill();
    c.strokeStyle = "rgba(30,10,6,.7)"; c.lineWidth = Math.max(1, R * 0.07); c.beginPath(); c.moveTo(-R * 0.3, -R * 0.1); c.lineTo(R * 0.3, -R * 0.1); c.moveTo(-R * 0.3, R * 0.35); c.lineTo(R * 0.3, R * 0.35); c.stroke();
    c.fillStyle = "#e8e0d0"; c.beginPath(); c.ellipse(0, -R * 0.78, R * 0.2, R * 0.14, 0, 0, TAU); c.fill();
    c.restore();
  }
  function curseFlame(c, x, y, s, tier, t, i) { // a small flame of cursed energy: blue for the commonest, red for the rarest
    const cols = ["120,190,255", "150,120,255", "255,120,220", "255,150,60", "255,50,60"], col = cols[tier];
    glow(c, x, y, (9 + tier * 4) * s, col, 0.55);
    c.fillStyle = "rgba(" + col + ",.95)"; c.beginPath(); const fl = Math.sin(t * 6 + i) * 2 * s;
    c.moveTo(x - 4 * s, y + 5 * s); c.quadraticCurveTo(x - 6 * s, y - 2 * s, x + fl, y - 11 * s); c.quadraticCurveTo(x + 6 * s, y - 2 * s, x + 4 * s, y + 5 * s); c.closePath(); c.fill();
    c.fillStyle = "rgba(255,255,255,.9)"; c.beginPath(); c.ellipse(x, y + 1 * s, 2 * s, 4 * s, 0, 0, TAU); c.fill();
  }

  function descend(c, now, t, g) {
    const w = g.w, h = g.h, hook = g.hook, N = descentWorld();
    const ppm = h / 900, ax = w * (g.hx || 0.5), ay = h * (g.ay || 0.36), u = h / 600, going = K.D.dur > 0 && now < K.D.t0 + K.D.dur;
    const Y = (d, f) => ay + (d - hook) * ppm * (f == null ? 1 : f);
    const col = jcol(hook + 200);
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, rgb(col.slice(0, 3))], [0.55, rgb(col.slice(3, 6))], [1, rgb(col.slice(6, 9))]]); c.fillRect(0, 0, w, h);
    const hs = 1 - smooth(450, 800, hook), shi = smooth(500, 800, hook) * (1 - smooth(1150, 1500, hook)), cul = smooth(1150, 1500, hook) * (1 - smooth(1950, 2300, hook));
    const voi = smooth(1950, 2300, hook) * (1 - smooth(2850, 3200, hook)), cof = smooth(2850, 3200, hook) * (1 - smooth(3650, 4000, hook)), shr = smooth(3650, 4000, hook);
    const rect = (x, y, bw, bh, f) => { c.fillStyle = f; c.fillRect(x, y, bw, bh); };

    // --- Tokyo Jujutsu High at dusk: tiled temple roofs, lanterns and stone steps ---
    if (hs > 0.02) {
      c.save(); c.globalAlpha = hs;
      glow(c, w * 0.78, Y(0, 0.2) - h * 0.2, h * 0.7, "255,150,90", 0.4); disc(c, w * 0.78, Y(0, 0.2) - h * 0.2, h * 0.07, "rgba(255,226,190,.95)");
      for (let i = 0; i < 4; i++) { const bx = w * (0.08 + i * 0.26), by = Y(30 + i * 40, 0.6) - h * 0.04; poly(c, [[bx - 100 * u, by + 26 * u], [bx - 50 * u, by - 10 * u], [bx + 50 * u, by - 10 * u], [bx + 100 * u, by + 26 * u]], "#1c0f2e"); rect(bx - 60 * u, by + 26 * u, 120 * u, h, "#241238"); }
      const sy = Y(60); if (sy < h + 20) { for (let i = 0; i < 9; i++) { const lx = (i + 0.5) * w / 9, ly = Y(120 + (i % 3) * 30); glow(c, lx, ly, 26 * u, "255,150,60", 0.5); c.fillStyle = "#e0602a"; c.beginPath(); c.ellipse(lx, ly, 6 * u, 9 * u, 0, 0, TAU); c.fill(); rect(lx - 0.5, ly - 40 * u, 1.5, 40 * u, "#2a1a1a"); } rect(0, Y(240), w, h, "#2a1a30"); for (let k = 0; k < 8; k++) rect(0, Y(240 + k * 40), w, 3, "rgba(255,255,255,.1)"); }
      c.restore();
    }
    // --- Shibuya: towers, neon and eyes in the windows ---
    if (shi > 0.02) {
      c.save(); c.globalAlpha = shi;
      const cols = Math.ceil(w / (84 * u)) + 1;
      for (let i = -1; i < cols; i++) { const bw = (70 + hash(i * 13 + 1) * 40) * u, bx = i * 86 * u, top = Y(520 + hash(i * 7) * 120), bot = Y(1250); if (top > h) continue; rect(bx, top, bw, bot - top, lg(c, 0, top, 0, bot, [[0, "#12163a"], [1, "#080a24"]])); for (let ry = 0, wy = top + 12; wy < Math.min(bot, h + 20); wy += 18 * u, ry++) for (let rx = 0, wx = bx + 8 * u; wx < bx + bw - 8 * u; wx += 14 * u, rx++) { const hh = hash(ry * 31 + rx + i * 97); if (hh < 0.34) rect(wx, wy, 7 * u, 9 * u, hh < 0.22 ? "rgba(255,226,150,.85)" : "rgba(120,200,255,.8)"); } if (hash(i * 5) < 0.45) { const ny = Y(560 + hash(i * 3) * 500); glow(c, bx + bw / 2, ny, 36 * u, hash(i) < 0.5 ? "255,60,150" : "60,230,255", 0.5); rect(bx + bw * 0.25, ny - 5 * u, bw * 0.5, 10 * u, hash(i) < 0.5 ? "#ff4a9a" : "#4ae8ff"); } }
      for (const e of N.eyes) { const ey = Y(e.d); if (ey < -20 || ey > h + 20 || e.d > 1300) continue; const ex = e.x * w, bl = Math.abs(Math.sin(t * 0.7 + e.ph)) > 0.1 ? 1 : 0.1; c.fillStyle = "rgba(255,255,255," + 0.9 * bl + ")"; c.beginPath(); c.ellipse(ex - 6 * u * e.s, ey, 3 * u * e.s, 1.6 * u * e.s * bl + 0.3, 0, 0, TAU); c.ellipse(ex + 6 * u * e.s, ey, 3 * u * e.s, 1.6 * u * e.s * bl + 0.3, 0, 0, TAU); c.fill(); }
      const cx0 = w * 0.5, cy0 = Y(900); glow(c, cx0, cy0, w * 0.5, "20,10,60", 0.5); // the curtain: a dome of darkness
      c.strokeStyle = "rgba(180,200,255,.35)"; c.lineWidth = 2; c.beginPath(); c.arc(cx0, cy0 + h * 0.5, w * 0.55, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
      c.restore();
    }
    // --- the Culling Game: a colony under a lattice of barriers ---
    if (cul > 0.02) {
      c.save(); c.globalAlpha = cul;
      c.strokeStyle = "rgba(255,80,140,.4)"; c.lineWidth = 1.5; for (let i = 0; i < 14; i++) { const yy = Y(1300 + i * 70); c.beginPath(); c.moveTo(0, yy); for (let x = 0; x <= w; x += 20) c.lineTo(x, yy + Math.sin(x * 0.02 + i + t * 0.5) * 8 * u); c.stroke(); } for (let i = 0; i < 12; i++) { const xx = (i + 0.5) * w / 12; c.beginPath(); c.moveTo(xx, Y(1250)); c.lineTo(xx + Math.sin(i) * 30, Y(2050)); c.stroke(); }
      for (let i = 0; i < 7; i++) { const bx = w * (0.05 + i * 0.15), bh = (90 + hash(i * 3) * 120) * u, by = Y(1500 + hash(i) * 400); poly(c, [[bx, by + bh], [bx + 10 * u, by], [bx + 40 * u, by + 14 * u], [bx + 60 * u, by + bh]], "#1a0a28"); glow(c, bx + 30 * u, by + 30 * u, 40 * u, "255,60,120", 0.25); }
      c.restore();
    }
    // --- Unlimited Void: a white-blue cosmos of streaming information ---
    if (voi > 0.02) {
      c.save(); c.globalAlpha = voi;
      for (const s of N.stars) { const a = s.a * (0.55 + 0.45 * Math.sin(t * 1.6 + s.ph)); c.fillStyle = "rgba(255,255,255," + a + ")"; c.beginPath(); c.arc(s.x * w, ((s.y * h * 1.4 - (hook - 2300) * ppm * 0.4) % h + h) % h, s.s, 0, TAU); c.fill(); }
      for (let i = 0; i < 30; i++) { const xx = hash(i * 5) * w, ln = (60 + hash(i * 9) * 220) * u, yy = (((hash(i * 3) * h * 1.5 - (hook - 2300) * ppm * (0.6 + hash(i) * 0.8) - t * 40) % (h * 1.5)) + h * 1.5) % (h * 1.5) - h * 0.25; c.fillStyle = lg(c, xx, yy, xx, yy + ln, [[0, "rgba(120,200,255,0)"], [0.5, "rgba(220,240,255,.7)"], [1, "rgba(120,200,255,0)"]]); c.fillRect(xx, yy, 1.6 * u, ln); }
      glow(c, w / 2, Y(2600), h * 0.7, "120,180,255", 0.2);
      c.restore();
    }
    // --- the Coffin of the Iron Mountain: lava, a jagged mountain, embers ---
    if (cof > 0.02) {
      c.save(); c.globalAlpha = cof;
      const my = Y(3600, 0.9); c.fillStyle = "#1a0606"; c.beginPath(); c.moveTo(0, my + h); c.lineTo(0, my + 40 * u); for (let x = 0; x <= w; x += 30) c.lineTo(x, my - (hash(x * 0.1) * 120 + 40 * Math.sin(x * 0.01)) * u); c.lineTo(w, my + 40 * u); c.lineTo(w, my + h); c.fill();
      for (let i = 0; i < 7; i++) { const lx = w * (0.1 + i * 0.13), ly = Y(3300 + i * 130); c.strokeStyle = "rgba(255,120,30,.75)"; c.lineWidth = 3 * u; c.beginPath(); c.moveTo(lx, ly); c.quadraticCurveTo(lx + 30 * u, ly + 60 * u, lx - 10 * u, ly + 140 * u); c.stroke(); glow(c, lx, ly + 70 * u, 50 * u, "255,100,20", 0.3); }
      c.restore();
    }
    for (const p of N.motes) { const mx = (((p.x * w + Math.sin(t * 0.5 + p.ph) * 18) % w) + w) % w, my2 = h - (((p.y * h + t * p.sp * 3) % h) + h) % h, k = cof + shr; if (k > 0.02) glow(c, mx, my2, 3 * p.s, shr > 0.4 ? "255,60,60" : "255,150,50", 0.8 * Math.min(1, k)); }
    // --- the Malevolent Shrine: a river of blood, bone arches and a skull-faced shrine ---
    if (shr > 0.02) {
      c.save(); c.globalAlpha = shr;
      const by = Y(4500, 0.9);
      c.fillStyle = lg(c, 0, by, 0, by + h * 0.5, [[0, "#7a0a14"], [1, "#2a0006"]]); c.fillRect(0, by, w, h);
      for (let i = 0; i < 5; i++) { c.strokeStyle = "rgba(255,80,90,.35)"; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= w; x += 12) { const yy = by + (12 + i * 22) * u + Math.sin(x * 0.02 + t * 0.8 + i) * 4 * u; if (!x) c.moveTo(x, yy); else c.lineTo(x, yy); } c.stroke(); }
      for (let i = 0; i < 6; i++) { const ax2 = w * (0.1 + i * 0.16), rh = (140 + hash(i * 7) * 120) * u; c.strokeStyle = "#e8dccc"; c.lineWidth = 9 * u; c.lineCap = "round"; c.beginPath(); c.moveTo(ax2 - 40 * u, by); c.quadraticCurveTo(ax2, by - rh, ax2 + 40 * u, by); c.stroke(); }
      const sx = w * 0.5, sw = Math.min(w * 0.36, 260 * u), sy = by - 150 * u; // the shrine
      rect(sx - sw / 2, sy + 60 * u, sw, 90 * u, "#1a0408"); poly(c, [[sx - sw * 0.62, sy + 60 * u], [sx - sw * 0.2, sy], [sx + sw * 0.2, sy], [sx + sw * 0.62, sy + 60 * u]], "#2c0a12"); poly(c, [[sx - sw * 0.5, sy + 20 * u], [sx, sy - 40 * u], [sx + sw * 0.5, sy + 20 * u]], "#3a0e18");
      c.fillStyle = "#efe6d6"; c.beginPath(); c.ellipse(sx, sy + 90 * u, sw * 0.2, sw * 0.17, 0, 0, TAU); c.fill(); c.fillStyle = "#1a0408"; c.beginPath(); c.ellipse(sx - sw * 0.07, sy + 88 * u, sw * 0.05, sw * 0.06, 0, 0, TAU); c.ellipse(sx + sw * 0.07, sy + 88 * u, sw * 0.05, sw * 0.06, 0, 0, TAU); c.fill(); glow(c, sx, sy + 88 * u, sw * 0.6, "255,40,50", 0.35);
      for (let i = 0; i < 6; i++) { const a = (hash(i) - 0.5) * 2, sxx = w * (0.1 + 0.16 * i), syy = Y(4000 + hash(i * 3) * 400); c.strokeStyle = "rgba(255,255,255," + (0.2 + 0.25 * Math.abs(Math.sin(t * 2 + i))) + ")"; c.lineWidth = 2; c.beginPath(); c.moveTo(sxx - 80 * u, syy - 40 * u * a); c.lineTo(sxx + 80 * u, syy + 40 * u * a); c.stroke(); } // the slashes
      c.restore();
    }

    // --- the line the finger sinks along, the flames on it, and the finger ---
    c.strokeStyle = "rgba(255,255,255,.22)"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(ax, Math.max(-10, Y(0))); c.lineTo(ax, ay); c.stroke();
    eachCatch(g.catches, now, (k, i, s, pop) => {
      const y = Y(k.d); if (y < -40 || y > h + 40) return;
      const x = ax + (i % 2 ? 1 : -1) * (30 + (i % 3) * 10) * u;
      c.strokeStyle = "rgba(255,255,255,.2)"; c.lineWidth = 1; c.beginPath(); c.moveTo(ax, y); c.lineTo(x, y); c.stroke();
      curseFlame(c, x, y, [0.8, 0.9, 1, 1.15, 1.3][k.tier] * s * u * 0.8, k.tier, t, i);
      if (pop) K.burst(x, y, k.tier >= 3 ? 14 : 6, k.tier >= 3);
    });
    const R = h * 0.045, sway = Math.sin(t * 1.1) * 0.12 + (going ? Math.sin(t * 7) * 0.05 : 0);
    glow(c, ax, ay, R * 3.6, "255,40,70", 0.22 + (going ? 0.22 : 0.1 * Math.sin(t * 2)));
    for (let i = 0; i < 10; i++) { const ph = (t * (0.5 + (going ? 0.7 : 0)) + i * 0.1) % 1; glow(c, ax + Math.sin(i * 2.1 + t) * R * 0.6, ay - R * 0.9 - ph * R * 3.4, R * 0.35 * (1 - ph), "170,60,255", 0.6 * (1 - ph)); }
    finger(c, ax, ay, R, sway, t);

    const vg = c.createRadialGradient(w / 2, h * 0.5, h * 0.35, w / 2, h * 0.5, Math.max(w, h) * 0.8);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.5)");
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
  }
  K.journeys.descend = descend;

  DOR.journeys = { ramp: ramp, wcol: wcol, SKY: SKY, WORLD: WORLD, zoomOf: zoomOf, edgeOf: edgeOf, zoneWeights: zoneWeights, clamp: clamp, SUMMIT: SUMMIT, hxh: { wcol: hcol, zoneWeights: hzone } };
})();
