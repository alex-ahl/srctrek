import { spawn } from "node:child_process"
import { closeSync, openSync, writeFileSync } from "node:fs"
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises"
import { pathExists } from "../../files"
import { type BuildMode, headlessBuildPrompt } from "../../prompts/texts"
import { trekPath } from "../../treks/store"
import { triggersPath } from "../triggers"
import { type BuildFiles, buildFiles } from "./files"
import { keepBuild } from "./history"

/**
 * Where the agent's trek mcp appends its own lines to the build's log, each starting
 * "trek: ", next to what the agent prints.
 */
export const BUILD_LOG_ENV = "SRCTREK_BUILD_LOG"

/** How trek mcp's lines in a build log start, telling them from the agent's own output. */
export const BUILD_LOG_PREFIX = "trek: "

/** What trek mcp writes to the log as it starts, so a check of the agent sees its tools came up. */
export const TOOLS_STARTED = "srctrek's tools started"

/** Where a background build stands: running, saved its trek, or ended without one. */
export type BuildState = "building" | "done" | "failed"

/**
 * Starts the user's agent building a trek of the change `args` names, saved as `name`, or
 * updating the one saved as `name`. The agent runs on its own, so the build goes on if trek
 * quits; its output goes to a log, and its exit code to a file when it ends.
 */
export async function startBuild(
  root: string,
  args: string[],
  name: string,
  agentCommand: string,
  mode: BuildMode = "build",
): Promise<BuildFiles> {
  const files = await buildFiles(root, name)
  await mkdir(files.dir, { recursive: true })
  await keepBuild(files, name)

  // The user's command line with the instruction as its last argument, as for asking, then
  // the agent's exit code written where buildState looks for it.
  const script = `${agentCommand} "$SRCTREK_PROMPT"; echo $? > "$SRCTREK_EXIT"`
  const env = {
    ...process.env,
    SRCTREK_PROMPT: headlessBuildPrompt(args, name, mode),
    SRCTREK_EXIT: files.exit,
    [BUILD_LOG_ENV]: files.log,
  }

  // Emptied, then opened for appending, so the agent's output and trek mcp's lines, written
  // to the same file, never overwrite each other.
  writeFileSync(files.log, "")
  const log = openSync(files.log, "a")
  const agent = spawn("sh", ["-c", script], {
    cwd: root,
    env,
    stdio: ["ignore", log, log],
    detached: true,
  })
  agent.unref()
  closeSync(log)
  // detached, the shell leads a process group of its own, which the agent it starts joins
  if (agent.pid !== undefined) {
    await writeFile(files.pid, String(agent.pid))
  }

  return files
}

/**
 * Stops the build of `name`: the shell and the agent it started, as one process group. The log
 * says it was stopped, and the build ends as failed, so it can be built again.
 */
export async function stopBuild(root: string, name: string): Promise<void> {
  const files = await buildFiles(root, name)
  const pid = Number(await readFile(files.pid, "utf8").catch(() => ""))
  if (pid > 0) {
    try {
      process.kill(-pid, "SIGTERM")
    } catch {
      // already ended
    }
  }

  await appendFile(files.log, `${BUILD_LOG_PREFIX}stopped\n`)
  await writeFile(files.exit, "stopped\n")
}

/**
 * How the build of `name` stands: done when its agent ended well having saved what it was
 * started for, a trek or, for plain --code, the code's triggers; undefined when it was never
 * started here.
 */
export async function buildState(root: string, name: string): Promise<BuildState | undefined> {
  const files = await buildFiles(root, name)
  if (!(await pathExists(files.log))) {
    return undefined
  }

  if (!(await pathExists(files.exit))) {
    return "building"
  }

  const exitCode = (await readFile(files.exit, "utf8")).trim()
  const saved =
    (await pathExists(trekPath(root, name))) || (await pathExists(triggersPath(root, name)))

  return exitCode === "0" && saved ? "done" : "failed"
}

/** The last `count` lines of the build's log; none when there is no log. */
export async function buildLogTail(root: string, name: string, count: number): Promise<string[]> {
  const files = await buildFiles(root, name)
  if (!(await pathExists(files.log))) {
    return []
  }

  const text = (await readFile(files.log, "utf8")).trimEnd()
  if (text === "") {
    return []
  }

  return text.split("\n").slice(-count)
}

/**
 * Whether the build's log says its trek was saved: trek mcp answers a saved trek with
 * "saved <path>".
 */
export async function buildSavedTrek(root: string, name: string): Promise<boolean> {
  const files = await buildFiles(root, name)
  if (!(await pathExists(files.log))) {
    return false
  }

  const lines = (await readFile(files.log, "utf8")).split("\n")

  return lines.some((line) => line.startsWith(`${BUILD_LOG_PREFIX}saved `))
}
