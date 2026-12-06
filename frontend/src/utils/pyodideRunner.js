/**
 * Client-side Pyodide WebAssembly runner with Web Worker timeout termination.
 * Keeps untrusted student Python execution 100% inside the browser tab for instant speed & zero server risk.
 */

const BOOT_TIMEOUT_MS = 30_000;
const EXEC_TIMEOUT_MS = 5_000;

let workerInstance = null;
let workerBooted = false;
let reqSeq = 0;
const pending = new Map();

function teardownWorker(reasonMsg, isBootErr = false) {
  if (workerInstance) {
    try {
      workerInstance.terminate();
    } catch {
      // ignore
    }
    workerInstance = null;
  }
  workerBooted = false;
  pending.forEach(({ reject, timer }) => {
    clearTimeout(timer);
    const err = new Error(reasonMsg);
    err.isRuntimeUnavailable = isBootErr;
    reject(err);
  });
  pending.clear();
}

function getWorker() {
  if (workerInstance) return workerInstance;
  const worker = new Worker(new URL('../workers/pyodideWorker.js', import.meta.url), {
    type: 'module',
  });
  worker.onmessage = (event) => {
    const { id, ok, data, error, bootError } = event.data || {};
    const entry = pending.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(id);
    if (ok) {
      workerBooted = true;
      entry.resolve(data);
    } else {
      const err = new Error(error || 'Browser Python execution failed.');
      err.isRuntimeUnavailable = Boolean(bootError);
      if (bootError) workerInstance = null;
      entry.reject(err);
    }
  };
  worker.onerror = (evt) => {
    teardownWorker(evt?.message || 'Pyodide WebAssembly worker failed to initialize.', !workerBooted);
  };
  workerInstance = worker;
  return workerInstance;
}

function runWorkerTask(payload) {
  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = getWorker();
    } catch (err) {
      const wrap = new Error(err?.message || 'Web Workers are not available in this environment.');
      wrap.isRuntimeUnavailable = true;
      reject(wrap);
      return;
    }

    const id = ++reqSeq;
    const timeoutMs = workerBooted ? EXEC_TIMEOUT_MS : BOOT_TIMEOUT_MS;
    const timer = setTimeout(() => {
      pending.delete(id);
      const wasBooted = workerBooted;
      teardownWorker(
        wasBooted
          ? 'Execution timed out after 5 seconds (possible infinite loop).'
          : 'Timed out loading Pyodide Python WebAssembly runtime.',
        !wasBooted
      );
    }, timeoutMs);

    pending.set(id, { resolve, reject, timer });
    worker.postMessage({ id, payload });
  });
}

export async function runPyodideBatch(code, functionName, testCases, ignoreOrder = false) {
  return runWorkerTask({
    mode: 'batch',
    code,
    function_name: functionName,
    test_cases: testCases,
    ignore_order: Boolean(ignoreOrder),
  });
}

export async function runPyodideTrace(code, functionName, funcArgs) {
  return runWorkerTask({
    mode: 'trace',
    code,
    function_name: functionName,
    func_args: funcArgs || {},
  });
}

export async function executePythonBatchWithFallback(
  code,
  functionName,
  testCases,
  problemId,
  serverRunFn,
  ignoreOrder = false
) {
  try {
    return await runPyodideBatch(code, functionName, testCases, ignoreOrder);
  } catch (err) {
    if (!err?.isRuntimeUnavailable) throw err;
    const res = await serverRunFn({
      code,
      function_name: functionName,
      test_cases: testCases,
      problem_id: problemId,
    });
    return res.data;
  }
}
