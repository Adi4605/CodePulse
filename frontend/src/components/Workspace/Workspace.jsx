import { useState, useRef } from 'react';
import useAppStore from '../../stores/appStore';
import ExplainTab from './ExplainTab';
import DryRunTab from './DryRunTab';
import SandboxTab from './SandboxTab';
import { BookOpen, Play, Code, ExternalLink, ChevronUp, ChevronDown, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { TOPIC_NAMES } from '../../utils/topics';
import { getPlatformMeta, getProblemRefLabel } from '../../utils/platforms';
import { STATUS_OPTIONS, STATUS_LABELS, STATUS_BADGE_COLORS as STATUS_COLORS } from '../../utils/constants';
import { getLanguageMeta } from '../../utils/languages';
import ScheduleRevisionDropdown from '../Retention/ScheduleRevisionDropdown';
import { fireConfettiBurst, fireStarBurst } from '../../utils/confetti';

const SMOOTH_TRANSITION_STYLE = {
  transitionDuration: '380ms',
  transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
};

const TABS = [
  { id: 'sandbox', label: 'Code & Solve', shortLabel: 'Code', icon: Code },
  { id: 'dryrun', label: 'Dry-Run Studio', shortLabel: 'Dry-Run', icon: Play },
  { id: 'explain', label: 'Hints & Editorial', shortLabel: 'Editorial', icon: BookOpen },
];

function WorkspaceInner({ selectedProblem }) {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const updateProblemStatus = useAppStore((s) => s.updateProblemStatus);
  const savedRecord = useAppStore((s) => s.userSavedSolutions?.[selectedProblem?.id]);

  const [isHeaderCompact, setIsHeaderCompact] = useState(true);
  const [showPatternTag, setShowPatternTag] = useState(false);
  const transitionLockUntilRef = useRef(0);

  const solvedLangs = Object.keys(savedRecord?.languages || {}).map((l) => getLanguageMeta(l).shortLabel);

  const toggleCompactState = (nextCompact) => {
    transitionLockUntilRef.current = performance.now() + 420;
    setIsHeaderCompact(nextCompact);
  };

  const handleTabSwitch = (nextTab) => {
    setIsHeaderCompact(false);
    transitionLockUntilRef.current = 0;
    setActiveTab(nextTab);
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

  const handleStatusChange = async (newStatus) => {
    const ok = await updateProblemStatus(selectedProblem.id, newStatus);
    if (!ok) return;
    if (newStatus === 'mastered') {
      fireConfettiBurst();
    } else if (newStatus === 'needs_review') {
      fireStarBurst();
    }
  };

  const pMeta = getPlatformMeta(selectedProblem.platform);
  const refLabel = getProblemRefLabel(selectedProblem);
  const targetUrl = selectedProblem.external_url || pMeta.homeUrl;

  return (
    <div className="flex flex-col h-full bg-[#0d1117] font-sans">
      {/* Smooth Cross-Collapsing Header */}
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
                    <span className="text-[11px] font-medium text-[#c9d1d9] bg-[#21262d] border border-[#30363d] px-2 py-0.5 rounded">
                      {selectedProblem.topic || TOPIC_NAMES[selectedProblem.day_id] || 'DSA Topic'}
                    </span>
                    <span className="text-[#484f58] text-xs">•</span>
                    {showPatternTag ? (
                      <button
                        type="button"
                        onClick={() => setShowPatternTag(false)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#ffa116] bg-[#ffa116]/10 border border-[#ffa116]/30 px-2 py-0.5 rounded font-medium"
                        title="Click to hide pattern hint"
                      >
                        <EyeOff size={10} />
                        <span>Pattern: {selectedProblem.pattern}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowPatternTag(true)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#8b949e] hover:text-[#ffa116] bg-[#21262d] border border-[#30363d] px-2 py-0.5 rounded font-medium transition-colors"
                        title="Reveal pattern hint"
                      >
                        <Eye size={10} />
                        <span>Reveal Pattern</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono uppercase ${pMeta.badgeClass}`}>
                      {pMeta.label}
                    </span>
                    {refLabel && (
                      <span className="text-[#8b949e] font-mono text-xs font-semibold">
                        {refLabel}
                      </span>
                    )}
                    <h1 className="text-lg font-bold text-white tracking-tight">{selectedProblem.title}</h1>

                    <span className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider ${
                      selectedProblem.difficulty === 'Easy' ? 'lc-tag-easy' :
                      selectedProblem.difficulty === 'Medium' ? 'lc-tag-medium' :
                      'lc-tag-hard'
                    }`}>{selectedProblem.difficulty}</span>

                    {selectedProblem.status === 'mastered' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[#238636]/20 text-[#3fb950] border border-[#238636]/40">
                        <CheckCircle2 size={11} />
                        Solved{solvedLangs.length > 0 ? ` (${solvedLangs.join(', ')})` : ''}
                      </span>
                    )}

                    {selectedProblem.tier && (
                      <span className="px-1.5 py-0.2 rounded text-[10px] font-mono uppercase bg-[#21262d] text-[#8b949e] border border-[#30363d]">
                        {selectedProblem.tier}
                      </span>
                    )}

                    <a
                      href={targetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#21262d] hover:bg-[#30363d] text-[#58a6ff] border border-[#30363d] transition-colors"
                      title={`Open problem directly on ${pMeta.label}`}
                    >
                      <span>Open on {pMeta.label}</span>
                      <ExternalLink size={11} />
                    </a>
                  </div>

                  <p className="text-[11px] text-[#8b949e] mt-1.5 flex items-center gap-2">
                    <span>Time: <span className="font-mono text-[#c9d1d9]">{selectedProblem.time_complexity}</span></span>
                    <span className="text-[#484f58]">•</span>
                    <span>Space: <span className="font-mono text-[#c9d1d9]">{selectedProblem.space_complexity}</span></span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 pt-1">
                  <ScheduleRevisionDropdown problem={selectedProblem} type="python" />

                  <select
                    aria-label="Problem mastery status"
                    value={selectedProblem.status}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#58a6ff] shadow-xs ${STATUS_COLORS[selectedProblem.status]}`}
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                    ))}
                  </select>

                  <button
                    type="button"
                    aria-label="Minimize question header"
                    onClick={() => toggleCompactState(true)}
                    className="p-1.5 text-[#8b949e] hover:text-white bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-md transition-colors"
                    title="Minimize header"
                  >
                    <ChevronUp size={13} />
                  </button>
                </div>
              </div>

              {/* Navigation Tabs */}
              <div role="tablist" aria-label="Problem views" className="flex gap-4 mt-3 overflow-x-auto no-scrollbar">
                {TABS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={activeTab === id}
                    type="button"
                    onClick={() => handleTabSwitch(id)}
                    className={`shrink-0 whitespace-nowrap flex items-center gap-1.5 pb-2.5 text-xs font-medium transition-colors border-b-2 -mb-[1px] ${
                      activeTab === id
                        ? 'border-[#ffa116] text-white font-semibold'
                        : 'border-transparent text-[#8b949e] hover:text-[#c9d1d9]'
                    }`}
                  >
                    <Icon size={14} className={activeTab === id ? 'text-[#ffa116]' : 'text-[#8b949e]'} />
                    <span>{label}</span>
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
              className={`px-3 sm:px-5 py-2 flex items-center justify-between flex-wrap gap-2 transition-transform ${
                isHeaderCompact ? 'translate-y-0' : 'translate-y-2'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono uppercase shrink-0 ${pMeta.badgeClass}`}>
                  {pMeta.short}
                </span>
                {refLabel && (
                  <span className="text-[#8b949e] font-mono text-[11px] font-semibold shrink-0">{refLabel}</span>
                )}
                <span className="text-sm font-bold text-white truncate">{selectedProblem.title}</span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 ${
                  selectedProblem.difficulty === 'Easy' ? 'lc-tag-easy' :
                  selectedProblem.difficulty === 'Medium' ? 'lc-tag-medium' :
                  'lc-tag-hard'
                }`}>{selectedProblem.difficulty}</span>
                {selectedProblem.status === 'mastered' && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#238636]/20 text-[#3fb950] border border-[#238636]/40 shrink-0">
                    <CheckCircle2 size={10} />
                    Solved
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <div role="tablist" aria-label="Problem views" className="flex items-center bg-[#0d1117] border border-[#30363d] rounded-md p-0.5">
                  {TABS.map(({ id, shortLabel, icon: Icon }) => (
                    <button
                      key={id}
                      role="tab"
                      aria-selected={activeTab === id}
                      type="button"
                      onClick={() => handleTabSwitch(id)}
                      className={`shrink-0 whitespace-nowrap flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                        activeTab === id
                          ? 'bg-[#21262d] text-[#ffa116]'
                          : 'text-[#8b949e] hover:text-[#c9d1d9]'
                      }`}
                    >
                      <Icon size={12} />
                      <span>{shortLabel}</span>
                    </button>
                  ))}
                </div>

                <ScheduleRevisionDropdown problem={selectedProblem} type="python" compact />

                <select
                  aria-label="Problem mastery status compact"
                  value={selectedProblem.status}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer focus:outline-none ${STATUS_COLORS[selectedProblem.status]}`}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                  ))}
                </select>

                <button
                  type="button"
                  aria-label="Expand question header"
                  onClick={() => toggleCompactState(false)}
                  className="p-1 text-[#8b949e] hover:text-white bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-md transition-colors"
                  title="Expand question header"
                >
                  <ChevronDown size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Keep SandboxTab mounted via CSS hidden so draft code, cursor & test cases never reset on tab switch */}
      <div className="flex-1 overflow-hidden bg-[#0d1117]">
        <div className={activeTab === 'sandbox' ? 'h-full' : 'hidden'}>
          <SandboxTab onScroll={handleContentScroll} />
        </div>
        {activeTab === 'dryrun' && <DryRunTab key={selectedProblem.id} onScroll={handleContentScroll} />}
        {activeTab === 'explain' && <ExplainTab key={selectedProblem.id} onScroll={handleContentScroll} />}
      </div>
    </div>
  );
}

export default function Workspace() {
  const selectedProblem = useAppStore((s) => s.selectedProblem);
  if (!selectedProblem) return null;
  return <WorkspaceInner key={selectedProblem.id} selectedProblem={selectedProblem} />;
}
