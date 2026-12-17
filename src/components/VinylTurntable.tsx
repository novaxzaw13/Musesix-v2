import { useState } from 'react';
import { Disc3, CassetteTape } from 'lucide-react';
import type { Track } from '../types';
import { Artwork } from './Artwork';
import { Cassette3DStage } from './Cassette3DStage';

export type HoloDeckMode = 'disc' | 'cassette';

interface VinylTurntableProps {
  track: Track;
  isPlaying: boolean;
  variant?: 'mini' | 'compact' | 'stage';
  blurred?: boolean;
  blurMobileOnly?: boolean;
  className?: string;
  defaultDeckMode?: HoloDeckMode;
  hideToggleOnMobile?: boolean;
}

/**
 * Volumetric 360° 3D Cassette Player & Glassmorphism Hologram CD Stage.
 * Defaults to the extruded 3D Three.js rotating cassette with full depth,
 * with an optional toggle to inspect the 3D glass hologram CD.
 */
export function VinylTurntable({
  track,
  isPlaying,
  variant = 'stage',
  blurred = false,
  blurMobileOnly = false,
  className = '',
  defaultDeckMode = 'cassette',
  hideToggleOnMobile = false,
}: VinylTurntableProps) {
  const [deckMode, setDeckMode] = useState<HoloDeckMode>(defaultDeckMode);

  if (variant === 'mini' || variant === 'compact') {
    const sizeClass = variant === 'mini' ? 'w-10 h-10' : 'w-12 h-12';
    const coreSize = variant === 'mini' ? 'w-5 h-5' : 'w-6 h-6';
    return (
      <div
        data-testid={`vinyl-disc-${variant}`}
        data-player-style="hologram-3d"
        data-spinning={isPlaying ? 'true' : 'false'}
        className={`relative ${sizeClass} shrink-0 select-none holo-perspective ${className}`}
      >
        <div
          className="w-full h-full rounded-full flex items-center justify-center relative overflow-hidden border border-white/35 shadow-lg spin-vinyl"
          style={{
            animationPlayState: isPlaying ? 'running' : 'paused',
            animationDuration: '12s',
            background:
              'radial-gradient(circle at 32% 28%, rgba(255,255,255,0.42) 0%, rgba(164,167,250,0.22) 38%, rgba(110,113,216,0.28) 68%, rgba(8,9,18,0.68) 100%)',
            boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.55), 0 4px 14px rgba(110,113,216,0.3)',
          }}
        >
          {/* Iridescent holographic chrome diffraction */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full opacity-75 pointer-events-none"
            style={{
              background:
                'conic-gradient(from 20deg, rgba(255,255,255,0.55) 0deg, rgba(164,167,250,0.42) 45deg, transparent 95deg, rgba(110,113,216,0.5) 160deg, rgba(255,255,255,0.6) 205deg, rgba(199,201,252,0.42) 265deg, transparent 320deg, rgba(255,255,255,0.55) 360deg)',
            }}
          />
          <Artwork
            src={track.artwork}
            crop={track.artworkCrop}
            palette={track.artworkPalette}
            motif={track.artworkMotif}
            title={track.title}
            alt={track.title}
            className={`${coreSize} relative z-10 border border-white/50 shadow-sm`}
            rounded="rounded-full"
          />
          <span
            aria-hidden="true"
            className="absolute w-1.5 h-1.5 rounded-full bg-white/90 border border-slate-400/70 shadow z-20"
          />
        </div>
      </div>
    );
  }

  const backdropBlurClass = blurred
    ? blurMobileOnly
      ? 'max-lg:blur-2xl max-lg:scale-110 max-lg:brightness-50 lg:blur-xl lg:scale-105 lg:opacity-35'
      : 'blur-2xl scale-110 brightness-50'
    : 'blur-xl scale-105 opacity-35';
  const stageBlurClass = blurred
    ? blurMobileOnly
      ? 'max-lg:blur-md max-lg:opacity-35 max-lg:scale-95 lg:opacity-100 lg:scale-100'
      : 'blur-md opacity-40 scale-95'
    : 'opacity-100 scale-100';

  return (
    <div
      data-testid="vinyl-disc-stage"
      data-player-style={deckMode === 'cassette' ? 'cassette-3d' : 'hologram-3d'}
      data-deck-mode={deckMode}
      data-spinning={isPlaying ? 'true' : 'false'}
      data-blurred={blurred ? 'true' : 'false'}
      className={`relative w-full h-full flex items-center justify-center select-none overflow-hidden rounded-2xl holo-perspective ${className}`}
    >
      {/* Blurred luminous cover backdrop behind 3D stage */}
      <div className={`absolute inset-0 transition-all duration-500 ${backdropBlurClass}`}>
        <Artwork
          src={track.artwork}
          crop={track.artworkCrop}
          palette={track.artworkPalette}
          motif={track.artworkMotif}
          title={track.title}
          alt=""
          className="w-full h-full"
          rounded="rounded-none"
        />
      </div>

      {/* Subtle glassmorphic ambient gradient wash */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 30% 22%, rgba(164,167,250,0.22), transparent 52%), radial-gradient(circle at 75% 78%, rgba(110,113,216,0.26), transparent 55%), linear-gradient(155deg, rgba(255,255,255,0.06) 0%, rgba(4,4,8,0.78) 100%)',
        }}
      />

      {/* Mode Switch: 3D Volumetric Cassette vs 3D Hologram CD */}
      <div
        role="group"
        aria-label="3D player style"
        className={`absolute top-3 right-3 z-20 ${
          hideToggleOnMobile ? 'hidden lg:inline-flex' : 'inline-flex'
        } items-center gap-1 p-1 rounded-xl bg-[#07080F]/85 border border-[#6E71D8]/30 shadow-lg`}
      >
        <button
          type="button"
          onClick={() => setDeckMode('cassette')}
          aria-pressed={deckMode === 'cassette'}
          aria-label="3D Volumetric Cassette"
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg transition-all whitespace-nowrap ${
            deckMode === 'cassette'
              ? 'bg-white/22 text-white border border-white/30 shadow-sm'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <CassetteTape className="w-3.5 h-3.5" />
          <span>3D Cassette</span>
        </button>
        <button
          type="button"
          onClick={() => setDeckMode('disc')}
          aria-pressed={deckMode === 'disc'}
          aria-label="3D Hologram Disc"
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg transition-all whitespace-nowrap ${
            deckMode === 'disc'
              ? 'bg-white/22 text-white border border-white/30 shadow-sm'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Disc3 className="w-3.5 h-3.5" />
          <span>3D Disc</span>
        </button>
      </div>

      {/* 3D STAGE */}
      {deckMode === 'cassette' ? (
        <div className="relative z-10 w-full h-full">
          <Cassette3DStage
            track={track}
            isPlaying={isPlaying}
            blurred={blurred}
            blurMobileOnly={blurMobileOnly}
          />
        </div>
      ) : (
        <div
          className={`relative z-10 w-[84%] h-[84%] flex items-center justify-center transition-all duration-500 holo-preserve-3d ${stageBlurClass}`}
        >
          {/* 3D HOLOGRAM GLASS CD PLAYER */}
          <div
            className="relative w-[92%] aspect-square flex items-center justify-center holo-gimbal-3d"
            style={{ animationPlayState: isPlaying ? 'running' : 'paused' }}
          >
            {/* Floating frosted glass hologram frame */}
            <div
              aria-hidden="true"
              className="absolute inset-1 rounded-[28px] border border-white/25 bg-white/[0.05] backdrop-blur-md shadow-2xl"
              style={{
                transform: 'translateZ(-20px)',
                boxShadow:
                  '0 28px 60px -15px rgba(2, 6, 23, 0.72), inset 0 1px 1px rgba(255,255,255,0.38)',
              }}
            />

            {/* Holographic aura glow behind disc */}
            <div
              aria-hidden="true"
              className="absolute inset-4 rounded-full blur-2xl opacity-65 pointer-events-none"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(110,113,216,0.52), rgba(199,201,252,0.34), rgba(130,133,230,0.48), rgba(255,255,255,0.35), rgba(110,113,216,0.52))',
              }}
            />

            {/* Rotating 3D Glass Hologram Disc */}
            <div
              className="relative w-[88%] aspect-square rounded-full flex items-center justify-center border border-white/40 overflow-hidden backdrop-blur-xl spin-vinyl"
              style={{
                animationPlayState: isPlaying ? 'running' : 'paused',
                animationDuration: '10s',
                transform: 'translateZ(18px)',
                background:
                  'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.32) 0%, rgba(164,167,250,0.16) 38%, rgba(110,113,216,0.24) 68%, rgba(7,8,15,0.54) 100%)',
                boxShadow:
                  '0 18px 42px rgba(0,0,0,0.48), inset 0 1px 3px rgba(255,255,255,0.65)',
              }}
            >
              {/* Iridescent chrome diffraction prism spectrum */}
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full opacity-80 pointer-events-none"
                style={{
                  background:
                    'conic-gradient(from 15deg, rgba(255,255,255,0.5) 0deg, rgba(164,167,250,0.45) 48deg, transparent 96deg, rgba(110,113,216,0.35) 142deg, rgba(255,255,255,0.55) 186deg, rgba(199,201,252,0.42) 238deg, rgba(130,133,230,0.38) 288deg, transparent 330deg, rgba(255,255,255,0.5) 360deg)',
                }}
              />

              {/* Holographic laser-etched optical rings */}
              <div
                aria-hidden="true"
                className="absolute inset-[8%] rounded-full border border-white/25 pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute inset-[18%] rounded-full border border-[#A4A7FA]/30 pointer-events-none"
              />

              {/* Suspended Album Artwork Core */}
              <div className="relative w-[56%] aspect-square rounded-full overflow-hidden border-2 border-white/55 shadow-2xl">
                <Artwork
                  src={track.artwork}
                  crop={track.artworkCrop}
                  palette={track.artworkPalette}
                  motif={track.artworkMotif}
                  title={track.title}
                  alt={`${track.title} hologram disc cover`}
                  className="w-full h-full"
                  rounded="rounded-full"
                />
              </div>

              {/* Chrome Jewel Spindle Ring */}
              <span
                aria-hidden="true"
                className="absolute w-7 h-7 rounded-full border-2 border-white/80 bg-white/25 backdrop-blur-md shadow-inner z-20 flex items-center justify-center"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#06090F]/85 border border-white/60" />
              </span>
            </div>

            {/* Diagonal Glass Specular Reflection Overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-4 rounded-full overflow-hidden"
              style={{ transform: 'translateZ(26px)' }}
            >
              <div
                className="w-full h-full opacity-35"
                style={{
                  background:
                    'linear-gradient(125deg, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0.08) 32%, transparent 55%)',
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
