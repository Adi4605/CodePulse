import { Keyboard, X } from 'lucide-react';
import Modal from '../Common/Modal';
import useAppStore from '../../stores/appStore';

const SHORTCUT_GROUPS = [
  {
    title: 'Global Navigation',
    items: [
      { keys: ['Ctrl', 'K'], label: 'Open Quick Revise spotlight search' },
      { keys: ['Alt', 'Z'], label: 'Toggle Focus / Zen mode (hide sidebars & chrome)' },
      { keys: ['?'], label: 'Open / close this Keyboard Shortcuts guide' },
      { keys: ['Esc'], label: 'Close active modal or exit Focus mode' },
    ],
  },
  {
    title: 'DSA Arena & SQL Studio',
    items: [
      { keys: ['Ctrl', 'Enter'], label: 'Run all test cases in your selected language (or SQL query)' },
      { keys: ['Ctrl', 'Shift', 'Enter'], label: 'Step-trace Python code in Dry-Run Studio' },
      { keys: ['Click Chip'], label: 'Click any SQL table or column chip to insert at cursor' },
    ],
  },
  {
    title: 'Dry-Run Execution Stepper',
    items: [
      { keys: ['←', '→'], label: 'Step backward / forward one execution frame' },
      { keys: ['Space'], label: 'Play / Pause automatic step playback' },
      { keys: ['Click Line'], label: 'Click any line in Executed Code to jump to its execution step' },
    ],
  },
];

export default function ShortcutsModal() {
  const isShortcutsOpen = useAppStore((s) => s.isShortcutsOpen);
  const closeShortcuts = useAppStore((s) => s.closeShortcuts);

  return (
    <Modal isOpen={isShortcutsOpen} onClose={closeShortcuts} labelledBy="shortcuts-modal-title">
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden animate-slide-up">
        <div className="px-5 py-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-[#238636]/20 border border-[#238636]/40 text-[#3fb950]">
              <Keyboard size={16} />
            </div>
            <div>
              <h2 id="shortcuts-modal-title" className="text-sm font-bold text-[#f0f6fc]">
                Keyboard Shortcuts & Tips
              </h2>
              <p className="text-[11px] text-[#8b949e]">Navigate, trace, and practice faster without leaving your keyboard</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeShortcuts}
            aria-label="Close keyboard shortcuts"
            className="p-1.5 rounded-lg text-[#8b949e] hover:text-[#f0f6fc] hover:bg-[#21262d] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[70vh] overflow-y-auto">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#8b949e]">
                {group.title}
              </h3>
              <div className="rounded-xl border border-[#30363d] bg-[#0d1117]/70 divide-y divide-[#21262d]">
                {group.items.map((item) => (
                  <div key={item.label} className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                    <span className="text-xs text-[#c9d1d9]">{item.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <span key={`${k}-${idx}`} className="inline-flex items-center gap-1">
                          {idx > 0 && <span className="text-[10px] text-[#6e7681]">+</span>}
                          <kbd className="px-2 py-0.5 rounded bg-[#21262d] border border-[#30363d] text-[10px] font-mono text-[#f0f6fc] shadow-xs">
                            {k}
                          </kbd>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 border-t border-[#30363d] bg-[#0d1117] flex items-center justify-between text-[11px] text-[#8b949e]">
          <span>Note: Single-key shortcuts pause automatically while typing in editors.</span>
          <button
            type="button"
            onClick={closeShortcuts}
            className="px-3 py-1 rounded-md bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] font-medium transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}
