import { Check, Plus } from 'lucide-react';
import type { ArtistSeed } from '../types';
import { ArtistAvatar } from './ArtistAvatar';

interface ArtistProfileCardProps {
  artist: ArtistSeed;
  isFollowing?: boolean;
  onOpenProfile: (artistName: string) => void;
  onToggleFollow?: (artist: ArtistSeed) => void;
  compact?: boolean;
}

function formatFanBadge(fanCount?: number): string | null {
  if (!fanCount || fanCount <= 0) return null;
  if (fanCount >= 1_000_000) return `${(fanCount / 1_000_000).toFixed(1)}M fans`;
  if (fanCount >= 1_000) return `${Math.round(fanCount / 1_000)}K fans`;
  return `${fanCount} fans`;
}

export function ArtistProfileCard({
  artist,
  isFollowing,
  onOpenProfile,
  onToggleFollow,
  compact = false,
}: ArtistProfileCardProps) {
  const fans = formatFanBadge(artist.fanCount);

  return (
    <div
      className={`group relative rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] transition-colors duration-150 flex flex-col justify-between ${
        compact ? 'p-3 w-[160px] shrink-0 snap-start' : 'p-4 w-[180px] sm:w-[192px] shrink-0 snap-start'
      }`}
    >
      <button
        type="button"
        onClick={() => onOpenProfile(artist.name)}
        aria-label={`Open real artist profile for ${artist.name}`}
        className="flex flex-col items-center text-center w-full focus-visible:outline-none"
      >
        <ArtistAvatar
          artist={artist}
          sizeClass={compact ? 'w-16 h-16' : 'w-20 h-20 sm:w-22 sm:h-22'}
          initialsClass={compact ? 'text-base' : 'text-lg'}
        />

        <p className="mt-3 font-display text-sm sm:text-[15px] font-semibold text-[var(--text-primary)] truncate w-full transition-colors">
          {artist.name}
        </p>

        <p className="mt-0.5 text-xs text-[var(--text-secondary)] truncate w-full tabular-nums">
          {artist.genre}
          {fans ? ` · ${fans}` : artist.region ? ` · ${artist.region}` : ''}
        </p>
      </button>

      {onToggleFollow && (
        <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenProfile(artist.name)}
            className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
          >
            Top songs
          </button>
          <button
            type="button"
            onClick={() => onToggleFollow(artist)}
            aria-pressed={isFollowing}
            aria-label={isFollowing ? `Unfollow ${artist.name}` : `Follow ${artist.name}`}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-full transition-colors whitespace-nowrap ${
              isFollowing
                ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)]'
                : 'border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            }`}
          >
            {isFollowing ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            <span>{isFollowing ? 'Following' : 'Follow'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
