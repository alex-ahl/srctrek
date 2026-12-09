import { TextAttributes } from "@opentui/core"
import { useTerminalDimensions } from "@opentui/react"
import type { SessionView, StepView } from "@srctrek/core"
import { SEPARATOR } from "../ui/separator"
import { count, fit, fitPath } from "../ui/text"
import { COLOUR, useTones } from "../ui/theme"
import { STEP, TitleBar, titleRoom } from "../ui/title-bar"
import { type Layer, layerWhere } from "./layers"
import { type RouteStop, throughRepos } from "./route"
import type { Near } from "./use-stepping"

// Between the title bar's left and its right.
const GAP = 2

// The fewest characters of the trek's title kept as the bar is cut to fit, before the path is cut.
const TITLE_KEPT = 12

/**
 * The title bar at a stop, cut to fit: on the left the trek's title, the stop's repo in a trek
 * through several, and its file's folder and name; on the right the likely-wrong flags still
 * ahead, the stop's place in its repo's run of stops, and its count. Empty parts are left out.
 */
export type StopTitle = Readonly<{
  title: string
  repo: string
  folder: string
  name: string
  ahead: string
  inRepo: string
  count: string
}>

// "api 2 of 5": the stop's place among the stops of its repo, between hops; nothing in a trek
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
  return `${stop.repo} ${String(at - start + 1)} of ${String(end - start)}`
}

function flagsAhead(route: readonly RouteStop[], here: string): string {
  const at = route.findIndex((stop) => stop.id === here)
  const ahead = route.slice(at + 1).filter((stop) => stop.flag?.severity === "high").length
  return ahead === 0 ? "" : `⚠ ${String(ahead)} ahead`
}

/** The title bar's right side at a stop: its parts, each set off by the separator. */
export const rightOf = (shown: Pick<StopTitle, "ahead" | "inRepo" | "count">): string =>
  [shown.ahead, shown.inRepo, shown.count].filter((part) => part !== "").join(SEPARATOR)

const folderOf = (path: string) => path.slice(0, path.lastIndexOf("/") + 1)

/**
 * "Pay › api › src/pay.ts" and "⚠ 1 ahead  ¦  api 2 of 5  ¦  2 / 5 stops", `room` wide, or the left
 * beside `over` on the right; a context step takes the number of the step it explains. Short of
 * room, the stop's place in its repo goes first, then the title is cut, then the path's folders.
 */
export function stopTitle(
  title: string,
  view: StepView,
  route: readonly RouteStop[],
  room: number,
  over = "",
): StopTitle {
  const repo = throughRepos(route) ? view.repo : ""
  const steps = (repo === "" ? STEP : `${STEP}${repo}${STEP}`).length
  const fileName = view.file.slice(folderOf(view.file).length)
  const right = {
    ahead: flagsAhead(route, view.id),
    inRepo: inRepo(route, view.id),
    count: `${String(view.number)} / ${count(view.count, "stop")}`,
  }
  const rightText = (shown: typeof right) => (over === "" ? rightOf(shown) : over)
  const leftRoom = (shown: typeof right) => room - rightText(shown).length - GAP - steps
  const fits = leftRoom(right) >= TITLE_KEPT + fileName.length
  const kept = fits ? right : { ...right, inRepo: "" }

  const left = leftRoom(kept)
  const shownTitle = fit(title, Math.max(TITLE_KEPT, left - view.file.length))
  const path = fitPath(view.file, Math.max(1, left - shownTitle.length))
  const folder = folderOf(path)

  return { title: shownTitle, repo, folder, name: path.slice(folder.length), ...kept }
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
 * The stepping screen's title bar: the trek's title, and at a stop where it is and how far along,
 * its file lit when it's another than the last stop's. What's open over the stop, or a note until
 * the next key, takes the right side.
 */
export function StepTitle({
  title,
  view,
  route,
  near,
  layer,
  note,
}: {
  title: string
  view: SessionView | undefined
  route: readonly RouteStop[]
  near: Near
  layer: Layer | undefined
  note: string
}) {
  const tones = useTones()
  const { width } = useTerminalDimensions()
  const over = (layer === undefined ? undefined : layerWhere(layer)) ?? note
  if (view?.kind !== "step") {
    return <TitleBar left={<span>{title}</span>} right={over} />
  }

  const shown = stopTitle(title, view, route, titleRoom(width), over)
  const ahead = shown.ahead === "" ? "" : `${shown.ahead}${SEPARATOR}`
  const right =
    over !== "" ? (
      over
    ) : (
      <text fg={tones.dim}>
        <span fg={tones.bad}>{ahead}</span>
        {rightOf({ ...shown, ahead: "" })}
      </text>
    )

  return (
    <TitleBar
      left={
        <span>
          <span>{shown.title}</span>
          <span fg={tones.dim}>{STEP}</span>
          {shown.repo !== "" && <span fg={tones.dim}>{`${shown.repo}${STEP}`}</span>}
          <span fg={tones.dim}>{shown.folder}</span>
          <span
            fg={inAnotherFile(route, near) ? tones.accent : COLOUR.text}
            attributes={TextAttributes.BOLD}
          >
            {shown.name}
          </span>
        </span>
      }
      right={right}
    />
  )
}
