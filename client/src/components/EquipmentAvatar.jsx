export function EquipmentAvatar({ bowling, color, name, slot, style }) {
  const label = bowling ? `${name}'s bowling ball` : `${name}'s tennis racket`;
  if (bowling) {
    const gradientId = `bowling-ball-gradient-${slot}`;
    return (
      <svg viewBox="0 0 160 160" role="img" aria-label={label} style={{ width: 92, height: 'auto', flex: 'none', ...style }}>
        <defs>
          <radialGradient id={gradientId} cx="32%" cy="24%" r="78%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity=".72" />
            <stop offset="30%" stopColor={color} />
            <stop offset="100%" stopColor={color} />
          </radialGradient>
        </defs>
        <circle cx="80" cy="80" r="68" fill={`url(#${gradientId})`} />
        <circle cx="62" cy="59" r="8" fill="#171526" />
        <circle cx="89" cy="55" r="8" fill="#171526" />
        <circle cx="78" cy="84" r="9" fill="#171526" />
      </svg>
    );
  }

  const stringsId = `racket-strings-${slot}`;
  return (
    <svg viewBox="0 0 160 160" role="img" aria-label={label} style={{ width: 92, height: 'auto', flex: 'none', ...style }}>
      <defs>
        <clipPath id={stringsId}>
          <ellipse cx="70" cy="56" rx="26" ry="37" />
        </clipPath>
      </defs>
      <g fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="70" cy="56" rx="32" ry="44" strokeWidth="9" />
        <path d="M70 100v45" strokeWidth="13" />
      </g>
      <g clipPath={`url(#${stringsId})`} fill="none" stroke="#deded7" strokeWidth="2">
        <path d="M47 10v92M58 10v92M69 10v92M80 10v92M91 10v92" />
        <path d="M25 29h90M25 41h90M25 53h90M25 65h90M25 77h90" />
      </g>
    </svg>
  );
}
