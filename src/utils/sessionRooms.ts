import type { SessionMode, SyncRoom, SyncRoomPlayback } from '../types';

export const DUO_MAX_MEMBERS = 2;
export const SWEETHEART_MAX_MEMBERS = 2;
export const TEAM_MAX_MEMBERS = 24;

export function getRoomMaxMembers(mode: SessionMode): number {
  if (mode === 'team') return TEAM_MAX_MEMBERS;
  return DUO_MAX_MEMBERS; // both 'duo' and 'sweetheart' strictly cap at 2 people
}

export function isRoomCodeValid(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  return /^[A-Z0-9]{4,10}$/.test(raw.trim().toUpperCase());
}

export function normalizeRoomCode(raw?: string | null): string {
  return (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10);
}

export function generateRoomCode(rand: () => number = Math.random): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(rand() * chars.length) % chars.length];
  }
  return out;
}

export function canJoinRoom(
  room: Pick<SyncRoom, 'mode' | 'members' | 'maxMembers'>,
  peerId: string,
): { ok: boolean; reason?: string } {
  if (room.members.some((m) => m.peerId === peerId)) {
    return { ok: true };
  }
  const cap = getRoomMaxMembers(room.mode);
  if (room.members.length >= cap) {
    return {
      ok: false,
      reason:
        room.mode === 'sweetheart'
          ? 'Sweetheart Mode is strictly exclusive to 2 people and already has both partners connected.'
          : room.mode === 'duo'
            ? 'This Duo room already has 2 listeners connected.'
            : 'This Team room is currently at capacity.',
    };
  }
  return { ok: true };
}

export function canSwitchRoomMode(
  memberCount: number,
  targetMode: SessionMode,
): { ok: boolean; reason?: string } {
  const cap = getRoomMaxMembers(targetMode);
  if (memberCount > cap) {
    return {
      ok: false,
      reason:
        targetMode === 'sweetheart'
          ? 'Sweetheart Mode is limited to 2 people max. Switch when only 2 listeners are in the room.'
          : 'Duo Mode is limited to 2 listeners max.',
    };
  }
  return { ok: true };
}

export function computeSyncedPositionSec(
  playback: Pick<SyncRoomPlayback, 'positionSec' | 'isPlaying' | 'updatedAt' | 'track'>,
  nowMs: number = Date.now(),
): number {
  const base = Math.max(0, Number(playback.positionSec) || 0);
  if (!playback.isPlaying) return base;
  const elapsedSec = Math.max(0, (nowMs - (playback.updatedAt || nowMs)) / 1000);
  const maxDur = playback.track?.duration && playback.track.duration > 0 ? playback.track.duration : 7200;
  return Math.min(maxDur, base + elapsedSec);
}

export function isSweetheartActive(room: Pick<SyncRoom, 'mode'> | null | undefined): boolean {
  return room?.mode === 'sweetheart';
}

export function formatSweetheartStatusText(params: {
  songTitle?: string | null;
  songArtist?: string | null;
  partnerName?: string | null;
}): string {
  const title = params.songTitle?.trim() || 'our soundtrack';
  const partner = params.partnerName?.trim() || 'my Sweetheart';
  const base = `Listening to ${title} with ${partner}`;
  return params.songArtist?.trim() ? `${base} — ${params.songArtist.trim()}` : base;
}

export function buildRoomInviteUrl(origin: string, code: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?room=${encodeURIComponent(normalizeRoomCode(code))}`;
}
