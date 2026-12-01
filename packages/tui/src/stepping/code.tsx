import { BorderChars, RGBA, TextAttributes } from "@opentui/core"
import type { StepView } from "@srctrek/core"
import { useEffect, useState } from "react"
import { fit } from "../ui/text"
import { COLOUR, useTones } from "../ui/theme"
import { type CodeLine, GUTTER, type Layout, type Place, codeLines } from "./lines"
import { type Span, fittedSpans, useHighlighted } from "./highlight"
import { SEPARATOR } from "../ui/separator"
// The code's own room on a line, before predicted values beside it get any.
const MIN_CODE = 40
// A predicted value is cut here, as an editor cuts an inlay hint; details show it whole.
const MAX_VALUES = 40
// Between the code and what follows it on the line.
const GAP = "  "

/** A file's text, read again whenever the path changes; empty until read, or when it can't be. */
export function useFileText(path: string): string {
  const [text, setText] = useState("")
  useEffect(() => {
    let current = true
    Bun.file(path)
      .text()
      .then(
        (read) => current && setText(read),
        () => current && setText(""),
      )
    return () => {
      current = false
    }
  }, [path])

  return text
}

// A line's code, in its language's colours once worked out, else plain.
function CodeText({ runs }: { runs: readonly Span[] }) {
  const tones = useTones()

  return (
    <>
      {runs.map((run, i) =>
        run.italic ? (
          <span key={i} fg={tones.dim} attributes={TextAttributes.ITALIC}>
            {run.text}
          </span>
        ) : (
          <span key={i} fg={run.tone === undefined ? COLOUR.text : tones[run.tone]}>
            {run.text}
          </span>
        ),
      )}
    </>
  )
}

// How far the cursor's line moves from the step's tint toward the accent: clear on any theme,
// still quieter than the code on it.
const CURSOR_TOWARD_ACCENT = 0.22

const mixed = (from: RGBA, to: RGBA, amount: number) =>
  RGBA.fromValues(
    from.r + (to.r - from.r) * amount,
    from.g + (to.g - from.g) * amount,
    from.b + (to.b - from.b) * amount,
  )

// A line's background: the cursor's its own tint, the step's lines the step's, none elsewhere;
// without the terminal's colours, none, and the gutter's mark alone shows the cursor.
function backgroundOf(line: CodeLine, here: boolean, tint: RGBA | undefined, accent: RGBA) {
  if (tint === undefined) {
    return {}
  }

  if (here) {
    return { backgroundColor: mixed(tint, accent, CURSOR_TOWARD_ACCENT) }
  }

  return line.inStep ? { backgroundColor: tint } : {}
}

// The gutter's first column: a solid line beside the step's lines, a dashed one on down to the
// narration's rule, else the cursor's mark. On the step, the cursor shows by its own tint where
// the terminal's colours are known, so the line runs unbroken.
function markOf(line: CodeLine, here: boolean, toRule: boolean, tinted: boolean): string {
  if (here && !(line.inStep && tinted)) {
    return "›"
  }

  if (line.inStep) {
    return "┃"
  }

  return toRule ? RUN : " "
}

// Before a line's code: its mark, the line's number, and its sign.
function Gutter({
  line,
  here,
  toRule,
  tinted,
}: {
  line: CodeLine
  here: boolean
  toRule: boolean
  tinted: boolean
}) {
  const tones = useTones()
  const signTone = line.sign === "+" ? tones.good : tones.warn
  return (
    <>
      <span fg={tones.accent}>{markOf(line, here, toRule, tinted)}</span>
      <span fg={here ? COLOUR.text : tones.dim}>{String(line.number).padStart(3)}</span>
      <span fg={line.sign === "" ? tones.dim : signTone}>{` ${line.sign.padEnd(2)}`}</span>
    </>
  )
}

// n after the arrow on the line next goes in from, on a chip of its own so it can't read as
// code: the step's tint moved toward blue, a hue the stepping screen uses nowhere else, so it
// doesn't blend into the tint. The letter's in the text colour, reading on any theme; "[n]" where
// the terminal's colours aren't known.
const CHIP_WIDTH = 4
const CHIP_TOWARD_BLUE = 0.7

function NextChip({ tint }: { tint: RGBA | undefined }) {
  const tones = useTones()
  if (tint === undefined) {
    return <span fg={tones.busy}>{" [n]"}</span>
  }

  return (
    <span>
      {" "}
      <span
        bg={mixed(tint, tones.busy, CHIP_TOWARD_BLUE)}
        fg={COLOUR.text}
        attributes={TextAttributes.BOLD}
      >
        {" n "}
      </span>
    </span>
  )
}

