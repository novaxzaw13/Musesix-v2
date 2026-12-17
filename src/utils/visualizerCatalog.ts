import type { Track } from '../types';

export type VisualizerVibe = 'midnight' | 'hype' | 'euphoric' | 'dreamy' | 'warm' | 'serene';

export type VisualizerMode = 'auto' | 'flow' | 'locked';

export interface VisualizerPalette {
  bg: string;
  bgGlow: string;
  primary: string;
  secondary: string;
  accent: string;
  highlight: string;
}

export interface VibeDefinition {
  id: VisualizerVibe;
  label: string;
  shortLabel: string;
  description: string;
  palette: VisualizerPalette;
}

export interface VisualizerPreset {
  id: string;
  name: string;
  tagline: string;
  vibe: VisualizerVibe;
}

export interface VisualizerPrefs {
  mode: VisualizerMode;
  visualizerId: string | null;
  vibeOverride: VisualizerVibe | 'auto';
}

export interface TrackVibeResult {
  vibe: VisualizerVibe;
  energy: number; // 0..1
  definition: VibeDefinition;
}

export const DEFAULT_VISUALIZER_PREFS: VisualizerPrefs = {
  mode: 'auto',
  visualizerId: null,
  vibeOverride: 'auto',
};

export const VIBE_ORDER: VisualizerVibe[] = [
  'midnight',
  'hype',
  'euphoric',
  'dreamy',
  'warm',
  'serene',
];

export const VIBE_META: Record<VisualizerVibe, VibeDefinition> = {
  midnight: {
    id: 'midnight',
    label: 'Midnight Nocturne',
    shortLabel: 'Midnight',
    description: 'Late-night obsidian, iris periwinkle, and atmospheric pulse.',
    palette: {
      bg: '#040408',
      bgGlow: 'rgba(110, 113, 216, 0.28)',
      primary: '#6E71D8',
      secondary: '#A4A7FA',
      accent: '#C7C9FC',
      highlight: '#EEF0FF',
    },
  },
  hype: {
    id: 'hype',
    label: 'Kinetic Pulse',
    shortLabel: 'Kinetic',
    description: 'High-impact embers, molten gold, and sharp bass transients.',
    palette: {
      bg: '#090507',
      bgGlow: 'rgba(255, 107, 44, 0.24)',
      primary: '#FF6B2C',
      secondary: '#E63950',
      accent: '#FFC145',
      highlight: '#FFF3E0',
    },
  },
  euphoric: {
    id: 'euphoric',
    label: 'Electric Euphoria',
    shortLabel: 'Euphoric',
    description: 'Kinetic azure, luminous aqua, and festival-grade symmetry.',
    palette: {
      bg: '#040913',
      bgGlow: 'rgba(34, 211, 238, 0.22)',
      primary: '#2589FF',
      secondary: '#22D3EE',
      accent: '#818CF8',
      highlight: '#E0F7FF',
    },
  },
  dreamy: {
    id: 'dreamy',
    label: 'Velvet Drift',
    shortLabel: 'Dreamy',
    description: 'Soft rose, warm apricot, and floating lavender haze.',
    palette: {
      bg: '#080610',
      bgGlow: 'rgba(232, 121, 155, 0.22)',
      primary: '#E8799B',
      secondary: '#A594F9',
      accent: '#F6B28B',
      highlight: '#FDF2F8',
    },
  },
  warm: {
    id: 'warm',
    label: 'Golden Groove',
    shortLabel: 'Warm',
    description: 'Burnished honey, terracotta sunset, and rhythmic warmth.',
    palette: {
      bg: '#0A0705',
      bgGlow: 'rgba(245, 196, 81, 0.22)',
      primary: '#F5C451',
      secondary: '#F07C41',
      accent: '#2DD4BF',
      highlight: '#FEF3C7',
    },
  },
  serene: {
    id: 'serene',
    label: 'Acoustic Horizon',
    shortLabel: 'Serene',
    description: 'Glacial glass, seafoam stillness, and delicate harmonics.',
    palette: {
      bg: '#05060C',
      bgGlow: 'rgba(164, 167, 250, 0.2)',
      primary: '#A4A7FA',
      secondary: '#5EEAD4',
      accent: '#CBD5E1',
      highlight: '#F8FAFC',
    },
  },
};

