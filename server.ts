import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import type { SessionMode, SyncParticipant, SyncRoom, SyncRoomMessage, Track } from './src/types';
import {
  canJoinRoom,
  canSwitchRoomMode,
  generateRoomCode,
  getRoomMaxMembers,
  normalizeRoomCode,
} from './src/utils/sessionRooms';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

// Lightweight in-memory rate limiter for API routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMinute: number, bucketPrefix: string) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || 'local';
    const key = `${bucketPrefix}:${ip}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);
    if (!existing || now > existing.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (existing.count >= maxPerMinute) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    existing.count += 1;
    next();
  };
}

// Simple TTL cache for search/lyrics lookups
const responseCache = new Map<string, { data: unknown; expiresAt: number }>();
function getCached<T>(key: string): T | null {
  const hit = responseCache.get(key);
  if (!hit || Date.now() > hit.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return hit.data as T;
}
function setCached(key: string, data: unknown, ttlMs: number) {
  if (responseCache.size > 400) {
    const firstKey = responseCache.keys().next().value;
    if (firstKey) responseCache.delete(firstKey);
  }
  responseCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function parseDurationText(raw?: string): number {
  if (!raw || typeof raw !== 'string') return 0;
  const parts = raw.trim().split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function cleanTrackTitle(rawTitle: string): string {
  return rawTitle
    .replace(/\s*\((Official\s*(Music\s*)?Video|Official\s*Audio|Lyric\s*Video|Audio|HD|4K|Visualizer)\)/gi, '')
    .replace(/\s*\[(Official\s*(Music\s*)?Video|Official\s*Audio|Lyric\s*Video|Audio|HD|4K|Visualizer)\]/gi, '')
    .replace(/\s*\|\s*Official.*$/i, '')
    .trim();
}

interface SearchTrackResult {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  duration: number;
  artwork?: string;
  youtubeId?: string;
  previewUrl?: string;
  source: 'youtube' | 'preview';
  format: 'YT' | 'AAC';
  bitrateLabel: string;
}

const VALID_YT_ID = /^[a-zA-Z0-9_-]{11}$/;
const YT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UNWANTED_VARIANT_RE =
  /\b(sped\s*up|slowed|reverb|nightcore|8d\s*audio|karaoke|instrumental|tribute|lullaby|reaction|1\s*hour|bass\s*boosted|drumless|clean\s*version|chipmunk)\b/i;
const SOFT_VARIANT_RE = /\b(remix|cover|live\s+at|concert|acoustic|unplugged|extended|mashup|edit|piano\s+version)\b/i;

function normalizeMatchText(raw?: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*\((feat\.?|ft\.?|featuring|with|official[^)]*|remaster[^)]*|audio|video|explicit|clean|single|deluxe|bonus)[^)]*\)/gi, '')
    .replace(/\s*\[(feat\.?|ft\.?|featuring|with|official[^\]]*|remaster[^\]]*|audio|video|explicit|clean|hd|4k)[^\]]*\]/gi, '')
    .replace(/\s+(feat\.?|ft\.?|featuring)\s+.*$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function primaryArtistName(raw?: string): string {
  return (raw || '')
    .replace(/\s*\((feat\.?|ft\.?|featuring|with)[^)]*\)/gi, '')
    .replace(/\s+(feat\.?|ft\.?|featuring|with)\s+.*$/i, '')
    .split(/\s*(?:&|×|\/|,)\s*/)[0]
    .trim();
}

interface RawYouTubeCandidate {
  videoId: string;
  rawTitle: string;
  rawChannel: string;
  duration: number;
  thumbUrl?: string;
}

function extractYouTubeCandidates(data: unknown, maxItems = 20): RawYouTubeCandidate[] {
  const results: RawYouTubeCandidate[] = [];
  const seen = new Set<string>();

  function walk(node: unknown, depth = 0) {
    if (!node || typeof node !== 'object' || depth > 16 || results.length >= maxItems) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }
    const obj = node as Record<string, unknown>;
    const vr = obj.videoRenderer as Record<string, unknown> | undefined;
    if (vr && typeof vr.videoId === 'string' && VALID_YT_ID.test(vr.videoId) && !seen.has(vr.videoId)) {
      const lengthText = (vr.lengthText as Record<string, unknown> | undefined)?.simpleText;
      const duration = parseDurationText(typeof lengthText === 'string' ? lengthText : undefined);
      if (duration >= 45 && duration <= 900) {
        const titleRuns = (vr.title as Record<string, unknown> | undefined)?.runs as Array<{ text?: string }> | undefined;
        const rawTitle = titleRuns?.map((r) => r.text || '').join('') || '';
        const ownerRuns = (vr.ownerText as Record<string, unknown> | undefined)?.runs as Array<{ text?: string }> | undefined;
        const rawChannel = ownerRuns?.map((r) => r.text || '').join('') || 'Unknown Artist';
        const thumbs = (vr.thumbnail as Record<string, unknown> | undefined)?.thumbnails as Array<{ url?: string }> | undefined;
        const thumbUrl = thumbs && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : undefined;
        seen.add(vr.videoId);
        results.push({ videoId: vr.videoId, rawTitle, rawChannel, duration, thumbUrl });
      }
      return;
    }
    for (const value of Object.values(obj)) {
      walk(value, depth + 1);
    }
  }

  walk(data);
  return results;
}

function candidateToSearchTrack(c: RawYouTubeCandidate): SearchTrackResult | null {
  let title = cleanTrackTitle(c.rawTitle);
  let artist = c.rawChannel.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim() || 'Unknown Artist';
  if (title.includes(' - ')) {
    const [maybeArtist, ...rest] = title.split(' - ');
    const restTitle = rest.join(' - ').trim();
    if (maybeArtist.trim().length > 0 && maybeArtist.trim().length <= 48 && restTitle.length > 0) {
      artist = maybeArtist.trim();
      title = restTitle;
    }
  }
  if (!title) return null;
  return {
    id: `yt-${c.videoId}`,
    title: title.slice(0, 140),
    artist: artist.slice(0, 100),
    album: 'YouTube Music',
    genre: 'Music',
    duration: c.duration,
    artwork: c.thumbUrl && c.thumbUrl.startsWith('https://') ? c.thumbUrl : `https://i.ytimg.com/vi/${c.videoId}/hqdefault.jpg`,
    youtubeId: c.videoId,
    source: 'youtube',
    format: 'YT',
    bitrateLabel: 'YouTube Stream',
  };
}

function scoreYouTubeCandidate(
  c: RawYouTubeCandidate,
  query: string,
  targetDuration?: number,
): number {
  const qLow = query.toLowerCase();
  const tl = c.rawTitle.toLowerCase();
  const cl = c.rawChannel.toLowerCase();
  let score = 0;

  if (cl.endsWith(' - topic')) score += 38;
  if (/\bofficial\s*audio\b|\(audio\)|\[audio\]/i.test(tl)) score += 32;
  if (/\bofficial\s*lyric\s*video\b|\bofficial\s*visualizer\b/i.test(tl)) score += 16;
  if (cl.includes('vevo')) score += 14;
  // Deprioritize full music videos because they frequently include cinematic intros
  if (/\bofficial\s*(music\s*)?video\b|\bvideo\s*oficial\b/i.test(tl)) score -= 18;

  if (UNWANTED_VARIANT_RE.test(tl) && !UNWANTED_VARIANT_RE.test(qLow)) score -= 80;
  if (SOFT_VARIANT_RE.test(tl) && !SOFT_VARIANT_RE.test(qLow)) score -= 28;

  if (targetDuration && targetDuration > 30) {
    const diff = Math.abs(c.duration - targetDuration);
    score += Math.max(-60, 35 - diff * 2.5);
  }
  return score;
}

async function searchYouTubeWeb(query: string, limitCount = 12): Promise<SearchTrackResult[]> {
  const cacheKey = `yt-web:${query.toLowerCase()}:${limitCount}`;
  const cached = getCached<SearchTrackResult[]>(cacheKey);
  if (cached) return cached;

  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${query} official audio`)}`;
  const resp = await fetchWithTimeout(
    url,
    {
      headers: {
        'User-Agent': YT_USER_AGENT,
        'Accept-Language': 'en-US,en;q=0.9',
        Cookie: 'CONSENT=YES+cb; SOCS=CAI',
      },
      redirect: 'follow',
    },
    6500,
  );
  if (!resp.ok) throw new Error(`YouTube web returned ${resp.status}`);
  const html = await resp.text();
  const marker = 'var ytInitialData = ';
  const start = html.indexOf(marker);
  if (start < 0) throw new Error('ytInitialData missing');
  const end = html.indexOf(';</script>', start);
  if (end < 0) throw new Error('ytInitialData terminator missing');
  const data = JSON.parse(html.slice(start + marker.length, end)) as unknown;

  const candidates = extractYouTubeCandidates(data, Math.min(limitCount + 12, 28));
  const qAllowsUnwanted = UNWANTED_VARIANT_RE.test(query);
  const filtered = candidates.filter((c) => qAllowsUnwanted || !UNWANTED_VARIANT_RE.test(c.rawTitle));
  filtered.sort((a, b) => scoreYouTubeCandidate(b, query) - scoreYouTubeCandidate(a, query));

  const tracks = filtered
    .map(candidateToSearchTrack)
    .filter((t): t is SearchTrackResult => Boolean(t))
    .slice(0, limitCount);

  if (tracks.length > 0) setCached(cacheKey, tracks, 15 * 60_000);
  return tracks;
}

