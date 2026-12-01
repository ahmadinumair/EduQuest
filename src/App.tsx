import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClueModal } from './components/ClueModal';
import { HudOverlay } from './components/HudOverlay';
import { MissionsMapModal } from './components/MissionsMapModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { ProfileModal } from './components/ProfileModal';
import { QuestModal } from './components/QuestModal';
import { SettingsModal } from './components/SettingsModal';
import { StartOverlay } from './components/StartOverlay';
import { CLUE_CRYSTALS, getLevelFromXp, QUESTS, REGIONS } from './data/knowledgeData';
import { soundEngine } from './game/audio';
import { IslandEngine } from './game/IslandEngine';
import type { InteractableTarget } from './game/worldBuilder';
import { useMultiplayer } from './multiplayer/useMultiplayer';
import type {
  ClueCrystalDefinition,
  DayPhase,
  PlayerCosmetics,
  PlayerProgress,
  QuestDefinition,
  RegionId,
  TimeMode,
  WeatherMode,
  WeatherType,
} from './types/game';

const STORAGE_KEY = 'eduquest_knowledge_island_v1';

const DEFAULT_PROGRESS: PlayerProgress = {
  name: 'Petualang',
  xp: 0,
  kp: 0,
  level: 1,
  completedQuests: [],
  collectedClues: [],
  unlockedBadges: [],
  unlockedHats: ['petualang'],
  unlockedOutfits: ['biru_samudra'],
  cosmetics: { hat: 'petualang', outfit: 'biru_samudra' },
  coopCompleted: 0,
  quizWins: 0,
};

function loadSavedProgress(): { progress: PlayerProgress; hasSaved: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { progress: DEFAULT_PROGRESS, hasSaved: false };
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      progress: {
        ...DEFAULT_PROGRESS,
        ...parsed,
        cosmetics: {
          ...DEFAULT_PROGRESS.cosmetics,
          ...(parsed.cosmetics || {}),
        },
      },
      hasSaved: true,
    };
  } catch {
    return { progress: DEFAULT_PROGRESS, hasSaved: false };
  }
}

