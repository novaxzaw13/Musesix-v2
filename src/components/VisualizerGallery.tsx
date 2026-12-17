import { useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import {
  VIBE_META,
  VIBE_ORDER,
  VISUALIZER_PRESETS,
  type VisualizerPrefs,
  type VisualizerVibe,
} from '../utils/visualizerCatalog';

interface VisualizerGalleryProps {
  isOpen: boolean;
  activePresetId: string;
  detectedVibe: VisualizerVibe;
  prefs: VisualizerPrefs;
  onSelectPreset: (presetId: string) => void;
  onSelectVibeOverride: (vibe: VisualizerVibe | 'auto') => void;
  onResetAuto: () => void;
  onClose: () => void;
}

export function VisualizerGallery({
  isOpen,
  activePresetId,
  detectedVibe,
  prefs,
  onSelectPreset,
  onSelectVibeOverride,
  onResetAuto,
  onClose,
}: VisualizerGalleryProps) {
  const [filter, setFilter] = useState<VisualizerVibe | 'all'>('all');

  if (!isOpen) return null;

  const visible =
    filter === 'all'
      ? VISUALIZER_PRESETS
      : VISUALIZER_PRESETS.filter((p) => p.vibe === filter);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose a visualizer"
      className="absolute inset-0 z-30 bg-[#050507]/95 backdrop-blur-2xl flex flex-col animate-enter rounded-2xl overflow-hidden border border-white/[0.1]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-white/[0.08] shrink-0">
        <div className="min-w-0">
          <h3 className="font-display text-base sm:text-lg font-semibold text-white truncate">
            Visualizers ({VISUALIZER_PRESETS.length})
          </h3>
          <p className="text-[11px] sm:text-xs text-slate-400 truncate">
            Song vibe: {VIBE_META[detectedVibe].label} · Picking a style locks it until you return to Auto Vibe
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {prefs.mode === 'locked' && (
            <button
              type="button"
              onClick={() => {
                onResetAuto();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full bg-white/10 border border-white/25 text-white hover:bg-white/20 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Return to Auto</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close visualizer gallery"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filter & vibe palette controls */}
      <div className="px-4 sm:px-5 py-2.5 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div
          role="tablist"
          aria-label="Filter visualizers by vibe"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`px-3 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              filter === 'all'
                ? 'bg-white text-black font-semibold'
                : 'text-zinc-300 hover:text-white bg-white/[0.04]'
            }`}
          >
            All ({VISUALIZER_PRESETS.length})
          </button>
          {VIBE_ORDER.map((vibe) => {
            const def = VIBE_META[vibe];
            const active = filter === vibe;
            return (
              <button
                key={vibe}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(vibe)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-[#06090F]'
                    : 'text-slate-300 hover:text-white bg-white/[0.04]'
                }`}
              >
                {def.shortLabel}
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-1.5 text-[11px] text-slate-400 shrink-0">
          <span>Mood theme</span>
          <select
            aria-label="Visualizer mood theme"
            value={prefs.vibeOverride}
            onChange={(e) => onSelectVibeOverride(e.target.value as VisualizerVibe | 'auto')}
            className="text-xs bg-white/[0.06] border border-white/10 rounded-lg px-2 py-1 text-white focus:border-[#6E71D8] focus:outline-none"
          >
            <option value="auto" className="bg-[#090A14] text-white">
              Match song ({VIBE_META[detectedVibe].shortLabel})
            </option>
            {VIBE_ORDER.map((vibe) => (
              <option key={vibe} value={vibe} className="bg-[#090A14] text-white">
                {VIBE_META[vibe].label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Preset Grid */}
      <div className="flex-1 overflow-y-auto zimba-scroll p-4 sm:p-5">
        <div
          data-testid="visualizer-gallery-grid"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5"
        >
          {visible.map((preset) => {
            const vibeDef = VIBE_META[preset.vibe];
            const isSelected = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid="visualizer-option"
                data-preset-id={preset.id}
                data-preset-vibe={preset.vibe}
                aria-pressed={isSelected}
                aria-label={`Select ${preset.name} visualizer (${vibeDef.shortLabel})`}
                onClick={() => {
                  onSelectPreset(preset.id);
                  onClose();
                }}
                className={`group text-left p-3 rounded-xl border transition-colors flex flex-col gap-1.5 ${
                  isSelected
                    ? 'bg-white/[0.11] border-white/60'
                    : 'bg-white/[0.025] border-white/[0.07] hover:bg-white/[0.06] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-14 rounded-full shrink-0"
                    style={{
                      backgroundImage: `linear-gradient(90deg, ${vibeDef.palette.primary}, ${vibeDef.palette.secondary}, ${vibeDef.palette.accent})`,
                    }}
                  />
                  <span className="text-[10px] text-zinc-400 whitespace-nowrap flex items-center gap-1">
                    {isSelected && <Check className="w-3 h-3 text-white" />}
                    <span>{vibeDef.shortLabel}</span>
                  </span>
                </div>
                <p className="text-sm font-medium text-white group-hover:text-zinc-200 transition-colors truncate">
                  {preset.name}
                </p>
                <p className="text-[11px] text-slate-400 leading-snug line-clamp-2">
                  {preset.tagline}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
