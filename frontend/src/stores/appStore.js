import { create } from 'zustand';
import {
  getDays, updateStatus, traceRun, runCode, runRemoteCode, traceRemoteCode,
  getSqlCurriculum, getSqlSchema, runSqlQuery, updateSqlStatus,
  recordReview, scheduleRevision, getDueReviews, getRetentionStats, getPatternAnchor, getQuizSprint,
  saveUserSolution, getUserSolution, saveUserNote, getUserNote,
  fetchCurrentUser, loginAccount, registerAccount, logoutAccount, saveWorkspaceState,
  getAuthToken, setAuthToken, setUnauthorizedHandler
} from '../api/client';
import { generateSqlLevel3Blank } from '../utils/fadedCodeGenerator';
import { extractApiError } from '../utils/errorMessage';
import { executePythonBatchWithFallback, runPyodideTrace } from '../utils/pyodideRunner';
import { runJsTsBatch, runJsTsTrace } from '../utils/jsRunner';
import { stopConfetti } from '../utils/confetti';
import {
  UNORDERED_PROBLEM_IDS,
  getDraftStorageKey,
  inferProblemSchema,
  normalizeLanguage,
} from '../utils/languages';

const GUEST_PY_PROGRESS_KEY = 'cp_guest_py_progress_v1';
const GUEST_SQL_PROGRESS_KEY = 'cp_guest_sql_progress_v1';
const GUEST_NOTES_KEY = 'cp_guest_notes_v1';
const GUEST_SOLUTIONS_KEY = 'cp_guest_solutions_v1';
const DIRTY_SYNC_KEY = 'cp_dirty_sync_v1';
const DELETED_DRAFTS_KEY = 'cp_deleted_drafts_v1';

let _workspaceSyncTimer = null;
let _traceReqSeq = 0;
let _runReqSeq = 0;
let _sqlReqSeq = 0;

function clearLocalSessionArtifacts() {
  try {
    [
      'cp_drafts_v1',
      'cp_custom_cases_v1',
      'cp_last_problem_id',
      'cp_last_sql_id',
      'cp_editor_prefs_v1',
      'cp_mode_v1',
      'cp_byok_config_v1',
      'cp_judge0_cfg_v1',
      GUEST_PY_PROGRESS_KEY,
      GUEST_SQL_PROGRESS_KEY,
      GUEST_NOTES_KEY,
      GUEST_SOLUTIONS_KEY,
      DIRTY_SYNC_KEY,
      DELETED_DRAFTS_KEY,
    ].forEach((k) => window.localStorage.removeItem(k));
    window.sessionStorage.removeItem('cp_byok_session_v1');
    window.sessionStorage.removeItem('cp_judge0_session_v1');
  } catch {
    // ignore storage errors
  }
}

function buildGuestSyncPayload(state) {
  const guestNotesMap = safeReadJson(GUEST_NOTES_KEY, {});
  const flatNotes = {};
  Object.entries(guestNotesMap).forEach(([pid, rec]) => {
    if (rec?.content) flatNotes[pid] = rec.content;
  });
  return {
    drafts: state.draftCodeById || {},
    custom_cases: state.customCasesById || {},
    editor_prefs: state.editorPrefs || {},
    last_problem_id: state.lastProblemId || null,
    last_sql_id: state.lastSqlId || null,
    mode: state.mode || 'python',
    python_progress: safeReadJson(GUEST_PY_PROGRESS_KEY, {}),
    sql_progress: safeReadJson(GUEST_SQL_PROGRESS_KEY, {}),
    notes: flatNotes,
    solutions: safeReadJson(GUEST_SOLUTIONS_KEY, {}),
  };
}

function computeGuestDueState(days = [], sqlPhases = []) {
  const due = [];
  for (const day of days) {
    for (const p of day.problems || []) {
      if (p.status === 'needs_review') {
        due.push({
          problem_id: p.id,
          type: 'python',
          title: p.title || '',
          pattern: p.pattern || '',
          difficulty: p.difficulty || 'Medium',
          lc_number: p.lc_number || 0,
          recall_score: 'pending',
          mastery_level: 1,
          review_count: 0,
        });
      }
    }
  }
  for (const ph of sqlPhases) {
    for (const q of ph.questions || []) {
      if (q.status === 'needs_review') {
        due.push({
          problem_id: q.id,
          type: 'sql',
          title: q.title || q.id,
          pattern: q.pattern || 'SQL Mastery',
          difficulty: q.difficulty || 'Medium',
          phase: q.phase_name || ph.title || q.phase,
          lc_number: 0,
          recall_score: 'pending',
          mastery_level: 1,
          review_count: 0,
        });
      }
    }
  }
  return {
    dueReviews: due,
    retentionStats: {
      total_reviewed: 0,
      due_count: due.length,
      mastered_count: 0,
      retention_rate: 100,
    },
  };
}

function markDirtySync() {
  try {
    window.localStorage.setItem(DIRTY_SYNC_KEY, '1');
  } catch {
    // ignore
  }
}

function clearDirtySync() {
  try {
    window.localStorage.removeItem(DIRTY_SYNC_KEY);
    window.localStorage.removeItem(DELETED_DRAFTS_KEY);
  } catch {
    // ignore
  }
}

