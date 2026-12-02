import type {
  OverviewView,
  BranchChoices,
  ChangeSummary,
  DraftStep,
  OpenPullRequest,
  ProposedRepo,
  TrekStatus,
  TriggerTrek,
} from "@srctrek/core"
import type { ReactNode } from "react"
import { App } from "../../src/app"
import type { BuildRead } from "../../src/build-view/read"
import { ChangeScreen } from "../../src/change/screen"
import { WaysInScreen } from "../../src/change/ways-in-screen"
import { Landing } from "../../src/landing/screen"
import type { Sources } from "../../src/sources"

const noop = () => undefined
const done = () => Promise.resolve()

const choices: BranchChoices = {
  base: "main",
  own: { name: "feature/refunds", commits: 9 },
  uncommittedFiles: 2,
  others: [{ name: "fix/rounding", commits: 1, mine: true }],
}

const pulls: OpenPullRequest[] = [
  {
    number: 12,
    title: "Add partial refunds",
    author: "alice",
    url: "https://github.com/acme/web/pull/12",
    draft: false,
    reviewRequested: true,
    mine: false,
    head: "a12",
    base: "main",
    updatedAt: "2026-11-23T10:00:00Z",
    commits: 3,
  },
]

const summary: ChangeSummary = {
  changed: [
    {
      repo: "web",
      base: "main",
      head: { kind: "branch", name: "feature/refunds", uncommitted: false },
      commits: 9,
      files: 14,
      added: 126,
      removed: 28,
    },
  ],
  unchanged: ["api", "worker"],
  code: false,
}

// A branch still where it left main.
const emptySummary: ChangeSummary = {
  ...summary,
  changed: summary.changed.map((repo) => ({ ...repo, commits: 0 })),
}

const codeSummary: ChangeSummary = { changed: [], unchanged: ["api"], code: true }

const payments: ProposedRepo = {
  name: "payments",
  source: "../payments-service",
  reason: "the worker calls it at /v2/refunds",
  evidence: [{ repo: "worker", file: "worker/main.py", line: 41 }],
}

const buildLog = [
  'trek: started "Full refund of order o_1001"',
  "trek: read_file api src/handlers/refunds.ts 1–60 → 2140 chars",
  "trek: added s8–s14; the trek has s1–s14",
  "trek: read_file worker worker/main.py 1–80 → 2630 chars",
]

// The steps the build has added so far, as its draft lists them.
const buildSteps: DraftStep[] = [
  {
    id: "s1",
    repo: "web",
    kind: "call",
    summary: "The refund button posts the order and amount",
    flag: null,
  },
  {
    id: "s2",
    repo: "api",
    kind: "call",
    summary: "POST /refunds reads the order and the amount",
    flag: null,
  },
  {
    id: "s3",
    repo: "api",
    kind: "call",
    summary: "createRefund checks the amount against the total",
    flag: "high",
  },
  {
    id: "s4",
    repo: "api",
    kind: "call",
    summary: "The ledger row is written in cents",
    flag: null,
  },
  { id: "s5", repo: "api", kind: "call", summary: "refund.created goes on the queue", flag: null },
  {
    id: "s6",
    repo: "worker",
    kind: "hop",
    summary: "The worker takes refund.created off the queue",
    flag: "medium",
  },
]

const triggers: TriggerTrek[] = [
  {
    trigger: {
      kind: "request",
      name: "POST /refunds",
      evidence: { repo: "api", file: "src/routes.ts", line: 12 },
    },
    trek: { kind: "ready", name: "post-refunds" },
  },
  {
    trigger: {
      kind: "command",
      name: "import-orders",
      evidence: { repo: "api", file: "src/cli.ts", line: 30 },
    },
    trek: { kind: "missing", name: "import-orders" },
  },
  {
    trigger: {
      kind: "schedule",
      name: "nightly cart expiry",
      evidence: { repo: "api", file: "src/jobs.ts", line: 8 },
    },
    trek: { kind: "building", name: "nightly-cart-expiry", logTail: [] },
  },
]

