import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_YOUTUBE_LYRIC_DELAY_SEC,
  clampLyricDelay,
  computeEffectiveLyricTime,
  computeSeekTimeForLyric,
  distributePlainLyrics,
  findActiveLyricIndex,
  formatLyricDelay,
  getLineProgress,
  parseLrc,
} from './lyrics';
import {
  computeCrossfadeGains,
  computeSleepFadeMultiplier,
  extractFilenameFromUrl,
  formatTime,
  getHiResBadgeInfo,
  getNextQueueIndex,
  getPrevQueueIndex,
  isValidCloudAudioUrl,
  parseLocalAudioFilename,
  reorderList,
  safeUrl,
} from './audioMath';
import {
  DEFAULT_VISUALIZER_PREFS,
  VIBE_ORDER,
  VISUALIZER_PRESETS,
  detectTrackVibe,
  getNextVisualizerId,
  getPrevVisualizerId,
  resolveActiveVisualizer,
} from './visualizerCatalog';
import { VISUALIZER_RENDERER_IDS } from './visualizerRenderers';
import { rankPersonalizedTracks } from './recommendations';
import {
  artistMatchesName,
  buildArtistSeed,
  getArtistInitials,
  mergeArtists,
  mergeSearchTracks,
  normalizeArtistGenre,
} from './artists';
import type { Track } from '../types';

test('parseLrc parses multi-timestamp and sorted lines', () => {
  const raw = `[00:20.50]Second line
[00:10.00][00:30.00]Chorus hook
[ar:Artist]
`;
  const parsed = parseLrc(raw);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].time, 10);
  assert.equal(parsed[0].text, 'Chorus hook');
  assert.equal(parsed[1].time, 20.5);
  assert.equal(parsed[2].time, 30);
});

test('findActiveLyricIndex and getLineProgress track playback accurately', () => {
  const lines = [
    { time: 5, text: 'Line 1' },
    { time: 15, text: 'Line 2' },
    { time: 25, text: 'Line 3' },
  ];
  assert.equal(findActiveLyricIndex(lines, 2), -1);
  assert.equal(findActiveLyricIndex(lines, 5), 0);
  assert.equal(findActiveLyricIndex(lines, 14.9), 0);
  assert.equal(findActiveLyricIndex(lines, 15), 1);
  assert.equal(findActiveLyricIndex(lines, 99), 2);
  assert.equal(getLineProgress(lines, 0, 10, 40), 0.5);
});

test('distributePlainLyrics spreads lines across duration', () => {
  const lines = distributePlainLyrics('One\nTwo\nThree\nFour', 100);
  assert.equal(lines.length, 4);
  assert.ok(lines[0].time < lines[3].time);
  assert.ok(lines[3].time < 100);
});

test('sleep timer fade-out multiplier ramps smoothly inside final window', () => {
  assert.equal(computeSleepFadeMultiplier(null, 30), 1);
  assert.equal(computeSleepFadeMultiplier(120, 30), 1);
  assert.equal(computeSleepFadeMultiplier(0, 30), 0);
  const half = computeSleepFadeMultiplier(15, 30);
  assert.ok(half > 0.65 && half < 0.75);
});

test('equal-power crossfade gains stay smooth from 0 to 1', () => {
  assert.deepEqual(computeCrossfadeGains(0), [1, 0]);
  assert.deepEqual(computeCrossfadeGains(1), [0, 1]);
  const [outG, inG] = computeCrossfadeGains(0.5);
  assert.ok(Math.abs(outG * outG + inG * inG - 1) < 0.002);
});

test('queue routing handles repeat off, all, one, and shuffle without repeating self', () => {
  assert.equal(getNextQueueIndex(2, 3, 'off', false), -1);
  assert.equal(getNextQueueIndex(2, 3, 'all', false), 0);
  assert.equal(getNextQueueIndex(1, 3, 'one', false), 1);
  assert.equal(getPrevQueueIndex(0, 3, 'off'), 0);
  assert.equal(getPrevQueueIndex(0, 3, 'all'), 2);
  for (let i = 0; i < 3; i += 1) {
    const next = getNextQueueIndex(i, 3, 'off', true, 0.4);
    assert.notEqual(next, i);
  }
});

