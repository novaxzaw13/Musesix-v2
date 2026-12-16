import type { LyricLine } from '../types';

const TIMESTAMP_REGEX = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;
const OFFSET_TAG_REGEX = /^\[offset:\s*([+-]?\d+)\s*\]$/i;

/**
 * YouTube's IFrame Player API reports getCurrentTime() slightly ahead of audible
 * speaker output due to cross-origin iframe extrapolation and decode buffering.
 * Delaying highlight cues by ~0.45s lands lyrics cleanly on the vocal onset.
 */
export const DEFAULT_YOUTUBE_LYRIC_DELAY_SEC = 0.45;
export const DEFAULT_AUDIO_LYRIC_DELAY_SEC = 0.1;
export const MIN_LYRIC_DELAY_SEC = -30;
export const MAX_LYRIC_DELAY_SEC = 30;

export function getBaseLyricDelay(backend: 'idle' | 'youtube' | 'audio' | 'clock'): number {
  if (backend === 'youtube') return DEFAULT_YOUTUBE_LYRIC_DELAY_SEC;
  if (backend === 'audio') return DEFAULT_AUDIO_LYRIC_DELAY_SEC;
  return 0;
}

export function clampLyricDelay(delaySec: number): number {
  if (!Number.isFinite(delaySec)) return 0;
  const clamped = Math.min(MAX_LYRIC_DELAY_SEC, Math.max(MIN_LYRIC_DELAY_SEC, delaySec));
  return Math.round(clamped * 10) / 10;
}

/**
 * Computes the effective timestamp used to look up the active lyric line.
 * Positive userDelaySec slows/delays lyrics (shifts them later).
 * Negative userDelaySec pulls lyrics earlier.
 */
export function computeEffectiveLyricTime(
  currentTime: number,
  backend: 'idle' | 'youtube' | 'audio' | 'clock',
  userDelaySec = 0,
): number {
  if (!Number.isFinite(currentTime) || currentTime <= 0) return 0;
  const totalDelay = getBaseLyricDelay(backend) + clampLyricDelay(userDelaySec);
  return Math.max(0, currentTime - totalDelay);
}

/**
 * Inverse of computeEffectiveLyricTime so clicking a lyric line seeks audio
 * right onto the vocal onset accounting for latency and user offset.
 */
export function computeSeekTimeForLyric(
  lineTime: number,
  backend: 'idle' | 'youtube' | 'audio' | 'clock',
  userDelaySec = 0,
): number {
  if (!Number.isFinite(lineTime)) return 0;
  const totalDelay = getBaseLyricDelay(backend) + clampLyricDelay(userDelaySec);
  return Math.max(0, lineTime + totalDelay);
}

export function formatLyricDelay(delaySec: number): string {
  const clean = clampLyricDelay(delaySec);
  if (Math.abs(clean) < 0.05) return '0.0s';
  return `${clean > 0 ? '+' : ''}${clean.toFixed(1)}s`;
}

/**
 * Parses standard LRC format into sorted timestamped lyric lines, honoring [offset:±ms].
 */
export function parseLrc(raw?: string | null): LyricLine[] {
  if (!raw || typeof raw !== 'string') return [];
  const rawLines = raw.split(/\r?\n/);

  // Per LRC specification: positive [offset:+500] shifts timestamps earlier (-0.5s),
  // negative [offset:-500] shifts timestamps later (+0.5s).
  let offsetSec = 0;
  for (const rawLine of rawLines) {
    const m = OFFSET_TAG_REGEX.exec(rawLine.trim());
    if (m) {
      const ms = Number(m[1]);
      if (Number.isFinite(ms)) offsetSec = ms / 1000;
    }
  }

  const lines: LyricLine[] = [];
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    TIMESTAMP_REGEX.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null = null;
    while ((match = TIMESTAMP_REGEX.exec(trimmed)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fracRaw = match[3] || '0';
      const fraction = Number(fracRaw.padEnd(3, '0').slice(0, 3)) / 1000;
      if (Number.isFinite(minutes) && Number.isFinite(seconds)) {
        const adjusted = Math.max(0, minutes * 60 + seconds + fraction - offsetSec);
        timestamps.push(Math.round(adjusted * 1000) / 1000);
      }
    }

    if (timestamps.length === 0) continue;
    const text = trimmed.replace(TIMESTAMP_REGEX, '').trim();
    if (!text) continue;

    for (const time of timestamps) {
      lines.push({ time, text });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

/**
 * Converts plain untimed lyrics into evenly paced lines across track duration.
 */
export function distributePlainLyrics(plain?: string | null, durationSec = 180): LyricLine[] {
  if (!plain || typeof plain !== 'string') return [];
  const rows = plain
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);
  if (rows.length === 0) return [];
  const safeDuration = Math.max(30, durationSec);
  const startOffset = Math.min(12, safeDuration * 0.08);
  const usable = Math.max(10, safeDuration - startOffset - 6);
  const step = usable / rows.length;
  return rows.map((text, index) => ({
    time: Number((startOffset + index * step).toFixed(2)),
    text,
  }));
}

/**
 * Finds the active lyric line index for the current playback time (seconds).
 * Returns -1 before the first timestamp.
 */
export function findActiveLyricIndex(lines: LyricLine[], currentTime: number): number {
  if (!lines.length || currentTime < lines[0].time) return -1;
  let low = 0;
  let high = lines.length - 1;
  let result = 0;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= currentTime) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return result;
}

/**
 * Computes 0..1 karaoke sweep progress inside the active lyric line.
 */
export function getLineProgress(
  lines: LyricLine[],
  activeIndex: number,
  currentTime: number,
  trackDuration: number,
): number {
  if (activeIndex < 0 || activeIndex >= lines.length) return 0;
  const start = lines[activeIndex].time;
  const next = activeIndex + 1 < lines.length ? lines[activeIndex + 1].time : Math.max(trackDuration, start + 4);
  const span = Math.max(0.4, next - start);
  return Math.min(1, Math.max(0, (currentTime - start) / span));
}
