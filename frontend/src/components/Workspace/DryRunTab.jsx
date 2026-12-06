import { useState, useEffect, useRef, useMemo } from 'react';
import useAppStore from '../../stores/appStore';
import CodeMirror from '@uiw/react-codemirror';
import { python } from '@codemirror/lang-python';
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view';
import { oneDark } from '@codemirror/theme-one-dark';
import PlaybackControls from '../DryRun/PlaybackControls';
import VariableInspector from '../DryRun/VariableInspector';
import StepLogTable from '../DryRun/StepLogTable';
import { Play, Loader2, AlertCircle, Code, ArrowRight, Sparkles, FastForward } from 'lucide-react';
import { generateLevel3Blank } from '../../utils/fadedCodeGenerator';

const EMPTY_CASES = [];
const VIEW_ACTIVE_LINE = new WeakMap();

const traceHighlightPlugin = ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = this.buildDecorations(view);
    }
    update(update) {
      if (update.docChanged || update.viewportChanged || update.transactions.length > 0) {
        this.decorations = this.buildDecorations(update.view);
      }
    }
    buildDecorations(view) {
      const lineNo = VIEW_ACTIVE_LINE.get(view) || 0;
      if (!lineNo || lineNo < 1 || lineNo > view.state.doc.lines) {
        return Decoration.none;
      }
      const line = view.state.doc.line(lineNo);
      return Decoration.set([
        Decoration.line({
          attributes: {
            style: 'background-color: rgba(255, 161, 22, 0.22); border-left: 3px solid #ffa116;',
          },
        }).range(line.from),
      ]);
    }
  },
  { decorations: (v) => v.decorations }
);

