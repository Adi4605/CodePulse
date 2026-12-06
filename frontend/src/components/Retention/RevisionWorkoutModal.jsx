import { useState, useMemo, useEffect } from 'react';
import {
  X, CheckCircle2, Play, Loader2, ArrowRight, Lightbulb,
  Trophy, Brain, StickyNote
} from 'lucide-react';
import useAppStore from '../../stores/appStore';
import { runCode, runSqlQuery } from '../../api/client';
import { executePythonBatchWithFallback } from '../../utils/pyodideRunner';
import { UNORDERED_PROBLEM_IDS } from '../../utils/languages';
import { extractApiError } from '../../utils/errorMessage';
import Modal from '../Common/Modal';
import CodeMirror from '@uiw/react-codemirror';
import { python } from '@codemirror/lang-python';
import { sql } from '@codemirror/lang-sql';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  generateLevel1Faded,
  generateLevel2Scaffold,
  generateLevel3Blank,
  peekNextCodeLine,
  generateSqlLevel1Faded,
  generateSqlLevel2Scaffold,
  generateSqlLevel3Blank,
  peekNextSqlClause
} from '../../utils/fadedCodeGenerator';
import { fireConfettiBurst } from '../../utils/confetti';

export default function RevisionWorkoutModal() {
  const isRevisionWorkoutOpen = useAppStore((s) => s.isRevisionWorkoutOpen);
  const workoutQueue = useAppStore((s) => s.workoutQueue);
  const workoutIndex = useAppStore((s) => s.workoutIndex);
  const nextWorkoutItem = useAppStore((s) => s.nextWorkoutItem);
  const closeRevisionWorkout = useAppStore((s) => s.closeRevisionWorkout);
  const days = useAppStore((s) => s.days);
  const sqlPhases = useAppStore((s) => s.sqlPhases);
  const submitRecallReview = useAppStore((s) => s.submitRecallReview);
  const savePassingSolution = useAppStore((s) => s.savePassingSolution);
  const userNotesById = useAppStore((s) => s.userNotesById);
  const fetchUserNote = useAppStore((s) => s.fetchUserNote);
  const [isCompletedAll, setIsCompletedAll] = useState(false);

  const currentItem = workoutQueue?.[workoutIndex];
  const isSql = currentItem?.type === 'sql' || currentItem?.problem_id?.startsWith?.('sql_');

  const fullProblem = useMemo(() => {
    if (!currentItem) return null;
    const pid = currentItem.problem_id || currentItem.id;
    if (isSql) {
      return sqlPhases.flatMap((p) => p.questions || []).find((q) => q.id === pid) || currentItem;
    }
    return days.flatMap((d) => d.problems || []).find((p) => p.id === pid) || currentItem;
  }, [currentItem, days, sqlPhases, isSql]);

  const activeProblemId = fullProblem?.id || currentItem?.problem_id || currentItem?.id;
  const savedWorkoutNote = activeProblemId ? userNotesById[activeProblemId]?.content : '';

  useEffect(() => {
    if (isRevisionWorkoutOpen && activeProblemId) {
      fetchUserNote(activeProblemId);
    }
  }, [isRevisionWorkoutOpen, activeProblemId, fetchUserNote]);

  if (!isRevisionWorkoutOpen || !workoutQueue || workoutQueue.length === 0) return null;

  const totalQuestions = workoutQueue.length;

  return (
    <RevisionWorkoutInner
      key={`${workoutIndex}_${fullProblem?.id || ''}`}
      fullProblem={fullProblem}
      isSql={isSql}
      savedNote={savedWorkoutNote}
      workoutIndex={workoutIndex}
      totalQuestions={totalQuestions}
      isCompletedAll={isCompletedAll}
      setIsCompletedAll={setIsCompletedAll}
      nextWorkoutItem={nextWorkoutItem}
      closeRevisionWorkout={closeRevisionWorkout}
      submitRecallReview={submitRecallReview}
      savePassingSolution={savePassingSolution}
    />
  );
}

