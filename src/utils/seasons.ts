export const BRAND_SLOGAN = 'Music Make Me Move';

export type TimeOfDayRoutineId = 'morning' | 'afternoon' | 'evening' | 'night';

export interface TimeOfDayRoutine {
  id: TimeOfDayRoutineId;
  label: string;
  greeting: string;
  soundMood: string;
}

export interface RealTimeSeasonContext {
  season: SeasonTheme;
  routine: TimeOfDayRoutine;
  formattedDate: string;
}

export function getTimeOfDayRoutine(date: Date = new Date()): TimeOfDayRoutine {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) {
    return {
      id: 'morning',
      label: 'Morning Routine',
      greeting: 'Crystal morning frequencies',
      soundMood: 'Clear acoustic & uplifting pulse',
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      id: 'afternoon',
      label: 'Afternoon Flow',
      greeting: 'Focused daytime resonance',
      soundMood: 'Luminous groove & studio clarity',
    };
  }
  if (hour >= 17 && hour < 21) {
    return {
      id: 'evening',
      label: 'Golden Evening',
      greeting: 'Warm dusk harmonics',
      soundMood: 'Velvet R&B & atmospheric depth',
    };
  }
  return {
    id: 'night',
    label: 'Midnight Sanctuary',
    greeting: 'Late-night lossless immersion',
    soundMood: 'Deep nocturnal synth & spatial shimmer',
  };
}

export function getRealTimeSeasonContext(date: Date = new Date()): RealTimeSeasonContext {
  const season = getSeasonTheme(date);
  const routine = getTimeOfDayRoutine(date);
  const formattedDate = date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
  });
  return { season, routine, formattedDate };
}

export type SeasonParticleKind =
  | 'snow'
  | 'fireworks'
  | 'hearts'
  | 'petals'
  | 'raindrops'
  | 'sunbeams'
  | 'fireflies'
  | 'aurora'
  | 'leaves'
  | 'lanterns'
  | 'stardust';

export interface SeasonTheme {
  month: number; // 0 = Jan ... 11 = Dec
  monthName: string;
  id: string;
  title: string;
  subtitle: string;
  greeting: string;
  slogan: string;
  primaryAccent: string;
  secondaryAccent: string;
  glowAccent: string;
  particleKind: SeasonParticleKind;
  badgeText: string;
}

