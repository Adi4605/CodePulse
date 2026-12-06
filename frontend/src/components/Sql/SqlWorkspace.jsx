import { Suspense, lazy, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import useAppStore from '../../stores/appStore';
import CodeMirror from '@uiw/react-codemirror';
import { sql } from '@codemirror/lang-sql';
import { EditorView } from '@codemirror/view';
import { oneDark } from '@codemirror/theme-one-dark';
import PatternAnchorCard from '../Retention/PatternAnchorCard';
import ScheduleRevisionDropdown from '../Retention/ScheduleRevisionDropdown';
import SqlTaskBreakdown from './SqlTaskBreakdown';
import SqlQuestionPane from './SqlQuestionPane';
import EditorSettingsPopover from '../Common/EditorSettingsPopover';
import { useResizablePane } from '../../hooks/useResizablePane';
import {
  formatSqlReadable,
  generateSqlLevel1Faded,
  generateSqlLevel2Scaffold,
  generateSqlLevel3Blank,
  peekNextSqlClause
} from '../../utils/fadedCodeGenerator';
import {
  STATUS_OPTIONS,
  STATUS_LABELS,
  SQL_STATUS_BADGE_COLORS as STATUS_COLORS,
} from '../../utils/constants';
import { fireConfettiBurst, stopConfetti } from '../../utils/confetti';
import {
  BookOpen, Table2, Code2, Play, Loader2, CheckCircle2, XCircle,
  Eye, EyeOff, Lock, Unlock, HelpCircle, Database, Sparkles,
  AlertTriangle, Lightbulb, Terminal, ArrowRight, Brain,
  ChevronUp, ChevronDown, Anchor, PanelLeftOpen, RotateCcw, Maximize2, Minimize2, Send
} from 'lucide-react';

const SQL_MISMATCH_MESSAGES = {
  column_mismatch: 'Column Alias or Count Mismatch — verify highlighted column headers below.',
  row_count: 'Row Count Mismatch — check WHERE / HAVING filters or JOIN cardinality.',
  row_order: 'Values Match, Sort Order Differs — verify ORDER BY columns and ASC/DESC direction.',
  cell_diff: 'Cell Values Differ — differing cells are highlighted in red/green below.',
};

function normSqlCell(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? '1' : '0';
  if (typeof val === 'number') return String(Math.round(val * 10000) / 10000);
  const asNum = Number(val);
  if (typeof val === 'string' && val.trim() !== '' && !Number.isNaN(asNum)) {
    return String(Math.round(asNum * 10000) / 10000);
  }
  return String(val);
}

const SqlHandbookModal = lazy(() => import('./SqlHandbookModal'));

const SMOOTH_TRANSITION_STYLE = {
  transitionDuration: '380ms',
  transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
};

const TABS = [
  { id: 'explain', label: 'Problem & Task', shortLabel: 'Problem', icon: Sparkles },
  { id: 'sandbox', label: 'Practice & Run Query', shortLabel: 'Run SQL', icon: Code2 },
  { id: 'schema', label: 'Schema & Live Tables', shortLabel: 'Schema', icon: Table2 },
  { id: 'guide', label: 'Study Guide & Anchor', shortLabel: 'Guide', icon: BookOpen },
];

function SqlWorkspaceInner({ selectedSqlQuestion }) {
  const sqlActiveTab = useAppStore((s) => s.sqlActiveTab);
  const setSqlActiveTab = useAppStore((s) => s.setSqlActiveTab);
  const sqlSchemaTables = useAppStore((s) => s.sqlSchemaTables);
  const fetchSqlSchema = useAppStore((s) => s.fetchSqlSchema);
  const sqlQueryCode = useAppStore((s) => s.sqlQueryCode);
  const setSqlQueryCode = useAppStore((s) => s.setSqlQueryCode);
  const sqlResults = useAppStore((s) => s.sqlResults);
  const isSqlRunning = useAppStore((s) => s.isSqlRunning);
  const executeSqlQuery = useAppStore((s) => s.executeSqlQuery);
  const updateSqlQuestionStatus = useAppStore((s) => s.updateSqlQuestionStatus);
  const activeAnchor = useAppStore((s) => s.activeAnchor);
  const openRecallModal = useAppStore((s) => s.openRecallModal);
  const fetchUserSolution = useAppStore((s) => s.fetchUserSolution);
  const savePassingSolution = useAppStore((s) => s.savePassingSolution);
  const userSavedSolutions = useAppStore((s) => s.userSavedSolutions);
  const notify = useAppStore((s) => s.notify);
  const clearToasts = useAppStore((s) => s.clearToasts);
  const requestConfirm = useAppStore((s) => s.requestConfirm);
  const resetDraftCode = useAppStore((s) => s.resetDraftCode);
  const editorPrefs = useAppStore((s) => s.editorPrefs);
  const isFocusMode = useAppStore((s) => s.isFocusMode);
  const toggleFocusMode = useAppStore((s) => s.toggleFocusMode);

  const [showSolution, setShowSolution] = useState(false);
  const [showSqlAnchor, setShowSqlAnchor] = useState(false);
  const [showSqlApproach, setShowSqlApproach] = useState(false);
  const [activeHint, setActiveHint] = useState(0);
  const [activeSchemaTable, setActiveSchemaTable] = useState(
    selectedSqlQuestion.tables_used?.[0] || 'customers'
  );
  const [showHandbookModal, setShowHandbookModal] = useState(false);
  const [activeSqlLevel, setActiveSqlLevel] = useState(() =>
    selectedSqlQuestion?.id && useAppStore.getState().draftCodeById[selectedSqlQuestion.id] ? 'draft' : 'level3'
  );
  const [mobileSqlPane, setMobileSqlPane] = useState('editor'); // 'question' | 'editor'
  const [activeSqlHint, setActiveSqlHint] = useState(null);
  const [savedSuccessMsg, setSavedSuccessMsg] = useState(false);
  const [isHeaderCompact, setIsHeaderCompact] = useState(true);
  const transitionLockUntilRef = useRef(0);
  const sqlSplitRef = useRef(null);
  const sqlEditorViewRef = useRef(null);
  const sqlRunSeqRef = useRef(0);

  const sqlCmExtensions = useMemo(() => {
    const fontSize = editorPrefs?.fontSize ?? 13;
    return [
      sql(),
      EditorView.lineWrapping,
      EditorView.theme({
        '&': { fontSize: `${fontSize}px` },
      }),
    ];
  }, [editorPrefs?.fontSize]);

  const handleInsertSqlToken = useCallback((token) => {
    if (!token) return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(token).catch(() => {});
    }
    const view = sqlEditorViewRef.current;
    if (view) {
      view.dispatch(view.state.replaceSelection(token));
      view.focus();
    } else {
      setSqlQueryCode(`${sqlQueryCode}${sqlQueryCode && !/\s$/.test(sqlQueryCode) ? ' ' : ''}${token}`);
    }
    notify(`Inserted '${token}'`, 'info', 1400);
  }, [notify, setSqlQueryCode, sqlQueryCode]);

  const handleResetSqlDraft = () => {
    const starter = generateSqlLevel3Blank(selectedSqlQuestion.starter_query);
    requestConfirm({
      title: 'Reset SQL Query to Clean Starter?',
      message: 'This clears your current draft query for this challenge and restores Level 3 blank starter.',
      confirmLabel: 'Reset Query',
      onConfirm: () => {
        sqlRunSeqRef.current += 1;
        stopConfetti();
        clearToasts();
        setActiveSqlLevel('level3');
        setActiveSqlHint(null);
        resetDraftCode(selectedSqlQuestion.id, starter);
        notify('SQL draft reset cleanly.', 'info', 2000);
      },
    });
  };

  const {
    size: sqlPromptWidth,
    isMinimized: isSqlPromptMinimized,
    setIsMinimized: setIsSqlPromptMinimized,
    isDragging: isDraggingSqlPrompt,
    onDragStart: handleSqlPromptDragStart,
    resetSize: resetSqlPromptWidth,
  } = useResizablePane({
    storageKey: 'cp_sql_prompt_w',
    defaultSize: 290,
    minSize: 195,
    maxSize: 480,
    collapseBelow: 125,
    direction: 1,
  });

  const {
    size: sqlEditorPercent,
    isMinimized: isSqlResultsMinimized,
    setIsMinimized: setIsSqlResultsMinimized,
    isDragging: isDraggingSqlSplit,
    onDragStart: handleSqlSplitDragStart,
    resetSize: resetSqlSplitPct,
  } = useResizablePane({
    storageKey: 'cp_sqleditor_pct',
    defaultSize: 54,
    minSize: 18,
    maxSize: 82,
    collapseBelow: 86,
    isPercent: true,
    containerRef: sqlSplitRef,
    defaultMinimized: true,
  });

  useEffect(() => {
    if (Object.keys(sqlSchemaTables).length === 0) {
      fetchSqlSchema();
    }
  }, [fetchSqlSchema, sqlSchemaTables]);

  useEffect(() => {
    if (selectedSqlQuestion?.id) {
      fetchUserSolution(selectedSqlQuestion.id);
    }
  }, [selectedSqlQuestion?.id, fetchUserSolution]);

  const toggleCompactState = (nextCompact) => {
    transitionLockUntilRef.current = performance.now() + 420;
    setIsHeaderCompact(nextCompact);
  };

  const handleTabSwitch = (tabId) => {
    setIsHeaderCompact(false);
    transitionLockUntilRef.current = 0;
    setSqlActiveTab(tabId);
  };

  const handleContentScroll = (e) => {
    if (performance.now() < transitionLockUntilRef.current) return;
    const el = e.currentTarget;
    const top = el.scrollTop;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (top > 40 && !isHeaderCompact && maxScroll > 80) {
      toggleCompactState(true);
    } else if (top < 10 && isHeaderCompact) {
      toggleCompactState(false);
    }
  };

  const savedSqlSolution = userSavedSolutions[selectedSqlQuestion.id];
  const guide = selectedSqlQuestion.study_guide;

  const runSqlWithMode = useCallback(async ({ isSubmit = false } = {}) => {
    if (!selectedSqlQuestion?.id) return;
    const seq = ++sqlRunSeqRef.current;
    stopConfetti();
    clearToasts();
    setSavedSuccessMsg(false);
    const targetQid = selectedSqlQuestion.id;
    const runSqlText = sqlQueryCode;
    const wasAuthed = Boolean(useAppStore.getState().user);
    setIsSqlResultsMinimized(false);
    const results = await executeSqlQuery(targetQid, runSqlText);
    const curState = useAppStore.getState();
    if (
      seq !== sqlRunSeqRef.current ||
      curState.selectedSqlQuestion?.id !== targetQid ||
      Boolean(curState.user) !== wasAuthed
    ) {
      return;
    }
    if (results?.passed === true && !results?.error) {
      await savePassingSolution(targetQid, runSqlText, 'sql', { submitted: isSubmit });
      if (seq !== sqlRunSeqRef.current || useAppStore.getState().selectedSqlQuestion?.id !== targetQid) {
        return;
      }
      if (isSubmit) {
        await updateSqlQuestionStatus(targetQid, 'mastered');
        if (seq !== sqlRunSeqRef.current || useAppStore.getState().selectedSqlQuestion?.id !== targetQid) {
          return;
        }
        notify('Accepted! SQL challenge marked Solved & saved to Vault.', 'success', 3200);
        fireConfettiBurst();
      }
      setSavedSuccessMsg(true);
      setTimeout(() => setSavedSuccessMsg(false), 5000);
    } else if (isSubmit) {
      notify('SQL submission failed — check output comparison below.', 'error', 3000);
    }
  }, [clearToasts, executeSqlQuery, notify, savePassingSolution, selectedSqlQuestion.id, setIsSqlResultsMinimized, sqlQueryCode, updateSqlQuestionStatus]);

  const handleRun = useCallback(() => runSqlWithMode({ isSubmit: false }), [runSqlWithMode]);
  const handleSubmitSql = useCallback(() => runSqlWithMode({ isSubmit: true }), [runSqlWithMode]);

  // Shortcut: Ctrl+Enter / Cmd+Enter runs SQL query when in SQL sandbox
  useEffect(() => {
    const onKeyDown = (e) => {
      const state = useAppStore.getState();
      if (state.mode !== 'sql' || state.sqlActiveTab !== 'sandbox') return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleRun();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRun]);

  const handleSqlLevelChange = (level) => {
    setActiveSqlHint(null);
    if (level === 'level3') {
      setActiveSqlLevel('level3');
      setSqlQueryCode(generateSqlLevel3Blank(selectedSqlQuestion.starter_query));
    } else if (level === 'level2') {
      setActiveSqlLevel('level2');
      setSqlQueryCode(generateSqlLevel2Scaffold(selectedSqlQuestion));
    } else if (level === 'level1') {
      setActiveSqlLevel('level1');
      setSqlQueryCode(generateSqlLevel1Faded(selectedSqlQuestion.optimal_solution));
    } else if (level === 'vault') {
      if (savedSqlSolution?.code) {
        setActiveSqlLevel('vault');
        setSqlQueryCode(savedSqlSolution.code);
      } else {
        notify('No passing SQL query saved in vault yet. Pass the challenge to save it.', 'warning');
      }
    } else if (level === 'optimal') {
      requestConfirm({
        title: 'Load Reference Query?',
        message: 'Loading the reference SQL solution will overwrite your current query draft.',
        confirmLabel: 'Load Reference',
        onConfirm: () => {
          setActiveSqlLevel('optimal');
          setSqlQueryCode(formatSqlReadable(selectedSqlQuestion.optimal_solution || ''));
        },
      });
    }
  };

  const handlePeekNextSql = () => {
    const hint = peekNextSqlClause(sqlQueryCode, selectedSqlQuestion.optimal_solution);
    if (!hint) {
      notify('You have matched all clauses from the reference query!', 'success');
      return;
    }
    setActiveSqlHint(hint);
  };

  const handleInsertSqlHint = () => {
    if (!activeSqlHint) return;
    const trimmed = sqlQueryCode.trimEnd();
    const hasSemi = trimmed.endsWith(';');
    const body = hasSemi ? trimmed.slice(0, -1).trimEnd() : trimmed;
    setSqlQueryCode(`${body}\n${activeSqlHint.clauseText}${hasSemi ? ';' : ''}\n`);
    setActiveSqlHint(null);
  };

  const handleInspectTable = (tbl) => {
    setActiveSchemaTable(tbl);
    handleTabSwitch('schema');
  };

  return (
    <div className="flex flex-col h-full bg-[#0d1117] overflow-hidden">
      {/* Smooth Cross-Collapsing SQL Header */}
      <div className="bg-[#161b22] border-b border-[#30363d]">
        {/* Expanded Full Header Layer */}
        <div
          style={SMOOTH_TRANSITION_STYLE}
          className={`grid transition-[grid-template-rows,opacity] ${
            isHeaderCompact ? 'grid-rows-[0fr] opacity-0 pointer-events-none' : 'grid-rows-[1fr] opacity-100'
          }`}
          aria-hidden={isHeaderCompact}
        >
          <div className="overflow-hidden min-h-0">
            <div
              style={SMOOTH_TRANSITION_STYLE}
              className={`px-6 pt-3.5 pb-0 transition-transform ${
                isHeaderCompact ? '-translate-y-2' : 'translate-y-0'
              }`}
            >
              <div className="flex items-start justify-between flex-wrap gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#58a6ff] bg-[#21262d] border border-[#30363d] px-2 py-0.5 rounded">
                      {selectedSqlQuestion.phase_name}
                    </span>
                    <span className="text-gray-500 text-xs">•</span>
                    <span className="text-[11px] font-medium text-gray-300">
                      {selectedSqlQuestion.pattern}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h1 className="text-lg font-bold text-white tracking-tight">
                      {selectedSqlQuestion.title}
                    </h1>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                      selectedSqlQuestion.difficulty === 'Easy' ? 'lc-tag-easy bg-[#00b8a3]/10 text-[#00b8a3] border border-[#00b8a3]/30' :
                      selectedSqlQuestion.difficulty === 'Medium' ? 'lc-tag-medium bg-[#ffc01e]/10 text-[#ffc01e] border border-[#ffc01e]/30' :
                      'lc-tag-hard bg-[#ff375f]/10 text-[#ff375f] border border-[#ff375f]/30'
                    }`}>
                      {selectedSqlQuestion.difficulty}
                    </span>
                    {selectedSqlQuestion.status === 'mastered' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[#238636]/20 text-[#3fb950] border border-[#238636]/40">
                        <CheckCircle2 size={11} />
                        Solved
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] text-gray-400">
                      Tables: <span className="font-mono text-gray-300">{selectedSqlQuestion.tables_used?.join(', ')}</span>
                    </span>
                    <span className="text-gray-600 text-[11px]">•</span>
                    <span className="text-[11px] text-gray-400 font-mono">Multi-Dialect Engine</span>
                    {selectedSqlQuestion.functions_covered?.length > 0 && (
                      <>
                        <span className="text-gray-600 text-[11px]">•</span>
                        <div className="flex items-center gap-1 flex-wrap">
                          {selectedSqlQuestion.functions_covered.map((fn) => (
                            <span
                              key={fn}
                              className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-[#21262d] text-[#ffa116] border border-[#30363d]"
                            >
                              {fn}
                            </span>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-2 shrink-0 pt-1">
                  <ScheduleRevisionDropdown problem={selectedSqlQuestion} type="sql" />

                  <button
                    type="button"
                    onClick={() => openRecallModal(selectedSqlQuestion)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-lg text-xs font-semibold text-[#e6edf3] transition-colors shadow-xs"
                    title="Test blind retrieval of this SQL pattern"
                  >
                    <Brain size={13} className="text-[#ffa116]" />
                    <span>Recall</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowHandbookModal(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-lg text-xs font-semibold text-[#e6edf3] transition-colors shadow-xs"
                    title="Open SQL Handbook"
                  >
                    <BookOpen size={13} className="text-[#58a6ff]" />
                    <span>Handbook</span>
                  </button>

                  <select
                    aria-label="SQL challenge mastery status"
                    value={selectedSqlQuestion.status || 'not_started'}
                    onChange={(e) => updateSqlQuestionStatus(selectedSqlQuestion.id, e.target.value)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#30363d] cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#58a6ff] ${STATUS_COLORS[selectedSqlQuestion.status || 'not_started']}`}
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                    ))}
                  </select>

                  <button
                    type="button"
                    aria-label="Minimize SQL header"
                    onClick={() => toggleCompactState(true)}
                    className="p-1.5 text-[#8b949e] hover:text-white bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-lg transition-colors"
                    title="Minimize header"
                  >
                    <ChevronUp size={13} />
                  </button>
                </div>
              </div>

              {/* Tab Switcher */}
              <div role="tablist" aria-label="SQL workspace tabs" className="flex gap-1 mt-3 overflow-x-auto no-scrollbar">
                {TABS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={sqlActiveTab === id}
                    onClick={() => handleTabSwitch(id)}
                    className={`shrink-0 whitespace-nowrap flex items-center gap-2 px-4 py-2 rounded-t-lg text-xs font-semibold transition-colors ${
                      sqlActiveTab === id
                        ? 'bg-[#0d1117] text-[#58a6ff] border-b-2 border-[#58a6ff]'
                        : 'text-gray-400 hover:text-gray-200 hover:bg-[#21262d]/50'
                    }`}
                  >
                    <Icon size={14} />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Single-Row Compact Header Layer */}
        <div
          style={SMOOTH_TRANSITION_STYLE}
          className={`grid transition-[grid-template-rows,opacity] ${
            isHeaderCompact ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
          }`}
          aria-hidden={!isHeaderCompact}
        >
          <div className="overflow-hidden min-h-0">
            <div
              style={SMOOTH_TRANSITION_STYLE}
              className={`px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3 transition-transform ${
                isHeaderCompact ? 'translate-y-0' : 'translate-y-2'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1 basis-[200px]">
                <span className="text-[10px] font-bold uppercase text-[#58a6ff] bg-[#21262d] border border-[#30363d] px-1.5 py-0.5 rounded shrink-0 font-mono">
                  P{selectedSqlQuestion.phase}
                </span>
                <span className="text-sm font-bold text-white truncate">
                  {selectedSqlQuestion.title}
                </span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                  selectedSqlQuestion.difficulty === 'Easy' ? 'lc-tag-easy bg-[#00b8a3]/10 text-[#00b8a3] border border-[#00b8a3]/30' :
                  selectedSqlQuestion.difficulty === 'Medium' ? 'lc-tag-medium bg-[#ffc01e]/10 text-[#ffc01e] border border-[#ffc01e]/30' :
                  'lc-tag-hard bg-[#ff375f]/10 text-[#ff375f] border border-[#ff375f]/30'
                }`}>
                  {selectedSqlQuestion.difficulty}
                </span>
                {selectedSqlQuestion.status === 'mastered' && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#238636]/20 text-[#3fb950] border border-[#238636]/40 shrink-0">
                    <CheckCircle2 size={10} />
                    Solved
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0 max-w-full">
                <div role="tablist" aria-label="SQL workspace compact tabs" className="flex items-center bg-[#0d1117] border border-[#30363d] rounded-md p-0.5 overflow-x-auto no-scrollbar max-w-full">
                  {TABS.map(({ id, shortLabel, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={sqlActiveTab === id}
                      onClick={() => handleTabSwitch(id)}
                      className={`shrink-0 whitespace-nowrap flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                        sqlActiveTab === id
                          ? 'bg-[#21262d] text-[#58a6ff]'
                          : 'text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      <Icon size={12} />
                      <span>{shortLabel}</span>
                    </button>
                  ))}
                </div>

                <ScheduleRevisionDropdown problem={selectedSqlQuestion} type="sql" compact />

                <button
                  type="button"
                  onClick={() => setShowHandbookModal(true)}
                  className="p-1.5 text-[#58a6ff] bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-md transition-colors"
                  title="Open SQL Handbook"
                  aria-label="Open SQL Handbook"
                >
                  <BookOpen size={12} />
                </button>

                <select
                  aria-label="SQL challenge mastery status compact"
                  value={selectedSqlQuestion.status || 'not_started'}
                  onChange={(e) => updateSqlQuestionStatus(selectedSqlQuestion.id, e.target.value)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold border border-[#30363d] cursor-pointer focus:outline-none ${STATUS_COLORS[selectedSqlQuestion.status || 'not_started']}`}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                  ))}
                </select>

                <button
                  type="button"
                  aria-label="Expand SQL header"
                  onClick={() => toggleCompactState(false)}
                  className="p-1 text-[#8b949e] hover:text-white bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-md transition-colors"
                  title="Expand SQL header"
                >
                  <ChevronDown size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tab: STUDY GUIDE & CONCEPTS */}
      {sqlActiveTab === 'guide' && (
        <div onScroll={handleContentScroll} className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 bg-blue-600 text-white rounded text-[10px] font-bold tracking-wider uppercase">
                Core Theory & Concept
              </span>
              <span className="text-xs text-blue-300 font-mono">
                Pattern: {selectedSqlQuestion.pattern}
              </span>
            </div>
            <h2 className="text-xl font-extrabold text-white mb-2">
              {guide?.concept_title || `Mastering ${selectedSqlQuestion.pattern}`}
            </h2>
            <p className="text-blue-100 text-xs md:text-sm leading-relaxed">
              {guide?.core_explanation || selectedSqlQuestion.explanation_30sec}
            </p>
          </div>

          {activeAnchor && (
            <div className="bg-[#161b22] border border-[#30363d] rounded-xl p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Anchor size={15} className="text-[#ffa116]" />
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    SQL Pattern Anchor & Micro-Template
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSqlAnchor((prev) => !prev)}
                  className="gh-btn-secondary flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold text-[#ffa116]"
                >
                  {showSqlAnchor ? <EyeOff size={13} /> : <Eye size={13} />}
                  {showSqlAnchor ? 'Hide Pattern Anchor' : 'Show Pattern Anchor'}
                </button>
              </div>
              {showSqlAnchor && (
                <div className="mt-4">
                  <PatternAnchorCard
                    anchor={activeAnchor}
                    onTestRecall={() => openRecallModal(selectedSqlQuestion)}
                  />
                </div>
              )}
            </div>
          )}

          {guide?.syntax_template && (
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 shadow-md">
              <div className="flex items-center justify-between mb-2 pb-2 border-b border-gray-800">
                <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Terminal size={14} /> Standard Syntax Pattern
                </span>
                <span className="text-[10px] text-gray-500 font-mono">Template</span>
              </div>
              <pre className="p-3 bg-gray-950 rounded-lg text-xs font-mono text-cyan-300 overflow-x-auto border border-gray-800/80 leading-relaxed">
                {guide.syntax_template}
              </pre>
            </div>
          )}

          {guide?.visual_diagram && (
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 shadow-md">
              <span className="text-xs font-bold text-amber-400 uppercase tracking-wider block mb-2 flex items-center gap-1.5">
                <Eye size={14} /> How the SQL Engine Transforms the Rows
              </span>
              <pre className="p-3.5 bg-gray-950 rounded-lg text-xs font-mono text-amber-200/90 overflow-x-auto border border-gray-800/80 leading-relaxed whitespace-pre-wrap">
                {guide.visual_diagram}
              </pre>
            </div>
          )}

          {guide?.common_pitfalls?.length > 0 && (
            <div className="bg-red-950/20 border border-red-900/60 rounded-xl p-4 shadow-md">
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle size={16} className="text-red-400" />
                <h3 className="text-xs font-bold text-red-300 uppercase tracking-wider">
                  Common Interview Pitfalls & Traps to Avoid
                </h3>
              </div>
              <ul className="space-y-2 text-xs text-red-200/90">
                {guide.common_pitfalls.map((pitfall, idx) => (
                  <li key={idx} className="flex items-start gap-2 bg-red-950/30 p-2.5 rounded-lg border border-red-900/40">
                    <span className="font-bold text-red-400">•</span>
                    <span className="leading-relaxed">{pitfall}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {guide?.warm_up_example && (
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 shadow-md">
              <div className="flex items-center gap-2 mb-2">
                <Lightbulb size={15} className="text-yellow-400" />
                <h3 className="text-xs font-bold text-gray-200 uppercase tracking-wider">
                  Quick Warm-Up Example
                </h3>
              </div>
              <pre className="p-2.5 bg-gray-950 rounded-lg text-xs font-mono text-green-300 mb-2 border border-gray-800">
                {guide.warm_up_example.query}
              </pre>
              <p className="text-xs text-gray-400 italic">
                Key Takeaway: {guide.warm_up_example.takeaway}
              </p>
            </div>
          )}

          <div className="flex justify-between items-center pt-2">
            <button
              type="button"
              onClick={() => setShowHandbookModal(true)}
              className="text-xs text-blue-400 hover:text-blue-300 underline font-medium"
            >
              Browse Full SQL Handbook Reference →
            </button>
            <button
              type="button"
              onClick={() => handleTabSwitch('sandbox')}
              className="flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-600/30"
            >
              Ready to Write Query
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Tab: PROBLEM & TASK */}
      {sqlActiveTab === 'explain' && (
        <div onScroll={handleContentScroll} className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="bg-[#161b22] border border-[#30363d] rounded-xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 bg-[#1f6feb]/20 text-[#58a6ff] border border-[#1f6feb]/40 rounded text-[10px] font-bold tracking-wider uppercase">
                  Challenge Scenario
                </span>
                <span className="text-xs text-[#8b949e] font-medium">
                  Tables: {selectedSqlQuestion.tables_used?.map((t) => (
                    <code key={t} className="px-1.5 py-0.5 bg-[#0d1117] border border-[#30363d] rounded text-[#58a6ff] font-mono ml-1">{t}</code>
                  ))}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleTabSwitch('sandbox')}
                className="gh-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold shadow-xs"
              >
                <Code2 size={13} />
                Write Query →
              </button>
            </div>
            <div className="pt-1">
              <SqlTaskBreakdown text={selectedSqlQuestion.task_description || selectedSqlQuestion.business_context} />
            </div>
          </div>

          <div className="bg-[#161b22] border border-[#30363d] rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles size={15} className="text-[#58a6ff]" />
              <h2 className="text-xs font-bold text-[#c9d1d9] uppercase tracking-wider">Real-World Engineering Context</h2>
            </div>
            <p className="text-[#8b949e] text-xs leading-relaxed">
              {selectedSqlQuestion.business_context}
            </p>
          </div>

          <div className="bg-[#161b22] border border-[#30363d] rounded-xl p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider">
                The 30-Second Approach
              </h3>
              <button
                type="button"
                onClick={() => setShowSqlApproach((prev) => !prev)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-[#ffa116]"
              >
                {showSqlApproach ? <EyeOff size={12} /> : <Eye size={12} />}
                {showSqlApproach ? 'Hide Approach' : 'Reveal Approach'}
              </button>
            </div>
            {showSqlApproach ? (
              <p className="text-emerald-200 text-xs leading-relaxed mt-3 p-3 bg-emerald-950/30 border border-emerald-900/50 rounded-lg">
                {selectedSqlQuestion.explanation_30sec}
              </p>
            ) : (
              <p className="text-gray-500 text-xs italic mt-1.5">
                Hidden so you can reason through the SQL logic first. Click <strong>Reveal Approach</strong> if stuck.
              </p>
            )}
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <HelpCircle size={15} className="text-amber-400" />
              <h3 className="text-xs font-bold text-gray-200">Progressive Query Hints</h3>
            </div>
            <div className="space-y-2">
              {selectedSqlQuestion.hints?.map((hint, idx) => (
                <div key={idx} className="border border-gray-800 rounded-lg overflow-hidden bg-gray-950/40">
                  <button
                    type="button"
                    onClick={() => setActiveHint(activeHint === idx + 1 ? 0 : idx + 1)}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-gray-300 hover:bg-gray-800/40 flex justify-between items-center"
                  >
                    <span>Hint #{idx + 1}</span>
                    <span className="text-gray-500 font-mono">{activeHint === idx + 1 ? '▲' : '▼'}</span>
                  </button>
                  {activeHint === idx + 1 && (
                    <div className="px-3 py-2 text-xs text-amber-200/90 border-t border-gray-800 bg-amber-950/20">
                      {hint}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden shadow-lg">
            <div className="px-5 py-3 bg-gray-800/70 border-b border-gray-700/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database size={15} className="text-blue-400" />
                <h3 className="text-xs font-bold text-white">Optimal SQL Solution</h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-blue-950 text-blue-300 border border-blue-800">
                  {showSolution ? 'REVEALED' : 'LOCKED'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowSolution((prev) => !prev)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  showSolution
                    ? 'bg-gray-700 text-gray-200'
                    : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/30'
                }`}
              >
                {showSolution ? <Lock size={12} /> : <Unlock size={12} />}
                {showSolution ? 'Hide Solution' : 'Reveal Solution'}
              </button>
            </div>

            {showSolution ? (
              <div className="p-4 bg-gray-950">
                <CodeMirror
                  value={formatSqlReadable(selectedSqlQuestion.optimal_solution)}
                  extensions={[sql(), EditorView.lineWrapping]}
                  theme={oneDark}
                  readOnly={true}
                  basicSetup={{ lineNumbers: true }}
                />
              </div>
            ) : (
              <div className="p-6 text-center space-y-2">
                <p className="text-xs text-gray-400">
                  Try writing your SQL query in <strong>Practice & Run Query</strong> first to build real muscle memory!
                </p>
                <button
                  type="button"
                  onClick={() => handleTabSwitch('sandbox')}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold shadow-md shadow-blue-600/30"
                >
                  Go to Practice Sandbox →
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: SCHEMA & VISUAL TABLES */}
      {sqlActiveTab === 'schema' && (
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          <div className="w-full md:w-64 max-h-48 md:max-h-none border-b md:border-b-0 md:border-r border-gray-800 bg-gray-900/60 p-3 space-y-1 overflow-y-auto shrink-0">
            <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block mb-2 px-2">
              OmniStore Tables
            </span>
            {Object.entries(sqlSchemaTables).map(([tableName, tblData]) => (
              <button
                key={tableName}
                type="button"
                onClick={() => setActiveSchemaTable(tableName)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs font-mono flex items-center justify-between transition-colors ${
                  activeSchemaTable === tableName
                    ? 'bg-blue-600 text-white font-bold'
                    : 'text-gray-300 hover:bg-gray-800'
                }`}
              >
                <span>{tableName}</span>
                <span className="text-[10px] opacity-70">({tblData.total_rows} rows)</span>
              </button>
            ))}
          </div>

          <div onScroll={handleContentScroll} className="flex-1 overflow-auto p-6 space-y-4">
            {sqlSchemaTables[activeSchemaTable] && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-white font-mono flex items-center gap-2">
                    <Table2 size={16} className="text-blue-400" />
                    {activeSchemaTable}
                    <span className="text-xs font-normal text-gray-500">
                      ({sqlSchemaTables[activeSchemaTable].columns.length} columns, {sqlSchemaTables[activeSchemaTable].total_rows} total rows)
                    </span>
                  </h3>
                </div>

                <div className="border border-gray-800 rounded-xl overflow-hidden bg-gray-950/70 shadow-lg">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs font-mono">
                      <thead className="bg-gray-800/80 text-gray-300 border-b border-gray-700">
                        <tr>
                          {sqlSchemaTables[activeSchemaTable].columns.map((col) => (
                            <th key={col} className="px-3.5 py-2.5 text-left font-bold text-blue-300">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {sqlSchemaTables[activeSchemaTable].rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-gray-900/50">
                            {row.map((val, cIdx) => (
                              <td key={cIdx} className="px-3.5 py-2 text-gray-300 whitespace-nowrap">
                                {val === null ? <span className="text-gray-600 italic">NULL</span> : String(val)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: PRACTICE & RUN QUERY (Keep mounted via hidden or active to preserve scroll/editor smoothly) */}
      <div className={sqlActiveTab === 'sandbox' ? 'flex-1 flex flex-col overflow-hidden' : 'hidden'}>
        {/* Single Compact Task Summary Banner ONLY if Question Panel is Minimized */}
        {isSqlPromptMinimized && (
          <div className="px-4 py-1.5 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-1.5 py-0.5 bg-[#21262d] text-[#58a6ff] border border-[#30363d] rounded text-[10px] font-bold uppercase shrink-0">
                Scenario
              </span>
              <p className="text-xs text-gray-200 font-medium truncate">
                {(selectedSqlQuestion.task_description || selectedSqlQuestion.business_context || '')
                  .replace(/`/g, '')
                  .replace(/\s+/g, ' ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsSqlPromptMinimized(false)}
              className="flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#21262d] hover:bg-[#30363d] text-[#58a6ff] border border-[#30363d] text-[11px] font-semibold shrink-0 transition-colors"
              title="Expand Question & Tables panel"
            >
              <PanelLeftOpen size={12} />
              <span>Question & Tables</span>
            </button>
          </div>
        )}

        {/* Sandbox Toolbar */}
        <div className="flex items-center justify-between px-4 py-2 bg-[#161b22] border-b border-[#30363d] flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-gray-200">Interactive SQL Console</span>
            <span className="text-xs text-gray-500">•</span>
            <span className="text-xs text-gray-400 font-mono">Multi-Dialect Sandbox</span>
            {savedSuccessMsg && (
              <span className="px-2.5 py-0.5 bg-[#238636]/20 text-[#00b8a3] border border-[#238636]/40 rounded text-[11px] font-semibold flex items-center gap-1 animate-pulse">
                <CheckCircle2 size={12} className="text-[#00b8a3]" />
                Saved to SQL Vault!
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={handleResetSqlDraft}
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-[#0d1117] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f85149] border border-[#30363d] transition-colors"
              title="Reset SQL draft back to Level 3 blank starter"
            >
              <RotateCcw size={12} />
              <span className="hidden lg:inline">Reset</span>
            </button>

            <EditorSettingsPopover showWrap={false} />

            <button
              type="button"
              onClick={toggleFocusMode}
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

            <button
              type="button"
              onClick={handlePeekNextSql}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-lg text-xs font-semibold text-[#ffa116] transition-colors shadow-xs"
              title="Peek next SQL clause without spoiling entire query"
            >
              <Lightbulb size={12} className="text-[#ffa116]" />
              Peek Next Clause
            </button>

            <button
              type="button"
              onClick={handleRun}
              disabled={isSqlRunning}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] disabled:opacity-50 rounded-lg text-xs font-semibold text-white transition-colors shadow-xs"
              title="Run query & compare output (Ctrl+Enter)"
            >
              {isSqlRunning ? <Loader2 size={13} className="animate-spin text-[#3fb950]" /> : <Play size={13} className="text-[#3fb950] fill-[#3fb950]" />}
              Run Query
            </button>

            <button
              type="button"
              onClick={handleSubmitSql}
              disabled={isSqlRunning}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#238636] hover:bg-[#2ea043] disabled:opacity-50 rounded-lg text-xs font-bold text-white transition-colors shadow-sm"
              title="Submit SQL query, mark Solved & save to SQL Vault"
            >
              {isSqlRunning ? <Loader2 size={13} className="animate-spin" /> : <Send size={12} />}
              Submit
            </button>
          </div>
        </div>

        {/* Faded Practice Recall Level Bar */}
        <div className="px-4 py-1.5 bg-[#0d1117] border-b border-[#30363d] flex items-center justify-between flex-wrap gap-2 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mr-1">
              Recall Mode:
            </span>

            <button
              type="button"
              onClick={() => handleSqlLevelChange('level3')}
              className={`px-2.5 py-1 rounded-md font-semibold text-xs transition-all ${
                activeSqlLevel === 'level3'
                  ? 'bg-[#21262d] text-[#58a6ff] border border-[#30363d] shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-[#161b22]'
              }`}
            >
              🎯 Level 3: Blank Canvas
            </button>

            <button
              type="button"
              onClick={() => handleSqlLevelChange('level2')}
              className={`px-2.5 py-1 rounded-md font-semibold text-xs transition-all ${
                activeSqlLevel === 'level2'
                  ? 'bg-[#21262d] text-[#58a6ff] border border-[#30363d] shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-[#161b22]'
              }`}
            >
              📝 Level 2: Scaffold Steps
            </button>

            <button
              type="button"
              onClick={() => handleSqlLevelChange('level1')}
              className={`px-2.5 py-1 rounded-md font-semibold text-xs transition-all ${
                activeSqlLevel === 'level1'
                  ? 'bg-[#21262d] text-[#58a6ff] border border-[#30363d] shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-[#161b22]'
              }`}
            >
              🧩 Level 1: Faded Clauses
            </button>

            <button
              type="button"
              onClick={() => handleSqlLevelChange('vault')}
              className={`px-2.5 py-1 rounded-md font-semibold text-xs transition-all ${
                activeSqlLevel === 'vault'
                  ? 'bg-[#21262d] text-[#00b8a3] border border-[#30363d] shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-[#161b22]'
              }`}
            >
              💾 My Vault
            </button>

            <button
              type="button"
              onClick={() => handleSqlLevelChange('optimal')}
              className={`px-2.5 py-1 rounded-md font-semibold text-xs transition-all ${
                activeSqlLevel === 'optimal'
                  ? 'bg-[#21262d] text-[#ffa116] border border-[#30363d] shadow-sm'
                  : 'text-gray-400 hover:text-[#ffa116] hover:bg-[#161b22]'
              }`}
            >
              📖 Reference
            </button>
          </div>

          <span className="text-[11px] text-gray-500 font-mono hidden sm:inline">
            {activeSqlLevel === 'draft' ? 'Restored Draft • Ctrl+Enter to Run' : 'Ctrl+Enter to Run'}
          </span>
        </div>

        {/* Mobile Pane Switcher (< 768px) */}
        <div className="md:hidden px-3 py-1.5 bg-[#0d1117] border-b border-[#30363d] grid grid-cols-2 gap-1 text-xs">
          {[
            { id: 'question', label: 'Question & Tables' },
            { id: 'editor', label: 'Query & Output' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMobileSqlPane(item.id);
                if (item.id === 'question') setIsSqlPromptMinimized(false);
              }}
              className={`py-1 rounded-md font-semibold transition-colors ${
                mobileSqlPane === item.id
                  ? 'bg-[#21262d] text-[#58a6ff] border border-[#30363d]'
                  : 'text-[#8b949e] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Incremental SQL Peek Banner */}
        {activeSqlHint && (
          <div className="px-4 py-2 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="px-2 py-0.5 rounded bg-[#21262d] text-[#58a6ff] border border-[#30363d] font-mono text-[10px] uppercase font-bold shrink-0">
                Clause {activeSqlHint.clauseNumber} of {activeSqlHint.totalClauses}
              </span>
              <code className="text-xs font-mono text-[#00b8a3] bg-[#0d1117] px-2 py-1 rounded border border-[#30363d] overflow-x-auto max-w-full">
                {activeSqlHint.clauseText}
              </code>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleInsertSqlHint}
                className="flex items-center gap-1 px-2.5 py-1 bg-[#238636] hover:bg-[#2ea043] text-white rounded text-xs font-semibold shadow-xs transition-colors"
              >
                <span>Insert Clause</span>
                <ArrowRight size={12} />
              </button>
              <button
                type="button"
                onClick={() => setActiveSqlHint(null)}
                className="px-2 py-1 bg-[#21262d] hover:bg-[#30363d] text-gray-300 rounded text-xs transition-colors border border-[#30363d]"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Main Split: Question & Target Tables (Left) | Resizable SQL Editor & Results (Right) */}
        <div className="flex-1 flex overflow-hidden">
          {!isSqlPromptMinimized && (
            <div className={mobileSqlPane === 'question' ? 'flex w-full md:w-auto h-full shrink-0' : 'hidden md:flex h-full shrink-0'}>
              <SqlQuestionPane
                question={selectedSqlQuestion}
                sqlSchemaTables={sqlSchemaTables}
                width={sqlPromptWidth}
                isDragging={isDraggingSqlPrompt}
                onMinimize={() => setIsSqlPromptMinimized(true)}
                onInspectTable={handleInspectTable}
                onInsertToken={handleInsertSqlToken}
                onScroll={handleContentScroll}
              />

              <div
                onMouseDown={handleSqlPromptDragStart}
                onDoubleClick={resetSqlPromptWidth}
                className={`hidden md:flex w-1.5 h-full shrink-0 cursor-col-resize items-center justify-center group transition-colors ${
                  isDraggingSqlPrompt ? 'bg-[#58a6ff]' : 'bg-[#0d1117] hover:bg-[#58a6ff]/70'
                }`}
                title="Drag to resize Question & Tables panel (double-click to reset)"
              >
                <div className="w-0.5 h-8 rounded-full bg-[#30363d] group-hover:bg-[#0d1117] transition-colors" />
              </div>
            </div>
          )}

          {/* Right Split View: Resizable SQL Editor (Top) & Result Tables (Bottom) */}
          <div ref={sqlSplitRef} className={`${mobileSqlPane === 'editor' ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 flex-col overflow-hidden`}>
            <div
              style={{ height: isSqlResultsMinimized ? 'calc(100% - 42px)' : `${sqlEditorPercent}%` }}
              className={`min-h-[160px] overflow-hidden shrink-0 ${
                isDraggingSqlSplit ? '' : 'transition-[height] duration-200 ease-out'
              }`}
            >
              <CodeMirror
                value={sqlQueryCode}
                onChange={setSqlQueryCode}
                onCreateEditor={(view) => {
                  sqlEditorViewRef.current = view;
                }}
                extensions={sqlCmExtensions}
                theme={oneDark}
                height="100%"
                className="h-full"
                basicSetup={{
                  lineNumbers: true,
                  autocompletion: true,
                  bracketMatching: true,
                  closeBrackets: true,
                }}
              />
            </div>

            <div
              onMouseDown={handleSqlSplitDragStart}
              onTouchStart={handleSqlSplitDragStart}
              onDoubleClick={resetSqlSplitPct}
              className={`h-2 shrink-0 cursor-row-resize border-y border-[#30363d] flex items-center justify-center group transition-colors ${
                isDraggingSqlSplit ? 'bg-[#58a6ff]' : 'bg-[#161b22] hover:bg-[#58a6ff]/40'
              }`}
              title="Drag up/down to resize SQL Editor & Results (double-click to reset)"
            >
              <div className="w-10 h-0.5 rounded-full bg-[#484f58] group-hover:bg-white transition-colors" />
            </div>

            {isSqlResultsMinimized ? (
              <div className="px-4 py-1.5 bg-[#161b22] flex items-center justify-between text-xs text-[#8b949e] shrink-0">
                <span>SQL Output Minimized</span>
                <button
                  type="button"
                  onClick={() => setIsSqlResultsMinimized(false)}
                  className="px-2 py-0.5 rounded bg-[#21262d] hover:bg-[#30363d] text-[#58a6ff] border border-[#30363d] text-[11px] font-semibold"
                >
                  Show Results
                </button>
              </div>
            ) : (
              <div onScroll={handleContentScroll} className="flex-1 bg-gray-900/70 overflow-y-auto p-4 space-y-4">
                <div className="flex items-center justify-between text-[11px] text-[#8b949e] -mt-1">
                  <span className="font-mono uppercase tracking-wider">Query Output</span>
                  <button
                    type="button"
                    onClick={() => setIsSqlResultsMinimized(true)}
                    className="px-2 py-0.5 rounded bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-white border border-[#30363d] text-[10px] transition-colors"
                    title="Minimize results panel"
                  >
                    Minimize Output
                  </button>
                </div>

                {isSqlRunning && (
                  <div className="p-8 text-center text-blue-400 text-xs flex flex-col items-center gap-2">
                    <Loader2 size={24} className="animate-spin" />
                    <span>Executing SQL query against practice database...</span>
                  </div>
                )}

                {!isSqlRunning && !sqlResults && (
                  <div className="p-8 text-center text-gray-500 text-xs">
                    <Play size={24} className="mx-auto mb-2 opacity-40" />
                    <p>Write your query above and click <strong>"Run Query"</strong> (or press Ctrl+Enter).</p>
                  </div>
                )}

                {sqlResults?.error && (
                  <div className="p-3 bg-red-950/80 border border-red-800 rounded-lg text-xs font-mono text-red-300 whitespace-pre-wrap">
                    SQL Error: {sqlResults.error}
                  </div>
                )}

                {sqlResults && !sqlResults.error && (
                  <div className="space-y-4">
                    <div
                      className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        sqlResults.passed
                          ? 'bg-green-950/60 border-green-800 text-green-300'
                          : 'bg-amber-950/60 border-amber-800 text-amber-300'
                      }`}
                    >
                      <div className="flex items-start gap-2 font-bold text-xs">
                        {sqlResults.passed ? (
                          <CheckCircle2 size={16} className="text-green-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div>
                            {sqlResults.passed
                              ? '🎉 Query Succeeded! Matches Business Target Report.'
                              : 'Row/Column Mismatch. Check expected output below.'}
                          </div>
                          {!sqlResults.passed && sqlResults.mismatch_reason && SQL_MISMATCH_MESSAGES[sqlResults.mismatch_reason] && (
                            <p className="text-[11px] font-normal text-amber-200/90 mt-0.5">
                              {SQL_MISMATCH_MESSAGES[sqlResults.mismatch_reason]}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-gray-400 shrink-0">
                        Exec: {sqlResults.execution_time_ms}ms • {sqlResults.user_rows?.length ?? 0} rows returned
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="border border-gray-800 rounded-xl overflow-hidden bg-gray-950">
                        <div className="px-3.5 py-2 bg-gray-800/80 border-b border-gray-700 text-xs font-bold text-gray-200">
                          Your Query Output ({sqlResults.user_rows?.length ?? 0} rows)
                        </div>
                        <div className="overflow-x-auto max-h-56 overflow-y-auto">
                          <table className="w-full text-xs font-mono">
                            <thead className="bg-gray-900 text-gray-400 sticky top-0">
                              <tr>
                                {(sqlResults.user_columns || []).map((col, cIdx) => {
                                  const colMismatch = !sqlResults.passed && sqlResults.column_diffs?.[cIdx]?.mismatch;
                                  return (
                                    <th
                                      key={`${col}-${cIdx}`}
                                      className={`px-3 py-1.5 text-left font-semibold ${
                                        colMismatch ? 'bg-red-950/80 text-red-300 border-b-2 border-red-500' : ''
                                      }`}
                                    >
                                      {col}
                                    </th>
                                  );
                                })}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-800">
                              {(sqlResults.user_rows || []).map((row, rIdx) => {
                                const expRow = sqlResults.expected_rows?.[rIdx];
                                const isExtraRow = !sqlResults.passed && !expRow;
                                return (
                                  <tr key={rIdx} className={isExtraRow ? 'bg-red-950/30' : 'hover:bg-gray-800/40'}>
                                    {row.map((val, cIdx) => {
                                      const cellDiff =
                                        !sqlResults.passed &&
                                        sqlResults.mismatch_reason !== 'row_order' &&
                                        (!expRow ||
                                          cIdx >= expRow.length ||
                                          normSqlCell(val) !== normSqlCell(expRow[cIdx]));
                                      return (
                                        <td
                                          key={cIdx}
                                          className={`px-3 py-1 whitespace-nowrap ${
                                            cellDiff
                                              ? 'bg-red-950/55 text-red-200 ring-1 ring-inset ring-red-700/50'
                                              : 'text-gray-200'
                                          }`}
                                        >
                                          {val === null ? <span className="text-gray-600 italic">NULL</span> : String(val)}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      <div className="border border-gray-800 rounded-xl overflow-hidden bg-gray-950">
                        <div className="px-3.5 py-2 bg-gray-800/80 border-b border-gray-700 text-xs font-bold text-green-300">
                          Target Expected Report ({(sqlResults.expected_rows || []).length} rows)
                        </div>
                        <div className="overflow-x-auto max-h-56 overflow-y-auto">
                          <table className="w-full text-xs font-mono">
                            <thead className="bg-gray-900 text-gray-400 sticky top-0">
                              <tr>
                                {(sqlResults.expected_columns || []).map((col, cIdx) => {
                                  const colMismatch = !sqlResults.passed && sqlResults.column_diffs?.[cIdx]?.mismatch;
                                  return (
                                    <th
                                      key={`${col}-${cIdx}`}
                                      className={`px-3 py-1.5 text-left font-semibold ${
                                        colMismatch
                                          ? 'bg-green-950/80 text-green-300 border-b-2 border-green-500'
                                          : 'text-green-400'
                                      }`}
                                    >
                                      {col}
                                    </th>
                                  );
                                })}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-800">
                              {(sqlResults.expected_rows || []).map((row, rIdx) => {
                                const usrRow = sqlResults.user_rows?.[rIdx];
                                return (
                                  <tr key={rIdx} className="hover:bg-gray-800/40">
                                    {row.map((val, cIdx) => {
                                      const cellDiff =
                                        !sqlResults.passed &&
                                        sqlResults.mismatch_reason !== 'row_order' &&
                                        (!usrRow ||
                                          cIdx >= usrRow.length ||
                                          normSqlCell(val) !== normSqlCell(usrRow[cIdx]));
                                      return (
                                        <td
                                          key={cIdx}
                                          className={`px-3 py-1 whitespace-nowrap ${
                                            cellDiff
                                              ? 'bg-green-950/55 text-green-200 ring-1 ring-inset ring-green-700/50'
                                              : 'text-green-200'
                                          }`}
                                        >
                                          {val === null ? <span className="text-gray-600 italic">NULL</span> : String(val)}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {showHandbookModal && (
        <Suspense fallback={null}>
          <SqlHandbookModal onClose={() => setShowHandbookModal(false)} />
        </Suspense>
      )}
    </div>
  );
}

export default function SqlWorkspace() {
  const selectedSqlQuestion = useAppStore((s) => s.selectedSqlQuestion);
  if (!selectedSqlQuestion) return null;
  return <SqlWorkspaceInner key={selectedSqlQuestion.id} selectedSqlQuestion={selectedSqlQuestion} />;
}
