import { Package, ArrowDown } from 'lucide-react';

const POINTER_NAMES = new Set(['i', 'j', 'k', 'left', 'right', 'mid', 'slow', 'fast', 'start', 'end', 'p', 'q', 'head', 'curr', 'prev', 'idx']);

function unwrapVal(v) {
  if (v === null || v === undefined) return 'None';
  if (Array.isArray(v)) {
    return `[${v.map(unwrapVal).join(', ')}]`;
  }
  if (typeof v === 'object') {
    if (v.type === 'primitive' && 'value' in v) {
      return v.value === null ? 'None' : typeof v.value === 'string' ? `"${v.value}"` : String(v.value);
    }
    if ((v.type === 'array' || v.type === 'stack') && Array.isArray(v.values)) {
      return `[${v.values.map(unwrapVal).join(', ')}]`;
    }
    if (v.type === 'hashmap' && Array.isArray(v.entries)) {
      return `{${v.entries.map(e => `${unwrapVal(e.key)}: ${unwrapVal(e.value)}`).join(', ')}}`;
    }
    if (v.type === 'set' && Array.isArray(v.values)) {
      return `{${v.values.map(unwrapVal).join(', ')}}`;
    }
    if ('value' in v) {
      return v.value === null ? 'None' : String(v.value);
    }
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }
  return typeof v === 'string' ? `"${v}"` : String(v);
}

function normalizeDescriptor(v) {
  if (v !== null && typeof v === 'object' && !Array.isArray(v) && typeof v.type === 'string') {
    return v;
  }
  if (v === null || v === undefined || typeof v !== 'object') {
    return { type: 'primitive', value: v === undefined ? null : v };
  }
  if (Array.isArray(v)) {
    return { type: 'array', values: v };
  }
  const entries = Object.entries(v).map(([key, value]) => ({ key, value }));
  return { type: 'hashmap', entries };
}

function isValChanged(name, data, prevVars) {
  if (!prevVars) return false;
  if (!(name in prevVars)) return true;
  return JSON.stringify(prevVars[name]) !== JSON.stringify(data);
}

