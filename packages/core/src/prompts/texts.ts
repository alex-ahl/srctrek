import { createHash } from "node:crypto"
import proposalOpened from "../../prompts/answers/proposal_opened.md" with { type: "text" }
import proposalUnopened from "../../prompts/answers/proposal_unopened.md" with { type: "text" }
import flagBehind from "../../prompts/answers/flag_behind.md" with { type: "text" }
import flagDefault from "../../prompts/answers/flag_default.md" with { type: "text" }
import readAtDefault from "../../prompts/answers/read_at_default.md" with { type: "text" }
import readAtPinned from "../../prompts/answers/read_at_pinned.md" with { type: "text" }
import readAtTracking from "../../prompts/answers/read_at_tracking.md" with { type: "text" }
import readAtWorkBranch from "../../prompts/answers/read_at_work_branch.md" with { type: "text" }
import buildHeadless from "../../prompts/build_headless.md" with { type: "text" }
import buildStopped from "../../prompts/build_stopped.md" with { type: "text" }
import saveAs from "../../prompts/save_as.md" with { type: "text" }
import updateAs from "../../prompts/update_as.md" with { type: "text" }
import agentSaved from "../../prompts/answers/agent_saved.md" with { type: "text" }
import agentUnsaved from "../../prompts/answers/agent_unsaved.md" with { type: "text" }
import agentNoTools from "../../prompts/answers/agent_no_tools.md" with { type: "text" }
import setAgentCommand from "../../prompts/tools/set_agent_command.md" with { type: "text" }
import setupRequest from "../../prompts/setup_request.md" with { type: "text" }
import serverInstructions from "../../prompts/server_instructions.md" with { type: "text" }
import addSteps from "../../prompts/tools/add_steps.md" with { type: "text" }
import diff from "../../prompts/tools/diff.md" with { type: "text" }
import finishTrek from "../../prompts/tools/finish_trek.md" with { type: "text" }
import listFiles from "../../prompts/tools/list_files.md" with { type: "text" }
import openChange from "../../prompts/tools/open_change.md" with { type: "text" }
import proposeRepo from "../../prompts/tools/propose_repo.md" with { type: "text" }
import readFile from "../../prompts/tools/read_file.md" with { type: "text" }
import search from "../../prompts/tools/search.md" with { type: "text" }
import startTrek from "../../prompts/tools/start_trek.md" with { type: "text" }
import recordTriggers from "../../prompts/tools/record_triggers.md" with { type: "text" }
import trekGuide from "../../prompts/tools/trek_guide.md" with { type: "text" }
import updateTrek from "../../prompts/tools/update_trek.md" with { type: "text" }
import updateStarted from "../../prompts/answers/update_started.md" with { type: "text" }
import noChangeOpen from "../../prompts/answers/no_change_open.md" with { type: "text" }
import noTrekStarted from "../../prompts/answers/no_trek_started.md" with { type: "text" }
import trekStarted from "../../prompts/answers/trek_started.md" with { type: "text" }
import listingCut from "../../prompts/notes/listing_cut.md" with { type: "text" }
import linesPart from "../../prompts/notes/lines_part.md" with { type: "text" }
import matchesCut from "../../prompts/notes/matches_cut.md" with { type: "text" }
import changedFilesCut from "../../prompts/notes/changed_files_cut.md" with { type: "text" }
import patchCut from "../../prompts/notes/patch_cut.md" with { type: "text" }
import type { ReadAt } from "../change/resolve"
import type { TrekStep } from "../schema/trek"
import { GUIDE_PARTS, buildTrekPrompt, findsTriggers } from "./guide"

/** What each tool tells the agent building a trek, by tool name. */
export const TOOL_DESCRIPTIONS = {
  open_change: openChange.trim(),
  list_files: listFiles.trim(),
  read_file: readFile.trim(),
  search: search.trim(),
  diff: diff.trim(),
  start_trek: startTrek.trim(),
  add_steps: addSteps.trim(),
  finish_trek: finishTrek.trim(),
  trek_guide: trekGuide.trim(),
  record_triggers: recordTriggers.trim(),
  update_trek: updateTrek.trim(),
  propose_repo: proposeRepo.trim(),
}

/**
 * The description of the tool that saves the agent's command. Setting srctrek up doesn't change
 * how a trek is built, so it stays out of the prompt hash below.
 */
export const SET_AGENT_COMMAND = setAgentCommand.trim()

/**
 * What the user pastes into their agent's chat to have it set srctrek up; outside the prompt
 * hash, with the tool it asks for.
 */
export const SETUP_REQUEST = setupRequest.trim()

/**
 * What the agent is told once its command is saved; `tools` whether srctrek's tools started with
 * it, `overridden` when SRCTREK_AGENT wins.
 */
export function agentSavedAnswer(path: string, tools: boolean, overridden: boolean): string {
  const note = overridden
    ? " SRCTREK_AGENT is set in trek's environment, though, and overrides the saved command."
    : ""

  return fill(agentSaved, { path, tools: tools ? "" : ` ${agentNoTools.trim()}`, overridden: note })
}

/** What the agent is told when its command didn't start and answer. */
export function agentUnsavedAnswer(problem: string): string {
  return fill(agentUnsaved, { problem })
}

/** What an agent is told about the server when it connects. */
export const SERVER_INSTRUCTIONS = serverInstructions.trim()

