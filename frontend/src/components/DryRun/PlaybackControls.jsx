import { useEffect, useCallback } from 'react';
import useAppStore from '../../stores/appStore';
import { SkipBack, ChevronLeft, Play, Pause, ChevronRight, SkipForward } from 'lucide-react';

export default function PlaybackControls({ totalSteps }) {
  const currentStep = useAppStore((s) => s.currentStep);
  const setCurrentStep = useAppStore((s) => s.setCurrentStep);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const setIsPlaying = useAppStore((s) => s.setIsPlaying);
  const playSpeed = useAppStore((s) => s.playSpeed);
  const setPlaySpeed = useAppStore((s) => s.setPlaySpeed);

  const goToStart = useCallback(() => {
    setIsPlaying(false);
    setCurrentStep(0);
  }, [setCurrentStep, setIsPlaying]);

  const stepBack = useCallback(() => {
    setIsPlaying(false);
    setCurrentStep(Math.max(0, currentStep - 1));
  }, [currentStep, setCurrentStep, setIsPlaying]);

  const stepForward = useCallback(() => {
    setIsPlaying(false);
    setCurrentStep(Math.min(totalSteps - 1, currentStep + 1));
  }, [currentStep, setCurrentStep, setIsPlaying, totalSteps]);

  const goToEnd = useCallback(() => {
    setIsPlaying(false);
    setCurrentStep(totalSteps - 1);
  }, [setCurrentStep, setIsPlaying, totalSteps]);

  const togglePlay = useCallback(() => {
    setIsPlaying(!isPlaying);
  }, [isPlaying, setIsPlaying]);

  // Arrow keys & Spacebar shortcuts when not typing in an input/editor and no modal is open
  useEffect(() => {
    const onKey = (e) => {
      const state = useAppStore.getState();
      const anyModalOpen =
        state.showAddModal ||
        state.isRecallModalOpen ||
        state.isQuizModalOpen ||
        state.isRevisionWorkoutOpen ||
        state.isQuickReviseOpen ||
        state.isShortcutsOpen ||
        state.isAuthModalOpen;
      if (anyModalOpen) return;

      const el = document.activeElement;
      if (el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.closest?.('.cm-editor'))) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBack();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepForward();
      } else if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stepBack, stepForward, togglePlay]);

  return (
    <div className="bg-[#161b22] rounded-xl border border-[#30363d] p-4">
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-xs font-mono font-semibold text-[#e6edf3]">
          Step <span className="text-[#ffa116]">{currentStep + 1}</span> / {totalSteps}
        </span>
        <div className="flex items-center gap-2">
          <label htmlFor="dryrun-speed" className="text-xs text-[#8b949e]">Speed:</label>
          <input
            id="dryrun-speed"
            aria-label="Playback speed milliseconds"
            type="range" min="100" max="2000" step="100"
            value={playSpeed}
            onChange={(e) => setPlaySpeed(Number(e.target.value))}
            className="w-24 accent-[#ffa116]"
          />
          <span className="text-xs font-mono text-[#8b949e]">{playSpeed}ms</span>
        </div>
      </div>

      {/* Scrubber */}
      <input
        aria-label="Execution step scrubber"
        type="range" min="0" max={Math.max(0, totalSteps - 1)}
        value={currentStep}
        onChange={(e) => { setIsPlaying(false); setCurrentStep(Number(e.target.value)); }}
        className="w-full accent-[#ffa116] mb-3"
      />

      {/* Buttons */}
      <div className="flex items-center justify-center gap-2">
        <button type="button" aria-label="Jump to Start" onClick={goToStart} className="p-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-lg transition-colors text-[#c9d1d9]" title="Jump to Start">
          <SkipBack size={15} />
        </button>
        <button type="button" aria-label="Previous Step" onClick={stepBack} disabled={currentStep === 0} className="p-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] disabled:opacity-40 rounded-lg transition-colors text-[#c9d1d9]" title="Previous Step (Left Arrow)">
          <ChevronLeft size={15} />
        </button>
        <button type="button" onClick={togglePlay} className="px-5 py-2 bg-[#ffa116] hover:bg-[#ffb84d] text-[#0d1117] rounded-lg font-bold text-xs flex items-center gap-1.5 transition-colors" title="Play/Pause (Space)">
          {isPlaying ? <><Pause size={14} className="fill-[#0d1117]" /> Pause</> : <><Play size={14} className="fill-[#0d1117]" /> Auto Play</>}
        </button>
        <button type="button" aria-label="Next Step" onClick={stepForward} disabled={currentStep === totalSteps - 1} className="p-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] disabled:opacity-40 rounded-lg transition-colors text-[#c9d1d9]" title="Next Step (Right Arrow)">
          <ChevronRight size={15} />
        </button>
        <button type="button" aria-label="Jump to End" onClick={goToEnd} className="p-2 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-lg transition-colors text-[#c9d1d9]" title="Jump to End">
          <SkipForward size={15} />
        </button>
      </div>
    </div>
  );
}
