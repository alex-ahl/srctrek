import { type RGBA, TextAttributes } from "@opentui/core"
import { fit } from "../ui/text"
import { COLOUR, useTones } from "../ui/theme"
import type { RouteStop } from "./route"
import { RunOn } from "./narration"
import { type Where, edgeOf, markOf, windowOf } from "./route-tree"

function LaneRow({
  stop,
  at,
  lane,
  column,
  where,
  chosen,
  edge,
  tint,
}: {
  stop: RouteStop
  at: number
  lane: number
  column: number
  where: Where
  chosen: boolean
  // before the row, the chosen one's line down to the narration
  edge: string
  tint: RGBA | undefined
}) {
  const tones = useTones()
  const here = at === where.here
  return (
    <box
      style={{ flexShrink: 0, ...(chosen && tint !== undefined ? { backgroundColor: tint } : {}) }}
    >
      <text fg={COLOUR.text}>
        <span fg={tones.accent}>{edge}</span>
        {" ".repeat(column * lane)}
        <span fg={tones.accent} attributes={TextAttributes.BOLD}>
          {markOf(stop, at, where)}
        </span>
        <span fg={tones.dim}>{`${String(stop.number).padStart(2)}  `}</span>
        <span
          fg={stop.visited && !here ? tones.dim : COLOUR.text}
          {...(here ? { attributes: TextAttributes.BOLD } : {})}
        >
          {fit(stop.name, Math.max(4, column - 6))}
        </span>
      </text>
    </box>
  )
}

/**
 * The stops shown in the order they run, each in its repo's column under the repo's name; a line
 * from the chosen one down to the narration under the route.
 */
export function RepoLanes({
  route,
  shown,
  chosen,
  where,
  width,
  height,
  tint,
}: {
  route: readonly RouteStop[]
  shown: readonly number[]
  chosen: number
  where: Where
  width: number
  height: number
  tint: RGBA | undefined
}) {
  const repos = [...new Set(route.map((stop) => stop.repo))]
  // the line's column first, then the repos'
  const column = Math.max(16, Math.floor((width - 1) / Math.max(1, repos.length)))
  const rows = height - 2
  const { first, last } = windowOf(shown.length, Math.max(0, shown.indexOf(chosen)), rows)
  const lanes = shown.slice(first, last)
  const chosenRow = lanes.indexOf(chosen)

  return (
    <box flexDirection="column" style={{ width, flexShrink: 0, flexGrow: 1 }}>
      <text attributes={TextAttributes.BOLD}>
        {` ${repos.map((repo) => fit(`  ${repo}`, column).padEnd(column)).join("")}`}
      </text>
      <text> </text>
      {lanes.map((index, row) => {
        const stop = route[index]
        return stop === undefined ? null : (
          <LaneRow
            key={stop.id}
            stop={stop}
            at={index}
            lane={repos.indexOf(stop.repo)}
            column={column}
            where={where}
            chosen={index === chosen}
            edge={edgeOf(row, chosenRow)}
            tint={tint}
          />
        )
      })}
      {chosenRow >= 0 && <RunOn />}
    </box>
  )
}
