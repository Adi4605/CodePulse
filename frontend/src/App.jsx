import { Suspense, lazy, useEffect, useState } from 'react';
import useAppStore from './stores/appStore';
import Sidebar from './components/Sidebar/Sidebar';
import SqlSidebar from './components/Sql/SqlSidebar';
import Workspace from './components/Workspace/Workspace';
import DailyReminderBanner from './components/Retention/DailyReminderBanner';
import ToastContainer from './components/Common/ToastContainer';
import ConfirmModal from './components/Common/ConfirmModal';
import HomeDashboard from './components/Common/HomeDashboard';
import { useResizablePane } from './hooks/useResizablePane';
import { Zap, Search, Flame, PanelLeftOpen, Loader2, Keyboard, Menu, X, Maximize2, Minimize2, User, Cloud } from 'lucide-react';

const SqlWorkspace = lazy(() => import('./components/Sql/SqlWorkspace'));
const MockInterviewStudio = lazy(() => import('./components/Interview/MockInterviewStudio'));
const AddQuestionModal = lazy(() => import('./components/AddQuestion/AddQuestionModal'));
const FlashRecallModal = lazy(() => import('./components/Retention/FlashRecallModal'));
const PatternQuizModal = lazy(() => import('./components/Retention/PatternQuizModal'));
const RevisionWorkoutModal = lazy(() => import('./components/Retention/RevisionWorkoutModal'));
const QuickReviseModal = lazy(() => import('./components/Retention/QuickReviseModal'));
const ShortcutsModal = lazy(() => import('./components/Retention/ShortcutsModal'));
const AuthModal = lazy(() => import('./components/Retention/AuthModal'));

function LoadingFallback() {
  return (
    <div className="flex items-center justify-center h-full text-xs text-[#8b949e] gap-2">
      <Loader2 size={16} className="animate-spin text-[#58a6ff]" />
      <span>Loading workspace...</span>
    </div>
  );
}

