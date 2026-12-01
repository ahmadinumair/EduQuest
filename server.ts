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

const portArgIdx = process.argv.indexOf('--port');
const cliPort = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) : NaN;
const PORT = (Number.isFinite(cliPort) && cliPort > 0 ? cliPort : Number(process.env.PORT)) || 3000;
const MAX_PLAYERS_PER_ROOM = 8;
const HTTP_PLAYER_TIMEOUT_MS = 18000;

interface InternalPlayer extends RemotePlayerState {
  ws: WebSocket | null;
  transport: 'ws' | 'http';
  token: string;
  pendingEvents: Record<string, unknown>[];
  lastSeen: number;
  lastHttpPoll: number;
  isAlive: boolean;
  disconnectTimer: NodeJS.Timeout | null;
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

function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

const VALID_HATS = new Set([
  'petualang',
  'penjaga_hutan',
  'kacamata_ilmuwan',
  'baret_seniman',
  'mahkota_cendekia',
]);
const VALID_OUTFITS = new Set([
  'biru_samudra',
  'hijau_rimba',
  'emas_surya',
  'merah_nusantara',
  'ungu_galaksi',
]);

function sanitizeCosmetics(raw: unknown, fallback?: PlayerCosmetics): PlayerCosmetics {
  const base = fallback || { hat: 'petualang', outfit: 'biru_samudra' };
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const hat = typeof obj.hat === 'string' && VALID_HATS.has(obj.hat) ? obj.hat : base.hat;
  const outfit =
    typeof obj.outfit === 'string' && VALID_OUTFITS.has(obj.outfit) ? obj.outfit : base.outfit;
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
    players: Array.from(room.players.values()).map(
      ({
        ws: _ws,
        transport: _tr,
        token: _tk,
        pendingEvents: _pe,
        lastSeen: _ls,
        lastHttpPoll: _lhp,
        isAlive: _ia,
        disconnectTimer: _dt,
        ...rest
      }) => rest
    ),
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

function enqueueHttpEvent(player: InternalPlayer, payload: Record<string, unknown>) {
  const type = String(payload.type || '');
  // Coalesce high-frequency state snapshots, ticks, and per-player moves
  if (type === 'room:state' || type === 'quiz:tick') {
    const idx = player.pendingEvents.findIndex((e) => e.type === type);
    if (idx !== -1) player.pendingEvents.splice(idx, 1);
  } else if (type === 'player:moved' && payload.player && typeof payload.player === 'object') {
    const movedId = (payload.player as { id?: string }).id;
    if (movedId) {
      const idx = player.pendingEvents.findIndex(
        (e) =>
          e.type === 'player:moved' &&
          e.player &&
          typeof e.player === 'object' &&
          (e.player as { id?: string }).id === movedId
      );
      if (idx !== -1) player.pendingEvents.splice(idx, 1);
    }
  }
  player.pendingEvents.push(payload);
  if (player.pendingEvents.length > 64) {
    player.pendingEvents.shift();
  }
}

function deliverToPlayer(player: InternalPlayer, payload: Record<string, unknown>) {
  if (player.ws && player.ws.readyState === WebSocket.OPEN) {
    player.ws.send(JSON.stringify(payload));
    return;
  }
  if (player.transport === 'http') {
    enqueueHttpEvent(player, payload);
  }
}

function broadcastRoom(room: InternalRoom, payload: Record<string, unknown>, excludeId?: string) {
  let serialized: string | null = null;
  room.players.forEach((player, id) => {
    if (excludeId && id === excludeId) return;
    if (player.ws && player.ws.readyState === WebSocket.OPEN) {
      if (serialized === null) serialized = JSON.stringify(payload);
      player.ws.send(serialized);
    } else if (player.transport === 'http') {
      enqueueHttpEvent(player, payload);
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

function leaveRoomForPlayer(room: InternalRoom, playerId: string) {
  const leaving = room.players.get(playerId);
  if (!leaving) return;
  if (leaving.disconnectTimer) {
    clearTimeout(leaving.disconnectTimer);
    leaving.disconnectTimer = null;
  }
  room.players.delete(playerId);

  if (room.coop.plate1PlayerId === playerId) room.coop.plate1PlayerId = null;
  if (room.coop.plate2PlayerId === playerId) room.coop.plate2PlayerId = null;

  if (room.players.size === 0) {
    if (room.quiz.timer) {
      clearInterval(room.quiz.timer);
      room.quiz.timer = null;
    }
    rooms.delete(room.code);
  } else {
    if (room.hostId === playerId) {
      const nextHost = room.players.keys().next().value;
      if (nextHost) room.hostId = nextHost;
    }
    addSystemChat(room, `${leaving.name} meninggalkan ruang permainan.`);
    broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) });
  }
}

function joinOrCreateRoom(opts: {
  mode: 'create' | 'join';
  code?: string;
  playerId: string;
  msg: Record<string, unknown>;
  ws: WebSocket | null;
  transport: 'ws' | 'http';
}): { ok: true; room: InternalRoom; player: InternalPlayer; state: RoomStateSnapshot } | { ok: false; status: number; message: string } {
  const playerName = sanitizeText(opts.msg.name, 20) || 'Petualang';
  const kp = Math.max(0, Number(opts.msg.kp) || 0);
  const level = Math.max(1, Number(opts.msg.level) || 1);
  const cosmetics = sanitizeCosmetics(opts.msg.cosmetics);

  let room: InternalRoom | undefined;
  if (opts.mode === 'create') {
    const code = generateRoomCode();
    room = {
      code,
      hostId: opts.playerId,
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
    const code = sanitizeText(opts.code, 10).toUpperCase();
    room = rooms.get(code);
    if (!room) {
      return {
        ok: false,
        status: 404,
        message: `Ruangan "${code}" tidak ditemukan. Periksa kembali kodenya.`,
      };
    }
    if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
      return {
        ok: false,
        status: 409,
        message: 'Ruangan sudah penuh (maksimal 8 pemain).',
      };
    }
  }

  const now = Date.now();
  const newPlayer: InternalPlayer = {
    id: opts.playerId,
    name: playerName,
    x: Number(opts.msg.x) || 0,
    y: Number(opts.msg.y) || 2,
    z: Number(opts.msg.z) || 38,
    yaw: Number(opts.msg.yaw) || 0,
    anim: 'idle',
    regionId: (opts.msg.regionId as RegionId) || 'alun_alun',
    kp,
    level,
    cosmetics,
    onCoopPlate: null,
    ws: opts.ws,
    transport: opts.transport,
    token: generateId('tk'),
    pendingEvents: [],
    lastSeen: now,
    lastHttpPoll: now,
    isAlive: true,
    disconnectTimer: null,
  };

  room.players.set(opts.playerId, newPlayer);

  let totalKp = 0;
  room.players.forEach((p) => (totalKp += p.kp));
  room.teamKp = totalKp;

  const state = createRoomSnapshot(room);
  addSystemChat(room, `${playerName} bergabung ke Knowledge Island!`);
  broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) }, opts.playerId);

