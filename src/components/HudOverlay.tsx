import React, { useState } from 'react';
import {
  Award,
  Camera,
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudRain,
  Compass,
  HelpCircle,
  Map as MapIcon,
  Moon,
  Settings,
  Sun,
  Sunrise,
  Sunset,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CLUE_CRYSTALS, getKnowledgeRank, getLevelFromXp, NPCS, REGIONS } from '../data/knowledgeData';
import { DAY_PHASE_LABELS } from '../game/dayNight';
import { WEATHER_LABELS } from '../game/weather';
import type { InteractableTarget } from '../game/worldBuilder';
import type {
  DayPhase,
  PlayerProgress,
  RegionId,
  RemotePlayerState,
  WeatherMode,
  WeatherType,
} from '../types/game';

interface HudOverlayProps {
  progress: PlayerProgress;
  currentRegionId: RegionId;
  playerPos: { x: number; z: number; yaw: number };
  nearbyTarget: InteractableTarget | null;
  roomCode: string | null;
  remotePlayers: RemotePlayerState[];
  teamKp: number;
  muted: boolean;
  weather: WeatherType;
  weatherMode: WeatherMode;
  dayPhase: DayPhase;
  clockText: string;
  toast: string | null;
  onInteract: () => void;
  onOpenMissions: () => void;
  onOpenProfile: () => void;
  onOpenMultiplayer: () => void;
  onOpenSettings: () => void;
  onOpenTutorial: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onCycleWeather: () => void;
  onTeleportRegion: (regionId: RegionId) => void;
  onJoystickMove: (x: number, y: number) => void;
  onJump: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  progress,
  currentRegionId,
  playerPos,
  nearbyTarget,
  roomCode,
  remotePlayers,
  teamKp,
  muted,
  weather,
  weatherMode,
  dayPhase,
  clockText,
  toast,
  onInteract,
  onOpenMissions,
  onOpenProfile,
  onOpenMultiplayer,
  onOpenSettings,
  onOpenTutorial,
  onToggleMute,
  onToggleCamera,
  onCycleWeather,
  onTeleportRegion,
  onJoystickMove,
  onJump,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(false);

  const lvlInfo = getLevelFromXp(progress.xp);
  const xpPct = Math.min(100, Math.round((lvlInfo.currentXp / lvlInfo.nextLevelXp) * 100));
  const rankName = getKnowledgeRank(progress.kp);
  const activeRegion = REGIONS.find((r) => r.id === currentRegionId) || REGIONS[0];

  // Minimap coordinate converter (-105..105 -> 0..140)
  const toMini = (wx: number, wz: number) => ({
    mx: ((wx + 105) / 210) * 140,
    my: ((wz + 125) / 200) * 140,
  });
  const pMini = toMini(playerPos.x, playerPos.z);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 md:p-4">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Player Status & Region */}
        <div className="pointer-events-auto rounded-xl border border-white/15 bg-slate-950/88 px-3.5 py-2.5 shadow-lg min-w-[230px]">
          <div className="flex items-center justify-between gap-3">
            <span className="font-display text-sm font-bold text-white truncate max-w-[130px]">
              {progress.name}
            </span>
            <span className="font-mono-num text-xs font-semibold text-amber-400">
              Lv.{lvlInfo.level} · {progress.kp} KP
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-300 flex items-center gap-1.5 flex-wrap">
            <span>{rankName}</span>
            <span aria-hidden="true">·</span>
            <span className="text-sky-300">{activeRegion.name}</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-200 inline-flex items-center gap-1 font-mono-num">
              {dayPhase === 'fajar' && <Sunrise className="h-3 w-3 text-amber-300" />}
              {dayPhase === 'siang' && <Sun className="h-3 w-3 text-amber-300" />}
              {dayPhase === 'senja' && <Sunset className="h-3 w-3 text-orange-400" />}
              {dayPhase === 'malam' && <Moon className="h-3 w-3 text-indigo-300" />}
              <span>{clockText} {DAY_PHASE_LABELS[dayPhase]}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-200 inline-flex items-center gap-1">
              {weather === 'cerah' && <Sun className="h-3 w-3 text-amber-300" />}
              {weather === 'kabut_pagi' && <CloudFog className="h-3 w-3 text-slate-300" />}
              {weather === 'hujan_ringan' && <CloudRain className="h-3 w-3 text-sky-300" />}
              <span>{WEATHER_LABELS[weather]}</span>
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-sky-400 transition-all duration-300"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </div>

        {/* Top-Center: Objective / Multiplayer Room Strip */}
        <div className="hidden md:flex pointer-events-auto flex-col items-center gap-1.5">
          <div className="rounded-xl border border-white/15 bg-slate-950/88 px-4 py-2 text-center shadow-lg">
            <div className="text-xs font-medium text-slate-200">
              Misi Selesai: <span className="font-mono-num font-bold text-emerald-400">{progress.completedQuests.length}/9</span>
              <span className="mx-2 text-slate-500">·</span>
              Prasasti: <span className="font-mono-num font-bold text-sky-400">{progress.collectedClues.length}/{CLUE_CRYSTALS.length}</span>
              {roomCode && (
                <>
                  <span className="mx-2 text-slate-500">·</span>
                  Ruang <span className="font-mono-num font-bold text-amber-300">{roomCode}</span> ({remotePlayers.length + 1} Pemain · Tim {teamKp} KP)
                </>
              )}
            </div>
          </div>
        </div>

