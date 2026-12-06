import { useState } from 'react';
import { Bell, Play, X } from 'lucide-react';
import useAppStore from '../../stores/appStore';

export default function DailyReminderBanner() {
  const dueReviews = useAppStore((s) => s.dueReviews);
  const hasDismissedReminderToday = useAppStore((s) => s.hasDismissedReminderToday);
  const dismissDailyReminder = useAppStore((s) => s.dismissDailyReminder);
  const startRevisionWorkout = useAppStore((s) => s.startRevisionWorkout);
  const notify = useAppStore((s) => s.notify);

  const [notifGranted, setNotifGranted] = useState(
    typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted'
  );

  if (dueReviews.length === 0 || hasDismissedReminderToday) {
    return null;
  }

  const handleEnableDesktopAlerts = async () => {
    if (!('Notification' in window)) return;
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        setNotifGranted(true);
        new Notification('CodePulse Spaced Revision', {
          body: `You have ${dueReviews.length} questions due for revision today!`,
          icon: '/favicon.svg'
        });
      }
    } catch {
      notify('Browser notifications are blocked or unavailable.', 'warning');
    }
  };

  return (
    <aside aria-label="Daily Spaced Repetition Alert" className="bg-[#161b22] border-b border-[#30363d] px-5 py-2.5 flex items-center justify-between flex-wrap gap-3 shadow-xs z-10 font-sans">
      <div className="flex items-center gap-3">
        <div className="p-1.5 bg-[#ffa116]/15 text-[#ffa116] rounded-md border border-[#ffa116]/30">
          <Bell size={15} />
        </div>
        <div>
          <p className="text-xs font-bold text-[#e6edf3] flex items-center gap-2">
            <span>Daily Revision Workout</span>
            <span className="text-[10px] px-2 py-0.2 rounded-full bg-[#ffa116]/15 text-[#ffa116] font-mono border border-[#ffa116]/30 font-semibold">
              {dueReviews.length} Due Today
            </span>
          </p>
          <p className="text-[11px] text-[#8b949e]">
            Your spaced repetition interval is ready. Spend 10 minutes to retain past code patterns.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {!notifGranted && 'Notification' in window && (
          <button
            onClick={handleEnableDesktopAlerts}
            className="gh-btn-secondary flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium"
            title="Get notified by your browser when questions become due"
          >
            <Bell size={12} className="text-[#ffa116]" />
            Enable Alerts
          </button>
        )}

        <button
          onClick={() => startRevisionWorkout()}
          className="lc-btn-orange flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold shadow-xs interactive-btn"
        >
          <Play size={11} className="fill-[#0d1117]" />
          Start Workout ({dueReviews.length})
        </button>

        <button
          type="button"
          onClick={dismissDailyReminder}
          aria-label="Dismiss daily reminder"
          className="p-1 hover:bg-[#21262d] rounded-md text-[#8b949e] hover:text-[#e6edf3] transition-colors"
          title="Dismiss reminder for today"
        >
          <X size={15} />
        </button>
      </div>
    </aside>
  );
}
