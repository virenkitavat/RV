import { useId } from 'react';
/** Gold betting token, pure SVG so it stays crisp at every size. */
export default function Chip({ label = 'I', size = 80, className = '', style }) {
  const id = `chip${useId().replace(/:/g, "")}`;
  const spots = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <svg
      className={`chip ${className}`}
      viewBox="0 0 100 100"
      width={size}
      height={size}
      style={style}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${id}-body`} cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#fff1c2" />
          <stop offset="0.35" stopColor="#e2bd62" />
          <stop offset="0.7" stopColor="#a87b2a" />
          <stop offset="1" stopColor="#5c3d0e" />
        </radialGradient>
        <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbe7a6" />
          <stop offset="0.5" stopColor="#8a6320" />
          <stop offset="1" stopColor="#e9c875" />
        </linearGradient>
        <path id={`${id}-arc`} d="M50 50 m-30 0 a30 30 0 1 1 60 0 a30 30 0 1 1 -60 0" />
      </defs>
      <circle cx="50" cy="50" r="49" fill={`url(#${id}-rim)`} />
      <circle cx="50" cy="50" r="46.5" fill={`url(#${id}-body)`} />
      {spots.map((a) => (
        <rect
          key={a}
          x="45"
          y="3.5"
          width="10"
          height="11"
          rx="1.5"
          fill="#4a0d16"
          stroke="#f6dc94"
          strokeWidth="0.8"
          transform={`rotate(${a + 22.5} 50 50)`}
        />
      ))}
      <circle cx="50" cy="50" r="36" fill="none" stroke="#6b4a14" strokeWidth="1.2" />
      <circle cx="50" cy="50" r="34.5" fill="none" stroke="#fff0bf" strokeOpacity="0.55" strokeWidth="0.6" />
      <circle cx="50" cy="50" r="24" fill="#4a0d16" stroke="#f0d185" strokeWidth="1.4" />
      <circle cx="50" cy="50" r="21.5" fill="none" stroke="#f0d185" strokeOpacity="0.5" strokeWidth="0.5" />
      <text fontFamily="Poiret One, sans-serif" fontSize="6.4" letterSpacing="1.6" fill="#5a3b0c" fontWeight="700">
        <textPath href={`#${id}-arc`}>THE WEDDING JACKPOT ✦ V &amp; R ✦</textPath>
      </text>
      <text
        x="50"
        y="51"
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily="Bodoni Moda, serif"
        fontWeight="600"
        fontSize="19"
        fill="#f6dc94"
      >
        {label}
      </text>
      <ellipse cx="38" cy="28" rx="20" ry="9" fill="#fff" opacity="0.18" transform="rotate(-30 38 28)" />
    </svg>
  );
}
