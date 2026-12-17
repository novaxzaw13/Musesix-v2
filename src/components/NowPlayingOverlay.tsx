import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowLeft,
  Download,
  Heart,
  Languages,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  Share2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Waves,
} from 'lucide-react';
import { TRANSLATION_LANGUAGES } from '../data/catalog';
import type { ActiveBackend, ZimbaAudioEngine } from '../lib/audioEngine';
import type { AudioPreferences, LyricLine, Track } from '../types';
import { formatTime } from '../utils/audioMath';
import {
  computeEffectiveLyricTime,
  computeSeekTimeForLyric,
  findActiveLyricIndex,
  formatLyricDelay,
  getLineProgress,
} from '../utils/lyrics';
import { HiResBadge } from './HiResBadge';
import { InteractiveGradientVisualizer } from './InteractiveGradientVisualizer';
import { VinylTurntable } from './VinylTurntable';

type StageTab = 'lyrics' | 'karaoke' | 'visualizer';

interface NowPlayingOverlayProps {
  isOpen: boolean;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isLiked: boolean;
  isOffline: boolean;
  lyrics: LyricLine[];
  lyricsLoading: boolean;
  lyricsError: string | null;
  lyricsIsSynced?: boolean;
  lyricDelaySec?: number;
  translations: string[] | null;
  translating: boolean;
  translationError: string | null;
  prefs: AudioPreferences;
  engine: ZimbaAudioEngine | null;
  backend: ActiveBackend;
  statusMessage: string | null;
  initialTab?: StageTab;
  onClose: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onToggleLike: () => void;
  onDownload: () => void;
  onShare: () => void;
  onOpenStudio: () => void;
  onChangeTranslationLang: (lang: string) => void;
  onToggleVocalReduce: () => void;
  onChangeLyricDelay?: (deltaOrReset: number | 'reset') => void;
  sweetheartStatus?: string | null;
}

