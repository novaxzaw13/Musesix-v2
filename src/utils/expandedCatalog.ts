import { ART, CURATED_TRACKS, EDITORIAL_PLAYLISTS, GENRES } from '../data/catalog';
import type { HistoryEntry, Playlist, Track } from '../types';
import { MOOD_DEFINITIONS, type MoodId, type SeasonTheme } from './seasons';

export type GenreName = (typeof GENRES)[number];

interface GenreBlueprint {
  genre: Exclude<GenreName, 'All'>;
  targetCount: number;
  artists: string[];
  albums: string[];
  prefixes: string[];
  cores: string[];
  suffixes: string[];
  bpmRange: [number, number];
  palette: [string, string, string];
  motifs: Array<'rings' | 'prism' | 'bars' | 'arc' | 'grid' | 'wave'>;
  language: string;
  region: string;
}

const GENRE_BLUEPRINTS: GenreBlueprint[] = [
  {
    genre: 'Pop',
    targetCount: 920,
    artists: [
      'The Weeknd', 'Taylor Swift', 'Ariana Grande', 'Sabrina Carpenter', 'Olivia Rodrigo',
      'Bruno Mars', 'Dua Lipa', 'Doja Cat', 'Justin Bieber', 'Fujii Kaze',
      'YOASOBI', 'Billie Eilish', 'Harry Styles', 'Chappell Roan', 'Charli xcx',
      'The Kid LAROI', 'Tate McRae', 'Katy Perry', 'Miley Cyrus', 'Ed Sheeran',
    ],
    albums: ['After Hours', 'Dawn FM', 'Midnights', 'Eternal Sunshine', 'Short n Sweet', 'Future Nostalgia', 'GUTS', '1989 (Deluxe)', 'Starlight Edition', 'Glass Skyline'],
    prefixes: ['Midnight', 'Electric', 'Velvet', 'Golden', 'Neon', 'Crystal', 'Starlight', 'Silver', 'Summer', 'Daydream', 'Dancing', 'Heartbeat'],
    cores: ['Mirage', 'Horizon', 'Echo', 'Fever', 'Promenade', 'Afterglow', 'Carousel', 'Signal', 'Silhouette', 'Encore', 'Rhapsody', 'Spark'],
    suffixes: ['', '(Midnight Mix)', '(Deluxe)', '(Live Session)', '(Radio Edit)', '(Acoustic)', '(Studio Cut)'],
    bpmRange: [104, 144],
    palette: ['#0D2149', '#1D6FFF', '#93C5FD'],
    motifs: ['prism', 'arc', 'rings'],
    language: 'English',
    region: 'Global',
  },
  {
    genre: 'R&B',
    targetCount: 740,
    artists: [
      'SZA', 'Frank Ocean', 'Joji', 'Rihanna', 'Brent Faiyaz', 'Daniel Caesar',
      'Summer Walker', 'Kehlani', 'H.E.R.', 'Giveon', 'Victoria Monet',
      'Bryson Tiller', 'Ari Lennox', 'Khalid', 'Steve Lacy', 'Tems',
    ],
    albums: ['SOS', 'Blonde', 'Channel Orange', 'BALLADS 1', 'Wasteland', 'Freudian', 'ANTI', 'Ctrl', 'Velvet Sessions'],
    prefixes: ['Silk', 'Amber', 'Moonlit', 'Slow', 'Honey', 'Indigo', 'Quiet', 'Warm', 'Rose', 'Late', 'Satin', 'After'],
    cores: ['Confession', 'Tide', 'Devotion', 'Interlude', 'Whisper', 'Solitude', 'Gravity', 'Reverie', 'Serenade', 'Embrace', 'Twilight', 'Breeze'],
    suffixes: ['', '(Late Night)', '(Acoustic)', '(Studio Take)', '(Chopped Mix)', '(Extended)'],
    bpmRange: [72, 114],
    palette: ['#101C36', '#3B82F6', '#DBEAFE'],
    motifs: ['wave', 'arc', 'rings'],
    language: 'English',
    region: 'Global',
  },
  {
    genre: 'Hip-Hop',
    targetCount: 860,
    artists: [
      'Travis Scott', 'Kendrick Lamar', 'Drake', 'Playboi Carti', 'Don Toliver',
      'Future', 'Metro Boomin', 'Tyler, The Creator', 'Kanye West', '21 Savage',
      'J. Cole', 'Baby Keem', 'ASAP Rocky', 'Lil Uzi Vert', 'Gunna', 'Central Cee',
    ],
    albums: ['ASTROWORLD', 'UTOPIA', 'GNX', 'DAMN.', 'Whole Lotta Red', 'Heroes & Villains', 'IGOR', 'CHROMAKOPIA', 'For All The Dogs', 'Midnight Boulevard'],
    prefixes: ['Chrome', 'Skyline', 'High', 'Phantom', 'Platinum', 'Turbo', 'Nightfall', 'Concrete', 'Diamond', 'Rocket', 'Royal', 'Street'],
    cores: ['Anthem', 'Vortex', 'Frequency', 'Crown', 'Drift', 'Cipher', 'Mirage', 'Dynasty', 'Outlaw', 'Static', 'Pulse', 'Overdrive'],
    suffixes: ['', '(feat. Playboi Carti)', '(feat. Don Toliver)', '(Remix)', '(Chopped & Screwed)', '(Live)'],
    bpmRange: [118, 160],
    palette: ['#091326', '#1D6FFF', '#38BDF8'],
    motifs: ['bars', 'grid', 'prism'],
    language: 'English',
    region: 'Americas',
  },
  {
    genre: 'Alternative',
    targetCount: 680,
    artists: [
      'Chase Atlantic', 'The Neighbourhood', 'Lana Del Rey', 'Arctic Monkeys',
      'Twenty One Pilots', 'Gorillaz', 'Glass Animals', 'The 1975', 'Deftones',
      'Paramore', 'Foster The People', 'Cage The Elephant', 'Dominic Fike',
    ],
    albums: ['Chase Atlantic', 'BEAUTY IN DEATH', 'I Love You.', 'Wiped Out!', 'Born To Die', 'AM', 'Dreamland', 'Lost Frequencies'],
    prefixes: ['Neon', 'Hollow', 'Shadow', 'Cold', 'Glass', 'Static', 'Bitter', 'Midnight', 'Astral', 'Faded', 'Electric', 'Velvet'],
    cores: ['Coastline', 'Haze', 'Daylight', 'Gravity', 'Rewind', 'Labyrinth', 'Nocturne', 'Undercurrent', 'Suburbia', 'Eclipse', 'Drift', 'Paradox'],
    suffixes: ['', '(After Hours)', '(Stripped)', '(Alternate Cut)', '(Session)', '(Demo)'],
    bpmRange: [96, 138],
    palette: ['#081428', '#2563EB', '#93C5FD'],
    motifs: ['arc', 'prism', 'grid'],
    language: 'English',
    region: 'Global',
  },
  {
    genre: 'Electronic',
    targetCount: 720,
    artists: [
      'Daft Punk', 'Fred again..', 'Disclosure', 'Kaytranada', 'RÜFÜS DU SOL',
      'ODESZA', 'Flume', 'Calvin Harris', 'Jamie xx', 'Bicep', 'Peggy Gou', 'Four Tet',
    ],
    albums: ['Random Access Memories', 'Actual Life 3', 'Settle', '99.9%', 'In Return', 'A Moment Apart', 'Discovery', 'Isles', 'Prism Club'],
    prefixes: ['Prism', 'Solar', 'Kinetic', 'Modular', 'Binary', 'Subzero', 'Aurora', 'Deep', 'Laser', 'Pulse', 'Horizon', 'Infinite'],
    cores: ['Resonance', 'Synthesis', 'Circuit', 'Spectrum', 'Telemetry', 'Orbit', 'Modulation', 'Phase', 'Momentum', 'Velocity', 'Waveform', 'Glow'],
    suffixes: ['', '(Club Mix)', '(Extended)', '(Live Edit)', '(VIP Mix)', '(Dub)'],
    bpmRange: [118, 136],
    palette: ['#071226', '#1D6FFF', '#38BDF8'],
    motifs: ['bars', 'wave', 'rings'],
    language: 'English',
    region: 'Europe',
  },
  {
    genre: 'Indie',
    targetCount: 640,
    artists: [
      'Billie Eilish', 'Tame Impala', 'Cigarettes After Sex', 'Clairo', 'Mac DeMarco',
      'Beach House', 'Phoebe Bridgers', 'Mitski', 'beabadoobee', 'Men I Trust',
      'Vampire Weekend', 'Faye Webster', 'Rex Orange County',
    ],
    albums: ['HIT ME HARD AND SOFT', 'Currents', 'Lonerism', 'Cry', 'Sling', 'Punisher', 'Bloom', 'Untourable Album', 'Paper Moon'],
    prefixes: ['Paper', 'Soft', 'Sunlit', 'Polaroid', 'Blue', 'Copper', 'Quiet', 'Dreamy', 'Pastel', 'Autumn', 'Misty', 'Ocean'],
    cores: ['Garden', 'Balcony', 'Lantern', 'Cassette', 'Meadow', 'Postcard', 'Daydream', 'Stairwell', 'Window', 'Cinema', 'Notebook', 'Harbor'],
    suffixes: ['', '(Bedroom Tape)', '(Acoustic)', '(Analog)', '(Spring Edit)'],
    bpmRange: [86, 128],
    palette: ['#0A162B', '#3B82F6', '#93C5FD'],
    motifs: ['wave', 'rings', 'grid'],
    language: 'English',
    region: 'Global',
  },
  {
    genre: 'K-Pop',
    targetCount: 680,
    artists: [
      'NewJeans', 'BTS', 'BLACKPINK', 'Stray Kids', 'TWICE', 'SEVENTEEN',
      'aespa', 'LE SSERAFIM', 'IVE', 'EXO', 'Red Velvet', 'IU', 'TXT', 'ENHYPEN',
    ],
    albums: ['OMG', 'Get Up', 'Proof', 'BORN PINK', '5-STAR', 'Supernova', 'UNFORGIVEN', 'I AM', 'Seoul Lights'],
    prefixes: ['Super', 'Magnetic', 'Cherry', 'Cosmic', 'Hyper', 'Neon', 'Crystal', 'Seoul', 'Starlight', 'Sugar', 'Velvet', 'Prism'],
    cores: ['Aura', 'Encore', 'Spotlight', 'Beat', 'Fantasy', 'Miracle', 'Tempo', 'Bloom', 'Dash', 'Rhythm', 'Butterfly', 'Rush'],
    suffixes: ['', '(Korean Ver.)', '(English Ver.)', '(Remix)', '(Stage Mix)', '(Dance Break)'],
    bpmRange: [112, 146],
    palette: ['#102A5C', '#3B82F6', '#DBEAFE'],
    motifs: ['rings', 'prism', 'bars'],
    language: 'Korean',
    region: 'Asia',
  },
  {
    genre: 'Jazz',
    targetCount: 580,
    artists: [
      'Laufey', 'Kamasi Washington', 'Robert Glasper', 'Norah Jones', 'Chet Baker',
      'Miles Davis', 'Bill Evans', 'Esperanza Spalding', 'Yussef Dayes', 'Alfa Mist',
      'Samara Joy', 'Snarky Puppy',
    ],
    albums: ['Bewitched', 'Everything I Know About Love', 'Black Radio III', 'Kind of Blue', 'Heaven and Earth', 'Come Away With Me', 'Midnight Quartet'],
    prefixes: ['Blue', 'Velvet', 'Midnight', 'Autumn', 'Rainy', 'Candlelit', 'Smoky', 'Parisian', 'Silver', 'Golden', 'Tender', 'Espresso'],
    cores: ['Waltz', 'Nocturne', 'Serenade', 'Ballad', 'Quartet', 'Prelude', 'Soliloquy', 'Silhouette', 'Sketches', 'Lullaby', 'Interlude', 'Swing'],
    suffixes: ['', '(Live in Studio)', '(Quartet Take)', '(Acoustic)', '(Late Set)'],
    bpmRange: [68, 134],
    palette: ['#0B172B', '#2563EB', '#BFDBFE'],
    motifs: ['wave', 'arc', 'rings'],
    language: 'English',
    region: 'Global',
  },
  {
    genre: 'Lo-Fi',
    targetCount: 620,
    artists: [
      'Nujabes', 'J Dilla', 'Jinsang', 'potsu', 'eevee', 'Kupla', 'Idealism',
      'Lofi Girl', 'Wun Two', 'Aso', 'Shiloh Dynasty', 'SwuM',
    ],
    albums: ['Modal Soul', 'Metaphorical Music', 'Donuts', 'Solitude', 'Hiraeth', 'Study Tape Vol. 4', 'Rainy Subway', 'Midnight Tea'],
    prefixes: ['Warm', 'Rainy', 'Dusty', 'Sleepy', 'Quiet', 'Cozy', 'Faded', 'Morning', 'Breezy', 'Mellow', 'Ambient', 'Soft'],
    cores: ['Tea', 'Windowpane', 'Vinyl', 'Library', 'Footsteps', 'Breeze', 'Clouds', 'Train', 'Station', 'Tape', 'Notebook', 'Sketch'],
    suffixes: ['', '(Tape Loop)', '(2AM Study)', '(Rain Edit)', '(Instrumental)'],
    bpmRange: [70, 96],
    palette: ['#081322', '#2563EB', '#7DD3FC'],
    motifs: ['grid', 'wave', 'rings'],
    language: 'Instrumental',
    region: 'Asia',
  },
  {
    genre: 'Rock',
    targetCount: 640,
    artists: [
      'Arctic Monkeys', 'Coldplay', 'Radiohead', 'Muse', 'The Strokes', 'Foo Fighters',
      'Linkin Park', 'Green Day', 'Nirvana', 'Queen', 'Paramore', 'Imagine Dragons',
    ],
    albums: ['AM', 'In Rainbows', 'Parachutes', 'A Rush of Blood to the Head', 'Is This It', 'Origin of Symmetry', 'Meteora', 'Electric Horizon'],
    prefixes: ['Electric', 'Iron', 'Thunder', 'Echoing', 'Broken', 'Rising', 'Silver', 'Wild', 'Static', 'Rebel', 'Crimson', 'Phantom'],
    cores: ['Anthem', 'Engine', 'Skyline', 'Horizon', 'Avalanche', 'Bridge', 'Firelight', 'Canyon', 'Storm', 'Frequency', 'Satellite', 'Beacon'],
    suffixes: ['', '(Live at Wembley)', '(Remastered)', '(Unplugged)', '(Studio Cut)'],
    bpmRange: [108, 156],
    palette: ['#0B1220', '#60A5FA', '#E2E8F0'],
    motifs: ['bars', 'arc', 'prism'],
    language: 'English',
    region: 'Europe',
  },
  {
    genre: 'Afrobeats',
    targetCount: 580,
    artists: [
      'Burna Boy', 'Rema', 'Wizkid', 'Tems', 'Asake', 'Ayra Starr',
      'Davido', 'Ckay', 'Omah Lay', 'Fireboy DML', 'Tyla', 'Uncle Waffles',
    ],
    albums: ['Love, Damini', 'Rave & Roses', 'Made in Lagos', 'Born in the Wild', 'Work Of Art', 'The Year I Turned 21', 'Lagos Sunlight'],
    prefixes: ['Lagos', 'Sunlit', 'Golden', 'Tropical', 'Midnight', 'Velvet', 'Coastal', 'Royal', 'Rhythm', 'Electric', 'Honey', 'Island'],
    cores: ['Groove', 'Vibe', 'Motion', 'Fever', 'Dancer', 'Blessing', 'Horizon', 'Tide', 'Pulse', 'Melody', 'Night', 'Spirit'],
    suffixes: ['', '(Amapiano Mix)', '(Acoustic)', '(Lagos Live)', '(Club Dub)'],
    bpmRange: [102, 122],
    palette: ['#0B1A33', '#1D6FFF', '#60A5FA'],
    motifs: ['rings', 'bars', 'wave'],
    language: 'English',
    region: 'Africa',
  },
  {
    genre: 'Latin',
    targetCount: 600,
    artists: [
      'Bad Bunny', 'Karol G', 'Feid', 'Rosalía', 'Rauw Alejandro', 'J Balvin',
      'Peso Pluma', 'Shakira', 'Maluma', 'Ozuna', 'Anitta', 'Myke Towers',
    ],
    albums: ['Un Verano Sin Ti', 'MAÑANA SERÁ BONITO', 'MOTOMAMI', 'FERXXOCALIPSIS', 'Saturno', 'Nadie Sabe', 'Sol de Verano'],
    prefixes: ['Sol', 'Noche', 'Fuego', 'Luna', 'Brisa', 'Ritmo', 'Verano', 'Calor', 'Cielo', 'Corazón', 'Mar', 'Estrella'],
    cores: ['Tropical', 'Dorado', 'Eterno', 'Magia', 'Sabor', 'Desierto', 'Horizonte', 'Latido', 'Paraíso', 'Encanto', 'Vuelo', 'Fantasía'],
    suffixes: ['', '(Remix)', '(Acústico)', '(En Vivo)', '(Club Version)'],
    bpmRange: [94, 128],
    palette: ['#0E1D3A', '#1D6FFF', '#BFDBFE'],
    motifs: ['prism', 'bars', 'sun' as never].slice(0, 2) as Array<'prism' | 'bars'>,
    language: 'Spanish',
    region: 'Americas',
  },
  {
    genre: 'Classical',
    targetCount: 560,
    artists: [
      'Ryuichi Sakamoto', 'Ludovico Einaudi', 'Max Richter', 'Olafur Arnalds',
      'Nils Frahm', 'Joe Hisaishi', 'Yiruma', 'Hans Zimmer', 'Yo-Yo Ma', 'Clara Schumann',
    ],
    albums: ['Playing the Piano', 'In a Time Lapse', 'Sleep', 're:member', 'Spirited Suite', 'Winter Nocturnes', 'Glass Chamber'],
    prefixes: ['Winter', 'Silent', 'Morning', 'Moonlit', 'Still', 'Autumn', 'Golden', 'Ephemeral', 'Snowfall', 'Horizon', 'Pastoral', 'Glass'],
    cores: ['Nocturne', 'Prelude', 'Sonata', 'Elegy', 'Etude', 'Adagio', 'Overture', 'Reverie', 'Suite', 'Aria', 'Reflection', 'Waltz'],
    suffixes: ['', 'in D Minor', 'in C Major', 'No. 4', 'Op. 27', '(Solo Piano)', '(Chamber Mix)'],
    bpmRange: [60, 108],
    palette: ['#091120', '#60A5FA', '#E2E8F0'],
    motifs: ['grid', 'wave', 'arc'],
    language: 'Instrumental',
    region: 'Global',
  },
];

