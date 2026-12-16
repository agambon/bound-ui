# @boundui/cli

Command line tooling for Bound UI.

## Install

```sh
npm install -D @boundui/cli
```

Or run directly with `npx @boundui/cli <command>`:

- `npx @boundui/cli init [--write] [--force] [--local-dir <dir>]`: Previews planned setup changes (`bound-guard.config.json`, `.mcp.json`, `.claude/settings.json`, `AGENTS.md`, plus ESLint/Stylelint snippets) by default; `--write` applies them.
- `npx @boundui/cli tokens build [--theme <bound.theme.json>] [--motion <motion.tokens.json>] [--out <dir>] [--sources <dir>] [--overrides <file>] [--config <file>] [--no-config-update]`: Compile contrast- and motion-verified tokens (defaults to `--out src/styles/bound-tokens`).
- `npx @boundui/cli scaffold <ComponentName> [--dir <dir>] [--base-ui <entry>] [--force]`: Create a PascalCase local governed component (`.tsx`, `.module.css`, `.contract.json`, `.test.tsx`) in `localComponentsDir`.
- `npx @boundui/cli hook`: Run the cross-platform Claude Code `PostToolUse` lint hook reading JSON from stdin.

Documentation: [boundui.com/docs/](https://boundui.com/docs/)
