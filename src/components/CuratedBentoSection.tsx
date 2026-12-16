import { ArrowUpRight, Play, RefreshCw } from 'lucide-react';
import type { Playlist, Track } from '../types';
import type { BentoTile } from '../utils/expandedCatalog';
import type { SeasonTheme } from '../utils/seasons';
import { Artwork } from './Artwork';

interface CuratedBentoSectionProps {
  tiles: BentoTile[];
  season: SeasonTheme;
  favoriteArtists: string[];
  currentTrackId?: string | null;
  isPlaying?: boolean;
  onRefreshBento: () => void;
  onTuneTaste: () => void;
  onOpenPlaylist: (playlist: Playlist) => void;
  onPlayTrack: (track: Track, list: Track[]) => void;
}

export function CuratedBentoSection({
  tiles,
  season,
  favoriteArtists,
  currentTrackId,
  onRefreshBento,
  onTuneTaste,
  onOpenPlaylist,
  onPlayTrack,
}: CuratedBentoSectionProps) {
  const heroTile = tiles[0];
  const tallTile = tiles[1];
  const compactA = tiles[2];
  const compactB = tiles[3];
  const wideTile = tiles[4];

  if (!heroTile) return null;

  const noveltyTile = tiles.find((t) => t.eyebrow.toLowerCase().includes('novelty')) || tallTile || heroTile;
  const moodTile = tiles.find((t) => t.eyebrow.toLowerCase().includes('mood') || t.eyebrow.toLowerCase().includes('match')) || compactB || heroTile;

  return (
    <section aria-label="Curated for Today bento mix" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)] tracking-tight">
            Curated for Today
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            {favoriteArtists.length > 0
              ? `Tailored daily mixes for ${favoriteArtists.slice(0, 3).join(', ')}`
              : 'Editorial selections · Personalized mixes & daily sonic discovery'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onRefreshBento}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            <span>Refresh Mix</span>
          </button>
          <button
            type="button"
            onClick={onTuneTaste}
            className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline whitespace-nowrap transition-colors"
          >
            Tune taste
          </button>
        </div>
      </div>

      {/* Top Quick-Launch Mix Cards (Spotify / TIDAL Clean Editorial Style) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="group relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] p-3.5 flex items-center gap-3.5 transition-colors">
          <Artwork
            src={noveltyTile.featuredTrack.artwork || noveltyTile.playlist.coverImage}
            palette={noveltyTile.featuredTrack.artworkPalette}
            motif={noveltyTile.featuredTrack.artworkMotif}
            title={noveltyTile.featuredTrack.title}
            alt={noveltyTile.featuredTrack.title}
            className="w-14 h-14 shrink-0"
            rounded="rounded-lg"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Novelty Radar
            </p>
            <p className="font-display text-sm sm:text-[15px] font-semibold text-[var(--text-primary)] truncate">
              {noveltyTile.featuredTrack.title} · {noveltyTile.featuredTrack.artist}
            </p>
            <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
              {noveltyTile.psychologyHook}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onPlayTrack(noveltyTile.featuredTrack, noveltyTile.playlist.tracks)}
            aria-label={`Play Novelty Radar: ${noveltyTile.featuredTrack.title}`}
            className="w-10 h-10 rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] flex items-center justify-center shrink-0 shadow-md transition-transform group-hover:scale-105"
          >
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </button>
        </div>

        <div className="group relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] p-3.5 flex items-center gap-3.5 transition-colors">
          <Artwork
            src={moodTile.featuredTrack.artwork || moodTile.playlist.coverImage}
            palette={moodTile.featuredTrack.artworkPalette}
            motif={moodTile.featuredTrack.artworkMotif}
            title={moodTile.featuredTrack.title}
            alt={moodTile.featuredTrack.title}
            className="w-14 h-14 shrink-0"
            rounded="rounded-lg"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Mood Resonance
            </p>
            <p className="font-display text-sm sm:text-[15px] font-semibold text-[var(--text-primary)] truncate">
              {moodTile.featuredTrack.title} · {moodTile.featuredTrack.artist}
            </p>
            <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
              {moodTile.psychologyHook}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onPlayTrack(moodTile.featuredTrack, moodTile.playlist.tracks)}
            aria-label={`Play Mood Resonance: ${moodTile.featuredTrack.title}`}
            className="w-10 h-10 rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] flex items-center justify-center shrink-0 shadow-md transition-transform group-hover:scale-105"
          >
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </button>
        </div>
      </div>

      {/* Editorial Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        {/* 1. Primary Focal Anchor Tile (Span 5, 2 rows) */}
        <div className="md:col-span-6 lg:col-span-5 md:row-span-2 relative rounded-2xl overflow-hidden border border-[var(--border-hairline)] bg-[#0A0B0E] flex flex-col justify-end min-h-[300px] group">
          <img
            src={heroTile.playlist.coverImage || heroTile.featuredTrack.artwork}
            alt={heroTile.title}
            referrerPolicy="no-referrer"
            className="ken-burns-slow absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050507] via-[#050507]/75 to-black/25" />

          <div className="relative z-10 p-5 sm:p-6 space-y-3 text-white">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-zinc-300">
              {heroTile.eyebrow} · {heroTile.playlist.tracks.length} tracks
            </p>

            <h3 className="font-display text-2xl font-semibold leading-tight tracking-tight [text-wrap:balance]">
              {heroTile.title}
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed line-clamp-2">
              {heroTile.subtitle}
            </p>

            <div className="space-y-1.5 pt-1">
              {heroTile.playlist.tracks.slice(0, 3).map((tr) => {
                const active = currentTrackId === tr.id;
                return (
                  <button
                    key={`hero-sug-${tr.id}`}
                    type="button"
                    onClick={() => onPlayTrack(tr, heroTile.playlist.tracks)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-white/15 border-white/30'
                        : 'bg-black/45 hover:bg-white/10 border-white/10'
                    }`}
                  >
                    <Artwork
                      src={tr.artwork}
                      palette={tr.artworkPalette}
                      motif={tr.artworkMotif}
                      title={tr.title}
                      alt={tr.title}
                      className="w-8 h-8 shrink-0"
                      rounded="rounded-md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-white truncate">{tr.title}</p>
                      <p className="text-[11px] text-zinc-400 truncate">{tr.artist}</p>
                    </div>
                    <Play className="w-3.5 h-3.5 text-zinc-300 fill-current shrink-0 opacity-75" />
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
              <button
                type="button"
                onClick={() => onPlayTrack(heroTile.featuredTrack, heroTile.playlist.tracks)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-white hover:bg-zinc-200 text-black transition-transform hover:scale-[1.02] whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{heroTile.ctaLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenPlaylist(heroTile.playlist)}
                className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-full bg-white/10 hover:bg-white/20 text-white backdrop-blur-md whitespace-nowrap transition-colors"
              >
                <span>Open Mix</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* 2. Seasonal Edition Tile */}
        {compactA && (
          <button
            type="button"
            onClick={() => onOpenPlaylist(compactA.playlist)}
            className="md:col-span-6 lg:col-span-4 relative overflow-hidden text-left rounded-2xl border border-[var(--border-hairline)] p-4 flex items-center gap-4 group transition-colors bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)]"
          >
            <Artwork
              src={compactA.featuredTrack.artwork || compactA.playlist.coverImage}
              palette={compactA.featuredTrack.artworkPalette}
              motif={compactA.featuredTrack.artworkMotif}
              title={compactA.title}
              alt={compactA.title}
              className="relative z-10 w-20 h-20 shrink-0 group-hover:scale-[1.03] transition-transform"
              rounded="rounded-xl"
            />
            <div className="relative z-10 min-w-0 flex-1 space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Seasonal Edition · {season.monthName}
              </p>
              <p className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                {compactA.title}
              </p>
              <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                {compactA.psychologyHook}
              </p>
            </div>
          </button>
        )}

        {/* 3. Tall Editorial Spotlight */}
        {tallTile && (
          <div className="md:col-span-6 lg:col-span-3 lg:row-span-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4 relative overflow-hidden group">
            <div className="flex items-start justify-between gap-2">
              <Artwork
                src={tallTile.playlist.coverImage || tallTile.featuredTrack.artwork}
                crop={tallTile.playlist.coverCrop}
                palette={tallTile.featuredTrack.artworkPalette}
                motif={tallTile.featuredTrack.artworkMotif}
                title={tallTile.title}
                alt={tallTile.title}
                className="w-18 h-18 shrink-0 group-hover:scale-[1.03] transition-transform"
                rounded="rounded-xl"
              />
              <button
                type="button"
                aria-label={`Play ${tallTile.title}`}
                onClick={() => onPlayTrack(tallTile.featuredTrack, tallTile.playlist.tracks)}
                className="w-10 h-10 rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] flex items-center justify-center shrink-0 shadow-md transition-transform hover:scale-105"
              >
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </button>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] tabular-nums">
                {tallTile.eyebrow} · {tallTile.featuredTrack.bpm || 120} BPM
              </p>
              <h3 className="font-display text-lg font-semibold text-[var(--text-primary)] leading-snug">
                {tallTile.title}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                {tallTile.subtitle}
              </p>
            </div>

            <div className="space-y-1.5">
              {tallTile.playlist.tracks.slice(0, 2).map((tr) => (
                <button
                  key={`tall-sug-${tr.id}`}
                  type="button"
                  onClick={() => onPlayTrack(tr, tallTile.playlist.tracks)}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-canvas)]/60 hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-left transition-colors"
                >
                  <Play className="w-3 h-3 text-[var(--text-primary)] fill-current shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[var(--text-primary)] truncate">{tr.title}</p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">{tr.artist}</p>
                  </div>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onOpenPlaylist(tallTile.playlist)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline w-fit transition-colors"
            >
              <span>Inspect {tallTile.playlist.tracks.length} tracks</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 4. Compact Discovery B */}
        {compactB && (
          <button
            type="button"
            onClick={() => onPlayTrack(compactB.featuredTrack, compactB.playlist.tracks)}
            className="md:col-span-6 lg:col-span-4 text-left rounded-2xl border border-[var(--border-hairline)] p-4 flex items-center gap-4 group transition-colors bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)]"
          >
            <Artwork
              src={compactB.playlist.coverImage || compactB.featuredTrack.artwork}
              palette={compactB.featuredTrack.artworkPalette}
              motif={compactB.featuredTrack.artworkMotif}
              title={compactB.title}
              alt={compactB.title}
              className="w-20 h-20 shrink-0 group-hover:scale-[1.03] transition-transform"
              rounded="rounded-xl"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                {compactB.eyebrow} · Tap to play
              </p>
              <p className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                {compactB.featuredTrack.title}
              </p>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {compactB.featuredTrack.artist} · {compactB.featuredTrack.genre}
              </p>
            </div>
          </button>
        )}

        {/* 5. Wide Daily Ritual Strip */}
        {wideTile && (
          <div className="md:col-span-12 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 flex flex-col gap-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0 w-full sm:w-auto sm:flex-1">
                <Artwork
                  src={wideTile.playlist.coverImage || wideTile.featuredTrack.artwork}
                  palette={wideTile.featuredTrack.artworkPalette}
                  motif={wideTile.featuredTrack.artworkMotif}
                  title={wideTile.title}
                  alt={wideTile.title}
                  className="w-14 h-14 shrink-0"
                  rounded="rounded-xl"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] truncate">
                    {wideTile.eyebrow} · {wideTile.playlist.tracks.length} tracks
                  </p>
                  <p className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                    {wideTile.title}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {wideTile.subtitle}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => onPlayTrack(wideTile.featuredTrack, wideTile.playlist.tracks)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] whitespace-nowrap transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{wideTile.ctaLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPlaylist(wideTile.playlist)}
                  className="px-4 py-2 text-xs font-medium rounded-full border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap transition-colors"
                >
                  View Playlist
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
              {wideTile.playlist.tracks.slice(0, 3).map((tr) => (
                <button
                  key={`wide-sug-${tr.id}`}
                  type="button"
                  onClick={() => onPlayTrack(tr, wideTile.playlist.tracks)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[var(--bg-canvas)]/60 hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-left transition-colors group"
                >
                  <Artwork
                    src={tr.artwork}
                    palette={tr.artworkPalette}
                    motif={tr.artworkMotif}
                    title={tr.title}
                    alt={tr.title}
                    className="w-9 h-9 shrink-0 group-hover:scale-105 transition-transform"
                    rounded="rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[var(--text-primary)] truncate">{tr.title}</p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">{tr.artist}</p>
                  </div>
                  <Play className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] fill-current shrink-0 transition-colors" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
