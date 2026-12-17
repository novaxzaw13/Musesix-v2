import { useState } from 'react';
import { Check } from 'lucide-react';
import type { ArtistSeed } from '../types';
import { safeUrl } from '../utils/audioMath';

interface ArtistAvatarProps {
  artist: Pick<ArtistSeed, 'name' | 'artwork' | 'artworkCrop' | 'palette' | 'initials'>;
  sizeClass?: string;
  initialsClass?: string;
  selected?: boolean;
}

export function ArtistAvatar({
  artist,
  sizeClass = 'w-24 h-24 sm:w-28 sm:h-28',
  initialsClass = 'text-xl',
  selected = false,
}: ArtistAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const src = safeUrl(artist.artwork, true);
  const showImage = Boolean(src) && failedSrc !== src;
  const isLoaded = showImage && loadedSrc === src;

  return (
    <div
      className={`relative ${sizeClass} rounded-full overflow-hidden shrink-0 transition-transform duration-200 group-hover:scale-[1.04] ${
        selected
          ? 'ring-2 ring-[#6E71D8] ring-offset-2 ring-offset-[var(--bg-canvas)]'
          : 'ring-1 ring-[var(--border-hairline)] group-hover:ring-[var(--accent-text)]'
      }`}
      style={{
        background: `radial-gradient(circle at 30% 22%, ${artist.palette[1]}33 0%, #090A14 52%, #040408 100%)`,
      }}
    >
      {/* Subtle obsidian concentric medallion while photo loads or if offline */}
      {!isLoaded && (
        <div className="relative w-full h-full flex items-center justify-center">
          <svg
            viewBox="0 0 100 100"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full text-white/[0.08]"
            fill="none"
          >
            <circle cx="50" cy="50" r="42" stroke="currentColor" strokeWidth="1" />
            <circle cx="50" cy="50" r="31" stroke="currentColor" strokeWidth="0.9" />
            <circle cx="50" cy="50" r="20" stroke="currentColor" strokeWidth="0.8" />
          </svg>
          <span className={`relative font-display ${initialsClass} font-semibold text-slate-100 tracking-wider`}>
            {artist.initials}
          </span>
        </div>
      )}

      {showImage && src && (
        <img
          src={src}
          alt={artist.name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          ref={(el) => {
            if (el && el.complete && el.naturalWidth > 0 && loadedSrc !== src) {
              setLoadedSrc(src);
            }
          }}
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailedSrc(src)}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
            artist.artworkCrop ? 'scale-[1.22] object-center' : 'object-top'
          } ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
        />
      )}

      {selected && (
        <div className="absolute inset-0 bg-[#6E71D8]/40 flex items-center justify-center">
          <span className="w-8 h-8 rounded-full bg-[#5558C4] text-white flex items-center justify-center shadow-lg">
            <Check className="w-4 h-4 stroke-[2.5]" />
          </span>
        </div>
      )}
    </div>
  );
}