async function searchYouTubeInnerTube(query: string, limitCount = 12): Promise<SearchTrackResult[]> {
  const cacheKey = `yt:${query.toLowerCase()}:${limitCount}`;
  const cached = getCached<SearchTrackResult[]>(cacheKey);
  if (cached) return cached;

  const endpoint = 'https://www.youtube.com/youtubei/v1/search?prettyPrint=false';
  const payload = {
    context: {
      client: {
        clientName: 'WEB',
        clientVersion: '2.20251201.00.00',
        hl: 'en',
        gl: 'US',
      },
    },
    query: `${query} official audio`,
  };

  const resp = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': YT_USER_AGENT,
        'Accept-Language': 'en-US,en;q=0.9',
      },
      body: JSON.stringify(payload),
    },
    6000,
  );

  if (!resp.ok) {
    throw new Error(`YouTube upstream returned ${resp.status}`);
  }

  const data = (await resp.json()) as Record<string, unknown>;
  const candidates = extractYouTubeCandidates(data, limitCount + 8);
  const qAllowsUnwanted = UNWANTED_VARIANT_RE.test(query);
  const filtered = candidates.filter((c) => qAllowsUnwanted || !UNWANTED_VARIANT_RE.test(c.rawTitle));
  filtered.sort((a, b) => scoreYouTubeCandidate(b, query) - scoreYouTubeCandidate(a, query));
  const results = filtered
    .map(candidateToSearchTrack)
    .filter((t): t is SearchTrackResult => Boolean(t))
    .slice(0, limitCount);

  if (results.length > 0) {
    setCached(cacheKey, results, 10 * 60_000);
  }
  return results;
}

async function isYouTubeEmbeddable(videoId: string): Promise<boolean> {
  try {
    const resp = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      {},
      3500,
    );
    return resp.ok;
  } catch {
    return false;
  }
}

async function searchItunes(query: string, limitCount = 12): Promise<SearchTrackResult[]> {
  const cacheKey = `itunes:${query.toLowerCase()}:${limitCount}`;
  const cached = getCached<SearchTrackResult[]>(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    term: query,
    media: 'music',
    entity: 'song',
    limit: String(limitCount),
  });
  const resp = await fetchWithTimeout(`https://itunes.apple.com/search?${params.toString()}`, {}, 6500);
  if (!resp.ok) throw new Error(`iTunes upstream returned ${resp.status}`);
  const data = (await resp.json()) as {
    results?: Array<{
      trackId?: number;
      trackName?: string;
      artistName?: string;
      collectionName?: string;
      primaryGenreName?: string;
      trackTimeMillis?: number;
      artworkUrl100?: string;
      previewUrl?: string;
    }>;
  };
  const items: SearchTrackResult[] = (data.results || [])
    .filter((r) => r.trackId && r.trackName && r.artistName)
    .map((r) => ({
      id: `it-${r.trackId}`,
      title: String(r.trackName).slice(0, 140),
      artist: String(r.artistName).slice(0, 100),
      album: String(r.collectionName || 'Single').slice(0, 120),
      genre: String(r.primaryGenreName || 'Pop').slice(0, 40),
      duration: Math.max(30, Math.round((r.trackTimeMillis || 180_000) / 1000)),
      artwork: r.artworkUrl100 ? r.artworkUrl100.replace('100x100bb', '600x600bb') : undefined,
      previewUrl: r.previewUrl && r.previewUrl.startsWith('https://') ? r.previewUrl : undefined,
      source: 'preview',
      format: 'AAC',
      bitrateLabel: 'AAC Preview',
    }));

  if (items.length > 0) setCached(cacheKey, items, 10 * 60_000);
  return items;
}

async function searchDeezerTracks(query: string, limitCount = 20, timeoutMs = 4500): Promise<SearchTrackResult[]> {
  const cacheKey = `dz-tracks:${query.toLowerCase()}:${limitCount}`;
  const cached = getCached<SearchTrackResult[]>(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    q: query,
    limit: String(limitCount),
  });
  const resp = await fetchWithTimeout(`https://api.deezer.com/search/track?${params.toString()}`, {}, timeoutMs);
  if (!resp.ok) throw new Error(`Deezer track search returned ${resp.status}`);
  const data = (await resp.json()) as {
    data?: Array<{
      id?: number;
      title?: string;
      title_short?: string;
      duration?: number;
      preview?: string;
      artist?: { name?: string };
      album?: { title?: string; cover_big?: string; cover_xl?: string; cover_medium?: string };
    }>;
  };
  const items: SearchTrackResult[] = (data.data || [])
    .filter((r) => r.id && r.title && r.artist?.name)
    .map((r) => {
      const cover = r.album?.cover_big || r.album?.cover_xl || r.album?.cover_medium;
      return {
        id: `dz-${r.id}`,
        title: String(r.title_short || r.title).slice(0, 140),
        artist: String(r.artist?.name).slice(0, 100),
        album: String(r.album?.title || 'Single').slice(0, 120),
        genre: 'Music',
        duration: Math.max(30, Math.round(r.duration || 180)),
        artwork: cover && cover.startsWith('https://') ? cover : undefined,
        previewUrl: r.preview && r.preview.startsWith('https://') ? r.preview : undefined,
        source: 'preview',
        format: 'AAC',
        bitrateLabel: 'AAC Preview',
      };
    });

  if (items.length > 0) setCached(cacheKey, items, 15 * 60_000);
  return items;
}

interface SearchArtistResult {
  id: string;
  name: string;
  genre: string;
  region: string;
  artwork?: string;
  fanCount?: number;
}

async function searchDeezerArtists(query: string, limitCount = 12): Promise<SearchArtistResult[]> {
  const params = new URLSearchParams({ q: query, limit: String(limitCount) });
  const resp = await fetchWithTimeout(`https://api.deezer.com/search/artist?${params.toString()}`, {}, 6000);
  if (!resp.ok) throw new Error(`Deezer upstream returned ${resp.status}`);
  const data = (await resp.json()) as {
    data?: Array<{
      id?: number;
      name?: string;
      picture_medium?: string;
      picture_big?: string;
      nb_fan?: number;
    }>;
  };
  return (data.data || [])
    .filter((a) => a.id && typeof a.name === 'string' && a.name.trim().length > 0)
    .map((a) => {
      const pic = a.picture_medium || a.picture_big || '';
      const validPic =
        pic.startsWith('https://') && !pic.includes('/images/artist//') && !pic.includes('/artist/d41d8cd98f00b204e9800998ecf8427e')
          ? pic
          : undefined;
      return {
        id: `dz-a-${a.id}`,
        name: String(a.name).trim().slice(0, 60),
        genre: 'Music',
        region: 'Global',
        artwork: validPic,
        fanCount: typeof a.nb_fan === 'number' && Number.isFinite(a.nb_fan) ? a.nb_fan : 0,
      };
    });
}

async function searchItunesArtists(query: string, limitCount = 12): Promise<SearchArtistResult[]> {
  const params = new URLSearchParams({
    term: query,
    media: 'music',
    entity: 'musicArtist',
    limit: String(limitCount),
  });
  const resp = await fetchWithTimeout(`https://itunes.apple.com/search?${params.toString()}`, {}, 6000);
  if (!resp.ok) throw new Error(`iTunes artist upstream returned ${resp.status}`);
  const data = (await resp.json()) as {
    results?: Array<{
      artistId?: number;
      artistName?: string;
      primaryGenreName?: string;
    }>;
  };
  return (data.results || [])
    .filter((a) => a.artistId && typeof a.artistName === 'string' && a.artistName.trim().length > 0)
    .map((a) => ({
      id: `it-a-${a.artistId}`,
      name: String(a.artistName).trim().slice(0, 60),
      genre: typeof a.primaryGenreName === 'string' && a.primaryGenreName.trim() ? a.primaryGenreName.trim().slice(0, 40) : 'Music',
      region: 'Global',
      fanCount: 0,
    }));
}

function isValidArtistPhotoUrl(url?: string): url is string {
  return (
    typeof url === 'string' &&
    url.startsWith('https://') &&
    !url.includes('/images/artist//') &&
    !url.includes('/artist/d41d8cd98f00b204e9800998ecf8427e')
  );
}

function isJointCreditName(name: string): boolean {
  return /\s(&|and|,|feat\.?|ft\.?|with|x)\s/i.test(name);
}

