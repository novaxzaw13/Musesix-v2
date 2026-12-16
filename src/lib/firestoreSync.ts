import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { DEFAULT_AUDIO_PREFS } from '../data/catalog';
import type {
  AudioPreferences,
  ChatMessage,
  HistoryEntry,
  Playlist,
  PresenceListener,
  Track,
  UserProfile,
} from '../types';
import { getInitials, sanitizeDocId } from '../utils/audioMath';
import { OperationType, db, handleFirestoreError } from './firebase';
import { LIMITS, clampStr } from './validation';

function tsToMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number') return val;
  if (typeof (val as Timestamp).toMillis === 'function') return (val as Timestamp).toMillis();
  return Date.now();
}

function serializeCompactTrack(track: Track) {
  return {
    trackId: clampStr(track.id, LIMITS.trackIdMax, `t-${Date.now()}`),
    title: clampStr(track.title, LIMITS.trackTitleMax, 'Untitled'),
    artist: clampStr(track.artist, LIMITS.trackArtistMax, 'Unknown Artist'),
    album: clampStr(track.album, LIMITS.trackAlbumMax, 'Single'),
    genre: clampStr(track.genre, LIMITS.trackGenreMax, 'Music'),
    artwork: clampStr(track.artwork, LIMITS.urlMax, ''),
    youtubeId: clampStr(track.youtubeId, LIMITS.youtubeIdMax, ''),
    previewUrl: clampStr(track.previewUrl, LIMITS.urlMax, ''),
    duration: Math.max(1, Math.min(7200, Math.round(track.duration || 180))),
    source: track.source === 'preview' ? 'preview' : track.source === 'cloud' ? 'cloud' : 'youtube',
  };
}

function sanitizeAudioPrefs(prefs: AudioPreferences) {
  const bands = Array.from({ length: LIMITS.eqBandsLength }, (_, i) => {
    const v = prefs.eqBands[i] ?? 0;
    return Math.max(-12, Math.min(12, Math.round(v)));
  });
  return {
    quality: ['hires', 'lossless', 'high', 'normal'].includes(prefs.quality) ? prefs.quality : 'hires',
    crossfadeSec: Math.max(0, Math.min(12, Math.round(prefs.crossfadeSec || 0))),
    spatialAudio: Boolean(prefs.spatialAudio),
    highContrast: Boolean(prefs.highContrast),
    eqPreset: clampStr(prefs.eqPreset, 40, 'zimba'),
    eqBands: bands,
    translationLang: clampStr(prefs.translationLang, 40, 'Off'),
  };
}

