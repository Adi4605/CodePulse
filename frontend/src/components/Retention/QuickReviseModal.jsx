import { useState, useMemo } from 'react';
import { X, Search, Zap, BookOpen, Database } from 'lucide-react';
import useAppStore from '../../stores/appStore';
import { getPlatformMeta } from '../../utils/platforms';
import Modal from '../Common/Modal';

export default function QuickReviseModal() {
  const isQuickReviseOpen = useAppStore((s) => s.isQuickReviseOpen);
  const closeQuickRevise = useAppStore((s) => s.closeQuickRevise);
  const quickReviseInitialQuery = useAppStore((s) => s.quickReviseInitialQuery);
  const days = useAppStore((s) => s.days);
  const sqlPhases = useAppStore((s) => s.sqlPhases);
  const selectProblem = useAppStore((s) => s.selectProblem);
  const selectSqlQuestion = useAppStore((s) => s.selectSqlQuestion);
  const scheduleCustomRevision = useAppStore((s) => s.scheduleCustomRevision);
  const setMode = useAppStore((s) => s.setMode);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const setSqlActiveTab = useAppStore((s) => s.setSqlActiveTab);

  const [query, setQuery] = useState(() => quickReviseInitialQuery || '');
  const [scheduledId, setScheduledId] = useState(null);

  // Aggregate all problems
  const allQuestions = useMemo(() => {
    const pythonList = days.flatMap(d => (d.problems || []).map(p => ({
      ...p,
      type: 'python',
      topic: p.topic || d.topic || 'DSA'
    })));

    const sqlList = sqlPhases.flatMap(ph => (ph.questions || []).map(q => ({
      ...q,
      type: 'sql',
      topic: q.phase_name || 'SQL'
    })));

    return [...pythonList, ...sqlList];
  }, [days, sqlPhases]);

  const filtered = useMemo(() => {
    if (!query) return allQuestions.slice(0, 15);
    const q = query.toLowerCase();
    return allQuestions.filter(item =>
      (item.title || '').toLowerCase().includes(q) ||
      (item.pattern || '').toLowerCase().includes(q) ||
      (item.topic || '').toLowerCase().includes(q) ||
      String(item.lc_number || '').includes(q)
    ).slice(0, 20);
  }, [allQuestions, query]);

  if (!isQuickReviseOpen) return null;

  const handleLaunchDrill = (item) => {
    closeQuickRevise();
    if (item.type === 'sql') {
      setMode('sql');
      selectSqlQuestion(item);
      setSqlActiveTab('sandbox');
    } else {
      setMode('python');
      selectProblem(item);
      setActiveTab('sandbox');
    }
  };

  const handleSchedule = async (item, daysFromNow) => {
    const pid = item.problem_id || item.id;
    const ok = await scheduleCustomRevision(pid, daysFromNow, item.type, {
      title: item.title,
      pattern: item.pattern,
      difficulty: item.difficulty,
      topic: item.topic
    });
    if (ok) {
      setScheduledId(pid);
      setTimeout(() => setScheduledId(null), 2500);
    }
  };

  return (
    <Modal isOpen={isQuickReviseOpen} onClose={closeQuickRevise} labelledBy="quick-revise-label">
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-2xl max-h-[80vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Search Input Bar */}
        <div className="p-4 border-b border-[#30363d] flex items-center gap-3 bg-[#0d1117]">
          <Search size={18} className="text-[#ffa116] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Quick Revise: Search any problem by name, topic, pattern..."
            className="flex-1 bg-transparent text-sm text-gray-100 placeholder-gray-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={closeQuickRevise}
            className="text-[10px] text-gray-400 hover:text-white font-mono px-1.5 py-0.5 bg-[#21262d] rounded border border-[#30363d] transition-colors"
          >
            ESC to close
          </button>
          <span id="quick-revise-label" className="sr-only">Quick Revise Question Search</span>
          <button
            type="button"
            onClick={closeQuickRevise}
            aria-label="Close Quick Revise modal"
            className="text-gray-400 hover:text-gray-200"
          >
            <X size={18} />
          </button>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-3 divide-y divide-gray-800/60">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-xs">
              No questions found matching "{query}".
            </div>
          ) : (
            filtered.map((item) => {
              const pid = item.problem_id || item.id;
              const isJustScheduled = scheduledId === pid;

              return (
                <div
                  key={pid}
                  className="py-2.5 px-3 hover:bg-gray-800/60 rounded-xl transition-colors flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    className="flex items-center gap-3 truncate text-left flex-1 min-w-0"
                    onClick={() => handleLaunchDrill(item)}
                  >
                    <div className="p-2 bg-gray-800 rounded-lg text-gray-400 shrink-0">
                      {item.type === 'sql' ? <Database size={15} className="text-blue-400" /> : <BookOpen size={15} className="text-indigo-400" />}
                    </div>
                    <div className="truncate">
                      <div className="flex items-center gap-2">
                        {item.type !== 'sql' && (
                          <span className={`text-[9px] px-1 py-0.2 rounded font-bold font-mono uppercase ${getPlatformMeta(item.platform).badgeClass}`}>
                            {getPlatformMeta(item.platform).short}
                          </span>
                        )}
                        <span className="text-xs font-bold text-gray-200 truncate">{item.title}</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-gray-800 text-gray-400 font-mono">
                          {item.difficulty}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-400 truncate mt-0.5">
                        {item.topic} • Pattern: {item.pattern}
                      </p>
                    </div>
                  </button>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    {isJustScheduled ? (
                      <span className="text-xs text-emerald-400 font-semibold px-2 py-1 bg-emerald-950/60 border border-emerald-800 rounded-lg">
                        ✓ Scheduled!
                      </span>
                    ) : (
                      <>
                        <button
                          onClick={() => handleSchedule(item, 1)}
                          className="px-2.5 py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-[11px] font-medium transition-colors"
                          title="Schedule review for tomorrow"
                        >
                          +1d
                        </button>
                        <button
                          onClick={() => handleSchedule(item, 3)}
                          className="px-2.5 py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-[11px] font-medium transition-colors"
                          title="Schedule review in 3 days"
                        >
                          +3d
                        </button>
                        <button
                          onClick={() => handleLaunchDrill(item)}
                          className="flex items-center gap-1 px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold transition-all shadow-xs"
                        >
                          <Zap size={12} /> Drill
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer info */}
        <div className="p-3 bg-gray-950 border-t border-gray-800 text-[11px] text-gray-500 flex items-center justify-between">
          <span>Search any of your {allQuestions.length} questions to revise instantly or queue for spaced practice.</span>
          <span className="font-mono text-gray-400">Ctrl + K</span>
        </div>
      </div>
    </Modal>
  );
}
