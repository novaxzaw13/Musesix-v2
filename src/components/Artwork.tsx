import { useState } from 'react';
import { safeUrl } from '../utils/audioMath';

interface ArtworkProps {
  src?: string;
  alt: string;
  title?: string;
  crop?: boolean;
  palette?: [string, string, string];
  motif?: 'rings' | 'prism' | 'bars' | 'arc' | 'grid' | 'wave';
  className?: string;
  rounded?: string;
}

const DEFAULT_PALETTES: Array<[string, string, string]> = [
  ['#091428', '#1D6FFF', '#93C5FD'],
  ['#0B1B34', '#2563EB', '#BFDBFE'],
  ['#071122', '#3B82F6', '#7DD3FC'],
  ['#0D1F3C', '#1558D6', '#DBEAFE'],
  ['#08101E', '#60A5FA', '#E2E8F0'],
];

const MOTIFS: Array<'rings' | 'prism' | 'bars' | 'arc' | 'grid' | 'wave'> = [
  'rings',
  'prism',
  'bars',
  'arc',
  'grid',
  'wave',
];

function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function Artwork({
  src,
  alt,
  title,
  crop = false,
  palette,
  motif,
  className = 'w-12 h-12',
  rounded = 'rounded-lg',
}: ArtworkProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const safeSrc = safeUrl(src, true);
  const validSrc = safeSrc && failedSrc !== safeSrc ? safeSrc : undefined;
  const seed = hashSeed(title || alt || 'zimba');
  const [bg, mid, hi] = palette || DEFAULT_PALETTES[seed % DEFAULT_PALETTES.length];
  const activeMotif = motif || MOTIFS[seed % MOTIFS.length];
  const isPrismSleeve = Boolean(validSrc && validSrc.includes('cover_midnight_cobalt'));
  const needsCrop = crop || isPrismSleeve;

  return (
    <div
      className={`relative overflow-hidden shrink-0 select-none ${rounded} ${className}`}
      style={{ backgroundColor: bg }}
    >
      {validSrc ? (
        <img
          src={validSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(safeSrc ?? null)}
          className={`w-full h-full object-cover ${needsCrop ? 'scale-[1.18]' : ''}`}
        />
      ) : (
        <svg
          viewBox="0 0 200 200"
          role="img"
          aria-label={alt}
          className="w-full h-full"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <linearGradient id={`g-${seed}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={bg} />
              <stop offset="68%" stopColor={mid} stopOpacity="0.45" />
              <stop offset="100%" stopColor={bg} />
            </linearGradient>
          </defs>
          <rect width="200" height="200" fill={bg} />
          <rect width="200" height="200" fill={`url(#g-${seed})`} />

          {activeMotif === 'rings' && (
            <g fill="none" stroke={hi} strokeOpacity="0.42">
              <circle cx="100" cy="100" r="24" strokeWidth="1.5" />
              <circle cx="100" cy="100" r="46" strokeWidth="1.2" />
              <circle cx="100" cy="100" r="68" strokeWidth="1" />
              <circle cx="100" cy="100" r="90" strokeWidth="0.8" />
              <circle cx="100" cy="100" r="7" fill={hi} fillOpacity="0.85" />
            </g>
          )}
          {activeMotif === 'prism' && (
            <g>
              <polygon points="100,28 168,154 32,154" fill={mid} fillOpacity="0.3" stroke={hi} strokeOpacity="0.65" strokeWidth="1.5" />
              <polygon points="100,58 144,142 56,142" fill="none" stroke={hi} strokeOpacity="0.38" strokeWidth="1" />
              <line x1="18" y1="112" x2="182" y2="88" stroke={hi} strokeOpacity="0.55" strokeWidth="1.2" />
            </g>
          )}
          {activeMotif === 'bars' && (
            <g fill={hi} fillOpacity="0.55">
              {[28, 46, 64, 82, 100, 118, 136, 154, 172].map((x, i) => {
                const h = 34 + ((seed + i * 29) % 92);
                return <rect key={x} x={x - 4} y={100 - h / 2} width="8" height={h} rx="4" opacity={0.35 + (i % 3) * 0.22} />;
              })}
            </g>
          )}
          {activeMotif === 'arc' && (
            <g fill="none" stroke={hi}>
              <path d="M 20 175 A 120 120 0 0 1 180 55" strokeWidth="2" strokeOpacity="0.65" />
              <path d="M 40 185 A 105 105 0 0 1 190 95" strokeWidth="1.3" strokeOpacity="0.4" />
              <circle cx="144" cy="64" r="14" fill={mid} fillOpacity="0.7" strokeOpacity="0.8" />
            </g>
          )}
          {activeMotif === 'grid' && (
            <g stroke={hi} strokeOpacity="0.22" strokeWidth="1">
              {[40, 80, 120, 160].map((v) => (
                <g key={v}>
                  <line x1={v} y1="0" x2={v} y2="200" />
                  <line x1="0" y1={v} x2="200" y2={v} />
                </g>
              ))}
              <rect x="64" y="64" width="72" height="72" fill={mid} fillOpacity="0.48" stroke={hi} strokeOpacity="0.7" />
            </g>
          )}
          {activeMotif === 'wave' && (
            <g fill="none" stroke={hi}>
              <path d="M0 100 Q 50 48, 100 100 T 200 100" strokeWidth="2" strokeOpacity="0.7" />
              <path d="M0 122 Q 50 72, 100 122 T 200 122" strokeWidth="1.2" strokeOpacity="0.4" />
              <path d="M0 78 Q 50 28, 100 78 T 200 78" strokeWidth="1.2" strokeOpacity="0.32" />
            </g>
          )}
        </svg>
      )}
    </div>
  );
}
