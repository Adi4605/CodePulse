import { ExternalLink, FileText, PanelLeftClose } from 'lucide-react';
import { getPlatformMeta, getProblemRefLabel } from '../../utils/platforms';
import { TOPIC_NAMES } from '../../utils/topics';
import { extractProblemSignature } from '../../utils/problemHelpers';
import QuestionNotesBox from '../Common/QuestionNotesBox';

import useAppStore from '../../stores/appStore';
import { getLanguageMeta } from '../../utils/languages';

export default function PythonQuestionPane({
  selectedProblem,
  width,
  isDragging,
  onMinimize,
  onScroll,
}) {
  const codeLanguage = useAppStore((s) => s.codeLanguage);
  const langMeta = getLanguageMeta(codeLanguage);
  const pMeta = getPlatformMeta(selectedProblem.platform);
  const refLabel = getProblemRefLabel(selectedProblem);
  const targetUrl = selectedProblem.external_url || pMeta.homeUrl;
  const signature = extractProblemSignature(selectedProblem, codeLanguage);
  const topicLabel = selectedProblem.topic || TOPIC_NAMES[selectedProblem.day_id] || 'Algorithm Practice';
  const storedCases = selectedProblem.test_cases || [];
  const hasInlineExamples = /example\s*1?\s*:|\binput\s*:/i.test(selectedProblem.description_preview || '');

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
          <span className="text-xs font-semibold text-white truncate">Question</span>
          <span className="text-[10px] font-mono text-[#8b949e] bg-[#0d1117] border border-[#30363d] px-1.5 py-0.5 rounded truncate">
            {topicLabel}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <a
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open full statement on ${pMeta.label}`}
            className="p-1 rounded text-[#58a6ff] hover:text-white hover:bg-[#21262d] transition-colors"
            title={`Open full statement on ${pMeta.label}`}
          >
            <ExternalLink size={12} />
          </a>
          <button
            type="button"
            aria-label="Minimize Question panel"
            onClick={onMinimize}
            className="p-1 rounded text-[#8b949e] hover:text-white hover:bg-[#21262d] transition-colors"
            title="Minimize Question panel"
          >
            <PanelLeftClose size={13} />
          </button>
        </div>
      </div>

      <div onScroll={onScroll} className="flex-1 overflow-y-auto p-3.5 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {refLabel && (
              <span className="text-[11px] font-mono text-[#8b949e]">{refLabel}</span>
            )}
            <h3 className="text-sm font-bold text-white leading-snug">
              {selectedProblem.title}
            </h3>
          </div>

          {selectedProblem.description_preview ? (
            <div className="space-y-2 text-xs text-[#e6edf3] leading-relaxed">
              {selectedProblem.description_preview.split('\n\n').map((block, bIdx) => {
                const trimmed = block.trim();
                if (!trimmed) return null;
                const isHeading = /^(Example\s*\d*:|Constraints:|Follow-up:|Input Format|Output Format|Sample Input|Sample Output|Explanation)/i.test(trimmed);
                const isBullet = trimmed.startsWith('•') || trimmed.startsWith('Input:') || trimmed.startsWith('Output:');
                if (isHeading) {
                  return (
                    <div key={bIdx} className="pt-1 font-bold text-[#ffa116] tracking-wide">
                      {trimmed}
                    </div>
                  );
                }
                if (isBullet) {
                  return (
                    <pre key={bIdx} className="p-2 bg-[#161b22] border border-[#30363d] rounded-md font-mono text-[11px] text-[#c9d1d9] whitespace-pre-wrap break-words leading-relaxed">
                      {trimmed}
                    </pre>
                  );
                }
                return (
                  <p key={bIdx} className="whitespace-pre-wrap break-words">
                    {trimmed}
                  </p>
                );
              })}
            </div>
          ) : (
            <div className="p-2.5 bg-[#161b22] border border-[#30363d] rounded-md space-y-1.5 text-xs text-[#c9d1d9] leading-relaxed">
              <p>
                Implement{' '}
                <code className="px-1 py-0.5 rounded bg-[#0d1117] border border-[#30363d] font-mono text-[#ffa116] text-[11px]">
                  {selectedProblem.function_name}()
                </code>{' '}
                to pass all test cases below.
              </p>
              <a
                href={targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#58a6ff] hover:underline"
              >
                <span>Read full description on {pMeta.label}</span>
                <ExternalLink size={10} />
              </a>
            </div>
          )}
        </div>

        {/* Signature */}
        <div className="space-y-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8b949e]">
            {langMeta.shortLabel} Signature
          </span>
          <pre className="p-2 bg-[#161b22] border border-[#30363d] rounded-md font-mono text-[11px] text-[#58a6ff] whitespace-pre-wrap break-words">
            {signature}
          </pre>
        </div>

        {/* Examples (Shown when full statement does not already include inline examples) */}
        {storedCases.length > 0 && !hasInlineExamples && (
          <div className="space-y-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8b949e]">
              Examples ({storedCases.length})
            </span>
            <div className="space-y-2">
              {storedCases.map((tc, idx) => (
                <div
                  key={idx}
                  className="p-2.5 bg-[#161b22] border border-[#30363d] rounded-md space-y-1.5"
                >
                  <div className="text-[10px] font-bold text-[#c9d1d9]">
                    Example {idx + 1}
                  </div>
                  <div className="space-y-1">
                    {Object.entries(tc.input || {}).map(([param, val]) => (
                      <div key={param} className="text-[11px] font-mono break-all">
                        <span className="text-[#8b949e]">{param} = </span>
                        <span className="text-[#79c0ff]">{JSON.stringify(val)}</span>
                      </div>
                    ))}
                    <div className="text-[11px] font-mono pt-0.5 border-t border-[#30363d]/60 break-all">
                      <span className="text-[#8b949e]">Output: </span>
                      <span className="text-[#3fb950] font-semibold">{JSON.stringify(tc.expected)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Personal Aha Notes */}
        <QuestionNotesBox problemId={selectedProblem.id} />
      </div>
    </div>
  );
}
