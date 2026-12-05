export default function StepLogTable({ steps, currentStep, onStepClick }) {
  return (
    <div className="bg-[#161b22] rounded-xl border border-[#30363d] overflow-hidden">
      <div className="px-4 py-2.5 bg-[#0d1117] border-b border-[#30363d] text-xs font-bold text-[#e6edf3] flex items-center justify-between">
        <span>Step-by-Step Timeline ({steps.length} steps)</span>
        <span className="text-[11px] font-normal text-[#8b949e]">Click any row to jump</span>
      </div>
      <div className="overflow-x-auto max-h-64 overflow-y-auto">
        <table className="w-full text-xs">
          <thead className="bg-[#161b22] sticky top-0 border-b border-[#30363d]">
            <tr>
              <th className="px-3 py-2 text-left text-[#8b949e] font-semibold">Step</th>
              <th className="px-3 py-2 text-left text-[#8b949e] font-semibold">Line</th>
              <th className="px-3 py-2 text-left text-[#8b949e] font-semibold">Executed Line</th>
              <th className="px-3 py-2 text-left text-[#8b949e] font-semibold">What Happened</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#30363d]/60">
            {steps.map((step, i) => (
              <tr
                key={i}
                tabIndex={0}
                onClick={() => onStepClick(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onStepClick(i);
                  }
                }}
                className={`cursor-pointer transition-colors focus:outline-none focus:bg-[#ffa116]/20 ${
                  i === currentStep ? 'bg-[#ffa116]/15' : 'hover:bg-[#21262d]/60'
                }`}
              >
                <td className={`px-3 py-1.5 font-mono font-bold ${i === currentStep ? 'text-[#ffa116]' : 'text-[#58a6ff]'}`}>
                  #{i + 1}
                </td>
                <td className="px-3 py-1.5 font-mono text-[#8b949e]">L{step.line_number}</td>
                <td className="px-3 py-1.5 font-mono text-[#3fb950] max-w-52 truncate">{step.code_line}</td>
                <td className="px-3 py-1.5 text-[#c9d1d9]">{step.step_explanation}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
