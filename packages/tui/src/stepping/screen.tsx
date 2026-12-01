import type { RGBA } from "@opentui/core"
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react"
import type { EndView, SessionView, StepView } from "@srctrek/core"
import { Footer, type KeyHint } from "../ui/footer"
import { HELP_HINT, type KeyGroup, OrKeysHelp, useKeysHelp } from "../ui/keys-help"
import { PADDING } from "../ui/layout"
import { fit } from "../ui/text"
import { useTones } from "../ui/theme"
import { TitleBar } from "../ui/title-bar"
import { Code, useFileText } from "./code"
import { type Layout, type Place, atStop, movedPlace, windowOf } from "./lines"
import { NarrationSheet, Rule, SHEET_CHROME, narrationLines, sheetRows } from "./narration"
import { codeIn, useCitedFiles } from "./cited"
import { asDetail, detailLines } from "./details"
import { type DetailsActions, DetailsPanel, detailsRows } from "./details-panel"
import { End, Overview } from "./ends"
import { Side, sideWidth } from "./side"
import { type Ends, type Move, type Near, type Stepping, useStepping } from "./use-stepping"
import { type Layer, LayerView, layerKeys, layerWhere, lookAt, lookedOn, useLayer } from "./layers"
import { type RouteStop, throughRepos } from "./route"
import { viewsOf } from "./route-keys"
import { type Look, calledOn, definitionsOf, nearestFirst } from "./peek"
import { openAtLine } from "../editors/editors"
import { nextText } from "./next"
import { type ReactNode, useRef, useState } from "react"
import { shifted } from "../ui/move"
import { SEPARATOR } from "../ui/separator"

type Props = {
  root: string
  // how to start the user's editor at a line, for e; none without one
  editor: string | undefined
  // the trek's saved name, and its title for the title bar
  name: string
  title: string
  onBack: () => void
  // the step's lines' background, when the terminal's colours are known
  tint: RGBA | undefined
  // the trek's overview before its first stop, where nothing showed it before stepping; else p
  // goes nowhere from the first stop
  overview: boolean
}

// Beside the code from this width.
const SIDE_FROM_WIDTH = 100
// The title bar and the footer, each a line with its rule.
const CHROME_LINES = 4
// What the details add to the narration: its widest line, as the narration's, however wide the
// screen.
const DETAILS_WIDTH = 100
// The code lines the narration leaves in view, so the stop and a little around it show.
const CODE_KEPT = 5

// The call stack on one line, newest first, where there's no room for it beside the code.
function StackLine({ view, width }: { view: StepView; width: number }) {
  const tones = useTones()
  const frames = view.stack
    .toReversed()
    .map((frame) => `${frame.hop ? "↯ " : ""}${frame.name ?? frame.file}`)
  return <text fg={tones.dim}>{fit(frames.join(" › "), width)}</text>
}

type BodyProps = {
  view: SessionView
  route: readonly RouteStop[]
  near: Near
  width: number
  height: number
  place: Place | undefined
  onLayout: (layout: Layout) => void
  // what's open over the code, drawn in its place, or over the whole width, side and all
  over: (width: number, height: number) => ReactNode
  overWhole: boolean
  tint: RGBA | undefined
  // the narration slid up under the code, else down to its heading
  narrationOpen: boolean
  // while the step's details are open, what they do; they slide up in the narration's place
  details: DetailsActions | undefined
  // where the trek starts and ends, for its end
  ends: Ends | undefined
  // the overview before the first stop, for p from it
  overview: boolean
}

function Body(props: BodyProps) {
  const { view, width, height, over, overWhole } = props
  if (view.kind === "overview") {
    return <Overview view={view} width={width} />
  }

  if (view.kind === "end") {
    return <EndBody {...props} view={view} />
  }

  return overWhole ? over(width, height) : <StepBody {...props} view={view} />
}

// After the last stop: the end, with where n and p go beside it, as at a stop.
function EndBody(props: BodyProps & { view: EndView }) {
  const { view, route, near, width, ends, tint } = props
  const side = width >= SIDE_FROM_WIDTH
  const beside = sideWidth(width)
  if (ends === undefined) {
    return null
  }

  return (
    <box flexDirection="row" style={{ flexGrow: 1 }}>
      <End
        view={view}
        route={route}
        ends={ends}
        width={side ? width - beside - 2 : width}
        tint={tint}
      />
      {side && <Side route={route} near={near} width={beside} overview={props.overview} />}
    </box>
  )
}

