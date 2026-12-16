import type { ArtistSeed, Track } from '../types';

const PALETTE_CYCLE: Array<[string, string]> = [
  ['#0D2149', '#1D6FFF'],
  ['#101C36', '#3B82F6'],
  ['#0C1D2E', '#2563EB'],
  ['#0B2545', '#60A5FA'],
  ['#0E1E3A', '#38BDF8'],
  ['#0F1F3D', '#93C5FD'],
];

/**
 * Deterministic 2-character initials for circular artist medallions.
 */
export function getArtistInitials(name: string): string {
  const cleaned = name
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return 'MS';
  if (cleaned.length === 1) {
    return cleaned[0].slice(0, 2).toUpperCase();
  }
  const first = cleaned[0];
  const last = cleaned[cleaned.length - 1];
  // Keep iconic 2-digit prefix like "21 Savage" -> "21"
  if (/^\d{2,}$/.test(first)) {
    return first.slice(0, 2);
  }
  return `${first[0]}${last[0]}`.toUpperCase();
}

/**
 * Picks a deterministic Zimba Blue palette pair from an artist name.
 */
export function getArtistPalette(name: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PALETTE_CYCLE[hash % PALETTE_CYCLE.length];
}

/**
 * Normalizes upstream genre labels (iTunes/Deezer) into concise Muse Six genre names.
 */
export function normalizeArtistGenre(raw?: string): string {
  const s = (raw || '').trim();
  if (!s) return 'Music';
  const low = s.toLowerCase();
  if (low.includes('hip-hop') || low.includes('hip hop') || low.includes('rap') || low.includes('trap')) return 'Hip-Hop';
  if (low.includes('r&b') || low.includes('soul') || low.includes('funk')) return 'R&B';
  if (low.includes('k-pop') || low.includes('kpop') || low.includes('korean pop')) return 'K-Pop';
  if (low.includes('j-pop') || low.includes('jpop')) return 'Pop';
  if (low.includes('alternative') || low.includes('alt-')) return 'Alternative';
  if (low.includes('indie')) return 'Indie';
  if (low.includes('afro')) return 'Afrobeats';
  if (low.includes('latin') || low.includes('reggaeton') || low.includes('urbano') || low.includes('música mexicana')) return 'Latin';
  if (low.includes('lo-fi') || low.includes('lofi')) return 'Lo-Fi';
  if (low.includes('jazz') || low.includes('blues') || low.includes('bossa')) return 'Jazz';
  if (low.includes('classical') || low.includes('orchestra') || low.includes('soundtrack')) return 'Classical';
  if (
    low.includes('electronic') ||
    low.includes('dance') ||
    low.includes('house') ||
    low.includes('techno') ||
    low.includes('edm') ||
    low.includes('dubstep')
  ) {
    return 'Electronic';
  }
  if (low.includes('rock') || low.includes('metal') || low.includes('punk') || low.includes('grunge')) return 'Rock';
  if (low.includes('pop')) return 'Pop';
  return s.slice(0, 28);
}

/**
 * Builds an ArtistSeed record from any custom/selected artist name (e.g. live-searched or offline custom).
 */
export function buildArtistSeed(name: string, genre = 'Music', artwork?: string, fanCount?: number): ArtistSeed {
  const clean = name.trim().slice(0, 60);
  const slug = clean
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return {
    id: `artist-${slug || 'custom'}-${clean.length}`,
    name: clean,
    genre: normalizeArtistGenre(genre),
    region: 'Global',
    artwork: artwork && (artwork.startsWith('https://') || artwork.startsWith('/')) ? artwork : undefined,
    palette: getArtistPalette(clean),
    initials: getArtistInitials(clean),
    fanCount,
  };
}

/**
 * Deduplicates local and live remote artist lists by lowercase name.
 * Preserves local metadata while upgrading missing local artwork with a safe remote portrait.
 */
