import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SessionMode, SyncHeartPulse, SyncParticipant, SyncRoom, Track } from '../types';
import { getInitials } from '../utils/audioMath';
import { normalizeRoomCode } from '../utils/sessionRooms';

const PEER_STORAGE_KEY = 'musesix_sync_peer_id_v1';

function getOrCreatePeerId(): string {
  if (typeof window === 'undefined') return `peer-${Math.random().toString(36).slice(2, 10)}`;
  try {
    const existing = window.sessionStorage.getItem(PEER_STORAGE_KEY);
    if (existing && existing.length >= 6) return existing;
    const fresh = `peer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    window.sessionStorage.setItem(PEER_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return `peer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }
}

function detectDeviceLabel(): string {
  if (typeof window === 'undefined') return 'Web Player';
  if (window.innerWidth < 768 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
    return 'Mobile Device';
  }
  return 'Desktop Player';
}

export interface SyncProfileIdentity {
  uid: string;
  displayName: string;
  photoInitials: string;
  isGuest: boolean;
}

export interface CreateRoomOptions {
  mode: SessionMode;
  roomName?: string;
  identity: SyncProfileIdentity;
  track?: Track | null;
  isPlaying?: boolean;
  positionSec?: number;
}

export interface JoinRoomOptions {
  code: string;
  identity: SyncProfileIdentity;
  track?: Track | null;
  isPlaying?: boolean;
  positionSec?: number;
}

