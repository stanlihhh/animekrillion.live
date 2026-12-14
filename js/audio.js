/* All sound is synthesized with the Web Audio API: no files, no licences, and the reward
   escalates with rarity. The "plan" (what plays when) is pure data so it can be tested;
   the voices turn a plan into sound on any AudioContext (live or offline). */
(function () {
  const DOR = (window.DOR = window.DOR || {});

  // ---------------- plan (pure) ----------------
  const GAPS = [0.09, 0.075, 0.06, 0.05, 0.045]; // seconds between coin clinks, per tier
  const TAIL = { clink: 0.3, chime: 1.8, sparkle: 0.3, fanfare: 2.3, cymbal: 1.7, splash: 0.7, womp: 0.8, knock: 0.2, lock: 0.2, nope: 0.25, ding: 0.5, dink: 0.3, ouch: 0.4, blast: 0.9, beat: 0.4, turnover: 1.2 };

  // tier: 0..4, or null for a miss returns events sorted by time
  function sfxPlan(tier) {
    const ev = [];
    const add = (t, kind, o) => ev.push(Object.assign({ t: t, kind: kind }, o || {}));
    if (tier == null) {
      add(0, "splash");
      add(0.03, "womp", { f: 196 });
      return ev;
    }
    const chimes = [
      [880],
      [880, 1108.7],
      [523.25, 659.25, 783.99],
      [523.25, 659.25, 783.99, 1046.5, 1318.5],
      [392, 523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98],
    ][tier];
    const sparkles = [0, 0, 2, 5, 12][tier];
    for (let i = 0; i < DOR.COINS[tier]; i++) {
      // a clink every `gap`, speeding up a little on the big showers; pitch varies deterministically
      const speed = tier === 4 ? 1 - (i / DOR.COINS[tier]) * 0.4 : 1;
      add(i * GAPS[tier] * speed, "clink", { f: 1500 + ((i * 337) % 1000) });
    }
    const lastClink = ev[ev.length - 1].t;
    chimes.forEach((f, k) => add(k * 0.085, "chime", { f: f }));
    for (let k = 0; k < sparkles; k++) add(0.1 + k * 0.075, "sparkle", { f: 2600 + ((k * 431) % 2400) });
    if (tier === 4) {
      add(0.05, "fanfare", { freqs: [196, 293.66, 392, 493.88, 587.33] });
      add(0.05, "cymbal");
      add(lastClink + 0.1, "chime", { f: 2093 });
    }
    ev.sort((a, b) => a.t - b.t);
    return ev;
  }

  // the wordle: marks are one letter per clue (g right, y close). a wrong guess says ouch straight away, then each
  // clue that landed dings when its tile flips (start + index * gap), climbing a note every time
  const SCALE = [880, 987.8, 1174.7, 1318.5, 1568, 1760, 1975.5, 2349.3, 2637, 3136];
  function guessPlan(marks, solved, start, gap) {
    const ev = solved ? [] : [{ t: 0, kind: "ouch" }];
    let step = 0;
    marks.forEach((m, i) => {
      if (m !== "g" && m !== "y") return;
      const f = SCALE[Math.min(step++, SCALE.length - 1)];
      ev.push({ t: start + i * gap, kind: m === "g" ? "ding" : "dink", f: m === "g" ? f : f / 2 });
    });
    if (solved) [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => ev.push({ t: start + marks.length * gap + k * 0.085, kind: "chime", f: f }));
    return ev.sort((a, b) => a.t - b.t);
  }

  const lockPlan = () => [{ t: 0, kind: "lock" }];
  const nopePlan = () => [{ t: 0, kind: "nope" }];

  // the plan placed on a real clock reward sounds (chimes, fanfare, sparkles...) fire almost at once so a
  // result feels instant; only the coin clinks wait `flight` seconds, to land with the coins on the floor.
  function timeline(tier, flight) {
    return sfxPlan(tier)
      .map((e) => Object.assign({}, e, { at: e.t + (e.kind === "clink" ? flight || 0 : 0.03) }))
      .sort((a, b) => a.at - b.at);
  }

  const planDuration = (plan) => plan.reduce((m, e) => Math.max(m, e.t + (TAIL[e.kind] || 0.3)), 0);
  const coinTimes = (tier) => sfxPlan(tier).filter((e) => e.kind === "clink").map((e) => e.t);

  // ---------------- voices ----------------
  const noiseCache = new WeakMap();
  function noise(ctx, seconds, brown) {
    let by = noiseCache.get(ctx);
    if (!by) noiseCache.set(ctx, (by = {}));
    const key = seconds + (brown ? "b" : "w");
    if (by[key]) return by[key];
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } else d[i] = w;
    }
    return (by[key] = buf);
  }

  function env(ctx, g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  // bit of a mess but ok
  function osc(ctx, type, f, t, dur, dest, gain) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t);
    const g = ctx.createGain(); g.gain.value = gain;
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur);
    return o;
  }

  // which "loot" the rewards sound like: "gold" clinks (the default), "water" bloops (all blue), "scroll" plucks (naruto)
  // or "spirit" shings (bleach)
  let STYLE = "gold";

  // a fish splashing into the crate: a quick rising bloop with a tiny splash on top
  function bloop(ctx, out, t, e) {
    const f = 300 + (e.f - 1500) * 0.35;
    const o = ctx.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + 0.07);
    const g = ctx.createGain(); env(ctx, g, t, 0.12, 0.004, 0.11);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.18);
    const s = ctx.createBufferSource(); s.buffer = noise(ctx, 0.08, false);
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2600;
    const sg = ctx.createGain(); env(ctx, sg, t, 0.03, 0.002, 0.04);
    s.connect(hp); hp.connect(sg); sg.connect(out); s.start(t); s.stop(t + 0.07);
  }

  // a scroll pinned to the rope: a woody bamboo pluck with a rustle of paper
  function pluck(ctx, out, t, e) {
    const f = 330 + (e.f - 1500) * 0.3;
    const o = ctx.createOscillator(); o.type = "triangle";
    o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    const g = ctx.createGain(); env(ctx, g, t, 0.13, 0.002, 0.08);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.14);
    const s = ctx.createBufferSource(); s.buffer = noise(ctx, 0.08, false);
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 3000; bp.Q.value = 0.8;
    const sg = ctx.createGain(); env(ctx, sg, t, 0.05, 0.002, 0.05);
    s.connect(bp); bp.connect(sg); sg.connect(out); s.start(t); s.stop(t + 0.08);
  }
  // reiatsu flaring: a bright rising "shing" with a shimmer of air on top
  function shing(ctx, out, t, e) {
    const f = 700 + (e.f - 1500) * 0.4;
    [1, 1.5].forEach((r, i) => {
      const o = ctx.createOscillator(); o.type = i ? "sine" : "sawtooth";
      o.frequency.setValueAtTime(f * r, t); o.frequency.exponentialRampToValueAtTime(f * r * 2.4, t + 0.09);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3600;
      const g = ctx.createGain(); env(ctx, g, t, i ? 0.05 : 0.025, 0.004, 0.12);
      o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + 0.18);
    });
    const s = ctx.createBufferSource(); s.buffer = noise(ctx, 0.1, false);
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 5200;
    const sg = ctx.createGain(); env(ctx, sg, t, 0.035, 0.003, 0.07);
    s.connect(hp); hp.connect(sg); sg.connect(out); s.start(t); s.stop(t + 0.1);
  }

  const VOICES = {
    // a coin: a few inharmonic partials with a very fast decay, plus a tiny click
    clink(ctx, out, t, e) {
      if (STYLE === "water") { bloop(ctx, out, t, e); return; }
      if (STYLE === "scroll") { pluck(ctx, out, t, e); return; }
      if (STYLE === "spirit") { shing(ctx, out, t, e); return; }
      const g = ctx.createGain(); g.connect(out);
      env(ctx, g, t, 0.09, 0.002, 0.2);
      [1, 2.76, 5.4].forEach((r, i) => osc(ctx, "sine", e.f * r, t, 0.26, g, [1, 0.5, 0.22][i]));
      const click = ctx.createBufferSource(); click.buffer = noise(ctx, 0.05, false);
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 4000;
      const cg = ctx.createGain(); env(ctx, cg, t, 0.035, 0.001, 0.012);
      click.connect(hp); hp.connect(cg); cg.connect(out); click.start(t); click.stop(t + 0.04);
    },
    // a bell: stacked partials, the high ones dying first
    chime(ctx, out, t, e) {
      [[1, 1, 1.5], [2, 0.45, 1.0], [2.76, 0.28, 0.7], [5.4, 0.12, 0.35]].forEach((p) => {
        const g = ctx.createGain(); g.connect(out);
        env(ctx, g, t, 0.05 * p[1], 0.004, p[2]);
        osc(ctx, "sine", e.f * p[0], t, p[2] + 0.1, g, 1);
      });
    },
    sparkle(ctx, out, t, e) {
      const g = ctx.createGain(); g.connect(out);
      env(ctx, g, t, 0.05, 0.002, 0.16);
      osc(ctx, "sine", e.f, t, 0.2, g, 1);
      osc(ctx, "sine", e.f * 1.5, t, 0.2, g, 0.4);
    },
    // a brass-like stab: detuned saws through a lowpass that opens and settles
    fanfare(ctx, out, t, e) {
      e.freqs.forEach((f, i) => {
        const st = t + i * 0.05;
        const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 1;
        lp.frequency.setValueAtTime(500, st);
        lp.frequency.exponentialRampToValueAtTime(3200, st + 0.2);
        lp.frequency.exponentialRampToValueAtTime(1500, st + 1.2);
        const g = ctx.createGain(); lp.connect(g); g.connect(out);
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(0.028, st + 0.05);
        g.gain.setValueAtTime(0.028, st + 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, st + 2.0);
        [-7, 7].forEach((cents) => {
          const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = cents;
          o.connect(lp); o.start(st); o.stop(st + 2.1);
        });
      });
    },
    cymbal(ctx, out, t) {
      const s = ctx.createBufferSource(); s.buffer = noise(ctx, 2, false);
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 5500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      s.connect(hp); hp.connect(g); g.connect(out); s.start(t); s.stop(t + 1.7);
    },
    // a miss: a wave slapping and a low sinking note
    splash(ctx, out, t) {
      const s = ctx.createBufferSource(); s.buffer = noise(ctx, 1, false);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass";
      lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(250, t + 0.5);
      const g = ctx.createGain(); env(ctx, g, t, 0.12, 0.01, 0.5);
      s.connect(lp); lp.connect(g); g.connect(out); s.start(t); s.stop(t + 0.7);
    },
    womp(ctx, out, t, e) {
      const o = ctx.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(e.f, t); o.frequency.exponentialRampToValueAtTime(e.f * 0.45, t + 0.45);
      const g = ctx.createGain(); env(ctx, g, t, 0.12, 0.01, 0.55);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.7);
    },
    // the snap of locking in an answer: a sharp wooden tap with a bright tick on top
    lock(ctx, out, t) {
      const o = ctx.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(1100, t); o.frequency.exponentialRampToValueAtTime(260, t + 0.07);
      const g = ctx.createGain(); env(ctx, g, t, 0.3, 0.001, 0.09);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.12);
      const click = ctx.createBufferSource(); click.buffer = noise(ctx, 0.05, false);
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 3200; bp.Q.value = 0.9;
      const cg = ctx.createGain(); env(ctx, cg, t, 0.2, 0.0008, 0.02);
      click.connect(bp); bp.connect(cg); cg.connect(out); click.start(t); click.stop(t + 0.04);
      const tick = ctx.createOscillator(); tick.type = "triangle"; tick.frequency.value = 1900;
      const tg = ctx.createGain(); env(ctx, tg, t + 0.004, 0.1, 0.001, 0.05);
      tick.connect(tg); tg.connect(out); tick.start(t); tick.stop(t + 0.08);
    },
    // "too vague, try again": two short dull buzzes
    nope(ctx, out, t) {
      [0, 0.1].forEach((d, i) => {
        const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = i ? 105 : 135;
        const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520;
        const g = ctx.createGain(); env(ctx, g, t + d, 0.16, 0.004, 0.09);
        o.connect(lp); lp.connect(g); g.connect(out); o.start(t + d); o.stop(t + d + 0.14);
      });
    },
    // right: a clean little bell
    ding(ctx, out, t, e) {
      [[1, 0.13, 0.38], [2, 0.05, 0.22], [3.01, 0.025, 0.12]].forEach((p) => {
        const g = ctx.createGain(); g.connect(out);
        env(ctx, g, t, p[1], 0.003, p[2]);
        osc(ctx, "sine", e.f * p[0], t, p[2] + 0.05, g, 1);
      });
    },
    // close: a softer, duller tap of the same note
    dink(ctx, out, t, e) {
      const g = ctx.createGain(); g.connect(out);
      env(ctx, g, t, 0.1, 0.004, 0.16);
      osc(ctx, "triangle", e.f, t, 0.2, g, 1);
    },
    // wrong: a thump in the gut and a short slap
    ouch(ctx, out, t) {
      const o = ctx.createOscillator(); o.type = "square";
      o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.2);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420;
      const g = ctx.createGain(); env(ctx, g, t, 0.3, 0.003, 0.24);
      o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3);
      const s = ctx.createBufferSource(); s.buffer = noise(ctx, 0.1, false);
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = 0.7;
      const sg = ctx.createGain(); env(ctx, sg, t, 0.14, 0.001, 0.07);
      s.connect(bp); bp.connect(sg); sg.connect(out); s.start(t); s.stop(t + 0.1);
    },
    // losing a life: a crack, a deep boom and a falling two-note cry, loud enough that nobody misses it
    blast(ctx, out, t, e) {
      const v = e.vol == null ? 1 : e.vol;
      const s = ctx.createBufferSource(); s.buffer = noise(ctx, 1, false);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass";
      lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(180, t + 0.55);
      const g = ctx.createGain(); env(ctx, g, t, 0.5 * v, 0.004, 0.6);
      s.connect(lp); lp.connect(g); g.connect(out); s.start(t); s.stop(t + 0.75);
      const low = ctx.createOscillator(); low.type = "sine";
      low.frequency.setValueAtTime(120, t); low.frequency.exponentialRampToValueAtTime(34, t + 0.5);
      const lg = ctx.createGain(); env(ctx, lg, t, 0.6 * v, 0.005, 0.55);
      low.connect(lg); lg.connect(out); low.start(t); low.stop(t + 0.7);
      [[0.06, 520], [0.2, 350]].forEach((n) => {
        const o = ctx.createOscillator(); o.type = "square";
        o.frequency.setValueAtTime(n[1], t + n[0]); o.frequency.exponentialRampToValueAtTime(n[1] * 0.55, t + n[0] + 0.14);
        const og = ctx.createGain(); env(ctx, og, t + n[0], 0.13 * v, 0.004, 0.16);
        o.connect(og); og.connect(out); o.start(t + n[0]); o.stop(t + n[0] + 0.22);
      });
    },
    // time running out: a heartbeat (two thumps) with a clock tick that climbs as the end gets near
    beat(ctx, out, t, e) {
      const v = e.vol == null ? 1 : e.vol;
      [[0, 1], [0.13, 0.6]].forEach((b) => {
        const o = ctx.createOscillator(); o.type = "sine";
        o.frequency.setValueAtTime(130, t + b[0]); o.frequency.exponentialRampToValueAtTime(48, t + b[0] + 0.1);
        const g = ctx.createGain(); env(ctx, g, t + b[0], 0.55 * b[1] * v, 0.004, 0.13);
        o.connect(g); g.connect(out); o.start(t + b[0]); o.stop(t + b[0] + 0.18);
      });
      const tick = ctx.createOscillator(); tick.type = "square"; tick.frequency.value = 1100 + 900 * (e.near || 0);
      const tg = ctx.createGain(); env(ctx, tg, t, 0.07 * v, 0.001, 0.035);
      tick.connect(tg); tg.connect(out); tick.start(t); tick.stop(t + 0.06);
    },
    // a new question: a rising whoosh and two bright bells
    turnover(ctx, out, t) {
      const s = ctx.createBufferSource(); s.buffer = noise(ctx, 0.5, false);
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(350, t); bp.frequency.exponentialRampToValueAtTime(4200, t + 0.35);
      const g = ctx.createGain(); env(ctx, g, t, 0.28, 0.2, 0.2);
      s.connect(bp); bp.connect(g); g.connect(out); s.start(t); s.stop(t + 0.5);
      [[0.3, 784], [0.46, 1175]].forEach((n) => {
        const bg = ctx.createGain(); bg.connect(out);
        env(ctx, bg, t + n[0], 0.16, 0.004, 0.6);
        osc(ctx, "sine", n[1], t + n[0], 0.7, bg, 1);
        osc(ctx, "triangle", n[1] * 2, t + n[0], 0.4, bg, 0.3);
      });
    },
    // a soft wooden knock for buttons
    knock(ctx, out, t) {
      const o = ctx.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(95, t + 0.08);
      const g = ctx.createGain(); env(ctx, g, t, 0.12, 0.003, 0.1);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.15);
    },
  };

  // tiny thing but needed
  function renderPlan(ctx, plan, out, startAt) {
    plan.forEach((e) => { if (VOICES[e.kind]) VOICES[e.kind](ctx, out, startAt + e.t, e); });
  }
  function renderTimeline(ctx, tl, out, startAt) {
    tl.forEach((e) => { if (VOICES[e.kind]) VOICES[e.kind](ctx, out, startAt + e.at, e); });
  }

  // output chain with a limiter so a big shower can never clip
  function makeMaster(ctx) {
    const input = ctx.createGain(); input.gain.value = 0.9;
    const gain = ctx.createGain(); gain.gain.value = 1; // mute control
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 14; comp.attack.value = 0.002; comp.release.value = 0.2;
    const trim = ctx.createGain(); trim.gain.value = 0.85;
    input.connect(comp); comp.connect(trim); trim.connect(gain); gain.connect(ctx.destination);
    return { input: input, gain: gain };
  }

  // ocean: slow-swelling brown noise (the roll) over a quieter surf hiss returns a handle with .level and .stop()
  function startAmbience(ctx, out, level) {
    const t = ctx.currentTime;
    const bed = ctx.createGain(); bed.gain.value = level == null ? 0.2 : level; bed.connect(out);

    const roll = ctx.createBufferSource(); roll.buffer = noise(ctx, 8, true); roll.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 450; lp.Q.value = 0.6;
    const swell = ctx.createGain(); swell.gain.value = 0.55;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.4;
    const lfoFreq = ctx.createGain(); lfoFreq.gain.value = 260;
    lfo.connect(lfoGain); lfoGain.connect(swell.gain);
    lfo.connect(lfoFreq); lfoFreq.connect(lp.frequency);
    roll.connect(lp); lp.connect(swell); swell.connect(bed);

    const hiss = ctx.createBufferSource(); hiss.buffer = noise(ctx, 6, false); hiss.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1700; bp.Q.value = 0.5;
    const hg = ctx.createGain(); hg.gain.value = 0.07;
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.09;
    const lfo2g = ctx.createGain(); lfo2g.gain.value = 0.06;
    lfo2.connect(lfo2g); lfo2g.connect(hg.gain);
    hiss.connect(bp); bp.connect(hg); hg.connect(bed);

    [roll, hiss, lfo, lfo2].forEach((n) => n.start(t));
    return {
      level: bed,
      stop() { [roll, hiss, lfo, lfo2].forEach((n) => { try { n.stop(); } catch (e) { /* already stopped */ } }); },
    };
  }

  // ---------------- live engine ----------------
  const E = { ctx: null, master: null, amb: null, muted: false, volume: 1 };
  const listeners = [];

  // silent when muted or when the slider is all the way down
  const silent = () => E.muted || E.volume <= 0;
  // the slider is linear but ears are not: squaring it makes the middle of the slider sound like the middle
  const level = () => (silent() ? 0 : E.volume * E.volume);
  function apply() {
    if (E.master) E.master.gain.gain.setTargetAtTime(level(), E.ctx.currentTime, 0.04);
    listeners.forEach((f) => f(silent(), E.volume));
  }

  // this took way longer than it should have
  function setMuted(m) {
    E.muted = !!m;
    // un-muting from a slider that sits at zero would still be silent, so lift it to a sensible level
    if (!E.muted && E.volume <= 0) E.volume = 0.6;
    if (DOR.store) { DOR.store.set("dor:muted", E.muted); DOR.store.set("dor:volume", E.volume); }
    apply();
  }
  // v is 0..1 dragging the slider up from silence also un-mutes
  function setVolume(v) {
    v = Number(v);
    E.volume = Math.min(1, Math.max(0, isFinite(v) ? v : 1));
    if (E.volume > 0) E.muted = false;
    if (DOR.store) { DOR.store.set("dor:muted", E.muted); DOR.store.set("dor:volume", E.volume); }
    apply();
  }

  // must be called from a user gesture the first time (browsers block audio otherwise)
  function unlock() {
    if (!E.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try { E.ctx = new AC(); } catch (e) { return false; }
      E.master = makeMaster(E.ctx);
      E.master.gain.gain.value = level();
      E.amb = startAmbience(E.ctx, E.master.input, 0.2);
    }
    if (E.ctx.state === "suspended") E.ctx.resume();
    return true;
  }

  // flight: how long the coins take to land (the clinks wait that long; everything else plays at once)
  function play(tier, flight) {
    if (!E.ctx || silent()) return;
    renderTimeline(E.ctx, timeline(tier, flight), E.master.input, E.ctx.currentTime + 0.01);
  }
  function lock() {
    if (!E.ctx || silent()) return;
    renderPlan(E.ctx, lockPlan(), E.master.input, E.ctx.currentTime + 0.005);
  }
  function nope() {
    if (!E.ctx || silent()) return;
    renderPlan(E.ctx, nopePlan(), E.master.input, E.ctx.currentTime + 0.005);
  }
  function guess(plan) {
    if (!E.ctx || silent()) return;
    renderPlan(E.ctx, plan, E.master.input, E.ctx.currentTime + 0.01);
  }
  function hurt(vol) {
    if (!E.ctx || silent()) return;
    renderPlan(E.ctx, [{ t: 0, kind: "blast", vol: vol }], E.master.input, E.ctx.currentTime + 0.005);
  }
  function beat(vol, near) {
    if (!E.ctx || silent()) return;
    renderPlan(E.ctx, [{ t: 0, kind: "beat", vol: vol, near: near }], E.master.input, E.ctx.currentTime + 0.005);
  }
  function turnover() {
    if (!E.ctx || silent()) return;
    renderPlan(E.ctx, [{ t: 0, kind: "turnover" }], E.master.input, E.ctx.currentTime + 0.01);
  }
  function knock() {
    if (!E.ctx || silent()) return;
    renderPlan(E.ctx, [{ t: 0, kind: "knock" }], E.master.input, E.ctx.currentTime + 0.01);
  }
  // the ocean sits a bit lower while you're playing than on the home screen
  function ambience(level) {
    if (E.amb) E.amb.level.gain.setTargetAtTime(level, E.ctx.currentTime, 0.6);
  }

  document.addEventListener("visibilitychange", () => {
    if (!E.ctx) return;
    if (document.hidden) E.ctx.suspend(); else if (!silent()) E.ctx.resume();
  });

  DOR.audio = {
    guessPlan: guessPlan, guess: guess, sfxPlan: sfxPlan, planDuration: planDuration, coinTimes: coinTimes, timeline: timeline, lockPlan: lockPlan, nopePlan: nopePlan,
    renderPlan: renderPlan, makeMaster: makeMaster, startAmbience: startAmbience,
    unlock: unlock, play: play, lock: lock, hurt: hurt, beat: beat, turnover: turnover, nope: nope, knock: knock, ambience: ambience,
    setMuted: setMuted, isMuted: silent, setVolume: setVolume, getVolume: () => E.volume,
    setStyle(s) { STYLE = ["water", "scroll", "spirit"].indexOf(s) >= 0 ? s : "gold"; }, getStyle: () => STYLE,
    onMute: (f) => listeners.push(f),
    init() {
      E.muted = !!(DOR.store && DOR.store.get("dor:muted", false));
      const v = DOR.store ? Number(DOR.store.get("dor:volume", 1)) : 1;
      E.volume = isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
    },
  };
})();
