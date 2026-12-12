/* The grassy backdrop for questions about anime in general. Painted like the other illustrated worlds: scene.js hands us
   a full size canvas, then squeezes it into the same chunky, dithered pixel picture as everywhere else. */
(function () {
  "use strict";
  const DOR = window.DOR, K = DOR.sceneKit;
  if (!K) return;
  const TAU = Math.PI * 2;
  let W = null;

  function world() {
    if (W) return W;
    const r = DOR.mulberry32(2024);
    const list = (n, f) => Array.from({ length: n }, f);
    W = {
      clouds: list(9, () => ({ x: r(), y: 0.06 + r() * 0.3, s: 0.6 + r() * 0.9, sp: 3 + r() * 6 })),
      tufts: list(150, () => ({ x: r(), y: r(), h: 0.6 + r() * 0.8, ph: r() * 6 })),
      flowers: list(70, () => ({ x: r(), y: r(), c: ["#fff6e0", "#ffd23f", "#ff8fb1", "#ff6b5e"][Math.floor(r() * 4)] })),
      petals: list(36, () => ({ x: r(), y: r(), sp: 14 + r() * 26, ph: r() * 6 })),
    };
    return W;
  }

  function hill(c, w, h, base, amp, len, off, col) {
    c.fillStyle = col;
    c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, base + Math.sin(x / len + off) * amp + Math.sin(x / (len * 0.43) + off * 2.3) * amp * 0.35);
    c.lineTo(w + 8, h); c.closePath(); c.fill();
  }

  function tree(c, x, y, s, t) {
    c.fillStyle = "#5a3418"; c.fillRect(x - s * 0.07, y - s * 0.55, s * 0.14, s * 0.55);
    const sway = Math.sin(t * 0.8 + x) * s * 0.012;
    [["#2f6b34", 0, -0.62, 0.34], ["#2f6b34", -0.24, -0.5, 0.24], ["#2f6b34", 0.25, -0.52, 0.25], ["#478a3c", -0.06, -0.72, 0.25], ["#478a3c", 0.17, -0.63, 0.19], ["#68a947", -0.11, -0.79, 0.13]]
      .forEach((b) => { c.fillStyle = b[0]; c.beginPath(); c.arc(x + b[1] * s + sway, y + b[2] * s, b[3] * s, 0, TAU); c.fill(); });
  }

  K.journeys.meadow = function (c, now, t, g) {
    const w = g.w, h = g.h, m = world(), u = Math.max(w, h) / 100;
    const sky = c.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, "#3f8fd8"); sky.addColorStop(0.6, "#8fcdef"); sky.addColorStop(1, "#fbe9b6");
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    K.glow(c, w * 0.8, h * 0.17, u * 13, "255,244,190", 0.75);
    c.fillStyle = "#fff6c9"; c.beginPath(); c.arc(w * 0.8, h * 0.17, u * 3.2, 0, TAU); c.fill();

    m.clouds.forEach((k) => {
      const s = k.s * u * 3, x = ((k.x * (w + 200) + t * k.sp) % (w + 200)) - 100, y = k.y * h;
      c.fillStyle = "#e3f1fb";
      [[0, 0.35, 1.5], [1.4, 0.45, 1.1], [-1.5, 0.5, 1]].forEach((p) => { c.beginPath(); c.ellipse(x + p[0] * s, y + p[1] * s, p[2] * s, p[2] * s * 0.62, 0, 0, TAU); c.fill(); });
      c.fillStyle = "#ffffff";
      [[0, 0, 1.3], [1.2, 0.2, 0.85], [-1.2, 0.25, 0.8]].forEach((p) => { c.beginPath(); c.arc(x + p[0] * s, y + p[1] * s, p[2] * s * 0.8, 0, TAU); c.fill(); });
    });

    // far mountains with snowy tops, then three bands of hills coming towards us
    [[0.16, 0.3, "#7f9fc4"], [0.44, 0.38, "#8fadcf"], [0.86, 0.28, "#7f9fc4"]].forEach((p) => {
      const x = p[0] * w, base = h * 0.68, top = base - p[1] * h * 0.75, half = (base - top) * 1.25;
      c.fillStyle = p[2]; c.beginPath(); c.moveTo(x - half, base); c.lineTo(x, top); c.lineTo(x + half, base); c.closePath(); c.fill();
      c.fillStyle = "#eef5fb"; c.beginPath(); c.moveTo(x, top); c.lineTo(x + half * 0.22, top + (base - top) * 0.22); c.lineTo(x + half * 0.07, top + (base - top) * 0.17); c.lineTo(x - half * 0.06, top + (base - top) * 0.25); c.lineTo(x - half * 0.22, top + (base - top) * 0.22); c.closePath(); c.fill();
    });
    hill(c, w, h, h * 0.64, h * 0.025, w * 0.11, 1, "#77ae6a");
    hill(c, w, h, h * 0.71, h * 0.032, w * 0.15, 4, "#5c9c4a");
    tree(c, w * 0.08, h * 0.74, Math.min(h * 0.34, w * 0.3), t);
    tree(c, w * 0.93, h * 0.72, Math.min(h * 0.26, w * 0.22), t);
    hill(c, w, h, h * 0.8, h * 0.022, w * 0.2, 2.4, "#4b8a35");

    m.flowers.forEach((f) => {
      const x = f.x * w, y = h * (0.82 + f.y * 0.17), s = u * (0.25 + f.y * 0.3);
      c.fillStyle = f.c; c.fillRect(x - s, y - s / 3, s * 2, s * 0.7); c.fillRect(x - s / 3, y - s, s * 0.7, s * 2);
    });
    m.tufts.forEach((k) => {
      const x = k.x * w, y = h * (0.81 + k.y * 0.21), s = u * k.h * (0.7 + k.y), lean = Math.sin(t * 1.6 + k.ph + k.x * 5) * s * 0.35;
      c.fillStyle = k.y < 0.5 ? "#6cae42" : "#376f28";
      c.beginPath(); c.moveTo(x - s * 0.5, y); c.lineTo(x - s * 0.55 + lean, y - s * 1.3); c.lineTo(x, y - s * 0.35); c.lineTo(x + lean, y - s * 1.8); c.lineTo(x + s * 0.2, y - s * 0.35); c.lineTo(x + s * 0.6 + lean, y - s * 1.2); c.lineTo(x + s * 0.5, y); c.closePath(); c.fill();
    });
    m.petals.forEach((p) => {
      const x = ((p.x * w + t * p.sp) % (w + 20)) - 10, y = ((p.y * h + t * p.sp * 0.3 + Math.sin(t + p.ph) * 12) % (h + 20)) - 10, s = u * 0.45;
      c.fillStyle = "#ffc2d4"; c.fillRect(x, y, s * 1.6, s); c.fillStyle = "#ff8fb1"; c.fillRect(x + s * 0.4, y + s * 0.6, s, s * 0.6);
    });
  };
})();
