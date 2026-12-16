import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  Check,
  ChevronLeft,
  Home,
  Laptop,
  Library,
  Loader2,
  LogOut,
  Mic2,
  Moon,
  Pause,
  Play,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Users,
  WifiOff,
} from 'lucide-react';
import { AddArtistModal } from './components/AddArtistModal';
import { AiRefreshModal } from './components/AiRefreshModal';
import { EqBarsIcon, MuseSixMark, MuseSixWordmark } from './components/AnimatedIcons';
import { ArtistProfileCard } from './components/ArtistProfileCard';
import { ArtistProfileModal } from './components/ArtistProfileModal';
import { Artwork } from './components/Artwork';
import { AudioStudioModal } from './components/AudioStudioModal';
import { CuratedBentoSection } from './components/CuratedBentoSection';
import { DesktopAppModal } from './components/DesktopAppModal';
import { LibraryView } from './components/LibraryView';
import { MiniWidget } from './components/MiniWidget';
import { MoodTrackerCard } from './components/MoodTrackerCard';
import { NowPlayingOverlay } from './components/NowPlayingOverlay';
import { OnboardingView } from './components/OnboardingView';
import { PlayerBar } from './components/PlayerBar';
import { AddToPlaylistModal, CreatePlaylistModal } from './components/PlaylistModals';
import { RightPanel } from './components/RightPanel';
import { SeasonalLogoIntro } from './components/SeasonalLogoIntro';
import { ShareStoryModal, type ShareTarget } from './components/ShareStoryModal';
import { SocialView } from './components/SocialView';
import { TrackRow } from './components/TrackRow';
import { UserProfileModal } from './components/UserProfileModal';
import { useSyncSession } from './hooks/useSyncSession';
import {
  ART,
  CURATED_TRACKS,
  DEFAULT_AUDIO_PREFS,
  EDITORIAL_PLAYLISTS,
  GENRES,
  SAMPLE_CHAT,
  SAMPLE_FRIENDS,
  SEED_ARTISTS,
} from './data/catalog';
import { ZimbaAudioEngine, type ActiveBackend } from './lib/audioEngine';
import { auth, googleProvider } from './lib/firebase';
import {
  addTrackToPlaylistRemote,
  createPlaylistRemote,
  deletePlaylistRemote,
  loadHistoryRemote,
  loadLikedTracksRemote,
  loadSyncedQueueRemote,
  loadUserProfileRemote,
  publishPresenceRemote,
  recordHistoryRemote,
  removeTrackFromPlaylistRemote,
  saveSyncedQueueRemote,
  saveUserProfileRemote,
  sendChatMessageRemote,
  subscribeFriendsPresence,
  subscribeGlobalChat,
  subscribeOwnedPlaylists,
  subscribePlaylistTracks,
  subscribePublicCollabPlaylists,
  toggleLikedTrackRemote,
  togglePlaylistCollabRemote,
} from './lib/firestoreSync';
import {
  clearAllOffline,
  listOfflineRecords,
  removeOfflineTrack,
  saveOfflineTrack,
} from './lib/offlineDb';
import { LIMITS } from './lib/validation';
import type {
  ArtistSeed,
  AudioPreferences,
  ChatMessage,
  HistoryEntry,
  LibraryTab,
  LyricLine,
  MainView,
  OfflineRecord,
  Playlist,
  PresenceListener,
  RepeatMode,
  RightPanelTab,
  SessionMode,
  SyncRoom,
  Track,
  UserProfile,
} from './types';
import {
  computeSleepFadeMultiplier,
  extractFilenameFromUrl,
  formatTime,
  generateInviteCode,
  getInitials,
  getNextQueueIndex,
  getPrevQueueIndex,
  parseLocalAudioFilename,
  reorderList,
  safeUrl,
} from './utils/audioMath';
import {
  artistMatchesName,
  buildArtistSeed,
  mergeArtists,
  mergeSearchTracks,
  normalizeArtistGenre,
} from './utils/artists';
import { clampLyricDelay, distributePlainLyrics, parseLrc } from './utils/lyrics';
import { buildMediaArtworkList, clampMediaPosition } from './utils/mediaSession';
import { rankPersonalizedTracks } from './utils/recommendations';
import {
  buildDynamicCuratedBento,
  FULL_CATALOG_TRACKS,
  getGenreTrackCounts,
  getGlobalTrendingTracks,
} from './utils/expandedCatalog';
import {
  MOOD_DEFINITIONS,
  getRealTimeSeasonContext,
  getTodayDateKey,
  recordMoodEntry,
  type MoodDefinition,
  type MoodId,
  type MoodLogEntry,
} from './utils/seasons';
import { getZodiacInfo } from './utils/profileZodiac';
import {
  buildRoomInviteUrl,
  computeSyncedPositionSec,
  formatSweetheartStatusText,
  isSweetheartActive,
  normalizeRoomCode,
} from './utils/sessionRooms';

const STORAGE_KEYS = {
  profile: 'zimba_guest_profile_v1',
  liked: 'zimba_guest_liked_v1',
  playlists: 'zimba_guest_playlists_v1',
  history: 'zimba_guest_history_v1',
  offlineMode: 'zimba_offline_mode_v1',
  artistCache: 'musesix_artist_cache_v1',
  lyricOffsets: 'musesix_lyric_offsets_v1',
  theme: 'musesix_theme_v1',
  moodHistory: 'musesix_mood_history_v1',
} as const;

const CURATED_BY_ID = new Map<string, Track>(CURATED_TRACKS.map((t) => [t.id, t]));

function hydrateTrack(track: Track): Track {
  const canonical = CURATED_BY_ID.get(track.id);
  if (!canonical) return track;
  return {
    ...track,
    artwork: canonical.artwork || track.artwork,
    artworkCrop: false,
    youtubeId: canonical.youtubeId || track.youtubeId,
    youtubeFallbackId: canonical.youtubeFallbackId || track.youtubeFallbackId,
    duration: canonical.duration || track.duration,
    lrc: undefined,
  };
}

function hydrateHistoryEntry(entry: HistoryEntry): HistoryEntry {
  const canonical = CURATED_BY_ID.get(entry.trackId);
  if (!canonical) return entry;
  return {
    ...entry,
    artwork: canonical.artwork || entry.artwork,
    youtubeId: canonical.youtubeId || entry.youtubeId,
    duration: canonical.duration || entry.duration,
  };
}