test('reorderList moves elements immutably', () => {
  const src = ['a', 'b', 'c', 'd'];
  assert.deepEqual(reorderList(src, 3, 1), ['a', 'd', 'b', 'c']);
  assert.deepEqual(src, ['a', 'b', 'c', 'd']);
});

test('safeUrl and isValidCloudAudioUrl reject unsafe schemes and localhost', () => {
  assert.equal(safeUrl('javascript:alert(1)'), undefined);
  assert.equal(safeUrl('data:text/html,<script>'), undefined);
  assert.equal(safeUrl('/src/assets/images/test.jpg'), '/src/assets/images/test.jpg');
  assert.equal(safeUrl('blob:http://localhost/abc', false), undefined);
  assert.equal(safeUrl('blob:http://localhost/abc', true), 'blob:http://localhost/abc');
  assert.equal(isValidCloudAudioUrl('http://example.com/song.flac'), false);
  assert.equal(isValidCloudAudioUrl('https://localhost/song.flac'), false);
  assert.equal(isValidCloudAudioUrl('https://cdn.example.com/song.flac'), true);
});

test('parseLocalAudioFilename detects FLAC, ALAC, WAV, and strips track numbers', () => {
  const flac = parseLocalAudioFilename('03 - Daft Punk - Giorgio.flac', 'audio/flac');
  assert.equal(flac.artist, 'Daft Punk');
  assert.equal(flac.title, 'Giorgio');
  assert.equal(flac.format, 'FLAC');
  assert.equal(flac.isLossless, true);

  const alac = parseLocalAudioFilename('Laufey - Promise (ALAC).m4a');
  assert.equal(alac.format, 'ALAC');
  assert.equal(alac.isLossless, true);

  assert.equal(formatTime(125), '2:05');
});

test('rankPersonalizedTracks prioritizes favorite artists and genres over unplayed tracks', () => {
  const makeTrack = (id: string, artist: string, genre: string): Track => ({
    id,
    title: id,
    artist,
    album: 'A',
    genre,
    duration: 180,
    source: 'youtube',
  });
  const candidates = [
    makeTrack('t1', 'Other', 'Rock'),
    makeTrack('t2', 'Nujabes', 'Lo-Fi'),
    makeTrack('t3', 'Another', 'Lo-Fi'),
  ];
  const ranked = rankPersonalizedTracks(candidates, {
    favoriteArtists: ['Nujabes'],
    favoriteGenres: ['Lo-Fi'],
    history: [],
    likedIds: [],
  });
  assert.equal(ranked[0].id, 't2');
  assert.equal(ranked[1].id, 't3');
});

test('getArtistInitials and normalizeArtistGenre handle varied artist formats', () => {
  assert.equal(getArtistInitials('Chase Atlantic'), 'CA');
  assert.equal(getArtistInitials('Travis Scott'), 'TS');
  assert.equal(getArtistInitials('SZA'), 'SZ');
  assert.equal(getArtistInitials('21 Savage'), '21');
  assert.equal(getArtistInitials('Tyler, The Creator'), 'TC');
  assert.equal(normalizeArtistGenre('Hip-Hop/Rap'), 'Hip-Hop');
  assert.equal(normalizeArtistGenre('R&B/Soul'), 'R&B');
  assert.equal(normalizeArtistGenre('Alternative'), 'Alternative');
  assert.equal(normalizeArtistGenre('Electronica'), 'Electronic');
});

test('mergeArtists deduplicates case-insensitively and upgrades missing or abstract local artwork', () => {
  const local = [
    buildArtistSeed('Chase Atlantic', 'Alternative'),
    buildArtistSeed('The Weeknd', 'Pop', '/src/assets/images/cover.jpg'),
  ];
  const remote = [
    buildArtistSeed('chase atlantic', 'Music', 'https://cdn-images.dzcdn.net/ca.jpg', 600000),
    buildArtistSeed('The Weeknd', 'Pop', 'https://cdn-images.dzcdn.net/tw.jpg', 14000000),
    buildArtistSeed('Don Toliver', 'Hip-Hop/Rap', 'https://cdn-images.dzcdn.net/dt.jpg', 520000),
  ];
  const merged = mergeArtists(local, remote);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].artwork, 'https://cdn-images.dzcdn.net/ca.jpg');
  assert.equal(merged[0].genre, 'Alternative');
  assert.equal(merged[1].artwork, 'https://cdn-images.dzcdn.net/tw.jpg');
  assert.equal(merged[2].name, 'Don Toliver');
  assert.equal(merged[2].genre, 'Hip-Hop');
});