function RevisionWorkoutInner({
  fullProblem,
  isSql,
  savedNote,
  workoutIndex,
  totalQuestions,
  isCompletedAll,
  setIsCompletedAll,
  nextWorkoutItem,
  closeRevisionWorkout,
  submitRecallReview,
  savePassingSolution,
}) {
  const [code, setCode] = useState(() =>
    fullProblem ? (isSql ? generateSqlLevel2Scaffold(fullProblem) : generateLevel2Scaffold(fullProblem)) : ''
  );
  const [activeLevel, setActiveLevel] = useState('level2');
  const [activeHint, setActiveHint] = useState(null);
  const [hintCount, setHintCount] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [passed, setPassed] = useState(false);
  const [testResults, setTestResults] = useState(null);

  const handleLevelChange = (lvl) => {
    setActiveLevel(lvl);
    setActiveHint(null);
    if (isSql) {
      if (lvl === 'level3') setCode(generateSqlLevel3Blank(fullProblem.starter_query));
      else if (lvl === 'level2') setCode(generateSqlLevel2Scaffold(fullProblem));
      else if (lvl === 'level1') setCode(generateSqlLevel1Faded(fullProblem.optimal_solution));
      else setCode(fullProblem.optimal_solution || '');
    } else {
      if (lvl === 'level3') setCode(generateLevel3Blank(fullProblem));
      else if (lvl === 'level2') setCode(generateLevel2Scaffold(fullProblem));
      else if (lvl === 'level1') setCode(generateLevel1Faded(fullProblem.solution_code));
      else setCode(fullProblem.solution_code || '');
    }
  };

  const handlePeekHint = () => {
    if (isSql) {
      const hint = peekNextSqlClause(code, fullProblem.optimal_solution);
      if (hint) {
        setActiveHint({ text: hint.clauseText, label: `Clause ${hint.clauseNumber}` });
        setHintCount(c => c + 1);
      }
    } else {
      const hint = peekNextCodeLine(code, fullProblem.solution_code);
      if (hint) {
        setActiveHint({ text: hint.lineText, raw: hint.rawLine, label: `Line ${hint.stepNumber}` });
        setHintCount(c => c + 1);
      }
    }
  };

  const handleInsertHint = () => {
    if (!activeHint) return;
    if (isSql) {
      setCode((prev) => {
        const trimmed = prev.trimEnd();
        const hasSemi = trimmed.endsWith(';');
        const body = hasSemi ? trimmed.slice(0, -1).trimEnd() : trimmed;
        return `${body}\n${activeHint.text}${hasSemi ? ';' : ''}\n`;
      });
    } else {
      const lines = code.split('\n');
      const passIdx = lines.findIndex(l => l.trim() === 'pass');
      if (passIdx !== -1) {
        lines.splice(passIdx, 1, activeHint.raw || activeHint.text);
        setCode(lines.join('\n'));
      } else {
        setCode(prev => `${prev.trimEnd()}\n${activeHint.raw || `    ${activeHint.text}`}\n`);
      }
    }
    setActiveHint(null);
  };

  const handleRunTest = async () => {
    setIsRunning(true);
    setTestResults(null);

    if (isSql) {
      try {
        const resp = await runSqlQuery({ question_id: fullProblem.id, query: code });
        const res = resp.data;
        setIsRunning(false);
        setTestResults(res);
        if (res?.passed) {
          setPassed(true);
          fireConfettiBurst();
          submitRecallReview(
            fullProblem.id,
            hintCount === 0 ? 'instant' : 'hesitant',
            'sql',
            { title: fullProblem.title, pattern: fullProblem.pattern }
          );
          savePassingSolution(fullProblem.id, code, 'sql');
        }
      } catch (err) {
        setIsRunning(false);
        setTestResults({ error: extractApiError(err, 'SQL execution failed.'), passed: false });
      }
    } else {
      try {
        const customCases = useAppStore.getState().customCasesById?.[fullProblem.id] || [];
        const combined = [...(fullProblem.test_cases || []), ...customCases];
        const cases = combined.map((tc) => ({
          input: tc.input,
          expected: tc.expected,
          label: tc.label,
        }));

        const res = await executePythonBatchWithFallback(
          code,
          fullProblem.function_name,
          cases,
          fullProblem.id,
          runCode,
          UNORDERED_PROBLEM_IDS.has(fullProblem.id)
        );
        setIsRunning(false);
        setTestResults(res);

        const allPass = res?.results?.length > 0 && res.results.every((r) => r.passed);
        if (allPass) {
          setPassed(true);
          fireConfettiBurst();
          submitRecallReview(
            fullProblem.id,
            hintCount === 0 ? 'instant' : 'hesitant',
            'python',
            { title: fullProblem.title, pattern: fullProblem.pattern }
          );
          savePassingSolution(fullProblem.id, code, 'python');
        }
      } catch (err) {
        setIsRunning(false);
        setTestResults({ error: err?.response?.data?.detail ? (Array.isArray(err.response.data.detail) ? err.response.data.detail.map((d) => d.msg).join(', ') : String(err.response.data.detail)) : err.message, results: [] });
      }
    }
  };

  const handleNext = () => {
    if (workoutIndex + 1 < totalQuestions) {
      nextWorkoutItem();
    } else {
      setIsCompletedAll(true);
    }
  };

  return (
    <Modal isOpen={true} onClose={closeRevisionWorkout} labelledBy="workout-modal-title">
      <div className="bg-gray-950 border border-indigo-500/40 rounded-2xl w-full max-w-5xl h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Workout Progress Header */}
        <div className="px-6 py-3.5 bg-gray-900 border-b border-gray-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600/30 text-indigo-400 rounded-lg border border-indigo-500/30">
              <Brain size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Daily Revision Workout
                </span>
                <span className="text-xs text-gray-400">
                  Question {workoutIndex + 1} of {totalQuestions}
                </span>
              </div>
              <h2 className="text-sm font-semibold text-gray-200">
                {fullProblem?.title || 'Loading problem...'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Progress bar */}
            <div className="hidden sm:block w-36 bg-gray-800 rounded-full h-2 overflow-hidden border border-gray-700">
              <div
                className="bg-indigo-500 h-full transition-all duration-300"
                style={{ width: `${((workoutIndex + 1) / totalQuestions) * 100}%` }}
              />
            </div>

            <button
              onClick={closeRevisionWorkout}
              className="p-1.5 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-gray-200 transition-colors"
              title="Pause and Exit Workout"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Completed All Screen */}
        {isCompletedAll ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-5">
            <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-indigo-900 to-purple-900 border-2 border-indigo-500/50 flex items-center justify-center text-yellow-400 shadow-xl">
              <Trophy size={40} />
            </div>
            <div>
              <h3 className="text-2xl font-extrabold text-white">Daily Workout Complete!</h3>
              <p className="text-sm text-gray-400 mt-1 max-w-md">
                You successfully revised <strong>{totalQuestions} questions</strong> today. Your spaced repetition intervals have been automatically advanced!
              </p>
            </div>
            <div className="p-4 bg-gray-900 border border-gray-800 rounded-xl text-xs text-indigo-300 font-mono">
              ✓ Retention scores logged via SM-2 scheduler • Next review dates updated
            </div>
            <button
              onClick={closeRevisionWorkout}
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-600/30 transition-all hover:scale-105"
            >
              Back to Studio
            </button>
          </div>
        ) : (
          /* Active Problem Workspace */
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Context & Intuition Prompt */}
            <div className="px-6 py-2.5 bg-indigo-950/40 border-b border-indigo-900/60 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 truncate">
                <span className="px-2 py-0.5 rounded bg-indigo-900/80 text-indigo-300 font-semibold uppercase text-[10px]">
                  {fullProblem?.topic || fullProblem?.pattern}
                </span>
                <span className="text-gray-300 truncate">
                  {fullProblem?.explanation_30sec || fullProblem?.business_context}
                </span>
              </div>

              {/* Recall Mode Pill Selector */}
              <div className="flex items-center gap-1 shrink-0 ml-2">
                <button
                  onClick={() => handleLevelChange('level2')}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all ${
                    activeLevel === 'level2' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  Scaffold
                </button>
                <button
                  onClick={() => handleLevelChange('level1')}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all ${
                    activeLevel === 'level1' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  Faded
                </button>
                <button
                  onClick={() => handleLevelChange('level3')}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all ${
                    activeLevel === 'level3' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  Blank
                </button>
              </div>
            </div>

            {/* Hint Banner */}
            {savedNote && (
              <div className="px-6 py-1.5 bg-[#161b22] border-b border-[#30363d] flex items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 font-semibold text-[#d2a8ff] shrink-0">
                  <StickyNote size={11} /> Note:
                </span>
                <span className="text-[#c9d1d9] truncate">{savedNote.replace(/\s+/g, ' ')}</span>
              </div>
            )}

            {activeHint && (
              <div className="px-6 py-2 bg-purple-950/80 border-b border-purple-800/80 flex items-center justify-between text-xs animate-in fade-in duration-150">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-yellow-400 uppercase tracking-wider">
                    {activeHint.label}:
                  </span>
                  <code className="text-cyan-200 font-mono bg-gray-900 px-2 py-0.5 rounded border border-gray-800">
                    {activeHint.text}
                  </code>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleInsertHint}
                    className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded text-[11px] font-bold"
                  >
                    Insert
                  </button>
                  <button
                    onClick={() => setActiveHint(null)}
                    className="px-2 py-1 bg-gray-800 text-gray-400 hover:text-gray-200 rounded text-[11px]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* Editor & Results Pane */}
            <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
              {/* Code Editor */}
              <div className="flex-1 min-h-[200px] flex flex-col border-b md:border-b-0 md:border-r border-gray-800 overflow-hidden">
                <div className="px-4 py-1.5 bg-gray-900/60 text-[11px] font-mono text-gray-400 border-b border-gray-800 flex items-center justify-between">
                  <span>{isSql ? 'query.sql' : 'solution.py'}</span>
                  <button
                    onClick={handlePeekHint}
                    className="flex items-center gap-1 text-xs text-yellow-400 hover:text-yellow-300 font-semibold"
                  >
                    <Lightbulb size={13} />
                    {isSql ? 'Peek Next Clause' : 'Peek Next Line'} {hintCount > 0 && `(${hintCount})`}
                  </button>
                </div>
                <div className="flex-1 overflow-auto">
                  <CodeMirror
                    value={code}
                    onChange={setCode}
                    extensions={[isSql ? sql() : python()]}
                    theme={oneDark}
                    height="100%"
                    basicSetup={{ lineNumbers: true, autocompletion: true }}
                  />
                </div>
              </div>

              {/* Test Results / Execution Side */}
              <div className="w-full md:w-80 max-h-60 md:max-h-none bg-gray-900/50 p-4 flex flex-col justify-between overflow-y-auto shrink-0">
                <div className="space-y-3">
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block">
                    Verification
                  </span>

                  {passed && (
                    <div className="p-3 bg-emerald-950/80 border border-emerald-600 rounded-xl text-emerald-300 text-xs font-bold flex items-center gap-2 animate-bounce">
                      <CheckCircle2 size={16} className="text-emerald-400" />
                      Passed! Solution remembered.
                    </div>
                  )}

                  {testResults?.error && (
                    <div className="p-3 bg-red-950/80 border border-red-800 rounded-xl text-red-300 text-xs font-mono">
                      Error: {testResults.error}
                    </div>
                  )}

                  {!isSql && testResults?.results && (
                    <div className="space-y-1.5">
                      {testResults.results.map((r, i) => (
                        <div
                          key={i}
                          className={`p-2 rounded-lg border text-[11px] font-mono ${
                            r.passed ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300' : 'bg-red-950/40 border-red-800/60 text-red-300'
                          }`}
                        >
                          Case {i + 1}: {r.passed ? '✓ PASSED' : '✗ FAILED'}
                        </div>
                      ))}
                    </div>
                  )}

                  {isSql && testResults && !testResults.error && (
                    <div className="space-y-2">
                      <div className={`p-3 rounded-xl border text-xs ${
                        testResults.passed
                          ? 'bg-emerald-950/50 border-emerald-800/60 text-emerald-200'
                          : 'bg-red-950/60 border-red-800/60 text-red-200'
                      }`}>
                        <div className="font-bold mb-1">
                          {testResults.passed
                            ? 'Exact Match'
                            : testResults.mismatch_reason === 'column_mismatch'
                              ? 'Column Alias / Count Mismatch'
                              : testResults.mismatch_reason === 'row_count'
                                ? 'Row Count Mismatch'
                                : testResults.mismatch_reason === 'row_order'
                                  ? 'Values Match, Sort Order Differs'
                                  : 'Output Values Differ From Expected'}
                        </div>
                        <div className="text-[11px] opacity-90">
                          Your rows: {(testResults.user_rows || []).length} • Expected:{' '}
                          {(testResults.expected_rows || []).length} ({testResults.execution_time_ms ?? 0}ms)
                        </div>
                      </div>

                      {!testResults.passed && (
                        <div className="p-2.5 bg-gray-950 border border-gray-800 rounded-xl space-y-2 text-[11px] font-mono">
                          <div>
                            <div className="text-red-300 font-bold mb-1">Your Columns ({(testResults.user_columns || []).length})</div>
                            <div className="text-gray-300 break-words">
                              {(testResults.user_columns || []).join(', ') || 'None'}
                            </div>
                          </div>
                          <div>
                            <div className="text-emerald-300 font-bold mb-1">Expected Columns ({(testResults.expected_columns || []).length})</div>
                            <div className="text-gray-300 break-words">
                              {(testResults.expected_columns || []).join(', ') || 'None'}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {!testResults && !isRunning && (
                    <p className="text-xs text-gray-500 italic">
                      Write your solution logic on the left and click <strong>"Run Verification"</strong>.
                    </p>
                  )}
                </div>

                <div className="pt-4 border-t border-gray-800">
                  <button
                    onClick={handleRunTest}
                    disabled={isRunning}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-600/30 flex items-center justify-center gap-2 transition-all"
                  >
                    {isRunning ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                    Run Verification
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom Workout Action Bar */}
            <div className="px-6 py-3 bg-gray-900 border-t border-gray-800 flex items-center justify-between">
              <button
                onClick={handleNext}
                className="text-xs text-gray-400 hover:text-gray-200 transition-colors"
              >
                Skip This Question
              </button>

              <button
                type="button"
                onClick={handleNext}
                className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md ${
                  passed
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30 animate-pulse'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/30'
                }`}
              >
                <span>{workoutIndex + 1 < totalQuestions ? 'Next Due Question' : 'Finish Workout'}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
