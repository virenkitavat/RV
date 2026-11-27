import { useEffect, useState } from 'react';
import { getAudio } from '../audio/AudioEngine.js';

export default function SoundToggle() {
  const audio = getAudio();
  const [muted, setMuted] = useState(audio.muted);
  useEffect(() => audio.onMute(setMuted), [audio]);
  return (
    <button
      type="button"
      className="sound-toggle"
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      onClick={(e) => {
        e.stopPropagation();
        audio.unlock();
        audio.setMuted(!muted);
      }}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" />
        {muted ? (
          <path d="M15.5 9.5l5 5m0-5l-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        ) : (
          <>
            <path d="M15 9.2a4 4 0 010 5.6" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
            <path d="M17.6 6.8a7.4 7.4 0 010 10.4" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          </>
        )}
      </svg>
      <span className="sound-toggle__label">{muted ? 'Sound off' : 'Sound on'}</span>
    </button>
  );
}
