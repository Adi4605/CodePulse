import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';
import useAppStore from '../../stores/appStore';

const STYLES = {
  success: {
    wrap: 'bg-[#161b22] border-[#238636]/70 text-[#e6edf3]',
    icon: <CheckCircle2 size={15} className="text-[#3fb950] shrink-0" />,
  },
  warning: {
    wrap: 'bg-[#161b22] border-[#ffa116]/60 text-[#e6edf3]',
    icon: <AlertTriangle size={15} className="text-[#ffa116] shrink-0" />,
  },
  error: {
    wrap: 'bg-[#161b22] border-[#f85149]/70 text-[#e6edf3]',
    icon: <XCircle size={15} className="text-[#f85149] shrink-0" />,
  },
  info: {
    wrap: 'bg-[#161b22] border-[#58a6ff]/60 text-[#e6edf3]',
    icon: <Info size={15} className="text-[#58a6ff] shrink-0" />,
  },
};

export default function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-3 left-3 sm:left-auto sm:right-4 z-[80] flex flex-col gap-2 sm:w-full max-w-sm pointer-events-none"
    >
      {toasts.map((t) => {
        const cfg = STYLES[t.type] || STYLES.info;
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border shadow-2xl text-xs leading-relaxed ${cfg.wrap}`}
          >
            <span className="mt-0.5">{cfg.icon}</span>
            <span className="flex-1 break-words">
              {typeof t.message === 'string' ? t.message : JSON.stringify(t.message)}
            </span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-[#8b949e] hover:text-white transition-colors shrink-0"
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