export function useSyncSession(onRoomState?: (room: SyncRoom) => void) {
  const [myPeerId] = useState<string>(() => getOrCreatePeerId());
  const [activeRoom, setActiveRoom] = useState<SyncRoom | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [lastPulse, setLastPulse] = useState<SyncHeartPulse | null>(null);
  const [connected, setConnected] = useState(false);
  const [joining, setJoining] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingSendRef = useRef<string[]>([]);
  const onRoomStateRef = useRef(onRoomState);
  onRoomStateRef.current = onRoomState;
  const activeRoomCodeRef = useRef<string | null>(null);
  activeRoomCodeRef.current = activeRoom?.code ?? null;

  const ensureSocket = useCallback((): WebSocket | null => {
    if (typeof window === 'undefined') return null;
    const cur = wsRef.current;
    if (cur && (cur.readyState === WebSocket.OPEN || cur.readyState === WebSocket.CONNECTING)) {
      return cur;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/session`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      const queued = pendingSendRef.current.splice(0, pendingSendRef.current.length);
      for (const payload of queued) {
        ws.send(payload);
      }
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'room:state' && msg.room && typeof msg.room === 'object') {
        const room = msg.room as SyncRoom;
        setActiveRoom(room);
        setRoomError(null);
        setJoining(false);
        onRoomStateRef.current?.(room);
      } else if (msg.type === 'room:error') {
        setJoining(false);
        setRoomError(typeof msg.message === 'string' ? msg.message : 'Unable to complete room request.');
      } else if (msg.type === 'room:pulse' && msg.pulse && typeof msg.pulse === 'object') {
        setLastPulse(msg.pulse as SyncHeartPulse);
      }
    };

    ws.onclose = () => {
      setConnected(false);
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
    };

    ws.onerror = () => {
      setJoining(false);
      setConnected(false);
    };

    return ws;
  }, []);

  const sendMessage = useCallback(
    (payload: Record<string, unknown>) => {
      const ws = ensureSocket();
      if (!ws) return;
      const serialized = JSON.stringify(payload);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(serialized);
      } else {
        pendingSendRef.current.push(serialized);
      }
    },
    [ensureSocket],
  );

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // Ignore close errors
        }
        wsRef.current = null;
      }
    };
  }, []);

  const joinRoom = useCallback(
    async ({ code, identity, track, isPlaying, positionSec }: JoinRoomOptions): Promise<boolean> => {
      const normalized = normalizeRoomCode(code);
      if (!normalized || normalized.length < 4) {
        setRoomError('Enter a valid room invite code (4–10 characters).');
        return false;
      }
      setRoomError(null);
      setJoining(true);

      // Quick HTTP preflight so expired/full rooms surface crisp immediate feedback
      try {
        const resp = await fetch(`/api/rooms/${encodeURIComponent(normalized)}`);
        if (!resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          setRoomError(data.error || 'Listening room not found or expired.');
          setJoining(false);
          return false;
        }
      } catch {
        // Proceed to WS attempt
      }

      const displayName = identity.displayName.trim() || 'Guest Listener';
      sendMessage({
        type: 'room:join',
        code: normalized,
        peerId: myPeerId,
        uid: identity.uid,
        displayName,
        photoInitials: identity.photoInitials || getInitials(displayName),
        isGuest: identity.isGuest,
        deviceLabel: detectDeviceLabel(),
        initialTrack: track ?? undefined,
        initialIsPlaying: Boolean(isPlaying),
        initialPositionSec: Number.isFinite(positionSec) ? positionSec : 0,
      });
      return true;
    },
    [myPeerId, sendMessage],
  );

  const createAndJoinRoom = useCallback(
    async ({ mode, roomName, identity, track, isPlaying, positionSec }: CreateRoomOptions): Promise<SyncRoom | null> => {
      setRoomError(null);
      setJoining(true);
      try {
        const resp = await fetch('/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode,
            name: roomName,
            hostName: identity.displayName,
            track: track ?? null,
            isPlaying: Boolean(isPlaying),
            positionSec: Number.isFinite(positionSec) ? positionSec : 0,
          }),
        });
        const data = (await resp.json()) as { room?: SyncRoom; error?: string };
        if (!resp.ok || !data.room) {
          setRoomError(data.error || 'Could not create listening room.');
          setJoining(false);
          return null;
        }
        await joinRoom({
          code: data.room.code,
          identity,
          track,
          isPlaying,
          positionSec,
        });
        return data.room;
      } catch {
        setRoomError('Network error while starting session.');
        setJoining(false);
        return null;
      }
    },
    [joinRoom],
  );

  const leaveRoom = useCallback(() => {
    if (activeRoomCodeRef.current) {
      sendMessage({ type: 'room:leave' });
    }
    setActiveRoom(null);
    setRoomError(null);
    setLastPulse(null);
    setJoining(false);
  }, [sendMessage]);

  const switchMode = useCallback(
    (mode: SessionMode) => {
      if (!activeRoomCodeRef.current) return;
      sendMessage({ type: 'room:switch_mode', mode });
    },
    [sendMessage],
  );

  const syncPlayback = useCallback(
    (track: Track | null, isPlaying: boolean, positionSec: number) => {
      if (!activeRoomCodeRef.current) return;
      sendMessage({
        type: 'room:sync_playback',
        track,
        isPlaying,
        positionSec: Math.max(0, positionSec),
      });
    },
    [sendMessage],
  );

  const sendRoomChat = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || !activeRoomCodeRef.current) return;
      sendMessage({ type: 'room:chat', text: clean });
    },
    [sendMessage],
  );

  const sendHeartPulse = useCallback(() => {
    if (!activeRoomCodeRef.current) return;
    sendMessage({ type: 'room:pulse' });
  }, [sendMessage]);

  const myMember = useMemo<SyncParticipant | null>(
    () => activeRoom?.members.find((m) => m.peerId === myPeerId) || null,
    [activeRoom, myPeerId],
  );

  const partnerMember = useMemo<SyncParticipant | null>(
    () => activeRoom?.members.find((m) => m.peerId !== myPeerId) || null,
    [activeRoom, myPeerId],
  );

  return {
    myPeerId,
    activeRoom,
    myMember,
    partnerMember,
    roomError,
    lastPulse,
    connected,
    joining,
    clearError: () => setRoomError(null),
    createAndJoinRoom,
    joinRoom,
    leaveRoom,
    switchMode,
    syncPlayback,
    sendRoomChat,
    sendHeartPulse,
  };
}
