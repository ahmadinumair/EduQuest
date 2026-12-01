import { MULTIPLAYER_QUIZ_DECK } from '../data/knowledgeData';
import type {
  ChatMessage,
  PlayerCosmetics,
  QuizQuestion,
  RegionId,
  RemotePlayerState,
  RoomStateSnapshot,
} from '../types/game';
import { MqttWsClient } from './mqttWebSocket';

const BROKER_URLS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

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

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function sanitizeCosmetics(raw: unknown, fallback?: PlayerCosmetics): PlayerCosmetics {
  const base = fallback || { hat: 'petualang', outfit: 'biru_samudra' };
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const hat = typeof obj.hat === 'string' && VALID_HATS.has(obj.hat) ? obj.hat : base.hat;
  const outfit =
    typeof obj.outfit === 'string' && VALID_OUTFITS.has(obj.outfit) ? obj.outfit : base.outfit;
  return { hat: hat as PlayerCosmetics['hat'], outfit: outfit as PlayerCosmetics['outfit'] };
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface RelayProfilePayload {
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

interface HostRoomInternal {
  code: string;
  hostId: string;
  teamKp: number;
  players: Map<string, RemotePlayerState & { lastSeen: number }>;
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
  };
}

export class CloudRelaySession {
  private client: MqttWsClient | null = null;
  private bc: BroadcastChannel | null = null;
  private roomCode = '';
  private playerId = '';
  private isHost = false;
  private hostRoom: HostRoomInternal | null = null;
  private quizTimer: number | null = null;
  private reaperTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private onEvent: (ev: Record<string, unknown>) => void;
  private onDisconnect: () => void;

  constructor(opts: {
    onEvent: (ev: Record<string, unknown>) => void;
    onDisconnect: () => void;
  }) {
    this.onEvent = opts.onEvent;
    this.onDisconnect = opts.onDisconnect;
  }

  private reqTopic(code: string) {
    return `eduquest/ki/v2/${code}/req`;
  }

  private resTopic(code: string) {
    return `eduquest/ki/v2/${code}/res`;
  }

  private async connectAnyBroker(): Promise<MqttWsClient> {
    let lastErr: unknown = null;
    for (const url of BROKER_URLS) {
      const client = new MqttWsClient({
        onMessage: (_topic, payload) => {
          this.handleIncomingRaw(payload);
        },
        onClose: () => {
          this.onDisconnect();
        },
      });
      try {
        await client.connect(url, `eq_${Math.random().toString(36).slice(2, 10)}`, 3800);
        return client;
      } catch (err) {
        lastErr = err;
        client.close();
      }
    }
    throw lastErr || new Error('Relay brokers unreachable');
  }

  private setupBroadcastChannel(code: string) {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.bc = new BroadcastChannel(`eduquest_ki_v2_${code}`);
      this.bc.onmessage = (ev) => {
        if (typeof ev.data === 'string') {
          this.handleIncomingRaw(ev.data);
        }
      };
    } catch {
      this.bc = null;
    }
  }

  private publishToTopic(topic: string, payload: Record<string, unknown>) {
    const raw = JSON.stringify(payload);
    this.client?.publish(topic, raw);
    this.bc?.postMessage(raw);
  }

  private emitToSelf(payload: Record<string, unknown>) {
    this.onEvent(payload);
  }

  private broadcastRes(payload: Record<string, unknown>, skipHostSelf = false) {
    if (!this.roomCode) return;
    this.publishToTopic(this.resTopic(this.roomCode), payload);
    if (!skipHostSelf) {
      this.emitToSelf(payload);
    }
  }

  async createRoom(profile: RelayProfilePayload): Promise<void> {
    this.close();
    const client = await this.connectAnyBroker();
    this.client = client;

    const code = generateRoomCode();
    const myId = generateId('p');
    this.roomCode = code;
    this.playerId = myId;
    this.isHost = true;

    this.setupBroadcastChannel(code);
    await client.subscribe(this.reqTopic(code));

    const cleanName = sanitizeText(profile.name, 20) || 'Petualang';
    const kp = Math.max(0, Number(profile.kp) || 0);
    const level = Math.max(1, Number(profile.level) || 1);
    const cosmetics = sanitizeCosmetics(profile.cosmetics);

    const hostPlayer: RemotePlayerState & { lastSeen: number } = {
      id: myId,
      name: cleanName,
      x: Number(profile.x) || 0,
      y: Number(profile.y) || 2,
      z: Number(profile.z) || 38,
      yaw: Number(profile.yaw) || 0,
      anim: 'idle',
      regionId: profile.regionId || 'alun_alun',
      kp,
      level,
      cosmetics,
      onCoopPlate: null,
      lastSeen: Date.now(),
    };

    const room: HostRoomInternal = {
      code,
      hostId: myId,
      teamKp: kp,
      players: new Map([[myId, hostPlayer]]),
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
      },
    };
    this.hostRoom = room;
    this.startHostLoops();

    this.emitToSelf({
      type: 'room:joined',
      playerId: myId,
      state: this.createSnapshot(room),
    });
    this.addHostSystemChat(`${cleanName} membuat ruang permainan baru!`);
  }

  async joinRoom(codeRaw: string, profile: RelayProfilePayload): Promise<void> {
    this.close();
    const code = codeRaw.trim().toUpperCase();
    const client = await this.connectAnyBroker();
    this.client = client;

    const myId = generateId('p');
    this.roomCode = code;
    this.playerId = myId;
    this.isHost = false;

    this.setupBroadcastChannel(code);
    await client.subscribe(this.resTopic(code));

    return new Promise((resolve, reject) => {
      let settled = false;
      const origOnEvent = this.onEvent;

      const finishJoin = (ok: boolean, errMsg?: string) => {
        if (settled) return;
        settled = true;
        globalThis.clearTimeout(timeoutTimer);
        globalThis.clearTimeout(retryTimer);
        this.onEvent = origOnEvent;
        if (ok) {
          this.startGuestHeartbeat();
          resolve();
        } else {
          this.close();
          reject(new Error(errMsg || `Ruangan "${code}" tidak ditemukan atau tuan rumah sedang offline.`));
        }
      };

      this.onEvent = (ev) => {
        if (ev.type === 'room:joined' && (!ev.targetId || ev.targetId === myId)) {
          origOnEvent(ev);
          finishJoin(true);
          return;
        }
        if (ev.type === 'error' && (!ev.targetId || ev.targetId === myId)) {
          finishJoin(false, String(ev.message || 'Gagal bergabung ke ruangan.'));
          return;
        }
        origOnEvent(ev);
      };

      const sendJoinReq = () => {
        this.publishToTopic(this.reqTopic(code), {
          type: 'room:join',
          playerId: myId,
          ...profile,
        });
      };

      sendJoinReq();
      const retryTimer = globalThis.setTimeout(sendJoinReq, 1400);
      const timeoutTimer = globalThis.setTimeout(() => {
        finishJoin(false, `Ruangan "${code}" tidak ditemukan atau tuan rumah sedang offline.`);
      }, 4500);
    });
  }

  sendAction(payload: Record<string, unknown>) {
    if (!this.roomCode || !this.playerId) return;
    if (this.isHost) {
      this.processHostMessage({ ...payload, playerId: this.playerId });
    } else {
      this.publishToTopic(this.reqTopic(this.roomCode), {
        ...payload,
        playerId: this.playerId,
      });
    }
  }

  leaveRoom() {
    if (this.roomCode && this.playerId) {
      if (this.isHost && this.hostRoom) {
        const otherIds = Array.from(this.hostRoom.players.keys()).filter((id) => id !== this.playerId);
        if (otherIds.length > 0) {
          const nextHostId = otherIds[0];
          this.removeHostPlayer(this.playerId);
          this.hostRoom.hostId = nextHostId;
          this.broadcastRes(
            {
              type: 'relay:host-handoff',
              newHostId: nextHostId,
              snapshot: this.createSnapshot(this.hostRoom),
              quizQuestions: this.hostRoom.quiz.questions,
              puzzleIndex: this.hostRoom.coop.puzzleIndex,
              solvedBy: Array.from(this.hostRoom.coop.solvedBy),
            },
            true
          );
        }
      } else {
        this.publishToTopic(this.reqTopic(this.roomCode), {
          type: 'room:leave',
          playerId: this.playerId,
        });
      }
    }
    this.close();
  }

  close() {
    if (this.quizTimer !== null) {
      globalThis.clearInterval(this.quizTimer);
      this.quizTimer = null;
    }
    if (this.reaperTimer !== null) {
      globalThis.clearInterval(this.reaperTimer);
      this.reaperTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      globalThis.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // ignore
      }
      this.bc = null;
    }
    if (this.client) {
      this.client.close();
      this.client = null;
    }
    this.hostRoom = null;
    this.roomCode = '';
    this.playerId = '';
    this.isHost = false;
  }

  private handleIncomingRaw(raw: string) {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (this.isHost) {
      this.processHostMessage(msg);
      return;
    }

    // Guest handling messages from host
    const targetId = msg.targetId ? String(msg.targetId) : null;
    if (targetId && targetId !== this.playerId) return;

    if (msg.type === 'relay:host-handoff') {
      if (msg.newHostId === this.playerId && msg.snapshot) {
        this.promoteSelfToHost(msg);
      }
      return;
    }

    this.emitToSelf(msg);
  }

  private async promoteSelfToHost(msg: Record<string, unknown>) {
    const snap = msg.snapshot as RoomStateSnapshot;
    const now = Date.now();
    const players = new Map<string, RemotePlayerState & { lastSeen: number }>();
    for (const p of snap.players) {
      players.set(p.id, { ...p, lastSeen: now });
    }
    const scores = new Map<string, { name: string; score: number; answeredRound: number }>();
    Object.entries(snap.quiz.scores || {}).forEach(([k, v]) => scores.set(k, v));

    this.isHost = true;
    if (this.heartbeatTimer !== null) {
      globalThis.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    this.hostRoom = {
      code: snap.code,
      hostId: this.playerId,
      teamKp: snap.teamKp,
      players,
      chat: snap.chat || [],
      coop: {
        active: snap.coop.active,
        plate1PlayerId: null,
        plate2PlayerId: null,
        puzzleIndex: Number(msg.puzzleIndex) || 0,
        solvedBy: new Set(Array.isArray(msg.solvedBy) ? (msg.solvedBy as string[]) : []),
        completed: snap.coop.completed,
      },
      quiz: {
        active: snap.quiz.active,
        round: snap.quiz.round,
        totalRounds: snap.quiz.totalRounds,
        questions: Array.isArray(msg.quizQuestions) ? (msg.quizQuestions as QuizQuestion[]) : [],
        timeLeft: snap.quiz.timeLeft,
        scores,
        finished: snap.quiz.finished,
        lastExplanation: snap.quiz.lastExplanation,
      },
    };

    if (this.client && this.client.isConnected()) {
      await this.client.subscribe(this.reqTopic(snap.code)).catch(() => {});
    }
    this.startHostLoops();
    this.addHostSystemChat('Tuan rumah berganti otomatis. Permainan berlanjut!');
    this.broadcastRes({ type: 'room:state', state: this.createSnapshot(this.hostRoom) });
  }

  private startGuestHeartbeat() {
    if (this.heartbeatTimer !== null) globalThis.clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = globalThis.setInterval(() => {
      if (this.roomCode && this.playerId && !this.isHost) {
        this.publishToTopic(this.reqTopic(this.roomCode), {
          type: 'heartbeat',
          playerId: this.playerId,
        });
      }
    }, 4500) as unknown as number;
  }

  private startHostLoops() {
    if (this.reaperTimer !== null) globalThis.clearInterval(this.reaperTimer);
    this.reaperTimer = globalThis.setInterval(() => {
      if (!this.hostRoom) return;
      const now = Date.now();
      const stale: string[] = [];
      this.hostRoom.players.forEach((p, pid) => {
        if (pid !== this.playerId && now - p.lastSeen > 18000) {
          stale.push(pid);
        }
      });
      if (stale.length > 0) {
        for (const pid of stale) this.removeHostPlayer(pid);
        this.broadcastRes({ type: 'room:state', state: this.createSnapshot(this.hostRoom) });
      }
    }, 5000) as unknown as number;
  }

  private createSnapshot(room: HostRoomInternal): RoomStateSnapshot {
    const puzzle = COOP_PUZZLES[room.coop.puzzleIndex % COOP_PUZZLES.length];
    const p1 = room.coop.plate1PlayerId ? room.players.get(room.coop.plate1PlayerId) : null;
    const p2 = room.coop.plate2PlayerId ? room.players.get(room.coop.plate2PlayerId) : null;

    const scoresObj: Record<string, { name: string; score: number; answeredRound: number }> = {};
    room.quiz.scores.forEach((v, k) => {
      scoresObj[k] = v;
    });

    return {
      code: room.code,
      hostId: room.hostId,
      teamKp: room.teamKp,
      players: Array.from(room.players.values()).map(({ lastSeen: _ls, ...rest }) => rest),
      chat: room.chat.slice(-25),
      coop: {
        active: room.coop.active,
        plate1PlayerName: p1 ? p1.name : null,
        plate2PlayerName: p2 ? p2.name : null,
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

  private addHostSystemChat(text: string) {
    const room = this.hostRoom;
    if (!room) return;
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
    this.broadcastRes({ type: 'chat:message', message: entry });
  }

  private removeHostPlayer(pid: string) {
    const room = this.hostRoom;
    if (!room) return;
    const leaving = room.players.get(pid);
    if (!leaving) return;
    room.players.delete(pid);
    if (room.coop.plate1PlayerId === pid) room.coop.plate1PlayerId = null;
    if (room.coop.plate2PlayerId === pid) room.coop.plate2PlayerId = null;
    let totalKp = 0;
    room.players.forEach((p) => (totalKp += p.kp));
    room.teamKp = totalKp;
    this.addHostSystemChat(`${leaving.name} meninggalkan ruang permainan.`);
  }

  private processHostMessage(msg: Record<string, unknown>) {
    const room = this.hostRoom;
    if (!room) return;
    const type = String(msg.type || '');
    const pid = String(msg.playerId || '');
    if (!pid) return;

    if (type === 'room:join') {
      if (room.players.has(pid)) {
        this.broadcastRes(
          { type: 'room:joined', targetId: pid, playerId: pid, state: this.createSnapshot(room) },
          true
        );
        return;
      }
      if (room.players.size >= 8) {
        this.broadcastRes(
          { type: 'error', targetId: pid, message: 'Ruangan sudah penuh (maksimal 8 pemain).' },
          true
        );
        return;
      }
      const cleanName = sanitizeText(msg.name, 20) || 'Petualang';
      const kp = Math.max(0, Number(msg.kp) || 0);
      const level = Math.max(1, Number(msg.level) || 1);
      const cosmetics = sanitizeCosmetics(msg.cosmetics);

      room.players.set(pid, {
        id: pid,
        name: cleanName,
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
        lastSeen: Date.now(),
      });

      let totalKp = 0;
      room.players.forEach((p) => (totalKp += p.kp));
      room.teamKp = totalKp;

      const snap = this.createSnapshot(room);
      this.broadcastRes({ type: 'room:joined', targetId: pid, playerId: pid, state: snap }, true);
      this.addHostSystemChat(`${cleanName} bergabung ke Knowledge Island!`);
      this.broadcastRes({ type: 'room:state', state: this.createSnapshot(room) });
      return;
    }

    const player = room.players.get(pid);
    if (!player) return;
    player.lastSeen = Date.now();

    if (type === 'heartbeat') return;

    if (type === 'room:leave') {
      this.removeHostPlayer(pid);
      this.broadcastRes({ type: 'room:state', state: this.createSnapshot(room) });
      return;
    }

    if (type === 'player:move') {
      player.x = Number(msg.x) || 0;
      player.y = Number(msg.y) || 0;
      player.z = Number(msg.z) || 0;
      player.yaw = Number(msg.yaw) || 0;
      player.anim = (msg.anim as RemotePlayerState['anim']) || 'idle';
      player.regionId = (msg.regionId as RegionId) || 'alun_alun';
      const plate = msg.onCoopPlate === 1 || msg.onCoopPlate === 2 ? msg.onCoopPlate : null;
      player.onCoopPlate = plate;

      let plateChanged = false;
      if (plate === 1 && room.coop.plate1PlayerId !== pid) {
        room.coop.plate1PlayerId = pid;
        plateChanged = true;
      } else if (plate !== 1 && room.coop.plate1PlayerId === pid) {
        room.coop.plate1PlayerId = null;
        plateChanged = true;
      }
      if (plate === 2 && room.coop.plate2PlayerId !== pid) {
        room.coop.plate2PlayerId = pid;
        plateChanged = true;
      } else if (plate !== 2 && room.coop.plate2PlayerId === pid) {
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
        this.addHostSystemChat(
          'Dua petualang berdiri di Pilar Kerja Sama! Tantangan Kelompok kini terbuka!'
        );
        this.broadcastRes({ type: 'room:state', state: this.createSnapshot(room) });
      } else if (plateChanged) {
        this.broadcastRes({ type: 'room:state', state: this.createSnapshot(room) });
      }

      const { lastSeen: _ls, ...publicPlayer } = player;
      this.broadcastRes(
        { type: 'player:moved', player: publicPlayer },
        pid === this.playerId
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
        const scoreEntry = room.quiz.scores.get(pid);
        if (scoreEntry) scoreEntry.name = nextName;
        this.addHostSystemChat(`${oldName} mengganti nama menjadi ${nextName}.`);
      }
      let totalKp = 0;
      room.players.forEach((p) => (totalKp += p.kp));
      room.teamKp = totalKp;
      this.broadcastRes({ type: 'room:state', state: this.createSnapshot(room) });
      return;
    }

    if (type === 'chat:send') {
      const text = sanitizeText(msg.text, 160);
      if (!text) return;
      const entry: ChatMessage = {
        id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        senderId: pid,
        senderName: player.name,
        text,
        timestamp: Date.now(),
      };
      room.chat.push(entry);
      if (room.chat.length > 40) room.chat.shift();
      this.broadcastRes({ type: 'chat:message', message: entry });
      return;
    }

    if (type === 'coop:start') {
      if (room.players.size < 2) {
        const payload = {
          type: 'error',
          targetId: pid,
          message: 'Misi Kerja Sama membutuhkan minimal 2 pemain dalam ruangan.',
        };
        if (pid === this.playerId) this.emitToSelf(payload);
        else this.broadcastRes(payload, true);
        return;
      }
      room.coop.active = true;
      room.coop.completed = false;
      room.coop.solvedBy.clear();
      room.coop.puzzleIndex = (room.coop.puzzleIndex + 1) % COOP_PUZZLES.length;
      this.addHostSystemChat(`${player.name} memulai Tantangan Kerja Sama Kelompok!`);
      this.broadcastRes({ type: 'room:state', state: this.createSnapshot(room) });
      return;
    }

    if (type === 'coop:answer') {
      if (!room.coop.active || room.coop.completed) return;
      const puzzle = COOP_PUZZLES[room.coop.puzzleIndex % COOP_PUZZLES.length];
      const answerIdx = Number(msg.answerIndex);
      if (answerIdx === puzzle.correctIndex) {
        room.coop.solvedBy.add(pid);
        const needed = Math.min(2, room.players.size);
        if (room.coop.solvedBy.size >= needed) {
          room.coop.completed = true;
          room.coop.active = false;
          room.teamKp += 40;
          this.addHostSystemChat(
            'Hebat! Misi Kerja Sama berhasil diselesaikan bersama! (+25 KP & +80 XP untuk tim)'
          );
          this.broadcastRes({ type: 'coop:reward', kpBonus: 25, xpBonus: 80 });
        }
        this.broadcastRes({ type: 'room:state', state: this.createSnapshot(room) });
      } else {
        const wrongPayload = { type: 'coop:wrong', targetId: pid, explanation: puzzle.explanation };
        if (pid === this.playerId) this.emitToSelf(wrongPayload);
        else this.broadcastRes(wrongPayload, true);
      }
      return;
    }

    if (type === 'quiz:start') {
      if (room.hostId !== pid) {
        const errPayload = {
          type: 'error',
          targetId: pid,
          message: 'Hanya pembuat ruangan yang dapat memulai Kuis Cepat.',
        };
        if (pid === this.playerId) this.emitToSelf(errPayload);
        else this.broadcastRes(errPayload, true);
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
      room.players.forEach((p, k) => {
        room.quiz.scores.set(k, { name: p.name, score: 0, answeredRound: 0 });
      });
      this.addHostSystemChat('Kuis Cepat Pulau dimulai! Bersiaplah menjawab 3 ronde soal!');
      this.broadcastRes({ type: 'room:state', state: this.createSnapshot(room) });
      this.startHostQuizTimer();
      return;
    }

    if (type === 'quiz:answer') {
      if (!room.quiz.active) return;
      const round = room.quiz.round;
      const entry = room.quiz.scores.get(pid) || {
        name: player.name,
        score: 0,
        answeredRound: 0,
      };
      if (entry.answeredRound >= round) return;
      const q = room.quiz.questions[round - 1];
      const answerIndex = Number(msg.answerIndex);
      entry.answeredRound = round;
      const isCorrect = q && answerIndex === q.correctIndex;
      if (isCorrect) {
        entry.score += 100 + Math.max(0, room.quiz.timeLeft) * 5;
      }
      room.quiz.scores.set(pid, entry);
      const fbPayload = {
        type: 'quiz:feedback',
        targetId: pid,
        correct: Boolean(isCorrect),
        explanation: q?.explanation || '',
      };
      if (pid === this.playerId) this.emitToSelf(fbPayload);
      else this.broadcastRes(fbPayload, true);
      this.broadcastRes({ type: 'room:state', state: this.createSnapshot(room) });
    }
  }

  private startHostQuizTimer() {
    if (this.quizTimer !== null) globalThis.clearInterval(this.quizTimer);
    this.quizTimer = globalThis.setInterval(() => {
      const room = this.hostRoom;
      if (!room || !room.quiz.active) {
        if (this.quizTimer !== null) {
          globalThis.clearInterval(this.quizTimer);
          this.quizTimer = null;
        }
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
          if (this.quizTimer !== null) {
            globalThis.clearInterval(this.quizTimer);
            this.quizTimer = null;
          }
          this.addHostSystemChat(
            'Kuis Cepat Pulau selesai! Cek papan peringkat untuk melihat pemenangnya.'
          );
          this.broadcastRes({ type: 'room:state', state: this.createSnapshot(room) });
        } else {
          room.quiz.round += 1;
          room.quiz.timeLeft = 15;
          this.broadcastRes({ type: 'room:state', state: this.createSnapshot(room) });
        }
      } else {
        this.broadcastRes({ type: 'quiz:tick', timeLeft: room.quiz.timeLeft });
      }
    }, 1000) as unknown as number;
  }
}
