import { useEffect, useId, useState } from 'react';
import {
  BRAND_ASSETS,
  BRAND_ASSET_CROPS,
  BRAND_NAME,
  BRAND_TAGLINE,
  keyBlackBackgroundToAlpha,
} from '../utils/brandTheme';

const KEYED_BRAND_CACHE = new Map<string, string>();
const KEYED_BRAND_INFLIGHT = new Map<string, Promise<string>>();

function getKeyedBrandImage(
  src: string,
  tintRgb?: readonly [number, number, number],
): Promise<string> {
  const key = `${src}::${tintRgb ? tintRgb.join(',') : 'native'}`;
  const cached = KEYED_BRAND_CACHE.get(key);
  if (cached) return Promise.resolve(cached);

  const existing = KEYED_BRAND_INFLIGHT.get(key);
  if (existing) return existing;

  const task = new Promise<string>((resolve) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      resolve(src);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (!w || !h) {
          resolve(src);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const frame = ctx.getImageData(0, 0, w, h);
        keyBlackBackgroundToAlpha(frame.data, tintRgb);
        ctx.putImageData(frame, 0, 0);
        const outUrl = canvas.toDataURL('image/png');
        KEYED_BRAND_CACHE.set(key, outUrl);
        resolve(outUrl);
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  }).finally(() => {
    KEYED_BRAND_INFLIGHT.delete(key);
  });

  KEYED_BRAND_INFLIGHT.set(key, task);
  return task;
}

function useKeyedBrandSrc(
  src: string,
  tintRgb?: readonly [number, number, number],
): { resolvedSrc: string; isTransparent: boolean } {
  const key = `${src}::${tintRgb ? tintRgb.join(',') : 'native'}`;
  const [resolved, setResolved] = useState<string | null>(() => KEYED_BRAND_CACHE.get(key) ?? null);

  useEffect(() => {
    let active = true;
    const hit = KEYED_BRAND_CACHE.get(key);
    if (hit) {
      setResolved(hit);
      return;
    }
    void getKeyedBrandImage(src, tintRgb).then((next) => {
      if (active) setResolved(next);
    });
    return () => {
      active = false;
    };
  }, [key, src, tintRgb]);

  return {
    resolvedSrc: resolved || src,
    isTransparent: Boolean(resolved && resolved.startsWith('data:image/png')),
  };
}

const LIGHT_IRIS_TINT: readonly [number, number, number] = [66, 69, 178]; // #4245B2 high-contrast iris on light surfaces
const DARK_IRIS_TINT: readonly [number, number, number] = [156, 159, 248]; // #9C9FF8 luminous iris on obsidian surfaces

