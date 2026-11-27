import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import WheelCanvas from './WheelCanvas.jsx';
import { createSpinPlan } from '../wheel/spinPlan.js';
import { SEG, pocketIndex } from '../wheel/rouletteData.js';
import { getAudio } from '../audio/AudioEngine.js';
import { TIMING, WEDDING } from '../config.js';
import { useIsPortrait } from '../utils/useViewport.js';

const TARGETS = [WEDDING.day, WEDDING.month, WEDDING.yearShort];
const LABELS = [
  ['I', 'The Day'],
  ['II', 'The Month'],
  ['III', 'The Year'],
];
const LIT_SCALE = 1.9;
const ZOOM_DUR = 1.7;
const INTRO_DELAY = 0.55; // wheels are already turning as the panels open

const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const pad2 = (n) => String(n).padStart(2, '0');

export default function SpinStage({ onComplete }) {
  const audio = getAudio();
  const portrait = useIsPortrait();
  const stageRef = useRef(null);
  const renderers = [useRef(null), useRef(null), useRef(null)];
  const dateLineRef = useRef(null);
  const [landed, setLanded] = useState([false, false, false]);
  const [phase, setPhase] = useState('spinning'); // spinning → mono → align → fly → titled
  const [floats, setFloats] = useState(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // one shared clock for all three wheels
  useEffect(() => {
    const plans = TARGETS.map((target, i) =>
      createSpinPlan({
        target,
        settleTime: TIMING.wheelDurations[i],
        rotorSpeed: [2.7, 3.1, 2.9][i],
        ballSpeed: [9.2, 8.4, 10][i],
        seed: 1103 + i * 7919,
      }),
    );
    const pans = portrait ? [-0.15, 0, 0.15] : [-0.65, 0, 0.65];
    const voices = plans.map((_, i) => audio.createWheelVoice(pans[i]));
    const cursor = plans.map(() => 0);
    const litStart = [null, null, null];
    const zoomStart = [null, null, null];
    const lastFret = [null, null, null];
    let monoStart = null;
    let alignFired = false;
    let numAlpha = 1;
    let numFadeStart = null;
    const t0 = performance.now() / 1000 + INTRO_DELAY;
    let raf;
    let frame = 0;

    const tick = () => {
      const now = performance.now() / 1000;
      const t = now - t0;
      frame++;
      for (let i = 0; i < 3; i++) {
        const plan = plans[i];
        const st = plan.sample(t);
        // timeline events → sound + state
        while (cursor[i] < plan.events.length && plan.events[cursor[i]].t <= t) {
          const ev = plan.events[cursor[i]++];
          if (ev.type === 'tick') audio.ballTick(ev.v, pans[i]);
          else if (ev.type === 'deflector') audio.deflector(pans[i]);
          else if (ev.type === 'settle') {
            litStart[i] = t;
            audio.numberLands(i, pans[i]);
            setLanded((l) => l.map((v, k) => (k === i ? true : v)));
          } else if (ev.type === 'stop') {
            zoomStart[i] = t;
            voices[i]?.stop(1.2);
          }
        }
        // soft fret clicks while the ball skitters across the pockets
        if (t > plan.tDrop && !st.settled && st.ballR < 0.7 && st.hop < 0.1) {
          const rel = st.ball - st.rotor;
          const f = Math.floor((rel + SEG / 2) / SEG);
          if (lastFret[i] !== null && f !== lastFret[i]) audio.ballTick(0.25, pans[i]);
          lastFret[i] = f;
        }
        if (voices[i] && frame % 2 === 0 && t >= 0) voices[i].update(st);

        const lit = litStart[i] == null ? 0 : clamp01((t - litStart[i]) / 0.9);
        const zoom = zoomStart[i] == null ? 0 : easeInOut(clamp01((t - zoomStart[i]) / ZOOM_DUR));
        const r = renderers[i].current;
        if (r) {
          r.draw({
            rotor: st.rotor,
            ball: t >= 0 ? st.ball : null,
            ballR: st.ballR,
            hop: st.hop,
            lit,
            litIndex: pocketIndex(TARGETS[i]),
            litScale: LIT_SCALE,
            litNumberAlpha: numAlpha,
            zoom,
          });
        }
      }

      // after the final wheel has come to rest and zoomed → drain the colour
      const lastZoomDone = zoomStart[2] != null && t - zoomStart[2] > ZOOM_DUR;
      if (lastZoomDone && monoStart == null) {
        monoStart = t + TIMING.monoDelay;
      }
      if (monoStart != null && t >= monoStart) {
        if (phaseRef.current === 'spinning') {
          setPhase('mono');
          audio.ambience(0.25, 2);
          audio.crescendo(TIMING.monoDuration + 1.6);
        }
        const m = easeInOut(clamp01((t - monoStart) / TIMING.monoDuration));
        renderers.forEach((rr) => rr.current?.setMono(m));
        stageRef.current?.style.setProperty('--mono', m.toFixed(3));
        if (m >= 1 && !alignFired) {
          alignFired = true;
          numFadeStart = t;
          setFloats(measureFloats());
          setPhase('align');
        }
      }
      if (numFadeStart != null) numAlpha = 1 - clamp01((t - numFadeStart) / 0.35);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      voices.forEach((v) => v?.stop(0.3));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** screen positions of the three golden numerals, relative to the stage */
  function measureFloats() {
    const sr = stageRef.current.getBoundingClientRect();
    return renderers.map((ref, i) => {
      const r = ref.current;
      const cr = r.canvas.getBoundingClientRect();
      const f = r.focusInfo(1, LIT_SCALE);
      return { x: cr.left - sr.left + f.x, y: cr.top - sr.top + f.y, fontSize: f.fontSize, text: String(TARGETS[i]) };
    });
  }

  // align → fly: measure the target date line and glide the numerals into it
  const [flyTargets, setFlyTargets] = useState(null);
  useLayoutEffect(() => {
    if (phase !== 'align' || !floats) return;
    const sr = stageRef.current.getBoundingClientRect();
    const spans = dateLineRef.current.querySelectorAll('[data-k]');
    const targets = Array.from(spans).map((el) => {
      const r = el.getBoundingClientRect();
      const fs = parseFloat(getComputedStyle(el).fontSize);
      return { x: r.left - sr.left + r.width / 2, y: r.top - sr.top + r.height / 2, fontSize: fs };
    });
    const id = setTimeout(() => {
      setFlyTargets(targets);
      setPhase('fly');
    }, 650);
    return () => clearTimeout(id);
  }, [phase, floats]);

  useEffect(() => {
    if (phase === 'fly') {
      const id = setTimeout(() => setPhase('titled'), 1700);
      return () => clearTimeout(id);
    }
    if (phase === 'titled') {
      const id = setTimeout(() => onComplete?.(), TIMING.revealHold * 1000);
      return () => clearTimeout(id);
    }
  }, [phase, onComplete]);

  const activeIdx = landed.indexOf(false);
  const revealOn = phase === 'fly' || phase === 'titled';

  return (
    <section
      ref={stageRef}
      className={`spin-stage ${portrait ? 'is-portrait' : 'is-landscape'} phase-${phase}`}
      aria-label="Three roulette wheels spinning"
    >
      <div className="spin-stage__panels">
        {TARGETS.map((n, i) => (
          <div
            key={i}
            className={[
              'wheel-panel',
              `wheel-panel--${i}`,
              landed[i] ? 'is-landed' : '',
              activeIdx === i && i === 2 && landed[1] ? 'is-final' : '',
              activeIdx !== -1 && landed[i] ? 'is-rested' : '',
            ].join(' ')}
            style={{ '--i': i }}
          >
            <div className="wheel-panel__bg" />
            <div className="wheel-panel__frame" />
            <header className="wheel-panel__label">
              <span className="wheel-panel__numeral">{LABELS[i][0]}</span>
              <span className="wheel-panel__name">{LABELS[i][1]}</span>
            </header>
            <WheelCanvas rendererRef={renderers[i]} fit={portrait ? 0.46 : 0.42} zoomFont={portrait ? 0.34 : 0.2} litScale={LIT_SCALE} />
            <div className="wheel-panel__flash" />
            <span className="sr-only" aria-live="polite">{landed[i] ? `Wheel ${i + 1} landed on ${n}` : ''}</span>
          </div>
        ))}
      </div>

      <div className="letterbox letterbox--top" />
      <div className="letterbox letterbox--bottom" />

      {/* golden numerals lifted off the wheels */}
      {floats && (
        <div className="float-layer" aria-hidden="true">
          {floats.map((f, i) => {
            const t = flyTargets?.[i];
            const transform = t
              ? `translate(-50%, -50%) translate(${t.x - f.x}px, ${t.y - f.y}px) scale(${t.fontSize / f.fontSize})`
              : 'translate(-50%, -50%)';
            return (
              <span
                key={i}
                className={`float-num ${phase === 'titled' ? 'is-done' : ''}`}
                style={{ left: f.x, top: f.y, fontSize: f.fontSize, transform, transitionDelay: `${i * 0.12}s` }}
              >
                {f.text}
              </span>
            );
          })}
        </div>
      )}

      <div className={`reveal ${revealOn ? 'is-on' : ''} ${phase === 'titled' ? 'is-titled' : ''}`}>
        <div className="reveal__inner">
          <div className="reveal__eyebrow">Save the date</div>
          <h1 className="date-line" ref={dateLineRef} aria-label={WEDDING.dateLong}>
            <span className="date-line__num" data-k="0">{pad2(TARGETS[0])}</span>
            <span className="date-line__dot">·</span>
            <span className="date-line__pad">0</span>
            <span className="date-line__num" data-k="1">{TARGETS[1]}</span>
            <span className="date-line__dot">·</span>
            <span className="date-line__num" data-k="2">{pad2(TARGETS[2])}</span>
          </h1>
          <div className="deco-rule"><span /></div>
          <h2 className="reveal__names">
            {WEDDING.partnerOne} <em>&amp;</em> {WEDDING.partnerTwo}
          </h2>
          <p className="reveal__tagline">“{WEDDING.tagline}”</p>
          <button type="button" className="text-link reveal__skip" onClick={() => onComplete?.()}>
            Enter the cinema ▸
          </button>
        </div>
      </div>
    </section>
  );
}