async function lookupWikipediaArtistPhoto(name: string): Promise<string | undefined> {
  try {
    const slug = encodeURIComponent(name.trim().replace(/\s+/g, '_'));
    const resp = await fetchWithTimeout(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`,
      { headers: { 'User-Agent': 'MuseSix/1.0 (music streaming app)' } },
      4000,
    );
    if (!resp.ok) return undefined;
    const data = (await resp.json()) as {
      type?: string;
      thumbnail?: { source?: string };
    };
    if (data.type !== 'standard') return undefined;
    const src = data.thumbnail?.source;
    return src && src.startsWith('https://') && !src.endsWith('.svg.png') ? src : undefined;
  } catch {
    return undefined;
  }
}

async function lookupItunesArtistPhoto(name: string): Promise<string | undefined> {
  try {
    const params = new URLSearchParams({
      term: name.trim(),
      media: 'music',
      entity: 'song',
      limit: '5',
    });
    const resp = await fetchWithTimeout(`https://itunes.apple.com/search?${params.toString()}`, {}, 4000);
    if (!resp.ok) return undefined;
    const data = (await resp.json()) as {
      results?: Array<{ artistName?: string; artworkUrl100?: string }>;
    };
    const needle = name.trim().toLowerCase();
    const hit =
      (data.results || []).find(
        (r) => r.artistName && r.artistName.trim().toLowerCase() === needle && r.artworkUrl100,
      ) ||
      (data.results || []).find(
        (r) => r.artistName && r.artistName.toLowerCase().includes(needle) && r.artworkUrl100,
      );
    if (!hit?.artworkUrl100) return undefined;
    const url = hit.artworkUrl100.replace('100x100bb', '300x300bb');
    return url.startsWith('https://') ? url : undefined;
  } catch {
    return undefined;
  }
}

async function resolveArtistPhoto(name: string): Promise<string | undefined> {
  const clean = name.trim().slice(0, 60);
  if (!clean) return undefined;
  const key = `artist-photo:${clean.toLowerCase()}`;
  const cached = getCached<{ url: string | null }>(key);
  if (cached) return cached.url || undefined;

  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const targetNorm = norm(clean);

  // 1. Deezer official artist portrait
  try {
    const dz = await searchDeezerArtists(clean, 8);
    const withPic = dz.filter((a) => isValidArtistPhotoUrl(a.artwork));
    const exact = withPic
      .filter((a) => norm(a.name) === targetNorm)
      .sort((a, b) => (b.fanCount || 0) - (a.fanCount || 0))[0];
    if (exact?.artwork) {
      setCached(key, { url: exact.artwork }, 24 * 60 * 60_000);
      return exact.artwork;
    }
    const prefix = withPic
      .filter((a) => a.name.toLowerCase().startsWith(clean.toLowerCase()) && !isJointCreditName(a.name))
      .sort((a, b) => (b.fanCount || 0) - (a.fanCount || 0))[0];
    if (prefix?.artwork) {
      setCached(key, { url: prefix.artwork }, 24 * 60 * 60_000);
      return prefix.artwork;
    }
  } catch {
    // Fall through to Wikipedia
  }

  // 2. Wikipedia REST portrait thumbnail
  const wiki = await lookupWikipediaArtistPhoto(clean);
  if (wiki) {
    setCached(key, { url: wiki }, 24 * 60 * 60_000);
    return wiki;
  }

  // 3. iTunes song artwork fallback
  const itunes = await lookupItunesArtistPhoto(clean);
  if (itunes) {
    setCached(key, { url: itunes }, 24 * 60 * 60_000);
    return itunes;
  }

  setCached(key, { url: null }, 60 * 60_000);
  return undefined;
}

// 0a. Batch resolve artist photos (for saved/followed or custom artists)
app.post('/api/artists/photos', rateLimit(40, 'artist-photos'), async (req, res) => {
  const rawNames = (req.body as { names?: unknown } | undefined)?.names;
  if (!Array.isArray(rawNames) || rawNames.length === 0 || rawNames.length > 40) {
    res.status(400).json({ error: 'Provide an array of 1 to 40 artist names.', photos: {} });
    return;
  }

  const names = Array.from(
    new Set(
      rawNames
        .filter((n): n is string => typeof n === 'string')
        .map((n) => n.trim().slice(0, 60))
        .filter((n) => n.length > 0),
    ),
  );

  const photos: Record<string, string> = {};
  for (let i = 0; i < names.length; i += 6) {
    const batch = names.slice(i, i + 6);
    const resolved = await Promise.all(
      batch.map(async (name) => ({ key: name.toLowerCase(), url: await resolveArtistPhoto(name) })),
    );
    for (const item of resolved) {
      if (item.url) photos[item.key] = item.url;
    }
  }

  res.json({ photos });
});

// 0b. Search any artist worldwide via Deezer (portraits + popularity) + iTunes (genres) + Wikipedia photo fallback
app.get('/api/artists/search', rateLimit(60, 'artist-search'), async (req, res) => {
  const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const limitParam = typeof req.query.limit === 'string' ? Number(req.query.limit) : 12;
  const limitCount = Number.isFinite(limitParam) ? Math.min(Math.max(Math.round(limitParam), 1), 20) : 12;

  if (!rawQ || rawQ.length > 100) {
    res.status(400).json({ error: 'Please provide an artist query between 1 and 100 characters.', artists: [] });
    return;
  }

  const qLow = rawQ.toLowerCase();
  const queryWantsJoint = isJointCreditName(rawQ);
  const cacheKey = `artists-v2:${qLow}:${limitCount}`;
  const cached = getCached<SearchArtistResult[]>(cacheKey);
  if (cached) {
    res.json({ artists: cached });
    return;
  }

  try {
    const [dzRes, itRes] = await Promise.allSettled([
      searchDeezerArtists(rawQ, Math.min(limitCount + 6, 20)),
      searchItunesArtists(rawQ, limitCount),
    ]);

    if (dzRes.status === 'rejected' && itRes.status === 'rejected') {
      res.status(503).json({ error: 'Artist directory is temporarily unreachable.', artists: [] });
      return;
    }

    const byName = new Map<string, SearchArtistResult>();
    const dzList = dzRes.status === 'fulfilled' ? dzRes.value : [];
    const itList = itRes.status === 'fulfilled' ? itRes.value : [];

    for (const a of dzList) {
      const key = a.name.toLowerCase();
      const prev = byName.get(key);
      if (!prev || (a.fanCount || 0) > (prev.fanCount || 0)) {
        byName.set(key, a);
      }
    }
    for (const a of itList) {
      const key = a.name.toLowerCase();
      const prev = byName.get(key);
      if (prev) {
        if (prev.genre === 'Music' && a.genre !== 'Music') {
          prev.genre = a.genre;
        }
      } else {
        byName.set(key, a);
      }
    }

    // Drop unpictured joint-credit stubs (e.g. "Travis Scott & SahBabii") unless the user specifically searched a collab
    const filtered = Array.from(byName.values()).filter(
      (a) => a.artwork || queryWantsJoint || !isJointCreditName(a.name),
    );

    const ranked = filtered.sort((a, b) => {
      const an = a.name.toLowerCase();
      const bn = b.name.toLowerCase();
      const aJoint = isJointCreditName(a.name);
      const bJoint = isJointCreditName(b.name);
      const aScore =
        an === qLow ? 4 : a.artwork && !aJoint && an.startsWith(qLow) ? 3 : a.artwork ? 2 : !aJoint && an.startsWith(qLow) ? 1.2 : 0.5;
      const bScore =
        bn === qLow ? 4 : b.artwork && !bJoint && bn.startsWith(qLow) ? 3 : b.artwork ? 2 : !bJoint && bn.startsWith(qLow) ? 1.2 : 0.5;
      if (aScore !== bScore) return bScore - aScore;
      return (b.fanCount || 0) - (a.fanCount || 0);
    });

    const sliced = ranked.slice(0, limitCount);

    // Enrich any top solo results missing a Deezer photo via Wikipedia / iTunes
    const needPhoto = sliced.filter((a) => !a.artwork).slice(0, 6);
    if (needPhoto.length > 0) {
      await Promise.all(
        needPhoto.map(async (artist) => {
          const url = (await lookupWikipediaArtistPhoto(artist.name)) || (await lookupItunesArtistPhoto(artist.name));
          if (url) artist.artwork = url;
        }),
      );
    }

    // Keep exact matches and pictured artists first; drop stray empty duplicates when plenty of pictured artists exist
    const pictured = sliced.filter((a) => Boolean(a.artwork));
    const finalList =
      pictured.length >= Math.min(limitCount, 4)
        ? sliced.filter((a) => Boolean(a.artwork) || a.name.toLowerCase() === qLow)
        : sliced;

    setCached(cacheKey, finalList, 15 * 60_000);
    res.json({ artists: finalList });
  } catch (err) {
    console.error('Artist search route error:', err instanceof Error ? err.message : err);
    res.status(503).json({ error: 'Artist search unavailable right now.', artists: [] });
  }
});

interface ArtistProfilePayload {
  name: string;
  artwork?: string;
  bio: string;
  genre: string;
  fanCount?: number;
  albumCount?: number;
  wikiUrl?: string;
  topTracks: SearchTrackResult[];
}

async function fetchWikipediaArtistProfile(name: string): Promise<{ bio?: string; photo?: string; wikiUrl?: string }> {
  const candidates = [`${name.trim()} (musician)`, `${name.trim()} (band)`, `${name.trim()} (singer)`, name.trim()];
  for (const term of candidates) {
    try {
      const slug = encodeURIComponent(term.replace(/\s+/g, '_'));
      const resp = await fetchWithTimeout(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`,
        { headers: { 'User-Agent': 'MuseSix/1.0 (music streaming app)' } },
        3500,
      );
      if (!resp.ok) continue;
      const data = (await resp.json()) as {
        type?: string;
        extract?: string;
        description?: string;
        thumbnail?: { source?: string };
        originalimage?: { source?: string };
        content_urls?: { desktop?: { page?: string } };
      };
      if (data.type !== 'standard' || !data.extract) continue;
      const lowerDesc = `${data.description || ''} ${data.extract}`.toLowerCase();
      // Ensure we picked the musical artist if disambiguated
      if (
        term === name.trim() ||
        /\b(singer|songwriter|rapper|musician|band|producer|dj|composer|vocalist|record|album|pop|hip hop|rock|jazz|r&b)\b/i.test(lowerDesc)
      ) {
        const photo = data.originalimage?.source || data.thumbnail?.source;
        return {
          bio: data.extract.slice(0, 650),
          photo: photo && photo.startsWith('https://') && !photo.endsWith('.svg.png') ? photo : undefined,
          wikiUrl: data.content_urls?.desktop?.page,
        };
      }
    } catch {
      // Try next candidate
    }
  }
  return {};
}

// 0c. Real Artist Profile (Deezer bio/stats/top tracks + Wikipedia summary + iTunes fallback)
app.get('/api/artists/profile', rateLimit(60, 'artist-profile'), async (req, res) => {
  const rawName = typeof req.query.name === 'string' ? req.query.name.trim().slice(0, 80) : '';
  if (!rawName) {
    res.status(400).json({ error: 'Artist name is required.' });
    return;
  }

  const cacheKey = `artist-profile-v1:${rawName.toLowerCase()}`;
  const cached = getCached<ArtistProfilePayload>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const [dzSearchRes, wikiRes, itTracksRes] = await Promise.allSettled([
      searchDeezerArtists(rawName, 6),
      fetchWikipediaArtistProfile(rawName),
      searchItunes(rawName, 12),
    ]);

    const dzList = dzSearchRes.status === 'fulfilled' ? dzSearchRes.value : [];
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const targetNorm = norm(rawName);
    const bestDz =
      dzList
        .filter((a) => norm(a.name) === targetNorm)
        .sort((a, b) => (b.fanCount || 0) - (a.fanCount || 0))[0] ||
      dzList.sort((a, b) => (b.fanCount || 0) - (a.fanCount || 0))[0];

    let fanCount = bestDz?.fanCount;
    let albumCount: number | undefined;
    let artwork = bestDz?.artwork;
    let topTracks: SearchTrackResult[] = [];

    if (bestDz?.id.startsWith('dz-a-')) {
      const dzId = bestDz.id.replace('dz-a-', '');
      const [detailRes, topRes] = await Promise.allSettled([
        fetchWithTimeout(`https://api.deezer.com/artist/${dzId}`, {}, 4000).then((r) => (r.ok ? r.json() : null)),
        fetchWithTimeout(`https://api.deezer.com/artist/${dzId}/top?limit=12`, {}, 4500).then((r) => (r.ok ? r.json() : null)),
      ]);
      if (detailRes.status === 'fulfilled' && detailRes.value) {
        const d = detailRes.value as {
          picture_xl?: string;
          picture_big?: string;
          nb_fan?: number;
          nb_album?: number;
        };
        const hiPic = d.picture_xl || d.picture_big;
        if (isValidArtistPhotoUrl(hiPic)) artwork = hiPic;
        if (typeof d.nb_fan === 'number') fanCount = d.nb_fan;
        if (typeof d.nb_album === 'number') albumCount = d.nb_album;
      }
      if (topRes.status === 'fulfilled' && topRes.value) {
        const tData = topRes.value as {
          data?: Array<{
            id?: number;
            title?: string;
            title_short?: string;
            duration?: number;
            preview?: string;
            artist?: { name?: string };
            album?: { title?: string; cover_big?: string; cover_medium?: string };
          }>;
        };
        topTracks = (tData.data || [])
          .filter((r) => r.id && r.title)
          .map((r) => ({
            id: `dz-top-${r.id}`,
            title: String(r.title_short || r.title).slice(0, 140),
            artist: String(r.artist?.name || bestDz.name || rawName).slice(0, 100),
            album: String(r.album?.title || 'Top Tracks').slice(0, 120),
            genre: 'Music',
            duration: Math.max(30, Math.round(r.duration || 195)),
            artwork: r.album?.cover_big || r.album?.cover_medium,
            previewUrl: r.preview && r.preview.startsWith('https://') ? r.preview : undefined,
            source: 'preview' as const,
            format: 'AAC' as const,
            bitrateLabel: 'Deezer Preview · Full YouTube Ready',
          }));
      }
    }

    const wiki = wikiRes.status === 'fulfilled' ? wikiRes.value : {};
    if (!artwork && wiki.photo) artwork = wiki.photo;

    const itTracks = itTracksRes.status === 'fulfilled' ? itTracksRes.value : [];
    const matchingIt = itTracks.filter(
      (t) => norm(t.artist).includes(targetNorm) || targetNorm.includes(norm(t.artist)),
    );
    if (topTracks.length === 0) {
      topTracks = matchingIt.length > 0 ? matchingIt : itTracks;
    }
    if (!artwork && topTracks[0]?.artwork) {
      artwork = topTracks[0].artwork;
    }

    const inferredGenre =
      matchingIt[0]?.genre && matchingIt[0].genre !== 'Music'
        ? matchingIt[0].genre
        : bestDz?.genre && bestDz.genre !== 'Music'
          ? bestDz.genre
          : 'Music';

    const bio =
      wiki.bio ||
      `${bestDz?.name || rawName} is featured on Muse Six with high-fidelity catalog streaming, synchronized lyrics, and personalized mixes.`;

    const payload: ArtistProfilePayload = {
      name: bestDz?.name || rawName,
      artwork,
      bio,
      genre: inferredGenre,
      fanCount,
      albumCount,
      wikiUrl: wiki.wikiUrl,
      topTracks: topTracks.slice(0, 12),
    };

    setCached(cacheKey, payload, 60 * 60_000);
    res.json(payload);
  } catch (err) {
    console.error('Artist profile route error:', err instanceof Error ? err.message : err);
    res.status(503).json({
      name: rawName,
      bio: `${rawName} artist profile is temporarily offline. Streaming catalog tracks remains active.`,
      genre: 'Music',
      topTracks: [],
    });
  }
});

