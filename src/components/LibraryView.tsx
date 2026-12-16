import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CloudUpload,
  Download,
  FolderOpen,
  HardDrive,
  Link2,
  Plus,
  Trash2,
  Upload,
  Users,
  WifiOff,
} from 'lucide-react';
import type { HistoryEntry, LibraryTab, OfflineRecord, Playlist, Track } from '../types';
import { formatBytes, formatRelativeTime, isValidCloudAudioUrl } from '../utils/audioMath';
import { Artwork } from './Artwork';
import { TrackRow } from './TrackRow';

interface LibraryViewProps {
  activeTab: LibraryTab;
  onChangeTab: (tab: LibraryTab) => void;
  playlists: Playlist[];
  likedTracks: Track[];
  offlineRecords: OfflineRecord[];
  localTracks: Track[];
  history: HistoryEntry[];
  offlineMode: boolean;
  onToggleOfflineMode: () => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  offlineIds: Set<string>;
  onOpenPlaylist: (playlistId: string) => void;
  onOpenCreatePlaylist: () => void;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onDownloadTrack: (track: Track) => void;
  onClearOffline: () => void;
  onImportLocalFiles: (files: FileList) => Promise<void>;
  onAddCloudUrl: (url: string, title: string, artist: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onShareTrack: (track: Track) => void;
  onPlayHistoryEntry: (entry: HistoryEntry) => void;
  onArtistClick?: (artistName: string) => void;
}

const TABS: Array<{ id: LibraryTab; label: string }> = [
  { id: 'playlists', label: 'Playlists' },
  { id: 'liked', label: 'Liked' },
  { id: 'offline', label: 'Offline' },
  { id: 'local', label: 'Local & Cloud' },
  { id: 'history', label: 'History' },
];

export function LibraryView({
  activeTab,
  onChangeTab,
  playlists,
  likedTracks,
  offlineRecords,
  localTracks,
  history,
  offlineMode,
  onToggleOfflineMode,
  currentTrack,
  isPlaying,
  likedIds,
  offlineIds,
  onOpenPlaylist,
  onOpenCreatePlaylist,
  onPlayTrack,
  onToggleLike,
  onDownloadTrack,
  onClearOffline,
  onImportLocalFiles,
  onAddCloudUrl,
  onExportBackup,
  onImportBackup,
  onAddToQueue,
  onAddToPlaylist,
  onShareTrack,
  onPlayHistoryEntry,
  onArtistClick,
}: LibraryViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [cloudUrl, setCloudUrl] = useState('');
  const [cloudTitle, setCloudTitle] = useState('');
  const [cloudArtist, setCloudArtist] = useState('');
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const totalOfflineBytes = offlineRecords.reduce((sum, r) => sum + (r.sizeBytes || 0), 0);

  async function handleFilesChange(e: ChangeEvent<HTMLInputElement>) {
    if (!e.target.files || e.target.files.length === 0) return;
    setImporting(true);
    try {
      await onImportLocalFiles(e.target.files);
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  }

  function handleCloudSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isValidCloudAudioUrl(cloudUrl)) {
      setCloudError('Enter a valid public https:// audio link (FLAC, ALAC, WAV, M4A, or MP3).');
      return;
    }
    setCloudError(null);
    onAddCloudUrl(
      cloudUrl.trim(),
      cloudTitle.trim() || 'Cloud Track',
      cloudArtist.trim() || 'Cloud Storage',
    );
    setCloudUrl('');
    setCloudTitle('');
    setCloudArtist('');
  }

