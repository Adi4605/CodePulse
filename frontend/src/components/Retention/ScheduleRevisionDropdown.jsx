import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, Zap, Loader2 } from 'lucide-react';
import useAppStore from '../../stores/appStore';
import { useFloatingMenu } from '../../hooks/useFloatingMenu';

const INTERVAL_OPTIONS = [
  { days: 1, label: 'Tomorrow', title: 'Tomorrow (Day 1)', suffix: '+1d' },
  { days: 3, label: '3 Days', title: 'In 3 Days', suffix: '+3d' },
  { days: 7, label: '1 Week', title: 'In 1 Week (Day 7)', suffix: '+7d' },
  { days: 14, label: '2 Weeks', title: 'In 2 Weeks (Day 14)', suffix: '+14d' },
];

export default function ScheduleRevisionDropdown({ problem, type = 'python', buttonClassName = '', compact = false }) {
  const scheduleCustomRevision = useAppStore((s) => s.scheduleCustomRevision);
  const startRevisionWorkout = useAppStore((s) => s.startRevisionWorkout);
  const [scheduledMsg, setScheduledMsg] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const confirmTimerRef = useRef(null);

  const { isOpen, coords, triggerRef, menuRef, closeMenu, toggleMenu } = useFloatingMenu({
    width: 224,
    estimatedHeight: 265,
    align: 'right',
  });

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  if (!problem) return null;

  const problemId = problem.problem_id || problem.id;

  const handleSelect = async (days, label) => {
    if (isSaving) return;
    if (days === 0) {
      closeMenu();
      startRevisionWorkout([{ ...problem, problem_id: problemId, type }]);
      return;
    }

    setIsSaving(true);
    try {
      const ok = await scheduleCustomRevision(problemId, days, type, {
        title: problem.title,
        pattern: problem.pattern,
        difficulty: problem.difficulty,
        lc_number: problem.lc_number,
        topic: problem.topic,
      });
      closeMenu();
      if (ok) {
        if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
        setScheduledMsg(label);
        confirmTimerRef.current = setTimeout(() => setScheduledMsg(null), 3000);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const defaultBtn = compact
    ? 'flex items-center gap-1 px-2 py-1 bg-[#21262d] hover:bg-[#30363d] text-[#e6edf3] rounded-md text-[11px] font-semibold border border-[#30363d] transition-colors shadow-xs'
    : 'flex items-center gap-1.5 px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-[#e6edf3] rounded-lg text-xs font-semibold border border-[#30363d] transition-colors shadow-xs';

  return (
    <div className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleMenu}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className={buttonClassName || defaultBtn}
        title="Schedule spaced revision reminder for this question"
      >
        <Calendar size={compact ? 11 : 13} className="text-[#ffa116]" />
        <span>
          {scheduledMsg
            ? `✓ ${compact ? scheduledMsg : `Scheduled (${scheduledMsg})`}`
            : compact
              ? 'Schedule'
              : 'Schedule Revision'}
        </span>
        <ChevronDown size={11} className={`text-[#8b949e] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Schedule spaced revision options"
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
            className="fixed w-56 bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl p-1.5 z-[70] animate-pop"
          >
            <div className="px-2.5 py-1.5 border-b border-[#21262d] text-[10px] uppercase font-bold text-[#8b949e] tracking-wider flex items-center justify-between">
              <span>Set Spaced Review Interval</span>
              {isSaving && <Loader2 size={11} className="animate-spin text-[#ffa116]" />}
            </div>

            <div className="py-1 space-y-0.5">
              <button
                type="button"
                role="menuitem"
                disabled={isSaving}
                onClick={() => handleSelect(0, 'Now')}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-[#ffa116]/15 text-[#ffa116] font-medium flex items-center justify-between transition-colors disabled:opacity-50"
              >
                <span className="flex items-center gap-1.5">
                  <Zap size={13} className="text-[#ffa116]" />
                  <span>Drill Right Now</span>
                </span>
                <span className="text-[10px] text-[#ffa116]/90 font-mono">Today</span>
              </button>

              {INTERVAL_OPTIONS.map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  role="menuitem"
                  disabled={isSaving}
                  onClick={() => handleSelect(opt.days, opt.label)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-[#21262d] text-[#e6edf3] flex items-center justify-between transition-colors disabled:opacity-50"
                >
                  <span>{opt.title}</span>
                  <span className="text-[10px] text-[#8b949e] font-mono">{opt.suffix}</span>
                </button>
              ))}
            </div>

            <div className="px-2.5 py-1.5 border-t border-[#21262d] text-[10px] text-[#8b949e] leading-tight">
              Will automatically appear in your Daily Revision Reminder queue.
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
