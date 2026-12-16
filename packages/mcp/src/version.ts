import fs from 'node:fs';

/** Read from package.json so the server and `--version` never drift from the package. */
export const BOUND_MCP_VERSION = readPackageVersion();

function readPackageVersion(): string {
  // Resolves to packages/mcp/package.json from both src/ and dist/.
  const text = fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8');
  const data: unknown = JSON.parse(text);
  const version =
    typeof data === 'object' && data !== null && 'version' in data ? data.version : undefined;
  if (typeof version !== 'string') throw new Error('@boundui/mcp package.json has no version.');
  return version;
}
