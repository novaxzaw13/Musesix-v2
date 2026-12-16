import { useId } from 'react';

export function MuseSixMark({
  className = 'w-7 h-7',
  animated = false,
  bare = false,
}: {
  className?: string;
  animated?: boolean;
  bare?: boolean;
}) {
  if (bare) {
    return (
      <img
        src="/assets/brand/muse-mark.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`${className} shrink-0 object-contain select-none ${
          animated ? 'muse-mark-pulse' : ''
        }`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${className} relative shrink-0 inline-flex items-center justify-center rounded-xl overflow-hidden backdrop-blur-md border border-black/[0.08] dark:border-white/[0.18] bg-white/80 dark:bg-[#0F111B]/80 p-[15%] select-none`}
      style={{
        boxShadow:
          '0 6px 20px rgba(110, 113, 216, 0.2), inset 0 1px 1px rgba(255, 255, 255, 0.5)',
      }}
    >
      <span
        className="pointer-events-none absolute inset-0 rounded-xl"
        style={{
          background:
            'radial-gradient(circle at 28% 22%, rgba(255,255,255,0.45), rgba(110,113,216,0.12) 56%, transparent 82%)',
        }}
      />
      {animated && (
        <span className="pointer-events-none absolute inset-y-0 w-6 bg-gradient-to-r from-transparent via-white/35 to-transparent glass-shimmer" />
      )}
      <img
        src="/assets/brand/muse-mark.png"
        alt=""
        draggable={false}
        className={`relative z-10 w-full h-full object-contain ${
          animated ? 'muse-mark-pulse' : ''
        }`}
      />
    </span>
  );
}

export function MuseSixWordmark({
  size = 'md',
  showSlogan = false,
  tone = 'auto',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg' | 'hero';
  showSlogan?: boolean;
  tone?: 'auto' | 'light';
  className?: string;
}) {
  const heightClass =
    size === 'hero'
      ? 'h-12 sm:h-16 lg:h-[72px]'
      : size === 'lg'
        ? 'h-7 sm:h-8'
        : size === 'sm'
          ? 'h-[19px]'
          : 'h-[23px]';

  const sloganSizeClass =
    size === 'hero'
      ? 'text-[11px] sm:text-xs tracking-[0.34em]'
      : 'text-[10px] tracking-[0.22em]';

  const secondaryColor = tone === 'light' ? 'text-zinc-300/90' : 'text-[var(--text-secondary)]';
  const alignClass = size === 'hero' ? 'items-center text-center' : 'items-start';

  return (
    <div className={`inline-flex flex-col ${alignClass} ${className}`}>
      <img
        src="/assets/brand/muse-wordmark.png"
        alt="Muse Six"
        data-testid="muse-six-wordmark"
        draggable={false}
        className={`${heightClass} w-auto max-w-full object-contain select-none ${
          size === 'hero' || size === 'lg'
            ? 'drop-shadow-[0_6px_26px_rgba(110,113,216,0.36)]'
            : 'drop-shadow-[0_2px_10px_rgba(110,113,216,0.2)]'
        }`}
      />
      {showSlogan && (
        <span
          className={`mt-3 font-sans font-medium uppercase ${sloganSizeClass} ${secondaryColor} whitespace-nowrap`}
        >
          Music Make Me Move
        </span>
      )}
    </div>
  );
}

export function MuseSixEmblem({
  className = 'h-7 w-auto',
}: {
  className?: string;
}) {
  return (
    <img
      src="/assets/brand/muse-six-emblem.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`${className} object-contain select-none`}
    />
  );
}

export function EqBarsIcon({
  playing = true,
  className = 'w-4 h-4',
}: {
  playing?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const barGradId = `eq-glass-${uid}`;

  return (
    <svg viewBox="0 0 18 16" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={barGradId} x1="0" y1="0" x2="0" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#C7D2FE" />
          <stop offset="100%" stopColor="#6E71D8" />
        </linearGradient>
      </defs>
      <rect
        x="1.5"
        y="4.5"
        width="2.2"
        height="10.5"
        rx="1.1"
        fill={`url(#${barGradId})`}
        className={playing ? 'eq-bar eq-bar-1' : undefined}
        style={playing ? undefined : { transform: 'scaleY(0.35)', transformOrigin: 'bottom' }}
      />
      <rect
        x="5.8"
        y="1.5"
        width="2.2"
        height="13.5"
        rx="1.1"
        fill={`url(#${barGradId})`}
        className={playing ? 'eq-bar eq-bar-2' : undefined}
        style={playing ? undefined : { transform: 'scaleY(0.55)', transformOrigin: 'bottom' }}
      />
      <rect
        x="10.1"
        y="3"
        width="2.2"
        height="12"
        rx="1.1"
        fill={`url(#${barGradId})`}
        className={playing ? 'eq-bar eq-bar-3' : undefined}
        style={playing ? undefined : { transform: 'scaleY(0.42)', transformOrigin: 'bottom' }}
      />
      <rect
        x="14.3"
        y="5.5"
        width="2.1"
        height="9.5"
        rx="1.05"
        fill={`url(#${barGradId})`}
        className={playing ? 'eq-bar eq-bar-4' : undefined}
        style={playing ? undefined : { transform: 'scaleY(0.3)', transformOrigin: 'bottom' }}
      />
    </svg>
  );
}