// Whether n steps past the call it would go into, folded in the route map.
const nextFolded = (view: StepView, route: readonly RouteStop[], near: Near) =>
  route[near.next ?? -1]?.id !== (view.moves.next?.id ?? undefined)

// What slides up under the code: the step's narration, grown by its details while they're open;
// and the rows it takes. With something drawn over the code, nothing.
function useSheet(props: BodyProps & { view: StepView }, room: number, drawn: ReactNode) {
  const { view, width, narrationOpen, details } = props
  const narrated = { summary: view.summary, flag: view.flag, values: view.predicted_values }
  const codeAt = codeIn(useCitedFiles(view))
  // the code's last row is kept for the note saying where the stop is
  const narration = narrationLines(narrated, width, room - 1 - CODE_KEPT - SHEET_CHROME)
  if (drawn !== undefined) {
    return { rows: 0, sheet: () => null }
  }

  if (details !== undefined) {
    // the narration whole, then what the details add to it
    const detailed = [
      ...narrationLines(narrated, width, Number.POSITIVE_INFINITY).map(asDetail),
      ...detailLines(view, Math.min(width - 2, DETAILS_WIDTH), codeAt),
    ]
    const rows = detailsRows(detailed, room)
    return {
      rows: SHEET_CHROME + rows,
      sheet: (joined: boolean) => (
        <box flexDirection="column" style={{ flexShrink: 0 }}>
          <Rule width={width} joined={joined} />
          <DetailsPanel
            lines={detailed}
            width={width}
            height={rows}
            tint={props.tint}
            {...details}
          />
        </box>
      ),
    }
  }

  return {
    rows: sheetRows(narration, narrationOpen),
    sheet: (joined: boolean) => (
      <NarrationSheet
        view={view}
        lines={narration}
        open={narrationOpen}
        width={width}
        joined={joined}
      />
    ),
  }
}

// A stop: its code, with where n and p go beside it, or the call stack over it when narrow; under
// them, the narration, slid up, the code ending its step just over it as the stop opens, or the
// step's details while they're open.
function StepBody(props: BodyProps & { view: StepView }) {
  const { view, route, near, width, height, place, onLayout, over, tint } = props
  const side = width >= SIDE_FROM_WIDTH
  const beside = sideWidth(width)
  const code = side ? width - beside : width
  // no room beside the code: the call stack on a line over it
  const room = side ? height : height - 1
  const drawn = over(code, room)
  const text = useFileText(view.path)
  const { rows, sheet } = useSheet(props, room, drawn)
  const shown = windowOf(view, text.split("\n").length, room - rows - 1, place?.top)
  const joined = view.end_line >= shown.first && view.end_line <= shown.last

  return (
    <box flexDirection="column" style={{ flexGrow: 1 }}>
      {!side && <StackLine view={view} width={width} />}
      <box flexDirection="row" style={{ flexGrow: 1 }}>
        {drawn ?? (
          <Code
            view={view}
            text={text}
            shown={shown}
            joined={joined}
            width={code}
            place={place}
            onLayout={onLayout}
            nextFolded={nextFolded(view, route, near)}
            tint={tint}
          />
        )}
        {side && <Side route={route} near={near} width={beside} overview={props.overview} />}
      </box>
      {sheet(joined)}
    </box>
  )
}

// The title bar's right side at a step: its repo, in a trek through several, and its file at the
// cursor's line.
function whereText(
  view: SessionView,
  cursor: number | undefined,
  route: readonly RouteStop[],
): string {
  if (view.kind !== "step") {
    return ""
  }

  const repo = throughRepos(route) ? `${view.repo}  ` : ""
  return `${repo}${view.file}:${String(cursor ?? view.start_line)}`
}

// The call made on the cursor's line, to step into; none puts into on the first not visited.
function callAt(view: SessionView | undefined, cursor: number | undefined): string | undefined {
  if (view?.kind !== "step" || cursor === undefined) {
    return undefined
  }

  return view.calls.find((call) => call.call_line === cursor)?.id
}

