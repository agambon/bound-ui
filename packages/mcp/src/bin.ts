#!/usr/bin/env node
import process from 'node:process';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { BOUND_MCP_USAGE, parseCliArgs } from './cli.js';
import { createBoundMcpServer } from './server.js';
import { BOUND_MCP_VERSION } from './version.js';

const args = parseCliArgs(process.argv.slice(2), process.cwd());

switch (args.action) {
  case 'help':
    process.stdout.write(`${BOUND_MCP_USAGE}\n`);
    break;
  case 'version':
    process.stdout.write(`${BOUND_MCP_VERSION}\n`);
    break;
  case 'usage-error':
    console.error(`bound-mcp: ${args.error}\n${BOUND_MCP_USAGE}`);
    process.exitCode = 2;
    break;
  case 'serve':
    // stdout carries the MCP protocol from here on, so every log line goes to stderr.
    try {
      const server = createBoundMcpServer(args.workspaceRoot);
      await server.connect(new StdioServerTransport());
      console.error(`bound-mcp is serving ${args.workspaceRoot} over stdio.`);
    } catch (error) {
      console.error(
        `bound-mcp failed to start: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exitCode = 1;
    }
    break;
}
