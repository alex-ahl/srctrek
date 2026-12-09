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
import { type StopTitle, inAnotherFile, rightOf, stopTitle } from "../../src/stepping/title"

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

const leftOf = (shown: StopTitle) =>
  [shown.title, ...(shown.repo === "" ? [] : [shown.repo]), `${shown.folder}${shown.name}`].join(
    " › ",
  )

const TITLE = "Refunding an order"

test("names the trek, the stop's repo and file on the left, how far along on the right", () => {
  const shown = stopTitle(TITLE, viewOf("s11"), route, 200)

  expect(leftOf(shown)).toBe("Refunding an order › api › src/handlers/refunds.ts")
  expect(rightOf(shown)).toBe("⚠ 2 ahead  ¦  api 2 of 3  ¦  9 / 17 stops")
})

test("short of room, drops the stop's place in its repo, then cuts the title, then the folders", () => {
  const view = viewOf("s11")
  const steps = " › api › ".length
  const right = rightOf({ ahead: "⚠ 2 ahead", inRepo: "", count: "9 / 17 stops" })
  const room = (left: number) => right.length + 2 + steps + left

  const dropped = stopTitle(TITLE, view, route, room(36))
  expect(dropped.inRepo).toBe("")
  expect(dropped.title).toBe("Refunding an…")
  expect(`${dropped.folder}${dropped.name}`).toBe("src/handlers/refunds.ts")

  const tight = stopTitle(TITLE, view, route, room(24))
  expect(tight.title).toBe("Refunding a…")
  expect(`${tight.folder}${tight.name}`).toBe("…/refunds.ts")
})

test("leaves the left the room what's open over the stop takes on the right", () => {
  const over = "the route  ¦  r close"
  const shown = stopTitle(
    TITLE,
    viewOf("s11"),
    route,
    over.length + 2 + " › api › ".length + 36,
    over,
  )

  expect(shown.title).toBe("Refunding an…")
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