// A line of the file: the cursor's marked in the gutter, its number in the text colour.
function Line({
  line,
  spans,
  here,
  toRule,
  width,
  tint,
}: {
  line: CodeLine
  spans: readonly Span[] | undefined
  here: boolean
  // under the step's last line, on the way down to the narration's rule
  toRule: boolean
  width: number
  tint: RGBA | undefined
}) {
  const tones = useTones()
  const arrows = line.arrows === "" ? "" : `${GAP}${line.arrows}`
  const marks = arrows.length + (line.leadsNext ? CHIP_WIDTH : 0)
  // values give way to the code, cut to what's left past its own room
  const valueRoom = Math.min(MAX_VALUES, width - GUTTER - marks - MIN_CODE - GAP.length)
  const values = line.values === "" || valueRoom < 8 ? "" : `${GAP}${fit(line.values, valueRoom)}`
  const ends = marks + values.length
  const runs = fittedSpans(
    spans ?? [{ text: line.text, tone: undefined, italic: false }],
    Math.max(1, width - GUTTER - ends),
  )
  const used = runs.reduce((total, run) => total + run.text.length, 0)

  return (
    <box
      style={{
        flexShrink: 0,
        ...backgroundOf(line, here, tint, tones.accent),
      }}
    >
      <text fg={COLOUR.text}>
        <Gutter line={line} here={here} toRule={toRule} tinted={tint !== undefined} />
        <CodeText runs={runs} />
        {line.leadsNext ? (
          <span fg={tones.accent} attributes={TextAttributes.BOLD}>
            {arrows}
          </span>
        ) : (
          <span fg={tones.dim}>{arrows}</span>
        )}
        {line.leadsNext && <NextChip tint={tint} />}
        <span fg={tones.dim} attributes={TextAttributes.ITALIC}>
          {values}
        </span>
        {" ".repeat(Math.max(0, width - GUTTER - used - ends))}
      </text>
    </box>
  )
}

// Which way the stop is, when it's scrolled out of view, and the key back to it.
function AwayNote({ view, first, last }: { view: StepView; first: number; last: number }) {
  const tones = useTones()
  const away = view.start_line < first ? "above" : view.start_line > last ? "below" : undefined
  if (away === undefined) {
    return null
  }

  const arrow = away === "above" ? "↑" : "↓"
  return <text fg={tones.dim}>{`       ${arrow} the stop is ${away}${SEPARATOR}. back to it`}</text>
}

/** Which of a file's lines show: the first and last, and how the file lays out for the cursor. */
export type Shown = Readonly<{ first: number; last: number; layout: Layout }>

// The step's file around it, the cursor marked, a line down the gutter from the step's last line
// to the narration's rule under the code.
export function Code({
  view,
  text,
  shown,
  joined,
  width,
  place,
  onLayout,
  nextFolded,
  tint,
}: {
  view: StepView
  text: string
  shown: Shown
  joined: boolean
  width: number
  // the cursor and the view's first line; none at the stop as it opens
  place: Place | undefined
  // told how the file lays out, to move the cursor within it
  onLayout: (layout: Layout) => void
  // n steps past the call it would go into, folded in the route map
  nextFolded: boolean
  tint: RGBA | undefined
}) {
  const highlighted = useHighlighted(text, view.path)
  const { first, last, layout } = shown
  const lines = codeLines(view, text, first, last).map((line) =>
    nextFolded ? { ...line, leadsNext: false } : line,
  )
  const cursor = place?.cursor ?? view.start_line

  const { lines: count, room, atStop, latest, stop } = layout
  useEffect(
    () => onLayout({ lines: count, room, atStop, latest, stop }),
    [onLayout, count, room, atStop, latest, stop],
  )

  return (
    <box flexDirection="column" style={{ flexGrow: 1 }}>
      {view.start_line < first && <AwayNote view={view} first={first} last={last} />}
      {lines.map((line) => (
        <Line
          key={line.number}
          line={line}
          spans={highlighted?.[line.number - 1]}
          here={line.number === cursor}
          toRule={joined && line.number > view.end_line}
          width={width}
          tint={tint}
        />
      ))}
      {joined && <RunOn />}
      {view.start_line > last && <AwayNote view={view} first={first} last={last} />}
    </box>
  )
}

// The gutter's dashed line from the step down to the narration's rule.
const RUN = "╎"
const RUN_BORDER = { ...BorderChars.single, vertical: RUN }

// The gutter's line on down to the narration's rule, through whatever rows the side holds open
// under a short file.
function RunOn() {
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
