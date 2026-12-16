import { useEffect, useMemo, useState } from 'react';
import { Check, Disc3, ExternalLink, Loader2, Play, Plus, Users, X } from 'lucide-react';
import type { ArtistSeed, Track } from '../types';
import { artistMatchesName, buildArtistSeed, mergeSearchTracks } from '../utils/artists';
import { FULL_CATALOG_TRACKS } from '../utils/expandedCatalog';
import { ArtistAvatar } from './ArtistAvatar';
import { Artwork } from './Artwork';
import { formatTime } from '../utils/audioMath';

interface RemoteArtistProfile {
  name: string;
  artwork?: string;
  bio: string;
  genre: string;
  fanCount?: number;
  albumCount?: number;
  wikiUrl?: string;
  topTracks: Track[];
}

interface ArtistProfileModalProps {
  artistName: string | null;
  artistSeed?: ArtistSeed;
  isFollowing: boolean;
  offlineMode: boolean;
  currentTrackId?: string;
  isPlaying: boolean;
  onClose: () => void;
  onToggleFollow: (artist: ArtistSeed) => void;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onSearchAllTracks: (artistName: string) => void;
  onCacheArtist?: (artist: ArtistSeed) => void;
}

function formatFanCount(n?: number): string {
  if (!n || n <= 0) return 'Global Artist';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M fans`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K fans`;
  return `${n} fans`;
}

