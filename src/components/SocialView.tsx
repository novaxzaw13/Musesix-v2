import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Heart,
  Link2,
  LogOut,
  MessageSquare,
  Music2,
  Play,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  ChatMessage,
  Playlist,
  PresenceListener,
  SessionMode,
  SyncHeartPulse,
  SyncParticipant,
  SyncRoom,
  Track,
  UserProfile,
} from '../types';
import { formatRelativeTime } from '../utils/audioMath';
import {
  buildRoomInviteUrl,
  canSwitchRoomMode,
  formatSweetheartStatusText,
  normalizeRoomCode,
} from '../utils/sessionRooms';
import { EqBarsIcon } from './AnimatedIcons';
import { Artwork } from './Artwork';
import { SweetheartHalfHeartGraphic } from './CuteDoodleAccents';

interface SocialViewProps {
  profile: UserProfile;
  messages: ChatMessage[];
  friends: PresenceListener[];
  collabPlaylists: Playlist[];
  currentTrack: Track | null;
  isPlaying: boolean;
  syncRoom: SyncRoom | null;
  myMember: SyncParticipant | null;
  partnerMember: SyncParticipant | null;
  roomError: string | null;
  lastPulse: SyncHeartPulse | null;
  joiningRoom: boolean;
  onStartRoom: (mode: SessionMode, guestDisplayName?: string) => Promise<void>;
  onJoinRoomCode: (code: string, guestDisplayName?: string) => Promise<void>;
  onLeaveRoom: () => void;
  onSwitchRoomMode: (mode: SessionMode) => void;
  onResyncRoom: () => void;
  onSendRoomChat: (text: string) => void;
  onSendHeartPulse: () => void;
  onShareSweetheartStory: () => void;
  onGoogleSignIn: () => void;
  onSendMessage: (text: string, shareCurrent: boolean) => Promise<void>;
  onPlaySharedTrack: (info: { id: string; title: string; artist: string; youtubeId?: string }) => void;
  onOpenPlaylist: (playlistId: string) => void;
  onOpenCreatePlaylist: () => void;
  onNotify: (msg: string) => void;
}