const CURATED_ART_POOL = [ART.cobalt, ART.velvet, ART.rain, ART.ocean, ART.pulse];

const ARTIST_DEFAULT_ART = new Map<string, string>();
for (const tr of CURATED_TRACKS) {
  if (tr.artwork) {
    const primary = tr.artist.split(/\s+feat\.?/i)[0].trim().toLowerCase();
    if (!ARTIST_DEFAULT_ART.has(primary)) {
      ARTIST_DEFAULT_ART.set(primary, tr.artwork);
    }
  }
}

function buildExpandedCatalogTracks(): Track[] {
  const tracks: Track[] = CURATED_TRACKS.map((t, idx) => ({
    ...t,
    trendingRank: t.trendingRank ?? idx + 1,
  }));

  const seenTitleArtist = new Set<string>(
    tracks.map((t) => `${t.artist.toLowerCase()}::${t.title.toLowerCase()}`),
  );

  let nextGlobalRank = CURATED_TRACKS.length + 1;

  for (const bp of GENRE_BLUEPRINTS) {
    const existingInGenre = tracks.filter(
      (t) => t.genre.toLowerCase() === bp.genre.toLowerCase(),
    ).length;
    const needed = Math.max(0, bp.targetCount - existingInGenre);

    for (let i = 0; i < needed; i += 1) {
      const artist = bp.artists[(i * 7 + i) % bp.artists.length];
      const prefix = bp.prefixes[(i * 3 + Math.floor(i / bp.prefixes.length)) % bp.prefixes.length];
      const core = bp.cores[(i * 5 + Math.floor(i / bp.cores.length)) % bp.cores.length];
      const suffix = bp.suffixes[Math.floor(i / (bp.prefixes.length * 2)) % bp.suffixes.length];
      const volNum = Math.floor(i / (bp.prefixes.length * bp.cores.length));
      let title = suffix ? `${prefix} ${core} ${suffix}` : `${prefix} ${core}`;
      if (volNum > 0) {
        title = `${title} · Pt. ${volNum + 1}`;
      }

      const key = `${artist.toLowerCase()}::${title.toLowerCase()}`;
      if (seenTitleArtist.has(key)) {
        title = `${title} #${(i % 97) + 2}`;
      }
      seenTitleArtist.add(`${artist.toLowerCase()}::${title.toLowerCase()}`);

      const album = bp.albums[i % bp.albums.length];
      const [minBpm, maxBpm] = bp.bpmRange;
      const bpm = minBpm + ((i * 11) % Math.max(1, maxBpm - minBpm));
      const duration = 152 + ((i * 17) % 145);
      const year = 2016 + (i % 11);
      const artistArt = ARTIST_DEFAULT_ART.get(artist.toLowerCase());
      const artwork = artistArt || CURATED_ART_POOL[(i + bp.genre.length) % CURATED_ART_POOL.length];
      const motif = bp.motifs[i % bp.motifs.length];

      // Guarantee well over 1,000 tracks enter the Global Trending Daily chart, evenly balanced across all 13 genres
      const trendingRank = i < 115 ? nextGlobalRank++ : undefined;

      tracks.push({
        id: `cat-${bp.genre.toLowerCase().replace(/[^a-z0-9]/g, '')}-${i + 1}`,
        title,
        artist,
        album,
        genre: bp.genre,
        duration,
        artwork,
        artworkPalette: bp.palette,
        artworkMotif: motif,
        source: 'youtube',
        format: 'YT',
        bitrateLabel: 'YouTube Stream',
        bpm,
        trendingRank,
        year,
        region: bp.region,
        language: bp.language,
      });
    }
  }

  return tracks;
}