const NO_BUILD: BuildRead = {
  log: [],
  steps: [],
  state: undefined,
  started: undefined,
  ended: undefined,
  count: 0,
}

// The landing page, on a branch an agent has worked on.
const landing = (
  <Landing
    load={() => Promise.resolve(choices)}
    pullRequests={() => Promise.resolve(pulls)}
    nearby={() => Promise.resolve([])}
    repoBranches={() => Promise.reject(new Error("unread"))}
    fetchRepo={done}
    status={() => Promise.resolve({ kind: "missing", name: "feature-refunds" })}
    entries={() => Promise.resolve([])}
    pullStatus={() => Promise.resolve({ kind: "missing", name: "pr-12" })}
    done={() => Promise.resolve([{ name: "spike", title: "Posting to the ledger", why: "merged" }])}
    onPick={noop}
    onSettings={noop}
    onQuit={noop}
    tint={undefined}
  />
)

// A busy repo's landing page: pull requests waiting and not, branches with treks in every state.
const busyStates: Readonly<Record<string, TrekStatus>> = {
  "fix/rounding": { kind: "stale", name: "fix-rounding", staleStops: 2, stops: 9 },
  "feature/partial-refunds": { kind: "ready", name: "feature-partial-refunds" },
  "chore/upgrade-bun": { kind: "missing", name: "chore-upgrade-bun" },
  "feature/payout-retries": { kind: "building", name: "feature-payout-retries", logTail: [] },
  "spike/ledger-v2": { kind: "failed", name: "spike-ledger-v2", logTail: [] },
}

const busyPull = (
  number: number,
  title: string,
  author: string,
  more: Partial<OpenPullRequest> = {},
): OpenPullRequest => ({
  number,
  title,
  author,
  url: `https://github.com/acme/web/pull/${number}`,
  draft: false,
  reviewRequested: false,
  mine: false,
  head: `h${number}`,
  base: "main",
  updatedAt: "2026-11-23T10:00:00Z",
  commits: 3,
  ...more,
})

const busyPulls: OpenPullRequest[] = [
  busyPull(12, "Add partial refunds", "alice", { reviewRequested: true }),
  busyPull(
    15,
    "Retry failed payouts with exponential backoff and a dead-letter queue for the ones that keep failing",
    "bo",
    { reviewRequested: true },
  ),
  busyPull(18, "Export refund rows", "you", { mine: true, commits: 4 }),
  busyPull(14, "Round refunds to cents", "bo", { draft: true }),
  busyPull(9, "Upgrade the HTTP client", "carol"),
]

const busyPullStates: Readonly<Record<number, TrekStatus>> = {
  12: { kind: "ready", name: "pr-12" },
  14: { kind: "stale", name: "pr-14", staleStops: undefined, stops: 5 },
}

const landingBusy = (
  <Landing
    load={() =>
      Promise.resolve({
        base: "main",
        own: { name: "feature/refunds", commits: 9 },
        uncommittedFiles: 4,
        // the last is someone else's, on its view of its own
        others: Object.keys(busyStates).map((name, at, names) => ({
          name,
          commits: at * 3 + 1,
          mine: at < names.length - 1,
        })),
      })
    }
    pullRequests={() => Promise.resolve(busyPulls)}
    nearby={() => Promise.resolve([])}
    repoBranches={() => Promise.reject(new Error("unread"))}
    fetchRepo={done}
    status={(choice) =>
      Promise.resolve(
        choice.kind === "branch"
          ? (busyStates[choice.name] ?? { kind: "missing", name: "branch" })
          : choice.kind === "own" && !choice.uncommitted
            ? { kind: "ready", name: "feature-refunds" }
            : { kind: "missing", name: "feature-refunds-uncommitted" },
      )
    }
    entries={() => Promise.resolve([])}
    pullStatus={({ number }) =>
      Promise.resolve(busyPullStates[number] ?? { kind: "missing", name: `pr-${number}` })
    }
    done={() =>
      Promise.resolve([
        { name: "coupons", title: "Applying a coupon", why: "merged" },
        { name: "ledger", title: "Posting to the ledger", why: "branch gone" },
        { name: "webhooks", title: "Refund webhooks to the shop", why: "merged" },
      ])
    }
    onPick={noop}
    onSettings={noop}
    onQuit={noop}
    tint={undefined}
  />
)

