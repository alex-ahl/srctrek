import { recordedRange } from "../../schema/recorded-range"
import { type RangeHead, rangeHead } from "../../change/head"
import { type ResolvedChange, hasRange } from "../../change/resolve"
import type { Trek } from "../../schema/trek"
import { pathExists } from "../../files"
import { listTreks, loadTrekOrProblem, trekPath } from "../../treks/store"
import { trekNameFor } from "./name"
import { trekState } from "./trek-state"

// A trek covers the change when it has every changed repo at the same commits. Repos on the
// route without changes don't decide it: the agent may visit fewer of them, or more.
function covers(trek: Trek, change: ResolvedChange): boolean {
  return change.repos
    .filter(hasRange)
    .every((repo) =>
      trek.repos.some(
        (recorded) =>
          recorded.name === repo.name &&
          recorded.range === recordedRange(repo.range.baseCommit, repo.range.headCommit),
      ),
    )
}

// The trek saved at `path`, or none when it isn't valid.
async function validTrek(path: string): Promise<Trek | undefined> {
  const loaded = await loadTrekOrProblem(path)
  return "trek" in loaded ? loaded.trek : undefined
}

// A code trek of the same code: no ranges, and each repo it read at the revision it has now.
function readsSameCode(trek: Trek, change: ResolvedChange): boolean {
  const revisionNow = (name: string) => change.repos.find((repo) => repo.name === name)?.revision

  return trek.repos.every((recorded) => {
    const now = revisionNow(recorded.name)
    return recorded.range === undefined && (now === undefined || now === recorded.revision)
  })
}

// Code treks are found by name: several may cover the same code, one per trigger.
async function existingCodeTrek(root: string, change: ResolvedChange): Promise<string | undefined> {
  const name = await trekNameFor(change)
  const path = trekPath(root, name)
  if (!(await pathExists(path))) {
    return undefined
  }

  const trek = await validTrek(path)
  return trek !== undefined && readsSameCode(trek, change) ? name : undefined
}

/** The name of a saved trek of exactly this change, if there is one; invalid treks don't count. */
export async function existingTrekFor(
  root: string,
  change: ResolvedChange,
): Promise<string | undefined> {
  if (change.code !== undefined) {
    return existingCodeTrek(root, change)
  }

  for (const name of await listTreks(root)) {
    const trek = await validTrek(trekPath(root, name))
    if (trek !== undefined && covers(trek, change)) {
      return name
    }
  }

  return undefined
}

function sameHead(a: RangeHead, b: RangeHead): boolean {
  if (a.kind === "branch" && b.kind === "branch") {
    return a.name === b.name && a.uncommitted === b.uncommitted
  }

  if (a.kind !== "branch" && b.kind !== "branch") {
    return a.kind === b.kind && a.number === b.number
  }

  return false
}

// The change's heads by repo: the branch or pull request each changed repo ends at.
async function headsOf(change: ResolvedChange): Promise<{ name: string; head: RangeHead }[]> {
  const repos = change.repos.filter(hasRange)
  return Promise.all(repos.map(async (repo) => ({ name: repo.name, head: await rangeHead(repo) })))
}

// The name of the newest valid trek saved under `root` that `matches`.
async function newestTrek(
  root: string,
  matches: (trek: Trek) => Promise<boolean>,
): Promise<string | undefined> {
  const found: { name: string; trek: Trek }[] = []
  for (const name of await listTreks(root)) {
    const trek = await validTrek(trekPath(root, name))
    if (trek !== undefined && (await matches(trek))) {
      found.push({ name, trek })
    }
  }

  const newestFirst = found.sort((a, b) => b.trek.created_at.localeCompare(a.trek.created_at))
  return newestFirst[0]?.name
}

/**
 * The name of a saved trek of the same branches or pull requests as the change, built at older
 * commits and not yet done, the newest when there are several: one an agent built from its chat
 * and named itself, which the change's own name doesn't find.
 */
export async function earlierTrekFor(
  root: string,
  change: ResolvedChange,
): Promise<string | undefined> {
  const heads = change.code === undefined ? await headsOf(change) : []
  if (heads.length === 0) {
    return undefined
  }

  const hasHeads = (trek: Trek) =>
    heads.every(({ name, head }) =>
      trek.repos.some(
        (recorded) =>
          recorded.name === name && recorded.head !== undefined && sameHead(recorded.head, head),
      ),
    )

  return newestTrek(
    root,
    async (trek) => hasHeads(trek) && (await trekState(root, trek)).kind !== "done",
  )
}

/** The name of the newest saved trek of pull request `number`, whatever it was named. */
export async function pullTrekFor(root: string, number: number): Promise<string | undefined> {
  const ofPull = (trek: Trek) =>
    trek.repos.some((repo) => repo.head?.kind === "pull" && repo.head.number === number)

  return newestTrek(root, (trek) => Promise.resolve(ofPull(trek)))
}