// "  6 / 15  ¦  api 2 of 5  ¦  ⚠ 1 ahead": the stop among them all, its place in its repo's run of
// stops, and the likely-wrong flags still to come.
function stopText(view: SessionView, route: readonly RouteStop[]): string {
  if (view.kind !== "step") {
    return ""
  }

  return `  ${String(view.number)} / ${String(view.count)}${inRepo(route, view.id)}${flagsAhead(route, view.id)}`
}

// "  ¦  api 2 of 5": the stop's place among the stops of its repo, between hops; nothing in a trek
// through one repo, where it's the stop's number again.
function inRepo(route: readonly RouteStop[], here: string): string {
  const at = route.findIndex((stop) => stop.id === here)
  const stop = route[at]
  if (stop === undefined || !throughRepos(route)) {
    return ""
  }

  const startsRun = (each: RouteStop) => each.repoChange !== undefined
  const start = route.slice(0, at + 1).findLastIndex(startsRun)
  const after = route.slice(at + 1).findIndex(startsRun)
  const end = after === -1 ? route.length : at + 1 + after
  return `${SEPARATOR}${stop.repo} ${String(at - start + 1)} of ${String(end - start)}`
}

function flagsAhead(route: readonly RouteStop[], here: string): string {
  const at = route.findIndex((stop) => stop.id === here)
  const ahead = route.slice(at + 1).filter((stop) => stop.flag?.severity === "high").length
  return ahead === 0 ? "" : `${SEPARATOR}⚠ ${String(ahead)} ahead`
}

/**
 * The cursor and the view over the file, kept within it: keys that move the cursor a line or a
 * page, `.` back to the stop; none at the stop as it opens.
 */
function useCursor(height: number) {
  const [place, setPlace] = useState<Place | undefined>(undefined)
  const layout = useRef<Layout | undefined>(undefined)
  const moveBy = (by: number) =>
    setPlace((was) => {
      const now = layout.current
      return now === undefined ? was : movedPlace(was ?? atStop(now), by, now)
    })
  const page = Math.max(1, height - 8)
  const cursorKeys = new Map<string, () => void>([
    ["j", () => moveBy(1)],
    ["down", () => moveBy(1)],
    ["k", () => moveBy(-1)],
    ["up", () => moveBy(-1)],
    ["pagedown", () => moveBy(page)],
    ["pageup", () => moveBy(-page)],
    [".", () => setPlace(undefined)],
    ["period", () => setPlace(undefined)],
  ])

  return {
    place,
    cursorKeys,
    onLayout: (now: Layout) => {
      layout.current = now
    },
    toStop: () => setPlace(undefined),
  }
}

// The footer at a stop: where n goes, back, the narration, the route, and details; ? lists the
// rest.
function stepHints(next: string, narrationOpen: boolean, back: boolean): readonly KeyHint[] {
  return [
    { key: "n", does: next },
    ...(back ? [{ key: "p", does: "back" }] : []),
    { key: "space", does: narrationOpen ? "hide" : "narration" },
    { key: "r", does: "route" },
    { key: "d", does: "details" },
    HELP_HINT,
  ]
}

// Every key at a stop, for the panel ? opens.
const STEP_GROUPS: readonly KeyGroup[] = [
  {
    title: "move",
    keys: [
      { key: "n/p", does: "next and previous stop" },
      { key: "i", does: "into the call on the cursor's line" },
      { key: "O", does: "over the stop's calls" },
      { key: "o", does: "out of the stop's function" },
      { key: "↑/↓", does: "the cursor through the stop's file" },
      { key: ".", does: "back to the stop" },
    ],
  },
  {
    title: "look",
    keys: [
      { key: "enter", does: "the step a call leads to, or where it's defined" },
      { key: "space", does: "the narration down to its heading, and back up" },
      { key: "d", does: "the stop's details" },
      { key: "D", does: "the change to the stop's file" },
      { key: "r", does: "the route map" },
      { key: "↯", does: "a hop: the next stop runs elsewhere or later, and what carries it" },
      { key: "e", does: "the cursor's line in your editor" },
    ],
  },
  { title: "leave", keys: [{ key: "q", does: "back" }] },
]