  async function handleBackupFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await onImportBackup(file);
    e.target.value = '';
  }

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
            Your Library
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 tabular-nums">
            {playlists.length} playlists · {likedTracks.length} liked · {offlineRecords.length} offline · {localTracks.length} local lossless
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCreatePlaylist}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Playlist</span>
        </button>
      </div>

      {/* Segmented tabs */}
      <div role="tablist" aria-label="Library sections" className="flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-x-auto no-scrollbar w-fit max-w-full">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => onChangeTab(t.id)}
            className={`px-4 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
              activeTab === t.id ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] font-semibold' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* PLAYLISTS */}
      {activeTab === 'playlists' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => onOpenPlaylist(pl.id)}
              className="group text-left focus-visible:outline-none"
            >
              <Artwork
                src={pl.coverImage || pl.tracks[0]?.artwork}
                crop={pl.coverCrop}
                palette={pl.coverPalette}
                motif={pl.coverMotif}
                title={pl.name}
                alt={`${pl.name} cover`}
                className="w-full aspect-square border border-[var(--border-hairline)] transition-transform duration-200 group-hover:scale-[1.02]"
                rounded="rounded-xl"
              />
              <p className="mt-2.5 text-sm font-medium text-[var(--text-primary)] truncate group-hover:text-[var(--accent-text)] transition-colors">
                {pl.name}
              </p>
              <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5 flex items-center gap-1">
                {pl.isCollaborative && <Users className="w-3 h-3 text-[var(--accent-text)] shrink-0" />}
                <span>
                  {pl.isCollaborative ? 'Collaborative' : pl.ownerName} · {pl.tracks.length} tracks
                </span>
              </p>
            </button>
          ))}
        </div>
      )}

      {/* LIKED */}
      {activeTab === 'liked' && (
        likedTracks.length === 0 ? (
          <div className="py-14 text-center border border-[var(--border-hairline)] rounded-2xl bg-[var(--bg-surface)]">
            <p className="text-sm font-medium text-[var(--text-primary)]">No liked songs yet</p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">Tap the heart on any track to keep it synced here.</p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {likedTracks.map((track, i) => (
              <TrackRow
                key={track.id}
                track={track}
                index={i}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={true}
                isOffline={offlineIds.has(track.id)}
                onPlay={(t) => onPlayTrack(t, likedTracks)}
                onToggleLike={onToggleLike}
                onDownload={onDownloadTrack}
                onAddToQueue={onAddToQueue}
                onAddToPlaylist={onAddToPlaylist}
                onShare={onShareTrack}
                onArtistClick={onArtistClick}
              />
            ))}
          </div>
        )
      )}

      {/* OFFLINE / TRAVEL MODE */}
      {activeTab === 'offline' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[var(--border-hairline)]">
            <div className="flex items-start gap-3">
              <WifiOff className={`w-5 h-5 mt-0.5 shrink-0 ${offlineMode ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'}`} />
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">Offline &amp; Travel Mode</p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 max-w-xl">
                  Local FLAC/ALAC/MP3 uploads and direct cloud files cache full audio in this browser ({formatBytes(totalOfflineBytes)} used). YouTube tracks save metadata and synced lyrics offline; streaming them still requires internet.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleOfflineMode}
                aria-pressed={offlineMode}
                className={`px-4 py-2 text-xs font-semibold rounded-full border transition-colors ${
                  offlineMode
                    ? 'bg-[var(--cta-bg)] border-transparent text-[var(--cta-fg)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                {offlineMode ? 'Travel Mode: On' : 'Enable Travel Mode'}
              </button>
              {offlineRecords.length > 0 && (
                <button
                  type="button"
                  onClick={onClearOffline}
                  aria-label="Clear all offline downloads"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-rose-500 hover:border-rose-400/40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear all</span>
                </button>
              )}
            </div>
          </div>

          {offlineRecords.length === 0 ? (
            <div className="py-12 text-center border border-[var(--border-hairline)] rounded-2xl bg-[var(--bg-surface)]">
              <p className="text-sm font-medium text-[var(--text-primary)]">No offline items saved</p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Download any track or import local FLAC/ALAC files from the Local &amp; Cloud tab.
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {offlineRecords.map((rec, i) => (
                <div key={rec.track.id} className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <TrackRow
                      track={{
                        ...rec.track,
                        album: rec.hasAudioBlob
                          ? `Audio cached · ${formatBytes(rec.sizeBytes)}`
                          : 'Lyrics & metadata cached',
                      }}
                      index={i}
                      isCurrent={currentTrack?.id === rec.track.id}
                      isPlaying={isPlaying}
                      isLiked={likedIds.has(rec.track.id)}
                      isOffline={true}
                      onPlay={(t) =>
                        onPlayTrack(
                          t,
                          offlineRecords.map((r) => r.track),
                        )
                      }
                      onToggleLike={onToggleLike}
                      onDownload={onDownloadTrack}
                      onAddToQueue={onAddToQueue}
                      onAddToPlaylist={onAddToPlaylist}
                      onShare={onShareTrack}
                      onArtistClick={onArtistClick}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* LOCAL LOSSLESS & CLOUD STORAGE */}
      {activeTab === 'local' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Local file scanner */}
            <div className="p-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
              <div className="flex items-start gap-3">
                <HardDrive className="w-5 h-5 text-[var(--accent-text)] mt-0.5 shrink-0" />
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">Local Lossless Library Scanner</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Import FLAC, ALAC, WAV, M4A, MP3, or OGG files. Stored locally in IndexedDB with full 10-band EQ, spatial audio, and karaoke vocal reduction.
                  </p>
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".flac,.alac,.wav,.m4a,.mp3,.ogg,.opus,.aac,audio/*"
                onChange={(e) => void handleFilesChange(e)}
                className="hidden"
                aria-label="Choose local audio files"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={importing}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] disabled:opacity-50"
                >
                  <FolderOpen className="w-4 h-4" />
                  <span>{importing ? 'Scanning files...' : 'Scan Audio Files'}</span>
                </button>
              </div>
            </div>

            {/* Cloud Storage URL & Backup */}
            <div className="p-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
              <div className="flex items-start gap-3">
                <CloudUpload className="w-5 h-5 text-[var(--accent-text)] mt-0.5 shrink-0" />
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">Cloud Storage &amp; Portable Backup</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Stream a direct HTTPS audio file from your cloud storage, or export/import your playlists as JSON.
                  </p>
                </div>
              </div>
              <form onSubmit={handleCloudSubmit} className="space-y-2.5">
                <div className="relative">
                  <Link2 className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={cloudUrl}
                    onChange={(e) => setCloudUrl(e.target.value)}
                    placeholder="https://example.com/track.flac"
                    aria-label="Direct HTTPS cloud audio URL"
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={cloudTitle}
                    onChange={(e) => setCloudTitle(e.target.value)}
                    placeholder="Track title"
                    aria-label="Cloud track title"
                    className="px-3 py-2 text-xs rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={cloudArtist}
                    onChange={(e) => setCloudArtist(e.target.value)}
                    placeholder="Artist name"
                    aria-label="Cloud track artist"
                    className="px-3 py-2 text-xs rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                {cloudError && <p className="text-xs text-rose-500">{cloudError}</p>}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] transition-colors"
                  >
                    Add cloud track
                  </button>
                  <button
                    type="button"
                    onClick={onExportBackup}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => void handleBackupFile(e)}
                    className="hidden"
                    aria-label="Import playlist JSON backup"
                  />
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import JSON</span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">Imported Tracks ({localTracks.length})</h3>
            {localTracks.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-8 text-center border border-[var(--border-hairline)] rounded-2xl bg-[var(--bg-surface)]">
                No local or cloud audio files imported yet.
              </p>
            ) : (
              <div className="space-y-0.5">
                {localTracks.map((track, i) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    index={i}
                    isCurrent={currentTrack?.id === track.id}
                    isPlaying={isPlaying}
                    isLiked={likedIds.has(track.id)}
                    isOffline={offlineIds.has(track.id)}
                    onPlay={(t) => onPlayTrack(t, localTracks)}
                    onToggleLike={onToggleLike}
                    onDownload={onDownloadTrack}
                    onAddToQueue={onAddToQueue}
                    onAddToPlaylist={onAddToPlaylist}
                    onShare={onShareTrack}
                    onArtistClick={onArtistClick}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* HISTORY */}
      {activeTab === 'history' && (
        history.length === 0 ? (
          <div className="py-12 text-center border border-[var(--border-hairline)] rounded-2xl bg-[var(--bg-surface)]">
            <p className="text-sm font-medium text-[var(--text-primary)]">No listening history yet</p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">Tracks you play appear here and refine your daily recommendations.</p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {history.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => onPlayHistoryEntry(entry)}
                className="w-full flex items-center justify-between gap-3 py-2.5 px-2 hover:bg-[var(--bg-surface-hover)] rounded-lg text-left transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Artwork src={entry.artwork} title={entry.title} alt={entry.title} className="w-9 h-9" rounded="rounded-md" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">{entry.title}</p>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {entry.artist} · {entry.genre}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                  {formatRelativeTime(entry.playedAt)}
                </span>
              </button>
            ))}
          </div>
        )
      )}
    </div>
  );
}
