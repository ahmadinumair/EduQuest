import React, { useState } from 'react';
import { Award, Check, Lock, Pencil, Shirt, User, X } from 'lucide-react';
import { BADGES, COSMETICS, getKnowledgeRank, getLevelFromXp } from '../data/knowledgeData';
import { soundEngine } from '../game/audio';
import type { HatId, OutfitColorId, PlayerCosmetics, PlayerProgress } from '../types/game';

interface ProfileModalProps {
  progress: PlayerProgress;
  onChangeName: (name: string) => void;
  onEquipCosmetic: (next: PlayerCosmetics) => void;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  progress,
  onChangeName,
  onEquipCosmetic,
  onClose,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(progress.name);

  const lvlInfo = getLevelFromXp(progress.xp);
  const rank = getKnowledgeRank(progress.kp);

  const hats = COSMETICS.filter((c) => c.category === 'hat');
  const outfits = COSMETICS.filter((c) => c.category === 'outfit');

  const submitName = () => {
    soundEngine.playClick();
    onChangeName(nameDraft);
    setEditingName(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/78 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 border border-sky-400/40">
              <User className="h-6 w-6 text-sky-300" />
            </div>
            <div>
              {editingName ? (
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <input
                    type="text"
                    maxLength={20}
                    value={nameDraft}
                    autoFocus
                    onChange={(e) => setNameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') submitName();
                      if (e.key === 'Escape') {
                        setNameDraft(progress.name);
                        setEditingName(false);
                      }
                    }}
                    placeholder="Nama petualang"
                    className="rounded-lg border border-sky-400/70 bg-slate-950 px-2.5 py-1 text-sm font-bold text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={submitName}
                    className="rounded-lg bg-sky-500 hover:bg-sky-400 px-3 py-1 text-xs font-bold text-slate-950 cursor-pointer"
                  >
                    Simpan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(progress.name);
                      setEditingName(false);
                    }}
                    className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-xl font-bold text-white">{progress.name}</h2>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setNameDraft(progress.name);
                      setEditingName(true);
                    }}
                    title="Ubah nama petualang"
                    className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:border-sky-400/60 px-2 py-0.5 text-[11px] font-medium text-sky-300 cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Ubah Nama</span>
                  </button>
                </div>
              )}
              <div className="text-xs text-slate-300">
                Peringkat: <strong className="text-amber-300">{rank}</strong> · Level{' '}
                <span className="font-mono-num">{lvlInfo.level}</span> ·{' '}
                <span className="font-mono-num">{progress.kp}</span> KP ·{' '}
                <span className="font-mono-num">{progress.xp}</span> Total XP
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* BADGES */}
        <div className="mt-5">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-white mb-3">
            <Award className="h-4 w-4 text-amber-400" />
            <span>Lencana Pencapaian ({progress.unlockedBadges.length}/{BADGES.length})</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {BADGES.map((badge) => {
              const owned = progress.unlockedBadges.includes(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`rounded-xl border p-3 ${
                    owned
                      ? 'border-amber-400/40 bg-amber-500/10'
                      : 'border-slate-800 bg-slate-950/60 opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">{badge.name}</span>
                    {owned ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-slate-500" />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{badge.description}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* HATS */}
        <div className="mt-6">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-white mb-3">
            <Shirt className="h-4 w-4 text-sky-400" />
            <span>Aksesori Kepala</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {hats.map((item) => {
              const hatId = item.id as HatId;
              const unlocked = progress.unlockedHats.includes(hatId);
              const equipped = progress.cosmetics.hat === hatId;
              return (
                <button
                  key={item.id}
                  disabled={!unlocked}
                  onClick={() => {
                    soundEngine.playClick();
                    onEquipCosmetic({ ...progress.cosmetics, hat: hatId });
                  }}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    equipped
                      ? 'border-sky-400 bg-sky-500/15'
                      : unlocked
                      ? 'border-slate-700 bg-slate-950/80 hover:border-slate-500 cursor-pointer'
                      : 'border-slate-800 bg-slate-950/40 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">{item.name}</span>
                    <span className="text-xs font-semibold text-sky-300">
                      {equipped ? 'Dipakai' : unlocked ? 'Pakai' : 'Terkunci'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {unlocked ? item.description : item.unlockRequirement}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* OUTFITS */}
        <div className="mt-6">
          <h3 className="font-display text-base font-bold text-white mb-3">
            Kostum Petualang
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {outfits.map((item) => {
              const outfitId = item.id as OutfitColorId;
              const unlocked = progress.unlockedOutfits.includes(outfitId);
              const equipped = progress.cosmetics.outfit === outfitId;
              return (
                <button
                  key={item.id}
                  disabled={!unlocked}
                  onClick={() => {
                    soundEngine.playClick();
                    onEquipCosmetic({ ...progress.cosmetics, outfit: outfitId });
                  }}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    equipped
                      ? 'border-sky-400 bg-sky-500/15'
                      : unlocked
                      ? 'border-slate-700 bg-slate-950/80 hover:border-slate-500 cursor-pointer'
                      : 'border-slate-800 bg-slate-950/40 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-4 w-4 rounded-full border border-white/30"
                        style={{ backgroundColor: item.colorHex }}
                      />
                      <span className="text-sm font-bold text-white">{item.name}</span>
                    </div>
                    <span className="text-xs font-semibold text-sky-300">
                      {equipped ? 'Dipakai' : unlocked ? 'Pakai' : 'Terkunci'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {unlocked ? item.description : item.unlockRequirement}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