export default function DryRunTab({ onScroll }) {
  const selectedProblem = useAppStore((s) => s.selectedProblem);
  const sandboxCode = useAppStore((s) => s.sandboxCode);
  const codeLanguage = useAppStore((s) => s.codeLanguage);
  const setCodeLanguage = useAppStore((s) => s.setCodeLanguage);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const traceResult = useAppStore((s) => s.traceResult);
  const activeTraceCaseIdx = useAppStore((s) => s.activeTraceCaseIdx);
  const isTracing = useAppStore((s) => s.isTracing);
  const currentStep = useAppStore((s) => s.currentStep);
  const setCurrentStep = useAppStore((s) => s.setCurrentStep);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const setIsPlaying = useAppStore((s) => s.setIsPlaying);
  const playSpeed = useAppStore((s) => s.playSpeed);
  const runTrace = useAppStore((s) => s.runTrace);
  const notify = useAppStore((s) => s.notify);
  const editorPrefs = useAppStore((s) => s.editorPrefs);
  const customCases = useAppStore((s) =>
    selectedProblem?.id ? (s.customCasesById[selectedProblem.id] || EMPTY_CASES) : EMPTY_CASES
  );

  const allCases = [...(selectedProblem?.test_cases || []), ...customCases];

  const [selectedTestCase, setSelectedTestCase] = useState(() => activeTraceCaseIdx || 0);
  const [useCustom, setUseCustom] = useState(() => allCases.length === 0);
  const [customInput, setCustomInput] = useState(() =>
    selectedProblem?.test_cases?.[0]?.input ? JSON.stringify(selectedProblem.test_cases[0].input) : '{}'
  );
  const playRef = useRef(null);
  const dryRunViewRef = useRef(null);

  const steps = traceResult?.steps || [];
  const currentStepData = steps[currentStep];
  const prevStepData = currentStep > 0 ? steps[currentStep - 1] : null;
  const activeTraceLine = currentStepData?.line_number || 0;

  const cmExtensions = useMemo(() => {
    const fontSize = editorPrefs?.fontSize ?? 13;
    const exts = [
      python(),
      EditorView.editable.of(false),
      EditorView.theme({ '&': { fontSize: `${fontSize}px` } }),
      traceHighlightPlugin,
    ];
    if (editorPrefs?.wordWrapPython) {
      exts.push(EditorView.lineWrapping);
    }
    return exts;
  }, [editorPrefs?.fontSize, editorPrefs?.wordWrapPython]);

  const previewCmExtensions = useMemo(() => {
    const fontSize = editorPrefs?.fontSize ?? 13;
    const exts = [python(), EditorView.theme({ '&': { fontSize: `${fontSize}px` } })];
    if (editorPrefs?.wordWrapPython) {
      exts.push(EditorView.lineWrapping);
    }
    return exts;
  }, [editorPrefs?.fontSize, editorPrefs?.wordWrapPython]);

  useEffect(() => {
    const view = dryRunViewRef.current;
    if (!view) return;
    VIEW_ACTIVE_LINE.set(view, activeTraceLine);
    view.dispatch({});
  }, [activeTraceLine]);

  const jumpToLineInTrace = (lineNo) => {
    if (!steps.length || !lineNo) return;
    for (let offset = 1; offset <= steps.length; offset += 1) {
      const idx = (currentStep + offset) % steps.length;
      if (steps[idx].line_number === lineNo) {
        setIsPlaying(false);
        setCurrentStep(idx);
        return;
      }
    }
    notify(`Line ${lineNo} did not execute during this trace.`, 'info', 2000);
  };

  const handleJumpNextChange = () => {
    if (!steps.length) return;
    for (let idx = currentStep + 1; idx < steps.length; idx += 1) {
      const prevVars = JSON.stringify(steps[idx - 1]?.variables || {});
      const curVars = JSON.stringify(steps[idx]?.variables || {});
      if (prevVars !== curVars) {
        setIsPlaying(false);
        setCurrentStep(idx);
        return;
      }
    }
    notify('Reached final variable update in this trace.', 'info', 2000);
  };

  // Strictly use the code written by the user (fallback only to blank signature stub, never reference solution)
  const userCode = sandboxCode && sandboxCode.trim()
    ? sandboxCode
    : generateLevel3Blank(selectedProblem);

  const isOnlyStub = !userCode || /^\s*def\s+[^\n]+:\s*(pass|\.\.\.|#[^\n]*|\s)*$/s.test(userCode);

  // Autoplay steps cleanly
  useEffect(() => {
    if (isPlaying && steps.length > 0) {
      playRef.current = setInterval(() => {
        const cur = useAppStore.getState().currentStep;
        if (cur < steps.length - 1) {
          setCurrentStep(cur + 1);
        } else {
          setIsPlaying(false);
        }
      }, playSpeed);
    }
    return () => clearInterval(playRef.current);
  }, [isPlaying, playSpeed, steps.length, setCurrentStep, setIsPlaying]);

  const handleRunTrace = async () => {
    let customInputParsed = null;
    if (useCustom) {
      try {
        customInputParsed = JSON.parse(customInput);
      } catch {
        notify('Invalid JSON input for dry-run trace.', 'error');
        return;
      }
    } else if (selectedTestCase >= (selectedProblem?.test_cases?.length || 0)) {
      customInputParsed = allCases[selectedTestCase]?.input || null;
    }
    const useIndex = !useCustom && customInputParsed === null ? selectedTestCase : null;
    await runTrace(selectedProblem.id, useIndex, customInputParsed, userCode);
  };

  if (codeLanguage !== 'python') {
    return (
      <div onScroll={onScroll} className="h-full overflow-y-auto p-6 bg-[#0d1117] font-sans">
        <div className="max-w-xl mx-auto bg-[#161b22] border border-[#30363d] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-white font-bold text-sm">
            <Code size={16} className="text-[#ffa116]" />
            <span>Step-by-Step Dry-Run Runs Python 3.12</span>
          </div>
          <p className="text-xs text-[#8b949e] leading-relaxed">
            Line-by-line variable inspection uses Pyodide&apos;s live Python execution tracer.
            You are currently editing in <strong className="text-[#e6edf3]">{codeLanguage}</strong> (your draft stays auto-saved).
          </p>
          <div className="flex items-center gap-2 flex-wrap pt-1">
            <button
              type="button"
              onClick={() => setCodeLanguage('python')}
              className="gh-btn-primary px-3.5 py-1.5 rounded-lg text-xs font-bold"
            >
              Switch to Python 3.12 Draft
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sandbox')}
              className="gh-btn-secondary px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#e6edf3]"
            >
              Back to Code & Solve
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div onScroll={onScroll} className="h-full overflow-y-auto p-5 space-y-4 bg-[#0d1117] font-sans">
      {/* Top Card: Your Code + Test Case Selector */}
      <div className="bg-[#161b22] rounded-xl border border-[#30363d] p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <Code size={14} className="text-[#ffa116]" />
              Dry-Run Your Written Code
            </h3>
            <p className="text-[11px] text-[#8b949e] mt-0.5">
              Traces strictly the Python code you wrote in <strong className="text-[#c9d1d9]">Code & Solve</strong> step by step.
            </p>
          </div>
          <button
            onClick={() => setActiveTab('sandbox')}
            className="text-xs text-[#58a6ff] hover:underline font-medium flex items-center gap-1"
          >
            Edit Code in Sandbox <ArrowRight size={12} />
          </button>
        </div>

        {isOnlyStub && (
          <div className="p-3 rounded-lg bg-[#ffa116]/10 border border-[#ffa116]/30 text-xs text-[#ffc01e] flex items-center justify-between gap-3">
            <span>
              Your editor still contains only the empty <code className="font-mono bg-[#0d1117] px-1 rounded">pass</code> stub. Write your logic first (here or in Code & Solve) to watch each line execute!
            </span>
          </div>
        )}

        {/* Test Case Picker (Includes custom test cases) */}
        <div className="flex gap-2 flex-wrap">
          {allCases.map((tc, i) => (
            <button
              key={i}
              type="button"
              onClick={() => { setSelectedTestCase(i); setUseCustom(false); }}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors border ${
                !useCustom && selectedTestCase === i
                  ? 'bg-[#21262d] text-[#ffa116] border-[#ffa116]/60'
                  : 'bg-[#0d1117] text-[#8b949e] border-[#30363d] hover:text-white'
              }`}
            >
              {tc.label || `Case ${i + 1}`}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setUseCustom(true)}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors border ${
              useCustom
                ? 'bg-[#21262d] text-[#58a6ff] border-[#58a6ff]/60'
                : 'bg-[#0d1117] text-[#8b949e] border-[#30363d] hover:text-white'
            }`}
          >
            Custom Input
          </button>
        </div>

        {!useCustom && allCases[selectedTestCase] && (
          <div className="bg-[#0d1117] border border-[#30363d] rounded-lg px-3 py-2 font-mono text-xs flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              <span className="text-[#8b949e]">Input: </span>
              <span className="text-[#58a6ff]">{JSON.stringify(allCases[selectedTestCase].input)}</span>
            </span>
            <span>
              <span className="text-[#8b949e]">Expected: </span>
              <span className="text-[#3fb950]">{JSON.stringify(allCases[selectedTestCase].expected)}</span>
            </span>
          </div>
        )}

        {useCustom && (
          <input
            type="text"
            value={customInput}
            onChange={e => setCustomInput(e.target.value)}
            className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-3 py-2 font-mono text-xs text-[#3fb950] focus:outline-none focus:border-[#58a6ff]"
            placeholder='{"nums": [2, 7, 11, 15], "target": 9}'
          />
        )}

        {/* Inline Editable Code Preview when no steps yet so user always sees what will trace */}
        {steps.length === 0 && (
          <div>
            <span className="text-[11px] font-mono text-[#8b949e] block mb-1">Your Code to Trace:</span>
            <div className="border border-[#30363d] rounded-lg overflow-hidden">
              <CodeMirror
                value={userCode}
                onChange={(val) => setSandboxCode(val)}
                extensions={previewCmExtensions}
                theme={oneDark}
                maxHeight="220px"
                basicSetup={{ lineNumbers: true, foldGutter: false }}
              />
            </div>
          </div>
        )}

        <button
          onClick={handleRunTrace}
          disabled={isTracing}
          className="gh-btn-primary flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold disabled:opacity-50"
        >
          {isTracing ? <Loader2 size={14} className="animate-spin" /> : <Play size={13} className="fill-white" />}
          {isTracing ? 'Tracing Your Code...' : 'Trace My Code'}
        </button>
      </div>

      {/* Error */}
      {traceResult?.error && (
        <div className="bg-[#da3633]/10 border border-[#da3633]/40 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle size={16} className="text-[#f85149] flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-[#f85149] font-semibold text-xs">Execution Error in Your Code</p>
            <p className="text-[#f85149]/90 text-xs mt-1 font-mono whitespace-pre-wrap">{traceResult.error}</p>
          </div>
        </div>
      )}

      {/* Results */}
      {steps.length > 0 && (
        <>
          {/* Summary + Plain-English Spotlight */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2 bg-[#161b22] rounded-xl border border-[#30363d] p-4 flex items-start gap-3">
              <div className="p-2 rounded-lg bg-[#ffa116]/15 text-[#ffa116] border border-[#ffa116]/30 shrink-0">
                <Sparkles size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#ffa116]">
                  Step {currentStep + 1} of {steps.length} • Line {currentStepData?.line_number}
                </p>
                <p className="text-sm font-semibold text-white mt-0.5 break-words">
                  {currentStepData?.step_explanation || 'Running...'}
                </p>
                {currentStepData?.code_line && (
                  <code className="inline-block mt-1.5 px-2 py-0.5 bg-[#0d1117] border border-[#30363d] rounded text-xs font-mono text-[#3fb950]">
                    {currentStepData.code_line}
                  </code>
                )}
              </div>
            </div>

            <div className="bg-[#161b22] rounded-xl border border-[#30363d] p-4 flex flex-col justify-center">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#8b949e]">Your Output:</span>
                <span className="font-mono text-[#3fb950] font-bold">{JSON.stringify(traceResult?.final_output)}</span>
              </div>
              <div className="flex items-center justify-between text-xs mt-1.5">
                <span className="text-[#8b949e]">Total Steps:</span>
                <span className="font-mono text-[#58a6ff] font-bold">{steps.length}</span>
              </div>
            </div>
          </div>

          {/* Playback Controls */}
          <PlaybackControls totalSteps={steps.length} />

          {/* Split View: Your Code Highlighter (Left) + Unwrapped Live Memory (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#161b22] rounded-xl border border-[#30363d] overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 bg-[#0d1117] border-b border-[#30363d] text-xs font-bold text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span>Your Executed Code</span>
                  <span className="text-[10px] font-normal text-[#8b949e] hidden sm:inline">
                    (Click any line to jump to its step)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleJumpNextChange}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-[10px] font-semibold text-[#79c0ff] transition-colors"
                    title="Jump to the next step where variables change"
                  >
                    <FastForward size={11} />
                    Next Change
                  </button>
                  {currentStepData && (
                    <span className="text-[#ffa116] font-mono">Line {currentStepData.line_number}</span>
                  )}
                </div>
              </div>
              <div
                className="relative dryrun-code-viewer cursor-pointer"
                onClick={(e) => {
                  const view = dryRunViewRef.current;
                  if (!view) return;
                  const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
                  if (pos != null) {
                    const lineNo = view.state.doc.lineAt(pos).number;
                    jumpToLineInTrace(lineNo);
                  }
                }}
              >
                <CodeMirror
                  value={userCode}
                  editable={false}
                  readOnly={true}
                  onCreateEditor={(view) => {
                    dryRunViewRef.current = view;
                    VIEW_ACTIVE_LINE.set(view, activeTraceLine);
                    view.dispatch({});
                  }}
                  extensions={cmExtensions}
                  theme={oneDark}
                  basicSetup={{ lineNumbers: true, foldGutter: false }}
                />
              </div>
            </div>

            <VariableInspector step={currentStepData} prevStep={prevStepData} />
          </div>

          {/* Step Log Table */}
          <StepLogTable steps={steps} currentStep={currentStep} onStepClick={setCurrentStep} />
        </>
      )}
    </div>
  );
}