export default function App() {
  const mode = useAppStore((s) => s.mode);
  const setMode = useAppStore((s) => s.setMode);
  const days = useAppStore((s) => s.days);
  const sqlPhases = useAppStore((s) => s.sqlPhases);
  const selectedProblem = useAppStore((s) => s.selectedProblem);
  const selectedSqlQuestion = useAppStore((s) => s.selectedSqlQuestion);
  const showAddModal = useAppStore((s) => s.showAddModal);
  const dueReviews = useAppStore((s) => s.dueReviews);
  const openQuizModal = useAppStore((s) => s.openQuizModal);
  const startRevisionWorkout = useAppStore((s) => s.startRevisionWorkout);
  const openQuickRevise = useAppStore((s) => s.openQuickRevise);
  const isRecallModalOpen = useAppStore((s) => s.isRecallModalOpen);
  const isQuizModalOpen = useAppStore((s) => s.isQuizModalOpen);
  const isRevisionWorkoutOpen = useAppStore((s) => s.isRevisionWorkoutOpen);
  const isQuickReviseOpen = useAppStore((s) => s.isQuickReviseOpen);
  const isShortcutsOpen = useAppStore((s) => s.isShortcutsOpen);
  const openShortcuts = useAppStore((s) => s.openShortcuts);
  const isAuthModalOpen = useAppStore((s) => s.isAuthModalOpen);
  const openAuthModal = useAppStore((s) => s.openAuthModal);
  const user = useAppStore((s) => s.user);
  const fetchMe = useAppStore((s) => s.fetchMe);
  const isFocusMode = useAppStore((s) => s.isFocusMode);
  const toggleFocusMode = useAppStore((s) => s.toggleFocusMode);
  const setFocusMode = useAppStore((s) => s.setFocusMode);
  const resetToHome = useAppStore((s) => s.resetToHome);

  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const totalPythonCount = days.reduce((sum, d) => sum + (d.problems?.length || 0), 0);
  const totalSqlCount = sqlPhases.reduce((sum, p) => sum + (p.questions?.length || 0), 0);

  const {
    size: sidebarWidth,
    isMinimized: isSidebarMinimized,
    setIsMinimized: setIsSidebarMinimized,
    isDragging: isDraggingSidebar,
    onDragStart: handleSidebarDragStart,
    resetSize: resetSidebarWidth,
  } = useResizablePane({
    storageKey: 'cp_sidebar_w',
    defaultSize: 296,
    minSize: 200,
    maxSize: 520,
    collapseBelow: 130,
    direction: 1,
    defaultMinimized: true,
  });

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  // Global shortcuts: Ctrl+K Quick Revise, Alt+Z Focus Mode, '?' Shortcuts guide, Esc exit Focus/Drawer
  useEffect(() => {
    const onGlobalKey = (e) => {
      const state = useAppStore.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (state.isQuickReviseOpen) {
          state.closeQuickRevise();
        } else {
          openQuickRevise();
        }
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        toggleFocusMode();
        return;
      }

      const target = e.target;
      const isEditingText =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          Boolean(target.closest('.cm-editor')));

      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditingText) {
        e.preventDefault();
        if (state.isShortcutsOpen) {
          state.closeShortcuts();
        } else {
          openShortcuts();
        }
        return;
      }

      const anyModalOpen =
        state.showAddModal ||
        state.isRecallModalOpen ||
        state.isQuizModalOpen ||
        state.isRevisionWorkoutOpen ||
        state.isQuickReviseOpen ||
        state.isShortcutsOpen ||
        state.isAuthModalOpen;

      if (e.key === 'Escape' && !anyModalOpen) {
        if (isMobileDrawerOpen) {
          setIsMobileDrawerOpen(false);
        } else if (state.isFocusMode) {
          setFocusMode(false);
        }
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [openQuickRevise, openShortcuts, toggleFocusMode, setFocusMode, isMobileDrawerOpen]);

  return (
    <div className="flex flex-col h-screen bg-[#0d1117] text-[#e6edf3] overflow-hidden font-sans selection:bg-[#ffa116]/30">
      {/* Global Top Bar (hidden in Focus/Zen mode) */}
      {!isFocusMode && (
        <header className="min-h-13 py-1.5 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between px-3 md:px-5 flex-shrink-0 z-20 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            {mode !== 'interview' && (
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(true)}
                aria-label="Open curriculum navigation"
                className="lg:hidden p-1.5 rounded-md bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] border border-[#30363d]"
                title="Open Curriculum Menu"
              >
                <Menu size={15} />
              </button>
            )}

            <button
              type="button"
              onClick={resetToHome}
              title="Return to Today's Focus Dashboard"
              className="flex items-center gap-2 hover:opacity-90 transition-opacity rounded-md pr-1"
            >
              <div className="w-6 h-6 rounded-md bg-[#ffa116] text-[#0d1117] font-extrabold flex items-center justify-center text-[11px] shadow-xs font-mono tracking-tighter">
                &lt;/&gt;
              </div>
              <span className="font-bold text-white text-sm tracking-tight">CodePulse</span>
              <span className="text-[10px] text-[#3fb950] font-mono border border-[#30363d] bg-[#21262d] px-1.5 py-0.5 rounded font-semibold">
                Arena
              </span>
            </button>
          </div>

          {/* Studio Mode Switcher */}
          <div className="flex items-center bg-[#0d1117] border border-[#30363d] rounded-lg p-0.5 shadow-inner">
            <button
              type="button"
              onClick={() => setMode('python')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                mode === 'python'
                  ? 'bg-[#238636] text-white shadow-xs font-bold'
                  : 'text-[#8b949e] hover:text-[#c9d1d9]'
              }`}
            >
              <span>💻 DSA Arena</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded font-normal bg-black/30 text-white/90">{totalPythonCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('sql')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                mode === 'sql'
                  ? 'bg-[#1f6feb] text-white shadow-xs font-bold'
                  : 'text-[#8b949e] hover:text-[#c9d1d9]'
              }`}
            >
              <span>🐬 SQL Studio</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded font-normal bg-black/30 text-white/90">{totalSqlCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('interview')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                mode === 'interview'
                  ? 'bg-[#8957e5] text-white shadow-xs font-bold'
                  : 'text-[#8b949e] hover:text-[#c9d1d9]'
              }`}
            >
              <span>🎤 AI Interview</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <button
              type="button"
              onClick={openQuickRevise}
              className="gh-btn-secondary flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium shadow-xs"
              title="Search and revise any question anytime (Ctrl + K)"
            >
              <Search size={13} className="text-[#8b949e]" />
              <span className="hidden sm:inline">Revise</span>
              <span className="text-[10px] text-[#8b949e] font-mono ml-0.5 border border-[#30363d] bg-[#161b22] px-1 rounded">
                {typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? '⌘K' : 'Ctrl K'}
              </span>
            </button>

            <button
              type="button"
              onClick={openQuizModal}
              className="gh-btn-secondary flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-[#e6edf3] shadow-xs"
              title="Launch 2-Minute Pattern Recognition Sprint"
            >
              <Zap size={13} className="text-[#ffa116]" />
              <span className="hidden sm:inline">Pattern Sprint</span>
            </button>

            {dueReviews.length > 0 && (
              <button
                type="button"
                onClick={() => startRevisionWorkout()}
                className="lc-btn-orange inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold shadow-xs animate-pulse-subtle"
                title="Launch continuous revision workout for due questions"
              >
                <Flame size={13} className="text-[#0d1117] fill-[#0d1117] animate-wiggle" />
                <span>Review ({dueReviews.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleFocusMode}
              aria-label="Toggle Focus Mode"
              className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-[#0d1117] hover:bg-[#21262d] text-[#8b949e] hover:text-[#e6edf3] border border-[#30363d] transition-colors"
              title="Enter Focus / Zen Mode (Alt + Z)"
            >
              <Maximize2 size={12} />
            </button>

            <button
              type="button"
              onClick={openShortcuts}
              aria-label="Open keyboard shortcuts"
              className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#0d1117] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] transition-colors"
              title="Keyboard Shortcuts (?)"
            >
              <Keyboard size={13} />
            </button>

            <button
              type="button"
              onClick={() => openAuthModal()}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                user
                  ? 'bg-[#238636]/15 hover:bg-[#238636]/25 border-[#238636]/45 text-[#3fb950]'
                  : 'bg-[#1f6feb]/15 hover:bg-[#1f6feb]/25 border-[#58a6ff]/45 text-[#79c0ff]'
              }`}
              title={user ? `Signed in as @${user.username} — manage backup & sync` : 'Sign in or create account to sync across devices'}
            >
              {user ? <Cloud size={12} /> : <User size={12} />}
              <span>{user ? `@${user.username}` : 'Sign In'}</span>
            </button>

            <span
              className="hidden xl:inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#238636]/15 border border-[#238636]/40 rounded-full text-[11px] text-[#3fb950] font-mono font-medium cursor-help"
              title="Backend curriculum, auth sync, and SQL database sandbox connected (your private code never leaves your session except when compiling Java/C++)"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#3fb950]"></span>
              API Online
            </span>
          </div>
        </header>
      )}

      {/* Daily Spaced Repetition Reminder Alert Banner */}
      {!isFocusMode && <DailyReminderBanner />}

      {/* Floating Exit Focus Pill when Zen/Focus Mode is active */}
      {isFocusMode && (
        <button
          type="button"
          onClick={() => setFocusMode(false)}
          className="fixed top-3 right-4 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#161b22]/95 hover:bg-[#21262d] border border-[#58a6ff]/50 text-xs font-semibold text-[#79c0ff] shadow-2xl backdrop-blur-xs transition-all"
          title="Exit Focus Mode (Alt+Z or Esc)"
        >
          <Minimize2 size={13} />
          <span>Exit Focus (Alt+Z)</span>
        </button>
      )}

      {/* Main Studio Body (Keep desktop sidebars mounted via CSS hidden so filters & accordions never reset) */}
      <div className="flex-1 flex overflow-hidden relative">
        {mode !== 'interview' && !isFocusMode && isSidebarMinimized && (
          <div className="hidden lg:flex w-10 bg-[#161b22] border-r border-[#30363d] flex-col items-center py-3 gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsSidebarMinimized(false)}
              aria-label="Expand curriculum sidebar"
              className="p-1.5 rounded-md bg-[#21262d] hover:bg-[#30363d] text-[#ffa116] border border-[#30363d] transition-colors"
              title="Expand curriculum sidebar"
            >
              <PanelLeftOpen size={15} />
            </button>
          </div>
        )}

        <div
          style={{ width: isSidebarMinimized || isFocusMode || mode === 'interview' ? '0px' : `${sidebarWidth}px` }}
          className={`${isSidebarMinimized || isFocusMode || mode === 'interview' ? 'hidden' : 'hidden lg:block'} h-full shrink-0 overflow-hidden ${
            isDraggingSidebar ? '' : 'transition-[width] duration-200 ease-out'
          }`}
        >
          <div className={mode === 'python' ? 'h-full' : 'hidden'}>
            <Sidebar onMinimize={() => setIsSidebarMinimized(true)} />
          </div>
          <div className={mode === 'sql' ? 'h-full' : 'hidden'}>
            <SqlSidebar onMinimize={() => setIsSidebarMinimized(true)} />
          </div>
        </div>

        {mode !== 'interview' && !isSidebarMinimized && !isFocusMode && (
          <div
            onMouseDown={handleSidebarDragStart}
            onDoubleClick={resetSidebarWidth}
            className={`hidden lg:flex w-1.5 h-full shrink-0 cursor-col-resize items-center justify-center group transition-colors ${
              isDraggingSidebar ? 'bg-[#ffa116]' : 'bg-[#0d1117] hover:bg-[#ffa116]/70'
            }`}
            title="Drag to resize sidebar (double-click to reset)"
          >
            <div className="w-0.5 h-8 rounded-full bg-[#30363d] group-hover:bg-[#0d1117] transition-colors" />
          </div>
        )}

        {/* Responsive Slide-Over Drawer for < 1024px viewports */}
        {isMobileDrawerOpen && !isFocusMode && mode !== 'interview' && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Curriculum navigation"
            className="fixed inset-0 z-40 lg:hidden bg-black/70 backdrop-blur-xs flex"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsMobileDrawerOpen(false);
            }}
          >
            <div className="w-80 max-w-[85vw] h-full bg-[#0d1117] border-r border-[#30363d] flex flex-col shadow-2xl">
              <div className="px-3 py-2 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between">
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  {mode === 'python' ? 'DSA Arena Curriculum' : 'SQL Studio Curriculum'}
                </span>
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  aria-label="Close navigation drawer"
                  className="p-1 rounded text-[#8b949e] hover:text-white hover:bg-[#21262d]"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="flex-1 overflow-hidden">
                {mode === 'python' ? (
                  <Sidebar onItemSelect={() => setIsMobileDrawerOpen(false)} />
                ) : (
                  <SqlSidebar onItemSelect={() => setIsMobileDrawerOpen(false)} />
                )}
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 min-w-0 overflow-hidden">
          {mode === 'interview' ? (
            <Suspense fallback={<LoadingFallback />}>
              <MockInterviewStudio />
            </Suspense>
          ) : mode === 'python' ? (
            selectedProblem ? (
              <Workspace />
            ) : (
              <HomeDashboard />
            )
          ) : selectedSqlQuestion ? (
            <Suspense fallback={<LoadingFallback />}>
              <SqlWorkspace />
            </Suspense>
          ) : (
            <HomeDashboard />
          )}
        </main>
      </div>

      {/* Lazily-loaded Modals (mounted cleanly when opened) */}
      <Suspense fallback={null}>
        {showAddModal && <AddQuestionModal />}
        {isRecallModalOpen && <FlashRecallModal />}
        {isQuizModalOpen && <PatternQuizModal />}
        {isRevisionWorkoutOpen && <RevisionWorkoutModal />}
        {isQuickReviseOpen && <QuickReviseModal />}
        {isShortcutsOpen && <ShortcutsModal />}
        {isAuthModalOpen && <AuthModal />}
      </Suspense>

      <ConfirmModal />
      <ToastContainer />
    </div>
  );
}
