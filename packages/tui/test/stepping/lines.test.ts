import { expect, test } from "bun:test"
import { atStop, movedPlace, windowOf } from "../../src/stepping/lines"

// A step from line 40 to 60 of a file 100 lines long, too tall to end over the narration in the
// 17 lines that fit.
const tall = { start_line: 40, end_line: 60 }
const { layout } = windowOf(tall, 100, 17)

test("ends a step just over the narration, two lines after it", () => {
  expect(windowOf({ start_line: 40, end_line: 44 }, 100, 17)).toMatchObject({
    first: 30,
    last: 46,
  })
})

test("shows a step too tall for that from a few lines above its first", () => {
  expect(windowOf(tall, 100, 17)).toMatchObject({ first: 37, last: 53 })
})

test("starts at the file's first line, a step near it ending higher up", () => {
  expect(windowOf({ start_line: 3, end_line: 5 }, 100, 17)).toMatchObject({ first: 1, last: 17 })
})

test("opens with the cursor on the stop's first line", () => {
  expect(atStop(layout)).toEqual({ cursor: 40, top: 37 })
})

test("moves the cursor without moving the view, until it nears the view's edge", () => {
  expect(movedPlace(atStop(layout), 5, layout)).toEqual({ cursor: 45, top: 37 })
  expect(movedPlace(atStop(layout), 12, layout)).toEqual({ cursor: 52, top: 39 })
  expect(movedPlace(atStop(layout), -5, layout)).toEqual({ cursor: 35, top: 32 })
})

test("keeps the cursor and the view within the file", () => {
  expect(movedPlace(atStop(layout), -100, layout)).toEqual({ cursor: 1, top: 1 })
  expect(movedPlace(atStop(layout), 100, layout)).toEqual({ cursor: 100, top: 84 })
})