const SEASON_THEMES: SeasonTheme[] = [
  {
    month: 0,
    monthName: 'January',
    id: 'jan-new-year-aurora',
    title: 'New Year Aurora',
    subtitle: 'First Light Frequencies',
    greeting: 'Fresh frequencies for a brand-new year',
    slogan: BRAND_SLOGAN,
    primaryAccent: '#38BDF8',
    secondaryAccent: '#818CF8',
    glowAccent: '#E0F2FE',
    particleKind: 'fireworks',
    badgeText: 'January · New Year Horizon',
  },
  {
    month: 1,
    monthName: 'February',
    id: 'feb-velvet-pulse',
    title: 'Velvet Heartbeat',
    subtitle: 'Warm Acoustic Resonance',
    greeting: 'Soulful melodies & late-winter warmth',
    slogan: BRAND_SLOGAN,
    primaryAccent: '#F43F5E',
    secondaryAccent: '#FB7185',
    glowAccent: '#FFE4E6',
    particleKind: 'hearts',
    badgeText: 'February · Velvet Pulse',
  },
  {
    month: 2,
    monthName: 'March',
    id: 'mar-sakura-awakening',
    title: 'Spring Blossom Drift',
    subtitle: 'Sakura & Breeze Harmonics',
    greeting: 'Early blossoms and crisp morning grooves',
    slogan: BRAND_SLOGAN,
    primaryAccent: '#EC4899',
    secondaryAccent: '#34D399',
    glowAccent: '#FCE7F3',
    particleKind: 'petals',
    badgeText: 'March · Spring Awakening',
  },
  {
    month: 3,
    monthName: 'April',
    id: 'apr-rain-prism',
    title: 'April Rain Prism',
    subtitle: 'Glasshouse Lo-Fi & Synth',
    greeting: 'Velvet rain showers and iridescent chords',
    slogan: BRAND_SLOGAN,
    primaryAccent: '#0EA5E9',
    secondaryAccent: '#2DD4BF',
    glowAccent: '#CCFBF1',
    particleKind: 'raindrops',
    badgeText: 'April · Rain Prism',
  },
  {
    month: 4,
    monthName: 'May',
    id: 'may-emerald-bloom',
    title: 'Emerald Bloom',
    subtitle: 'Lush Canopy Rhythms',
    greeting: 'Open windows and sunlit indie waves',
    slogan: BRAND_SLOGAN,
    primaryAccent: '#10B981',
    secondaryAccent: '#FBBF24',
    glowAccent: '#D1FAE5',
    particleKind: 'petals',
    badgeText: 'May · Golden Bloom',
  },
  {
    month: 5,
    monthName: 'June',
    id: 'jun-solstice-gold',
    title: 'Summer Solstice',
    subtitle: 'High Noon Euphoria',
    greeting: 'Long golden evenings and festival energy',
    slogan: BRAND_SLOGAN,
    primaryAccent: '#F59E0B',
    secondaryAccent: '#FB7185',
    glowAccent: '#FEF3C7',
    particleKind: 'sunbeams',
    badgeText: 'June · Summer Solstice',
  },
  {
    month: 6,
    monthName: 'July',
    id: 'jul-neon-heatwave',
    title: 'Midnight Heatwave',
    subtitle: 'Coastal Bass & Starlight',
    greeting: 'Electric summer nights & firefly tempo',
    slogan: BRAND_SLOGAN,
    primaryAccent: '#06B6D4',
    secondaryAccent: '#F97316',
    glowAccent: '#CFFAFE',
    particleKind: 'fireflies',
    badgeText: 'July · Midsummer Nights',
  },
  {
    month: 7,
    monthName: 'August',
    id: 'aug-perseid-drift',
    title: 'Perseid Starlight',
    subtitle: 'Late Summer Horizon',
    greeting: 'Meteor trails and warm midnight drives',
    slogan: BRAND_SLOGAN,
    primaryAccent: '#8B5CF6',
    secondaryAccent: '#F59E0B',
    glowAccent: '#EDE9FE',
    particleKind: 'stardust',
    badgeText: 'August · Starlight Drift',
  },
  {
    month: 8,
    monthName: 'September',
    id: 'sep-amber-equinox',
    title: 'Amber Equinox',
    subtitle: 'Crisp Studio Sessions',
    greeting: 'Fresh focus for golden autumn afternoons',
    slogan: BRAND_SLOGAN,
    primaryAccent: '#EA580C',
    secondaryAccent: '#FBBF24',
    glowAccent: '#FFEDD5',
    particleKind: 'leaves',
    badgeText: 'September · Autumn Equinox',
  },
  {
    month: 9,
    monthName: 'October',
    id: 'oct-crimson-harvest',
    title: 'Crimson Lantern',
    subtitle: 'Velvet Noir & Analog Tape',
    greeting: 'Warm analog textures and moody synth',
    slogan: BRAND_SLOGAN,
    primaryAccent: '#DC2626',
    secondaryAccent: '#F59E0B',
    glowAccent: '#FEE2E2',
    particleKind: 'lanterns',
    badgeText: 'October · Crimson Harvest',
  },
  {
    month: 10,
    monthName: 'November',
    id: 'nov-indigo-frost',
    title: 'Indigo First Frost',
    subtitle: 'Cozy Acoustic Sanctuary',
    greeting: 'Fireside jazz, lo-fi, and quiet warmth',
    slogan: BRAND_SLOGAN,
    primaryAccent: '#6366F1',
    secondaryAccent: '#38BDF8',
    glowAccent: '#E0E7FF',
    particleKind: 'aurora',
    badgeText: 'November · Indigo Frost',
  },
  {
    month: 11,
    monthName: 'December',
    id: 'dec-christmas-newyear',
    title: 'Christmas & New Year Gala',
    subtitle: 'Winter Snowfall & Starlight',
    greeting: 'Holiday magic & year-end celebration',
    slogan: BRAND_SLOGAN,
    primaryAccent: '#E11D48',
    secondaryAccent: '#10B981',
    glowAccent: '#FCD34D',
    particleKind: 'snow',
    badgeText: 'December · Christmas & New Year',
  },
];

export function getSeasonTheme(date: Date = new Date()): SeasonTheme {
  const monthIdx = ((date.getMonth() % 12) + 12) % 12;
  return SEASON_THEMES[monthIdx] || SEASON_THEMES[11];
}