function makeDefaultGuestProfile(): UserProfile {
  return {
    uid: 'guest',
    displayName: 'Guest Listener',
    photoInitials: 'G',
    isGuest: true,
    favoriteArtists: [],
    favoriteGenres: [],
    onboardingDone: false,
    audioPrefs: { ...DEFAULT_AUDIO_PREFS },
  };
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const inviteRoomCode = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return normalizeRoomCode(new URLSearchParams(window.location.search).get('room'));
  }, []);

  // Auth & Profile
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [profile, setProfile] = useState<UserProfile>(() => {
    const saved = loadJson<Partial<UserProfile> | null>(STORAGE_KEYS.profile, null);
    const base = makeDefaultGuestProfile();
    if (!saved) return base;
    return {
      ...base,
      ...saved,
      isGuest: true,
      uid: 'guest',
      audioPrefs: {
        ...DEFAULT_AUDIO_PREFS,
        ...(saved.audioPrefs || {}),
      },
    };
  });
  const [forceOnboarding, setForceOnboarding] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Seasonal Intro, Theme (Day / Night), Mood Tracker & Dynamic Bento
  const [introVisible, setIntroVisible] = useState<boolean>(() => !autostart && !inviteRoomCode);
  const [preparingTrack, setPreparingTrack] = useState<Track | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    return localStorage.getItem(STORAGE_KEYS.theme) === 'light' ? 'light' : 'dark';
  });
  const [moodHistory, setMoodHistory] = useState<MoodLogEntry[]>(() =>
    loadJson<MoodLogEntry[]>(STORAGE_KEYS.moodHistory, []),
  );
  const [activeMoodId, setActiveMoodId] = useState<MoodId | null>(() => {
    const saved = loadJson<MoodLogEntry[]>(STORAGE_KEYS.moodHistory, []);
    const today = getTodayDateKey();
    return saved.find((entry) => entry.dateKey === today)?.moodId ?? null;
  });
  const [visitSeed, setVisitSeed] = useState<number>(() => Math.floor(Date.now() / 1000) % 100000);
  const [activeDynamicPlaylist, setActiveDynamicPlaylist] = useState<Playlist | null>(null);
  const [addArtistOpen, setAddArtistOpen] = useState(false);
  const [profileArtistTarget, setProfileArtistTarget] = useState<string | null>(null);
  const [trendingFilterQuery, setTrendingFilterQuery] = useState('');
  const [trendingLimit, setTrendingLimit] = useState(50);

  // Navigation & overlays
  const [view, setView] = useState<MainView>(() => (inviteRoomCode ? 'social' : 'home'));
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('playlists');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>('pl-global-daily');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [rightTab, setRightTab] = useState<RightPanelTab>(null);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [nowPlayingTab, setNowPlayingTab] = useState<'lyrics' | 'karaoke' | 'visualizer'>('lyrics');
  const [desktopAppOpen, setDesktopAppOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);
  const [aiModalTarget, setAiModalTarget] = useState<{ id: string | null; name: string } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchArtists, setSearchArtists] = useState<ArtistSeed[]>([]);
  const [artistCache, setArtistCache] = useState<Record<string, ArtistSeed>>(() => {
    const base: Record<string, ArtistSeed> = Object.fromEntries(SEED_ARTISTS.map((a) => [a.name.toLowerCase(), a]));
    const saved = loadJson<Record<string, ArtistSeed>>(STORAGE_KEYS.artistCache, {});
    if (saved && typeof saved === 'object') {
      for (const [key, item] of Object.entries(saved)) {
        if (!base[key] && item && typeof item.name === 'string' && item.artwork?.startsWith('https://')) {
          base[key] = buildArtistSeed(item.name, item.genre || 'Music', item.artwork, item.fanCount);
          if (typeof item.id === 'string' && item.id) base[key].id = item.id;
        }
      }
    }
    return base;
  });
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const searchReqIdRef = useRef(0);
  const fetchedPhotoNamesRef = useRef<Set<string>>(new Set());

  // Library & Data
  const [likedTracks, setLikedTracks] = useState<Track[]>(() =>
    loadJson<Track[]>(STORAGE_KEYS.liked, []).map(hydrateTrack),
  );
  const [guestPlaylists, setGuestPlaylists] = useState<Playlist[]>(() =>
    loadJson<Playlist[]>(STORAGE_KEYS.playlists, []).map((pl) => ({
      ...pl,
      tracks: Array.isArray(pl.tracks) ? pl.tracks.map(hydrateTrack) : [],
    })),
  );
  const [remoteOwnedPlaylists, setRemoteOwnedPlaylists] = useState<Playlist[]>([]);
  const [remoteCollabPlaylists, setRemoteCollabPlaylists] = useState<Playlist[]>([]);
  const [remotePlaylistTracks, setRemotePlaylistTracks] = useState<Record<string, Track[]>>({});
  const [history, setHistory] = useState<HistoryEntry[]>(() =>
    loadJson<HistoryEntry[]>(STORAGE_KEYS.history, []).map(hydrateHistoryEntry),
  );
  const [offlineRecords, setOfflineRecords] = useState<OfflineRecord[]>([]);
  const [offlineMode, setOfflineMode] = useState<boolean>(() => loadJson<boolean>(STORAGE_KEYS.offlineMode, false));
  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(new Set());

  // Social
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(SAMPLE_CHAT);
  const [friends, setFriends] = useState<PresenceListener[]>(SAMPLE_FRIENDS);

  // Playback state
  const [queue, setQueue] = useState<Track[]>(CURATED_TRACKS);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(CURATED_TRACKS[0].duration);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [backend, setBackend] = useState<ActiveBackend>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  // Lyrics & Translation
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [lyricsIsSynced, setLyricsIsSynced] = useState(true);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsError, setLyricsError] = useState<string | null>(null);
  const [lyricOffsets, setLyricOffsets] = useState<Record<string, number>>(() =>
    loadJson<Record<string, number>>(STORAGE_KEYS.lyricOffsets, {}),
  );
  const [translations, setTranslations] = useState<string[] | null>(null);
  const [translating, setTranslating] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);

  const engineRef = useRef<ZimbaAudioEngine | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const queueSyncTimerRef = useRef<number | null>(null);
  const resolvedStreamsRef = useRef<Map<string, Partial<Track>>>(new Map());
  const isApplyingRemoteSyncRef = useRef(false);
  const lastAppliedRoomPlaybackRef = useRef<{ code: string; updatedAt: number }>({ code: '', updatedAt: 0 });
  const stateRef = useRef({
    queue,
    currentIndex,
    repeat,
    shuffle,
    offlineMode,
    profile,
    isPlaying,
    currentTime,
    currentTrack: queue[currentIndex] || null,
  });
  stateRef.current = {
    queue,
    currentIndex,
    repeat,
    shuffle,
    offlineMode,
    profile,
    isPlaying,
    currentTime,
    currentTrack: queue[currentIndex] || null,
  };

  const currentTrack = queue[currentIndex] || null;
  const likedIds = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);
  const offlineIds = useMemo(() => new Set(offlineRecords.map((r) => r.track.id)), [offlineRecords]);
  const localTracks = useMemo(
    () => offlineRecords.filter((r) => r.track.source === 'local' || r.track.source === 'cloud').map((r) => r.track),
    [offlineRecords],
  );

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Real-time Duo, Team & Exclusive Sweetheart Sync Room
  const playIndexRef = useRef<(idx: number, autoPlay?: boolean, listOverride?: Track[]) => void>(() => {});
  const handleIncomingRoomState = useCallback((room: SyncRoom) => {
    const remote = room.playback;
    if (!remote.track) return;
    const prev = lastAppliedRoomPlaybackRef.current;
    if (prev.code === room.code && prev.updatedAt === remote.updatedAt) return;
    lastAppliedRoomPlaybackRef.current = { code: room.code, updatedAt: remote.updatedAt };

    const s = stateRef.current;
    const sameTrack = s.currentTrack?.id === remote.track.id;
    const targetPos = computeSyncedPositionSec(remote);

    isApplyingRemoteSyncRef.current = true;
    try {
      if (!sameTrack) {
        const nextList = [remote.track, ...s.queue.filter((t) => t.id !== remote.track!.id).slice(0, 39)];
        playIndexRef.current(0, remote.isPlaying, nextList);
        if (targetPos > 2) {
          window.setTimeout(() => engineRef.current?.seek(targetPos), 320);
        }
      } else {
        if (remote.isPlaying && !s.isPlaying) {
          void engineRef.current?.play();
        } else if (!remote.isPlaying && s.isPlaying) {
          engineRef.current?.pause();
        }
        if (Math.abs(s.currentTime - targetPos) > 2.5) {
          engineRef.current?.seek(targetPos);
        }
      }
    } finally {
      window.setTimeout(() => {
        isApplyingRemoteSyncRef.current = false;
      }, 360);
    }
  }, []);

  const syncSession = useSyncSession(handleIncomingRoomState);
  const sweetheartActive = isSweetheartActive(syncSession.activeRoom);
  const sweetheartStatusText = useMemo(() => {
    if (!sweetheartActive || !currentTrack) return null;
    return formatSweetheartStatusText({
      songTitle: currentTrack.title,
      songArtist: currentTrack.artist,
      partnerName: syncSession.partnerMember?.displayName || 'my Sweetheart',
    });
  }, [sweetheartActive, currentTrack, syncSession.partnerMember?.displayName]);

  // Auto-join shared invite room URL (`/?room=CODE`), working cleanly without login
  const autoJoinedInviteRef = useRef(false);
  useEffect(() => {
    if (!inviteRoomCode || autoJoinedInviteRef.current) return;
    autoJoinedInviteRef.current = true;
    void syncSession
      .joinRoom({
        code: inviteRoomCode,
        identity: {
          uid: profile.uid,
          displayName: profile.displayName,
          photoInitials: profile.photoInitials,
          isGuest: profile.isGuest,
        },
        track: currentTrack,
        isPlaying,
        positionSec: currentTime,
      })
      .then((ok) => {
        if (ok) notify(`Joined listening room ${inviteRoomCode} as ${profile.displayName}.`);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteRoomCode]);

  // Apply Sweetheart romantic theme class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('sweetheart', sweetheartActive);
  }, [sweetheartActive]);

  // Show gentle heartbeat toast when partner taps Send Heartbeat
  useEffect(() => {
    if (!syncSession.lastPulse) return;
    if (syncSession.lastPulse.fromPeerId !== syncSession.myPeerId) {
      notify(`${syncSession.lastPulse.fromName} sent a Sweetheart heartbeat`);
    }
  }, [syncSession.lastPulse, syncSession.myPeerId, notify]);

  // Apply Day/Night theme & high-contrast mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#050507' : '#FAFAFA');
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.moodHistory, JSON.stringify(moodHistory.slice(0, 60)));
    } catch {
      // Ignore storage errors
    }
  }, [moodHistory]);

  useEffect(() => {
    document.documentElement.classList.toggle('high-contrast', profile.audioPrefs.highContrast);
  }, [profile.audioPrefs.highContrast]);

  // Persist guest data locally
  useEffect(() => {
    if (profile.isGuest) {
      try {
        localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [profile]);

  useEffect(() => {
    if (profile.isGuest) {
      try {
        localStorage.setItem(STORAGE_KEYS.liked, JSON.stringify(likedTracks));
      } catch {
        // Ignore
      }
    }
  }, [likedTracks, profile.isGuest]);

  useEffect(() => {
    if (profile.isGuest) {
      try {
        localStorage.setItem(STORAGE_KEYS.playlists, JSON.stringify(guestPlaylists));
      } catch {
        // Ignore
      }
    }
  }, [guestPlaylists, profile.isGuest]);

  useEffect(() => {
    if (profile.isGuest) {
      try {
        localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history.slice(0, 60)));
      } catch {
        // Ignore
      }
    }
  }, [history, profile.isGuest]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.offlineMode, JSON.stringify(offlineMode));
    } catch {
      // Ignore
    }
  }, [offlineMode]);

  // Persist non-seed artist portraits & genres so followed artists render immediately across reloads
  useEffect(() => {
    try {
      const seedKeys = new Set(SEED_ARTISTS.map((a) => a.name.toLowerCase()));
      const extras: Record<string, ArtistSeed> = {};
      let count = 0;
      for (const [key, item] of Object.entries(artistCache)) {
        if (count >= 200) break;
        if (!seedKeys.has(key) && item.artwork?.startsWith('https://')) {
          extras[key] = item;
          count += 1;
        }
      }
      localStorage.setItem(STORAGE_KEYS.artistCache, JSON.stringify(extras));
    } catch {
      // Ignore quota errors
    }
  }, [artistCache]);

  // Persist per-track lyric sync offsets
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.lyricOffsets, JSON.stringify(lyricOffsets));
    } catch {
      // Ignore quota errors
    }
  }, [lyricOffsets]);

  // Load IndexedDB offline records once (refreshing curated track artwork/streams)
  useEffect(() => {
    void listOfflineRecords().then((recs) =>
      setOfflineRecords(recs.map((r) => ({ ...r, track: hydrateTrack(r.track) }))),
    );
  }, []);

  // Mount audio engine once
  useEffect(() => {
    const engine = new ZimbaAudioEngine({
      onTimeUpdate: (ct, dur) => {
        setCurrentTime(ct);
        if (dur > 0) setDuration(dur);
      },
      onPlayStateChange: (playing) => setIsPlaying(playing),
      onEnded: () => {
        const s = stateRef.current;
        const nextIdx = getNextQueueIndex(s.currentIndex, s.queue.length, s.repeat, s.shuffle);
        if (nextIdx >= 0) {
          playIndexRef.current(nextIdx, true);
        }
      },
      onStatus: (msg, activeBackend) => {
        setStatusMessage(msg);
        setBackend(activeBackend);
      },
    });
    engineRef.current = engine;
    engine.applyPreferences(stateRef.current.profile.audioPrefs);
    if (ytHostRef.current) engine.attachYouTubeHost(ytHostRef.current);
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.applyPreferences(profile.audioPrefs);
  }, [profile.audioPrefs]);

  useEffect(() => {
    engineRef.current?.setVolume(muted ? 0 : volume);
  }, [volume, muted]);

  // Sleep timer ticker with gradual 30s cosine fade-out
  useEffect(() => {
    if (sleepRemainingSec === null) {
      engineRef.current?.setFadeMultiplier(1);
      return;
    }
    const mult = computeSleepFadeMultiplier(sleepRemainingSec, 30);
    engineRef.current?.setFadeMultiplier(mult);
    if (sleepRemainingSec <= 0) {
      engineRef.current?.pause();
      engineRef.current?.setFadeMultiplier(1);
      setSleepRemainingSec(null);
      notify('Sleep timer finished — playback paused.');
      return;
    }
    const timer = window.setTimeout(() => {
      setSleepRemainingSec((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [sleepRemainingSec, notify]);

  // Media Session API for OS/lock-screen quick playback controls & screen notifications
  useEffect(() => {
    if (!currentTrack || !('mediaSession' in navigator)) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album || 'Muse Six',
        artwork: buildMediaArtworkList(currentTrack.artwork, origin),
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => void engineRef.current?.play());
      navigator.mediaSession.setActionHandler('pause', () => engineRef.current?.pause());
      navigator.mediaSession.setActionHandler('stop', () => engineRef.current?.pause());
      navigator.mediaSession.setActionHandler('previoustrack', () => handlePrev());
      navigator.mediaSession.setActionHandler('nexttrack', () => handleNext());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
          engineRef.current?.seek(Math.max(0, details.seekTime));
        }
      });
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const offset = details.seekOffset ?? 10;
        engineRef.current?.seek(Math.max(0, currentTime - offset));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const offset = details.seekOffset ?? 10;
        const maxDur = duration || currentTrack.duration || 200;
        engineRef.current?.seek(Math.min(maxDur, currentTime + offset));
      });
    } catch {
      // Ignore unsupported MediaSession hooks
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id, isPlaying]);

  // Keep lock-screen MediaSession timeline scrubber synchronized cleanly
  const mediaPosBucket = Math.floor(currentTime);
  useEffect(() => {
    if (!currentTrack || !('mediaSession' in navigator)) return;
    if (typeof navigator.mediaSession.setPositionState !== 'function') return;
    const total = duration || currentTrack.duration || 200;
    const posState = clampMediaPosition(mediaPosBucket, total);
    if (!posState) return;
    try {
      navigator.mediaSession.setPositionState({
        ...posState,
        playbackRate: isPlaying ? 1 : 0,
      });
    } catch {
      // Ignore unsupported browsers
    }
  }, [currentTrack?.id, currentTrack?.duration, mediaPosBucket, duration, isPlaying]);

  // Optional OS/browser notification banner on track switch when user opted into Alerts & tab is backgrounded
  const lastNotifiedTrackRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentTrack || !isPlaying) return;
    if (lastNotifiedTrackRef.current === currentTrack.id) return;
    lastNotifiedTrackRef.current = currentTrack.id;
    if (
      typeof document !== 'undefined' &&
      document.hidden &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(currentTrack.title, {
          body: `${currentTrack.artist}${currentTrack.album ? ` · ${currentTrack.album}` : ''}`,
          icon: currentTrack.artwork || '/pwa-192x192.png',
          silent: true,
        });
      } catch {
        // Ignore Notification errors on restricted contexts
      }
    }
  }, [currentTrack?.id, isPlaying]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setAuthReady(true);
        return;
      }
      const fallbackName = fbUser.displayName || 'Listener';
      try {
        const existing = await loadUserProfileRemote(fbUser.uid, fallbackName, fbUser.photoURL || undefined);
        if (existing) {
          setProfile(existing);
        } else {
          const fresh: UserProfile = {
            uid: fbUser.uid,
            displayName: fallbackName,
            photoURL: fbUser.photoURL || undefined,
            photoInitials: getInitials(fallbackName),
            isGuest: false,
            favoriteArtists: stateRef.current.profile.favoriteArtists,
            favoriteGenres: stateRef.current.profile.favoriteGenres,
            onboardingDone: stateRef.current.profile.onboardingDone,
            audioPrefs: stateRef.current.profile.audioPrefs,
          };
          await saveUserProfileRemote(fresh, true);
          setProfile(fresh);
        }
        const [remoteLiked, remoteHist, remoteQueue] = await Promise.all([
          loadLikedTracksRemote(fbUser.uid).catch(() => []),
          loadHistoryRemote(fbUser.uid).catch(() => []),
          loadSyncedQueueRemote(fbUser.uid).catch(() => null),
        ]);
        if (remoteLiked.length > 0) setLikedTracks(remoteLiked.map(hydrateTrack));
        if (remoteHist.length > 0) setHistory(remoteHist.map(hydrateHistoryEntry));
        if (remoteQueue && remoteQueue.tracks.length > 0) {
          setQueue(remoteQueue.tracks.map(hydrateTrack));
          setCurrentIndex(Math.min(remoteQueue.currentIndex, remoteQueue.tracks.length - 1));
        }
      } catch (err) {
        console.error('Failed loading Firebase user data:', err);
        notify('Signed in, but cloud sync encountered a permissions or network delay.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [notify]);

  // Real-time Firestore listeners when signed in (gated on authReady + uid)
  const signedInUid = !profile.isGuest ? profile.uid : null;
  useEffect(() => {
    if (!authReady || !signedInUid) {
      setChatMessages(SAMPLE_CHAT);
      setFriends(SAMPLE_FRIENDS);
      return;
    }
    const unsubChat = subscribeGlobalChat(
      (msgs) => setChatMessages(msgs.length > 0 ? msgs : SAMPLE_CHAT),
      () => setChatMessages(SAMPLE_CHAT),
    );
    const unsubFriends = subscribeFriendsPresence(
      (list) => setFriends(list.length > 0 ? list : SAMPLE_FRIENDS),
      () => setFriends(SAMPLE_FRIENDS),
    );
    const unsubOwned = subscribeOwnedPlaylists(
      signedInUid,
      (pls) => setRemoteOwnedPlaylists(pls.map((p) => ({ ...p, tracks: p.tracks.map(hydrateTrack) }))),
      () => {},
    );
    const unsubCollab = subscribePublicCollabPlaylists(
      (pls) => setRemoteCollabPlaylists(pls.map((p) => ({ ...p, tracks: p.tracks.map(hydrateTrack) }))),
      () => {},
    );
    return () => {
      unsubChat();
      unsubFriends();
      unsubOwned();
      unsubCollab();
    };
  }, [authReady, signedInUid]);

  // Merge editorial, guest/owned, and public collaborative playlists
  const allPlaylists = useMemo<Playlist[]>(() => {
    if (profile.isGuest) {
      return [...guestPlaylists, ...EDITORIAL_PLAYLISTS];
    }
    const mergedRemote = new Map<string, Playlist>();
    for (const pl of remoteOwnedPlaylists) {
      mergedRemote.set(pl.id, { ...pl, tracks: remotePlaylistTracks[pl.id] || [] });
    }
    for (const pl of remoteCollabPlaylists) {
      if (!mergedRemote.has(pl.id)) {
        mergedRemote.set(pl.id, { ...pl, tracks: remotePlaylistTracks[pl.id] || [] });
      }
    }
    return [...Array.from(mergedRemote.values()), ...EDITORIAL_PLAYLISTS];
  }, [profile.isGuest, guestPlaylists, remoteOwnedPlaylists, remoteCollabPlaylists, remotePlaylistTracks]);

  const activePlaylist = useMemo(() => {
    if (activeDynamicPlaylist && activeDynamicPlaylist.id === selectedPlaylistId) {
      return activeDynamicPlaylist;
    }
    return allPlaylists.find((p) => p.id === selectedPlaylistId) || EDITORIAL_PLAYLISTS[0];
  }, [allPlaylists, selectedPlaylistId, activeDynamicPlaylist]);

  // Subscribe to selected remote playlist tracks in real time
  useEffect(() => {
    if (!authReady || !signedInUid || !activePlaylist.isSynced) return;
    const unsub = subscribePlaylistTracks(
      activePlaylist.id,
      (tracks) => {
        setRemotePlaylistTracks((prev) => ({ ...prev, [activePlaylist.id]: tracks }));
      },
      () => {},
    );
    return unsub;
  }, [authReady, signedInUid, activePlaylist.id, activePlaylist.isSynced]);

  // Publish presence for signed-in users (debounced on track or play-state change)
  useEffect(() => {
    if (!authReady || !signedInUid || !currentTrack || currentTrack.source === 'local') return;
    const timer = window.setTimeout(() => {
      void publishPresenceRemote(profile, currentTrack, isPlaying).catch(() => {});
    }, 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, signedInUid, currentTrack?.id, isPlaying]);

  // Fetch synced lyrics whenever currentTrack changes (prefer live full synced lyrics when online)
  useEffect(() => {
    if (!currentTrack) {
      setLyrics([]);
      setLyricsIsSynced(true);
      setTranslations(null);
      return;
    }
    let cancelled = false;
    setTranslations(null);
    setTranslationError(null);
    setLyricsError(null);

    const offlineHit = offlineRecords.find((r) => r.track.id === currentTrack.id);
    const hasOfflineLyrics = Boolean(offlineHit?.lyrics && offlineHit.lyrics.length > 0);

    // 1. Offline mode: use cached offline lyrics or embedded LRC
    if (offlineMode) {
      if (hasOfflineLyrics && offlineHit?.lyrics) {
        setLyrics(offlineHit.lyrics);
        setLyricsIsSynced(true);
      } else if (currentTrack.lrc) {
        setLyrics(parseLrc(currentTrack.lrc));
        setLyricsIsSynced(true);
      } else {
        setLyrics([]);
        setLyricsError('Offline mode active — lyrics not cached for this track.');
      }
      setLyricsLoading(false);
      return;
    }

    // 2. Online: fetch verified full-song synced lyrics from LRCLIB
    setLyricsLoading(true);
    const params = new URLSearchParams({
      track: currentTrack.title,
      artist: currentTrack.artist,
      duration: String(Math.round(currentTrack.duration || 180)),
    });
    fetch(`/api/lyrics?${params.toString()}`)
      .then(async (resp) => {
        if (!resp.ok) throw new Error('not_found');
        return (await resp.json()) as {
          syncedLyrics?: string | null;
          plainLyrics?: string | null;
          instrumental?: boolean;
          isSynced?: boolean;
        };
      })
      .then((data) => {
        if (cancelled) return;
        if (data.syncedLyrics) {
          setLyrics(parseLrc(data.syncedLyrics));
          setLyricsIsSynced(true);
        } else if (data.plainLyrics) {
          setLyrics(distributePlainLyrics(data.plainLyrics, currentTrack.duration));
          setLyricsIsSynced(false);
        } else if (data.instrumental) {
          setLyrics([]);
          setLyricsIsSynced(false);
          setLyricsError('Instrumental track.');
        } else {
          throw new Error('empty');
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (hasOfflineLyrics && offlineHit?.lyrics) {
          setLyrics(offlineHit.lyrics);
          setLyricsIsSynced(true);
        } else if (currentTrack.lrc) {
          setLyrics(parseLrc(currentTrack.lrc));
          setLyricsIsSynced(true);
        } else {
          setLyrics([]);
          setLyricsIsSynced(false);
          setLyricsError('No synced lyrics available for this song yet.');
        }
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, offlineMode]);

  // Run Gemini live lyric translation when translation language != Off and lyrics loaded
  useEffect(() => {
    const lang = profile.audioPrefs.translationLang;
    if (!nowPlayingOpen || !currentTrack || lang === 'Off' || lyrics.length === 0) {
      if (lang === 'Off') setTranslations(null);
      return;
    }
    let cancelled = false;
    setTranslating(true);
    setTranslationError(null);
    fetch('/api/ai/translate-lyrics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lines: lyrics.slice(0, 120).map((l) => l.text),
        targetLanguage: lang,
        trackTitle: currentTrack.title,
        artist: currentTrack.artist,
      }),
    })
      .then(async (resp) => {
        const data = (await resp.json()) as { translations?: string[]; error?: string };
        if (!resp.ok || !data.translations) throw new Error(data.error || 'Translation unavailable.');
        if (!cancelled) setTranslations(data.translations);
      })
      .catch((err) => {
        if (!cancelled) setTranslationError(err instanceof Error ? err.message : 'Translation failed.');
      })
      .finally(() => {
        if (!cancelled) setTranslating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [profile.audioPrefs.translationLang, currentTrack?.id, lyrics, nowPlayingOpen]);

  // Debounced cross-device queue sync
  const scheduleQueueSync = useCallback((nextQueue: Track[], nextIdx: number) => {
    const p = stateRef.current.profile;
    if (p.isGuest) return;
    if (queueSyncTimerRef.current) window.clearTimeout(queueSyncTimerRef.current);
    queueSyncTimerRef.current = window.setTimeout(() => {
      void saveSyncedQueueRemote(p.uid, nextQueue, nextIdx).catch(() => {});
    }, 1400);
  }, []);

  const recordPlay = useCallback((track: Track) => {
    const entry: HistoryEntry = {
      id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      genre: track.genre,
      artwork: track.artwork,
      youtubeId: track.youtubeId,
      duration: track.duration,
      playedAt: Date.now(),
    };
    setHistory((prev) => [entry, ...prev.filter((e) => e.trackId !== track.id)].slice(0, 60));
    const p = stateRef.current.profile;
    if (!p.isGuest) {
      void recordHistoryRemote(p.uid, track).catch(() => {});
    }
  }, []);

  const playIndex = useCallback(
    (idx: number, autoPlay = true, listOverride?: Track[]) => {
      const targetList = listOverride || stateRef.current.queue;
      const track = targetList[idx];
      if (!track) return;
      if (listOverride) setQueue(listOverride);
      setCurrentIndex(idx);
      setCurrentTime(0);
      setDuration(track.duration || 200);
      void engineRef.current?.loadTrack(track, autoPlay, stateRef.current.offlineMode);
      if (autoPlay) recordPlay(track);
      scheduleQueueSync(targetList, idx);
      if (!isApplyingRemoteSyncRef.current) {
        syncSession.syncPlayback(track, autoPlay, 0);
      }
    },
    [recordPlay, scheduleQueueSync, syncSession],
  );
  playIndexRef.current = playIndex;

  const handlePlayTrack = useCallback(
    (track: Track, list?: Track[]) => {
      if (currentTrack?.id === track.id && backend !== 'idle') {
        const nextPlaying = !isPlaying;
        if (isPlaying) engineRef.current?.pause();
        else void engineRef.current?.play();
        if (!isApplyingRemoteSyncRef.current) {
          syncSession.syncPlayback(track, nextPlaying, currentTime);
        }
        return;
      }

      const cachedStream = resolvedStreamsRef.current.get(track.id);
      const effectiveTrack: Track = cachedStream ? { ...track, ...cachedStream } : track;
      const baseList =
        list && list.length > 0
          ? list.slice(0, 60).map((t) => (t.id === track.id ? effectiveTrack : t))
          : [effectiveTrack, ...queue.filter((t) => t.id !== track.id).slice(0, 29)];
      const idx = Math.max(0, baseList.findIndex((t) => t.id === track.id));

      const needsStreamLookup =
        !effectiveTrack.youtubeId &&
        !effectiveTrack.previewUrl &&
        !effectiveTrack.cloudUrl &&
        !effectiveTrack.localFileKey &&
        effectiveTrack.source !== 'local' &&
        effectiveTrack.source !== 'cloud' &&
        !offlineMode;

      if (!needsStreamLookup) {
        playIndex(idx, true, baseList);
        return;
      }

      // Show modern seasonal "Music make me live !" song-preparing loader while resolving stream
      setPreparingTrack(effectiveTrack);
      void (async () => {
        const minDisplay = new Promise<void>((r) => window.setTimeout(r, 520));
        let hydrated = effectiveTrack;
        try {
          const q = `${effectiveTrack.artist} ${effectiveTrack.title}`.trim();
          const [resp] = await Promise.all([
            fetch(`/api/youtube/search?q=${encodeURIComponent(q)}&limit=3`).catch(() => null),
            minDisplay,
          ]);
          if (resp && resp.ok) {
            const data = (await resp.json()) as { tracks?: Track[] };
            const match = Array.isArray(data.tracks) ? data.tracks[0] : undefined;
            if (match && (match.youtubeId || match.previewUrl)) {
              const patch: Partial<Track> = {
                youtubeId: match.youtubeId || hydrated.youtubeId,
                youtubeFallbackId: match.youtubeFallbackId || hydrated.youtubeFallbackId,
                previewUrl: match.previewUrl || hydrated.previewUrl,
                artwork: hydrated.artwork || match.artwork,
                duration: hydrated.duration || match.duration,
              };
              resolvedStreamsRef.current.set(track.id, patch);
              hydrated = { ...hydrated, ...patch };
            }
          }
        } finally {
          setPreparingTrack(null);
        }
        const nextList = baseList.map((t) => (t.id === track.id ? hydrated : t));
        playIndex(idx, true, nextList);
      })();
    },
    [currentTrack?.id, backend, isPlaying, currentTime, queue, playIndex, offlineMode, syncSession],
  );

  function handleTogglePlay() {
    if (!currentTrack) return;
    if (backend === 'idle') {
      playIndex(currentIndex, true);
      return;
    }
    const nextPlaying = !isPlaying;
    if (isPlaying) engineRef.current?.pause();
    else void engineRef.current?.play();
    if (!isApplyingRemoteSyncRef.current) {
      syncSession.syncPlayback(currentTrack, nextPlaying, currentTime);
    }
  }

  function handleUserSeek(sec: number) {
    engineRef.current?.seek(sec);
    if (!isApplyingRemoteSyncRef.current && currentTrack) {
      syncSession.syncPlayback(currentTrack, isPlaying, sec);
    }
  }

  function handleNext() {
    const nextIdx = getNextQueueIndex(currentIndex, queue.length, repeat === 'one' ? 'all' : repeat, shuffle);
    if (nextIdx >= 0) playIndex(nextIdx, true);
  }

  function handlePrev() {
    if (currentTime > 4) {
      handleUserSeek(0);
      return;
    }
    const prevIdx = getPrevQueueIndex(currentIndex, queue.length, repeat);
    if (prevIdx >= 0) playIndex(prevIdx, true);
  }

  async function handleGoogleSignIn() {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in with Google — cloud sync and live chat active.');
    } catch (err) {
      console.error('Google sign-in error:', err);
      notify('Google sign-in was cancelled or blocked.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    try {
      await signOut(auth);
      setProfile({ ...makeDefaultGuestProfile(), onboardingDone: true });
      setRemoteOwnedPlaylists([]);
      setRemoteCollabPlaylists([]);
      setLikedTracks(loadJson<Track[]>(STORAGE_KEYS.liked, []));
      setHistory(loadJson<HistoryEntry[]>(STORAGE_KEYS.history, []));
      notify('Signed out — listening as Guest.');
    } catch {
      notify('Could not sign out right now.');
    }
  }

  function updatePrefs(patch: Partial<AudioPreferences>) {
    setProfile((prev) => {
      const next: UserProfile = {
        ...prev,
        audioPrefs: { ...prev.audioPrefs, ...patch },
      };
      if (!prev.isGuest) {
        void saveUserProfileRemote(next, false).catch(() => {});
      }
      return next;
    });
  }

  function handleSaveEditableProfile(patch: {
    displayName: string;
    age?: number;
    zodiacSign: string;
    bio: string;
  }) {
    setProfile((prev) => {
      const next: UserProfile = {
        ...prev,
        displayName: patch.displayName,
        photoInitials: getInitials(patch.displayName),
        age: patch.age,
        zodiacSign: patch.zodiacSign,
        bio: patch.bio,
      };
      if (!prev.isGuest) {
        void saveUserProfileRemote(next, false).catch(() => {});
      }
      return next;
    });
    notify('Profile updated and saved.');
  }

  const handleCacheArtist = useCallback((artist: ArtistSeed) => {
    const clean = artist.name.trim().slice(0, 60);
    if (!clean) return;
    const key = clean.toLowerCase();
    setArtistCache((prev) => {
      const existing = prev[key];
      const curArt = existing?.artwork;
      const incomingArt = artist.artwork;
      const shouldUpgradeArt =
        Boolean(incomingArt && (!curArt || (curArt.startsWith('/src/assets/') && incomingArt.startsWith('https://'))));
      if (!existing) {
        return { ...prev, [key]: { ...artist, name: clean } };
      }
      if (!shouldUpgradeArt && (existing.genre !== 'Music' || !artist.genre || artist.genre === 'Music')) {
        return prev;
      }
      return {
        ...prev,
        [key]: {
          ...existing,
          artwork: shouldUpgradeArt ? incomingArt : existing.artwork,
          artworkCrop: shouldUpgradeArt ? false : existing.artworkCrop,
          genre: existing.genre === 'Music' && artist.genre ? normalizeArtistGenre(artist.genre) : existing.genre,
        },
      };
    });
  }, []);

  // Automatically fetch real photos for any saved/followed artists missing a portrait (e.g. cold device or custom add)
  useEffect(() => {
    if (offlineMode || profile.favoriteArtists.length === 0) return;
    const missing = profile.favoriteArtists
      .filter((name) => {
        const key = name.trim().toLowerCase();
        if (!key || fetchedPhotoNamesRef.current.has(key)) return false;
        const cached = artistCache[key];
        return !cached?.artwork || cached.artwork.startsWith('/src/assets/');
      })
      .slice(0, 40);
    if (missing.length === 0) return;

    const keys = missing.map((n) => n.trim().toLowerCase());
    keys.forEach((k) => fetchedPhotoNamesRef.current.add(k));
    const controller = new AbortController();
    let settled = false;

    fetch('/api/artists/photos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ names: missing }),
      signal: controller.signal,
    })
      .then((resp) => (resp.ok ? resp.json() : Promise.reject(new Error(`HTTP ${resp.status}`))))
      .then((data: { photos?: Record<string, string> } | null) => {
        if (controller.signal.aborted) return;
        settled = true;
        if (!data?.photos) return;
        const entries = Object.entries(data.photos).filter(
          ([, url]) => typeof url === 'string' && url.startsWith('https://'),
        );
        if (entries.length === 0) return;
        setArtistCache((prev) => {
          const next = { ...prev };
          for (const [key, url] of entries) {
            const existing = next[key];
            if (existing) {
              next[key] = { ...existing, artwork: url, artworkCrop: false };
            } else {
              const display = missing.find((m) => m.trim().toLowerCase() === key) || key;
              next[key] = buildArtistSeed(display, 'Music', url);
            }
          }
          return next;
        });
      })
      .catch(() => {
        // Release so transient network failures or aborts can retry
        keys.forEach((k) => fetchedPhotoNamesRef.current.delete(k));
      });

    return () => {
      controller.abort();
      // Synchronously release before any StrictMode remount runs the next effect
      if (!settled) {
        keys.forEach((k) => fetchedPhotoNamesRef.current.delete(k));
      }
    };
  }, [profile.favoriteArtists, artistCache, offlineMode]);

  function handleCompleteOnboarding(selectedArtists: string[], selectedGenres: string[]) {
    setProfile((prev) => {
      const next: UserProfile = {
        ...prev,
        favoriteArtists: selectedArtists,
        favoriteGenres: selectedGenres,
        onboardingDone: true,
      };
      if (!prev.isGuest) {
        void saveUserProfileRemote(next, false).catch(() => {});
      }
      return next;
    });
    setForceOnboarding(false);
    if (selectedArtists.length > 0) {
      notify(`Personalized for ${selectedArtists.slice(0, 3).join(', ')}.`);
    }
  }

  function handleToggleLike(track: Track) {
    const already = likedIds.has(track.id);
    setLikedTracks((prev) => (already ? prev.filter((t) => t.id !== track.id) : [track, ...prev]));
    if (!profile.isGuest) {
      void toggleLikedTrackRemote(profile.uid, track, !already).catch(() => {});
    }
    notify(already ? `Removed "${track.title}" from liked songs.` : `Liked "${track.title}".`);
  }

  async function handleDownloadTrack(track: Track) {
    if (offlineIds.has(track.id)) {
      await removeOfflineTrack(track.id);
      setOfflineRecords((prev) => prev.filter((r) => r.track.id !== track.id));
      notify(`Removed "${track.title}" from offline storage.`);
      return;
    }
    setDownloadingIds((prev) => new Set(prev).add(track.id));
    try {
      let blob: Blob | null = null;
      const directUrl = safeUrl(track.cloudUrl || track.previewUrl, false);
      if (directUrl && !offlineMode) {
        try {
          const resp = await fetch(directUrl);
          if (resp.ok) blob = await resp.blob();
        } catch {
          blob = null;
        }
      }
      let trackLyrics: LyricLine[] | undefined;
      if (track.lrc) trackLyrics = parseLrc(track.lrc);
      else if (currentTrack?.id === track.id && lyrics.length > 0) trackLyrics = lyrics;

      const record = await saveOfflineTrack(track, blob, trackLyrics);
      setOfflineRecords((prev) => [record, ...prev.filter((r) => r.track.id !== track.id)]);
      notify(
        blob
          ? `Downloaded "${track.title}" for full offline playback.`
          : `Saved "${track.title}" lyrics & metadata offline (YouTube audio requires internet).`,
      );
    } finally {
      setDownloadingIds((prev) => {
        const next = new Set(prev);
        next.delete(track.id);
        return next;
      });
    }
  }

  async function handleImportLocalFiles(files: FileList) {
    let added = 0;
    for (const file of Array.from(files)) {
      const meta = parseLocalAudioFilename(file.name, file.type);
      const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      // Read duration cleanly
      let dur = 180;
      try {
        const tmpUrl = URL.createObjectURL(file);
        dur = await new Promise<number>((resolve) => {
          const a = new Audio();
          a.preload = 'metadata';
          a.onloadedmetadata = () => resolve(Number.isFinite(a.duration) && a.duration > 1 ? Math.round(a.duration) : 180);
          a.onerror = () => resolve(180);
          a.src = tmpUrl;
        });
        URL.revokeObjectURL(tmpUrl);
      } catch {
        dur = 180;
      }
      const track: Track = {
        id,
        title: meta.title,
        artist: meta.artist,
        album: 'Local Lossless',
        genre: meta.isLossless ? 'Lossless' : 'Local',
        duration: dur,
        source: 'local',
        format: meta.format,
        bitrateLabel: meta.bitrateLabel,
        artworkMotif: 'rings',
        artworkPalette: ['#07142B', '#1D6FFF', '#93C5FD'],
      };
      const record = await saveOfflineTrack(track, file);
      setOfflineRecords((prev) => [record, ...prev]);
      added += 1;
    }
    if (added > 0) notify(`Imported ${added} local audio ${added === 1 ? 'file' : 'files'} to offline library.`);
  }

  function handleAddCloudUrl(url: string, title: string, artist: string) {
    const meta = parseLocalAudioFilename(extractFilenameFromUrl(url));
    const track: Track = {
      id: `cloud-${Date.now()}`,
      title,
      artist,
      album: 'Cloud Storage',
      genre: meta.isLossless ? 'Lossless' : 'Cloud',
      duration: 210,
      source: 'cloud',
      cloudUrl: url,
      format: meta.format,
      bitrateLabel: meta.isLossless && meta.bitrateLabel.includes('bit') ? meta.bitrateLabel : `Cloud ${meta.format}`,
      artworkMotif: 'prism',
    };
    void saveOfflineTrack(track, null).then((record) => {
      setOfflineRecords((prev) => [record, ...prev]);
      notify(`Added "${title}" from cloud URL.`);
    });
  }

  function handleExportBackup() {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Muse Six',
      playlists: allPlaylists.filter((p) => !p.isEditorial),
      likedTracks,
      favoriteArtists: profile.favoriteArtists,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'muse-six-library-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported playlists & liked songs as JSON.');
  }

  async function handleImportBackup(file: File) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { playlists?: Playlist[]; likedTracks?: Track[] };
      let count = 0;
      if (Array.isArray(parsed.playlists)) {
        const clean = parsed.playlists.filter((p) => p && typeof p.name === 'string' && Array.isArray(p.tracks));
        setGuestPlaylists((prev) => [...clean.map((p) => ({ ...p, id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` })), ...prev]);
        count += clean.length;
      }
      if (Array.isArray(parsed.likedTracks)) {
        setLikedTracks((prev) => {
          const existing = new Set(prev.map((t) => t.id));
          return [...parsed.likedTracks!.filter((t) => t && t.id && !existing.has(t.id)), ...prev];
        });
      }
      notify(`Imported ${count} ${count === 1 ? 'playlist' : 'playlists'} from backup.`);
    } catch {
      notify('Could not read that JSON backup file.');
    }
  }

  function handleToggleFavoriteArtist(artist: ArtistSeed) {
    const clean = artist.name.trim().slice(0, 60);
    if (!clean) return;
    const key = clean.toLowerCase();
    setArtistCache((prev) => ({
      ...prev,
      [key]: prev[key]?.artwork && !artist.artwork ? prev[key] : { ...artist, name: clean },
    }));
    const exists = profile.favoriteArtists.some((a) => a.toLowerCase() === key);
    if (!exists && profile.favoriteArtists.length >= LIMITS.favoriteArtistsMax) {
      notify(`You can follow up to ${LIMITS.favoriteArtistsMax} favorite artists.`);
      return;
    }
    setProfile((prev) => {
      const nextArtists = exists
        ? prev.favoriteArtists.filter((a) => a.toLowerCase() !== key)
        : [...prev.favoriteArtists, clean];
      const nextGenres =
        !exists && artist.genre && artist.genre !== 'Music'
          ? Array.from(new Set([...prev.favoriteGenres, normalizeArtistGenre(artist.genre)])).slice(
              0,
              LIMITS.favoriteGenresMax,
            )
          : prev.favoriteGenres;
      const next: UserProfile = {
        ...prev,
        favoriteArtists: nextArtists,
        favoriteGenres: nextGenres,
      };
      if (!prev.isGuest) {
        void saveUserProfileRemote(next, false).catch(() => {});
      }
      return next;
    });
    notify(exists ? `Removed ${clean} from your artists.` : `Added ${clean} to your artists.`);
  }

  async function handleSearchSubmit(e?: FormEvent, queryOverride?: string) {
    if (e) e.preventDefault();
    const q = (queryOverride ?? searchQuery).trim();
    if (!q) return;
    if (queryOverride !== undefined) {
      setSearchQuery(q);
    }
    const reqId = ++searchReqIdRef.current;
    setView('search');
    setHasSearched(true);
    setSearchLoading(true);
    setSearchError(null);

    const qLow = q.toLowerCase();
    const localMatches = [...CURATED_TRACKS, ...localTracks].filter(
      (t) =>
        t.title.toLowerCase().includes(qLow) ||
        t.artist.toLowerCase().includes(qLow) ||
        artistMatchesName(t.artist, q) ||
        t.album.toLowerCase().includes(qLow) ||
        t.genre.toLowerCase().includes(qLow),
    );
    const localArtistMatches = SEED_ARTISTS.filter(
      (a) =>
        a.name.toLowerCase().includes(qLow) ||
        a.genre.toLowerCase().includes(qLow) ||
        a.region.toLowerCase().includes(qLow),
    );

    if (offlineMode) {
      setSearchResults(localMatches);
      setSearchArtists(localArtistMatches);
      setSearchLoading(false);
      return;
    }

    try {
      const [trackRes, artistRes] = await Promise.allSettled([
        fetch(`/api/youtube/search?q=${encodeURIComponent(q)}&limit=16`),
        fetch(`/api/artists/search?q=${encodeURIComponent(q)}&limit=10`),
      ]);
      if (reqId !== searchReqIdRef.current) return;

      let remoteTracks: Track[] = [];
      let trackError: string | null = null;
      if (trackRes.status === 'fulfilled') {
        const data = (await trackRes.value.json()) as { tracks?: Track[]; error?: string };
        if (trackRes.value.ok && Array.isArray(data.tracks)) {
          remoteTracks = data.tracks;
        } else if (data.error) {
          trackError = data.error;
        }
      } else {
        trackError = 'Live streaming search is unavailable right now. Showing catalog matches.';
      }

      let remoteArtists: ArtistSeed[] = [];
      if (artistRes.status === 'fulfilled' && artistRes.value.ok) {
        const data = (await artistRes.value.json()) as {
          artists?: Array<{ id?: string; name?: string; genre?: string; artwork?: string; fanCount?: number }>;
        };
        remoteArtists = (data.artists || [])
          .filter((a): a is { id?: string; name: string; genre?: string; artwork?: string; fanCount?: number } =>
            typeof a.name === 'string' && a.name.trim().length > 0,
          )
          .map((a) => {
            const known = SEED_ARTISTS.find((s) => s.name.toLowerCase() === a.name.trim().toLowerCase());
            const resolvedGenre =
              a.genre && a.genre !== 'Music' ? a.genre : known?.genre || 'Music';
            const seed = buildArtistSeed(a.name, resolvedGenre, a.artwork, a.fanCount);
            if (a.id) seed.id = a.id;
            return seed;
          });
      }

      const mergedTracks = mergeSearchTracks(localMatches, remoteTracks);
      const mergedArtists = mergeArtists(localArtistMatches, remoteArtists);
      setSearchResults(mergedTracks);
      setSearchArtists(mergedArtists);

      if (mergedArtists.length > 0) {
        setArtistCache((prev) => {
          const next = { ...prev };
          for (const a of mergedArtists) {
            const k = a.name.toLowerCase();
            const curArt = next[k]?.artwork;
            const shouldUpgrade =
              !next[k] ||
              Boolean(a.artwork && (!curArt || (curArt.startsWith('/src/assets/') && a.artwork.startsWith('https://'))));
            if (shouldUpgrade) {
              next[k] = a;
            }
          }
          return next;
        });
      }

      if (trackError && mergedTracks.length === localMatches.length) {
        setSearchError(trackError);
      }
    } catch {
      if (reqId !== searchReqIdRef.current) return;
      setSearchResults(localMatches);
      setSearchArtists(localArtistMatches);
      setSearchError('Live streaming search is unavailable right now. Showing catalog matches.');
    } finally {
      if (reqId === searchReqIdRef.current) {
        setSearchLoading(false);
      }
    }
  }

  async function handleCreatePlaylist(name: string, description: string, isCollaborative: boolean) {
    const newPl: Playlist = {
      id: `pl-${Date.now()}`,
      name,
      description,
      ownerId: profile.uid,
      ownerName: profile.displayName,
      isCollaborative,
      isPublic: isCollaborative,
      inviteCode: isCollaborative ? generateInviteCode() : undefined,
      coverMotif: isCollaborative ? 'rings' : 'prism',
      coverPalette: ['#09152B', '#1D6FFF', '#93C5FD'],
      tracks: [],
      isSynced: !profile.isGuest,
      updatedAt: Date.now(),
    };
    if (profile.isGuest) {
      setGuestPlaylists((prev) => [newPl, ...prev]);
      setSelectedPlaylistId(newPl.id);
    } else {
      const docId = await createPlaylistRemote(newPl, profile.uid);
      setSelectedPlaylistId(docId);
    }
    setView('playlist');
    notify(`Created playlist "${name}".`);
  }

  async function handleAddTrackToPlaylist(playlistId: string, track: Track) {
    const target = allPlaylists.find((p) => p.id === playlistId);
    if (!target || target.isEditorial) return;
    if (target.isSynced && !profile.isGuest) {
      await addTrackToPlaylistRemote(playlistId, track, profile.uid, profile.displayName);
    } else {
      setGuestPlaylists((prev) =>
        prev.map((p) => (p.id === playlistId ? { ...p, tracks: [...p.tracks, track], updatedAt: Date.now() } : p)),
      );
    }
    notify(`Added "${track.title}" to ${target.name}.`);
  }

  async function handleRemoveTrackFromPlaylist(playlist: Playlist, track: Track) {
    if (playlist.isSynced && !profile.isGuest && track.localFileKey) {
      await removeTrackFromPlaylistRemote(playlist.id, track.localFileKey);
    } else {
      setGuestPlaylists((prev) =>
        prev.map((p) => (p.id === playlist.id ? { ...p, tracks: p.tracks.filter((t) => t.id !== track.id) } : p)),
      );
    }
    notify(`Removed "${track.title}".`);
  }

  async function handleDeletePlaylist(playlist: Playlist) {
    if (playlist.isEditorial) return;
    if (playlist.isSynced && !profile.isGuest) {
      await deletePlaylistRemote(playlist.id);
    } else {
      setGuestPlaylists((prev) => prev.filter((p) => p.id !== playlist.id));
    }
    setView('library');
    notify(`Deleted "${playlist.name}".`);
  }

  async function handleGenerateAiRefresh(mood: string, count: number) {
    if (!aiModalTarget) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const resp = await fetch('/api/ai/refresh-playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playlistName: aiModalTarget.name,
          mood,
          count,
          favoriteArtists: profile.favoriteArtists,
          favoriteGenres: profile.favoriteGenres,
          recentTracks: history.slice(0, 12).map((h) => `${h.title} by ${h.artist}`),
          existingTitles:
            aiModalTarget.id
              ? allPlaylists.find((p) => p.id === aiModalTarget.id)?.tracks.map((t) => t.title) || []
              : [],
        }),
      });
      const data = (await resp.json()) as {
        title?: string;
        description?: string;
        tracks?: Track[];
        error?: string;
      };
      if (!resp.ok || !data.tracks || data.tracks.length === 0) {
        throw new Error(data.error || 'Could not generate playlist.');
      }

      const freshPlaylist: Playlist = {
        id: `pl-ai-${Date.now()}`,
        name: data.title || `${aiModalTarget.name} · Refreshed`,
        description: data.description || mood,
        ownerId: profile.uid,
        ownerName: profile.displayName,
        isCollaborative: false,
        isPublic: false,
        coverImage: ART.cobalt,
        coverCrop: true,
        tracks: data.tracks,
        isSynced: !profile.isGuest,
        updatedAt: Date.now(),
      };

      if (profile.isGuest) {
        setGuestPlaylists((prev) => [freshPlaylist, ...prev]);
        setSelectedPlaylistId(freshPlaylist.id);
      } else {
        const docId = await createPlaylistRemote(freshPlaylist, profile.uid);
        setSelectedPlaylistId(docId);
      }
      setAiModalTarget(null);
      setView('playlist');
      notify(`Created AI-refreshed mix "${freshPlaylist.name}".`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to refresh playlist right now.');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleSendChat(text: string, shareCurrent: boolean) {
    const shared = shareCurrent ? currentTrack : null;
    if (profile.isGuest) {
      const msg: ChatMessage = {
        id: `local-msg-${Date.now()}`,
        uid: profile.uid,
        displayName: 'You (Guest)',
        photoInitials: profile.photoInitials,
        text,
        createdAt: Date.now(),
        sharedTrack: shared
          ? { id: shared.id, title: shared.title, artist: shared.artist, youtubeId: shared.youtubeId }
          : undefined,
        isLocalOnly: true,
      };
      setChatMessages((prev) => [...prev, msg]);
      return;
    }
    await sendChatMessageRemote(profile, text, shared);
  }

  function handlePlaySharedTrack(info: { id: string; title: string; artist: string; youtubeId?: string }) {
    const existing = CURATED_TRACKS.find((t) => t.id === info.id || (info.youtubeId && t.youtubeId === info.youtubeId));
    if (existing) {
      handlePlayTrack(existing);
      return;
    }
    handlePlayTrack({
      id: info.id || `shared-${Date.now()}`,
      title: info.title,
      artist: info.artist,
      album: 'Shared Track',
      genre: 'Music',
      duration: 210,
      youtubeId: info.youtubeId,
      source: 'youtube',
      format: 'YT',
      bitrateLabel: 'YouTube Stream',
    });
  }

  function openShareForTrack(track: Track) {
    setShareTarget({
      kind: 'track',
      title: track.title,
      subtitle: track.artist,
      meta: `${track.genre} · ${track.bitrateLabel || 'YouTube Stream'}`,
      artwork: track.artwork,
      shareUrl: `${window.location.origin}/?track=${encodeURIComponent(track.id)}`,
    });
  }

  function openShareForPlaylist(pl: Playlist) {
    setShareTarget({
      kind: 'playlist',
      title: pl.name,
      subtitle: pl.ownerName,
      meta: `${pl.tracks.length} tracks${pl.isCollaborative ? ' · Collaborative' : ''}`,
      artwork: pl.coverImage || pl.tracks[0]?.artwork,
      shareUrl: `${window.location.origin}/?playlist=${encodeURIComponent(pl.id)}`,
    });
  }

  // Real-time Seasonal & Time-of-Day Routine derivations (never user-chosen)
  const [routineClock, setRoutineClock] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setRoutineClock(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const realTimeContext = useMemo(() => getRealTimeSeasonContext(routineClock), [routineClock]);
  const seasonTheme = realTimeContext.season;

  const handleSelectMood = useCallback(
    (mood: MoodDefinition) => {
      setActiveMoodId(mood.id);
      setMoodHistory((prev) => recordMoodEntry(prev, mood.id));
      notify(`Mood logged: ${mood.label} — daily bento & mixes updated.`);
    },
    [notify],
  );

  const handlePlayMoodMix = useCallback(
    (mood: MoodDefinition) => {
      setActiveMoodId(mood.id);
      setMoodHistory((prev) => recordMoodEntry(prev, mood.id));
      const genreSet = new Set(mood.recommendedGenres.map((g) => g.toLowerCase()));
      const moodTracks = FULL_CATALOG_TRACKS.filter((t) => genreSet.has(t.genre.toLowerCase())).slice(0, 45);
      const list = moodTracks.length > 0 ? moodTracks : CURATED_TRACKS;
      notify(`Playing ${mood.label} Mix · ${list.length} tracks queued.`);
      handlePlayTrack(list[0], list);
    },
    [handlePlayTrack, notify],
  );

  const handleRefreshBento = useCallback(() => {
    setVisitSeed((prev) => prev + Math.floor(Math.random() * 97 + 17));
    notify('Curated Bento refreshed with new mixes and psychological discovery hooks.');
  }, [notify]);

  const bentoTiles = useMemo(
    () =>
      buildDynamicCuratedBento({
        favoriteArtists: profile.favoriteArtists,
        favoriteGenres: profile.favoriteGenres,
        history,
        moodId: activeMoodId,
        season: seasonTheme,
        refreshSeed: visitSeed,
      }),
    [profile.favoriteArtists, profile.favoriteGenres, history, activeMoodId, seasonTheme, visitSeed],
  );

  // Personalized & genre-filtered tracks (1,000+ global trending, 500–1,000+ per genre)
  const personalizedTracks = useMemo(
    () =>
      rankPersonalizedTracks(CURATED_TRACKS, {
        favoriteArtists: profile.favoriteArtists,
        favoriteGenres: profile.favoriteGenres,
        history,
        likedIds: Array.from(likedIds),
      }),
    [profile.favoriteArtists, profile.favoriteGenres, history, likedIds],
  );

  const genreCounts = useMemo(() => getGenreTrackCounts(), []);

  const filteredTrending = useMemo(
    () => getGlobalTrendingTracks(selectedGenre, trendingFilterQuery),
    [selectedGenre, trendingFilterQuery],
  );

  useEffect(() => {
    setTrendingLimit(50);
  }, [selectedGenre, trendingFilterQuery]);

  const visibleTrending = useMemo(
    () => filteredTrending.slice(0, trendingLimit),
    [filteredTrending, trendingLimit],
  );

  const homeArtists = useMemo(() => {
    if (profile.favoriteArtists.length > 0) {
      return profile.favoriteArtists.map((name) => {
        const cached = artistCache[name.toLowerCase()];
        return cached || buildArtistSeed(name);
      });
    }
    return SEED_ARTISTS.slice(0, 10);
  }, [profile.favoriteArtists, artistCache]);

  const featuredTrack = useMemo(() => {
    const ranked = rankPersonalizedTracks(CURATED_TRACKS, {
      favoriteArtists: profile.favoriteArtists,
      favoriteGenres: profile.favoriteGenres,
      history: [],
      likedIds: Array.from(likedIds),
    });
    return ranked[0] || CURATED_TRACKS[0];
  }, [profile.favoriteArtists, profile.favoriteGenres, likedIds]);

  // Close topmost modal or overlay with Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (shareTarget) setShareTarget(null);
      else if (pickerTrack) setPickerTrack(null);
      else if (profileModalOpen) setProfileModalOpen(false);
      else if (profileArtistTarget) setProfileArtistTarget(null);
      else if (addArtistOpen) setAddArtistOpen(false);
      else if (createPlaylistOpen) setCreatePlaylistOpen(false);
      else if (aiModalTarget) {
        setAiModalTarget(null);
        setAiError(null);
      } else if (desktopAppOpen) setDesktopAppOpen(false);
      else if (studioOpen) setStudioOpen(false);
      else if (nowPlayingOpen) {
        setNowPlayingOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    shareTarget,
    pickerTrack,
    profileModalOpen,
    profileArtistTarget,
    addArtistOpen,
    createPlaylistOpen,
    aiModalTarget,
    desktopAppOpen,
    studioOpen,
    nowPlayingOpen,
  ]);
  const userEditablePlaylists = useMemo(() => allPlaylists.filter((p) => !p.isEditorial), [allPlaylists]);
  const collabPlaylists = useMemo(
    () => allPlaylists.filter((p) => p.isCollaborative),
    [allPlaylists],
  );

  // 1. Seasonal Intro screen on initial site visit (?autostart=1 or ?room=CODE skips directly)
  if (introVisible) {
    return <SeasonalLogoIntro mode="intro" onFinishIntro={() => setIntroVisible(false)} />;
  }

  // 2. Onboarding gate (skipped when ?autostart=1 or ?room=CODE invite link)
  const showOnboarding = forceOnboarding || (!profile.onboardingDone && !autostart && !inviteRoomCode);

  if (showOnboarding) {
    return (
      <OnboardingView
        initialSelected={profile.favoriteArtists}
        isGuest={profile.isGuest}
        userName={profile.displayName}
        authBusy={authBusy}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onComplete={handleCompleteOnboarding}
        onSkipGuest={() => handleCompleteOnboarding(profile.favoriteArtists, profile.favoriteGenres)}
        onArtistSeen={handleCacheArtist}
      />
    );
  }

  return (
    <div
      data-state={isPlaying ? 'playing' : 'paused'}
      className="h-screen w-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col"
    >
      {/* Persistent hidden YouTube IFrame audio stream host */}
      <div
        ref={(el) => {
          ytHostRef.current = el;
          if (el) engineRef.current?.attachYouTubeHost(el);
        }}
        aria-hidden="true"
        className="fixed -top-[9999px] -left-[9999px] w-[200px] h-[200px] opacity-0 pointer-events-none"
      />

      {/* Main 3-column workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT SIDEBAR (Desktop) */}
        <aside className="hidden md:flex flex-col w-[240px] lg:w-[256px] shrink-0 glass-panel border-r h-full">
          <div className="px-5 py-5 flex items-center gap-2.5">
            <MuseSixMark className="w-7 h-7" animated={isPlaying} />
            <MuseSixWordmark size="md" />
          </div>

          <nav aria-label="Primary navigation" className="px-3 space-y-1">
            {[
              { id: 'home' as MainView, label: 'Home', Icon: Home },
              { id: 'search' as MainView, label: 'Search', Icon: Search },
              { id: 'library' as MainView, label: 'Library', Icon: Library },
              { id: 'social' as MainView, label: 'Community', Icon: Users },
            ].map(({ id, label, Icon }) => {
              const active = view === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setView(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--accent-text)]' : ''}`} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-6 px-5 flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Playlists</span>
            <button
              type="button"
              onClick={() => setCreatePlaylistOpen(true)}
              aria-label="Create new playlist"
              className="w-7 h-7 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto zimba-scroll px-3 py-2 space-y-0.5">
            {userEditablePlaylists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  setSelectedPlaylistId(pl.id);
                  setView('playlist');
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-lg text-left transition-colors ${
                  view === 'playlist' && selectedPlaylistId === pl.id
                    ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                <span className="truncate">{pl.name}</span>
                {pl.isCollaborative && <Users className="w-3 h-3 text-[var(--accent-text)] shrink-0" />}
              </button>
            ))}

            <div className="pt-3 pb-1 px-3 text-[11px] text-[var(--text-muted)]">Curated</div>
            {EDITORIAL_PLAYLISTS.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  setSelectedPlaylistId(pl.id);
                  setView('playlist');
                }}
                className={`w-full px-3 py-2 text-xs rounded-lg text-left truncate transition-colors ${
                  view === 'playlist' && selectedPlaylistId === pl.id
                    ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                {pl.name}
              </button>
            ))}
          </div>

          <div className="p-3 border-t border-[var(--border-subtle)] space-y-1">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-xl hover:bg-[var(--bg-surface-hover)] transition-colors"
            >
              <span className="flex items-center gap-2">
                {theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-[var(--text-primary)]" />
                )}
                <span>{theme === 'dark' ? 'Day Mode' : 'Night Mode'}</span>
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                {theme === 'dark' ? 'Dark' : 'Light'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setAiModalTarget({ id: null, name: 'Daily Mix' })}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-xl text-[var(--text-primary)] bg-[var(--bg-surface-hover)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0 text-[var(--text-secondary)]" />
              <span className="truncate">AI Playlist Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLibraryTab('offline');
                setView('library');
              }}
              className="w-full flex items-center justify-between px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-xl hover:bg-[var(--bg-surface-hover)] transition-colors"
            >
              <span className="flex items-center gap-2">
                <WifiOff className={`w-3.5 h-3.5 ${offlineMode ? 'text-[var(--accent-text)]' : ''}`} />
                <span>{offlineMode ? 'Travel Mode On' : 'Offline Library'}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">{offlineRecords.length}</span>
            </button>
            <button
              type="button"
              data-testid="open-desktop-app-modal"
              onClick={() => setDesktopAppOpen(true)}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-xl hover:bg-[var(--bg-surface-hover)] transition-colors"
            >
              <span className="flex items-center gap-2">
                <Laptop className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                <span>PC .exe &amp; Mobile App</span>
              </span>
            </button>
          </div>
        </aside>

        {/* CENTER SCROLLABLE VIEWPORT */}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden zimba-ambient">
          <main className="flex-1 overflow-y-auto zimba-scroll pb-[132px] md:pb-10">
            {/* Top Bar (3-zone contract; naturally scrolled on mobile to preserve 15% sticky cap) */}
            <header className="w-full px-5 sm:px-8 py-4 flex items-center justify-between gap-4 md:gap-8">
              {/* Zone 1: Mobile wordmark or Desktop breadcrumb/back */}
              <div className="flex items-center gap-2 shrink-0 min-w-0">
                <div className="flex md:hidden items-center gap-2">
                  <MuseSixMark className="w-6 h-6" animated={isPlaying} />
                  <MuseSixWordmark size="sm" />
                </div>
                <div className="hidden md:flex items-center gap-2">
                  {view !== 'home' && (
                    <button
                      type="button"
                      onClick={() => setView('home')}
                      aria-label="Back to Home"
                      className="w-8 h-8 flex items-center justify-center rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}
                  <span className="text-sm font-medium text-[var(--text-secondary)] capitalize whitespace-nowrap">
                    {view === 'playlist' ? activePlaylist.name : view}
                  </span>
                </div>
              </div>

              {/* Zone 2: Desktop search input */}
              <form
                onSubmit={(e) => void handleSearchSubmit(e)}
                className="hidden sm:flex items-center flex-1 max-w-md relative"
              >
                <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search any artist, song, or lyrics..."
                  aria-label="Search songs or artists"
                  className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--text-secondary)] focus:outline-none transition-colors"
                />
              </form>

              {/* Zone 3: Day/Night toggle + Mobile Studio gear + Primary account action */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                  aria-label={theme === 'dark' ? 'Switch to Day Mode' : 'Switch to Night Mode'}
                  className="w-9 h-9 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-[var(--text-primary)]" />}
                </button>
                <button
                  type="button"
                  onClick={() => setDesktopAppOpen(true)}
                  aria-label="Install app or download PC Windows .exe kit"
                  title="PC .exe & Mobile App"
                  className="md:hidden w-9 h-9 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
                >
                  <Laptop className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setStudioOpen(true)}
                  aria-label="Audio settings and equalizer"
                  className="md:hidden w-9 h-9 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
                {/* Profile showcase & edit button for all users (Guest & Signed-in) */}
                <button
                  type="button"
                  data-testid="open-profile-modal"
                  onClick={() => setProfileModalOpen(true)}
                  aria-label="Open personal profile and favorites showcase"
                  className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] whitespace-nowrap shrink-0 transition-colors"
                >
                  {safeUrl(profile.photoURL) ? (
                    <img
                      src={safeUrl(profile.photoURL)}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] flex items-center justify-center text-[10px] font-semibold">
                      {profile.photoInitials}
                    </span>
                  )}
                  <span className="hidden sm:inline max-w-[110px] truncate">{profile.displayName}</span>
                  {profile.zodiacSign && (
                    <span className="hidden lg:inline text-[var(--accent-text)]">
                      {getZodiacInfo(profile.zodiacSign)?.symbol}
                    </span>
                  )}
                </button>

                {profile.isGuest ? (
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn()}
                    disabled={authBusy}
                    className="px-4 py-2 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {authBusy ? 'Signing in...' : 'Sign in'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    title={`Signed in as ${profile.displayName} — click to sign out`}
                    aria-label={`Sign out ${profile.displayName}`}
                    className="w-9 h-9 flex items-center justify-center rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </header>

            <div className="px-5 sm:px-8 pt-1 space-y-8 max-w-6xl mx-auto">
              {/* Quiet inline mode strip when Sleep Timer or Offline Mode is active */}
              {(offlineMode || sleepRemainingSec !== null) && (
                <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--accent-text)] pb-1">
                  {offlineMode && (
                    <span className="inline-flex items-center gap-1.5">
                      <WifiOff className="w-3.5 h-3.5" />
                      Offline Travel Mode active
                    </span>
                  )}
                  {sleepRemainingSec !== null && (
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Moon className="w-3.5 h-3.5" />
                      Sleep timer · {formatTime(sleepRemainingSec)}
                    </span>
                  )}
                </div>
              )}

              {/* ================= HOME VIEW ================= */}
              {view === 'home' && (
                <>
                  {/* Daily Spotlight Clean Editorial Hero */}
                  <section className="relative rounded-2xl overflow-hidden border border-[var(--border-hairline)] min-h-[248px] sm:min-h-[280px] flex items-end group">
                    <img
                      src={ART.hero}
                      alt="Minimalist listening room turntable in architectural lighting"
                      className="ken-burns-slow absolute inset-0 w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#050507]/95 via-[#050507]/80 to-black/30" />
                    <div className="relative z-10 p-6 sm:p-8 w-full flex flex-col sm:flex-row sm:items-end gap-5 sm:gap-6">
                      <div className="relative shrink-0">
                        <Artwork
                          src={featuredTrack.artwork}
                          palette={featuredTrack.artworkPalette}
                          motif={featuredTrack.artworkMotif}
                          title={featuredTrack.title}
                          alt={`${featuredTrack.title} album cover`}
                          className="relative w-24 h-24 sm:w-36 sm:h-36 shrink-0 ring-1 ring-white/15 shadow-2xl"
                          rounded="rounded-xl"
                        />
                      </div>
                      <div className="max-w-xl min-w-0 space-y-3">
                        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-300/90">
                          Daily Spotlight · {realTimeContext.routine.label} · {seasonTheme.badgeText}
                        </p>
                        <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold text-white tracking-tight leading-[1.08] [text-wrap:balance]">
                          {featuredTrack.title}
                        </h1>
                        <p className="text-sm text-zinc-300 leading-relaxed">
                          <button
                            type="button"
                            onClick={() => setProfileArtistTarget(featuredTrack.artist)}
                            className="font-medium text-white hover:underline transition-colors"
                          >
                            {featuredTrack.artist}
                          </button>
                          {featuredTrack.album &&
                          featuredTrack.album.toLowerCase() !== featuredTrack.artist.toLowerCase()
                            ? ` · ${featuredTrack.album}`
                            : ''}{' '}
                          · Stream full tracks with synced lyrics, live translation, and lossless local playback.
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => handlePlayTrack(featuredTrack, personalizedTracks)}
                            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-full bg-white hover:bg-zinc-200 text-black transition-all active:scale-[0.98] whitespace-nowrap"
                          >
                            {currentTrack?.id === featuredTrack.id && isPlaying ? (
                              <>
                                <Pause className="w-4 h-4 fill-current" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-4 h-4 fill-current" />
                                <span>Play Now</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (currentTrack?.id !== featuredTrack.id || !isPlaying || backend === 'idle') {
                                handlePlayTrack(featuredTrack, personalizedTracks);
                              }
                              setNowPlayingTab('karaoke');
                              setNowPlayingOpen(true);
                            }}
                            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-full bg-white/[0.1] hover:bg-white/[0.18] backdrop-blur-md border border-white/15 text-white transition-colors whitespace-nowrap"
                          >
                            <Mic2 className="w-4 h-4 text-zinc-200" />
                            <span>Karaoke</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setAiModalTarget({ id: null, name: 'Daily Mix' })}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium rounded-full text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors whitespace-nowrap"
                          >
                            <Sparkles className="w-4 h-4 text-zinc-300" />
                            <span>AI Refresh</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Animated Daily Mood Tracker */}
                  <MoodTrackerCard
                    moodHistory={moodHistory}
                    activeMoodId={activeMoodId}
                    onSelectMood={handleSelectMood}
                    onPlayMoodMix={handlePlayMoodMix}
                  />

                  {/* Psychological & Color-Theory Curated Bento (Refreshes on every visit) */}
                  <CuratedBentoSection
                    tiles={bentoTiles}
                    season={seasonTheme}
                    favoriteArtists={profile.favoriteArtists}
                    currentTrackId={currentTrack?.id}
                    isPlaying={isPlaying}
                    onRefreshBento={handleRefreshBento}
                    onTuneTaste={() => setForceOnboarding(true)}
                    onOpenPlaylist={(pl) => {
                      setActiveDynamicPlaylist(pl);
                      setSelectedPlaylistId(pl.id);
                      setView('playlist');
                    }}
                    onPlayTrack={(t, list) => handlePlayTrack(t, list)}
                  />

                  {/* Your Artists / Popular Artists (+ Button + Real Artist Profile Cards) */}
                  <section className="space-y-4">
                    <div className="flex items-end justify-between gap-4">
                      <div>
                        <h2 className="font-display text-xl font-semibold text-[var(--text-primary)] tracking-tight">
                          {profile.favoriteArtists.length > 0 ? 'Your Artists' : 'Popular Artists'}
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          Real artist profile cards with portraits, genre &amp; stats — tap + to follow new artists
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAddArtistOpen(true)}
                        className="text-xs font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap shrink-0"
                      >
                        Add artist
                      </button>
                    </div>

                    <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3.5 pb-2 -mx-1 px-1">
                      <button
                        type="button"
                        onClick={() => setAddArtistOpen(true)}
                        aria-label="Add artist to Your Artists"
                        className="group w-[164px] shrink-0 snap-start rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--text-secondary)] p-4 flex flex-col items-center justify-center text-center transition-all focus-visible:outline-none"
                      >
                        <div className="w-14 h-14 rounded-full bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] flex items-center justify-center transition-transform group-hover:scale-105">
                          <Plus className="w-5 h-5 text-[var(--text-primary)]" />
                        </div>
                        <span className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
                          Add Artist
                        </span>
                        <span className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          Follow new profiles
                        </span>
                      </button>

                      {homeArtists.map((artist) => {
                        const following = profile.favoriteArtists.some(
                          (a) => a.toLowerCase() === artist.name.toLowerCase(),
                        );
                        return (
                          <ArtistProfileCard
                            key={`home-${artist.id}-${artist.name.toLowerCase()}`}
                            artist={artist}
                            isFollowing={following}
                            onOpenProfile={(name) => setProfileArtistTarget(name)}
                            onToggleFollow={handleToggleFavoriteArtist}
                          />
                        );
                      })}
                    </div>
                  </section>

                  {/* Global Trending Daily (1,000+ songs) + 500–1,000+ per Genre */}
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <h2 className="font-display text-xl font-semibold text-[var(--text-primary)] tracking-tight">
                          Global Trending Daily
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                          {filteredTrending.length.toLocaleString()} songs in{' '}
                          {selectedGenre === 'All' ? 'Global Chart' : selectedGenre} · Showing{' '}
                          {visibleTrending.length.toLocaleString()}
                        </p>
                      </div>
                      <div className="relative w-full sm:w-64">
                        <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={trendingFilterQuery}
                          onChange={(e) => setTrendingFilterQuery(e.target.value)}
                          placeholder={`Filter ${selectedGenre === 'All' ? '1,500+' : selectedGenre} songs...`}
                          aria-label="Filter Global Trending songs"
                          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--text-secondary)] focus:outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div role="tablist" aria-label="Filter by genre" className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                      {GENRES.map((genre) => {
                        const active = selectedGenre === genre;
                        const count = genreCounts[genre] || 0;
                        return (
                          <button
                            key={genre}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setSelectedGenre(genre)}
                            className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                              active
                                ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] font-semibold'
                                : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {genre} ({count.toLocaleString()})
                          </button>
                        );
                      })}
                    </div>

                    {filteredTrending.length === 0 ? (
                      <div className="py-10 text-center border border-[var(--border-subtle)] rounded-2xl">
                        <p className="text-sm text-[var(--text-secondary)]">
                          No matches for &ldquo;{trendingFilterQuery}&rdquo; in {selectedGenre}.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const q = trendingFilterQuery || selectedGenre;
                            setSearchQuery(q);
                            void handleSearchSubmit(undefined, q);
                          }}
                          className="mt-2 text-xs font-medium text-[var(--accent-text)] hover:underline"
                        >
                          Search {trendingFilterQuery || selectedGenre} on YouTube
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="space-y-0.5">
                          {visibleTrending.map((track, idx) => (
                            <TrackRow
                              key={track.id}
                              track={track}
                              index={idx}
                              isCurrent={currentTrack?.id === track.id}
                              isPlaying={isPlaying}
                              isLiked={likedIds.has(track.id)}
                              isOffline={offlineIds.has(track.id)}
                              isDownloading={downloadingIds.has(track.id)}
                              onPlay={(t) => handlePlayTrack(t, visibleTrending)}
                              onToggleLike={handleToggleLike}
                              onDownload={(t) => void handleDownloadTrack(t)}
                              onAddToQueue={(t) => {
                                setQueue((prev) => [...prev, t]);
                                notify(`Added "${t.title}" to queue.`);
                              }}
                              onAddToPlaylist={setPickerTrack}
                              onShare={openShareForTrack}
                              onArtistClick={(name) => setProfileArtistTarget(name)}
                            />
                          ))}
                        </div>

                        {visibleTrending.length < filteredTrending.length && (
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                            <span className="text-xs text-[var(--text-muted)] tabular-nums">
                              Showing {visibleTrending.length.toLocaleString()} of{' '}
                              {filteredTrending.length.toLocaleString()} songs
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setTrendingLimit((n) => n + 50)}
                                className="px-4 py-2 text-xs font-medium rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors whitespace-nowrap"
                              >
                                Show next 50
                              </button>
                              <button
                                type="button"
                                onClick={() => setTrendingLimit((n) => n + 200)}
                                className="px-4 py-2 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] transition-colors whitespace-nowrap"
                              >
                                Show +200
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* ================= SEARCH VIEW ================= */}
              {view === 'search' && (
                <section className="space-y-6 animate-enter">
                  <div>
                    <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
                      Search &amp; Explore
                    </h1>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                      Search millions of tracks via YouTube, real artist profiles, and your local lossless library.
                    </p>
                  </div>

                  <form onSubmit={(e) => void handleSearchSubmit(e)} className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Try Chase Atlantic, Travis Scott, SZA, lo-fi beats..."
                        aria-label="Search music catalog"
                        className="w-full pl-10 pr-4 py-2.5 text-sm rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--text-secondary)] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={searchLoading || !searchQuery.trim()}
                      className="px-6 py-2.5 text-sm font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] disabled:opacity-50 whitespace-nowrap"
                    >
                      {searchLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
                    </button>
                  </form>

                  {searchError && <p className="text-xs text-amber-500">{searchError}</p>}

                  {searchLoading ? (
                    <div className="space-y-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <div key={n} className="h-14 rounded-xl bg-[var(--bg-surface)] animate-pulse" />
                      ))}
                    </div>
                  ) : hasSearched ? (
                    searchResults.length === 0 && searchArtists.length === 0 ? (
                      <div className="py-12 text-center border border-[var(--border-subtle)] rounded-2xl">
                        <p className="text-sm text-[var(--text-primary)]">No results for &ldquo;{searchQuery}&rdquo;.</p>
                        <p className="text-xs text-[var(--text-muted)] mt-1">Check spelling or pick a genre below.</p>
                      </div>
                    ) : (
                      <div className="space-y-6">
                        {searchArtists.length > 0 && (
                          <div className="space-y-3">
                            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Artists</h2>
                            <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3.5 pb-1 -mx-1 px-1">
                              {searchArtists.map((artist) => {
                                const following = profile.favoriteArtists.some(
                                  (a) => a.toLowerCase() === artist.name.toLowerCase(),
                                );
                                return (
                                  <ArtistProfileCard
                                    key={`sr-${artist.id}-${artist.name.toLowerCase()}`}
                                    artist={artist}
                                    isFollowing={following}
                                    onOpenProfile={(name) => setProfileArtistTarget(name)}
                                    onToggleFollow={handleToggleFavoriteArtist}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {searchResults.length > 0 && (
                          <div className="space-y-2">
                            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Songs</h2>
                            <div className="space-y-0.5">
                              {searchResults.map((track, idx) => (
                                <TrackRow
                                  key={`${track.id}-${idx}`}
                                  track={track}
                                  index={idx}
                                  isCurrent={currentTrack?.id === track.id}
                                  isPlaying={isPlaying}
                                  isLiked={likedIds.has(track.id)}
                                  isOffline={offlineIds.has(track.id)}
                                  isDownloading={downloadingIds.has(track.id)}
                                  onPlay={(t) => handlePlayTrack(t, searchResults)}
                                  onToggleLike={handleToggleLike}
                                  onDownload={(t) => void handleDownloadTrack(t)}
                                  onAddToQueue={(t) => {
                                    setQueue((prev) => [...prev, t]);
                                    notify(`Added "${t.title}" to queue.`);
                                  }}
                                  onAddToPlaylist={setPickerTrack}
                                  onShare={openShareForTrack}
                                  onArtistClick={(name) => setProfileArtistTarget(name)}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  ) : (
                    <div className="space-y-7">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-4">
                          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Featured Artists</h2>
                          <button
                            type="button"
                            onClick={() => setAddArtistOpen(true)}
                            className="text-xs font-medium text-[var(--accent-text)] hover:underline"
                          >
                            Browse &amp; follow
                          </button>
                        </div>
                        <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3.5 pb-1 -mx-1 px-1">
                          {SEED_ARTISTS.slice(0, 12).map((artist) => {
                            const following = profile.favoriteArtists.some(
                              (a) => a.toLowerCase() === artist.name.toLowerCase(),
                            );
                            return (
                              <ArtistProfileCard
                                key={`feat-${artist.id}`}
                                artist={artist}
                                isFollowing={following}
                                onOpenProfile={(name) => setProfileArtistTarget(name)}
                                onToggleFollow={handleToggleFavoriteArtist}
                              />
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-4">
                        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Browse by Genre</h2>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                          {GENRES.filter((g) => g !== 'All').map((genre) => (
                            <button
                              key={genre}
                              type="button"
                              onClick={() => {
                                setSelectedGenre(genre);
                                setView('home');
                              }}
                              className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--text-muted)] text-left transition-colors"
                            >
                              <p className="font-display text-base font-semibold text-[var(--text-primary)]">{genre}</p>
                              <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                                {(genreCounts[genre] || 0).toLocaleString()} songs
                              </p>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* ================= LIBRARY VIEW ================= */}
              {view === 'library' && (
                <LibraryView
                  activeTab={libraryTab}
                  onChangeTab={setLibraryTab}
                  playlists={allPlaylists}
                  likedTracks={likedTracks}
                  offlineRecords={offlineRecords}
                  localTracks={localTracks}
                  history={history}
                  offlineMode={offlineMode}
                  onToggleOfflineMode={() => setOfflineMode((v) => !v)}
                  currentTrack={currentTrack}
                  isPlaying={isPlaying}
                  likedIds={likedIds}
                  offlineIds={offlineIds}
                  onOpenPlaylist={(id) => {
                    setSelectedPlaylistId(id);
                    setView('playlist');
                  }}
                  onOpenCreatePlaylist={() => setCreatePlaylistOpen(true)}
                  onPlayTrack={handlePlayTrack}
                  onToggleLike={handleToggleLike}
                  onDownloadTrack={(t) => void handleDownloadTrack(t)}
                  onClearOffline={() => {
                    void clearAllOffline().then(() => {
                      setOfflineRecords([]);
                      notify('Cleared offline storage.');
                    });
                  }}
                  onImportLocalFiles={handleImportLocalFiles}
                  onAddCloudUrl={handleAddCloudUrl}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                  onAddToQueue={(t) => {
                    setQueue((prev) => [...prev, t]);
                    notify(`Added "${t.title}" to queue.`);
                  }}
                  onAddToPlaylist={setPickerTrack}
                  onShareTrack={openShareForTrack}
                  onArtistClick={(name) => setProfileArtistTarget(name)}
                  onPlayHistoryEntry={(entry) =>
                    handlePlaySharedTrack({
                      id: entry.trackId,
                      title: entry.title,
                      artist: entry.artist,
                      youtubeId: entry.youtubeId,
                    })
                  }
                />
              )}

              {/* ================= PLAYLIST DETAIL VIEW ================= */}
              {view === 'playlist' && (
                <section className="space-y-6 animate-enter">
                  <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6 pb-6 border-b border-[var(--border-subtle)]">
                    <Artwork
                      src={activePlaylist.coverImage || activePlaylist.tracks[0]?.artwork}
                      crop={activePlaylist.coverCrop}
                      palette={activePlaylist.coverPalette}
                      motif={activePlaylist.coverMotif}
                      title={activePlaylist.name}
                      alt={`${activePlaylist.name} cover`}
                      className="w-40 h-40 sm:w-48 sm:h-48 border border-[var(--border-hairline)]"
                      rounded="rounded-2xl"
                    />
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <p className="text-xs font-medium text-[var(--accent-text)]">
                        {activePlaylist.isCollaborative
                          ? `Collaborative Playlist${activePlaylist.inviteCode ? ` · ${activePlaylist.inviteCode}` : ''}`
                          : activePlaylist.isEditorial
                            ? 'Curated Playlist'
                            : 'Playlist'}
                      </p>
                      <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)] tracking-tight leading-tight">
                        {activePlaylist.name}
                      </h1>
                      {activePlaylist.description && (
                        <p className="text-sm text-[var(--text-secondary)] max-w-2xl">{activePlaylist.description}</p>
                      )}
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        {activePlaylist.ownerName} · {activePlaylist.tracks.length} tracks
                      </p>
                      <div className="flex flex-wrap items-center gap-2.5 pt-2">
                        <button
                          type="button"
                          disabled={activePlaylist.tracks.length === 0}
                          onClick={() => handlePlayTrack(activePlaylist.tracks[0], activePlaylist.tracks)}
                          className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] disabled:opacity-40 whitespace-nowrap"
                        >
                          {activePlaylist.tracks.some((t) => t.id === currentTrack?.id) && isPlaying ? (
                            <EqBarsIcon playing className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4 fill-current" />
                          )}
                          <span>Play All</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAiModalTarget({ id: activePlaylist.id, name: activePlaylist.name })}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                          <span>AI Refresh</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openShareForPlaylist(activePlaylist)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] whitespace-nowrap"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Share Story</span>
                        </button>
                        {!activePlaylist.isEditorial && activePlaylist.ownerId === profile.uid && !profile.isGuest && (
                          <button
                            type="button"
                            onClick={() =>
                              void togglePlaylistCollabRemote(activePlaylist.id, !activePlaylist.isCollaborative).then(
                                () => notify(activePlaylist.isCollaborative ? 'Playlist set to private.' : 'Collaborative mode enabled.'),
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] whitespace-nowrap"
                          >
                            <Users className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                            <span>{activePlaylist.isCollaborative ? 'Make Private' : 'Enable Collab'}</span>
                          </button>
                        )}
                        {!activePlaylist.isEditorial && activePlaylist.ownerId === profile.uid && (
                          <button
                            type="button"
                            onClick={() => void handleDeletePlaylist(activePlaylist)}
                            aria-label={`Delete playlist ${activePlaylist.name}`}
                            className="w-9 h-9 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-rose-400 hover:bg-[var(--bg-surface-hover)]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {activePlaylist.tracks.length === 0 ? (
                    <div className="py-12 text-center border border-[var(--border-subtle)] rounded-2xl space-y-3">
                      <p className="text-sm text-[var(--text-secondary)]">This playlist is empty.</p>
                      <button
                        type="button"
                        onClick={() => setAiModalTarget({ id: activePlaylist.id, name: activePlaylist.name })}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)]"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Fill with AI picks</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {activePlaylist.tracks.map((track, idx) => (
                        <TrackRow
                          key={`${track.id}-${idx}`}
                          track={track}
                          index={idx}
                          isCurrent={currentTrack?.id === track.id}
                          isPlaying={isPlaying}
                          isLiked={likedIds.has(track.id)}
                          isOffline={offlineIds.has(track.id)}
                          showAddedBy={activePlaylist.isCollaborative}
                          onPlay={(t) => handlePlayTrack(t, activePlaylist.tracks)}
                          onToggleLike={handleToggleLike}
                          onDownload={(t) => void handleDownloadTrack(t)}
                          onAddToQueue={(t) => {
                            setQueue((prev) => [...prev, t]);
                            notify(`Added "${t.title}" to queue.`);
                          }}
                          onAddToPlaylist={setPickerTrack}
                          onShare={openShareForTrack}
                          onArtistClick={(name) => setProfileArtistTarget(name)}
                          onRemove={
                            !activePlaylist.isEditorial &&
                            (activePlaylist.ownerId === profile.uid || track.addedBy === profile.uid)
                              ? (t) => void handleRemoveTrackFromPlaylist(activePlaylist, t)
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* ================= COMMUNITY / SOCIAL VIEW ================= */}
              {view === 'social' && (
                <SocialView
                  profile={profile}
                  messages={chatMessages}
                  friends={friends}
                  collabPlaylists={collabPlaylists}
                  currentTrack={currentTrack}
                  isPlaying={isPlaying}
                  syncRoom={syncSession.activeRoom}
                  myMember={syncSession.myMember}
                  partnerMember={syncSession.partnerMember}
                  roomError={syncSession.roomError}
                  lastPulse={syncSession.lastPulse}
                  joiningRoom={syncSession.joining}
                  onStartRoom={async (mode: SessionMode, guestDisplayName?: string) => {
                    const display = guestDisplayName || profile.displayName;
                    const initials = getInitials(display);
                    if (guestDisplayName && profile.isGuest && guestDisplayName !== profile.displayName) {
                      handleSaveEditableProfile({
                        displayName: display,
                        age: profile.age,
                        zodiacSign: profile.zodiacSign || '',
                        bio: profile.bio || '',
                      });
                    }
                    const room = await syncSession.createAndJoinRoom({
                      mode,
                      identity: {
                        uid: profile.uid,
                        displayName: display,
                        photoInitials: initials,
                        isGuest: profile.isGuest,
                      },
                      track: currentTrack,
                      isPlaying,
                      positionSec: currentTime,
                    });
                    if (room) {
                      notify(
                        mode === 'sweetheart'
                          ? `Sweetheart Mode active · Share code ${room.code} with your partner`
                          : `Listening room ${room.code} ready — share link with friends!`,
                      );
                    }
                  }}
                  onJoinRoomCode={async (code: string, guestDisplayName?: string) => {
                    const display = guestDisplayName || profile.displayName;
                    const initials = getInitials(display);
                    const ok = await syncSession.joinRoom({
                      code,
                      identity: {
                        uid: profile.uid,
                        displayName: display,
                        photoInitials: initials,
                        isGuest: profile.isGuest,
                      },
                      track: currentTrack,
                      isPlaying,
                      positionSec: currentTime,
                    });
                    if (ok) notify(`Connecting to room ${code}...`);
                  }}
                  onLeaveRoom={() => {
                    syncSession.leaveRoom();
                    notify('Left synchronized listening room.');
                  }}
                  onSwitchRoomMode={(mode: SessionMode) => syncSession.switchMode(mode)}
                  onResyncRoom={() => {
                    syncSession.syncPlayback(currentTrack, isPlaying, currentTime);
                    notify('Broadcasted current track and timestamp to room.');
                  }}
                  onSendRoomChat={(text: string) => syncSession.sendRoomChat(text)}
                  onSendHeartPulse={() => {
                    syncSession.sendHeartPulse();
                    notify('Sent Sweetheart pulse ♥');
                  }}
                  onShareSweetheartStory={() => {
                    const room = syncSession.activeRoom;
                    const activeSong = room?.playback.track || currentTrack;
                    const partner = syncSession.partnerMember?.displayName || 'my Sweetheart';
                    const caption = formatSweetheartStatusText({
                      songTitle: activeSong?.title,
                      songArtist: activeSong?.artist,
                      partnerName: partner,
                    });
                    setShareTarget({
                      kind: 'sweetheart',
                      title: activeSong?.title || 'Sweetheart Soundtrack',
                      subtitle: `With ${partner}${activeSong ? ` · ${activeSong.artist}` : ''}`,
                      meta: `Sweetheart Mode · Room ${room?.code || ''}`,
                      artwork: activeSong?.artwork,
                      partnerName: partner,
                      statusCaption: caption,
                      shareUrl: room
                        ? buildRoomInviteUrl(window.location.origin, room.code)
                        : window.location.href,
                    });
                  }}
                  onGoogleSignIn={() => void handleGoogleSignIn()}
                  onSendMessage={handleSendChat}
                  onPlaySharedTrack={handlePlaySharedTrack}
                  onOpenPlaylist={(id) => {
                    setSelectedPlaylistId(id);
                    setView('playlist');
                  }}
                  onOpenCreatePlaylist={() => setCreatePlaylistOpen(true)}
                  onNotify={notify}
                />
              )}
            </div>
          </main>
        </div>

        {/* RIGHT CONTEXTUAL GLASS PANEL (Queue / Live Chat / Friends) */}
        <RightPanel
          activeTab={rightTab}
          onChangeTab={setRightTab}
          onClose={() => setRightTab(null)}
          profile={profile}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          queue={queue}
          currentIndex={currentIndex}
          isPlaying={isPlaying}
          onPlayQueueIndex={(idx) => playIndex(idx, true)}
          onMoveQueueItem={(from, to) => {
            const next = reorderList(queue, from, to);
            setQueue(next);
            scheduleQueueSync(next, currentIndex);
          }}
          onRemoveQueueItem={(idx) => {
            const next = queue.filter((_, i) => i !== idx);
            setQueue(next);
            scheduleQueueSync(next, currentIndex);
          }}
          onClearUpNext={() => {
            const next = queue.slice(0, currentIndex + 1);
            setQueue(next);
            scheduleQueueSync(next, currentIndex);
          }}
          messages={chatMessages}
          currentTrack={currentTrack}
          onSendMessage={handleSendChat}
          onPlaySharedTrack={handlePlaySharedTrack}
          friends={friends}
        />
      </div>

      {/* DOCKED BOTTOM PLAYER BAR (Desktop) + MOBILE COMPACT DOCK */}
      <PlayerBar
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeat={repeat}
        isLiked={currentTrack ? likedIds.has(currentTrack.id) : false}
        sleepRemainingSec={sleepRemainingSec}
        rightTab={rightTab}
        activeView={view}
        sweetheartStatus={sweetheartStatusText}
        onNavigate={(nextView) => {
          setView(nextView);
          if (window.innerWidth < 1280) setRightTab(null);
        }}
        onTogglePlay={handleTogglePlay}
        onNext={handleNext}
        onPrev={handlePrev}
        onSeek={handleUserSeek}
        onVolumeChange={(v) => {
          setVolume(v);
          if (v > 0 && muted) setMuted(false);
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onToggleLike={() => currentTrack && handleToggleLike(currentTrack)}
        onOpenNowPlaying={(tab = 'lyrics') => {
          setNowPlayingTab(tab);
          setNowPlayingOpen(true);
        }}
        onToggleRightTab={(tab) => setRightTab((prev) => (prev === tab ? null : tab))}
        onOpenStudio={() => setStudioOpen(true)}
        onArtistClick={(name) => setProfileArtistTarget(name)}
      />

      {/* OPTIONAL FLOATING MINI-WIDGET */}
      {profile.audioPrefs.showMiniWidget && !nowPlayingOpen && (
        <MiniWidget
          track={currentTrack}
          isPlaying={isPlaying}
          onTogglePlay={handleTogglePlay}
          onNext={handleNext}
          onPrev={handlePrev}
          onExpand={() => setNowPlayingOpen(true)}
          onClose={() => updatePrefs({ showMiniWidget: false })}
        />
      )}

      {/* FULLSCREEN NOW PLAYING / LYRICS / KARAOKE / VISUALIZER */}
      <NowPlayingOverlay
        isOpen={nowPlayingOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        isLiked={currentTrack ? likedIds.has(currentTrack.id) : false}
        isOffline={currentTrack ? offlineIds.has(currentTrack.id) : false}
        lyrics={lyrics}
        lyricsLoading={lyricsLoading}
        lyricsError={lyricsError}
        lyricsIsSynced={lyricsIsSynced}
        lyricDelaySec={currentTrack ? lyricOffsets[currentTrack.id] ?? 0 : 0}
        translations={translations}
        translating={translating}
        translationError={translationError}
        prefs={profile.audioPrefs}
        engine={engineRef.current}
        backend={backend}
        statusMessage={statusMessage}
        initialTab={nowPlayingTab}
        sweetheartStatus={sweetheartStatusText}
        onClose={() => {
          setNowPlayingOpen(false);
        }}
        onTogglePlay={handleTogglePlay}
        onNext={handleNext}
        onPrev={handlePrev}
        onSeek={handleUserSeek}
        onToggleLike={() => currentTrack && handleToggleLike(currentTrack)}
        onDownload={() => currentTrack && void handleDownloadTrack(currentTrack)}
        onShare={() => currentTrack && openShareForTrack(currentTrack)}
        onOpenStudio={() => setStudioOpen(true)}
        onChangeTranslationLang={(lang) => updatePrefs({ translationLang: lang })}
        onToggleVocalReduce={() =>
          updatePrefs({ karaokeVocalReduce: !profile.audioPrefs.karaokeVocalReduce })
        }
        onChangeLyricDelay={(deltaOrReset) => {
          if (!currentTrack) return;
          const id = currentTrack.id;
          setLyricOffsets((prev) => {
            const nextVal = deltaOrReset === 'reset' ? 0 : clampLyricDelay((prev[id] ?? 0) + deltaOrReset);
            if (Math.abs(nextVal) < 0.05) {
              const copy = { ...prev };
              delete copy[id];
              return copy;
            }
            return { ...prev, [id]: nextVal };
          });
        }}
      />

      {/* AUDIO STUDIO / EQ / SLEEP TIMER / LOSSLESS MODAL */}
      <AudioStudioModal
        isOpen={studioOpen}
        onClose={() => setStudioOpen(false)}
        prefs={profile.audioPrefs}
        onUpdatePrefs={updatePrefs}
        sleepRemainingSec={sleepRemainingSec}
        onSetSleepTimer={(min) => {
          setSleepRemainingSec(min === null ? null : min * 60);
          notify(min === null ? 'Sleep timer cancelled.' : `Sleep timer set for ${min} minutes.`);
        }}
        offlineMode={offlineMode}
        onToggleOfflineMode={() => setOfflineMode((v) => !v)}
        backend={backend}
        onEditTaste={() => setForceOnboarding(true)}
      />

      {/* AI PLAYLIST REFRESH MODAL */}
      <AiRefreshModal
        isOpen={Boolean(aiModalTarget)}
        targetName={aiModalTarget?.name || 'Daily Mix'}
        loading={aiLoading}
        error={aiError}
        onClose={() => {
          setAiModalTarget(null);
          setAiError(null);
        }}
        onGenerate={(mood, count) => void handleGenerateAiRefresh(mood, count)}
      />

      {/* CREATE & ADD TO PLAYLIST MODALS */}
      <CreatePlaylistModal
        isOpen={createPlaylistOpen}
        isGuest={profile.isGuest}
        onClose={() => setCreatePlaylistOpen(false)}
        onCreate={handleCreatePlaylist}
      />

      <AddToPlaylistModal
        track={pickerTrack}
        playlists={allPlaylists}
        onClose={() => setPickerTrack(null)}
        onAddToQueue={(t) => {
          setQueue((prev) => [...prev, t]);
          notify(`Added "${t.title}" to queue.`);
        }}
        onAddToPlaylist={(plId, t) => void handleAddTrackToPlaylist(plId, t)}
        onOpenCreate={() => setCreatePlaylistOpen(true)}
      />

      {/* SOCIAL STORY SHARE MODAL */}
      <ShareStoryModal target={shareTarget} onClose={() => setShareTarget(null)} />

      {/* EDITABLE USER PROFILE & FAVORITES SHOWCASE MODAL */}
      <UserProfileModal
        isOpen={profileModalOpen}
        profile={profile}
        likedTracks={likedTracks}
        playlists={allPlaylists}
        artistCache={artistCache}
        authBusy={authBusy}
        onClose={() => setProfileModalOpen(false)}
        onSaveProfile={handleSaveEditableProfile}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onSignOut={() => void handleSignOut()}
        onPlayTrack={(t, list) => handlePlayTrack(t, list)}
        onOpenPlaylist={(id) => {
          setSelectedPlaylistId(id);
          setView('playlist');
        }}
        onOpenArtistProfile={(name) => setProfileArtistTarget(name)}
        onOpenAddArtist={() => {
          setProfileModalOpen(false);
          setAddArtistOpen(true);
        }}
        onOpenEditTaste={() => {
          setProfileModalOpen(false);
          setForceOnboarding(true);
        }}
      />

      {/* REAL ARTIST PROFILE MODAL */}
      <ArtistProfileModal
        artistName={profileArtistTarget}
        artistSeed={profileArtistTarget ? artistCache[profileArtistTarget.toLowerCase()] : undefined}
        isFollowing={
          profileArtistTarget
            ? profile.favoriteArtists.some((a) => a.toLowerCase() === profileArtistTarget.toLowerCase())
            : false
        }
        offlineMode={offlineMode}
        currentTrackId={currentTrack?.id}
        isPlaying={isPlaying}
        onClose={() => setProfileArtistTarget(null)}
        onToggleFollow={handleToggleFavoriteArtist}
        onPlayTrack={(t, list) => handlePlayTrack(t, list)}
        onSearchAllTracks={(name) => {
          setProfileArtistTarget(null);
          void handleSearchSubmit(undefined, name);
        }}
        onCacheArtist={handleCacheArtist}
      />

      {/* ADD NEW ARTIST MODAL (+ BUTTON IN YOUR ARTISTS) */}
      <AddArtistModal
        isOpen={addArtistOpen}
        favoriteArtists={profile.favoriteArtists}
        onClose={() => setAddArtistOpen(false)}
        onToggleFavoriteArtist={handleToggleFavoriteArtist}
        onOpenProfile={(artist) => {
          setAddArtistOpen(false);
          setProfileArtistTarget(artist.name);
        }}
        onCacheArtist={handleCacheArtist}
      />

      {/* DESKTOP / MOBILE PWA & WINDOWS .EXE KIT MODAL */}
      <DesktopAppModal
        isOpen={desktopAppOpen}
        onClose={() => setDesktopAppOpen(false)}
        onNotify={notify}
      />

      {/* SEASONAL SONG-PREPARING LOADER ("Music make me live !") */}
      {preparingTrack && <SeasonalLogoIntro mode="preparing" preparingTrack={preparingTrack} />}

      {/* TRANSIENT TOAST */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[120px] md:bottom-24 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl bg-[var(--bg-surface-solid)] backdrop-blur-xl border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] shadow-xl animate-enter max-w-[90vw] truncate"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
