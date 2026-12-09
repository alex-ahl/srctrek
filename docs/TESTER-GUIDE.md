# Testing srctrek

Thanks for trying srctrek before its first release. `trek` turns a change into a trek: one example
followed through the code, from what starts it to what comes out, stepped like a debugger session
in your terminal or VS Code. Nothing is run: the values along the way are predicted, and marked so.

## Install

```sh
curl -fsSL https://srctrek.dev/install | SRCTREK_VERSION=0.1.0-rc.3 sh
```

- Until 0.1.0 is out, name the newest release candidate on the
  [releases page](https://github.com/alex-ahl/srctrek/releases), as above.
- Runs on macOS with Apple silicon, and on Linux, x64 or arm64.
- Puts `trek` in `~/.local/bin`; `SRCTREK_INSTALL_DIR` puts it elsewhere. Adds that folder to your
  `PATH` in your shell's profile (zsh, bash, or fish); `SRCTREK_NO_MODIFY_PATH=1` leaves the
  profile as it is.
- Needs git. Pull requests need `gh`, logged in.
- Building treks needs a coding agent that runs without a chat and uses MCP servers.

Then run `trek upgrade 0.1.0-rc.3` once: it installs the VS Code extension wherever VS Code's `code`
command is on your `PATH`.

## Upgrade

`trek upgrade` moves `trek` and the VS Code extension to the newest release, and
`trek upgrade 0.1.0-rc.3` to that one. Until 0.1.0 is out, name the release candidate.

## Set up your agent

1. Register `trek mcp` with your agent as an MCP server, with its own command for adding one or in
   its MCP config, by trek's full path, as the install prints it:

   ```json
   { "mcpServers": { "srctrek": { "command": "/Users/you/.local/bin/trek", "args": ["mcp"] } } }
   ```

2. Restart or reconnect your agent.
3. Run `trek` in a repo, press `S` for settings, choose Agent, and press `y`. Paste what it copies
   into your agent's chat: your agent saves the command that runs it.
4. Settings shows `✓` once the command starts and answers with srctrek's tools. A warning there
   means builds will fail: fix what it names, and save the command again.

## Your first trek

1. In a repo with a branch of work, run `trek`. The landing page lists your branch, your pull
   requests, those waiting on your review, and the code as it is.
2. Choose a change and press `b`. Your agent builds its trek in the background, in a minute or two,
   spending its own tokens; the screen shows the steps as they arrive.
3. Press `enter` to step it. `n` and `p` go to the next and previous stop, `i`, `o`, and `O` step
   into, out of, and over, `space` hides the narration, `d` shows a stop's details, `r` the route
   map, `?` every key, and `q` goes back.

A change can also be named: `trek main...feature`, `trek ../api main...feature`, or a pull
request's URL. `trek --code` opens the code as it is, where `b` has your agent find its ways in,
each with a trek of its own.

Treks are saved in the repo's `.srctrek` folder, which trek keeps out of git with a `.gitignore`
of `*` in it. A `.srctrek` made by 0.1.0-rc.2 or earlier has none: add it, or delete the folder.

## In VS Code

Works in VS Code and its forks. `trek upgrade` installs the extension in VS Code; in a fork,
install the srctrek.vsix attached to the release with its own command. Open the repo's folder, and
open a trek from the srctrek sidebar. `F8` steps. Started from the Dock or a launcher, VS Code may
not find `trek`: set `srctrek.serveCommand` to `["/Users/you/.local/bin/trek", "serve"]`, with
your own path.

## Rough edges

- Before its ways in are found, code as it is says its name twice, as the title and the heading.
- A failed build's message shows the agent's Markdown as typed, `**Cause:**`.
- The agent may call a click handler's way in a `command`.

## Feedback

Open an issue at <https://github.com/alex-ahl/srctrek/issues>, one per problem or idea:

- what `trek --version` prints, and your OS;
- what you ran and pressed, what you expected, and what happened;
- a screenshot of the screen;
- for a build that went wrong, its log: `l` on the change's screen.
