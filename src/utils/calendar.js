import { CALENDAR, WEDDING } from '../config.js';

const compact = (iso) => iso.replace(/-/g, '');

export function googleCalendarUrl() {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: CALENDAR.title,
    dates: `${compact(CALENDAR.startDate)}/${compact(CALENDAR.endDateExclusive)}`,
    details: CALENDAR.description,
  });
  if (WEDDING.location) p.set('location', WEDDING.location);
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

export function outlookCalendarUrl() {
  const p = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: CALENDAR.title,
    body: CALENDAR.description,
    startdt: CALENDAR.startDate,
    enddt: CALENDAR.endDateExclusive,
    allday: 'true',
  });
  if (WEDDING.location) p.set('location', WEDDING.location);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${p.toString()}`;
}

const esc = (s) => String(s).replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');

export function buildICS() {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//The Wedding Jackpot//Save the Date//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:wedding-jackpot-${compact(CALENDAR.startDate)}@save-the-date`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compact(CALENDAR.startDate)}`,
    `DTEND;VALUE=DATE:${compact(CALENDAR.endDateExclusive)}`,
    `SUMMARY:${esc(CALENDAR.title)}`,
    `DESCRIPTION:${esc(CALENDAR.description)}`,
    WEDDING.location ? `LOCATION:${esc(WEDDING.location)}` : null,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'TRIGGER:-P30D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(CALENDAR.title)} in one month`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);
  return lines.join('\r\n');
}

export function downloadICS() {
  const blob = new Blob([buildICS()], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'viren-rajvi-save-the-date.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
