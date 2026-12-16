import { useId } from 'react';
import type { SeasonParticleKind } from '../utils/seasons';

export function NoveltyRadarDoodle({ className = 'w-14 h-14' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const ringGrad = `nr-ring-${uid}`;
  const sweepGrad = `nr-sweep-${uid}`;
  const coreGrad = `nr-core-${uid}`;

  return (
    <div className={`relative flex items-center justify-center overflow-hidden rounded-xl ${className}`}>
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id={ringGrad} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.95" />
            <stop offset="50%" stopColor="currentColor" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#A5B4FC" stopOpacity="0.6" />
          </linearGradient>
          <radialGradient id={sweepGrad} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.45" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={coreGrad} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="55%" stopColor="currentColor" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.35" />
          </radialGradient>
        </defs>

        {/* Frosted glass concentric rings */}
        <circle cx="32" cy="32" r="24" fill="currentColor" fillOpacity="0.06" stroke={`url(#${ringGrad})`} strokeOpacity="0.45" strokeWidth="1.2" />
        <circle cx="32" cy="32" r="15.5" fill="none" stroke={`url(#${ringGrad})`} strokeOpacity="0.62" strokeWidth="1.2" strokeDasharray="16 8" className="spin-orbit-slow" style={{ transformOrigin: '32px 32px' }} />

        {/* Luminous sweeping glass arc */}
        <g className="spin-orbit-reverse" style={{ transformOrigin: '32px 32px' }}>
          <path d="M32 32 L51 17 A24 24 0 0 1 56 32 Z" fill={`url(#${sweepGrad})`} />
          <line x1="32" y1="32" x2="51" y2="17" stroke="#FFFFFF" strokeOpacity="0.8" strokeWidth="1.5" strokeLinecap="round" />
        </g>

        {/* Liquid glass center lens */}
        <circle cx="32" cy="32" r="7" fill={`url(#${coreGrad})`} stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1" className="glass-wave-glow" />
      </svg>
    </div>
  );
}

export function MoodResonanceDoodle({
  accentColor = '#60A5FA',
  className = 'w-14 h-14',
}: {
  accentColor?: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const orbGrad = `mr-orb-${uid}`;
  const glassArc = `mr-arc-${uid}`;

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <defs>
          <radialGradient id={orbGrad} cx="32%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <stop offset="42%" stopColor={accentColor} stopOpacity="0.72" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.45" />
          </radialGradient>
          <linearGradient id={glassArc} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
            <stop offset="50%" stopColor={accentColor} stopOpacity="0.75" />
            <stop offset="100%" stopColor="#E2E8F0" stopOpacity="0.35" />
          </linearGradient>
        </defs>

        {/* Outer counter-rotating glass resonance halo */}
        <circle
          cx="32"
          cy="32"
          r="24"
          fill="none"
          stroke={`url(#${glassArc})`}
          strokeWidth="1.35"
          strokeDasharray="28 12"
          className="spin-orbit-slow"
          style={{ transformOrigin: '32px 32px' }}
        />
        <ellipse
          cx="32"
          cy="32"
          rx="21"
          ry="11"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.38"
          strokeWidth="1"
          transform="rotate(-28 32 32)"
        />

        {/* Floating frosted glass sphere */}
        <g className="glass-orb-float">
          <circle
            cx="32"
            cy="32"
            r="14.5"
            fill={`url(#${orbGrad})`}
            stroke="#FFFFFF"
            strokeOpacity="0.55"
            strokeWidth="1.25"
          />
          <path
            d="M23 26C25.5 22 30 20.5 35 21.5"
            stroke="#FFFFFF"
            strokeOpacity="0.78"
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      </svg>
    </div>
  );
}

export function BentoTrackWave({ color = '#60A5FA', playing = true }: { color?: string; playing?: boolean }) {
  return (
    <span className="inline-flex items-end gap-[2.5px] h-3 w-3.5 shrink-0 opacity-85" aria-hidden="true">
      <span
        className={`w-[2px] rounded-full ${playing ? 'eq-bar eq-bar-1' : 'opacity-50'}`}
        style={{
          height: playing ? '78%' : '45%',
          background: `linear-gradient(180deg, rgba(255,255,255,0.88) 0%, ${color} 100%)`,
        }}
      />
      <span
        className={`w-[2px] rounded-full ${playing ? 'eq-bar eq-bar-2' : 'opacity-65'}`}
        style={{
          height: playing ? '100%' : '75%',
          background: `linear-gradient(180deg, rgba(255,255,255,0.92) 0%, ${color} 100%)`,
        }}
      />
      <span
        className={`w-[2px] rounded-full ${playing ? 'eq-bar eq-bar-3' : 'opacity-50'}`}
        style={{
          height: playing ? '68%' : '52%',
          background: `linear-gradient(180deg, rgba(255,255,255,0.88) 0%, ${color} 100%)`,
        }}
      />
    </span>
  );
}

const PARTICLE_SLOTS = [
  { left: '8%', top: '16%', delay: '0s', scale: 0.9 },
  { left: '24%', top: '72%', delay: '0.8s', scale: 0.72 },
  { left: '46%', top: '20%', delay: '1.6s', scale: 0.85 },
  { left: '68%', top: '65%', delay: '0.4s', scale: 0.78 },
  { left: '84%', top: '24%', delay: '1.2s', scale: 1 },
  { left: '92%', top: '74%', delay: '2.1s', scale: 0.82 },
];

export function SeasonalMotionParticles({
  kind,
  primaryColor,
  secondaryColor,
}: {
  kind: SeasonParticleKind;
  primaryColor: string;
  secondaryColor: string;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {PARTICLE_SLOTS.map((slot, i) => {
        const color = i % 2 === 0 ? primaryColor : secondaryColor;
        return (
          <div
            key={i}
            className="absolute seasonal-float opacity-50"
            style={{
              left: slot.left,
              top: slot.top,
              animationDelay: slot.delay,
              transform: `scale(${slot.scale})`,
            }}
          >
            {kind === 'snow' || kind === 'aurora' ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4" style={{ color }}>
                <circle cx="12" cy="12" r="5" fill="currentColor" fillOpacity="0.22" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="0.9" />
                <circle cx="12" cy="12" r="1.6" fill="#FFFFFF" fillOpacity="0.85" />
              </svg>
            ) : kind === 'hearts' ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4" style={{ color }}>
                <path
                  d="M12 20s-6.5-4.2-8.5-7.8C2 9.6 3.5 6.2 6.8 6.2c1.9 0 3.4 1 5.2 2.9 1.8-1.9 3.3-2.9 5.2-2.9 3.3 0 4.8 3.4 3.3 6-2 3.6-8.5 7.8-8.5 7.8z"
                  fill="currentColor"
                  fillOpacity="0.35"
                  stroke="#FFFFFF"
                  strokeOpacity="0.5"
                  strokeWidth="0.9"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4" style={{ color }}>
                <polygon
                  points="12,3 15,12 12,21 9,12"
                  fill="currentColor"
                  fillOpacity="0.35"
                  stroke="#FFFFFF"
                  strokeOpacity="0.55"
                  strokeWidth="0.8"
                />
              </svg>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function SweetheartHalfHeartGraphic({
  side,
  paired,
  pulseActive = false,
}: {
  side: 'left' | 'right';
  paired: boolean;
  pulseActive?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 60 88"
      className={`w-12 h-16 shrink-0 ${paired ? 'heart-beat-sync' : ''} ${pulseActive ? 'scale-110' : ''} transition-transform`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`sh-grad-${side}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={side === 'left' ? '#FB7185' : '#F43F5E'} />
          <stop offset="100%" stopColor={side === 'left' ? '#E11D48' : '#EC4899'} />
        </linearGradient>
      </defs>
      {side === 'left' ? (
        <path
          d="M57 25 C50 11, 34 6, 20 13 C6 20, 4 38, 15 52 C26 66, 44 76, 57 83 Z"
          fill={paired ? `url(#sh-grad-${side})` : 'rgba(244,63,94,0.22)'}
          stroke="#FB7185"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M3 25 C10 11, 26 6, 40 13 C54 20, 56 38, 45 52 C34 66, 16 76, 3 83 Z"
          fill={paired ? `url(#sh-grad-${side})` : 'rgba(244,63,94,0.16)'}
          stroke="#FB7185"
          strokeWidth="2.5"
          strokeDasharray={paired ? undefined : '4 3'}
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
