import { useId, useState } from 'react';
import {
  Play, CheckCircle2, XCircle, Loader2, Terminal, Plus, Trash2, PanelRightClose, Zap, Send, Lock
} from 'lucide-react';

export default function PythonTestCasesPane({
  width,
  isDragging,
  onMinimize,
  onScroll,
  activeSideTab,
  setActiveSideTab,
  testCases,
  builtinCount,
  hiddenCount = 0,
  selectedCaseIdx,
  setSelectedCaseIdx,
  onRunAll,
  onSubmit,
  onRunSingleCase,
  isRunning,
  sandboxResults,
  languageLabel = 'Python 3.12',
  onAddCustomCase,
  onRemoveCustomCase,
  onDebugCase,
  initialParamValues,
  initialInputStr,
  initialExpectedStr,
}) {
  const [customParamValues, setCustomParamValues] = useState(initialParamValues);
  const [customInputStr, setCustomInputStr] = useState(initialInputStr);
  const [customExpectedStr, setCustomExpectedStr] = useState(initialExpectedStr);
  const customIdPrefix = useId();

  const currentTestCase = testCases[selectedCaseIdx] || testCases[0];
  const passedCount = sandboxResults?.results?.filter((r) => r.passed).length || 0;
  const totalCount = sandboxResults?.results?.length || 0;

  const handleSubmitCustom = () => {
    const added = onAddCustomCase({ customParamValues, customInputStr, customExpectedStr });
    if (added) {
      setCustomExpectedStr('');
    }
  };

  return (
    <div
      style={{ '--pane-w': `${width}px` }}
      className={`w-full md:w-[var(--pane-w)] shrink-0 flex flex-col bg-[#0d1117] h-full overflow-hidden border-l border-[#30363d] ${
        isDragging ? '' : 'transition-[width] duration-200 ease-out'
      }`}
    >
      {/* Pane Header Tabs + Minimize Button */}
      <div role="tablist" aria-label="Test cases and results" className="flex items-center border-b border-[#30363d] bg-[#161b22]">
        <button
          role="tab"
          aria-selected={activeSideTab === 'cases'}
          type="button"
          onClick={() => setActiveSideTab('cases')}
          className={`flex-1 py-2 text-xs font-semibold text-center transition-colors border-b-2 -mb-[1px] ${
            activeSideTab === 'cases'
              ? 'border-[#ffa116] text-white bg-[#0d1117]'
              : 'border-transparent text-[#8b949e] hover:text-[#c9d1d9]'
          }`}
        >
          Test Cases ({testCases.length})
        </button>
        <button
          role="tab"
          aria-selected={activeSideTab === 'results'}
          type="button"
          onClick={() => setActiveSideTab('results')}
          className={`flex-1 py-2 text-xs font-semibold text-center transition-colors border-b-2 -mb-[1px] flex items-center justify-center gap-1.5 ${
            activeSideTab === 'results'
              ? 'border-[#ffa116] text-white bg-[#0d1117]'
              : 'border-transparent text-[#8b949e] hover:text-[#c9d1d9]'
          }`}
        >
          <span>Test Results</span>
          {sandboxResults?.results && (
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-bold font-mono ${
                passedCount === totalCount
                  ? 'bg-[#238636]/20 text-[#3fb950] border border-[#238636]/40'
                  : 'bg-[#da3633]/20 text-[#f85149] border border-[#da3633]/40'
              }`}
            >
              {passedCount}/{totalCount}
            </span>
          )}
        </button>
        <button
          type="button"
          aria-label="Minimize Test Cases panel"
          onClick={onMinimize}
          className="px-2.5 py-2 text-[#8b949e] hover:text-white hover:bg-[#21262d] transition-colors border-l border-[#30363d]"
          title="Minimize Test Cases panel"
        >
          <PanelRightClose size={14} />
        </button>
      </div>

      {/* Pane Content */}
      <div onScroll={onScroll} className="flex-1 overflow-y-auto p-4 space-y-4">
        {activeSideTab === 'cases' ? (
          <>
            {/* Case Selector Buttons */}
            <div className="flex gap-1.5 flex-wrap">
              {testCases.map((tc, idx) => {
                const isCustom = idx >= builtinCount;
                return (
                  <div key={idx} className="inline-flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setSelectedCaseIdx(idx)}
                      className={`px-2.5 py-1 rounded-md text-xs font-mono font-medium transition-colors ${
                        selectedCaseIdx === idx
                          ? 'bg-[#21262d] text-white border border-[#30363d] shadow-xs'
                          : 'bg-[#161b22] text-[#8b949e] hover:bg-[#21262d]'
                      }`}
                    >
                      {tc.label || `Case ${idx + 1}`}
                    </button>
                    {isCustom && onRemoveCustomCase && (
                      <button
                        type="button"
                        aria-label={`Remove ${tc.label || 'custom test case'}`}
                        onClick={() => onRemoveCustomCase(idx - builtinCount)}
                        className="p-1 rounded text-[#8b949e] hover:text-[#f85149] transition-colors"
                        title="Remove custom test case"
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Selected Test Case Card */}
            {currentTestCase && (
              <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-3.5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#58a6ff] font-mono">
                    {currentTestCase.label || `Case ${selectedCaseIdx + 1}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => (onRunSingleCase ? onRunSingleCase(selectedCaseIdx) : onRunAll())}
                    className="text-[11px] text-[#3fb950] hover:text-[#56d364] flex items-center gap-1 font-semibold"
                  >
                    <Play size={10} className="fill-[#3fb950]" /> Test This
                  </button>
                </div>

                <div>
                  <p className="text-[11px] text-[#8b949e] font-semibold mb-1.5">Input Parameters</p>
                  <div className="space-y-1.5">
                    {Object.entries(currentTestCase.input || {}).map(([k, v]) => (
                      <div
                        key={k}
                        className="px-3 py-2 bg-[#0d1117] rounded-lg border border-[#30363d] font-mono text-xs"
                      >
                        <span className="text-[#8b949e] text-[11px] block mb-0.5">{k} =</span>
                        <span className="text-[#58a6ff] whitespace-pre-wrap break-words block">
                          {JSON.stringify(v)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] text-[#8b949e] font-semibold mb-1.5">Expected Output</p>
                  <div className="px-3 py-2 bg-[#0d1117] rounded-lg border border-[#30363d] font-mono text-xs text-[#3fb950] whitespace-pre-wrap break-words">
                    {JSON.stringify(currentTestCase.expected)}
                  </div>
                </div>
              </div>
            )}

            {/* Add Custom Test Case Box */}
            <div className="border-t border-[#30363d] pt-3 space-y-2.5">
              <p className="text-xs font-bold text-gray-300 flex items-center gap-1">
                <Plus size={13} className="text-[#ffa116]" /> Add Custom Test Case
              </p>
              {Object.keys(customParamValues).length > 0 ? (
                <div className="space-y-2">
                  {Object.entries(customParamValues).map(([k, val]) => (
                    <div key={k}>
                      <label htmlFor={`${customIdPrefix}-${k}`} className="text-[11px] font-mono text-[#8b949e] block mb-1">
                        {k} =
                      </label>
                      <input
                        id={`${customIdPrefix}-${k}`}
                        type="text"
                        value={val}
                        onChange={(e) => setCustomParamValues((prev) => ({ ...prev, [k]: e.target.value }))}
                        className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#e6edf3] focus:outline-none focus:border-[#58a6ff]"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div>
                  <label htmlFor={`${customIdPrefix}-raw-input`} className="text-[10px] text-[#8b949e] block mb-1">
                    Input (JSON object)
                  </label>
                  <input
                    id={`${customIdPrefix}-raw-input`}
                    type="text"
                    value={customInputStr}
                    onChange={(e) => setCustomInputStr(e.target.value)}
                    placeholder='{"nums": [1,2,3], "target": 4}'
                    className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#e6edf3] focus:outline-none focus:border-[#58a6ff]"
                  />
                </div>
              )}
              <div>
                <label htmlFor={`${customIdPrefix}-expected`} className="text-[11px] text-[#8b949e] block mb-1">
                  Expected Output (JSON)
                </label>
                <input
                  id={`${customIdPrefix}-expected`}
                  type="text"
                  value={customExpectedStr}
                  onChange={(e) => setCustomExpectedStr(e.target.value)}
                  placeholder="[0, 2]"
                  className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#3fb950] focus:outline-none focus:border-[#58a6ff]"
                />
              </div>
              <button
                type="button"
                onClick={handleSubmitCustom}
                className="w-full py-1.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-[#e6edf3] rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1"
              >
                <Plus size={12} /> Add to Test Suite
              </button>
            </div>
          </>
        ) : (
          <>
            {!sandboxResults && !isRunning && (
              <div className="p-8 text-center text-[#8b949e] text-xs">
                <Terminal size={28} className="mx-auto mb-2 opacity-40" />
                <p>Click <strong>"Run Tests"</strong> (or press Ctrl+Enter) to run all test cases.</p>
              </div>
            )}

            {isRunning && (
              <div className="p-8 text-center text-indigo-400 text-xs flex flex-col items-center gap-2">
                <Loader2 size={24} className="animate-spin" />
                <span>Executing code in {languageLabel} runtime...</span>
              </div>
            )}

            {sandboxResults?.error && (
              <div className="p-3 bg-red-950/80 border border-red-800 rounded-lg text-xs font-mono text-red-300 whitespace-pre-wrap">
                {sandboxResults.error}
              </div>
            )}

            {sandboxResults?.results && (
              <div className="space-y-3">
                <div
                  className={`p-3 rounded-lg border flex items-center justify-between flex-wrap gap-2 ${
                    totalCount === 0
                      ? 'bg-[#161b22] border-[#30363d] text-[#8b949e]'
                      : passedCount === totalCount
                        ? 'bg-green-950/60 border-green-800 text-green-300'
                        : 'bg-red-950/60 border-red-800 text-red-300'
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold font-mono block">
                      {totalCount === 0
                        ? 'No test cases configured for this problem'
                        : passedCount === totalCount
                          ? (sandboxResults.isSubmission
                              ? `Accepted! ${passedCount}/${totalCount} Passed ✓`
                              : `Sample Cases Passed (${passedCount}/${totalCount})`)
                          : `${passedCount} of ${totalCount} Passed`}
                    </span>
                    {sandboxResults.isSubmission && sandboxResults.hiddenTotal > 0 && (
                      <span className="text-[10px] opacity-90 font-mono">
                        Hidden Edge Cases: {sandboxResults.hiddenPassed}/{sandboxResults.hiddenTotal}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {passedCount === totalCount && !sandboxResults.isSubmission && onSubmit && (
                      <button
                        type="button"
                        onClick={onSubmit}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#238636] hover:bg-[#2ea043] text-white text-[11px] font-bold"
                      >
                        <Send size={11} />
                        Submit{hiddenCount ? ` (+${hiddenCount} Hidden)` : ''}
                      </button>
                    )}
                    {sandboxResults.isSubmission && passedCount === totalCount && (
                      <span className="text-[11px] font-semibold text-[#3fb950]">
                        Marked Solved!
                      </span>
                    )}
                  </div>
                </div>

                {sandboxResults.results.map((r, i) => (
                  <div
                    key={i}
                    className={`p-3 rounded-xl border text-xs font-mono space-y-1.5 ${
                      r.passed ? 'bg-green-950/20 border-green-900/60' : 'bg-red-950/20 border-red-900/60'
                    }`}
                  >
                    <div className="flex items-center justify-between pb-1 border-b border-gray-800">
                      <div className="flex items-center gap-1.5 font-bold">
                        {r.passed ? <CheckCircle2 size={14} className="text-green-400" /> : <XCircle size={14} className="text-red-400" />}
                        {r.isHidden && <Lock size={11} className="text-[#8b949e]" />}
                        <span className={r.passed ? 'text-green-300' : 'text-red-300'}>{r.label || `Case ${i + 1}`}</span>
                      </div>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          r.passed ? 'bg-green-900/60 text-green-300' : 'bg-red-900/60 text-red-300'
                        }`}
                      >
                        {r.passed ? 'PASSED' : 'FAILED'}
                      </span>
                    </div>

                    {(!r.isHidden || !r.passed) && (
                      <>
                        <div>
                          <span className="text-[#8b949e] text-[10px] block">Input</span>
                          <span className="text-gray-300 text-[11px] break-all">{JSON.stringify(r.input)}</span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-[#8b949e] text-[10px] block">Expected</span>
                            <span className="text-green-400 text-[11px] break-all">{JSON.stringify(r.expected)}</span>
                          </div>
                          <div>
                            <span className="text-[#8b949e] text-[10px] block">Your Output</span>
                            <span className={r.passed ? 'text-green-400 text-[11px] break-all' : 'text-red-400 text-[11px] break-all'}>
                              {JSON.stringify(r.actual)}
                            </span>
                          </div>
                        </div>
                      </>
                    )}

                    {r.isHidden && r.passed && (
                      <p className="text-[11px] text-[#3fb950]/80 font-sans">Hidden edge case verified cleanly.</p>
                    )}

                    {r.stdout && (
                      <div className="pt-1 border-t border-gray-800">
                        <span className="text-yellow-400 text-[10px] block">Stdout Print:</span>
                        <pre className="text-yellow-200 text-[10px] whitespace-pre-wrap">{r.stdout}</pre>
                      </div>
                    )}

                    {r.error && (
                      <div className="pt-1 border-t border-gray-800">
                        <span className="text-red-400 text-[10px] block">Error:</span>
                        <pre className="text-red-300 text-[10px] whitespace-pre-wrap">{r.error}</pre>
                      </div>
                    )}

                    {!r.passed && onDebugCase && (
                      <div className="pt-1.5 border-t border-red-900/50 flex justify-end">
                        <button
                          type="button"
                          onClick={() => onDebugCase(i)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#1f6feb]/20 hover:bg-[#1f6feb]/35 border border-[#58a6ff]/40 text-[#79c0ff] text-[11px] font-sans font-semibold transition-colors"
                          title="Step-trace your code specifically with this failing test input"
                        >
                          <Zap size={11} />
                          Debug in Dry-Run →
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
