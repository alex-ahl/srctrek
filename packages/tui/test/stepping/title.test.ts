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
import { routeOf } from "../../src/stepping/route"
import { type StopTitle, inAnotherFile, stopTitle } from "../../src/stepping/title"

const trek = parseTrek(await Bun.file(REFUND_TREK_PATH).json(), REFUND_TREK_PATH)
const session = openSession(trek)
const route = routeOf(session)

const context: ViewContext = {
  roots: new Map(),
  own: new Map(),
  changedLines: new Map(),
  stale: new Set(),
}

function viewOf(id: string): StepView {
  const view = sessionView(stepTo(session, id), context)
  if (view.kind !== "step") {
    throw new Error(`no step view at ${id}`)
  }

  return view
}

const line = (shown: StopTitle) =>
  [shown.title, shown.count, shown.before, shown.path, shown.line, shown.after].join("")

test("names the stop's file after its count and its place in its repo", () => {
  const view = viewOf("s11")

  expect(line(stopTitle("Refunding an order", view, route, undefined, 200))).toBe(
    "Refunding an order  9 / 17 stops  ¦  api 2 of 3  ¦  src/handlers/refunds.ts:8  ¦  ⚠ 2 ahead",
  )
})

test("follows the cursor's line, and cuts the title, then the path's folders, to fit", () => {
  const view = viewOf("s11")
  const full = line(stopTitle("Refunding an order", view, route, 40, 200))

  const cut = stopTitle("Refunding an order", view, route, 40, full.length - 4)
  expect(cut.title).toBe("Refunding an …")
  expect(cut.path).toBe("src/handlers/refunds.ts")
  expect(cut.line).toBe(":40")

  const tighter = stopTitle("Refunding an order", view, route, 40, full.length - 16)
  expect(tighter.title).toBe("Refunding a…")
  expect(tighter.path).toBe("…/refunds.ts")
})

test("lights the file at a stop in another file than the one p goes back to", () => {
  const stops = [
    { repo: "web", file: "src/main.ts" },
    { repo: "web", file: "src/main.ts" },
    { repo: "api", file: "src/main.ts" },
  ]

  expect(inAnotherFile(stops, { at: 0, previous: undefined })).toBe(false)
  expect(inAnotherFile(stops, { at: 1, previous: 0 })).toBe(false)
  expect(inAnotherFile(stops, { at: 2, previous: 1 })).toBe(true)
})