  return { ok: true, room, player: newPlayer, state };
}

function processPlayerMove(room: InternalRoom, player: InternalPlayer, msg: Record<string, unknown>) {
  player.x = Number(msg.x) || 0;
  player.y = Number(msg.y) || 0;
  player.z = Number(msg.z) || 0;
  player.yaw = Number(msg.yaw) || 0;
  player.anim = (msg.anim as RemotePlayerState['anim']) || 'idle';
  player.regionId = (msg.regionId as RegionId) || 'alun_alun';
  const plate = msg.onCoopPlate === 1 || msg.onCoopPlate === 2 ? msg.onCoopPlate : null;
  player.onCoopPlate = plate;
  player.lastSeen = Date.now();

  let plateChanged = false;
  if (plate === 1 && room.coop.plate1PlayerId !== player.id) {
    room.coop.plate1PlayerId = player.id;
    plateChanged = true;
  } else if (plate !== 1 && room.coop.plate1PlayerId === player.id) {
    room.coop.plate1PlayerId = null;
    plateChanged = true;
  }
  if (plate === 2 && room.coop.plate2PlayerId !== player.id) {
    room.coop.plate2PlayerId = player.id;
    plateChanged = true;
  } else if (plate !== 2 && room.coop.plate2PlayerId === player.id) {
    room.coop.plate2PlayerId = null;
    plateChanged = true;
  }

  if (
    room.coop.plate1PlayerId &&
    room.coop.plate2PlayerId &&
    room.coop.plate1PlayerId !== room.coop.plate2PlayerId &&
    !room.coop.active
  ) {
    room.coop.active = true;
    room.coop.completed = false;
    room.coop.solvedBy.clear();
    addSystemChat(
      room,
      'Dua petualang berdiri di Pilar Kerja Sama! Tantangan Kelompok kini terbuka!'
    );
    broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) });
  } else if (plateChanged) {
    broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) });
  }

  broadcastRoom(
    room,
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
    player.id
  );
}

