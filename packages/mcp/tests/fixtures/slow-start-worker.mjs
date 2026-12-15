import { parentPort } from 'node:worker_threads';

// Blocks for 1500 ms before reporting ready, standing in for a slow cold import of the
// lint engine, then answers at once. Only the startup budget can absorb the wait.
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500);
parentPort.once('message', (input) => {
  parentPort.postMessage({
    type: 'result',
    diagnostics: [],
    fixedCode: input.code,
    appliedCount: 0,
    remaining: [],
  });
});
parentPort.postMessage({ type: 'ready' });
