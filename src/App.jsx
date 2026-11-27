import { useCallback, useEffect, useState } from 'react';
import TableScene from './components/TableScene.jsx';
import SpinStage from './components/SpinStage.jsx';
import CinemaScreen from './components/CinemaScreen.jsx';
import JackpotTicket from './components/JackpotTicket.jsx';
import FilmGrain from './components/FilmGrain.jsx';
import SoundToggle from './components/SoundToggle.jsx';
import { getAudio } from './audio/AudioEngine.js';

/** table → spin → cinema → ticket */
export default function App() {
  const [scene, setScene] = useState('table');
  const [run, setRun] = useState(0); // remount key for "replay experience"
  const [fading, setFading] = useState(false);

  // audio may only start after the guest's first interaction
  useEffect(() => {
    const audio = getAudio();
    const first = () => {
      audio.unlock();
      audio.startAmbience();
    };
    window.addEventListener('pointerdown', first, { once: true });
    window.addEventListener('keydown', first, { once: true });
    return () => {
      window.removeEventListener('pointerdown', first);
      window.removeEventListener('keydown', first);
    };
  }, []);

  /** cross-fade through black between scenes */
  const go = useCallback((next, opts = {}) => {
    setFading(true);
    setTimeout(() => {
      if (opts.replay) setRun((r) => r + 1);
      setScene(next);
      requestAnimationFrame(() => setFading(false));
    }, opts.fast ? 350 : 900);
  }, []);

  return (
    <main className={`app scene-${scene}`}>
      {scene === 'table' && <TableScene key={`t${run}`} onSpin={() => setScene('spin')} />}
      {scene === 'spin' && <SpinStage key={`s${run}`} onComplete={() => go('cinema')} />}
      {scene === 'cinema' && <CinemaScreen key={`c${run}`} onEnded={() => go('ticket')} />}
      {scene === 'ticket' && (
        <JackpotTicket onReplay={() => go('table', { replay: true })} onWatchFilm={() => go('cinema', { fast: true })} />
      )}
      <div className={`scene-fade ${fading ? 'is-on' : ''}`} aria-hidden="true" />
      <FilmGrain />
      <SoundToggle />
    </main>
  );
}
