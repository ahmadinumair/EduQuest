import React from 'react';
import { Clock, CloudSun, HelpCircle, RotateCcw, Settings, Volume2, X } from 'lucide-react';
import type { TimeMode, WeatherMode } from '../types/game';

interface SettingsModalProps {
  muted: boolean;
  volume: number;
  sensitivity: number;
  weatherMode: WeatherMode;
  timeMode: TimeMode;
  onToggleMute: () => void;
  onChangeVolume: (val: number) => void;
  onChangeSensitivity: (val: number) => void;
  onChangeWeatherMode: (mode: WeatherMode) => void;
  onChangeTimeMode: (mode: TimeMode) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

const WEATHER_OPTIONS: { id: WeatherMode; label: string }[] = [
  { id: 'auto', label: 'Otomatis (Periodik)' },
  { id: 'cerah', label: 'Cerah Tropis' },
  { id: 'kabut_pagi', label: 'Kabut Pagi' },
  { id: 'hujan_ringan', label: 'Hujan Tropis' },
];

const TIME_OPTIONS: { id: TimeMode; label: string }[] = [
  { id: 'auto', label: 'Otomatis (24 Jam)' },
  { id: 'fajar', label: 'Fajar (06:00)' },
  { id: 'siang', label: 'Siang (12:00)' },
  { id: 'senja', label: 'Senja (18:00)' },
  { id: 'malam', label: 'Malam (00:00)' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  muted,
  volume,
  sensitivity,
  weatherMode,
  timeMode,
  onToggleMute,
  onChangeVolume,
  onChangeSensitivity,
  onChangeWeatherMode,
  onChangeTimeMode,
  onResetProgress,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/78 p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Settings className="h-5 w-5 text-sky-400" />
            <span>Pengaturan &amp; Bantuan</span>
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Audio */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-white flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-emerald-400" />
                Efek Suara Permainan
              </span>
              <button
                onClick={onToggleMute}
                className={`rounded-lg px-3 py-1 text-xs font-bold cursor-pointer ${
                  muted ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {muted ? 'Nonaktif' : 'Aktif'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
              className="w-full accent-sky-400"
            />
          </div>

          {/* Camera Sensitivity */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-white">Sensitivitas Kamera</span>
              <span className="font-mono-num text-xs text-sky-300">{sensitivity.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.0}
              step={0.1}
              value={sensitivity}
              onChange={(e) => onChangeSensitivity(parseFloat(e.target.value))}
              className="w-full accent-sky-400"
            />
          </div>

          {/* Weather System */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <CloudSun className="h-4 w-4 text-amber-300" />
              <span>Sistem Cuaca Pulau</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {WEATHER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => onChangeWeatherMode(opt.id)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    weatherMode === opt.id
                      ? 'border-sky-400 bg-sky-500/20 text-white'
                      : 'border-slate-700 bg-slate-950/75 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Day/Night Cycle */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Clock className="h-4 w-4 text-sky-300" />
              <span>Siklus Waktu Siang &amp; Malam</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {TIME_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => onChangeTimeMode(opt.id)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    timeMode === opt.id
                      ? 'border-sky-400 bg-sky-500/20 text-white'
                      : 'border-slate-700 bg-slate-950/75 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tutorial / Controls */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs text-slate-300 space-y-1.5">
            <div className="font-bold text-white flex items-center gap-1.5 mb-1">
              <HelpCircle className="h-4 w-4 text-amber-400" />
              <span>Cara Bermain EduQuest</span>
            </div>
            <p>1. Gunakan tombol WASD atau Panah untuk menjelajahi pulau 3D.</p>
            <p>2. Tahan Shift untuk berlari, tekan Spasi untuk melompat.</p>
            <p>3. Geser mouse sambil menahan klik untuk memutar kamera, scroll untuk zoom.</p>
            <p>4. Dekati NPC atau Kristal Ilmu lalu tekan E untuk berinteraksi dan belajar.</p>
            <p>5. Kumpulkan Knowledge Points (KP) untuk membuka gerbang wilayah baru!</p>
          </div>

          {/* Reset */}
          <div className="flex items-center justify-between border-t border-slate-800 pt-4">
            <button
              onClick={onResetProgress}
              className="flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/50 hover:bg-rose-900/60 px-3.5 py-2 text-xs font-semibold text-rose-200 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Progres Belajar</span>
            </button>
            <button
              onClick={onClose}
              className="rounded-xl bg-sky-500 hover:bg-sky-400 px-5 py-2 text-sm font-bold text-slate-950 cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