type KeyMap = ReadonlyMap<string, () => void>

// A look or the change: back to the stop, or, on a look, its line in the editor.
function asideKeys(
  layer: Layer | undefined,
  back: () => void,
  edit: (path: string, line: number) => void,
  open: (layer: Layer) => void,
): KeyMap {
  const look = layer?.kind === "look" ? layer.looks[layer.at] : undefined
  const on = (by: 1 | -1) => () => layer !== undefined && open(lookedOn(layer, by))
  return new Map([
    [".", back],
    ["period", back],
    ["escape", back],
    ["D", back],
    ["e", () => look !== undefined && edit(look.path, look.line)],
    ["right", on(1)],
    ["left", on(-1)],
  ])
}

// What a key does with `layer` open: details and the route map take their own keys, a look or
// the change its keys; at a stop, a move, a layer, or the cursor.
function keyFor(
  key: Readonly<{ name: string; shift: boolean }>,
  layer: Layer | undefined,
  maps: Readonly<{ keys: KeyMap; cursorKeys: KeyMap; asideKeys: KeyMap; move: (to: Move) => void }>,
): (() => void) | undefined {
  if (layer?.kind === "details" || layer?.kind === "route") {
    return undefined
  }

  if (layer !== undefined) {
    return maps.asideKeys.get(shifted(key))
  }

  const name = shifted(key)
  return maps.keys.get(name) ?? maps.cursorKeys.get(name)
}

type KeyContext = Readonly<{
  stepping: Stepping
  view: SessionView | undefined
  cursor: number
  open: (layer: Layer) => void
  onBack: () => void
  move: (to: Move) => void
  edit: (path: string, line: number) => void
  // a short note in the footer, until the next key
  say: (note: string) => void
}>

/** The keys at a stop: moves, the layers over the code, a look at the cursor's line, the editor. */
function stepKeys({ stepping, view, cursor, open, onBack, move, edit, say }: KeyContext) {
  const atStep = stepping.kind === "open" && view?.kind === "step" ? { stepping, view } : undefined
  return new Map<string, () => void>([
    ["q", onBack],
    ["escape", onBack],
    ...KEYS.map(([letter, to]): [string, () => void] => [letter, () => move(to)]),
    ["d", () => atStep !== undefined && open({ kind: "details" })],
    ["r", () => stepping.kind === "open" && open({ kind: "route" })],
    [
      "D",
      () =>
        void atStep?.stepping.changeAt(atStep.view).then((diff) => open({ kind: "change", diff })),
    ],
    [
      "return",
      () =>
        atStep !== undefined &&
        void placesFor(atStep, cursor).then((looks) =>
          looks.length === 0
            ? say("no definition found for a call on this line")
            : open({ kind: "look", looks, at: 0 }),
        ),
    ],
    ["e", () => atStep !== undefined && edit(atStep.view.path, cursor)],
  ])
}

type AtStep = Readonly<{ stepping: Extract<Stepping, { kind: "open" }>; view: StepView }>

/**
 * What enter shows from the cursor's line: the step a call there leads to, without stepping in;
 * else where the function it calls is defined, found by name, nearest the stop's file first.
 */
async function placesFor({ stepping, view }: AtStep, cursor: number): Promise<Look[]> {
  const call = view.calls.find((each) => each.call_line === cursor)
  if (call !== undefined) {
    return [
      {
        path: call.path,
        line: call.start_line,
        label: `${call.name ?? call.file}${SEPARATOR}i steps in`,
      },
    ]
  }

  const text = await Bun.file(view.path)
    .text()
    .catch(() => "")
  const name = calledOn(text.split("\n")[cursor - 1] ?? "")
  const dir = stepping.dirOf(view.repo)
  if (name === undefined || dir === undefined) {
    return []
  }

  const found = nearestFirst(await definitionsOf(dir, name), view.path)
  return found.map((look) => ({ ...look, label: `${look.label}${SEPARATOR}found by name` }))
}

const KEYS: readonly [string, Move][] = [
  ["n", "next"],
  ["p", "previous"],
  ["i", "into"],
  ["o", "out"],
  ["O", "over"],
]

