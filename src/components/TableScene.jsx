import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Chip from './Chip.jsx';
import WheelCanvas from './WheelCanvas.jsx';
import { getAudio } from '../audio/AudioEngine.js';
import { pocketColor } from '../wheel/rouletteData.js';
import { WEDDING } from '../config.js';
import { useIsPortrait } from '../utils/useViewport.js';

const CHIPS = [
  { id: 0, label: 'I' },
  { id: 1, label: 'II' },
  { id: 2, label: 'III' },
];

/** betting layout cells for either orientation */
function buildCells(portrait) {
  const cells = [];
  if (portrait) {
    // bespoke 6 × 6 layout: large, thumb-friendly cells on phones
    cells.push({ id: 'n0', n: 0, text: '0', row: '1', col: '1 / span 6', kind: 'num' });
    for (let n = 1; n <= 36; n++) {
      cells.push({ id: `n${n}`, n, text: String(n), row: String(1 + Math.ceil(n / 6)), col: String(((n - 1) % 6) + 1), kind: 'num' });
    }
    return cells;
  }
  cells.push({ id: 'n0', n: 0, text: '0', row: '1 / span 3', col: '1', kind: 'num' });
  for (let n = 1; n <= 36; n++) {
    cells.push({ id: `n${n}`, n, text: String(n), row: String(3 - ((n - 1) % 3)), col: String(1 + Math.ceil(n / 3)), kind: 'num' });
  }
  for (let r = 1; r <= 3; r++) cells.push({ id: `c${r}`, text: '2 to 1', row: String(r), col: '14', kind: 'side' });
  ['1st 12', '2nd 12', '3rd 12'].forEach((t, i) =>
    cells.push({ id: `d${i}`, text: t, row: '4', col: `${2 + i * 4} / span 4`, kind: 'out' }),
  );
  ['1 – 18', 'Even', '◆', '◆', 'Odd', '19 – 36'].forEach((t, i) =>
    cells.push({ id: `o${i}`, text: t, row: '5', col: `${2 + i * 2} / span 2`, kind: i === 2 ? 'red-dia' : i === 3 ? 'black-dia' : 'out' }),
  );
  return cells;
}

