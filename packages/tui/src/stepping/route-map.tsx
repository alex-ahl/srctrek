import { type RGBA, TextAttributes } from "@opentui/core"
import type { StepView } from "@srctrek/core"
import { fit } from "../ui/text"
import { COLOUR, useTones } from "../ui/theme"
import { type RouteStop, runningAt } from "./route"
import { useMapKeys } from "./route-keys"
import type { Ends } from "./use-stepping"
import { type Narrow, narrowText } from "./route-narrow"
import { NarrationSheet, SHEET_CHROME, narrationLines, sheetRows } from "./narration"
import { Preview } from "./route-preview"
import { FileTree } from "./route-file-tree"
import { RepoLanes } from "./route-repos"
import { CallTree, type Where } from "./route-tree"

// The preview beside the tree from this width; its share of it, between these widths.
const PREVIEW_FROM = 90
const PREVIEW_SHARE = 0.35
const PREVIEW_LEAST = 46
const PREVIEW_MOST = 60
// The line naming what's running at ▶, and the gap under it.
const HEAD_LINES = 2
// The rows of stops the narration under them leaves in view.
const STOPS_KEPT = 5

// "running at ▶  checkout › pay › charge": the call stack, outermost first.
function RunningLine({
  route,
  where,
  width,
}: {
  route: readonly RouteStop[]
  where: Where
  width: number
}) {
  const tones = useTones()
  const names = where.running.map((index) => route[index]?.name ?? "")
  const last = names.length - 1
  return (
    <text>
      <span fg={tones.dim}>{"running at ▶  "}</span>
      {names.map((name, i) => (
        <span key={i}>
          {i > 0 && <span fg={tones.dim}>{" › "}</span>}
          <span
            fg={i === last ? COLOUR.text : tones.accent}
            {...(i === last ? { attributes: TextAttributes.BOLD } : {})}
          >
            {fit(name, Math.max(4, Math.floor((width - 14) / Math.max(1, names.length)) - 3))}
          </span>
        </span>
      ))}
    </text>
  )
}

// What the map's narrowed to, under the running line; a blank line when it isn't.
function NarrowLine({ narrow, count }: { narrow: Narrow; count: number }) {
  const tones = useTones()
  const text = narrowText(narrow, count)
  return (
    <text>
      <span fg={tones.accent}>{text}</span>
      <span fg={tones.dim}>{text === "" ? "" : "   esc shows all"}</span>
    </text>
  )
}

// The chosen stop's narration under the route, and the rows its sheet takes; none with no stop.
function sheetOf(stop: RouteStop | undefined, width: number, height: number, open: boolean) {
  if (stop === undefined) {
    return { narration: [], sheet: 0 }
  }

  const narration = narrationLines(stop, width, height - HEAD_LINES - STOPS_KEPT - SHEET_CHROME)
  return { narration, sheet: sheetRows(narration, open) }
}

type Props = {
  route: readonly RouteStop[]
  here: string | undefined
  // the stop n goes to, past folded calls
  next: string | undefined
  // the calls folded, whose stops are left out and stepped past
  folded: ReadonlySet<string>
  onFold: (id: string, folded: boolean) => void
  width: number
  height: number
  onGo: (id: string) => void
  onClose: () => void
  tint: RGBA | undefined
  // the narration slid up under the route, else down to one line; and the key that slides it
  narrationOpen: boolean
  onNarration: () => void
  // a stop as it would be stepped to, for the preview
  viewAt: (id: string) => StepView | undefined
  // where the trek starts and ends, beside its first and last stops
  ends: Ends
}

/**
 * Every stop at once, as a call tree: what's running at ▶ lit down to it, folded calls on a row
 * each, the chosen stop beside it and its narration under both, as a stop's own; with tab, in a
 * column per repo, or by file. Narrowed to changed or flagged stops, or by name. Enter moves the
 * trek to the chosen stop.
 */
export function RouteMap(props: Props) {
  const { route, here, next, folded, width, height, tint } = props
  const tones = useTones()
  const at = Math.max(
    0,
    route.findIndex((stop) => stop.id === here),
  )
  const { chosen, view, narrow, shown, files } = useMapKeys({ ...props, at })
  const where: Where = { here: at, next, running: runningAt(route, at) }
  const preview = width >= PREVIEW_FROM
  const previewWidth = Math.min(
    PREVIEW_MOST,
    Math.max(PREVIEW_LEAST, Math.round(width * PREVIEW_SHARE)),
  )
  const treeWidth = preview ? width - previewWidth - 2 : width
  const stop = shown.length > 0 ? route[chosen] : undefined
  const { narration, sheet } = sheetOf(stop, width, height, props.narrationOpen)
  const rows = height - HEAD_LINES - sheet
  const shared = { route, chosen, where, width: treeWidth, height: rows, tint }

  return (
    <box flexDirection="column" style={{ flexGrow: 1 }}>
      <box flexDirection="row" style={{ flexGrow: 1 }}>
        <box flexDirection="column" style={{ flexShrink: 0, width: treeWidth }}>
          <RunningLine route={route} where={where} width={treeWidth} />
          <NarrowLine narrow={narrow} count={shown.length} />
          {view === "calls" && <CallTree {...shared} shown={shown} folded={folded} />}
          {view === "repos" && <RepoLanes {...shared} shown={shown} />}
          {view === "files" && <FileTree {...shared} files={files} />}
        </box>
        {preview && shown.length > 0 && (
          <box
            border={["left"]}
            borderColor={tones.dim}
            style={{ paddingLeft: 1, marginLeft: 1, flexShrink: 0 }}
          >
            <Preview
              route={route}
              at={chosen}
              width={previewWidth}
              height={height - sheet}
              viewAt={props.viewAt}
              ends={props.ends}
            />
          </box>
        )}
      </box>
      {stop !== undefined && (
        <NarrationSheet
          view={stop}
          lines={narration}
          open={props.narrationOpen}
          width={width}
          joined
        />
      )}
    </box>
  )
}
