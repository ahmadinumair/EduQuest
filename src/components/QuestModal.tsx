import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, HelpCircle, RotateCcw, Sparkles, X } from 'lucide-react';
import { soundEngine } from '../game/audio';
import type { ChallengeStep, QuestDefinition } from '../types/game';

interface QuestModalProps {
  quest: QuestDefinition;
  alreadyCompleted: boolean;
  onComplete: (quest: QuestDefinition) => void;
  onClose: () => void;
}

export const QuestModal: React.FC<QuestModalProps> = ({
  quest,
  alreadyCompleted,
  onComplete,
  onClose,
}) => {
  const [phase, setPhase] = useState<'intro' | 'step' | 'done'>('intro');
  const [stepIdx, setStepIdx] = useState(0);
  const [feedback, setFeedback] = useState<{
    isCorrect: boolean;
    text: string;
  } | null>(null);
  const [showHint, setShowHint] = useState(false);

  // Step-specific interactive states
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [seqOrder, setSeqOrder] = useState<string[]>([]);
  const [selectedFractions, setSelectedFractions] = useState<string[]>([]);
  const [sentenceWords, setSentenceWords] = useState<number[]>([]);

  const currentStep: ChallengeStep | undefined = quest.steps[stepIdx];

  useEffect(() => {
    setFeedback(null);
    setShowHint(false);
    setSelectedChoice(null);
    setSelectedFractions([]);
    setSentenceWords([]);
    if (currentStep && currentStep.type === 'sequence') {
      setSeqOrder(currentStep.items.map((it) => it.id));
    } else {
      setSeqOrder([]);
    }
  }, [stepIdx, phase, currentStep]);

  const moveSeqItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= seqOrder.length) return;
    soundEngine.playClick();
    const copy = [...seqOrder];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    setSeqOrder(copy);
  };

  const toggleFraction = (id: string) => {
    soundEngine.playClick();
    setSelectedFractions((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleWord = (idx: number) => {
    soundEngine.playClick();
    setSentenceWords((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleCheckAnswer = () => {
    if (!currentStep) return;

    let isCorrect = false;
    if (currentStep.type === 'multiple_choice') {
      if (selectedChoice === null) return;
      isCorrect = selectedChoice === currentStep.correctIndex;
    } else if (currentStep.type === 'sequence') {
      isCorrect =
        seqOrder.length === currentStep.correctOrder.length &&
        seqOrder.every((id, i) => id === currentStep.correctOrder[i]);
    } else if (currentStep.type === 'fraction_balance') {
      const targetVal = currentStep.targetNumerator / currentStep.targetDenominator;
      const sum = selectedFractions.reduce((acc, id) => {
        const blk = currentStep.availableBlocks.find((b) => b.id === id);
        return acc + (blk ? blk.value : 0);
      }, 0);
      isCorrect = Math.abs(sum - targetVal) < 0.01;
    } else if (currentStep.type === 'sentence_builder') {
      const built = sentenceWords.map((i) => currentStep.words[i]).join(' ');
      isCorrect = built.trim() === currentStep.correctSentence.trim();
    }

    if (isCorrect) {
      soundEngine.playSuccess();
      setFeedback({
        isCorrect: true,
        text: currentStep.explanation,
      });
    } else {
      soundEngine.playHintTap();
      setFeedback({
        isCorrect: false,
        text: `Belum tepat, ayo pahami bersama: ${currentStep.explanation}`,
      });
    }
  };

  const handleNext = () => {
    soundEngine.playClick();
    if (stepIdx + 1 < quest.steps.length) {
      setStepIdx((i) => i + 1);
    } else {
      soundEngine.playSuccess();
      setPhase('done');
    }
  };

  // Fraction calculation helper
  const fractionSum =
    currentStep?.type === 'fraction_balance'
      ? selectedFractions.reduce((acc, id) => {
          const b = currentStep.availableBlocks.find((x) => x.id === id);
          return acc + (b ? b.value : 0);
        }, 0)
      : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/78 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="text-xs font-medium text-sky-400">
              {quest.npcName} · {quest.npcRole} · Tingkat {quest.difficulty}
            </div>
            <h2 className="mt-1 font-display text-xl md:text-2xl font-bold text-white">
              {quest.title}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* INTRO PHASE */}
        {phase === 'intro' && (
          <div className="mt-5 space-y-5">
            <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 text-sm text-slate-200 leading-relaxed">
              &ldquo;{quest.introDialogue}&rdquo;
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-3 text-xs text-slate-300">
              <span>
                Tantangan: <strong className="text-white">{quest.steps.length} tahap interaktif</strong>
              </span>
              <span className="font-mono-num text-amber-300 font-semibold">
                Hadiah: +{quest.xpReward} XP · +{quest.kpReward} Knowledge Points
              </span>
            </div>

            {alreadyCompleted && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-200">
                Misi ini sudah pernah kamu selesaikan! Kamu tetap boleh berlatih ulang untuk memperdalam materi.
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button
                onClick={onClose}
                className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Nanti Saja
              </button>
              <button
                onClick={() => {
                  soundEngine.playClick();
                  setPhase('step');
                }}
                className="rounded-xl bg-sky-500 hover:bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 cursor-pointer"
              >
                Mulai Misi
              </button>
            </div>
          </div>
        )}

        {/* ACTIVE STEP PHASE */}
        {phase === 'step' && currentStep && (
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-semibold text-slate-200">
                Tahap {stepIdx + 1} dari {quest.steps.length}
              </span>
              <button
                onClick={() => {
                  soundEngine.playClick();
                  setShowHint((v) => !v);
                }}
                className="flex items-center gap-1 text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span>{showHint ? 'Tutup Petunjuk' : 'Lihat Petunjuk'}</span>
              </button>
            </div>

            {showHint && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/40 px-4 py-2.5 text-xs text-amber-100">
                Petunjuk: {currentStep.hint}
              </div>
            )}

            <p className="text-base font-medium text-white leading-relaxed">{currentStep.prompt}</p>

            {/* SEQUENCE PUZZLE */}
            {currentStep.type === 'sequence' && (
              <div className="space-y-2">
                {seqOrder.map((id, idx) => {
                  const item = currentStep.items.find((it) => it.id === id);
                  if (!item) return null;
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/20 font-mono-num text-xs font-bold text-sky-300">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="text-sm font-semibold text-white">{item.label}</div>
                          <div className="text-xs text-slate-400">{item.detail}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => moveSeqItem(idx, -1)}
                          disabled={idx === 0 || Boolean(feedback?.isCorrect)}
                          className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          title="Geser ke atas"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => moveSeqItem(idx, 1)}
                          disabled={idx === seqOrder.length - 1 || Boolean(feedback?.isCorrect)}
                          className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          title="Geser ke bawah"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* MULTIPLE CHOICE */}
            {currentStep.type === 'multiple_choice' && (
              <div className="space-y-2.5">
                {currentStep.options.map((opt, idx) => {
                  const isSel = selectedChoice === idx;
                  const letter = String.fromCharCode(65 + idx);
                  return (
                    <button
                      key={idx}
                      disabled={Boolean(feedback?.isCorrect)}
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedChoice(idx);
                      }}
                      className={`w-full flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors cursor-pointer ${
                        isSel
                          ? 'border-sky-400 bg-sky-500/15 text-white'
                          : 'border-slate-700 bg-slate-950/75 text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono-num text-xs font-bold ${
                          isSel ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {letter}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* FRACTION BALANCE PUZZLE */}
            {currentStep.type === 'fraction_balance' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                    <span>
                      Target Timbangan:{' '}
                      <strong className="font-mono-num text-amber-300">
                        {currentStep.targetNumerator}/{currentStep.targetDenominator} (1 Utuh)
                      </strong>
                    </span>
                    <span className="font-mono-num text-sky-300 font-semibold">
                      Saat ini: {Math.round(fractionSum * 100)}%
                    </span>
                  </div>
                  <div className="h-4 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-all duration-300 ${
                        Math.abs(fractionSum - 1) < 0.01
                          ? 'bg-emerald-400'
                          : fractionSum > 1
                          ? 'bg-rose-400'
                          : 'bg-sky-400'
                      }`}
                      style={{ width: `${Math.min(100, fractionSum * 100)}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {currentStep.availableBlocks.map((blk) => {
                    const active = selectedFractions.includes(blk.id);
                    return (
                      <button
                        key={blk.id}
                        disabled={Boolean(feedback?.isCorrect)}
                        onClick={() => toggleFraction(blk.id)}
                        className={`rounded-xl border px-5 py-3 font-mono-num text-base font-bold transition-colors cursor-pointer ${
                          active
                            ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                            : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        {blk.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* SENTENCE BUILDER */}
            {currentStep.type === 'sentence_builder' && (
              <div className="space-y-4">
                <div className="min-h-[58px] rounded-xl border border-slate-700 bg-slate-950 p-3.5 flex flex-wrap items-center gap-2">
                  {sentenceWords.length === 0 ? (
                    <span className="text-xs text-slate-500">
                      Klik kata-kata di bawah secara berurutan untuk menyusun kalimat...
                    </span>
                  ) : (
                    sentenceWords.map((wIdx, orderIdx) => (
                      <button
                        key={`${wIdx}_${orderIdx}`}
                        disabled={Boolean(feedback?.isCorrect)}
                        onClick={() => toggleWord(wIdx)}
                        className="rounded-lg bg-sky-500/20 border border-sky-400/50 px-3 py-1.5 text-sm font-semibold text-white cursor-pointer"
                      >
                        {currentStep.words[wIdx]}
                      </button>
                    ))
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {currentStep.words.map((word, idx) => {
                    const used = sentenceWords.includes(idx);
                    return (
                      <button
                        key={idx}
                        disabled={used || Boolean(feedback?.isCorrect)}
                        onClick={() => toggleWord(idx)}
                        className={`rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                          used
                            ? 'border-slate-800 bg-slate-900 text-slate-600'
                            : 'border-slate-700 bg-slate-800 text-white hover:border-sky-400'
                        }`}
                      >
                        {word}
                      </button>
                    );
                  })}
                  {sentenceWords.length > 0 && !feedback?.isCorrect && (
                    <button
                      onClick={() => setSentenceWords([])}
                      className="flex items-center gap-1 rounded-xl border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Ulangi</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* PEDAGOGICAL FEEDBACK */}
            {feedback && (
              <div
                className={`rounded-xl border p-4 text-sm leading-relaxed ${
                  feedback.isCorrect
                    ? 'border-emerald-500/45 bg-emerald-950/50 text-emerald-100'
                    : 'border-amber-500/45 bg-amber-950/50 text-amber-100'
                }`}
              >
                <div className="font-bold mb-1 flex items-center gap-2">
                  {feedback.isCorrect ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span>Tepat Sekali!</span>
                    </>
                  ) : (
                    <span>Mari Kita Pelajari Penjelasannya</span>
                  )}
                </div>
                <p>{feedback.text}</p>
              </div>
            )}

            {/* Footer Controls */}
            <div className="flex justify-end gap-3 pt-2">
              {!feedback?.isCorrect ? (
                <button
                  onClick={handleCheckAnswer}
                  className="rounded-xl bg-sky-500 hover:bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 cursor-pointer"
                >
                  Periksa Jawaban
                </button>
              ) : (
                <button
                  onClick={handleNext}
                  className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-2.5 text-sm font-bold text-slate-950 cursor-pointer"
                >
                  {stepIdx + 1 < quest.steps.length ? 'Lanjut ke Tahap Berikutnya' : 'Selesaikan Misi'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* COMPLETION PHASE */}
        {phase === 'done' && (
          <div className="mt-5 space-y-5">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-5">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-base">
                <Sparkles className="h-5 w-5" />
                <span>Misi Selesai!</span>
              </div>
              <p className="mt-2 text-sm text-slate-200 leading-relaxed">
                &ldquo;{quest.completionDialogue}&rdquo;
              </p>
              {!alreadyCompleted && (
                <div className="mt-4 flex flex-wrap gap-3 font-mono-num text-xs font-bold">
                  <span className="text-sky-300">+{quest.xpReward} XP</span>
                  <span className="text-amber-300">+{quest.kpReward} Knowledge Points</span>
                  {quest.unlockHat && (
                    <span className="text-emerald-300">Hadiah: Aksesori Kepala Baru!</span>
                  )}
                  {quest.unlockOutfit && (
                    <span className="text-emerald-300">Hadiah: Kostum Petualang Baru!</span>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => onComplete(quest)}
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-6 py-2.5 text-sm font-bold text-slate-950 cursor-pointer"
              >
                Klaim &amp; Lanjutkan Menjelajah
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
