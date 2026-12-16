import type { AudioFormat } from '../types';
import { getHiResBadgeInfo } from '../utils/audioMath';

interface HiResBadgeProps {
  format?: AudioFormat | null;
  bitrateLabel?: string | null;
  compact?: boolean;
  size?: 'xs' | 'sm';
  onClick?: () => void;
  className?: string;
}

/**
 * Minimal precision waveform mark representing lossless audiophile fidelity.
 */
function LosslessGlyph({ className = 'w-2.5 h-2.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
      className={`${className} shrink-0`}
    >
      <rect x="1" y="4.5" width="1.6" height="3" rx="0.8" fill="currentColor" opacity="0.72" />
      <rect x="3.8" y="2.2" width="1.6" height="7.6" rx="0.8" fill="currentColor" />
      <rect x="6.6" y="1" width="1.6" height="10" rx="0.8" fill="currentColor" />
      <rect x="9.4" y="3.6" width="1.6" height="4.8" rx="0.8" fill="currentColor" opacity="0.85" />
    </svg>
  );
}

/**
 * High-definition lossless fidelity badge rendered strictly for FLAC and ALAC tracks.
 * Renders as a button when `onClick` is supplied (player controls) and a span inside
 * clickable track rows to guarantee valid non-nested interactive HTML.
 */
export function HiResBadge({
  format,
  bitrateLabel,
  compact = false,
  size = 'xs',
  onClick,
  className = '',
}: HiResBadgeProps) {
  const info = getHiResBadgeInfo(format, bitrateLabel);
  if (!info) return null;

  const isHiRes = info.tier === 'HI-RES';
  const sizeCls =
    size === 'sm'
      ? 'px-1.5 py-[3px] text-[10px] gap-1'
      : compact
        ? 'px-1 py-[2px] text-[9px] gap-0.5'
        : 'px-1.5 py-[2px] text-[9.5px] gap-1';

  const toneCls = isHiRes
    ? 'text-amber-700 dark:text-[#FDE68A] border-amber-500/45 bg-amber-500/[0.12]'
    : 'text-amber-700 dark:text-[#F5D076] border-amber-500/35 bg-amber-500/[0.08]';

  const baseCls = `inline-flex items-center rounded-[4px] border font-mono font-semibold tracking-[0.04em] leading-none whitespace-nowrap shrink-0 tabular-nums select-none ${sizeCls} ${toneCls} ${className}`;

  const content = (
    <>
      <LosslessGlyph className={size === 'sm' ? 'w-3 h-3' : 'w-2.5 h-2.5'} />
      {compact ? (
        <span>{info.compactLabel}</span>
      ) : (
        <>
          <span>{info.tier}</span>
          <span aria-hidden="true" className="opacity-40">
            ·
          </span>
          <span>{info.codec}</span>
        </>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={info.detail}
        aria-label={`${info.detail}. Open audio studio`}
        data-testid="hires-badge"
        data-codec={info.codec}
        data-tier={info.tier}
        className={`${baseCls} hover:bg-[#F5C451]/20 hover:border-[#F5C451]/65 transition-colors cursor-pointer`}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      title={info.detail}
      aria-label={info.detail}
      data-testid="hires-badge"
      data-codec={info.codec}
      data-tier={info.tier}
      className={baseCls}
    >
      {content}
    </span>
  );
}