test('mergeSearchTracks keeps full YouTube tracks ahead of preview duplicates and enriches artwork', () => {
  const local: Track[] = [
    {
      id: 'tr-fein',
      title: 'FE!N',
      artist: 'Travis Scott',
      album: 'UTOPIA',
      genre: 'Hip-Hop',
      duration: 192,
      youtubeId: 'B9synWjqBn8',
      source: 'youtube',
    },
  ];
  const remote: Track[] = [
    {
      id: 'it-1',
      title: 'FE!N (feat. Playboi Carti)',
      artist: 'Travis Scott',
      album: 'UTOPIA',
      genre: 'Hip-Hop',
      duration: 192,
      artwork: 'https://is1-ssl.mzstatic.com/utopia.jpg',
      previewUrl: 'https://audio-ssl.itunes.apple.com/fein.m4a',
      source: 'preview',
    },
    {
      id: 'it-2',
      title: 'BUTTERFLY EFFECT',
      artist: 'Travis Scott',
      album: 'ASTROWORLD',
      genre: 'Hip-Hop',
      duration: 191,
      source: 'preview',
    },
  ];
  const merged = mergeSearchTracks(local, remote);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].source, 'youtube');
  assert.equal(merged[0].youtubeId, 'B9synWjqBn8');
  assert.equal(merged[0].artwork, 'https://is1-ssl.mzstatic.com/utopia.jpg');
  assert.equal(merged[1].title, 'BUTTERFLY EFFECT');
});

test('artistMatchesName matches collaborations in track credits', () => {
  assert.equal(artistMatchesName('Travis Scott', 'travis scott'), true);
  assert.equal(artistMatchesName('Travis Scott feat. Playboi Carti', 'Playboi Carti'), true);
  assert.equal(artistMatchesName('Tyler, The Creator feat. Kali Uchis', 'Tyler, The Creator'), true);
  assert.equal(artistMatchesName('Chase Atlantic & Maggie Lindemann', 'Chase Atlantic'), true);
  assert.equal(artistMatchesName('Scott Walker', 'Travis Scott'), false);
});

test('parseLrc applies standard [offset:±ms] metadata tags', () => {
  const earlier = parseLrc('[offset:+500]\n[00:10.00]Hello');
  assert.equal(earlier[0].time, 9.5);
  const later = parseLrc('[offset:-1000]\n[00:10.00]World');
  assert.equal(later[0].time, 11);
  const clamped = parseLrc('[offset:+5000]\n[00:02.00]Start');
  assert.equal(clamped[0].time, 0);
});

test('lyric timing helpers compensate YouTube latency and round-trip seek time', () => {
  assert.ok(DEFAULT_YOUTUBE_LYRIC_DELAY_SEC >= 0.3 && DEFAULT_YOUTUBE_LYRIC_DELAY_SEC <= 0.6);
  const eff = computeEffectiveLyricTime(10, 'youtube', 0.4);
  assert.ok(Math.abs(eff - (10 - DEFAULT_YOUTUBE_LYRIC_DELAY_SEC - 0.4)) < 0.001);
  assert.equal(computeEffectiveLyricTime(0.1, 'youtube', 0), 0);
  const seek = computeSeekTimeForLyric(eff, 'youtube', 0.4);
  assert.ok(Math.abs(seek - 10) < 0.001);
  assert.equal(formatLyricDelay(0), '0.0s');
  assert.equal(formatLyricDelay(0.4), '+0.4s');
  assert.equal(formatLyricDelay(-0.2), '-0.2s');
  assert.equal(clampLyricDelay(99), 30);
  assert.equal(clampLyricDelay(-99), -30);
});

