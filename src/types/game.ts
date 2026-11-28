export type RegionId =
  | 'alun_alun'
  | 'hutan_pengetahuan'
  | 'kota_matematika'
  | 'desa_bahasa'
  | 'museum_sejarah'
  | 'puncak_kebijaksanaan';

export type QuestDifficulty = 'Pemula' | 'Menengah' | 'Mahir';

export type WeatherType = 'cerah' | 'kabut_pagi' | 'hujan_ringan';
export type WeatherMode = 'auto' | WeatherType;

export type DayPhase = 'fajar' | 'siang' | 'senja' | 'malam';
export type TimeMode = 'auto' | DayPhase;

export type HatId = 'petualang' | 'penjaga_hutan' | 'kacamata_ilmuwan' | 'baret_seniman' | 'mahkota_cendekia';
export type OutfitColorId = 'biru_samudra' | 'hijau_rimba' | 'emas_surya' | 'merah_nusantara' | 'ungu_galaksi';

export interface PlayerCosmetics {
  hat: HatId;
  outfit: OutfitColorId;
}

export interface RegionInfo {
  id: RegionId;
  name: string;
  subtitle: string;
  subject: string;
  description: string;
  requiredKp: number;
  center: { x: number; z: number };
  radius: number;
  gatePos?: { x: number; z: number; rotY: number };
  accentColor: string;
}

export type ChallengeStep =
  | {
      type: 'sequence';
      id: string;
      prompt: string;
      hint: string;
      items: { id: string; label: string; detail: string }[];
      correctOrder: string[];
      explanation: string;
      kpReward: number;
    }
  | {
      type: 'multiple_choice';
      id: string;
      prompt: string;
      hint: string;
      options: string[];
      correctIndex: number;
      explanation: string;
      kpReward: number;
    }
  | {
      type: 'fraction_balance';
      id: string;
      prompt: string;
      hint: string;
      targetNumerator: number;
      targetDenominator: number;
      availableBlocks: { id: string; label: string; value: number }[];
      explanation: string;
      kpReward: number;
    }
  | {
      type: 'sentence_builder';
      id: string;
      prompt: string;
      hint: string;
      words: string[];
      correctSentence: string;
      explanation: string;
      kpReward: number;
    };

export interface QuestDefinition {
  id: string;
  regionId: RegionId;
  npcId: string;
  npcName: string;
  npcRole: string;
  title: string;
  difficulty: QuestDifficulty;
  introDialogue: string;
  completionDialogue: string;
  xpReward: number;
  kpReward: number;
  badgeId?: string;
  unlockHat?: HatId;
  unlockOutfit?: OutfitColorId;
  steps: ChallengeStep[];
}

export interface NpcDefinition {
  id: string;
  name: string;
  role: string;
  regionId: RegionId;
  position: { x: number; z: number };
  rotY: number;
  outfitColor: string;
  hat: HatId;
  questId: string;
  greeting: string;
}

export interface ClueCrystalDefinition {
  id: string;
  regionId: RegionId;
  title: string;
  category: string;
  position: { x: number; z: number };
  fact: string;
  kpReward: number;
  xpReward: number;
}

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  regionId: RegionId;
}

export interface CosmeticItem {
  id: HatId | OutfitColorId;
  category: 'hat' | 'outfit';
  name: string;
  description: string;
  colorHex?: string;
  unlockRequirement: string;
}

export interface PlayerProgress {
  name: string;
  xp: number;
  kp: number;
  level: number;
  completedQuests: string[];
  collectedClues: string[];
  unlockedBadges: string[];
  unlockedHats: HatId[];
  unlockedOutfits: OutfitColorId[];
  cosmetics: PlayerCosmetics;
  coopCompleted: number;
  quizWins: number;
}

// Multiplayer protocol types
export interface RemotePlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: 'idle' | 'walk' | 'run' | 'jump';
  regionId: RegionId;
  kp: number;
  level: number;
  cosmetics: PlayerCosmetics;
  onCoopPlate?: number | null;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface QuizQuestion {
  id: string;
  category: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CoopSessionState {
  active: boolean;
  plate1PlayerName: string | null;
  plate2PlayerName: string | null;
  puzzlePrompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  solvedBy: string[];
  completed: boolean;
}

export interface RoomStateSnapshot {
  code: string;
  hostId: string;
  teamKp: number;
  players: RemotePlayerState[];
  chat: ChatMessage[];
  coop: CoopSessionState;
  quiz: {
    active: boolean;
    round: number;
    totalRounds: number;
    question: QuizQuestion | null;
    timeLeft: number;
    scores: Record<string, { name: string; score: number; answeredRound: number }>;
    finished: boolean;
    lastExplanation: string | null;
  };
}
