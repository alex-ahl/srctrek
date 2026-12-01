import { BorderChars } from "@opentui/core"
import { type StepView, type TextPart, withoutMarkers } from "@srctrek/core"
import { SEPARATOR } from "../ui/separator"
import { fit } from "../ui/text"
import { COLOUR, type Tone, useTones } from "../ui/theme"
import { Valued, wrapValues } from "../ui/values"
import { FLAGS, flagWords } from "./flags"

// The narration's widest line, as prose reads, however wide the screen.
const NARRATION_WIDTH = 100
// Before the narration's lines, so they start just past the gutter's line, which a terminal draws
// in the middle of its column, not at the text's edge.
const INDENT = "  "

/** The sheet's rule, over the narration's lines. */
export const SHEET_CHROME = 1

/**
 * A line of the narration: before its words, a flag's mark and severity or the room under them,
 * in the flag's tone; its words and values, in its tone, the text colour when none.
 */
export type NarrationLine = Readonly<{
  mark: Readonly<{ text: string; tone: Tone }> | undefined
  parts: readonly TextPart[]
  tone: Tone | undefined
}>

/** What the narration tells of a stop: its summary, its predicted values, and its flag. */
export type Narrated = Readonly<{
  summary: string
  values?: StepView["predicted_values"] | undefined
  flag?: NonNullable<StepView["flag"]> | null | undefined
}>

const BLANK: NarrationLine = { mark: undefined, parts: [], tone: undefined }
const REST: NarrationLine = {
  mark: undefined,
  parts: [{ text: "… d: the rest", value: false }],
  tone: "dim",
}

// "⚠ likely wrong  ", before the flag's note.
const flagLead = (flag: NonNullable<Narrated["flag"]>) => `${flagWords(flag.severity)}  `

// After a blank line, the flag's note behind its mark and severity, wrapped under the note's
// first word.
function noteLines(view: Narrated, width: number): NarrationLine[] {
  const flag = view.flag ?? undefined
  if (flag === undefined) {
    return []
  }

  const { tone } = FLAGS[flag.severity]
  const lead = flagLead(flag)
  const note = wrapValues(flag.note, width - lead.length).map((parts, at) => ({
    mark: { text: at === 0 ? lead : " ".repeat(lead.length), tone },
    parts,
    tone: undefined,
  }))
  return [BLANK, ...note]
}

// "line 24  to ≈ ", dim, then the value in its tone, cut to `width`.
function valueLine(value: NonNullable<Narrated["values"]>[number], width: number): NarrationLine {
  const subject = value.role === "return" ? "returns" : value.name
  const before = `line ${String(value.line)}  ${subject} ${value.uncertain === true ? "≈?" : "≈"} `
  return {
    mark: undefined,
    parts: [
      { text: before, value: false },
      { text: fit(value.value, Math.max(1, width - before.length)), value: true },
    ],
    tone: "dim",
  }
}

// After a blank line, the predicted values under a heading that says they're predicted.
function valueLines(view: Narrated, width: number): NarrationLine[] {
  const values = view.values ?? []
  if (values.length === 0) {
    return []
  }

  const heading = { mark: undefined, parts: [{ text: "PREDICTED, IN THIS EXAMPLE", value: false }] }
  return [BLANK, { ...heading, tone: "dim" }, ...values.map((value) => valueLine(value, width))]
}

/**
 * The narration under a step's code, `width` wide, its values set apart: its summary, its predicted
 * values, then its flag's note, in at most `rows` rows. Cut to fit, the summary goes first, then
 * the values, so the flag stays; a line says where the rest is.
 */
export function narrationLines(view: Narrated, width: number, rows: number): NarrationLine[] {
  const inside = Math.min(NARRATION_WIDTH, width - INDENT.length)
  const summary = wrapValues(view.summary, inside).map((parts) => ({
    mark: undefined,
    parts,
    tone: undefined,
  }))
  const values = valueLines(view, inside)
  const note = noteLines(view, inside)
  if (summary.length + values.length + note.length <= rows) {
    return [...summary, ...values, ...note]
  }

  const kept = values.length + note.length <= rows - 1 ? [...values, ...note] : note
  const keptShown = kept.slice(0, Math.max(0, rows - 1))
  const summaryShown = summary.slice(0, Math.max(0, rows - 1 - keptShown.length))
  return [...summaryShown, REST, ...keptShown]
}

/** The rows the sheet takes: its rule, and the narration's lines, or its one line slid down. */
export const sheetRows = (lines: readonly NarrationLine[], open: boolean) =>
  SHEET_CHROME + (open ? lines.length : 1)

// The sheet's edge: a dashed rule, joined to the gutter's line down from the step's last line when
// that's in view.
const DASH = "╌"

/** The sheet's dashed rule, `width` wide, joined at its left to the step's line when `joined`. */
export function Rule({ width, joined }: { width: number; joined: boolean }) {
  const tones = useTones()
  return (
    <text fg={tones.accent}>{(joined ? "└" : DASH) + DASH.repeat(Math.max(0, width - 1))}</text>
  )
}

// Slid down: the flag's severity, if there's one, and the start of the summary.
function SlidDown({ view, width }: { view: Narrated; width: number }) {
  const tones = useTones()
  const flag = view.flag ?? undefined
  const lead = flag === undefined ? "" : flagWords(flag.severity)
  const summary = (lead === "" ? "" : SEPARATOR) + withoutMarkers(view.summary)

  return (
    <text fg={tones.dim}>
      {INDENT}
      {flag !== undefined && <span fg={tones[FLAGS[flag.severity].tone]}>{lead}</span>}
      {fit(summary, width - INDENT.length - lead.length)}
    </text>
  )
}

function NarrationText({ line }: { line: NarrationLine }) {
  const tones = useTones()
  return (
    <text fg={line.tone === undefined ? COLOUR.text : tones[line.tone]}>
      {INDENT}
      {line.mark !== undefined && <span fg={tones[line.mark.tone]}>{line.mark.text}</span>}
      <Valued line={line.parts} />
    </text>
  )
}

/**
 * The narration slid up under the code, or under the route, across the screen: a rule, then the
 * narration's lines; slid down, one line of it.
 */
export function NarrationSheet({
  view,
  lines,
  open,
  width,
  joined,
}: {
  view: Narrated
  lines: readonly NarrationLine[]
  open: boolean
  width: number
  // the gutter's line runs down from the step's last line to the rule
  joined: boolean
}) {
  return (
    <box flexDirection="column" style={{ flexShrink: 0 }}>
      <Rule width={width} joined={joined} />
      {open ? (
        lines.map((line, i) => <NarrationText key={i} line={line} />)
      ) : (
        <SlidDown view={view} width={width} />
      )}
    </box>
  )
}

/** The dashed line down from what the narration tells of, to the sheet's rule. */
export const RUN = "╎"
const RUN_BORDER = { ...BorderChars.single, vertical: RUN }

/** The dashed line on down to the sheet's rule, through whatever rows are left above it. */
export function RunOn() {
  const tones = useTones()
  return (
    <box
      style={{ flexGrow: 1 }}
      border={["left"]}
      borderColor={tones.accent}
      customBorderChars={RUN_BORDER}
    />
  )
}
