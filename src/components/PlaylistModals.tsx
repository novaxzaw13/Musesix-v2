import { useState, type FormEvent } from 'react';
import { ListPlus, Plus, Users, X } from 'lucide-react';
import type { Playlist, Track } from '../types';
import { Artwork } from './Artwork';

interface CreatePlaylistModalProps {
  isOpen: boolean;
  isGuest: boolean;
  onClose: () => void;
  onCreate: (name: string, description: string, isCollaborative: boolean) => Promise<void>;
}

export function CreatePlaylistModal({
  isOpen,
  isGuest,
  onClose,
  onCreate,
}: CreatePlaylistModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isCollaborative, setIsCollaborative] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a playlist name.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate(trimmed, description.trim(), isCollaborative && !isGuest);
      setName('');
      setDescription('');
      setIsCollaborative(false);
      onClose();
    } catch {
      setError('Could not create playlist right now.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create playlist"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="w-full max-w-md glass-panel border rounded-2xl p-6 space-y-4 animate-enter">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">New Playlist</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new playlist modal"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="pl-name" className="text-xs font-medium text-[var(--text-secondary)] block">
            Name
          </label>
          <input
            id="pl-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
            placeholder="e.g. Midnight Drive"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="pl-desc" className="text-xs font-medium text-[var(--text-secondary)] block">
            Description (optional)
          </label>
          <textarea
            id="pl-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={240}
            rows={2}
            placeholder="A few words about the mood..."
            className="w-full px-3.5 py-2 text-sm rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none resize-none"
          />
        </div>

        <label className={`flex items-start gap-3 p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/60 ${isGuest ? 'opacity-60' : 'cursor-pointer'}`}>
          <span className="relative inline-flex items-center shrink-0 mt-0.5">
            <input
              type="checkbox"
              role="switch"
              checked={isCollaborative && !isGuest}
              disabled={isGuest}
              onChange={(e) => setIsCollaborative(e.target.checked)}
              className="sr-only peer"
            />
            <span
              aria-hidden="true"
              className="w-9 h-5 rounded-full bg-zinc-300 dark:bg-white/[0.14] border border-[var(--border-hairline)] peer-checked:bg-[var(--cta-bg)] peer-checked:border-transparent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--text-primary)] transition-colors"
            />
            <span
              aria-hidden="true"
              className="absolute left-[2.5px] top-[2.5px] w-3.5 h-3.5 rounded-full bg-white peer-checked:bg-[var(--cta-fg)] shadow-sm peer-checked:translate-x-4 transition-all duration-150"
            />
          </span>
          <div>
            <span className="text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              Real-time collaborative playlist
            </span>
            <span className="text-[11px] text-[var(--text-secondary)] block mt-0.5">
              {isGuest
                ? 'Sign in with Google to collaborate live with other listeners.'
                : 'Other signed-in listeners can view and add tracks live.'}
            </span>
          </div>
        </label>

        {error && <p className="text-xs text-rose-500">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] disabled:opacity-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{submitting ? 'Creating...' : 'Create'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

interface AddToPlaylistModalProps {
  track: Track | null;
  playlists: Playlist[];
  onClose: () => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, track: Track) => void;
  onOpenCreate: () => void;
}

export function AddToPlaylistModal({
  track,
  playlists,
  onClose,
  onAddToQueue,
  onAddToPlaylist,
  onOpenCreate,
}: AddToPlaylistModalProps) {
  if (!track) return null;

  const editable = playlists.filter((p) => !p.isEditorial);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Add ${track.title} to playlist`}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm glass-panel border rounded-2xl p-5 space-y-4 animate-enter">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">Save or Queue</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close playlist picker"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-hairline)]">
          <Artwork
            src={track.artwork}
            crop={track.artworkCrop}
            palette={track.artworkPalette}
            motif={track.artworkMotif}
            title={track.title}
            alt={track.title}
            className="w-10 h-10"
            rounded="rounded-md"
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--text-primary)] truncate">{track.title}</p>
            <p className="text-xs text-[var(--text-secondary)] truncate">{track.artist}</p>
          </div>
        </div>

        <div className="space-y-1 max-h-60 overflow-y-auto zimba-scroll">
          <button
            type="button"
            onClick={() => {
              onAddToQueue(track);
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left text-sm text-[var(--text-primary)] rounded-xl hover:bg-[var(--bg-surface-hover)] transition-colors"
          >
            <ListPlus className="w-4 h-4 text-[var(--accent-text)]" />
            <span>Add to up next queue</span>
          </button>

          {editable.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] px-3 py-4">
              You have no playlists yet. Create one to start collecting tracks.
            </p>
          ) : (
            editable.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  onAddToPlaylist(pl.id, track);
                  onClose();
                }}
                className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left rounded-xl hover:bg-[var(--bg-surface-hover)] transition-colors"
              >
                <span className="text-sm text-[var(--text-primary)] truncate">{pl.name}</span>
                <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                  {pl.tracks.length}
                </span>
              </button>
            ))
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenCreate();
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-xl border border-[var(--border-hairline)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New playlist</span>
        </button>
      </div>
    </div>
  );
}