export const VISUALIZER_PRESETS: VisualizerPreset[] = [
  // Midnight Nocturne (5)
  { id: 'eclipse-corona', name: 'Solar Eclipse', tagline: 'Obsidian disc ringed by luminous corona arcs', vibe: 'midnight' },
  { id: 'silk-ribbons', name: 'Velvet Ribbons', tagline: 'Layered translucent waves weaving in phase', vibe: 'midnight' },
  { id: 'rain-ripples', name: 'Midnight Rain', tagline: 'Concentric pond ripples triggered by the beat', vibe: 'midnight' },
  { id: 'constellation', name: 'Starlight Mesh', tagline: 'Drifting stars linked by reactive filaments', vibe: 'midnight' },
  { id: 'neon-tunnel', name: 'Cobalt Corridor', tagline: 'Infinite perspective frames banking with bass', vibe: 'midnight' },

  // Kinetic Pulse / Hype (4)
  { id: 'shockwave-core', name: 'Shockwave Core', tagline: 'Faceted reactor launching beat shockwaves', vibe: 'hype' },
  { id: 'bass-terrain', name: 'Synth Horizon', tagline: '3D wireframe mountain grid scrolling to tempo', vibe: 'hype' },
  { id: 'lightning-arcs', name: 'Tesla Filaments', tagline: 'Jagged electric arcs surging on sharp hits', vibe: 'hype' },
  { id: 'monolith-pillars', name: 'Mirrored Monoliths', tagline: 'Sculpted spectrum pillars with peak caps', vibe: 'hype' },

  // Electric Euphoria (4)
  { id: 'prism-kaleidoscope', name: 'Prism Kaleidoscope', tagline: '12-fold rotating geometric stained glass', vibe: 'euphoric' },
  { id: 'dna-helix', name: 'Harmonic Helix', tagline: 'Twisting 3D double helix with tonal rungs', vibe: 'euphoric' },
  { id: 'laser-fan', name: 'Festival Lasers', tagline: 'Sweeping volumetric beams through stage haze', vibe: 'euphoric' },
  { id: 'orbit-particles', name: 'Quantum Vortex', tagline: 'Swirling galaxy of orbiting sound particles', vibe: 'euphoric' },

  // Velvet Drift / Dreamy (4)
  { id: 'aurora-curtain', name: 'Aurora Borealis', tagline: 'Undulating vertical curtains of polar light', vibe: 'dreamy' },
  { id: 'liquid-orb', name: 'Ferrofluid Orb', tagline: 'Morphing organic sphere with glowing halo', vibe: 'dreamy' },
  { id: 'bloom-mandala', name: 'Lotus Mandala', tagline: 'Breathing counter-rotating geometry petals', vibe: 'dreamy' },
  { id: 'nebula-clouds', name: 'Nebula Drift', tagline: 'Volumetric cosmic clouds and quiet sparks', vibe: 'dreamy' },

  // Golden Groove / Warm (4)
  { id: 'vinyl-grooves', name: 'Vinyl Turntable', tagline: 'Spinning etched vinyl with radial spectrum', vibe: 'warm' },
  { id: 'lissajous-scope', name: 'Lissajous Scope', tagline: 'Analog oscilloscope tracing harmonic knots', vibe: 'warm' },
  { id: 'sunburst-rays', name: 'Solstice Rays', tagline: 'Radiant horizon sun over mirrored water', vibe: 'warm' },
  { id: 'ember-rise', name: 'Rising Embers', tagline: 'Warm glowing sparks curling upward on bass', vibe: 'warm' },

  // Acoustic Horizon / Serene (4)
  { id: 'piano-waterfall', name: 'Harmonic Keys', tagline: 'Floating glass keys releasing rising light', vibe: 'serene' },
  { id: 'topographic-lines', name: 'Acoustic Ridges', tagline: 'Stacked contour ridgelines sculpted by audio', vibe: 'serene' },
  { id: 'ink-pendulum', name: 'Pendulum Wave', tagline: 'Synchronized pendulums in traveling arcs', vibe: 'serene' },
  { id: 'sound-cymatics', name: 'Chladni Cymatics', tagline: 'Standing-wave resonance plate geometry', vibe: 'serene' },
];

const PRESET_BY_ID = new Map<string, VisualizerPreset>(
  VISUALIZER_PRESETS.map((p) => [p.id, p]),
);

