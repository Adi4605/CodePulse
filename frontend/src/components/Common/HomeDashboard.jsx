import {
  Play,
  Flame,
  Database,
  Code2,
  ArrowRight,
  Sparkles,
  Keyboard,
  CheckCircle2,
  BookOpen,
  Cloud,
} from 'lucide-react';
import useAppStore from '../../stores/appStore';

export default function HomeDashboard() {
  const mode = useAppStore((s) => s.mode);
  const setMode = useAppStore((s) => s.setMode);
  const days = useAppStore((s) => s.days);
  const sqlPhases = useAppStore((s) => s.sqlPhases);
  const lastProblemId = useAppStore((s) => s.lastProblemId);
  const lastSqlId = useAppStore((s) => s.lastSqlId);
  const selectProblem = useAppStore((s) => s.selectProblem);
  const selectSqlQuestion = useAppStore((s) => s.selectSqlQuestion);
  const dueReviews = useAppStore((s) => s.dueReviews);
  const retentionStats = useAppStore((s) => s.retentionStats);
  const startRevisionWorkout = useAppStore((s) => s.startRevisionWorkout);
  const openQuickRevise = useAppStore((s) => s.openQuickRevise);
  const openShortcuts = useAppStore((s) => s.openShortcuts);
  const user = useAppStore((s) => s.user);
  const openAuthModal = useAppStore((s) => s.openAuthModal);
  const isDaysLoading = useAppStore((s) => s.isDaysLoading);
  const isSqlLoading = useAppStore((s) => s.isSqlLoading);

  const isPyLoading = isDaysLoading && days.length === 0;
  const isSqlTrackLoading = isSqlLoading && sqlPhases.length === 0;

  const allProblems = days.flatMap((d) => d.problems || []);
  const allSql = sqlPhases.flatMap((p) => p.questions || []);

  const pySolved = allProblems.filter((p) => p.status === 'mastered').length;
  const sqlSolved = allSql.filter((q) => q.status === 'mastered').length;

  const resumePython =
    allProblems.find((p) => p.id === lastProblemId) ||
    allProblems.find((p) => p.status !== 'mastered' && p.difficulty === 'Easy') ||
    allProblems[0] ||
    null;

  const resumeSql =
    allSql.find((q) => q.id === lastSqlId) ||
    allSql.find((q) => q.status !== 'mastered' && q.difficulty === 'Easy') ||
    allSql[0] ||
    null;

  const primaryResume = mode === 'sql' ? resumeSql : resumePython;
  const isResumingSaved =
    mode === 'sql' ? Boolean(lastSqlId && resumeSql?.id === lastSqlId) : Boolean(lastProblemId && resumePython?.id === lastProblemId);

  const handleContinuePrimary = () => {
    if (!primaryResume) return;
    if (mode === 'sql') {
      selectSqlQuestion(primaryResume);
    } else {
      selectProblem(primaryResume);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[#0d1117] px-6 py-8">
      <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
        {/* Welcome Banner */}
        <div className="rounded-2xl border border-[#30363d] bg-gradient-to-br from-[#161b22] via-[#121923] to-[#0d1117] p-6 shadow-xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#238636]/15 border border-[#238636]/35 text-[11px] font-semibold text-[#3fb950]">
                  <Sparkles size={11} />
                  Today&apos;s Focus
                </div>
                <button
                  type="button"
                  onClick={() => openAuthModal(user ? 'account' : 'register')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                    user
                      ? 'bg-[#238636]/10 border-[#238636]/40 text-[#3fb950] hover:bg-[#238636]/20'
                      : 'bg-[#1f6feb]/15 border-[#58a6ff]/40 text-[#79c0ff] hover:bg-[#1f6feb]/25'
                  }`}
                >
                  <Cloud size={11} />
                  {user ? `Cloud Synced (@${user.username})` : 'Guest Mode — Sign in to Sync'}
                </button>
              </div>
              <h1 className="text-2xl font-bold text-[#f0f6fc] tracking-tight">
                {user ? `Welcome back, ${user.display_name || user.username}` : 'Welcome back to CodePulse Arena'}
              </h1>
              <p className="text-sm text-[#8b949e] max-w-xl">
                Build lasting DSA intuition with blank-canvas active recall across 5 languages, trace Python execution visually, and practice scenario-driven SQL queries.
              </p>
            </div>

            {primaryResume && (
              <button
                type="button"
                onClick={handleContinuePrimary}
                className="shrink-0 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#238636] hover:bg-[#2ea043] text-white font-semibold text-sm shadow-lg shadow-[#238636]/20 transition-all"
              >
                <Play size={15} fill="currentColor" />
                <div className="text-left">
                  <div className="text-[10px] uppercase tracking-wider text-emerald-100/80 font-bold">
                    {isResumingSaved ? 'Resume Last Session' : 'Recommended Next'}
                  </div>
                  <div className="truncate max-w-[200px]">{primaryResume.title}</div>
                </div>
                <ArrowRight size={15} />
              </button>
            )}
          </div>

          {/* Mastery Progress Bars */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6 pt-5 border-t border-[#21262d]">
            <div className="p-3.5 rounded-xl bg-[#0d1117]/80 border border-[#21262d]">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[#8b949e] flex items-center gap-1.5">
                  <Code2 size={13} className="text-[#3fb950]" />
                  DSA Arena
                </span>
                <span className="font-mono font-bold text-[#f0f6fc]">
                  {isPyLoading ? '…' : `${pySolved}/${allProblems.length}`}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#21262d] overflow-hidden">
                <div
                  className={`h-full bg-[#3fb950] rounded-full transition-all ${isPyLoading ? 'animate-pulse w-1/3' : ''}`}
                  style={isPyLoading ? undefined : { width: `${allProblems.length ? Math.round((pySolved / allProblems.length) * 100) : 0}%` }}
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0d1117]/80 border border-[#21262d]">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[#8b949e] flex items-center gap-1.5">
                  <Database size={13} className="text-[#58a6ff]" />
                  SQL Mastery
                </span>
                <span className="font-mono font-bold text-[#f0f6fc]">
                  {isSqlTrackLoading ? '…' : `${sqlSolved}/${allSql.length}`}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#21262d] overflow-hidden">
                <div
                  className={`h-full bg-[#58a6ff] rounded-full transition-all ${isSqlTrackLoading ? 'animate-pulse w-1/3' : ''}`}
                  style={isSqlTrackLoading ? undefined : { width: `${allSql.length ? Math.round((sqlSolved / allSql.length) * 100) : 0}%` }}
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0d1117]/80 border border-[#21262d]">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[#8b949e] flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-[#d2a8ff]" />
                  Recall Retention
                </span>
                <span className="font-mono font-bold text-[#f0f6fc]">
                  {user ? `${retentionStats?.retention_rate ?? 100}%` : 'Local'}
                </span>
              </div>
              <div className="text-[11px] text-[#6e7681]">
                {!user
                  ? 'Sign in for spaced-repetition scheduling'
                  : dueReviews.length > 0
                    ? `${dueReviews.length} due for revision today`
                    : `${retentionStats?.mastered_count || 0} mastered in spaced memory`}
              </div>
            </div>
          </div>
        </div>

        {/* Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Spaced Repetition Card */}
          <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f59e0b]">
                  <Flame size={14} />
                  Daily Revision Workout
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#f59e0b]/15 text-[#f59e0b] text-[10px] font-bold">
                  {dueReviews.length} Due
                </span>
              </div>
              <p className="text-xs text-[#8b949e] leading-relaxed">
                Short spaced-repetition sessions solidify pattern recognition before memory fades.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startRevisionWorkout()}
                className="px-3.5 py-2 rounded-lg bg-[#f59e0b]/15 hover:bg-[#f59e0b]/25 border border-[#f59e0b]/40 text-[#fbbf24] text-xs font-semibold transition-colors"
              >
                {dueReviews.length > 0 ? `Start Workout (${dueReviews.length})` : 'Check Review Queue'}
              </button>
              <button
                type="button"
                onClick={openQuickRevise}
                className="px-3.5 py-2 rounded-lg bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] text-xs font-medium transition-colors"
              >
                Quick Search (Ctrl+K)
              </button>
            </div>
          </div>

          {/* Studio Switcher & Quick Shortcuts */}
          <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#79c0ff]">
                  <BookOpen size={14} />
                  Jump Into a Track
                </span>
              </div>
              <p className="text-xs text-[#8b949e] leading-relaxed">
                Pick a track below, filter the curriculum sidebar by difficulty or status, or review keyboard shortcuts for faster practice.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {resumePython && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('python');
                    selectProblem(resumePython);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#238636]/15 hover:bg-[#238636]/25 border border-[#238636]/40 text-[#3fb950] text-xs font-semibold transition-colors"
                >
                  <Code2 size={13} />
                  Open DSA Arena
                </button>
              )}
              {resumeSql && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('sql');
                    selectSqlQuestion(resumeSql);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1f6feb]/15 hover:bg-[#1f6feb]/25 border border-[#1f6feb]/40 text-[#79c0ff] text-xs font-semibold transition-colors"
                >
                  <Database size={13} />
                  Open SQL Studio
                </button>
              )}
              <button
                type="button"
                onClick={() => setMode('interview')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#8957e5]/15 hover:bg-[#8957e5]/25 border border-[#d2a8ff]/40 text-[#d2a8ff] text-xs font-semibold transition-colors"
              >
                <Sparkles size={13} />
                AI Resume Interview
              </button>
              <button
                type="button"
                onClick={openShortcuts}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] text-xs font-medium transition-colors"
              >
                <Keyboard size={13} />
                Shortcuts (?)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
