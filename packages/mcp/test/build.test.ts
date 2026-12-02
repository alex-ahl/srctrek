import { afterEach, describe, expect, test } from "bun:test"
import { realpath, writeFile } from "node:fs/promises"
import { basename, join } from "node:path"
import {
  BUILD_LOG_ENV,
  BUILD_STOPPED,
  loadProposals,
  loadTrek,
  proposalOpenedAnswer,
  proposalUnopenedAnswer,
  runGit,
} from "@srctrek/core"
import { McpTestClient } from "./support/mcp-client"
import { featureRepoIn, makeFeatureRepo } from "./support/repos"
import { commit, repoAt, tempDir } from "@srctrek/testing"

const header = {
  title: "Total",
  overview: "The total changes from 100 to 250.",
  trigger: { kind: "command", input: "import the total" },
  outcome: "total is 250",
}

function stepsFor(repo: string) {
  const s1 = {
    id: "s1",
    repo,
    file: "src/app.ts",
    start_line: 1,
    end_line: 1,
    kind: "call",
    summary: "The total is set.",
    details: "The change raises it.",
    via: null,
    predicted_values: [{ name: "total", value: "250", line: 1, role: "assignment" }],
  }
  const { predicted_values: _, ...withoutValues } = s1
  const s2 = { ...withoutValues, id: "s2", start_line: 2, end_line: 2, kind: "call", from: "s1" }
  const s2WithEvidence = {
    ...s2,
    via: { cites: [{ repo, file: "src/app.ts", line: 2 }], guessed: false },
  }

  return { s1, s2, s2WithEvidence }
}

let client: McpTestClient | undefined

afterEach(() => client?.close())

