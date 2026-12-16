import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Music2, Play, Send, Trash2, Users, X } from 'lucide-react';
import type { ChatMessage, PresenceListener, RightPanelTab, Track, UserProfile } from '../types';
import { formatRelativeTime } from '../utils/audioMath';
import { EqBarsIcon } from './AnimatedIcons';
import { Artwork } from './Artwork';
import { HiResBadge } from './HiResBadge';

interface RightPanelProps {
  activeTab: RightPanelTab;
  onChangeTab: (tab: RightPanelTab) => void;
  onClose: () => void;
  profile: UserProfile;
  onGoogleSignIn: () => void;
  // Queue
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  onPlayQueueIndex: (index: number) => void;
  onMoveQueueItem: (from: number, to: number) => void;
  onRemoveQueueItem: (index: number) => void;
  onClearUpNext: () => void;
  // Chat
  messages: ChatMessage[];
  currentTrack: Track | null;
  onSendMessage: (text: string, shareCurrent: boolean) => Promise<void>;
  onPlaySharedTrack: (info: { id: string; title: string; artist: string; youtubeId?: string }) => void;
  // Friends
  friends: PresenceListener[];
}

export function RightPanel({
  activeTab,
  onChangeTab,
  onClose,
  profile,
  onGoogleSignIn,
  queue,
  currentIndex,
  isPlaying,
  onPlayQueueIndex,
  onMoveQueueItem,
  onRemoveQueueItem,
  onClearUpNext,
  messages,
  currentTrack,
  onSendMessage,
  onPlaySharedTrack,
  friends,
}: RightPanelProps) {
  const [draft, setDraft] = useState('');
  const [attachTrack, setAttachTrack] = useState(false);
  const [sending, setSending] = useState(false);

  if (!activeTab) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      await onSendMessage(clean, attachTrack);
      setDraft('');
      setAttachTrack(false);
    } finally {
      setSending(false);
    }
  }

  return (
    <aside
      aria-label="Queue, live chat, and friend activity"
      className="fixed inset-y-0 right-0 z-40 w-full max-w-[360px] xl:static xl:z-auto xl:w-[320px] shrink-0 glass-panel border-l flex flex-col h-full"
    >
      {/* Header tabs */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-hairline)]">
        <div role="tablist" aria-label="Activity panel" className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-subtle)] flex-1">
          {(['queue', 'chat', 'friends'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => onChangeTab(tab)}
              className={`flex-1 py-1.5 text-xs font-medium rounded-lg capitalize transition-colors whitespace-nowrap ${
                activeTab === tab ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] font-semibold' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close side panel"
          className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* QUEUE TAB */}
      {activeTab === 'queue' && (
        <div className="flex-1 overflow-y-auto zimba-scroll p-4 space-y-5">
          {!profile.isGuest && (
            <p className="text-xs text-[var(--text-secondary)]">Queue synced with your Google account across devices.</p>
          )}

          {currentTrack && (
            <div>
              <h3 className="text-xs font-medium text-[var(--text-secondary)] mb-2">Now playing</h3>
              <div className="flex items-center gap-3 p-2 rounded-xl bg-[var(--accent-soft)] border border-[var(--border-subtle)]">
                <Artwork
                  src={currentTrack.artwork}
                  crop={currentTrack.artworkCrop}
                  palette={currentTrack.artworkPalette}
                  motif={currentTrack.artworkMotif}
                  title={currentTrack.title}
                  alt={currentTrack.title}
                  className="w-10 h-10"
                  rounded="rounded-md"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="text-sm font-medium text-[var(--accent-text)] truncate">{currentTrack.title}</p>
                    <HiResBadge format={currentTrack.format} bitrateLabel={currentTrack.bitrateLabel} compact size="xs" />
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] truncate">{currentTrack.artist}</p>
                </div>
                <EqBarsIcon playing={isPlaying} className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-medium text-[var(--text-secondary)]">
                Up next · {Math.max(0, queue.length - currentIndex - 1)}
              </h3>
              {queue.length - currentIndex - 1 > 0 && (
                <button
                  type="button"
                  onClick={onClearUpNext}
                  className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                >
                  Clear
                </button>
              )}
            </div>

            {queue.length <= currentIndex + 1 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                No tracks queued next. Add songs from Home or Search.
              </p>
            ) : (
              <div className="space-y-1">
                {queue.slice(currentIndex + 1).map((item, offset) => {
                  const realIdx = currentIndex + 1 + offset;
                  return (
                    <div
                      key={`${item.id}-${realIdx}`}
                      className="group flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-[var(--bg-surface-hover)]"
                    >
                      <button
                        type="button"
                        onClick={() => onPlayQueueIndex(realIdx)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                      >
                        <Artwork
                          src={item.artwork}
                          crop={item.artworkCrop}
                          palette={item.artworkPalette}
                          motif={item.artworkMotif}
                          title={item.title}
                          alt={item.title}
                          className="w-9 h-9"
                          rounded="rounded-md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="text-xs font-medium text-[var(--text-primary)] truncate">{item.title}</p>
                            <HiResBadge format={item.format} bitrateLabel={item.bitrateLabel} compact size="xs" />
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">{item.artist}</p>
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onMoveQueueItem(realIdx, realIdx - 1)}
                          disabled={realIdx <= currentIndex + 1}
                          aria-label={`Move ${item.title} up in queue`}
                          className="w-7 h-7 flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveQueueItem(realIdx, realIdx + 1)}
                          disabled={realIdx >= queue.length - 1}
                          aria-label={`Move ${item.title} down in queue`}
                          className="w-7 h-7 flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveQueueItem(realIdx)}
                          aria-label={`Remove ${item.title} from queue`}
                          className="w-7 h-7 flex items-center justify-center rounded text-[var(--text-muted)] hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* LIVE CHAT TAB */}
      {activeTab === 'chat' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2">
            <span>{profile.isGuest ? 'Guest preview · local only' : 'Global listeners room'}</span>
            {profile.isGuest && (
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="text-[var(--accent-text)] hover:underline font-medium whitespace-nowrap"
              >
                Sign in to go live
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto zimba-scroll p-4 space-y-4">
            {messages.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-8">
                Say hello or drop the track you are listening to right now.
              </p>
            ) : (
              messages.map((msg) => {
                const isMe = msg.uid === profile.uid;
                return (
                  <div key={msg.id} className="flex items-start gap-2.5">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 ${
                        isMe
                          ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)]'
                          : 'bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)]'
                      }`}
                    >
                      {msg.photoInitials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)] truncate">{msg.displayName}</span>
                        <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                          {formatRelativeTime(msg.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed mt-0.5 break-words">{msg.text}</p>
                      {msg.sharedTrack && (
                        <button
                          type="button"
                          onClick={() => onPlaySharedTrack(msg.sharedTrack!)}
                          className="mt-2 w-full flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-left transition-colors"
                        >
                          <Play className="w-3.5 h-3.5 text-[var(--accent-text)] fill-current shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-[var(--text-primary)] truncate">{msg.sharedTrack.title}</p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">{msg.sharedTrack.artist}</p>
                          </div>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="p-3 border-t border-[var(--border-hairline)] space-y-2">
            {currentTrack && (
              <button
                type="button"
                onClick={() => setAttachTrack((v) => !v)}
                aria-pressed={attachTrack}
                className={`inline-flex items-center gap-1.5 text-[11px] transition-colors max-w-full ${
                  attachTrack ? 'text-[var(--accent-text)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Music2 className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {attachTrack ? `Sharing: ${currentTrack.title}` : 'Attach currently playing song'}
                </span>
              </button>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={400}
                placeholder={profile.isGuest ? 'Write a preview note...' : 'Message all listeners...'}
                aria-label="Chat message"
                className="flex-1 min-w-0 px-3 py-2 text-xs rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim() || sending}
                aria-label="Send chat message"
                className="w-9 h-9 flex items-center justify-center rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] disabled:opacity-40 shrink-0 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FRIENDS ACTIVITY TAB */}
      {activeTab === 'friends' && (
        <div className="flex-1 overflow-y-auto zimba-scroll p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span>{profile.isGuest ? 'Community preview' : 'Listening now'}</span>
            {profile.isGuest && (
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="text-[var(--accent-text)] hover:underline font-medium"
              >
                Sign in
              </button>
            )}
          </div>

          {friends.length === 0 ? (
            <div className="text-center py-10">
              <Users className="w-7 h-7 text-[var(--text-muted)] mx-auto mb-2" />
              <p className="text-xs text-[var(--text-secondary)]">No friends are broadcasting yet. Play a track to appear here.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {friends.map((friend) => (
                <div key={friend.uid} className="flex items-start gap-3 pb-3 border-b border-[var(--border-subtle)] last:border-b-0">
                  <div className="w-9 h-9 rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] flex items-center justify-center text-xs font-semibold text-[var(--text-primary)] shrink-0">
                    {friend.photoInitials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{friend.displayName}</p>
                      {friend.isPlaying ? (
                        <EqBarsIcon playing className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                      ) : (
                        <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                          {formatRelativeTime(friend.updatedAt)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onPlaySharedTrack({
                          id: friend.trackId,
                          title: friend.trackTitle,
                          artist: friend.trackArtist,
                          youtubeId: friend.youtubeId,
                        })
                      }
                      className="mt-1 text-left group block w-full"
                    >
                      <p className="text-xs text-[var(--text-primary)] group-hover:text-[var(--accent-text)] truncate transition-colors">
                        {friend.trackTitle}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">{friend.trackArtist}</p>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