function findBestItunesMatch(
  yt: SearchTrackResult,
  itTracks: SearchTrackResult[],
): SearchTrackResult | undefined {
  const ytTitle = normalizeMatchText(yt.title);
  const ytArtist = normalizeMatchText(primaryArtistName(yt.artist));
  const ytFullArtist = normalizeMatchText(yt.artist);
  if (!ytTitle) return undefined;

  let best: SearchTrackResult | undefined;
  let bestScore = 0;
  for (const it of itTracks) {
    if (!it.artwork) continue;
    if (UNWANTED_VARIANT_RE.test(it.title) || /\b(karaoke|tribute|lullaby|rockabye)\b/i.test(it.artist)) {
      continue;
    }
    const itTitle = normalizeMatchText(it.title);
    const itArtist = normalizeMatchText(primaryArtistName(it.artist));
    const itFullArtist = normalizeMatchText(it.artist);
    let score = 0;
    if (itTitle === ytTitle) score += 50;
    else if (ytTitle.length >= 4 && (itTitle.includes(ytTitle) || ytTitle.includes(itTitle))) score += 26;
    else continue;

    if (
      ytArtist &&
      itArtist &&
      (itArtist === ytArtist ||
        itFullArtist.includes(ytArtist) ||
        ytArtist.includes(itArtist) ||
        (ytFullArtist && (ytFullArtist.includes(itArtist) || itFullArtist.includes(ytFullArtist))))
    ) {
      score += 40;
    } else if (ytArtist && itArtist && ytArtist !== 'unknown artist') {
      // Avoid swapping covers from a completely different artist
      continue;
    }

    if (yt.duration > 30 && it.duration > 30) {
      const diff = Math.abs(yt.duration - it.duration);
      score += Math.max(-20, 15 - diff * 1.2);
    }
    if (score > bestScore) {
      bestScore = score;
      best = it;
    }
  }
  return bestScore >= 40 ? best : undefined;
}

