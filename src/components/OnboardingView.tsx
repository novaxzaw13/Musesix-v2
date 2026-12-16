import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Loader2, Plus, Search, X } from 'lucide-react';
import { SEED_ARTISTS } from '../data/catalog';
import { LIMITS } from '../lib/validation';
import type { ArtistSeed } from '../types';
import { buildArtistSeed, mergeArtists, normalizeArtistGenre } from '../utils/artists';
import { MuseSixMark, MuseSixWordmark } from './AnimatedIcons';
import { ArtistAvatar } from './ArtistAvatar';

interface OnboardingViewProps {
  initialSelected: string[];
  isGuest: boolean;
  userName?: string;
  authBusy: boolean;
  onGoogleSignIn: () => void;
  onComplete: (selectedArtistNames: string[], selectedGenres: string[]) => void;
  onSkipGuest: () => void;
  onArtistSeen?: (artist: ArtistSeed) => void;
}

const INITIAL_VISIBLE_COUNT = 24;

interface RemoteArtistPayload {
  id?: string;
  name?: string;
  genre?: string;
  artwork?: string;
  fanCount?: number;
}

export function OnboardingView({
  initialSelected,
  isGuest,
  userName,
  authBusy,
  onGoogleSignIn,
  onComplete,
  onSkipGuest,
  onArtistSeen,
}: OnboardingViewProps) {
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [filter, setFilter] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [remoteArtists, setRemoteArtists] = useState<ArtistSeed[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchUnavailable, setSearchUnavailable] = useState(false);

  // Track normalized genres for live-searched artists selected by the user
  const genreMapRef = useRef<Map<string, string>>(
    new Map(SEED_ARTISTS.map((a) => [a.name.toLowerCase(), a.genre])),
  );

  const trimmed = filter.trim();
  const qLow = trimmed.toLowerCase();

  useEffect(() => {
    if (trimmed.length < 2) {
      setRemoteArtists([]);
      setSearching(false);
      setSearchUnavailable(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    setSearchUnavailable(false);

    const timer = window.setTimeout(async () => {
      try {
        const resp = await fetch(`/api/artists/search?q=${encodeURIComponent(trimmed)}&limit=16`, {
          signal: controller.signal,
        });
        if (!resp.ok) {
          setRemoteArtists([]);
          setSearchUnavailable(true);
          return;
        }
        const data = (await resp.json()) as { artists?: RemoteArtistPayload[] };
        const mapped = (data.artists || [])
          .filter((a): a is RemoteArtistPayload & { name: string } => typeof a.name === 'string' && a.name.trim().length > 0)
          .map((a) => {
            const knownGenre = genreMapRef.current.get(a.name.trim().toLowerCase());
            const resolvedGenre = a.genre && a.genre !== 'Music' ? a.genre : knownGenre || 'Music';
            const seed = buildArtistSeed(a.name, resolvedGenre, a.artwork, a.fanCount);
            if (a.id) seed.id = a.id;
            if (seed.genre !== 'Music') {
              genreMapRef.current.set(seed.name.toLowerCase(), seed.genre);
            }
            return seed;
          });
        setRemoteArtists(mapped);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setRemoteArtists([]);
        setSearchUnavailable(true);
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  const displayedArtists = useMemo(() => {
    if (!qLow) {
      return showAll ? SEED_ARTISTS : SEED_ARTISTS.slice(0, INITIAL_VISIBLE_COUNT);
    }
    const localMatches = SEED_ARTISTS.filter(
      (a) =>
        a.name.toLowerCase().includes(qLow) ||
        a.genre.toLowerCase().includes(qLow) ||
        a.region.toLowerCase().includes(qLow),
    );
    return mergeArtists(localMatches, remoteArtists);
  }, [qLow, showAll, remoteArtists]);

  const hasExactMatch = useMemo(() => {
    if (!qLow) return true;
    return (
      displayedArtists.some((a) => a.name.toLowerCase() === qLow) ||
      selected.some((name) => name.toLowerCase() === qLow)
    );
  }, [displayedArtists, qLow, selected]);

  function toggleArtist(name: string, genre?: string, meta?: ArtistSeed) {
    const clean = name.trim().slice(0, 60);
    if (!clean) return;
    if (genre && genre !== 'Music') {
      genreMapRef.current.set(clean.toLowerCase(), normalizeArtistGenre(genre));
    }
    if (meta && onArtistSeen) {
      onArtistSeen(meta);
    }
    setSelected((prev) => {
      const existing = prev.find((item) => item.toLowerCase() === clean.toLowerCase());
      if (existing) {
        return prev.filter((item) => item !== existing);
      }
      if (prev.length >= LIMITS.favoriteArtistsMax) return prev;
      return [...prev, clean];
    });
  }

  function handleContinue() {
    const genres = Array.from(
      new Set(
        selected
          .map((name) => genreMapRef.current.get(name.toLowerCase()))
          .filter((g): g is string => Boolean(g) && g !== 'Music'),
      ),
    ).slice(0, LIMITS.favoriteGenresMax);
    onComplete(selected, genres);
  }

  const atLimit = selected.length >= LIMITS.favoriteArtistsMax;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] zimba-ambient text-[var(--text-primary)] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-6">
        <div className="flex items-center gap-2.5 shrink-0">
          <MuseSixMark className="w-7 h-7" animated />
          <MuseSixWordmark size="md" />
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {isGuest ? (
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={authBusy}
              className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {authBusy ? 'Signing in...' : 'Sign in with Google'}
            </button>
          ) : (
            <span className="text-xs sm:text-sm text-[var(--text-secondary)] truncate max-w-[180px]">
              Signed in as {userName}
            </span>
          )}
          <button
            type="button"
            onClick={onSkipGuest}
            className="text-xs sm:text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
          >
            {isGuest ? 'Continue as guest' : 'Skip for now'}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 pt-4 pb-28 flex flex-col">
        <div className="max-w-2xl mb-6 animate-enter">
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-[var(--text-primary)] leading-[1.1] [text-wrap:balance]">
            Choose artists to shape your daily sound.
          </h1>
          <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Pick from featured artists or search anyone worldwide so Muse Six tunes your daily mixes and recommendations.
          </p>

          <div className="mt-6 relative max-w-md">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search any artist (e.g. Chase Atlantic, Travis Scott)..."
              aria-label="Search any artist or genre"
              className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none transition-colors"
            />
            {searching && (
              <Loader2
                aria-label="Searching artists"
                className="w-4 h-4 text-[var(--accent-text)] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2"
              />
            )}
          </div>

          {trimmed.length >= 2 && (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              {searching
                ? 'Searching global artist directory...'
                : searchUnavailable
                  ? 'Showing curated matches. You can also add any artist by name below.'
                  : `${displayedArtists.length} ${displayedArtists.length === 1 ? 'artist' : 'artists'} found worldwide`}
            </p>
          )}
        </div>

        {selected.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center gap-1.5" aria-label="Selected artists">
            {selected.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => toggleArtist(name)}
                aria-label={`Remove ${name} from favorites`}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-full bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--text-secondary)] transition-colors"
              >
                <span>{name}</span>
                <X className="w-3 h-3 text-[var(--text-secondary)]" />
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-x-5 gap-y-7">
          {displayedArtists.map((artist) => {
            const isSelected = selected.some((s) => s.toLowerCase() === artist.name.toLowerCase());
            return (
              <button
                key={`${artist.id}-${artist.name.toLowerCase()}`}
                type="button"
                onClick={() => toggleArtist(artist.name, artist.genre, artist)}
                aria-pressed={isSelected}
                aria-label={`${isSelected ? 'Remove' : 'Select'} ${artist.name}`}
                className="group flex flex-col items-center text-center focus-visible:outline-none"
              >
                <ArtistAvatar artist={artist} selected={isSelected} />
                <span className={`mt-2.5 text-sm font-medium leading-tight line-clamp-2 ${isSelected ? 'text-[var(--accent-text)]' : 'text-[var(--text-primary)]'}`}>
                  {artist.name}
                </span>
                <span className="mt-0.5 text-xs text-[var(--text-muted)]">{artist.genre}</span>
              </button>
            );
          })}
        </div>

        {!qLow && SEED_ARTISTS.length > INITIAL_VISIBLE_COUNT && (
          <div className="mt-9 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="px-4 py-2 text-xs sm:text-sm font-medium rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] transition-colors"
            >
              {showAll ? 'Show fewer artists' : `Show all ${SEED_ARTISTS.length} featured artists`}
            </button>
          </div>
        )}

        {trimmed.length >= 2 && !searching && !hasExactMatch && !atLimit && (
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {displayedArtists.length === 0 && (
              <p className="text-sm text-[var(--text-secondary)]">No directory match for &ldquo;{trimmed}&rdquo;.</p>
            )}
            <button
              type="button"
              onClick={() => {
                toggleArtist(trimmed);
                setFilter('');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] transition-colors"
            >
              <Plus className="w-4 h-4 text-[var(--text-primary)]" />
              <span>Add &ldquo;{trimmed}&rdquo;</span>
            </button>
          </div>
        )}
      </main>

      <div className="fixed bottom-0 left-0 right-0 z-30 glass-player border-t">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="text-xs sm:text-sm text-[var(--text-secondary)] tabular-nums">
            <span className="font-semibold text-[var(--text-primary)]">{selected.length}</span> selected
            <span className="text-[var(--text-muted)]">
              {' '}
              ·{' '}
              {atLimit
                ? `limit of ${LIMITS.favoriteArtistsMax} reached`
                : selected.length < 3
                  ? `pick ${3 - selected.length} more for sharper mixes`
                  : 'ready to personalize'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleContinue}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Start Listening</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