export function ArtistProfileModal({
  artistName,
  artistSeed,
  isFollowing,
  offlineMode,
  currentTrackId,
  isPlaying,
  onClose,
  onToggleFollow,
  onPlayTrack,
  onSearchAllTracks,
  onCacheArtist,
}: ArtistProfileModalProps) {
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<RemoteArtistProfile | null>(null);

  const localCatalogTracks = useMemo(() => {
    if (!artistName) return [];
    return FULL_CATALOG_TRACKS.filter((t) => artistMatchesName(t.artist, artistName)).slice(0, 16);
  }, [artistName]);

  useEffect(() => {
    if (!artistName) {
      setProfile(null);
      return;
    }
    if (offlineMode) {
      setProfile({
        name: artistName,
        artwork: artistSeed?.artwork,
        bio: `${artistName} catalog ready offline. Connect to the internet to read full artist biography and live charts.`,
        genre: artistSeed?.genre || localCatalogTracks[0]?.genre || 'Music',
        fanCount: artistSeed?.fanCount,
        topTracks: localCatalogTracks,
      });
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/artists/profile?name=${encodeURIComponent(artistName)}`, { signal: controller.signal })
      .then(async (resp) => (resp.ok ? ((await resp.json()) as RemoteArtistProfile) : null))
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data) {
          setProfile(data);
          if (onCacheArtist && data.artwork) {
            onCacheArtist(buildArtistSeed(data.name, data.genre || artistSeed?.genre || 'Music', data.artwork, data.fanCount));
          }
        } else {
          setProfile({
            name: artistName,
            artwork: artistSeed?.artwork,
            bio: `${artistName} is ready to stream on Muse Six with high-fidelity playback and synchronized lyrics.`,
            genre: artistSeed?.genre || localCatalogTracks[0]?.genre || 'Music',
            fanCount: artistSeed?.fanCount,
            topTracks: localCatalogTracks,
          });
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setProfile({
          name: artistName,
          artwork: artistSeed?.artwork,
          bio: `${artistName} is ready to stream on Muse Six with synchronized lyrics and personalized mixes.`,
          genre: artistSeed?.genre || localCatalogTracks[0]?.genre || 'Music',
          fanCount: artistSeed?.fanCount,
          topTracks: localCatalogTracks,
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [artistName, offlineMode, artistSeed?.artwork, artistSeed?.fanCount, artistSeed?.genre, localCatalogTracks, onCacheArtist]);

  if (!artistName) return null;

  const displayName = profile?.name || artistName;
  const displayArt = profile?.artwork || artistSeed?.artwork;
  const displayGenre = profile?.genre && profile.genre !== 'Music'
    ? profile.genre
    : artistSeed?.genre || localCatalogTracks[0]?.genre || 'Music';
  const coreLocalTracks = localCatalogTracks.filter((t) => Boolean(t.youtubeId || t.previewUrl));
  const generatedLocalTracks = localCatalogTracks.filter((t) => !t.youtubeId && !t.previewUrl);
  const realMerged = mergeSearchTracks(coreLocalTracks, profile?.topTracks || []);
  const mergedTracks = mergeSearchTracks(realMerged, generatedLocalTracks).slice(0, 12);
  const effectiveSeed = buildArtistSeed(displayName, displayGenre, displayArt, profile?.fanCount || artistSeed?.fanCount);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${displayName} real artist profile`}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88vh] glass-panel border rounded-2xl flex flex-col overflow-hidden animate-enter shadow-2xl">
        {/* Header banner */}
        <div className="relative p-6 border-b border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-end gap-5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close artist profile"
            className="absolute top-4 right-4 w-9 h-9 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>

          <ArtistAvatar
            artist={{
              name: displayName,
              artwork: displayArt,
              palette: effectiveSeed.palette,
              initials: effectiveSeed.initials,
              artworkCrop: artistSeed?.artworkCrop,
            }}
            sizeClass="w-24 h-24 sm:w-28 sm:h-28"
            initialsClass="text-2xl"
          />

          <div className="min-w-0 flex-1 space-y-2 pr-8">
            <p className="text-xs font-medium text-[var(--accent-text)]">
              Verified Artist Profile · {displayGenre}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight leading-tight">
              {displayName}
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                {formatFanCount(profile?.fanCount || artistSeed?.fanCount)}
              </span>
              {profile?.albumCount && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Disc3 className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                    {profile.albumCount} albums
                  </span>
                </>
              )}
              {artistSeed?.region && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{artistSeed.region}</span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {mergedTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPlayTrack(mergedTracks[0], mergedTracks)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play Artist Mix</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleFollow(effectiveSeed)}
                aria-pressed={isFollowing}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full border transition-colors whitespace-nowrap ${
                  isFollowing
                    ? 'bg-[var(--bg-surface-hover)] border-[var(--text-primary)]/45 text-[var(--text-primary)] font-semibold'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-solid)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                {isFollowing ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{isFollowing ? 'Following' : 'Follow Artist'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSearchAllTracks(displayName);
                }}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap transition-colors"
              >
                <span>Full Catalog</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Body: Bio + Top Tracks */}
        <div className="flex-1 overflow-y-auto zimba-scroll p-6 space-y-6">
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Artist Biography
            </h3>
            {loading && !profile ? (
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] py-2">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-text)]" />
                <span>Loading real artist profile &amp; discography...</span>
              </div>
            ) : (
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {profile?.bio}
              </p>
            )}
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Top Tracks ({mergedTracks.length})
              </h3>
            </div>

            {mergedTracks.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-6 text-center border border-[var(--border-hairline)] rounded-xl">
                No tracks cached offline. Use Full Catalog to search worldwide.
              </p>
            ) : (
              <div className="space-y-1">
                {mergedTracks.map((track, idx) => {
                  const active = currentTrackId === track.id;
                  return (
                    <button
                      key={`${track.id}-${idx}`}
                      type="button"
                      onClick={() => onPlayTrack(track, mergedTracks)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums w-5 text-center">
                        {active && isPlaying ? '▶' : idx + 1}
                      </span>
                      <Artwork
                        src={track.artwork || displayArt}
                        palette={track.artworkPalette}
                        motif={track.artworkMotif}
                        title={track.title}
                        alt={track.title}
                        className="w-10 h-10 shrink-0"
                        rounded="rounded-md"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{track.title}</p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {track.album} · {track.genre}
                        </p>
                      </div>
                      <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                        {formatTime(track.duration)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
