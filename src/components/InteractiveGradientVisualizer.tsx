import { useEffect, useRef, useState } from 'react';
import { Compass } from 'lucide-react';
import type { ZimbaAudioEngine } from '../lib/audioEngine';
import type { LyricLine, Track } from '../types';
import { detectTrackVibe } from '../utils/visualizerCatalog';
import {
  computeSmoothLoopPhase,
  normalizeOrientationTilt,
  normalizePointerTilt,
  sampleChromeWaveAmplitude,
  smoothSpectrumBins,
  stepTiltSpring,
  type TiltVector,
} from '../utils/visualizerMotion';
import { Artwork } from './Artwork';

interface InteractiveGradientVisualizerProps {
  track: Track;
  engine: ZimbaAudioEngine | null;
  isPlaying: boolean;
  activeLine: LyricLine | null;
  isOpen: boolean;
  compact?: boolean;
  fullScreen?: boolean;
}

interface LiquidOrbSpec {
  baseX: number;
  baseY: number;
  radiusRatio: number;
  depth: number;
  freqX: number;
  freqY: number;
  phase: number;
  colorIndex: number;
}

// Integer frequency ratios guarantee seamless loop closure at loopPhase = 2*PI
const LIQUID_GLASS_ORBS: LiquidOrbSpec[] = [
  { baseX: 0.24, baseY: 0.30, radiusRatio: 0.50, depth: 0.7, freqX: 1, freqY: 1, phase: 0.0, colorIndex: 0 },
  { baseX: 0.76, baseY: 0.34, radiusRatio: 0.46, depth: 1.0, freqX: 1, freqY: 2, phase: 1.57, colorIndex: 1 },
  { baseX: 0.50, baseY: 0.68, radiusRatio: 0.52, depth: 1.2, freqX: 2, freqY: 1, phase: 3.14, colorIndex: 2 },
  { baseX: 0.46, baseY: 0.46, radiusRatio: 0.40, depth: 1.4, freqX: 1, freqY: 1, phase: 4.71, colorIndex: 3 },
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

/**
 * Clean Glass Blur & Refractive Glassmorphism Visualizer.
 * Uses multi-pass Gaussian spectrum smoothing, diffused liquid bokeh behind
 * real CSS backdrop-blur refractive panes, and a frosted crystal medallion.
 */
export function InteractiveGradientVisualizer({
  track,
  engine,
  isPlaying,
  activeLine,
  isOpen,
  compact = false,
  fullScreen = false,
}: InteractiveGradientVisualizerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetTiltRef = useRef<TiltVector>({ x: 0, y: 0 });
  const currentTiltRef = useRef<TiltVector>({ x: 0, y: 0 });
  const [tiltAttr, setTiltAttr] = useState<TiltVector>({ x: 0, y: 0 });
  const [needsMotionPrompt, setNeedsMotionPrompt] = useState(false);

  const detected = detectTrackVibe(track);
  const palette = detected.definition.palette;

  const liveRef = useRef({
    engine,
    isPlaying,
    bpm: track.bpm || 120,
    palette,
    compact,
    fullScreen,
  });
  liveRef.current = {
    engine,
    isPlaying,
    bpm: track.bpm || 120,
    palette,
    compact,
    fullScreen,
  };

  useEffect(() => {
    if (!isOpen) return;
    const DevOrient = (window as unknown as {
      DeviceOrientationEvent?: { requestPermission?: () => Promise<'granted' | 'denied'> };
    }).DeviceOrientationEvent;

    const isCoarsePointer = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    if (isCoarsePointer && DevOrient && typeof DevOrient.requestPermission === 'function') {
      setNeedsMotionPrompt(true);
      return;
    }

    const onDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null && e.gamma === null) return;
      targetTiltRef.current = normalizeOrientationTilt(e.beta, e.gamma);
    };

    window.addEventListener('deviceorientation', onDeviceOrientation, { passive: true });
    return () => window.removeEventListener('deviceorientation', onDeviceOrientation);
  }, [isOpen]);

  async function requestDeviceMotion() {
    const DevOrient = (window as unknown as {
      DeviceOrientationEvent?: { requestPermission?: () => Promise<'granted' | 'denied'> };
    }).DeviceOrientationEvent;
    try {
      if (DevOrient && typeof DevOrient.requestPermission === 'function') {
        const res = await DevOrient.requestPermission();
        if (res === 'granted') {
          window.addEventListener(
            'deviceorientation',
            (e) => {
              targetTiltRef.current = normalizeOrientationTilt(e.beta, e.gamma);
            },
            { passive: true },
          );
        }
      }
    } finally {
      setNeedsMotionPrompt(false);
    }
  }

  // Seamless periodic iris-obsidian & ice-platinum liquid glass render loop
  useEffect(() => {
    if (!isOpen) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const rawBins = new Array<number>(64).fill(0.18);
    const smoothBins = new Array<number>(64).fill(0.18);
    const startMs = performance.now();
    let prevMs = startMs;
    let rafId = 0;
    let lastUiSyncMs = 0;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return { w: 0, h: 0 };
      const isLargeStage = rect.width * rect.height > 450_000;
      const dpr = isLargeStage ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.round(rect.width * dpr);
      const th = Math.round(rect.height * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: rect.width, h: rect.height };
    };

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncCanvasSize();
          })
        : null;
    ro?.observe(container);

    const drawFrame = (nowMs: number) => {
      const drawStartMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.004, (nowMs - prevMs) / 1000));
      prevMs = nowMs;
      const elapsedSec = (nowMs - startMs) / 1000;
      const loopPhase = reducedMotion ? 0 : computeSmoothLoopPhase(elapsedSec, 14);
      const cfg = liveRef.current;

      const { w, h } = syncCanvasSize();
      if (w > 0 && h > 0) {
        currentTiltRef.current = reducedMotion
          ? { x: 0, y: 0 }
          : stepTiltSpring(currentTiltRef.current, targetTiltRef.current, dt);
        const tilt = currentTiltRef.current;

        if (nowMs - lastUiSyncMs > 180) {
          lastUiSyncMs = nowMs;
          const rx = Math.round(tilt.x * 100) / 100;
          const ry = Math.round(tilt.y * 100) / 100;
          setTiltAttr((prev) => (prev.x === rx && prev.y === ry ? prev : { x: rx, y: ry }));
        }

        cfg.engine?.getFrequencyData(rawBins, cfg.bpm);
        const spatiallySmoothed = smoothSpectrumBins(rawBins, 4);
        const smoothRate = reducedMotion ? 1 : 1 - Math.exp(-dt * 3.6);
        let bassSum = 0;
        let midSum = 0;
        let highSum = 0;
        for (let i = 0; i < 64; i += 1) {
          const fallbackTarget = 0.2 + 0.06 * Math.sin(loopPhase + i * 0.1963);
          const target = reducedMotion || !cfg.isPlaying ? fallbackTarget : spatiallySmoothed[i] || 0.16;
          smoothBins[i] += (target - smoothBins[i]) * smoothRate;
          if (i < 14) bassSum += smoothBins[i];
          else if (i < 40) midSum += smoothBins[i];
          else highSum += smoothBins[i];
        }
        const bass = bassSum / 14;
        const mid = midSum / 26;
        const treble = highSum / 24;
        const minDim = Math.min(w, h);

        ctx.clearRect(0, 0, w, h);

        // Clean Iris Periwinkle + Cool Ice Platinum + Track Aura Palette
        const irisBrand = '#6E71D8';
        const icePlatinum = '#E2E8F0';
        const accentSoft = cfg.palette.accent;
        const primarySoft = cfg.palette.primary;
        const colors = [irisBrand, accentSoft, primarySoft, icePlatinum];

        // 1. Diffused Liquid Bokeh Orbs (refracted through the CSS glass panes above)
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (const orb of LIQUID_GLASS_ORBS) {
          const driftX = reducedMotion ? 0 : Math.sin(loopPhase * orb.freqX + orb.phase) * w * 0.042;
          const driftY = reducedMotion ? 0 : Math.cos(loopPhase * orb.freqY + orb.phase) * h * 0.042;
          const ox = w * orb.baseX + driftX + tilt.x * minDim * 0.09 * orb.depth;
          const oy = h * orb.baseY + driftY + tilt.y * minDim * 0.09 * orb.depth;
          const rad = minDim * orb.radiusRatio * (0.95 + bass * 0.2);

          const c0 = colors[orb.colorIndex % colors.length];
          const c1 = colors[(orb.colorIndex + 1) % colors.length];
          const grad = ctx.createRadialGradient(ox, oy, rad * 0.05, ox, oy, rad);
          grad.addColorStop(0, hexToRgba(c0, 0.26 + bass * 0.1));
          grad.addColorStop(0.52, hexToRgba(c1, 0.12 + mid * 0.06));
          grad.addColorStop(1, hexToRgba(c1, 0));

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(ox, oy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // 2. Clean Translucent Liquid Glass Veils (no harsh jitter lines)
        const ribbonCount = cfg.compact ? 2 : 2;
        ctx.save();
        for (let r = 0; r < ribbonCount; r += 1) {
          const yCenter = h * (0.5 + (r - 0.5) * 0.07) + tilt.y * 14 * (r + 1);
          const strokeGrad = ctx.createLinearGradient(0, yCenter - 40, w, yCenter + 40);
          strokeGrad.addColorStop(0, 'rgba(255,255,255,0)');
          strokeGrad.addColorStop(0.22, 'rgba(226,232,240,0.28)');
          strokeGrad.addColorStop(0.5, 'rgba(165,180,252,0.58)');
          strokeGrad.addColorStop(0.78, hexToRgba(accentSoft, 0.34 + treble * 0.14));
          strokeGrad.addColorStop(1, 'rgba(255,255,255,0)');

          const steps = 32;
          const pts: Array<{ x: number; y: number }> = [];
          for (let s = 0; s <= steps; s += 1) {
            const u = s / steps;
            const bin = smoothBins[Math.min(63, Math.floor(u * 63))];
            const px = u * w;
            const amp = sampleChromeWaveAmplitude(u, loopPhase, r, bin * 0.3 + mid * 0.4);
            const py = yCenter + amp * (minDim * (cfg.compact ? 0.08 : 0.055));
            pts.push({ x: px, y: py });
          }

          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let s = 1; s < pts.length - 1; s += 1) {
            const mx = (pts[s].x + pts[s + 1].x) * 0.5;
            const my = (pts[s].y + pts[s + 1].y) * 0.5;
            ctx.quadraticCurveTo(pts[s].x, pts[s].y, mx, my);
          }
          const lastPt = pts[pts.length - 1];
          ctx.lineTo(lastPt.x, lastPt.y);

          ctx.strokeStyle = strokeGrad;
          ctx.lineWidth = cfg.compact ? 1.4 : 1.5 - r * 0.25;
          ctx.stroke();

          // Soft smoked frosted veil beneath silk curve
          ctx.lineTo(w, h);
          ctx.lineTo(0, h);
          ctx.closePath();
          const glassFill = ctx.createLinearGradient(0, yCenter - 16, 0, h);
          glassFill.addColorStop(
            0,
            r === 0 ? 'rgba(110,113,216,0.08)' : hexToRgba(accentSoft, 0.05),
          );
          glassFill.addColorStop(0.55, 'rgba(255,255,255,0.015)');
          glassFill.addColorStop(1, 'rgba(4,6,14,0)');
          ctx.fillStyle = glassFill;
          ctx.fill();
        }
        ctx.restore();

        // 3. Minimal Closed Liquid-Iris Halo Around Center Medallion (clean, zero dot/arc clutter)
        if (!cfg.compact) {
          const cx = w * 0.5 + tilt.x * minDim * 0.06;
          const cy = h * 0.46 + tilt.y * minDim * 0.06;
          const baseR = minDim * (cfg.fullScreen ? 0.22 : 0.20);

          ctx.save();
          // Ambient center iris glow
          const haloGrad = ctx.createRadialGradient(cx, cy, baseR * 0.55, cx, cy, baseR * 2.15);
          haloGrad.addColorStop(0, 'rgba(110,113,216,0.22)');
          haloGrad.addColorStop(0.45, hexToRgba(accentSoft, 0.12 + bass * 0.08));
          haloGrad.addColorStop(0.75, 'rgba(255,255,255,0.04)');
          haloGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = haloGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, baseR * 2.15, 0, Math.PI * 2);
          ctx.fill();

          // Smooth closed fluid glass aura wave
          const auraCount = 48;
          const auraPts: Array<{ x: number; y: number }> = [];
          for (let i = 0; i < auraCount; i += 1) {
            const theta = (i / auraCount) * Math.PI * 2;
            const binIdx = Math.floor((i / auraCount) * 63);
            const harmonic =
              Math.sin(theta * 3 + loopPhase) * 0.022 +
              Math.cos(theta * 2 - loopPhase * 2) * 0.016 +
              smoothBins[binIdx] * 0.042;
            const rr = baseR * (1.16 + bass * 0.055 + harmonic);
            auraPts.push({
              x: cx + Math.cos(theta) * rr,
              y: cy + Math.sin(theta) * rr,
            });
          }

          ctx.beginPath();
          const firstMidX = (auraPts[auraCount - 1].x + auraPts[0].x) * 0.5;
          const firstMidY = (auraPts[auraCount - 1].y + auraPts[0].y) * 0.5;
          ctx.moveTo(firstMidX, firstMidY);
          for (let i = 0; i < auraCount; i += 1) {
            const nxt = auraPts[(i + 1) % auraCount];
            const mx = (auraPts[i].x + nxt.x) * 0.5;
            const my = (auraPts[i].y + nxt.y) * 0.5;
            ctx.quadraticCurveTo(auraPts[i].x, auraPts[i].y, mx, my);
          }
          ctx.closePath();
          const auraRingGrad = ctx.createLinearGradient(cx - baseR, cy - baseR, cx + baseR, cy + baseR);
          auraRingGrad.addColorStop(0, 'rgba(255,255,255,0.58)');
          auraRingGrad.addColorStop(0.5, 'rgba(110,113,216,0.52)');
          auraRingGrad.addColorStop(1, 'rgba(226,232,240,0.48)');
          ctx.strokeStyle = auraRingGrad;
          ctx.lineWidth = 1.45;
          ctx.stroke();

          // Clean outer frosted rim arc
          ctx.strokeStyle = 'rgba(255,255,255,0.34)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(cx, cy, baseR * (1.02 + bass * 0.025), 0, Math.PI * 2);
          ctx.stroke();

          // Twin smooth specular orbital arcs
          ctx.strokeStyle = 'rgba(255,255,255,0.72)';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(cx, cy, baseR * 1.28, loopPhase, loopPhase + Math.PI * 0.34);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(110,113,216,0.68)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx, cy, baseR * 1.28, loopPhase + Math.PI, loopPhase + Math.PI * 1.32);
          ctx.stroke();

          ctx.restore();
        }
      }

      if (!reducedMotion) {
        const renderCostMs = performance.now() - drawStartMs;
        const baseDelay = w * h > 450_000 ? 28 : 16;
        const adaptiveDelay = renderCostMs > 14 ? Math.min(90, Math.round(renderCostMs * 2.5)) : baseDelay;
        timerId = window.setTimeout(() => {
          rafId = window.requestAnimationFrame(drawFrame);
        }, Math.max(baseDelay, adaptiveDelay));
      }
    };

    let timerId = 0;
    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
      ro?.disconnect();
    };
  }, [isOpen]);

  return (
    <div
      ref={containerRef}
      data-testid="visualizer-stage"
      data-interactive="motion"
      data-visualizer-style="chrome-glassmorphism"
      data-fullscreen={fullScreen ? 'true' : 'false'}
      data-tilt-x={tiltAttr.x}
      data-tilt-y={tiltAttr.y}
      onPointerMove={(e) => {
        const el = containerRef.current;
        if (!el) return;
        targetTiltRef.current = normalizePointerTilt(e.clientX, e.clientY, el.getBoundingClientRect());
      }}
      onPointerLeave={() => {
        targetTiltRef.current = { x: 0, y: 0 };
      }}
      className={`relative w-full h-full flex-1 min-h-0 overflow-hidden touch-none ${
        fullScreen
          ? 'rounded-none bg-[#05060C]'
          : 'rounded-2xl border border-white/[0.14] bg-white/[0.04]'
      }`}
    >
      {/* Soft atmospheric artwork bleed */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-[0.18] transition-transform duration-300 ease-out"
        style={{
          transform: `translate3d(${(-tiltAttr.x * 16).toFixed(1)}px, ${(-tiltAttr.y * 16).toFixed(1)}px, 0) scale(1.16)`,
        }}
      >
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

      {/* Deep Obsidian + Iris Specular Gradient Backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(circle at ${50 + tiltAttr.x * 16}% ${45 + tiltAttr.y * 16}%, rgba(110,113,216,0.14) 0%, ${hexToRgba(
            palette.primary,
            0.12,
          )} 38%, rgba(4, 5, 11, 0.88) 100%)`,
        }}
      />

      {/* Seamless Smooth-Loop Liquid Gradient Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="beat-visualizer-canvas"
        data-tilt-x={tiltAttr.x}
        data-tilt-y={tiltAttr.y}
        aria-label={`Clean glassmorphism visualizer for ${track.title}`}
        className="relative z-10 w-full h-full block"
      />

      {/* Creative Real CSS Frosted-Glass Refractive Orbs (blur live canvas gradients underneath) */}
      {!compact && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[18%] left-[14%] sm:left-[22%] z-10 w-24 h-24 sm:w-32 sm:h-32 rounded-3xl bg-white/[0.045] backdrop-blur-2xl border border-white/[0.16] glass-prism-drift-a"
            style={{
              transform: `translate3d(${(tiltAttr.x * 26).toFixed(1)}px, ${(tiltAttr.y * 26).toFixed(1)}px, 0)`,
              boxShadow:
                '0 20px 50px rgba(0,0,0,0.45), inset 0 1px 1px rgba(255,255,255,0.38)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[26%] right-[14%] sm:right-[21%] z-10 w-28 h-28 sm:w-36 sm:h-36 rounded-full bg-[#6E71D8]/[0.07] backdrop-blur-3xl border border-white/[0.16] glass-prism-drift-b"
            style={{
              transform: `translate3d(${(-tiltAttr.x * 22).toFixed(1)}px, ${(-tiltAttr.y * 22).toFixed(1)}px, 0)`,
              boxShadow:
                '0 24px 60px rgba(0,0,0,0.5), inset 0 1px 1px rgba(255,255,255,0.35)',
            }}
          />
        </>
      )}

      {/* Clean Center Frosted Crystal Glass Medallion with Muse Six Starburst Seal */}
      {!compact && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[46%] left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex items-center justify-center"
        >
          <div
            className="relative p-3.5 sm:p-4 rounded-full bg-white/[0.07] backdrop-blur-3xl border border-white/25 shadow-2xl transition-transform duration-300 ease-out overflow-visible"
            style={{
              transform: `translate3d(${(tiltAttr.x * 18).toFixed(1)}px, ${(tiltAttr.y * 18).toFixed(1)}px, 0) scale(${
                isPlaying ? 1.02 : 0.98
              })`,
              boxShadow:
                '0 28px 72px rgba(0,0,0,0.68), 0 0 48px rgba(110,113,216,0.22), inset 0 1px 2px rgba(255,255,255,0.55)',
            }}
          >
            {/* Internal diagonal specular sweep clipped inside the glass rim */}
            <div className="pointer-events-none absolute inset-0 rounded-full overflow-hidden">
              <span className="absolute inset-y-0 w-12 bg-gradient-to-r from-transparent via-white/25 to-transparent glass-shimmer" />
            </div>

            <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border border-white/45 shadow-inner">
              <Artwork
                src={track.artwork}
                crop={track.artworkCrop}
                palette={track.artworkPalette}
                motif={track.artworkMotif}
                title={track.title}
                alt=""
                className="w-full h-full"
                rounded="rounded-full"
              />
            </div>

            {/* Subtle frosted starburst emblem seal */}
            <div
              className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#090B14]/80 backdrop-blur-xl border border-white/25 p-1.5 shadow-lg flex items-center justify-center"
              style={{
                boxShadow: '0 6px 18px rgba(0,0,0,0.55), inset 0 1px 1px rgba(255,255,255,0.4)',
              }}
            >
              <img
                src="/assets/brand/muse-mark.png"
                alt=""
                draggable={false}
                className={`w-full h-full object-contain ${isPlaying ? 'muse-mark-pulse' : ''}`}
              />
            </div>
          </div>
        </div>
      )}

      {/* Optional iOS motion permission trigger */}
      {!compact && needsMotionPrompt && (
        <button
          type="button"
          onClick={() => void requestDeviceMotion()}
          className="absolute top-20 right-4 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-white/15 backdrop-blur-xl border border-white/25 text-white hover:bg-white/25 transition-colors whitespace-nowrap"
        >
          <Compass className="w-3.5 h-3.5" />
          <span>Enable Tilt Motion</span>
        </button>
      )}

      {/* Active synced lyric caption suspended cleanly above transport */}
      {activeLine && (
        <div
          className={`pointer-events-none absolute inset-x-0 z-20 px-4 text-center ${
            fullScreen ? 'bottom-28 sm:bottom-32' : 'bottom-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent pt-8 pb-4'
          }`}
        >
          <p className="font-display text-base sm:text-xl font-medium text-white/95 max-w-xl mx-auto leading-snug drop-shadow-lg">
            {activeLine.text}
          </p>
        </div>
      )}
    </div>
  );
}
