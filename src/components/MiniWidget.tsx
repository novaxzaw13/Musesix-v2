import { Maximize2, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import type { Track } from '../types';
import { EqBarsIcon } from './AnimatedIcons';
import { Artwork } from './Artwork';
import { HiResBadge } from './HiResBadge';

interface MiniWidgetProps {
  track: Track | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onExpand: () => void;
  onClose: () => void;
}

export function MiniWidget({
  track,
  isPlaying,
  onTogglePlay,
  onNext,
  onPrev,
  onExpand,
  onClose,
}: MiniWidgetProps) {
  if (!track) return null;

  return (
    <div
      role="region"
      aria-label="Quick playback mini widget"
      className="hidden md:flex fixed bottom-24 right-5 z-40 w-[300px] glass-player border rounded-2xl p-2.5 items-center gap-2.5 shadow-2xl shadow-black/50 animate-enter"
    >
      <Artwork
        src={track.artwork}
        crop={track.artworkCrop}
        palette={track.artworkPalette}
        motif={track.artworkMotif}
        title={track.title}
        alt={track.title}
        className="w-11 h-11"
        rounded="rounded-lg"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 min-w-0">
          {isPlaying && <EqBarsIcon playing className="w-3 h-3 text-[var(--accent-text)] shrink-0" />}
          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{track.title}</p>
          <HiResBadge format={track.format} bitrateLabel={track.bitrateLabel} compact size="xs" />
        </div>
        <p className="text-[11px] text-[var(--text-secondary)] truncate">{track.artist}</p>
      </div>
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous track in mini widget"
          className="w-7 h-7 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          <SkipBack className="w-3.5 h-3.5 fill-current" />
        </button>
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause in mini widget' : 'Play in mini widget'}
          className="w-8 h-8 flex items-center justify-center rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] transition-colors"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
        </button>
        <button
          type="button"
          onClick={onNext}
          aria-label="Next track in mini widget"
          className="w-7 h-7 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          <SkipForward className="w-3.5 h-3.5 fill-current" />
        </button>
        <button
          type="button"
          onClick={onExpand}
          aria-label="Expand now playing"
          className="w-7 h-7 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <Maximize2 className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close mini widget"
          className="w-7 h-7 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
