import { useEffect, useMemo, useRef, useState } from 'react';
import { getAudio } from '../audio/AudioEngine.js';
import { WEDDING, RSVP } from '../config.js';
import { downloadICS, googleCalendarUrl, outlookCalendarUrl } from '../utils/calendar.js';
import { rsvpUsesExternalForm } from '../utils/rsvp.js';
import RsvpModal from './RsvpModal.jsx';

const pad2 = (n) => String(n).padStart(2, '0');

export default function JackpotTicket({ onReplay, onWatchFilm }) {
  const audio = getAudio();
  const [calOpen, setCalOpen] = useState(false);
  const [rsvpOpen, setRsvpOpen] = useState(false);
  const ticketRef = useRef(null);
  const calRef = useRef(null);

  // close the calendar menu on outside tap or Escape
  useEffect(() => {
    if (!calOpen) return;
    const onDown = (e) => !calRef.current?.contains(e.target) && setCalOpen(false);
    const onKey = (e) => e.key === 'Escape' && setCalOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [calOpen]);
  const serial = useMemo(() => `No. ${pad2(WEDDING.day)}${pad2(WEDDING.month)}${WEDDING.year} · ${String(Math.floor(Math.random() * 900) + 100)}`, []);

  useEffect(() => {
    const id = setTimeout(() => audio.jackpot(), 500);
    return () => clearTimeout(id);
  }, [audio]);

  // collectible tilt + foil glint following the pointer / device
  useEffect(() => {
    const el = ticketRef.current;
    if (!el) return;
    const set = (x, y) => {
      el.style.setProperty('--rx', `${(-y * 7).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${(x * 9).toFixed(2)}deg`);
      el.style.setProperty('--gx', `${(50 + x * 50).toFixed(1)}%`);
    };
    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      set(((e.clientX - r.left) / r.width - 0.5) * 2, ((e.clientY - r.top) / r.height - 0.5) * 2);
    };
    const onLeave = () => set(0, 0);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  const bars = useMemo(() => {
    // deterministic "barcode" built from the date digits
    const seq = `${pad2(WEDDING.day)}${pad2(WEDDING.month)}${WEDDING.year}VR`.split('');
    const out = [];
    let x = 0;
    seq.forEach((ch, i) => {
      const code = ch.charCodeAt(0) + i * 7;
      for (let k = 0; k < 4; k++) {
        const w = ((code >> k) & 1) + 1;
        if (k % 2 === 0) out.push({ x, w });
        x += w + 1;
      }
    });
    return { out, width: x };
  }, []);

  const openRsvp = () => {
    audio.click();
    if (rsvpUsesExternalForm()) window.open(RSVP.url, '_blank', 'noopener');
    else setRsvpOpen(true);
  };

  return (
    <section className="ticket-scene" aria-label="Your jackpot ticket">
      <div className="ticket-scene__glow" aria-hidden="true" />
      <div className="printer-slot" aria-hidden="true"><span /></div>

      <div className="ticket-holder">
        <article className="ticket" ref={ticketRef}>
          <div className="ticket__paper">
            <div className="ticket__guilloche" aria-hidden="true" />
            <div className="ticket__foil-glint" aria-hidden="true" />

            <div className="ticket__stub">
              <span className="ticket__stub-text">Admit two · One lifetime</span>
              <span className="ticket__stub-serial">{serial}</span>
            </div>

            <div className="ticket__body">
              <div className="ticket__frame" aria-hidden="true">
                <i className="c c--tl" /><i className="c c--tr" /><i className="c c--bl" /><i className="c c--br" />
              </div>
              <div className="ticket__kicker">
                <span>✦</span> The Wedding Jackpot <span>✦</span>
              </div>
              <h1 className="ticket__headline">
                <span className="ticket__headline-sm">You hit the</span>
                <span className="ticket__headline-lg">Jackpot</span>
              </h1>

              <div className="ticket__reels" aria-label={`${WEDDING.day} ${WEDDING.month} ${WEDDING.yearShort}`}>
                {[pad2(WEDDING.day), pad2(WEDDING.month), pad2(WEDDING.yearShort)].map((d, i) => (
                  <span className="reel-window" key={i} style={{ '--d': `${0.9 + i * 0.35}s` }}>
                    <span className="reel-window__strip">
                      <span>{pad2((Number(d) + 7) % 37)}</span>
                      <span>{pad2((Number(d) + 19) % 37)}</span>
                      <span>{d}</span>
                    </span>
                  </span>
                ))}
              </div>

              <h2 className="ticket__names">
                {WEDDING.partnerOne} <em>&amp;</em> {WEDDING.partnerTwo}
              </h2>
              <p className="ticket__date">{WEDDING.dateLong}</p>
              {WEDDING.location && <p className="ticket__location">{WEDDING.location}</p>}
              <div className="deco-rule deco-rule--ink"><span /></div>
              <p className="ticket__tagline">{WEDDING.tagline}</p>

              <div className="ticket__footer">
                <svg className="ticket__barcode" viewBox={`0 0 ${bars.width} 20`} preserveAspectRatio="none" aria-hidden="true">
                  {bars.out.map((b, i) => (
                    <rect key={i} x={b.x} y="0" width={b.w} height="20" />
                  ))}
                </svg>
                <span className="ticket__fineprint">
                  Payout: one unforgettable celebration · {WEDDING.formalInvitationNote}
                </span>
              </div>
            </div>
          </div>
        </article>
      </div>

      <nav className="ticket-actions" aria-label="Respond">
        <button type="button" className="btn-gold" onClick={openRsvp}>
          RSVP
        </button>
        <div className="cal-wrap" ref={calRef}>
          <button
            type="button"
            className="btn-outline"
            aria-expanded={calOpen}
            aria-haspopup="menu"
            onClick={() => (audio.click(), setCalOpen((o) => !o))}
          >
            Add to calendar
          </button>
          {calOpen && (
            <div className="cal-menu" role="menu">
              <button type="button" role="menuitem" onClick={() => (downloadICS(), setCalOpen(false))}>
                Apple · iPhone · Outlook (.ics)
              </button>
              <a role="menuitem" href={googleCalendarUrl()} target="_blank" rel="noopener noreferrer" onClick={() => setCalOpen(false)}>
                Google Calendar
              </a>
              <a role="menuitem" href={outlookCalendarUrl()} target="_blank" rel="noopener noreferrer" onClick={() => setCalOpen(false)}>
                Outlook.com
              </a>
            </div>
          )}
        </div>
        <button type="button" className="btn-outline" onClick={() => (audio.click(), onReplay?.())}>
          Replay experience
        </button>
      </nav>
      <button type="button" className="text-link ticket-scene__film" onClick={() => (audio.click(), onWatchFilm?.())}>
        ▸ Watch the film again
      </button>

      {rsvpOpen && <RsvpModal onClose={() => setRsvpOpen(false)} />}
    </section>
  );
}
