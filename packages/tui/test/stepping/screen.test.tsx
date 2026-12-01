import { expect, test } from "bun:test"
import { repoWithShowcase, repoWithSteps, repoWithTrek, repoWithTwoCalls } from "@srctrek/testing"
import { SteppingScreen } from "../../src/stepping/screen"
import { type Screen, frameAfter } from "../support/keys"

type Input = Parameters<Parameters<typeof frameAfter>[1]>[0]

// The stepping screen as the app opens it, from a change's screen, which showed the overview.
function stepping(root: string, overview = false) {
  return (
    <SteppingScreen
      root={root}
      name="pay"
      title="Paying"
      editor={undefined}
      onBack={() => undefined}
      tint={undefined}
      overview={overview}
    />
  )
}

test("opens on the first stop", async () => {
  const root = await repoWithTrek()
  const frame = await frameAfter(
    stepping(root),
    (_input, screen) => screen.shows("const total = pay()"),
    120,
    30,
  )

  expect(frame).toContain("srctrek › Paying")
  expect(frame).toContain("1 / 3")
})

test("p from the first stop shows the overview, where nothing showed it before", async () => {
  const root = await repoWithTrek()
  const frame = await frameAfter(
    stepping(root, true),
    async (input, screen) => {
      await screen.shows("1 / ")
      input.pressKey("p")
      await screen.shows(" stops")
    },
    120,
    30,
  )

  expect(frame).toContain("3 stops")
  expect(frame).not.toContain("1 / 3")
  expect(frame).toContain("n: the first stop  ¦  r: route  ¦  ?: keys")
})

test("p from the first stop goes nowhere where the change's screen showed the overview", async () => {
  const root = await repoWithTrek()
  const frame = await frameAfter(
    stepping(root),
    async (input, screen) => {
      await screen.shows("1 / ")
      input.pressKey("p")
      await screen.drawn()
    },
    120,
    30,
  )

  expect(frame).toContain("1 / 3")
  expect(frame).toContain("nothing: the trek starts here")
  expect(frame).not.toContain("p: back")
})

test("the first stop shows its file, the narration under it, and where n and p go", async () => {
  const root = await repoWithTrek()
  const frame = await frameAfter(
    stepping(root),
    (_input, screen) => screen.shows("const total = pay()"),
    120,
    30,
  )

  expect(frame).toContain("1 / 3")
  // one repo: its name and the stop's place in it would only repeat what's there
  expect(frame).not.toContain("1 of 3")
  expect(frame).toMatch(/ {2}main\.ts:1 *\n/)
  expect(frame).not.toMatch(/\S {2}main\.ts:1 *\n/)
  expect(frame).toMatch(/└╌+ *\n +main calls pay/)
  expect(frame).toContain("NEXT  n")
  expect(frame).toMatch(/into pay /)
  expect(frame).toMatch(/PREVIOUS  p\s+.*\n.*nothing: the trek starts here/)
  expect(frame).toMatch(/1 ▶ +const total = pay\(\) +→ \[n\] /)
  expect(frame).toContain("n: into pay  ¦  space: hide  ¦  r: route")
})

test("space slides the narration down to one line, the start of its summary", async () => {
  const root = await repoWithTrek()
  const frame = await frameAfter(
    stepping(root),
    async (input, screen) => {
      await screen.shows("const total = pay()")
      input.pressKey(" ")
      await screen.shows("space: narration")
    },
    120,
    30,
  )

  expect(frame).toMatch(/╌+ *\n +main calls pay *\n─/)
})

test("the end says where the trek started and the outcome it predicts, its flags and route, and offers only what works there", async () => {
  const root = await repoWithTrek()
  const frame = await frameAfter(
    stepping(root),
    async (input, screen) => {
      await screen.shows("1 / ")
      for (const at of ["2 / ", "3 / ", "End of trek"]) {
        input.pressKey("n")
        await screen.shows(at)
      }
    },
    120,
    30,
  )

  expect(frame).toContain("OUTCOME, PREDICTED")
  expect(frame).toMatch(/⚠ likely wrong {2}stop 2 {2}pay[^\n]*\n +250 is hard-coded/)
  expect(frame).toContain("TRIGGER")
  expect(frame).toContain("THE ROUTE")
  expect(frame).toContain("nothing: the trek ends here")
  expect(frame).toMatch(/the last stop, +main\.ts:2/)
  expect(frame).toContain("p: the last stop  ¦  r: route  ¦  ?: keys")
  expect(frame).not.toContain("space:")
})

