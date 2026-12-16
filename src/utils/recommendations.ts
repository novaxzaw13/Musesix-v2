import type { HistoryEntry, Track } from '../types';
import { artistMatchesName } from './artists';

export interface TasteProfile {
  favoriteArtists: string[];
  favoriteGenres: string[];
  history: HistoryEntry[];
  likedIds: string[];
}

/**
 * Ranks candidate tracks deterministically from selected artists, preferred genres,
 * liked songs, and recent listening history. Higher score surfaces first.
 */
export function rankPersonalizedTracks(candidates: Track[], taste: TasteProfile): Track[] {
  const favArtists = taste.favoriteArtists.map((a) => a.trim()).filter(Boolean);
  const favGenreSet = new Set(taste.favoriteGenres.map((g) => g.toLowerCase()));
  const likedSet = new Set(taste.likedIds);

  const artistPlayWeight = new Map<string, number>();
  const genrePlayWeight = new Map<string, number>();
  const recentTrackIds = new Set<string>();

  taste.history.slice(0, 40).forEach((entry, index) => {
    const recency = Math.max(0.25, 1 - index * 0.03);
    const aKey = entry.artist.toLowerCase();
    const gKey = entry.genre.toLowerCase();
    artistPlayWeight.set(aKey, (artistPlayWeight.get(aKey) || 0) + recency * 10);
    genrePlayWeight.set(gKey, (genrePlayWeight.get(gKey) || 0) + recency * 4);
    if (index < 3) recentTrackIds.add(entry.trackId);
  });

  const scored = candidates.map((track, idx) => {
    let score = 0;
    const aKey = track.artist.toLowerCase();
    const gKey = track.genre.toLowerCase();

    if (favArtists.some((fav) => artistMatchesName(track.artist, fav))) score += 32;
    if (favGenreSet.has(gKey)) score += 14;
    score += Math.min(28, artistPlayWeight.get(aKey) || 0);
    score += Math.min(18, genrePlayWeight.get(gKey) || 0);
    if (likedSet.has(track.id)) score += 8;
    // Slightly demote the very last 3 played tracks so recommendations feel fresh
    if (recentTrackIds.has(track.id)) score -= 18;
    // Subtle trending boost
    if (track.trendingRank && track.trendingRank <= 10) {
      score += (11 - track.trendingRank) * 0.8;
    }

    return { track, score, idx };
  });

  return scored
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx))
    .map((s) => s.track);
}