/**
 * A trek stepped in the terminal: at a step, its file with the narration over it, its signs,
 * values, and arrows, and the call stack beside it; before the first, the overview; after the
 * last, the outcome and the flags.
 */
/** What the screen does from a stop: move the trek, go back to the stop, open the editor. */
function useActions(
  stepping: Stepping,
  place: Place | undefined,
  toStop: () => void,
  close: () => void,
  editor: string | undefined,
  overview: boolean,
) {
  const renderer = useRenderer()
  const view = stepping.kind === "open" ? stepping.view : undefined
  // a move lands on the new stop, wherever the cursor was; into takes the call on its line; back
  // from the first stop only where there's an overview to go back to
  const move = (to: Move) => {
    const first = stepping.kind === "open" && stepping.near.previous === undefined
    if (to === "previous" && first && !overview) {
      return
    }

    if (stepping.kind === "open") {
      stepping.move(to, to === "into" ? callAt(view, place?.cursor) : undefined)
      toStop()
    }
  }
  const back = () => {
    close()
    toStop()
  }
  const edit = (path: string, line: number) =>
    editor === undefined ? undefined : void openAtLine(renderer, editor, path, line)

  return {
    view,
    move,
    back,
    edit,
    cursor: place?.cursor ?? (view?.kind === "step" ? view.start_line : 1),
  }
}

// Before the first stop, n is all there is to do, and the route map.
const OVERVIEW_HINTS: readonly KeyHint[] = [
  { key: "n", does: "the first stop" },
  { key: "r", does: "route" },
  HELP_HINT,
]

// Where the trek couldn't open, back is all there is to do.
const FAILED_HINTS: readonly KeyHint[] = [{ key: "esc", does: "back" }]

// After the last stop, back to it and the route map are all there is to do.
const END_HINTS: readonly KeyHint[] = [
  { key: "p", does: "the last stop" },
  { key: "r", does: "route" },
  HELP_HINT,
]

// What the footer offers: what's open's keys, the overview's, the end's, else a stop's.
function footerKeys(
  stepping: Stepping,
  route: readonly RouteStop[],
  layer: Layer | undefined,
  view: SessionView | undefined,
  next: string,
  narrationOpen: boolean,
  // p goes somewhere from here
  back: boolean,
): readonly KeyHint[] {
  // none while the trek opens, so the line comes once, whole; only back where it couldn't
  if (stepping.kind !== "open") {
    return stepping.kind === "failed" ? FAILED_HINTS : []
  }

  if (layer !== undefined) {
    return layerKeys(layer, narrationOpen, viewsOf(route))
  }

  if (view?.kind === "overview") {
    return OVERVIEW_HINTS
  }

  return view?.kind === "end" ? END_HINTS : stepHints(next, narrationOpen, back)
}

// While the step's details are open, what they do: go to a step and back to the code, open a
// cited line beside the trek, or close.
function detailsActions(
  layer: Layer | undefined,
  opened: Extract<Stepping, { kind: "open" }> | undefined,
  open: (layer: Layer) => void,
  close: () => void,
  back: () => void,
): DetailsActions | undefined {
  if (layer?.kind !== "details" || opened === undefined) {
    return undefined
  }

  return {
    onGo: (id) => {
      opened.go(id)
      back()
    },
    onOpen: (look) => open(lookAt(look)),
    onClose: close,
  }
}

// Where the trek is in its route; nowhere until it's open.
const nearOf = (opened: Extract<Stepping, { kind: "open" }> | undefined): Near =>
  opened?.near ?? { at: -1, next: undefined, previous: undefined }

// Where n goes from a stop, in words, past folded calls.
function nextWords(opened: Extract<Stepping, { kind: "open" }> | undefined): string {
  const near = opened?.near
  return near === undefined
    ? "next"
    : nextText(opened?.route[near.at], opened?.route[near.next ?? -1])
}

