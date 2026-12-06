const IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

export function serializeTraceValue(val, normalizeFn, extraConverters = {}, visited = new WeakSet(), depth = 0) {
  if (depth > 8) return { type: 'primitive', value: '<max_depth>' };
  if (val === undefined || val === null) return { type: 'primitive', value: null };
  if (typeof val === 'boolean' || typeof val === 'string') return { type: 'primitive', value: val };
  if (typeof val === 'number') {
    if (Number.isNaN(val)) return { type: 'primitive', value: 'NaN' };
    if (!Number.isFinite(val)) return { type: 'primitive', value: val > 0 ? 'Infinity' : '-Infinity' };
    return { type: 'primitive', value: val };
  }
  if (extraConverters.ListNode && val instanceof extraConverters.ListNode) {
    return {
      type: 'linked_list',
      values: extraConverters.listnodeToArray(val).map((v) =>
        serializeTraceValue(v, normalizeFn, extraConverters, visited, depth + 1)
      ),
    };
  }
  if (extraConverters.TreeNode && val instanceof extraConverters.TreeNode) {
    return {
      type: 'array',
      values: extraConverters.treenodeToArray(val).map((v) =>
        serializeTraceValue(v, normalizeFn, extraConverters, visited, depth + 1)
      ),
    };
  }
  if (extraConverters.GraphNode && val instanceof extraConverters.GraphNode) {
    return {
      type: 'array',
      values: extraConverters.graphToAdj(val).map((v) =>
        serializeTraceValue(v, normalizeFn, extraConverters, visited, depth + 1)
      ),
    };
  }
  if (typeof val === 'object') {
    if (visited.has(val)) return { type: 'primitive', value: '<circular>' };
    visited.add(val);
    try {
      if (val instanceof Set) {
        const items = Array.from(val).map((v) => (normalizeFn ? normalizeFn(v) : v));
        items.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
        return {
          type: 'set',
          values: items.slice(0, 60).map((v) => serializeTraceValue(v, normalizeFn, extraConverters, visited, depth + 1)),
        };
      }
      if (val instanceof Map) {
        const entries = [];
        for (const [k, v] of val.entries()) {
          if (entries.length >= 40) break;
          entries.push({
            key: serializeTraceValue(k, normalizeFn, extraConverters, visited, depth + 1),
            value: serializeTraceValue(v, normalizeFn, extraConverters, visited, depth + 1),
          });
        }
        return { type: 'hashmap', entries };
      }
      if (Array.isArray(val)) {
        return {
          type: 'array',
          values: val.slice(0, 120).map((v) => serializeTraceValue(v, normalizeFn, extraConverters, visited, depth + 1)),
        };
      }
      const entries = Object.entries(val).slice(0, 40).map(([k, v]) => ({
        key: { type: 'primitive', value: k },
        value: serializeTraceValue(v, normalizeFn, extraConverters, visited, depth + 1),
      }));
      return { type: 'hashmap', entries };
    } finally {
      visited.delete(val);
    }
  }
  return { type: 'primitive', value: String(val) };
}

export function serializeTraceVars(rawVars, normalizeFn, extraConverters = {}) {
  const out = {};
  for (const [k, v] of Object.entries(rawVars || {})) {
    out[k] = serializeTraceValue(v, normalizeFn, extraConverters);
  }
  return out;
}

function formatTraceVal(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v !== 'object') return JSON.stringify(v);
  if (v.type === 'primitive' && 'value' in v) return JSON.stringify(v.value);
  if ((v.type === 'array' || v.type === 'stack' || v.type === 'linked_list' || v.type === 'tree') && Array.isArray(v.values)) {
    return `[${v.values.map(formatTraceVal).join(', ')}]`;
  }
  if (v.type === 'hashmap' && Array.isArray(v.entries)) {
    return `{${v.entries.map((e) => `${formatTraceVal(e.key)}: ${formatTraceVal(e.value)}`).join(', ')}}`;
  }
  if (v.type === 'set' && Array.isArray(v.values)) {
    return `{${v.values.map(formatTraceVal).join(', ')}}`;
  }
  return JSON.stringify(v);
}