export function getAllSeasonThemes(): SeasonTheme[] {
  return SEASON_THEMES.slice();
}

export type MoodId = 'euphoric' | 'cozy' | 'focused' | 'dreamy' | 'energized' | 'melancholy';

export interface MoodDefinition {
  id: MoodId;
  emoji: string;
  label: string;
  tagline: string;
  accentColor: string;
  bgTint: string;
  recommendedGenres: string[];
  mascotStyle: 'starry' | 'tea' | 'headphones' | 'cloud' | 'lightning' | 'raindrop';
}

export const MOOD_DEFINITIONS: MoodDefinition[] = [
  {
    id: 'euphoric',
    emoji: '🤩',
    label: 'Euphoric',
    tagline: 'Radiant hooks & feel-good anthems',
    accentColor: '#F59E0B',
    bgTint: 'rgba(245, 158, 11, 0.14)',
    recommendedGenres: ['Pop', 'K-Pop', 'Electronic', 'Afrobeats'],
    mascotStyle: 'starry',
  },
  {
    id: 'cozy',
    emoji: '☕',
    label: 'Cozy',
    tagline: 'Warm vinyl crackle & fireside soul',
    accentColor: '#FB7185',
    bgTint: 'rgba(251, 113, 133, 0.14)',
    recommendedGenres: ['R&B', 'Jazz', 'Lo-Fi'],
    mascotStyle: 'tea',
  },
  {
    id: 'focused',
    emoji: '🎧',
    label: 'Focused',
    tagline: 'Flow-state beats & pure acoustics',
    accentColor: '#6E71D8',
    bgTint: 'rgba(110, 113, 216, 0.16)',
    recommendedGenres: ['Lo-Fi', 'Classical', 'Electronic'],
    mascotStyle: 'headphones',
  },
  {
    id: 'dreamy',
    emoji: '🌙',
    label: 'Dreamy',
    tagline: 'Atmospheric haze & midnight shimmer',
    accentColor: '#8B5CF6',
    bgTint: 'rgba(139, 92, 246, 0.15)',
    recommendedGenres: ['Indie', 'Alternative', 'R&B'],
    mascotStyle: 'cloud',
  },
  {
    id: 'energized',
    emoji: '⚡',
    label: 'Energized',
    tagline: 'High-octane bass & unstoppable drive',
    accentColor: '#10B981',
    bgTint: 'rgba(16, 185, 129, 0.14)',
    recommendedGenres: ['Hip-Hop', 'Rock', 'Latin', 'Electronic'],
    mascotStyle: 'lightning',
  },
  {
    id: 'melancholy',
    emoji: '🌧️',
    label: 'Reflective',
    tagline: 'Tender ballads & rainy-window poetry',
    accentColor: '#38BDF8',
    bgTint: 'rgba(56, 189, 248, 0.14)',
    recommendedGenres: ['Alternative', 'Jazz', 'Classical', 'Indie'],
    mascotStyle: 'raindrop',
  },
];

export interface MoodLogEntry {
  dateKey: string; // YYYY-MM-DD
  moodId: MoodId;
  timestamp: number;
  note?: string;
}

export function getTodayDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function recordMoodEntry(
  history: MoodLogEntry[],
  moodId: MoodId,
  date: Date = new Date(),
  note?: string,
): MoodLogEntry[] {
  const dateKey = getTodayDateKey(date);
  const cleanNote = note ? note.trim().slice(0, 120) : undefined;
  const entry: MoodLogEntry = {
    dateKey,
    moodId,
    timestamp: date.getTime(),
    note: cleanNote,
  };
  const filtered = history.filter((item) => item.dateKey !== dateKey);
  return [entry, ...filtered].sort((a, b) => b.dateKey.localeCompare(a.dateKey)).slice(0, 60);
}

export function calculateMoodStreak(history: MoodLogEntry[], today: Date = new Date()): number {
  if (history.length === 0) return 0;
  const recorded = new Set(history.map((h) => h.dateKey));
  let streak = 0;
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!recorded.has(getTodayDateKey(cursor))) {
    // Allow ongoing streak if yesterday was checked in
    cursor.setDate(cursor.getDate() - 1);
    if (!recorded.has(getTodayDateKey(cursor))) return 0;
  }
  while (recorded.has(getTodayDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
