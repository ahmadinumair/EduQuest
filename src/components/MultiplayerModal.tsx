import React, { useState } from 'react';
import { Copy, Crown, LogOut, Pencil, Send, Sparkles, Trophy, User, Users, X } from 'lucide-react';
import { REGIONS } from '../data/knowledgeData';
import { soundEngine } from '../game/audio';
import type { RoomStateSnapshot } from '../types/game';

interface MultiplayerModalProps {
  playerId: string | null;
  playerName: string;
  onChangeName: (name: string) => void;
  connecting?: boolean;
  roomState: RoomStateSnapshot | null;
  errorMsg: string | null;
  quizFeedback: { correct: boolean; explanation: string } | null;
  coopWrongMsg: string | null;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onSendChat: (text: string) => void;
  onStartCoop: () => void;
  onAnswerCoop: (idx: number) => void;
  onStartQuiz: () => void;
  onAnswerQuiz: (idx: number) => void;
  onClose: () => void;
}

const QUICK_CHATS = [
  'Ayo kumpul di Alun-Alun!',
  'Bantu aku di Pilar Kerja Sama!',
  'Ayo ke Hutan Pengetahuan!',
  'Hebat sekali!',
];

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  playerId,
  playerName,
  onChangeName,
  connecting = false,
  roomState,
  errorMsg,
  quizFeedback,
  coopWrongMsg,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onSendChat,
  onStartCoop,
  onAnswerCoop,
  onStartQuiz,
  onAnswerQuiz,
  onClose,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [tab, setTab] = useState<'lobby' | 'coop' | 'quiz'>('lobby');
  const [copied, setCopied] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(playerName);

  const isHost = Boolean(roomState && playerId && roomState.hostId === playerId);

  const submitName = () => {
    soundEngine.playClick();
    onChangeName(nameDraft);
    setEditingName(false);
  };

  const copyCode = () => {
    if (!roomState) return;
    navigator.clipboard?.writeText(roomState.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/78 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-xl md:text-2xl font-bold text-white flex items-center gap-2">
              <Users className="h-5 w-5 text-emerald-400" />
              <span>Multipemain Knowledge Island (2–8 Pemain)</span>
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Jelajahi pulau bersama teman sekelas, kerjakan misi kerja sama, dan ikuti Kuis Cepat Pulau!
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Player Identity Bar for Multiplayer Clarity */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <User className="h-4 w-4 text-sky-400 shrink-0" />
            <span>Nama di Pulau:</span>
            {editingName ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  maxLength={20}
                  value={nameDraft}
                  autoFocus
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitName();
                    if (e.key === 'Escape') {
                      setNameDraft(playerName);
                      setEditingName(false);
                    }
                  }}
                  placeholder="Nama petualang"
                  className="rounded-lg border border-sky-400/70 bg-slate-900 px-2.5 py-1 text-xs font-bold text-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={submitName}
                  className="rounded-lg bg-sky-500 hover:bg-sky-400 px-2.5 py-1 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  Simpan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(playerName);
                    setEditingName(false);
                  }}
                  className="rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            ) : (
              <>
                <strong className="text-white">{playerName}</strong>
                {playerName === 'Petualang' && (
                  <span className="text-[11px] text-amber-300">
                    (Ganti agar temanmu mudah mengenalimu)
                  </span>
                )}
              </>
            )}
          </div>
          {!editingName && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setNameDraft(playerName);
                setEditingName(true);
              }}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400/60 px-2.5 py-1 text-xs font-medium text-sky-300 cursor-pointer"
            >
              <Pencil className="h-3 w-3" />
              <span>Ubah Nama</span>
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-2.5 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {!roomState ? (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Buat Ruang Baru</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Buat ruang belajar baru dan bagikan kode 6 huruf kepada temanmu (maksimal 8 pemain per ruangan).
              </p>
              <button
                disabled={connecting}
                onClick={() => {
                  soundEngine.playClick();
                  onCreateRoom();
                }}
                className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 px-4 py-2.5 text-sm font-bold text-slate-950 cursor-pointer"
              >
                {connecting ? 'Menghubungkan...' : 'Buat Ruang Permainan'}
              </button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Gabung Ruangan</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Masukkan kode ruangan dari teman atau gurumu untuk langsung masuk ke pulau yang sama.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && joinCode.trim() && !connecting) {
                      soundEngine.playClick();
                      onJoinRoom(joinCode.trim());
                    }
                  }}
                  placeholder="KODE RUANG"
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-mono-num uppercase text-white focus:border-sky-400 focus:outline-none"
                />
                <button
                  disabled={connecting}
                  onClick={() => {
                    soundEngine.playClick();
                    if (joinCode.trim()) onJoinRoom(joinCode.trim());
                  }}
                  className="rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 px-4 py-2 text-sm font-bold text-slate-950 cursor-pointer"
                >
                  {connecting ? '...' : 'Gabung'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Room Info Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span>
                  Kode Ruangan:{' '}
                  <strong className="font-mono-num text-base text-amber-300">{roomState.code}</strong>
                </span>
                <button
                  onClick={copyCode}
                  className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copied ? 'Tersalin!' : 'Salin'}</span>
                </button>
                <span className="text-slate-400">
                  · Pemain: <strong className="text-white font-mono-num">{roomState.players.length}/8</strong>
                </span>
                <span className="text-slate-400">
                  · Skor Tim: <strong className="text-emerald-400 font-mono-num">{roomState.teamKp} KP</strong>
                </span>
              </div>
              <button
                onClick={onLeaveRoom}
                className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/50 hover:bg-rose-900/60 px-3 py-1.5 text-xs font-semibold text-rose-200 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar Ruang</span>
              </button>
            </div>

            {/* Sub Tabs */}
            <div className="flex gap-2 border-b border-slate-800 pb-3">
              <button
                onClick={() => setTab('lobby')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  tab === 'lobby'
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Daftar Pemain &amp; Obrolan
              </button>
              <button
                onClick={() => setTab('coop')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  tab === 'coop'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Misi Kerja Sama {roomState.coop.active ? '(Aktif!)' : ''}
              </button>
              <button
                onClick={() => setTab('quiz')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  tab === 'quiz'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Kuis Cepat Pulau {roomState.quiz.active ? '(Berlangsung!)' : ''}
              </button>
            </div>

            {/* TAB 1: PLAYERS & CHAT */}
            {tab === 'lobby' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-300 mb-2">
                    Petualang di Ruangan Ini
                  </div>
                  {roomState.players.map((p) => {
                    const regName = REGIONS.find((r) => r.id === p.regionId)?.name || p.regionId;
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-bold text-white flex items-center gap-1.5">
                            <span>{p.name}</span>
                            {p.id === roomState.hostId && (
                              <span title="Tuan Rumah">
                                <Crown className="h-3.5 w-3.5 text-amber-400" />
                              </span>
                            )}
                            {p.id === playerId && (
                              <span className="text-[10px] text-sky-400">(Kamu)</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">{regName}</div>
                        </div>
                        <div className="font-mono-num font-semibold text-amber-300">
                          Lv.{p.level} · {p.kp} KP
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Chat */}
                <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-950/60 p-4 h-[290px]">
                  <div className="text-xs font-semibold text-slate-300 mb-2">
                    Obrolan Kelompok
                  </div>
                  <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-xs">
                    {roomState.chat.length === 0 ? (
                      <p className="text-slate-500">Belum ada pesan. Sapa temanmu!</p>
                    ) : (
                      roomState.chat.map((c) => (
                        <div key={c.id} className={c.isSystem ? 'text-sky-300 italic' : 'text-slate-200'}>
                          {!c.isSystem && <strong className="text-emerald-300">{c.senderName}: </strong>}
                          <span>{c.text}</span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1">
                    {QUICK_CHATS.map((qc) => (
                      <button
                        key={qc}
                        onClick={() => onSendChat(qc)}
                        className="rounded-md bg-slate-800 hover:bg-slate-700 px-2 py-1 text-[10px] text-slate-300 cursor-pointer"
                      >
                        {qc}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (chatInput.trim()) {
                        onSendChat(chatInput.trim());
                        setChatInput('');
                      }
                    }}
                    className="mt-2 flex gap-2"
                  >
                    <input
                      type="text"
                      maxLength={140}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Tulis pesan..."
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-sky-500 hover:bg-sky-400 px-3 py-1.5 text-slate-950 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* TAB 2: COOPERATIVE MISSION */}
            {tab === 'coop' && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-emerald-400" />
                      <span>Misi Kerja Sama Pilar Pengetahuan</span>
                    </h3>
                    <p className="text-xs text-slate-300 mt-1">
                      Berdiri berdua di Pilar Kerja Sama 1 &amp; 2 di Alun-Alun Pengetahuan atau mulai tantangan kelompok bersama!
                    </p>
                  </div>
                  {!roomState.coop.active && (
                    <button
                      onClick={onStartCoop}
                      className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
                    >
                      Mulai Tantangan Kelompok
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                    <div className="text-slate-400">Pilar Kerja Sama 1</div>
                    <div className="font-bold text-white mt-0.5">
                      {roomState.coop.plate1PlayerName || 'Kosong (Injak lingkaran di Alun-Alun)'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                    <div className="text-slate-400">Pilar Kerja Sama 2</div>
                    <div className="font-bold text-white mt-0.5">
                      {roomState.coop.plate2PlayerName || 'Kosong (Injak lingkaran di Alun-Alun)'}
                    </div>
                  </div>
                </div>

                {roomState.coop.active && (
                  <div className="space-y-3 border-t border-slate-800 pt-4">
                    <div className="text-xs font-semibold text-emerald-300">
                      Tantangan Aktif! Kontributor benar:{' '}
                      <span className="font-mono-num">{roomState.coop.solvedBy.length}</span> /{' '}
                      {Math.min(2, roomState.players.length)} pemain
                    </div>
                    <p className="text-sm font-medium text-white">{roomState.coop.puzzlePrompt}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {roomState.coop.options.map((opt, idx) => {
                        const alreadySolved = playerId
                          ? roomState.coop.solvedBy.includes(playerId)
                          : false;
                        return (
                          <button
                            key={idx}
                            disabled={alreadySolved}
                            onClick={() => onAnswerCoop(idx)}
                            className="rounded-xl border border-slate-700 bg-slate-900 hover:border-emerald-400 px-4 py-2.5 text-left text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
                          >
                            {String.fromCharCode(65 + idx)}. {opt}
                          </button>
                        );
                      })}
                    </div>
                    {coopWrongMsg && (
                      <div className="rounded-lg border border-amber-500/40 bg-amber-950/50 px-3 py-2 text-xs text-amber-100">
                        {coopWrongMsg}
                      </div>
                    )}
                  </div>
                )}

                {roomState.coop.completed && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-4 text-xs text-emerald-200">
                    Misi Kerja Sama selesai! Penjelasan: {roomState.coop.explanation}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: COMPETITIVE QUICK QUIZ */}
            {tab === 'quiz' && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                      <Trophy className="h-4 w-4 text-amber-400" />
                      <span>Kuis Cepat Pulau (Kompetisi Antar Pemain)</span>
                    </h3>
                    <p className="text-xs text-slate-300 mt-1">
                      3 ronde pertanyaan berbatas waktu. Jawab cepat dan tepat untuk meraih skor tertinggi!
                    </p>
                  </div>
                  {isHost && !roomState.quiz.active && (
                    <button
                      onClick={onStartQuiz}
                      className="rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
                    >
                      {roomState.quiz.finished ? 'Main Lagi' : 'Mulai Kuis Cepat'}
                    </button>
                  )}
                </div>

                {roomState.quiz.active && roomState.quiz.question && (
                  <div className="space-y-3 border-t border-slate-800 pt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-sky-300 font-semibold">
                        Ronde {roomState.quiz.round}/{roomState.quiz.totalRounds} ·{' '}
                        {roomState.quiz.question.category}
                      </span>
                      <span className="font-mono-num font-bold text-amber-300">
                        Sisa Waktu: {roomState.quiz.timeLeft} detik
                      </span>
                    </div>

                    <p className="text-base font-bold text-white">
                      {roomState.quiz.question.prompt}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {roomState.quiz.question.options.map((opt, idx) => {
                        const myScore = playerId ? roomState.quiz.scores[playerId] : null;
                        const answered = Boolean(
                          myScore && myScore.answeredRound >= roomState.quiz.round
                        );
                        return (
                          <button
                            key={idx}
                            disabled={answered}
                            onClick={() => onAnswerQuiz(idx)}
                            className="rounded-xl border border-slate-700 bg-slate-900 hover:border-amber-400 px-4 py-3 text-left text-sm text-white disabled:opacity-50 cursor-pointer"
                          >
                            {String.fromCharCode(65 + idx)}. {opt}
                          </button>
                        );
                      })}
                    </div>

                    {quizFeedback && (
                      <div
                        className={`rounded-xl border p-3 text-xs ${
                          quizFeedback.correct
                            ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-100'
                            : 'border-amber-500/40 bg-amber-950/50 text-amber-100'
                        }`}
                      >
                        <strong>
                          {quizFeedback.correct ? 'Benar!' : 'Kurang tepat.'}
                        </strong>{' '}
                        {quizFeedback.explanation}
                      </div>
                    )}
                  </div>
                )}

                {roomState.quiz.lastExplanation && !roomState.quiz.active && (
                  <div className="rounded-xl border border-sky-500/30 bg-sky-950/40 p-3 text-xs text-sky-100">
                    {roomState.quiz.lastExplanation}
                  </div>
                )}

                {/* Leaderboard */}
                {Object.keys(roomState.quiz.scores).length > 0 && (
                  <div className="border-t border-slate-800 pt-3">
                    <div className="text-xs font-semibold text-slate-300 mb-2">
                      Papan Skor Kuis
                    </div>
                    <div className="space-y-1.5">
                      {Object.entries(roomState.quiz.scores)
                        .sort((a, b) => b[1].score - a[1].score)
                        .map(([id, s], idx) => (
                          <div
                            key={id}
                            className="flex items-center justify-between rounded-lg bg-slate-900 px-3 py-2 text-xs"
                          >
                            <span className="font-semibold text-white">
                              #{idx + 1} {s.name}
                            </span>
                            <span className="font-mono-num font-bold text-amber-300">
                              {s.score} poin
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