async function resolveOfficialTrackCover(
  yt: SearchTrackResult,
): Promise<SearchTrackResult | undefined> {
  const cleanTitle = normalizeMatchText(yt.title);
  const cleanArtist = normalizeMatchText(primaryArtistName(yt.artist));
  if (!cleanTitle) return undefined;
  const cacheKey = `cover-v1:${cleanArtist}::${cleanTitle}`;
  const cached = getCached<{ match: SearchTrackResult | null }>(cacheKey);
  if (cached) return cached.match || undefined;

  let match: SearchTrackResult | undefined;
  try {
    if (cleanArtist && cleanArtist !== 'unknown artist') {
      const strict = await searchDeezerTracks(`artist:"${cleanArtist}" track:"${cleanTitle}"`, 6, 3200);
      match = findBestItunesMatch(yt, strict);
    }
    if (!match) {
      const broadQuery = cleanArtist && cleanArtist !== 'unknown artist' ? `${cleanArtist} ${cleanTitle}` : cleanTitle;
      const broad = await searchDeezerTracks(broadQuery, 8, 3200);
      match = findBestItunesMatch(yt, broad);
    }
    if (!match) {
      const itQuery = cleanArtist && cleanArtist !== 'unknown artist' ? `${cleanArtist} ${cleanTitle}` : cleanTitle;
      const it = await searchItunes(itQuery, 6);
      match = findBestItunesMatch(yt, it);
    }
  } catch {
    match = undefined;
  }
  setCached(cacheKey, { match: match || null }, match ? 24 * 60 * 60_000 : 10 * 60_000);
  return match;
}

function applyOfficialMatch(yt: SearchTrackResult, match?: SearchTrackResult): SearchTrackResult {
  if (!match) return yt;
  return {
    ...yt,
    title: match.title.length <= yt.title.length + 14 ? match.title : yt.title,
    album: match.album || yt.album,
    genre: match.genre && match.genre !== 'Music' ? match.genre : yt.genre,
    artwork: match.artwork || yt.artwork,
    previewUrl: yt.previewUrl || match.previewUrl,
  };
}

function needsOfficialCover(artwork?: string): boolean {
  if (!artwork) return true;
  return artwork.includes('i.ytimg.com') || artwork.startsWith('/src/assets/');
}

// 1. Search music across YouTube (free full streaming) + strict iTunes/Deezer square cover enrichment
app.get('/api/youtube/search', rateLimit(60, 'search'), async (req, res) => {
  const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const limitParam = typeof req.query.limit === 'string' ? Number(req.query.limit) : 12;
  const limitCount = Number.isFinite(limitParam) ? Math.min(Math.max(Math.round(limitParam), 1), 20) : 12;

  if (!rawQ || rawQ.length > 140) {
    res.status(400).json({ error: 'Please provide a search query between 1 and 140 characters.' });
    return;
  }

  try {
    const fetchYt = () =>
      searchYouTubeWeb(rawQ, limitCount).catch(() => searchYouTubeInnerTube(rawQ, limitCount));

    const [ytRes, itRes, dzRes] = await Promise.allSettled([
      fetchYt(),
      searchItunes(rawQ, Math.min(limitCount + 20, 40)),
      searchDeezerTracks(rawQ, Math.min(limitCount + 20, 35)),
    ]);

    const ytTracks = ytRes.status === 'fulfilled' ? ytRes.value : [];
    const qAllowsUnwanted = UNWANTED_VARIANT_RE.test(rawQ);
    const keepClean = (it: SearchTrackResult) =>
      qAllowsUnwanted ||
      (!UNWANTED_VARIANT_RE.test(it.title) && !/\b(karaoke|tribute|lullaby|rockabye)\b/i.test(it.artist));
    const itTracks = (itRes.status === 'fulfilled' ? itRes.value : []).filter(keepClean);
    const dzTracks = (dzRes.status === 'fulfilled' ? dzRes.value : []).filter(keepClean);
    const catalogPool = [...itTracks, ...dzTracks];

    // Enrich YouTube tracks with strictly matched square official album covers/metadata
    const enriched = ytTracks.map((yt) => applyOfficialMatch(yt, findBestItunesMatch(yt, catalogPool)));

    // Deduplicate enriched YouTube tracks by normalized title + artist (keeping highest-ranked Official Audio)
    const seenYt = new Set<string>();
    const deduped = enriched
      .filter((t) => {
        const key = `${normalizeMatchText(primaryArtistName(t.artist))}::${normalizeMatchText(t.title)}`;
        if (seenYt.has(key)) return false;
        seenYt.add(key);
        return true;
      })
      .slice(0, limitCount);

    // Per-track official cover lookup for any remaining YouTube thumbnail (bounded by limitCount <= 20 & cached 24h)
    const finalYt = await Promise.all(
      deduped.map(async (track) => {
        if (!needsOfficialCover(track.artwork)) return track;
        const match = await resolveOfficialTrackCover(track);
        return applyOfficialMatch(track, match);
      }),
    );

    if (finalYt.length > 0) {
      res.json({ tracks: finalYt, provider: 'youtube' });
      return;
    }

    if (itTracks.length > 0) {
      res.json({ tracks: itTracks.slice(0, limitCount), provider: 'itunes' });
      return;
    }

    res.status(503).json({
      error: 'Live streaming search is temporarily unreachable. Showing local catalog matches instead.',
      tracks: [],
    });
  } catch (err) {
    console.error('Search route error:', err instanceof Error ? err.message : err);
    res.status(503).json({ error: 'Search service unavailable right now.', tracks: [] });
  }
});

// 1b. Resolve an alternate embeddable Official Audio YouTube video ID if a stream is restricted
app.get('/api/youtube/resolve', rateLimit(40, 'yt-resolve'), async (req, res) => {
  const track = typeof req.query.track === 'string' ? req.query.track.trim().slice(0, 120) : '';
  const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 100) : '';
  const duration = typeof req.query.duration === 'string' ? Number(req.query.duration) : 0;
  const excludeRaw = typeof req.query.exclude === 'string' ? req.query.exclude : '';
  const exclude = new Set(
    excludeRaw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => VALID_YT_ID.test(s)),
  );

  if (!track) {
    res.status(400).json({ error: 'Track title is required.' });
    return;
  }

  const cleanArtist = primaryArtistName(artist);
  const q = `${cleanArtist} ${track}`.trim();
  const targetDur = Number.isFinite(duration) && duration > 30 ? duration : undefined;
  const cacheKey = `yt-resolve:${q.toLowerCase()}:${Array.from(exclude).sort().join(',')}`;
  const cached = getCached<{ youtubeId: string; duration: number }>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${q} official audio`)}`;
    const resp = await fetchWithTimeout(
      url,
      {
        headers: {
          'User-Agent': YT_USER_AGENT,
          'Accept-Language': 'en-US,en;q=0.9',
          Cookie: 'CONSENT=YES+cb; SOCS=CAI',
        },
        redirect: 'follow',
      },
      6000,
    );
    if (!resp.ok) {
      res.status(404).json({ error: 'No alternate audio stream found.' });
      return;
    }
    const html = await resp.text();
    const marker = 'var ytInitialData = ';
    const start = html.indexOf(marker);
    if (start < 0) {
      res.status(404).json({ error: 'No alternate audio stream found.' });
      return;
    }
    const end = html.indexOf(';</script>', start);
    const data = JSON.parse(html.slice(start + marker.length, end)) as unknown;
    const candidates = extractYouTubeCandidates(data, 15)
      .filter((c) => !exclude.has(c.videoId) && !UNWANTED_VARIANT_RE.test(c.rawTitle))
      .sort((a, b) => scoreYouTubeCandidate(b, q, targetDur) - scoreYouTubeCandidate(a, q, targetDur));

    for (const c of candidates.slice(0, 6)) {
      if (await isYouTubeEmbeddable(c.videoId)) {
        const result = { youtubeId: c.videoId, duration: c.duration };
        setCached(cacheKey, result, 30 * 60_000);
        res.json(result);
        return;
      }
    }
    res.status(404).json({ error: 'No alternate embeddable stream found.' });
  } catch {
    res.status(503).json({ error: 'Stream resolver temporarily unavailable.' });
  }
});

interface LrclibItem {
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  syncedLyrics?: string;
  plainLyrics?: string;
  instrumental?: boolean;
}

function scoreLrclibCandidate(
  item: LrclibItem,
  reqTrack: string,
  reqArtist: string,
  targetDuration: number,
): number {
  if (!item.syncedLyrics && !item.plainLyrics && !item.instrumental) return -1000;
  const rt = normalizeMatchText(reqTrack);
  const ra = normalizeMatchText(primaryArtistName(reqArtist));
  const it = normalizeMatchText(item.trackName);
  const ia = normalizeMatchText(item.artistName);
  const iap = normalizeMatchText(primaryArtistName(item.artistName));

  let score = 0;
  if (it === rt) score += 50;
  else if (rt.length >= 3 && (it.includes(rt) || rt.includes(it))) score += 24;
  else score -= 45;

  if (ra) {
    if (iap === ra || ia === ra) score += 45;
    else if (ia.includes(ra) || ra.includes(iap)) score += 30;
    else score -= 55;
  }

  const rawCombined = `${item.trackName || ''} ${item.albumName || ''}`;
  const reqCombined = `${reqTrack} ${reqArtist}`;
  if (UNWANTED_VARIANT_RE.test(rawCombined) && !UNWANTED_VARIANT_RE.test(reqCombined)) score -= 75;
  if (SOFT_VARIANT_RE.test(rawCombined) && !SOFT_VARIANT_RE.test(reqCombined)) score -= 40;

  if (targetDuration > 30 && typeof item.duration === 'number' && item.duration > 30) {
    const diff = Math.abs(item.duration - targetDuration);
    if (diff <= 2) score += 32;
    else if (diff <= 6) score += 22;
    else if (diff <= 15) score += 8;
    else if (diff <= 25) score -= 18;
    else score -= 65;
  }

  if (item.syncedLyrics) score += 22;
  else if (item.plainLyrics) score += 6;
  return score;
}

