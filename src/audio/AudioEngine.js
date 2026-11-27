/**
 * Fully synthesised sound design (Web Audio API) — no audio files required.
 * The AudioContext is only created on the guest's first interaction.
 */

let engine = null;
export function getAudio() {
  if (!engine) engine = new AudioEngine();
  return engine;
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.listeners = new Set();
  }

  get ready() {
    return !!this.ctx;
  }

  /** call from a user gesture */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(2.8, 2.6);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.55;
    this.reverbSend.connect(this.reverb).connect(this.master);

    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.sfx.connect(this.reverbSend);

    this.ambBus = ctx.createGain();
    this.ambBus.gain.value = 0;
    this.ambBus.connect(this.master);

    this._noise = this._noiseBuffer(3);
    this._brown = this._brownBuffer(4);
    if (ctx.state === 'suspended') ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(m ? 0 : 0.9, t, 0.08);
    }
    this.listeners.forEach((fn) => fn(m));
  }

  onMute(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // ───────────────────────── buffers ─────────────────────────
  _noiseBuffer(sec) {
    const { ctx } = this;
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  _brownBuffer(sec) {
    const { ctx } = this;
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    return b;
  }
  _impulse(sec, decay) {
    const { ctx } = this;
    const len = ctx.sampleRate * sec;
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }

  _pan(p = 0, dest = this.sfx) {
    if (this.ctx.createStereoPanner) {
      const n = this.ctx.createStereoPanner();
      n.pan.value = p;
      n.connect(dest);
      return n;
    }
    return dest;
  }

  _noiseHit({ t, dur, freq, q = 1, type = 'bandpass', gain = 0.5, dest }) {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this._noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest || this.sfx);
    src.start(t, Math.random() * 2, dur + 0.05);
  }

  _tone({ t, freq, dur, gain = 0.2, type = 'sine', attack = 0.003, dest, detune = 0 }) {
    const { ctx } = this;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** bell / gold chime built from inharmonic partials */
  _bell(t, f, gain = 0.15, dest) {
    const partials = [1, 2.01, 2.76, 4.07, 5.43];
    partials.forEach((p, i) =>
      this._tone({ t, freq: f * p, dur: 2.6 / (i * 0.6 + 1), gain: gain / (i + 1.3), dest }),
    );
  }

  // ───────────────────────── ambience ─────────────────────────
  startAmbience() {
    if (!this.ctx || this._amb) return;
    const { ctx } = this;
    const t = ctx.currentTime;
    const nodes = [];

    // room tone
    const room = ctx.createBufferSource();
    room.buffer = this._brown;
    room.loop = true;
    const rf = ctx.createBiquadFilter();
    rf.type = 'lowpass';
    rf.frequency.value = 420;
    const rg = ctx.createGain();
    rg.gain.value = 0.16;
    room.connect(rf).connect(rg).connect(this.ambBus);
    room.start();
    nodes.push(room);

    // distant murmur of a salon (band-limited noise with slow swells)
    const mur = ctx.createBufferSource();
    mur.buffer = this._noise;
    mur.loop = true;
    const mf = ctx.createBiquadFilter();
    mf.type = 'bandpass';
    mf.frequency.value = 650;
    mf.Q.value = 0.9;
    const mg = ctx.createGain();
    mg.gain.value = 0.018;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lg = ctx.createGain();
    lg.gain.value = 0.01;
    lfo.connect(lg).connect(mg.gain);
    mur.connect(mf).connect(mg).connect(this.ambBus);
    mur.start();
    lfo.start();
    nodes.push(mur, lfo);

    // a low, warm lounge pad (Dmaj9-ish), barely there
    const pad = ctx.createGain();
    pad.gain.value = 0.0;
    pad.gain.setTargetAtTime(0.03, t, 3);
    const pf = ctx.createBiquadFilter();
    pf.type = 'lowpass';
    pf.frequency.value = 900;
    pad.connect(pf).connect(this.ambBus);
    pf.connect(this.reverbSend);
    [73.42, 110, 185, 277.18, 329.63].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i < 2 ? 'sine' : 'triangle';
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 8;
      const og = ctx.createGain();
      og.gain.value = i < 2 ? 0.5 : 0.18;
      const trem = ctx.createOscillator();
      trem.frequency.value = 0.07 + i * 0.03;
      const tg = ctx.createGain();
      tg.gain.value = 0.08;
      trem.connect(tg).connect(og.gain);
      o.connect(og).connect(pad);
      o.start();
      trem.start();
      nodes.push(o, trem);
    });

    this.ambBus.gain.cancelScheduledValues(t);
    this.ambBus.gain.setTargetAtTime(1, t, 1.5);

    // occasional chips stacked at a distant table
    const clink = () => {
      if (!this._amb) return;
      const tt = ctx.currentTime + 0.05;
      const n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        this._noiseHit({ t: tt + i * (0.05 + Math.random() * 0.05), dur: 0.05, freq: 3800, q: 3, gain: 0.025, dest: this.reverbSend });
      }
      this._amb.timer = setTimeout(clink, 2500 + Math.random() * 5000);
    };
    this._amb = { nodes, timer: setTimeout(clink, 1800) };
  }

  /** fade ambience to a level (0..1) */
  ambience(level, time = 1.2) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.ambBus.gain.cancelScheduledValues(t);
    this.ambBus.gain.setTargetAtTime(level, t, time / 3);
  }

  // ───────────────────────── interaction sfx ─────────────────────────
  chipPickup() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._noiseHit({ t, dur: 0.04, freq: 4200, q: 2.5, gain: 0.12 });
    this._tone({ t, freq: 2600, dur: 0.06, gain: 0.03 });
  }

  chipPlace() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    // clay chip on felt: a soft thock then a ceramic clack
    this._noiseHit({ t, dur: 0.07, freq: 900, q: 1.2, gain: 0.35, type: 'lowpass' });
    [0, 0.035, 0.06].forEach((d, i) => {
      this._noiseHit({ t: t + d, dur: 0.045, freq: 3300 + i * 500, q: 3, gain: 0.25 / (i + 1) });
      this._tone({ t: t + d, freq: 2150 + i * 180, dur: 0.08, gain: 0.05 / (i + 1) });
    });
  }

  armed() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523.25, 783.99].forEach((f, i) => this._bell(t + i * 0.12, f, 0.05));
  }

  /** the "subtle casino sound" when SPIN is pressed: croupier bell flourish */
  spinFlourish() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => this._bell(t + i * 0.085, f, 0.07));
    // whoosh of the table turning
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this._noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(300, t + 0.2);
    f.frequency.exponentialRampToValueAtTime(2400, t + 1.4);
    f.frequency.exponentialRampToValueAtTime(400, t + 2.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + 0.2);
    g.gain.exponentialRampToValueAtTime(0.18, t + 1.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t + 0.2, 0, 2.6);
  }

  // ───────────────────────── wheel loops ─────────────────────────
  /** continuous rotor rumble + ball roll, driven by the animation each frame */
  createWheelVoice(pan = 0) {
    if (!this.ctx) return null;
    const { ctx } = this;
    const out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(this._pan(pan));

    // rotor: low bearing rumble
    const rum = ctx.createBufferSource();
    rum.buffer = this._brown;
    rum.loop = true;
    const rf = ctx.createBiquadFilter();
    rf.type = 'lowpass';
    rf.frequency.value = 180;
    const rg = ctx.createGain();
    rg.gain.value = 0;
    rum.connect(rf).connect(rg).connect(out);
    rum.start();

    // ball rolling on the wooden track (bright, with grain modulation)
    const roll = ctx.createBufferSource();
    roll.buffer = this._noise;
    roll.loop = true;
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.value = 1500;
    bf.Q.value = 1.6;
    const bg = ctx.createGain();
    bg.gain.value = 0;
    const am = ctx.createOscillator();
    am.type = 'sawtooth';
    am.frequency.value = 20;
    const amg = ctx.createGain();
    amg.gain.value = 0;
    am.connect(amg).connect(bg.gain);
    roll.connect(bf).connect(bg).connect(out);
    roll.start();
    am.start();

    let alive = true;
    return {
      update: ({ rotorVel, ballVel, onTrack }) => {
        if (!alive) return;
        const t = ctx.currentTime;
        const rv = Math.min(1, Math.abs(rotorVel) / 4);
        rg.gain.setTargetAtTime(0.35 * rv, t, 0.08);
        rf.frequency.setTargetAtTime(90 + 160 * rv, t, 0.1);
        const bv = Math.min(1, Math.abs(ballVel) / 10);
        const lvl = onTrack ? 0.06 + 0.12 * bv : 0;
        bg.gain.setTargetAtTime(lvl, t, onTrack ? 0.05 : 0.04);
        amg.gain.setTargetAtTime(lvl * 0.6, t, 0.05);
        bf.frequency.setTargetAtTime(900 + 1600 * bv, t, 0.1);
        am.frequency.setTargetAtTime(6 + 34 * bv, t, 0.1);
      },
      stop: (fade = 0.6) => {
        if (!alive) return;
        alive = false;
        const t = ctx.currentTime;
        out.gain.setTargetAtTime(0, t, fade / 3);
        setTimeout(() => {
          try {
            rum.stop();
            roll.stop();
            am.stop();
          } catch (e) {
            /* already stopped */
          }
          out.disconnect();
        }, fade * 1000 + 400);
      },
    };
  }

  ballTick(v = 1, pan = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this._pan(pan);
    this._noiseHit({ t, dur: 0.03, freq: 5200, q: 4, gain: 0.2 * v + 0.05, dest });
    this._tone({ t, freq: 3100 + Math.random() * 600, dur: 0.05, gain: 0.04 * v + 0.01, dest });
    this._noiseHit({ t, dur: 0.05, freq: 1200, q: 1, gain: 0.08 * v, type: 'lowpass', dest });
  }

  deflector(pan = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this._pan(pan);
    this._noiseHit({ t, dur: 0.06, freq: 2800, q: 2, gain: 0.4, dest });
    this._tone({ t, freq: 1750, dur: 0.12, gain: 0.06, dest });
  }

  /** the dramatic moment a number lands (index 0..2 rises in pitch) */
  numberLands(index = 0, pan = 0) {
    if (!this.ctx) return;
    const { ctx } = this;
    const t = ctx.currentTime;
    const dest = this._pan(pan);
    // pocket "clunk"
    this._noiseHit({ t, dur: 0.09, freq: 700, q: 1, gain: 0.35, type: 'lowpass', dest });
    // low boom
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 1.5);
    // golden chord, climbing with each wheel
    const roots = [[392, 493.88, 587.33], [440, 554.37, 659.25], [523.25, 659.25, 783.99, 1046.5]];
    roots[index].forEach((f, i) => this._bell(t + 0.06 + i * 0.05, f, 0.09, dest));
  }

  /** swelling cinematic build into the date reveal */
  crescendo(duration = 4.2) {
    if (!this.ctx) return;
    const { ctx } = this;
    const t = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, t);
    bus.gain.exponentialRampToValueAtTime(0.3, t + duration);
    bus.gain.setTargetAtTime(0.0001, t + duration + 0.3, 1.6);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(250, t);
    lp.frequency.exponentialRampToValueAtTime(5200, t + duration);
    bus.connect(lp).connect(this.master);
    lp.connect(this.reverbSend);
    // D major add9 voiced wide, detuned saws = "strings"
    [73.42, 146.83, 220, 293.66, 369.99, 440, 659.25].forEach((f) => {
      [-7, 6].forEach((d) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = d;
        const g = ctx.createGain();
        g.gain.value = 0.05;
        o.connect(g).connect(bus);
        o.start(t);
        o.stop(t + duration + 6);
      });
    });
    // timpani roll
    const roll = ctx.createBufferSource();
    roll.buffer = this._brown;
    roll.loop = true;
    const rf = ctx.createBiquadFilter();
    rf.type = 'lowpass';
    rf.frequency.value = 160;
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.0001, t);
    rg.gain.exponentialRampToValueAtTime(0.9, t + duration);
    rg.gain.exponentialRampToValueAtTime(0.0001, t + duration + 0.25);
    roll.connect(rf).connect(rg).connect(this.master);
    roll.start(t);
    roll.stop(t + duration + 0.4);
    // the arrival: cymbal shimmer + bells
    const hit = t + duration;
    this._noiseHit({ t: hit, dur: 3.5, freq: 7000, q: 0.5, gain: 0.12, type: 'highpass', dest: this.reverbSend });
    const boom = ctx.createOscillator();
    boom.frequency.setValueAtTime(70, hit);
    boom.frequency.exponentialRampToValueAtTime(36, hit + 1.5);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, hit);
    bg.gain.exponentialRampToValueAtTime(0.6, hit + 0.02);
    bg.gain.exponentialRampToValueAtTime(0.0001, hit + 2.5);
    boom.connect(bg).connect(this.master);
    boom.start(hit);
    boom.stop(hit + 2.6);
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => this._bell(hit + i * 0.03, f, 0.08));
  }

  /** coin cascade for the jackpot ticket */
  jackpot() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 46; i++) {
      const tt = t + Math.pow(i / 46, 1.4) * 2.2 + Math.random() * 0.03;
      this._tone({ t: tt, freq: 2400 + Math.random() * 2600, dur: 0.18, gain: 0.025 + Math.random() * 0.02 });
      this._noiseHit({ t: tt, dur: 0.03, freq: 6000, q: 3, gain: 0.05 });
    }
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._bell(t + 0.1 + i * 0.12, f, 0.07));
  }

  click() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._noiseHit({ t, dur: 0.03, freq: 3000, q: 2, gain: 0.08 });
  }

  /** projector motor + shutter flutter for the cinema */
  projector(on) {
    if (!this.ctx) return;
    const { ctx } = this;
    if (on && !this._proj) {
      const src = ctx.createBufferSource();
      src.buffer = this._noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 2200;
      f.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.value = 0;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 24;
      const lg = ctx.createGain();
      lg.gain.value = 0.006;
      lfo.connect(lg).connect(g.gain);
      g.gain.setTargetAtTime(0.012, ctx.currentTime, 0.5);
      src.connect(f).connect(g).connect(this.master);
      src.start();
      lfo.start();
      this._proj = { src, lfo, g };
    } else if (!on && this._proj) {
      const p = this._proj;
      this._proj = null;
      p.g.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      setTimeout(() => {
        try {
          p.src.stop();
          p.lfo.stop();
        } catch (e) {
          /* noop */
        }
      }, 1200);
    }
  }
}