function ArrayRenderer({ data, name, allVars = {}, changed }) {
  const pointersByIndex = {};
  const arrayLength = data.values?.length || 0;

  Object.entries(allVars).forEach(([varName, varData]) => {
    if (POINTER_NAMES.has(varName.toLowerCase())) {
      const val = varData?.value !== undefined ? varData.value : varData;
      if (typeof val === 'number' && val >= 0 && val < arrayLength) {
        if (!pointersByIndex[val]) pointersByIndex[val] = [];
        pointersByIndex[val].push(varName);
      }
    }
  });

  const is2D = data.values && data.values.length > 0 && Array.isArray(data.values[0]);

  if (is2D) {
    return (
      <div className="mb-4">
        <p className="text-xs text-[#58a6ff] mb-1.5 font-mono font-semibold flex items-center gap-2">
          <span>{name}</span>
          <span className="text-[#8b949e] font-normal">({data.values.length}×{data.values[0].length} Grid)</span>
          {changed && <span className="px-1.5 py-0.2 text-[9px] rounded bg-[#ffa116]/20 text-[#ffa116] uppercase">updated</span>}
        </p>
        <div className="overflow-x-auto border border-[#30363d] rounded-lg p-2 bg-[#0d1117] inline-block">
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${data.values[0].length}, minmax(36px, 1fr))` }}>
            {data.values.map((row, r) =>
              row.map((val, c) => (
                <div
                  key={`${r}-${c}`}
                  className="px-2 py-1 bg-[#161b22] border border-[#30363d] rounded text-center text-xs font-mono text-[#e6edf3]"
                >
                  {unwrapVal(val)}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-4">
      <div className="flex items-center gap-2 mb-1.5">
        <p className="text-xs text-[#58a6ff] font-mono font-semibold">
          {name} <span className="text-[#8b949e] font-normal">({arrayLength} items)</span>
        </p>
        {changed && <span className="px-1.5 py-0.2 text-[9px] font-mono rounded bg-[#ffa116]/20 text-[#ffa116] uppercase">updated</span>}
      </div>

      <div className="flex gap-1.5 flex-wrap items-start">
        {data.values?.map((v, i) => {
          const activePointers = pointersByIndex[i] || [];
          return (
            <div key={i} className="flex flex-col items-center">
              <div
                className={`px-3 py-1.5 rounded-lg text-xs font-mono min-w-[2.4rem] text-center font-bold transition-all ${
                  activePointers.length > 0
                    ? 'bg-[#ffa116]/20 border border-[#ffa116] text-[#ffa116] ring-1 ring-[#ffa116]/40'
                    : 'bg-[#0d1117] border border-[#30363d] text-[#e6edf3]'
                }`}
              >
                {unwrapVal(v)}
              </div>
              <span className="text-[10px] text-[#8b949e] mt-0.5 font-mono">[{i}]</span>

              {activePointers.length > 0 && (
                <div className="flex flex-col items-center mt-0.5 gap-0.5">
                  <ArrowDown size={10} className="text-[#ffa116]" />
                  <div className="flex gap-0.5">
                    {activePointers.map(ptr => (
                      <span
                        key={ptr}
                        className="px-1.5 py-0.2 bg-[#ffa116] text-[#0d1117] rounded text-[9px] font-bold font-mono"
                      >
                        {ptr}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function HashMapRenderer({ data, name, changed }) {
  const entries = data.entries || [];
  return (
    <div className="mb-4">
      <p className="text-xs text-[#3fb950] mb-1.5 font-mono font-semibold flex items-center gap-2">
        <span>{name}</span>
        <span className="text-[#8b949e] font-normal">({entries.length} pairs)</span>
        {changed && <span className="px-1.5 py-0.2 text-[9px] rounded bg-[#ffa116]/20 text-[#ffa116] uppercase">updated</span>}
      </p>
      <div className="border border-[#30363d] rounded-lg overflow-hidden bg-[#0d1117]">
        <div className="grid grid-cols-2 text-[11px] font-bold text-[#8b949e] bg-[#161b22] px-3 py-1.5 border-b border-[#30363d]">
          <span>Key</span>
          <span>Value</span>
        </div>
        <div className="max-h-36 overflow-y-auto divide-y divide-[#30363d]/60">
          {entries.length === 0 ? (
            <div className="px-3 py-2 text-xs text-[#8b949e] italic">Empty map {'{}'}</div>
          ) : (
            entries.slice(0, 20).map((entry, i) => (
              <div key={i} className="grid grid-cols-2 text-xs font-mono px-3 py-1.5 hover:bg-[#161b22] transition-colors">
                <span className="text-[#ffa116] font-semibold">{unwrapVal(entry.key)}</span>
                <span className="text-[#3fb950] font-semibold">{unwrapVal(entry.value)}</span>
              </div>
            ))
          )}
          {entries.length > 20 && (
            <div className="text-[11px] text-[#8b949e] px-3 py-1 bg-[#161b22]">
              +{entries.length - 20} more keys...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SetRenderer({ data, name, changed }) {
  const values = data.values || [];
  return (
    <div className="mb-4">
      <p className="text-xs text-[#ffa116] mb-1.5 font-mono font-semibold flex items-center gap-2">
        <span>{name}</span>
        <span className="text-[#8b949e] font-normal">({values.length} items)</span>
        {changed && <span className="px-1.5 py-0.2 text-[9px] rounded bg-[#ffa116]/20 text-[#ffa116] uppercase">updated</span>}
      </p>
      <div className="flex gap-1.5 flex-wrap p-2 bg-[#0d1117] border border-[#30363d] rounded-lg">
        {values.length === 0 ? (
          <span className="text-xs text-[#8b949e] italic">Empty set()</span>
        ) : (
          values.map((v, i) => (
            <span
              key={i}
              className="px-2.5 py-0.5 bg-[#161b22] border border-[#30363d] rounded-full text-xs font-mono text-[#ffa116] font-semibold"
            >
              {unwrapVal(v)}
            </span>
          ))
        )}
      </div>
    </div>
  );
}

function PrimitiveRenderer({ data, name, changed }) {
  const isNum = typeof data.value === 'number';
  const isBool = typeof data.value === 'boolean';

  return (
    <div
      className={`flex items-center justify-between px-3 py-2 rounded-lg border transition-colors ${
        changed
          ? 'bg-[#ffa116]/10 border-[#ffa116]/50'
          : 'bg-[#0d1117] border-[#30363d]'
      }`}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${changed ? 'bg-[#ffa116]' : 'bg-[#58a6ff]'}`} />
        <span className="text-xs font-mono text-[#e6edf3] truncate">{name}</span>
      </div>
      <span
        className={`px-2 py-0.5 rounded text-xs font-bold font-mono shrink-0 ${
          isBool
            ? data.value
              ? 'bg-[#238636]/20 text-[#3fb950] border border-[#238636]/40'
              : 'bg-[#da3633]/20 text-[#f85149] border border-[#da3633]/40'
            : isNum
            ? 'bg-[#1f6feb]/15 text-[#58a6ff] border border-[#1f6feb]/30'
            : data.value === null
            ? 'bg-[#21262d] text-[#8b949e]'
            : 'bg-[#21262d] text-[#ffa116] border border-[#30363d]'
        }`}
      >
        {unwrapVal(data)}
      </span>
    </div>
  );
}