test('mergeSearchTracks upgrades abstract local and YouTube thumbnail artwork to real album covers', () => {
  const yt: Track[] = [
    {
      id: 'yt-abc12345678',
      title: 'Blinding Lights',
      artist: 'The Weeknd',
      album: 'YouTube Music',
      genre: 'Music',
      duration: 200,
      artwork: 'https://i.ytimg.com/vi/abc12345678/hqdefault.jpg',
      youtubeId: 'abc12345678',
      source: 'youtube',
    },
  ];
  const it: Track[] = [
    {
      id: 'it-1',
      title: 'Blinding Lights',
      artist: 'The Weeknd',
      album: 'After Hours',
      genre: 'Pop',
      duration: 200,
      artwork: 'https://is1-ssl.mzstatic.com/after-hours/600x600bb.jpg',
      source: 'preview',
    },
  ];
  const merged = mergeSearchTracks(yt, it);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].source, 'youtube');
  assert.equal(merged[0].artwork, 'https://is1-ssl.mzstatic.com/after-hours/600x600bb.jpg');
});

test('getHiResBadgeInfo and extractFilenameFromUrl accurately flag FLAC and ALAC only', () => {
  assert.equal(getHiResBadgeInfo('YT', 'YouTube Stream'), null);
  assert.equal(getHiResBadgeInfo('MP3', 'Local MP3'), null);
  assert.equal(getHiResBadgeInfo('AAC', 'AAC Preview'), null);
  assert.equal(getHiResBadgeInfo('WAV', 'Lossless PCM WAV'), null);
  assert.equal(getHiResBadgeInfo(undefined), null);

  const flac = getHiResBadgeInfo('FLAC', 'Lossless FLAC');
  assert.equal(flac?.codec, 'FLAC');
  assert.equal(flac?.tier, 'HD');

  const hiResFlac = getHiResBadgeInfo('FLAC', '24-bit / 96 kHz FLAC');
  assert.equal(hiResFlac?.codec, 'FLAC');
  assert.equal(hiResFlac?.tier, 'HI-RES');

  const alac = getHiResBadgeInfo('ALAC', 'Lossless ALAC');
  assert.equal(alac?.codec, 'ALAC');
  assert.equal(alac?.tier, 'HD');

  const leaf = extractFilenameFromUrl('https://cdn.example.com/audio/02%20-%20Echoes%2024-bit%2096kHz.flac?token=xyz');
  const parsed = parseLocalAudioFilename(leaf);
  assert.equal(parsed.format, 'FLAC');
  assert.equal(parsed.bitrateLabel, '24-bit / 96 kHz FLAC');
});

test('visualizer catalog defines 25 unique presets matching all 25 canvas renderers across 6 vibes', () => {
  assert.equal(VISUALIZER_PRESETS.length, 25);
  const ids = new Set(VISUALIZER_PRESETS.map((p) => p.id));
  assert.equal(ids.size, 25);
  assert.equal(VISUALIZER_RENDERER_IDS.length, 25);
  for (const preset of VISUALIZER_PRESETS) {
    assert.ok(VISUALIZER_RENDERER_IDS.includes(preset.id), `Missing renderer for ${preset.id}`);
  }
  for (const vibe of VIBE_ORDER) {
    const count = VISUALIZER_PRESETS.filter((p) => p.vibe === vibe).length;
    assert.ok(count >= 4, `Expected >= 4 visualizers for vibe ${vibe}, got ${count}`);
  }
  const first = VISUALIZER_PRESETS[0].id;
  assert.equal(getPrevVisualizerId(getNextVisualizerId(first)), first);
});

test('detectTrackVibe and resolveActiveVisualizer switch cleanly by song vibe and mode', () => {
  const blinding = { id: 'tr-blinding-lights', title: 'Blinding Lights', artist: 'The Weeknd', genre: 'Pop', bpm: 171 };
  const swim = { id: 'tr-chase-swim', title: 'SWIM', artist: 'Chase Atlantic', genre: 'Alternative', bpm: 120 };
  const sicko = { id: 'tr-travis-sicko', title: 'SICKO MODE', artist: 'Travis Scott', genre: 'Hip-Hop', bpm: 155 };
  const piano = { id: 'tr-merry-christmas', title: 'Merry Christmas Mr. Lawrence', artist: 'Ryuichi Sakamoto', genre: 'Classical', bpm: 84 };

  assert.equal(detectTrackVibe(blinding).vibe, 'euphoric');
  assert.equal(detectTrackVibe(swim).vibe, 'midnight');
  assert.equal(detectTrackVibe(sicko).vibe, 'hype');
  assert.equal(detectTrackVibe(piano).vibe, 'serene');

  const autoBlinding = resolveActiveVisualizer(blinding, DEFAULT_VISUALIZER_PREFS);
  const autoSicko = resolveActiveVisualizer(sicko, DEFAULT_VISUALIZER_PREFS);
  assert.notEqual(autoBlinding.preset.id, autoSicko.preset.id);
  assert.equal(autoSicko.vibe, 'hype');

  // Flow mode advances within the active vibe
  const flow0 = resolveActiveVisualizer(swim, { ...DEFAULT_VISUALIZER_PREFS, mode: 'flow' }, 0);
  const flow1 = resolveActiveVisualizer(swim, { ...DEFAULT_VISUALIZER_PREFS, mode: 'flow' }, 1);
  assert.notEqual(flow0.preset.id, flow1.preset.id);
  assert.equal(flow0.preset.vibe, 'midnight');
  assert.equal(flow1.preset.vibe, 'midnight');

  // Locked mode preserves chosen visualizer across tracks
  const locked = resolveActiveVisualizer(sicko, { mode: 'locked', visualizerId: 'vinyl-grooves', vibeOverride: 'auto' });
  assert.equal(locked.preset.id, 'vinyl-grooves');
});