function processPlayerUpdate(room: InternalRoom, player: InternalPlayer, msg: Record<string, unknown>) {
  player.kp = Math.max(0, Number(msg.kp) || player.kp);
  player.level = Math.max(1, Number(msg.level) || player.level);
  if (msg.cosmetics) {
    player.cosmetics = sanitizeCosmetics(msg.cosmetics, player.cosmetics);
  }
  const nextName = sanitizeText(msg.name, 20);
  if (nextName && nextName !== player.name) {
    const oldName = player.name;
    player.name = nextName;
    const scoreEntry = room.quiz.scores.get(player.id);
    if (scoreEntry) scoreEntry.name = nextName;
    addSystemChat(room, `${oldName} mengganti nama menjadi ${nextName}.`);
  }
  let totalKp = 0;
  room.players.forEach((p) => (totalKp += p.kp));
  room.teamKp = totalKp;
  broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) });
}

function processChatSend(room: InternalRoom, player: InternalPlayer, msg: Record<string, unknown>) {
  const text = sanitizeText(msg.text, 160);
  if (!text) return;
  const entry: ChatMessage = {
    id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    senderId: player.id,
    senderName: player.name,
    text,
    timestamp: Date.now(),
  };
  room.chat.push(entry);
  if (room.chat.length > 40) room.chat.shift();
  broadcastRoom(room, { type: 'chat:message', message: entry });
}

function processCoopStart(room: InternalRoom, player: InternalPlayer) {
  if (room.players.size < 2) {
    deliverToPlayer(player, {
      type: 'error',
      message: 'Misi Kerja Sama membutuhkan minimal 2 pemain dalam ruangan.',
    });
    return;
  }
  room.coop.active = true;
  room.coop.completed = false;
  room.coop.solvedBy.clear();
  room.coop.puzzleIndex = (room.coop.puzzleIndex + 1) % COOP_PUZZLES.length;
  addSystemChat(room, `${player.name} memulai Tantangan Kerja Sama Kelompok!`);
  broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) });
}

function processCoopAnswer(room: InternalRoom, player: InternalPlayer, msg: Record<string, unknown>) {
  if (!room.coop.active || room.coop.completed) return;
  const puzzle = COOP_PUZZLES[room.coop.puzzleIndex % COOP_PUZZLES.length];
  const answerIdx = Number(msg.answerIndex);
  if (answerIdx === puzzle.correctIndex) {
    room.coop.solvedBy.add(player.id);
    const needed = Math.min(2, room.players.size);
    if (room.coop.solvedBy.size >= needed) {
      room.coop.completed = true;
      room.coop.active = false;
      room.teamKp += 40;
      addSystemChat(
        room,
        'Hebat! Misi Kerja Sama berhasil diselesaikan bersama! (+25 KP & +80 XP untuk tim)'
      );
      broadcastRoom(room, { type: 'coop:reward', kpBonus: 25, xpBonus: 80 });
    }
    broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) });
  } else {
    deliverToPlayer(player, {
      type: 'coop:wrong',
      explanation: puzzle.explanation,
    });
  }
}