// The trek's title and the stop's number; on the right, where the cursor is, or what's open.
function StepTitle({
  title,
  view,
  route,
  layer,
  cursor,
  note,
}: {
  title: string
  view: SessionView | undefined
  route: readonly RouteStop[]
  layer: Layer | undefined
  cursor: number | undefined
  // said in place of where the cursor is, until the next key
  note: string
}) {
  const tones = useTones()
  const where = note !== "" ? note : view === undefined ? "" : whereText(view, cursor, route)
  return (
    <TitleBar
      left={
        <span>
          <span>{title}</span>
          <span fg={tones.dim}>{view === undefined ? "" : stopText(view, route)}</span>
        </span>
      }
      right={(layer === undefined ? undefined : layerWhere(layer)) ?? where}
    />
  )
}

// Under the title bar: opening, why the trek couldn't open, or the trek where it is.
function Main({ stepping, children }: { stepping: Stepping; children: ReactNode }) {
  const tones = useTones()
  return (
    <box
      flexDirection="column"
      style={{
        flexGrow: 1,
        paddingTop: 1,
        paddingLeft: PADDING,
        paddingRight: PADDING,
        overflow: "hidden",
      }}
    >
      {stepping.kind === "opening" && <text fg={tones.dim}>opening…</text>}
      {stepping.kind === "failed" && <text fg={tones.bad}>{`✕ ${stepping.why}`}</text>}
      {children}
    </box>
  )
}

/**
 * A trek stepped in the terminal: at a step, its file with the narration over it, its signs,
 * values, and arrows, and the call stack beside it; before the first, the overview; after the
 * last, the outcome and the flags.
 */
export function SteppingScreen({ root, name, title, editor, onBack, tint, overview }: Props) {
  const { width, height } = useTerminalDimensions()
  const stepping = useStepping(root, name)
  const { place, cursorKeys, onLayout, toStop } = useCursor(height)
  const { layer, open, close } = useLayer()
  const { view, move, back, edit, cursor } = useActions(
    stepping,
    place,
    toStop,
    close,
    editor,
    overview,
  )

  const [note, setNote] = useState("")
  // slid down, it stays down from stop to stop
  const [narrationOpen, setNarrationOpen] = useState(true)
  const help = useKeysHelp()
  const keys = new Map([
    ...stepKeys({ stepping, view, cursor, open, onBack, move, edit, say: setNote }),
    ["space", () => setNarrationOpen((was) => !was)],
    ["?", help.show],
  ])
  useKeyboard(
    help.guard((key) => {
      setNote("")
      const aside = asideKeys(layer, back, edit, open)
      keyFor(key, layer, { keys, cursorKeys, asideKeys: aside, move })?.()
    }),
  )

  const opened = stepping.kind === "open" ? stepping : undefined
  const route = opened?.route ?? []
  const over = (code: number, room: number): ReactNode =>
    layer === undefined ||
    layer.kind === "details" ||
    opened === undefined ||
    view?.kind !== "step" ? undefined : (
      <LayerView
        layer={layer}
        view={view}
        stepping={opened}
        width={code}
        height={room}
        tint={tint}
        onWent={back}
        close={close}
        narrationOpen={narrationOpen}
        onNarration={() => setNarrationOpen((was) => !was)}
      />
    )

  return (
    <box flexDirection="column" style={{ width: "100%", height: "100%" }}>
      <StepTitle
        title={title}
        view={view}
        route={route}
        layer={layer}
        cursor={place?.cursor}
        note={note}
      />
      <Main stepping={stepping}>
        <OrKeysHelp open={help.open} groups={STEP_GROUPS}>
          {view !== undefined && (
            <Body
              view={view}
              route={route}
              near={nearOf(opened)}
              width={width - 2 * PADDING}
              height={height - CHROME_LINES - 1}
              place={place}
              onLayout={onLayout}
              over={over}
              overWhole={layer?.kind === "route"}
              tint={tint}
              narrationOpen={narrationOpen}
              ends={opened?.ends}
              overview={overview}
              details={detailsActions(layer, opened, open, close, back)}
            />
          )}
        </OrKeysHelp>
      </Main>
      <Footer
        keys={help.footer(
          footerKeys(
            stepping,
            route,
            layer,
            view,
            nextWords(opened),
            narrationOpen,
            overview || opened?.near.previous !== undefined,
          ),
        )}
      />
    </box>
  )
}
