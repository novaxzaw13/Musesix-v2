import type { AudioFormat, RepeatMode } from '../types';

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Metadata only';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatEqFreq(hz: number): string {
  return hz >= 1000 ? `${hz / 1000}k` : `${hz}`;
}

/**
 * Computes sleep timer gain multiplier (0..1) with smooth gradual fade-out
 * during the final `fadeWindowSec` seconds (default 30s).
 */
export function computeSleepFadeMultiplier(remainingSec: number | null, fadeWindowSec = 30): number {
  if (remainingSec === null || !Number.isFinite(remainingSec)) return 1;
  if (remainingSec <= 0) return 0;
  if (fadeWindowSec <= 0 || remainingSec >= fadeWindowSec) return 1;
  // Equal-power-like gentle cosine curve
  const t = remainingSec / fadeWindowSec;
  return Math.sin(t * (Math.PI / 2));
}

/**
 * Computes equal-power crossfade gains [outgoingGain, incomingGain] for progress t in [0, 1].
 */
export function computeCrossfadeGains(progress: number): [number, number] {
  const t = Math.min(1, Math.max(0, progress));
  const outgoing = Math.cos(t * (Math.PI / 2));
  const incoming = Math.sin(t * (Math.PI / 2));
  return [Number(outgoing.toFixed(4)), Number(incoming.toFixed(4))];
}

/**
 * Returns the next track index in the queue respecting repeat and shuffle modes.
 * Returns -1 when playback should stop.
 */
export function getNextQueueIndex(
  currentIndex: number,
  queueLength: number,
  repeat: RepeatMode,
  shuffle: boolean,
  randomValue = Math.random(),
): number {
  if (queueLength <= 0) return -1;
  if (repeat === 'one') return Math.max(0, Math.min(currentIndex, queueLength - 1));
  if (shuffle && queueLength > 1) {
    const clamped = Math.min(0.999999, Math.max(0, randomValue));
    let candidate = Math.floor(clamped * (queueLength - 1));
    if (candidate >= currentIndex) candidate += 1;
    return candidate;
  }
  const next = currentIndex + 1;
  if (next < queueLength) return next;
  return repeat === 'all' ? 0 : -1;
}

/**
 * Returns previous queue index, or wraps when repeat is 'all'.
 */
export function getPrevQueueIndex(currentIndex: number, queueLength: number, repeat: RepeatMode): number {
  if (queueLength <= 0) return -1;
  if (currentIndex > 0) return currentIndex - 1;
  return repeat === 'all' ? queueLength - 1 : 0;
}

/**
 * Moves an item from `fromIndex` to `toIndex` immutably.
 */
export function reorderList<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return items.slice();
  }
  const copy = items.slice();
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

/**
 * Validates that a URL uses a safe scheme (blocks javascript:, vbscript:, data:).
 */
export function safeUrl(raw?: string | null, allowBlob = false): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    if (allowBlob && parsed.protocol === 'blob:') return trimmed;
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Strictly validates an external https audio URL entered by the user for cloud storage import.
 */
export function isValidCloudAudioUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local')) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Parses filename metadata (e.g. "01 - Artist - Song Title.flac") and infers codec/format label.
 */
