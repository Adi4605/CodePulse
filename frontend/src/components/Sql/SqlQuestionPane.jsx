import { useState } from 'react';
import { Database, FileText, PanelLeftClose, Plus } from 'lucide-react';
import SqlTaskBreakdown from './SqlTaskBreakdown';
import QuestionNotesBox from '../Common/QuestionNotesBox';

export default function SqlQuestionPane({
  question,
  sqlSchemaTables,
  width,
  isDragging,
  onMinimize,
  onInspectTable,
  onInsertToken,
  onScroll,
}) {
  const [recentToken, setRecentToken] = useState(null);

  const handleChipClick = (token) => {
    if (onInsertToken) {
      onInsertToken(token);
    }
    setRecentToken(token);
    setTimeout(() => {
      setRecentToken((cur) => (cur === token ? null : cur));
    }, 1000);
  };
  return (
    <div
      style={{ '--pane-w': `${width}px` }}
      className={`w-full md:w-[var(--pane-w)] shrink-0 flex flex-col bg-[#0d1117] h-full overflow-hidden border-r border-[#30363d] ${
        isDragging ? '' : 'transition-[width] duration-200 ease-out'
      }`}
    >
      <div className="px-3 py-1.5 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <FileText size={13} className="text-[#58a6ff] shrink-0" />
          <span className="text-xs font-semibold text-white truncate">Question & Tables</span>
        </div>
        <button
          type="button"
          aria-label="Minimize Question panel"
          onClick={onMinimize}
          className="p-1 rounded text-[#8b949e] hover:text-white hover:bg-[#21262d] transition-colors shrink-0"
          title="Minimize Question panel"
        >
          <PanelLeftClose size={13} />
        </button>
      </div>

      <div onScroll={onScroll} className="flex-1 overflow-y-auto p-3.5 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-1.5 py-0.5 bg-[#21262d] text-[#58a6ff] border border-[#30363d] rounded text-[10px] font-bold uppercase tracking-wider">
              Scenario
            </span>
            <span className="text-[10px] font-mono text-[#8b949e]">
              {question.category}
            </span>
          </div>
          <h3 className="text-sm font-bold text-white leading-snug">
            {question.title}
          </h3>
          <SqlTaskBreakdown
            text={question.task_description || question.business_context}
            compact={true}
          />
        </div>

        {/* Target Tables & Column Names */}
        {question.tables_used?.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8b949e]">
                Target Tables ({question.tables_used.length}){onInsertToken ? ' • Click Chip' : ''}
              </span>
              <button
                type="button"
                onClick={() => onInspectTable(question.tables_used[0])}
                className="text-[10px] font-semibold text-[#58a6ff] hover:underline"
              >
                Inspect Rows →
              </button>
            </div>

            <div className="space-y-2">
              {question.tables_used.map((tbl) => {
                const tblData = sqlSchemaTables[tbl];
                return (
                  <div
                    key={tbl}
                    className="p-2.5 bg-[#161b22] border border-[#30363d] rounded-md space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleChipClick(tbl)}
                        title={`Click to insert table '${tbl}' into SQL editor`}
                        className={`text-xs font-mono font-bold flex items-center gap-1.5 rounded px-1 -ml-1 py-0.5 transition-colors ${
                          recentToken === tbl
                            ? 'bg-[#238636]/25 text-[#3fb950]'
                            : 'text-[#79c0ff] hover:bg-[#21262d]'
                        }`}
                      >
                        <Database size={11} className="text-[#58a6ff]" />
                        {tbl}
                        <Plus size={10} className="opacity-60" />
                      </button>
                      {tblData && (
                        <button
                          type="button"
                          onClick={() => onInspectTable(tbl)}
                          className="text-[10px] font-mono text-[#8b949e] hover:text-[#58a6ff]"
                          title={`View ${tbl} rows`}
                        >
                          {tblData.total_rows} rows
                        </button>
                      )}
                    </div>

                    {tblData?.columns?.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {tblData.columns.map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => handleChipClick(col)}
                            title={`Click to insert '${col}' at cursor`}
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-mono transition-colors ${
                              recentToken === col
                                ? 'bg-[#238636]/25 border-[#3fb950]/60 text-[#3fb950]'
                                : 'bg-[#0d1117] border-[#30363d] text-[#c9d1d9] hover:border-[#58a6ff]/60 hover:text-[#79c0ff]'
                            }`}
                          >
                            {col}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[10px] text-[#8b949e]">Loading columns...</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Personal Aha Notes */}
        <QuestionNotesBox problemId={question.id} />
      </div>
    </div>
  );
}
