import { createPortal } from 'react-dom';
import { Settings2, Minus, Plus, WrapText, BellOff } from 'lucide-react';
import useAppStore from '../../stores/appStore';
import { useFloatingMenu } from '../../hooks/useFloatingMenu';

/**
 * Compact portaled popover for editor typography, line wrapping, and quiet study mode.
 */
export default function EditorSettingsPopover({ showWrap = false }) {
  const editorPrefs = useAppStore((s) => s.editorPrefs);
  const updateEditorPrefs = useAppStore((s) => s.updateEditorPrefs);
  const { isOpen, coords, triggerRef, menuRef, toggleMenu } = useFloatingMenu({
    width: 240,
    estimatedHeight: 165,
    align: 'right',
  });

  const fontSize = editorPrefs?.fontSize ?? 13;

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleMenu}
        title="Editor typography & comfort preferences"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
          isOpen
            ? 'bg-[#21262d] text-[#f0f6fc] border-[#58a6ff]/50'
            : 'bg-[#161b22] text-[#8b949e] hover:text-[#c9d1d9] border-[#30363d] hover:border-[#484f58]'
        }`}
      >
        <Settings2 size={12} />
        <span className="hidden sm:inline">{fontSize}px</span>
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            role="dialog"
            aria-label="Editor settings"
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
            className="fixed w-60 max-w-[calc(100vw-1rem)] rounded-xl border border-[#30363d] bg-[#161b22] shadow-2xl p-3 z-[70] space-y-3 animate-pop"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#c9d1d9]">Editor Font Size</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateEditorPrefs({ fontSize: Math.max(11, fontSize - 1) })}
                  disabled={fontSize <= 11}
                  aria-label="Decrease font size"
                  className="p-1 rounded bg-[#0d1117] border border-[#30363d] text-[#c9d1d9] hover:border-[#58a6ff] disabled:opacity-40"
                >
                  <Minus size={11} />
                </button>
                <span className="text-xs font-mono text-[#f0f6fc] w-8 text-center">{fontSize}px</span>
                <button
                  type="button"
                  onClick={() => updateEditorPrefs({ fontSize: Math.min(20, fontSize + 1) })}
                  disabled={fontSize >= 20}
                  aria-label="Increase font size"
                  className="p-1 rounded bg-[#0d1117] border border-[#30363d] text-[#c9d1d9] hover:border-[#58a6ff] disabled:opacity-40"
                >
                  <Plus size={11} />
                </button>
              </div>
            </div>

            {showWrap && (
              <label className="flex items-center justify-between gap-2 cursor-pointer pt-2 border-t border-[#21262d]">
                <span className="flex items-center gap-1.5 text-[11px] text-[#c9d1d9]">
                  <WrapText size={12} className="text-[#8b949e]" />
                  Soft Word Wrap
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(editorPrefs?.wordWrapPython)}
                  onChange={(e) => updateEditorPrefs({ wordWrapPython: e.target.checked })}
                  className="rounded border-[#30363d] bg-[#0d1117] text-[#238636] focus:ring-0"
                />
              </label>
            )}

            <label className="flex items-center justify-between gap-2 cursor-pointer pt-2 border-t border-[#21262d]">
              <span className="flex items-center gap-1.5 text-[11px] text-[#c9d1d9]">
                <BellOff size={12} className="text-[#8b949e]" />
                Quiet Study (No Confetti)
              </span>
              <input
                type="checkbox"
                checked={Boolean(editorPrefs?.quietStudy)}
                onChange={(e) => updateEditorPrefs({ quietStudy: e.target.checked })}
                className="rounded border-[#30363d] bg-[#0d1117] text-[#238636] focus:ring-0"
              />
            </label>
          </div>,
          document.body
        )}
    </div>
  );
}