export function mergeArtists(local: ArtistSeed[], remote: ArtistSeed[]): ArtistSeed[] {
  const byKey = new Map<string, ArtistSeed>();
  for (const item of local) {
    const key = item.name.trim().toLowerCase();
    if (!key) continue;
    byKey.set(key, item);
  }
  for (const item of remote) {
    const key = item.name.trim().toLowerCase();
    if (!key) continue;
    const existing = byKey.get(key);
    const safeRemoteArt = item.artwork && item.artwork.startsWith('https://') ? item.artwork : undefined;
    if (existing) {
      const existingIsAbstract = Boolean(existing.artwork && existing.artwork.startsWith('/src/assets/'));
      const useRemoteArt = Boolean(safeRemoteArt) && (!existing.artwork || existingIsAbstract);
      byKey.set(key, {
        ...existing,
        artwork: useRemoteArt ? safeRemoteArt : existing.artwork,
        artworkCrop: useRemoteArt ? false : existing.artworkCrop,
        fanCount: existing.fanCount ?? item.fanCount,
        genre: existing.genre === 'Music' && item.genre ? normalizeArtistGenre(item.genre) : existing.genre,
      });
    } else {
      byKey.set(key, {
        ...item,
        artwork: safeRemoteArt,
        genre: normalizeArtistGenre(item.genre),
        initials: item.initials || getArtistInitials(item.name),
        palette: item.palette || getArtistPalette(item.name),
      });
    }
  }
  return Array.from(byKey.values());
}

function normalizeTrackKeyPart(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s*\((feat\.?|ft\.?|with|official|remaster|single|explicit|clean)[^)]*\)/gi, '')
    .replace(/\s*\[(feat\.?|ft\.?|official)[^\]]*\]/gi, '')
    .replace(/\s+(feat\.?|ft\.?)\s+.*$/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Merges matching curated/local tracks with live remote search results.
 * Prefers full verified YouTube/local tracks over 30s preview-only tracks while enriching artwork/previewUrl.
 */
export function mergeSearchTracks(local: Track[], remote: Track[]): Track[] {
  const result: Track[] = [];
  const indexByKey = new Map<string, number>();

  const makeKey = (t: Track) => `${normalizeTrackKeyPart(t.artist)}::${normalizeTrackKeyPart(t.title)}`;

  for (const track of local) {
    const key = makeKey(track);
    if (!indexByKey.has(key)) {
      indexByKey.set(key, result.length);
      result.push(track);
    }
  }

  for (const track of remote) {
    const key = makeKey(track);
    const existingIdx = indexByKey.get(key);
    if (existingIdx !== undefined) {
      const existing = result[existingIdx];
      const isLowQualityArt = (url?: string) =>
        !url || url.startsWith('/src/assets/') || url.includes('i.ytimg.com');
      const pickArtwork = (primary?: string, secondary?: string) => {
        if (!isLowQualityArt(primary)) return primary;
        if (!isLowQualityArt(secondary)) return secondary;
        return primary || secondary;
      };
      // Upgrade missing/placeholder artwork & previewUrl on curated YT tracks, or upgrade preview -> full YT
      if (existing.source === 'preview' && track.source === 'youtube') {
        result[existingIdx] = {
          ...track,
          artwork: pickArtwork(track.artwork, existing.artwork),
          artworkCrop: false,
          previewUrl: track.previewUrl || existing.previewUrl,
          lrc: existing.lrc || track.lrc,
        };
      } else {
        const bestArt = pickArtwork(existing.artwork, track.artwork);
        result[existingIdx] = {
          ...existing,
          artwork: bestArt,
          artworkCrop: bestArt !== existing.artwork ? false : existing.artworkCrop,
          youtubeFallbackId: existing.youtubeFallbackId || (track.youtubeId && track.youtubeId !== existing.youtubeId ? track.youtubeId : undefined),
          previewUrl: existing.previewUrl || track.previewUrl,
        };
      }
    } else {
      indexByKey.set(key, result.length);
      result.push(track);
    }
  }

  return result;
}

/**
 * Case-insensitive artist credit matcher that handles collaborations (e.g. "Travis Scott feat. Playboi Carti").
 */
export function artistMatchesName(trackArtist: string, targetArtist: string): boolean {
  const needle = targetArtist.trim().toLowerCase();
  if (!needle) return false;
  const hay = trackArtist.trim().toLowerCase();
  if (hay === needle) return true;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[\\s,(/&×])${escaped}(?:$|[\\s,)/&×])`, 'i').test(hay);
}
