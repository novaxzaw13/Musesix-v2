export const BRAND_NAME = 'MuseSIX';
export const BRAND_TAGLINE = 'Music Make Me Move';

export const BRAND_ASSETS = {
  markIcon: '/assets/aistudio/musesix-mark-icon_440586f5.png',
  markWide: '/assets/aistudio/musesix-mark_63120ed9.png',
  emblem: '/assets/aistudio/musesix-logo_37aca754.png',
  wordmark: '/assets/aistudio/main_logo_-musixlogo-full_951f0d48.png',
  faviconSvg: '/icon.svg',
} as const;

/**
 * Calibrated crop geometry for the attached MuseSIX raster assets so each logo
 * fills its badge or header container cleanly without excessive `#000000` margins.
 */
export const BRAND_ASSET_CROPS = {
  markIcon: {
    scale: 1.72,
    translateXPercent: -3.7,
    translateYPercent: 2.1,
  },
  wordmark: {
    aspectRatio: 3.85,
    widthPercent: 225,
    leftPercent: -68.7,
    topPercent: -190.9,
  },
  emblem: {
    aspectRatio: 2.1,
    widthPercent: 173,
  },
} as const;

export const MUSESIX_PALETTE = {
  obsidianDeep: '#040408',
  obsidianSurface: '#0C0D16',
  obsidianElevated: '#131424',
  irisPrimary: '#6E71D8',
  irisHover: '#8285E6',
  irisCtaDarkText: '#5558C4',
  irisLightText: '#4447B3',
  irisSoftTint: '#A4A7FA',
  irisFrostTint: '#C7C9FC',
  platinum: '#E8EAF6',
  lightCanvas: '#F7F7FC',
  lightSurface: '#FFFFFF',
} as const;

export const MUSESIX_DEFAULT_ARTWORK_PALETTES: Array<[string, string, string]> = [
  ['#090A14', '#6E71D8', '#C7C9FC'],
  ['#0B0C18', '#5558C4', '#A4A7FA'],
  ['#070810', '#8285E6', '#E0E1FF'],
  ['#0E1020', '#6E71D8', '#E8EAF6'],
  ['#06070D', '#9396F4', '#EEF0FF'],
];

export const MUSESIX_ARTIST_PALETTE_CYCLE: Array<[string, string]> = [
  ['#090A14', '#6E71D8'],
  ['#0B0C1A', '#8285E6'],
  ['#0D0F20', '#5558C4'],
  ['#080912', '#A4A7FA'],
  ['#0C0D1C', '#6E71D8'],
  ['#0A0B16', '#9396F4'],
];

/**
 * Computes normalized star vertices for Canvas 2D rendering of the MuseSIX
 * 8-point rounded starburst emblem (used on Share Story PNGs & Cassette foil).
 */
export function buildStarburstArmEndpoints(
  cx: number,
  cy: number,
  outerRadius: number,
  arms = 8,
): Array<{ x1: number; y1: number; x2: number; y2: number }> {
  const segments: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const halfArms = Math.max(2, Math.floor(arms / 2));
  for (let i = 0; i < halfArms; i += 1) {
    const angle = (i / halfArms) * Math.PI;
    const dx = Math.cos(angle) * outerRadius;
    const dy = Math.sin(angle) * outerRadius;
    segments.push({
      x1: cx - dx,
      y1: cy - dy,
      x2: cx + dx,
      y2: cy + dy,
    });
  }
  return segments;
}

/**
 * Pure RGBA pixel processor that strips pure `#000000` matte backgrounds from
 * brand lockup PNGs into smooth anti-aliased alpha transparency, optionally
 * re-tinting non-transparent pixels (e.g. deeper iris `#484BB8` on light UI).
 */
export function keyBlackBackgroundToAlpha(
  pixels: Uint8ClampedArray,
  tintRgb?: readonly [number, number, number],
): void {
  const len = pixels.length;
  for (let i = 0; i < len; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const peak = Math.max(r, g, b);

    if (peak <= 10) {
      pixels[i + 3] = 0;
      continue;
    }

    // Smooth non-linear feather preserving ultra-thin hairline strokes at small header sizes
    const linear = (peak - 10) / (118 - 10);
    const coverage = peak >= 118 ? 1 : Math.pow(linear, 0.72);
    const alpha = Math.round(coverage * 255);
    pixels[i + 3] = Math.min(pixels[i + 3], alpha);

    if (tintRgb) {
      pixels[i] = tintRgb[0];
      pixels[i + 1] = tintRgb[1];
      pixels[i + 2] = tintRgb[2];
    } else if (coverage < 1 && peak > 0) {
      // Un-premultiply dark anti-aliased fringes back toward clean iris ink
      const inv = 1 / coverage;
      pixels[i] = Math.min(255, Math.round(r * inv));
      pixels[i + 1] = Math.min(255, Math.round(g * inv));
      pixels[i + 2] = Math.min(255, Math.round(b * inv));
    }
  }
}