export default function TableScene({ onSpin }) {
  const audio = getAudio();
  const portrait = useIsPortrait();
  const cells = useMemo(() => buildCells(portrait), [portrait]);

  const [placed, setPlaced] = useState({ 0: null, 1: null, 2: null }); // chip id → cell id
  const [pending, setPending] = useState({}); // chip id → true while flying
  const [flyers, setFlyers] = useState([]);
  const [drag, setDrag] = useState(null); // { id }
  const [hoverCell, setHoverCell] = useState(null);
  const [launching, setLaunching] = useState(false);

  const sceneRef = useRef(null);
  const wrapRef = useRef(null);
  const tableRef = useRef(null);
  const gridRef = useRef(null);
  const wheelBoxRef = useRef(null);
  const trayRefs = useRef({});
  const dragEl = useRef(null);
  const dragInfo = useRef(null);
  const wheelRenderer = useRef(null);
  const wheelSpeed = useRef({ v: 0.22, target: 0.22 });

  const placedCount = Object.values(placed).filter(Boolean).length;
  const allPlaced = placedCount === 3 && Object.keys(pending).length === 0;

  // ── idle wheel on the table ──
  useEffect(() => {
    let raf;
    let angle = 1.3;
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = wheelSpeed.current;
      s.v += (s.target - s.v) * Math.min(1, dt * 1.6);
      angle += s.v * dt;
      wheelRenderer.current?.draw({
        rotor: angle,
        ball: s.target > 1 ? null : angle + 0.62,
        ballR: 0.607,
        hop: 0,
        lit: 0,
        zoom: 0,
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // fit the table into the space left between title and controls
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const fit = () => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      const aspect = portrait ? 0.78 : 2.15;
      const tiltComp = portrait ? 0.95 : 0.9; // the tilt foreshortens height
      let tw = Math.min(w, (h / tiltComp) * aspect, portrait ? 560 : 1500);
      tableRef.current.style.width = `${tw}px`;
      tableRef.current.style.height = `${tw / aspect}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [portrait]);

  // keep chip size in cells proportional to the actual cell size
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => {
      const c = grid.querySelector('[data-cell="n5"]');
      if (c) grid.style.setProperty('--cell-chip', `${Math.min(c.offsetWidth, c.offsetHeight) * 1.08}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(grid);
    return () => ro.disconnect();
  }, [portrait]);

  useEffect(() => {
    if (allPlaced) audio.armed();
  }, [allPlaced, audio]);

  // ── geometry helpers ──
  const cellTarget = useCallback((cellId) => {
    const el = gridRef.current?.querySelector(`[data-cell="${cellId}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const local = Math.min(el.offsetWidth, el.offsetHeight) * 1.08;
    const sx = r.width / el.offsetWidth;
    const sy = r.height / el.offsetHeight;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: local * sx, sy: sy / sx };
  }, []);

  const trayTarget = useCallback((id) => {
    const el = trayRefs.current[id];
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width, sy: 1 };
  }, []);

  const fly = useCallback((id, from, to, onDone, opts = {}) => {
    const key = `${id}-${Math.random().toString(36).slice(2)}`;
    setFlyers((f) => [...f, { key, id, label: CHIPS[id].label, from, to, ...opts, onDone }]);
  }, []);

  const removeFlyer = useCallback((key) => setFlyers((f) => f.filter((x) => x.key !== key)), []);

  const placeChip = useCallback(
    (id, cellId, from) => {
      const to = cellTarget(cellId);
      if (!to) return;
      setPending((p) => ({ ...p, [id]: true }));
      fly(id, from, to, () => {
        audio.chipPlace();
        navigator.vibrate?.(12);
        setPlaced((p) => ({ ...p, [id]: cellId }));
        setPending((p) => {
          const n = { ...p };
          delete n[id];
          return n;
        });
      });
    },
    [audio, cellTarget, fly],
  );

  const returnChip = useCallback(
    (id, from) => {
      const to = trayTarget(id);
      setPending((p) => ({ ...p, [id]: true }));
      setPlaced((p) => ({ ...p, [id]: null }));
      fly(id, from, to || from, () => {
        audio.chipPlace();
        setPending((p) => {
          const n = { ...p };
          delete n[id];
          return n;
        });
      });
    },
    [audio, fly, trayTarget],
  );

  const randomFreeCell = useCallback(() => {
    const used = new Set(Object.values(placed).filter(Boolean));
    const nums = cells.filter((c) => c.kind === 'num' && c.n > 0 && !used.has(c.id));
    return nums[Math.floor(Math.random() * nums.length)].id;
  }, [cells, placed]);

  // ── pointer interaction ──
  const cellAt = (x, y) => {
    const els = document.elementsFromPoint(x, y);
    const c = els.find((e) => e.dataset && e.dataset.cell);
    return c ? c.dataset.cell : null;
  };

  const onPointerDown = (e, id, origin) => {
    if (launching || pending[id]) return;
    e.preventDefault();
    audio.unlock();
    audio.startAmbience();
    const rect = e.currentTarget.getBoundingClientRect();
    const size = origin === 'tray' ? rect.width : Math.max(56, Math.min(90, window.innerWidth * 0.17));
    dragInfo.current = {
      id,
      origin,
      startX: e.clientX,
      startY: e.clientY,
      startT: performance.now(),
      moved: false,
      size,
      fromRect: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, size: rect.width, sy: rect.height / rect.width },
      prevCell: origin === 'tray' ? null : placed[id],
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    audio.chipPickup();
  };

  const onPointerMove = (e) => {
    const d = dragInfo.current;
    if (!d) return;
    const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    if (!d.moved && dist > 7) {
      d.moved = true;
      if (d.origin === 'cell') setPlaced((p) => ({ ...p, [d.id]: null }));
      setDrag({ id: d.id, size: d.size });
    }
    if (d.moved) {
      if (dragEl.current) {
        dragEl.current.style.transform = `translate3d(${e.clientX - d.size / 2}px, ${e.clientY - d.size / 2 - 10}px, 0)`;
      }
      const c = cellAt(e.clientX, e.clientY);
      setHoverCell((h) => (h === c ? h : c));
    }
  };

  const onPointerUp = (e) => {
    const d = dragInfo.current;
    if (!d) return;
    dragInfo.current = null;
    const point = { x: e.clientX, y: e.clientY - 10, size: d.size, sy: 1 };
    setDrag(null);
    setHoverCell(null);
    if (!d.moved) {
      // tap: tray chip → random bet; placed chip → back to the rack
      if (d.origin === 'tray') placeChip(d.id, randomFreeCell(), { ...d.fromRect, sy: 1 });
      else returnChip(d.id, d.fromRect);
      return;
    }
    const c = cellAt(e.clientX, e.clientY);
    if (c) placeChip(d.id, c, point);
    else returnChip(d.id, point);
  };

  useEffect(() => {
    if (!drag || !dragEl.current || !dragInfo.current) return;
    const d = dragInfo.current;
    dragEl.current.style.transform = `translate3d(${d.startX - d.size / 2}px, ${d.startY - d.size / 2 - 10}px, 0)`;
  }, [drag]);

  // keyboard: Enter/Space on a chip places it
  const onChipKey = (e, id) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    audio.unlock();
    audio.startAmbience();
    const r = e.currentTarget.getBoundingClientRect();
    placeChip(id, randomFreeCell(), { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width, sy: 1 });
  };

  // ── SPIN ──
  const handleSpin = () => {
    if (!allPlaced || launching) return;
    audio.unlock();
    audio.spinFlourish();
    setLaunching(true);
    const wr = wheelBoxRef.current.getBoundingClientRect();
    const center = { x: wr.left + wr.width / 2, y: wr.top + wr.height / 2, size: 14, sy: 0.8 };
    CHIPS.forEach((c, i) => {
      const from = cellTarget(placed[c.id]);
      setTimeout(() => fly(c.id, from, center, () => audio.chipPlace(), { duration: 760, fade: true }), i * 140);
    });
    setPlaced({ 0: null, 1: null, 2: null });
    setTimeout(() => (wheelSpeed.current.target = 14), 450);
    setTimeout(() => sceneRef.current?.classList.add('is-launch'), 700);
    setTimeout(() => onSpin?.(), 2500);
  };

  return (
    <section
      ref={sceneRef}
      className={`table-scene ${portrait ? 'is-portrait' : 'is-landscape'} ${launching ? 'is-launching' : ''}`}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div className="room" aria-hidden="true">
        <div className="room__wall" />
        <div className="room__lamp" />
        <div className="room__haze" />
      </div>

      <header className="wordmark">
        <span className="wordmark__rule" />
        <span className="wordmark__kicker">{WEDDING.coupleNames}</span>
        <h1 className="wordmark__title">The Wedding Jackpot</h1>
        <span className="wordmark__rule" />
      </header>

      <div className="table-wrap" ref={wrapRef}>
        <div className="table" ref={tableRef}>
          <div className="table__rail" />
          <div className="table__felt">
            <div className="table__wheel" ref={wheelBoxRef}>
              <WheelCanvas rendererRef={wheelRenderer} fit={0.47} showPointer={false} />
            </div>
            <div className="table__layout">
              <div className="betting-grid" ref={gridRef}>
                {cells.map((c) => {
                  const color = c.kind === 'num' ? pocketColor(c.n) : '';
                  const chipsHere = CHIPS.filter((ch) => placed[ch.id] === c.id);
                  return (
                    <div
                      key={c.id}
                      data-cell={c.id}
                      className={`cell cell--${c.kind} ${color ? `cell--${color}` : ''} ${hoverCell === c.id ? 'is-hover' : ''}`}
                      style={{ gridRow: c.row, gridColumn: c.col }}
                    >
                      <span className="cell__text">
                        {c.kind === 'red-dia' || c.kind === 'black-dia' ? <i className="dia" /> : c.text}
                      </span>
                      {chipsHere.map((ch, k) => (
                        <button
                          key={ch.id}
                          type="button"
                          className="cell-chip"
                          style={{ '--stack': k }}
                          aria-label={`Chip ${ch.label} on ${c.text}. Drag to move, tap to take back.`}
                          onPointerDown={(e) => onPointerDown(e, ch.id, 'cell')}
                        >
                          <Chip label={ch.label} size="100%" />
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="controls">
        <p className="instruction">
          <span className="instruction__main">“{WEDDING.intro}”</span>
          <span className="instruction__sub">
            {placedCount < 3 ? 'Drag each gold chip onto the table — or simply tap it' : 'Bets are placed. The house awaits.'}
          </span>
        </p>

        <div className="rack" role="group" aria-label="Your three gold chips">
          {CHIPS.map((c) => {
            const inTray = !placed[c.id] && !pending[c.id] && drag?.id !== c.id;
            return (
              <div className="rack__slot" key={c.id}>
                <button
                  type="button"
                  ref={(el) => (trayRefs.current[c.id] = el)}
                  className={`rack__chip ${inTray ? '' : 'is-gone'}`}
                  aria-label={`Gold chip ${c.label}. Drag onto the table or press to place.`}
                  tabIndex={inTray ? 0 : -1}
                  onPointerDown={(e) => inTray && onPointerDown(e, c.id, 'tray')}
                  onKeyDown={(e) => inTray && onChipKey(e, c.id)}
                >
                  <Chip label={c.label} size="100%" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="spin-row">
          <span className="bet-count" aria-live="polite">
            {[0, 1, 2].map((i) => (
              <i key={i} className={i < placedCount ? 'is-on' : ''} />
            ))}
            <span>{placedCount} / 3 bets</span>
          </span>
          <button
            type="button"
            className={`btn-spin ${allPlaced ? 'is-ready' : ''}`}
            disabled={!allPlaced || launching}
            onClick={handleSpin}
          >
            <span className="btn-spin__inner">Spin</span>
          </button>
        </div>
      </div>

      {/* chip being dragged */}
      {drag && (
        <div ref={dragEl} className="drag-chip" style={{ width: drag.size, height: drag.size }}>
          <Chip label={CHIPS[drag.id].label} size="100%" />
        </div>
      )}

      {/* chips in flight */}
      {flyers.map((f) => (
        <Flyer key={f.key} f={f} onFinish={() => removeFlyer(f.key)} />
      ))}

      <div className="launch-flash" aria-hidden="true" />
      <div className="intro-curtain" aria-hidden="true" />
    </section>
  );
}

function Flyer({ f, onFinish }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const { from, to } = f;
    const size = from.size;
    const s2 = to.size / size;
    const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - Math.max(40, Math.abs(from.x - to.x) * 0.18) };
    const tf = (p, s, sy, rot) =>
      `translate3d(${p.x - size / 2}px, ${p.y - size / 2}px, 0) scale(${s}, ${s * sy}) rotate(${rot}deg)`;
    const anim = el.animate(
      [
        { transform: tf(from, 1, from.sy ?? 1, 0), opacity: 1 },
        { transform: tf(mid, (1 + s2) / 2 + 0.12, 1, 140), opacity: 1, offset: 0.5 },
        { transform: tf(to, s2, to.sy ?? 1, 300), opacity: f.fade ? 0 : 1 },
      ],
      { duration: f.duration || 560, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'forwards' },
    );
    anim.onfinish = () => {
      f.onDone?.();
      onFinish();
    };
    return () => anim.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={ref} className="fly-chip" style={{ width: f.from.size, height: f.from.size }}>
      <Chip label={f.label} size="100%" />
    </div>
  );
}