function processQuizStart(room: InternalRoom, player: InternalPlayer) {
  if (room.hostId !== player.id) {
    deliverToPlayer(player, {
      type: 'error',
      message: 'Hanya pembuat ruangan yang dapat memulai Kuis Cepat.',
    });
    return;
  }
  const shuffled = [...MULTIPLAYER_QUIZ_DECK].sort(() => Math.random() - 0.5).slice(0, 3);
  room.quiz.active = true;
  room.quiz.finished = false;
  room.quiz.round = 1;
  room.quiz.totalRounds = shuffled.length;
  room.quiz.questions = shuffled;
  room.quiz.timeLeft = 15;
  room.quiz.lastExplanation = null;
  room.quiz.scores.clear();
  room.players.forEach((p, pid) => {
    room.quiz.scores.set(pid, { name: p.name, score: 0, answeredRound: 0 });
  });
  addSystemChat(room, 'Kuis Cepat Pulau dimulai! Bersiaplah menjawab 3 ronde soal!');
  broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) });
  startQuizTimer(room);
}

function processQuizAnswer(room: InternalRoom, player: InternalPlayer, msg: Record<string, unknown>) {
  if (!room.quiz.active) return;
  const round = room.quiz.round;
  const scoreEntry = room.quiz.scores.get(player.id) || {
    name: player.name,
    score: 0,
    answeredRound: 0,
  };
  if (scoreEntry.answeredRound >= round) return;

  const q = room.quiz.questions[round - 1];
  const answerIndex = Number(msg.answerIndex);
  scoreEntry.answeredRound = round;
  const isCorrect = q && answerIndex === q.correctIndex;
  if (isCorrect) {
    const pts = 100 + Math.max(0, room.quiz.timeLeft) * 5;
    scoreEntry.score += pts;
  }
  room.quiz.scores.set(player.id, scoreEntry);
  deliverToPlayer(player, {
    type: 'quiz:feedback',
    correct: Boolean(isCorrect),
    explanation: q?.explanation || '',
  });
  broadcastRoom(room, { type: 'room:state', state: createRoomSnapshot(room) });
}

