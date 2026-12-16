// Verbatim boundary constants synchronized with firebase-blueprint.json and firestore.rules
export const DOC_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export const LIMITS = {
  displayNameMax: 60,
  initialsMax: 3,
  playlistNameMin: 1,
  playlistNameMax: 80,
  playlistDescMax: 240,
  inviteCodeMax: 16,
  chatTextMin: 1,
  chatTextMax: 400,
  trackIdMax: 128,
  trackTitleMax: 160,
  trackArtistMax: 120,
  trackAlbumMax: 140,
  trackGenreMax: 48,
  urlMax: 600,
  youtubeIdMax: 20,
  favoriteArtistsMax: 20,
  favoriteGenresMax: 15,
  bioMax: 280,
  zodiacMax: 24,
  ageMin: 13,
  ageMax: 120,
  eqBandsLength: 10,
  queueTracksMax: 50,
} as const;

export function clampStr(value: string | undefined | null, max: number, fallback = ''): string {
  const s = (value ?? fallback).trim();
  return s.slice(0, max);
}
