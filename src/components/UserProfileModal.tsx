import { useEffect, useState, type FormEvent } from 'react';
import { Edit3, Heart, ListMusic, LogIn, LogOut, Play, Plus, Sparkles, User, X } from 'lucide-react';
import type { ArtistSeed, Playlist, Track, UserProfile } from '../types';
import { formatTime, safeUrl } from '../utils/audioMath';
import { buildArtistSeed } from '../utils/artists';
import { ZODIAC_SIGNS, getZodiacInfo, sanitizeUserProfileInput } from '../utils/profileZodiac';
import { ArtistProfileCard } from './ArtistProfileCard';
import { Artwork } from './Artwork';

interface UserProfileModalProps {
  isOpen: boolean;
  profile: UserProfile;
  likedTracks: Track[];
  playlists: Playlist[];
  artistCache: Record<string, ArtistSeed>;
  authBusy: boolean;
  onClose: () => void;
  onSaveProfile: (patch: { displayName: string; age?: number; zodiacSign: string; bio: string }) => void;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onOpenPlaylist: (playlistId: string) => void;
  onOpenArtistProfile: (artistName: string) => void;
  onOpenAddArtist: () => void;
  onOpenEditTaste: () => void;
}

export function UserProfileModal({
  isOpen,
  profile,
  likedTracks,
  playlists,
  artistCache,
  authBusy,
  onClose,
  onSaveProfile,
  onGoogleSignIn,
  onSignOut,
  onPlayTrack,
  onOpenPlaylist,
  onOpenArtistProfile,
  onOpenAddArtist,
  onOpenEditTaste,
}: UserProfileModalProps) {
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [ageInput, setAgeInput] = useState(profile.age ? String(profile.age) : '');
  const [zodiacSign, setZodiacSign] = useState(profile.zodiacSign || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDisplayName(profile.displayName);
      setAgeInput(profile.age ? String(profile.age) : '');
      setZodiacSign(profile.zodiacSign || '');
      setBio(profile.bio || '');
      setFormError(null);
      setEditing(false);
    }
  }, [isOpen, profile.displayName, profile.age, profile.zodiacSign, profile.bio]);

  if (!isOpen) return null;

  const zodiacInfo = getZodiacInfo(profile.zodiacSign);
  const personalPlaylists = playlists.filter((p) => !p.isEditorial);
  const showcaseArtists: ArtistSeed[] = profile.favoriteArtists.map(
    (name) => artistCache[name.toLowerCase()] || buildArtistSeed(name),
  );
  const validPhoto = safeUrl(profile.photoURL);

  function handleSave(e: FormEvent) {
    e.preventDefault();
    const res = sanitizeUserProfileInput({
      displayName,
      ageInput,
      zodiacSign,
      bio,
    });
    if (!res.valid) {
      setFormError(res.error || 'Please check your profile details.');
      return;
    }
    setFormError(null);
    onSaveProfile({
      displayName: res.displayName,
      age: res.age,
      zodiacSign: res.zodiacSign,
      bio: res.bio,
    });
    setEditing(false);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="User profile and music showcase"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[90vh] glass-panel border rounded-2xl flex flex-col overflow-hidden animate-enter shadow-2xl">
        {/* Top Profile Identity Bar */}
        <div className="p-5 sm:p-6 border-b border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            {validPhoto ? (
              <img
                src={validPhoto}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-[var(--border-hairline)] shrink-0"
              />
            ) : (
              <div
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center text-2xl font-display font-semibold text-white shrink-0"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {profile.photoInitials}
              </div>
            )}

            <div className="min-w-0 space-y-1.5">
              <p className="text-xs font-medium text-[var(--accent-text)]">
                {profile.isGuest ? 'Guest Music Profile · Local Save' : 'Verified Google Sync Profile'}
              </p>
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] tracking-tight truncate">
                {profile.displayName}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] tabular-nums">
                {profile.age ? `Age ${profile.age}` : 'Age not set'}
                {' · '}
                {zodiacInfo ? `${zodiacInfo.symbol} ${zodiacInfo.name} (${zodiacInfo.element})` : 'Zodiac not set'}
              </p>
              {profile.bio ? (
                <p className="text-xs sm:text-sm text-[var(--text-primary)]/90 leading-relaxed max-w-xl">
                  {profile.bio}
                </p>
              ) : (
                <p className="text-xs text-[var(--text-muted)] italic">
                  Add a bio to share your music taste, mood, and listening rituals.
                </p>
              )}
              {zodiacInfo && (
                <p className="text-xs text-[var(--accent-text)] inline-flex items-center gap-1 pt-0.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Cosmic Vibe: {zodiacInfo.soundVibe}</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="toggle-edit-profile"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] transition-colors whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span>{editing ? 'Cancel Edit' : 'Edit Profile'}</span>
            </button>
            {profile.isGuest ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={onGoogleSignIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl text-white transition-colors whitespace-nowrap disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{authBusy ? 'Signing in...' : 'Sync Google'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile dialog"
              className="w-9 h-9 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body: Edit Form + Showcase */}
        <div className="flex-1 overflow-y-auto zimba-scroll p-5 sm:p-6 space-y-7">
          {editing && (
            <form
              onSubmit={handleSave}
              data-testid="edit-profile-form"
              className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/80 p-4 sm:p-5 space-y-4 animate-enter"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <User className="w-4 h-4 text-[var(--accent-text)]" />
                  <span>Edit Personal Profile</span>
                </h3>
                <span className="text-xs text-[var(--text-muted)]">Saved to your account</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-5 space-y-1">
                  <label htmlFor="profile-name-input" className="text-xs font-medium text-[var(--text-secondary)]">
                    Name
                  </label>
                  <input
                    id="profile-name-input"
                    type="text"
                    required
                    maxLength={60}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your display name"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <label htmlFor="profile-age-input" className="text-xs font-medium text-[var(--text-secondary)]">
                    Age
                  </label>
                  <input
                    id="profile-age-input"
                    type="number"
                    min={13}
                    max={120}
                    value={ageInput}
                    onChange={(e) => setAgeInput(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] tabular-nums focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label htmlFor="profile-zodiac-select" className="text-xs font-medium text-[var(--text-secondary)]">
                    Zodiac Sign
                  </label>
                  <select
                    id="profile-zodiac-select"
                    value={zodiacSign}
                    onChange={(e) => setZodiacSign(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="">Select sign...</option>
                    {ZODIAC_SIGNS.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.symbol} {z.name} ({z.dates})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="profile-bio-input" className="text-xs font-medium text-[var(--text-secondary)]">
                    Bio
                  </label>
                  <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                    {bio.length}/280
                  </span>
                </div>
                <textarea
                  id="profile-bio-input"
                  rows={3}
                  maxLength={280}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Favorite genres, concert memories, or what you listen to at 2 AM..."
                  className="w-full px-3 py-2 text-sm rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none resize-none"
                />
              </div>

              {formError && <p className="text-xs text-rose-400">{formError}</p>}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-profile-submit"
                  className="px-4 py-2 text-xs font-semibold rounded-xl text-white transition-colors"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  Save Profile
                </button>
              </div>
            </form>
          )}

          {/* Showcase 1: Favorite Genres & Artists (Real Portrait Cards) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Favorite Artists &amp; Sound
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {profile.favoriteGenres.length > 0
                    ? `Genres: ${profile.favoriteGenres.join(' · ')}`
                    : 'Follow artists to showcase your signature sound here.'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenEditTaste}
                  className="text-xs font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap"
                >
                  Tune Genres
                </button>
                <button
                  type="button"
                  onClick={onOpenAddArtist}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Artist</span>
                </button>
              </div>
            </div>

            {showcaseArtists.length === 0 ? (
              <div className="p-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/40 text-center space-y-2">
                <p className="text-xs text-[var(--text-secondary)]">No favorite artists pinned yet.</p>
                <button
                  type="button"
                  onClick={onOpenAddArtist}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl text-white"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Your First Artist</span>
                </button>
              </div>
            ) : (
              <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 pb-1">
                {showcaseArtists.map((artist) => (
                  <ArtistProfileCard
                    key={`prof-${artist.name.toLowerCase()}`}
                    artist={artist}
                    compact
                    onOpenProfile={(name) => {
                      onClose();
                      onOpenArtistProfile(name);
                    }}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Showcase 2: Favorite Music (Liked Songs) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Heart className="w-4 h-4 text-[var(--accent-text)] fill-current" />
                <span>Favorite Music ({likedTracks.length})</span>
              </h3>
              {likedTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onPlayTrack(likedTracks[0], likedTracks);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Play Favorites</span>
                </button>
              )}
            </div>

            {likedTracks.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-5 text-center border border-[var(--border-hairline)] rounded-2xl">
                Tap the heart on any song to build your Favorite Music showcase.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {likedTracks.slice(0, 8).map((track) => (
                  <button
                    key={`fav-${track.id}`}
                    type="button"
                    onClick={() => {
                      onPlayTrack(track, likedTracks);
                      onClose();
                    }}
                    className="flex items-center gap-3 p-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/60 hover:bg-[var(--bg-surface-hover)] text-left transition-colors group"
                  >
                    <Artwork
                      src={track.artwork}
                      palette={track.artworkPalette}
                      motif={track.artworkMotif}
                      title={track.title}
                      alt={track.title}
                      className="w-11 h-11 shrink-0"
                      rounded="rounded-lg"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-text)] truncate">
                        {track.title}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] truncate">
                        {track.artist} · {formatTime(track.duration)}
                      </p>
                    </div>
                    <Play className="w-3.5 h-3.5 text-[var(--accent-text)] opacity-70 group-hover:opacity-100 shrink-0 fill-current" />
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Showcase 3: User Playlists */}
          <section className="space-y-3">
            <h3 className="font-display text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <ListMusic className="w-4 h-4 text-[var(--accent-text)]" />
              <span>Your Playlists ({personalPlaylists.length})</span>
            </h3>

            {personalPlaylists.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-5 text-center border border-[var(--border-hairline)] rounded-2xl">
                Create a personal or collaborative playlist to showcase it on your profile.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {personalPlaylists.map((pl) => (
                  <button
                    key={`prof-pl-${pl.id}`}
                    type="button"
                    onClick={() => {
                      onOpenPlaylist(pl.id);
                      onClose();
                    }}
                    className="group text-left p-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/60 hover:bg-[var(--bg-surface-hover)] transition-colors"
                  >
                    <Artwork
                      src={pl.coverImage || pl.tracks[0]?.artwork}
                      palette={pl.coverPalette}
                      motif={pl.coverMotif || 'prism'}
                      title={pl.name}
                      alt={pl.name}
                      className="w-full aspect-square mb-2"
                      rounded="rounded-lg"
                    />
                    <p className="text-xs sm:text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-text)] truncate">
                      {pl.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] tabular-nums truncate">
                      {pl.tracks.length} tracks{pl.isCollaborative ? ' · Collab' : ''}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
