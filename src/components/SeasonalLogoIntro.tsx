import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Track } from '../types';
import { getRealTimeSeasonContext, type SeasonTheme } from '../utils/seasons';
import { MuseSixEmblem, MuseSixMark, MuseSixWordmark } from './AnimatedIcons';

interface SeasonalLogoIntroProps {
  mode: 'intro' | 'preparing';
  preparingTrack?: Track | null;
  onFinishIntro?: () => void;
}

const INTRO_DURATION_MS = 3000; // Dynamic 3.0s modern launch (2–4s window)
const EXIT_FADE_MS = 2650;

function KineticGlassOrbitalCore({
  theme,
  compact = false,
}: {
  theme: SeasonTheme;
  compact?: boolean;
}) {
  const ringSize = compact ? 'w-24 h-24' : 'w-40 h-40 sm:w-48 sm:h-48';
  const markSize = compact ? 'w-11 h-11' : 'w-16 h-16 sm:w-20 sm:h-20';

  return (
    <div className={`relative ${ringSize} flex items-center justify-center select-none`}>
      {/* Expanding frosted soundwave rings */}
      {!compact && (
        <>
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border border-[#6E71D8]/40 intro-ring-expand pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute inset-3 rounded-full border border-white/20 intro-ring-expand-delayed pointer-events-none"
          />
        </>
      )}

      {/* Iris-periwinkle & ice ambient backlight */}
      <div
        aria-hidden="true"
        className="absolute inset-1 rounded-full blur-2xl opacity-65"
        style={{
          background: `radial-gradient(circle, rgba(110,113,216,0.42) 0%, ${theme.primaryAccent}28 48%, transparent 76%)`,
        }}
      />

      {/* Floating translucent refractive glass lens accents */}
      {!compact && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 -right-3 w-12 h-12 rounded-2xl border border-white/20 bg-white/[0.06] backdrop-blur-xl glass-prism-drift-a"
            style={{
              boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.4)',
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1 -left-3 w-10 h-10 rounded-full border border-[#6E71D8]/30 bg-[#6E71D8]/[0.1] backdrop-blur-xl glass-prism-drift-b"
            style={{
              boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.35)',
            }}
          />
        </>
      )}

      {/* Crisp rotating liquid-glass orbital ring */}
      <svg
        viewBox="0 0 200 200"
        className="absolute inset-0 w-full h-full spin-orbit-slow"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`intro-iris-${theme.id}-${compact ? 'c' : 'f'}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <stop offset="48%" stopColor="#6E71D8" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.88" />
          </linearGradient>
        </defs>
        <circle
          cx="100"
          cy="100"
          r="92"
          fill="none"
          stroke={`url(#intro-iris-${theme.id}-${compact ? 'c' : 'f'})`}
          strokeWidth="1.25"
          strokeDasharray="62 18 14 18"
          strokeLinecap="round"
        />
        <circle cx="100" cy="8" r="2.6" fill="#A5B4FC" fillOpacity="0.95" />
      </svg>

      {/* Center frosted crystal glass capsule with starburst mark */}
      <div
        className={`relative flex items-center justify-center rounded-[28px] p-4 sm:p-5 bg-white/[0.06] backdrop-blur-2xl border border-white/25 shadow-2xl overflow-hidden ${
          compact ? '' : 'intro-mark-reveal'
        }`}
        style={{
          boxShadow:
            '0 24px 64px rgba(0,0,0,0.75), 0 0 42px rgba(110,113,216,0.28), inset 0 1px 1px rgba(255,255,255,0.48)',
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 26% 22%, rgba(255,255,255,0.22), rgba(110,113,216,0.08) 54%, transparent 80%)',
          }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-12 bg-gradient-to-r from-transparent via-white/30 to-transparent glass-shimmer"
        />
        <MuseSixMark className={`relative z-10 ${markSize}`} animated bare />
      </div>
    </div>
  );
}

export function SeasonalLogoIntro({
  mode,
  preparingTrack,
  onFinishIntro,
}: SeasonalLogoIntroProps) {
  const [now] = useState<Date>(() => new Date());
  const [exiting, setExiting] = useState(false);

  const { season: realTheme, routine } = getRealTimeSeasonContext(now);

  useEffect(() => {
    if (mode !== 'intro' || !onFinishIntro) return;
    const fadeTimer = window.setTimeout(() => setExiting(true), EXIT_FADE_MS);
    const doneTimer = window.setTimeout(() => onFinishIntro(), INTRO_DURATION_MS);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [mode, onFinishIntro]);

  if (mode === 'preparing') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Preparing song playback"
        className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-2xl flex items-center justify-center p-6 animate-enter"
      >
        <div
          className="relative w-full max-w-sm rounded-3xl border border-white/20 bg-[#0B0C14]/85 backdrop-blur-3xl p-7 text-center shadow-2xl overflow-hidden"
          style={{
            boxShadow:
              '0 28px 80px rgba(0,0,0,0.8), 0 0 50px rgba(110,113,216,0.18), inset 0 1px 1px rgba(255,255,255,0.3)',
          }}
        >
          <div
            className="absolute inset-x-0 top-0 h-px"
            style={{
              background: 'linear-gradient(90deg, transparent, rgba(165,180,252,0.85), transparent)',
            }}
          />
          <div className="flex flex-col items-center">
            <KineticGlassOrbitalCore theme={realTheme} compact />
            <div className="mt-5">
              <MuseSixWordmark size="lg" showSlogan tone="light" className="items-center text-center" />
            </div>
            {preparingTrack && (
              <div className="mt-5 pt-4 border-t border-white/10 w-full">
                <p className="text-[11px] uppercase tracking-[0.18em] text-zinc-400">Loading stream</p>
                <p className="text-sm font-semibold text-white truncate mt-1">
                  {preparingTrack.title}
                </p>
                <p className="text-xs text-zinc-400 truncate">{preparingTrack.artist}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="MuseSIX launch intro"
      data-testid="luxury-intro-stage"
      className={`fixed inset-0 z-[80] bg-[#040408] text-white flex flex-col justify-between overflow-hidden transition-all duration-300 ${
        exiting ? 'opacity-0 scale-[1.02] blur-sm' : 'opacity-100 scale-100 blur-0'
      }`}
    >
      {/* Ambient wide MuseSIX starburst field & iris studio glows */}
      <img
        src="/assets/aistudio/musesix-mark_63120ed9.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.14] mix-blend-screen scale-110 select-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[540px] h-[360px] rounded-full blur-[120px] opacity-40 glass-orb-float"
        style={{
          background: 'radial-gradient(circle, rgba(110,113,216,0.58) 0%, rgba(164,167,250,0.16) 55%, transparent 80%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-10 right-[18%] w-[340px] h-[340px] rounded-full blur-[130px] opacity-30 glass-prism-drift-b"
        style={{
          background: 'radial-gradient(circle, rgba(110,113,216,0.45) 0%, transparent 72%)',
        }}
      />

      {/* Minimal top-right Skip action */}
      <div className="relative z-10 w-full px-6 py-5 flex items-center justify-between">
        <span className="inline-flex items-center gap-2.5 text-[11px] font-medium tracking-[0.16em] uppercase text-zinc-300">
          <MuseSixEmblem className="h-4 opacity-95" tone="light" />
          <span>{routine.label}</span>
        </span>
        <button
          type="button"
          onClick={() => onFinishIntro?.()}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full border border-white/20 bg-white/[0.06] backdrop-blur-xl hover:bg-white/[0.14] text-zinc-100 transition-colors whitespace-nowrap"
        >
          <span>Skip</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Center Kinetic Glassmorphism Splash Stage */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center max-w-2xl mx-auto">
        <KineticGlassOrbitalCore theme={realTheme} />

        <div className="mt-8 glass-blur-reveal">
          <MuseSixWordmark size="hero" tone="light" />
        </div>

        <p className="mt-4 glass-blur-reveal-delayed font-sans text-[11px] sm:text-xs font-medium uppercase tracking-[0.34em] text-zinc-300/90 whitespace-nowrap">
          Music Make Me Move
        </p>
      </main>

      {/* Sleek 3.0s iris-to-white glass progress sweep */}
      <footer className="relative z-10 w-full max-w-xs mx-auto px-6 pb-8 pt-2">
        <div className="h-[2.5px] w-full rounded-full bg-white/10 overflow-hidden backdrop-blur-sm">
          <div
            className="h-full w-full rounded-full intro-progress-bar"
            style={{
              background: 'linear-gradient(90deg, rgba(110,113,216,0.45), #6E71D8 52%, #FFFFFF)',
            }}
          />
        </div>
      </footer>
    </div>
  );
}