test("into, then out, follow the call and come back", async () => {
  const root = await repoWithTrek()
  const frame = await frameAfter(
    stepping(root),
    async (input, screen) => {
      await screen.shows("1 / ")
      input.pressKey("i")
      await screen.shows("export function pay()")
    },
    120,
    30,
  )

  expect(frame).toContain("2 / 3")
  expect(frame).toMatch(/export function pay\(\)/)
  expect(frame).toMatch(/returns ≈/)
})

test("the cursor marks its line, and i steps into the call made on it", async () => {
  const root = await repoWithTwoCalls()
  const frame = await frameAfter(
    stepping(root),
    async (input, screen) => {
      await screen.shows("const total = pay()")
      input.pressArrow("down")
      await screen.drawn()
      input.pressKey("i")
      await screen.shows("export function send(total)")
    },
    120,
    30,
  )

  expect(frame).toContain("send.ts:1")
  expect(frame).toMatch(/›\s+1 ▶ +export function send\(total\)/)
})

test("d slides a step's details up under its code: how it was reached, with the cited line's code, and its context", async () => {
  const root = await repoWithTwoCalls()
  const frame = await frameAfter(
    stepping(root),
    async (input, screen) => {
      await screen.shows("1 / ")
      input.pressKey("i")
      await screen.shows("2 / ")
      input.pressKey("d")
      await screen.shows("const total = pay()")
    },
    120,
    34,
  )

  expect(frame).toMatch(/› REACHED FROM {2}main\.ts, line 1 *\n +const total = pay\(\)/)
  expect(frame).toContain("CONTEXT")
  expect(frame).toContain("↵: go there")
})

test("enter in details goes to the step chosen, closing them", async () => {
  const root = await repoWithTwoCalls()
  const frame = await frameAfter(
    stepping(root),
    async (input, screen) => {
      await screen.shows("1 / ")
      input.pressKey("i")
      await screen.shows("2 / ")
      input.pressKey("d")
      await screen.shows("REACHED FROM")
      // past where it came from and the line its evidence cites, to its context
      input.pressArrow("down")
      await screen.drawn()
      input.pressArrow("down")
      await screen.drawn()
      input.pressEnter()
      await screen.shows("returns a fixed amount")
    },
    120,
    34,
  )

  expect(frame).toMatch(/╌+ *\n +returns a fixed amount/)
  expect(frame).not.toContain("REACHED FROM")
})

