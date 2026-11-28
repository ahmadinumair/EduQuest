import React from 'react';
import { CheckCircle2, Lock, MapPin, Navigation, X } from 'lucide-react';
import { CLUE_CRYSTALS, QUESTS, REGIONS } from '../data/knowledgeData';
import type { PlayerProgress, RegionId } from '../types/game';

interface MissionsMapModalProps {
  progress: PlayerProgress;
  currentRegionId: RegionId;
  onTeleport: (regionId: RegionId) => void;
  onClose: () => void;
}

export const MissionsMapModal: React.FC<MissionsMapModalProps> = ({
  progress,
  currentRegionId,
  onTeleport,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/78 p-4">
      <div className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Peta Pulau &amp; Daftar Misi
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Kumpulkan Knowledge Points (KP) untuk membuka gerbang wilayah baru atau berpindah cepat ke wilayah yang sudah terbuka.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {REGIONS.map((region) => {
            const unlocked = progress.kp >= region.requiredKp;
            const isHere = currentRegionId === region.id;
            const regionQuests = QUESTS.filter((q) => q.regionId === region.id);
            const regionClues = CLUE_CRYSTALS.filter((c) => c.regionId === region.id);

            return (
              <div
                key={region.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  unlocked
                    ? 'border-slate-700 bg-slate-950/75'
                    : 'border-slate-800 bg-slate-950/40 opacity-85'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-medium text-slate-400">
                        {region.subject} {isHere ? '· Lokasi Saat Ini' : ''}
                      </div>
                      <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                        <span>{region.name}</span>
                      </h3>
                    </div>
                    {unlocked ? (
                      <button
                        onClick={() => {
                          onTeleport(region.id);
                          onClose();
                        }}
                        className="flex items-center gap-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 px-3 py-1.5 text-xs font-semibold text-sky-200 cursor-pointer shrink-0"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        <span>Menuju</span>
                      </button>
                    ) : (
                      <span className="flex items-center gap-1 text-xs font-mono-num font-semibold text-amber-400 shrink-0">
                        <Lock className="h-3.5 w-3.5" />
                        Butuh {region.requiredKp} KP
                      </span>
                    )}
                  </div>

                  <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                    {region.description}
                  </p>

                  {regionQuests.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-slate-800 pt-2.5">
                      {regionQuests.map((q) => {
                        const done = progress.completedQuests.includes(q.id);
                        return (
                          <div
                            key={q.id}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span
                              className={`flex items-center gap-1.5 ${
                                done ? 'text-emerald-300' : 'text-slate-200'
                              }`}
                            >
                              {done ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                              ) : (
                                <MapPin className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                              )}
                              <span>
                                {q.title} ({q.npcName})
                              </span>
                            </span>
                            <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                              +{q.kpReward} KP
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {regionClues.length > 0 && (
                    <div className="mt-2 text-[11px] text-slate-400">
                      Prasasti Ilmu ditemukan:{' '}
                      <span className="font-mono-num text-sky-300 font-semibold">
                        {
                          regionClues.filter((c) => progress.collectedClues.includes(c.id))
                            .length
                        }
                        /{regionClues.length}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