function authHttpPlayer(
  body: Record<string, unknown>
): { room: InternalRoom; player: InternalPlayer } | null {
  const code = sanitizeText(body.roomCode, 10).toUpperCase();
  const playerId = sanitizeText(body.playerId, 64);
  const token = sanitizeText(body.token, 64);
  if (!code || !playerId || !token) return null;
  const room = rooms.get(code);
  if (!room) return null;
  const player = room.players.get(playerId);
  if (!player || player.token !== token) return null;
  player.lastHttpPoll = Date.now();
  player.lastSeen = Date.now();
  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }
  return { room, player };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: 'ok', rooms: rooms.size, transport: 'ws+http' });
  });

  // HTTP Multiplayer API (Seamless fallback when WebSockets are blocked by proxies/iframes/firewalls)
  app.post('/api/mp/create', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const playerId = generateId('p');
    const result = joinOrCreateRoom({
      mode: 'create',
      playerId,
      msg: body,
      ws: null,
      transport: 'http',
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.message });
      return;
    }
    res.json({
      ok: true,
      playerId: result.player.id,
      token: result.player.token,
      state: result.state,
    });
  });

  app.post('/api/mp/join', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const playerId = generateId('p');
    const result = joinOrCreateRoom({
      mode: 'join',
      code: String(body.code || ''),
      playerId,
      msg: body,
      ws: null,
      transport: 'http',
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.message });
      return;
    }
    res.json({
      ok: true,
      playerId: result.player.id,
      token: result.player.token,
      state: result.state,
    });
  });

  app.post('/api/mp/poll', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const auth = authHttpPlayer(body);
    if (!auth) {
      res.status(404).json({ error: 'Sesi ruangan berakhir atau tidak ditemukan.' });
      return;
    }
    const { room, player } = auth;
    // If a WS client fell back to HTTP mid-session, ensure transport reflects HTTP
    if (player.transport !== 'http') {
      player.transport = 'http';
      player.ws = null;
    }

    if (body.move && typeof body.move === 'object') {
      processPlayerMove(room, player, body.move as Record<string, unknown>);
    }

    const events = player.pendingEvents.splice(0, player.pendingEvents.length);
    res.json({
      ok: true,
      events,
      ...(body.includeState ? { state: createRoomSnapshot(room) } : {}),
    });
  });

  app.post('/api/mp/action', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const auth = authHttpPlayer(body);
    if (!auth) {
      res.status(404).json({ error: 'Sesi ruangan berakhir atau tidak ditemukan.' });
      return;
    }
    const { room, player } = auth;
    const type = String(body.type || '');

    if (type === 'room:leave') {
      leaveRoomForPlayer(room, player.id);
      res.json({ ok: true, left: true, events: [] });
      return;
    }
    if (type === 'player:move') processPlayerMove(room, player, body);
    else if (type === 'player:update') processPlayerUpdate(room, player, body);
    else if (type === 'chat:send') processChatSend(room, player, body);
    else if (type === 'coop:start') processCoopStart(room, player);
    else if (type === 'coop:answer') processCoopAnswer(room, player, body);
    else if (type === 'quiz:start') processQuizStart(room, player);
    else if (type === 'quiz:answer') processQuizAnswer(room, player, body);

    const events = player.pendingEvents.splice(0, player.pendingEvents.length);
    res.json({ ok: true, events });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    let pathname = '/';
    try {
      pathname = new URL(request.url || '/', 'http://localhost').pathname;
    } catch {
      pathname = '/';
    }
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('error', (err) => {
    console.error('WebSocketServer error:', err);
  });

  const heartbeatInterval = setInterval(() => {
    const now = Date.now();
    wss.clients.forEach((client) => {
      const sock = client as WebSocket & { isAlive?: boolean };
      if (sock.isAlive === false) {
        sock.terminate();
        return;
      }
      sock.isAlive = false;
      sock.ping();
    });

    // Reap stale HTTP-polling players if tab closed without explicit leave
    rooms.forEach((room) => {
      const staleIds: string[] = [];
      room.players.forEach((p, pid) => {
        if (p.transport === 'http' && now - p.lastHttpPoll > HTTP_PLAYER_TIMEOUT_MS) {
          staleIds.push(pid);
        }
      });
      for (const pid of staleIds) {
        leaveRoomForPlayer(room, pid);
      }
    });
  }, 5000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  wss.on('connection', (ws) => {
    const sock = ws as WebSocket & { isAlive?: boolean };
    sock.isAlive = true;
    ws.on('pong', () => {
      sock.isAlive = true;
    });

    const playerId = generateId('p');
    let currentRoom: InternalRoom | null = null;

    const send = (data: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(data));
      }
    };

    const leaveCurrentRoom = () => {
      if (!currentRoom) return;
      leaveRoomForPlayer(currentRoom, playerId);
      currentRoom = null;
    };

    ws.on('message', (raw) => {
      sock.isAlive = true;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'ping') {
        send({ type: 'pong' });
        return;
      }

      if (type === 'room:create' || type === 'room:join') {
        if (type === 'room:create') leaveCurrentRoom();
        const result = joinOrCreateRoom({
          mode: type === 'room:create' ? 'create' : 'join',
          code: String(msg.code || ''),
          playerId,
          msg,
          ws,
          transport: 'ws',
        });
        if (!result.ok) {
          send({ type: 'error', message: result.message });
          return;
        }
        if (type === 'room:join' && currentRoom && currentRoom !== result.room) {
          leaveCurrentRoom();
        }
        currentRoom = result.room;
        send({
          type: 'room:joined',
          playerId: result.player.id,
          token: result.player.token,
          state: result.state,
        });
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

      if (type === 'player:move') processPlayerMove(currentRoom, player, msg);
      else if (type === 'player:update') processPlayerUpdate(currentRoom, player, msg);
      else if (type === 'chat:send') processChatSend(currentRoom, player, msg);
      else if (type === 'coop:start') processCoopStart(currentRoom, player);
      else if (type === 'coop:answer') processCoopAnswer(currentRoom, player, msg);
      else if (type === 'quiz:start') processQuizStart(currentRoom, player);
      else if (type === 'quiz:answer') processQuizAnswer(currentRoom, player, msg);
    });

    const scheduleGraceLeave = () => {
      if (!currentRoom) return;
      const room = currentRoom;
      const p = room.players.get(playerId);
      currentRoom = null;
      if (!p || p.transport !== 'ws') return;
      if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
      p.ws = null;
      p.disconnectTimer = setTimeout(() => {
        if (p.transport === 'ws' && !p.ws) {
          leaveRoomForPlayer(room, playerId);
        }
      }, 8000);
    };

    ws.on('close', scheduleGraceLeave);

    ws.on('error', scheduleGraceLeave);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: {
          server,
          path: '/__vite_hmr',
        },
      },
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
