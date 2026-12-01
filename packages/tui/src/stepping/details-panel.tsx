import { type RGBA, TextAttributes } from "@opentui/core"
import { useKeyboard } from "@opentui/react"
import { useState } from "react"
import { Separated } from "../ui/separated"
import { fit } from "../ui/text"
import { COLOUR, useTones } from "../ui/theme"
import type { DetailLine, DetailPart } from "./details"
import type { Look } from "./peek"

// The lines in view: from the top, moving down so the chosen line stays a few from the bottom,
// then `beyond` lines further, read past the last line that leads somewhere.
function windowAt(count: number, chosen: number, height: number, beyond: number) {
  const latest = Math.max(0, count - height)
  const first = Math.min(Math.max(0, chosen - height + 3) + beyond, latest)
  return { first, last: first + height, latest }
}

/** The handlers the details need from the screen: go to a step, open a cited line, close. */
export type DetailsActions = Readonly<{
  // goes to a step, by id, moving the trek there
  onGo: (id: string) => void
  // opens a cited line beside the trek
  onOpen: (look: Look) => void
  onClose: () => void
}>

// The most of the body the details take, so the stop's code keeps some room over them.
const DETAILS_SHARE = 0.6

/** The rows the grown narration's lines take under the code, up to their share of it. */
export const detailsRows = (lines: readonly DetailLine[], room: number) =>
  Math.max(1, Math.min(lines.length, Math.floor(room * DETAILS_SHARE)))

type Props = {
  lines: readonly DetailLine[]
  width: number
  height: number
  // goes to a step, by id, moving the trek there
  onGo: (id: string) => void
  // opens a cited line beside the trek
  onOpen: (look: Look) => void
  onClose: () => void
  tint: RGBA | undefined
}

/**
 * A step's narration grown by its details, under the sheet's rule: ↑/↓ choose among the lines that
 * lead somewhere, and read on past the last; enter goes to the step chosen, d or esc closes.
 */
export function DetailsPanel({ lines, width, height, onGo, onOpen, onClose, tint }: Props) {
  const tones = useTones()
  const leads = lines.flatMap((line, at) =>
    line.goes === undefined && line.opens === undefined ? [] : [at],
  )
  const [chosen, setChosen] = useState(0)
  const [beyond, setBeyond] = useState(0)
  const at = leads[chosen]
  const { first, last, latest } = windowAt(lines.length, at ?? 0, height, beyond)

  // down moves to the next line that leads somewhere, past the last one it reads on
  const down = () =>
    chosen < leads.length - 1
      ? setChosen(chosen + 1)
      : setBeyond((was) => (first < latest ? was + 1 : was))
  const up = () => (beyond > 0 ? setBeyond(beyond - 1) : setChosen(Math.max(0, chosen - 1)))

  // enter goes to a step, or opens a cited line beside the trek
  const enter = (line: DetailLine | undefined) => {
    if (line?.goes !== undefined) {
      onGo(line.goes)
    } else if (line?.opens !== undefined) {
      onOpen(line.opens)
    }
  }

  useKeyboard((key) => {
    const keys = new Map<string, () => void>([
      ["escape", onClose],
      ["d", onClose],
      ["down", down],
      ["j", down],
      ["up", up],
      ["k", up],
      ["return", () => enter(lines[at ?? -1])],
    ])
    keys.get(key.name)?.()
  })

  return (
    <box flexDirection="column" style={{ flexShrink: 0, height }}>
      {lines.slice(first, last).map((line, i) => (
        <Detail key={first + i} line={line} chosen={first + i === at} width={width} tint={tint} />
      ))}
      {lines.length === 0 && <text fg={tones.dim}>no details</text>}
    </box>
  )
}

// A line's runs kept to `width`, the run that reaches the edge cut with …, any after it left out.
function cutTo(parts: readonly DetailPart[], width: number): DetailPart[] {
  return parts.reduce<{ kept: DetailPart[]; left: number }>(
    ({ kept, left }, part) => {
      const text = fit(part.text, Math.max(0, left))
      return { kept: [...kept, { ...part, text }], left: left - text.length }
    },
    { kept: [], left: width },
  ).kept
}

function Detail({
  line,
  chosen,
  width,
  tint,
}: {
  line: DetailLine
  chosen: boolean
  width: number
  tint: RGBA | undefined
}) {
  const tones = useTones()
  return (
    <box
      style={{ flexShrink: 0, ...(chosen && tint !== undefined ? { backgroundColor: tint } : {}) }}
    >
      <text fg={COLOUR.text}>
        <span fg={tones.accent}>{chosen ? "› " : "  "}</span>
        {cutTo(line.parts, width - 2).map((part, i) => (
          <span
            key={i}
            fg={part.tone === undefined ? COLOUR.text : tones[part.tone]}
            {...(part.bold === true ? { attributes: TextAttributes.BOLD } : {})}
          >
            <Separated text={part.text} />
          </span>
        ))}
      </text>
    </box>
  )
}
