import { useEffect, useRef, useState } from 'react';
import { Settings2, Minus, Plus, WrapText, BellOff } from 'lucide-react';
import useAppStore from '../../stores/appStore';

/**
 * Compact popover for comfortable editor typography, line wrapping, and quiet study mode.
 */
export default function EditorSettingsPopover({ showWrap = false }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const editorPrefs = useAppStore((s) => s.editorPrefs);
  const updateEditorPrefs = useAppStore((s) => s.updateEditorPrefs);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const fontSize = editorPrefs?.fontSize ?? 13;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Editor typography & comfort preferences"
        aria-expanded={open}
        className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
          open
            ? 'bg-[#21262d] text-[#f0f6fc] border-[#58a6ff]/50'
            : 'bg-[#161b22] text-[#8b949e] hover:text-[#c9d1d9] border-[#30363d] hover:border-[#484f58]'
        }`}
      >
        <Settings2 size={12} />
        <span className="hidden sm:inline">{fontSize}px</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-60 rounded-xl border border-[#30363d] bg-[#161b22] shadow-2xl p-3 z-40 space-y-3 animate-fade-in">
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
        </div>
      )}
    </div>
  );
}
