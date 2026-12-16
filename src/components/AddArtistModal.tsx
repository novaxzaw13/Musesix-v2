import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Plus, Search, UserCheck, X } from 'lucide-react';
import { SEED_ARTISTS } from '../data/catalog';
import type { ArtistSeed } from '../types';
import { buildArtistSeed, mergeArtists } from '../utils/artists';
import { ArtistAvatar } from './ArtistAvatar';

interface AddArtistModalProps {
  isOpen: boolean;
  favoriteArtists: string[];
  onClose: () => void;
  onToggleFavoriteArtist: (artist: ArtistSeed) => void;
  onOpenProfile: (artist: ArtistSeed) => void;
  onCacheArtist?: (artist: ArtistSeed) => void;
}

export function AddArtistModal({
  isOpen,
  favoriteArtists,
  onClose,
  onToggleFavoriteArtist,
  onOpenProfile,
  onCacheArtist,
}: AddArtistModalProps) {
  const [query, setQuery] = useState('');
  const [remoteArtists, setRemoteArtists] = useState<ArtistSeed[]>([]);
  const [searching, setSearching] = useState(false);

  const trimmed = query.trim();

  useEffect(() => {
    if (!isOpen || trimmed.length < 2) {
      setRemoteArtists([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const resp = await fetch(`/api/artists/search?q=${encodeURIComponent(trimmed)}&limit=14`, {
          signal: controller.signal,
        });
        if (!resp.ok) {
          setRemoteArtists([]);
          return;
        }
        const data = (await resp.json()) as {
          artists?: Array<{ id?: string; name?: string; genre?: string; artwork?: string; fanCount?: number }>;
        };
        const mapped = (data.artists || [])
          .filter((a): a is { id?: string; name: string; genre?: string; artwork?: string; fanCount?: number } =>
            typeof a.name === 'string' && a.name.trim().length > 0,
          )
          .map((a) => {
            const seed = buildArtistSeed(a.name, a.genre || 'Music', a.artwork, a.fanCount);
            if (a.id) seed.id = a.id;
            if (onCacheArtist && seed.artwork) onCacheArtist(seed);
            return seed;
          });
        setRemoteArtists(mapped);
      } catch {
        setRemoteArtists([]);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, trimmed, onCacheArtist]);

  const list = useMemo(() => {
    if (!trimmed) return SEED_ARTISTS;
    const qLow = trimmed.toLowerCase();
    const localMatches = SEED_ARTISTS.filter(
      (a) =>
        a.name.toLowerCase().includes(qLow) ||
        a.genre.toLowerCase().includes(qLow) ||
        a.region.toLowerCase().includes(qLow),
    );
    return mergeArtists(localMatches, remoteArtists);
  }, [trimmed, remoteArtists]);

  if (!isOpen) return null;

  const followedSet = new Set(favoriteArtists.map((n) => n.toLowerCase()));
  const hasExact = list.some((a) => a.name.toLowerCase() === trimmed.toLowerCase());

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add artists to your favorites"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[85vh] glass-panel border rounded-2xl flex flex-col overflow-hidden animate-enter shadow-2xl">
        <div className="p-5 border-b border-[var(--border-hairline)] flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Add Artists to Your Daily Routine
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Follow your favorite artists or explore their real profiles — updates your daily mixes automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add artist modal"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 border-b border-[var(--border-subtle)] space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any artist worldwide (e.g. Billie Eilish, Bruno Mars, Joji)..."
              aria-label="Search worldwide artists to follow"
              autoFocus
              className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            {searching && (
              <Loader2 className="w-4 h-4 text-[var(--accent-text)] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
            )}
          </div>

          {trimmed.length >= 2 && !hasExact && !searching && (
            <button
              type="button"
              onClick={() => {
                onToggleFavoriteArtist(buildArtistSeed(trimmed));
                setQuery('');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--text-secondary)] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add &ldquo;{trimmed}&rdquo; to Your Artists</span>
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto zimba-scroll p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {list.map((artist) => {
              const followed = followedSet.has(artist.name.toLowerCase());
              return (
                <div
                  key={`${artist.id}-${artist.name.toLowerCase()}`}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/65 hover:bg-[var(--bg-surface-hover)] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(artist)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left group"
                  >
                    <ArtistAvatar artist={artist} sizeClass="w-12 h-12" initialsClass="text-sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-text)] truncate">
                        {artist.name}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] truncate">
                        {artist.genre} · View Profile
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavoriteArtist(artist)}
                    aria-pressed={followed}
                    aria-label={followed ? `Remove ${artist.name} from Your Artists` : `Add ${artist.name} to Your Artists`}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full transition-colors shrink-0 ${
                      followed
                        ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] font-semibold'
                        : 'border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                    }`}
                  >
                    {followed ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{followed ? 'Added' : 'Add'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            <span className="tabular-nums">{favoriteArtists.length} followed artists</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-1.5 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