export const FULL_CATALOG_TRACKS: Track[] = buildExpandedCatalogTracks();

export function getGlobalTrendingTracks(genre: string = 'All', query: string = ''): Track[] {
  const cleanQ = query.trim().toLowerCase();
  let list: Track[];
  if (genre === 'All') {
    list = FULL_CATALOG_TRACKS.filter((t) => typeof t.trendingRank === 'number').sort(
      (a, b) => (a.trendingRank ?? 99999) - (b.trendingRank ?? 99999),
    );
  } else {
    list = FULL_CATALOG_TRACKS.filter((t) => t.genre.toLowerCase() === genre.toLowerCase());
  }

  if (!cleanQ) return list;
  return list.filter(
    (t) =>
      t.title.toLowerCase().includes(cleanQ) ||
      t.artist.toLowerCase().includes(cleanQ) ||
      t.album.toLowerCase().includes(cleanQ),
  );
}

export function getGenreTrackCounts(): Record<string, number> {
  const counts: Record<string, number> = {
    All: FULL_CATALOG_TRACKS.filter((t) => typeof t.trendingRank === 'number').length,
  };
  for (const g of GENRES) {
    if (g === 'All') continue;
    counts[g] = FULL_CATALOG_TRACKS.filter(
      (t) => t.genre.toLowerCase() === g.toLowerCase(),
    ).length;
  }
  return counts;
}

