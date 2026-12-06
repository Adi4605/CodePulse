/* Browser-isolated Web Worker for zero-server JavaScript & TypeScript execution. */
import { transform } from 'sucrase';

const MAX_STDOUT_CHARS = 32768;
const IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

class ListNode {
  constructor(val = 0, next = null) {
    this.val = val;
    this.next = next;
  }
}

class TreeNode {
  constructor(val = 0, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

class GraphNode {
  constructor(val = 0, neighbors = []) {
    this.val = val;
    this.neighbors = neighbors;
  }
}

function listnodeToArray(head) {
  const out = [];
  const seen = new Set();
  let cur = head;
  while (cur && out.length < 5000) {
    if (seen.has(cur)) {
      out.push(`<cycle back to ${cur.val}>`);
      break;
    }
    seen.add(cur);
    out.push(cur.val);
    cur = cur.next;
  }
  return out;
}

function treenodeToArray(root) {
  if (!root) return [];
  const out = [];
  const q = [root];
  const seen = new Set();
  while (q.length > 0 && out.length < 2000) {
    const cur = q.shift();
    if (!cur || seen.has(cur)) {
      out.push(null);
    } else {
      seen.add(cur);
      out.push(cur.val);
      q.push(cur.left ?? null);
      q.push(cur.right ?? null);
    }
  }
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}

function graphToAdj(node) {
  if (!node) return [];
  const visited = new Map();
  const q = [node];
  while (q.length > 0 && visited.size < 2000) {
    const cur = q.shift();
    if (!visited.has(cur.val)) {
      visited.set(cur.val, cur);
      for (const n of cur.neighbors || []) {
        if (n) q.push(n);
      }
    }
  }
  const adj = [];
  for (let i = 1; i <= visited.size; i += 1) {
    const item = visited.get(i);
    adj.push(item ? (item.neighbors || []).map((n) => n.val) : []);
  }
  return adj;
}

function deepClone(val) {
  try {
    return structuredClone(val);
  } catch {
    return val === undefined ? undefined : JSON.parse(JSON.stringify(val));
  }
}

function formatPrintable(arg) {
  if (typeof arg === 'string') return arg;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

function normalizeOutput(val, visited = new WeakSet(), depth = 0) {
  if (depth > 200) return '<max_depth>';
  if (val === undefined) return null;
  if (val === null || typeof val === 'boolean' || typeof val === 'string') return val;
  if (typeof val === 'number') {
    if (Number.isNaN(val)) return 'NaN';
    if (!Number.isFinite(val)) return val > 0 ? 'Infinity' : '-Infinity';
    return val;
  }
  if (val instanceof ListNode) return listnodeToArray(val);
  if (val instanceof TreeNode) return treenodeToArray(val);
  if (val instanceof GraphNode) return graphToAdj(val);

  if (typeof val === 'object') {
    if (visited.has(val)) return '<circular>';
    visited.add(val);
    try {
      if (val instanceof Set) {
        const items = Array.from(val).map((v) => normalizeOutput(v, visited, depth + 1));
        return items.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
      }
      if (val instanceof Map) {
        const obj = {};
        for (const [k, v] of val.entries()) {
          obj[String(k)] = normalizeOutput(v, visited, depth + 1);
        }
        return obj;
      }
      if (Array.isArray(val)) {
        return val.map((v) => normalizeOutput(v, visited, depth + 1));
      }
      const out = {};
      for (const [k, v] of Object.entries(val)) {
        out[k] = normalizeOutput(v, visited, depth + 1);
      }
      return out;
    } finally {
      visited.delete(val);
    }
  }
  return String(val);
}

function canonicalize(val) {
  if (Array.isArray(val)) {
    const items = val.map((v) => canonicalize(v));
    return items.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  if (val && typeof val === 'object') {
    const sorted = {};
    for (const k of Object.keys(val).sort()) {
      sorted[k] = canonicalize(val[k]);
    }
    return sorted;
  }
  return val;
}

function outputsMatch(actual, expected, ignoreOrder = false) {
  if (typeof actual === 'boolean' || typeof expected === 'boolean') {
    return actual === expected;
  }
  if (typeof actual === 'number' && typeof expected === 'number') {
    if (Number.isNaN(actual) && Number.isNaN(expected)) return true;
    return Math.abs(actual - expected) < 1e-6;
  }
  if (Array.isArray(actual) && Array.isArray(expected)) {
    if (ignoreOrder) {
      return outputsMatch(canonicalize(actual), canonicalize(expected), false);
    }
    return (
      actual.length === expected.length &&
      actual.every((item, idx) => outputsMatch(item, expected[idx], false))
    );
  }
  if (
    actual &&
    expected &&
    typeof actual === 'object' &&
    typeof expected === 'object' &&
    !Array.isArray(actual) &&
    !Array.isArray(expected)
  ) {
    const ak = Object.keys(actual);
    const ek = Object.keys(expected);
    return (
      ak.length === ek.length &&
      ak.every((k) => Object.prototype.hasOwnProperty.call(expected, k) && outputsMatch(actual[k], expected[k], ignoreOrder))
    );
  }
  return actual === expected;
}

function transpileSource(code, language) {
  let src = String(code || '');
  if (/^\s*import\s+/m.test(src)) {
    throw new Error('ES module import statements are not supported in single-file arena solutions. Use built-in JS standard library APIs directly.');
  }
  if (language === 'typescript') {
    src = transform(src, { transforms: ['typescript'] }).code;
  }
  // Support users who paste `export function ...`, `export default function ...`, or `module.exports = ...`
  src = src
    .replace(/^\s*export\s+default\s+(?=(?:async\s+)?function\b|class\b)/gm, '')
    .replace(/^\s*export\s+(?=(?:async\s+)?function\b|class\b|const\b|let\b|var\b)/gm, '')
    .replace(/^\s*export\s*\{[^}]*\}\s*;?/gm, '');
  return src;
}

function resolveArgList(rawIn, paramNames) {
  if (Array.isArray(paramNames) && paramNames.length > 0) {
    return paramNames.map((name) => deepClone(rawIn?.[name]));
  }
  return Object.values(rawIn || {}).map((v) => deepClone(v));
}

function executeBatch({
  code,
  language,
  function_name: fnName,
  test_cases: testCases,
  param_names: paramNames,
  ignore_order: ignoreOrder = false,
}) {
  if (!IDENT_RE.test(String(fnName || ''))) {
    return { results: [], error: `Invalid function name '${fnName}'.` };
  }

  let jsSource;
  try {
    jsSource = transpileSource(code, language);
  } catch (err) {
    return {
      results: [],
      error: `${language === 'typescript' ? 'TypeScript Compile Error' : 'Syntax Error'}:\n${err?.message || String(err)}`,
    };
  }

  const wrapperPreamble = [
    '"use strict";',
    'const indexedDB = undefined;',
    'const caches = undefined;',
    'const module = { exports: {} };',
    'const exports = module.exports;',
  ].join('\n');

  let runnerFactory;
  try {
    runnerFactory = new Function(
      'console',
      'ListNode',
      'TreeNode',
      'GraphNode',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      'importScripts',
      'postMessage',
      'self',
      'globalThis',
      '__cpArgs',
      `${wrapperPreamble}\n${jsSource}\n` +
        `let __cpTarget = typeof ${fnName} === 'function' ? ${fnName} : null;\n` +
        `if (!__cpTarget && typeof Solution === 'function') {\n` +
        `  const __cpInst = new Solution();\n` +
        `  if (typeof __cpInst['${fnName}'] === 'function') __cpTarget = __cpInst['${fnName}'].bind(__cpInst);\n` +
        `}\n` +
        `if (!__cpTarget) {\n` +
        `  throw new Error("Function '${fnName}' not found in your submitted code.");\n` +
        `}\n` +
        `return __cpTarget(...__cpArgs);`
    );
  } catch (syntaxErr) {
    return {
      results: [],
      error: `Syntax Error:\n${syntaxErr?.message || String(syntaxErr)}`,
    };
  }

  const results = [];
  for (const tc of testCases || []) {
    const rawIn = tc?.input || {};
    const args = resolveArgList(rawIn, paramNames);
    const logs = [];
    const safeConsole = {
      log: (...items) => logs.push(items.map(formatPrintable).join(' ')),
      info: (...items) => logs.push(items.map(formatPrintable).join(' ')),
      warn: (...items) => logs.push(items.map(formatPrintable).join(' ')),
      error: (...items) => logs.push(items.map(formatPrintable).join(' ')),
    };

    let actual = null;
    let errStr = null;
    try {
      const rawOut = runnerFactory(
        safeConsole,
        ListNode,
        TreeNode,
        GraphNode,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        args
      );
      if (rawOut && typeof rawOut.then === 'function') {
        throw new Error('Async functions/Promises are not supported in synchronous DSA runner.');
      }
      actual = normalizeOutput(rawOut);
    } catch (execErr) {
      const baseMsg = `${execErr?.name || 'Error'}: ${execErr?.message || String(execErr)}`;
      const lineMatch = String(execErr?.stack || '').match(/<anonymous>:(\d+):(\d+)/);
      if (lineMatch) {
        const userLine = Math.max(1, Number(lineMatch[1]) - 7);
        errStr = `${baseMsg} (near line ${userLine})`;
      } else {
        errStr = baseMsg;
      }
    }

    let stdout = logs.join('\n');
    if (stdout.length > MAX_STDOUT_CHARS) {
      stdout = `${stdout.slice(0, MAX_STDOUT_CHARS)}\n... [stdout truncated at 32KB]`;
    }

    const expected = tc?.expected;
    const passed = errStr === null ? outputsMatch(actual, expected, Boolean(ignoreOrder)) : false;
    results.push({
      label: tc?.label || '',
      input: rawIn,
      output: actual,
      actual,
      stdout,
      error: errStr,
      expected,
      passed,
    });
  }

  return { results };
}

function instrumentJsForTrace(jsSource, fnName, paramNames) {
  const lines = String(jsSource || '').split('\n');
  const escapedFn = fnName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const fnDeclRe = new RegExp(
    `(?:function\\s+${escapedFn}\\s*\\(|\\b${escapedFn}\\s*\\([^)]*\\)\\s*\\{|\\b(?:const|let|var)\\s+${escapedFn}\\s*=)`
  );
  const ctrlRe = /^\s*(if|else\s+if|else|for|while|switch|try|catch|do)\b/;
  const declRe = /^\s*(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/;
  const forDeclRe = /\bfor\s*\(\s*(?:let|var|const)\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/;

  let inFn = false;
  let fnDepth = 0;
  let vars = (paramNames || []).map((p) => ({ name: p, depth: 1 }));
  let prevTrim = '';
  const out = [];

  const activeVarList = (maxD) => {
    const uniq = [];
    for (const item of vars) {
      if (item.depth <= maxD && !uniq.includes(item.name)) uniq.push(item.name);
    }
    return uniq.slice(0, 12);
  };

  const makeSnapStmt = (lineNo, codeText, names) => {
    const kvParts = names.map((n) => `try{__o[${JSON.stringify(n)}]=${n}}catch(_){}`).join(';');
    return `__cpSnap(${lineNo},${JSON.stringify(codeText.trim().slice(0, 120))},(()=>{const __o={};${kvParts};return __o;})());`;
  };

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNo = idx + 1;
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    if (!inFn && fnDeclRe.test(trimmed)) {
      const openB = (rawLine.match(/\{/g) || []).length;
      const closeB = (rawLine.match(/\}/g) || []).length;
      out.push(rawLine);
      if (openB > closeB) {
        inFn = true;
        fnDepth = openB - closeB;
        out.push(makeSnapStmt(lineNo, trimmed, activeVarList(fnDepth)));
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

      const forM = forDeclRe.exec(trimmed);
      if (forM && nextDepth >= 1 && !vars.some((v) => v.name === forM[1])) {
        vars.push({ name: forM[1], depth: nextDepth });
      }
      const declM = declRe.exec(trimmed);
      if (declM && nextDepth >= 1 && !vars.some((v) => v.name === declM[1]) && declM[1] !== fnName) {
        vars.push({ name: declM[1], depth: nextDepth });
      }

      if (!skip && fnDepth >= 1 && nextDepth >= 1) {
        if (trimmed.startsWith('return ') || trimmed === 'return;' || trimmed === 'return') {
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

function executeTrace({
  code,
  language,
  function_name: fnName,
  func_args: funcArgs = {},
  param_names: paramNames = null,
}) {
  if (!IDENT_RE.test(String(fnName || ''))) {
    return { steps: [], final_output: null, stdout: '', error: `Invalid function name '${fnName}'.` };
  }

  let jsSource;
  try {
    jsSource = transpileSource(code, language);
  } catch (err) {
    return {
      steps: [],
      final_output: null,
      stdout: '',
      error: `${language === 'typescript' ? 'TypeScript Compile Error' : 'Syntax Error'}:\n${err?.message || String(err)}`,
    };
  }

  const argKeys = Array.isArray(paramNames) && paramNames.length > 0 ? paramNames : Object.keys(funcArgs || {});
  const args = resolveArgList(funcArgs, argKeys);
  const instrumented = instrumentJsForTrace(jsSource, fnName, argKeys);

  const compileRunner = (srcText) =>
    new Function(
      'console',
      'ListNode',
      'TreeNode',
      'GraphNode',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      'importScripts',
      'postMessage',
      'self',
      'globalThis',
      '__cpArgs',
      '__cpSnap',
      `"use strict";\nconst indexedDB = undefined;\nconst caches = undefined;\nconst module = { exports: {} };\nconst exports = module.exports;\n${srcText}\n` +
        `let __cpTarget = typeof ${fnName} === 'function' ? ${fnName} : null;\n` +
        `if (!__cpTarget && typeof Solution === 'function') {\n` +
        `  const __cpInst = new Solution();\n` +
        `  if (typeof __cpInst['${fnName}'] === 'function') __cpTarget = __cpInst['${fnName}'].bind(__cpInst);\n` +
        `}\n` +
        `if (!__cpTarget) throw new Error("Function '${fnName}' not found in your code.");\n` +
        `return __cpTarget(...__cpArgs);`
    );

  let runnerFactory;
  let usedFallback = false;
  try {
    runnerFactory = compileRunner(instrumented);
  } catch {
    usedFallback = true;
    try {
      runnerFactory = compileRunner(jsSource);
    } catch (syntaxErr) {
      return {
        steps: [],
        final_output: null,
        stdout: '',
        error: `Syntax Error:\n${syntaxErr?.message || String(syntaxErr)}`,
      };
    }
  }

  const steps = [
    {
      step_number: 1,
      line_number: 1,
      code_line: `${fnName}(${argKeys.join(', ')})`,
      variables: deepClone(funcArgs || {}),
      step_explanation: `Call \`${fnName}\` with initial arguments.`,
      event: 'call',
    },
  ];
  const cpSnap = (lineNo, codeText, varsObj) => {
    if (steps.length >= 350) return;
    steps.push({
      step_number: steps.length + 1,
      line_number: lineNo,
      code_line: codeText,
      variables: normalizeOutput(varsObj || {}),
      step_explanation: `Executed line ${lineNo}: \`${codeText}\``,
      event: 'line',
    });
  };

  const logs = [];
  const safeConsole = {
    log: (...items) => logs.push(items.map(formatPrintable).join(' ')),
    info: (...items) => logs.push(items.map(formatPrintable).join(' ')),
    warn: (...items) => logs.push(items.map(formatPrintable).join(' ')),
    error: (...items) => logs.push(items.map(formatPrintable).join(' ')),
  };

  let finalOutput = null;
  let errStr = null;
  try {
    const rawOut = runnerFactory(
      safeConsole,
      ListNode,
      TreeNode,
      GraphNode,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      args,
      cpSnap
    );
    if (rawOut && typeof rawOut.then === 'function') {
      throw new Error('Async functions/Promises are not supported in synchronous DSA Dry-Run.');
    }
    finalOutput = normalizeOutput(rawOut);
    const lastVars = steps[steps.length - 1]?.variables || {};
    steps.push({
      step_number: steps.length + 1,
      line_number: steps[steps.length - 1]?.line_number || 1,
      code_line: `return ${JSON.stringify(finalOutput)}`,
      variables: { ...lastVars, __return__: finalOutput },
      step_explanation: usedFallback
        ? `Finished \`${fnName}\` -> returned ${JSON.stringify(finalOutput)}`
        : `\`${fnName}\` returned ${JSON.stringify(finalOutput)}`,
      event: 'return',
    });
  } catch (execErr) {
    errStr = `${execErr?.name || 'Error'}: ${execErr?.message || String(execErr)}`;
  }

  let stdout = logs.join('\n');
  if (stdout.length > MAX_STDOUT_CHARS) {
    stdout = `${stdout.slice(0, MAX_STDOUT_CHARS)}\n... [stdout truncated at 32KB]`;
  }
  return { steps, final_output: finalOutput, stdout, error: errStr };
}

self.onmessage = (event) => {
  const { id, payload } = event.data || {};
  try {
    const data = payload?.mode === 'trace' ? executeTrace(payload || {}) : executeBatch(payload || {});
    self.postMessage({ id, ok: true, data });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err?.message || 'JavaScript/TypeScript execution failed.',
    });
  }
};