// 2. Synchronized lyrics lookup via LRCLIB (free, no API key) with strict duration/artist matching
app.get('/api/lyrics', rateLimit(60, 'lyrics'), async (req, res) => {
  const track = typeof req.query.track === 'string' ? req.query.track.trim().slice(0, 140) : '';
  const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 100) : '';
  const duration = typeof req.query.duration === 'string' ? Number(req.query.duration) : 0;

  if (!track) {
    res.status(400).json({ error: 'Track title is required.' });
    return;
  }

  const cleanTrack = cleanTrackTitle(track).replace(/\s*\((feat\.?|ft\.?|featuring|with)[^)]*\)/gi, '').trim() || track;
  const cleanArtist = primaryArtistName(artist) || artist;
  const safeDuration = Number.isFinite(duration) && duration > 10 && duration < 3600 ? Math.round(duration) : 0;
  const cacheKey = `lrc-v2:${cleanTrack.toLowerCase()}|${cleanArtist.toLowerCase()}|${safeDuration}`;
  const cached = getCached<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  const lrcHeaders = { 'User-Agent': 'MuseSixAudio/1.0 (https://musesix.audio)' };

  try {
    const params = new URLSearchParams({ track_name: cleanTrack });
    if (cleanArtist) params.set('artist_name', cleanArtist);
    if (safeDuration > 0) params.set('duration', String(safeDuration));

    const getResp = await fetchWithTimeout(`https://lrclib.net/api/get?${params.toString()}`, {
      headers: lrcHeaders,
    });

    if (getResp.ok) {
      const item = (await getResp.json()) as LrclibItem;
      if (item.syncedLyrics || item.instrumental) {
        const result = {
          syncedLyrics: item.syncedLyrics || null,
          plainLyrics: item.plainLyrics || null,
          instrumental: Boolean(item.instrumental),
          isSynced: Boolean(item.syncedLyrics),
          duration: typeof item.duration === 'number' ? item.duration : null,
          source: 'lrclib',
        };
        setCached(cacheKey, result, 60 * 60_000);
        res.json(result);
        return;
      }
    }

    const searchParams = new URLSearchParams({ track_name: cleanTrack });
    if (cleanArtist) searchParams.set('artist_name', cleanArtist);
    const searchResp = await fetchWithTimeout(`https://lrclib.net/api/search?${searchParams.toString()}`, {
      headers: lrcHeaders,
    });

    let candidates: LrclibItem[] = searchResp.ok ? ((await searchResp.json()) as LrclibItem[]) : [];
    if (candidates.length === 0) {
      const broadParams = new URLSearchParams({ q: `${cleanTrack} ${cleanArtist}`.trim() });
      const broadResp = await fetchWithTimeout(`https://lrclib.net/api/search?${broadParams.toString()}`, {
        headers: lrcHeaders,
      });
      if (broadResp.ok) candidates = (await broadResp.json()) as LrclibItem[];
    }

    const ranked = candidates
      .map((item) => ({ item, score: scoreLrclibCandidate(item, cleanTrack, cleanArtist, safeDuration) }))
      .sort((a, b) => b.score - a.score);

    const best = ranked[0] && ranked[0].score >= 15 ? ranked[0].item : null;
    if (best) {
      const result = {
        syncedLyrics: best.syncedLyrics || null,
        plainLyrics: best.plainLyrics || null,
        instrumental: Boolean(best.instrumental),
        isSynced: Boolean(best.syncedLyrics),
        duration: typeof best.duration === 'number' ? best.duration : null,
        source: 'lrclib',
      };
      setCached(cacheKey, result, 60 * 60_000);
      res.json(result);
      return;
    }

    const emptyResult = {
      found: false,
      syncedLyrics: null,
      plainLyrics: null,
      instrumental: false,
      isSynced: false,
      duration: null,
      source: 'lrclib',
    };
    setCached(cacheKey, emptyResult, 15 * 60_000);
    res.json(emptyResult);
  } catch (err) {
    console.error('Lyrics fetch error:', err instanceof Error ? err.message : err);
    res.status(503).json({ error: 'Lyrics service is temporarily unavailable.' });
  }
});

// Helper to translate Gemini API errors clearly without leaking secrets
function sendGeminiError(res: express.Response, err: unknown, fallbackMessage: string) {
  const message = err instanceof Error ? err.message : String(err);
  if (message === 'GEMINI_API_KEY_MISSING') {
    res.status(503).json({
      error: 'AI features are waiting for a Gemini API key in Settings > Secrets.',
    });
    return;
  }
  if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
    res.status(429).json({
      error: 'AI quota reached for now. Please try again shortly or check your key in Settings > Secrets.',
    });
    return;
  }
  if (message.includes('403') || message.includes('400') || message.includes('API_KEY_INVALID')) {
    res.status(502).json({
      error: 'The Gemini API key could not be verified. Please check Settings > Secrets.',
    });
    return;
  }
  console.error('Gemini error:', message);
  res.status(502).json({ error: fallbackMessage });
}

// 3. AI Live Lyrics Translation (Gemini 4 Hydrogen via Interactions API)
app.post('/api/ai/translate-lyrics', rateLimit(25, 'ai-translate'), async (req, res) => {
  const body = req.body as {
    lines?: unknown;
    targetLanguage?: unknown;
    trackTitle?: unknown;
    artist?: unknown;
  };
  const targetLanguage = typeof body.targetLanguage === 'string' ? body.targetLanguage.trim().slice(0, 48) : '';
  const trackTitle = typeof body.trackTitle === 'string' ? body.trackTitle.trim().slice(0, 120) : 'Unknown';
  const artist = typeof body.artist === 'string' ? body.artist.trim().slice(0, 100) : 'Unknown';

  if (!targetLanguage || targetLanguage.toLowerCase() === 'off') {
    res.status(400).json({ error: 'Please select a target translation language.' });
    return;
  }
  if (!Array.isArray(body.lines) || body.lines.length === 0 || body.lines.length > 160) {
    res.status(400).json({ error: 'Provide between 1 and 160 lyric lines to translate.' });
    return;
  }

  const sanitizedLines = body.lines.map((l) => (typeof l === 'string' ? l.slice(0, 260) : ''));
  const cacheKey = `tr:${targetLanguage}:${trackTitle}:${sanitizedLines.length}:${sanitizedLines[1] || ''}`;
  const cached = getCached<{ translations: string[] }>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const ai = getGeminiClient();
    const numbered = sanitizedLines.map((line, i) => `${i}: ${line}`).join('\n');
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'You are a poetic, accurate song lyric translator. Translate each indexed line naturally into the requested target language while keeping emotional nuance and concise singable phrasing. Return strictly one translated string per input line in the exact same order. Preserve instrumental markers like "♪ ..." concisely.',
      input: `Song: "${trackTitle}" by ${artist}\nTarget language: ${targetLanguage}\nLines (${sanitizedLines.length} total):\n${numbered}`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            translations: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['translations'],
        },
      },
    });

    const parsed = JSON.parse((interaction.output_text || '{}').trim()) as { translations?: unknown };
    if (!Array.isArray(parsed.translations)) {
      res.status(502).json({ error: 'Could not parse lyric translation response.' });
      return;
    }
    const rawTranslations: unknown[] = parsed.translations;
    const translations = sanitizedLines.map((orig, i) => {
      const val = rawTranslations[i];
      return typeof val === 'string' && val.trim() ? val.trim() : orig;
    });
    const payload = { translations };
    setCached(cacheKey, payload, 60 * 60_000);
    res.json(payload);
  } catch (err) {
    sendGeminiError(res, err, 'Unable to translate lyrics right now. Please try again.');
  }
});

