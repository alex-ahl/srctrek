import { type RGBA, TextAttributes } from "@opentui/core"
import type { EndView, OverviewView } from "@srctrek/core"
import { fit, wrap } from "../ui/text"
import { COLOUR, useTones } from "../ui/theme"
import { MoreLines, Valued, capped, wrapValues } from "../ui/values"
import { SEPARATOR } from "../ui/separator"
import { FLAGS, flagWords } from "./flags"
import type { RouteStop } from "./route"
import { CallTree } from "./route-tree"
import type { Ends } from "./use-stepping"

// "Outcome   …" with the text wrapped under itself, past the label, its values in their tone.
function Labelled({ label, text, width }: { label: string; text: string; width: number }) {
  const tones = useTones()
  const indent = 10
  const { shown, more } = capped(wrapValues(text, Math.min(width, 100) - indent))
  return (
    <>
      {shown.map((line, i) => (
        <text key={i} fg={tones.dim}>
          {(i === 0 ? label : "").padEnd(indent)}
          <Valued line={line} />
        </text>
      ))}
      <MoreLines more={more} indent={indent} />
    </>
  )
}

// Before the first step: the trek's story, where it starts and ends, and how to begin.
export function Overview({ view, width }: { view: OverviewView; width: number }) {
  const tones = useTones()
  return (
    <box flexDirection="column">
      <text attributes={TextAttributes.BOLD}>{view.title}</text>
      <text> </text>
      {wrap(view.overview, Math.min(width, 90)).map((line, i) => (
        <text key={i} fg={COLOUR.text}>
          {line}
        </text>
      ))}
      <text> </text>
      <Labelled
        label="Trigger"
        text={`${view.trigger.kind}${SEPARATOR}${view.trigger.input}`}
        width={width}
      />
      <Labelled label="Outcome" text={view.outcome} width={width} />
      <Labelled label="Repos" text={view.repos.join(", ")} width={width} />
      <text> </text>
      <text fg={tones.dim}>{`${String(view.count)} stops`}</text>
    </box>
  )
}

// The trek's outcome at its end under a heading saying it's predicted, a long one cut short, its
// values in their tone.
function Outcome({ text, width }: { text: string; width: number }) {
  const tones = useTones()
  const { shown, more } = capped(wrapValues(text, Math.min(width, 90)))
  return (
    <>
      <text fg={tones.dim}>OUTCOME, PREDICTED</text>
      {shown.map((line, i) => (
        <text key={i} fg={COLOUR.text}>
          <Valued line={line} />
        </text>
      ))}
      <MoreLines more={more} indent={0} />
    </>
  )
}

// A flag as the narration has it: its mark and severity in its tone, the stop it's on, then its
// note in the text colour, wrapped under the stop's name.
function Flag({ flag, width }: { flag: EndView["flags"][number]; width: number }) {
  const tones = useTones()
  const lead = `${flagWords(flag.severity)}  `
  const stop = `stop ${String(flag.number)}  `
  const note = wrapValues(flag.note, Math.max(10, Math.min(width, 90) - lead.length))
  return (
    <box flexDirection="column" style={{ flexShrink: 0, marginTop: 1 }}>
      <text>
        <span fg={tones[FLAGS[flag.severity].tone]}>{lead}</span>
        <span fg={tones.dim}>{stop}</span>
        <span fg={COLOUR.text} attributes={TextAttributes.BOLD}>
          {fit(flag.name ?? flag.file, Math.max(1, width - lead.length - stop.length))}
        </span>
      </text>
      {note.map((line, i) => (
        <text key={i} fg={COLOUR.text}>
          {" ".repeat(lead.length)}
          <Valued line={line} />
        </text>
      ))}
    </box>
  )
}

// Where the trek started, under a heading, its values in their tone.
function Trigger({ trigger, width }: { trigger: Ends["trigger"]; width: number }) {
  const tones = useTones()
  const { shown, more } = capped(
    wrapValues(`${trigger.kind}${SEPARATOR}${trigger.input}`, Math.min(width, 90)),
  )
  return (
    <>
      <text fg={tones.dim}>TRIGGER</text>
      {shown.map((line, i) => (
        <text key={i} fg={COLOUR.text}>
          <Valued line={line} />
        </text>
      ))}
      <MoreLines more={more} indent={0} />
    </>
  )
}

// The route's widest, as the text above it, so a stop's place stays near its name.
const ROUTE_WIDTH = 90

// "1 stop", "9 stops".
const stopsText = (count: number) => `${String(count)} stop${count === 1 ? "" : "s"}`

// The trek's stops as the route map's call tree, none of them chosen, for the way it went.
function Route({
  route,
  width,
  tint,
}: {
  route: readonly RouteStop[]
  width: number
  tint: RGBA | undefined
}) {
  const tones = useTones()
  return (
    <box flexDirection="column" style={{ flexGrow: 1, overflow: "hidden", marginTop: 1 }}>
      <text fg={tones.dim}>THE ROUTE</text>
      <CallTree
        route={route}
        shown={route.map((_, i) => i)}
        chosen={-1}
        where={{ here: -1, next: undefined, running: [] }}
        folded={new Set()}
        width={Math.min(width, ROUTE_WIDTH)}
        height={route.length}
        tint={tint}
      />
    </box>
  )
}

/**
 * After the last step: where the trek started and the outcome it predicts, every flag along the
 * way, most severe first, then the route it took.
 */
export function End({
  view,
  route,
  ends,
  width,
  tint,
}: {
  view: EndView
  route: readonly RouteStop[]
  ends: Ends
  width: number
  tint: RGBA | undefined
}) {
  const tones = useTones()
  return (
    <box flexDirection="column" style={{ flexGrow: 1 }}>
      <text>
        <span attributes={TextAttributes.BOLD}>End of trek</span>
        <span fg={tones.dim}>{`${SEPARATOR}${stopsText(view.count)}`}</span>
      </text>
      <text> </text>
      <Trigger trigger={ends.trigger} width={width} />
      <text> </text>
      <Outcome text={view.outcome} width={width} />
      <text> </text>
      {view.flags.length === 0 ? (
        <text fg={tones.dim}>No flags along the way.</text>
      ) : (
        <>
          <text fg={tones.dim}>FLAGS</text>
          {view.flags.map((flag) => (
            <Flag key={flag.id} flag={flag} width={width} />
          ))}
        </>
      )}
      <Route route={route} width={width} tint={tint} />
    </box>
  )
}