test("? at a stop lists every key, D among them for the change", async () => {
  const root = await repoWithTrek()
  const frame = await frameAfter(
    stepping(root),
    async (input, screen) => {
      await screen.shows("1 / ")
      input.pressKey("?")
      await screen.shows("MOVE")
    },
    120,
    30,
  )

  expect(frame).toContain("MOVE")
  expect(frame).toMatch(/D +the change to the stop's file/)
  expect(frame).toMatch(/q +back/)
})

test("r opens the route: the call tree, what runs at ▶, and the chosen stop beside it", async () => {
  const root = await repoWithTwoCalls()
  const frame = await frameAfter(
    stepping(root),
    async (input, screen) => {
      await screen.shows("1 / ")
      input.pressKey("n")
      await screen.shows("2 / ")
      input.pressKey("r")
      await screen.shows("running at ▶")
    },
    120,
    24,
  )

  expect(frame).toContain("the route  ¦  r close")
  expect(frame).toMatch(/running at ▶  main\.ts:1 › pay\.ts:1/)
  expect(frame).toMatch(/▶  2  │ pay\.ts:1/)
  expect(frame).toMatch(/n  3  │ send\.ts:1/)
})

test("enter in the route goes to the stop chosen", async () => {
  const root = await repoWithTwoCalls()
  const frame = await frameAfter(
    stepping(root),
    async (input, screen) => {
      await screen.shows("1 / ")
      input.pressKey("r")
      await screen.shows("running at ▶")
      input.pressArrow("down")
      await screen.drawn()
      input.pressArrow("down")
      await screen.drawn()
      input.pressEnter()
      await screen.shows("3 / ")
    },
    120,
    24,
  )

  expect(frame).toContain("3 / 3")
  expect(frame).not.toContain("running at ▶")
})

test("← in the route folds a call's stops into its row, and n then steps past them", async () => {
  const root = await repoWithTwoCalls()
  const steps = async (input: Input, screen: Screen) => {
    await screen.shows("1 / ")
    input.pressKey("r")
    await screen.shows("running at ▶")
    input.pressArrow("left")
    await screen.shows("2 stops")
  }
  const map = await frameAfter(stepping(root), steps, 120, 24)
  const after = await frameAfter(
    stepping(root),
    async (input, screen) => {
      await steps(input, screen)
      input.pressKey("r")
      await screen.shows("the end of the trek")
    },
    120,
    24,
  )

  expect(map).toMatch(/▶  1  ▸ main\.ts:1  2 stops/)
  expect(map).not.toMatch(/│ pay\.ts:1/)
  expect(after).toContain("the end of the trek")
  expect(after).toContain("n: the end  ¦  space: hide")
})

test("tab in the route lays the stops out by repo, then as a tree of their files", async () => {
  const root = await repoWithTwoCalls()
  const frame = await frameAfter(
    stepping(root),
    async (input, screen) => {
      await screen.shows("1 / ")
      input.pressKey("r")
      await screen.shows("running at ▶")
      input.pressTab()
      await screen.drawn()
      input.pressTab()
      await screen.shows("tab: calls, repos, files")
    },
    120,
    24,
  )

  expect(frame).toMatch(/▶ +main\.ts +1 \+/)
  expect(frame).toMatch(/n +pay\.ts +2 \+/)
  expect(frame).toContain("tab: calls, repos, files")
})

test("a hop says what carries it, beside the code and in the route", async () => {
  const root = await repoWithShowcase()
  const presses = async (input: Input, screen: Screen, keys: string[]) => {
    await screen.shows("1 / ")
    // each n reaches the next stop, r the route
    for (const [i, key] of keys.entries()) {
      input.pressKey(key)
      await screen.shows(key === "n" ? `${String(i + 2)} / ` : "running at ▶")
    }
  }
  const stop = await frameAfter(
    stepping(root),
    (input, screen) => presses(input, screen, ["n", "n", "n"]),
    120,
    24,
  )
  const map = await frameAfter(
    stepping(root),
    (input, screen) => presses(input, screen, ["n", "n", "n", "r"]),
    120,
    24,
  )

  expect(stop).toContain("↯ on a queued event to onRefunded")
  expect(map).toMatch(/↯ onRefunded  on a queued event/)
})

test("enter on a call found by name in several places opens the nearest, and ←/→ the others", async () => {
  const root = await repoWithSteps(
    [
      ["vendor/format.ts", "export function format(n: number) {\n  return `${n}`\n}\n"],
      ["format.ts", "export function format(n: number) {\n  return n.toFixed(2)\n}\n"],
      ["main.ts", "const shown = format(250)\n"],
    ],
    ({ step }) => [step({ summary: "main formats the total" })],
  )
  const presses = async (input: Input, screen: Screen, more: boolean) => {
    await screen.shows("const shown = format(250)")
    input.pressEnter()
    await screen.shows("1 of 2")
    if (more) {
      input.pressArrow("right")
      await screen.shows("2 of 2")
    }
  }
  const first = await frameAfter(
    stepping(root),
    (input, screen) => presses(input, screen, false),
    120,
    24,
  )
  const second = await frameAfter(
    stepping(root),
    (input, screen) => presses(input, screen, true),
    120,
    24,
  )

  expect(first).toContain("format  ¦  format.ts:1  ¦  found by name  ¦  1 of 2")
  expect(first).toContain("←/→: other places")
  expect(second).toContain("format  ¦  vendor/format.ts:1  ¦  found by name  ¦  2 of 2")
})
