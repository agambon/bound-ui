# @boundui/mcp

Local stdio Model Context Protocol server exposing Bound UI component contracts, token lookup, and snippet validation.

## Install

```sh
npm install -D @boundui/mcp
```

## Usage

Run `npx @boundui/cli init --write` to write a workspace-resolved `.mcp.json`, or configure manually:

```json
{
  "mcpServers": {
    "bound": {
      "command": "node",
      "args": ["./node_modules/@boundui/mcp/dist/bin.js", "--root", "."]
    }
  }
}
```

Documentation: https://boundui.com/docs/
