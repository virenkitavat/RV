import { useLayoutEffect, useRef } from 'react';
import { WheelRenderer } from '../wheel/WheelRenderer.js';

/**
 * Hosts a WheelRenderer and keeps it sized to its box.
 * The parent owns the animation loop and calls rendererRef.current.draw(state).
 *
 * fit       – wheel radius as a fraction of the smaller box side
 * zoomFont  – how large (fraction of smaller side) the winning numeral becomes at full zoom
 */
export default function WheelCanvas({ rendererRef, fit = 0.45, zoomFont = 0.24, litScale = 1.55, showPointer = true, className = '' }) {
  const wrap = useRef(null);
  const canvas = useRef(null);

  useLayoutEffect(() => {
    const r = new WheelRenderer(canvas.current, { showPointer });
    rendererRef.current = r;
    const measure = () => {
      const el = wrap.current;
      if (!el) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      const m = Math.min(w, h);
      const R = m * fit;
      const maxZoom = Math.max(1.6, Math.min(4.8, (m * zoomFont) / (R * 0.074 * litScale)));
      r.opts.maxZoom = maxZoom;
      r.resize(w, h, { radius: R, focusTarget: { x: w / 2, y: h * 0.5 } });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap.current);
    return () => {
      ro.disconnect();
      rendererRef.current = null;
    };
  }, [rendererRef, fit, zoomFont, litScale, showPointer]);

  return (
    <div ref={wrap} className={`wheel-canvas ${className}`}>
      <canvas ref={canvas} />
    </div>
  );
}
