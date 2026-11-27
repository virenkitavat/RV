import { RSVP, WEDDING } from '../config.js';

export function rsvpUsesExternalForm() {
  return RSVP.mode === 'url' && !!RSVP.url;
}

export function composeRsvpMessage({ names, response, guests, note }) {
  const lines = [
    `RSVP · ${WEDDING.coupleNames} · ${WEDDING.dateLong}`,
    '',
    `Name: ${names}`,
    `Response: ${response}`,
  ];
  if (response !== "Can't make it") lines.push(`Guests: ${guests}`);
  if (note) lines.push('', note);
  return lines.join('\n');
}

/** returns the URL that sends the RSVP via the configured channel */
export function rsvpTargetUrl(message) {
  if (RSVP.mode === 'url' && RSVP.url) return RSVP.url;
  if (RSVP.mode === 'email') {
    const subject = encodeURIComponent(`RSVP — ${WEDDING.coupleNames}, ${WEDDING.dateLong}`);
    return `mailto:${RSVP.email || ''}?subject=${subject}&body=${encodeURIComponent(message)}`;
  }
  const phone = (RSVP.phone || '').replace(/\D/g, '');
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
