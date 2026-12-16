export type TrackSource = 'youtube' | 'local' | 'cloud' | 'preview';

export type AudioQuality = 'hires' | 'lossless' | 'high' | 'normal';

export type AudioFormat = 'FLAC' | 'ALAC' | 'WAV' | 'AAC' | 'MP3' | 'OPUS' | 'OGG' | 'YT';

export interface LyricLine {
  time: number;
  text: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  duration: number; // seconds
  artwork?: string;
  artworkCrop?: boolean; // crops light border on prism sleeve
  artworkPalette?: [string, string, string];
  artworkMotif?: 'rings' | 'prism' | 'bars' | 'arc' | 'grid' | 'wave';
  youtubeId?: string;
  youtubeFallbackId?: string;
  previewUrl?: string;
  cloudUrl?: string;
  source: TrackSource;
  format?: AudioFormat;
  bitrateLabel?: string; // e.g. "24-bit / 96 kHz FLAC" for real local files, "YouTube Stream" for YT
  bpm?: number;
  lrc?: string;
  language?: string;
  trendingRank?: number;
  year?: number;
  region?: string;
  addedBy?: string;
  addedByName?: string;
  localFileKey?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  ownerName: string;
  isCollaborative: boolean;
  isPublic: boolean;
  inviteCode?: string;
  coverImage?: string;
  coverCrop?: boolean;
  coverPalette?: [string, string, string];
  coverMotif?: 'rings' | 'prism' | 'bars' | 'arc' | 'grid' | 'wave';
  tracks: Track[];
  isEditorial?: boolean;
  isSynced?: boolean;
  updatedAt?: number;
}

export interface ArtistSeed {
  id: string;
  name: string;
  genre: string;
  region: string;
  artwork?: string;
  artworkCrop?: boolean;
  palette: [string, string];
  initials: string;
  fanCount?: number;
}

export interface HistoryEntry {
  id: string;
  trackId: string;
  title: string;
  artist: string;
  genre: string;
  artwork?: string;
  youtubeId?: string;
  duration: number;
  playedAt: number;
}

export interface AudioPreferences {
  quality: AudioQuality;
  crossfadeSec: number; // 0 - 12
  spatialAudio: boolean;
  spatialDepth: number; // 0 - 100
  vocalClarity: boolean;
  bassEnhance: boolean;
  karaokeVocalReduce: boolean;
  highContrast: boolean;
  eqPreset: string;
  eqBands: number[]; // 10 bands, -12 to +12 dB
  showMiniWidget: boolean;
  translationLang: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  photoInitials: string;
  isGuest: boolean;
  age?: number;
  zodiacSign?: string;
  bio?: string;
  favoriteArtists: string[];
  favoriteGenres: string[];
  onboardingDone: boolean;
  audioPrefs: AudioPreferences;
}

export type SessionMode = 'duo' | 'team' | 'sweetheart';

export interface SyncParticipant {
  peerId: string;
  uid: string;
  displayName: string;
  photoInitials: string;
  isGuest: boolean;
  deviceLabel: string;
  joinedAt: number;
  isHost: boolean;
}

export interface SyncRoomPlayback {
  track: Track | null;
  isPlaying: boolean;
  positionSec: number;
  updatedAt: number;
  updatedBy: string;
}

export interface SyncRoomMessage {
  id: string;
  peerId: string;
  displayName: string;
  photoInitials: string;
  text: string;
  createdAt: number;
}

export interface SyncRoom {
  code: string;
  name: string;
  mode: SessionMode;
  maxMembers: number;
  hostPeerId: string;
  members: SyncParticipant[];
  playback: SyncRoomPlayback;
  messages: SyncRoomMessage[];
  createdAt: number;
}

export interface SyncHeartPulse {
  fromPeerId: string;
  fromName: string;
  timestamp: number;
}

export interface PresenceListener {
  uid: string;
  displayName: string;
  photoInitials: string;
  trackId: string;
  trackTitle: string;
  trackArtist: string;
  trackArtwork?: string;
  youtubeId?: string;
  isPlaying: boolean;
  updatedAt: number;
  isSample?: boolean;
}

export interface ChatMessage {
  id: string;
  uid: string;
  displayName: string;
  photoInitials: string;
  text: string;
  createdAt: number;
  sharedTrack?: {
    id: string;
    title: string;
    artist: string;
    youtubeId?: string;
  };
  isLocalOnly?: boolean;
}

export type MainView = 'home' | 'search' | 'library' | 'playlist' | 'social';

export type RightPanelTab = 'queue' | 'chat' | 'friends' | null;

export type LibraryTab = 'playlists' | 'liked' | 'offline' | 'local' | 'history';

export type RepeatMode = 'off' | 'all' | 'one';

export interface OfflineRecord {
  track: Track;
  savedAt: number;
  hasAudioBlob: boolean;
  sizeBytes: number;
  lyrics?: LyricLine[];
}

export interface EqPreset {
  id: string;
  name: string;
  bands: number[]; // 32, 64, 125, 250, 500, 1k, 2k, 4k, 8k, 16k Hz
}
