# ClawSouls for Orca

Agent identity for your workspaces. Orca shows you what state each agent is in. This plugin shows you who it is: the [Soul Spec](https://github.com/clawsouls/soulspec) persona (`SOUL.md`, `IDENTITY.md`, `soul.json`, …) that the focused workspace carries.

| Where | What it does |
|---|---|
| **ClawSouls panel** (right sidebar) | Persona name, the Soul Spec files in the workspace with size and last change, and the first lines of `IDENTITY.md` or `SOUL.md` |
| **Run SoulScan** (panel button) | Runs `clawsouls scan` on the workspace: spec compliance and safety patterns |
| **Installed souls** (panel button) | Lists the souls installed on this machine |
| **Status bar item** | Persona name of the focused workspace, or "No soul" |
| **MCP server** | Offers the `clawsouls` MCP server (`npx -y clawsouls-mcp@latest`) to the agents Orca launches; you pick the agents and workspaces in Settings → MCP servers |

## Install

```sh
orca plugin install clawsouls/clawsouls-orca-plugin
```

To update, run the same command again: an install without a tag pins the commit it fetched, so `orca plugin update` alone does not move it.

Orca asks you to approve the plugin, because it runs a worker. It asks for one capability, `workspace:read`, to learn which workspace is focused and where its folder is.

Needs Orca 1.4.276 or newer and Node.js (`npx`) on your `PATH`. The `clawsouls` CLI is used when installed, and fetched through `npx -y clawsouls` otherwise. If SoulScan times out on the `npx` path, install the CLI once with `npm install -g clawsouls`.

## What it reads and runs

- It reads the eight Soul Spec file names in the focused workspace folder and nothing else.
- It runs `clawsouls scan <workspace>` and `clawsouls list` when you press the buttons.
- It makes no network requests of its own and collects nothing. `npx` downloads the `clawsouls` CLI and the MCP server from npm on first use.
- It never writes to your workspace.

## Limits

- Local workspaces only. A workspace on an SSH host, a paired machine or inside WSL shows a notice instead, because the plugin worker runs on the desktop.
- SoulScan runs when the workspace has a `soul.json`. The drift check (`clawsouls soulscan`) keeps one baseline per machine, so it would compare one worktree against another; run it from a terminal when you use a single workspace.
- Orca's plugin system is in Alpha, and Orca cannot yet ship agent skills or per-workspace sidebar badges through a plugin.

## Development

```sh
git clone https://github.com/clawsouls/clawsouls-orca-plugin
cd clawsouls-orca-plugin
npm test                    # Node's test runner, no dependencies
orca plugin dev watch .     # load the folder into a running Orca
orca plugin validate .
```

`lib/soul.mjs` (reading Soul Spec files) and `lib/cli.mjs` (running the CLI) make no Orca calls, so they run under plain Node tests. `main.mjs` is the worker and `panel.html` is the panel.

## License

Apache-2.0