import {
  BRAND_SLOGAN,
  calculateMoodStreak,
  getAllSeasonThemes,
  getRealTimeSeasonContext,
  getSeasonTheme,
  getTimeOfDayRoutine,
  getTodayDateKey,
  recordMoodEntry,
} from './seasons';
import {
  FULL_CATALOG_TRACKS,
  buildDynamicCuratedBento,
  getGenreTrackCounts,
  getGlobalTrendingTracks,
} from './expandedCatalog';
import { GENRES } from '../data/catalog';

test('getAllSeasonThemes provides all 12 months and December features Christmas & New Year', () => {
  const all = getAllSeasonThemes();
  assert.equal(all.length, 12);
  const ids = new Set(all.map((t) => t.id));
  assert.equal(ids.size, 12);
  for (const theme of all) {
    assert.equal(theme.slogan, BRAND_SLOGAN);
    assert.equal(theme.slogan, 'Music Make Me Move');
  }
  const dec = getSeasonTheme(new Date('2026-12-16T12:00:00Z'));
  assert.equal(dec.month, 11);
  assert.match(dec.title, /Christmas.*New Year/i);
  const apr = getSeasonTheme(new Date('2026-04-10T12:00:00Z'));
  assert.equal(apr.month, 3);
  assert.equal(apr.monthName, 'April');
});

test('real-time routine adapts automatically to time of day and calendar season', () => {
  assert.equal(getTimeOfDayRoutine(new Date(2026, 11, 16, 8, 30)).id, 'morning');
  assert.equal(getTimeOfDayRoutine(new Date(2026, 11, 16, 14, 0)).id, 'afternoon');
  assert.equal(getTimeOfDayRoutine(new Date(2026, 11, 16, 19, 15)).id, 'evening');
  assert.equal(getTimeOfDayRoutine(new Date(2026, 11, 16, 23, 45)).id, 'night');

  const ctx = getRealTimeSeasonContext(new Date(2026, 11, 16, 12, 0));
  assert.equal(ctx.season.month, 11);
  assert.equal(ctx.routine.id, 'afternoon');
  assert.match(ctx.formattedDate, /December/);
});

test('mood tracker records daily entries cleanly and calculates consecutive streaks', () => {
  const day1 = new Date('2026-12-14T10:00:00');
  const day2 = new Date('2026-12-15T10:00:00');
  const day3 = new Date('2026-12-16T10:00:00');

  let log = recordMoodEntry([], 'cozy', day1);
  log = recordMoodEntry(log, 'dreamy', day2);
  log = recordMoodEntry(log, 'euphoric', day3);
  assert.equal(log.length, 3);
  assert.equal(log[0].dateKey, getTodayDateKey(day3));
  assert.equal(log[0].moodId, 'euphoric');
  assert.equal(calculateMoodStreak(log, day3), 3);

  // Updating today's mood replaces today's entry without duplicating
  log = recordMoodEntry(log, 'focused', day3);
  assert.equal(log.length, 3);
  assert.equal(log[0].moodId, 'focused');
});