/** Whether a build makes a new trek, or updates the saved one the change has moved on from. */
export type BuildMode = "build" | "update"

// What the agent does with the trek at the end: save it as `name`, or update the one saved
// as `name`; finding triggers saves no trek.
function closing(args: string[], name: string, mode: BuildMode): string {
  if (findsTriggers(args)) {
    return ""
  }

  return `\n\n${fill(mode === "update" ? updateAs : saveAs, { name })}`
}

/**
 * The instruction for an agent working with no one to ask: the guide for `args`, and, when it
 * builds or updates a trek rather than finding triggers, the name to save it as.
 */
export function headlessBuildPrompt(
  args: string[],
  name: string,
  mode: BuildMode = "build",
): string {
  return fill(buildHeadless, { guide: `${buildTrekPrompt(args)}${closing(args, name, mode)}` })
}

/** A step of a trek being updated, as the agent is shown it: with why, when it's to redo. */
export type UpdateStep = Readonly<{ step: TrekStep; why?: string | undefined }>

// "keep s3  web src/actions.ts 8–12  The action calls requestRefund.", and for a step to redo,
// why and what it said before, indented below.
function updateStepText({ step, why }: UpdateStep): string {
  const where = `${step.repo} ${step.file} ${step.start_line}–${step.end_line}`
  const line = `${why === undefined ? "keep" : "redo"} ${step.id}  ${where}  ${step.summary}`

  return why === undefined
    ? line
    : [line, `       why: ${why}`, `       was: ${step.details}`].join("\n")
}

/**
 * What the agent is told when it starts updating a trek: the whole trek, compactly, each step
 * marked kept or to redo, so it knows the route without reading the repos again.
 */
export function updateStartedAnswer(name: string, steps: readonly UpdateStep[]): string {
  return fill(updateStarted, { name, steps: steps.map(updateStepText).join("\n") })
}

/** What the agent is told when its third rejected round ends the build. */
export const BUILD_STOPPED = buildStopped.trim()

// A template with each {{key}} replaced by its value.
function fill(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{{${key}}}`, value),
    template.trim(),
  )
}

function readAtText(revision: string, readAt: ReadAt): string {
  if (readAt.kind === "work-branch") {
    const { branch, shown } = readAt
    return fill(shown === branch ? readAtWorkBranch : readAtTracking, { branch, shown })
  }

  if (readAt.kind === "pinned") {
    return fill(readAtPinned, { revision: readAt.revision })
  }

  return fill(readAtDefault, { revision, why: readAt.why })
}

// What the agent must flag on the hop into the repo when how it was read is in doubt.
function flagText(name: string, readAt: ReadAt): string[] {
  if (readAt.kind === "default") {
    return [fill(flagDefault, { name, why: readAt.why })]
  }

  if (readAt.kind === "work-branch" && readAt.behind !== undefined) {
    const { commits, upstream } = readAt.behind
    return [fill(flagBehind, { name, branch: readAt.branch, commits: String(commits), upstream })]
  }

  return []
}

/**
 * What the agent is told when the repo it proposed is opened, so the trek can go on into it:
 * what it was read at, and what to flag when that's in doubt.
 */
export function proposalOpenedAnswer(name: string, revision: string, readAt: ReadAt): string {
  const opened = fill(proposalOpened, { name, read_at: readAtText(revision, readAt) })

  return [opened, ...flagText(name, readAt)].join("\n\n")
}

/** What the agent is told when the repo it proposed can't be opened: no source, or a failure. */
export function proposalUnopenedAnswer(name: string, reason: string): string {
  return fill(proposalUnopened, { name, reason })
}

/** What the agent is told when it calls a tool that needs a change, or a trek, open first. */
export const NO_CHANGE_OPEN = noChangeOpen.trim()
export const NO_TREK_STARTED = noTrekStarted.trim()

/** What the agent is told once its trek is started, and where to go next. */
export function trekStartedAnswer(title: string): string {
  return fill(trekStarted, { title })
}

/**
 * The notes on a tool's answer that was cut short, each saying how to reach the rest: a folder's
 * listing, search matches, changed files.
 */
export const CUT_NOTES = {
  listing: listingCut.trim(),
  matches: matchesCut.trim(),
  changedFiles: changedFilesCut.trim(),
}

/** The note on a file read in part: which lines these are, and how to read others. */
export function linesPartNote(from: number, to: number, total: number): string {
  return fill(linesPart, { from: String(from), to: String(to), total: String(total) })
}

/** The note on a patch whose end was cut. */
export function patchCutNote(lines: number): string {
  return fill(patchCut, { lines: String(lines) })
}

/** Which prompts built a trek: a short hash of them all, recorded on every trek. */
export const PROMPT_HASH = createHash("sha256")
  .update(
    JSON.stringify({
      buildHeadless,
      buildStopped,
      proposalOpened,
      updateStarted,
      proposalUnopened,
      readAtWorkBranch,
      readAtTracking,
      readAtPinned,
      readAtDefault,
      flagDefault,
      flagBehind,
      saveAs,
      updateAs,
      noChangeOpen,
      noTrekStarted,
      trekStarted,
      listingCut,
      linesPart,
      matchesCut,
      changedFilesCut,
      patchCut,
      GUIDE_PARTS,
      SERVER_INSTRUCTIONS,
      TOOL_DESCRIPTIONS,
    }),
  )
  .digest("hex")
  .slice(0, 12)