const MIDNIGHT_ARTISTS = /\b(chase atlantic|the neighbourhood|cigarettes after sex|joji|lana del rey|arctic monkeys|brent faiyaz|partynextdoor|don toliver|the xx|bryson tiller)\b/i;
const HYPE_ARTISTS = /\b(travis scott|playboi carti|kendrick lamar|future|metro boomin|21 savage|kanye|drake|yeat|ken carson|destroy lonely|lil uzi|asap rocky|a\$ap rocky|central cee)\b/i;
const EUPHORIC_ARTISTS = /\b(the weeknd|daft punk|fred again|newjeans|dua lipa|disclosure|calvin harris|rufus du sol|odesza|sabrina carpenter|ariana grande|charli xcx|porter robinson)\b/i;
const DREAMY_ARTISTS = /\b(billie eilish|tame impala|frank ocean|sza|nujabes|clairo|men i trust|beach house|kali uchis|keshi|mac demarco|steve lacy|radiohead|faye webster)\b/i;
const WARM_ARTISTS = /\b(burna boy|bad bunny|laufey|fujii kaze|tems|wizkid|rema|kaytranada|anderson \.paak|daniel caesar|bruno mars|sade|rosalia)\b/i;
const SERENE_ARTISTS = /\b(ryuichi sakamoto|joe hisaishi|ludovico einaudi|olafur arnalds|max richter|nils frahm|yiruma|brian eno|bon iver|phoebe bridgers)\b/i;

const DARK_TITLE_RE = /\b(dark|night|midnight|shadow|swim|black|void|ghost|after hours|fallen|afterlife)\b/i;
const HYPE_TITLE_RE = /\b(mode|fe!n|fein|rage|sky|fire|riot|goosebumps|sicko|carnival|highest)\b/i;
const SERENE_TITLE_RE = /\b(piano|rain|lawrence|lullaby|river|winter|still|prelude|nocturne|interlude|solitude)\b/i;

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getVisualizerById(id?: string | null): VisualizerPreset | undefined {
  if (!id) return undefined;
  return PRESET_BY_ID.get(id);
}

export function getVisualizersByVibe(vibe: VisualizerVibe): VisualizerPreset[] {
  return VISUALIZER_PRESETS.filter((p) => p.vibe === vibe);
}

/**
 * Classifies a track into one of 6 cohesive visual vibes using genre, artist,
 * BPM, and title cues. Deterministic and pure so the same track always gets
 * the same mood and energy level.
 */
export function detectTrackVibe(track?: Pick<Track, 'title' | 'artist' | 'genre' | 'bpm'> | null): TrackVibeResult {
  if (!track) {
    return { vibe: 'midnight', energy: 0.5, definition: VIBE_META.midnight };
  }

  const genre = (track.genre || '').toLowerCase();
  const artist = track.artist || '';
  const title = track.title || '';
  const bpm = typeof track.bpm === 'number' && Number.isFinite(track.bpm) ? track.bpm : 118;

  let vibe: VisualizerVibe | null = null;

  // 1. Strong artist signatures (checked first so e.g. Travis Scott feels kinetic and Joji feels midnight)
  if (SERENE_ARTISTS.test(artist)) vibe = 'serene';
  else if (HYPE_ARTISTS.test(artist)) vibe = bpm >= 122 || HYPE_TITLE_RE.test(title) ? 'hype' : 'midnight';
  else if (MIDNIGHT_ARTISTS.test(artist)) vibe = 'midnight';
  else if (EUPHORIC_ARTISTS.test(artist)) vibe = DARK_TITLE_RE.test(title) && bpm < 115 ? 'midnight' : 'euphoric';
  else if (DREAMY_ARTISTS.test(artist)) vibe = 'dreamy';
  else if (WARM_ARTISTS.test(artist)) vibe = 'warm';

  // 2. Genre taxonomy fallback
  if (!vibe) {
    if (/(classical|ambient|acoustic|instrumental|piano|folk|soundtrack|sleep|chill)/.test(genre)) {
      vibe = 'serene';
    } else if (/(hip[- ]?hop|rap|trap|drill|metal|punk|grime|rock)/.test(genre)) {
      vibe = bpm >= 120 || genre.includes('trap') || genre.includes('metal') ? 'hype' : 'midnight';
    } else if (/(electronic|edm|house|techno|dance|trance|synth|k-?pop|j-?pop|drum)/.test(genre)) {
      vibe = 'euphoric';
    } else if (/(afro|latin|reggaeton|salsa|jazz|soul|funk|disco|bossa|reggae)/.test(genre)) {
      vibe = 'warm';
    } else if (/(indie|dream|lo-?fi|shoegaze|psych)/.test(genre)) {
      vibe = 'dreamy';
    } else if (/(r&b|rnb|alt|alternative)/.test(genre)) {
      vibe = bpm <= 98 ? 'dreamy' : 'midnight';
    } else if (genre.includes('pop')) {
      vibe = bpm >= 118 ? 'euphoric' : 'dreamy';
    }
  }

  // 3. Title & BPM tiebreaker for generic "Music" / "Local" / "Lossless" tracks
  if (!vibe) {
    if (SERENE_TITLE_RE.test(title) || bpm <= 88) vibe = 'serene';
    else if (HYPE_TITLE_RE.test(title) || bpm >= 145) vibe = 'hype';
    else if (DARK_TITLE_RE.test(title)) vibe = 'midnight';
    else if (bpm >= 126) vibe = 'euphoric';
    else if (bpm <= 104) vibe = 'dreamy';
    else vibe = 'warm';
  }

  // Normalized energy score (0.25 .. 1.0)
  const bpmEnergy = Math.min(1, Math.max(0, (bpm - 70) / 100));
  const vibeBoost: Record<VisualizerVibe, number> = {
    hype: 0.22,
    euphoric: 0.16,
    warm: 0.08,
    midnight: 0.04,
    dreamy: -0.06,
    serene: -0.18,
  };
  const energy = Math.min(1, Math.max(0.25, bpmEnergy * 0.78 + 0.22 + vibeBoost[vibe]));

  return { vibe, energy, definition: VIBE_META[vibe] };
}

