import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { MULTIPLAYER_QUIZ_DECK } from './src/data/knowledgeData.ts';
import type {
  ChatMessage,
  PlayerCosmetics,
  QuizQuestion,
  RegionId,
  RemotePlayerState,
  RoomStateSnapshot,
} from './src/types/game.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_PLAYERS_PER_ROOM = 8;

interface InternalPlayer extends RemotePlayerState {
  ws: WebSocket;
  lastSeen: number;
  isAlive: boolean;
}

interface InternalRoom {
  code: string;
  hostId: string;
  teamKp: number;
  players: Map<string, InternalPlayer>;
  chat: ChatMessage[];
  coop: {
    active: boolean;
    plate1PlayerId: string | null;
    plate2PlayerId: string | null;
    puzzleIndex: number;
    solvedBy: Set<string>;
    completed: boolean;
  };
  quiz: {
    active: boolean;
    round: number;
    totalRounds: number;
    questions: QuizQuestion[];
    timeLeft: number;
    scores: Map<string, { name: string; score: number; answeredRound: number }>;
    finished: boolean;
    lastExplanation: string | null;
    timer: NodeJS.Timeout | null;
  };
}

const COOP_PUZZLES = [
  {
    prompt:
      'Misi Kerja Sama Pilar Pulau: Tumbuhan menyerap air dari tanah melalui akar, lalu membawanya ke daun untuk fotosintesis. Jaringan tumbuhan apakah yang mengangkut air tersebut?',
    options: ['Floem', 'Xilem', 'Stomata', 'Klorofil'],
    correctIndex: 1,
    explanation:
      'Xilem (pembuluh kayu) mengangkut air dan mineral dari akar ke daun, sedangkan Floem mengedarkan hasil fotosintesis ke seluruh tubuh tumbuhan.',
  },
  {
    prompt:
      'Misi Kerja Sama Pilar Pulau: Dua tim pelajar masing-masing membawa 3/8 bagian dan 5/8 bagian peta pulau. Jika digabungkan, berapa total bagian peta yang terkumpul?',
    options: ['6/8 bagian', '7/8 bagian', '1 bagian utuh (8/8)', '8/16 bagian'],
    correctIndex: 2,
    explanation:
      'Karena penyebutnya sudah sama (8), tinggal jumlahkan pembilangnya: 3/8 + 5/8 = 8/8 = 1 bagian peta utuh!',
  },
  {
    prompt:
      'Misi Kerja Sama Pilar Pulau: Semboyan persatuan Indonesia yang tertulis pada pita cengkeraman Garuda Pancasila adalah...',
    options: [
      'Tut Wuri Handayani',
      'Bhinneka Tunggal Ika',
      'Ing Ngarsa Sung Tulada',
      'Merdeka atau Mati',
    ],
    correctIndex: 1,
    explanation:
      'Bhinneka Tunggal Ika berarti "Berbeda-beda tetapi tetap satu jua", menjadi pengingat indahnya kerja sama dalam keberagaman.',
  },
];

const rooms = new Map<string, InternalRoom>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

const VALID_HATS = new Set(['petualang', 'penjaga_hutan', 'kacamata_ilmuwan', 'baret_seniman', 'mahkota_cendekia']);
const VALID_OUTFITS = new Set(['biru_samudra', 'hijau_rimba', 'emas_surya', 'merah_nusantara', 'ungu_galaksi']);

function sanitizeCosmetics(raw: unknown, fallback?: PlayerCosmetics): PlayerCosmetics {
  const base = fallback || { hat: 'petualang', outfit: 'biru_samudra' };
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const hat = typeof obj.hat === 'string' && VALID_HATS.has(obj.hat) ? obj.hat : base.hat;
  const outfit = typeof obj.outfit === 'string' && VALID_OUTFITS.has(obj.outfit) ? obj.outfit : base.outfit;
  return { hat: hat as PlayerCosmetics['hat'], outfit: outfit as PlayerCosmetics['outfit'] };
}

