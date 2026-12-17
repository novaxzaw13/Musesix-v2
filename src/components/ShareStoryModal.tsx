import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Heart, Share2, X } from 'lucide-react';
import { safeUrl } from '../utils/audioMath';
import { BRAND_NAME, buildStarburstArmEndpoints } from '../utils/brandTheme';

export interface ShareTarget {
  kind: 'track' | 'playlist' | 'sweetheart';
  title: string;
  subtitle: string;
  meta: string;
  artwork?: string;
  shareUrl: string;
  partnerName?: string;
  statusCaption?: string;
}

interface ShareStoryModalProps {
  target: ShareTarget | null;
  onClose: () => void;
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

export function ShareStoryModal({ target, onClose }: ShareStoryModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!target) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 540;
    const H = 960;
    canvas.width = W;
    canvas.height = H;

    const isSweetheart = target.kind === 'sweetheart';

    const paint = (img?: HTMLImageElement) => {
      // Deep obsidian or romantic Sweetheart crimson/rose backdrop
      const bg = ctx.createLinearGradient(0, 0, W, H);
      if (isSweetheart) {
        bg.addColorStop(0, '#3B0820');
        bg.addColorStop(0.45, '#190611');
        bg.addColorStop(1, '#08030A');
      } else {
        bg.addColorStop(0, '#0E0F24');
        bg.addColorStop(0.45, '#070812');
        bg.addColorStop(1, '#040408');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle atmospheric bloom
      const glow = ctx.createRadialGradient(270, 310, 40, 270, 310, 360);
      if (isSweetheart) {
        glow.addColorStop(0, 'rgba(244, 63, 94, 0.44)');
        glow.addColorStop(1, 'rgba(244, 63, 94, 0)');
      } else {
        glow.addColorStop(0, 'rgba(110, 113, 216, 0.42)');
        glow.addColorStop(1, 'rgba(110, 113, 216, 0)');
      }
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // Glass card frame
      drawRoundedRect(ctx, 52, 128, 436, 610, 32);
      ctx.fillStyle = isSweetheart ? 'rgba(28, 10, 20, 0.84)' : 'rgba(12, 13, 24, 0.82)';
      ctx.fill();
      ctx.strokeStyle = isSweetheart ? 'rgba(251, 113, 133, 0.4)' : 'rgba(164, 167, 250, 0.24)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Artwork square
      const artX = 82;
      const artY = 158;
      const artSize = 376;
      ctx.save();
      drawRoundedRect(ctx, artX, artY, artSize, artSize, 22);
      ctx.clip();
      if (img) {
        const scale = target.artwork?.includes('cover_midnight_cobalt') ? 1.18 : 1;
        const dw = artSize * scale;
        const dh = artSize * scale;
        ctx.drawImage(img, artX - (dw - artSize) / 2, artY - (dh - artSize) / 2, dw, dh);
      } else {
        const ag = ctx.createLinearGradient(artX, artY, artX + artSize, artY + artSize);
        if (isSweetheart) {
          ag.addColorStop(0, '#4C0519');
          ag.addColorStop(1, '#F43F5E');
        } else {
          ag.addColorStop(0, '#090A14');
          ag.addColorStop(1, '#6E71D8');
        }
        ctx.fillStyle = ag;
        ctx.fillRect(artX, artY, artSize, artSize);
        ctx.strokeStyle = isSweetheart ? 'rgba(254, 205, 211, 0.5)' : 'rgba(199, 201, 252, 0.45)';
        ctx.lineWidth = 3;
        [60, 110, 160].forEach((r) => {
          ctx.beginPath();
          ctx.arc(artX + artSize / 2, artY + artSize / 2, r, 0, Math.PI * 2);
          ctx.stroke();
        });
      }
      ctx.restore();

      // Heart crest for Sweetheart story cards
      if (isSweetheart) {
        ctx.save();
        ctx.translate(W / 2 - 20, 80);
        ctx.beginPath();
        ctx.moveTo(20, 34);
        ctx.bezierCurveTo(6, 24, 0, 14, 7, 6);
        ctx.bezierCurveTo(13, 0, 20, 6, 20, 11);
        ctx.bezierCurveTo(20, 6, 27, 0, 33, 6);
        ctx.bezierCurveTo(40, 14, 34, 24, 20, 34);
        ctx.fillStyle = '#FB7185';
        ctx.fill();
        ctx.restore();
      }

      // Kicker
      ctx.fillStyle = isSweetheart ? '#FDA4AF' : '#A4A7FA';
      ctx.font = '600 17px "Manrope", sans-serif';
      const kickerText = isSweetheart
        ? `SWEETHEART MODE · WITH ${(target.partnerName || 'PARTNER').toUpperCase()}`
        : target.kind === 'playlist'
          ? `Playlist on ${BRAND_NAME}`
          : `Listening on ${BRAND_NAME}`;
      ctx.fillText(kickerText.slice(0, 36), 82, 584);

      // Title
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 34px "Outfit", sans-serif';
      const titleText = target.title.length > 22 ? `${target.title.slice(0, 21)}…` : target.title;
      ctx.fillText(titleText, 82, 628);

      // Subtitle
      ctx.fillStyle = isSweetheart ? '#FECDD3' : '#CBD5E1';
      ctx.font = '400 21px "Manrope", sans-serif';
      const subText = target.subtitle.length > 34 ? `${target.subtitle.slice(0, 33)}…` : target.subtitle;
      ctx.fillText(subText, 82, 666);

      // Meta line
      ctx.fillStyle = isSweetheart ? '#FB7185' : '#8488A6';
      ctx.font = '400 15px "JetBrains Mono", monospace';
      ctx.fillText(target.meta.slice(0, 40), 82, 704);

      // MuseSIX 8-point starburst mark footer
      ctx.save();
      const markCenterY = 816;
      drawRoundedRect(ctx, W / 2 - 27, markCenterY - 27, 54, 54, 15);
      ctx.fillStyle = isSweetheart ? '#E11D48' : '#090A14';
      ctx.fill();
      ctx.strokeStyle = isSweetheart ? 'rgba(253, 164, 175, 0.5)' : 'rgba(110, 113, 216, 0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.strokeStyle = isSweetheart ? '#FFFFFF' : '#6E71D8';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      for (const seg of buildStarburstArmEndpoints(W / 2, markCenterY, 15, 8)) {
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = '#E8EAF6';
      ctx.font = '600 22px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isSweetheart ? 'MuseSIX · SWEETHEART' : BRAND_NAME, W / 2, 884);
      ctx.textAlign = 'start';
    };

    const validArt = safeUrl(target.artwork, true);
    if (validArt && validArt.startsWith('/')) {
      const img = new Image();
      img.onload = () => paint(img);
      img.onerror = () => paint();
      img.src = validArt;
    } else if (validArt) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => paint(img);
      img.onerror = () => paint();
      img.src = validArt;
    } else {
      paint();
    }
  }, [target]);

  if (!target) return null;

  function handleDownloadPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `muse-six-${target!.kind}-${target!.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}.png`;
      a.click();
    } catch {
      void handleCopyLink();
    }
  }

  async function handleCopyLink() {
    try {
      const payload = target!.statusCaption ? `${target!.statusCaption} · ${target!.shareUrl}` : target!.shareUrl;
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function handleNativeShare() {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: `${target!.title} — ${target!.subtitle}`,
        text: target!.statusCaption || `Listen on ${BRAND_NAME}: ${target!.title} by ${target!.subtitle}`,
        url: target!.shareUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share to social story"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md glass-panel border rounded-2xl p-5 space-y-4 animate-enter">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)] inline-flex items-center gap-2">
            {target.kind === 'sweetheart' && <Heart className="w-4 h-4 text-rose-400 fill-current" />}
            <span>{target.kind === 'sweetheart' ? 'Share Sweetheart Story' : 'Share to Story'}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex justify-center">
          <canvas
            ref={canvasRef}
            aria-label="Social media story preview card"
            className="w-[216px] h-[384px] rounded-2xl border border-[var(--border-hairline)]"
          />
        </div>

        {target.statusCaption && (
          <p className="text-xs font-medium text-center text-[var(--text-primary)] bg-[var(--accent-soft)] border border-[var(--border-hairline)] rounded-xl px-3 py-2">
            {target.statusCaption}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Save Story PNG</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 text-[var(--accent-text)]" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied' : target.statusCaption ? 'Copy Status & Link' : 'Copy link'}</span>
          </button>
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              aria-label="Open device share sheet"
              className="w-10 h-10 flex items-center justify-center rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
            >
              <Share2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
