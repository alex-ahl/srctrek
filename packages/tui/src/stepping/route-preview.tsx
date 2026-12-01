import { TextAttributes } from "@opentui/core"
import type { StepView } from "@srctrek/core"
import { fit, fitPath, wrap } from "../ui/text"
import { COLOUR, useTones } from "../ui/theme"
import { codeIn, useCitedFiles } from "./cited"
import type { CodeAt } from "./details"
import { howNext } from "./next"
import type { RouteStop } from "./route"

// "REACHED FROM  receiptEmail": a heading dim, then the stop it names in bold, and `after` dim;
// a name too long to fit beside the heading goes under it, wrapped.
function Titled({
  title,
  name,
  after = "",
  width,
}: {
  title: string
  name: string
  after?: string
  width: number
}) {
  const tones = useTones()
  const head = `${title}  `
  if (head.length + name.length + after.length <= width) {
    return (
      <text>
        <span fg={tones.dim}>{head}</span>
        <span fg={COLOUR.text} attributes={TextAttributes.BOLD}>
          {name}
        </span>
        <span fg={tones.dim}>{after}</span>
      </text>
    )
  }

  const lines = wrap(name, width)
  const last = lines.length - 1
  const afterFits = (lines[last]?.length ?? 0) + after.length <= width
  return (
    <box flexDirection="column" style={{ flexShrink: 0 }}>
      <text fg={tones.dim}>{title}</text>
      {lines.map((line, i) => (
        <text key={i}>
          <span fg={COLOUR.text} attributes={TextAttributes.BOLD}>
            {line}
          </span>
          <span fg={tones.dim}>{i === last && afterFits ? after : ""}</span>
        </text>
      ))}
      {!afterFits && <text fg={tones.dim}>{after.replace(/^, /, "")}</text>}
    </box>
  )
}

// Before each line of a cited line's code.
const CODE_INDENT = "  "

// A line of code with every `name` in it lit, the part that leads to the stop.
function Lit({ code, name }: { code: string; name: string }) {
  const tones = useTones()
  const parts = name === "" ? [code] : code.split(name)
  return (
    <text fg={COLOUR.text}>
      {CODE_INDENT}
      {parts.map((part, i) => (
        <span key={i}>
          {i > 0 && (
            <span fg={tones.accent} attributes={TextAttributes.BOLD}>
              {name}
            </span>
          )}
          {part}
        </span>
      ))}
    </text>
  )
}

// The lines the link to a stop cites, each line's code whole, wrapped, the stop's name lit in it;
// where it cites more than one line, or another file, each says where it is.
function Evidence({
  view,
  stop,
  from,
  codeAt,
  width,
}: {
  view: StepView
  stop: RouteStop
  from: RouteStop
  codeAt: CodeAt
  width: number
}) {
  const tones = useTones()
  const cites = view.came_from?.cites ?? []
  const placed = cites.length > 1 || cites.some((cite) => cite.file !== from.file)
  return cites.map((cite, i) => (
    <box key={i} flexDirection="column" style={{ flexShrink: 0 }}>
      {placed && (
        <text fg={tones.dim}>{fitPath(`${cite.file}, line ${String(cite.line)}`, width)}</text>
      )}
      {wrap(codeAt(cite.path, cite.line), width - CODE_INDENT.length).map((line, at) => (
        <Lit key={at} code={line} name={stop.name} />
      ))}
    </box>
  ))
}

// How the stop is reached: "REACHED FROM checkout, line 16", then that line's code, the call in it
// lit; a link with no evidence of its own says it's guessed.
function Reached({
  route,
  stop,
  view,
  codeAt,
  width,
}: {
  route: readonly RouteStop[]
  stop: RouteStop
  view: StepView | undefined
  codeAt: CodeAt
  width: number
}) {
  const tones = useTones()
  const link = view?.came_from ?? undefined
  const from = route.find((each) => each.id === link?.id)
  if (view === undefined || link === undefined || from === undefined) {
    return null
  }

  const [only] = link.cites
  const line =
    link.cites.length === 1 && only !== undefined && only.file === from.file
      ? `, line ${String(only.line)}`
      : ""
  return (
    <box flexDirection="column" style={{ flexShrink: 0 }}>
      <Titled title={link.label.toUpperCase()} name={from.name} after={line} width={width} />
      <Evidence view={view} stop={stop} from={from} codeAt={codeAt} width={width} />
      {link.guessed && <text fg={tones.warn}>guessed: matched by name, no line cited</text>}
    </box>
  )
}

// Where the stop goes after it, where that isn't the row under it: back to its caller, or a hop.
function Then({
  route,
  at,
  view,
  width,
}: {
  route: readonly RouteStop[]
  at: number
  view: StepView | undefined
  width: number
}) {
  const stop = route[at]
  const after = route.find((each) => each.id === view?.next.to?.id)
  if (stop === undefined || after === undefined || after === route[at + 1]) {
    return null
  }

  return (
    <box style={{ flexShrink: 0, marginTop: 1 }}>
      <Titled title={`THEN ${howNext(stop, after)}`} name={after.name} width={width} />
    </box>
  )
}

// Its predicted values under a heading that says they're predicted, each on its line: the line
// and what it names dim, the value in its tone.
function Values({ stop, width }: { stop: RouteStop; width: number }) {
  const tones = useTones()
  if (stop.values.length === 0) {
    return null
  }

  return (
    <box flexDirection="column" style={{ flexShrink: 0, marginTop: 1 }}>
      <text fg={tones.dim}>PREDICTED, IN THIS EXAMPLE</text>
      {stop.values.map((value, i) => {
        const subject = value.role === "return" ? "returns" : value.name
        const before = `line ${String(value.line)}  ${subject} ${value.uncertain === true ? "≈?" : "≈"} `
        return (
          <text key={i} fg={tones.dim}>
            {before}
            <span fg={tones.value}>{fit(value.value, Math.max(1, width - before.length))}</span>
          </text>
        )
      })}
    </box>
  )
}

/**
 * Beside the route, what its rows don't say of the chosen stop: how it's reached, with the
 * evidence; where it goes, where that isn't the next row; and its values. Its narration is under
 * both.
 */
export function Preview({
  route,
  at,
  width,
  height,
  viewAt,
}: {
  route: readonly RouteStop[]
  at: number
  width: number
  height: number
  // a stop as it would be stepped to
  viewAt: (id: string) => StepView | undefined
}) {
  const stop = route[at]
  const view = stop === undefined ? undefined : viewAt(stop.id)
  const codeAt = codeIn(useCitedFiles(view))
  if (stop === undefined) {
    return null
  }

  return (
    <box flexDirection="column" style={{ width, height, overflow: "hidden", flexShrink: 0 }}>
      <Reached route={route} stop={stop} view={view} codeAt={codeAt} width={width} />
      <Then route={route} at={at} view={view} width={width} />
      <Values stop={stop} width={width} />
    </box>
  )
}
