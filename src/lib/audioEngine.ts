import { EQ_FREQUENCIES } from '../data/catalog';
import type { AudioPreferences, Track } from '../types';
import { getOfflineBlob } from './offlineDb';
import { safeUrl } from '../utils/audioMath';
import { createSilentKeepAliveWavDataUrl } from '../utils/mediaSession';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement,
        options: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number }) => void;
            onError?: (e: { data: number }) => void;
          };
        },
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  loadVideoById: (id: string) => void;
  cueVideoById: (id: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

export type ActiveBackend = 'idle' | 'youtube' | 'audio' | 'clock';

export interface EngineCallbacks {
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onEnded: () => void;
  onStatus: (message: string | null, backend: ActiveBackend) => void;
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('YouTube API load timed out')), 7000);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout);
      if (prev) prev();
      resolve();
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timeout);
      reject(new Error('YouTube API script blocked'));
    };
    document.head.appendChild(script);
  });
  return ytApiPromise;
}

export class ZimbaAudioEngine {
  private callbacks: EngineCallbacks;
  private audioEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private bassFilter: BiquadFilterNode | null = null;
  private vocalFilter: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private karaokeGain: GainNode | null = null;
  private spatialDelay: DelayNode | null = null;
  private spatialWet: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(64));
  private activeObjectUrl: string | null = null;
  private keepAliveEl: HTMLAudioElement | null = null;
  private onVisibilityChange: (() => void) | null = null;

  private ytHost: HTMLElement | null = null;
  private ytPlayer: YTPlayerInstance | null = null;
  private ytReady = false;
  private ytPendingVideoId: string | null = null;
  private ytPendingPlay = false;
  private ytStallTimer: number | null = null;
  private triedYtIds = new Set<string>();
  private loadSeq = 0;
  private offlineMode = false;

  private backend: ActiveBackend = 'idle';
  private currentTrack: Track | null = null;
  private baseVolume = 0.8;
  private fadeMultiplier = 1;
  private isPlaying = false;
  private clockTime = 0;
  private clockDuration = 200;
  private clockLastTick = 0;
  private tickTimer: number | null = null;
  private prefs: AudioPreferences | null = null;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    if (typeof window !== 'undefined') {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = 'anonymous';
      this.audioEl.preload = 'auto';
      this.audioEl.setAttribute('playsinline', 'true');
      this.audioEl.setAttribute('webkit-playsinline', 'true');

      // Hardware MediaSession keep-alive anchor for YouTube / background clock sessions
      try {
        const ka = new Audio(createSilentKeepAliveWavDataUrl());
        ka.loop = true;
        ka.volume = 0.01;
        ka.setAttribute('playsinline', 'true');
        ka.setAttribute('webkit-playsinline', 'true');
        this.keepAliveEl = ka;
      } catch {
        this.keepAliveEl = null;
      }

      this.onVisibilityChange = () => {
        if (this.isPlaying && this.audioCtx?.state === 'suspended') {
          void this.audioCtx.resume().catch(() => {});
        }
      };
      document.addEventListener('visibilitychange', this.onVisibilityChange);

      this.audioEl.addEventListener('ended', () => {
        if (this.backend === 'audio') {
          this.isPlaying = false;
          this.syncKeepAlive(false);
          this.callbacks.onPlayStateChange(false);
          this.callbacks.onEnded();
        }
      });
      this.audioEl.addEventListener('play', () => {
        if (this.backend === 'audio') {
          this.isPlaying = true;
          this.syncKeepAlive(false);
          this.callbacks.onPlayStateChange(true);
        }
      });
      this.audioEl.addEventListener('pause', () => {
        if (this.backend === 'audio') {
          this.isPlaying = false;
          this.syncKeepAlive(false);
          this.callbacks.onPlayStateChange(false);
        }
      });
      this.audioEl.addEventListener('error', () => {
        if (this.backend === 'audio' && this.currentTrack) {
          this.startClockFallback(
            this.currentTrack,
            this.isPlaying,
            'Direct audio stream could not be loaded (CORS or offline).',
          );
        }
      });
      this.startTickLoop();
    }
  }

  private syncKeepAlive(shouldAnchor: boolean) {
    if (!this.keepAliveEl) return;
    if (shouldAnchor) {
      if (this.keepAliveEl.paused) {
        void this.keepAliveEl.play().catch(() => {
          // Autoplay guard before user gesture
        });
      }
    } else if (!this.keepAliveEl.paused) {
      this.keepAliveEl.pause();
    }
  }

  public attachYouTubeHost(el: HTMLElement | null) {
    if (!el || this.ytHost === el) return;
    this.ytHost = el;
    this.ensureYouTubePlayer().catch(() => {
      // YouTube unavailable — handled when a YouTube track is played
    });
  }

  private async ensureYouTubePlayer(): Promise<YTPlayerInstance> {
    if (this.ytPlayer && this.ytReady) return this.ytPlayer;
    await loadYouTubeIframeApi();
    if (!this.ytHost || !window.YT?.Player) {
      throw new Error('YouTube host unavailable');
    }
    if (this.ytPlayer) return this.ytPlayer;

    return await new Promise<YTPlayerInstance>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('YouTube player ready timeout')), 7000);
      const inner = document.createElement('div');
      inner.style.width = '100%';
      inner.style.height = '100%';
      this.ytHost!.innerHTML = '';
      this.ytHost!.appendChild(inner);

      this.ytPlayer = new window.YT!.Player(inner, {
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            window.clearTimeout(timeout);
            this.ytReady = true;
            e.target.setVolume(Math.round(this.baseVolume * this.fadeMultiplier * 100));
            if (this.ytPendingVideoId) {
              const id = this.ytPendingVideoId;
              const shouldPlay = this.ytPendingPlay;
              this.ytPendingVideoId = null;
              if (shouldPlay) e.target.loadVideoById(id);
              else e.target.cueVideoById(id);
            }
            resolve(e.target);
          },
          onStateChange: (e) => {
            if (this.backend !== 'youtube') return;
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;
            if (e.data === YTState.PLAYING) {
              this.clearYtStallTimer();
              this.isPlaying = true;
              this.syncKeepAlive(true);
              this.callbacks.onPlayStateChange(true);
              this.callbacks.onStatus(null, 'youtube');
            } else if (e.data === YTState.PAUSED) {
              this.clearYtStallTimer();
              this.isPlaying = false;
              this.syncKeepAlive(false);
              this.callbacks.onPlayStateChange(false);
            } else if (e.data === YTState.ENDED) {
              this.clearYtStallTimer();
              this.isPlaying = false;
              this.syncKeepAlive(false);
              this.callbacks.onPlayStateChange(false);
              this.callbacks.onEnded();
            }
          },
          onError: () => {
            this.clearYtStallTimer();
            if (this.backend !== 'youtube' || !this.currentTrack) return;
            void this.recoverYouTubeTrack(this.currentTrack, this.loadSeq, 'YouTube embed restricted');
          },
        },
      });
    });
  }

  private ensureWebAudioGraph() {
    if (this.audioCtx || !this.audioEl) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(this.audioEl);

    // 10-band EQ chain
    const filters = EQ_FREQUENCIES.map((freq, idx) => {
      const f = ctx.createBiquadFilter();
      f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
      f.frequency.value = freq;
      f.Q.value = 1.25;
      f.gain.value = 0;
      return f;
    });

    const bass = ctx.createBiquadFilter();
    bass.type = 'lowshelf';
    bass.frequency.value = 95;
    bass.gain.value = 0;

    const vocal = ctx.createBiquadFilter();
    vocal.type = 'peaking';
    vocal.frequency.value = 2400;
    vocal.Q.value = 1.0;
    vocal.gain.value = 0;

    // Karaoke vocal reduction via mid/side phase cancellation (L - R)
    const splitter = ctx.createChannelSplitter(2);
    const merger = ctx.createChannelMerger(2);
    const invertR = ctx.createGain();
    invertR.gain.value = -0.88;
    const dryGain = ctx.createGain();
    dryGain.gain.value = 1;
    const karaokeGain = ctx.createGain();
    karaokeGain.gain.value = 0;

    // Subtle spatial width widener (Haas delay on wet right channel)
    const spatialDelay = ctx.createDelay(0.05);
    spatialDelay.delayTime.value = 0.014;
    const spatialWet = ctx.createGain();
    spatialWet.gain.value = 0;

    const master = ctx.createGain();
    master.gain.value = this.baseVolume * this.fadeMultiplier;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.78;
    this.freqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    // Wire EQ chain
    let node: AudioNode = source;
    for (const f of filters) {
      node.connect(f);
      node = f;
    }
    node.connect(bass);
    bass.connect(vocal);

    // Dry path
    vocal.connect(dryGain);
    dryGain.connect(master);

    // Karaoke center-cancelled path
    vocal.connect(splitter);
    splitter.connect(merger, 0, 0);
    splitter.connect(invertR, 1);
    invertR.connect(merger, 0, 0);
    splitter.connect(merger, 1, 1);
    invertR.connect(merger, 0, 1);
    merger.connect(karaokeGain);
    karaokeGain.connect(master);

    // Spatial wet path
    vocal.connect(spatialDelay);
    spatialDelay.connect(spatialWet);
    spatialWet.connect(master);

    master.connect(analyser);
    analyser.connect(ctx.destination);

    this.audioCtx = ctx;
    this.sourceNode = source;
    this.eqFilters = filters;
    this.bassFilter = bass;
    this.vocalFilter = vocal;
    this.dryGain = dryGain;
    this.karaokeGain = karaokeGain;
    this.spatialDelay = spatialDelay;
    this.spatialWet = spatialWet;
    this.masterGain = master;
    this.analyser = analyser;

    if (this.prefs) this.applyPreferences(this.prefs);
  }

  public applyPreferences(prefs: AudioPreferences) {
    this.prefs = prefs;
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    this.eqFilters.forEach((f, idx) => {
      const db = Math.max(-12, Math.min(12, prefs.eqBands[idx] ?? 0));
      f.gain.setTargetAtTime(db, now, 0.04);
    });
    if (this.bassFilter) {
      this.bassFilter.gain.setTargetAtTime(prefs.bassEnhance ? 5.5 : 0, now, 0.05);
    }
    if (this.vocalFilter) {
      this.vocalFilter.gain.setTargetAtTime(prefs.vocalClarity ? 4.2 : 0, now, 0.05);
    }
    if (this.dryGain && this.karaokeGain) {
      this.dryGain.gain.setTargetAtTime(prefs.karaokeVocalReduce ? 0.14 : 1, now, 0.06);
      this.karaokeGain.gain.setTargetAtTime(prefs.karaokeVocalReduce ? 0.92 : 0, now, 0.06);
    }
    if (this.spatialWet && this.spatialDelay) {
      const depth = Math.max(0, Math.min(100, prefs.spatialDepth)) / 100;
      this.spatialDelay.delayTime.setTargetAtTime(0.008 + depth * 0.018, now, 0.05);
      this.spatialWet.gain.setTargetAtTime(prefs.spatialAudio ? 0.28 * depth + 0.12 : 0, now, 0.06);
    }
  }

  private applyEffectiveVolume() {
    const effective = Math.max(0, Math.min(1, this.baseVolume * this.fadeMultiplier));
    if (this.masterGain && this.audioCtx) {
      this.masterGain.gain.setTargetAtTime(effective, this.audioCtx.currentTime, 0.05);
    } else if (this.audioEl) {
      this.audioEl.volume = effective;
    }
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.setVolume(Math.round(effective * 100));
      } catch {
        // Ignore transient iframe state
      }
    }
  }

  public setVolume(volume: number) {
    this.baseVolume = Math.max(0, Math.min(1, volume));
    this.applyEffectiveVolume();
  }

  public setFadeMultiplier(multiplier: number) {
    this.fadeMultiplier = Math.max(0, Math.min(1, multiplier));
    this.applyEffectiveVolume();
  }

  private revokeObjectUrl() {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  }

  private clearYtStallTimer() {
    if (this.ytStallTimer !== null) {
      window.clearTimeout(this.ytStallTimer);
      this.ytStallTimer = null;
    }
  }

  private async recoverYouTubeTrack(track: Track, seq: number, reason: string) {
    if (seq !== this.loadSeq || this.currentTrack?.id !== track.id) return;

    // 1. Try curated/merged alternate official audio YouTube ID first
    const fallbackId = track.youtubeFallbackId;
    if (fallbackId && !this.triedYtIds.has(fallbackId) && this.ytPlayer && this.ytReady) {
      this.triedYtIds.add(fallbackId);
      this.callbacks.onStatus('Switching to alternate official audio stream...', 'youtube');
      try {
        this.ytPlayer.loadVideoById(fallbackId);
        this.armYtStallTimer(track, seq);
        return;
      } catch {
        // Continue to server resolve
      }
    }

    // 2. Ask server for another embeddable Official Audio stream (max 2 server retries per track)
    if (!this.offlineMode && this.triedYtIds.size < 3 && this.ytPlayer && this.ytReady) {
      try {
        const params = new URLSearchParams({
          track: track.title,
          artist: track.artist,
          duration: String(Math.round(track.duration || 180)),
          exclude: Array.from(this.triedYtIds).join(','),
        });
        const resp = await fetch(`/api/youtube/resolve?${params.toString()}`);
        if (seq !== this.loadSeq || this.currentTrack?.id !== track.id) return;
        if (resp.ok) {
          const data = (await resp.json()) as { youtubeId?: string };
          if (data.youtubeId && !this.triedYtIds.has(data.youtubeId)) {
            this.triedYtIds.add(data.youtubeId);
            this.callbacks.onStatus('Switching to alternate audio stream...', 'youtube');
            this.ytPlayer.loadVideoById(data.youtubeId);
            this.armYtStallTimer(track, seq);
            return;
          }
        }
      } catch {
        // Ignore network errors and fall through
      }
    }

    if (seq !== this.loadSeq || this.currentTrack?.id !== track.id) return;
    if (track.previewUrl) {
      await this.loadDirectAudio(track, track.previewUrl, true, `${reason} — playing preview stream.`);
    } else {
      this.startClockFallback(
        track,
        true,
        'YouTube playback is restricted in this browser. Import local FLAC/MP3 files for offline audio.',
      );
    }
  }

  private armYtStallTimer(track: Track, seq: number) {
    this.clearYtStallTimer();
    this.ytStallTimer = window.setTimeout(() => {
      if (seq !== this.loadSeq || this.backend !== 'youtube' || !this.isPlaying || this.currentTrack?.id !== track.id) return;
      try {
        const state = this.ytPlayer?.getPlayerState?.();
        const ct = this.ytPlayer?.getCurrentTime?.() || 0;
        const YTState = window.YT?.PlayerState;
        if (YTState && state === YTState.PLAYING && ct > 0.15) return;
      } catch {
        // Treat inaccessible state as stalled
      }
      void this.recoverYouTubeTrack(track, seq, 'YouTube took too long');
    }, 6500);
  }

  private stopAll() {
    this.clearYtStallTimer();
    this.syncKeepAlive(false);
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.pauseVideo();
      } catch {
        // Ignore
      }
    }
  }

  private startClockFallback(track: Track, autoPlay: boolean, statusMsg: string) {
    this.stopAll();
    this.backend = 'clock';
    this.clockTime = 0;
    this.clockDuration = Math.max(30, track.duration || 200);
    this.clockLastTick = performance.now();
    this.isPlaying = autoPlay;
    this.syncKeepAlive(autoPlay);
    this.callbacks.onStatus(statusMsg, 'clock');
    this.callbacks.onTimeUpdate(0, this.clockDuration);
    this.callbacks.onPlayStateChange(autoPlay);
  }

  private async loadDirectAudio(track: Track, url: string, autoPlay: boolean, statusMsg: string | null) {
    const validated = safeUrl(url, true);
    if (!validated || !this.audioEl) {
      this.startClockFallback(track, autoPlay, 'Invalid audio URL.');
      return;
    }
    this.stopAll();
    this.backend = 'audio';
    this.audioEl.src = validated;
    this.audioEl.load();
    this.callbacks.onStatus(statusMsg, 'audio');
    if (autoPlay) {
      try {
        this.ensureWebAudioGraph();
        if (this.audioCtx?.state === 'suspended') {
          await this.audioCtx.resume();
        }
        // Subtle fade-in for crossfade feel
        if (this.masterGain && this.audioCtx && this.prefs && this.prefs.crossfadeSec > 0) {
          const now = this.audioCtx.currentTime;
          const ramp = Math.min(2.2, this.prefs.crossfadeSec * 0.4);
          this.masterGain.gain.cancelScheduledValues(now);
          this.masterGain.gain.setValueAtTime(0.02, now);
          this.masterGain.gain.linearRampToValueAtTime(this.baseVolume * this.fadeMultiplier, now + ramp);
        }
        await this.audioEl.play();
        this.isPlaying = true;
        this.callbacks.onPlayStateChange(true);
      } catch {
        this.isPlaying = false;
        this.callbacks.onPlayStateChange(false);
        this.callbacks.onStatus('Tap play to start audio playback.', 'audio');
      }
    } else {
      this.isPlaying = false;
      this.callbacks.onPlayStateChange(false);
    }
  }

  public async loadTrack(track: Track, autoPlay = true, offlineMode = false) {
    const seq = ++this.loadSeq;
    this.offlineMode = offlineMode;
    this.currentTrack = track;
    this.triedYtIds.clear();
    this.revokeObjectUrl();

    // 1. Prefer real cached offline blob if available
    const blob = await getOfflineBlob(track.id);
    if (seq !== this.loadSeq) return;
    if (blob) {
      const objUrl = URL.createObjectURL(blob);
      this.activeObjectUrl = objUrl;
      await this.loadDirectAudio(
        track,
        objUrl,
        autoPlay,
        track.source === 'local' ? null : 'Playing from offline cache',
      );
      return;
    }

    // 2. Direct cloud URL
    if (track.source === 'cloud' && track.cloudUrl) {
      if (offlineMode) {
        this.startClockFallback(track, autoPlay, 'Offline mode active — download this track to play offline.');
        return;
      }
      await this.loadDirectAudio(track, track.cloudUrl, autoPlay, null);
      return;
    }

    // 3. Direct preview track
    if (track.source === 'preview' && track.previewUrl) {
      if (offlineMode) {
        this.startClockFallback(track, autoPlay, 'Offline mode active — stream unavailable offline.');
        return;
      }
      await this.loadDirectAudio(track, track.previewUrl, autoPlay, 'Playing 30s AAC preview');
      return;
    }

    // 4. YouTube free full-track streaming
    if (track.youtubeId) {
      if (offlineMode) {
        this.startClockFallback(
          track,
          autoPlay,
          'Offline mode active — YouTube streams require internet. Cached lyrics remain available.',
        );
        return;
      }
      this.stopAll();
      this.backend = 'youtube';
      this.triedYtIds.add(track.youtubeId);
      this.callbacks.onStatus(null, 'youtube');
      this.clockDuration = track.duration || 200;
      this.callbacks.onTimeUpdate(0, this.clockDuration);

      try {
        if (this.ytPlayer && this.ytReady) {
          if (autoPlay) {
            this.ytPlayer.loadVideoById(track.youtubeId);
            this.armYtStallTimer(track, seq);
          } else {
            this.ytPlayer.cueVideoById(track.youtubeId);
          }
          this.isPlaying = autoPlay;
          this.callbacks.onPlayStateChange(autoPlay);
        } else {
          this.ytPendingVideoId = track.youtubeId;
          this.ytPendingPlay = autoPlay;
          await this.ensureYouTubePlayer();
          if (seq !== this.loadSeq) return;
          if (autoPlay) this.armYtStallTimer(track, seq);
          this.isPlaying = autoPlay;
          this.callbacks.onPlayStateChange(autoPlay);
        }
      } catch {
        if (seq !== this.loadSeq) return;
        if (track.previewUrl) {
          await this.loadDirectAudio(track, track.previewUrl, autoPlay, 'Playing preview stream.');
        } else {
          this.startClockFallback(
            track,
            autoPlay,
            'YouTube player could not connect here — synced lyrics & controls remain active.',
          );
        }
      }
      return;
    }

    this.startClockFallback(track, autoPlay, 'No stream source attached yet — search or import local audio.');
  }

  public async play() {
    if (!this.currentTrack) return;
    if (this.backend === 'audio' && this.audioEl) {
      this.ensureWebAudioGraph();
      if (this.audioCtx?.state === 'suspended') await this.audioCtx.resume();
      await this.audioEl.play().catch(() => {
        this.callbacks.onStatus('Browser blocked autoplay — press play again.', 'audio');
      });
    } else if (this.backend === 'youtube' && this.ytPlayer && this.ytReady) {
      this.ytPlayer.playVideo();
      this.isPlaying = true;
      this.syncKeepAlive(true);
      this.callbacks.onPlayStateChange(true);
    } else if (this.backend === 'clock') {
      this.clockLastTick = performance.now();
      this.isPlaying = true;
      this.syncKeepAlive(true);
      this.callbacks.onPlayStateChange(true);
    } else {
      await this.loadTrack(this.currentTrack, true, false);
    }
  }

  public pause() {
    this.clearYtStallTimer();
    this.isPlaying = false;
    this.syncKeepAlive(false);
    if (this.backend === 'audio' && this.audioEl) {
      this.audioEl.pause();
    } else if (this.backend === 'youtube' && this.ytPlayer && this.ytReady) {
      this.ytPlayer.pauseVideo();
    }
    this.callbacks.onPlayStateChange(false);
  }

  public seek(seconds: number) {
    const safe = Math.max(0, seconds);
    if (this.backend === 'audio' && this.audioEl) {
      this.audioEl.currentTime = Math.min(safe, this.audioEl.duration || safe);
      this.callbacks.onTimeUpdate(this.audioEl.currentTime, this.audioEl.duration || this.clockDuration);
    } else if (this.backend === 'youtube' && this.ytPlayer && this.ytReady) {
      this.ytPlayer.seekTo(safe, true);
      this.callbacks.onTimeUpdate(safe, this.ytPlayer.getDuration() || this.clockDuration);
    } else if (this.backend === 'clock') {
      this.clockTime = Math.min(safe, this.clockDuration);
      this.clockLastTick = performance.now();
      this.callbacks.onTimeUpdate(this.clockTime, this.clockDuration);
    }
  }

  public getFrequencyData(out: number[], bpm = 120): void {
    const len = out.length;
    if (this.backend === 'audio' && this.analyser && this.isPlaying) {
      this.analyser.getByteFrequencyData(this.freqBuffer);
      const step = Math.max(1, Math.floor(this.freqBuffer.length / len));
      for (let i = 0; i < len; i += 1) {
        out[i] = this.freqBuffer[Math.min(this.freqBuffer.length - 1, i * step)] / 255;
      }
      return;
    }

    // For YouTube cross-origin iframes or paused state, synthesize a musical BPM-locked spectrum
    const t = performance.now() / 1000;
    if (!this.isPlaying) {
      for (let i = 0; i < len; i += 1) {
        const ratio = i / len;
        const breathe = 0.08 + 0.08 * (0.5 + 0.5 * Math.sin(t * 1.15 + ratio * Math.PI * 2.4));
        out[i] = breathe * (1 - ratio * 0.35);
      }
      return;
    }

    const beatHz = Math.max(0.9, Math.min(3.5, bpm / 60));
    const beatPhase = (t * beatHz) % 1;
    const barBeat = Math.floor(t * beatHz) % 4;
    // Kick punch on every beat (stronger on 1 & 3)
    const kick = Math.exp(-beatPhase * 8.5) * (barBeat === 0 || barBeat === 2 ? 1.0 : 0.72);
    // Snare / clap crack on beats 2 & 4
    const snare = barBeat === 1 || barBeat === 3 ? Math.exp(-beatPhase * 11) * 0.85 : 0;
    // Crisp 16th-note hi-hat sparkle
    const hatPhase = (t * beatHz * 4) % 1;
    const hat = Math.exp(-hatPhase * 16) * (0.45 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.7)));
    // Slow 8-bar swell for natural verse/chorus dynamics
    const swell = 0.76 + 0.24 * (0.5 + 0.5 * Math.sin((t * beatHz * Math.PI) / 16));

    for (let i = 0; i < len; i += 1) {
      const ratio = i / len;
      const bassMask = Math.exp(-ratio * 4.2);
      const midMask = Math.exp(-Math.pow((ratio - 0.38) / 0.24, 2));
      const highMask = Math.exp(-Math.pow((ratio - 0.8) / 0.26, 2));
      const melody = 0.5 + 0.5 * Math.sin(t * (2.2 + beatHz * 0.8) + ratio * 9.5);
      const shimmer = 0.5 + 0.5 * Math.sin(t * (5.4 + i * 0.19) - i * 0.55);
      const val =
        (0.11 +
          kick * 0.72 * bassMask +
          snare * 0.48 * midMask +
          melody * 0.32 * (midMask + bassMask * 0.35) +
          hat * 0.52 * highMask +
          shimmer * 0.16 * (1 - ratio * 0.25)) *
        swell;
      out[i] = Math.min(1, Math.max(0.06, val));
    }
  }

  public getBackend(): ActiveBackend {
    return this.backend;
  }

  private startTickLoop() {
    this.tickTimer = window.setInterval(() => {
      if (this.backend === 'audio' && this.audioEl && this.isPlaying) {
        const dur = Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : this.clockDuration;
        this.callbacks.onTimeUpdate(this.audioEl.currentTime, dur);
      } else if (this.backend === 'youtube' && this.ytPlayer && this.ytReady && this.isPlaying) {
        try {
          const YTState = window.YT?.PlayerState;
          const state = this.ytPlayer.getPlayerState?.();
          // Only advance lyric/scrubber time when YouTube is actively playing (not buffering/unstarted)
          if (YTState && state !== YTState.PLAYING) return;
          const ct = this.ytPlayer.getCurrentTime() || 0;
          const dur = this.ytPlayer.getDuration() || this.clockDuration;
          this.callbacks.onTimeUpdate(ct, dur);
        } catch {
          // Ignore transient
        }
      } else if (this.backend === 'clock' && this.isPlaying) {
        const now = performance.now();
        const delta = (now - this.clockLastTick) / 1000;
        this.clockLastTick = now;
        this.clockTime += delta;
        if (this.clockTime >= this.clockDuration) {
          this.clockTime = this.clockDuration;
          this.isPlaying = false;
          this.callbacks.onTimeUpdate(this.clockDuration, this.clockDuration);
          this.callbacks.onPlayStateChange(false);
          this.callbacks.onEnded();
        } else {
          this.callbacks.onTimeUpdate(this.clockTime, this.clockDuration);
        }
      }
    }, 100);
  }

  public destroy() {
    if (this.tickTimer !== null) window.clearInterval(this.tickTimer);
    if (this.onVisibilityChange) {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.stopAll();
    this.keepAliveEl = null;
    this.revokeObjectUrl();
    if (this.sourceNode) this.sourceNode.disconnect();
    if (this.audioCtx) void this.audioCtx.close();
    if (this.ytPlayer) {
      try {
        this.ytPlayer.destroy();
      } catch {
        // Ignore
      }
    }
  }
}