/**
 * Selects the active visualizer preset and palette for a track according to
 * user mode ('auto' | 'flow' | 'locked') and optional vibe override.
 */
export function resolveActiveVisualizer(
  track: Pick<Track, 'id' | 'title' | 'artist' | 'genre' | 'bpm'> | null,
  prefs: VisualizerPrefs,
  flowStep = 0,
): {
  preset: VisualizerPreset;
  vibe: VisualizerVibe;
  detectedVibe: TrackVibeResult;
  palette: VisualizerPalette;
} {
  const detectedVibe = detectTrackVibe(track);
  const activeVibe: VisualizerVibe =
    prefs.vibeOverride !== 'auto' ? prefs.vibeOverride : detectedVibe.vibe;

  if (prefs.mode === 'locked' && prefs.visualizerId) {
    const locked = getVisualizerById(prefs.visualizerId);
    if (locked) {
      const palette =
        prefs.vibeOverride !== 'auto'
          ? VIBE_META[prefs.vibeOverride].palette
          : VIBE_META[locked.vibe].palette;
      return { preset: locked, vibe: activeVibe, detectedVibe, palette };
    }
  }

  const pool = getVisualizersByVibe(activeVibe);
  const safePool = pool.length > 0 ? pool : VISUALIZER_PRESETS;
  const seedKey = track ? `${track.id}:${track.title}:${activeVibe}` : activeVibe;
  const baseIdx = stableHash(seedKey) % safePool.length;
  const offset = prefs.mode === 'flow' ? Math.max(0, Math.floor(flowStep)) : 0;
  const preset = safePool[(baseIdx + offset) % safePool.length];

  return {
    preset,
    vibe: activeVibe,
    detectedVibe,
    palette: VIBE_META[activeVibe].palette,
  };
}

export function getNextVisualizerId(currentId: string): string {
  const idx = VISUALIZER_PRESETS.findIndex((p) => p.id === currentId);
  if (idx < 0) return VISUALIZER_PRESETS[0].id;
  return VISUALIZER_PRESETS[(idx + 1) % VISUALIZER_PRESETS.length].id;
}

export function getPrevVisualizerId(currentId: string): string {
  const idx = VISUALIZER_PRESETS.findIndex((p) => p.id === currentId);
  if (idx < 0) return VISUALIZER_PRESETS[0].id;
  return VISUALIZER_PRESETS[(idx - 1 + VISUALIZER_PRESETS.length) % VISUALIZER_PRESETS.length].id;
}