export function formatTraceStepDiff(prevNorm, curNorm, codeText) {
  const changes = [];
  for (const [k, v] of Object.entries(curNorm || {})) {
    if (k.startsWith('__')) continue;
    const curStr = formatTraceVal(v);
    if (!(k in (prevNorm || {}))) {
      changes.push(`${k} = ${curStr}`);
    } else {
      const prevStr = formatTraceVal(prevNorm[k]);
      if (prevStr !== curStr) {
        changes.push(`${k}: ${prevStr} → ${curStr}`);
      }
    }
  }
  if (changes.length > 0) return changes.slice(0, 4).join(', ');
  const trimmed = String(codeText || '').trim();
  if (/^(if|else if)\b/.test(trimmed)) return `Check condition: ${trimmed.replace(/\s*\{$/, '')}`;
  if (/^(for|while)\b/.test(trimmed)) return `Next iteration (${trimmed.replace(/\s*\{$/, '')})`;
  if (trimmed.startsWith('return')) return `Evaluating ${trimmed}`;
  return trimmed ? `Run: ${trimmed}` : 'Step executed';
}

export function extractDeclaredJsVars(line) {
  const names = [];
  const pushName = (n) => {
    if (n && IDENT_RE.test(n) && !names.includes(n)) names.push(n);
  };
  for (const m of line.matchAll(/(?:const|let|var)\s+\[([^\]]+)\]/g)) {
    for (const part of m[1].split(',')) pushName(part.trim().replace(/^\.\.\./, '').split('=')[0].trim());
  }
  for (const m of line.matchAll(/(?:const|let|var)\s+\{([^}]+)\}/g)) {
    for (const part of m[1].split(',')) {
      const alias = part.split(':').pop().trim().split('=')[0].trim();
      pushName(alias);
    }
  }
  const headerM = /^\s*(?:for\s*\(\s*)?(?:const|let|var)\s+(.+?)(?:;|$|\)\s*(?:\{|$))/.exec(line);
  if (headerM) {
    const clause = headerM[1].replace(/\s+(?:of|in)\s+.*$/, '');
    if (!clause.startsWith('[') && !clause.startsWith('{')) {
      let depth = 0;
      let token = '';
      let expectingName = true;
      for (let i = 0; i < clause.length; i += 1) {
        const ch = clause[i];
        if (ch === '(' || ch === '[' || ch === '{') depth += 1;
        else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
        else if (depth === 0 && ch === ',') {
          if (expectingName && token) pushName(token);
          expectingName = true;
          token = '';
        } else if (depth === 0 && expectingName) {
          if (/[A-Za-z0-9_$]/.test(ch)) token += ch;
          else if (token) {
            pushName(token);
            token = '';
            expectingName = false;
          }
        }
      }
      if (expectingName && token) pushName(token);
    }
  }
  return names;
}

export function splitSingleLineIfReturn(trimmed) {
  if (!/^if\s*\(/.test(trimmed) || !trimmed.endsWith(';')) return null;
  const openIdx = trimmed.indexOf('(');
  let depth = 0;
  let inQuote = '';
  for (let i = openIdx; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (inQuote) {
      if (ch === inQuote && trimmed[i - 1] !== '\\') inQuote = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inQuote = ch;
      continue;
    }
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        const cond = trimmed.slice(openIdx + 1, i);
        const rest = trimmed.slice(i + 1).trim();
        if (/^return(?:\s+[\s\S]*)?;$/.test(rest)) {
          return { cond, returnStmt: rest };
        }
        return null;
      }
    }
  }
  return null;
}