export function parseLocalAudioFilename(fileName: string, mimeType = ''): {
  title: string;
  artist: string;
  format: AudioFormat;
  bitrateLabel: string;
  isLossless: boolean;
} {
  const clean = fileName.trim();
  const dotIdx = clean.lastIndexOf('.');
  const ext = dotIdx > 0 ? clean.slice(dotIdx + 1).toLowerCase() : '';
  const base = (dotIdx > 0 ? clean.slice(0, dotIdx) : clean)
    .replace(/^\d{1,3}[\s._-]+/, '')
    .replace(/_/g, ' ')
    .trim();

  let artist = 'Local Library';
  let title = base || 'Untitled Track';
  if (base.includes(' - ')) {
    const [left, ...right] = base.split(' - ');
    if (left.trim() && right.join(' - ').trim()) {
      artist = left.trim().slice(0, 80);
      title = right.join(' - ').trim().slice(0, 120);
    }
  }

  let format: AudioFormat = 'MP3';
  let bitrateLabel = 'Local MP3';
  let isLossless = false;

  const lower = clean.toLowerCase();
  const bitMatch = lower.match(/\b(16|24|32)[\s_-]*bit\b/);
  const rateMatch = lower.match(/\b(44\.1|48|88\.2|96|176\.4|192|384)[\s_-]*khz\b/);
  const specParts: string[] = [];
  if (bitMatch) specParts.push(`${bitMatch[1]}-bit`);
  if (rateMatch) specParts.push(`${rateMatch[1]} kHz`);
  const specPrefix = specParts.length > 0 ? `${specParts.join(' / ')} ` : '';

  if (ext === 'flac' || mimeType.includes('flac')) {
    format = 'FLAC';
    bitrateLabel = specPrefix ? `${specPrefix}FLAC` : 'Lossless FLAC';
    isLossless = true;
  } else if (ext === 'alac' || ext === 'caf' || mimeType.includes('alac')) {
    format = 'ALAC';
    bitrateLabel = specPrefix ? `${specPrefix}ALAC` : 'Lossless ALAC';
    isLossless = true;
  } else if (ext === 'wav' || mimeType.includes('wav')) {
    format = 'WAV';
    bitrateLabel = specPrefix ? `${specPrefix}WAV` : 'Lossless PCM WAV';
    isLossless = true;
  } else if (ext === 'm4a' || ext === 'aac' || mimeType.includes('mp4') || mimeType.includes('aac')) {
    format = ext === 'm4a' && lower.includes('alac') ? 'ALAC' : 'AAC';
    bitrateLabel = format === 'ALAC' ? (specPrefix ? `${specPrefix}ALAC` : 'Lossless ALAC') : 'Local M4A / AAC';
    isLossless = format === 'ALAC';
  } else if (ext === 'ogg' || mimeType.includes('ogg')) {
    format = 'OGG';
    bitrateLabel = 'Local OGG';
  } else if (ext === 'opus' || mimeType.includes('opus')) {
    format = 'OPUS';
    bitrateLabel = 'Local Opus';
  }

  return { title, artist, format, bitrateLabel, isLossless };
}

export interface HiResBadgeInfo {
  codec: 'FLAC' | 'ALAC';
  tier: 'HI-RES' | 'HD';
  compactLabel: string;
  fullLabel: string;
  detail: string;
}

/**
 * Returns audiophile HD/Hi-Res badge metadata strictly for FLAC and ALAC streams/files.
 * Returns null for compressed, YouTube, or other formats so fidelity indicators stay accurate.
 */
export function getHiResBadgeInfo(
  format?: AudioFormat | null,
  bitrateLabel?: string | null,
): HiResBadgeInfo | null {
  if (format !== 'FLAC' && format !== 'ALAC') return null;
  const label = (bitrateLabel || '').trim();
  const isHiResMaster = /\b(24|32)[\s_-]*bit\b/i.test(label) || /\b(88\.2|96|176\.4|192|384)[\s_-]*khz\b/i.test(label);
  const tier: 'HI-RES' | 'HD' = isHiResMaster ? 'HI-RES' : 'HD';
  const defaultDetail = isHiResMaster
    ? `Hi-Res Lossless ${format} audio`
    : `High-definition lossless ${format} audio`;
  return {
    codec: format,
    tier,
    compactLabel: format,
    fullLabel: `${tier} ${format}`,
    detail: label && label.toLowerCase() !== format.toLowerCase() ? `${defaultDetail} (${label})` : defaultDetail,
  };
}

/**
 * Extracts the decoded leaf filename from an HTTPS audio URL without query strings or hashes.
 */
export function extractFilenameFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const leaf = parsed.pathname.split('/').filter(Boolean).pop();
    return leaf ? decodeURIComponent(leaf) : 'track.mp3';
  } catch {
    const clean = rawUrl.split(/[?#]/)[0] || '';
    return clean.split('/').filter(Boolean).pop() || 'track.mp3';
  }
}

export function getInitials(name?: string | null): string {
  if (!name) return 'G';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'G';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 96);
  return cleaned || `id-${Date.now()}`;
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'ZMB-';
  for (let i = 0; i < 5; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function formatRelativeTime(timestampMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 45) return 'now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86_400) return `${Math.floor(diffSec / 3600)}h`;
  return `${Math.floor(diffSec / 86_400)}d`;
}