function StackRenderer({ data, name, changed }) {
  const values = data.values || [];
  return (
    <div className="mb-4">
      <p className="text-xs text-[#58a6ff] mb-1.5 font-mono font-semibold flex items-center gap-2">
        <span>{name}</span>
        <span className="text-[#8b949e] font-normal">(Stack • Top on Left)</span>
        {changed && <span className="px-1.5 py-0.2 text-[9px] rounded bg-[#ffa116]/20 text-[#ffa116] uppercase">updated</span>}
      </p>
      <div className="flex gap-1.5 items-center p-2 bg-[#0d1117] border border-[#30363d] rounded-lg overflow-x-auto">
        {[...values].reverse().map((v, i) => (
          <div
            key={i}
            className={`px-2.5 py-1 border rounded-lg text-xs font-mono min-w-[2.2rem] text-center font-semibold ${
              i === 0
                ? 'bg-[#ffa116]/20 border-[#ffa116] text-[#ffa116]'
                : 'bg-[#161b22] border-[#30363d] text-[#c9d1d9]'
            }`}
          >
            {unwrapVal(v)}
            {i === 0 && <div className="text-[9px] uppercase tracking-wider">Top</div>}
          </div>
        ))}
        {values.length === 0 && <span className="text-xs text-[#8b949e] italic">Empty stack</span>}
      </div>
    </div>
  );
}

function LinkedListRenderer({ data, name, changed }) {
  const values = data.values || [];
  return (
    <div className="mb-4">
      <p className="text-xs text-[#58a6ff] mb-1.5 font-mono font-semibold flex items-center gap-2">
        <span>{name}</span>
        <span className="text-[#8b949e] font-normal">(Linked List)</span>
        {changed && <span className="px-1.5 py-0.2 text-[9px] rounded bg-[#ffa116]/20 text-[#ffa116] uppercase">updated</span>}
      </p>
      <div className="flex items-center gap-1.5 p-2 bg-[#0d1117] border border-[#30363d] rounded-lg overflow-x-auto">
        {values.map((v, i) => (
          <div key={i} className="flex items-center">
            <div className="px-2.5 py-1 bg-[#161b22] border border-[#58a6ff]/50 rounded-lg text-xs font-mono text-[#58a6ff] font-bold">
              {unwrapVal(v)}
            </div>
            {i < values.length - 1 && <span className="text-[#8b949e] font-bold mx-1">→</span>}
          </div>
        ))}
        {values.length > 0 && <span className="text-[#8b949e] text-xs font-mono ml-1">→ None</span>}
        {values.length === 0 && <span className="text-xs text-[#8b949e] italic">None</span>}
      </div>
    </div>
  );
}

export default function VariableInspector({ step, prevStep }) {
  if (!step) {
    return (
      <div className="bg-[#161b22] rounded-xl border border-[#30363d] p-8 flex flex-col items-center justify-center text-[#8b949e] text-sm h-full">
        <Package size={32} className="opacity-30 mb-2" />
        <p>Run Dry-Run to inspect live variable values</p>
      </div>
    );
  }

  const vars = step.variables || {};
  const prevVars = prevStep?.variables || null;
  const entries = Object.entries(vars)
    .filter(([k]) => !k.startsWith('__'))
    .map(([k, v]) => [k, normalizeDescriptor(v)]);

  const primitives = entries.filter(([, d]) => d?.type === 'primitive');
  const complex = entries.filter(([, d]) => d?.type !== 'primitive');

  return (
    <div className="bg-[#161b22] rounded-xl border border-[#30363d] p-4 overflow-y-auto max-h-[520px]">
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#30363d]">
        <div className="flex items-center gap-2">
          <Package size={15} className="text-[#ffa116]" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">Live Variable Memory</h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-[#ffa116] flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#ffa116]" /> Changed this step
          </span>
          <span className="px-2 py-0.5 bg-[#21262d] text-[#58a6ff] border border-[#30363d] rounded text-[11px] font-mono font-semibold">
            Step #{step.step_number + 1}
          </span>
        </div>
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-[#8b949e] italic py-4">No variables created yet</p>
      ) : (
        <>
          {primitives.length > 0 && (
            <div className="mb-4">
              <p className="text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider mb-2">Variables & Pointers</p>
              <div className="grid grid-cols-2 gap-2">
                {primitives.map(([name, data]) => (
                  <PrimitiveRenderer
                    key={name}
                    data={data}
                    name={name}
                    changed={isValChanged(name, data, prevVars)}
                  />
                ))}
              </div>
            </div>
          )}

          {complex.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider mb-2">Data Structures</p>
              {complex.map(([name, data]) => {
                const changed = isValChanged(name, data, prevVars);
                switch (data?.type) {
                  case 'array':
                    return <ArrayRenderer key={name} data={data} name={name} allVars={vars} changed={changed} />;
                  case 'hashmap':
                    return <HashMapRenderer key={name} data={data} name={name} changed={changed} />;
                  case 'set':
                    return <SetRenderer key={name} data={data} name={name} changed={changed} />;
                  case 'stack':
                    return <StackRenderer key={name} data={data} name={name} changed={changed} />;
                  case 'linked_list':
                    return <LinkedListRenderer key={name} data={data} name={name} changed={changed} />;
                  default:
                    return (
                      <div key={name} className="mb-2 p-2.5 bg-[#0d1117] rounded-lg border border-[#30363d]">
                        <span className="text-xs text-[#8b949e] font-mono">{name}: </span>
                        <span className="text-xs font-mono text-[#e6edf3]">{unwrapVal(data)}</span>
                      </div>
                    );
                }
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
