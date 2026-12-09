import { useTerminalDimensions } from "@opentui/react"
import type { SessionView, StepView } from "@srctrek/core"
import { SEPARATOR } from "../ui/separator"
import { count, fit, fitPath } from "../ui/text"
import { COLOUR, useTones } from "../ui/theme"
import { TitleBar, titleRoom } from "../ui/title-bar"
import { type Layer, layerWhere } from "./layers"
import { type RouteStop, throughRepos } from "./route"
import type { Near } from "./use-stepping"

// Between the title bar's left and its right.
const GAP = 2

// The fewest characters of the trek's title kept as the bar is cut to fit, before the path is cut.
const TITLE_KEPT = 12

/**
 * The title bar's parts at a stop: "Pay", "  2 / 5 stops", "  ¦  api 2 of 5  ¦  ", "src/pay.ts",
 * ":8", "  ¦  ⚠ 1 ahead"; the title, then the path, cut to fit `room`.
 */
export type StopTitle = Readonly<{
  title: string
  count: string
  before: string
  path: string
  line: string
  after: string
}>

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
 * "Pay  2 / 5 stops  ¦  api 2 of 5  ¦  src/pay.ts:8  ¦  ⚠ 1 ahead": the stop among them all, a
 * context step taking the number of the step it explains; its place in its repo's run of stops;
 * its file at the cursor's line; and the likely-wrong flags still to come.
 */
export function stopTitle(
  title: string,
  view: StepView,
  route: readonly RouteStop[],
  cursor: number | undefined,
  room: number,
): StopTitle {
  const parts = {
    count: `  ${String(view.number)} / ${count(view.count, "stop")}`,
    before: `${inRepo(route, view.id)}${SEPARATOR}`,
    line: `:${String(cursor ?? view.start_line)}`,
    after: flagsAhead(route, view.id),
  }
  const fixed = Object.values(parts).join("").length
  const shownTitle = fit(title, Math.max(TITLE_KEPT, room - fixed - view.file.length))
  const path = fitPath(view.file, Math.max(1, room - fixed - shownTitle.length))

  return { title: shownTitle, path, ...parts }
}

/** Whether the stop is in another file than the one p goes back to, in its repo or another. */
export function inAnotherFile(
  route: readonly Pick<RouteStop, "repo" | "file">[],
  near: Pick<Near, "at" | "previous">,
): boolean {
  const here = route[near.at]
  const before = route[near.previous ?? -1]
  if (here === undefined || before === undefined) {
    return false
  }

  return here.repo !== before.repo || here.file !== before.file
}

/**
 * The stepping screen's title bar: the trek's title, and at a stop where it is, its file lit when
 * it's another than the last stop's; on the right, what's open over the stop, or a note until the
 * next key.
 */
export function StepTitle({
  title,
  view,
  route,
  near,
  layer,
  cursor,
  note,
}: {
  title: string
  view: SessionView | undefined
  route: readonly RouteStop[]
  near: Near
  layer: Layer | undefined
  cursor: number | undefined
  note: string
}) {
  const tones = useTones()
  const { width } = useTerminalDimensions()
  const right = (layer === undefined ? undefined : layerWhere(layer)) ?? note
  if (view?.kind !== "step") {
    return <TitleBar left={<span>{title}</span>} right={right} />
  }

  const room = titleRoom(width) - (right === "" ? 0 : right.length + GAP)
  const shown = stopTitle(title, view, route, cursor, room)
  return (
    <TitleBar
      left={
        <span>
          <span>{shown.title}</span>
          <span fg={tones.dim}>{`${shown.count}${shown.before}`}</span>
          <span fg={inAnotherFile(route, near) ? tones.accent : COLOUR.text}>{shown.path}</span>
          <span fg={tones.dim}>{`${shown.line}${shown.after}`}</span>
        </span>
      }
      right={right}
    />
  )
}
