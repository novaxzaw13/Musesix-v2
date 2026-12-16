import { useState, type CSSProperties } from 'react';
import { Moon, RotateCcw, Sparkles, WifiOff, X } from 'lucide-react';
import { EQ_FREQUENCIES, EQ_PRESETS } from '../data/catalog';
import type { ActiveBackend } from '../lib/audioEngine';
import type { AudioPreferences, AudioQuality } from '../types';
import { formatEqFreq, formatTime } from '../utils/audioMath';

interface AudioStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  prefs: AudioPreferences;
  onUpdatePrefs: (patch: Partial<AudioPreferences>) => void;
  sleepRemainingSec: number | null;
  onSetSleepTimer: (minutes: number | null) => void;
  offlineMode: boolean;
  onToggleOfflineMode: () => void;
  backend: ActiveBackend;
  onEditTaste: () => void;
}

const QUALITY_OPTIONS: Array<{ id: AudioQuality; label: string; detail: string }> = [
  { id: 'hires', label: 'Hi-Res Lossless', detail: 'FLAC / ALAC up to 24-bit / 192 kHz (local & cloud files)' },
  { id: 'lossless', label: 'Lossless CD', detail: '16-bit / 44.1 kHz FLAC / WAV when source supports it' },
  { id: 'high', label: 'High Stream', detail: 'Highest available YouTube / AAC stream quality' },
  { id: 'normal', label: 'Balanced', detail: 'Lower data usage for mobile networks' },
];

const SLEEP_PRESETS = [5, 15, 30, 45, 60];

function SwitchControl({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <span className="relative inline-flex items-center shrink-0">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span
        aria-hidden="true"
        className="w-10 h-[22px] rounded-full bg-zinc-300 dark:bg-white/[0.14] border border-[var(--border-hairline)] peer-checked:bg-[var(--cta-bg)] peer-checked:border-transparent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--text-primary)] peer-disabled:opacity-50 transition-colors"
      />
      <span
        aria-hidden="true"
        className="absolute left-[3px] top-[3px] w-4 h-4 rounded-full bg-white peer-checked:bg-[var(--cta-fg)] shadow-sm peer-checked:translate-x-[18px] transition-all duration-150"
      />
    </span>
  );
}