export default function App() {
  const initial = useMemo(() => loadSavedProgress(), []);
  const [progress, setProgress] = useState<PlayerProgress>(initial.progress);
  const [started, setStarted] = useState(false);

  const [activeModal, setActiveModal] = useState<
    null | 'missions' | 'profile' | 'multiplayer' | 'settings'
  >(null);
  const [activeQuest, setActiveQuest] = useState<QuestDefinition | null>(null);
  const [activeClue, setActiveClue] = useState<ClueCrystalDefinition | null>(null);

  const [currentRegionId, setCurrentRegionId] = useState<RegionId>('alun_alun');
  const [playerPos, setPlayerPos] = useState({ x: 0, y: 2.2, z: 38, yaw: Math.PI });
  const [nearbyTarget, setNearbyTarget] = useState<InteractableTarget | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.5);
  const [sensitivity, setSensitivity] = useState(1.0);
  const [weather, setWeather] = useState<WeatherType>('cerah');
  const [weatherMode, setWeatherMode] = useState<WeatherMode>('auto');
  const [dayPhase, setDayPhase] = useState<DayPhase>('siang');
  const [clockText, setClockText] = useState<string>('08:38');
  const [timeMode, setTimeMode] = useState<TimeMode>('auto');

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<IslandEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  // Cleanup toast timer on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Save progress to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // ignore storage quota
    }
  }, [progress]);

  const unlockedRegions = useMemo(() => {
    const set = new Set<RegionId>();
    for (const r of REGIONS) {
      if (progress.kp >= r.requiredKp) {
        set.add(r.id);
      }
    }
    return set;
  }, [progress.kp]);

  const handleCoopReward = useCallback(
    (kpBonus: number, xpBonus: number) => {
      soundEngine.playUnlock();
      setProgress((prev) => {
        const nextXp = prev.xp + xpBonus;
        const nextKp = prev.kp + kpBonus;
        const lvl = getLevelFromXp(nextXp).level;
        const badges = prev.unlockedBadges.includes('badge_kolaborator')
          ? prev.unlockedBadges
          : [...prev.unlockedBadges, 'badge_kolaborator'];
        return {
          ...prev,
          xp: nextXp,
          kp: nextKp,
          level: lvl,
          unlockedBadges: badges,
          coopCompleted: prev.coopCompleted + 1,
        };
      });
      showToast(`Misi Kerja Sama Selesai! +${kpBonus} KP & +${xpBonus} XP + Lencana Mitra Kolaborasi!`);
    },
    [showToast]
  );

  const pendingStartJoinRef = useRef(false);

  const mp = useMultiplayer({
    onCoopReward: handleCoopReward,
    onToast: showToast,
  });

  // Enter game automatically once room join from StartOverlay succeeds; cancel if an error returns
  useEffect(() => {
    if (!started && pendingStartJoinRef.current && mp.roomState) {
      pendingStartJoinRef.current = false;
      setStarted(true);
    }
  }, [started, mp.roomState]);

  useEffect(() => {
    if (mp.errorMsg) {
      pendingStartJoinRef.current = false;
    }
  }, [mp.errorMsg]);

  // Keep latest callbacks accessible inside engine mount
  const mpRef = useRef(mp);
  mpRef.current = mp;

  const handleInteract = useCallback(
    (target: InteractableTarget) => {
      if (target.kind === 'npc' && target.questId) {
        const quest = QUESTS.find((q) => q.id === target.questId);
        if (quest) setActiveQuest(quest);
      } else if (target.kind === 'clue' && target.clueId) {
        const clue = CLUE_CRYSTALS.find((c) => c.id === target.clueId);
        if (clue) setActiveClue(clue);
      } else if (target.kind === 'coop_pillar') {
        setActiveModal('multiplayer');
        if (!mpRef.current.roomState) {
          showToast('Buat atau gabung ruang multipemain untuk mengaktifkan Pilar Kerja Sama bersama teman!');
        }
      }
    },
    [showToast]
  );

  // Mount Three.js engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new IslandEngine(
      mount,
      initial.progress.cosmetics,
      initial.progress.name,
      {
        onStateSample: (sample) => {
          setPlayerPos({ x: sample.x, y: sample.y, z: sample.z, yaw: sample.yaw });
          setCurrentRegionId(sample.regionId);
          setNearbyTarget(sample.nearbyTarget);
          setWeather(sample.weather);
          setDayPhase(sample.dayPhase);
          setClockText(sample.clockText);
          mpRef.current.sendMove({
            x: sample.x,
            y: sample.y,
            z: sample.z,
            yaw: sample.yaw,
            anim: sample.anim,
            regionId: sample.regionId,
            onCoopPlate: sample.onCoopPlate,
          });
        },
        onInteract: handleInteract,
        onBlockedRegion: showToast,
        onWeatherChange: (nextW, msg) => {
          setWeather(nextW);
          showToast(msg);
        },
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleInteract, initial.progress.cosmetics, initial.progress.name, showToast]);

  // Sync external React state to Three.js engine without recreating canvas
  const anyOverlayOpen =
    !started || activeModal !== null || activeQuest !== null || activeClue !== null;

  const remotePlayersFiltered = useMemo(() => {
    if (!mp.roomState) return [];
    return mp.roomState.players.filter((p) => p.id !== mp.playerId);
  }, [mp.roomState, mp.playerId]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.updateExternalState({
      paused: anyOverlayOpen,
      playerName: progress.name,
      playerLevel: getLevelFromXp(progress.xp).level,
      cosmetics: progress.cosmetics,
      unlockedRegions,
      collectedClues: new Set(progress.collectedClues),
      remotePlayers: remotePlayersFiltered,
      cameraSensitivity: sensitivity,
      weatherMode,
      timeMode,
    });
  }, [
    anyOverlayOpen,
    progress.name,
    progress.xp,
    progress.cosmetics,
    progress.collectedClues,
    unlockedRegions,
    remotePlayersFiltered,
    sensitivity,
    weatherMode,
    timeMode,
  ]);

  // Helper to check newly unlocked regions when KP increases
  const checkNewRegionUnlocks = useCallback(
    (oldKp: number, newKp: number) => {
      const newlyUnlocked = REGIONS.filter((r) => oldKp < r.requiredKp && newKp >= r.requiredKp);
      if (newlyUnlocked.length > 0) {
        soundEngine.playUnlock();
        showToast(
          `Wilayah Baru Terbuka: ${newlyUnlocked.map((r) => r.name).join(', ')}!`
        );
      }
    },
    [showToast]
  );

  const handleQuestComplete = (quest: QuestDefinition) => {
    const already = progress.completedQuests.includes(quest.id);
    setActiveQuest(null);
    if (already) {
      showToast(`Latihan ulang "${quest.title}" selesai!`);
      return;
    }

    const oldKp = progress.kp;
    const nextXp = progress.xp + quest.xpReward;
    const nextKp = progress.kp + quest.kpReward;
    const nextLevel = getLevelFromXp(nextXp).level;
    const nextBadges =
      quest.badgeId && !progress.unlockedBadges.includes(quest.badgeId)
        ? [...progress.unlockedBadges, quest.badgeId]
        : progress.unlockedBadges;
    const nextHats =
      quest.unlockHat && !progress.unlockedHats.includes(quest.unlockHat)
        ? [...progress.unlockedHats, quest.unlockHat]
        : progress.unlockedHats;
    const nextOutfits =
      quest.unlockOutfit && !progress.unlockedOutfits.includes(quest.unlockOutfit)
        ? [...progress.unlockedOutfits, quest.unlockOutfit]
        : progress.unlockedOutfits;

    setProgress((prev) => ({
      ...prev,
      xp: nextXp,
      kp: nextKp,
      level: nextLevel,
      completedQuests: [...prev.completedQuests, quest.id],
      unlockedBadges: nextBadges,
      unlockedHats: nextHats,
      unlockedOutfits: nextOutfits,
    }));

    mp.sendPlayerUpdate(nextKp, nextLevel, progress.cosmetics);
    checkNewRegionUnlocks(oldKp, nextKp);
  };

  const handleClaimClue = (clue: ClueCrystalDefinition) => {
    const already = progress.collectedClues.includes(clue.id);
    setActiveClue(null);
    if (already) return;

    soundEngine.playCrystal();
    const oldKp = progress.kp;
    const nextXp = progress.xp + clue.xpReward;
    const nextKp = progress.kp + clue.kpReward;
    const nextLevel = getLevelFromXp(nextXp).level;

    setProgress((prev) => ({
      ...prev,
      xp: nextXp,
      kp: nextKp,
      level: nextLevel,
      collectedClues: [...prev.collectedClues, clue.id],
    }));

    mp.sendPlayerUpdate(nextKp, nextLevel, progress.cosmetics);
    showToast(`${clue.title} tersimpan! +${clue.kpReward} KP & +${clue.xpReward} XP`);
    checkNewRegionUnlocks(oldKp, nextKp);
  };

  const handleEquipCosmetic = (cosmetics: PlayerCosmetics) => {
    setProgress((prev) => ({ ...prev, cosmetics }));
    mp.sendPlayerUpdate(progress.kp, progress.level, cosmetics);
  };

  const handleChangeName = (rawName: string) => {
    const cleanName = rawName.replace(/[<>]/g, '').trim().slice(0, 20) || 'Petualang';
    if (cleanName === progress.name) return;
    const currentLevel = getLevelFromXp(progress.xp).level;
    setProgress((prev) => ({ ...prev, name: cleanName }));
    mp.sendPlayerUpdate(progress.kp, currentLevel, progress.cosmetics, cleanName);
    showToast(`Nama petualang diubah menjadi "${cleanName}".`);
  };

  const handleStartSolo = (name: string) => {
    setProgress((prev) => ({ ...prev, name }));
    setStarted(true);
    showToast(`Selamat datang di Knowledge Island, ${name}! Mulailah dengan menjelajahi Hutan Pengetahuan di arah barat.`);
  };

  const handleCreateRoomFromStart = (name: string) => {
    setProgress((prev) => ({ ...prev, name }));
    mp.createRoom({
      name,
      kp: progress.kp,
      level: progress.level,
      cosmetics: progress.cosmetics,
      x: playerPos.x,
      y: playerPos.y,
      z: playerPos.z,
      yaw: playerPos.yaw,
      regionId: currentRegionId,
    });
    setStarted(true);
    setActiveModal('multiplayer');
  };

  const handleJoinRoomFromStart = (name: string, code: string) => {
    setProgress((prev) => ({ ...prev, name }));
    pendingStartJoinRef.current = true;
    mp.joinRoom(code, {
      name,
      kp: progress.kp,
      level: progress.level,
      cosmetics: progress.cosmetics,
      x: playerPos.x,
      y: playerPos.y,
      z: playerPos.z,
      yaw: playerPos.yaw,
      regionId: currentRegionId,
    });
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* Welcome / Start Screen */}
      {!started && (
        <StartOverlay
          initialName={progress.name}
          hasSavedProgress={initial.hasSaved}
          connecting={mp.connecting}
          onStartSolo={handleStartSolo}
          onCreateRoom={handleCreateRoomFromStart}
          onJoinRoom={handleJoinRoomFromStart}
          errorMsg={mp.errorMsg}
        />
      )}

      {/* Minimalist In-Game HUD */}
      {started && (
        <HudOverlay
          progress={progress}
          currentRegionId={currentRegionId}
          playerPos={playerPos}
          nearbyTarget={nearbyTarget}
          roomCode={mp.roomState?.code || null}
          remotePlayers={remotePlayersFiltered}
          teamKp={mp.roomState?.teamKp || progress.kp}
          muted={muted}
          weather={weather}
          weatherMode={weatherMode}
          dayPhase={dayPhase}
          clockText={clockText}
          toast={toast}
          onInteract={() => engineRef.current?.triggerInteract()}
          onOpenMissions={() => {
            soundEngine.playClick();
            setActiveModal('missions');
          }}
          onOpenProfile={() => {
            soundEngine.playClick();
            setActiveModal('profile');
          }}
          onOpenMultiplayer={() => {
            soundEngine.playClick();
            mp.clearError();
            setActiveModal('multiplayer');
          }}
          onOpenSettings={() => {
            soundEngine.playClick();
            setActiveModal('settings');
          }}
          onOpenTutorial={() => {
            soundEngine.playClick();
            setActiveModal('settings');
          }}
          onToggleMute={() => {
            const next = !muted;
            soundEngine.muted = next;
            setMuted(next);
          }}
          onToggleCamera={() => {
            soundEngine.playClick();
            engineRef.current?.toggleCameraPreset();
          }}
          onCycleWeather={() => {
            soundEngine.playClick();
            const order: WeatherMode[] = ['auto', 'cerah', 'kabut_pagi', 'hujan_ringan'];
            const nextMode = order[(order.indexOf(weatherMode) + 1) % order.length];
            setWeatherMode(nextMode);
            if (nextMode === 'auto') {
              showToast('Mode cuaca otomatis aktif (berubah periodik setiap 45 detik).');
            }
          }}
          onTeleportRegion={(regId) => {
            engineRef.current?.teleportToRegion(regId);
          }}
          onJoystickMove={(x, y) => {
            engineRef.current?.setVirtualJoystick(x, y);
          }}
          onJump={() => {
            engineRef.current?.triggerJump();
          }}
        />
      )}

      {/* Interactive Quest Modal */}
      {activeQuest && (
        <QuestModal
          quest={activeQuest}
          alreadyCompleted={progress.completedQuests.includes(activeQuest.id)}
          onComplete={handleQuestComplete}
          onClose={() => setActiveQuest(null)}
        />
      )}

      {/* Knowledge Crystal Modal */}
      {activeClue && (
        <ClueModal
          clue={activeClue}
          alreadyCollected={progress.collectedClues.includes(activeClue.id)}
          onClaim={handleClaimClue}
          onClose={() => setActiveClue(null)}
        />
      )}

      {/* Missions & Full Map Modal */}
      {activeModal === 'missions' && (
        <MissionsMapModal
          progress={progress}
          currentRegionId={currentRegionId}
          onTeleport={(regId) => engineRef.current?.teleportToRegion(regId)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Profile, Badges & Cosmetics Modal */}
      {activeModal === 'profile' && (
        <ProfileModal
          progress={progress}
          onChangeName={handleChangeName}
          onEquipCosmetic={handleEquipCosmetic}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Multiplayer Room, Coop & Quick Quiz Modal */}
      {activeModal === 'multiplayer' && (
        <MultiplayerModal
          playerId={mp.playerId}
          playerName={progress.name}
          onChangeName={handleChangeName}
          connecting={mp.connecting}
          roomState={mp.roomState}
          errorMsg={mp.errorMsg}
          quizFeedback={mp.quizFeedback}
          coopWrongMsg={mp.coopWrongMsg}
          onCreateRoom={() =>
            mp.createRoom({
              name: progress.name,
              kp: progress.kp,
              level: progress.level,
              cosmetics: progress.cosmetics,
              x: playerPos.x,
              y: playerPos.y,
              z: playerPos.z,
              yaw: playerPos.yaw,
              regionId: currentRegionId,
            })
          }
          onJoinRoom={(code) =>
            mp.joinRoom(code, {
              name: progress.name,
              kp: progress.kp,
              level: progress.level,
              cosmetics: progress.cosmetics,
              x: playerPos.x,
              y: playerPos.y,
              z: playerPos.z,
              yaw: playerPos.yaw,
              regionId: currentRegionId,
            })
          }
          onLeaveRoom={mp.leaveRoom}
          onSendChat={mp.sendChat}
          onStartCoop={mp.startCoop}
          onAnswerCoop={mp.answerCoop}
          onStartQuiz={mp.startQuiz}
          onAnswerQuiz={mp.answerQuiz}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Settings & Help Modal */}
      {activeModal === 'settings' && (
        <SettingsModal
          muted={muted}
          volume={volume}
          sensitivity={sensitivity}
          weatherMode={weatherMode}
          timeMode={timeMode}
          onToggleMute={() => {
            const next = !muted;
            soundEngine.muted = next;
            setMuted(next);
          }}
          onChangeVolume={(val) => {
            soundEngine.volume = val;
            setVolume(val);
          }}
          onChangeSensitivity={(val) => setSensitivity(val)}
          onChangeWeatherMode={(mode) => {
            soundEngine.playClick();
            setWeatherMode(mode);
            if (mode === 'auto') {
              showToast('Mode cuaca otomatis aktif (berubah periodik setiap 45 detik).');
            }
          }}
          onChangeTimeMode={(mode) => {
            soundEngine.playClick();
            setTimeMode(mode);
            if (mode === 'auto') {
              showToast('Siklus waktu siang dan malam berjalan secara berkelanjutan.');
            }
          }}
          onResetProgress={() => {
            localStorage.removeItem(STORAGE_KEY);
            setProgress({ ...DEFAULT_PROGRESS, name: progress.name });
            setActiveModal(null);
            showToast('Progres belajar berhasil direset ke awal.');
          }}
          onClose={() => setActiveModal(null)}
        />
      )}
    </div>
  );
}
