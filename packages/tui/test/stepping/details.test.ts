import { expect, test } from "bun:test"
import {
  type StepView,
  type ViewContext,
  openSession,
  parseTrek,
  sessionView,
  stepTo,
} from "@srctrek/core"
import { REFUND_TREK_PATH } from "@srctrek/testing"
import { type DetailLine, detailLines } from "../../src/stepping/details"

const trek = parseTrek(await Bun.file(REFUND_TREK_PATH).json(), REFUND_TREK_PATH)

const context: ViewContext = {
  roots: new Map(),
  own: new Map(),
  changedLines: new Map(),
  stale: new Set(),
}

function viewOf(id: string): StepView {
  const view = sessionView(stepTo(openSession(trek), id), context)
  if (view.kind !== "step") {
    throw new Error(`no step view at ${id}`)
  }

  return view
}

const textOf = (line: DetailLine) => line.parts.map((part) => part.text).join("")
const noCode = () => ""

test("a step's details come first, before how it was reached", () => {
  const lines = detailLines(viewOf("s11"), 200, noCode).map(textOf)

  expect(lines[1]).toStartWith("o_1001 exists.")
  expect(lines.findIndex((line) => line.startsWith("REACHED FROM"))).toBeGreaterThan(1)
})

test("a step without details opens on how it was reached", () => {
  const lines = detailLines({ ...viewOf("s11"), details: null }, 200, noCode).map(textOf)

  expect(lines[1]).toStartWith("REACHED FROM")
})