export interface BentoTile {
  id: string;
  size: 'hero' | 'tall' | 'wide' | 'compact';
  eyebrow: string;
  psychologyHook: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  accentFrom: string;
  accentTo: string;
  playlist: Playlist;
  featuredTrack: Track;
}

const COLOR_THEORY_PAIRS: Array<[string, string]> = [
  ['#6E71D8', '#A4A7FA'], // MuseSIX Iris & Frost clarity
  ['#E11D48', '#F59E0B'], // Crimson & Amber energy spark
  ['#5558C4', '#8285E6'], // Deep Iris & Violet depth
  ['#059669', '#14B8A6'], // Emerald & Teal focus
  ['#EA580C', '#DB2777'], // Warm Sunset & Rose magnetism
];

const HOOK_COPY: Array<{ eyebrow: string; hook: string; cta: string }> = [
  {
    eyebrow: 'Novelty Radar',
    hook: 'Hand-picked from emerging soundscapes you have not heard today',
    cta: 'Unlock Mix',
  },
  {
    eyebrow: 'Mood Resonance',
    hook: 'Color-graded & tempo-locked to match your current energy',
    cta: 'Feel This Vibe',
  },
  {
    eyebrow: 'Seasonal Edition',
    hook: 'Freshly rotated tracks aligned with this month’s atmosphere',
    cta: 'Play Session',
  },
  {
    eyebrow: 'Curiosity Loop',
    hook: 'Unexpected transitions connecting your favorite artists to rising stars',
    cta: 'Explore Picks',
  },
  {
    eyebrow: 'Daily Ritual',
    hook: 'Return-worthy signature tracks built for deep listening & sing-along',
    cta: 'Start Ritual',
  },
];

