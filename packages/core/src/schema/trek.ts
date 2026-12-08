import { z } from "zod"
import { trekRules } from "./rules"
import { markerProblem } from "./values"

export const FORMAT_VERSION = 1

const nonEmpty = z.string().min(1)

// Text with the example's values marked «so», each in a pair.
const withValues = nonEmpty.superRefine((text, ctx) => {
  const problem = markerProblem(text)
  if (problem !== undefined) {
    ctx.addIssue({ code: "custom", message: problem })
  }
})

const Citation = z.object({
  repo: nonEmpty,
  file: nonEmpty,
  line: z.number().int().positive(),
})

const Via = z.object({
  cites: z.array(Citation).min(1),
  guessed: z.boolean(),
  // on a hop, what carries it, in a few words that read after ↯: "via the agent", "on a timer"
  through: z.string().min(1).max(40).optional(),
})

/** What a step is: a call, a return to the caller, a hop to another repo, or context code. */
export const StepKindSchema = z.enum(["call", "return", "hop", "context"])

/** How strongly a step's flag says something is wrong, most severe first. */
export const SeveritySchema = z.enum(["high", "medium", "low"])

const Uncertain = z.object({
  severity: SeveritySchema,
  note: nonEmpty,
})

/** What starts a scenario: a request, an event, a schedule, or a command. */
export const TriggerKindSchema = z.enum(["request", "event", "schedule", "command"])

const PredictedValue = z.object({
  name: nonEmpty,
  value: nonEmpty,
  line: z.number().int().positive(),
  role: z.enum(["argument", "assignment", "return"]),
  // the builder doubts it; front-ends show it in the warning colour
  uncertain: z.boolean().optional(),
})

const Note = z.object({
  question: nonEmpty,
  answer: nonEmpty,
})

const StepFields = z.object({
  id: nonEmpty,
  repo: nonEmpty,
  file: nonEmpty,
  start_line: z.number().int().positive(),
  end_line: z.number().int().positive(),
  // git blob id of the file at the trek's revision; a mismatch marks the step stale
  blob: z.string().regex(/^[0-9a-f]{40}$/),
  kind: StepKindSchema,
  changed: z.boolean(),
  // the function, route, or handler the step shows, as the code names it
  name: nonEmpty.optional(),
  summary: nonEmpty,
  details: nonEmpty.optional(),
  // the step execution came from; absent on the first step and on context steps
  from: nonEmpty.optional(),
  // the step a context step explains; context steps sit outside the execution chain
  for: nonEmpty.optional(),
  via: Via.nullable(),
  predicted_values: z.array(PredictedValue).optional(),
  trivial: z.boolean().optional(),
  uncertain: Uncertain.optional(),
  notes: z.array(Note).optional(),
})

type StepLines = {
  start_line: number
  end_line: number
  predicted_values?: { name: string; line: number }[] | undefined
}

type LineIssue = { path: (string | number)[]; message: string }

// A step's range runs forward, and each predicted value sits on one of its lines. A backwards
// range has no inside, so its values are left for when it's fixed.
function lineIssues(step: StepLines): LineIssue[] {
  const { start_line: start, end_line: end } = step
  if (end < start) {
    return [{ path: ["end_line"], message: "end_line is before start_line" }]
  }

  return (step.predicted_values ?? []).flatMap((value, index) =>
    value.line < start || value.line > end
      ? [
          {
            path: ["predicted_values", index, "line"],
            message: `${value.name} is on line ${value.line}, outside the step's lines ${start}-${end}`,
          },
        ]
      : [],
  )
}

/**
 * What's wrong with a step's lines, as add_steps says it: "end_line is before start_line", or a
 * predicted value off the step's lines. Checked as steps are added, step by step, rather than as
 * their shape is, so one step's slip doesn't refuse the others.
 */
export const lineProblems = (step: StepLines): string[] =>
  lineIssues(step).map(({ message }) => message)

const Step = StepFields.superRefine((step, ctx) => {
  for (const issue of lineIssues(step)) {
    ctx.addIssue({ code: "custom", ...issue })
  }
})

/**
 * A step as the agent submits it: everything but what core works out from git. Its lines are
 * checked as it's added (`lineProblems`).
 */
export const SubmittedStepSchema = StepFields.omit({ blob: true, changed: true })

/**
 * What a changed repo's range ends at, as it was named when the trek was built: a pull request
 * or merge request by number, or a branch, marked when the head was a snapshot of the uncommitted
 * work on it. The range records exact commits; this says which branch to compare them with now.
 */
export const RangeHeadSchema = z.union([
  z.object({ kind: z.enum(["pull", "merge-requests"]), number: z.number().int().positive() }),
  z.object({ kind: z.literal("branch"), name: nonEmpty, uncommitted: z.boolean() }),
])

const Repo = z
  .object({
    name: nonEmpty,
    // a local path or a remote URL
    source: nonEmpty,
    revision: nonEmpty,
    // absent for a repo on the route with no changes, with its head
    range: nonEmpty.optional(),
    head: RangeHeadSchema.optional(),
  })
  .refine((repo) => (repo.range === undefined) === (repo.head === undefined), {
    message: "a repo names its head exactly when it has a range",
    path: ["head"],
  })

const TrekShape = z.object({
  format_version: z.literal(FORMAT_VERSION),
  title: nonEmpty,
  created_at: z.iso.datetime(),
  prompt_hash: nonEmpty,
  overview: nonEmpty,
  author: z.object({
    role: z.enum(["producer", "reviewer"]),
    // absent when core built the trek itself
    agent: nonEmpty.optional(),
    model: nonEmpty,
  }),
  sources: z.array(z.object({ kind: nonEmpty, location: nonEmpty })),
  trigger: z.object({
    kind: TriggerKindSchema,
    input: withValues,
  }),
  outcome: withValues,
  repos: z.array(Repo).min(1),
  steps: z.array(Step).min(1),
})

/** What the agent gives when it starts a trek; core adds the repos, steps, and bookkeeping. */
export const TrekHeaderSchema = TrekShape.pick({
  title: true,
  overview: true,
  trigger: true,
  outcome: true,
}).extend({
  sources: TrekShape.shape.sources.default([]),
  author: z
    .object({ agent: nonEmpty.optional(), model: nonEmpty })
    .default({ model: "unspecified" }),
})

export type TrekHeader = z.infer<typeof TrekHeaderSchema>

export type Trek = z.infer<typeof TrekShape>
export type TrekStep = Trek["steps"][number]
export type Severity = z.infer<typeof SeveritySchema>

export const TrekSchema = TrekShape.superRefine((trek, ctx) => {
  for (const rule of trekRules) {
    for (const issue of rule(trek)) ctx.addIssue({ code: "custom", ...issue })
  }
})
