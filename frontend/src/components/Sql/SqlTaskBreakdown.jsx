function renderInlineSqlTokens(text) {
  if (!text) return null;
  const parts = String(text).split(/(`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-[#161b22] border border-[#30363d] text-[#79c0ff] font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export default function SqlTaskBreakdown({ text, compact = false }) {
  if (!text) return null;
  const lines = String(text).split('\n');
  return (
    <div className={compact ? 'space-y-2 text-xs text-[#e6edf3] leading-relaxed' : 'space-y-2.5 text-sm text-[#e6edf3] leading-relaxed'}>
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith('• ')) {
          const content = trimmed.slice(2).trim();
          return (
            <div
              key={idx}
              className="flex items-start gap-2 pl-2.5 py-1.5 px-2.5 rounded-md bg-[#161b22]/80 border border-[#30363d]/70"
            >
              <span className="text-[#ffa116] font-bold mt-0.5 select-none">•</span>
              <div className="min-w-0 leading-relaxed">{renderInlineSqlTokens(content)}</div>
            </div>
          );
        }
        return (
          <p key={idx} className="leading-relaxed">
            {renderInlineSqlTokens(trimmed)}
          </p>
        );
      })}
    </div>
  );
}