export function instrumentJsForTrace(jsSource, fnName, paramNames) {
  const lines = String(jsSource || '').split('\n');
  const escapedFn = fnName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const fnStartRe = new RegExp(
    `(?:function\\s+${escapedFn}\\s*\\(|\\b${escapedFn}\\s*\\([^)]*\\)\\s*(?:\\{|$)|\\b(?:const|let|var)\\s+${escapedFn}\\s*=)`
  );
  const ctrlRe = /^\s*(if|else\s+if|else|for|while|switch|try|catch|do)\b/;

  let awaitBody = false;
  let inFn = false;
  let fnDepth = 0;
  let vars = (paramNames || []).map((p) => ({ name: p, depth: 1 }));
  let pendingBracelessLoopVars = false;
  let prevTrim = '';
  const out = [];

  const activeVarList = (maxD) => {
    const uniq = [];
    for (const item of vars) {
      if (item.depth <= maxD && !uniq.includes(item.name)) uniq.push(item.name);
    }
    return uniq.slice(0, 14);
  };

  const makeSnapStmt = (lineNo, codeText, names) => {
    const kvParts = names.map((n) => `try{__o[${JSON.stringify(n)}]=${n}}catch(_){}`).join(';');
    return `__cpSnap(${lineNo},${JSON.stringify(codeText.trim().slice(0, 120))},(()=>{const __o={};${kvParts};return __o;})());`;
  };

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNo = idx + 1;
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    if (!inFn && (awaitBody || fnStartRe.test(trimmed))) {
      const openB = (rawLine.match(/\{/g) || []).length;
      const closeB = (rawLine.match(/\}/g) || []).length;
      out.push(rawLine);
      if (openB > closeB) {
        inFn = true;
        awaitBody = false;
        fnDepth = openB - closeB;
        out.push(makeSnapStmt(lineNo, trimmed, activeVarList(fnDepth)));
      } else {
        awaitBody = true;
      }
      if (trimmed) prevTrim = trimmed;
      continue;
    }

    if (inFn) {
      const openB = (rawLine.match(/\{/g) || []).length;
      const closeB = (rawLine.match(/\}/g) || []).length;
      const nextDepth = fnDepth + openB - closeB;
      const bracelessParent = ctrlRe.test(prevTrim) && !prevTrim.endsWith('{') && !prevTrim.endsWith(';');
      const skip =
        !trimmed ||
        trimmed.startsWith('//') ||
        trimmed.startsWith('/*') ||
        trimmed.startsWith('*') ||
        bracelessParent;

      if (nextDepth < fnDepth) {
        vars = vars.filter((v) => v.depth <= nextDepth);
      }

      if (pendingBracelessLoopVars && !bracelessParent) {
        vars = vars.filter((v) => v.depth <= nextDepth);
        pendingBracelessLoopVars = false;
      }

      const declNames = extractDeclaredJsVars(trimmed);
      const isBracelessFor = /^\s*for\s*\(/.test(trimmed) && !trimmed.endsWith('{') && !trimmed.endsWith(';');
      for (const vn of declNames) {
        if (vn !== fnName && nextDepth >= 1 && !vars.some((v) => v.name === vn)) {
          vars.push({ name: vn, depth: isBracelessFor ? nextDepth + 1 : nextDepth });
        }
      }
      if (isBracelessFor) pendingBracelessLoopVars = true;

      if (!skip && fnDepth >= 1 && nextDepth >= 1) {
        const inlineIfRet = splitSingleLineIfReturn(trimmed);
        if (inlineIfRet) {
          out.push(
            `if (${inlineIfRet.cond}) { ${makeSnapStmt(lineNo, trimmed, activeVarList(fnDepth))} ${inlineIfRet.returnStmt} }`
          );
        } else if (trimmed.startsWith('return ') || trimmed === 'return;' || trimmed === 'return') {
          out.push(makeSnapStmt(lineNo, trimmed, activeVarList(fnDepth)));
          out.push(rawLine);
        } else if (trimmed.endsWith(';') && !ctrlRe.test(trimmed)) {
          out.push(rawLine);
          out.push(makeSnapStmt(lineNo, trimmed, activeVarList(nextDepth)));
        } else if (trimmed.endsWith('{') && /^(for|while)\s*\(/.test(trimmed)) {
          out.push(rawLine);
          out.push(makeSnapStmt(lineNo, trimmed, activeVarList(nextDepth)));
        } else {
          out.push(rawLine);
        }
      } else {
        out.push(rawLine);
      }

      fnDepth = nextDepth;
      if (fnDepth <= 0) inFn = false;
    } else {
      out.push(rawLine);
    }
    if (trimmed) prevTrim = trimmed;
  }

  return out.join('\n');
}
