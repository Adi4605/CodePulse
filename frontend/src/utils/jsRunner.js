/**
 * Client-side isolated Web Worker runner for JavaScript and TypeScript.
 * Enforces a hard 5-second worker termination timeout on infinite loops.
 */

const EXEC_TIMEOUT_MS = 5_000;

let workerInstance = null;
let reqSeq = 0;
const pending = new Map();

function teardownWorker(reasonMsg, onlyId = null) {
  if (workerInstance) {
    try {
      workerInstance.terminate();
    } catch {
      // ignore
    }
    workerInstance = null;
  }
  pending.forEach(({ reject, timer }, key) => {
    clearTimeout(timer);
    if (onlyId === null || key === onlyId) {
      reject(new Error(reasonMsg));
    } else {
      reject(new Error('Runner restarted after a previous timeout — please click Run Tests again.'));
    }
  });
  pending.clear();
}

function getWorker() {
  if (workerInstance) return workerInstance;
  const worker = new Worker(new URL('../workers/jsWorker.js', import.meta.url), {
    type: 'module',
  });
  worker.onmessage = (event) => {
    const { id, ok, data, error } = event.data || {};
    const entry = pending.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(id);
    if (ok) {
      entry.resolve(data);
    } else {
      entry.reject(new Error(error || 'Browser JS/TS execution failed.'));
    }
  };
  worker.onerror = (evt) => {
    teardownWorker(evt?.message || 'JS/TS Web Worker failed to initialize.');
  };
  workerInstance = worker;
  return workerInstance;
}

export function runJsTsBatch(
  code,
  language,
  functionName,
  testCases,
  { paramNames = null, ignoreOrder = false } = {}
) {
  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = getWorker();
    } catch (err) {
      reject(new Error(err?.message || 'Web Workers are unavailable in this environment.'));
      return;
    }

    const id = ++reqSeq;
    const timer = setTimeout(() => {
      teardownWorker('Execution timed out after 5 seconds (possible infinite loop).', id);
    }, EXEC_TIMEOUT_MS);

    pending.set(id, { resolve, reject, timer });
    worker.postMessage({
      id,
      payload: {
        mode: 'batch',
        code,
        language,
        function_name: functionName,
        test_cases: testCases,
        param_names: paramNames,
        ignore_order: ignoreOrder,
      },
    });
  });
}

export function runJsTsTrace(code, language, functionName, funcArgs, paramNames = null) {
  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = getWorker();
    } catch (err) {
      reject(new Error(err?.message || 'Web Workers are unavailable in this environment.'));
      return;
    }

    const id = ++reqSeq;
    const timer = setTimeout(() => {
      teardownWorker('Dry-Run timed out after 5 seconds (possible infinite loop).', id);
    }, EXEC_TIMEOUT_MS);

    pending.set(id, { resolve, reject, timer });
    worker.postMessage({
      id,
      payload: {
        mode: 'trace',
        code,
        language,
        function_name: functionName,
        func_args: funcArgs || {},
        param_names: paramNames,
      },
    });
  });
}