// 4. AI Playlist Refresh & Personalized Recommendations
app.post('/api/ai/refresh-playlist', rateLimit(20, 'ai-playlist'), async (req, res) => {
  const body = req.body as {
    playlistName?: unknown;
    mood?: unknown;
    favoriteArtists?: unknown;
    favoriteGenres?: unknown;
    recentTracks?: unknown;
    existingTitles?: unknown;
    count?: unknown;
  };

  const playlistName = typeof body.playlistName === 'string' ? body.playlistName.trim().slice(0, 80) : 'Daily Mix';
  const mood = typeof body.mood === 'string' ? body.mood.trim().slice(0, 120) : 'Fresh & cohesive';
  const favoriteArtists = Array.isArray(body.favoriteArtists)
    ? body.favoriteArtists.filter((x): x is string => typeof x === 'string').slice(0, 15).map((s) => s.slice(0, 60))
    : [];
  const favoriteGenres = Array.isArray(body.favoriteGenres)
    ? body.favoriteGenres.filter((x): x is string => typeof x === 'string').slice(0, 12).map((s) => s.slice(0, 40))
    : [];
  const recentTracks = Array.isArray(body.recentTracks)
    ? body.recentTracks.filter((x): x is string => typeof x === 'string').slice(0, 15).map((s) => s.slice(0, 100))
    : [];
  const existingTitles = Array.isArray(body.existingTitles)
    ? body.existingTitles.filter((x): x is string => typeof x === 'string').slice(0, 20).map((s) => s.slice(0, 100))
    : [];
  const count = typeof body.count === 'number' && Number.isFinite(body.count) ? Math.min(Math.max(Math.round(body.count), 4), 10) : 6;

  try {
    const ai = getGeminiClient();
    const prompt = [
      `Curate ${count} real, well-known or critically acclaimed songs for a refreshed playlist.`,
      `Playlist name: ${playlistName}`,
      `Desired mood/direction: ${mood}`,
      favoriteArtists.length ? `User favorite artists: ${favoriteArtists.join(', ')}` : 'User favorite artists: eclectic global pop, R&B, electronic, indie',
      favoriteGenres.length ? `Favorite genres: ${favoriteGenres.join(', ')}` : '',
      recentTracks.length ? `Recently played: ${recentTracks.join('; ')}` : '',
      existingTitles.length ? `Avoid duplicating these songs: ${existingTitles.join('; ')}` : '',
      'Include a short 1-sentence editorial description and a crisp title.',
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'You are a world-class music curator for a hi-fi streaming service. Suggest real, existing songs with exact track titles, primary artist names, genre, approximate BPM, and a concise 1-line note explaining why it fits.',
      input: prompt,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            songs: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  artist: { type: 'string' },
                  genre: { type: 'string' },
                  bpm: { type: 'integer' },
                  reason: { type: 'string' },
                },
                required: ['title', 'artist', 'genre'],
              },
            },
          },
          required: ['title', 'description', 'songs'],
        },
      },
    });

    const parsed = JSON.parse((interaction.output_text || '{}').trim()) as {
      title?: string;
      description?: string;
      songs?: Array<{ title: string; artist: string; genre: string; bpm?: number; reason?: string }>;
    };

    const songs = Array.isArray(parsed.songs) ? parsed.songs.slice(0, count) : [];
    if (songs.length === 0) {
      res.status(502).json({ error: 'No songs returned from AI curator. Try adjusting your mood prompt.' });
      return;
    }

    // Resolve each suggested song to a playable YouTube video ID in parallel
    const resolved = await Promise.all(
      songs.map(async (song, idx) => {
        try {
          const ytHits = await searchYouTubeInnerTube(`${song.title} ${song.artist}`, 1);
          if (ytHits[0]) {
            return {
              ...ytHits[0],
              title: song.title,
              artist: song.artist,
              genre: song.genre || ytHits[0].genre,
              bpm: typeof song.bpm === 'number' && song.bpm >= 50 && song.bpm <= 220 ? song.bpm : 118,
            };
          }
        } catch {
          // Fall through to metadata-only item resolved via search when clicked
        }
        return {
          id: `ai-${Date.now()}-${idx}`,
          title: song.title,
          artist: song.artist,
          album: parsed.title || playlistName,
          genre: song.genre || 'Music',
          duration: 210,
          source: 'youtube' as const,
          format: 'YT' as const,
          bitrateLabel: 'YouTube Stream',
          bpm: typeof song.bpm === 'number' ? song.bpm : 118,
        };
      }),
    );

    res.json({
      title: (parsed.title || `${playlistName} · Refreshed`).slice(0, 72),
      description: (parsed.description || 'Curated for your recent listening history.').slice(0, 180),
      tracks: resolved,
    });
  } catch (err) {
    sendGeminiError(res, err, 'Unable to refresh playlist right now. Please try again.');
  }
});

// 5. Downloadable Windows Electron .exe Builder Kit (.zip)
const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32Buf(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries: Array<{ name: string; content: Buffer }>): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const data = entry.content;
    const crc = crc32Buf(data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(0, 8); // stored (uncompressed)
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + data.length;
  }

  const centralSize = centralChunks.reduce((sum, b) => sum + b.length, 0);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralSize, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, ...centralChunks, endRecord]);
}

app.get('/api/desktop/windows-kit.zip', (req, res) => {
  try {
    const desktopDir = path.resolve(__dirname, 'desktop');
    const host = req.get('x-forwarded-host') || req.get('host');
    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const liveUrl = process.env.APP_URL && !process.env.APP_URL.includes('MY_APP_URL')
      ? process.env.APP_URL
      : host
        ? `${proto}://${host}`
        : 'http://localhost:3000';

    const pkgJson = fs.readFileSync(path.join(desktopDir, 'package.json'), 'utf8');
    const mainCjsRaw = fs.readFileSync(path.join(desktopDir, 'main.cjs'), 'utf8');
    const mainCjs = mainCjsRaw.replace(
      /const APP_URL = .*?;/,
      `const APP_URL = process.env.MUSESIX_URL || ${JSON.stringify(liveUrl)};`,
    );
    const buildBat = fs.readFileSync(path.join(desktopDir, 'build-exe.bat'), 'utf8');
    const readme = fs.readFileSync(path.join(desktopDir, 'README.txt'), 'utf8');

    const zipBuf = buildZipBuffer([
      { name: 'MuseSix-Windows-Exe-Kit/package.json', content: Buffer.from(pkgJson, 'utf8') },
      { name: 'MuseSix-Windows-Exe-Kit/main.cjs', content: Buffer.from(mainCjs, 'utf8') },
      { name: 'MuseSix-Windows-Exe-Kit/build-exe.bat', content: Buffer.from(buildBat, 'utf8') },
      { name: 'MuseSix-Windows-Exe-Kit/README.txt', content: Buffer.from(readme, 'utf8') },
    ]);

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="MuseSix-Windows-Exe-Kit.zip"');
    res.setHeader('Content-Length', String(zipBuf.length));
    res.send(zipBuf);
  } catch (err) {
    console.error('Failed building Windows desktop kit zip:', err);
    res.status(500).json({ error: 'Unable to package Windows .exe builder kit.' });
  }
});

// 5b. Real-Time Duo / Team / Exclusive Sweetheart Synced Listening Rooms (Auth + Unauthenticated Guest Invite Links)
interface InternalSyncRoom extends SyncRoom {
  lastActivityAt: number;
}

interface SyncSocketMeta {
  ws: WebSocket;
  roomCode: string | null;
  peerId: string | null;
}

const syncRooms = new Map<string, InternalSyncRoom>();
const roomSockets = new Map<string, Set<WebSocket>>();
const socketMeta = new Map<WebSocket, SyncSocketMeta>();

function sanitizeTrackPayload(raw: unknown): Track | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.title !== 'string' || typeof r.artist !== 'string') return null;
  const src = r.source === 'preview' ? 'preview' : r.source === 'cloud' ? 'cloud' : 'youtube';
  return {
    id: r.id.slice(0, 128),
    title: r.title.slice(0, 160),
    artist: r.artist.slice(0, 120),
    album: typeof r.album === 'string' ? r.album.slice(0, 140) : 'Single',
    genre: typeof r.genre === 'string' ? r.genre.slice(0, 48) : 'Music',
    duration: typeof r.duration === 'number' && Number.isFinite(r.duration) ? Math.max(1, Math.min(7200, Math.round(r.duration))) : 200,
    artwork: typeof r.artwork === 'string' && (r.artwork.startsWith('https://') || r.artwork.startsWith('/')) ? r.artwork.slice(0, 600) : undefined,
    youtubeId: typeof r.youtubeId === 'string' ? r.youtubeId.slice(0, 20) : undefined,
    previewUrl: typeof r.previewUrl === 'string' && r.previewUrl.startsWith('https://') ? r.previewUrl.slice(0, 600) : undefined,
    source: src,
    format: typeof r.format === 'string' ? (r.format as Track['format']) : src === 'preview' ? 'AAC' : 'YT',
    bitrateLabel: typeof r.bitrateLabel === 'string' ? r.bitrateLabel.slice(0, 64) : undefined,
  };
}

function serializeRoom(room: InternalSyncRoom): SyncRoom {
  return {
    code: room.code,
    name: room.name,
    mode: room.mode,
    maxMembers: room.maxMembers,
    hostPeerId: room.hostPeerId,
    members: room.members,
    playback: room.playback,
    messages: room.messages,
    createdAt: room.createdAt,
  };
}

function broadcastRoom(code: string, payload: unknown) {
  const clients = roomSockets.get(code);
  if (!clients || clients.size === 0) return;
  const serialized = JSON.stringify(payload);
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}

function pruneIdleRooms() {
  const now = Date.now();
  for (const [code, room] of syncRooms.entries()) {
    const idleMs = now - room.lastActivityAt;
    if ((room.members.length === 0 && idleMs > 20 * 60_000) || idleMs > 6 * 60 * 60_000) {
      syncRooms.delete(code);
      roomSockets.delete(code);
    }
  }
}

