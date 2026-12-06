import { useState, useMemo, useCallback } from 'react';
import {
  ChevronRight, ChevronDown, Plus, Search, Zap, Brain,
  RotateCw, X, PanelLeftClose, CheckCircle2
} from 'lucide-react';
import useAppStore from '../../stores/appStore';
import { DIFFICULTY_TEXT_COLORS as DIFFICULTY_COLORS, STATUS_DOT_COLORS as STATUS_COLORS } from '../../utils/constants';

import { TOPIC_NAMES } from '../../utils/topics';
import { getPlatformMeta, getProblemRefLabel } from '../../utils/platforms';

const PHASE_NAMES = {
  1: 'Foundations',
  2: 'Core Data Structures',
  3: 'Advanced Patterns'
};

export default function Sidebar({ onMinimize, onItemSelect }) {
  const days = useAppStore((s) => s.days);
  const fetchDays = useAppStore((s) => s.fetchDays);
  const selectedProblem = useAppStore((s) => s.selectedProblem);
  const selectProblem = useAppStore((s) => s.selectProblem);
  const toggleAddModal = useAppStore((s) => s.toggleAddModal);
  const dueReviews = useAppStore((s) => s.dueReviews);
  const openRecallModal = useAppStore((s) => s.openRecallModal);
  const openQuizModal = useAppStore((s) => s.openQuizModal);

  const [expandedDays, setExpandedDays] = useState({});
  const [expandedPhases, setExpandedPhases] = useState({ 1: true, 2: true, 3: true });
  const [showDueQueue, setShowDueQueue] = useState(true);
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState('all'); // 'all' | 'leetcode' | 'hackerrank' | 'codeforces'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'todo' | 'review' | 'mastered'
  const [difficultyFilter, setDifficultyFilter] = useState('all'); // 'all' | 'Easy' | 'Medium' | 'Hard'

  const handleChooseProblem = (prob) => {
    selectProblem(prob);
    if (onItemSelect) onItemSelect();
  };

  // Python due reviews
  const pythonDue = dueReviews.filter(r => r.type !== 'sql');

  // Group days by phase
  const phases = {};
  days.forEach(day => {
    if (!phases[day.phase]) phases[day.phase] = [];
    phases[day.phase].push(day);
  });

  const toggleDay = (dayId) => setExpandedDays(prev => ({ ...prev, [dayId]: !prev[dayId] }));
  const togglePhase = (phase) => setExpandedPhases(prev => ({ ...prev, [phase]: !prev[phase] }));

  const filterProblems = useCallback((problems) => {
    const query = search.toLowerCase().trim();
    return (problems || []).filter(p => {
      const pPlat = (p.platform || 'leetcode').toLowerCase();
      if (platformFilter !== 'all' && pPlat !== platformFilter) return false;
      if (statusFilter === 'todo' && p.status === 'mastered') return false;
      if (statusFilter === 'review' && p.status !== 'needs_review') return false;
      if (statusFilter === 'mastered' && p.status !== 'mastered') return false;
      if (difficultyFilter !== 'all' && (p.difficulty || '').toLowerCase() !== difficultyFilter.toLowerCase()) return false;
      if (!query) return true;
      return (
        (p.title || '').toLowerCase().includes(query) ||
        String(p.lc_number || '').includes(query) ||
        (p.platform_ref || '').toLowerCase().includes(query) ||
        pPlat.includes(query) ||
        (p.pattern || '').toLowerCase().includes(query)
      );
    });
  }, [search, platformFilter, statusFilter, difficultyFilter]);

  const hasActiveFilters = Boolean(search.trim()) || platformFilter !== 'all' || statusFilter !== 'all' || difficultyFilter !== 'all';

  // Pre-calculate all search matches across all topics for instant access
  const allMatchingProblems = useMemo(() => {
    if (!hasActiveFilters) return [];
    const matches = [];
    days.forEach(day => {
      filterProblems(day.problems).forEach(p => {
        matches.push({
          ...p,
          dayTopic: day.topic || TOPIC_NAMES[day.id] || `Topic ${day.day_number}`
        });
      });
    });
    return matches;
  }, [days, hasActiveFilters, filterProblems]);

  // Progress calculation
  const totalProblems = days.reduce((sum, d) => sum + (d.problems?.length || 0), 0);
  const mastered = days.reduce((sum, d) => sum + (d.problems?.filter(p => p.status === 'mastered').length || 0), 0);

  return (
    <aside className="w-full bg-[#0d1117] border-r border-[#30363d] flex flex-col h-full font-sans">
      {/* Header */}
      <div className="p-3.5 border-b border-[#30363d] bg-[#161b22]/40">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#3fb950] shadow-xs shrink-0"></span>
            <span className="font-bold text-[#e6edf3] text-sm tracking-tight truncate">Curriculum</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => fetchDays()}
              title="Refresh and sync questions"
              className="p-1 text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#21262d] rounded-md transition-colors"
            >
              <RotateCw size={13} />
            </button>
            <button
              onClick={toggleAddModal}
              className="gh-btn-primary flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold shadow-xs"
            >
              <Plus size={12} />
              Add
            </button>
            {onMinimize && (
              <button
                onClick={onMinimize}
                title="Minimize sidebar"
                className="p-1 text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#21262d] rounded-md transition-colors"
              >
                <PanelLeftClose size={14} />
              </button>
            )}
          </div>
        </div>
        {/* Progress bar */}
        <div className="mb-2.5">
          <div className="flex justify-between text-xs text-[#8b949e] mb-1 font-medium">
            <span>Overall Progress</span>
            <span className="text-[#3fb950] font-semibold">{mastered}/{totalProblems} Mastered</span>
          </div>
          <div className="w-full bg-[#21262d] rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-[#2ea043] h-1.5 rounded-full transition-all duration-500 shadow-xs"
              style={{ width: `${totalProblems ? (mastered / totalProblems) * 100 : 0}%` }}
            />
          </div>
        </div>
        {/* Search */}
        <div className="relative mb-2">
          <Search size={14} className="absolute left-2.5 top-2.5 text-[#8b949e]" />
          <input
            type="text"
            placeholder="Search LC/HR/CF (42, 4A, two sum)..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-[#0d1117] border border-[#30363d] rounded-md pl-8 pr-7 py-1.5 text-xs text-[#e6edf3] placeholder-[#8b949e] focus:outline-none focus:border-[#58a6ff] transition-colors shadow-inner"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search query"
              className="absolute right-2.5 top-2 text-[#8b949e] hover:text-[#e6edf3]"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Platform Filter Pills */}
        <div className="grid grid-cols-4 gap-1 mb-1.5">
          {[
            { id: 'all', label: 'All' },
            { id: 'leetcode', label: 'LC' },
            { id: 'hackerrank', label: 'HR' },
            { id: 'codeforces', label: 'CF' },
          ].map(pf => (
            <button
              key={pf.id}
              onClick={() => setPlatformFilter(pf.id)}
              className={`py-1 rounded text-[10px] font-bold font-mono transition-colors border ${
                platformFilter === pf.id
                  ? pf.id === 'leetcode' ? 'bg-[#ffa116]/20 text-[#ffa116] border-[#ffa116]/50'
                  : pf.id === 'hackerrank' ? 'bg-[#00ea64]/20 text-[#00ea64] border-[#00ea64]/50'
                  : pf.id === 'codeforces' ? 'bg-[#58a6ff]/20 text-[#58a6ff] border-[#58a6ff]/50'
                  : 'bg-[#21262d] text-white border-[#58a6ff]'
                  : 'bg-[#0d1117] text-[#8b949e] border-[#30363d] hover:text-white'
              }`}
            >
              {pf.label}
            </button>
          ))}
        </div>

        {/* Status & Difficulty Quick Filter Pills */}
        <div className="flex flex-wrap items-center gap-1 mb-2">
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
                  ? 'bg-[#238636]/20 text-[#3fb950] border-[#3fb950]/50'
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
          {(statusFilter !== 'all' || difficultyFilter !== 'all' || platformFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setPlatformFilter('all');
                setStatusFilter('all');
                setDifficultyFilter('all');
              }}
              className="ml-auto px-1.5 py-0.5 text-[10px] text-[#58a6ff] hover:underline"
            >
              Reset
            </button>
          )}
        </div>

        {/* Instant Search Results Dropdown */}
        {search.trim() && (
          <div className="mb-2 p-2 bg-[#161b22] border border-[#30363d] rounded-lg space-y-1 shadow-xl animate-pop">
            <div className="flex items-center justify-between px-1 text-[10px] font-bold text-[#58a6ff] uppercase tracking-wider">
              <span>{allMatchingProblems.length} Result{allMatchingProblems.length !== 1 ? 's' : ''} Found</span>
              <button onClick={() => setSearch('')} className="text-[#8b949e] hover:text-[#e6edf3] text-[10px]">
                Clear
              </button>
            </div>
            {allMatchingProblems.length === 0 ? (
              <p className="text-xs text-[#8b949e] px-2 py-1 italic">No problems matching "{search}"</p>
            ) : (
              <div className="max-h-52 overflow-y-auto space-y-1">
                {allMatchingProblems.map(problem => {
                  const pMeta = getPlatformMeta(problem.platform);
                  const refLabel = getProblemRefLabel(problem);
                  return (
                    <button
                      key={problem.id}
                      onClick={() => handleChooseProblem(problem)}
                      className={`w-full text-left p-2 rounded-md text-xs transition-colors flex items-center justify-between ${
                        selectedProblem?.id === problem.id
                          ? 'bg-[#21262d] text-white border-l-2 border-[#ffa116] font-semibold'
                          : 'bg-[#0d1117] hover:bg-[#21262d] text-[#c9d1d9]'
                      }`}
                    >
                      <div className="truncate mr-2">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-1 py-0.2 rounded text-[9px] font-bold font-mono uppercase ${pMeta.badgeClass}`}>
                            {pMeta.short}
                          </span>
                          <p className="font-semibold truncate">
                            {refLabel ? `${refLabel} ` : ''}{problem.title}
                          </p>
                        </div>
                        <p className="text-[10px] text-[#8b949e] truncate mt-0.5">
                          {problem.dayTopic}
                        </p>
                      </div>
                      <span className={`text-[10px] font-bold shrink-0 ${
                        DIFFICULTY_COLORS[problem.difficulty] || 'text-[#8b949e]'
                      }`}>
                        {problem.difficulty}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Pattern Sprint Quick-Launch */}
        <button
          onClick={openQuizModal}
          className="gh-btn-secondary w-full py-1.5 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-all"
        >
          <Zap size={13} className="text-[#ffa116]" />
          <span>2-Min Pattern Sprint</span>
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-2">
        {/* Due For Review Queue (Spaced Repetition) */}
        {!search.trim() && pythonDue.length > 0 && (
          <div className="mx-3 mb-3 border border-amber-600/40 bg-amber-950/20 rounded-xl overflow-hidden shadow-sm">
            <button
              onClick={() => setShowDueQueue(prev => !prev)}
              className="w-full px-3 py-2 bg-amber-950/40 hover:bg-amber-900/40 text-left flex items-center justify-between text-xs font-bold text-amber-300 transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <Brain size={14} className="text-amber-400 animate-pulse" />
                <span>Due for Review ({pythonDue.length})</span>
              </div>
              <span className="text-[10px] text-amber-400 font-mono">
                {showDueQueue ? 'Hide ▲' : 'Show ▼'}
              </span>
            </button>

            {showDueQueue && (
              <div className="divide-y divide-amber-900/30 max-h-48 overflow-y-auto">
                {pythonDue.map((item) => (
                  <div
                    key={item.problem_id}
                    className="p-2.5 hover:bg-amber-900/20 flex items-center justify-between gap-2 transition-colors text-xs"
                  >
                    <button
                      type="button"
                      className="cursor-pointer truncate flex-1 text-left"
                      onClick={() => {
                        const prob = days.flatMap(d => d.problems || []).find(p => p.id === item.problem_id);
                        if (prob) handleChooseProblem(prob);
                      }}
                    >
                      <p className="text-slate-200 font-medium truncate">{item.title}</p>
                      <p className="text-[10px] text-amber-400/80 font-mono">
                        {item.topic || TOPIC_NAMES[item.day_id] || item.pattern} • Interval: {item.interval_days}d
                      </p>
                    </button>
                    <button
                      onClick={() => openRecallModal(item)}
                      className="px-2 py-1 bg-amber-600/80 hover:bg-amber-500 text-white rounded text-[10px] font-bold shadow-xs transition-colors shrink-0 interactive-btn"
                    >
                      Test
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {Object.entries(phases).sort(([a], [b]) => Number(a) - Number(b)).map(([phase, phaseDays]) => {
          const isFiltered = hasActiveFilters;
          const phaseMatches = phaseDays.some(d => filterProblems(d.problems).length > 0);
          if (isFiltered && !phaseMatches) return null;

          return (
            <div key={phase} className="mb-2">
              {/* Phase Header */}
              <button
                onClick={() => togglePhase(Number(phase))}
                className="w-full flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-400 uppercase tracking-wider hover:text-slate-200 transition-colors"
              >
                {expandedPhases[Number(phase)] || isFiltered ? <ChevronDown size={12} className="text-emerald-400" /> : <ChevronRight size={12} />}
                Phase {phase}: {PHASE_NAMES[phase]}
              </button>

              {(expandedPhases[Number(phase)] || isFiltered) && [...phaseDays].sort((a, b) => a.day_number - b.day_number).map(day => {
                const topicName = day.topic || TOPIC_NAMES[day.id] || `Topic ${day.day_number}`;
                const matchedProblems = filterProblems(day.problems);
                const isExpanded = isFiltered ? (matchedProblems.length > 0) : !!expandedDays[day.id];

                // If searching/filtering and this day has 0 matches, hide it
                if (isFiltered && matchedProblems.length === 0) return null;

                return (
                  <div key={day.id} className="mb-1">
                    {/* Topic Header */}
                    <button
                      onClick={() => toggleDay(day.id)}
                      className={`w-full flex items-center justify-between px-3 py-1.5 text-xs hover:bg-[#161b22] transition-colors rounded-md ${
                        isExpanded ? 'bg-[#161b22] font-semibold text-white' : 'text-[#c9d1d9]'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        {isExpanded ? <ChevronDown size={13} className="text-[#ffa116] shrink-0" /> : <ChevronRight size={13} className="text-[#8b949e] shrink-0" />}
                        <span className="truncate">{topicName}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 ml-1">
                        <span className="text-[10px] text-[#8b949e] font-mono">
                          {isFiltered ? `${matchedProblems.length}/${day.problems?.length}` : day.problems?.length}
                        </span>
                        <div className="flex gap-0.5">
                          {(isFiltered ? matchedProblems : (day.problems || [])).map(p => (
                            <div key={p.id} className={`w-1.5 h-1.5 rounded-full ${STATUS_COLORS[p.status] || 'bg-[#484f58]'}`} />
                          ))}
                        </div>
                      </div>
                    </button>

                    {/* Topic Info & Problems */}
                    {isExpanded && (
                      <div className="mt-1 space-y-0.5">
                        {!search.trim() && (
                          <div className="mx-3 mb-1.5 px-2.5 py-1.5 bg-[#161b22] border border-[#30363d] rounded-md">
                            <p className="text-[10px] text-[#ffa116] font-semibold uppercase tracking-wider">Concept Focus</p>
                            <p className="text-xs text-[#8b949e] mt-0.5 leading-snug">{day.pattern_focus}</p>
                          </div>
                        )}

                        {/* Problems */}
                        {matchedProblems.map(problem => {
                          const pMeta = getPlatformMeta(problem.platform);
                          const refLabel = getProblemRefLabel(problem);
                          return (
                            <button
                              key={problem.id}
                              onClick={() => handleChooseProblem(problem)}
                              className={`w-full text-left px-4 py-2 transition-colors ${
                                selectedProblem?.id === problem.id
                                  ? 'bg-[#161b22] border-l-2 border-[#ffa116] text-white font-medium shadow-xs'
                                  : 'hover:bg-[#161b22]/70 text-[#c9d1d9]'
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                {problem.status === 'mastered' ? (
                                  <CheckCircle2 size={13} className="text-[#3fb950] flex-shrink-0" title="Solved" />
                                ) : (
                                  <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${STATUS_COLORS[problem.status] || 'bg-[#484f58]'}`} />
                                )}
                                <span className={`text-[9px] px-1 py-0.2 rounded font-bold font-mono uppercase ${pMeta.badgeClass}`}>
                                  {pMeta.short}
                                </span>
                                {refLabel && (
                                  <span className="text-[11px] text-[#8b949e] font-mono truncate max-w-[90px]">{refLabel}</span>
                                )}
                                <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${
                                  problem.tier === 'core' ? 'bg-[#1f6feb]/15 text-[#58a6ff] border border-[#1f6feb]/30' :
                                  problem.tier === 'custom' ? 'bg-[#8957e5]/15 text-[#bc8cff] border border-[#8957e5]/30' :
                                  'bg-[#d29922]/15 text-[#e3b341] border border-[#d29922]/30'
                                }`}>
                                  {problem.tier}
                                </span>
                              </div>
                              <div className="mt-1 ml-3.5 flex items-center justify-between">
                                <p className="text-xs truncate mr-2">{problem.title}</p>
                                <span className={`text-[11px] font-semibold shrink-0 ${DIFFICULTY_COLORS[problem.difficulty] || 'text-[#8b949e]'}`}>{problem.difficulty}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
