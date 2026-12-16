#!/usr/bin/env node
import fs from 'node:fs';
import process from 'node:process';
import { runPostEditHook } from './hook.js';

const payload = fs.readFileSync(0, 'utf8');
const result = runPostEditHook(payload, { cwd: process.cwd() });
if (result.stderr.length > 0) {
  process.stderr.write(result.stderr);
}
process.exit(result.exitCode);
