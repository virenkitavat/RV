/**
 * Deterministic "physics" for one roulette spin.
 *
 * Angles: 0 = 12 o'clock, positive = clockwise (canvas rotation direction).
 * The rotor turns clockwise under constant friction (quadratic ease-out),
 * the ball is launched anticlockwise on the track, loses speed, falls past the
 * deflectors, bounces across the frets and settles — always in `target`.
 *
 * Because the motion is defined as a closed-form function of time whose end
 * state is solved for in advance, the landing is guaranteed while every
 * intermediate frame still obeys believable momentum.
 */
import { SEG, pocketIndex } from './rouletteData.js';

const TAU = Math.PI * 2;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {object} o
 * @param {number} o.target      winning number
 * @param {number} o.settleTime  seconds until the ball comes to rest in the pocket
 * @param {number} o.rotorSpeed  initial rotor angular velocity (rad/s)
 * @param {number} o.ballSpeed   initial ball angular speed, anticlockwise (rad/s)
 * @param {number} o.seed
 */
export function createSpinPlan({ target, settleTime, rotorSpeed = 3, ballSpeed = 9, seed = 1 }) {
  const rnd = mulberry32(seed);
  const k = pocketIndex(target);
  const pocketAngle = k * SEG;

  // ── Rotor: constant deceleration, stops with winning pocket at 12 o'clock ──
  const Tb = settleTime;
  const Tw = Tb + 2.6 + rnd() * 0.4; // rotor glides on after the ball settles
  const W = (rotorSpeed * Tw) / 2; // total angle travelled
  const rotorFinal = -pocketAngle;
  const rotorStart = rotorFinal - W;

  const rotorAngle = (t) => {
    if (t <= 0) return rotorStart + rotorSpeed * t; // pre-roll (negative t)
    if (t < Tw) {
      const u = 1 - t / Tw;
      return rotorFinal - W * u * u;
    }
    // mechanical settle: a tiny damped rock as the bearing catches
    const s = t - Tw;
    return rotorFinal + 0.014 * Math.exp(-s * 5) * Math.sin(s * 15);
  };
  const rotorVel = (t) => (t < Tw ? rotorSpeed * Math.max(0, 1 - t / Tw) : 0);

  // ── Ball, expressed relative to the rotor ──
  const p = 2.3;
  const Phi = ((rotorSpeed + ballSpeed) * Tb) / p;
  const uDrop = 0.6 + rnd() * 0.05;
  const tDrop = uDrop * Tb;
  const dropDur = 0.42;

  // bounce arcs after the ball leaves the track
  const avail = Tb - tDrop - dropDur - 0.35;
  const scale = Math.max(0.6, Math.min(1.6, avail / 2.0));
  const arcs = [];
  let tc = tDrop + dropDur;
  let amp = 0.85 + rnd() * 0.15;
  let d = 0.5 * scale;
  for (let i = 0; i < 7 && tc + d < Tb - 0.25; i++) {
    arcs.push({ t0: tc, d, amp });
    tc += d;
    amp *= 0.5 + rnd() * 0.12;
    d *= 0.66 + rnd() * 0.08;
  }
  const bounceEnd = tc;

  // sideways scatter during bounces (fades to zero exactly at Tb)
  const jA = (0.18 + rnd() * 0.12) * (rnd() > 0.5 ? 1 : -1);
  const jF = 7 + rnd() * 4;

  const relAngle = (t) => {
    const u = Math.min(1, Math.max(0, t / Tb));
    let phi = pocketAngle + Phi * Math.pow(1 - u, p);
    if (t > tDrop && t < Tb) {
      const s = t - tDrop;
      const fade = (Tb - t) / (Tb - tDrop);
      phi += jA * Math.sin(s * jF) * Math.exp(-s * 1.6) * fade * fade;
    }
    return phi;
  };

  // radius (normalised to wheel radius) and hop height
  const R_TRACK = 0.915;
  const R_POCKET = 0.607;
  const R_DEFLECT = 0.8;
  const radius = (t) => {
    if (t < tDrop) {
      const u = Math.max(0, t / tDrop);
      return R_TRACK - 0.028 * u * u * u; // slips slowly down the track as it slows
    }
    if (t < tDrop + dropDur) {
      const s = (t - tDrop) / dropDur;
      return R_TRACK - 0.028 + (R_POCKET + 0.05 - (R_TRACK - 0.028)) * (s * s);
    }
    // spirals into the pocket ring while hopping over the frets
    const s0 = t - (tDrop + dropDur);
    const fall = Math.min(1, Math.max(0, (Tb - t) / (Tb - tDrop - dropDur)));
    const base = R_POCKET + 0.05 * Math.exp(-s0 * 2.4) * fall;
    return Math.min(R_DEFLECT - 0.01, base + hop(t) * 0.075);
  };
  const hop = (t) => {
    if (t < tDrop) return 0;
    if (t < tDrop + dropDur) return 0.6 * Math.sin(((t - tDrop) / dropDur) * Math.PI);
    const a = arcs.find((x) => t >= x.t0 && t < x.t0 + x.d);
    if (!a) return 0;
    const s = (t - a.t0) / a.d;
    return a.amp * 4 * s * (1 - s);
  };

  // timeline events for sound
  const events = [
    { t: tDrop + dropDur * 0.55, type: 'deflector', v: 1 },
    ...arcs.map((a) => ({ t: a.t0 + a.d, type: 'tick', v: a.amp })),
    { t: Tb, type: 'settle', v: 1 },
    { t: Tw, type: 'stop', v: 1 },
  ].sort((a, b) => a.t - b.t);

  const sample = (t) => {
    const rotor = rotorAngle(t);
    const ball = rotor + relAngle(t);
    // speed of the ball along the track (for rolling sound), rad/s absolute
    const dt = 1 / 120;
    const ballVel = (rotorAngle(t + dt) + relAngle(t + dt) - ball) / dt;
    return {
      rotor,
      rotorVel: rotorVel(t),
      ball,
      ballVel,
      ballR: radius(t),
      hop: hop(t),
      onTrack: t < tDrop,
      settled: t >= Tb,
      stopped: t >= Tw,
    };
  };

  return { sample, events, settleTime: Tb, stopTime: Tw, tDrop, target, pocketAngle };
}

export const normAngle = (a) => ((a % TAU) + TAU) % TAU;
