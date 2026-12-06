import { useState } from 'react';
import { ChevronRight, ChevronDown, Search, Database, Brain, Zap, PanelLeftClose, CheckCircle2 } from 'lucide-react';
import useAppStore from '../../stores/appStore';
import { DIFFICULTY_TEXT_COLORS as DIFFICULTY_COLORS, STATUS_DOT_COLORS as STATUS_COLORS } from '../../utils/constants';

export default function SqlSidebar({ onMinimize, onItemSelect }) {
  const sqlPhases = useAppStore((s) => s.sqlPhases);
  const selectedSqlQuestion = useAppStore((s) => s.selectedSqlQuestion);
  const selectSqlQuestion = useAppStore((s) => s.selectSqlQuestion);
  const dueReviews = useAppStore((s) => s.dueReviews);
  const openRecallModal = useAppStore((s) => s.openRecallModal);
  const openQuizModal = useAppStore((s) => s.openQuizModal);
  const [expandedPhases, setExpandedPhases] = useState({
    1: true, 2: true, 3: true, 4: true, 5: true, 6: true, 7: true, 8: true, 9: true
  });
  const [showDueQueue, setShowDueQueue] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'todo' | 'review' | 'mastered'
  const [difficultyFilter, setDifficultyFilter] = useState('all'); // 'all' | 'Easy' | 'Medium' | 'Hard'

  const handleChooseSql = (question) => {
    selectSqlQuestion(question);
    if (onItemSelect) onItemSelect();
  };

  // SQL due reviews
  const sqlDue = dueReviews.filter(r => r.type === 'sql' || r.problem_id?.startsWith?.('sql_'));

  const togglePhase = (phase) => {
    setExpandedPhases(prev => ({ ...prev, [phase]: !prev[phase] }));
  };

  const totalQuestions = sqlPhases.reduce((sum, p) => sum + (p.questions?.length || 0), 0);
  const masteredCount = sqlPhases.reduce(
    (sum, p) => sum + (p.questions?.filter(q => q.status === 'mastered').length || 0),
    0
  );

  const filterQuestions = (questions) => {
    const lower = search.toLowerCase().trim();
    return (questions || []).filter((q) => {
      if (statusFilter === 'todo' && q.status === 'mastered') return false;
      if (statusFilter === 'review' && q.status !== 'needs_review') return false;
      if (statusFilter === 'mastered' && q.status !== 'mastered') return false;
      if (difficultyFilter !== 'all' && (q.difficulty || '').toLowerCase() !== difficultyFilter.toLowerCase()) return false;
      if (!lower) return true;
      return (
        (q.title || '').toLowerCase().includes(lower) ||
        (q.pattern || '').toLowerCase().includes(lower) ||
        (q.id || '').toLowerCase().includes(lower) ||
        (q.functions_covered || []).some((fn) => (fn || '').toLowerCase().includes(lower))
      );
    });
  };

  const isSqlFiltered = Boolean(search.trim()) || statusFilter !== 'all' || difficultyFilter !== 'all';

  return (
    <aside className="w-full bg-[#0d1117] border-r border-[#30363d] flex flex-col h-full select-none">
      {/* Sidebar Header */}
      <div className="p-4 border-b border-[#30363d] bg-[#161b22]">
        <div className="flex items-center justify-between mb-3 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 bg-[#58a6ff]/10 text-[#58a6ff] rounded-lg border border-[#58a6ff]/30 shrink-0">
              <Database size={16} />
            </div>
            <div className="min-w-0">
              <span className="font-bold text-white text-sm truncate block">SQL Mastery Studio</span>
              <p className="text-[10px] text-gray-400 truncate">9 Function Categories • Interactive Lab</p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#21262d] text-[#58a6ff] border border-[#30363d]">
              SQLite
            </span>
            {onMinimize && (
              <button
                onClick={onMinimize}
                title="Minimize SQL sidebar"
                className="p-1 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-md transition-colors"
              >
                <PanelLeftClose size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Progress bar */}
        <div className="mb-3">
          <div className="flex justify-between text-xs text-gray-400 mb-1">
            <span>Curriculum Progress</span>
            <span className="font-mono text-gray-300">{masteredCount}/{totalQuestions} Mastered</span>
          </div>
          <div className="w-full bg-[#21262d] rounded-full h-1.5 overflow-hidden border border-[#30363d]/50">
            <div
              className="bg-[#58a6ff] h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${totalQuestions ? (masteredCount / totalQuestions) * 100 : 0}%` }}
            />
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-2">
          <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
          <input
            type="text"
            placeholder="Search functions (STDDEV, LAG, UNNEST, MD5)..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg pl-8 pr-7 py-1.5 text-xs text-gray-200 placeholder-gray-400 focus:outline-none focus:border-[#58a6ff] transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear SQL search"
              className="absolute right-2.5 top-2 text-[#8b949e] hover:text-[#e6edf3]"
            >
              ×
            </button>
          )}
        </div>

        {/* Status & Difficulty Quick Filter Pills */}
        <div className="flex flex-wrap items-center gap-1 mb-3">
          {[
            { id: 'todo', label: 'Todo' },
            { id: 'review', label: 'Review' },
            { id: 'mastered', label: 'Solved' },
          ].map((sf) => (
            <button
              key={sf.id}
              type="button"
              onClick={() => setStatusFilter((cur) => (cur === sf.id ? 'all' : sf.id))}
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                statusFilter === sf.id
                  ? 'bg-[#1f6feb]/25 text-[#79c0ff] border-[#58a6ff]/60'
                  : 'bg-[#0d1117] text-[#8b949e] border-[#30363d] hover:text-white'
              }`}
            >
              {sf.label}
            </button>
          ))}
          {['Easy', 'Medium', 'Hard'].map((df) => (
            <button
              key={df}
              type="button"
              onClick={() => setDifficultyFilter((cur) => (cur === df ? 'all' : df))}
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                difficultyFilter === df
                  ? df === 'Easy'
                    ? 'bg-[#00b8a3]/20 text-[#00b8a3] border-[#00b8a3]/50'
                    : df === 'Medium'
                    ? 'bg-[#ffc01e]/20 text-[#ffc01e] border-[#ffc01e]/50'
                    : 'bg-[#ff375f]/20 text-[#ff375f] border-[#ff375f]/50'
                  : 'bg-[#0d1117] text-[#8b949e] border-[#30363d] hover:text-white'
              }`}
            >
              {df}
            </button>
          ))}
          {(statusFilter !== 'all' || difficultyFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setDifficultyFilter('all');
              }}
              className="ml-auto px-1.5 py-0.5 text-[10px] text-[#58a6ff] hover:underline"
            >
              Reset
            </button>
          )}
        </div>

        {/* Pattern Sprint Quick-Launch */}
        <button
          onClick={openQuizModal}
          className="w-full py-2 px-3 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-lg text-xs font-semibold text-[#e6edf3] flex items-center justify-center gap-1.5 shadow-sm transition-all"
        >
          <Zap size={14} className="text-[#ffa116]" />
          <span>2-Min Pattern Sprint</span>
        </button>
      </div>

      {/* Curriculum Phases & Questions */}
      <nav className="flex-1 overflow-y-auto py-2 divide-y divide-[#30363d]/40">
        {/* Due For Review Queue (Spaced Repetition) */}
        {!search.trim() && sqlDue.length > 0 && (
          <div className="mx-3 mb-3 border border-amber-600/40 bg-amber-950/20 rounded-xl overflow-hidden shadow-sm">
            <button
              onClick={() => setShowDueQueue(prev => !prev)}
              className="w-full px-3 py-2 bg-amber-950/40 hover:bg-amber-900/40 text-left flex items-center justify-between text-xs font-bold text-amber-300 transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <Brain size={14} className="text-amber-400 animate-pulse" />
                <span>Due for Review ({sqlDue.length})</span>
              </div>
              <span className="text-[10px] text-amber-400 font-mono">
                {showDueQueue ? 'Hide ▲' : 'Show ▼'}
              </span>
            </button>

            {showDueQueue && (
              <div className="divide-y divide-amber-900/30 max-h-48 overflow-y-auto">
                {sqlDue.map((item) => (
                  <div
                    key={item.problem_id}
                    className="p-2.5 hover:bg-amber-900/20 flex items-center justify-between gap-2 transition-colors text-xs"
                  >
                    <button
                      type="button"
                      className="cursor-pointer truncate flex-1 text-left"
                      onClick={() => {
                        const question = sqlPhases.flatMap(p => p.questions || []).find(q => q.id === item.problem_id);
                        if (question) handleChooseSql(question);
                      }}
                    >
                      <p className="text-gray-200 font-medium truncate">{item.title}</p>
                      <p className="text-[10px] text-amber-400/80 font-mono">
                        {item.pattern} • Day {item.interval_days}
                      </p>
                    </button>
                    <button
                      onClick={() => openRecallModal(item)}
                      className="px-2 py-1 bg-amber-600/80 hover:bg-amber-500 text-white rounded text-[10px] font-bold shadow-xs transition-colors shrink-0"
                    >
                      Test
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {sqlPhases.map(ph => {
          const filtered = filterQuestions(ph.questions);
          if (isSqlFiltered && filtered.length === 0) return null;
          const isExpanded = isSqlFiltered ? true : expandedPhases[ph.phase];

          return (
            <div key={ph.phase} className="py-1">
              {/* Phase Header */}
              <button
                onClick={() => togglePhase(ph.phase)}
                className="w-full flex items-center justify-between px-4 py-2 hover:bg-[#161b22] transition-colors text-left"
              >
                <div className="flex items-center gap-2 min-w-0 pr-2">
                  {isExpanded ? <ChevronDown size={14} className="text-gray-400 shrink-0" /> : <ChevronRight size={14} className="text-gray-400 shrink-0" />}
                  <span className="text-[11px] font-bold text-[#58a6ff] uppercase tracking-wider truncate">
                    {ph.phase_name}
                  </span>
                </div>
                <span className="text-[10px] text-gray-500 font-mono shrink-0">
                  {isSqlFiltered ? `${filtered.length}/${ph.questions?.length || 0}` : `${ph.questions?.length || 0} Qs`}
                </span>
              </button>

              {/* Questions List */}
              {isExpanded && (
                <div className="space-y-0.5 mt-0.5">
                  {filtered.map(q => {
                    const isSelected = selectedSqlQuestion?.id === q.id;
                    return (
                      <button
                        key={q.id}
                        onClick={() => handleChooseSql(q)}
                        className={`w-full text-left px-5 py-2 transition-all flex items-start gap-2.5 hover:bg-[#21262d] ${
                          isSelected ? 'bg-[#161b22] border-l-2 border-[#58a6ff]' : ''
                        }`}
                      >
                        {q.status === 'mastered' ? (
                          <CheckCircle2 size={14} className="text-[#3fb950] mt-0.5 flex-shrink-0" title="Solved" />
                        ) : (
                          <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${STATUS_COLORS[q.status] || 'bg-gray-600'}`} />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs text-gray-200 font-medium truncate">
                              {q.title}
                            </span>
                            <span className={`text-[10px] font-mono shrink-0 ${DIFFICULTY_COLORS[q.difficulty] || 'text-gray-400'}`}>
                              {q.difficulty}
                            </span>
                          </div>
                          {q.functions_covered && q.functions_covered.length > 0 ? (
                            <span className="text-[10px] text-[#ffa116]/90 font-mono block truncate mt-0.5">
                              {q.functions_covered.slice(0, 4).join(', ')}{q.functions_covered.length > 4 ? ` +${q.functions_covered.length - 4}` : ''}
                            </span>
                          ) : (
                            <span className="text-[10px] text-gray-400 block truncate">
                              {q.pattern}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
