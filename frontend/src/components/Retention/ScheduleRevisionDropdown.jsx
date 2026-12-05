import { useState, useRef, useEffect } from 'react';
import { Calendar, ChevronDown, Zap } from 'lucide-react';
import useAppStore from '../../stores/appStore';

export default function ScheduleRevisionDropdown({ problem, type = 'python', buttonClassName = '' }) {
  const scheduleCustomRevision = useAppStore((s) => s.scheduleCustomRevision);
  const startRevisionWorkout = useAppStore((s) => s.startRevisionWorkout);
  const [isOpen, setIsOpen] = useState(false);
  const [scheduledMsg, setScheduledMsg] = useState(null);
  const menuRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!problem) return null;

  const problemId = problem.problem_id || problem.id;

  const handleSelect = async (days, label) => {
    if (days === 0) {
      setIsOpen(false);
      startRevisionWorkout([{ ...problem, problem_id: problemId, type }]);
      return;
    }

    const ok = await scheduleCustomRevision(problemId, days, type, {
      title: problem.title,
      pattern: problem.pattern,
      difficulty: problem.difficulty,
      lc_number: problem.lc_number,
      topic: problem.topic
    });
    setIsOpen(false);
    if (ok) {
      setScheduledMsg(label);
      setTimeout(() => setScheduledMsg(null), 3000);
    }
  };

  const defaultBtn = "flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-lg text-xs font-semibold border border-gray-700 transition-colors shadow-xs";

  return (
    <div className="relative inline-block" ref={menuRef}>
      <button
        onClick={() => setIsOpen(prev => !prev)}
        className={buttonClassName || defaultBtn}
        title="Schedule spaced revision reminder for this question"
      >
        <Calendar size={13} className="text-amber-400" />
        <span>{scheduledMsg ? `✓ Scheduled (${scheduledMsg})` : 'Schedule Revision'}</span>
        <ChevronDown size={11} className="text-gray-400" />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-1.5 w-56 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
          <div className="px-2.5 py-1.5 border-b border-gray-800 text-[10px] uppercase font-bold text-gray-400 tracking-wider">
            Set Spaced Review Interval
          </div>

          <div className="py-1 space-y-0.5">
            <button
              onClick={() => handleSelect(0, 'Now')}
              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-amber-950/60 text-amber-300 font-medium flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <Zap size={13} className="text-yellow-400" />
                ⚡ Drill Right Now
              </span>
              <span className="text-[10px] text-amber-500 font-mono">Today</span>
            </button>

            <button
              onClick={() => handleSelect(1, 'Tomorrow')}
              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-gray-800 text-gray-200 flex items-center justify-between transition-colors"
            >
              <span>Tomorrow (Day 1)</span>
              <span className="text-[10px] text-gray-500 font-mono">+1d</span>
            </button>

            <button
              onClick={() => handleSelect(3, '3 Days')}
              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-gray-800 text-gray-200 flex items-center justify-between transition-colors"
            >
              <span>In 3 Days</span>
              <span className="text-[10px] text-gray-500 font-mono">+3d</span>
            </button>

            <button
              onClick={() => handleSelect(7, '1 Week')}
              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-gray-800 text-gray-200 flex items-center justify-between transition-colors"
            >
              <span>In 1 Week (Day 7)</span>
              <span className="text-[10px] text-gray-500 font-mono">+7d</span>
            </button>

            <button
              onClick={() => handleSelect(14, '2 Weeks')}
              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-gray-800 text-gray-200 flex items-center justify-between transition-colors"
            >
              <span>In 2 Weeks (Day 14)</span>
              <span className="text-[10px] text-gray-500 font-mono">+14d</span>
            </button>
          </div>

          <div className="px-2.5 py-1.5 border-t border-gray-800 text-[10px] text-gray-500 leading-tight">
            Will automatically appear in your Daily Revision Reminder queue.
          </div>
        </div>
      )}
    </div>
  );
}
