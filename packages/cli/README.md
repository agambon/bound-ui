# @boundui/cli

Command line tooling for Bound UI.

## Install

```sh
npm install -D @boundui/cli
```

Or run directly with `npx @boundui/cli <command>`:

- `npx @boundui/cli init [--write]`: Previews planned Vite setup changes by default; `--write` applies.
- `npx @boundui/cli tokens build [--theme <bound.theme.json>] [--out <dir>]`: Compile contrast- and motion-verified tokens.
- `npx @boundui/cli scaffold <ComponentName>`: Create a local governed component and `.contract.json` in `localComponentsDir`.
- `npx @boundui/cli hook`: Run the cross-platform PostToolUse lint hook.

Documentation: https://boundui.com/docs/
