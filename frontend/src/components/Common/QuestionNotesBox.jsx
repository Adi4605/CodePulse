import { useState } from 'react';
import { StickyNote, Check, ChevronDown, ChevronUp, Save } from 'lucide-react';
import useAppStore from '../../stores/appStore';

function QuestionNotesInner({ problemId, defaultExpanded = false }) {
  const savedRecord = useAppStore((s) => s.userNotesById[problemId]);
  const saveNote = useAppStore((s) => s.saveNote);

  const serverText = savedRecord?.content || '';
  const [draft, setDraft] = useState(null);
  const [expanded, setExpanded] = useState(defaultExpanded || Boolean(serverText));
  const [isSaving, setIsSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const value = draft !== null ? draft : serverText;
  const isDirty = draft !== null && draft !== serverText;

  const handleSave = async () => {
    if (!problemId || isSaving) return;
    setIsSaving(true);
    const res = await saveNote(problemId, value);
    setIsSaving(false);
    if (res) {
      setDraft(null);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 1800);
    }
  };

  return (
    <div className="rounded-lg border border-[#30363d] bg-[#0d1117]/75 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[#161b22]/70 transition-colors"
      >
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d2a8ff]">
          <StickyNote size={12} />
          My Aha Notes
          {serverText && !expanded && (
            <span className="ml-1 text-[10px] font-normal text-[#8b949e] truncate max-w-[160px]">
              — {serverText.split('\n')[0]}
            </span>
          )}
        </span>
        <span className="flex items-center gap-1.5 text-[10px] text-[#8b949e]">
          {justSaved && (
            <span className="text-[#3fb950] flex items-center gap-0.5 font-medium">
              <Check size={10} /> Saved
            </span>
          )}
          {isDirty && <span className="text-[#f59e0b]">Unsaved</span>}
          {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </span>
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-1 border-t border-[#21262d] space-y-2">
          <textarea
            value={value}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (isDirty) handleSave();
            }}
            rows={3}
            placeholder="Jot down your mental trigger, edge case trap, or key trick for future recall..."
            className="w-full px-2.5 py-2 rounded-md bg-[#161b22] border border-[#30363d] focus:border-[#58a6ff] focus:outline-none text-xs text-[#e6edf3] placeholder-[#6e7681] resize-y"
          />
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-[#6e7681]">Auto-saves on blur & appears in Recall Reviews</span>
            <button
              type="button"
              onClick={handleSave}
              disabled={!isDirty || isSaving}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                isDirty
                  ? 'bg-[#238636] hover:bg-[#2ea043] text-white'
                  : 'bg-[#21262d] text-[#6e7681] cursor-default'
              }`}
            >
              <Save size={11} />
              {isSaving ? 'Saving...' : 'Save Note'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function QuestionNotesBox({ problemId, defaultExpanded = false }) {
  if (!problemId) return null;
  return <QuestionNotesInner key={problemId} problemId={problemId} defaultExpanded={defaultExpanded} />;
}
