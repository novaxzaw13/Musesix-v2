import { useState, type FormEvent } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';

const MOOD_PROMPTS = [
  'Late-night cobalt drive',
  'Focused deep work & lo-fi',
  'Upbeat global discoveries',
  'Karaoke sing-along favorites',
  'Warm Sunday acoustic & soul',
];

interface AiRefreshModalProps {
  isOpen: boolean;
  targetName: string;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onGenerate: (mood: string, count: number) => void;
}

export function AiRefreshModal({
  isOpen,
  targetName,
  loading,
  error,
  onClose,
  onGenerate,
}: AiRefreshModalProps) {
  const [mood, setMood] = useState('Fresh tracks matching my recent listening');
  const [count, setCount] = useState(6);

  if (!isOpen) return null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!mood.trim() || loading) return;
    onGenerate(mood.trim(), count);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI playlist refresh"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
    >
      <form onSubmit={handleSubmit} className="w-full max-w-lg glass-panel border rounded-2xl p-6 space-y-5 animate-enter">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-text)]" />
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">AI Playlist Refresh</h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Generating fresh playable picks for <span className="text-[var(--text-primary)] font-medium">{targetName}</span> from your favorite artists and play history.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI refresh modal"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <label htmlFor="ai-mood-input" className="text-xs font-medium text-[var(--text-secondary)] block">
            Direction or mood
          </label>
          <input
            id="ai-mood-input"
            type="text"
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            maxLength={120}
            required
            placeholder="e.g. Moody Tokyo rain synth & R&B"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {MOOD_PROMPTS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setMood(preset)}
                className="px-2.5 py-1 text-[11px] rounded-lg bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs text-[var(--text-secondary)] mb-1.5">
            <label htmlFor="ai-count-range">Number of new tracks</label>
            <span className="font-mono text-[var(--accent-text)] tabular-nums">{count}</span>
          </div>
          <input
            id="ai-count-range"
            type="range"
            min={4}
            max={10}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            className="zimba-range w-full"
          />
        </div>

        {error && <p className="text-xs text-rose-500 leading-relaxed">{error}</p>}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading || !mood.trim()}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] disabled:opacity-50 transition-colors"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{loading ? 'Curating tracks...' : 'Refresh Playlist'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
