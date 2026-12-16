# Security Policy

## Scope

Bound UI is a static workbench and local workspace monorepo. The two security-sensitive boundaries are:

- **`@boundui/mcp` (`packages/mcp`)**: a local stdio MCP server that reads `bound-guard.config.json` and built manifests inside its configured `--root` workspace, rejects paths outside that root (including through symlinks or junctions), opens no network ports, and runs `validate_snippet` inside a bounded worker thread (`64 KB` max input, `2000 ms` timeout).
- **Static site output (`apps/web/dist`)**: served with a build-generated SHA-256 Content Security Policy (`.htaccess`) and a sandboxed Web Worker for the browser Code Checker.

## Reporting a Vulnerability

Please do not open a public GitHub issue for security vulnerabilities.

Report security issues privately through GitHub's private vulnerability reporting on the repository (`Security` -> `Advisories` -> `Report a vulnerability`). Include reproduction steps, the affected package or file, and any relevant Node or browser versions.
