import {
  type ResolvedChange,
  agentSetting,
  buildChangeTrek,
  changeFromArguments,
  type ChangeChoice,
  choiceOfArguments,
  directoryIn,
  errorText,
  findsWaysIn,
  loadSettings,
  readChangeArguments,
  SRCTREK_VERSION,
  startBuild,
  summarizeChange,
  trekStatus,
  worktreeStamp,
} from "@srctrek/core"
import { startMcpServer } from "@srctrek/mcp"
import { startServe } from "@srctrek/serve"
import { type OpenChange, startScreens } from "@srctrek/tui"
import { HELP, asksForHelp, asksForVersion } from "./help"
import { upgrade } from "./upgrade/upgrade"

// The same repos as trek's args, followed from one trigger: --code="<trigger>" for --code.
function argsForTrigger(args: string[], trigger: string): string[] {
  return [...args.filter((arg) => !arg.startsWith("--code")), `--code=${trigger}`]
}

// Starts the agent on the trek of one trigger found in the code.
async function buildTriggerTrek(
  cwd: string,
  args: string[],
  agent: string,
  change: ResolvedChange,
  trigger: string,
) {
  const { name } = await trekStatus(cwd, { ...change, code: { trigger } })
  await startBuild(cwd, argsForTrigger(args, trigger), name, agent)
}

// What trek's args open, as it stands now, with the agent as the settings name it now.
async function openChange(cwd: string, args: string[]): Promise<OpenChange> {
  const change = await changeFromArguments(cwd, args)
  const agent = agentSetting(await loadSettings()).command

  const status = () => trekStatus(cwd, change)
  const build = agent === undefined ? undefined : () => buildChangeTrek(cwd, args, change, agent)

  const summary = await summarizeChange(change)
  return {
    summary,
    status,
    build,
    buildTrigger:
      agent === undefined || !findsWaysIn(summary)
        ? undefined
        : (trigger: string) => buildTriggerTrek(cwd, args, agent, change, trigger),
  }
}

// What moves the change on while trek is open: the worktree, the repos ticked to go along, and
// the agent the settings name.
async function changeStamp(cwd: string, choice: ChangeChoice): Promise<string> {
  const agent = agentSetting(await loadSettings().catch(() => ({}))).command
  return `${await worktreeStamp(cwd, choice.repos)}\n${agent ?? ""}`
}

// With no args, the landing page; with any, the change they name, on its screen.
async function trek(args: string[]): Promise<void> {
  const cwd = process.cwd()
  const ways = {
    open: (chosen: string[]) => openChange(cwd, chosen),
    stamp: (choice: ChangeChoice) => changeStamp(cwd, choice),
  }
  const settings = await loadSettings()
  if (args.length === 0) {
    await startScreens(cwd, { kind: "landing" }, settings, ways)
    return
  }

  // a mistake in how the args are written stops trek with a message; the change itself is worked
  // out on its screen, which says it's opening meanwhile
  readChangeArguments([...args], directoryIn(cwd))
  await startScreens(cwd, { kind: "change", choice: choiceOfArguments(args) }, settings, ways)
}

// Only a built trek replaces itself: run with bun from a checkout, the running program is bun.
async function upgradeTrek(version: string | undefined): Promise<void> {
  if (!Bun.main.startsWith("/$bunfs/")) {
    throw new Error("this trek runs from a checkout: pull and build it instead")
  }

  await upgrade(version)
}

// "help", "mcp", "serve", or "upgrade" as the first word is the command: a folder by that name is
// given as ./mcp, a branch as part of a range (main...mcp).
async function run(args: string[]): Promise<void> {
  if (asksForHelp(args)) {
    process.stdout.write(HELP)
    return
  }

  if (asksForVersion(args)) {
    console.log(`trek ${SRCTREK_VERSION}`)
    return
  }

  if (args[0] === "upgrade") {
    return upgradeTrek(args[1])
  }

  if (args[0] === "serve") {
    if (process.stdin.isTTY) {
      console.error("trek serve: waiting for an editor on stdin; your editor's plugin starts it")
    }

    return startServe(process.cwd())
  }

  if (args[0] === "mcp") {
    // Started by hand, the server would sit silent waiting for a client; stderr leaves the
    // protocol on stdout alone.
    if (process.stdin.isTTY) {
      console.error("trek mcp: waiting for an MCP client on stdin; register it with your agent")
    }

    return startMcpServer(process.cwd())
  }

  return trek(args)
}

try {
  await run(process.argv.slice(2))
} catch (error) {
  console.error(`trek: ${errorText(error)}`)
  process.exit(1)
}
