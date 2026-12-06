import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import useAppStore from '../../stores/appStore';
import CodeMirror from '@uiw/react-codemirror';
import { python } from '@codemirror/lang-python';
import { javascript } from '@codemirror/lang-javascript';
import { java } from '@codemirror/lang-java';
import { cpp } from '@codemirror/lang-cpp';
import { EditorView } from '@codemirror/view';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  Play, Zap, CheckCircle2, Loader2, FileCode, Lightbulb,
  Bookmark, ArrowRight, PanelRightOpen, PanelLeftOpen, RotateCcw, Maximize2, Minimize2, Settings, Send
} from 'lucide-react';
import {
  generateLevel1Faded,
  generateLevel2Scaffold,
  generateLevel3Blank,
  peekNextCodeLine
} from '../../utils/fadedCodeGenerator';
import {
  LANGUAGE_LIST,
  getDraftStorageKey,
  getLanguageMeta,
} from '../../utils/languages';
import { fireConfettiBurst, stopConfetti } from '../../utils/confetti';
import { useResizablePane } from '../../hooks/useResizablePane';
import PythonQuestionPane from './PythonQuestionPane';
import PythonTestCasesPane from './PythonTestCasesPane';
import EditorSettingsPopover from '../Common/EditorSettingsPopover';
import RunnerSettingsModal from '../Common/RunnerSettingsModal';
import {
  isJudge0Configured,
  loadJudge0Config,
} from '../../utils/judge0Config';

const EMPTY_CASES = [];