        {/* Top-Right: Minimap & Menu Buttons */}
        <div className="pointer-events-auto flex items-start gap-2.5">
          <div className="flex flex-col gap-1.5">
            <button
              onClick={onOpenMissions}
              title="Peta & Daftar Misi"
              className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/88 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <MapIcon className="h-4 w-4 text-sky-400" />
              <span className="hidden sm:inline whitespace-nowrap">Misi &amp; Peta</span>
            </button>
            <button
              onClick={onOpenProfile}
              title="Profil, Lencana & Kostum"
              className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/88 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Award className="h-4 w-4 text-amber-400" />
              <span className="hidden sm:inline whitespace-nowrap">Profil &amp; Kostum</span>
            </button>
            <button
              onClick={onOpenMultiplayer}
              title="Menu Multipemain"
              className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/88 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Users className="h-4 w-4 text-emerald-400" />
              <span className="hidden sm:inline whitespace-nowrap">
                {roomCode ? `Ruang ${roomCode}` : 'Multipemain'}
              </span>
            </button>
            <button
              onClick={onOpenSettings}
              title="Pengaturan"
              className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/88 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Settings className="h-4 w-4 text-slate-300" />
              <span className="hidden sm:inline whitespace-nowrap">Pengaturan</span>
            </button>
          </div>

