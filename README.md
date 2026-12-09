<p align="center">
  <img src="docs/assets/srctrek-icon.svg" width="128" alt="srctrek icon">
</p>

<h1 align="center">srctrek</h1>

<p align="center">
  <a href="https://github.com/alex-ahl/srctrek/actions/workflows/ci.yml"><img src="https://github.com/alex-ahl/srctrek/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/status-pre--release-f5a623?style=flat-square" alt="Status: pre-release">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-36c6f4?style=flat-square" alt="License: MIT"></a>
</p>

Walk through a change in the order it runs, to review a pull request or get to know code you
didn't write. `trek` follows one example from what starts it to what comes out, and steps you
through it stop by stop, in your terminal, Neovim, or VS Code. It reads code from git and runs
nothing: the values along the way are predicted, and marked so.

![A trek stopped in refund: its code, where it goes next, its narration, the values predicted for the example, and a likely-wrong flag](docs/assets/trek-stop.png)

- **Any change:** your branch, a range across repos, a pull request, or the code as it is.
- **Built by your agent:** your coding agent builds each trek through `trek mcp`, citing the code
  for every step.
- **Stepped like a debugger:** next and previous in the order it runs, into and out of calls,
  with the route map of the whole trek.
- **Where you work:** in the terminal, in Neovim, or in VS Code and its forks.

## Install

```sh
curl -fsSL https://srctrek.dev/install | SRCTREK_VERSION=0.1.0-rc.3 sh
```

On macOS with Apple silicon, and on Linux. Needs git, `gh` for pull requests, and a coding agent
that uses MCP servers. `trek upgrade` moves to the newest release, and installs the VS Code
extension. Until 0.1.0 is out, name the newest release candidate from the
[releases page](https://github.com/alex-ahl/srctrek/releases) in both, as `trek upgrade 0.1.0-rc.3`.

## Getting started

Register `trek mcp` with your agent as an MCP server, by trek's full path, as the install prints it:

```json
{ "mcpServers": { "srctrek": { "command": "/Users/you/.local/bin/trek", "args": ["mcp"] } } }
```

Then run `trek` in a repo.

## More

- [Tester guide](docs/TESTER-GUIDE.md): installing a release candidate, and where feedback goes.
- [Docs](docs/README.md): the product, its design, and its architecture.
- [Contributing](CONTRIBUTING.md), and the [MIT license](LICENSE).