test('expanded catalog guarantees 1000+ Global Trending Daily and 500+ tracks in every genre', () => {
  const globalTrending = getGlobalTrendingTracks('All');
  assert.ok(globalTrending.length >= 1000, `Expected >= 1000 global trending songs, got ${globalTrending.length}`);

  const counts = getGenreTrackCounts();
  assert.ok(counts.All >= 1000);
  for (const genre of GENRES) {
    if (genre === 'All') continue;
    const genreList = getGlobalTrendingTracks(genre);
    assert.ok(genreList.length >= 500, `Expected >= 500 songs in ${genre}, got ${genreList.length}`);
    assert.equal(counts[genre], genreList.length);
  }
  assert.ok(FULL_CATALOG_TRACKS.length >= 8000);
});

test('buildDynamicCuratedBento refreshes tiles across visit seeds and adapts to mood', () => {
  const dec = getSeasonTheme(new Date('2026-12-16T12:00:00Z'));
  const tilesA = buildDynamicCuratedBento({
    favoriteArtists: ['The Weeknd'],
    favoriteGenres: ['Pop'],
    history: [],
    moodId: 'euphoric',
    season: dec,
    refreshSeed: 101,
  });
  const tilesB = buildDynamicCuratedBento({
    favoriteArtists: ['The Weeknd'],
    favoriteGenres: ['Pop'],
    history: [],
    moodId: 'cozy',
    season: dec,
    refreshSeed: 202,
  });
  assert.equal(tilesA.length, 5);
  assert.equal(tilesB.length, 5);
  assert.notEqual(tilesA[0].title, tilesB[0].title);
  assert.ok(tilesA[0].playlist.tracks.length >= 6);
});

import {
  computeSmoothLoopPhase,
  normalizeOrientationTilt,
  normalizePointerTilt,
  sampleChromeWaveAmplitude,
  stepTiltSpring,
} from './visualizerMotion';
import {
  buildMediaArtworkList,
  clampMediaPosition,
  createSilentKeepAliveWavDataUrl,
} from './mediaSession';

test('visualizerMotion clamps gyroscope and pointer tilt and computes seamless loop wave', () => {
  const neutral = normalizeOrientationTilt(42, 0);
  assert.deepEqual(neutral, { x: 0, y: 0 });

  const tilted = normalizeOrientationTilt(90, -60);
  assert.equal(tilted.x, -1);
  assert.equal(tilted.y, 1);

  const ptr = normalizePointerTilt(150, 50, { left: 0, top: 0, width: 200, height: 100 });
  assert.ok(Math.abs(ptr.x - 0.5) < 0.001);
  assert.ok(Math.abs(ptr.y - 0) < 0.001);

  const next = stepTiltSpring({ x: 0, y: 0 }, { x: 1, y: -1 }, 0.05);
  assert.ok(next.x > 0.2 && next.x < 0.6);
  assert.ok(next.y < -0.2 && next.y > -0.6);

  // Seamless periodic loop closure: t=0 and t=cycleDuration produce identical phase and wave amplitude
  const phase0 = computeSmoothLoopPhase(0, 12);
  const phase12 = computeSmoothLoopPhase(12, 12);
  assert.equal(phase0, 0);
  assert.equal(phase12, 0);
  assert.ok(Math.abs(sampleChromeWaveAmplitude(0.35, phase0, 1, 0.7) - sampleChromeWaveAmplitude(0.35, phase12, 1, 0.7)) < 1e-9);
  assert.ok(Math.abs(sampleChromeWaveAmplitude(0, 1.2, 0, 0.5) - sampleChromeWaveAmplitude(1, 1.2, 0, 0.5)) < 1e-9);
});

test('mediaSession helpers resolve absolute artwork URLs, clamp position, and build valid WAV anchor', () => {
  const art = buildMediaArtworkList('/src/assets/images/cover.jpg', 'https://musesix.app');
  assert.ok(art.length >= 2);
  assert.equal(art[0].src, 'https://musesix.app/src/assets/images/cover.jpg');
  assert.equal(art.some((item) => item.src.endsWith('/pwa-512x512.png')), true);

  assert.equal(clampMediaPosition(10, 0), null);
  assert.deepEqual(clampMediaPosition(250, 200), {
    duration: 200,
    playbackRate: 1,
    position: 200,
  });

  const wavUrl = createSilentKeepAliveWavDataUrl();
  assert.ok(wavUrl.startsWith('data:audio/wav;base64,UklGR'));
});

