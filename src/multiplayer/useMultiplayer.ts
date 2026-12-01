import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ChatMessage,
  PlayerCosmetics,
  RegionId,
  RemotePlayerState,
  RoomStateSnapshot,
} from '../types/game';
import { CloudRelaySession } from './cloudRelay';

interface UseMultiplayerOptions {
  onCoopReward: (kpBonus: number, xpBonus: number) => void;
  onToast: (msg: string) => void;
}

type TransportMode = 'ws' | 'http' | 'relay';

interface PlayerProfilePayload {
  name: string;
  kp: number;
  level: number;
  cosmetics: PlayerCosmetics;
  x: number;
  y: number;
  z: number;
  yaw: number;
  regionId: RegionId;
}

export function useMultiplayer({ onCoopReward, onToast }: UseMultiplayerOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const wsPingRef = useRef<number | null>(null);
  const relayRef = useRef<CloudRelaySession | null>(null);
  const transportRef = useRef<TransportMode>('ws');
  const [transportMode, setTransportMode] = useState<TransportMode>('ws');

  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomStateSnapshot | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<{ correct: boolean; explanation: string } | null>(
    null
  );
  const [coopWrongMsg, setCoopWrongMsg] = useState<string | null>(null);

  const playerIdRef = useRef<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  const roomCodeRef = useRef<string | null>(null);
  const manualLeaveRef = useRef(false);
  const lastMoveSentRef = useRef(0);
  const pendingMoveRef = useRef<Record<string, unknown> | null>(null);

  const callbacksRef = useRef({ onCoopReward, onToast });
  callbacksRef.current = { onCoopReward, onToast };

  const stopWsPing = useCallback(() => {
    if (wsPingRef.current !== null) {
      window.clearInterval(wsPingRef.current);
      wsPingRef.current = null;
    }
  }, []);

  const handleServerEvent = useCallback((data: Record<string, unknown>) => {
    const type = String(data.type || '');
    if (!type || type === 'pong') return;

    if (type === 'error') {
      setConnecting(false);
      setErrorMsg(String(data.message || 'Terjadi kesalahan.'));
      return;
    }

    if (type === 'room:joined') {
      const nextId = String(data.playerId);
      const nextState = data.state as RoomStateSnapshot;
      const nextToken = data.token ? String(data.token) : tokenRef.current;
      playerIdRef.current = nextId;
      tokenRef.current = nextToken;
      roomCodeRef.current = nextState.code;
      setPlayerId(nextId);
      setRoomState(nextState);
      setConnected(true);
      setConnecting(false);
      setErrorMsg(null);
      callbacksRef.current.onToast(`Berhasil masuk ruangan ${nextState.code}!`);
      return;
    }

    if (type === 'room:left') {
      roomCodeRef.current = null;
      playerIdRef.current = null;
      tokenRef.current = null;
      setRoomState(null);
      setPlayerId(null);
      setConnecting(false);
      return;
    }

    if (type === 'room:state') {
      const nextState = data.state as RoomStateSnapshot;
      roomCodeRef.current = nextState.code;
      setRoomState(nextState);
      return;
    }

    if (type === 'player:moved') {
      const moved = data.player as RemotePlayerState;
      setRoomState((prev) => {
        if (!prev) return prev;
        const exists = prev.players.some((p) => p.id === moved.id);
        const nextPlayers = exists
          ? prev.players.map((p) => (p.id === moved.id ? moved : p))
          : [...prev.players, moved];
        return { ...prev, players: nextPlayers };
      });
      return;
    }

    if (type === 'chat:message') {
      const msg = data.message as ChatMessage;
      setRoomState((prev) => {
        if (!prev) return prev;
        if (prev.chat.some((c) => c.id === msg.id)) return prev;
        return { ...prev, chat: [...prev.chat.slice(-24), msg] };
      });
      return;
    }

    if (type === 'quiz:tick') {
      const tl = Number(data.timeLeft) || 0;
      setRoomState((prev) => (prev ? { ...prev, quiz: { ...prev.quiz, timeLeft: tl } } : prev));
      return;
    }

    if (type === 'quiz:feedback') {
      setQuizFeedback({
        correct: Boolean(data.correct),
        explanation: String(data.explanation || ''),
      });
      return;
    }

    if (type === 'coop:reward') {
      setCoopWrongMsg(null);
      callbacksRef.current.onCoopReward(Number(data.kpBonus) || 25, Number(data.xpBonus) || 80);
      return;
    }

    if (type === 'coop:wrong') {
      setCoopWrongMsg(
        String(data.explanation || 'Jawaban belum tepat, coba diskusi lagi dengan temanmu!')
      );
    }
  }, []);

  // Detect static hosting (e.g. Vercel / Netlify) early so multiplayer uses Cloud Relay immediately
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    fetch('/api/health', { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) return false;
        const body = (await res.json()) as { status?: string };
        return body?.status === 'ok';
      })
      .catch(() => false)
      .then((hasBackend) => {
        if (cancelled) return;
        if (!hasBackend && !roomCodeRef.current) {
          transportRef.current = 'relay';
          setTransportMode('relay');
        }
      })
      .finally(() => {
        window.clearTimeout(timer);
      });

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);

  const httpPost = useCallback(
    async (
      url: string,
      body: Record<string, unknown>,
      timeoutMs = 7000
    ): Promise<{ ok: boolean; status: number; data: Record<string, unknown> | null }> => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
          return { ok: false, status: res.status, data: null };
        }
        const data = (await res.json()) as Record<string, unknown>;
        return { ok: res.ok, status: res.status, data };
      } catch {
        return { ok: false, status: 0, data: null };
      } finally {
        window.clearTimeout(timer);
      }
    },
    []
  );

  const executeRelayJoinOrCreate = useCallback(
    async (mode: 'create' | 'join', profile: PlayerProfilePayload, code?: string) => {
      setConnecting(true);
      setErrorMsg(null);
      transportRef.current = 'relay';
      setTransportMode('relay');

      if (relayRef.current) {
        relayRef.current.close();
        relayRef.current = null;
      }

      const session = new CloudRelaySession({
        onEvent: (ev) => handleServerEvent(ev),
        onDisconnect: () => {
          if (!manualLeaveRef.current && roomCodeRef.current) {
            setConnected(false);
            setErrorMsg('Koneksi relay terganggu. Periksa koneksi internetmu.');
          }
        },
      });
      relayRef.current = session;

      try {
        if (mode === 'create') {
          await session.createRoom(profile);
        } else {
          await session.joinRoom(code || '', profile);
        }
        setConnecting(false);
      } catch (err) {
        session.close();
        if (relayRef.current === session) relayRef.current = null;
        setConnecting(false);
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Tidak dapat terhubung ke jaringan multipemain. Periksa koneksi internetmu.';
        setErrorMsg(msg);
      }
    },
    [handleServerEvent]
  );

  const switchToHttpFallback = useCallback(() => {
    stopWsPing();
    if (wsRef.current) {
      const old = wsRef.current;
      wsRef.current = null;
      try {
        old.onclose = null;
        old.onerror = null;
        old.onmessage = null;
        old.close();
      } catch {
        // ignore close errors
      }
    }
    if (transportRef.current === 'ws') {
      transportRef.current = 'http';
      setTransportMode('http');
    }
  }, [stopWsPing]);

  const executeHttpJoinOrCreate = useCallback(
    async (mode: 'create' | 'join', profile: PlayerProfilePayload, code?: string) => {
      setConnecting(true);
      const endpoint = mode === 'create' ? '/api/mp/create' : '/api/mp/join';
      const payload =
        mode === 'create'
          ? { ...profile }
          : { code: (code || '').trim().toUpperCase(), ...profile };

      const res = await httpPost(endpoint, payload);

      if (res.ok && res.data?.ok) {
        setConnecting(false);
        transportRef.current = 'http';
        setTransportMode('http');
        handleServerEvent({
          type: 'room:joined',
          playerId: res.data.playerId,
          token: res.data.token,
          state: res.data.state,
        });
        return;
      }

      if (res.data?.error) {
        setConnecting(false);
        setErrorMsg(String(res.data.error));
        return;
      }

      // No Express backend available (e.g. Vercel static deploy) -> use Cloud Relay
      await executeRelayJoinOrCreate(mode, profile, code);
    },
    [executeRelayJoinOrCreate, handleServerEvent, httpPost]
  );

  const connectWs = useCallback((): Promise<WebSocket | null> => {
    if (transportRef.current !== 'ws') return Promise.resolve(null);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      return Promise.resolve(wsRef.current);
    }

    if (wsRef.current) {
      try {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    return new Promise((resolve) => {
      let settled = false;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      let ws: WebSocket;
      try {
        ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      } catch {
        switchToHttpFallback();
        resolve(null);
        return;
      }

      wsRef.current = ws;

      const failTimer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        switchToHttpFallback();
        resolve(null);
      }, 2200);

      ws.onopen = () => {
        if (settled) {
          ws.close();
          return;
        }
        settled = true;
        window.clearTimeout(failTimer);
        setConnected(true);
        setErrorMsg(null);
        stopWsPing();
        wsPingRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 15000);
        resolve(ws);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as Record<string, unknown>;
          handleServerEvent(data);
        } catch {
          // ignore malformed packet
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(failTimer);
          switchToHttpFallback();
          resolve(null);
        }
      };

      ws.onclose = () => {
        stopWsPing();
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (!settled) {
          settled = true;
          window.clearTimeout(failTimer);
          switchToHttpFallback();
          resolve(null);
          return;
        }
        if (!manualLeaveRef.current && roomCodeRef.current && playerIdRef.current && tokenRef.current) {
          transportRef.current = 'http';
          setTransportMode('http');
          setConnected(true);
        } else {
          setConnected(false);
        }
      };
    });
  }, [handleServerEvent, stopWsPing, switchToHttpFallback]);

  // HTTP fallback polling loop while inside a room and using HTTP transport
  useEffect(() => {
    if (
      transportMode !== 'http' ||
      !roomState ||
      !roomCodeRef.current ||
      !playerIdRef.current ||
      !tokenRef.current
    ) {
      return;
    }

    let cancelled = false;
    let consecutiveFailures = 0;
    let firstPoll = true;

    const pollOnce = async () => {
      if (cancelled || transportRef.current !== 'http' || !roomCodeRef.current) return;

      const moveToSend = pendingMoveRef.current;
      pendingMoveRef.current = null;

      const res = await httpPost('/api/mp/poll', {
        roomCode: roomCodeRef.current,
        playerId: playerIdRef.current,
        token: tokenRef.current,
        ...(moveToSend ? { move: moveToSend } : {}),
        ...(firstPoll ? { includeState: true } : {}),
      });
      firstPoll = false;

      if (cancelled) return;

      if (res.ok && res.data?.ok) {
        consecutiveFailures = 0;
        setConnected(true);
        if (res.data.state) {
          handleServerEvent({ type: 'room:state', state: res.data.state });
        }
        const events = Array.isArray(res.data.events)
          ? (res.data.events as Record<string, unknown>[])
          : [];
        for (const ev of events) {
          handleServerEvent(ev);
        }
      } else if (res.status === 404) {
        roomCodeRef.current = null;
        playerIdRef.current = null;
        tokenRef.current = null;
        setRoomState(null);
        setPlayerId(null);
        setErrorMsg('Sesi ruangan berakhir karena koneksi terputus terlalu lama.');
        return;
      } else {
        consecutiveFailures += 1;
        if (consecutiveFailures >= 5) {
          setConnected(false);
          setErrorMsg('Koneksi ke server terputus. Mencoba menghubungkan ulang...');
        }
      }

      if (!cancelled && transportRef.current === 'http' && roomCodeRef.current) {
        window.setTimeout(pollOnce, consecutiveFailures > 0 ? 600 : 130);
      }
    };

    const initialTimer = window.setTimeout(pollOnce, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
    };
  }, [transportMode, roomState?.code, handleServerEvent, httpPost]);

  // Clean up on page unload / unmount
  useEffect(() => {
    const handleUnload = () => {
      if (relayRef.current) {
        relayRef.current.leaveRoom();
        relayRef.current = null;
      } else if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(JSON.stringify({ type: 'room:leave' }));
        } catch {
          // ignore
        }
      } else if (roomCodeRef.current && playerIdRef.current && tokenRef.current) {
        try {
          fetch('/api/mp/action', {
            method: 'POST',
            keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'room:leave',
              roomCode: roomCodeRef.current,
              playerId: playerIdRef.current,
              token: tokenRef.current,
            }),
          }).catch(() => {});
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('pagehide', handleUnload);
    return () => {
      window.removeEventListener('pagehide', handleUnload);
      stopWsPing();
      manualLeaveRef.current = true;
      handleUnload();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [stopWsPing]);

  const dispatchAction = useCallback(
    async (payload: Record<string, unknown>) => {
      if (transportRef.current === 'relay') {
        relayRef.current?.sendAction(payload);
        return;
      }

      if (transportRef.current === 'ws' && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(payload));
        return;
      }

      if (!roomCodeRef.current || !playerIdRef.current || !tokenRef.current) return;
      const res = await httpPost('/api/mp/action', {
        ...payload,
        roomCode: roomCodeRef.current,
        playerId: playerIdRef.current,
        token: tokenRef.current,
      });
      if (res.ok && Array.isArray(res.data?.events)) {
        for (const ev of res.data.events as Record<string, unknown>[]) {
          handleServerEvent(ev);
        }
      }
    },
    [handleServerEvent, httpPost]
  );

  const createRoom = useCallback(
    async (profile: PlayerProfilePayload) => {
      manualLeaveRef.current = false;
      setErrorMsg(null);
      setConnecting(true);

      if (transportRef.current === 'relay') {
        await executeRelayJoinOrCreate('create', profile);
        return;
      }

      if (transportRef.current === 'http') {
        await executeHttpJoinOrCreate('create', profile);
        return;
      }

      const ws = await connectWs();
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'room:create', ...profile }));
        return;
      }

      await executeHttpJoinOrCreate('create', profile);
    },
    [connectWs, executeHttpJoinOrCreate, executeRelayJoinOrCreate]
  );

  const joinRoom = useCallback(
    async (code: string, profile: PlayerProfilePayload) => {
      manualLeaveRef.current = false;
      setErrorMsg(null);
      setConnecting(true);

      const cleanCode = code.trim().toUpperCase();
      if (transportRef.current === 'relay') {
        await executeRelayJoinOrCreate('join', profile, cleanCode);
        return;
      }

      if (transportRef.current === 'http') {
        await executeHttpJoinOrCreate('join', profile, cleanCode);
        return;
      }

      const ws = await connectWs();
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'room:join', code: cleanCode, ...profile }));
        return;
      }

      await executeHttpJoinOrCreate('join', profile, cleanCode);
    },
    [connectWs, executeHttpJoinOrCreate, executeRelayJoinOrCreate]
  );

  const leaveRoom = useCallback(() => {
    manualLeaveRef.current = true;
    if (transportRef.current === 'relay') {
      relayRef.current?.leaveRoom();
      relayRef.current = null;
    } else {
      void dispatchAction({ type: 'room:leave' });
    }
    roomCodeRef.current = null;
    playerIdRef.current = null;
    tokenRef.current = null;
    pendingMoveRef.current = null;
    setRoomState(null);
    setPlayerId(null);
  }, [dispatchAction]);

  const sendMove = useCallback(
    (payload: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      anim: 'idle' | 'walk' | 'run' | 'jump';
      regionId: RegionId;
      onCoopPlate: 1 | 2 | null;
    }) => {
      if (!roomCodeRef.current) return;
      if (transportRef.current === 'relay') {
        const now = performance.now();
        if (now - lastMoveSentRef.current < 90) return;
        lastMoveSentRef.current = now;
        relayRef.current?.sendAction({ type: 'player:move', ...payload });
        return;
      }
      if (transportRef.current === 'http') {
        pendingMoveRef.current = payload;
        return;
      }
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      const now = performance.now();
      if (now - lastMoveSentRef.current < 55) return;
      lastMoveSentRef.current = now;
      wsRef.current.send(JSON.stringify({ type: 'player:move', ...payload }));
    },
    []
  );

  const sendPlayerUpdate = useCallback(
    (kp: number, level: number, cosmetics: PlayerCosmetics, name?: string) => {
      if (!roomCodeRef.current) return;
      void dispatchAction({
        type: 'player:update',
        kp,
        level,
        cosmetics,
        ...(name ? { name } : {}),
      });
    },
    [dispatchAction]
  );

  const sendChat = useCallback(
    (text: string) => {
      void dispatchAction({ type: 'chat:send', text });
    },
    [dispatchAction]
  );

  const startCoop = useCallback(() => {
    setCoopWrongMsg(null);
    void dispatchAction({ type: 'coop:start' });
  }, [dispatchAction]);

  const answerCoop = useCallback(
    (answerIndex: number) => {
      setCoopWrongMsg(null);
      void dispatchAction({ type: 'coop:answer', answerIndex });
    },
    [dispatchAction]
  );

  const startQuiz = useCallback(() => {
    setQuizFeedback(null);
    void dispatchAction({ type: 'quiz:start' });
  }, [dispatchAction]);

  const answerQuiz = useCallback(
    (answerIndex: number) => {
      void dispatchAction({ type: 'quiz:answer', answerIndex });
    },
    [dispatchAction]
  );

  const clearError = useCallback(() => setErrorMsg(null), []);
  const clearQuizFeedback = useCallback(() => setQuizFeedback(null), []);

  return {
    connected,
    connecting,
    transportMode,
    playerId,
    roomState,
    errorMsg,
    quizFeedback,
    coopWrongMsg,
    clearError,
    clearQuizFeedback,
    createRoom,
    joinRoom,
    leaveRoom,
    sendMove,
    sendPlayerUpdate,
    sendChat,
    startCoop,
    answerCoop,
    startQuiz,
    answerQuiz,
  };
}
