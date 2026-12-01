import React, { useState } from 'react';
import { Compass, Play, Users, BookOpen, Sparkles } from 'lucide-react';
import { soundEngine } from '../game/audio';

interface StartOverlayProps {
  initialName: string;
  hasSavedProgress: boolean;
  connecting?: boolean;
  onStartSolo: (name: string) => void;
  onCreateRoom: (name: string) => void;
  onJoinRoom: (name: string, code: string) => void;
  errorMsg: string | null;
}

export const StartOverlay: React.FC<StartOverlayProps> = ({
  initialName,
  hasSavedProgress,
  connecting = false,
  onStartSolo,
  onCreateRoom,
  onJoinRoom,
  errorMsg,
}) => {
  const [name, setName] = useState(initialName || 'Petualang');
  const [roomCode, setRoomCode] = useState('');
  const [mode, setMode] = useState<'main' | 'multi'>('main');

  const safeName = name.trim() || 'Petualang';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-700/80 bg-slate-900/95 p-6 md:p-8 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-sky-400">
              <Compass className="h-4 w-4" />
              <span>Petualangan Edukasi 3D Multipemain</span>
            </div>
            <h1 className="mt-1.5 font-display text-3xl md:text-4xl font-bold tracking-tight text-white">
              EduQuest: The Knowledge Island
            </h1>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Jelajahi pulau misterius bersama teman-temanmu, temukan prasasti ilmu, dan pecahkan
              teka-teki sains, matematika, bahasa, serta sejarah Nusantara.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Nama Petualang
            </label>
            <input
              type="text"
              maxLength={20}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Masukkan namamu..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
            />

            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs text-slate-300 space-y-1.5">
              <div className="font-semibold text-slate-100 flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-amber-400" />
                <span>Panduan Singkat Kontrol</span>
              </div>
              <p>WASD / Panah · Berjalan menjelajahi pulau</p>
              <p>Shift · Berlari lebih cepat · Spasi · Melompat</p>
              <p>Tahan &amp; Geser Mouse · Putar sudut kamera</p>
              <p>Tombol E · Bicara ke NPC &amp; periksa kristal ilmu</p>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3">
            {mode === 'main' ? (
              <div className="space-y-3">
                <button
                  onClick={() => {
                    soundEngine.playClick();
                    onStartSolo(safeName);
                  }}
                  className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-5 py-3 text-sm transition-colors cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{hasSavedProgress ? 'Lanjutkan Petualangan' : 'Mulai Petualangan Solo'}</span>
                </button>

                <button
                  onClick={() => {
                    soundEngine.playClick();
                    setMode('multi');
                  }}
                  className="w-full flex items-center justify-center gap-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white font-semibold px-5 py-3 text-sm transition-colors cursor-pointer"
                >
                  <Users className="h-4 w-4 text-emerald-400" />
                  <span>Main Bersama (Multipemain 2–8 Pemain)</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  disabled={connecting}
                  onClick={() => {
                    soundEngine.playClick();
                    onCreateRoom(safeName);
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold px-4 py-2.5 text-sm transition-colors cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{connecting ? 'Menghubungkan...' : 'Buat Ruang Baru (Jadi Tuan Rumah)'}</span>
                </button>

                <div className="border-t border-slate-800 pt-3">
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Atau gabung dengan Kode Ruangan
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={8}
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && roomCode.trim() && !connecting) {
                          soundEngine.playClick();
                          onJoinRoom(safeName, roomCode.trim());
                        }
                      }}
                      placeholder="Contoh: AB12CD"
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono-num uppercase text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                    <button
                      disabled={connecting}
                      onClick={() => {
                        soundEngine.playClick();
                        if (roomCode.trim()) onJoinRoom(safeName, roomCode.trim());
                      }}
                      className="rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-semibold px-4 py-2 text-sm transition-colors cursor-pointer"
                    >
                      {connecting ? '...' : 'Gabung'}
                    </button>
                  </div>
                </div>

                <button
                  onClick={() => setMode('main')}
                  className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Kembali ke pilihan utama
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            <div className="text-xs text-slate-400 pt-1">
              4 Wilayah Belajar · 9 Misi Interaktif · 9 Prasasti Ilmu · Mode Kerja Sama &amp; Kuis Cepat
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