function createRoomSnapshot(room: InternalRoom): RoomStateSnapshot {
  const puzzle = COOP_PUZZLES[room.coop.puzzleIndex % COOP_PUZZLES.length];
  const plate1Player = room.coop.plate1PlayerId
    ? room.players.get(room.coop.plate1PlayerId)
    : null;
  const plate2Player = room.coop.plate2PlayerId
    ? room.players.get(room.coop.plate2PlayerId)
    : null;

  const scoresObj: Record<string, { name: string; score: number; answeredRound: number }> = {};
  room.quiz.scores.forEach((val, key) => {
    scoresObj[key] = val;
  });

  return {
    code: room.code,
    hostId: room.hostId,
    teamKp: room.teamKp,
    players: Array.from(room.players.values()).map(({ ws: _ws, lastSeen: _ls, isAlive: _ia, ...rest }) => rest),
    chat: room.chat.slice(-25),
    coop: {
      active: room.coop.active,
      plate1PlayerName: plate1Player ? plate1Player.name : null,
      plate2PlayerName: plate2Player ? plate2Player.name : null,
      puzzlePrompt: puzzle.prompt,
      options: puzzle.options,
      correctIndex: puzzle.correctIndex,
      explanation: puzzle.explanation,
      solvedBy: Array.from(room.coop.solvedBy),
      completed: room.coop.completed,
    },
    quiz: {
      active: room.quiz.active,
      round: room.quiz.round,
      totalRounds: room.quiz.totalRounds,
      question:
        room.quiz.active && room.quiz.round > 0 && room.quiz.round <= room.quiz.questions.length
          ? room.quiz.questions[room.quiz.round - 1]
          : null,
      timeLeft: room.quiz.timeLeft,
      scores: scoresObj,
      finished: room.quiz.finished,
      lastExplanation: room.quiz.lastExplanation,
    },
  };
}

function broadcastRoom(room: InternalRoom, payload: unknown, excludeId?: string) {
  const msg = JSON.stringify(payload);
  room.players.forEach((player, id) => {
    if (excludeId && id === excludeId) return;
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(msg);
    }
  });
}

function addSystemChat(room: InternalRoom, text: string) {
  const entry: ChatMessage = {
    id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    senderId: 'system',
    senderName: 'Pulau Pengetahuan',
    text,
    timestamp: Date.now(),
    isSystem: true,
  };
  room.chat.push(entry);
  if (room.chat.length > 40) room.chat.shift();
  broadcastRoom(room, { type: 'chat:message', message: entry });
}