// The pull request a change's args name, by its number, from its link; none for a branch.
const pullIn = (args: readonly string[]) =>
  Number(args.find((arg) => arg.includes("/pull/"))?.split("/pull/")[1] ?? Number.NaN)

// A change as the args open it: a pull request with its own head and trek, else the user's own
// branch, its trek where `own` says.
function openedBy(args: readonly string[], own: TrekStatus) {
  const number = pullIn(args)
  if (Number.isNaN(number)) {
    return { summary, status: () => Promise.resolve(own), build: done }
  }

  const head = { kind: "pull" as const, number }
  const status = busyPullStates[number] ?? { kind: "missing", name: `pr-${String(number)}` }
  return {
    summary: { ...summary, changed: summary.changed.map((repo) => ({ ...repo, head })) },
    status: () => Promise.resolve(status),
    build: done,
  }
}

// The busy repo's changes, opened from the landing page beside the list: the user's own branch,
// its trek where `own` says, with a repo the agent proposes when given.
function landingSplit(own: TrekStatus, proposal?: ProposedRepo, more: OpenPullRequest[] = []) {
  const sources: Sources = {
    load: () =>
      Promise.resolve({
        base: "main",
        own: { name: "feature/refunds", commits: 9 },
        uncommittedFiles: 4,
        others: Object.keys(busyStates)
          .slice(0, -1)
          .map((name, at) => ({ name, commits: at * 3 + 1, mine: true })),
      }),
    pullRequests: () => Promise.resolve([...more, ...busyPulls]),
    // the user's own branch's trek has a step likely wrong; the others none
    overview: (name) =>
      Promise.resolve(
        name === "feature-refunds"
          ? overview
          : { ...overview, flags: { high: 0, medium: 0, low: 0 } },
      ),
    pullRequest: () => Promise.reject(new Error("unread")),
    nearby: () => Promise.resolve([]),
    repoBranches: () => Promise.reject(new Error("unread")),
    fetchRepo: done,
    status: (choice) =>
      Promise.resolve(
        choice.kind === "branch"
          ? (busyStates[choice.name] ?? { kind: "missing", name: "branch" })
          : choice.kind === "own" && !choice.uncommitted
            ? own
            : { kind: "missing", name: "feature-refunds-uncommitted" },
      ),
    pullStatus: ({ number }) =>
      Promise.resolve(busyPullStates[number] ?? { kind: "missing", name: `pr-${number}` }),
    done: () => Promise.resolve([]),
    open: (args) => Promise.resolve(openedBy(args, own)),
    stamp: () => Promise.resolve("still"),
    entries: () => Promise.resolve([]),
    proposals: () =>
      Promise.resolve(proposal === undefined ? [] : [{ ...proposal, change: own.name }]),
    addRepo: done,
    dismissRepo: done,
    stopBuild: done,
    readBuild: () =>
      Promise.resolve({ ...NO_BUILD, log: buildLog, steps: buildSteps, state: "building" }),
  }

  return (
    <App
      root="."
      opening={{ kind: "landing" }}
      sources={sources}
      firstSettings={{}}
      editors={[]}
      onQuit={noop}
    />
  )
}

// The refund trek's overview, for a change whose trek is saved.
const overview: OverviewView = {
  kind: "overview",
  title: "Partial refund of order o_1002",
  overview: "A partial refund posted from the order page reaches the ledger and the queue.",
  trigger: { kind: "request", input: "POST /refunds with { order: «o_1002», amount: «40» }" },
  outcome: "a ledger row of «4000» cents, and «refund.created» on the queue",
  count: 14,
  repos: ["web", "api", "worker"],
  flags: { high: 1, medium: 0, low: 0 },
  likely_wrong: [
    {
      id: "s11",
      repo: "api",
      file: "src/handlers/refunds.ts",
      path: "src/handlers/refunds.ts",
      trek_copy: false,
      own_path: "src/handlers/refunds.ts",
      start_line: 8,
      end_line: 14,
      name: "createRefund",
      summary: "createRefund checks the amount against the order total.",
      number: 9,
      severity: "high",
      note: "The amount arrives in cents and is compared with the order total in units, so a 40 refund of a 50 order is refused.",
    },
  ],
}

