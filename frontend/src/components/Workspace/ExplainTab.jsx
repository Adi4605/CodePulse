import { useState } from 'react';
import useAppStore from '../../stores/appStore';
import CodeMirror from '@uiw/react-codemirror';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  Lightbulb, Zap, Clock, Database, TrendingUp, AlertTriangle,
  Eye, EyeOff, Lock, Unlock, HelpCircle, Code, Anchor
} from 'lucide-react';
import PatternAnchorCard from '../Retention/PatternAnchorCard';

export default function ExplainTab({ onScroll }) {
  const selectedProblem = useAppStore((s) => s.selectedProblem);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const activeAnchor = useAppStore((s) => s.activeAnchor);
  const openRecallModal = useAppStore((s) => s.openRecallModal);

  const [showSolution, setShowSolution] = useState(false);
  const [showOptimalApproach, setShowOptimalApproach] = useState(false);
  const [showPatternAnchor, setShowPatternAnchor] = useState(false);
  const [showIntuition, setShowIntuition] = useState(false);
  const [activeHint, setActiveHint] = useState(0);

  if (!selectedProblem) return null;

  return (
    <div onScroll={onScroll} className="h-full overflow-y-auto p-6 space-y-5 bg-[#0d1117] font-sans">
      {/* 30-Second Intuition (Collapsed behind Reveal toggle to protect active recall) */}
      <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <Lightbulb size={18} className="text-[#ffa116]" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">30-Second Intuition</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowIntuition(prev => !prev)}
              className="gh-btn-secondary flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold text-[#ffa116]"
            >
              {showIntuition ? <EyeOff size={13} /> : <Eye size={13} />}
              {showIntuition ? 'Hide Intuition' : 'Reveal Intuition'}
            </button>
            <button
              onClick={() => setActiveTab('sandbox')}
              className="gh-btn-primary flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold"
            >
              <Code size={13} />
              Try in Sandbox
            </button>
          </div>
        </div>
        {showIntuition ? (
          <p className="text-[#c9d1d9] leading-relaxed text-sm mt-2">
            {selectedProblem.explanation_30sec}
          </p>
        ) : (
          <p className="text-xs text-[#8b949e] italic">
            Hidden so you can attempt the logic yourself first. Click <strong>Reveal Intuition</strong> if you need a nudge.
          </p>
        )}
      </div>

      {/* High-Yield Pattern Anchor Card (On-Demand Toggle — Not Auto-Shown) */}
      {activeAnchor && (
        <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Anchor size={15} className="text-[#ffa116]" />
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                Pattern Anchor & Micro-Template
              </span>
              <span className="text-[10px] px-2 py-0.2 rounded bg-[#21262d] text-[#8b949e] border border-[#30363d] font-mono">
                Spoiler Guarded
              </span>
            </div>
            <button
              onClick={() => setShowPatternAnchor(prev => !prev)}
              className="gh-btn-secondary flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold text-[#ffa116]"
            >
              {showPatternAnchor ? <EyeOff size={13} /> : <Eye size={13} />}
              {showPatternAnchor ? 'Hide Pattern Anchor' : 'Show Pattern Anchor'}
            </button>
          </div>

          {showPatternAnchor && (
            <div className="mt-4">
              <PatternAnchorCard
                anchor={activeAnchor}
                onTestRecall={() => openRecallModal(selectedProblem)}
              />
            </div>
          )}
        </div>
      )}

      {/* Brute Force vs Optimal Pattern Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Brute Force Card */}
        <div className="bg-[#da3633]/10 border border-[#da3633]/30 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={16} className="text-[#f85149]" />
            <h3 className="font-bold text-[#f85149] text-xs uppercase tracking-wide">Brute Force (Why It Fails)</h3>
          </div>
          <p className="text-[#e6edf3]/80 text-xs leading-relaxed">
            {selectedProblem.brute_force_note}
          </p>
        </div>

        {/* Optimal Approach Card */}
        <div className="bg-[#238636]/10 border border-[#238636]/30 rounded-lg p-4 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <Zap size={16} className="text-[#3fb950]" />
                <h3 className="font-bold text-[#3fb950] text-xs uppercase tracking-wide">Optimal Pattern Direction</h3>
              </div>
              <button
                onClick={() => setShowOptimalApproach(prev => !prev)}
                className="text-xs text-[#3fb950] hover:underline flex items-center gap-1 font-medium"
              >
                {showOptimalApproach ? <EyeOff size={13} /> : <Eye size={13} />}
                {showOptimalApproach ? 'Hide' : 'Peek Pattern'}
              </button>
            </div>
            {showOptimalApproach ? (
              <p className="text-[#e6edf3] text-xs leading-relaxed">
                {selectedProblem.optimal_approach}
              </p>
            ) : (
              <p className="text-[#8b949e] text-xs italic py-1">
                Pattern clue hidden. Click "Peek Pattern" if you need high-level direction before writing code.
              </p>
            )}
          </div>
          <div className="mt-2 pt-2 border-t border-[#238636]/20 text-[11px] text-[#3fb950] font-mono">
            Pattern: {selectedProblem.pattern}
          </div>
        </div>
      </div>

      {/* Target Complexity */}
      <div className="flex gap-3 flex-wrap">
        <div className="flex items-center gap-2 px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-md">
          <Clock size={15} className="text-[#58a6ff]" />
          <div>
            <p className="text-[10px] text-[#8b949e] uppercase font-semibold">Target Time</p>
            <p className="text-[#e6edf3] font-bold font-mono text-xs">{selectedProblem.time_complexity}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 bg-[#161b22] border border-[#30363d] rounded-md">
          <Database size={15} className="text-[#bc8cff]" />
          <div>
            <p className="text-[10px] text-[#8b949e] uppercase font-semibold">Target Space</p>
            <p className="text-[#e6edf3] font-bold font-mono text-xs">{selectedProblem.space_complexity}</p>
          </div>
        </div>
      </div>

      {/* Progressive Hints Section */}
      <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-4">
        <div className="flex items-center gap-2 mb-3">
          <HelpCircle size={16} className="text-[#ffa116]" />
          <h3 className="text-xs font-bold text-[#e6edf3]">Progressive Hints</h3>
          <span className="text-[11px] text-[#8b949e]">(Reveal step-by-step without spoiling the code)</span>
        </div>
        <div className="space-y-2">
          {/* Hint 1 */}
          <div className="border border-[#30363d] rounded-md overflow-hidden bg-[#0d1117]">
            <button
              onClick={() => setActiveHint(activeHint === 1 ? 0 : 1)}
              className="w-full text-left px-3 py-2 text-xs font-semibold text-[#c9d1d9] hover:bg-[#161b22] flex justify-between items-center"
            >
              <span>💡 Hint 1: Core Data Structure to Consider</span>
              <span className="text-[#8b949e] font-mono">{activeHint === 1 ? '▲' : '▼'}</span>
            </button>
            {activeHint === 1 && (
              <div className="px-3 py-2 text-xs text-[#e6edf3] border-t border-[#30363d] bg-[#161b22]/50">
                To achieve the optimal {selectedProblem.time_complexity} time, consider leveraging the <strong className="text-[#ffa116]">{selectedProblem.pattern}</strong> pattern. Think about what state needs to be remembered as you traverse the input.
              </div>
            )}
          </div>

          {/* Hint 2 */}
          <div className="border border-[#30363d] rounded-md overflow-hidden bg-[#0d1117]">
            <button
              onClick={() => setActiveHint(activeHint === 2 ? 0 : 2)}
              className="w-full text-left px-3 py-2 text-xs font-semibold text-[#c9d1d9] hover:bg-[#161b22] flex justify-between items-center"
            >
              <span>⚠️ Hint 2: Edge Cases & Boundary Conditions</span>
              <span className="text-[#8b949e] font-mono">{activeHint === 2 ? '▲' : '▼'}</span>
            </button>
            {activeHint === 2 && (
              <div className="px-3 py-2 text-xs text-[#e6edf3] border-t border-[#30363d] bg-[#161b22]/50">
                Watch out for: empty collections, single-element inputs, negative numbers/duplicates, and out-of-bounds pointer moves before accessing indices.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Optimal Python Solution — Locked Behind Active Recall */}
      <div className="bg-[#161b22] border border-[#30363d] rounded-lg overflow-hidden shadow-xs">
        <div className="px-4 py-2.5 bg-[#161b22] border-b border-[#30363d] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp size={15} className="text-[#ffa116]" />
            <h2 className="text-xs font-bold text-white">Optimal Reference Solution (Python)</h2>
            <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-[#21262d] text-[#8b949e] border border-[#30363d]">
              {showSolution ? 'REVEALED' : 'LOCKED FOR PRACTICE'}
            </span>
          </div>

          <button
            onClick={() => setShowSolution(prev => !prev)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
              showSolution
                ? 'gh-btn-secondary'
                : 'lc-btn-orange shadow-xs'
            }`}
          >
            {showSolution ? <Lock size={12} /> : <Unlock size={12} />}
            {showSolution ? 'Hide Solution' : 'Reveal Solution'}
          </button>
        </div>

        {showSolution ? (
          <div>
            <div className="px-4 py-2 bg-[#161b22] border-b border-[#30363d] text-xs text-[#8b949e] flex items-center justify-between">
              <span>Solution revealed. Study the logic and compare with your sandbox code.</span>
              <button
                onClick={() => setActiveTab('sandbox')}
                className="text-[#58a6ff] hover:underline font-semibold"
              >
                Go to Sandbox →
              </button>
            </div>
            <div className="p-0 bg-[#0d1117]">
              <CodeMirror
                value={selectedProblem.solution_code}
                extensions={[python()]}
                theme={oneDark}
                readOnly={true}
                height="280px"
                basicSetup={{ lineNumbers: true, foldGutter: false }}
              />
            </div>
          </div>
        ) : (
          <div className="p-6 text-center flex flex-col items-center justify-center space-y-2 bg-[#0d1117]/60">
            <Lock size={20} className="text-[#8b949e]" />
            <h3 className="text-xs font-bold text-[#c9d1d9]">Solution Hidden for Active Recall</h3>
            <p className="text-xs text-[#8b949e] max-w-sm leading-relaxed">
              To maximize learning and retain patterns, write your solution in the <strong>Code & Solve</strong> sandbox first.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setActiveTab('sandbox')}
                className="gh-btn-primary px-3 py-1.5 rounded-md text-xs font-semibold shadow-xs"
              >
                Code in Sandbox
              </button>
              <button
                onClick={() => setShowSolution(true)}
                className="gh-btn-secondary px-3 py-1.5 rounded-md text-xs font-medium"
              >
                Reveal Solution
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
