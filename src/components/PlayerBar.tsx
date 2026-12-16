import type { CSSProperties } from 'react';
import {
  AudioWaveform,
  Heart,
  Home,
  Library,
  ListMusic,
  MessageSquare,
  Mic2,
  Moon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MainView, RepeatMode, RightPanelTab, Track } from '../types';
import { formatTime } from '../utils/audioMath';
import { EqBarsIcon } from './AnimatedIcons';
import { HiResBadge } from './HiResBadge';
import { VinylTurntable } from './VinylTurntable';

interface PlayerBarProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  isLiked: boolean;
  sleepRemainingSec: number | null;
  rightTab: RightPanelTab;
  activeView: MainView;
  onNavigate: (view: MainView) => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: () => void;
  onOpenNowPlaying: (tab?: 'lyrics' | 'karaoke' | 'visualizer') => void;
  onToggleRightTab: (tab: Exclude<RightPanelTab, null>) => void;
  onOpenStudio: () => void;
  onArtistClick?: (artistName: string) => void;
  sweetheartStatus?: string | null;
}

export function PlayerBar({
  track,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeat,
  isLiked,
  sleepRemainingSec,
  rightTab,
  activeView,
  onNavigate,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onOpenNowPlaying,
  onToggleRightTab,
  onOpenStudio,
  onArtistClick,
  sweetheartStatus,
}: PlayerBarProps) {
  const total = duration || track?.duration || 200;
  const pct = total > 0 ? Math.min(100, (currentTime / total) * 100) : 0;

  return (
    <>
      {/* DESKTOP DOCKED GLASS PLAYER */}
      <footer
        aria-label="Audio playback controls"
        className="hidden md:grid grid-cols-12 items-center gap-4 h-[80px] px-5 glass-player border-t shrink-0 z-30"
      >
        {/* Left: Track info */}
        <div className="col-span-4 lg:col-span-3 flex items-center gap-3 min-w-0">
          {track ? (
            <>
              <button
                type="button"
                onClick={() => onOpenNowPlaying('lyrics')}
                aria-label="Open full-screen lyrics and now playing"
                className="relative group shrink-0 rounded-full focus-visible:outline-none"
              >
                <VinylTurntable track={track} isPlaying={isPlaying} variant="compact" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenNowPlaying('lyrics')}
                    className="text-sm font-medium text-[var(--text-primary)] hover:text-[var(--accent-text)] truncate text-left transition-colors min-w-0"
                  >
                    {track.title}
                  </button>
                  <HiResBadge
                    format={track.format}
                    bitrateLabel={track.bitrateLabel}
                    size="xs"
                    onClick={onOpenStudio}
                  />
                </div>
                <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                  {sweetheartStatus ? (
                    <span className="inline-flex items-center gap-1 text-[var(--accent-text)] font-medium">
                      <Heart className="w-3 h-3 fill-current shrink-0" />
                      <span className="truncate">{sweetheartStatus}</span>
                    </span>
                  ) : onArtistClick ? (
                    <button
                      type="button"
                      onClick={() => onArtistClick(track.artist)}
                      className="hover:text-[var(--accent-text)] hover:underline text-left transition-colors"
                    >
                      {track.artist}
                    </button>
                  ) : (
                    <span>{track.artist}</span>
                  )}
                  {!sweetheartStatus && track.format && track.format !== 'YT' && track.format !== 'FLAC' && track.format !== 'ALAC' && (
                    <span className="text-[var(--accent-text)]"> · {track.format}</span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleLike}
                aria-label={isLiked ? 'Unlike current track' : 'Like current track'}
                aria-pressed={isLiked}
                className={`w-9 h-9 flex items-center justify-center rounded-lg shrink-0 transition-colors ${
                  isLiked ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isLiked ? 'fill-[var(--accent)] animate-heart-pop' : ''}`} />
              </button>
            </>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">Select a track to begin listening</p>
          )}
        </div>

        {/* Center: Transport + Scrubber */}
        <div className="col-span-4 lg:col-span-6 flex flex-col items-center justify-center max-w-xl w-full mx-auto">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              aria-pressed={shuffle}
              className={`w-8 h-8 flex items-center justify-center rounded-lg transition-colors ${
                shuffle ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Shuffle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={!track}
              aria-label={isPlaying ? 'Pause playback' : 'Play'}
              className="w-10 h-10 flex items-center justify-center rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] disabled:opacity-40 transition-transform active:scale-95 shadow-sm"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeat}`}
              className={`w-8 h-8 flex items-center justify-center rounded-lg transition-colors ${
                repeat !== 'off' ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
            </button>
          </div>

          <div className="w-full flex items-center gap-2.5 mt-1">
            <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums w-9 text-right">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={total}
              step={0.5}
              value={Math.min(currentTime, total)}
              onChange={(e) => onSeek(Number(e.target.value))}
              disabled={!track}
              aria-label="Playback progress"
              style={{ '--pct': `${pct}%` } as CSSProperties}
              className="zimba-range flex-1"
            />
            <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums w-9">
              {formatTime(total)}
            </span>
          </div>
        </div>

        {/* Right: Lyrics/Karaoke, Queue, Chat, Friends, EQ, Volume */}
        <div className="col-span-4 lg:col-span-3 flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => onOpenNowPlaying('visualizer')}
            disabled={!track}
            aria-label="Open music visualizer"
            title="Music Visualizer"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 transition-colors"
          >
            <AudioWaveform className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenNowPlaying('lyrics')}
            disabled={!track}
            aria-label="Open synced lyrics and karaoke"
            title="Lyrics & Karaoke"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 transition-colors"
          >
            <Mic2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onToggleRightTab('queue')}
            aria-label="Toggle playback queue"
            aria-pressed={rightTab === 'queue'}
            className={`w-9 h-9 flex items-center justify-center rounded-lg transition-colors ${
              rightTab === 'queue'
                ? 'text-[var(--accent-text)] bg-[var(--accent-soft)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            }`}
          >
            <ListMusic className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onToggleRightTab('chat')}
            aria-label="Toggle live listeners chat"
            aria-pressed={rightTab === 'chat'}
            className={`w-9 h-9 flex items-center justify-center rounded-lg transition-colors ${
              rightTab === 'chat'
                ? 'text-[var(--accent-text)] bg-[var(--accent-soft)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onToggleRightTab('friends')}
            aria-label="Toggle friend activity"
            aria-pressed={rightTab === 'friends'}
            className={`hidden xl:flex w-9 h-9 items-center justify-center rounded-lg transition-colors ${
              rightTab === 'friends'
                ? 'text-[var(--accent-text)] bg-[var(--accent-soft)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            }`}
          >
            <Users className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenStudio}
            aria-label="Open equalizer, sleep timer, and audio studio"
            className={`relative w-9 h-9 flex items-center justify-center rounded-lg transition-colors ${
              sleepRemainingSec !== null
                ? 'text-[var(--accent-text)] bg-[var(--accent-soft)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            }`}
          >
            {sleepRemainingSec !== null ? <Moon className="w-4 h-4" /> : <SlidersHorizontal className="w-4 h-4" />}
          </button>

          <div className="hidden lg:flex items-center gap-1.5 ml-1">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute volume' : 'Mute volume'}
              className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Volume"
              style={{ '--pct': `${Math.round((muted ? 0 : volume) * 100)}%` } as CSSProperties}
              className="zimba-range w-20"
            />
          </div>
        </div>
      </footer>

      {/* MOBILE COMPACT DOCK (108px total = ~12.8% of 844px viewport) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 glass-player border-t pb-safe">
        {track && (
          <div className="relative h-[52px] px-3 flex items-center gap-2.5 border-b border-[var(--border-subtle)]">
            {/* Thin progress hairline along top */}
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-[var(--border-hairline)]">
              <div className="h-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
            </div>
            <button
              type="button"
              onClick={() => onOpenNowPlaying('lyrics')}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
              aria-label={`Expand ${track.title}`}
            >
              <VinylTurntable track={track} isPlaying={isPlaying} variant="mini" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  {isPlaying && <EqBarsIcon playing className="w-3 h-3 text-[var(--accent-text)] shrink-0" />}
                  <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{track.title}</p>
                  <HiResBadge format={track.format} bitrateLabel={track.bitrateLabel} compact size="xs" />
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                  {sweetheartStatus || track.artist}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onOpenNowPlaying('karaoke')}
              aria-label="Open lyrics and karaoke"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--text-secondary)]"
            >
              <Mic2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--text-primary)]"
            >
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
            </button>
          </div>
        )}

        <nav aria-label="Primary mobile navigation" className="grid grid-cols-4 h-[56px]">
          {[
            { id: 'home' as MainView, label: 'Home', Icon: Home },
            { id: 'search' as MainView, label: 'Search', Icon: Search },
            { id: 'library' as MainView, label: 'Library', Icon: Library },
            { id: 'social' as MainView, label: 'Social', Icon: Users },
          ].map(({ id, label, Icon }) => {
            const active = activeView === id || (id === 'library' && activeView === 'playlist');
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                  active ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium">{label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
}