describe("building a trek over trek mcp", () => {
  test("checks steps' places and links on the way in, then saves the trek", async () => {
    const dir = await makeFeatureRepo()
    const repo = basename(dir)
    const { s1, s2, s2WithEvidence } = stepsFor(repo)
    client = new McpTestClient(dir)
    await client.initialize()
    await client.call("open_change", { args: [] })
    await client.call("start_trek", header)

    const outOfRange = await client.call("add_steps", { steps: [s1, { ...s2, end_line: 9 }] })
    // the step that passes is kept; only the one with a problem is to send again
    expect(outOfRange).toEqual({
      text: [
        "added s1; the trek has s1",
        "not added, to fix and add again:",
        `s2: ends at ${repo}/src/app.ts:9, past its last line (2)`,
      ].join("\n"),
      isError: true,
    })
    expect(await client.call("add_steps", { steps: [{ ...s2, start_line: 3 }] })).toEqual({
      text: "nothing was added:\ns2: end_line is before start_line",
      isError: true,
    })

    expect((await client.call("add_steps", { steps: [s2WithEvidence] })).text).toBe(
      "added s2; the trek has s1, s2",
    )
    const saved = await client.call("finish_trek", { name: "total" })
    // trek runs in the folder's real path; tmp is a symlink on macOS
    expect(saved.text).toBe(`saved ${join(await realpath(dir), ".srctrek/treks/total.json")}`)

    const trek = await loadTrek(join(dir, ".srctrek/treks/total.json"))
    expect(trek.steps.map((step) => [step.id, step.changed])).toEqual([
      ["s1", true],
      ["s2", false],
    ])
    expect(trek.repos[0]?.range).toMatch(/^[0-9a-f]{40}\.\.[0-9a-f]{40}$/)
  })

  test("a refused step sent again goes back where it was sent, so the trek can be saved", async () => {
    const dir = await makeFeatureRepo()
    const { s1, s2, s2WithEvidence } = stepsFor(basename(dir))
    const s3 = { ...s2WithEvidence, id: "s3", from: "s2" }
    client = new McpTestClient(dir)
    await client.initialize()
    await client.call("open_change", { args: [] })
    await client.call("start_trek", header)

    expect((await client.call("add_steps", { steps: [s1, s2, s3] })).text).toStartWith(
      "added s1, s3; the trek has s1, s3",
    )
    expect((await client.call("add_steps", { steps: [s2WithEvidence] })).text).toBe(
      "added s2; the trek has s1, s2, s3",
    )
    expect((await client.call("finish_trek", { name: "total" })).isError).toBeFalsy()
  })

  test("checks the trek as a whole when it's finished", async () => {
    const dir = await makeFeatureRepo()
    const { s1, s2WithEvidence } = stepsFor(basename(dir))
    client = new McpTestClient(dir)
    await client.initialize()
    await client.call("open_change", { args: [] })
    await client.call("start_trek", header)
    await client.call("add_steps", { steps: [s1, { ...s2WithEvidence, from: "s9" }] })

    const unfinished = await client.call("finish_trek", { name: "total" })
    expect(unfinished.isError).toBe(true)
    expect(unfinished.text).toContain("steps.1 (s2).from: comes from unknown step s9")
  })

  test("stops the build at the third rejected round", async () => {
    const dir = await makeFeatureRepo()
    const { s1 } = stepsFor(basename(dir))
    client = new McpTestClient(dir)
    await client.initialize()
    await client.call("open_change", { args: [] })
    await client.call("start_trek", header)

    const outOfRange = { ...s1, end_line: 9, predicted_values: [] }
    await client.call("add_steps", { steps: [outOfRange] })
    await client.call("add_steps", { steps: [outOfRange] })
    const third = await client.call("add_steps", { steps: [outOfRange] })

    expect(third.isError).toBe(true)
    expect(third.text).toEndWith(BUILD_STOPPED)
    expect((await client.call("add_steps", { steps: [s1] })).text).toBe(
      "no trek is started: call start_trek first",
    )
  })

  test("writes what it tells the agent into the build's log, when trek started the agent", async () => {
    const dir = await makeFeatureRepo()
    const { s1 } = stepsFor(basename(dir))
    const log = join(dir, "build.log")
    await writeFile(log, "")
    client = new McpTestClient(dir, { [BUILD_LOG_ENV]: log })
    await client.initialize()

    const repo = basename(dir)
    await client.call("open_change", { args: [] })
    const guide = await client.call("trek_guide", {})
    const read = await client.call("read_file", { repo, path: "src/app.ts", to: 1 })
    const found = await client.call("search", { repo, pattern: "total", folder: "src" })
    await client.call("start_trek", header)
    await client.call("add_steps", { steps: [s1] })
    await client.call("add_steps", { steps: [{ ...s1, id: "s9", end_line: 99 }] })

    const lines = (await Bun.file(log).text()).split("\n")
    expect(lines.slice(0, -2)).toEqual([
      "trek: srctrek's tools started",
      `trek: opened ${repo}`,
      `trek: trek_guide → ${guide.text.length} chars`,
      `trek: read_file ${repo} src/app.ts 1–1 → ${read.text.length} chars`,
      `trek: search ${repo} "total" in src → ${found.text.length} chars`,
      'trek: started "Total": add steps with add_steps',
      "trek: added s1; the trek has s1",
      "trek: nothing was added:",
    ])
    // each of a rejected round's problems on a line of its own, marked as trek mcp's
    expect(lines.at(-2)).toMatch(/^trek: .*s9/)
    expect(lines.at(-1)).toBe("")
  })

  test("keeps the draft's steps beside the build's log as they're added", async () => {
    const dir = await makeFeatureRepo()
    const { s1 } = stepsFor(basename(dir))
    const log = join(dir, "build.log")
    client = new McpTestClient(dir, { [BUILD_LOG_ENV]: log })
    await client.initialize()
    await client.call("open_change", { args: [] })
    await client.call("start_trek", header)
    await client.call("add_steps", { steps: [s1] })

    const draft: unknown = JSON.parse(await Bun.file(join(dir, "build.draft.json")).text())
    expect(draft).toEqual({
      title: "Total",
      steps: [{ id: "s1", repo: basename(dir), kind: "call", summary: s1.summary, flag: null }],
    })
  })

  test("records the triggers found in code opened with plain --code, checking their evidence", async () => {
    const dir = await makeFeatureRepo()
    const repo = basename(dir)
    client = new McpTestClient(dir)
    await client.initialize()
    await client.call("open_change", { args: ["--code"] })

    const trigger = (line: number) => ({
      kind: "command",
      name: "set the total",
      evidence: { repo, file: "src/app.ts", line },
    })

    const wrong = await client.call("record_triggers", { triggers: [trigger(9)] })
    expect(wrong).toEqual({
      text: `nothing was recorded:\nset the total: cites ${repo}/src/app.ts:9, past its last line (2)`,
      isError: true,
    })

    const recorded = await client.call("record_triggers", { triggers: [trigger(1)] })
    expect(recorded.text).toMatch(/^saved 1 triggers to .*\/\.srctrek\/triggers\/.*-code\.json$/)
  })

  test("records a repo the route leads into, for the change open, checking its evidence, and says when it can't open it", async () => {
    const dir = await makeFeatureRepo()
    const repo = basename(dir)
    client = new McpTestClient(dir)
    await client.initialize()
    await client.call("open_change", { args: ["main...feature"] })

    const proposal = (line: number) => ({
      name: "payments",
      reason: "the total is sent to the payments service",
      evidence: [{ repo, file: "src/app.ts", line }],
    })

    const wrong = await client.call("propose_repo", proposal(9))
    expect(wrong).toEqual({
      text: `nothing was proposed:\ncites ${repo}/src/app.ts:9, past its last line (2)`,
      isError: true,
    })

    const proposed = await client.call("propose_repo", proposal(1))
    expect(proposed.text).toBe(proposalUnopenedAnswer("payments", "no source was given"))
    expect(await loadProposals(dir)).toEqual([{ ...proposal(1), change: "feature" }])

    const missing = await client.call("propose_repo", { ...proposal(1), source: "../nowhere" })
    expect(missing.text).toContain("it isn't opened (no repo at ../nowhere")
  })

  test("opens a proposed repo it can find, so the trek goes on into it and records it", async () => {
    const parent = await tempDir("route-")
    const web = await featureRepoIn(join(parent, "web"))
    const payments = join(parent, "payments")
    await repoAt(payments)
    await commit(payments, "charge.ts", "export const charged = 250\n")
    client = new McpTestClient(web)
    await client.initialize()
    await client.call("open_change", { args: ["main...feature"] })
    await client.call("start_trek", header)

    const proposed = await client.call("propose_repo", {
      name: "payments",
      source: "../payments",
      reason: "the total is charged by the payments service",
      evidence: [{ repo: "web", file: "src/app.ts", line: 1 }],
    })
    const head = await runGit(payments, ["rev-parse", "HEAD"])
    const readAt = { kind: "default" as const, why: "../payments has no branch feature" }
    expect(proposed.text).toBe(proposalOpenedAnswer("payments", head.slice(0, 7), readAt))

    const read = await client.call("read_file", { repo: "payments", path: "charge.ts" })
    expect(read.text).toBe("charge.ts\n1 | export const charged = 250")

    const { s1 } = stepsFor("web")
    const charge = {
      ...s1,
      id: "s2",
      repo: "payments",
      file: "charge.ts",
      kind: "hop",
      from: "s1",
      via: {
        cites: [{ repo: "web", file: "src/app.ts", line: 1 }],
        guessed: true,
        through: "POST to payments",
      },
      predicted_values: [{ name: "charged", value: "250", line: 1, role: "assignment" }],
    }
    const added = await client.call("add_steps", { steps: [s1, charge] })
    expect(added.text).toBe("added s1, s2; the trek has s1, s2")

    const saved = await client.call("finish_trek", { name: "charge" })
    const trek = await loadTrek(saved.text.replace("saved ", ""))
    expect(trek.repos.map(({ name }) => name)).toEqual(["web", "payments"])
  })

  test("from a folder inside the repo, a nearby repo is named by the path that opens it", async () => {
    const parent = await tempDir("inside-")
    const web = await featureRepoIn(join(parent, "web"))
    const payments = join(parent, "payments")
    await repoAt(payments)
    await commit(payments, "charge.ts", "export const charged = 250\n")
    client = new McpTestClient(join(web, "src"))
    await client.initialize()

    const opened = await client.call("open_change", { args: ["main...feature"] })
    const nearby = opened.text.split("\n").at(-1)
    expect(nearby).toBe("not opened, next to this repo: ../payments")

    const proposed = await client.call("propose_repo", {
      name: "payments",
      source: "../payments",
      reason: "the total is charged by the payments service",
      evidence: [{ repo: "web", file: "src/app.ts", line: 1 }],
    })
    expect(proposed.text).toStartWith("Proposed payments and opened it")
  })

  test("opens a proposed repo on the work's branch as part of the change", async () => {
    const parent = await tempDir("work-")
    const web = await featureRepoIn(join(parent, "web"))
    const payments = await featureRepoIn(join(parent, "payments"))
    client = new McpTestClient(web)
    await client.initialize()
    await client.call("open_change", { args: ["main...feature"] })

    const proposed = await client.call("propose_repo", {
      name: "payments",
      source: "../payments",
      reason: "the total is charged by the payments service",
      evidence: [{ repo: "web", file: "src/app.ts", line: 1 }],
    })
    const head = await runGit(payments, ["rev-parse", "feature"])
    const readAt = { kind: "work-branch" as const, branch: "feature", shown: "feature" }

    expect(proposed.text).toBe(proposalOpenedAnswer("payments", head.slice(0, 7), readAt))
    expect((await client.call("diff", { repo: "payments" })).text).toBe("modified src/app.ts")
  })

  test("updates a saved trek after the change moves on: keeps what holds, redoes the rest", async () => {
    const dir = await makeFeatureRepo()
    const repo = basename(dir)
    await commit(dir, "src/pay.ts", "pay(total)\n")
    const { s1 } = stepsFor(repo)
    const s2 = {
      ...s1,
      id: "s2",
      file: "src/pay.ts",
      kind: "call",
      from: "s1",
      via: { cites: [{ repo, file: "src/pay.ts", line: 1 }], guessed: false },
      predicted_values: [],
    }
    client = new McpTestClient(dir)
    await client.initialize()
    await client.call("open_change", { args: [] })
    await client.call("start_trek", header)
    await client.call("add_steps", { steps: [s1, s2] })
    await client.call("finish_trek", { name: "total" })

    await commit(dir, "src/app.ts", "const total = 300\nexport { total }\n")
    await client.call("open_change", { args: [] })
    const updating = await client.call("update_trek", { name: "total" })
    expect(updating.text).toContain(`redo s1  ${repo} src/app.ts 1–1  The total is set.`)
    expect(updating.text).toContain("       why: src/app.ts changed")
    expect(updating.text).toContain("       was: The change raises it.")
    expect(updating.text).toContain(`keep s2  ${repo} src/pay.ts 1–1  The total is set.`)

    const redone = {
      ...s1,
      predicted_values: [{ name: "total", value: "300", line: 1, role: "assignment" }],
    }
    expect((await client.call("add_steps", { steps: [redone] })).text).toBe(
      "added s1; the trek has s1, s2",
    )
    const overview = "The total changes from 100 to 300."
    const finished = await client.call("finish_trek", { name: "total", overview })
    expect(finished.text).toStartWith("saved ")

    const trek = await loadTrek(join(dir, ".srctrek/treks/total.json"))
    const head = await runGit(dir, ["rev-parse", "HEAD"])
    expect(trek.overview).toBe(overview)
    expect(trek.title).toBe(header.title)
    expect(trek.repos[0]?.range).toEndWith(`..${head}`)
    expect(trek.steps.map((step) => step.id)).toEqual(["s1", "s2"])
  })
})
