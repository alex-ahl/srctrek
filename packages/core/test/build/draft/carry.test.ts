import { describe, expect, test } from "bun:test"
import {
  type ResolvedChange,
  type SubmittedStep,
  type Trek,
  addSteps,
  carryOver,
  draftToTrek,
  newDraft,
  stepIds,
} from "../../../src/index"
import { changeOf, commit, makeBranchRepo } from "@srctrek/testing"

const header = {
  title: "t",
  overview: "o",
  trigger: { kind: "command" as const, input: "i" },
  outcome: "x",
  sources: [],
  author: { model: "m" },
}

// Two steps: s1 in total.ts, s2 in pay.ts, citing total.ts as where it came from.
function stepsOf(change: ResolvedChange): [SubmittedStep, SubmittedStep] {
  const repo = change.repos[0]?.name ?? ""
  const s1: SubmittedStep = {
    id: "s1",
    repo,
    file: "total.ts",
    start_line: 1,
    end_line: 1,
    kind: "call",
    summary: "s",
    details: "d",
    via: null,
  }
  const s2: SubmittedStep = {
    ...s1,
    id: "s2",
    file: "pay.ts",
    kind: "call",
    from: "s1",
    via: { cites: [{ repo, file: "total.ts", line: 1 }], guessed: false },
  }

  return [s1, s2]
}

async function trekOf(change: ResolvedChange): Promise<Trek> {
  const { draft, problems } = await addSteps(newDraft(change, header), stepsOf(change))
  expect(problems).toEqual([])

  return draftToTrek(draft)
}

async function repoWithTrek() {
  const dir = await makeBranchRepo()
  await commit(dir, "total.ts", "export const total = 250\n")
  await commit(dir, "pay.ts", "pay(total)\n")
  return { dir, trek: await trekOf(await changeOf(dir)) }
}

describe("carryOver", () => {
  test("keeps every step whose files are unchanged, at the new commits", async () => {
    const { dir, trek } = await repoWithTrek()
    await commit(dir, "README.md", "more docs\n")
    const change = await changeOf(dir)

    const { draft, redo } = await carryOver(trek, change)

    expect(redo).toEqual([])
    expect(stepIds(draft)).toEqual(["s1", "s2"])
    expect((await draftToTrek(draft)).repos[0]?.revision).toBe(change.repos[0]?.revision)
    expect(draft.header.title).toBe("t")
  })

  test("redoes a step whose file changed, and one citing a file that changed", async () => {
    const { dir, trek } = await repoWithTrek()
    await commit(dir, "total.ts", "export const total = 300\n")

    const { draft, redo } = await carryOver(trek, await changeOf(dir))

    expect(stepIds(draft)).toEqual([])
    expect(redo.map(({ step, why }) => [step.id, why])).toEqual([
      ["s1", "total.ts changed"],
      ["s2", "it cites total.ts, which changed"],
    ])
  })

  test("puts redone steps back where they were, and a new step after them", async () => {
    const { dir, trek } = await repoWithTrek()
    await commit(dir, "total.ts", "export const total = 300\n")
    const change = await changeOf(dir)
    const { draft } = await carryOver(trek, change)
    const [s1, s2] = stepsOf(change)
    const s3 = { ...s2, id: "s3", from: "s2" }

    const { draft: redone, problems } = await addSteps(draft, [s3, s2, s1])

    expect(problems).toEqual([])
    expect(stepIds(redone)).toEqual(["s1", "s2", "s3"])
  })

  test("redoes a step in a repo that isn't open any more", async () => {
    const { dir, trek } = await repoWithTrek()
    const elsewhere = {
      ...trek,
      steps: trek.steps.map((step) => ({ ...step, repo: "payments" })),
    }

    const { redo } = await carryOver(elsewhere, await changeOf(dir))

    expect(redo[0]?.why).toBe("payments isn't open; propose it again to bring this step back")
  })
})
