import { setInterval } from 'node:timers';

// Stays alive without ever reporting ready, like a worker stuck during startup.
setInterval(() => {}, 60000);
