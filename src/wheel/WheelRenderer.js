/**
 * Canvas 2D roulette wheel.
 *
 * Layers (all pre-rendered, re-built only on resize / monochrome step):
 *   bowl  – static wooden bowl, ball track, deflectors, pointer, cast shadow
 *   rotor – rotating number ring, pockets, frets, cone and turret
 *   light – fixed studio lighting & specular sheen (doesn't rotate → reads as reflection)
 * Per frame: bowl → rotated rotor → winning-number glow → light → ball.
 *
 * `mono` (0..1) desaturates every colour except antique gold highlights,
 * which is how the "black & white film still" moment keeps the numbers golden.
 */
import { WHEEL_ORDER, POCKETS, SEG, pocketColor } from './rouletteData.js';

const TAU = Math.PI * 2;

const PALETTE = {
  red: '#7a1020',
  redDeep: '#3f0710',
  black: '#121010',
  blackDeep: '#030303',
  green: '#0f5a3e',
  greenDeep: '#05281b',
  wood: '#4a1c0e',
  woodDark: '#1f0904',
  woodLight: '#7a3a1c',
  brass: '#c9a24e',
  brassDark: '#6b4d1a',
  brassLight: '#f3dc9a',
  ivory: '#efe3c4',
};

const GOLD = { core: '#ffe9a8', mid: '#e0b65a', deep: '#a77a24', glow: 'rgba(255, 196, 92, 0.95)' };

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** colour helper that desaturates by `m` */
function tone(hex, m, alpha = 1) {
  const [r, g, b] = hexToRgb(hex);
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  const mix = (c) => Math.round(c + (l - c) * m);
  return `rgba(${mix(r)},${mix(g)},${mix(b)},${alpha})`;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export const NUM_FONT = '"Bodoni Moda", "Didot", "Times New Roman", serif';

export class WheelRenderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = { maxZoom: 2.2, showPointer: true, ...opts };
    this.mono = 0;
    this._monoBuilt = -1;
    this.layout = null;
    // make sure the numerals are drawn with the real typeface once it arrives
    if (document.fonts?.load) {
      Promise.all([document.fonts.load(`600 40px ${NUM_FONT}`), document.fonts.load(`800 40px ${NUM_FONT}`)])
        .then(() => (this._monoBuilt = -1))
        .catch(() => {});
    }
  }

  /** css size of the canvas element + the radius/center of the wheel within it */
  resize(cssW, cssH, { radius, cx, cy, focusTarget } = {}) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.dpr = dpr;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    const R = radius ?? Math.min(cssW, cssH) * 0.46;
    this.layout = {
      w: cssW,
      h: cssH,
      R,
      cx: cx ?? cssW / 2,
      cy: cy ?? cssH / 2,
      focusTarget: focusTarget ?? { x: cssW / 2, y: cssH / 2 },
    };
    // resolution multiplier for layers so camera zoom stays crisp
    const px = 2 * R * 1.08 * dpr;
    this.q = Math.max(1, Math.min(this.opts.maxZoom, 2600 / px));
    this._monoBuilt = -1;
  }

  setMono(m) {
    this.mono = Math.max(0, Math.min(1, m));
  }

  _ensureLayers() {
    const mq = Math.round(this.mono * 24) / 24; // quantised rebuilds during the fade
    if (mq === this._monoBuilt) return;
    this._monoBuilt = mq;
    const { R } = this.layout;
    const S = Math.ceil(2 * R * 1.12 * this.dpr * this.q);
    this.layerSize = S;
    this.bowl = this._buildBowl(S, mq);
    this.rotor = this._buildRotor(S, mq);
    this.light = this._buildLight(S);
  }

  // scale: canvas px per wheel radius unit
  _unit(S) {
    return S / 2 / 1.12;
  }

  _buildBowl(S, m) {
    const c = makeCanvas(S, S);
    const g = c.getContext('2d');
    const u = this._unit(S);
    g.translate(S / 2, S / 2);

    // soft cast shadow on the table
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.85)';
    g.shadowBlur = u * 0.12;
    g.shadowOffsetY = u * 0.05;
    g.beginPath();
    g.arc(0, 0, u * 1.0, 0, TAU);
    g.fillStyle = tone(PALETTE.woodDark, m);
    g.fill();
    g.restore();

    // outer wooden rim
    let gr = g.createRadialGradient(-u * 0.3, -u * 0.4, u * 0.2, 0, 0, u * 1.02);
    gr.addColorStop(0, tone(PALETTE.woodLight, m));
    gr.addColorStop(0.55, tone(PALETTE.wood, m));
    gr.addColorStop(1, tone(PALETTE.woodDark, m));
    g.beginPath();
    g.arc(0, 0, u * 1.0, 0, TAU);
    g.fillStyle = gr;
    g.fill();

    // wood grain rings
    g.save();
    g.globalAlpha = 0.18;
    for (let i = 0; i < 26; i++) {
      const r = u * (0.985 - i * 0.0042);
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.strokeStyle = i % 2 ? tone('#1a0703', m) : tone('#8c4a26', m);
      g.lineWidth = u * 0.0015;
      g.stroke();
    }
    g.restore();

    // brass lip
    const brassRing = (r, w) => {
      const bg = g.createLinearGradient(-u, -u, u, u);
      bg.addColorStop(0, tone(PALETTE.brassLight, m));
      bg.addColorStop(0.35, tone(PALETTE.brass, m));
      bg.addColorStop(0.65, tone(PALETTE.brassDark, m));
      bg.addColorStop(1, tone(PALETTE.brass, m));
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.strokeStyle = bg;
      g.lineWidth = w;
      g.stroke();
    };
    brassRing(u * 0.995, u * 0.012);
    brassRing(u * 0.955, u * 0.006);

    // ball track: polished, sloping inwards (dark → light → dark)
    gr = g.createRadialGradient(0, 0, u * 0.8, 0, 0, u * 0.952);
    gr.addColorStop(0, tone('#140604', m));
    gr.addColorStop(0.35, tone('#2a0f07', m));
    gr.addColorStop(0.75, tone('#5a2612', m));
    gr.addColorStop(0.93, tone('#2a0d05', m));
    gr.addColorStop(1, tone('#0d0402', m));
    g.beginPath();
    g.arc(0, 0, u * 0.952, 0, TAU);
    g.fillStyle = gr;
    g.fill();

    // lower stator ring (where deflectors sit)
    gr = g.createRadialGradient(0, 0, u * 0.78, 0, 0, u * 0.87);
    gr.addColorStop(0, tone('#080302', m));
    gr.addColorStop(1, tone('#24100a', m));
    g.beginPath();
    g.arc(0, 0, u * 0.87, 0, TAU);
    g.fillStyle = gr;
    g.fill();
    brassRing(u * 0.87, u * 0.004);

    // deflectors (8 polished brass diamonds, alternating orientation)
    for (let i = 0; i < 8; i++) {
      g.save();
      g.rotate((i / 8) * TAU + SEG * 0.5);
      g.translate(0, -u * 0.83);
      if (i % 2) g.rotate(Math.PI / 2);
      const dl = u * 0.034;
      const dw = u * 0.013;
      const dg = g.createLinearGradient(-dw, -dl, dw, dl);
      dg.addColorStop(0, tone(PALETTE.brassLight, m));
      dg.addColorStop(0.5, tone(PALETTE.brass, m));
      dg.addColorStop(1, tone(PALETTE.brassDark, m));
      g.shadowColor = 'rgba(0,0,0,0.7)';
      g.shadowBlur = u * 0.01;
      g.shadowOffsetY = u * 0.006;
      g.beginPath();
      g.moveTo(0, -dl);
      g.lineTo(dw, 0);
      g.lineTo(0, dl);
      g.lineTo(-dw, 0);
      g.closePath();
      g.fillStyle = dg;
      g.fill();
      g.restore();
    }

    // pointer: small engraved brass marker at 12 o'clock
    if (this.opts.showPointer) {
      g.save();
      g.translate(0, -u * 0.985);
      g.shadowColor = 'rgba(0,0,0,0.8)';
      g.shadowBlur = u * 0.015;
      g.shadowOffsetY = u * 0.008;
      const pg = g.createLinearGradient(-u * 0.04, 0, u * 0.04, 0);
      pg.addColorStop(0, tone(PALETTE.brassDark, m));
      pg.addColorStop(0.5, tone(PALETTE.brassLight, m));
      pg.addColorStop(1, tone(PALETTE.brassDark, m));
      g.beginPath();
      g.moveTo(-u * 0.042, -u * 0.012);
      g.lineTo(u * 0.042, -u * 0.012);
      g.lineTo(0, u * 0.075);
      g.closePath();
      g.fillStyle = pg;
      g.fill();
      g.restore();
    }
    return c;
  }

  _buildRotor(S, m) {
    const c = makeCanvas(S, S);
    const g = c.getContext('2d');
    const u = this._unit(S);
    g.translate(S / 2, S / 2);

    const R_OUT = u * 0.785;
    const R_NUM_IN = u * 0.665;
    const R_POCKET_IN = u * 0.55;

    // rotor shadow onto stator
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.9)';
    g.shadowBlur = u * 0.04;
    g.beginPath();
    g.arc(0, 0, R_OUT, 0, TAU);
    g.fillStyle = '#000';
    g.fill();
    g.restore();

    // number ring segments
    const colorOf = (n) => {
      const k = pocketColor(n);
      if (k === 'red') return [PALETTE.red, PALETTE.redDeep];
      if (k === 'green') return [PALETTE.green, PALETTE.greenDeep];
      return [PALETTE.black, PALETTE.blackDeep];
    };
    for (let i = 0; i < POCKETS; i++) {
      const n = WHEEL_ORDER[i];
      const a0 = -Math.PI / 2 + i * SEG - SEG / 2;
      const a1 = a0 + SEG;
      const [cA, cB] = colorOf(n);
      const sg = g.createRadialGradient(0, 0, R_POCKET_IN, 0, 0, R_OUT);
      sg.addColorStop(0, tone(cB, m));
      sg.addColorStop(0.55, tone(cB, m));
      sg.addColorStop(0.75, tone(cA, m));
      sg.addColorStop(1, tone(cB, m));
      g.beginPath();
      g.arc(0, 0, R_OUT, a0, a1);
      g.arc(0, 0, R_POCKET_IN, a1, a0, true);
      g.closePath();
      g.fillStyle = sg;
      g.fill();
    }

    // pockets: darker wells with inner shadow
    const pg = g.createRadialGradient(0, 0, R_POCKET_IN, 0, 0, R_NUM_IN);
    pg.addColorStop(0, 'rgba(0,0,0,0.25)');
    pg.addColorStop(0.5, 'rgba(0,0,0,0.55)');
    pg.addColorStop(1, 'rgba(0,0,0,0.8)');
    g.beginPath();
    g.arc(0, 0, R_NUM_IN, 0, TAU);
    g.arc(0, 0, R_POCKET_IN, 0, TAU, true);
    g.fillStyle = pg;
    g.fill();

    // frets (brass separators) across pockets and number ring
    for (let i = 0; i < POCKETS; i++) {
      const a = -Math.PI / 2 + i * SEG - SEG / 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      g.beginPath();
      g.moveTo(ca * R_POCKET_IN, sa * R_POCKET_IN);
      g.lineTo(ca * R_OUT, sa * R_OUT);
      g.strokeStyle = tone(PALETTE.brass, m, 0.95);
      g.lineWidth = u * 0.006;
      g.stroke();
      // fret tops catch light
      g.beginPath();
      g.moveTo(ca * R_POCKET_IN, sa * R_POCKET_IN);
      g.lineTo(ca * R_NUM_IN, sa * R_NUM_IN);
      g.strokeStyle = tone(PALETTE.brassLight, m, 0.55);
      g.lineWidth = u * 0.0022;
      g.stroke();
    }

    // brass rings
    const ring = (r, w, light = false) => {
      const bg = g.createLinearGradient(-u, -u, u, u);
      bg.addColorStop(0, tone(light ? PALETTE.brassLight : PALETTE.brass, m));
      bg.addColorStop(0.5, tone(PALETTE.brassDark, m));
      bg.addColorStop(1, tone(PALETTE.brass, m));
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.strokeStyle = bg;
      g.lineWidth = w;
      g.stroke();
    };
    ring(R_OUT, u * 0.012, true);
    ring(R_NUM_IN, u * 0.006);
    ring(R_POCKET_IN, u * 0.01, true);

    // numbers (ivory, upright when at 12 o'clock)
    const fs = u * 0.074;
    g.font = `600 ${fs}px ${NUM_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < POCKETS; i++) {
      const n = WHEEL_ORDER[i];
      g.save();
      g.rotate(i * SEG);
      g.translate(0, -u * 0.725);
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillText(String(n), u * 0.003, u * 0.004);
      g.fillStyle = tone(PALETTE.ivory, m);
      g.fillText(String(n), 0, 0);
      g.restore();
    }

    // cone: polished wood with lacquer
    let cg = g.createRadialGradient(-u * 0.15, -u * 0.2, u * 0.05, 0, 0, R_POCKET_IN);
    cg.addColorStop(0, tone('#8a4320', m));
    cg.addColorStop(0.5, tone('#4a1c0c', m));
    cg.addColorStop(1, tone('#1a0703', m));
    g.beginPath();
    g.arc(0, 0, R_POCKET_IN - u * 0.005, 0, TAU);
    g.fillStyle = cg;
    g.fill();

    // marquetry star on the cone
    g.save();
    for (let i = 0; i < 8; i++) {
      g.rotate(TAU / 8);
      g.beginPath();
      g.moveTo(0, -u * 0.12);
      g.lineTo(u * 0.035, -u * 0.3);
      g.lineTo(0, -u * 0.52);
      g.lineTo(-u * 0.035, -u * 0.3);
      g.closePath();
      g.fillStyle = tone(i % 2 ? '#2a0e05' : '#a0612e', m, 0.55);
      g.fill();
      g.strokeStyle = tone(PALETTE.brass, m, 0.6);
      g.lineWidth = u * 0.003;
      g.stroke();
    }
    g.restore();
    ring(u * 0.32, u * 0.004);

    // turret: brass centre spindle with four arms
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.8)';
    g.shadowBlur = u * 0.03;
    g.shadowOffsetY = u * 0.015;
    for (let i = 0; i < 4; i++) {
      g.save();
      g.rotate((i * TAU) / 4);
      const ag = g.createLinearGradient(-u * 0.02, 0, u * 0.02, 0);
      ag.addColorStop(0, tone(PALETTE.brassDark, m));
      ag.addColorStop(0.5, tone(PALETTE.brassLight, m));
      ag.addColorStop(1, tone(PALETTE.brassDark, m));
      g.fillStyle = ag;
      g.beginPath();
      g.moveTo(-u * 0.016, 0);
      g.lineTo(-u * 0.008, -u * 0.2);
      g.lineTo(u * 0.008, -u * 0.2);
      g.lineTo(u * 0.016, 0);
      g.closePath();
      g.fill();
      g.beginPath();
      g.arc(0, -u * 0.21, u * 0.022, 0, TAU);
      g.fill();
      g.restore();
    }
    cg = g.createRadialGradient(-u * 0.02, -u * 0.03, u * 0.005, 0, 0, u * 0.07);
    cg.addColorStop(0, tone(PALETTE.brassLight, m));
    cg.addColorStop(0.6, tone(PALETTE.brass, m));
    cg.addColorStop(1, tone(PALETTE.brassDark, m));
    g.beginPath();
    g.arc(0, 0, u * 0.07, 0, TAU);
    g.fillStyle = cg;
    g.fill();
    g.restore();
    return c;
  }

  _buildLight(S) {
    const c = makeCanvas(S, S);
    const g = c.getContext('2d');
    const u = this._unit(S);
    g.translate(S / 2, S / 2);
    // key light from top-left
    let lg = g.createRadialGradient(-u * 0.45, -u * 0.55, 0, -u * 0.3, -u * 0.35, u * 1.1);
    lg.addColorStop(0, 'rgba(255,236,200,0.22)');
    lg.addColorStop(0.45, 'rgba(255,220,170,0.06)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    g.beginPath();
    g.arc(0, 0, u, 0, TAU);
    g.fillStyle = lg;
    g.fill();
    // falloff towards the bottom-right
    lg = g.createRadialGradient(u * 0.5, u * 0.6, 0, u * 0.4, u * 0.5, u * 1.2);
    lg.addColorStop(0, 'rgba(0,0,0,0.35)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = lg;
    g.beginPath();
    g.arc(0, 0, u, 0, TAU);
    g.fill();
    // lacquer sheen on the rotor (fixed → reads as reflection while rotor spins)
    if (g.createConicGradient) {
      const cg = g.createConicGradient(-Math.PI / 2, 0, 0);
      cg.addColorStop(0.0, 'rgba(255,240,210,0.0)');
      cg.addColorStop(0.08, 'rgba(255,240,210,0.13)');
      cg.addColorStop(0.16, 'rgba(255,240,210,0.0)');
      cg.addColorStop(0.55, 'rgba(255,240,210,0.0)');
      cg.addColorStop(0.62, 'rgba(255,240,210,0.07)');
      cg.addColorStop(0.7, 'rgba(255,240,210,0.0)');
      cg.addColorStop(1, 'rgba(255,240,210,0.0)');
      g.beginPath();
      g.arc(0, 0, u * 0.785, 0, TAU);
      g.arc(0, 0, u * 0.32, 0, TAU, true);
      g.fillStyle = cg;
      g.fill();
    }
    // track highlight arc
    g.beginPath();
    g.arc(0, 0, u * 0.93, Math.PI * 1.05, Math.PI * 1.45);
    g.strokeStyle = 'rgba(255,230,190,0.07)';
    g.lineWidth = u * 0.014;
    g.lineCap = 'round';
    g.stroke();
    return c;
  }

  /** camera transform for a given zoom (0..1) toward the 12 o'clock pocket */
  camera(zoom) {
    const { R, cx, cy, focusTarget } = this.layout;
    const S = 1 + zoom * (this.opts.maxZoom - 1);
    const fw = { x: 0, y: -0.725 * R };
    const F = { x: cx + fw.x, y: cy + fw.y };
    const P = { x: F.x + (focusTarget.x - F.x) * zoom, y: F.y + (focusTarget.y - F.y) * zoom };
    return { S, P, fw };
  }

  /** where the lit number sits on screen (css px within the canvas) and its font size */
  focusInfo(zoom, litScale = 1) {
    const { S, P } = this.camera(zoom);
    return { x: P.x, y: P.y, fontSize: this.layout.R * 0.074 * S * litScale, scale: S };
  }

  /**
   * @param {object} st
   *  rotor (rad), ball (rad, absolute) | null, ballR (0..1), hop (0..1),
   *  lit (0..1) glow on winning pocket, litIndex, zoom (0..1), litScale, hideLitNumber
   */
  draw(st) {
    if (!this.layout) return;
    this._ensureLayers();
    const { ctx: g, dpr } = this;
    const { R } = this.layout;
    const { S, P, fw } = this.camera(st.zoom || 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // world: wheel centre at origin, units = css px
    g.setTransform(dpr * S, 0, 0, dpr * S, dpr * (P.x - S * fw.x), dpr * (P.y - S * fw.y));

    const L = this.layerSize;
    const k = (2 * R * 1.12) / L; // layer px → css px
    const half = R * 1.12;

    g.drawImage(this.bowl, -half, -half, L * k, L * k);

    g.save();
    g.rotate(st.rotor);
    g.drawImage(this.rotor, -half, -half, L * k, L * k);
    if (st.lit > 0 && st.litIndex != null) this._drawLit(g, R, st);
    g.restore();

    g.drawImage(this.light, -half, -half, L * k, L * k);

    if (st.ball != null) this._drawBall(g, R, st);
  }

  _drawLit(g, R, st) {
    const i = st.litIndex;
    const a = st.lit;
    const a0 = -Math.PI / 2 + i * SEG - SEG / 2;
    const a1 = a0 + SEG;
    // repaint the segment so the ivory numeral underneath doesn't ghost through the gold
    {
      const n = WHEEL_ORDER[i];
      const k = pocketColor(n);
      const [cA, cB] = k === 'red' ? [PALETTE.red, PALETTE.redDeep] : k === 'green' ? [PALETTE.green, PALETTE.greenDeep] : [PALETTE.black, PALETTE.blackDeep];
      const pg = g.createRadialGradient(0, 0, R * 0.55, 0, 0, R * 0.785);
      pg.addColorStop(0, tone(cB, this.mono));
      pg.addColorStop(0.75, tone(cA, this.mono));
      pg.addColorStop(1, tone(cB, this.mono));
      g.save();
      g.globalAlpha = Math.min(1, a * 1.5);
      g.beginPath();
      g.arc(0, 0, R * 0.779, a0 + 0.004, a1 - 0.004);
      g.arc(0, 0, R * 0.668, a1 - 0.004, a0 + 0.004, true);
      g.closePath();
      g.fillStyle = pg;
      g.fill();
      g.restore();
    }
    // warm glow inside the segment
    g.save();
    g.globalCompositeOperation = 'lighter';
    const sg = g.createRadialGradient(0, 0, R * 0.55, 0, 0, R * 0.79);
    sg.addColorStop(0, `rgba(255,190,80,${0.05 * a})`);
    sg.addColorStop(0.7, `rgba(255,200,110,${0.3 * a})`);
    sg.addColorStop(1, `rgba(255,210,130,${0.12 * a})`);
    g.beginPath();
    g.arc(0, 0, R * 0.785, a0, a1);
    g.arc(0, 0, R * 0.55, a1, a0, true);
    g.closePath();
    g.fillStyle = sg;
    g.fill();
    g.restore();

    // gilded frets either side
    g.save();
    g.lineWidth = R * 0.008;
    g.strokeStyle = `rgba(255,222,150,${0.9 * a})`;
    g.shadowColor = GOLD.glow;
    g.shadowBlur = R * 0.04 * a;
    for (const ang of [a0, a1]) {
      g.beginPath();
      g.moveTo(Math.cos(ang) * R * 0.55, Math.sin(ang) * R * 0.55);
      g.lineTo(Math.cos(ang) * R * 0.785, Math.sin(ang) * R * 0.785);
      g.stroke();
    }
    g.restore();

    const numAlpha = st.litNumberAlpha ?? 1;
    if (numAlpha <= 0) return;
    // the number itself, in antique gold, rising slightly off the wheel
    const n = WHEEL_ORDER[i];
    const scale = 1 + (st.litScale - 1 || 0) * a;
    const fs = R * 0.074 * scale;
    g.save();
    g.rotate(i * SEG);
    g.translate(0, -R * 0.725);
    g.font = `800 ${fs}px ${NUM_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const tg = g.createLinearGradient(0, -fs * 0.6, 0, fs * 0.6);
    tg.addColorStop(0, GOLD.core);
    tg.addColorStop(0.45, GOLD.mid);
    tg.addColorStop(1, GOLD.deep);
    g.shadowColor = GOLD.glow;
    g.shadowBlur = fs * 1.1 * a;
    g.globalAlpha = Math.min(1, a * 1.2) * numAlpha;
    g.fillStyle = tg;
    g.fillText(String(n), 0, 0);
    g.fillText(String(n), 0, 0); // second pass = richer bloom
    g.shadowBlur = 0;
    g.lineWidth = Math.max(0.5, fs * 0.02);
    g.strokeStyle = 'rgba(80,50,10,0.6)';
    g.strokeText(String(n), 0, 0);
    g.restore();
  }

  _drawBall(g, R, st) {
    const r = st.ballR * R;
    const x = Math.sin(st.ball) * r;
    const y = -Math.cos(st.ball) * r;
    const hop = st.hop || 0;
    const br = R * 0.03 * (1 + hop * 0.25);
    // contact shadow (moves away as the ball hops)
    g.save();
    g.fillStyle = `rgba(0,0,0,${0.55 - hop * 0.25})`;
    g.filter && (g.filter = 'none');
    g.beginPath();
    g.ellipse(x + br * (0.35 + hop * 1.2), y + br * (0.45 + hop * 1.5), br * (1 + hop * 0.4), br * (0.8 + hop * 0.3), 0, 0, TAU);
    g.fill();
    g.restore();
    const m = this.mono;
    const bg = g.createRadialGradient(x - br * 0.35, y - br * 0.4, br * 0.05, x, y, br);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.35, tone('#f4ecdc', m));
    bg.addColorStop(0.8, tone('#b6a88c', m));
    bg.addColorStop(1, tone('#5d5242', m));
    g.beginPath();
    g.arc(x, y - hop * br * 0.6, br, 0, TAU);
    g.fillStyle = bg;
    g.fill();
  }
}