export async function loadUserProfileRemote(uid: string, fallbackName: string, photoURL?: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    const ap = (d.audioPrefs as Partial<AudioPreferences>) || {};
    const rawAge = typeof d.age === 'number' && Number.isInteger(d.age) ? d.age : 0;
    const validAge = rawAge >= LIMITS.ageMin && rawAge <= LIMITS.ageMax ? rawAge : undefined;
    return {
      uid,
      displayName: typeof d.displayName === 'string' && d.displayName ? d.displayName : fallbackName,
      photoURL: photoURL || (typeof d.photoURL === 'string' ? d.photoURL : undefined),
      photoInitials: getInitials(typeof d.displayName === 'string' ? d.displayName : fallbackName),
      isGuest: false,
      age: validAge,
      zodiacSign: typeof d.zodiacSign === 'string' ? d.zodiacSign.slice(0, LIMITS.zodiacMax) : '',
      bio: typeof d.bio === 'string' ? d.bio.slice(0, LIMITS.bioMax) : '',
      favoriteArtists: Array.isArray(d.favoriteArtists) ? d.favoriteArtists.filter((x): x is string => typeof x === 'string') : [],
      favoriteGenres: Array.isArray(d.favoriteGenres) ? d.favoriteGenres.filter((x): x is string => typeof x === 'string') : [],
      onboardingDone: Boolean(d.onboardingDone),
      audioPrefs: {
        ...DEFAULT_AUDIO_PREFS,
        ...ap,
        eqBands: Array.isArray(ap.eqBands) && ap.eqBands.length === 10 ? ap.eqBands : DEFAULT_AUDIO_PREFS.eqBands,
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserProfileRemote(profile: UserProfile, isNew: boolean): Promise<void> {
  const path = `users/${profile.uid}`;
  const ref = doc(db, 'users', profile.uid);
  const favArtists = profile.favoriteArtists.slice(0, LIMITS.favoriteArtistsMax).map((s) => clampStr(s, 60));
  const favGenres = profile.favoriteGenres.slice(0, LIMITS.favoriteGenresMax).map((s) => clampStr(s, 40));
  const rawAge = typeof profile.age === 'number' && Number.isFinite(profile.age) ? Math.round(profile.age) : 0;
  const cleanAge = rawAge >= LIMITS.ageMin && rawAge <= LIMITS.ageMax ? rawAge : 0;
  const payload = {
    uid: profile.uid,
    displayName: clampStr(profile.displayName, LIMITS.displayNameMax, 'Listener'),
    photoURL: clampStr(profile.photoURL, LIMITS.urlMax, ''),
    favoriteArtists: favArtists,
    favoriteGenres: favGenres,
    age: cleanAge,
    zodiacSign: clampStr(profile.zodiacSign, LIMITS.zodiacMax, ''),
    bio: clampStr(profile.bio, LIMITS.bioMax, ''),
    onboardingDone: Boolean(profile.onboardingDone),
    audioPrefs: sanitizeAudioPrefs(profile.audioPrefs),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, {
        displayName: payload.displayName,
        photoURL: payload.photoURL,
        favoriteArtists: payload.favoriteArtists,
        favoriteGenres: payload.favoriteGenres,
        age: payload.age,
        zodiacSign: payload.zodiacSign,
        bio: payload.bio,
        onboardingDone: payload.onboardingDone,
        audioPrefs: payload.audioPrefs,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function loadLikedTracksRemote(uid: string): Promise<Track[]> {
  const path = `users/${uid}/liked`;
  try {
    const q = query(collection(db, 'users', uid, 'liked'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.trackId || docSnap.id),
        title: String(d.title || 'Untitled'),
        artist: String(d.artist || 'Unknown'),
        album: String(d.album || 'Single'),
        genre: String(d.genre || 'Music'),
        artwork: d.artwork ? String(d.artwork) : undefined,
        youtubeId: d.youtubeId ? String(d.youtubeId) : undefined,
        previewUrl: d.previewUrl ? String(d.previewUrl) : undefined,
        duration: Number(d.duration || 180),
        source: d.source === 'preview' ? 'preview' : d.source === 'cloud' ? 'cloud' : 'youtube',
        format: d.source === 'preview' ? 'AAC' : 'YT',
        bitrateLabel: d.source === 'preview' ? 'AAC Preview' : 'YouTube Stream',
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function toggleLikedTrackRemote(uid: string, track: Track, liked: boolean): Promise<void> {
  if (track.source === 'local') return;
  const docId = sanitizeDocId(track.id);
  const path = `users/${uid}/liked/${docId}`;
  try {
    const ref = doc(db, 'users', uid, 'liked', docId);
    if (liked) {
      await setDoc(ref, {
        ...serializeCompactTrack(track),
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (err) {
    handleFirestoreError(err, liked ? OperationType.CREATE : OperationType.DELETE, path);
  }
}

export async function loadHistoryRemote(uid: string): Promise<HistoryEntry[]> {
  const path = `users/${uid}/history`;
  try {
    const q = query(collection(db, 'users', uid, 'history'), orderBy('playedAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        trackId: String(d.trackId || ''),
        title: String(d.title || 'Untitled'),
        artist: String(d.artist || 'Unknown'),
        genre: String(d.genre || 'Music'),
        artwork: d.artwork ? String(d.artwork) : undefined,
        youtubeId: d.youtubeId ? String(d.youtubeId) : undefined,
        duration: Number(d.duration || 180),
        playedAt: tsToMs(d.playedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function recordHistoryRemote(uid: string, track: Track): Promise<void> {
  if (track.source === 'local') return;
  const path = `users/${uid}/history`;
  try {
    await addDoc(collection(db, 'users', uid, 'history'), {
      trackId: clampStr(track.id, LIMITS.trackIdMax, 't'),
      title: clampStr(track.title, LIMITS.trackTitleMax, 'Untitled'),
      artist: clampStr(track.artist, LIMITS.trackArtistMax, 'Unknown'),
      genre: clampStr(track.genre, LIMITS.trackGenreMax, 'Music'),
      artwork: clampStr(track.artwork, LIMITS.urlMax, ''),
      youtubeId: clampStr(track.youtubeId, LIMITS.youtubeIdMax, ''),
      duration: Math.max(1, Math.min(7200, Math.round(track.duration || 180))),
      playedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveSyncedQueueRemote(uid: string, queueTracks: Track[], currentIndex: number): Promise<void> {
  const path = `users/${uid}/queue/state`;
  const compact = queueTracks
    .filter((t) => t.source !== 'local')
    .slice(0, LIMITS.queueTracksMax)
    .map(serializeCompactTrack);
  try {
    await setDoc(doc(db, 'users', uid, 'queue', 'state'), {
      tracks: compact,
      currentIndex: Math.max(0, Math.min(compact.length - 1, currentIndex)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadSyncedQueueRemote(uid: string): Promise<{ tracks: Track[]; currentIndex: number } | null> {
  const path = `users/${uid}/queue/state`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'queue', 'state'));
    if (!snap.exists()) return null;
    const d = snap.data();
    const rows = Array.isArray(d.tracks) ? d.tracks : [];
    const tracks: Track[] = rows.map((r: Record<string, unknown>) => ({
      id: String(r.trackId || `q-${Math.random()}`),
      title: String(r.title || 'Untitled'),
      artist: String(r.artist || 'Unknown'),
      album: String(r.album || 'Single'),
      genre: String(r.genre || 'Music'),
      artwork: r.artwork ? String(r.artwork) : undefined,
      youtubeId: r.youtubeId ? String(r.youtubeId) : undefined,
      previewUrl: r.previewUrl ? String(r.previewUrl) : undefined,
      duration: Number(r.duration || 180),
      source: r.source === 'preview' ? 'preview' : r.source === 'cloud' ? 'cloud' : 'youtube',
      format: r.source === 'preview' ? 'AAC' : 'YT',
      bitrateLabel: r.source === 'preview' ? 'AAC Preview' : 'YouTube Stream',
    }));
    return { tracks, currentIndex: Number(d.currentIndex || 0) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function publishPresenceRemote(
  profile: UserProfile,
  track: Track,
  isPlaying: boolean,
): Promise<void> {
  const path = `presence/${profile.uid}`;
  try {
    await setDoc(doc(db, 'presence', profile.uid), {
      uid: profile.uid,
      displayName: clampStr(profile.displayName, LIMITS.displayNameMax, 'Listener'),
      photoInitials: clampStr(profile.photoInitials, LIMITS.initialsMax, 'L'),
      trackId: clampStr(track.id, LIMITS.trackIdMax, 't'),
      trackTitle: clampStr(track.title, LIMITS.trackTitleMax, 'Untitled'),
      trackArtist: clampStr(track.artist, LIMITS.trackArtistMax, 'Unknown'),
      trackArtwork: clampStr(track.artwork, LIMITS.urlMax, ''),
      youtubeId: clampStr(track.youtubeId, LIMITS.youtubeIdMax, ''),
      isPlaying: Boolean(isPlaying),
      isPublic: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeFriendsPresence(
  onData: (listeners: PresenceListener[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const path = 'presence';
  const q = query(
    collection(db, path),
    where('isPublic', '==', true),
    orderBy('updatedAt', 'desc'),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PresenceListener[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          uid: String(d.uid || docSnap.id),
          displayName: String(d.displayName || 'Listener'),
          photoInitials: String(d.photoInitials || 'L'),
          trackId: String(d.trackId || ''),
          trackTitle: String(d.trackTitle || ''),
          trackArtist: String(d.trackArtist || ''),
          trackArtwork: d.trackArtwork ? String(d.trackArtwork) : undefined,
          youtubeId: d.youtubeId ? String(d.youtubeId) : undefined,
          isPlaying: Boolean(d.isPlaying),
          updatedAt: tsToMs(d.updatedAt),
        };
      });
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export function subscribeGlobalChat(
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const path = 'chatMessages';
  const q = query(
    collection(db, path),
    where('isPublic', '==', true),
    orderBy('createdAt', 'desc'),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ChatMessage[] = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            uid: String(d.uid || ''),
            displayName: String(d.displayName || 'Listener'),
            photoInitials: String(d.photoInitials || 'L'),
            text: String(d.text || ''),
            createdAt: tsToMs(d.createdAt),
            sharedTrack: d.sharedTrackTitle
              ? {
                  id: String(d.sharedTrackId || ''),
                  title: String(d.sharedTrackTitle || ''),
                  artist: String(d.sharedTrackArtist || ''),
                  youtubeId: d.sharedYoutubeId ? String(d.sharedYoutubeId) : undefined,
                }
              : undefined,
          };
        })
        .reverse();
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function sendChatMessageRemote(
  profile: UserProfile,
  text: string,
  sharedTrack?: Track | null,
): Promise<void> {
  const path = 'chatMessages';
  const cleanText = clampStr(text, LIMITS.chatTextMax);
  if (cleanText.length < LIMITS.chatTextMin) return;
  try {
    const payload: Record<string, unknown> = {
      uid: profile.uid,
      displayName: clampStr(profile.displayName, LIMITS.displayNameMax, 'Listener'),
      photoInitials: clampStr(profile.photoInitials, LIMITS.initialsMax, 'L'),
      text: cleanText,
      isPublic: true,
      sharedTrackTitle: sharedTrack ? clampStr(sharedTrack.title, LIMITS.trackTitleMax) : '',
      sharedTrackArtist: sharedTrack ? clampStr(sharedTrack.artist, LIMITS.trackArtistMax) : '',
      sharedTrackId: sharedTrack ? clampStr(sharedTrack.id, LIMITS.trackIdMax) : '',
      sharedYoutubeId: sharedTrack ? clampStr(sharedTrack.youtubeId, LIMITS.youtubeIdMax) : '',
      createdAt: serverTimestamp(),
    };
    await addDoc(collection(db, path), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeOwnedPlaylists(
  uid: string,
  onData: (playlists: Playlist[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const path = 'playlists';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          name: String(d.name || 'Untitled Playlist'),
          description: String(d.description || ''),
          ownerId: String(d.ownerId || uid),
          ownerName: String(d.ownerName || 'Listener'),
          isCollaborative: Boolean(d.isCollaborative),
          isPublic: Boolean(d.isPublic),
          inviteCode: d.inviteCode ? String(d.inviteCode) : undefined,
          coverMotif: 'prism' as const,
          coverPalette: ['#09152B', '#1D6FFF', '#93C5FD'] as [string, string, string],
          tracks: [],
          isSynced: true,
          updatedAt: tsToMs(d.updatedAt),
        };
      });
      onData(rows);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export function subscribePublicCollabPlaylists(
  onData: (playlists: Playlist[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const path = 'playlists';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          name: String(d.name || 'Shared Playlist'),
          description: String(d.description || ''),
          ownerId: String(d.ownerId || ''),
          ownerName: String(d.ownerName || 'Listener'),
          isCollaborative: Boolean(d.isCollaborative),
          isPublic: Boolean(d.isPublic),
          inviteCode: d.inviteCode ? String(d.inviteCode) : undefined,
          coverMotif: 'rings' as const,
          coverPalette: ['#0B1B36', '#2563EB', '#BFDBFE'] as [string, string, string],
          tracks: [],
          isSynced: true,
          updatedAt: tsToMs(d.updatedAt),
        };
      });
      onData(rows);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function createPlaylistRemote(playlist: Playlist, uid: string): Promise<string> {
  const path = 'playlists';
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      ownerName: clampStr(playlist.ownerName, LIMITS.displayNameMax, 'Listener'),
      name: clampStr(playlist.name, LIMITS.playlistNameMax, 'New Playlist'),
      description: clampStr(playlist.description, LIMITS.playlistDescMax, ''),
      isCollaborative: Boolean(playlist.isCollaborative),
      isPublic: Boolean(playlist.isPublic || playlist.isCollaborative),
      inviteCode: clampStr(playlist.inviteCode, LIMITS.inviteCodeMax, ''),
      trackCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const track of playlist.tracks.slice(0, 30)) {
      if (track.source !== 'local') {
        await addTrackToPlaylistRemote(ref.id, track, uid, playlist.ownerName);
      }
    }
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function addTrackToPlaylistRemote(
  playlistId: string,
  track: Track,
  uid: string,
  displayName: string,
): Promise<void> {
  if (track.source === 'local') return;
  const path = `playlists/${playlistId}/tracks`;
  try {
    await addDoc(collection(db, 'playlists', playlistId, 'tracks'), {
      ...serializeCompactTrack(track),
      addedBy: uid,
      addedByName: clampStr(displayName, LIMITS.displayNameMax, 'Listener'),
      addedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'playlists', playlistId), {
      trackCount: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // Collaborators without owner write can still add track docs if owner updates count
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeTrackFromPlaylistRemote(playlistId: string, itemDocId: string): Promise<void> {
  const path = `playlists/${playlistId}/tracks/${itemDocId}`;
  try {
    await deleteDoc(doc(db, 'playlists', playlistId, 'tracks', itemDocId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deletePlaylistRemote(playlistId: string): Promise<void> {
  const path = `playlists/${playlistId}`;
  try {
    await deleteDoc(doc(db, 'playlists', playlistId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function togglePlaylistCollabRemote(playlistId: string, isCollaborative: boolean): Promise<void> {
  const path = `playlists/${playlistId}`;
  try {
    await updateDoc(doc(db, 'playlists', playlistId), {
      isCollaborative,
      isPublic: isCollaborative,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribePlaylistTracks(
  playlistId: string,
  onData: (tracks: Track[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const path = `playlists/${playlistId}/tracks`;
  const q = query(collection(db, 'playlists', playlistId, 'tracks'), orderBy('addedAt', 'asc'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const tracks: Track[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.trackId || docSnap.id),
          localFileKey: docSnap.id, // preserve Firestore doc ID for removal
          title: String(d.title || 'Untitled'),
          artist: String(d.artist || 'Unknown'),
          album: String(d.album || 'Single'),
          genre: String(d.genre || 'Music'),
          artwork: d.artwork ? String(d.artwork) : undefined,
          youtubeId: d.youtubeId ? String(d.youtubeId) : undefined,
          previewUrl: d.previewUrl ? String(d.previewUrl) : undefined,
          duration: Number(d.duration || 180),
          source: d.source === 'preview' ? 'preview' : d.source === 'cloud' ? 'cloud' : 'youtube',
          format: d.source === 'preview' ? 'AAC' : 'YT',
          bitrateLabel: d.source === 'preview' ? 'AAC Preview' : 'YouTube Stream',
          addedBy: d.addedBy ? String(d.addedBy) : undefined,
          addedByName: d.addedByName ? String(d.addedByName) : undefined,
        };
      });
      onData(tracks);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}