export function NowPlayingOverlay({
  isOpen,
  track,
  isPlaying,
  currentTime,
  duration,
  isLiked,
  isOffline,
  lyrics,
  lyricsLoading,
  lyricsError,
  lyricsIsSynced = true,
  lyricDelaySec = 0,
  translations,
  translating,
  translationError,
  prefs,
  engine,
  backend,
  statusMessage,
  initialTab = 'lyrics',
  onClose,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onToggleLike,
  onDownload,
  onShare,
  onOpenStudio,
  onChangeTranslationLang,
  onToggleVocalReduce,
  onChangeLyricDelay,
  sweetheartStatus,
}: NowPlayingOverlayProps) {
  const [tab, setTab] = useState<StageTab>(initialTab);
  const [showLyricsOverlay, setShowLyricsOverlay] = useState(true);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isImmersiveChrome, setIsImmersiveChrome] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);

  const overlayRootRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const mobileActiveLineRef = useRef<HTMLButtonElement | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    } else {
      setIsImmersiveChrome(false);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  async function toggleVisualizerFullscreen() {
    const nextImmersive = !isImmersiveChrome && !isNativeFullscreen;
    setIsImmersiveChrome(nextImmersive);
    try {
      if (!document.fullscreenElement && overlayRootRef.current?.requestFullscreen) {
        await overlayRootRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Immersive full-viewport fallback still active inside iframe/headless environments
    }
  }

  // 30s preview clips typically start mid-song (chorus), so avoid false verse-1 syncing
  const isPreviewClip = Boolean(
    track &&
      backend === 'audio' &&
      duration > 0 &&
      duration <= 35 &&
      (track.source === 'preview' || track.duration > 60),
  );

  const effectiveTime = useMemo(
    () => computeEffectiveLyricTime(currentTime, backend, lyricDelaySec),
    [currentTime, backend, lyricDelaySec],
  );
  const activeIndex = useMemo(
    () => (isPreviewClip ? -1 : findActiveLyricIndex(lyrics, effectiveTime)),
    [lyrics, effectiveTime, isPreviewClip],
  );
  const lineProgress = useMemo(
    () =>
      isPreviewClip
        ? 0
        : getLineProgress(lyrics, activeIndex, effectiveTime, duration || track?.duration || 200),
    [lyrics, activeIndex, effectiveTime, duration, track?.duration, isPreviewClip],
  );

  // Smooth auto-scroll active lyric line on both desktop panel and mobile cover overlay
  useEffect(() => {
    if (!isOpen || tab !== 'lyrics' || isPreviewClip || !showLyricsOverlay) return;
    activeLineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    mobileActiveLineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeIndex, isOpen, tab, isPreviewClip, showLyricsOverlay]);

  // Karaoke mic cleanup
  useEffect(() => {
    if (!isOpen && micActive) {
      stopMic();
    }
    return () => stopMic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  function stopMic() {
    if (micRafRef.current) window.cancelAnimationFrame(micRafRef.current);
    micRafRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    if (micCtxRef.current) void micCtxRef.current.close();
    micCtxRef.current = null;
    setMicActive(false);
    setMicLevel(0);
  }

  async function toggleMic() {
    if (micActive) {
      stopMic();
      return;
    }
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone access is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      micStreamRef.current = stream;
      micCtxRef.current = ctx;
      setMicActive(true);

      const sample = () => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 1) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / buf.length);
        setMicLevel(Math.min(1, rms * 3.8));
        micRafRef.current = window.requestAnimationFrame(sample);
      };
      sample();
    } catch {
      setMicError('Microphone permission was denied.');
    }
  }

  if (!isOpen || !track) return null;

  const totalDur = duration || track.duration || 200;
  const activeLine = activeIndex >= 0 ? lyrics[activeIndex] : null;
  const nextLine = activeIndex + 1 < lyrics.length ? lyrics[activeIndex + 1] : null;
  const activeTranslation =
    activeIndex >= 0 && translations && translations[activeIndex] ? translations[activeIndex] : null;

  const isVisualizerFullscreen = tab === 'visualizer';
  const fsActive = isNativeFullscreen || isImmersiveChrome;

  return (
    <div
      ref={overlayRootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Now playing ${track.title} by ${track.artist}`}
      className="fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden bg-[#050507] flex flex-col animate-enter"
    >
      {/* Top Bar: Floating transparent glass over full-screen visualizer, docked otherwise */}
      <div
        className={`flex items-center justify-between gap-1.5 sm:gap-3 px-3 sm:px-8 py-3 sm:py-3.5 shrink-0 transition-all ${
          isVisualizerFullscreen
            ? 'absolute top-0 inset-x-0 z-30 bg-gradient-to-b from-[#040406]/82 via-[#040406]/40 to-transparent'
            : 'border-b border-white/[0.06]'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Go back"
          data-testid="now-playing-back"
          className="w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center rounded-full text-zinc-200 hover:text-white hover:bg-white/[0.1] transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        {/* Segmented stage switch */}
        <div
          role="tablist"
          aria-label="Now playing view"
          className="flex items-center gap-0.5 sm:gap-1 p-1 rounded-full bg-white/[0.06] border border-white/[0.12]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'lyrics'}
            onClick={() => setTab('lyrics')}
            className={`px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
              tab === 'lyrics' ? 'bg-white text-black font-semibold' : 'text-zinc-300 hover:text-white'
            }`}
          >
            Lyrics
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'karaoke'}
            onClick={() => setTab('karaoke')}
            className={`px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
              tab === 'karaoke' ? 'bg-white text-black font-semibold' : 'text-zinc-300 hover:text-white'
            }`}
          >
            Karaoke
          </button>
          <button
            type="button"
            role="tab"
            data-testid="tab-visualizer"
            aria-selected={tab === 'visualizer'}
            onClick={() => setTab('visualizer')}
            className={`px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
              tab === 'visualizer' ? 'bg-white text-black font-semibold' : 'text-zinc-300 hover:text-white'
            }`}
          >
            Visualizer
          </button>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {isVisualizerFullscreen && (
            <button
              type="button"
              data-testid="toggle-visualizer-fullscreen"
              onClick={() => void toggleVisualizerFullscreen()}
              aria-label={fsActive ? 'Exit full screen visualizer' : 'Enter full screen visualizer'}
              title={fsActive ? 'Exit Full Screen' : 'Full Screen'}
              className="w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center rounded-xl bg-[#0A101D]/75 border border-white/20 text-white hover:bg-white/[0.16] transition-colors"
            >
              {fsActive ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenStudio}
            aria-label="Open equalizer and audio studio"
            className="w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.1] transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* VISUALIZER TAB: Edge-to-edge full-screen Chrome & Glassmorphism smooth loop visualizer */}
      {tab === 'visualizer' ? (
        <div className="relative flex-1 min-h-0 w-full h-full">
          <InteractiveGradientVisualizer
            track={track}
            engine={engine}
            isPlaying={isPlaying}
            activeLine={activeLine}
            isOpen={isOpen}
            fullScreen
          />

          {/* Floating frosted glass transport dock */}
          <div className="absolute bottom-3 sm:bottom-4 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-2xl z-30 rounded-2xl bg-[#080C15]/68 backdrop-blur-2xl border border-white/20 px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col gap-2 shadow-2xl">
            <div className="flex items-center justify-between gap-2 sm:gap-3">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                <VinylTurntable track={track} isPlaying={isPlaying} variant="mini" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-white truncate">{track.title}</p>
                  <p className="text-[11px] sm:text-xs text-slate-200/80 truncate">{track.artist}</p>
                </div>
              </div>

              <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Previous track"
                  className="w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center rounded-full text-slate-200 hover:text-white hover:bg-white/[0.1] transition-colors"
                >
                  <SkipBack className="w-4 h-4 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center rounded-full bg-white/90 hover:bg-white text-[#06090F] shadow-lg transition-transform active:scale-95"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next track"
                  className="w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center rounded-full text-slate-200 hover:text-white hover:bg-white/[0.1] transition-colors"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={onToggleLike}
                  aria-label={isLiked ? 'Unlike song' : 'Like song'}
                  aria-pressed={isLiked}
                  className={`w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl transition-colors ${
                    isLiked ? 'text-[var(--accent-text)]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isLiked ? 'fill-[var(--accent)]' : ''}`} />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[11px] text-slate-300 tabular-nums w-9 text-right">
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={totalDur}
                step={0.5}
                value={Math.min(currentTime, totalDur)}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Seek playback position"
                style={{
                  '--pct': `${totalDur > 0 ? Math.min(100, (currentTime / totalDur) * 100) : 0}%`,
                } as CSSProperties}
                className="zimba-range flex-1"
              />
              <span className="font-mono text-[11px] text-slate-300 tabular-nums w-9">
                {formatTime(totalDur)}
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* LYRICS & KARAOKE SPLIT STAGE */
        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 w-full max-w-7xl mx-auto gap-5 lg:gap-8 px-5 sm:px-8 lg:px-10 py-4 sm:py-6 items-center">
          {/* Left: Spinning Vinyl Turntable + Mobile Blurred-Cover Lyrics Overlay + Transport */}
          <div
            className={`lg:col-span-5 flex flex-col items-center lg:items-start min-h-0 ${
              tab === 'karaoke' ? 'order-2 lg:order-1' : ''
            }`}
          >
            {/* Vinyl Cover Card (hidden on mobile Karaoke so the big sweeping lyrics stage stays front-and-center) */}
            <div
              className={`relative w-full max-w-[330px] sm:max-w-[360px] aspect-square rounded-2xl overflow-hidden border border-white/[0.1] ${
                tab === 'karaoke' ? 'hidden lg:block' : 'block'
              }`}
            >
              <VinylTurntable
                track={track}
                isPlaying={isPlaying}
                variant="stage"
                blurred={tab === 'lyrics' && showLyricsOverlay}
                blurMobileOnly
                hideToggleOnMobile={tab === 'lyrics' && showLyricsOverlay}
              />

              {/* MOBILE BLURRED-COVER SYNCED LYRICS OVERLAY */}
              {tab === 'lyrics' && showLyricsOverlay && (
                <div
                  data-testid="mobile-cover-lyrics"
                  className="lg:hidden absolute inset-x-0 top-0 bottom-14 z-20 flex flex-col bg-[#050507]/68 backdrop-blur-md px-5 pt-4 pb-4 overflow-y-auto no-scrollbar"
                  style={{
                    WebkitMaskImage:
                      'linear-gradient(to bottom, transparent 0%, black 8%, black 88%, transparent 100%)',
                    maskImage:
                      'linear-gradient(to bottom, transparent 0%, black 8%, black 88%, transparent 100%)',
                  }}
                >
                  {lyricsLoading ? (
                    <div className="my-auto space-y-3">
                      {[75, 58, 86, 64].map((w, idx) => (
                        <div
                          key={idx}
                          className="h-5 rounded-lg bg-white/10 animate-pulse mx-auto"
                          style={{ width: `${w}%` }}
                        />
                      ))}
                    </div>
                  ) : lyrics.length === 0 ? (
                    <div className="my-auto text-center space-y-1.5">
                      <Waves className="w-6 h-6 text-slate-300 mx-auto" />
                      <p className="text-sm font-medium text-white">
                        {lyricsError || 'Instrumental or lyrics unavailable.'}
                      </p>
                      <p className="text-[11px] text-slate-300">
                        Tap Lyrics: Off below to view the 3D hologram player.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3 my-auto py-2">
                      {lyrics.map((line, idx) => {
                        const isActive = idx === activeIndex;
                        const isPast = idx < activeIndex;
                        const translated = translations?.[idx];
                        return (
                          <button
                            key={`mob-lyr-${line.time}-${idx}`}
                            ref={isActive ? mobileActiveLineRef : undefined}
                            type="button"
                            onClick={() => onSeek(computeSeekTimeForLyric(line.time, backend, lyricDelaySec))}
                            className={`block w-full text-center transition-all duration-200 ${
                              isActive
                                ? 'text-white scale-[1.03]'
                                : isPreviewClip
                                  ? 'text-slate-100/90'
                                  : isPast
                                    ? 'text-slate-300/55'
                                    : 'text-slate-200/75'
                            }`}
                          >
                            <span
                              className={`font-display block leading-snug ${
                                isActive ? 'text-lg font-semibold text-white drop-shadow' : 'text-sm font-medium'
                              }`}
                            >
                              {line.text}
                            </span>
                            {translated && translated !== line.text && (
                              <span
                                className={`block mt-0.5 text-xs ${
                                  isActive ? 'text-[#A4A7FA]' : 'text-slate-300/60'
                                }`}
                              >
                                {translated}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Lyrics On / Off Toggle Button (replaces removed YouTube Video button) */}
              {tab === 'lyrics' && (
                <button
                  type="button"
                  data-testid="toggle-lyrics-overlay"
                  onClick={() => setShowLyricsOverlay((v) => !v)}
                  aria-pressed={showLyricsOverlay}
                  aria-label={showLyricsOverlay ? 'Turn lyrics off' : 'Turn lyrics on'}
                  className="absolute bottom-3 right-3 z-30 inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] text-xs font-medium rounded-full bg-[#050507]/85 backdrop-blur-md border border-white/20 text-white hover:bg-white hover:text-black transition-colors whitespace-nowrap"
                >
                  <Languages className="w-3.5 h-3.5 opacity-80" />
                  <span>{showLyricsOverlay ? 'Lyrics: On' : 'Lyrics: Off'}</span>
                </button>
              )}
            </div>

            {/* Metadata + Scrubber + Transport */}
            <div className="w-full max-w-[360px] mt-4 lg:mt-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {tab === 'karaoke' && (
                    <VinylTurntable track={track} isPlaying={isPlaying} variant="mini" className="lg:hidden" />
                  )}
                  <div className="min-w-0">
                    <h2 className="font-display text-xl sm:text-2xl font-semibold text-white truncate">
                      {track.title}
                    </h2>
                    <p className="text-sm text-slate-300 truncate mt-0.5">{track.artist}</p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mt-1">
                      <HiResBadge
                        format={track.format}
                        bitrateLabel={track.bitrateLabel}
                        size="sm"
                        onClick={onOpenStudio}
                      />
                      <span>{track.bitrateLabel || 'YouTube Stream'}</span>
                      {track.genre && <span>· {track.genre}</span>}
                      {track.bpm && <span>· {track.bpm} BPM</span>}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleLike}
                  aria-label={isLiked ? 'Unlike song' : 'Like song'}
                  aria-pressed={isLiked}
                  className={`w-10 h-10 flex items-center justify-center rounded-xl shrink-0 transition-colors ${
                    isLiked ? 'text-[var(--accent-text)]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Heart className={`w-5 h-5 ${isLiked ? 'fill-[var(--accent)]' : ''}`} />
                </button>
              </div>

              {sweetheartStatus && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-rose-300">
                  <Heart className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>{sweetheartStatus}</span>
                </p>
              )}

              {statusMessage && (
                <p className="mt-2.5 text-xs text-amber-300/90 leading-relaxed">{statusMessage}</p>
              )}

              {/* Scrubber */}
              <div className="mt-4">
                <input
                  type="range"
                  min={0}
                  max={totalDur}
                  step={0.5}
                  value={Math.min(currentTime, totalDur)}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Seek playback position"
                  style={{
                    '--pct': `${totalDur > 0 ? Math.min(100, (currentTime / totalDur) * 100) : 0}%`,
                  } as CSSProperties}
                  className="zimba-range w-full"
                />
                <div className="flex justify-between font-mono text-[11px] text-slate-400 mt-1.5 tabular-nums">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(totalDur)}</span>
                </div>
              </div>

              {/* Transport */}
              <div className="mt-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={onDownload}
                  aria-label={isOffline ? 'Saved offline' : 'Save for offline'}
                  className={`w-11 h-11 flex items-center justify-center rounded-xl transition-colors ${
                    isOffline ? 'text-[var(--accent-text)]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Download className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={onPrev}
                    aria-label="Previous track"
                    className="w-11 h-11 flex items-center justify-center rounded-full text-slate-200 hover:text-white hover:bg-white/[0.07] transition-colors"
                  >
                    <SkipBack className="w-5 h-5 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-14 h-14 flex items-center justify-center rounded-full bg-white hover:bg-zinc-200 text-black transition-transform active:scale-95"
                  >
                    {isPlaying ? (
                      <Pause className="w-6 h-6 fill-current" />
                    ) : (
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onNext}
                    aria-label="Next track"
                    className="w-11 h-11 flex items-center justify-center rounded-full text-slate-200 hover:text-white hover:bg-white/[0.07] transition-colors"
                  >
                    <SkipForward className="w-5 h-5 fill-current" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onShare}
                  aria-label="Share to story"
                  className="w-11 h-11 flex items-center justify-center rounded-xl text-slate-400 hover:text-white transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>

              {/* Mobile quick translation selector under transport when Lyrics overlay is on */}
              {tab === 'lyrics' && showLyricsOverlay && (
                <div className="lg:hidden mt-3 pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Languages className="w-3.5 h-3.5 text-[#A4A7FA]" />
                    <select
                      aria-label="Mobile live translation language"
                      value={prefs.translationLang}
                      onChange={(e) => onChangeTranslationLang(e.target.value)}
                      className="text-xs bg-white/[0.06] border border-white/10 rounded-lg px-2 py-1 text-white focus:border-[#6E71D8] focus:outline-none"
                    >
                      {TRANSLATION_LANGUAGES.map((lang) => (
                        <option key={lang} value={lang} className="bg-[#090A14] text-white">
                          {lang === 'Off' ? 'Translate: Off' : lang}
                        </option>
                      ))}
                    </select>
                  </div>
                  {translating && <span className="text-[11px] text-[#A4A7FA]">Translating...</span>}
                </div>
              )}
            </div>
          </div>

          {/* Right: Desktop Lyrics Panel or Mobile/Desktop Karaoke Stage */}
          <div
            className={`lg:col-span-7 flex-col min-h-0 ${
              tab === 'lyrics'
                ? 'hidden lg:flex h-[72vh]'
                : 'order-1 lg:order-2 flex h-[48vh] min-h-[260px] lg:h-[72vh]'
            }`}
          >
            {/* Translation & Karaoke toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.06] shrink-0">
              <div className="flex items-center gap-2">
                <Languages className="w-4 h-4 text-[#A4A7FA]" />
                <label htmlFor="lyric-translate-select" className="text-xs text-slate-400">
                  Live translation
                </label>
                <select
                  id="lyric-translate-select"
                  value={prefs.translationLang}
                  onChange={(e) => onChangeTranslationLang(e.target.value)}
                  className="text-xs bg-white/[0.06] border border-white/10 rounded-lg px-2.5 py-1.5 text-white focus:border-[#6E71D8] focus:outline-none"
                >
                  {TRANSLATION_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang} className="bg-[#090A14] text-white">
                      {lang}
                    </option>
                  ))}
                </select>
                {translating && <span className="text-xs text-[#A4A7FA]">Translating...</span>}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {lyrics.length > 0 && lyricsIsSynced && !isPreviewClip && onChangeLyricDelay && (
                  <div
                    role="group"
                    aria-label="Adjust lyric sync timing"
                    className="inline-flex items-center rounded-lg bg-white/[0.04] border border-white/10"
                  >
                    <button
                      type="button"
                      onClick={() => onChangeLyricDelay(-0.2)}
                      aria-label="Shift lyrics earlier by 0.2 seconds"
                      title="Lyrics earlier (-0.2s)"
                      className="px-2 py-1.5 text-slate-300 hover:text-white hover:bg-white/[0.06] rounded-l-lg transition-colors"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLyricDelay('reset')}
                      aria-label={`Lyric sync offset ${formatLyricDelay(lyricDelaySec)}, click to reset`}
                      title="Reset lyric sync"
                      className={`px-2 py-1 text-[11px] font-mono tabular-nums whitespace-nowrap transition-colors ${
                        Math.abs(lyricDelaySec) >= 0.05
                          ? 'text-[#A4A7FA]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Sync {formatLyricDelay(lyricDelaySec)}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLyricDelay(0.2)}
                      aria-label="Delay lyrics later by 0.2 seconds"
                      title="Lyrics later (+0.2s)"
                      className="px-2 py-1.5 text-slate-300 hover:text-white hover:bg-white/[0.06] rounded-r-lg transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {tab === 'karaoke' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onToggleVocalReduce()}
                      aria-pressed={prefs.karaokeVocalReduce}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-full border transition-colors ${
                        prefs.karaokeVocalReduce
                          ? 'bg-white text-black border-white font-semibold'
                          : 'bg-white/[0.05] border-white/15 text-zinc-300 hover:text-white'
                      }`}
                    >
                      {prefs.karaokeVocalReduce ? 'Vocal reduce: On' : 'Vocal reduce: Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleMic()}
                      aria-pressed={micActive}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full border transition-colors ${
                        micActive
                          ? 'bg-white text-black border-white font-semibold'
                          : 'bg-white/[0.05] border-white/15 text-zinc-300 hover:text-white'
                      }`}
                    >
                      {micActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                      <span>{micActive ? 'Mic live' : 'Enable mic'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {isPreviewClip && lyrics.length > 0 && (
              <p className="text-xs text-slate-400 mt-2 shrink-0">
                Playing 30s preview clip — full song lyrics shown below without live timestamp tracking.
              </p>
            )}
            {!isPreviewClip && !lyricsIsSynced && lyrics.length > 0 && (
              <p className="text-xs text-slate-400 mt-2 shrink-0">
                Estimated pacing — exact timestamps are not available for this track yet.
              </p>
            )}
            {translationError && <p className="text-xs text-rose-300 mt-2 shrink-0">{translationError}</p>}
            {micError && <p className="text-xs text-rose-300 mt-2 shrink-0">{micError}</p>}

            {/* DESKTOP LYRICS PANEL */}
            {tab === 'lyrics' && (
              <div className="flex-1 overflow-y-auto zimba-scroll py-6 pr-2 space-y-5">
                {!showLyricsOverlay ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-3">
                    <Waves className="w-8 h-8 text-slate-600" />
                    <p className="text-base font-medium text-slate-200">Lyrics are currently off.</p>
                    <button
                      type="button"
                      onClick={() => setShowLyricsOverlay(true)}
                      className="px-5 py-2 text-xs font-semibold rounded-full bg-white hover:bg-zinc-200 text-black transition-colors"
                    >
                      Turn Lyrics On
                    </button>
                  </div>
                ) : lyricsLoading ? (
                  <div className="space-y-4 py-12">
                    {[72, 54, 84, 60, 76, 48].map((w, idx) => (
                      <div
                        key={idx}
                        className="h-7 rounded-lg bg-white/[0.05] animate-pulse"
                        style={{ width: `${w}%` }}
                      />
                    ))}
                  </div>
                ) : lyrics.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6">
                    <Waves className="w-8 h-8 text-slate-600 mb-3" />
                    <p className="text-base font-medium text-slate-200">
                      {lyricsError || 'Instrumental or lyrics unavailable for this track.'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1.5 max-w-sm">
                      Try switching to the Visualizer tab or picking a track from the Karaoke Spotlight playlist.
                    </p>
                  </div>
                ) : (
                  lyrics.map((line, idx) => {
                    const isActive = idx === activeIndex;
                    const isPast = idx < activeIndex;
                    const translated = translations?.[idx];
                    return (
                      <button
                        key={`${line.time}-${idx}`}
                        ref={isActive ? activeLineRef : undefined}
                        type="button"
                        onClick={() => onSeek(computeSeekTimeForLyric(line.time, backend, lyricDelaySec))}
                        className={`block w-full text-left transition-all duration-200 ${
                          isActive
                            ? 'text-white scale-[1.01] origin-left'
                            : isPreviewClip
                              ? 'text-slate-200 hover:text-white'
                              : isPast
                                ? 'text-slate-500 hover:text-slate-300'
                                : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span
                          className={`font-display block leading-snug ${
                            isActive
                              ? 'text-2xl sm:text-3xl font-semibold text-white'
                              : 'text-xl sm:text-2xl font-medium'
                          }`}
                        >
                          {line.text}
                        </span>
                        {translated && translated !== line.text && (
                          <span
                            className={`block mt-1 text-sm sm:text-base ${
                              isActive ? 'text-[#A4A7FA]' : 'text-slate-500'
                            }`}
                          >
                            {translated}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {/* KARAOKE TAB */}
            {tab === 'karaoke' && (
              <div className="flex-1 min-h-0 flex flex-col justify-between gap-4 py-4">
                <div className="flex-1 flex flex-col items-center justify-center text-center px-2 sm:px-4 min-h-0">
                  {backend === 'youtube' && prefs.karaokeVocalReduce && (
                    <p className="text-xs text-slate-400 mb-4 max-w-lg">
                      Note: vocal reduction applies to local audio files; synced singing lyrics remain live for streams.
                    </p>
                  )}

                  {lyrics.length === 0 ? (
                    <p className="font-display text-xl sm:text-2xl text-slate-300">
                      {lyricsLoading
                        ? 'Loading karaoke cues...'
                        : 'No timed lyrics available for karaoke on this song.'}
                    </p>
                  ) : (
                    <div className="max-w-2xl w-full space-y-4 sm:space-y-6">
                      {activeIndex >= 0 && lyrics[activeIndex - 1] && (
                        <p className="font-display text-base sm:text-xl text-slate-500 truncate">
                          {lyrics[activeIndex - 1].text}
                        </p>
                      )}

                      {/* Sweeping active karaoke line */}
                      <div className="space-y-2">
                        <p
                          className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold leading-tight bg-clip-text text-transparent"
                          style={{
                            backgroundImage: `linear-gradient(90deg, #FFFFFF 0%, #6E71D8 ${Math.round(
                              lineProgress * 100,
                            )}%, rgba(226,232,240,0.72) ${Math.round(
                              lineProgress * 100 + 2,
                            )}%, rgba(226,232,240,0.72) 100%)`,
                          }}
                        >
                          {activeLine ? activeLine.text : lyrics[0].text}
                        </p>
                        {activeTranslation && activeTranslation !== activeLine?.text && (
                          <p className="text-sm sm:text-lg text-[#A4A7FA]/90">{activeTranslation}</p>
                        )}
                      </div>

                      {nextLine && (
                        <p className="font-display text-base sm:text-xl text-slate-400/80">
                          Up next: {nextLine.text}
                        </p>
                      )}
                    </div>
                  )}

                  {micActive && (
                    <div className="mt-5 w-56">
                      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span>Mic input level</span>
                        <span className="font-mono tabular-nums">{Math.round(micLevel * 100)}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#6E71D8] rounded-full transition-transform duration-75 origin-left"
                          style={{ transform: `scaleX(${Math.max(0.03, micLevel)})` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="h-24 shrink-0">
                  <InteractiveGradientVisualizer
                    track={track}
                    engine={engine}
                    isPlaying={isPlaying}
                    activeLine={null}
                    isOpen={isOpen}
                    compact
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
