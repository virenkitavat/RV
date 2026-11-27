import { useCallback, useEffect, useRef, useState } from 'react';
import { getAudio } from '../audio/AudioEngine.js';
import { VIDEO, WEDDING } from '../config.js';

const resolve = (p) => (p ? (/^(https?:)?\/\//.test(p) || p.startsWith('/') ? p : `${import.meta.env.BASE_URL}${p}`) : '');

/**
 * Vintage cinema: velvet curtains, projector beam, gilded proscenium.
 * Plays VIDEO.src if configured, otherwise a film-leader "coming soon" reel.
 */
export default function CinemaScreen({ onEnded }) {
  const audio = getAudio();
  const hasVideo = !!VIDEO.src;
  const [status, setStatus] = useState(hasVideo ? 'loading' : 'placeholder'); // loading | ready | playing | paused | blocked | ended | placeholder | error
  const [needsSoundTap, setNeedsSoundTap] = useState(false);
  const [aspect, setAspect] = useState(16 / 9);
  const [curtainsOpen, setCurtainsOpen] = useState(false);
  const [muted, setMuted] = useState(audio.muted);
  const videoRef = useRef(null);

  useEffect(() => audio.onMute(setMuted), [audio]);
  useEffect(() => {
    if (videoRef.current && !needsSoundTap) videoRef.current.muted = muted;
  }, [muted, needsSoundTap]);

  useEffect(() => {
    audio.projector(true);
    audio.ambience(0.15, 2);
    const id = setTimeout(() => setCurtainsOpen(true), 350);
    return () => {
      clearTimeout(id);
      audio.projector(false);
      audio.ambience(1, 2);
    };
  }, [audio]);

  const tryPlay = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = audio.muted;
    try {
      await v.play();
      setNeedsSoundTap(false);
    } catch (e) {
      // browser refused sound → start muted and offer "tap for sound"
      try {
        v.muted = true;
        await v.play();
        setNeedsSoundTap(!audio.muted);
      } catch (e2) {
        setStatus('blocked');
      }
    }
  }, [audio]);

  const onCanPlay = () => {
    if (status === 'loading') {
      setStatus('ready');
      setTimeout(tryPlay, 900); // let the curtains finish opening
    }
  };

  const replay = () => {
    audio.click();
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    setStatus('playing');
    tryPlay();
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    audio.click();
    if (v.paused) tryPlay();
    else v.pause();
  };

  const enableSound = () => {
    const v = videoRef.current;
    if (!v) return;
    audio.unlock();
    v.muted = false;
    if (audio.muted) audio.setMuted(false);
    setNeedsSoundTap(false);
    v.play().catch(() => {});
  };

  const showPlaceholder = status === 'placeholder' || status === 'error';

  return (
    <section className={`cinema ${curtainsOpen ? 'is-open' : ''}`} aria-label="Save the date film">
      <div className="cinema__beam" aria-hidden="true" />
      <div className="cinema__dust" aria-hidden="true" />

      <div className="cinema__proscenium">
        <div className="cinema__marquee">
          <span>Now showing</span>
          <strong>{WEDDING.coupleNames}</strong>
        </div>
        <div
          className="cinema__screen"
          style={{ '--ar': aspect }}
          onClick={!showPlaceholder && status !== 'loading' ? togglePlay : undefined}
        >
          {hasVideo && status !== 'error' && (
            <video
              ref={videoRef}
              className="cinema__video"
              playsInline
              preload="auto"
              poster={resolve(VIDEO.poster) || undefined}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight);
              }}
              onCanPlay={onCanPlay}
              onPlaying={() => {
                setStatus('playing');
                if (!videoRef.current.muted) audio.ambience(0, 1);
              }}
              onPause={() => setStatus((s) => (s === 'ended' ? s : 'paused'))}
              onWaiting={() => setStatus((s) => (s === 'playing' ? 'loading' : s))}
              onEnded={() => {
                setStatus('ended');
                setTimeout(() => onEnded?.(), 1400);
              }}
              onError={() => setStatus('error')}
            >
              {VIDEO.webmSrc && <source src={resolve(VIDEO.webmSrc)} type="video/webm" />}
              <source src={resolve(VIDEO.src)} type={VIDEO.src.endsWith('.webm') ? 'video/webm' : 'video/mp4'} />
            </video>
          )}

          {showPlaceholder && <FilmLeader onDone={onEnded} error={status === 'error'} />}

          {status === 'loading' && (
            <div className="cinema__loading" role="status">
              <div className="reel" aria-hidden="true">
                <i /><i /><i /><i /><i />
              </div>
              <span>Threading the reel…</span>
            </div>
          )}

          {(status === 'blocked' || status === 'paused') && (
            <button type="button" className="cinema__bigplay" onClick={(e) => (e.stopPropagation(), tryPlay())} aria-label="Play the film">
              <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><path d="M14 10l16 10-16 10z" fill="currentColor" /></svg>
            </button>
          )}

          {needsSoundTap && (
            <button type="button" className="cinema__soundtap" onClick={(e) => (e.stopPropagation(), enableSound())}>
              ♪ Tap for sound
            </button>
          )}
          <div className="cinema__flicker" aria-hidden="true" />
        </div>
      </div>

      <div className="cinema__controls">
        {!showPlaceholder && (
          <>
            <button type="button" className="ghost-btn" onClick={togglePlay} disabled={status === 'loading'}>
              {status === 'playing' ? 'Pause' : 'Play'}
            </button>
            <button type="button" className="ghost-btn" onClick={replay}>
              Replay
            </button>
          </>
        )}
        <button type="button" className="ghost-btn ghost-btn--gold" onClick={() => (audio.click(), onEnded?.())}>
          Continue ▸
        </button>
      </div>

      <div className="curtain curtain--left" aria-hidden="true" />
      <div className="curtain curtain--right" aria-hidden="true" />
      <div className="curtain-valance" aria-hidden="true" />
    </section>
  );
}

/** Academy-style countdown leader, then a "premiering soon" title card */
function FilmLeader({ onDone, error }) {
  const [n, setN] = useState(5);
  const [done, setDone] = useState(false);
  const audio = getAudio();
  useEffect(() => {
    if (done) {
      const id = setTimeout(() => onDone?.(), 6500);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => {
      audio.ballTick(0.6);
      if (n <= 1) setDone(true);
      else setN(n - 1);
    }, 1000);
    return () => clearTimeout(id);
  }, [n, done, onDone, audio]);

  if (!done) {
    return (
      <div className="leader" aria-hidden="true">
        <div className="leader__cross" />
        <div className="leader__ring leader__ring--1" />
        <div className="leader__ring leader__ring--2" />
        <div className="leader__sweep" key={n} />
        <div className="leader__num">{n}</div>
      </div>
    );
  }
  return (
    <div className="leader-card">
      <span className="leader-card__eyebrow">A feature presentation</span>
      <h3 className="leader-card__title">{WEDDING.coupleNames}</h3>
      <div className="deco-rule"><span /></div>
      <p className="leader-card__text">
        {error ? 'The reel is being re-spooled.' : 'Our film is still in the darkroom.'}
        <br />
        Premiering soon.
      </p>
    </div>
  );
}
