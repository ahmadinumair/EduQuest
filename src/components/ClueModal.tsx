import React from 'react';
import { BookOpen, Sparkles, X } from 'lucide-react';
import type { ClueCrystalDefinition } from '../types/game';

interface ClueModalProps {
  clue: ClueCrystalDefinition;
  alreadyCollected: boolean;
  onClaim: (clue: ClueCrystalDefinition) => void;
  onClose: () => void;
}

export const ClueModal: React.FC<ClueModalProps> = ({
  clue,
  alreadyCollected,
  onClaim,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-sky-500/40 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-sky-400">
              <BookOpen className="h-3.5 w-3.5" />
              <span>{clue.category}</span>
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-white">{clue.title}</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/80 p-4 text-sm text-slate-200 leading-relaxed">
          {clue.fact}
        </div>

        {!alreadyCollected ? (
          <div className="mt-4 flex items-center justify-between text-xs font-semibold text-amber-300 font-mono-num">
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" />
              Pengetahuan Baru Ditemukan!
            </span>
            <span>
              +{clue.xpReward} XP · +{clue.kpReward} KP
            </span>
          </div>
        ) : (
          <div className="mt-4 text-xs text-slate-400">
            Prasasti ini sudah tersimpan dalam catatan petualanganmu.
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            onClick={() => onClaim(clue)}
            className="rounded-xl bg-sky-500 hover:bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 cursor-pointer"
          >
            {alreadyCollected ? 'Tutup' : 'Simpan Pengetahuan'}
          </button>
        </div>
      </div>
    </div>
  );
};
