import { Check, Download, Heart, ListPlus, Pause, Play, Share2, Trash2 } from 'lucide-react';
import type { Track } from '../types';
import { formatTime } from '../utils/audioMath';
import { EqBarsIcon } from './AnimatedIcons';
import { Artwork } from './Artwork';
import { HiResBadge } from './HiResBadge';

interface TrackRowProps {
  track: Track;
  index: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  isOffline: boolean;
  isDownloading?: boolean;
  showAlbum?: boolean;
  showAddedBy?: boolean;
  onPlay: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist?: (track: Track) => void;
  onShare?: (track: Track) => void;
  onRemove?: (track: Track) => void;
  onArtistClick?: (artistName: string) => void;
}

export function TrackRow({
  track,
  index,
  isCurrent,
  isPlaying,
  isLiked,
  isOffline,
  isDownloading = false,
  showAlbum = true,
  showAddedBy = false,
  onPlay,
  onToggleLike,
  onDownload,
  onAddToQueue,
  onAddToPlaylist,
  onShare,
  onRemove,
  onArtistClick,
}: TrackRowProps) {
  const isPcmWav = track.format === 'WAV';

  return (
    <div
      className={`group flex items-center gap-3 px-3 py-2 rounded-xl transition-colors ${
        isCurrent
          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
          : 'hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
      }`}
    >
      {/* Index / Play trigger */}
      <button
        type="button"
        onClick={() => onPlay(track)}
        aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title} by ${track.artist}`}
        className="w-8 h-8 flex items-center justify-center shrink-0 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
      >
        {isCurrent && isPlaying ? (
          <EqBarsIcon playing className="w-4 h-4 text-[var(--text-primary)]" />
        ) : isCurrent ? (
          <Play className="w-4 h-4 text-[var(--text-primary)] fill-current" />
        ) : (
          <>
            <span className="font-mono text-xs tabular-nums group-hover:hidden">{index + 1}</span>
            <Play className="w-4 h-4 hidden group-hover:block fill-current text-[var(--text-primary)]" />
          </>
        )}
      </button>

      {/* Artwork + Title + Clickable Artist */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onPlay(track)}
          aria-label={`Play ${track.title}`}
          className="shrink-0 rounded-md focus-visible:outline-none"
        >
          <Artwork
            src={track.artwork}
            crop={track.artworkCrop}
            palette={track.artworkPalette}
            motif={track.artworkMotif}
            title={track.title}
            alt={`${track.title} cover`}
            className="w-10 h-10"
            rounded="rounded-md"
          />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onPlay(track)}
              className={`text-sm font-medium truncate text-left hover:underline transition-colors ${
                isCurrent ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-primary)]'
              }`}
            >
              {track.title}
            </button>
            <HiResBadge format={track.format} bitrateLabel={track.bitrateLabel} size="xs" />
          </div>
          <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
            {onArtistClick ? (
              <button
                type="button"
                onClick={() => onArtistClick(track.artist)}
                aria-label={`Open profile for ${track.artist}`}
                className="hover:text-[var(--text-primary)] hover:underline transition-colors text-left"
              >
                {track.artist}
              </button>
            ) : (
              <span>{track.artist}</span>
            )}
            {track.genre && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{track.genre}</span>
              </>
            )}
            {isPcmWav && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-[var(--text-primary)] font-medium">{track.format}</span>
              </>
            )}
            {showAddedBy && track.addedByName && (
              <>
                <span aria-hidden="true"> · </span>
                <span>Added by {track.addedByName}</span>
              </>
            )}
          </p>
        </div>
      </div>

      {/* Album (desktop) */}
      {showAlbum && (
        <span className="hidden lg:block w-44 text-xs text-[var(--text-secondary)] truncate shrink-0">
          {track.album}
        </span>
      )}

      {/* Actions */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => onToggleLike(track)}
          aria-label={isLiked ? `Remove ${track.title} from liked songs` : `Like ${track.title}`}
          aria-pressed={isLiked}
          className={`w-9 h-9 flex items-center justify-center rounded-lg transition-colors ${
            isLiked
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 hover:text-[var(--text-primary)]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isLiked ? 'fill-[var(--cta-bg)] animate-heart-pop' : ''}`} />
        </button>

        <button
          type="button"
          onClick={() => onDownload(track)}
          disabled={isDownloading}
          aria-label={isOffline ? `Remove ${track.title} from offline downloads` : `Save ${track.title} for offline`}
          className={`hidden sm:flex w-9 h-9 items-center justify-center rounded-lg transition-colors ${
            isOffline
              ? 'text-[var(--accent-text)]'
              : 'text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--text-primary)]'
          }`}
        >
          {isOffline ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
        </button>

        {onAddToPlaylist && (
          <button
            type="button"
            onClick={() => onAddToPlaylist(track)}
            aria-label={`Add ${track.title} to playlist`}
            className="hidden md:flex w-9 h-9 items-center justify-center rounded-lg text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--text-primary)] transition-colors"
          >
            <ListPlus className="w-4 h-4" />
          </button>
        )}

        {onShare && (
          <button
            type="button"
            onClick={() => onShare(track)}
            aria-label={`Share ${track.title}`}
            className="hidden md:flex w-9 h-9 items-center justify-center rounded-lg text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--text-primary)] transition-colors"
          >
            <Share2 className="w-4 h-4" />
          </button>
        )}

        {onRemove && (
          <button
            type="button"
            onClick={() => onRemove(track)}
            aria-label={`Remove ${track.title} from playlist`}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[var(--text-muted)] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 hover:text-rose-500 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}

        {!onAddToPlaylist && (
          <button
            type="button"
            onClick={() => onAddToQueue(track)}
            aria-label={`Add ${track.title} to queue`}
            className="hidden sm:flex w-9 h-9 items-center justify-center rounded-lg text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--text-primary)] transition-colors"
          >
            <ListPlus className="w-4 h-4" />
          </button>
        )}

        {isCurrent && isPlaying ? (
          <button
            type="button"
            onClick={() => onPlay(track)}
            aria-label={`Pause ${track.title}`}
            className="hidden"
          >
            <Pause className="w-3 h-3" />
          </button>
        ) : null}

        <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums w-11 text-right pr-1">
          {formatTime(track.duration)}
        </span>
      </div>
    </div>
  );
}
