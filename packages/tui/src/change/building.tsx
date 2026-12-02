import { buildProgress } from "@srctrek/core"
import { useCallback } from "react"
import type { BuildRead } from "../build-view/read"
import { clockText } from "../build-view/read"
import { StepLine } from "../build-view/step-line"
import { useBuild } from "../build-view/use-build"
import type { StateLabel } from "../ui/state-labels"
import { count, fit } from "../ui/text"
import { useTones } from "../ui/theme"
import { useStateText } from "../ui/turning"
import { SEPARATOR } from "../ui/separator"

// The latest steps the agent added; the build view has them all.
const STEPS_SHOWN = 8

/**
 * A build as it runs, as `label` says what it's doing: how long, the steps it has added so far,
 * and what the agent read last.
 */
export function Building(props: {
  name: string
  label: StateLabel
  read: (name: string) => Promise<BuildRead>
  width: number
}) {
  const { name, label, read, width } = props
  const tones = useTones()
  const latest = useCallback(() => read(name), [read, name])
  const { build, now } = useBuild(latest)
  const state = useStateText(label)
  const steps = build?.steps ?? []
  const clock = build === undefined ? "" : clockText(build, now)
  const lastRead = build === undefined ? undefined : buildProgress(build.log).reads.at(-1)
  const so = [clock, steps.length === 0 ? "" : `${count(steps.length, "step")} so far`]

  return (
    <box flexDirection="column">
      <text fg={tones.busy}>
        {state}
        <span fg={tones.dim}>{`  ${so.filter((each) => each !== "").join(SEPARATOR)}`}</span>
      </text>
      {steps.slice(-STEPS_SHOWN).map((step) => (
        <StepLine key={step.id} step={step} width={width} />
      ))}
      {lastRead !== undefined && <text fg={tones.dim}>{`     ${fit(lastRead, width - 5)} …`}</text>}
    </box>
  )
}