export function MuseSixMark({
  className = 'w-7 h-7',
  animated = false,
  bare = false,
}: {
  className?: string;
  animated?: boolean;
  bare?: boolean;
}) {
  const { scale, translateXPercent, translateYPercent } = BRAND_ASSET_CROPS.markIcon;
  const imgTransform = `scale(${scale}) translate(${translateXPercent}%, ${translateYPercent}%)`;
  const { resolvedSrc, isTransparent } = useKeyedBrandSrc(BRAND_ASSETS.markIcon);

  if (bare) {
    return (
      <span
        aria-hidden="true"
        className={`${className} relative shrink-0 block overflow-hidden rounded-full select-none ${
          animated ? 'muse-mark-pulse' : ''
        }`}
      >
        <img
          src={resolvedSrc}
          alt=""
          draggable={false}
          style={{ transform: imgTransform }}
          className={`w-full h-full object-contain select-none ${
            isTransparent ? '' : 'mix-blend-screen'
          }`}
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${className} relative shrink-0 block rounded-xl overflow-hidden border border-[#6E71D8]/40 bg-[#080912] select-none`}
      style={{
        boxShadow:
          '0 6px 20px rgba(110, 113, 216, 0.28), inset 0 1px 1px rgba(255, 255, 255, 0.26)',
      }}
    >
      <span
        className="pointer-events-none absolute inset-0 rounded-xl"
        style={{
          background:
            'radial-gradient(circle at 28% 22%, rgba(164,167,250,0.28), rgba(110,113,216,0.14) 56%, transparent 82%)',
        }}
      />
      {animated && (
        <span className="pointer-events-none absolute inset-y-0 w-6 bg-gradient-to-r from-transparent via-white/30 to-transparent glass-shimmer" />
      )}
      <span className="relative z-10 block w-full h-full p-[12%]">
        <img
          src={resolvedSrc}
          alt=""
          draggable={false}
          style={{ transform: imgTransform }}
          className={`w-full h-full object-contain select-none ${
            isTransparent ? '' : 'mix-blend-screen'
          } ${animated ? 'muse-mark-pulse' : ''}`}
        />
      </span>
    </span>
  );
}

export function MuseSixWordmark({
  size = 'md',
  showSlogan = false,
  tone = 'auto',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg' | 'hero';
  showSlogan?: boolean;
  tone?: 'auto' | 'light';
  className?: string;
}) {
  const heightClass =
    size === 'hero'
      ? 'h-[50px] sm:h-[64px] lg:h-[74px]'
      : size === 'lg'
        ? 'h-[30px] sm:h-[34px]'
        : size === 'sm'
          ? 'h-[20px]'
          : 'h-[24px]';

  const sloganSizeClass =
    size === 'hero'
      ? 'text-[11px] sm:text-xs tracking-[0.34em]'
      : 'text-[10px] tracking-[0.22em]';

  const secondaryColor = tone === 'light' ? 'text-zinc-300/90' : 'text-[var(--text-secondary)]';
  const alignClass = size === 'hero' ? 'items-center text-center' : 'items-start';

  const nativeAsset = useKeyedBrandSrc(BRAND_ASSETS.wordmark, DARK_IRIS_TINT);
  const lightAsset = useKeyedBrandSrc(BRAND_ASSETS.wordmark, LIGHT_IRIS_TINT);

  const { aspectRatio, widthPercent, leftPercent, topPercent } = BRAND_ASSET_CROPS.wordmark;

  const imgPositionStyle = {
    position: 'absolute' as const,
    width: `${widthPercent}%`,
    maxWidth: 'none',
    height: 'auto',
    left: `${leftPercent}%`,
    top: `${topPercent}%`,
  };

  return (
    <div className={`inline-flex flex-col ${alignClass} ${className}`}>
      <div
        className={`relative overflow-hidden shrink-0 select-none ${heightClass} ${
          size === 'hero' || size === 'lg'
            ? 'drop-shadow-[0_6px_26px_rgba(110,113,216,0.4)]'
            : 'drop-shadow-[0_2px_10px_rgba(110,113,216,0.22)]'
        }`}
        style={{ aspectRatio }}
      >
        {tone === 'auto' ? (
          <>
            <img
              src={lightAsset.resolvedSrc}
              alt={BRAND_NAME}
              data-testid="muse-six-wordmark"
              draggable={false}
              style={imgPositionStyle}
              className={`block dark:hidden select-none ${
                lightAsset.isTransparent ? '' : 'invert hue-rotate-180 mix-blend-multiply'
              }`}
            />
            <img
              src={nativeAsset.resolvedSrc}
              alt={BRAND_NAME}
              draggable={false}
              style={imgPositionStyle}
              className={`hidden dark:block select-none ${
                nativeAsset.isTransparent ? '' : 'mix-blend-screen'
              }`}
            />
          </>
        ) : (
          <img
            src={nativeAsset.resolvedSrc}
            alt={BRAND_NAME}
            data-testid="muse-six-wordmark"
            draggable={false}
            style={imgPositionStyle}
            className={`block select-none ${
              nativeAsset.isTransparent ? '' : 'mix-blend-screen'
            }`}
          />
        )}
      </div>
      {showSlogan && (
        <span
          className={`mt-3 font-sans font-medium uppercase ${sloganSizeClass} ${secondaryColor} whitespace-nowrap`}
        >
          {BRAND_TAGLINE}
        </span>
      )}
    </div>
  );
}

export function MuseSixEmblem({
  className = 'h-6',
  tone = 'light',
}: {
  className?: string;
  tone?: 'auto' | 'light';
}) {
  const { aspectRatio, widthPercent } = BRAND_ASSET_CROPS.emblem;
  const nativeAsset = useKeyedBrandSrc(BRAND_ASSETS.emblem, DARK_IRIS_TINT);
  const lightAsset = useKeyedBrandSrc(BRAND_ASSETS.emblem, LIGHT_IRIS_TINT);

  const imgStyle = {
    position: 'absolute' as const,
    width: `${widthPercent}%`,
    maxWidth: 'none',
    height: 'auto',
    left: '50%',
    top: '50%',
    transform: 'translate(-50%, -50%)',
  };

  return (
    <span
      aria-hidden="true"
      className={`relative inline-block overflow-hidden shrink-0 select-none ${className}`}
      style={{ aspectRatio }}
    >
      {tone === 'auto' ? (
        <>
          <img
            src={lightAsset.resolvedSrc}
            alt=""
            draggable={false}
            style={imgStyle}
            className={`block dark:hidden select-none ${
              lightAsset.isTransparent ? '' : 'invert hue-rotate-180 mix-blend-multiply'
            }`}
          />
          <img
            src={nativeAsset.resolvedSrc}
            alt=""
            draggable={false}
            style={imgStyle}
            className={`hidden dark:block select-none ${
              nativeAsset.isTransparent ? '' : 'mix-blend-screen'
            }`}
          />
        </>
      ) : (
        <img
          src={nativeAsset.resolvedSrc}
          alt=""
          draggable={false}
          style={imgStyle}
          className={`block select-none ${
            nativeAsset.isTransparent ? '' : 'mix-blend-screen'
          }`}
        />
      )}
    </span>
  );
}

export function EqBarsIcon({
  playing = true,
  className = 'w-4 h-4',
}: {
  playing?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const barGradId = `eq-glass-${uid}`;

  return (
    <svg viewBox="0 0 18 16" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={barGradId} x1="0" y1="0" x2="0" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#C7C9FC" />
          <stop offset="100%" stopColor="#6E71D8" />
        </linearGradient>
      </defs>
      <rect
        x="1.5"
        y="4.5"
        width="2.2"
        height="10.5"
        rx="1.1"
        fill={`url(#${barGradId})`}
        className={playing ? 'eq-bar eq-bar-1' : undefined}
        style={playing ? undefined : { transform: 'scaleY(0.35)', transformOrigin: 'bottom' }}
      />
      <rect
        x="5.8"
        y="1.5"
        width="2.2"
        height="13.5"
        rx="1.1"
        fill={`url(#${barGradId})`}
        className={playing ? 'eq-bar eq-bar-2' : undefined}
        style={playing ? undefined : { transform: 'scaleY(0.55)', transformOrigin: 'bottom' }}
      />
      <rect
        x="10.1"
        y="3"
        width="2.2"
        height="12"
        rx="1.1"
        fill={`url(#${barGradId})`}
        className={playing ? 'eq-bar eq-bar-3' : undefined}
        style={playing ? undefined : { transform: 'scaleY(0.42)', transformOrigin: 'bottom' }}
      />
      <rect
        x="14.3"
        y="5.5"
        width="2.1"
        height="9.5"
        rx="1.05"
        fill={`url(#${barGradId})`}
        className={playing ? 'eq-bar eq-bar-4' : undefined}
        style={playing ? undefined : { transform: 'scaleY(0.3)', transformOrigin: 'bottom' }}
      />
    </svg>
  );
}