import {
  ZODIAC_SIGNS,
  getZodiacInfo,
  sanitizeUserProfileInput,
} from './profileZodiac';
import {
  DUO_MAX_MEMBERS,
  SWEETHEART_MAX_MEMBERS,
  TEAM_MAX_MEMBERS,
  buildRoomInviteUrl,
  canJoinRoom,
  canSwitchRoomMode,
  computeSyncedPositionSec,
  formatSweetheartStatusText,
  generateRoomCode,
  getRoomMaxMembers,
  isRoomCodeValid,
  isSweetheartActive,
} from './sessionRooms';

test('ZODIAC_SIGNS includes all 12 signs and sanitizeUserProfileInput validates editable fields', () => {
  assert.equal(ZODIAC_SIGNS.length, 12);
  const scorpio = getZodiacInfo('Scorpio');
  assert.equal(scorpio?.id, 'scorpio');
  assert.equal(scorpio?.symbol, '♏');

  const ok = sanitizeUserProfileInput({
    displayName: '  Zara  ',
    ageInput: '24',
    zodiacSign: 'Libra',
    bio: 'Vinyl collector & late-night R&B.',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.displayName, 'Zara');
  assert.equal(ok.age, 24);
  assert.equal(ok.zodiacSign, 'libra');

  const invalidAge = sanitizeUserProfileInput({
    displayName: 'Kid',
    ageInput: '9',
    zodiacSign: 'aries',
    bio: '',
  });
  assert.equal(invalidAge.valid, false);
});

test('sessionRooms enforces strict 2-person cap on Duo & Sweetheart Mode while allowing Team groups', () => {
  assert.equal(getRoomMaxMembers('duo'), DUO_MAX_MEMBERS);
  assert.equal(getRoomMaxMembers('sweetheart'), SWEETHEART_MAX_MEMBERS);
  assert.equal(getRoomMaxMembers('team'), TEAM_MAX_MEMBERS);
  assert.equal(SWEETHEART_MAX_MEMBERS, 2);

  const code = generateRoomCode(() => 0.5);
  assert.equal(isRoomCodeValid(code), true);
  assert.equal(buildRoomInviteUrl('https://musesix.app/', code), `https://musesix.app/?room=${code}`);

  const p1 = { peerId: 'p1', uid: 'u1', displayName: 'A', photoInitials: 'A', isGuest: true, deviceLabel: 'Web', joinedAt: 1, isHost: true };
  const p2 = { peerId: 'p2', uid: 'u2', displayName: 'B', photoInitials: 'B', isGuest: true, deviceLabel: 'Phone', joinedAt: 2, isHost: false };
  const sweetheartRoom = { mode: 'sweetheart' as const, maxMembers: 2, members: [p1, p2] };

  assert.equal(isSweetheartActive(sweetheartRoom), true);
  assert.equal(canJoinRoom(sweetheartRoom, 'p2').ok, true);
  const thirdJoin = canJoinRoom(sweetheartRoom, 'p3');
  assert.equal(thirdJoin.ok, false);
  assert.match(thirdJoin.reason || '', /2 people/);

  assert.equal(canSwitchRoomMode(3, 'sweetheart').ok, false);
  assert.equal(canSwitchRoomMode(2, 'sweetheart').ok, true);

  const pos = computeSyncedPositionSec(
    { positionSec: 40, isPlaying: true, updatedAt: 10_000, track: { id: 't', title: 'S', artist: 'A', album: 'B', genre: 'Pop', duration: 200, source: 'youtube' } },
    15_000,
  );
  assert.equal(pos, 45);
  assert.equal(
    formatSweetheartStatusText({ songTitle: 'Die For You', songArtist: 'The Weeknd', partnerName: 'Mia' }),
    'Listening to Die For You with Mia — The Weeknd',
  );
});

import { smoothSpectrumBins } from './visualizerMotion';
import {
  CASSETTE_DIMENSIONS,
  createInitialCassetteOrbit,
  detectSoftwareWebGLRenderer,
  stepCassetteOrbit,
  stepTapeSpoolAngle,
} from './cassette3dMath';
import { MOOD_DEFINITIONS } from './seasons';

test('smoothSpectrumBins dampens jagged frequency spikes smoothly', () => {
  const spiky = [0, 0, 1, 0, 0, 0];
  const smoothed = smoothSpectrumBins(spiky, 3);
  assert.equal(smoothed.length, 6);
  assert.ok(smoothed[2] < 0.55);
  assert.ok(smoothed[1] > 0.1 && smoothed[3] > 0.1);
});

test('MOOD_DEFINITIONS carry expressive emojis for all moods', () => {
  assert.equal(MOOD_DEFINITIONS.length, 6);
  for (const m of MOOD_DEFINITIONS) {
    assert.ok(m.emoji.length > 0, `Expected emoji for mood ${m.id}`);
  }
});

test('cassette3dMath rotates 360 degrees continuously and detects software WebGL', () => {
  assert.ok(CASSETTE_DIMENSIONS.shellDepth >= 0.4);
  let state = createInitialCassetteOrbit();
  const initialYaw = state.yaw;
  let maxDelta = 0;
  let totalYaw = 0;
  for (let i = 1; i <= 240; i += 1) {
    const prev = state.yaw;
    state = stepCassetteOrbit(state, i * 0.05, 0.05, true, false);
    const step = ((state.yaw - prev) + Math.PI * 2) % (Math.PI * 2);
    totalYaw += step;
    if (step > maxDelta) maxDelta = step;
  }
  assert.ok(totalYaw > Math.PI * 1.9, `Expected full 360-degree orbit, got ${totalYaw}`);
  assert.ok(maxDelta < 0.2);
  assert.notEqual(state.yaw, initialYaw);

  assert.equal(stepTapeSpoolAngle(1.0, 0.05, false), 1.0);
  assert.ok(stepTapeSpoolAngle(1.0, 0.05, true) > 1.0);
  assert.equal(detectSoftwareWebGLRenderer('Google SwiftShader'), true);
  assert.equal(detectSoftwareWebGLRenderer('Apple M3 Pro GPU'), false);
});

import fs from 'node:fs';
import path from 'node:path';
import {
  BRAND_ASSETS,
  BRAND_ASSET_CROPS,
  BRAND_NAME,
  BRAND_TAGLINE,
  MUSESIX_PALETTE,
  buildStarburstArmEndpoints,
  keyBlackBackgroundToAlpha,
} from './brandTheme';

test('brandTheme points exclusively to existing MuseSIX assets and defines calibrated crops', () => {
  assert.equal(BRAND_NAME, 'MuseSIX');
  assert.equal(BRAND_TAGLINE, 'Music Make Me Move');
  assert.equal(MUSESIX_PALETTE.irisPrimary, '#6E71D8');

  for (const url of Object.values(BRAND_ASSETS)) {
    assert.ok(url.startsWith('/'), `Expected root-relative asset path, got ${url}`);
    assert.equal(url.includes('/assets/brand/'), false, `Legacy missing /assets/brand path detected: ${url}`);
    const diskPath = path.resolve(process.cwd(), 'public', url.slice(1));
    assert.equal(fs.existsSync(diskPath), true, `Expected public asset file to exist at ${diskPath}`);
  }

  assert.ok(BRAND_ASSET_CROPS.wordmark.aspectRatio > 3);
  assert.ok(BRAND_ASSET_CROPS.wordmark.widthPercent > 180);
  assert.ok(BRAND_ASSET_CROPS.markIcon.scale > 1.3);

  const starburst = buildStarburstArmEndpoints(50, 50, 20, 8);
  assert.equal(starburst.length, 4);
  assert.ok(Math.abs(starburst[0].x2 - 70) < 0.001);
});

test('keyBlackBackgroundToAlpha strips pure black background while preserving crisp iris ink', () => {
  const rgba = new Uint8ClampedArray([
    0, 0, 0, 255,       // Pure black matte -> alpha 0
    110, 113, 216, 255, // MuseSIX #6E71D8 ink -> alpha 255
    55, 56, 108, 255,   // Anti-aliased edge -> partial alpha
  ]);
  keyBlackBackgroundToAlpha(rgba);
  assert.equal(rgba[3], 0);
  assert.equal(rgba[7], 255);
  assert.ok(rgba[11] > 180 && rgba[11] <= 255);

  const lightTinted = new Uint8ClampedArray([110, 113, 216, 255]);
  keyBlackBackgroundToAlpha(lightTinted, [72, 75, 184]);
  assert.deepEqual(Array.from(lightTinted), [72, 75, 184, 255]);
});


