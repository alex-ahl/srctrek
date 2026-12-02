import type { TriggerTrek } from "@srctrek/core"
import type { KeyHint } from "../ui/footer"
import { HELP_HINT, type KeyGroup } from "../ui/keys-help"
import { fit } from "../ui/text"
import { COLOUR, useTones } from "../ui/theme"
import { type Ask, BUILD_VERBS, canStep } from "./keys"
import { statusBlock } from "./status-block"

/**
 * What the code's ways in offer: step one's trek, build it, stop its build, read its builds, or
 * follow a trigger the user names.
 */
export type WaysInActions = Readonly<{
  stepTrek: (name: string) => void
  buildTrigger: (trigger: string) => Promise<void>
  stop: (name: string) => Promise<void>
  builds: (name: string) => void
  follow: (trigger: string) => void
}>

/** A row of the list: a way in, by its trigger's name, or the row that asks for another. */
export type WayRow = Readonly<{ kind: "way"; way: TriggerTrek }> | Readonly<{ kind: "follow" }>

/** The ways in, then the row to follow a trigger the user names. */
export const wayRows = (ways: readonly TriggerTrek[]): WayRow[] => [
  ...ways.map((way): WayRow => ({ kind: "way", way })),
  { kind: "follow" },
]

/** A row's key, its trigger's name, which keeps it selected as the list is read again. */
export const wayKey = (row: WayRow) => (row.kind === "way" ? row.way.trigger.name : "")

// The name column's least width; it grows to the longest name where the line has room, so names
// that start alike aren't cut to the same words.
const NAME_WIDTH = 24
// the marker and the state's symbol, before the name
const LEAD = 4

const whereOf = ({ evidence }: TriggerTrek["trigger"]) =>
  `${evidence.file}:${String(evidence.line)}`

// The name column, so where each is found lines up: as wide as the longest name and a gap, where
// the longest place still fits beside it.
function nameColumn(rows: readonly WayRow[], width: number): number {
  const triggers = rows.flatMap((row) => (row.kind === "way" ? [row.way.trigger] : []))
  const longest = (texts: readonly string[]) => Math.max(0, ...texts.map((text) => text.length))
  const names = longest(triggers.map((trigger) => trigger.name)) + 2
  const room = width - LEAD - longest(triggers.map(whereOf))

  return Math.max(NAME_WIDTH, Math.min(names, room))
}

function WayLine(props: { row: WayRow; selected: boolean; width: number; nameWidth: number }) {
  const { row, selected, width, nameWidth } = props
  const tones = useTones()
  const marker = selected ? "› " : "  "
  if (row.kind === "follow") {
    return <text fg={tones.dim}>{`${marker}  follow a trigger…`}</text>
  }

  const { trigger, trek } = row.way
  const { symbol, tone } = statusBlock(trek, false)
  return (
    <text fg={COLOUR.text}>
      {marker}
      <span fg={tones[tone]}>{`${symbol} `}</span>
      {fit(trigger.name, nameWidth - 2).padEnd(nameWidth)}
      <span fg={tones.dim}>{fit(whereOf(trigger), width - nameWidth - LEAD)}</span>
    </text>
  )
}

/** The code's ways in, each with its trek's state and where it's found, the selected one marked. */
export function WaysIn(props: { rows: readonly WayRow[]; selected: number; width: number }) {
  const { rows, selected, width } = props
  const names = nameColumn(rows, width)
  return (
    <box flexDirection="column">
      {rows.map((row, i) => (
        <WayLine
          key={wayKey(row)}
          row={row}
          selected={i === selected}
          width={width}
          nameWidth={names}
        />
      ))}
    </box>
  )
}

/** What the ways in's keys need: the row selected, the actions, and how to run, ask, and find. */
export type WaysContext = Readonly<{
  row: WayRow | undefined
  actions: WaysInActions
  // finds the ways in again, and with them gone the way to build a way in's trek: both need an
  // agent, so absent when none is set
  find: (() => Promise<void>) | undefined
  run: (work: Promise<void>) => void
  ask: (ask: Ask) => void
}>

const FOLLOW: Omit<Ask, "answer"> = {
  question: "Follow:",
  hint: "a trigger in your words: a refund request, the nightly import",
}

function rowHints({ row, find }: WaysContext): KeyHint[] {
  if (row?.kind === "follow") {
    return [{ key: "enter", does: "follow one" }]
  }

  const trek = row?.way.trek
  const verb = trek === undefined ? undefined : BUILD_VERBS[trek.kind]
  return [
    ...(trek !== undefined && canStep(trek) ? [{ key: "enter", does: "step its trek" }] : []),
    ...(verb === undefined || find === undefined ? [] : [{ key: "b", does: verb }]),
    ...(trek === undefined ? [] : buildHints(trek)),
  ]
}

// A trek with builds to read: any but one never built, or with nothing to trek.
const wasBuilt = (trek: TriggerTrek["trek"]) => trek.kind !== "missing" && trek.kind !== "empty"

// What acts on a way in's builds: stop the one running, read them all.
const buildHints = (trek: TriggerTrek["trek"]): KeyHint[] => [
  ...(trek.kind === "building" ? [{ key: "x", does: "stop" }] : []),
  ...(wasBuilt(trek) ? [{ key: "l", does: "builds" }] : []),
]

const findHints = ({ find }: WaysContext): KeyHint[] =>
  find === undefined ? [] : [{ key: "B", does: "find ways in again" }]

/** The footer: what enter and b do to the selected row, then B. */
export const waysHints = (context: WaysContext): KeyHint[] => [
  ...rowHints(context),
  ...findHints(context),
  HELP_HINT,
]

/** Every key of the ways in, for the panel ? opens. */
export const waysGroups = (context: WaysContext): KeyGroup[] => [
  {
    title: "the selected way in",
    keys: [...rowHints(context), { key: "↑/↓", does: "choose a way in (also j/k)" }],
  },
  { title: "the code", keys: findHints(context) },
  { title: "leave", keys: [{ key: "esc", does: "back" }] },
]

// Enter: follow a trigger the user names, or step a way in's trek once there is one.
function enterKey({ row, actions, ask }: WaysContext) {
  if (row?.kind === "follow") {
    ask({ ...FOLLOW, answer: actions.follow })
    return
  }

  if (row !== undefined && canStep(row.way.trek)) {
    actions.stepTrek(row.way.trek.name)
  }
}

// b builds the selected way in's trek, where its state can be built from.
function buildKey({ row, actions, find, run }: WaysContext) {
  const builds = row?.kind === "way" && BUILD_VERBS[row.way.trek.kind] !== undefined
  if (builds && find !== undefined) {
    run(actions.buildTrigger(row.way.trigger.name))
  }
}

/** What the ways in's keys do; moving the selection is the screen's. */
export function waysKeys(context: WaysContext): ReadonlyMap<string, () => void> {
  const { row, actions, find, run } = context
  const trek = row?.kind === "way" ? row.way.trek : undefined
  return new Map([
    ["return", () => enterKey(context)],
    ["b", () => buildKey(context)],
    ["x", () => trek?.kind === "building" && run(actions.stop(trek.name))],
    ["l", () => trek !== undefined && wasBuilt(trek) && actions.builds(trek.name)],
    ["B", () => find !== undefined && run(find())],
  ])
}
