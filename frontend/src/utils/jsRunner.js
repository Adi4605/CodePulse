/**
 * Client-side isolated Web Worker runner for JavaScript and TypeScript.
 * Enforces a hard 5-second worker termination timeout on infinite loops.
 */

const EXEC_TIMEOUT_MS = 5_000;

let workerInstance = null;
let reqSeq = 0;
const pending = new Map();

function teardownWorker(reasonMsg) {
  if (workerInstance) {
    try {
      workerInstance.terminate();
    } catch {
      // ignore
    }
    workerInstance = null;
  }
  pending.forEach(({ reject, timer }) => {
    clearTimeout(timer);
    reject(new Error(reasonMsg));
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

export function runJsTsBatch(code, language, functionName, testCases) {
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
      pending.delete(id);
      teardownWorker('Execution timed out after 5 seconds (possible infinite loop).');
    }, EXEC_TIMEOUT_MS);

    pending.set(id, { resolve, reject, timer });
    worker.postMessage({
      id,
      payload: {
        code,
        language,
        function_name: functionName,
        test_cases: testCases,
      },
    });
  });
}