export default function SandboxTab({ onScroll }) {
  const selectedProblem = useAppStore((s) => s.selectedProblem);
  const sandboxCode = useAppStore((s) => s.sandboxCode);
  const setSandboxCode = useAppStore((s) => s.setSandboxCode);
  const sandboxResults = useAppStore((s) => s.sandboxResults);
  const isRunning = useAppStore((s) => s.isRunning);
  const runSandbox = useAppStore((s) => s.runSandbox);
  const runTrace = useAppStore((s) => s.runTrace);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const savePassingSolution = useAppStore((s) => s.savePassingSolution);
  const updateProblemStatus = useAppStore((s) => s.updateProblemStatus);
  const fetchUserSolution = useAppStore((s) => s.fetchUserSolution);
  const userSavedSolutions = useAppStore((s) => s.userSavedSolutions);
  const addCustomCaseForProblem = useAppStore((s) => s.addCustomCaseForProblem);
  const removeCustomCaseForProblem = useAppStore((s) => s.removeCustomCaseForProblem);
  const notify = useAppStore((s) => s.notify);
  const clearToasts = useAppStore((s) => s.clearToasts);
  const requestConfirm = useAppStore((s) => s.requestConfirm);
  const resetDraftCode = useAppStore((s) => s.resetDraftCode);
  const editorPrefs = useAppStore((s) => s.editorPrefs);
  const codeLanguage = useAppStore((s) => s.codeLanguage);
  const setCodeLanguage = useAppStore((s) => s.setCodeLanguage);
  const isFocusMode = useAppStore((s) => s.isFocusMode);
  const toggleFocusMode = useAppStore((s) => s.toggleFocusMode);
  const draftCodeById = useAppStore((s) => s.draftCodeById);
  const customCases = useAppStore((s) =>
    selectedProblem?.id ? (s.customCasesById[selectedProblem.id] || EMPTY_CASES) : EMPTY_CASES
  );

  const langMeta = getLanguageMeta(codeLanguage);
  const draftKey = getDraftStorageKey(selectedProblem?.id, codeLanguage);
  const hasSavedDraft = Boolean(
    draftKey && Object.prototype.hasOwnProperty.call(draftCodeById, draftKey)
  );
  const code = hasSavedDraft ? sandboxCode : (sandboxCode || generateLevel3Blank(selectedProblem, codeLanguage));
  const [activeSideTab, setActiveSideTab] = useState('cases');
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
  const [activeLevel, setActiveLevel] = useState(() =>
    draftKey && useAppStore.getState().draftCodeById[draftKey] ? 'draft' : 'level3'
  );
  const [mobilePane, setMobilePane] = useState('code'); // 'question' | 'code' | 'tests'
  const [activeHint, setActiveHint] = useState(null);
  const [peekCount, setPeekCount] = useState(0);
  const [savedSuccessMsg, setSavedSuccessMsg] = useState(false);
  const [judge0Config, setJudge0Config] = useState(() => loadJudge0Config());
  const [isRunnerModalOpen, setIsRunnerModalOpen] = useState(false);
  const runSeqRef = useRef(0);

  const runSummary = useMemo(() => {
    if (!sandboxResults || isRunning) return null;
    if (sandboxResults.error) {
      return { passed: false, hasError: true, passedCount: 0, totalCount: 0, isSubmission: Boolean(sandboxResults.isSubmission) };
    }
    const list = sandboxResults.results;
    if (!Array.isArray(list) || list.length === 0) return null;
    const passedCount = list.filter((r) => r.passed === true).length;
    return {
      passed: passedCount === list.length,
      hasError: false,
      passedCount,
      totalCount: list.length,
      isSubmission: Boolean(sandboxResults.isSubmission),
    };
  }, [sandboxResults, isRunning]);

  const {
    size: promptPaneWidth,
    isMinimized: isPromptMinimized,
    setIsMinimized: setIsPromptMinimized,
    isDragging: isDraggingPrompt,
    onDragStart: handlePromptDragStart,
    resetSize: resetPromptWidth,
  } = useResizablePane({
    storageKey: 'cp_py_prompt_w',
    defaultSize: 310,
    minSize: 200,
    maxSize: 480,
    collapseBelow: 120,
    direction: 1,
  });

  const {
    size: rightPaneWidth,
    isMinimized: isRightPaneMinimized,
    setIsMinimized: setIsRightPaneMinimized,
    isDragging: isDraggingPane,
    onDragStart: handleRightDragStart,
    resetSize: resetRightWidth,
  } = useResizablePane({
    storageKey: 'cp_testpane_w',
    defaultSize: 340,
    minSize: 240,
    maxSize: 680,
    collapseBelow: 140,
    direction: -1,
    defaultMinimized: true,
  });

  useEffect(() => {
    if (selectedProblem?.id) {
      fetchUserSolution(selectedProblem.id, codeLanguage);
    }
  }, [selectedProblem?.id, codeLanguage, fetchUserSolution]);

  const savedRecord = userSavedSolutions[selectedProblem?.id];
  const savedSolution =
    savedRecord?.languages?.[codeLanguage] ||
    (savedRecord?.type === codeLanguage && savedRecord?.code ? savedRecord : null);

  const testCases = useMemo(
    () => [...(selectedProblem?.test_cases || []), ...customCases],
    [selectedProblem, customCases]
  );

  const { initialParamValues, initialInputStr, initialExpectedStr } = useMemo(() => {
    if (selectedProblem?.test_cases?.length > 0) {
      const firstInput = selectedProblem.test_cases[0].input || {};
      const paramObj = {};
      Object.entries(firstInput).forEach(([k, v]) => {
        paramObj[k] = JSON.stringify(v);
      });
      return {
        initialParamValues: paramObj,
        initialInputStr: JSON.stringify(firstInput),
        initialExpectedStr: JSON.stringify(selectedProblem.test_cases[0].expected),
      };
    }
    return { initialParamValues: {}, initialInputStr: '{}', initialExpectedStr: '' };
  }, [selectedProblem]);

  const handleLanguageChange = (nextLang) => {
    runSeqRef.current += 1;
    stopConfetti();
    clearToasts();
    setActiveHint(null);
    setPeekCount(0);
    setSavedSuccessMsg(false);
    setCodeLanguage(nextLang);
    useAppStore.setState({ sandboxResults: null });
    const nextDraftKey = getDraftStorageKey(selectedProblem?.id, nextLang);
    const hasNextDraft = Boolean(
      nextDraftKey && Object.prototype.hasOwnProperty.call(useAppStore.getState().draftCodeById, nextDraftKey)
    );
    setActiveLevel(hasNextDraft ? 'draft' : 'level3');
  };

  const handleLevelChange = (level) => {
    setActiveHint(null);
    const applyWithDraftGuard = (nextLevel, targetCode, title, msg) => {
      if (hasSavedDraft && code.trim() && code.trim() !== (targetCode || '').trim()) {
        requestConfirm({
          title,
          message: msg,
          confirmLabel: 'Replace Draft',
          onConfirm: () => {
            setActiveLevel(nextLevel);
            setSandboxCode(targetCode);
          },
        });
      } else {
        setActiveLevel(nextLevel);
        setSandboxCode(targetCode);
      }
    };

    if (level === 'level3') {
      applyWithDraftGuard(
        'level3',
        generateLevel3Blank(selectedProblem, codeLanguage),
        `Load ${langMeta.shortLabel} Blank Canvas?`,
        `Replacing your current ${langMeta.label} code with the blank starter signature will overwrite your unsaved edits.`
      );
    } else if (level === 'level2') {
      applyWithDraftGuard(
        'level2',
        generateLevel2Scaffold(selectedProblem, codeLanguage),
        `Load ${langMeta.shortLabel} Scaffold Recipe?`,
        `Replacing your current ${langMeta.label} code with the step-by-step scaffold will overwrite your unsaved edits.`
      );
    } else if (level === 'level1') {
      if (codeLanguage !== 'python') {
        notify('Faded Blanks uses the Python reference template. Try Level 2 Scaffold or Level 3 Blank!', 'info');
        return;
      }
      applyWithDraftGuard(
        'level1',
        generateLevel1Faded(selectedProblem?.solution_code),
        'Load Level 1 Faded Blanks?',
        'Replacing your current Python code with Level 1 Faded Blanks will overwrite your unsaved edits.'
      );
    } else if (level === 'vault') {
      if (savedSolution?.code) {
        applyWithDraftGuard(
          'vault',
          savedSolution.code,
          `Load Saved ${langMeta.shortLabel} Solution?`,
          `Loading your passing ${langMeta.shortLabel} Vault solution will overwrite your current unsaved edits.`
        );
      } else {
        notify(`No saved ${langMeta.shortLabel} solution yet. Pass all test cases to save it to Vault.`, 'warning');
      }
    } else if (level === 'optimal') {
      requestConfirm({
        title: 'Load Python Reference Solution?',
        message: 'Loading the built-in Python reference solution switches the editor to Python and overwrites your Python draft.',
        confirmLabel: 'Load Reference',
        onConfirm: () => {
          if (codeLanguage !== 'python') {
            setCodeLanguage('python');
          }
          setActiveLevel('optimal');
          setSandboxCode(selectedProblem?.solution_code || '');
        },
      });
    }
  };

  const handlePeekNextLine = () => {
    const hint = peekNextCodeLine(code, selectedProblem?.solution_code);
    if (!hint) {
      notify('You have already matched all lines in the reference solution!', 'success');
      return;
    }
    setActiveHint(hint);
    setPeekCount((p) => p + 1);
  };

  const handleInsertHint = () => {
    if (!activeHint) return;
    const lines = code.split('\n');
    const passIdx = lines.findIndex((l) => l.trim() === 'pass');
    if (passIdx !== -1) {
      lines.splice(passIdx, 1, activeHint.rawLine);
      setSandboxCode(lines.join('\n'));
    } else {
      setSandboxCode(`${code.trimEnd()}\n${activeHint.rawLine}\n`);
    }
    setActiveHint(null);
  };

  const runCasesBatch = useCallback(async ({ includeHidden = false } = {}) => {
    if (!selectedProblem) return;
    if (langMeta.execution === 'judge0' && !isJudge0Configured(judge0Config)) {
      notify(`Configure a Cloud Runner endpoint to compile & grade ${langMeta.label} tests.`, 'info', 3800);
      setIsRunnerModalOpen(true);
      return;
    }
    const seq = ++runSeqRef.current;
    stopConfetti();
    clearToasts();
    setSavedSuccessMsg(false);
    const targetProbId = selectedProblem.id;
    const runLang = codeLanguage;
    const runCodeText = code;
    const wasAuthed = Boolean(useAppStore.getState().user);
    setIsRightPaneMinimized(false);
    setActiveSideTab('results');
    const visibleCases = testCases.map((tc) => ({
      input: tc.input,
      expected: tc.expected,
      label: tc.label,
      isHidden: false,
    }));
    const hiddenCases = includeHidden
      ? (selectedProblem.hidden_test_cases || []).map((tc, hIdx) => ({
          input: tc.input,
          expected: tc.expected,
          label: tc.label || `Hidden #${hIdx + 1}`,
          isHidden: true,
        }))
      : [];
    const allToRun = [...visibleCases, ...hiddenCases];

    const resData = await runSandbox(
      runCodeText,
      selectedProblem.function_name,
      allToRun.map(({ input, expected, label }) => ({ input, expected, label })),
      targetProbId,
      runLang,
      judge0Config
    );
    const curState = useAppStore.getState();
    if (
      seq !== runSeqRef.current ||
      curState.selectedProblem?.id !== targetProbId ||
      curState.codeLanguage !== runLang ||
      Boolean(curState.user) !== wasAuthed
    ) {
      return;
    }
    const rawResults = resData?.results;
    if (!resData?.error && rawResults && rawResults.length > 0) {
      const tagged = rawResults.map((r, i) => ({
        ...r,
        passed: r.passed === true,
        isHidden: Boolean(allToRun[i]?.isHidden),
      }));
      const allPass = tagged.length === allToRun.length && tagged.every((r) => r.passed === true);
      const passedNum = tagged.filter((r) => r.passed === true).length;
      const hiddenTotal = hiddenCases.length;
      const hiddenPassed = tagged.filter((r) => r.isHidden && r.passed === true).length;

      useAppStore.setState({
        sandboxResults: {
          ...resData,
          results: tagged,
          isSubmission: includeHidden,
          hiddenTotal,
          hiddenPassed,
        },
      });

      if (allPass) {
        await savePassingSolution(targetProbId, runCodeText, runLang, {
          submitted: includeHidden,
          cases_passed: passedNum,
          total_cases: tagged.length,
          hidden_passed: hiddenPassed,
          hidden_total: hiddenTotal,
        });
        if (seq !== runSeqRef.current || useAppStore.getState().selectedProblem?.id !== targetProbId) {
          return;
        }
        if (includeHidden) {
          await updateProblemStatus(targetProbId, 'mastered');
          if (seq !== runSeqRef.current || useAppStore.getState().selectedProblem?.id !== targetProbId) {
            return;
          }
          notify(
            `Accepted! All ${tagged.length} cases passed${hiddenTotal ? ` (incl. ${hiddenTotal} hidden)` : ''} — Marked Solved!`,
            'success',
            3200
          );
          fireConfettiBurst();
        }
        setSavedSuccessMsg(true);
        setTimeout(() => setSavedSuccessMsg(false), 5000);
      } else if (includeHidden) {
        notify(`Submission failed: ${passedNum}/${tagged.length} cases passed.`, 'error', 3000);
      }
    }
  }, [clearToasts, code, codeLanguage, judge0Config, langMeta.execution, langMeta.label, notify, runSandbox, savePassingSolution, selectedProblem, setIsRightPaneMinimized, testCases, updateProblemStatus]);

  const handleRunAll = useCallback(() => runCasesBatch({ includeHidden: false }), [runCasesBatch]);
  const handleSubmit = useCallback(() => runCasesBatch({ includeHidden: true }), [runCasesBatch]);

  const handleRunSingleCase = useCallback(async (caseIdx = selectedCaseIdx) => {
    if (!selectedProblem) return;
    if (langMeta.execution === 'judge0' && !isJudge0Configured(judge0Config)) {
      notify(`Connect a Judge0 API key or server URL to compile & grade ${langMeta.label} tests.`, 'info', 3800);
      setIsRunnerModalOpen(true);
      return;
    }
    const chosen = testCases[caseIdx];
    if (!chosen) {
      handleRunAll();
      return;
    }
    const seq = ++runSeqRef.current;
    stopConfetti();
    clearToasts();
    setSavedSuccessMsg(false);
    const targetProbId = selectedProblem.id;
    const runLang = codeLanguage;
    const wasAuthed = Boolean(useAppStore.getState().user);
    setIsRightPaneMinimized(false);
    setActiveSideTab('results');
    await runSandbox(
      code,
      selectedProblem.function_name,
      [{ input: chosen.input, expected: chosen.expected, label: chosen.label }],
      targetProbId,
      runLang,
      judge0Config
    );
    const curState = useAppStore.getState();
    if (
      seq !== runSeqRef.current ||
      curState.selectedProblem?.id !== targetProbId ||
      curState.codeLanguage !== runLang ||
      Boolean(curState.user) !== wasAuthed
    ) {
      return;
    }
  }, [clearToasts, code, codeLanguage, handleRunAll, judge0Config, langMeta.execution, langMeta.label, notify, runSandbox, selectedCaseIdx, selectedProblem, setIsRightPaneMinimized, testCases]);

  const handleDryRunCase = useCallback(async (caseIdx = selectedCaseIdx) => {
    if (!selectedProblem) return;
    setSandboxCode(code);
    const chosen = testCases[caseIdx] || testCases[0];
    if (chosen) {
      setSelectedCaseIdx(caseIdx);
    }
    await runTrace(selectedProblem.id, caseIdx, chosen?.input, code, codeLanguage, judge0Config);
    setActiveTab('dryrun');
  }, [code, codeLanguage, judge0Config, runTrace, selectedCaseIdx, selectedProblem, setActiveTab, setSandboxCode, testCases]);

  const handleDryRunMyCode = useCallback(() => {
    handleDryRunCase(selectedCaseIdx);
  }, [handleDryRunCase, selectedCaseIdx]);

  const handleResetDraft = () => {
    if (!selectedProblem) return;
    const starter = generateLevel3Blank(selectedProblem, codeLanguage);
    requestConfirm({
      title: `Reset ${langMeta.shortLabel} Draft?`,
      message: `This clears your unsaved ${langMeta.label} edits for this problem and restores the blank starter signature.`,
      confirmLabel: 'Reset Draft',
      onConfirm: () => {
        runSeqRef.current += 1;
        stopConfetti();
        clearToasts();
        setActiveLevel('level3');
        setActiveHint(null);
        setPeekCount(0);
        setSavedSuccessMsg(false);
        useAppStore.setState({ sandboxResults: null });
        resetDraftCode(selectedProblem.id, starter, codeLanguage);
        notify(`${langMeta.shortLabel} draft reset cleanly.`, 'info', 2000);
      },
    });
  };

  const cmExtensions = useMemo(() => {
    const fontSize = editorPrefs?.fontSize ?? 13;
    let langExt;
    if (codeLanguage === 'javascript') {
      langExt = javascript();
    } else if (codeLanguage === 'typescript') {
      langExt = javascript({ typescript: true });
    } else if (codeLanguage === 'java') {
      langExt = java();
    } else if (codeLanguage === 'cpp') {
      langExt = cpp();
    } else {
      langExt = python();
    }
    const exts = [
      langExt,
      EditorView.theme({
        '&': { fontSize: `${fontSize}px` },
      }),
    ];
    if (editorPrefs?.wordWrapPython) {
      exts.push(EditorView.lineWrapping);
    }
    return exts;
  }, [codeLanguage, editorPrefs?.fontSize, editorPrefs?.wordWrapPython]);

  // IDE shortcuts: Ctrl/Cmd+Enter runs tests; Ctrl/Cmd+Shift+Enter runs Dry-Run
  useEffect(() => {
    const onKeyDown = (e) => {
      if (useAppStore.getState().mode !== 'python' || useAppStore.getState().activeTab !== 'sandbox') return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) {
          handleDryRunMyCode();
        } else {
          handleRunAll();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDryRunMyCode, handleRunAll]);

  const handleAddCustomCase = ({ customParamValues, customInputStr, customExpectedStr }) => {
    try {
      const parsedInput = {};
      const paramKeys = Object.keys(customParamValues);
      if (paramKeys.length > 0) {
        for (const k of paramKeys) {
          const raw = (customParamValues[k] ?? '').trim();
          if (!raw) {
            throw new Error(`Parameter "${k}" cannot be empty (use valid JSON like [1, 2], "abc", 0, or null).`);
          }
          try {
            parsedInput[k] = JSON.parse(raw);
          } catch {
            throw new Error(`Invalid JSON for "${k}": ${raw}. Strings must use double quotes ("abc").`);
          }
        }
      } else {
        const rawObj = JSON.parse((customInputStr || '').trim() || '{}');
        if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
          throw new Error('Custom input must be a JSON object like {"nums": [1, 2]}.');
        }
        Object.assign(parsedInput, rawObj);
      }

      const expTrim = (customExpectedStr ?? '').trim();
      if (!expTrim) {
        throw new Error('Expected Output cannot be empty (use valid JSON like [0, 1], true, 0, or "abc").');
      }
      let parsedExpected;
      try {
        parsedExpected = JSON.parse(expTrim);
      } catch {
        throw new Error(`Invalid JSON for Expected Output: ${expTrim}`);
      }

      const newCase = {
        label: `Custom #${customCases.length + 1}`,
        input: parsedInput,
        expected: parsedExpected,
      };
      addCustomCaseForProblem(selectedProblem.id, newCase);
      setSelectedCaseIdx(testCases.length);
      notify('Custom test case added.', 'success', 2000);
      return true;
    } catch (err) {
      notify(err.message || 'Invalid JSON input.', 'error');
      return false;
    }
  };

  const handleRemoveCustomCase = (customIdx) => {
    removeCustomCaseForProblem(selectedProblem.id, customIdx);
    setSelectedCaseIdx(0);
  };

  if (!selectedProblem) return null;

  return (
    <div className="h-full flex flex-col bg-[#0d1117] font-sans">
      {/* Sandbox Main Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 bg-[#161b22] border-b border-[#30363d] flex-wrap gap-2">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-bold text-white flex items-center gap-1.5">
            <FileCode size={14} className="text-[#ffa116]" />
            Code & Recall
          </span>
          <select
            aria-label="Programming Language"
            value={codeLanguage}
            onChange={(e) => handleLanguageChange(e.target.value)}
            className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#0d1117] text-[#e6edf3] border border-[#30363d] hover:border-[#58a6ff] focus:outline-none focus:border-[#58a6ff] cursor-pointer"
          >
            {LANGUAGE_LIST.map((lang) => {
              const hasSolved = Boolean(
                savedRecord?.languages?.[lang.id]?.code ||
                  (savedRecord?.type === lang.id && savedRecord?.code)
              );
              const lDraftKey = getDraftStorageKey(selectedProblem?.id, lang.id);
              const hasLangDraft = Boolean(
                lDraftKey && Object.prototype.hasOwnProperty.call(draftCodeById, lDraftKey)
              );
              const suffix = hasSolved ? ' ✓' : hasLangDraft ? ' •' : '';
              return (
                <option key={lang.id} value={lang.id}>
                  {lang.label}{suffix}
                </option>
              );
            })}
          </select>
          {langMeta.execution === 'judge0' && (
            <button
              type="button"
              onClick={() => setIsRunnerModalOpen(true)}
              title="Configure cloud compiler provider for Java & C++"
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                isJudge0Configured(judge0Config)
                  ? 'bg-[#238636]/15 text-[#3fb950] border-[#238636]/40 hover:bg-[#238636]/25'
                  : 'bg-[#ffa116]/15 text-[#ffa116] border-[#ffa116]/40 hover:bg-[#ffa116]/25'
              }`}
            >
              <Settings size={11} />
              <span>{(judge0Config?.provider || 'godbolt') === 'godbolt' ? 'Free Cloud Ready' : isJudge0Configured(judge0Config) ? 'Judge0 Ready' : 'Setup Runner'}</span>
            </button>
          )}
          <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-[#0d1117] text-[#8b949e] border border-[#30363d] hidden sm:inline">
            {selectedProblem.function_name}()
          </span>
          {runSummary && (
            <button
              type="button"
              onClick={() => {
                setIsRightPaneMinimized(false);
                setActiveSideTab('results');
              }}
              className={`px-2.5 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 border transition-colors ${
                runSummary.passed
                  ? 'bg-[#238636]/20 text-[#3fb950] border-[#238636]/40 hover:bg-[#238636]/30'
                  : 'bg-[#da3633]/15 text-[#f85149] border-[#da3633]/40 hover:bg-[#da3633]/25'
              }`}
              title="Open detailed test results"
            >
              <CheckCircle2 size={12} />
              {runSummary.hasError
                ? 'Execution Error'
                : runSummary.passed
                  ? (runSummary.isSubmission
                      ? `Accepted ${runSummary.passedCount}/${runSummary.totalCount} • Solved ✓`
                      : `Passed ${runSummary.passedCount}/${runSummary.totalCount} Sample Cases`)
                  : `${runSummary.passedCount}/${runSummary.totalCount} Passed`}
            </button>
          )}
          {savedSuccessMsg && !runSummary && (
            <span className="px-2.5 py-0.5 bg-[#238636]/20 text-[#3fb950] border border-[#238636]/40 rounded text-[11px] font-semibold flex items-center gap-1 animate-pop">
              <CheckCircle2 size={12} className="text-[#3fb950]" />
              Saved to Vault!
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleResetDraft}
            aria-label={`Reset ${langMeta.shortLabel} code draft`}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-[#0d1117] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f85149] border border-[#30363d] transition-colors"
            title="Reset code draft back to Level 3 blank starter"
          >
            <RotateCcw size={12} />
            <span className="hidden lg:inline">Reset</span>
          </button>

          <EditorSettingsPopover showWrap={true} />

          <button
            type="button"
            onClick={toggleFocusMode}
            aria-label={isFocusMode ? 'Exit Focus Mode' : 'Enter Focus Mode'}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
              isFocusMode
                ? 'bg-[#58a6ff]/15 text-[#79c0ff] border-[#58a6ff]/50'
                : 'bg-[#0d1117] hover:bg-[#21262d] text-[#8b949e] hover:text-[#c9d1d9] border-[#30363d]'
            }`}
            title="Toggle Focus / Zen Mode (Alt+Z)"
          >
            {isFocusMode ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            <span className="hidden lg:inline">{isFocusMode ? 'Focused' : 'Focus'}</span>
          </button>

          {langMeta.supportsPeek && (
            <button
              type="button"
              onClick={handlePeekNextLine}
              className="gh-btn-secondary flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-[#ffa116] shadow-xs"
              title="Reveal only the next logical line without spoiling the whole solution"
            >
              <Lightbulb size={13} className="text-[#ffa116]" />
              <span>Peek Next Line</span>
              {peekCount > 0 && (
                <span className="px-1.5 py-0.2 bg-[#ffa116]/20 text-[#ffa116] rounded text-[10px] font-mono font-bold">
                  {peekCount}
                </span>
              )}
            </button>
          )}

          {langMeta.supportsDryRun && (
            <button
              type="button"
              onClick={handleDryRunMyCode}
              disabled={isRunning}
              className="gh-btn-secondary flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-[#e6edf3]"
              title="Trace your own code step-by-step (Ctrl+Shift+Enter)"
            >
              <Zap size={13} className="text-[#58a6ff]" />
              Dry-Run My Code
            </button>
          )}

          <button
            type="button"
            onClick={handleRunAll}
            disabled={isRunning}
            className="gh-btn-secondary flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-[#e6edf3] shadow-xs"
            title="Run visible sample test cases (Ctrl+Enter)"
          >
            {isRunning ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} className="text-[#3fb950] fill-[#3fb950]" />}
            Run Tests
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isRunning}
            className="gh-btn-primary flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold shadow-xs"
            title={`Run visible + ${selectedProblem.hidden_test_cases?.length || 0} hidden edge cases, save to Vault & mark Solved`}
          >
            {isRunning ? <Loader2 size={13} className="animate-spin" /> : <Send size={12} />}
            Submit
          </button>
        </div>
      </div>

      {/* Faded Practice Recall Level Bar */}
      <div className="px-4 py-1.5 bg-[#0d1117] border-b border-[#30363d] flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <span className="text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider mr-1 shrink-0">
            Recall Mode:
          </span>

          <button
            type="button"
            onClick={() => handleLevelChange('level3')}
            className={`shrink-0 whitespace-nowrap px-2.5 py-1 rounded-md font-semibold text-xs transition-all ${
              activeLevel === 'level3'
                ? 'bg-[#21262d] text-white border border-[#30363d] shadow-xs'
                : 'text-[#8b949e] hover:text-[#c9d1d9] hover:bg-[#161b22]'
            }`}
          >
            🎯 Level 3: Blank Canvas
          </button>

          <button
            type="button"
            onClick={() => handleLevelChange('level2')}
            className={`shrink-0 whitespace-nowrap px-2.5 py-1 rounded-md font-semibold text-xs transition-all ${
              activeLevel === 'level2'
                ? 'bg-[#21262d] text-white border border-[#30363d] shadow-xs'
                : 'text-[#8b949e] hover:text-[#c9d1d9] hover:bg-[#161b22]'
            }`}
          >
            📝 Level 2: Scaffold Recipe
          </button>

          <button
            type="button"
            onClick={() => handleLevelChange('level1')}
            title={codeLanguage !== 'python' ? 'Available for Python 3.12' : 'Practice with key lines masked'}
            className={`shrink-0 whitespace-nowrap px-2.5 py-1 rounded-md font-semibold text-xs transition-all ${
              codeLanguage !== 'python'
                ? 'text-[#6e7681] cursor-not-allowed opacity-60'
                : activeLevel === 'level1'
                ? 'bg-[#21262d] text-white border border-[#30363d] shadow-xs'
                : 'text-[#8b949e] hover:text-[#c9d1d9] hover:bg-[#161b22]'
            }`}
          >
            🧩 Level 1: Faded Blanks
          </button>

          <button
            type="button"
            onClick={() => handleLevelChange('vault')}
            title={
              savedSolution?.code
                ? `Load your saved ${langMeta.shortLabel} solution`
                : savedRecord?.languages && Object.keys(savedRecord.languages).length > 0
                ? `Saved in: ${Object.keys(savedRecord.languages).join(', ')}`
                : 'Pass all tests to save your solution to Vault'
            }
            className={`shrink-0 whitespace-nowrap flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold text-xs transition-all ${
              activeLevel === 'vault'
                ? 'bg-[#238636] text-white shadow-xs'
                : savedSolution?.code
                ? 'text-[#3fb950] hover:bg-[#238636]/10'
                : 'text-[#8b949e] hover:bg-[#161b22]'
            }`}
          >
            <Bookmark size={12} />
            <span>My {langMeta.shortLabel} Vault</span>
            {savedSolution?.code && <span className="w-1.5 h-1.5 rounded-full bg-[#3fb950]" />}
          </button>

          <button
            type="button"
            onClick={() => handleLevelChange('optimal')}
            className={`shrink-0 whitespace-nowrap px-2 py-1 rounded-md font-semibold text-xs transition-all ${
              activeLevel === 'optimal'
                ? 'bg-[#ffa116] text-[#0d1117] font-bold'
                : 'text-[#8b949e] hover:text-[#ffa116] hover:bg-[#161b22]'
            }`}
          >
            📖 Py Reference
          </button>
        </div>

        <span className="text-[11px] text-[#8b949e] font-mono hidden sm:inline shrink-0">
          Ctrl+Enter to Run
        </span>
      </div>

      {/* Incremental Peek Next Line Banner */}
      {activeHint && (
        <div className="px-4 py-2 bg-[#161b22] border-b border-[#ffa116]/40 flex items-center justify-between flex-wrap gap-2 animate-pop">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="px-2 py-0.5 rounded bg-[#ffa116]/20 text-[#ffa116] font-mono text-[10px] uppercase font-bold shrink-0">
              Line {activeHint.stepNumber} of {activeHint.totalSteps}
            </span>
            <code className="text-xs font-mono text-[#58a6ff] bg-[#0d1117] px-2 py-1 rounded border border-[#30363d] overflow-x-auto max-w-full">
              {activeHint.lineText}
            </code>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleInsertHint}
              className="gh-btn-primary flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold shadow-xs"
            >
              <span>Insert Line</span>
              <ArrowRight size={12} />
            </button>
            <button
              type="button"
              onClick={() => setActiveHint(null)}
              className="px-2 py-1 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white rounded text-xs transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Mobile Pane Switcher (< 768px) so Question, Code & Tests never squeeze each other */}
      <div className="md:hidden px-3 py-1.5 bg-[#0d1117] border-b border-[#30363d] grid grid-cols-3 gap-1 text-xs">
        {[
          { id: 'question', label: 'Question' },
          { id: 'code', label: 'Code' },
          { id: 'tests', label: `Tests (${testCases.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setMobilePane(item.id);
              if (item.id === 'question') setIsPromptMinimized(false);
              if (item.id === 'tests') setIsRightPaneMinimized(false);
            }}
            className={`py-1 rounded-md font-semibold transition-colors ${
              mobilePane === item.id
                ? 'bg-[#21262d] text-[#ffa116] border border-[#30363d]'
                : 'text-[#8b949e] hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Main Workspace Split */}
      <div className="flex-1 flex overflow-hidden">
        {!isPromptMinimized && (
          <div className={mobilePane === 'question' ? 'flex w-full md:w-auto h-full shrink-0' : 'hidden md:flex h-full shrink-0'}>
            <PythonQuestionPane
              selectedProblem={selectedProblem}
              width={promptPaneWidth}
              isDragging={isDraggingPrompt}
              onMinimize={() => setIsPromptMinimized(true)}
              onScroll={onScroll}
            />
            <div
              onMouseDown={handlePromptDragStart}
              onDoubleClick={resetPromptWidth}
              className={`hidden md:flex w-1.5 h-full shrink-0 cursor-col-resize items-center justify-center group transition-colors ${
                isDraggingPrompt ? 'bg-[#58a6ff]' : 'bg-[#0d1117] hover:bg-[#58a6ff]/70'
              }`}
              title="Drag to resize Question panel (double-click to reset)"
            >
              <div className="w-0.5 h-8 rounded-full bg-[#30363d] group-hover:bg-[#0d1117] transition-colors" />
            </div>
          </div>
        )}

        {/* Python Code Editor */}
        <div className={`${mobilePane === 'code' ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 h-full overflow-hidden flex-col`}>
          <div className="px-3 py-1.5 bg-[#161b22] text-[11px] font-mono text-[#8b949e] border-b border-[#30363d] flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              {isPromptMinimized && (
                <button
                  type="button"
                  onClick={() => setIsPromptMinimized(false)}
                  className="hidden md:flex items-center gap-1 px-2 py-0.5 rounded bg-[#21262d] hover:bg-[#30363d] text-[#58a6ff] border border-[#30363d] text-[11px] font-sans font-semibold transition-colors shrink-0"
                  title="Show Question panel while coding"
                >
                  <PanelLeftOpen size={12} />
                  <span>Question</span>
                </button>
              )}
              <span className="text-[#c9d1d9] font-medium">{langMeta.filename}</span>
              <span className="text-[#484f58]">•</span>
              <span className="text-[#58a6ff] truncate">
                {activeLevel === 'draft' && 'Restored Draft (Auto-Saved)'}
                {activeLevel === 'level3' && 'Level 3: Blank Canvas Recall'}
                {activeLevel === 'level2' && 'Level 2: Step-by-Step Scaffold'}
                {activeLevel === 'level1' && 'Level 1: Faded Blanks Invariants'}
                {activeLevel === 'vault' && 'Personal Code Vault (Passing Version)'}
                {activeLevel === 'optimal' && 'Optimal Reference Solution'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[#8b949e]">{langMeta.label} · {langMeta.runtimeBadge}</span>
              {isRightPaneMinimized && (
                <button
                  type="button"
                  onClick={() => setIsRightPaneMinimized(false)}
                  className="hidden md:flex items-center gap-1 px-2 py-0.5 rounded bg-[#21262d] hover:bg-[#30363d] text-[#ffa116] border border-[#30363d] text-[11px] font-sans font-semibold transition-colors"
                  title="Expand Test Cases panel"
                >
                  <PanelRightOpen size={12} />
                  <span>Tests ({testCases.length})</span>
                </button>
              )}
            </div>
          </div>
          <div className="flex-1 overflow-auto bg-[#0d1117]">
            <CodeMirror
              value={code}
              onChange={(val) => setSandboxCode(val)}
              extensions={cmExtensions}
              theme={oneDark}
              height="100%"
              className="h-full"
              basicSetup={{
                lineNumbers: true,
                autocompletion: true,
                bracketMatching: true,
                closeBrackets: true,
                foldGutter: true,
              }}
            />
          </div>
        </div>

        {/* Right Test Cases / Results */}
        {!isRightPaneMinimized && (
          <div className={mobilePane === 'tests' ? 'flex w-full md:w-auto h-full shrink-0' : 'hidden md:flex h-full shrink-0'}>
            <div
              onMouseDown={handleRightDragStart}
              onDoubleClick={resetRightWidth}
              className={`hidden md:flex w-1.5 h-full shrink-0 cursor-col-resize items-center justify-center group transition-colors border-l border-[#30363d] ${
                isDraggingPane ? 'bg-[#ffa116]' : 'bg-[#0d1117] hover:bg-[#ffa116]/70'
              }`}
              title="Drag to resize Test Cases panel (double-click to reset)"
            >
              <div className="w-0.5 h-8 rounded-full bg-[#30363d] group-hover:bg-[#0d1117] transition-colors" />
            </div>

            <PythonTestCasesPane
              key={`${selectedProblem.id}:${initialInputStr}`}
              width={rightPaneWidth}
              isDragging={isDraggingPane}
              onMinimize={() => setIsRightPaneMinimized(true)}
              onScroll={onScroll}
              activeSideTab={activeSideTab}
              setActiveSideTab={setActiveSideTab}
              testCases={testCases}
              builtinCount={selectedProblem?.test_cases?.length || 0}
              selectedCaseIdx={selectedCaseIdx}
              setSelectedCaseIdx={setSelectedCaseIdx}
              onRunAll={handleRunAll}
              onSubmit={handleSubmit}
              hiddenCount={selectedProblem.hidden_test_cases?.length || 0}
              onRunSingleCase={handleRunSingleCase}
              isRunning={isRunning}
              sandboxResults={sandboxResults}
              languageLabel={langMeta.label}
              onAddCustomCase={handleAddCustomCase}
              onRemoveCustomCase={handleRemoveCustomCase}
              onDebugCase={langMeta.supportsDryRun ? handleDryRunCase : null}
              initialParamValues={initialParamValues}
              initialInputStr={initialInputStr}
              initialExpectedStr={initialExpectedStr}
            />
          </div>
        )}
      </div>

      {isRunnerModalOpen && (
        <RunnerSettingsModal
          isOpen={isRunnerModalOpen}
          onClose={() => setIsRunnerModalOpen(false)}
          initialConfig={judge0Config}
          onSaved={(nextCfg) => {
            setJudge0Config(nextCfg);
            notify('Judge0 runner configuration saved in your browser.', 'success', 2400);
          }}
        />
      )}
    </div>
  );
}