// When a saved trek was built: two hours before the screen is drawn.
const BUILT_AT = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()

// A change's screen with its trek where `status` says, and an agent to build it.
function change(
  status: TrekStatus,
  extra: { proposal?: ProposedRepo; agent?: boolean; summary?: ChangeSummary } = {},
) {
  return (
    <ChangeScreen
      readOverview={() => Promise.resolve(overview)}
      summary={extra.summary ?? summary}
      status={status}
      proposal={extra.proposal}
      readBuild={() =>
        Promise.resolve({ ...NO_BUILD, log: buildLog, steps: buildSteps, state: "building" })
      }
      actions={{
        step: noop,
        editor: undefined,
        editorFirst: false,
        build: extra.agent === false ? undefined : done,
        settings: () => undefined,
        stop: done,
        builds: noop,
        addRepo: done,
        dismissRepo: done,
        back: noop,
      }}
      run={noop}
      generation={0}
      builtAt={BUILT_AT}
    />
  )
}

// The code as it is, its ways in found.
const waysIn = (
  <WaysInScreen
    summary={codeSummary}
    ways={triggers}
    actions={{ stepTrek: noop, buildTrigger: done, stop: done, builds: noop, follow: noop }}
    find={done}
    run={noop}
    back={noop}
  />
)

/** Every screen and state the terminal draws, by name, with sample data from the refund flow. */
export const SCREENS: Readonly<Record<string, ReactNode>> = {
  landing,
  "landing-busy": landingBusy,
  "landing-split": landingSplit({ kind: "ready", name: "feature-refunds" }),
  "landing-split-missing": landingSplit({ kind: "missing", name: "feature-refunds" }),
  // the branch checked out is a pull request: listed once, as that pull request
  "landing-split-checked-out-pull": landingSplit(
    { kind: "missing", name: "feature-refunds" },
    undefined,
    [
      busyPull(20, "Partial refunds across payments", "you", {
        mine: true,
        branch: "feature/refunds",
        commits: 9,
      }),
    ],
  ),
  "landing-split-building": landingSplit(
    { kind: "building", name: "feature-refunds", logTail: buildLog },
    payments,
  ),
  "change-proposal": change(
    { kind: "building", name: "feature-refunds", logTail: buildLog },
    { proposal: payments },
  ),
  "change-ready": change({ kind: "ready", name: "feature-refunds" }),
  "change-stale": change({ kind: "stale", name: "feature-refunds", staleStops: 4, stops: 14 }),
  "change-building": change({ kind: "building", name: "feature-refunds", logTail: buildLog }),
  "change-failed": change({
    kind: "failed",
    name: "feature-refunds",
    logTail: [
      "trek: rejected s15: crosses from api to worker without citing worker",
      "trek: stopped after 3 rejected rounds",
    ],
  }),
  "change-unreadable": change({
    kind: "unreadable",
    name: "feature-refunds",
    problem: "format_version: Invalid input: expected 1",
  }),
  "change-unreachable": change({
    kind: "unreachable",
    name: "feature-refunds",
    unreachable: {
      repo: "worker",
      source: "../worker",
      revision: "4f1c2a9e0b7d3c5a8e6f1b2d4c7a9e0f3b5d8c1a",
      reason: "missing",
    },
  }),
  "change-missing": change({ kind: "missing", name: "feature-refunds" }),
  "change-no-agent": change({ kind: "missing", name: "feature-refunds" }, { agent: false }),
  "change-empty": change({ kind: "empty", name: "feature-refunds" }, { summary: emptySummary }),
  "code-ways-in": waysIn,
}
