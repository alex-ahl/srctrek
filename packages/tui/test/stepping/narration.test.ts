import { expect, test } from "bun:test"
import { type NarrationLine, narrationLines, sheetRows } from "../../src/stepping/narration"

// The sheet 40 wide.
const WIDTH = 40

const shown = (lines: readonly NarrationLine[]) =>
  lines.map((line) => (line.mark?.text ?? "") + line.parts.map((part) => part.text).join(""))

const summary =
  "receiptEmail gets the address «ada@example.com» from checkout and the receipt it builds"
const flag = { severity: "high" as const, note: "The email has no total line at all" }

test("shows the example's values without their markers, set apart from the words", () => {
  const [first] = narrationLines({ summary: "gets «ada@x.com» here", flag: null }, WIDTH, 30)

  expect(first?.parts).toEqual([
    { text: "gets ", value: false },
    { text: "ada@x.com", value: true },
    { text: " here", value: false },
  ])
})

test("sets the flag's note after a blank line, behind its severity, wrapped under its first word", () => {
  const lines = narrationLines({ summary: "s", flag }, WIDTH, 30)

  expect(shown(lines)).toEqual([
    "s",
    "",
    "⚠ likely wrong  The email has no total",
    "                line at all",
  ])
  expect(lines.map((line) => line.mark?.tone)).toEqual([undefined, undefined, "bad", "bad"])
})

test("cut to fit, gives up the summary before the flag, and says where the rest is", () => {
  const lines = narrationLines({ summary, flag }, WIDTH, 5)

  expect(shown(lines)).toEqual([
    "receiptEmail gets the address",
    "… d: the rest",
    "",
    "⚠ likely wrong  The email has no total",
    "                line at all",
  ])
})

test("takes its rule and one line when slid down", () => {
  const lines = narrationLines({ summary, flag }, WIDTH, 30)

  expect(sheetRows(lines, true)).toBe(1 + lines.length)
  expect(sheetRows(lines, false)).toBe(2)
})
