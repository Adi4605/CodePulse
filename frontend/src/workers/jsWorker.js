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

function normalizeOutput(val, depth = 0) {
  if (depth > 200) return '<max_depth>';
  if (val === undefined) return null;
  if (val === null || typeof val === 'boolean' || typeof val === 'string') return val;
  if (typeof val === 'number') {
    if (Number.isNaN(val)) return 'NaN';
    if (!Number.isFinite(val)) return val > 0 ? 'Infinity' : '-Infinity';
    return val;
  }
  if (val instanceof Set) {
    return Array.from(val).map((v) => normalizeOutput(v, depth + 1));
  }
  if (val instanceof Map) {
    const obj = {};
    for (const [k, v] of val.entries()) {
      obj[String(k)] = normalizeOutput(v, depth + 1);
    }
    return obj;
  }
  if (Array.isArray(val)) {
    return val.map((v) => normalizeOutput(v, depth + 1));
  }
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = normalizeOutput(v, depth + 1);
    }
    return out;
  }
  return String(val);
}

function outputsMatch(actual, expected) {
  if (typeof actual === 'boolean' || typeof expected === 'boolean') {
    return actual === expected;
  }
  if (typeof actual === 'number' && typeof expected === 'number') {
    if (Number.isNaN(actual) && Number.isNaN(expected)) return true;
    return Math.abs(actual - expected) < 1e-6;
  }
  if (Array.isArray(actual) && Array.isArray(expected)) {
    return (
      actual.length === expected.length &&
      actual.every((item, idx) => outputsMatch(item, expected[idx]))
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
    return ak.length === ek.length && ak.every((k) => Object.prototype.hasOwnProperty.call(expected, k) && outputsMatch(actual[k], expected[k]));
  }
  return actual === expected;
}

function transpileSource(code, language) {
  let src = String(code || '');
  if (language === 'typescript') {
    src = transform(src, { transforms: ['typescript'] }).code;
  }
  // Allow users who paste `export function ...` cleanly inside function wrapper
  src = src.replace(/^\s*export\s+(?:default\s+)?(?=(?:async\s+)?function\b|class\b|const\b|let\b|var\b)/gm, '');
  return src;
}

function executeBatch({ code, language, function_name: fnName, test_cases: testCases }) {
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

  let runnerFactory;
  try {
    runnerFactory = new Function(
      'console',
      'ListNode',
      'TreeNode',
      'GraphNode',
      '__cpArgs',
      `"use strict";
      const fetch = undefined;
      const XMLHttpRequest = undefined;
      const WebSocket = undefined;
      const importScripts = undefined;
      const postMessage = undefined;
      const indexedDB = undefined;
      const caches = undefined;
      ${jsSource}
      if (typeof ${fnName} !== 'function') {
        throw new Error("Function '${fnName}' not found in your submitted code.");
      }
      return ${fnName}(...__cpArgs);`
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
    const args = Object.values(rawIn).map((v) => deepClone(v));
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
      const rawOut = runnerFactory(safeConsole, ListNode, TreeNode, GraphNode, args);
      if (rawOut && typeof rawOut.then === 'function') {
        throw new Error('Async functions/Promises are not supported in synchronous DSA runner.');
      }
      actual = normalizeOutput(rawOut);
    } catch (execErr) {
      errStr = execErr?.stack ? `${execErr.name || 'Error'}: ${execErr.message}` : String(execErr);
    }

    let stdout = logs.join('\n');
    if (stdout.length > MAX_STDOUT_CHARS) {
      stdout = `${stdout.slice(0, MAX_STDOUT_CHARS)}\n... [stdout truncated at 32KB]`;
    }

    const expected = tc?.expected;
    const passed = errStr === null ? outputsMatch(actual, expected) : false;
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

self.onmessage = (event) => {
  const { id, payload } = event.data || {};
  try {
    const data = executeBatch(payload || {});
    self.postMessage({ id, ok: true, data });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err?.message || 'JavaScript/TypeScript execution failed.',
    });
  }
};