function detachSocketFromRoom(ws: WebSocket) {
  const meta = socketMeta.get(ws);
  if (!meta || !meta.roomCode) return;
  const code = meta.roomCode;
  const peerId = meta.peerId;
  meta.roomCode = null;

  const sockets = roomSockets.get(code);
  if (sockets) {
    sockets.delete(ws);
    if (sockets.size === 0) roomSockets.delete(code);
  }

  const room = syncRooms.get(code);
  if (!room || !peerId) return;

  // Check if another socket in the same room represents the same peerId
  const stillConnected =
    sockets &&
    Array.from(sockets).some((other) => socketMeta.get(other)?.peerId === peerId);
  if (stillConnected) return;

  const prevLen = room.members.length;
  room.members = room.members.filter((m) => m.peerId !== peerId);
  if (room.members.length !== prevLen) {
    if (room.hostPeerId === peerId && room.members[0]) {
      room.hostPeerId = room.members[0].peerId;
      room.members[0] = { ...room.members[0], isHost: true };
    }
    room.lastActivityAt = Date.now();
    broadcastRoom(code, { type: 'room:state', room: serializeRoom(room) });
  }
}

app.post('/api/rooms', rateLimit(40, 'rooms-create'), (req, res) => {
  pruneIdleRooms();
  const body = (req.body || {}) as {
    mode?: unknown;
    name?: unknown;
    hostName?: unknown;
    track?: unknown;
    isPlaying?: unknown;
    positionSec?: unknown;
  };
  const mode: SessionMode =
    body.mode === 'sweetheart' ? 'sweetheart' : body.mode === 'team' ? 'team' : 'duo';
  const defaultName =
    mode === 'sweetheart' ? 'Sweetheart Space' : mode === 'team' ? 'Team Listening Room' : 'Duo Session';
  const name =
    typeof body.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 64)
      : defaultName;

  let code = generateRoomCode();
  let guard = 0;
  while (syncRooms.has(code) && guard < 12) {
    code = generateRoomCode();
    guard += 1;
  }

  const now = Date.now();
  const room: InternalSyncRoom = {
    code,
    name,
    mode,
    maxMembers: getRoomMaxMembers(mode),
    hostPeerId: '',
    members: [],
    playback: {
      track: sanitizeTrackPayload(body.track),
      isPlaying: Boolean(body.isPlaying),
      positionSec: typeof body.positionSec === 'number' && Number.isFinite(body.positionSec) ? Math.max(0, body.positionSec) : 0,
      updatedAt: now,
      updatedBy: typeof body.hostName === 'string' && body.hostName.trim() ? body.hostName.trim().slice(0, 48) : 'Host',
    },
    messages: [],
    createdAt: now,
    lastActivityAt: now,
  };
  syncRooms.set(code, room);
  res.status(201).json({ room: serializeRoom(room) });
});

app.get('/api/rooms/:code', (req, res) => {
  const code = normalizeRoomCode(req.params.code);
  const room = syncRooms.get(code);
  if (!room) {
    res.status(404).json({ error: 'Listening room not found or expired.' });
    return;
  }
  res.json({ room: serializeRoom(room) });
});

// 6. Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/ws/')) {
        next();
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    const reqPath = (req.url || '').split('?')[0];
    if (reqPath !== '/ws/session') return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    socketMeta.set(ws, { ws, roomCode: null, peerId: null });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';
      const meta = socketMeta.get(ws);
      if (!meta) return;

      if (type === 'room:join') {
        const code = normalizeRoomCode(typeof msg.code === 'string' ? msg.code : '');
        const peerId = typeof msg.peerId === 'string' && msg.peerId.trim()
          ? msg.peerId.trim().slice(0, 64)
          : `peer-${Math.random().toString(36).slice(2, 10)}`;
        const room = syncRooms.get(code);
        if (!room) {
          ws.send(JSON.stringify({ type: 'room:error', code: 'NOT_FOUND', message: 'Listening room not found or expired.' }));
          return;
        }

        const joinCheck = canJoinRoom(room, peerId);
        if (!joinCheck.ok) {
          ws.send(JSON.stringify({ type: 'room:error', code: 'ROOM_FULL', message: joinCheck.reason || 'Room is full.' }));
          return;
        }

        if (meta.roomCode && meta.roomCode !== code) {
          detachSocketFromRoom(ws);
        }

        const rawName = typeof msg.displayName === 'string' && msg.displayName.trim() ? msg.displayName.trim().slice(0, 48) : 'Guest Listener';
        const rawInitials = typeof msg.photoInitials === 'string' && msg.photoInitials.trim() ? msg.photoInitials.trim().slice(0, 3) : rawName[0]?.toUpperCase() || 'G';
        const deviceLabel = typeof msg.deviceLabel === 'string' && msg.deviceLabel.trim() ? msg.deviceLabel.trim().slice(0, 32) : 'Web Player';

        const existingIdx = room.members.findIndex((m) => m.peerId === peerId);
        const now = Date.now();
        if (existingIdx >= 0) {
          room.members[existingIdx] = {
            ...room.members[existingIdx],
            displayName: rawName,
            photoInitials: rawInitials,
            isGuest: Boolean(msg.isGuest),
            deviceLabel,
          };
        } else {
          const isHost = room.members.length === 0 || !room.hostPeerId;
          if (isHost) room.hostPeerId = peerId;
          const member: SyncParticipant = {
            peerId,
            uid: typeof msg.uid === 'string' && msg.uid.trim() ? msg.uid.trim().slice(0, 128) : peerId,
            displayName: rawName,
            photoInitials: rawInitials,
            isGuest: Boolean(msg.isGuest),
            deviceLabel,
            joinedAt: now,
            isHost,
          };
          room.members.push(member);
        }

        // Seed host track if room doesn't have one yet
        if (!room.playback.track && msg.initialTrack) {
          const seeded = sanitizeTrackPayload(msg.initialTrack);
          if (seeded) {
            room.playback = {
              track: seeded,
              isPlaying: Boolean(msg.initialIsPlaying),
              positionSec: typeof msg.initialPositionSec === 'number' && Number.isFinite(msg.initialPositionSec) ? Math.max(0, msg.initialPositionSec) : 0,
              updatedAt: now,
              updatedBy: rawName,
            };
          }
        }

        meta.roomCode = code;
        meta.peerId = peerId;
        let clients = roomSockets.get(code);
        if (!clients) {
          clients = new Set();
          roomSockets.set(code, clients);
        }
        clients.add(ws);
        room.lastActivityAt = now;
        broadcastRoom(code, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:leave') {
        detachSocketFromRoom(ws);
        return;
      }

      if (!meta.roomCode) return;
      const room = syncRooms.get(meta.roomCode);
      if (!room) return;
      const sender = room.members.find((m) => m.peerId === meta.peerId);
      const now = Date.now();
      room.lastActivityAt = now;

      if (type === 'room:sync_playback') {
        const nextTrack = msg.track !== undefined ? sanitizeTrackPayload(msg.track) : room.playback.track;
        const nextPos = typeof msg.positionSec === 'number' && Number.isFinite(msg.positionSec) ? Math.max(0, msg.positionSec) : room.playback.positionSec;
        const nextPlaying = typeof msg.isPlaying === 'boolean' ? msg.isPlaying : room.playback.isPlaying;
        room.playback = {
          track: nextTrack,
          isPlaying: nextPlaying,
          positionSec: nextPos,
          updatedAt: now,
          updatedBy: sender?.displayName || 'Listener',
        };
        broadcastRoom(room.code, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:switch_mode') {
        const nextMode: SessionMode =
          msg.mode === 'sweetheart' ? 'sweetheart' : msg.mode === 'team' ? 'team' : 'duo';
        const switchCheck = canSwitchRoomMode(room.members.length, nextMode);
        if (!switchCheck.ok) {
          ws.send(JSON.stringify({ type: 'room:error', code: 'TOO_MANY_MEMBERS', message: switchCheck.reason || 'Too many listeners for this mode.' }));
          return;
        }
        room.mode = nextMode;
        room.maxMembers = getRoomMaxMembers(nextMode);
        broadcastRoom(room.code, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:chat') {
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 320) : '';
        if (!text || !sender) return;
        const entry: SyncRoomMessage = {
          id: `rmsg-${now}-${Math.random().toString(36).slice(2, 6)}`,
          peerId: sender.peerId,
          displayName: sender.displayName,
          photoInitials: sender.photoInitials,
          text,
          createdAt: now,
        };
        room.messages = [...room.messages, entry].slice(-40);
        broadcastRoom(room.code, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:pulse' && sender) {
        broadcastRoom(room.code, {
          type: 'room:pulse',
          pulse: {
            fromPeerId: sender.peerId,
            fromName: sender.displayName,
            timestamp: now,
          },
        });
      }
    });

    ws.on('close', () => {
      detachSocketFromRoom(ws);
      socketMeta.delete(ws);
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Muse Six server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