export function AudioStudioModal({
  isOpen,
  onClose,
  prefs,
  onUpdatePrefs,
  sleepRemainingSec,
  onSetSleepTimer,
  offlineMode,
  onToggleOfflineMode,
  backend,
  onEditTaste,
}: AudioStudioModalProps) {
  const [customMin, setCustomMin] = useState('');

  if (!isOpen) return null;

  function applyPreset(presetId: string) {
    const found = EQ_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    onUpdatePrefs({ eqPreset: found.id, eqBands: found.bands.slice() });
  }

  function setBand(index: number, value: number) {
    const next = prefs.eqBands.slice();
    next[index] = value;
    onUpdatePrefs({ eqPreset: 'custom', eqBands: next });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Audio studio and playback settings"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-3xl max-h-[88vh] glass-panel border rounded-2xl flex flex-col overflow-hidden animate-enter">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">Audio Studio &amp; Settings</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {backend === 'audio'
                ? 'Active Web Audio DSP pipeline (EQ, spatial & vocal filters live)'
                : 'EQ, spatial & vocal reduction DSP activate automatically on local FLAC/ALAC/MP3 and direct audio streams'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close audio studio"
            className="w-9 h-9 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto zimba-scroll p-6 space-y-8">
          {/* 10-Band Equalizer */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">10-Band Equalizer</h3>
              <div className="flex items-center gap-2">
                <label htmlFor="eq-preset-select" className="text-xs text-[var(--text-secondary)]">
                  Preset
                </label>
                <select
                  id="eq-preset-select"
                  value={prefs.eqPreset}
                  onChange={(e) => applyPreset(e.target.value)}
                  className="text-xs bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] rounded-lg px-3 py-1.5 text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                >
                  {EQ_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  {prefs.eqPreset === 'custom' && (
                    <option value="custom">
                      Custom
                    </option>
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => applyPreset('flat')}
                  aria-label="Reset equalizer to flat"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--bg-surface-hover)]"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-10 gap-3 py-4 px-3 rounded-xl bg-[var(--bg-surface-solid)]/60 border border-[var(--border-hairline)]">
              {EQ_FREQUENCIES.map((hz, idx) => {
                const val = prefs.eqBands[idx] ?? 0;
                return (
                  <div key={hz} className="flex flex-col items-center gap-2">
                    <span className="font-mono text-[10px] text-[var(--accent-text)] tabular-nums">
                      {val > 0 ? `+${val}` : val}
                    </span>
                    <div className="h-28 flex items-center justify-center">
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={val}
                        onChange={(e) => setBand(idx, Number(e.target.value))}
                        aria-label={`${formatEqFreq(hz)} Hz equalizer band`}
                        style={{ '--pct': `${((val + 12) / 24) * 100}%` } as CSSProperties}
                        className="zimba-range w-24 -rotate-90"
                      />
                    </div>
                    <span className="font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                      {formatEqFreq(hz)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Enhancement & Spatial Audio */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2 border-t border-[var(--border-hairline)]">
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Spatial &amp; Enhancements</h3>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-sm text-[var(--text-primary)] block">Spatial Audio</span>
                  <span className="text-xs text-[var(--text-secondary)]">Stereo room width and gentle acoustic depth</span>
                </div>
                <SwitchControl
                  checked={prefs.spatialAudio}
                  onChange={(checked) => onUpdatePrefs({ spatialAudio: checked })}
                />
              </label>

              {prefs.spatialAudio && (
                <div>
                  <div className="flex justify-between text-xs text-[var(--text-secondary)] mb-1">
                    <span>Room depth</span>
                    <span className="font-mono tabular-nums">{prefs.spatialDepth}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={prefs.spatialDepth}
                    onChange={(e) => onUpdatePrefs({ spatialDepth: Number(e.target.value) })}
                    aria-label="Spatial audio room depth"
                    style={{ '--pct': `${((prefs.spatialDepth - 10) / 90) * 100}%` } as CSSProperties}
                    className="zimba-range w-full"
                  />
                </div>
              )}

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-sm text-[var(--text-primary)] block">Bass Enhancement</span>
                  <span className="text-xs text-[var(--text-secondary)]">Warm sub-bass shelf below 95 Hz</span>
                </div>
                <SwitchControl
                  checked={prefs.bassEnhance}
                  onChange={(checked) => onUpdatePrefs({ bassEnhance: checked })}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-sm text-[var(--text-primary)] block">Vocal Clarity</span>
                  <span className="text-xs text-[var(--text-secondary)]">Presence lift around 2.4 kHz</span>
                </div>
                <SwitchControl
                  checked={prefs.vocalClarity}
                  onChange={(checked) => onUpdatePrefs({ vocalClarity: checked })}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-sm text-[var(--text-primary)] block">Karaoke Vocal Reduction</span>
                  <span className="text-xs text-[var(--text-secondary)]">Center-channel cancellation for singing along</span>
                </div>
                <SwitchControl
                  checked={prefs.karaokeVocalReduce}
                  onChange={(checked) => onUpdatePrefs({ karaokeVocalReduce: checked })}
                />
              </label>
            </div>

            {/* Crossfade & Sleep Timer */}
            <div className="space-y-5">
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">Crossfade Transitions</h3>
                  <span className="font-mono text-xs text-[var(--accent-text)] tabular-nums">
                    {prefs.crossfadeSec === 0 ? 'Off' : `${prefs.crossfadeSec}s`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={12}
                  step={1}
                  value={prefs.crossfadeSec}
                  onChange={(e) => onUpdatePrefs({ crossfadeSec: Number(e.target.value) })}
                  aria-label="Crossfade duration in seconds"
                  style={{ '--pct': `${(prefs.crossfadeSec / 12) * 100}%` } as CSSProperties}
                  className="zimba-range w-full"
                />
                <p className="text-xs text-[var(--text-muted)] mt-1">Smoothly fades between consecutive tracks.</p>
              </div>

              <div className="pt-2 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                    <Moon className="w-4 h-4 text-[var(--accent-text)]" />
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">Sleep Timer</h3>
                  </div>
                  <span className="font-mono text-xs text-[var(--accent-text)] tabular-nums">
                    {sleepRemainingSec !== null ? `${formatTime(sleepRemainingSec)} left` : 'Off'}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mb-3">Gradually fades volume down over the final 30 seconds.</p>
                <div className="flex flex-wrap gap-1.5">
                  {SLEEP_PRESETS.map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => onSetSleepTimer(min)}
                      className="px-3 py-1.5 text-xs font-medium rounded-full bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors tabular-nums"
                    >
                      {min}m
                    </button>
                  ))}
                  {sleepRemainingSec !== null && (
                    <button
                      type="button"
                      onClick={() => onSetSleepTimer(null)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-500 hover:bg-rose-500/25"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={customMin}
                    onChange={(e) => setCustomMin(e.target.value)}
                    placeholder="Custom minutes"
                    aria-label="Custom sleep timer minutes"
                    className="w-36 px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const n = Number(customMin);
                      if (Number.isFinite(n) && n >= 1 && n <= 240) {
                        onSetSleepTimer(Math.round(n));
                        setCustomMin('');
                      }
                    }}
                    className="px-4 py-1.5 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] transition-colors"
                  >
                    Set
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Lossless & Quality Preference */}
          <section className="pt-4 border-t border-[var(--border-hairline)]">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Audio Quality &amp; Lossless Formats</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {QUALITY_OPTIONS.map((opt) => {
                const active = prefs.quality === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ quality: opt.id })}
                    aria-pressed={active}
                    aria-label={`${opt.label}: ${opt.detail}`}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--text-primary)]/40 text-[var(--text-primary)]'
                        : 'bg-[var(--bg-surface-solid)]/60 border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                    }`}
                  >
                    <p className="text-sm font-medium text-[var(--text-primary)]">{opt.label}</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">{opt.detail}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Interface & Mode toggles */}
          <section className="pt-4 border-t border-[var(--border-hairline)] space-y-4">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Playback &amp; Interface</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-sm text-[var(--text-primary)] block">High-Contrast Dark Mode</span>
                  <span className="text-xs text-[var(--text-secondary)]">Pure black canvas with stronger border clarity</span>
                </div>
                <SwitchControl
                  checked={prefs.highContrast}
                  onChange={(checked) => onUpdatePrefs({ highContrast: checked })}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-sm text-[var(--text-primary)] block">Quick Playback Mini-Widget</span>
                  <span className="text-xs text-[var(--text-secondary)]">Floating compact dashboard controller</span>
                </div>
                <SwitchControl
                  checked={prefs.showMiniWidget}
                  onChange={(checked) => onUpdatePrefs({ showMiniWidget: checked })}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div className="flex items-center gap-2">
                  <WifiOff className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  <div>
                    <span className="text-sm text-[var(--text-primary)] block">Offline / Travel Mode</span>
                    <span className="text-xs text-[var(--text-secondary)]">Play from cached tracks and local library only</span>
                  </div>
                </div>
                <SwitchControl
                  checked={offlineMode}
                  onChange={() => onToggleOfflineMode()}
                />
              </label>

              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-sm text-[var(--text-primary)] block">Taste Profile</span>
                  <span className="text-xs text-[var(--text-secondary)]">Update favorite artists for recommendations</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditTaste();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                  <span>Edit artists</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
