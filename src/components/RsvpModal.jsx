import { useEffect, useRef, useState } from 'react';
import { WEDDING, RSVP } from '../config.js';
import { composeRsvpMessage, rsvpTargetUrl } from '../utils/rsvp.js';

const RESPONSES = ['Count me in', 'Hoping to be there', "Can't make it"];

export default function RsvpModal({ onClose }) {
  const [names, setNames] = useState('');
  const [response, setResponse] = useState(RESPONSES[0]);
  const [guests, setGuests] = useState(1);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const firstField = useRef(null);

  useEffect(() => {
    firstField.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const channel = RSVP.mode === 'email' ? 'email' : 'WhatsApp';

  const submit = (e) => {
    e.preventDefault();
    if (!names.trim()) {
      setError('Please tell us who is placing this bet.');
      firstField.current?.focus();
      return;
    }
    const msg = composeRsvpMessage({ names: names.trim(), response, guests, note: note.trim() });
    window.open(rsvpTargetUrl(msg), RSVP.mode === 'email' ? '_self' : '_blank', 'noopener');
    setSent(true);
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="rsvp-title" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal__card">
        <button type="button" className="modal__close" onClick={onClose} aria-label="Close">×</button>
        {!sent ? (
          <form onSubmit={submit} noValidate>
            <span className="modal__eyebrow">Place your RSVP</span>
            <h2 id="rsvp-title" className="modal__title">{WEDDING.coupleNames}</h2>
            <p className="modal__sub">{WEDDING.dateLong}{RSVP.deadlineNote ? ` · ${RSVP.deadlineNote}` : ''}</p>

            <label className="field">
              <span>Your name(s)</span>
              <input ref={firstField} value={names} onChange={(e) => (setNames(e.target.value), setError(''))} placeholder="e.g. Asha & Dev Patel" autoComplete="name" />
            </label>
            {error && <p className="field__error" role="alert">{error}</p>}

            <fieldset className="field field--choices">
              <legend>Will you join us?</legend>
              {RESPONSES.map((r) => (
                <label key={r} className={`choice ${response === r ? 'is-on' : ''}`}>
                  <input type="radio" name="resp" value={r} checked={response === r} onChange={() => setResponse(r)} />
                  {r}
                </label>
              ))}
            </fieldset>

            {response !== "Can't make it" && (
              <div className="field field--stepper">
                <span>Guests</span>
                <div className="stepper">
                  <button type="button" onClick={() => setGuests((g) => Math.max(1, g - 1))} aria-label="Fewer guests">−</button>
                  <output aria-live="polite">{guests}</output>
                  <button type="button" onClick={() => setGuests((g) => Math.min(10, g + 1))} aria-label="More guests">+</button>
                </div>
              </div>
            )}

            <label className="field">
              <span>A note for the couple (optional)</span>
              <textarea rows="2" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Wouldn't miss it for the world…" />
            </label>

            <button type="submit" className="btn-gold btn-gold--block">Send via {channel}</button>
          </form>
        ) : (
          <div className="modal__done">
            <span className="modal__eyebrow">Bet placed</span>
            <h2 className="modal__title">Thank you</h2>
            <p className="modal__sub">Your reply is ready to send in {channel}. If it didn’t open, tap below.</p>
            <a
              className="btn-outline"
              href={rsvpTargetUrl(composeRsvpMessage({ names: names.trim(), response, guests, note: note.trim() }))}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open {channel} again
            </a>
            <button type="button" className="text-link" onClick={onClose}>Back to the ticket</button>
          </div>
        )}
      </div>
    </div>
  );
}
