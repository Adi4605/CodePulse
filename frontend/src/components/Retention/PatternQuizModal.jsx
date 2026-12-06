import { useState } from 'react';
import { X, Zap, CheckCircle2, XCircle, ArrowRight, RotateCcw, Trophy, Sparkles, Loader2 } from 'lucide-react';
import useAppStore from '../../stores/appStore';
import { fireConfettiBurst, fireStarBurst } from '../../utils/confetti';
import Modal from '../Common/Modal';

export default function PatternQuizModal() {
  const isQuizModalOpen = useAppStore((s) => s.isQuizModalOpen);
  const closeQuizModal = useAppStore((s) => s.closeQuizModal);
  const quizSprint = useAppStore((s) => s.quizSprint);
  const isQuizLoading = useAppStore((s) => s.isQuizLoading);
  const quizError = useAppStore((s) => s.quizError);
  const openQuizModal = useAppStore((s) => s.openQuizModal);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [score, setScore] = useState(0);
  const [isFinished, setIsFinished] = useState(false);

  if (!isQuizModalOpen) return null;

  const currentQ = quizSprint?.[currentIndex];
  const total = quizSprint?.length || 0;

  const handleSelect = (option) => {
    if (selectedOption !== null) return; // already answered
    setSelectedOption(option);
    if (option === currentQ.answer) {
      setScore((s) => s + 1);
      fireStarBurst();
    }
  };

  const handleNext = () => {
    if (currentIndex + 1 < total) {
      setCurrentIndex((i) => i + 1);
      setSelectedOption(null);
    } else {
      setIsFinished(true);
      fireConfettiBurst();
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setSelectedOption(null);
    setScore(0);
    setIsFinished(false);
    openQuizModal();
  };

  return (
    <Modal isOpen={isQuizModalOpen} onClose={closeQuizModal} labelledBy="pattern-quiz-title">
      <div className="bg-gray-900 border border-purple-500/40 rounded-2xl w-full max-w-xl flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gray-950 border-b border-gray-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-purple-500/20 text-purple-400 rounded-lg">
              <Zap size={20} />
            </div>
            <div>
              <h2 id="pattern-quiz-title" className="text-base font-bold text-white flex items-center gap-2">
                Pattern Recognition Sprint
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-purple-900/60 text-purple-300 border border-purple-500/40">
                  2-Min Reflex
                </span>
              </h2>
              <p className="text-xs text-gray-400">Train instant pattern identification without reading full code</p>
            </div>
          </div>
          <button
            onClick={closeQuizModal}
            className="p-1.5 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-gray-200 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Loading */}
        {isQuizLoading && (
          <div className="p-12 flex flex-col items-center justify-center gap-3 text-purple-300">
            <Loader2 size={32} className="animate-spin" />
            <p className="text-sm font-medium">Assembling 5 rapid-fire pattern questions...</p>
          </div>
        )}

        {/* Error / Empty Fallback */}
        {!isQuizLoading && !isFinished && !currentQ && (
          <div className="p-10 text-center space-y-4">
            <p className="text-xs text-red-300">
              {quizError || 'Could not load quiz questions right now.'}
            </p>
            <button
              type="button"
              onClick={() => openQuizModal()}
              className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold"
            >
              Retry Sprint
            </button>
          </div>
        )}

        {/* Active Quiz */}
        {!isQuizLoading && !isFinished && currentQ && (
          <div className="p-6 space-y-5">
            {/* Progress */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-gray-400">
                <span>Question {currentIndex + 1} of {total}</span>
                <span>Score: {score}</span>
              </div>
              <div className="w-full bg-gray-800 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-purple-500 h-full transition-all duration-300"
                  style={{ width: `${((currentIndex + 1) / total) * 100}%` }}
                />
              </div>
            </div>

            {/* Scenario */}
            <div className="bg-gray-950 border border-gray-800 rounded-xl p-4">
              <span className="text-[11px] font-bold text-purple-400 uppercase tracking-wider block mb-1">
                Scenario Prompt
              </span>
              <p className="text-sm text-gray-100 font-medium leading-relaxed">
                "{currentQ.scenario}"
              </p>
            </div>

            {/* Question */}
            <div>
              <p className="text-xs font-semibold text-gray-300 mb-2">
                Which optimal algorithmic pattern or SQL technique should you reach for first?
              </p>
              <div className="grid grid-cols-1 gap-2.5">
                {currentQ.options.map((opt, i) => {
                  const isChosen = selectedOption === opt;
                  const isCorrect = opt === currentQ.answer;
                  const showResult = selectedOption !== null;

                  let btnCls = "bg-gray-800/80 border-gray-700/80 text-gray-200 hover:bg-gray-800 hover:border-purple-500/50";
                  if (showResult) {
                    if (isCorrect) {
                      btnCls = "bg-emerald-950/80 border-emerald-500 text-emerald-200 font-semibold";
                    } else if (isChosen) {
                      btnCls = "bg-red-950/80 border-red-500 text-red-200";
                    } else {
                      btnCls = "bg-gray-900 border-gray-800 text-gray-500 opacity-60";
                    }
                  }

                  return (
                    <button
                      key={i}
                      disabled={showResult}
                      onClick={() => handleSelect(opt)}
                      className={`w-full text-left p-3 rounded-xl border text-xs transition-all flex items-center justify-between ${btnCls}`}
                    >
                      <span>{opt}</span>
                      {showResult && isCorrect && <CheckCircle2 size={16} className="text-emerald-400" />}
                      {showResult && isChosen && !isCorrect && <XCircle size={16} className="text-red-400" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Explanation box after answer */}
            {selectedOption !== null && (
              <div className="bg-purple-950/40 border border-purple-800/50 rounded-xl p-3.5 space-y-2 animate-in fade-in duration-150">
                <div className="flex items-center gap-1.5 text-purple-300 text-xs font-bold">
                  <Sparkles size={14} className="text-yellow-400" />
                  Anchor Cue & Invariant:
                </div>
                <p className="text-xs text-purple-100 leading-relaxed font-sans">
                  {currentQ.anchor_cue}
                </p>
                <div className="pt-2 flex justify-end">
                  <button
                    onClick={handleNext}
                    className="flex items-center gap-1 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-bold shadow-md transition-all"
                  >
                    {currentIndex + 1 < total ? 'Next Question' : 'View Results'}
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Finished Scorecard */}
        {!isQuizLoading && isFinished && (
          <div className="p-8 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-full bg-purple-900/50 border border-purple-500/40 flex items-center justify-center text-yellow-400">
              <Trophy size={32} />
            </div>

            <div>
              <h3 className="text-xl font-bold text-white">Sprint Completed!</h3>
              <p className="text-xs text-gray-400 mt-1">
                You scored <strong className="text-purple-300 text-sm">{score}</strong> out of <strong className="text-white text-sm">{total}</strong>
              </p>
            </div>

            <div className="p-4 bg-gray-950 border border-gray-800 rounded-xl max-w-sm mx-auto text-left space-y-1.5">
              <p className="text-xs font-bold text-gray-200">
                {score === 5 && "🎯 Flawless Pattern Intuition! Ready for Top-Tier OA."}
                {score === 4 && "⚡ Sharp Pattern Reflexes! High recall consistency."}
                {score === 3 && "📈 Good Foundation. Review the subtle edge traps."}
                {score < 3 && "💡 Spaced Repetition Recommended. Keep practicing the anchors!"}
              </p>
              <p className="text-[11px] text-gray-400 leading-relaxed">
                Regular 2-minute pattern sprints rewire your brain to recognize algorithmic archetypes in under 15 seconds.
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={handleRestart}
                className="flex items-center gap-1.5 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-purple-600/30 transition-all"
              >
                <RotateCcw size={14} /> Another Sprint
              </button>
              <button
                type="button"
                onClick={closeQuizModal}
                className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-xs font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
