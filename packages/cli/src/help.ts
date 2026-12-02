/** What `trek --help` prints: how to start trek, what a change can be, and its servers. */
export const HELP = `trek: step through a change, debugger-style, in your terminal or editor

Usage
  trek                        the landing page: your changes, pull requests, and branches
  trek <change>               a change's screen, its trek stepped with enter
  trek --code                 the code as it is, its ways in found by your agent
  trek --code="<trigger>"     the trek of one way in, in your words
  trek mcp                    the MCP server your agent builds treks through
  trek serve                  the server your editor's plugin starts
  trek upgrade [version]      trek and its VS Code extension, to the newest release or version

A change
  main...feature              a range in this repo
  ../api main...feature       a range in another repo; a repo alone goes along unchanged
  <pull request URL>          a pull request
  --uncommitted               with the work not yet committed

  -h, --help, help            this help
  --version                   the release this trek is
`

/** Whether trek's arguments ask for its version: --version anywhere. */
export const asksForVersion = (args: readonly string[]) => args.includes("--version")

/** Whether trek's arguments ask for its help: -h or --help anywhere, or help as the command. */
export const asksForHelp = (args: readonly string[]) =>
  args[0] === "help" || args.includes("-h") || args.includes("--help")
