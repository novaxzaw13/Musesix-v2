export interface MediaArtworkItem {
  src: string;
  sizes: string;
  type: string;
}

export function resolveAbsoluteMediaUrl(rawUrl: string | undefined, origin: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  try {
    return new URL(trimmed, origin || 'http://localhost:3000').href;
  } catch {
    return null;
  }
}

export function buildMediaArtworkList(
  artworkUrl: string | undefined,
  origin: string,
): MediaArtworkItem[] {
  const resolved = resolveAbsoluteMediaUrl(artworkUrl, origin);
  const items: MediaArtworkItem[] = [];
  if (resolved) {
    items.push(
      { src: resolved, sizes: '512x512', type: 'image/jpeg' },
      { src: resolved, sizes: '192x192', type: 'image/jpeg' },
    );
  }
  const fallback512 = resolveAbsoluteMediaUrl('/pwa-512x512.png', origin);
  const fallback192 = resolveAbsoluteMediaUrl('/pwa-192x192.png', origin);
  if (fallback512 && (!resolved || resolved !== fallback512)) {
    items.push({ src: fallback512, sizes: '512x512', type: 'image/png' });
  }
  if (fallback192 && (!resolved || resolved !== fallback192)) {
    items.push({ src: fallback192, sizes: '192x192', type: 'image/png' });
  }
  return items;
}

export function clampMediaPosition(
  currentTime: number,
  duration: number,
): { duration: number; playbackRate: number; position: number } | null {
  if (!Number.isFinite(duration) || duration <= 0) return null;
  const safeDur = Math.max(1, duration);
  const safePos = Number.isFinite(currentTime) ? Math.max(0, Math.min(safeDur, currentTime)) : 0;
  return {
    duration: safeDur,
    playbackRate: 1,
    position: safePos,
  };
}

/**
 * Generates a tiny silent 1-second 8kHz mono PCM WAV data URL.
 * Used as a hardware audio-session anchor so mobile/desktop OS lock-screen
 * notifications and MediaSession controls stay active in the background.
 */
export function createSilentKeepAliveWavDataUrl(): string {
  const sampleRate = 8000;
  const numSamples = 4000; // 0.5s looped silent PCM
  const dataSize = numSamples * 2;
  const totalSize = 44 + dataSize;
  const buf = new Uint8Array(totalSize);
  const view = new DataView(buf.buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      buf[offset + i] = s.charCodeAt(i);
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  // Convert to base64 cross-platform (browser + Node)
  let binary = '';
  for (let i = 0; i < buf.length; i += 1) {
    binary += String.fromCharCode(buf[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(buf).toString('base64');
  return `data:audio/wav;base64,${b64}`;
}
