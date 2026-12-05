import { useState } from 'react';
import { Anchor, ShieldAlert, Sparkles, Copy, Check, Eye } from 'lucide-react';
import useAppStore from '../../stores/appStore';

export default function PatternAnchorCard({ anchor, onTestRecall }) {
  const [copied, setCopied] = useState(false);
  const notify = useAppStore((s) => s.notify);

  if (!anchor) return null;

  const handleCopy = async () => {
    if (!anchor.micro_template) return;
    try {
      await navigator.clipboard.writeText(anchor.micro_template);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Clipboard access failed in this browser context.', 'warning');
    }
  };

  return (
    <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-4 shadow-xs relative overflow-hidden font-sans">
      {/* Header */}
      <div className="flex items-center justify-between mb-3.5">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-[#ffa116]/15 border border-[#ffa116]/30 rounded-md text-[#ffa116]">
            <Anchor size={16} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              Pattern Anchor
              <span className="text-[10px] px-2 py-0.2 rounded-full bg-[#21262d] text-[#8b949e] border border-[#30363d] font-mono">
                Cognitive Invariant
              </span>
            </h3>
            <p className="text-[11px] text-[#8b949e]">{anchor.pattern}</p>
          </div>
        </div>

        {onTestRecall && (
          <button
            onClick={onTestRecall}
            className="gh-btn-secondary flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold shadow-xs"
            title="Test if you can recall this invariant without looking"
          >
            <Eye size={13} className="text-[#ffa116]" />
            Blind Recall Test
          </button>
        )}
      </div>

      {/* Triad: Trigger, Invariant, Trap */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3.5">
        {/* Trigger */}
        <div className="bg-[#0d1117] border border-[#30363d] rounded-md p-3">
          <div className="flex items-center gap-1.5 mb-1 text-[#58a6ff] font-semibold text-[11px] uppercase tracking-wider">
            <Sparkles size={13} />
            <span>1. Trigger Cue</span>
          </div>
          <p className="text-xs text-[#c9d1d9] leading-relaxed">{anchor.trigger}</p>
        </div>

        {/* Invariant */}
        <div className="bg-[#0d1117] border border-[#30363d] rounded-md p-3">
          <div className="flex items-center gap-1.5 mb-1 text-[#3fb950] font-semibold text-[11px] uppercase tracking-wider">
            <Anchor size={13} />
            <span>2. Invariant Rule</span>
          </div>
          <p className="text-xs text-[#c9d1d9] leading-relaxed font-mono text-[11px]">{anchor.invariant}</p>
        </div>

        {/* Trap */}
        <div className="bg-[#0d1117] border border-[#30363d] rounded-md p-3">
          <div className="flex items-center gap-1.5 mb-1 text-[#f85149] font-semibold text-[11px] uppercase tracking-wider">
            <ShieldAlert size={13} />
            <span>3. The Trap</span>
          </div>
          <p className="text-xs text-[#c9d1d9] leading-relaxed">{anchor.trap}</p>
        </div>
      </div>

      {/* Micro-Template */}
      {anchor.micro_template && (
        <div className="bg-[#0d1117] border border-[#30363d] rounded-md p-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-mono text-[#8b949e] uppercase tracking-wider font-semibold">
              Muscle-Memory Micro Template
            </span>
            <button
              onClick={handleCopy}
              className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] border border-[#30363d] transition-colors"
            >
              {copied ? <Check size={11} className="text-[#3fb950]" /> : <Copy size={11} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="font-mono text-xs text-[#58a6ff] overflow-x-auto whitespace-pre p-2 bg-[#161b22] rounded border border-[#30363d] leading-relaxed">
            {anchor.micro_template}
          </pre>
        </div>
      )}
    </div>
  );
}