function readDeletedDrafts() {
  const arr = safeReadJson(DELETED_DRAFTS_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

function recordDeletedDraft(draftKey) {
  if (!draftKey) return;
  const setKeys = new Set(readDeletedDrafts());
  setKeys.add(draftKey);
  safeWriteJson(DELETED_DRAFTS_KEY, Array.from(setKeys));
}

function unmarkDeletedDraft(draftKey) {
  if (!draftKey) return;
  const existing = readDeletedDrafts();
  if (!existing.includes(draftKey)) return;
  safeWriteJson(
    DELETED_DRAFTS_KEY,
    existing.filter((k) => k !== draftKey)
  );
}

function hasDirtySync() {
  try {
    return window.localStorage.getItem(DIRTY_SYNC_KEY) === '1';
  } catch {
    return false;
  }
}

function scheduleServerWorkspaceSync(get) {
  markDirtySync();
  if (!get().user) return;
  if (_workspaceSyncTimer) clearTimeout(_workspaceSyncTimer);
  _workspaceSyncTimer = setTimeout(async () => {
    const state = get();
    if (!state.user) return;
    try {
      await saveWorkspaceState({
        drafts: state.draftCodeById,
        custom_cases: state.customCasesById,
        editor_prefs: state.editorPrefs,
        last_problem_id: state.lastProblemId,
        last_sql_id: state.lastSqlId,
        mode: state.mode,
      });
      clearDirtySync();
    } catch (err) {
      console.error('Background workspace sync failed:', err);
    }
  }, 750);
}

function safeReadJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

function getTodayStr() {
  return new Date().toISOString().slice(0, 10);
}

const useAppStore = create((set, get) => ({
  // Notifications & Confirmations (Non-blocking replacements for alert/confirm)
  toasts: [],
  notify: (message, type = 'info', durationMs = 3600) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({ toasts: [...state.toasts.slice(-3), { id, message, type }] }));
    if (durationMs > 0) {
      setTimeout(() => {
        get().dismissToast(id);
      }, durationMs);
    }
  },
  dismissToast: (id) => {
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
  },
  clearToasts: () => set({ toasts: [] }),

  confirmDialog: null,
  requestConfirm: (dialogCfg) => set({ confirmDialog: dialogCfg }),
  closeConfirm: () => set({ confirmDialog: null }),

  // Auth & Cloud Account State
  user: null,
  authChecked: false,
  isAuthModalOpen: false,
  authModalTab: 'login', // 'login' | 'register' | 'account'

  openAuthModal: (tab = null) => {
    const currentUser = get().user;
    set({
      isAuthModalOpen: true,
      authModalTab: tab || (currentUser ? 'account' : 'login'),
    });
  },
  closeAuthModal: () => set({ isAuthModalOpen: false }),
  setAuthModalTab: (tab) => set({ authModalTab: tab }),

  applySyncedWorkspace: (wsState) => {
    if (!wsState || typeof wsState !== 'object') return;
    const preferLocal = hasDirtySync();
    const updates = {};
    if (wsState.editor_prefs && typeof wsState.editor_prefs === 'object') {
      const mergedPrefs = { ...get().editorPrefs, ...wsState.editor_prefs };
      safeWriteJson('cp_editor_prefs_v1', mergedPrefs);
      updates.editorPrefs = mergedPrefs;
      if (mergedPrefs.codeLanguage) {
        updates.codeLanguage = normalizeLanguage(mergedPrefs.codeLanguage);
      }
    }
    if (wsState.drafts && typeof wsState.drafts === 'object') {
      const mergedDrafts = preferLocal
        ? { ...wsState.drafts, ...get().draftCodeById }
        : { ...get().draftCodeById, ...wsState.drafts };
      if (preferLocal) {
        for (const delKey of readDeletedDrafts()) {
          delete mergedDrafts[delKey];
        }
      }
      safeWriteJson('cp_drafts_v1', mergedDrafts);
      updates.draftCodeById = mergedDrafts;
      const selPy = get().selectedProblem;
      const activeLang = updates.codeLanguage || get().codeLanguage || 'python';
      const pyKey = selPy?.id ? getDraftStorageKey(selPy.id, activeLang) : '';
      if (pyKey && mergedDrafts[pyKey] !== undefined) {
        updates.sandboxCode = mergedDrafts[pyKey];
      }
      const selSql = get().selectedSqlQuestion;
      if (selSql?.id && mergedDrafts[selSql.id] !== undefined) {
        updates.sqlQueryCode = mergedDrafts[selSql.id];
      }
    }
    if (wsState.custom_cases && typeof wsState.custom_cases === 'object') {
      const mergedCases = preferLocal
        ? { ...wsState.custom_cases, ...get().customCasesById }
        : { ...get().customCasesById, ...wsState.custom_cases };
      safeWriteJson('cp_custom_cases_v1', mergedCases);
      updates.customCasesById = mergedCases;
    }
    if (wsState.last_problem_id) {
      safeWriteJson('cp_last_problem_id', wsState.last_problem_id);
      updates.lastProblemId = wsState.last_problem_id;
    }
    if (wsState.last_sql_id) {
      safeWriteJson('cp_last_sql_id', wsState.last_sql_id);
      updates.lastSqlId = wsState.last_sql_id;
    }
    if (wsState.mode === 'python' || wsState.mode === 'sql' || wsState.mode === 'interview') {
      safeWriteJson('cp_mode_v1', wsState.mode);
      updates.mode = wsState.mode;
    }
    if (Object.keys(updates).length > 0) {
      set(updates);
    }
    if (preferLocal) {
      scheduleServerWorkspaceSync(get);
    }
    if (wsState.last_merge_conflicts > 0) {
      get().notify(
        `${wsState.last_merge_conflicts} draft(s) already existed in your cloud account and were preserved.`,
        'info',
        4500
      );
    }
  },

  restoreWorkspaceAfterBackup: async () => {
    clearDirtySync();
    set({
      userSavedSolutions: {},
      userNotesById: {},
      draftCodeById: {},
      customCasesById: {},
    });
    await get().fetchMe();
    const selPy = get().selectedProblem;
    const selSql = get().selectedSqlQuestion;
    if (selPy?.id) {
      await Promise.all([
        get().fetchUserNote(selPy.id),
        get().fetchUserSolution(selPy.id, get().codeLanguage),
      ]);
    }
    if (selSql?.id) {
      await Promise.all([
        get().fetchUserNote(selSql.id),
        get().fetchUserSolution(selSql.id),
      ]);
    }
  },

  fetchMe: async () => {
    try {
      const res = await fetchCurrentUser();
      if (res.data?.authenticated && res.data?.user) {
        set({ user: res.data.user, authChecked: true });
        get().applySyncedWorkspace(res.data.workspace_state);
        await Promise.all([get().fetchDays(), get().fetchSqlCurriculum(), get().fetchDueReviews()]);
      } else {
        if (getAuthToken()) setAuthToken('');
        set({ user: null, authChecked: true });
        await Promise.all([get().fetchDays(), get().fetchSqlCurriculum(), get().fetchDueReviews()]);
      }
    } catch {
      set({ user: null, authChecked: true });
      await Promise.all([get().fetchDays(), get().fetchSqlCurriculum(), get().fetchDueReviews()]);
    }
  },

  loginUser: async (identifier, password) => {
    const guest_data = buildGuestSyncPayload(get());
    const res = await loginAccount({ identifier, password, guest_data });
    const { token, user, workspace_state } = res.data;
    setAuthToken(token);
    clearDirtySync();
    set({ user, authChecked: true, isAuthModalOpen: false });
    get().applySyncedWorkspace(workspace_state);
    await Promise.all([get().fetchDays(), get().fetchSqlCurriculum(), get().fetchDueReviews()]);
    const selPy = get().selectedProblem;
    const selSql = get().selectedSqlQuestion;
    if (selPy?.id) {
      get().fetchUserNote(selPy.id);
      get().fetchUserSolution(selPy.id);
    }
    if (selSql?.id) {
      get().fetchUserNote(selSql.id);
      get().fetchUserSolution(selSql.id);
    }
    get().notify(`Welcome back, ${user.display_name || user.username}! Cloud sync active.`, 'success', 3000);
    return user;
  },

  registerUser: async ({ username, email, password, displayName }) => {
    const guest_data = buildGuestSyncPayload(get());
    const res = await registerAccount({
      username,
      email,
      password,
      display_name: displayName || '',
      guest_data,
    });
    const { token, user, workspace_state } = res.data;
    setAuthToken(token);
    clearDirtySync();
    set({ user, authChecked: true, isAuthModalOpen: false });
    get().applySyncedWorkspace(workspace_state);
    await Promise.all([get().fetchDays(), get().fetchSqlCurriculum(), get().fetchDueReviews()]);
    const selPy = get().selectedProblem;
    const selSql = get().selectedSqlQuestion;
    if (selPy?.id) {
      get().fetchUserNote(selPy.id);
      get().fetchUserSolution(selPy.id);
    }
    if (selSql?.id) {
      get().fetchUserNote(selSql.id);
      get().fetchUserSolution(selSql.id);
    }
    get().notify(`Account created for @${user.username}! All progress & notes synced.`, 'success', 3200);
    return user;
  },

  logoutUser: async () => {
    if (_workspaceSyncTimer) {
      clearTimeout(_workspaceSyncTimer);
      _workspaceSyncTimer = null;
    }
    try {
      await logoutAccount();
    } catch {
      // Ignore network logout error
    }
    setAuthToken('');
    clearLocalSessionArtifacts();
    set({
      user: null,
      dueReviews: [],
      retentionStats: { total_reviewed: 0, due_count: 0, mastered_count: 0, retention_rate: 100 },
      userSavedSolutions: {},
      userNotesById: {},
      draftCodeById: {},
      customCasesById: {},
      selectedProblem: null,
      selectedSqlQuestion: null,
      lastProblemId: null,
      lastSqlId: null,
      sandboxCode: '',
      sqlQueryCode: '',
      sandboxResults: null,
      traceResult: null,
      sqlResults: null,
      isPlaying: false,
      activeInterview: null,
      interviewResume: null,
      interviewHistory: [],
      isAuthModalOpen: false,
      mode: 'python',
      codeLanguage: 'python',
      editorPrefs: { fontSize: 13, wordWrapPython: true, quietStudy: false, codeLanguage: 'python' },
    });
    await Promise.all([get().fetchDays(), get().fetchSqlCurriculum()]);
    get().notify('Signed out. Practicing in fresh guest mode.', 'info', 2500);
  },

  // Mode: 'python' | 'sql' | 'interview'
  mode: safeReadJson('cp_mode_v1', 'python'),
  lastProblemId: safeReadJson('cp_last_problem_id', null),
  lastSqlId: safeReadJson('cp_last_sql_id', null),

  // Workspace ergonomics, Focus mode & Shortcuts overlay
  isFocusMode: false,
  toggleFocusMode: () => set((state) => ({ isFocusMode: !state.isFocusMode })),
  setFocusMode: (val) => set({ isFocusMode: Boolean(val) }),

  isShortcutsOpen: false,
  openShortcuts: () => set({ isShortcutsOpen: true }),
  closeShortcuts: () => set({ isShortcutsOpen: false }),

  editorPrefs: safeReadJson('cp_editor_prefs_v1', {
    fontSize: 13,
    wordWrapPython: true,
    quietStudy: false,
    codeLanguage: 'python',
  }),
  codeLanguage: normalizeLanguage(safeReadJson('cp_editor_prefs_v1', {})?.codeLanguage || 'python'),
  setCodeLanguage: (lang) => {
    const nextLang = normalizeLanguage(lang);
    _traceReqSeq += 1;
    _runReqSeq += 1;
    const nextPrefs = { ...get().editorPrefs, codeLanguage: nextLang };
    safeWriteJson('cp_editor_prefs_v1', nextPrefs);
    const pid = get().selectedProblem?.id;
    const draftKey = pid ? getDraftStorageKey(pid, nextLang) : '';
    const existingDraft = draftKey ? get().draftCodeById[draftKey] : undefined;
    set({
      codeLanguage: nextLang,
      editorPrefs: nextPrefs,
      sandboxCode: existingDraft ?? '',
      sandboxResults: null,
      traceResult: null,
      isRunning: false,
      isTracing: false,
    });
    scheduleServerWorkspaceSync(get);
  },
  updateEditorPrefs: (patch) => {
    const next = { ...get().editorPrefs, ...patch };
    safeWriteJson('cp_editor_prefs_v1', next);
    set({ editorPrefs: next });
    scheduleServerWorkspaceSync(get);
  },

  setMode: (mode) => {
    safeWriteJson('cp_mode_v1', mode);
    set({ mode });
    scheduleServerWorkspaceSync(get);
  },

  resetToHome: () => {
    set((state) => ({
      mode: state.mode === 'interview' ? 'python' : state.mode,
      selectedProblem: null,
      selectedSqlQuestion: null,
      traceResult: null,
      sandboxResults: null,
      sqlResults: null,
      isPlaying: false,
      isFocusMode: false,
    }));
  },

  // Draft code & custom cases per problem/question ID so tab/problem switches never erase user work
  draftCodeById: safeReadJson('cp_drafts_v1', {}),
  customCasesById: safeReadJson('cp_custom_cases_v1', {}),
  saveDraftCode: (id, code) => {
    if (!id) return;
    unmarkDeletedDraft(id);
    const next = { ...get().draftCodeById, [id]: code };
    set({ draftCodeById: next });
    safeWriteJson('cp_drafts_v1', next);
    scheduleServerWorkspaceSync(get);
  },
  resetDraftCode: (id, fallbackCode = '', language = null) => {
    if (!id) return;
    const activeLang = normalizeLanguage(language || get().codeLanguage);
    const isSql = get().selectedSqlQuestion?.id === id;
    const draftKey = isSql ? id : getDraftStorageKey(id, activeLang);
    recordDeletedDraft(draftKey);
    const nextDrafts = { ...get().draftCodeById };
    delete nextDrafts[draftKey];
    safeWriteJson('cp_drafts_v1', nextDrafts);
    const updates = { draftCodeById: nextDrafts };
    if (get().selectedProblem?.id === id) {
      updates.sandboxCode = fallbackCode;
      updates.sandboxResults = null;
    }
    if (isSql) {
      updates.sqlQueryCode = fallbackCode;
      updates.sqlResults = null;
    }
    set(updates);
    scheduleServerWorkspaceSync(get);
  },
  addCustomCaseForProblem: (problemId, tc) => {
    if (!problemId) return;
    const existing = get().customCasesById[problemId] || [];
    const next = { ...get().customCasesById, [problemId]: [...existing, tc] };
    set({ customCasesById: next });
    safeWriteJson('cp_custom_cases_v1', next);
    scheduleServerWorkspaceSync(get);
  },
  removeCustomCaseForProblem: (problemId, customIndex) => {
    if (!problemId) return;
    const existing = get().customCasesById[problemId] || [];
    const nextList = existing.filter((_, i) => i !== customIndex);
    const next = { ...get().customCasesById, [problemId]: nextList };
    set({ customCasesById: next });
    safeWriteJson('cp_custom_cases_v1', next);
    scheduleServerWorkspaceSync(get);
  },

  // Python DSA State
  days: [],
  isDaysLoading: true,
  selectedProblem: null,
  activeTab: 'sandbox', // 'sandbox' | 'dryrun' | 'explain'
  traceResult: null,
  activeTraceCaseIdx: 0,
  isTracing: false,
  currentStep: 0,
  isPlaying: false,
  playSpeed: 500,
  sandboxCode: '',
  sandboxResults: null,
  isRunning: false,
  showAddModal: false,

  fetchDays: async () => {
    set({ isDaysLoading: true });
    try {
      const res = await getDays();
      let daysData = res.data;
      if (!get().user) {
        const guestProg = safeReadJson(GUEST_PY_PROGRESS_KEY, {});
        daysData = daysData.map((d) => ({
          ...d,
          problems: (d.problems || []).map((p) => (guestProg[p.id] ? { ...p, status: guestProg[p.id] } : p)),
        }));
      }
      set({ days: daysData, isDaysLoading: false });
      if (!get().user) {
        set(computeGuestDueState(daysData, get().sqlPhases));
      }
    } catch (err) {
      console.error('Failed to fetch Python days:', err);
      set({ isDaysLoading: false });
      get().notify('Failed to load curriculum from backend.', 'error');
    }
  },

  selectProblem: (problem) => {
    _traceReqSeq += 1;
    _runReqSeq += 1;
    stopConfetti();
    const lang = normalizeLanguage(get().codeLanguage);
    const draftKey = problem?.id ? getDraftStorageKey(problem.id, lang) : '';
    const draft = draftKey ? get().draftCodeById[draftKey] : undefined;
    if (problem?.id) {
      safeWriteJson('cp_last_problem_id', problem.id);
    }
    set({
      selectedProblem: problem,
      lastProblemId: problem?.id || get().lastProblemId,
      activeTab: 'sandbox',
      traceResult: null,
      activeTraceCaseIdx: 0,
      isTracing: false,
      currentStep: 0,
      isPlaying: false,
      sandboxResults: null,
      isRunning: false,
      sandboxCode: draft ?? '',
      toasts: [],
    });
    if (problem?.pattern) {
      get().fetchPatternAnchor(problem.pattern);
    }
    if (problem?.id) {
      get().fetchUserNote(problem.id);
    }
    scheduleServerWorkspaceSync(get);
  },

  setActiveTab: (tab) => set({ activeTab: tab }),
  setCurrentStep: (step) => set({ currentStep: step }),
  setPlaySpeed: (speed) => set({ playSpeed: speed }),
  setIsPlaying: (playing) => set({ isPlaying: playing }),
  setSandboxCode: (code) => {
    const pid = get().selectedProblem?.id;
    const lang = normalizeLanguage(get().codeLanguage);
    set({ sandboxCode: code });
    if (pid) get().saveDraftCode(getDraftStorageKey(pid, lang), code);
  },

  runTrace: async (problemId, testCaseIndex, customInput, customCode, language = null, judge0Config = null) => {
    const reqId = ++_traceReqSeq;
    const caseIdx = typeof testCaseIndex === 'number' ? testCaseIndex : 0;
    const lang = normalizeLanguage(language || get().codeLanguage);
    set({ isTracing: true, traceResult: null, currentStep: 0, isPlaying: false, activeTraceCaseIdx: caseIdx });
    try {
      const prob =
        get().selectedProblem?.id === problemId
          ? get().selectedProblem
          : get().days.flatMap((d) => d.problems || []).find((p) => p.id === problemId);

      const codeToRun = customCode !== null && customCode !== undefined ? customCode : prob?.solution_code;
      if (customCode !== null && customCode !== undefined && !String(customCode).trim()) {
        throw new Error('Your code editor is empty. Write your solution before running Dry-Run.');
      }

      const rawInput =
        customInput != null
          ? customInput
          : prob?.test_cases?.[caseIdx]?.input ?? prob?.test_cases?.[0]?.input;

      const paramNames = prob ? inferProblemSchema(prob).params.map((p) => p.name) : null;
      let traceData;
      if (lang === 'javascript' || lang === 'typescript') {
        traceData = await runJsTsTrace(codeToRun, lang, prob?.function_name, rawInput || {}, paramNames);
      } else if (lang === 'java' || lang === 'cpp') {
        const res = await traceRemoteCode(
          {
            code: codeToRun,
            language: lang,
            function_name: prob?.function_name || 'solution',
            func_args: rawInput || {},
            problem_id: problemId,
            judge0_provider: judge0Config?.provider || 'godbolt',
            judge0_base_url: judge0Config?.baseUrl || undefined,
          },
          judge0Config?.apiKey || ''
        );
        traceData = res.data;
      } else if (prob?.function_name && codeToRun && rawInput != null) {
        try {
          traceData = await runPyodideTrace(codeToRun, prob.function_name, rawInput);
        } catch (pyErr) {
          if (!pyErr?.isRuntimeUnavailable) throw pyErr;
          const res = await traceRun({
            problem_id: problemId,
            test_case_index: testCaseIndex,
            custom_input: customInput,
            custom_code: customCode,
          });
          traceData = res.data;
        }
      } else {
        const res = await traceRun({
          problem_id: problemId,
          test_case_index: testCaseIndex,
          custom_input: customInput,
          custom_code: customCode,
        });
        traceData = res.data;
      }

      if (reqId !== _traceReqSeq || get().selectedProblem?.id !== problemId) return traceData;
      set({ traceResult: traceData, isTracing: false, currentStep: 0 });
      return traceData;
    } catch (e) {
      const errData = { error: extractApiError(e, 'Trace failed') };
      if (reqId !== _traceReqSeq || get().selectedProblem?.id !== problemId) return errData;
      set({ isTracing: false, traceResult: errData });
      return errData;
    }
  },

  updateProblemStatus: async (problemId, status) => {
    if (!get().user) {
      const nextGuest = { ...safeReadJson(GUEST_PY_PROGRESS_KEY, {}), [problemId]: status };
      safeWriteJson(GUEST_PY_PROGRESS_KEY, nextGuest);
      const updatedDays = get().days.map((day) => ({
        ...day,
        problems: day.problems?.map((p) => (p.id === problemId ? { ...p, status } : p)) || [],
      }));
      set({
        days: updatedDays,
        ...computeGuestDueState(updatedDays, get().sqlPhases),
      });
      if (get().selectedProblem?.id === problemId) {
        set({ selectedProblem: { ...get().selectedProblem, status } });
      }
      return true;
    }
    try {
      await updateStatus(problemId, status);
      const updatedDays = get().days.map((day) => ({
        ...day,
        problems: day.problems?.map((p) => (p.id === problemId ? { ...p, status } : p)) || [],
      }));
      set({ days: updatedDays });
      if (get().selectedProblem?.id === problemId) {
        set({ selectedProblem: { ...get().selectedProblem, status } });
      }
      await get().fetchDueReviews();
      return true;
    } catch (err) {
      get().notify(extractApiError(err, 'Failed to update problem status.'), 'error');
      return false;
    }
  },

  runSandbox: async (code, functionName, testCases, problemId = null, language = null, judge0Config = null) => {
    const reqId = ++_runReqSeq;
    const lang = normalizeLanguage(language || get().codeLanguage);
    const prob =
      (problemId && get().selectedProblem?.id === problemId)
        ? get().selectedProblem
        : get().days.flatMap((d) => d.problems || []).find((p) => p.id === problemId);
    const ignoreOrder = Boolean(problemId && UNORDERED_PROBLEM_IDS.has(problemId));
    const paramNames = prob ? inferProblemSchema(prob).params.map((p) => p.name) : null;
    set({ isRunning: true, sandboxResults: null });
    try {
      let runData;
      if (lang === 'python') {
        runData = await executePythonBatchWithFallback(code, functionName, testCases, problemId, runCode, ignoreOrder);
      } else if (lang === 'javascript' || lang === 'typescript') {
        runData = await runJsTsBatch(code, lang, functionName, testCases, { paramNames, ignoreOrder });
      } else {
        const res = await runRemoteCode(
          {
            code,
            language: lang,
            function_name: functionName,
            test_cases: testCases,
            problem_id: problemId,
            judge0_provider: judge0Config?.provider || 'godbolt',
            judge0_base_url: judge0Config?.baseUrl || undefined,
          },
          judge0Config?.apiKey || ''
        );
        runData = res.data;
      }
      if (
        reqId !== _runReqSeq ||
        (problemId && get().selectedProblem?.id !== problemId) ||
        get().codeLanguage !== lang
      ) {
        return runData;
      }
      set({ sandboxResults: runData, isRunning: false });
      return runData;
    } catch (e) {
      const errData = { error: extractApiError(e, 'Run failed') };
      if (
        reqId !== _runReqSeq ||
        (problemId && get().selectedProblem?.id !== problemId) ||
        get().codeLanguage !== lang
      ) {
        return errData;
      }
      set({ sandboxResults: errData, isRunning: false });
      return errData;
    }
  },

  toggleAddModal: () => set({ showAddModal: !get().showAddModal }),

  // --------------------------------------------------------------------------
  // SQL Studio State
  // --------------------------------------------------------------------------
  sqlPhases: [],
  isSqlLoading: true,
  selectedSqlQuestion: null,
  sqlActiveTab: 'explain',
  sqlSchemaTables: {},
  sqlQueryCode: '',
  sqlResults: null,
  isSqlRunning: false,

  fetchSqlCurriculum: async () => {
    set({ isSqlLoading: true });
    try {
      const res = await getSqlCurriculum();
      let phasesData = res.data;
      if (!get().user) {
        const guestProg = safeReadJson(GUEST_SQL_PROGRESS_KEY, {});
        phasesData = phasesData.map((ph) => ({
          ...ph,
          questions: (ph.questions || []).map((q) => (guestProg[q.id] ? { ...q, status: guestProg[q.id] } : q)),
        }));
      }
      set({ sqlPhases: phasesData, isSqlLoading: false });
      if (!get().user) {
        set(computeGuestDueState(get().days, phasesData));
      }
    } catch (err) {
      console.error('Failed to fetch SQL curriculum:', err);
      set({ isSqlLoading: false });
      get().notify('Failed to load SQL curriculum.', 'error');
    }
  },

  fetchSqlSchema: async () => {
    try {
      const res = await getSqlSchema();
      set({ sqlSchemaTables: res.data });
    } catch (err) {
      console.error('Failed to fetch SQL schema:', err);
    }
  },

  selectSqlQuestion: (question) => {
    _sqlReqSeq += 1;
    stopConfetti();
    const draft = question?.id ? get().draftCodeById[question.id] : undefined;
    if (question?.id) {
      safeWriteJson('cp_last_sql_id', question.id);
    }
    set({
      selectedSqlQuestion: question,
      lastSqlId: question?.id || get().lastSqlId,
      sqlActiveTab: 'explain',
      sqlQueryCode: draft ?? generateSqlLevel3Blank(question.starter_query),
      sqlResults: null,
      isSqlRunning: false,
      toasts: [],
    });
    if (question?.pattern) {
      get().fetchPatternAnchor(question.pattern);
    }
    if (question?.id) {
      get().fetchUserNote(question.id);
    }
    scheduleServerWorkspaceSync(get);
  },

  setSqlActiveTab: (tab) => set({ sqlActiveTab: tab }),

  setSqlQueryCode: (code) => {
    const qid = get().selectedSqlQuestion?.id;
    set({ sqlQueryCode: code });
    if (qid) get().saveDraftCode(qid, code);
  },

  executeSqlQuery: async (questionId, query) => {
    const reqId = ++_sqlReqSeq;
    set({ isSqlRunning: true, sqlResults: null });
    try {
      const res = await runSqlQuery({ question_id: questionId, query });
      if (reqId !== _sqlReqSeq || get().selectedSqlQuestion?.id !== questionId) return res.data;
      set({ sqlResults: res.data, isSqlRunning: false });
      return res.data;
    } catch (err) {
      const errData = { error: extractApiError(err, 'SQL execution failed.'), passed: false };
      if (reqId !== _sqlReqSeq || get().selectedSqlQuestion?.id !== questionId) return errData;
      set({ sqlResults: errData, isSqlRunning: false });
      return errData;
    }
  },

  updateSqlQuestionStatus: async (questionId, status) => {
    if (!get().user) {
      const nextGuest = { ...safeReadJson(GUEST_SQL_PROGRESS_KEY, {}), [questionId]: status };
      safeWriteJson(GUEST_SQL_PROGRESS_KEY, nextGuest);
      const updatedPhases = get().sqlPhases.map((ph) => ({
        ...ph,
        questions: ph.questions?.map((q) => (q.id === questionId ? { ...q, status } : q)) || [],
      }));
      set({
        sqlPhases: updatedPhases,
        ...computeGuestDueState(get().days, updatedPhases),
      });
      if (get().selectedSqlQuestion?.id === questionId) {
        set({ selectedSqlQuestion: { ...get().selectedSqlQuestion, status } });
      }
      return true;
    }
    try {
      await updateSqlStatus(questionId, status);
      const updatedPhases = get().sqlPhases.map((ph) => ({
        ...ph,
        questions: ph.questions?.map((q) => (q.id === questionId ? { ...q, status } : q)) || [],
      }));
      set({ sqlPhases: updatedPhases });
      if (get().selectedSqlQuestion?.id === questionId) {
        set({ selectedSqlQuestion: { ...get().selectedSqlQuestion, status } });
      }
      await get().fetchDueReviews();
      return true;
    } catch (err) {
      get().notify(extractApiError(err, 'Failed to update SQL question status.'), 'error');
      return false;
    }
  },

  // --------------------------------------------------------------------------
  // Retention & Spaced Repetition State
  // --------------------------------------------------------------------------
  dueReviews: [],
  retentionStats: { total_reviewed: 0, due_count: 0, mastered_count: 0, retention_rate: 100 },
  activeAnchor: null,
  isRecallModalOpen: false,
  recallModalItem: null,
  isQuizModalOpen: false,
  quizSprint: [],
  isQuizLoading: false,
  quizError: '',

  fetchDueReviews: async () => {
    if (!get().user) {
      set(computeGuestDueState(get().days, get().sqlPhases));
      return;
    }
    try {
      const [dueRes, statsRes] = await Promise.all([getDueReviews(), getRetentionStats()]);
      set({ dueReviews: dueRes.data, retentionStats: statsRes.data });
    } catch (err) {
      console.error('Failed to fetch due reviews:', err);
    }
  },

  fetchPatternAnchor: async (patternName) => {
    if (!patternName) return;
    set({ activeAnchor: null });
    try {
      const res = await getPatternAnchor(patternName);
      set({ activeAnchor: res.data });
    } catch (err) {
      console.error('Failed to fetch pattern anchor:', err);
    }
  },

  submitRecallReview: async (problemId, score, type = 'python', meta = {}) => {
    if (!get().user) {
      const nextStatus = score === 'instant' ? 'mastered' : 'needs_review';
      if (type === 'python') await get().updateProblemStatus(problemId, nextStatus);
      else if (type === 'sql') await get().updateSqlQuestionStatus(problemId, nextStatus);
      get().notify('Saved locally. Sign in to sync spaced-repetition reminders across devices.', 'info', 2600);
      return true;
    }
    try {
      await recordReview({ problem_id: problemId, recall_score: score, type, meta });
      await get().fetchDueReviews();
      if (score === 'instant') {
        if (type === 'python') {
          await get().updateProblemStatus(problemId, 'mastered');
        } else if (type === 'sql') {
          await get().updateSqlQuestionStatus(problemId, 'mastered');
        }
      }
      return true;
    } catch (err) {
      console.error('Failed to record recall review:', err);
      get().notify(extractApiError(err, 'Could not save recall review.'), 'error');
      return false;
    }
  },

  openRecallModal: (item) => set({ isRecallModalOpen: true, recallModalItem: item }),
  closeRecallModal: () => set({ isRecallModalOpen: false, recallModalItem: null }),

  openQuizModal: async () => {
    set({ isQuizModalOpen: true, isQuizLoading: true, quizSprint: [], quizError: '' });
    try {
      const res = await getQuizSprint();
      set({ quizSprint: res.data || [], isQuizLoading: false, quizError: '' });
    } catch (err) {
      console.error('Failed to fetch quiz sprint:', err);
      const msg = extractApiError(err, 'Failed to load Pattern Sprint quiz.');
      set({ isQuizLoading: false, quizError: msg });
      get().notify(msg, 'error');
    }
  },

  closeQuizModal: () => set({ isQuizModalOpen: false }),

  // --------------------------------------------------------------------------
  // Personal Code Vault State & Actions
  // --------------------------------------------------------------------------
  userSavedSolutions: {},

  fetchUserSolution: async (problemId, language = null) => {
    if (!problemId) return null;
    if (!get().user) {
      const allLocal = safeReadJson(GUEST_SOLUTIONS_KEY, {});
      const localRec = allLocal[problemId] || null;
      if (localRec?.code || localRec?.languages) {
        set((state) => ({
          userSavedSolutions: { ...state.userSavedSolutions, [problemId]: localRec },
        }));
        return localRec;
      }
      return null;
    }
    try {
      const res = await getUserSolution(problemId, language);
      if (res.data?.code || (res.data?.languages && Object.keys(res.data.languages).length > 0)) {
        set((state) => ({
          userSavedSolutions: { ...state.userSavedSolutions, [problemId]: res.data },
        }));
        return res.data;
      }
      return null;
    } catch (err) {
      console.error('Failed to fetch user solution:', err);
      return null;
    }
  },

  savePassingSolution: async (problemId, code, type = 'python', meta = null) => {
    if (!problemId || !code) return null;
    const langKey = String(type || 'python');
    const cleanMeta = meta && typeof meta === 'object' ? meta : undefined;
    if (!get().user) {
      const nowIso = new Date().toISOString();
      const allLocal = safeReadJson(GUEST_SOLUTIONS_KEY, {});
      const existing = allLocal[problemId] || {};
      const langsMap = { ...(existing.languages || {}) };
      if (existing.code && existing.type && !langsMap[existing.type]) {
        langsMap[existing.type] = { code: existing.code, type: existing.type, saved_at: existing.saved_at || nowIso };
      }
      langsMap[langKey] = { ...(cleanMeta || {}), problem_id: problemId, code, type: langKey, saved_at: nowIso };
      const rec = { problem_id: problemId, code, type: langKey, saved_at: nowIso, languages: langsMap };
      safeWriteJson(GUEST_SOLUTIONS_KEY, { ...allLocal, [problemId]: rec });
      set((state) => ({
        userSavedSolutions: { ...state.userSavedSolutions, [problemId]: rec },
      }));
      return rec;
    }
    try {
      const res = await saveUserSolution({ problem_id: problemId, code, type: langKey, meta: cleanMeta });
      set((state) => ({
        userSavedSolutions: { ...state.userSavedSolutions, [problemId]: res.data },
      }));
      return res.data;
    } catch (err) {
      console.error('Failed to save user solution:', err);
      return null;
    }
  },

  // --------------------------------------------------------------------------
  // Personal Notes ("Aha Moments") State & Actions
  // --------------------------------------------------------------------------
  userNotesById: {},

  fetchUserNote: async (problemId) => {
    if (!problemId) return null;
    if (!get().user) {
      const localRec = safeReadJson(GUEST_NOTES_KEY, {})[problemId] || { problem_id: problemId, content: '', updated_at: '' };
      set((state) => ({
        userNotesById: { ...state.userNotesById, [problemId]: localRec },
      }));
      return localRec;
    }
    try {
      const res = await getUserNote(problemId);
      set((state) => ({
        userNotesById: { ...state.userNotesById, [problemId]: res.data },
      }));
      return res.data;
    } catch (err) {
      console.error('Failed to fetch user note:', err);
      return null;
    }
  },

  saveNote: async (problemId, content) => {
    if (!problemId) return null;
    if (!get().user) {
      const rec = { problem_id: problemId, content, updated_at: new Date().toISOString() };
      const next = { ...safeReadJson(GUEST_NOTES_KEY, {}), [problemId]: rec };
      safeWriteJson(GUEST_NOTES_KEY, next);
      set((state) => ({
        userNotesById: { ...state.userNotesById, [problemId]: rec },
      }));
      return rec;
    }
    try {
      const res = await saveUserNote({ problem_id: problemId, content });
      set((state) => ({
        userNotesById: { ...state.userNotesById, [problemId]: res.data },
      }));
      return res.data;
    } catch (err) {
      console.error('Failed to save user note:', err);
      get().notify('Failed to save note.', 'error');
      return null;
    }
  },

  // --------------------------------------------------------------------------
  // Auto-Revision Workout & Daily Reminders
  // --------------------------------------------------------------------------
  isRevisionWorkoutOpen: false,
  workoutQueue: [],
  workoutIndex: 0,
  isQuickReviseOpen: false,
  hasDismissedReminderToday: safeReadJson('cp_dismissed_date', '') === getTodayStr(),

  startRevisionWorkout: (customList = null) => {
    const queue = customList || get().dueReviews;
    if (!queue || queue.length === 0) {
      get().notify('All caught up! Use "Schedule Revision" on any question to add to your queue.', 'info');
      return;
    }
    set({
      isRevisionWorkoutOpen: true,
      workoutQueue: queue,
      workoutIndex: 0,
    });
  },

  nextWorkoutItem: () => {
    const { workoutIndex, workoutQueue } = get();
    if (workoutIndex + 1 < workoutQueue.length) {
      set({ workoutIndex: workoutIndex + 1 });
    } else {
      set({ isRevisionWorkoutOpen: false, workoutQueue: [], workoutIndex: 0 });
      get().fetchDueReviews();
    }
  },

  closeRevisionWorkout: () => {
    set({ isRevisionWorkoutOpen: false, workoutQueue: [], workoutIndex: 0 });
    get().fetchDueReviews();
  },

  openQuickRevise: (initialQuery = '') =>
    set({
      isQuickReviseOpen: true,
      quickReviseInitialQuery: typeof initialQuery === 'string' ? initialQuery : '',
    }),
  closeQuickRevise: () => set({ isQuickReviseOpen: false, quickReviseInitialQuery: '' }),
  quickReviseInitialQuery: '',

  // --------------------------------------------------------------------------
  // BYOK AI Mock Interview Persistent Session State (survives tab switches)
  // --------------------------------------------------------------------------
  activeInterview: null,
  interviewResume: null,
  interviewHistory: [],
  setActiveInterview: (iv) => set({ activeInterview: iv }),
  setInterviewResume: (resume) => set({ interviewResume: resume }),
  setInterviewHistory: (updater) =>
    set((state) => ({
      interviewHistory: typeof updater === 'function' ? updater(state.interviewHistory) : updater,
    })),

  scheduleCustomRevision: async (problemId, daysFromNow = 1, type = 'python', meta = {}) => {
    if (!get().user) {
      get().notify('Sign in to schedule spaced repetition reminders across devices.', 'warning', 3200);
      get().openAuthModal('register');
      return false;
    }
    try {
      await scheduleRevision({
        problem_id: problemId,
        days_from_now: daysFromNow,
        type,
        meta,
      });
      await get().fetchDueReviews();
      get().notify(`Scheduled revision in ${daysFromNow} day${daysFromNow === 1 ? '' : 's'}.`, 'success', 2500);
      return true;
    } catch (err) {
      console.error('Failed to schedule revision:', err);
      get().notify('Could not schedule revision right now.', 'error');
      return false;
    }
  },

  dismissDailyReminder: () => {
    safeWriteJson('cp_dismissed_date', getTodayStr());
    set({ hasDismissedReminderToday: true });
  },
}));

setUnauthorizedHandler(() => {
  const state = useAppStore.getState();
  if (state.user) {
    if (_workspaceSyncTimer) {
      clearTimeout(_workspaceSyncTimer);
      _workspaceSyncTimer = null;
    }
    clearLocalSessionArtifacts();
    useAppStore.setState({
      user: null,
      authChecked: true,
      dueReviews: [],
      retentionStats: { total_reviewed: 0, due_count: 0, mastered_count: 0, retention_rate: 100 },
      userSavedSolutions: {},
      userNotesById: {},
      draftCodeById: {},
      customCasesById: {},
      selectedProblem: null,
      selectedSqlQuestion: null,
      lastProblemId: null,
      lastSqlId: null,
      sandboxCode: '',
      sqlQueryCode: '',
      activeInterview: null,
      interviewResume: null,
      interviewHistory: [],
      mode: 'python',
      codeLanguage: 'python',
      editorPrefs: { fontSize: 13, wordWrapPython: true, quietStudy: false, codeLanguage: 'python' },
    });
    state.fetchDays();
    state.fetchSqlCurriculum();
    state.notify('Your session expired. Please sign in again to keep syncing.', 'warning', 4500);
    state.openAuthModal('login');
  }
});

export default useAppStore;
