import fs from 'node:fs';
import { parentPort } from 'node:worker_threads';

// Reports ready like the real worker. Once the snippet arrives it records that it started,
// then holds the CPU without ever yielding, so only Worker.terminate() can stop it. The
// snippet `code` field carries the marker path.
parentPort.once('message', (input) => {
  fs.writeFileSync(input.code, 'spinning', 'utf8');
  let spins = 0;
  for (;;) {
    spins += 1;
    if (spins < 0) break;
  }
});
parentPort.postMessage({ type: 'ready' });
