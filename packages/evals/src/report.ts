import { agentNumbers } from "./agent-numbers"
import type { ExpectedPlace, RouteEntry } from "./expected"
import type { LineFlag, LinkFound, Score } from "./score"

/** What an update took: how long, how many steps it carried over or redid, the agent's last line. */
export type UpdateFacts = Readonly<{
  seconds: number
  kept: number
  redo: number
  agentSummary: string
}>

/**
 * What a run took, besides the trek: how long, and what the agent said last; and, when the
 * trek was then updated, what the update took.
 */
export type RunFacts = Readonly<{
  seconds: number
  steps: number
  agentSummary: string
  log: string
  // each round trek mcp turned away, its problems
  refused: readonly (readonly string[])[]
  trek: string
  update?: UpdateFacts | undefined
}>

const LABEL_WIDTH = 8

// Each line of a section under its label, the label only on the first.
function section(label: string, lines: string[]): string[] {
  return lines.map((line, i) => (i === 0 ? label : "").padEnd(LABEL_WIDTH) + line)
}

function mark(ok: boolean): string {
  return ok ? "✓" : "✗"
}

// A name match is a judgement the reader can check; no evidence, or never getting there,
// is a miss.
function linkOk(found: LinkFound): boolean {
  return found !== "no evidence" && found !== "not reached"
}

function routeLines(route: Score["route"]): string[] {
  const order = route.inOrder ? "in order" : "out of order"
  const place = (entry: RouteEntry) => `${entry.repo} ${entry.file} ${entry.lines.join("–")}`
  const missing = route.missing.map((entry) => `✗ ${place(entry)}`)
  const skipped = route.skipped.map((entry) => `· ${place(entry)} (optional, skipped)`)

  return [`${route.found}/${route.total} reached, ${order}`, ...missing, ...skipped]
}

function linkLines(links: Score["links"]): string[] {
  const rows = links.map(({ link, found }) => ({
    ends: `${link.from.repo} ${link.from.file} → ${link.to.repo} ${link.to.file}`,
    found,
  }))
  const width = Math.max(...rows.map((row) => row.ends.length))

  return rows.map(({ ends, found }) => `${mark(linkOk(found))} ${ends.padEnd(width)}  ${found}`)
}

// "medium 1, unflagged 2": how the lines not flagged high fell short.
function shortfall(lines: readonly LineFlag[]): string {
  const counts = Map.groupBy(lines, (flag) => flag)
  counts.delete("high")

  return [...counts].map(([flag, group]) => `${flag} ${group.length}`).join(", ")
}

function bugLines(bugs: Score["bugs"]): string[] {
  return bugs.map((bug) => {
    const high = bug.lines.filter((flag) => flag === "high").length
    const rest = shortfall(bug.lines)
    const counts = rest === "" ? "" : ` (${rest})`

    return `${mark(high > 0)} high on ${high}/${bug.lines.length} lines${counts}  ${bug.summary}`
  })
}

// A place as the report names it: "web src/main.ts".
function placeName({ repo, file }: ExpectedPlace): string {
  return `${repo} ${file}`
}

// "web src/main.ts › web src/actions.ts", or "nothing" for an empty stack.
function framesName(frames: readonly ExpectedPlace[]): string {
  return frames.map(placeName).join(" › ") || "nothing"
}

function stackMiss({ checkpoint, found }: Score["stacks"][number]): string[] {
  const at = `${placeName(checkpoint.at)}:${checkpoint.at.line}`
  if (found.kind === "not in a step") {
    return [`✗ ${at}: not in a step`]
  }

  if (found.kind === "wrong") {
    const expected = framesName(checkpoint.frames)
    return [`✗ ${at}: ${found.step} under ${framesName(found.frames)}; expected ${expected}`]
  }

  return []
}

function stackLines(stacks: Score["stacks"]): string[] {
  if (stacks.length === 0) {
    return []
  }

  const asExpected = stacks.filter(({ found }) => found.kind === "as expected").length

  return [`${asExpected}/${stacks.length} as expected`, ...stacks.flatMap(stackMiss)]
}

function decoyLines(decoys: Score["decoys"]): string[] {
  return decoys.map(({ repo, steps }) => `✗ stepped into ${repo} (${steps} steps)`)
}

function flagLines({ steps, high, medium, low }: Score["flags"]): string[] {
  const flagged = high + medium + low

  return [`${flagged}/${steps} steps: ${high} high, ${medium} medium, ${low} low`]
}

// The update: what carried over, how long it took, and the agent's numbers for it.
function updateLines(update: UpdateFacts | undefined): string[] {
  if (update === undefined) {
    return []
  }

  const { kept, redo, seconds, agentSummary } = update
  const summary = `${kept} steps carried over, ${redo} redone · ${seconds} s`

  return section("Update", [summary, ...agentNumbers(agentSummary)])
}

/** The eval's report: the score, then what the run took. */
// The rounds trek mcp turned away, each with its problems: how often the agent slipped, which a
// round's cost alone no longer shows.
function refusedLines(rounds: readonly (readonly string[])[]): string[] {
  if (rounds.length === 0) {
    return ["none"]
  }

  return [
    `${String(rounds.length)} ${rounds.length === 1 ? "call" : "calls"}`,
    ...rounds.flatMap((problems) => problems.map((problem) => `  ${problem}`)),
  ]
}

export function formatReport(name: string, score: Score, facts: RunFacts): string {
  return [
    `${name} · ${facts.steps} steps · ${facts.seconds} s`,
    "",
    ...section("Route", routeLines(score.route)),
    ...section("Links", linkLines(score.links)),
    ...section("Bugs", bugLines(score.bugs)),
    ...section("Stacks", stackLines(score.stacks)),
    ...section("Decoys", decoyLines(score.decoys)),
    ...section("Flags", flagLines(score.flags)),
    ...section("Refused", refusedLines(facts.refused)),
    "",
    ...section(facts.update === undefined ? "Agent" : "Build", agentNumbers(facts.agentSummary)),
    ...updateLines(facts.update),
    ...section("Trek", [facts.trek]),
    ...section("Log", [facts.log]),
  ].join("\n")
}
