import { TextAttributes } from "@opentui/core"
import type { TextPart } from "@srctrek/core"
import { fit, fitPath } from "../ui/text"
import { COLOUR, useTones } from "../ui/theme"
import { Valued, wrapValues } from "../ui/values"
import { FLAGS, flagWords } from "./flags"
import { howNext } from "./next"
import { type RouteStop, throughRepos } from "./route"
import type { Near } from "./use-stepping"
import { SEPARATOR } from "../ui/separator"

// The column's share of a terminal wide enough to spare it, between these widths; the code keeps
// at least its own line and a value beside it.
const SIDE_SHARE = 0.3
const SIDE_LEAST = 40
const SIDE_MOST = 56
const CODE_KEPT = 88
// Its line apart from the code, and the room after it.
const EDGE = 1
const GAP = 2

/** The column's width beside code `width` wide in all. */
export const sideWidth = (width: number) =>
  Math.max(SIDE_LEAST, Math.min(SIDE_MOST, Math.round(width * SIDE_SHARE), width - CODE_KEPT))

// The room for the column's text, inside its line and gap.
const roomIn = (side: number) => side - EDGE - GAP
// What a stop says, beside the code, before it's cut.
const SUMMARY_LINES = 3

// How the trek came to `here` from the stop before it: "back from", "called by", "↯ from web:".
function howBack(here: RouteStop, before: RouteStop): string {
  if (before.repo !== here.repo) {
    return `↯ from ${before.repo}:`
  }

  if (before.depth > here.depth) {
    return "back from"
  }

  return before.depth < here.depth ? "called by" : "after"
}

// A line's words and values kept to `width` characters.
function cutLine(line: readonly TextPart[], width: number): TextPart[] {
  let left = width
  return line.flatMap((part) => {
    const kept = part.text.slice(0, Math.max(0, left))
    left -= kept.length
    return kept === "" ? [] : [{ ...part, text: kept }]
  })
}

// What a stop says, its values set apart, in at most a few lines, the last ending in … where it's
// cut.
function cutSummary(summary: string, room: number): TextPart[][] {
  const lines = wrapValues(summary, room)
  if (lines.length <= SUMMARY_LINES) {
    return lines
  }

  const shown = lines.slice(0, SUMMARY_LINES)
  const last = shown.pop() ?? []
  return [...shown, [...cutLine(last, room - 1), { text: "…", value: false }]]
}

function Heading({ title, letter }: { title: string; letter: string }) {
  const tones = useTones()
  return (
    <text>
      <span fg={tones.dim}>{`${title}  `}</span>
      <span fg={tones.accent} attributes={TextAttributes.BOLD}>
        {letter}
      </span>
    </text>
  )
}

// Where a neighbouring stop is: "this file  ¦  line 40" in the stop's own file, else its path, cut
// from the left so the folder and file show, after its repo in a trek through several; from the
// end, where it's its own `from`, its path.
function PlaceLine({
  stop,
  from,
  room,
  repos,
}: {
  stop: RouteStop
  from: RouteStop
  room: number
  repos: boolean
}) {
  const tones = useTones()
  if (stop !== from && stop.repo === from.repo && stop.file === from.file) {
    return <text fg={tones.dim}>{`this file${SEPARATOR}line ${String(stop.line)}`}</text>
  }

  const repo = repos ? `${stop.repo}${SEPARATOR}` : ""
  return (
    <text>
      <span fg={tones.dim}>{repo}</span>
      <span fg={COLOUR.text}>
        {fitPath(`${stop.file}:${String(stop.line)}`, room - repo.length)}
      </span>
    </text>
  )
}

// "+ changed  ⚠ likely wrong", whichever of them the stop has.
function MarksLine({ stop }: { stop: RouteStop }) {
  const tones = useTones()
  const flag = stop.flag
  if (!stop.changed && flag === undefined) {
    return null
  }

  return (
    <text>
      <span fg={tones.good}>{stop.changed ? "+ changed" : ""}</span>
      {flag !== undefined && (
        <span fg={tones[FLAGS[flag.severity].tone]}>
          {`${stop.changed ? "  " : ""}${flagWords(flag.severity)}`}
        </span>
      )}
    </text>
  )
}

// A neighbouring stop: how it's reached and its name, where it is, then, when `full`, what it
// says; its change and flag last.
function Neighbour({
  how,
  stop,
  from,
  full,
  room,
  repos,
}: {
  how: string
  stop: RouteStop
  from: RouteStop
  full: boolean
  room: number
  // the trek goes through several repos, so the stop's is named
  repos: boolean
}) {
  const tones = useTones()
  const summary = full ? cutSummary(stop.summary, room) : []

  return (
    <>
      <text>
        <span fg={tones.dim}>{`${how} `}</span>
        <span fg={COLOUR.text} attributes={TextAttributes.BOLD}>
          {fit(stop.name, Math.max(1, room - how.length - 1))}
        </span>
      </text>
      <PlaceLine stop={stop} from={from} room={room} repos={repos} />
      {summary.map((line, i) => (
        <text key={i} fg={COLOUR.text} attributes={TextAttributes.ITALIC}>
          <Valued line={line} />
        </text>
      ))}
      <MarksLine stop={stop} />
    </>
  )
}

// "past 3 folded stops", where n steps past a folded call.
function PastLine({ near }: { near: Near }) {
  const tones = useTones()
  const past = near.next === undefined ? 0 : near.next - near.at - 1
  if (past <= 0) {
    return null
  }

  return <text fg={tones.dim}>{`past ${String(past)} folded stop${past === 1 ? "" : "s"}`}</text>
}

// Where n goes: the next stop in full, past any folded calls; nothing after the last.
function NextPart({
  route,
  near,
  room,
  repos,
}: {
  route: readonly RouteStop[]
  near: Near
  room: number
  repos: boolean
}) {
  const tones = useTones()
  const here = route[near.at]
  const after = route[near.next ?? -1]
  if (here === undefined) {
    return <text fg={tones.dim}>nothing: the trek ends here</text>
  }

  if (after === undefined) {
    return <text fg={tones.dim}>the end of the trek</text>
  }

  return (
    <>
      <Neighbour
        how={howNext(here, after)}
        stop={after}
        from={here}
        full
        room={room}
        repos={repos}
      />
      <PastLine near={near} />
    </>
  )
}

/** Beside the code: where n goes and where p goes back to, the next one in full. */
export function Side({
  route,
  near,
  width,
  overview,
}: {
  route: readonly RouteStop[]
  near: Near
  width: number
  // the overview before the first stop, which p goes back to
  overview: boolean
}) {
  const room = roomIn(width)
  const repos = throughRepos(route)
  const tones = useTones()
  const here = route[near.at]
  const before = route[near.previous ?? -1]

  return (
    <box
      flexDirection="column"
      border={["left"]}
      borderColor={tones.dim}
      style={{ width, paddingLeft: GAP, flexShrink: 0 }}
    >
      <Heading title="NEXT" letter="n" />
      <NextPart route={route} near={near} room={room} repos={repos} />
      <box style={{ marginTop: 1 }}>
        <Heading title="PREVIOUS" letter="p" />
      </box>
      {before === undefined ? (
        <text fg={tones.dim}>{overview ? "the overview" : "nothing: the trek starts here"}</text>
      ) : (
        <Neighbour
          how={here === undefined ? "the last stop," : howBack(here, before)}
          stop={before}
          from={here ?? before}
          full={false}
          room={room}
          repos={repos}
        />
      )}
    </box>
  )
}