export function SocialView({
  profile,
  messages,
  friends,
  collabPlaylists,
  currentTrack,
  isPlaying,
  syncRoom,
  myMember,
  partnerMember,
  roomError,
  lastPulse,
  joiningRoom,
  onStartRoom,
  onJoinRoomCode,
  onLeaveRoom,
  onSwitchRoomMode,
  onResyncRoom,
  onSendRoomChat,
  onSendHeartPulse,
  onShareSweetheartStory,
  onGoogleSignIn,
  onSendMessage,
  onPlaySharedTrack,
  onOpenPlaylist,
  onOpenCreatePlaylist,
  onNotify,
}: SocialViewProps) {
  const [draft, setDraft] = useState('');
  const [attachTrack, setAttachTrack] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [guestAlias, setGuestAlias] = useState(() =>
    profile.displayName === 'Guest Listener' ? '' : profile.displayName,
  );
  const [roomChatDraft, setRoomChatDraft] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedStatus, setCopiedStatus] = useState(false);
  const [pulseHighlight, setPulseHighlight] = useState(false);

  useEffect(() => {
    if (!lastPulse) return;
    setPulseHighlight(true);
    const t = window.setTimeout(() => setPulseHighlight(false), 1200);
    return () => window.clearTimeout(t);
  }, [lastPulse?.timestamp]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    await onSendMessage(draft.trim(), attachTrack);
    setDraft('');
    setAttachTrack(false);
  }

  async function handleJoinSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = normalizeRoomCode(joinCodeInput);
    if (!cleaned) return;
    await onJoinRoomCode(cleaned, guestAlias.trim() || undefined);
  }

  function handleRoomChatSubmit(e: FormEvent) {
    e.preventDefault();
    if (!roomChatDraft.trim()) return;
    onSendRoomChat(roomChatDraft.trim());
    setRoomChatDraft('');
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://musesix.app';
  const inviteUrl = syncRoom ? buildRoomInviteUrl(origin, syncRoom.code) : '';
  const activeSongTitle = syncRoom?.playback.track?.title || currentTrack?.title;
  const activeSongArtist = syncRoom?.playback.track?.artist || currentTrack?.artist;
  const sweetheartStatusText = syncRoom
    ? formatSweetheartStatusText({
        songTitle: activeSongTitle,
        songArtist: activeSongArtist,
        partnerName: partnerMember?.displayName || 'my Sweetheart',
      })
    : '';

  async function handleCopyInvite() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      onNotify(`Invite link copied for room ${syncRoom?.code}. Guests can join without signing in!`);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onNotify(`Share this room code: ${syncRoom?.code}`);
    }
  }

  async function handleCopySweetheartStatus() {
    if (!sweetheartStatusText) return;
    try {
      await navigator.clipboard.writeText(`${sweetheartStatusText} · ${inviteUrl}`);
      setCopiedStatus(true);
      onNotify('Couple listening status copied for social media!');
      window.setTimeout(() => setCopiedStatus(false), 2000);
    } catch {
      onNotify(sweetheartStatusText);
    }
  }

  return (
    <div className="space-y-8 animate-enter">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
            Social Session &amp; Community
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            Stream the same song anytime, anywhere in Duo, Team, or Exclusive Sweetheart Mode — guests join instantly via invite link.
          </p>
        </div>
        {profile.isGuest ? (
          <button
            type="button"
            onClick={onGoogleSignIn}
            className="px-4 py-2 text-xs font-medium rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white whitespace-nowrap"
          >
            Sign in with Google
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenCreatePlaylist}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Collab Playlist</span>
          </button>
        )}
      </div>

      {/* ================= DUO / TEAM / SWEETHEART SYNC SESSION ================= */}
      <section
        aria-label="Synchronized Listening Session"
        className={`rounded-2xl border p-5 sm:p-6 space-y-5 transition-colors ${
          syncRoom?.mode === 'sweetheart'
            ? 'border-rose-400/40 bg-gradient-to-br from-rose-500/12 via-[var(--bg-surface)] to-pink-500/10'
            : 'glass-panel border-[var(--border-hairline)]'
        }`}
      >
        {!syncRoom ? (
          <>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--accent-text)]" />
                  <span>Instant Synchronized Listening Rooms</span>
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  No account required — launch a room and send the invite link so partners or friends listen in lockstep.
                </p>
              </div>

              {/* Optional nickname for guests or sessions */}
              <div className="flex items-center gap-2 w-full lg:w-auto">
                <label htmlFor="session-alias-input" className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
                  Your display name
                </label>
                <input
                  id="session-alias-input"
                  data-testid="session-alias-input"
                  type="text"
                  maxLength={32}
                  value={guestAlias}
                  onChange={(e) => setGuestAlias(e.target.value)}
                  placeholder={profile.displayName}
                  className="w-full sm:w-44 px-3 py-1.5 text-xs rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            {roomError && (
              <div
                role="alert"
                data-testid="room-error-banner"
                className="px-4 py-3 rounded-xl border border-rose-500/40 bg-rose-500/12 text-xs text-rose-500 font-medium"
              >
                {roomError}
              </div>
            )}

            {/* 3 Listening Modes: Duo, Team, Exclusive Sweetheart */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/65 p-4 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--accent-text)]">
                    <span className="inline-flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4" />
                      <span>Duo Playing</span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[var(--text-muted)]">Max 2</span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    1-on-1 Partner Sync
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Private two-person stream with instant play/pause, track switching, and scrubber sync.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="launch-duo-room"
                  disabled={joiningRoom}
                  onClick={() => void onStartRoom('duo', guestAlias.trim() || undefined)}
                  className="w-full px-4 py-2.5 text-xs font-semibold rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  Start Duo Session
                </button>
              </div>

              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/65 p-4 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-sky-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-4 h-4" />
                      <span>Team Mode</span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[var(--text-muted)]">Up to 24</span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    Multi-Person Group Room
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Host group listening parties anywhere in the world—every guest stays synchronized together.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="launch-team-room"
                  disabled={joiningRoom}
                  onClick={() => void onStartRoom('team', guestAlias.trim() || undefined)}
                  className="w-full px-4 py-2.5 text-xs font-semibold rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  Start Team Room
                </button>
              </div>

              <div className="rounded-2xl border border-rose-400/35 bg-gradient-to-br from-rose-500/15 via-[var(--bg-surface-solid)]/80 to-pink-500/15 p-4 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-rose-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Heart className="w-4 h-4 fill-current" />
                      <span>Sweetheart Mode</span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-rose-500">2 Only</span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    Exclusive Couple Theme
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Strictly locked to 2 people. Shifts the entire app &amp; player into romantic aesthetics with split half-heart cards.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="launch-sweetheart-room"
                  disabled={joiningRoom}
                  onClick={() => void onStartRoom('sweetheart', guestAlias.trim() || undefined)}
                  className="w-full px-4 py-2.5 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  Enter Sweetheart Mode
                </button>
              </div>
            </div>

            {/* Join existing invite code */}
            <form
              onSubmit={(e) => void handleJoinSubmit(e)}
              className="pt-3 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center gap-3"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
                <Link2 className="w-4 h-4 text-[var(--accent-text)]" />
                <span>Have a room code?</span>
              </div>
              <div className="flex flex-1 gap-2">
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  maxLength={10}
                  placeholder="Enter code (e.g. A7K2MP)"
                  aria-label="Join room code"
                  data-testid="join-room-code-input"
                  className="flex-1 min-w-0 px-3.5 py-2 text-xs sm:text-sm font-mono uppercase tracking-wider rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:normal-case placeholder:tracking-normal placeholder:font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={joiningRoom || joinCodeInput.trim().length < 4}
                  data-testid="join-room-submit"
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white whitespace-nowrap disabled:opacity-40"
                >
                  {joiningRoom ? 'Joining...' : 'Join Room'}
                </button>
              </div>
            </form>
          </>
        ) : (
          /* ================= ACTIVE ROOM HUD ================= */
          <div className="space-y-5" data-testid="active-sync-room">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[var(--accent-text)] flex flex-wrap items-center gap-x-2 gap-y-1">
                  {syncRoom.mode === 'sweetheart' && <Heart className="w-3.5 h-3.5 fill-current shrink-0" />}
                  <span className="whitespace-nowrap">
                    {syncRoom.mode === 'sweetheart'
                      ? 'Exclusive Sweetheart (2 Only)'
                      : syncRoom.mode === 'team'
                        ? 'Team Listening Party'
                        : 'Duo Listening Session'}
                  </span>
                  <span className="font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                    · Code {syncRoom.code}
                  </span>
                  <span className="font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                    · {syncRoom.members.length}/{syncRoom.maxMembers} connected
                  </span>
                </p>
                <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                  {syncRoom.name}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Mode switcher */}
                <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-canvas)]/70 border border-[var(--border-hairline)]">
                  {(['duo', 'team', 'sweetheart'] as SessionMode[]).map((m) => {
                    const active = syncRoom.mode === m;
                    const switchAllowed = canSwitchRoomMode(syncRoom.members.length, m).ok;
                    return (
                      <button
                        key={m}
                        type="button"
                        disabled={!switchAllowed}
                        onClick={() => onSwitchRoomMode(m)}
                        title={switchAllowed ? `Switch to ${m} mode` : `${m} mode allows max 2 listeners`}
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg capitalize transition-colors whitespace-nowrap disabled:opacity-35 ${
                          active
                            ? 'bg-[var(--accent)] text-white'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  data-testid="copy-room-invite"
                  onClick={() => void handleCopyInvite()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] whitespace-nowrap transition-colors"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-[var(--accent-text)]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Link Copied' : 'Copy Invite Link'}</span>
                </button>

                <button
                  type="button"
                  onClick={onResyncRoom}
                  title="Broadcast your current song & timestamp to everyone in the room"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] whitespace-nowrap transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                  <span>Sync Now</span>
                </button>

                <button
                  type="button"
                  data-testid="leave-sync-room"
                  onClick={onLeaveRoom}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-rose-400/35 text-rose-400 hover:bg-rose-500/10 whitespace-nowrap transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave</span>
                </button>
              </div>
            </div>

            {roomError && (
              <div className="px-4 py-2.5 rounded-xl border border-rose-500/40 bg-rose-500/12 text-xs text-rose-500 font-medium">
                {roomError}
              </div>
            )}

            {/* EXCLUSIVE SWEETHEART SPLIT HALF-HEART DEVICE CARDS & LIVE BADGE */}
            {syncRoom.mode === 'sweetheart' && (
              <div
                data-testid="sweetheart-stage"
                className="rounded-2xl border border-rose-400/35 bg-[var(--bg-surface-solid)]/75 p-4 sm:p-5 space-y-5"
              >
                <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
                  {/* Left Device Card */}
                  <div className="md:col-span-4 rounded-2xl border border-rose-400/30 bg-rose-500/8 p-4 flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-rose-600 text-white flex items-center justify-center text-sm font-semibold shrink-0">
                      {myMember?.photoInitials || profile.photoInitials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-rose-400">Your Device · Left Half</p>
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {myMember?.displayName || profile.displayName}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] truncate">
                        {myMember?.deviceLabel || 'Web Player'} · {myMember?.isGuest ? 'Guest Sync' : 'Synced'}
                      </p>
                    </div>
                  </div>

                  {/* Uniting Split / Merged Half-Hearts */}
                  <div className="md:col-span-3 flex flex-col items-center justify-center gap-2 py-1">
                    <div className="flex items-center justify-center -space-x-1">
                      <SweetheartHalfHeartGraphic
                        side="left"
                        paired={Boolean(partnerMember)}
                        pulseActive={pulseHighlight}
                      />
                      <SweetheartHalfHeartGraphic
                        side="right"
                        paired={Boolean(partnerMember)}
                        pulseActive={pulseHighlight}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={onSendHeartPulse}
                      data-testid="send-heartbeat-btn"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition-transform active:scale-95 whitespace-nowrap"
                    >
                      <Heart className="w-3.5 h-3.5 fill-current" />
                      <span>Send Heartbeat</span>
                    </button>
                  </div>

                  {/* Right Partner Device Card */}
                  <div
                    className={`md:col-span-4 rounded-2xl border p-4 flex items-center gap-3 ${
                      partnerMember
                        ? 'border-rose-400/30 bg-pink-500/8'
                        : 'border-dashed border-rose-400/35 bg-[var(--bg-canvas)]/40'
                    }`}
                  >
                    {partnerMember ? (
                      <>
                        <div className="w-11 h-11 rounded-full bg-pink-600 text-white flex items-center justify-center text-sm font-semibold shrink-0">
                          {partnerMember.photoInitials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold text-pink-400">Partner Device · Right Half</p>
                          <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {partnerMember.displayName}
                          </p>
                          <p className="text-xs text-[var(--text-secondary)] truncate">
                            {partnerMember.deviceLabel} · Connected
                          </p>
                        </div>
                      </>
                    ) : (
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-[11px] font-semibold text-rose-400">Waiting for 1 Partner (1/2)</p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Send the invite link—your partner can join without logging in.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Social Status Badge */}
                <div className="pt-3 border-t border-rose-400/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
                    <p
                      data-testid="sweetheart-status-badge"
                      className="text-xs sm:text-sm font-medium text-[var(--text-primary)] truncate"
                    >
                      {sweetheartStatusText}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopySweetheartStatus()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-rose-400/35 text-[var(--text-primary)] hover:bg-rose-500/15 whitespace-nowrap transition-colors"
                    >
                      {copiedStatus ? <Check className="w-3.5 h-3.5 text-rose-400" /> : <Copy className="w-3.5 h-3.5 text-rose-400" />}
                      <span>{copiedStatus ? 'Status Copied' : 'Copy Status'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onShareSweetheartStory}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-500 text-white whitespace-nowrap transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share to Social</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Room Synced Track + Participants + Mini Room Chat */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-6 space-y-3">
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/65 p-3.5 flex items-center gap-3.5">
                  {syncRoom.playback.track ? (
                    <>
                      <Artwork
                        src={syncRoom.playback.track.artwork}
                        palette={syncRoom.playback.track.artworkPalette}
                        motif={syncRoom.playback.track.artworkMotif}
                        title={syncRoom.playback.track.title}
                        alt={syncRoom.playback.track.title}
                        className="w-12 h-12 shrink-0"
                        rounded="rounded-lg"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-medium text-[var(--accent-text)]">
                          Now Synced · {syncRoom.playback.isPlaying ? 'Playing live' : 'Paused'}
                        </p>
                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {syncRoom.playback.track.title}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {syncRoom.playback.track.artist} · updated by {syncRoom.playback.updatedBy}
                        </p>
                      </div>
                      <EqBarsIcon playing={syncRoom.playback.isPlaying || isPlaying} className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
                    </>
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)] py-2">
                      Press Play on any track anywhere in Muse Six to broadcast it to this room.
                    </p>
                  )}
                </div>

                {/* Connected Listeners */}
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/55 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    Listeners in Room ({syncRoom.members.length}/{syncRoom.maxMembers})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {syncRoom.members.map((m) => (
                      <div
                        key={m.peerId}
                        className="flex items-center gap-2.5 p-2 rounded-lg bg-[var(--bg-canvas)]/55 border border-[var(--border-subtle)]"
                      >
                        <span
                          className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold text-white shrink-0"
                          style={{ backgroundColor: 'var(--accent)' }}
                        >
                          {m.photoInitials}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {m.displayName} {m.peerId === myMember?.peerId ? '(You)' : ''}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] truncate">
                            {m.isHost ? 'Host' : m.isGuest ? 'Guest' : 'Member'} · {m.deviceLabel}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Room Quick Chat (available even if guest) */}
              <div className="lg:col-span-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/55 flex flex-col h-[220px]">
                <div className="px-3.5 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">Session Chat</span>
                  <span className="text-[11px] text-[var(--text-muted)]">Invite link: ?room={syncRoom.code}</span>
                </div>
                <div className="flex-1 overflow-y-auto zimba-scroll p-3 space-y-2">
                  {syncRoom.messages.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] text-center py-6">
                      Say hi to everyone listening in room {syncRoom.code}!
                    </p>
                  ) : (
                    syncRoom.messages.map((rm) => (
                      <div key={rm.id} className="text-xs leading-relaxed">
                        <span className="font-semibold text-[var(--accent-text)]">{rm.displayName}: </span>
                        <span className="text-[var(--text-primary)] break-words">{rm.text}</span>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleRoomChatSubmit} className="p-2 border-t border-[var(--border-subtle)] flex gap-2">
                  <input
                    type="text"
                    value={roomChatDraft}
                    onChange={(e) => setRoomChatDraft(e.target.value)}
                    maxLength={320}
                    placeholder="Message everyone in this session..."
                    className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!roomChatDraft.trim()}
                    aria-label="Send room message"
                    className="px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Live Chat + Friends grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 glass-panel border rounded-2xl flex flex-col h-[420px]">
          <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[var(--accent-text)]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Live Listeners Chat</h2>
            </div>
            <span className="text-xs text-[var(--text-secondary)]">
              {profile.isGuest ? 'Local preview' : 'Global room'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto zimba-scroll p-5 space-y-4">
            {messages.map((msg) => (
              <div key={msg.id} className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] flex items-center justify-center text-xs font-semibold text-[var(--text-primary)] shrink-0">
                  {msg.photoInitials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">{msg.displayName}</span>
                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums">{formatRelativeTime(msg.createdAt)}</span>
                  </div>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed mt-0.5 break-words">{msg.text}</p>
                  {msg.sharedTrack && (
                    <button
                      type="button"
                      onClick={() => onPlaySharedTrack(msg.sharedTrack!)}
                      className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--bg-surface-solid)] hover:bg-[var(--accent-soft)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 text-[var(--accent-text)] fill-current" />
                      <span>
                        {msg.sharedTrack.title} · {msg.sharedTrack.artist}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="p-3.5 border-t border-[var(--border-hairline)] space-y-2">
            {currentTrack && (
              <button
                type="button"
                onClick={() => setAttachTrack((v) => !v)}
                className={`inline-flex items-center gap-1.5 text-xs ${attachTrack ? 'text-[var(--accent-text)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
              >
                <Music2 className="w-3.5 h-3.5" />
                <span>{attachTrack ? `Attached: ${currentTrack.title}` : 'Share current song'}</span>
              </button>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={400}
                placeholder={profile.isGuest ? 'Write a preview note...' : 'Say something to all listeners...'}
                aria-label="Community chat message"
                className="flex-1 min-w-0 px-3.5 py-2 text-sm rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="Send message"
                className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-40"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </section>

        <section className="lg:col-span-5 glass-panel border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--accent-text)]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Friends Listening Now</h2>
            </div>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">{friends.length}</span>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {friends.map((friend) => (
              <div key={friend.uid} className="py-3 flex items-center gap-3 first:pt-0 last:pb-0">
                <div className="w-10 h-10 rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] flex items-center justify-center text-xs font-semibold text-[var(--text-primary)] shrink-0">
                  {friend.photoInitials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[var(--text-primary)] truncate">{friend.displayName}</p>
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
                    className="text-xs text-[var(--text-secondary)] hover:text-[var(--accent-text)] truncate block max-w-full text-left"
                  >
                    {friend.trackTitle} · {friend.trackArtist}
                  </button>
                </div>
                {friend.isPlaying ? (
                  <EqBarsIcon playing className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
                ) : (
                  <span className="text-xs text-[var(--text-muted)] tabular-nums">{formatRelativeTime(friend.updatedAt)}</span>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Collaborative Playlists */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">Shared &amp; Collaborative Playlists</h2>
        {collabPlaylists.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-8 text-center border border-[var(--border-hairline)] rounded-2xl bg-[var(--bg-surface)]">
            No collaborative playlists open yet. Create one after signing in with Google to let friends drop tracks in real time.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {collabPlaylists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => onOpenPlaylist(pl.id)}
                className="group text-left"
              >
                <Artwork
                  src={pl.coverImage || pl.tracks[0]?.artwork}
                  palette={pl.coverPalette}
                  motif="rings"
                  title={pl.name}
                  alt={pl.name}
                  className="w-full aspect-square border border-[var(--border-hairline)] group-hover:scale-[1.02] transition-transform"
                  rounded="rounded-xl"
                />
                <p className="mt-2.5 text-sm font-medium text-[var(--text-primary)] truncate group-hover:text-[var(--accent-text)]">{pl.name}</p>
                <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                  By {pl.ownerName} · {pl.inviteCode || 'Open room'}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