function startQuizTimer(room: InternalRoom) {
  if (room.quiz.timer) {
    clearInterval(room.quiz.timer);
    room.quiz.timer = null;
  }
  room.quiz.timer = setInterval(() => {
    if (!room.quiz.active) {
      if (room.quiz.timer) clearInterval(room.quiz.timer);
      room.quiz.timer = null;
      return;
    }

    room.quiz.timeLeft -= 1;

    const allAnswered = Array.from(room.players.keys()).every((pid) => {
      const s = room.quiz.scores.get(pid);
      return s && s.answeredRound >= room.quiz.round;
    });

    if (room.quiz.timeLeft <= 0 || (room.players.size > 0 && allAnswered)) {
      const currentQ = room.quiz.questions[room.quiz.round - 1];
      room.quiz.lastExplanation = currentQ
        ? `Jawaban benar: ${currentQ.options[currentQ.correctIndex]}. ${currentQ.explanation}`
        : null;

      if (room.quiz.round >= room.quiz.totalRounds) {
        room.quiz.active = false;
        room.quiz.finished = true;
        if (room.quiz.timer) {
          clearInterval(room.quiz.timer);
          room.quiz.timer = null;
        }
        addSystemChat(room, 'Kuis Cepat Pulau selesai! Cek papan peringkat untuk melihat pemenangnya.');
        broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) });
      } else {
        room.quiz.round += 1;
        room.quiz.timeLeft = 15;
        broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) });
      }
    } else {
      broadcastRoom(room, { type: 'quiz:tick', timeLeft: room.quiz.timeLeft });
    }
  }, 1000);
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', rooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('error', (err) => {
    console.error('WebSocketServer error:', err);
  });

  const heartbeatInterval = setInterval(() => {
    wss.clients.forEach((client) => {
      const sock = client as WebSocket & { isAlive?: boolean };
      if (sock.isAlive === false) {
        sock.terminate();
        return;
      }
      sock.isAlive = false;
      sock.ping();
    });
  }, 30000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  wss.on('connection', (ws) => {
    const sock = ws as WebSocket & { isAlive?: boolean };
    sock.isAlive = true;
    ws.on('pong', () => {
      sock.isAlive = true;
    });

    const playerId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    let currentRoom: InternalRoom | null = null;

    const send = (data: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(data));
      }
    };

    const leaveCurrentRoom = () => {
      if (!currentRoom) return;
      const room = currentRoom;
      const leaving = room.players.get(playerId);
      room.players.delete(playerId);

      if (room.coop.plate1PlayerId === playerId) room.coop.plate1PlayerId = null;
      if (room.coop.plate2PlayerId === playerId) room.coop.plate2PlayerId = null;

      if (room.players.size === 0) {
        if (room.quiz.timer) clearInterval(room.quiz.timer);
        rooms.delete(room.code);
      } else {
        if (room.hostId === playerId) {
          const nextHost = room.players.keys().next().value;
          if (nextHost) room.hostId = nextHost;
        }
        if (leaving) {
          addSystemChat(room, `${leaving.name} meninggalkan ruang permainan.`);
        }
        broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) });
      }
      currentRoom = null;
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'room:create' || type === 'room:join') {
        const playerName = sanitizeText(msg.name, 20) || 'Petualang';
        const kp = Math.max(0, Number(msg.kp) || 0);
        const level = Math.max(1, Number(msg.level) || 1);
        const cosmetics = sanitizeCosmetics(msg.cosmetics);

        let room: InternalRoom | undefined;
        if (type === 'room:create') {
          leaveCurrentRoom();
          const code = generateRoomCode();
          room = {
            code,
            hostId: playerId,
            teamKp: kp,
            players: new Map(),
            chat: [],
            coop: {
              active: false,
              plate1PlayerId: null,
              plate2PlayerId: null,
              puzzleIndex: 0,
              solvedBy: new Set(),
              completed: false,
            },
            quiz: {
              active: false,
              round: 0,
              totalRounds: 3,
              questions: [],
              timeLeft: 0,
              scores: new Map(),
              finished: false,
              lastExplanation: null,
              timer: null,
            },
          };
          rooms.set(code, room);
        } else {
          const code = sanitizeText(msg.code, 10).toUpperCase();
          room = rooms.get(code);
          if (!room) {
            send({ type: 'error', message: `Ruangan "${code}" tidak ditemukan. Periksa kembali kodenya.` });
            return;
          }
          if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
            send({ type: 'error', message: 'Ruangan sudah penuh (maksimal 8 pemain).' });
            return;
          }
          leaveCurrentRoom();
        }

        const newPlayer: InternalPlayer = {
          id: playerId,
          name: playerName,
          x: Number(msg.x) || 0,
          y: Number(msg.y) || 2,
          z: Number(msg.z) || 38,
          yaw: Number(msg.yaw) || 0,
          anim: 'idle',
          regionId: (msg.regionId as RegionId) || 'alun_alun',
          kp,
          level,
          cosmetics,
          onCoopPlate: null,
          ws,
          lastSeen: Date.now(),
          isAlive: true,
        };

        room.players.set(playerId, newPlayer);
        currentRoom = room;

        // Recompute team KP
        let totalKp = 0;
        room.players.forEach((p) => (totalKp += p.kp));
        room.teamKp = totalKp;

        send({ type: 'room:joined', playerId, state: createRoomSnapshot(room) });
        addSystemChat(room, `${playerName} bergabung ke Knowledge Island!`);
        broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) }, playerId);
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom();
        send({ type: 'room:left' });
        return;
      }

      if (!currentRoom) return;
      const player = currentRoom.players.get(playerId);
      if (!player) return;

      if (type === 'player:move') {
        player.x = Number(msg.x) || 0;
        player.y = Number(msg.y) || 0;
        player.z = Number(msg.z) || 0;
        player.yaw = Number(msg.yaw) || 0;
        player.anim = (msg.anim as RemotePlayerState['anim']) || 'idle';
        player.regionId = (msg.regionId as RegionId) || 'alun_alun';
        const plate = msg.onCoopPlate === 1 || msg.onCoopPlate === 2 ? msg.onCoopPlate : null;
        player.onCoopPlate = plate;
        player.lastSeen = Date.now();

        // Update coop plate occupancy
        let plateChanged = false;
        if (plate === 1 && currentRoom.coop.plate1PlayerId !== playerId) {
          currentRoom.coop.plate1PlayerId = playerId;
          plateChanged = true;
        } else if (plate !== 1 && currentRoom.coop.plate1PlayerId === playerId) {
          currentRoom.coop.plate1PlayerId = null;
          plateChanged = true;
        }
        if (plate === 2 && currentRoom.coop.plate2PlayerId !== playerId) {
          currentRoom.coop.plate2PlayerId = playerId;
          plateChanged = true;
        } else if (plate !== 2 && currentRoom.coop.plate2PlayerId === playerId) {
          currentRoom.coop.plate2PlayerId = null;
          plateChanged = true;
        }

        // Trigger cooperative puzzle automatically when 2 distinct players stand on both pillars
        if (
          currentRoom.coop.plate1PlayerId &&
          currentRoom.coop.plate2PlayerId &&
          currentRoom.coop.plate1PlayerId !== currentRoom.coop.plate2PlayerId &&
          !currentRoom.coop.active
        ) {
          currentRoom.coop.active = true;
          currentRoom.coop.completed = false;
          currentRoom.coop.solvedBy.clear();
          addSystemChat(
            currentRoom,
            'Dua petualang berdiri di Pilar Kerja Sama! Tantangan Kelompok kini terbuka!'
          );
          broadcastRoom(currentRoom, { type: 'room:state', state: createRoomSnapshot(currentRoom) });
        } else if (plateChanged) {
          broadcastRoom(currentRoom, { type: 'room:state', state: createRoomSnapshot(currentRoom) });
        }

        broadcastRoom(
          currentRoom,
          {
            type: 'player:moved',
            player: {
              id: player.id,
              name: player.name,
              x: player.x,
              y: player.y,
              z: player.z,
              yaw: player.yaw,
              anim: player.anim,
              regionId: player.regionId,
              kp: player.kp,
              level: player.level,
              cosmetics: player.cosmetics,
              onCoopPlate: player.onCoopPlate,
            },
          },
          playerId
        );
        return;
      }

      if (type === 'player:update') {
        player.kp = Math.max(0, Number(msg.kp) || player.kp);
        player.level = Math.max(1, Number(msg.level) || player.level);
        if (msg.cosmetics) {
          player.cosmetics = sanitizeCosmetics(msg.cosmetics, player.cosmetics);
        }
        const nextName = sanitizeText(msg.name, 20);
        if (nextName && nextName !== player.name) {
          const oldName = player.name;
          player.name = nextName;
          const scoreEntry = currentRoom.quiz.scores.get(playerId);
          if (scoreEntry) scoreEntry.name = nextName;
          addSystemChat(currentRoom, `${oldName} mengganti nama menjadi ${nextName}.`);
        }
        let totalKp = 0;
        currentRoom.players.forEach((p) => (totalKp += p.kp));
        currentRoom.teamKp = totalKp;
        broadcastRoom(currentRoom, { type: 'room:state', state: createRoomSnapshot(currentRoom) });
        return;
      }

      if (type === 'chat:send') {
        const text = sanitizeText(msg.text, 160);
        if (!text) return;
        const entry: ChatMessage = {
          id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: playerId,
          senderName: player.name,
          text,
          timestamp: Date.now(),
        };
        currentRoom.chat.push(entry);
        if (currentRoom.chat.length > 40) currentRoom.chat.shift();
        broadcastRoom(currentRoom, { type: 'chat:message', message: entry });
        return;
      }

      if (type === 'coop:start') {
        if (currentRoom.players.size < 2) {
          send({
            type: 'error',
            message: 'Misi Kerja Sama membutuhkan minimal 2 pemain dalam ruangan.',
          });
          return;
        }
        currentRoom.coop.active = true;
        currentRoom.coop.completed = false;
        currentRoom.coop.solvedBy.clear();
        currentRoom.coop.puzzleIndex = (currentRoom.coop.puzzleIndex + 1) % COOP_PUZZLES.length;
        addSystemChat(currentRoom, `${player.name} memulai Tantangan Kerja Sama Kelompok!`);
        broadcastRoom(currentRoom, { type: 'room:state', state: createRoomSnapshot(currentRoom) });
        return;
      }

      if (type === 'coop:answer') {
        if (!currentRoom.coop.active || currentRoom.coop.completed) return;
        const puzzle = COOP_PUZZLES[currentRoom.coop.puzzleIndex % COOP_PUZZLES.length];
        const answerIdx = Number(msg.answerIndex);
        if (answerIdx === puzzle.correctIndex) {
          currentRoom.coop.solvedBy.add(playerId);
          // Complete when at least 2 players answer correctly (or all players if >= 2)
          const needed = Math.min(2, currentRoom.players.size);
          if (currentRoom.coop.solvedBy.size >= needed) {
            currentRoom.coop.completed = true;
            currentRoom.coop.active = false;
            currentRoom.teamKp += 40;
            addSystemChat(
              currentRoom,
              'Hebat! Misi Kerja Sama berhasil diselesaikan bersama! (+25 KP & +80 XP untuk tim)'
            );
            broadcastRoom(currentRoom, { type: 'coop:reward', kpBonus: 25, xpBonus: 80 });
          }
          broadcastRoom(currentRoom, { type: 'room:state', state: createRoomSnapshot(currentRoom) });
        } else {
          send({
            type: 'coop:wrong',
            explanation: puzzle.explanation,
          });
        }
        return;
      }

      if (type === 'quiz:start') {
        if (currentRoom.hostId !== playerId) {
          send({ type: 'error', message: 'Hanya pembuat ruangan yang dapat memulai Kuis Cepat.' });
          return;
        }
        const shuffled = [...MULTIPLAYER_QUIZ_DECK].sort(() => Math.random() - 0.5).slice(0, 3);
        currentRoom.quiz.active = true;
        currentRoom.quiz.finished = false;
        currentRoom.quiz.round = 1;
        currentRoom.quiz.totalRounds = shuffled.length;
        currentRoom.quiz.questions = shuffled;
        currentRoom.quiz.timeLeft = 15;
        currentRoom.quiz.lastExplanation = null;
        currentRoom.quiz.scores.clear();
        currentRoom.players.forEach((p, pid) => {
          currentRoom!.quiz.scores.set(pid, { name: p.name, score: 0, answeredRound: 0 });
        });
        addSystemChat(currentRoom, 'Kuis Cepat Pulau dimulai! Bersiaplah menjawab 3 ronde soal!');
        broadcastRoom(currentRoom, { type: 'room:state', state: createRoomSnapshot(currentRoom) });
        startQuizTimer(currentRoom);
        return;
      }

      if (type === 'quiz:answer') {
        if (!currentRoom.quiz.active) return;
        const round = currentRoom.quiz.round;
        const scoreEntry = currentRoom.quiz.scores.get(playerId) || {
          name: player.name,
          score: 0,
          answeredRound: 0,
        };
        if (scoreEntry.answeredRound >= round) return;

        const q = currentRoom.quiz.questions[round - 1];
        const answerIndex = Number(msg.answerIndex);
        scoreEntry.answeredRound = round;
        const isCorrect = q && answerIndex === q.correctIndex;
        if (isCorrect) {
          const pts = 100 + Math.max(0, currentRoom.quiz.timeLeft) * 5;
          scoreEntry.score += pts;
        }
        currentRoom.quiz.scores.set(playerId, scoreEntry);
        send({
          type: 'quiz:feedback',
          correct: Boolean(isCorrect),
          explanation: q?.explanation || '',
        });
        broadcastRoom(currentRoom, { type: 'room:state', state: createRoomSnapshot(currentRoom) });
        return;
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom();
    });

    ws.on('error', () => {
      leaveCurrentRoom();
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexPath = path.join(distPath, 'index.html');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(503).send('Aplikasi belum dibuild. Jalankan npm run build terlebih dahulu.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`EduQuest server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EduQuest server:', err);
  process.exit(1);
});
