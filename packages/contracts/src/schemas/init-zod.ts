import { z } from 'zod';

// Must execute before any Zod object schema is constructed so strict CSP never logs unsafe-eval probes.
z.config({ jitless: true });
