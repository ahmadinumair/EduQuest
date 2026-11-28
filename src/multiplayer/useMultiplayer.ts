import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ChatMessage,
  PlayerCosmetics,
  RegionId,
  RemotePlayerState,
  RoomStateSnapshot,
} from '../types/game';

interface UseMultiplayerOptions {
  onCoopReward: (kpBonus: number, xpBonus: number) => void;
  onToast: (msg: string) => void;
}

export function useMultiplayer({ onCoopReward, onToast }: UseMultiplayerOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomStateSnapshot | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<{ correct: boolean; explanation: string } | null>(null);
  const [coopWrongMsg, setCoopWrongMsg] = useState<string | null>(null);

  const callbacksRef = useRef({ onCoopReward, onToast });
  callbacksRef.current = { onCoopReward, onToast };

  const lastMoveSentRef = useRef(0);

  const connect = useCallback(() => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return wsRef.current;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setErrorMsg(null);
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      setConnected(false);
      setRoomState(null);
      setPlayerId(null);
    };

    ws.onerror = () => {
      setErrorMsg('Koneksi multipemain terganggu. Pastikan server aktif.');
    };

    ws.onmessage = (event) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }

      const type = String(data.type || '');

      if (type === 'error') {
        setErrorMsg(String(data.message || 'Terjadi kesalahan.'));
        return;
      }

      if (type === 'room:joined') {
        setPlayerId(String(data.playerId));
        setRoomState(data.state as RoomStateSnapshot);
        setErrorMsg(null);
        callbacksRef.current.onToast(`Berhasil masuk ruangan ${(data.state as RoomStateSnapshot).code}!`);
        return;
      }

      if (type === 'room:left') {
        setRoomState(null);
        setPlayerId(null);
        return;
      }

      if (type === 'room:state') {
        setRoomState(data.state as RoomStateSnapshot);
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
        setRoomState((prev) =>
          prev ? { ...prev, quiz: { ...prev.quiz, timeLeft: tl } } : prev
        );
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
        setCoopWrongMsg(String(data.explanation || 'Jawaban belum tepat, coba diskusi lagi dengan temanmu!'));
      }
    };

    return ws;
  }, []);

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  const sendWhenReady = useCallback(
    (payload: Record<string, unknown>) => {
      const ws = connect();
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      } else {
        ws.addEventListener(
          'open',
          () => {
            ws.send(JSON.stringify(payload));
          },
          { once: true }
        );
      }
    },
    [connect]
  );

  const createRoom = useCallback(
    (profile: {
      name: string;
      kp: number;
      level: number;
      cosmetics: PlayerCosmetics;
      x: number;
      y: number;
      z: number;
      yaw: number;
      regionId: RegionId;
    }) => {
      setErrorMsg(null);
      sendWhenReady({ type: 'room:create', ...profile });
    },
    [sendWhenReady]
  );

  const joinRoom = useCallback(
    (
      code: string,
      profile: {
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
    ) => {
      setErrorMsg(null);
      sendWhenReady({ type: 'room:join', code: code.trim().toUpperCase(), ...profile });
    },
    [sendWhenReady]
  );

  const leaveRoom = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:leave' }));
    }
    setRoomState(null);
  }, []);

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
      if (!roomState || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      const now = performance.now();
      if (now - lastMoveSentRef.current < 55) return;
      lastMoveSentRef.current = now;
      wsRef.current.send(JSON.stringify({ type: 'player:move', ...payload }));
    },
    [roomState]
  );

  const sendPlayerUpdate = useCallback(
    (kp: number, level: number, cosmetics: PlayerCosmetics, name?: string) => {
      if (!roomState || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      wsRef.current.send(
        JSON.stringify({
          type: 'player:update',
          kp,
          level,
          cosmetics,
          ...(name ? { name } : {}),
        })
      );
    },
    [roomState]
  );

  const sendChat = useCallback((text: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'chat:send', text }));
  }, []);

  const startCoop = useCallback(() => {
    setCoopWrongMsg(null);
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'coop:start' }));
  }, []);

  const answerCoop = useCallback((answerIndex: number) => {
    setCoopWrongMsg(null);
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'coop:answer', answerIndex }));
  }, []);

  const startQuiz = useCallback(() => {
    setQuizFeedback(null);
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'quiz:start' }));
  }, []);

  const answerQuiz = useCallback((answerIndex: number) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'quiz:answer', answerIndex }));
  }, []);

  const clearError = useCallback(() => setErrorMsg(null), []);
  const clearQuizFeedback = useCallback(() => setQuizFeedback(null), []);

  return {
    connected,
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
