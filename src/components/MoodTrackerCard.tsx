import { useState } from 'react';
import { Play } from 'lucide-react';
import {
  MOOD_DEFINITIONS,
  calculateMoodStreak,
  getTodayDateKey,
  type MoodDefinition,
  type MoodId,
  type MoodLogEntry,
} from '../utils/seasons';

interface MoodTrackerCardProps {
  moodHistory: MoodLogEntry[];
  activeMoodId: MoodId | null;
  onSelectMood: (mood: MoodDefinition) => void;
  onPlayMoodMix: (mood: MoodDefinition) => void;
}

/**
 * Bespoke architectural fine-line SVG mood icons for a clean, luxury TIDAL/Spotify-grade aesthetic.
 */
function LuxuryMoodIcon({
  moodId,
  className = 'w-4 h-4',
}: {
  moodId: MoodId;
  className?: string;
}) {
  switch (moodId) {
    case 'euphoric':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2.5L14.2 9.8L21.5 12L14.2 14.2L12 21.5L9.8 14.2L2.5 12L9.8 9.8L12 2.5Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" />
        </svg>
      );
    case 'cozy':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M5 10.5H16V14.5C16 17.5376 13.5376 20 10.5 20C7.46243 20 5 17.5376 5 14.5V10.5Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M16 11.5H17.75C19.2688 11.5 20.5 12.7312 20.5 14.25C20.5 15.7688 19.2688 17 17.75 17H15.6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M8.5 7C8.5 5.6 9.6 5.2 9.6 4M12.5 7C12.5 5.6 13.6 5.2 13.6 4"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'focused':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.5 14V12C4.5 7.85786 7.85786 4.5 12 4.5C16.1421 4.5 19.5 7.85786 19.5 12V14"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <rect x="3.5" y="13.5" width="3.5" height="6" rx="1.75" stroke="currentColor" strokeWidth="1.5" />
          <rect x="17" y="13.5" width="3.5" height="6" rx="1.75" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="1.75" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case 'dreamy':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M19.5 14.5C18.3 15.1 16.9 15.4 15.4 15.4C10.9817 15.4 7.4 11.8183 7.4 7.4C7.4 5.9 7.8 4.5 8.5 3.3C5.3 4.3 3 7.3 3 10.9C3 15.3183 6.58172 18.9 11 18.9C14.7 18.9 17.8 17.1 19.5 14.5Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="17" cy="6.5" r="1.2" fill="currentColor" />
        </svg>
      );
    case 'energized':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M13.2 2.5L5.5 13.2H11.8L10.8 21.5L18.5 10.8H12.2L13.2 2.5Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'melancholy':
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3.2C12 3.2 6.5 9.8 6.5 13.9C6.5 16.9376 8.96243 19.4 12 19.4C15.0376 19.4 17.5 16.9376 17.5 13.9C17.5 9.8 12 3.2 12 3.2Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M10 14.2C10 15.4 10.9 16.4 12.1 16.5"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

export function MoodTrackerCard({
  moodHistory,
  activeMoodId,
  onSelectMood,
  onPlayMoodMix,
}: MoodTrackerCardProps) {
  const [pulseMood, setPulseMood] = useState<MoodId | null>(null);
  const streak = calculateMoodStreak(moodHistory);
  const todayKey = getTodayDateKey();
  const activeMood = MOOD_DEFINITIONS.find((m) => m.id === activeMoodId) || null;

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = getTodayDateKey(d);
    const label = d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2);
    const log = moodHistory.find((entry) => entry.dateKey === key);
    const def = log ? MOOD_DEFINITIONS.find((m) => m.id === log.moodId) : null;
    return { key, label, isToday: key === todayKey, def };
  });

  return (
    <section
      aria-label="Daily mood tracker"
      className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)] tracking-tight">
            Sonic Mood &amp; Daily Resonance
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            {activeMood
              ? `${activeMood.label} · ${activeMood.tagline}`
              : 'Select your current headspace to tune your daily mixes'}
          </p>
        </div>

        <div className="flex items-center gap-3.5">
          <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
            {streak} {streak === 1 ? 'day' : 'days'} streak
          </span>

          {activeMood && (
            <button
              type="button"
              onClick={() => onPlayMoodMix(activeMood)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] transition-transform hover:scale-[1.02] whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play {activeMood.label} Mix</span>
            </button>
          )}
        </div>
      </div>

      {/* Bespoke Luxury Fine-Line Mood Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {MOOD_DEFINITIONS.map((mood) => {
          const isSelected = activeMoodId === mood.id;
          const isBursting = pulseMood === mood.id;
          return (
            <button
              key={mood.id}
              type="button"
              onClick={() => {
                setPulseMood(mood.id);
                onSelectMood(mood);
                window.setTimeout(() => setPulseMood(null), 420);
              }}
              aria-pressed={isSelected}
              className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-all duration-150 ${
                isSelected
                  ? 'border-[var(--text-primary)]/45 bg-[var(--bg-surface-hover)] shadow-sm'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/65 hover:bg-[var(--bg-surface-hover)] hover:border-[var(--text-primary)]/20'
              } ${isBursting ? 'scale-[1.02]' : ''}`}
            >
              <span
                className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center border transition-all duration-200 ${
                  isSelected
                    ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-sm'
                    : 'bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] border-[var(--border-hairline)] group-hover:text-[var(--text-primary)] group-hover:border-[var(--text-primary)]/25'
                }`}
              >
                <LuxuryMoodIcon moodId={mood.id} className="w-[17px] h-[17px]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {mood.label}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  {mood.recommendedGenres[0]}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* 7-Day Rhythm Log */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)]">
        <span className="text-xs text-[var(--text-muted)]">7-day check-in rhythm</span>
        <div className="flex items-center gap-2.5 sm:gap-3">
          {last7Days.map((day) => (
            <div key={day.key} className="flex flex-col items-center gap-1">
              <span
                title={day.def ? `${day.label}: ${day.def.label}` : `${day.label}: Not logged`}
                className={`w-7 h-7 rounded-full flex items-center justify-center border transition-colors ${
                  day.def
                    ? 'bg-[var(--accent-soft)] border-[var(--text-primary)]/35 text-[var(--text-primary)]'
                    : 'border-[var(--border-hairline)] text-[var(--text-muted)]'
                }`}
              >
                {day.def ? (
                  <LuxuryMoodIcon moodId={day.def.id} className="w-3.5 h-3.5" />
                ) : (
                  <span className="w-1 h-1 rounded-full bg-current opacity-40" />
                )}
              </span>
              <span
                className={`text-[10px] font-mono tabular-nums ${
                  day.isToday
                    ? 'font-semibold text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {day.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
