import { recordedRange } from "../../schema/recorded-range"
import { rangeHead } from "../../change/head"
import { type ResolvedChange, type ResolvedRepo, hasRange } from "../../change/resolve"
import { PROMPT_HASH } from "../../prompts/texts"
import {
  FORMAT_VERSION,
  type Trek,
  type TrekHeader,
  type TrekStep,
  lineProblems,
} from "../../schema/trek"
import { missingLinks } from "../../schema/rules"
import { citationProblems } from "./citations"
import { type SubmittedStep, completeStep } from "./complete"

/** A trek being built: the change, its header, and the steps so far, each checked on the way in. */
export type Draft = Readonly<{
  change: ResolvedChange
  header: TrekHeader
  steps: readonly TrekStep[]
  // the trek's order: each id as first offered, refused ones too, so a step sent again goes back
  // where it was sent; an update's starts as the old trek's
  order: readonly string[]
}>

/** A draft after steps were offered: with those that passed added, by id, and the others' problems. */
export type Added = Readonly<{
  draft: Draft
  added: readonly string[]
  problems: readonly string[]
}>

export function newDraft(change: ResolvedChange, header: TrekHeader): Draft {
  return { change, header, steps: [], order: [] }
}

/** The draft over a change with more repos on its route, its steps kept. */
export function withChange(draft: Draft, change: ResolvedChange): Draft {
  return { ...draft, change }
}

// A step whose id is already in the draft replaces it, which is how a step is fixed; the order
// says where it sits.
const withStep = (steps: readonly TrekStep[], step: TrekStep): readonly TrekStep[] => [
  ...steps.filter((existing) => existing.id !== step.id),
  step,
]

// What a step's links lack where it sits among the draft's steps once it's added.
function linkProblems(draft: Draft, step: TrekStep): string[] {
  const at = orderedSteps(draft).findIndex((each) => each.id === step.id)
  return missingLinks(step, at).map((problem) => `${step.id}.${problem}`)
}

// What's wrong with a step as it's offered: its lines, else what it cites.
async function offeredProblems(change: ResolvedChange, step: SubmittedStep): Promise<string[]> {
  const lines = lineProblems(step).map((problem) => `${step.id}: ${problem}`)
  return lines.length > 0 ? lines : citationProblems(change, step)
}

/**
 * Checks the steps one by one and adds those that pass, saying what's wrong with each of the
 * others, so a slip in one step costs that step alone: its lines and citations as offered, then
 * its links where it would sit.
 */
export async function addSteps(draft: Draft, steps: SubmittedStep[]): Promise<Added> {
  const placed = { ...draft, order: withOffered(draft.order, steps) }
  const offered = await Promise.all(steps.map((step) => offeredProblems(draft.change, step)))
  const passed = steps.filter((_, at) => offered[at]?.length === 0)
  const completed = await Promise.all(passed.map((step) => completeStep(draft.change, step)))
  const all = { ...placed, steps: completed.reduce(withStep, draft.steps) }
  const links = completed.map((step) => linkProblems(all, step))
  const kept = completed.filter((_, at) => links[at]?.length === 0)

  return {
    draft: { ...placed, steps: kept.reduce(withStep, draft.steps) },
    added: kept.map((step) => step.id),
    problems: [...offered.flat(), ...links.flat()],
  }
}

// The order with the offered steps' ids it doesn't have yet after it, as offered.
const withOffered = (order: readonly string[], steps: readonly SubmittedStep[]) => [
  ...new Set([...order, ...steps.map((step) => step.id)]),
]

/** The steps in trek order. */
export function orderedSteps({ steps, order }: Draft): TrekStep[] {
  return steps.toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
}

export function stepIds(draft: Draft): string[] {
  return orderedSteps(draft).map((step) => step.id)
}

// The trek's record of a repo. The range names exact commits, since branches move on; its head
// names the branch or pull request, to compare those commits with later.
async function trekRepo(repo: ResolvedRepo): Promise<Trek["repos"][number]> {
  const { name, source, revision } = repo
  if (!hasRange(repo)) {
    return { name, source, revision }
  }

  const { baseCommit, headCommit } = repo.range
  return {
    name,
    source,
    revision,
    range: recordedRange(baseCommit, headCommit),
    head: await rangeHead(repo),
  }
}

/** The trek as the draft stands; saving validates it as a whole. */
export async function draftToTrek(draft: Draft, now = new Date()): Promise<Trek> {
  return {
    format_version: FORMAT_VERSION,
    created_at: now.toISOString(),
    prompt_hash: PROMPT_HASH,
    ...draft.header,
    author: { role: "producer", ...draft.header.author },
    repos: await Promise.all(draft.change.repos.map(trekRepo)),
    steps: orderedSteps(draft),
  }
}