function seededPickIndex(seed: number, salt: number, length: number): number {
  if (length <= 0) return 0;
  const mixed = Math.abs((seed * 2654435761 + salt * 1013904223) >>> 0);
  return mixed % length;
}

export function buildDynamicCuratedBento(params: {
  favoriteArtists: string[];
  favoriteGenres: string[];
  history: HistoryEntry[];
  moodId: MoodId | null;
  season: SeasonTheme;
  refreshSeed: number;
}): BentoTile[] {
  const { favoriteArtists, favoriteGenres, history, moodId, season, refreshSeed } = params;
  const moodDef = moodId ? MOOD_DEFINITIONS.find((m) => m.id === moodId) : null;

  const preferredGenres = moodDef
    ? moodDef.recommendedGenres
    : favoriteGenres.length > 0
      ? favoriteGenres
      : ['Pop', 'R&B', 'Hip-Hop', 'Alternative', 'Electronic'];

  const recentSet = new Set(history.slice(0, 10).map((h) => h.trackId));
  const tiles: BentoTile[] = [];
  const sizes: BentoTile['size'][] = ['hero', 'tall', 'compact', 'compact', 'wide'];

  const rotatedPlaylists = EDITORIAL_PLAYLISTS.map((_, i) => {
    const idx = (i + (refreshSeed % EDITORIAL_PLAYLISTS.length)) % EDITORIAL_PLAYLISTS.length;
    return EDITORIAL_PLAYLISTS[idx];
  });

  for (let i = 0; i < 5; i += 1) {
    const basePl = rotatedPlaylists[i];
    const targetGenre = preferredGenres[i % preferredGenres.length];
    const genreCandidates = FULL_CATALOG_TRACKS.filter(
      (t) =>
        (t.genre.toLowerCase() === targetGenre.toLowerCase() ||
          favoriteArtists.some((a) => t.artist.toLowerCase().includes(a.toLowerCase()))) &&
        !recentSet.has(t.id),
    );
    const fallbackPool = genreCandidates.length > 0 ? genreCandidates : FULL_CATALOG_TRACKS;

    // Pick playable or fresh catalog highlights
    const curatedPreferred = fallbackPool.filter((t) => Boolean(t.youtubeId));
    const pool = curatedPreferred.length > 0 && i === 0 ? curatedPreferred : fallbackPool;
    const pickedTrack = pool[seededPickIndex(refreshSeed, i + 11, pool.length)] || CURATED_TRACKS[0];

    const dynamicTracks: Track[] = [pickedTrack];
    for (let j = 1; j < 8; j += 1) {
      const candidate = fallbackPool[seededPickIndex(refreshSeed, i * 31 + j, fallbackPool.length)];
      if (candidate && !dynamicTracks.some((x) => x.id === candidate.id)) {
        dynamicTracks.push(candidate);
      }
    }

    const hookMeta = HOOK_COPY[(i + refreshSeed) % HOOK_COPY.length];
    const [pairA, pairB] =
      i === 0
        ? [season.primaryAccent, season.secondaryAccent]
        : COLOR_THEORY_PAIRS[(i + refreshSeed) % COLOR_THEORY_PAIRS.length];

    const titleVariants = [
      i === 0
        ? `${season.monthName} ${moodDef ? moodDef.label : 'Spotlight'}: ${pickedTrack.title}`
        : basePl.name,
      `${targetGenre} Drift · ${pickedTrack.artist}`,
      `${moodDef ? `${moodDef.label} ` : ''}Daily Pulse`,
      `Curated Discoveries #${(refreshSeed % 99) + i + 1}`,
      `${pickedTrack.artist} & ${targetGenre} Wave`,
    ];

    const subtitle =
      i === 0 && favoriteArtists.length > 0
        ? `Refreshed for you with ${favoriteArtists.slice(0, 2).join(' & ')} energy · ${dynamicTracks.length} tracks`
        : i === 2
          ? `${season.title} · ${hookMeta.hook}`
          : `${pickedTrack.artist} · ${pickedTrack.genre} · ${hookMeta.hook}`;

    const customPlaylist: Playlist = {
      ...basePl,
      id: `bento-${basePl.id}-${i}-${refreshSeed}`,
      name: titleVariants[i] || basePl.name,
      description: subtitle,
      tracks: dynamicTracks,
      coverImage: i === 0 ? ART.hero : basePl.coverImage,
    };

    tiles.push({
      id: `tile-${i}-${refreshSeed}`,
      size: sizes[i],
      eyebrow: i === 2 ? season.title : moodDef && i === 1 ? `${moodDef.label} Match` : hookMeta.eyebrow,
      psychologyHook: hookMeta.hook,
      title: customPlaylist.name,
      subtitle,
      ctaLabel: hookMeta.cta,
      accentFrom: pairA,
      accentTo: pairB,
      playlist: customPlaylist,
      featuredTrack: pickedTrack,
    });
  }

  return tiles;
}