          {/* Compact Circular/Rounded Minimap */}
          <div
            onClick={onOpenMissions}
            title="Klik untuk membuka Peta Pulau lengkap"
            className="hidden sm:block cursor-pointer rounded-xl border border-white/15 bg-slate-950/90 p-1.5 shadow-lg"
          >
            <svg width="132" height="132" viewBox="0 0 140 140" className="rounded-lg bg-sky-950/90">
              {/* Island landmass silhouette */}
              <ellipse cx="70" cy="76" rx="52" ry="56" fill="#2c5e3b" stroke="#86efac" strokeOpacity="0.25" strokeWidth="1.5" />
              {/* Region nodes */}
              {REGIONS.map((r) => {
                const pt = toMini(r.center.x, r.center.z);
                const unlocked = progress.kp >= r.requiredKp;
                return (
                  <g key={r.id}>
                    <circle
                      cx={pt.mx}
                      cy={pt.my}
                      r={r.id === 'alun_alun' ? 6 : 7}
                      fill={unlocked ? r.accentColor : '#475569'}
                      fillOpacity={0.75}
                      stroke="#ffffff"
                      strokeOpacity={0.5}
                      strokeWidth="1"
                    />
                  </g>
                );
              })}
              {/* NPC markers */}
              {NPCS.map((n) => {
                const np = toMini(n.position.x, n.position.z);
                const done = progress.completedQuests.includes(n.questId);
                return (
                  <circle
                    key={n.id}
                    cx={np.mx}
                    cy={np.my}
                    r={2.2}
                    fill={done ? '#4ade80' : '#facc15'}
                  />
                );
              })}
              {/* Remote players */}
              {remotePlayers.map((rp) => {
                const rpt = toMini(rp.x, rp.z);
                const shortName = rp.name.length > 9 ? `${rp.name.slice(0, 8)}…` : rp.name;
                return (
                  <g key={rp.id} transform={`translate(${rpt.mx}, ${rpt.my})`}>
                    <title>{rp.name}</title>
                    <circle
                      r={3.4}
                      fill="#34d399"
                      stroke="#0f172a"
                      strokeWidth="1"
                    />
                    <text
                      y={-5.5}
                      textAnchor="middle"
                      fontSize="6.5"
                      fontWeight="700"
                      fill="#a7f3d0"
                      stroke="#0f172a"
                      strokeWidth="1.6"
                      paintOrder="stroke"
                    >
                      {shortName}
                    </text>
                  </g>
                );
              })}
              {/* Local player */}
              <g transform={`translate(${pMini.mx}, ${pMini.my})`}>
                <circle r={4.2} fill="#ffffff" stroke="#0284c7" strokeWidth="1.8" />
              </g>
            </svg>
            <div className="mt-1 flex items-center justify-between px-1 text-[10px] text-slate-400">
              <span className="flex items-center gap-1">
                <Compass className="h-3 w-3 text-sky-400" />
                Peta Mini
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTeleportRegion('alun_alun');
                }}
                className="text-sky-300 hover:text-sky-200 underline"
              >
                Ke Pusat
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div className="mx-auto mt-2 max-w-md rounded-xl border border-sky-400/40 bg-slate-950/92 px-4 py-2.5 text-center text-xs font-medium text-sky-100 shadow-xl">
          {toast}
        </div>
      )}

      {/* CENTER-BOTTOM INTERACT PROMPT & COLLAPSIBLE DOCK */}
      <div className="flex flex-col items-center gap-2.5">
        {nearbyTarget && (
          <button
            onClick={onInteract}
            className="pointer-events-auto flex items-center gap-3 rounded-xl border border-amber-400/60 bg-slate-950/92 hover:bg-slate-900 px-4 py-2.5 shadow-xl transition-transform active:scale-95 cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400 font-mono-num text-xs font-bold text-slate-950">
              E
            </span>
            <div className="text-left">
              <div className="text-sm font-bold text-white">{nearbyTarget.label}</div>
              <div className="text-[11px] text-amber-300">{nearbyTarget.sublabel}</div>
            </div>
          </button>
        )}

        {/* Touch D-Pad (optional toggle for touchscreens / mouse play) */}
        {showTouchPad && (
          <div className="pointer-events-auto flex w-full max-w-lg items-center justify-between px-2">
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/15 bg-slate-950/85 p-2">
              <div />
              <button
                onPointerDown={() => onJoystickMove(0, -1)}
                onPointerUp={() => onJoystickMove(0, 0)}
                onPointerLeave={() => onJoystickMove(0, 0)}
                onPointerCancel={() => onJoystickMove(0, 0)}
                className="h-10 w-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
              >
                W
              </button>
              <div />
              <button
                onPointerDown={() => onJoystickMove(-1, 0)}
                onPointerUp={() => onJoystickMove(0, 0)}
                onPointerLeave={() => onJoystickMove(0, 0)}
                onPointerCancel={() => onJoystickMove(0, 0)}
                className="h-10 w-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
              >
                A
              </button>
              <button
                onPointerDown={() => onJoystickMove(0, 1)}
                onPointerUp={() => onJoystickMove(0, 0)}
                onPointerLeave={() => onJoystickMove(0, 0)}
                onPointerCancel={() => onJoystickMove(0, 0)}
                className="h-10 w-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
              >
                S
              </button>
              <button
                onPointerDown={() => onJoystickMove(1, 0)}
                onPointerUp={() => onJoystickMove(0, 0)}
                onPointerLeave={() => onJoystickMove(0, 0)}
                onPointerCancel={() => onJoystickMove(0, 0)}
                className="h-10 w-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
              >
                D
              </button>
            </div>
            <button
              onClick={onJump}
              className="h-14 rounded-2xl border border-white/15 bg-sky-500 hover:bg-sky-400 px-5 text-xs font-bold text-slate-950 shadow-lg"
            >
              Lompat
            </button>
          </div>
        )}

        {/* Collapsible Bottom Control Dock */}
        <div className="pointer-events-auto flex flex-col items-center">
          <button
            onClick={() => setDockCollapsed((v) => !v)}
            className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/15 bg-slate-950/90 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>{dockCollapsed ? 'Tampilkan Kontrol' : 'Sembunyikan Kontrol'}</span>
          </button>

          {!dockCollapsed && (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-950/90 px-4 py-2 text-xs text-slate-300 shadow-xl">
              <span className="hidden sm:inline">WASD · Gerak</span>
              <span className="hidden sm:inline text-slate-600">|</span>
              <span className="hidden sm:inline">Shift · Lari</span>
              <span className="hidden sm:inline text-slate-600">|</span>
              <span className="hidden sm:inline">Spasi · Lompat</span>
              <span className="hidden sm:inline text-slate-600">|</span>
              <span className="hidden sm:inline">E · Interaksi</span>
              <span className="hidden sm:inline text-slate-600">|</span>
              <button
                onClick={onToggleCamera}
                className="flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-slate-200 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5 text-sky-400" />
                <span>Kamera</span>
              </button>
              <button
                onClick={onCycleWeather}
                title="Ubah mode cuaca (Otomatis / Cerah / Kabut Pagi / Hujan)"
                className="flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-slate-200 cursor-pointer"
              >
                {weather === 'cerah' && <Sun className="h-3.5 w-3.5 text-amber-300" />}
                {weather === 'kabut_pagi' && <CloudFog className="h-3.5 w-3.5 text-slate-300" />}
                {weather === 'hujan_ringan' && <CloudRain className="h-3.5 w-3.5 text-sky-300" />}
                <span>{weatherMode === 'auto' ? 'Cuaca: Otomatis' : WEATHER_LABELS[weather]}</span>
              </button>
              <button
                onClick={() => setShowTouchPad((v) => !v)}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-slate-200 cursor-pointer"
              >
                {showTouchPad ? 'Tutup Pad' : 'Pad Sentuh'}
              </button>
              <button
                onClick={onToggleMute}
                className="flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-slate-200 cursor-pointer"
                title={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
              >
                {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5 text-emerald-400" />}
              </button>
              <button
                onClick={onOpenTutorial}
                className="flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-slate-200 cursor-pointer"
              >
                <HelpCircle className="h-3.5 w-3.5 text-amber-400" />
                <span>Bantuan</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
