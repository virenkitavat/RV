# The Wedding Jackpot — Viren & Rajvi · 11.03.27

An interactive, cinematic save-the-date: place three gold chips on a vintage roulette
table, spin, and watch three wheels land on **11 · 3 · 27**, fade to a black-and-white
film still, then roll the save-the-date film and print a collectible jackpot ticket.

## Run it

```bash
npm install
npm run dev      # local preview (also reachable from your phone on the same Wi-Fi)
npm run build    # production build in dist/ — upload to any static host
```

## Where to change things

| What | File |
| --- | --- |
| Names, date, tagline, location | `src/config.js` → `WEDDING` |
| **Save-the-date video** | drop file in `public/video/`, set `VIDEO.src` in `src/config.js` |
| RSVP destination (WhatsApp number / email / Google Form) | `src/config.js` → `RSVP` |
| Calendar entry | `src/config.js` → `CALENDAR` |
| Pacing of the spin & reveal | `src/config.js` → `TIMING` |
| Colours & fonts | `src/styles/theme.css` |
| Wheel look (wood, brass, pockets) | `src/wheel/WheelRenderer.js` → `PALETTE` |
| Wheel physics / landing | `src/wheel/spinPlan.js` |
| Sound design (all synthesised, no files) | `src/audio/AudioEngine.js` |

The wheels always land on `WEDDING.day`, `WEDDING.month`, `WEDDING.yearShort`.

## Structure

```
src/
  config.js               ← edit me
  App.jsx                 scene flow: table → spin → cinema → ticket
  components/
    TableScene.jsx        opening table, drag/tap chips, SPIN, launch transition
    SpinStage.jsx         three wheels, sequential stops, monochrome, date reveal
    WheelCanvas.jsx       sizes a canvas wheel to its panel
    CinemaScreen.jsx      vintage projection, video / placeholder leader
    JackpotTicket.jsx     final collectible ticket + actions
    RsvpModal.jsx         RSVP form → WhatsApp / email
  wheel/                  roulette data, deterministic physics, renderer
  audio/AudioEngine.js    Web Audio sound design
  styles/                 theme tokens + per-scene CSS
```
