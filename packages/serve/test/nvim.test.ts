import { describe, expect, test } from "bun:test"
import { realpath, writeFile } from "node:fs/promises"
import { join } from "node:path"
import {
  LONG_NARRATION,
  LONG_VALUE,
  repoWithEdit,
  repoWithLongNarration,
  repoWithTrek,
  repoWithTwoCalls,
  tempDir,
} from "@srctrek/testing"

const PLUGIN = join(import.meta.dir, "../../../editors/nvim")
const DRIVER = join(import.meta.dir, "nvim-driver.lua")
const TREK = join(import.meta.dir, "../../cli/src/main.ts")

/** What the editor shows after an action, as nvim-driver.lua records it. */
type Screen = {
  view: "overview" | "step" | "end" | null
  file: string
  line: number
  winbar: string
  float: string[] | null
  // the spans the float draws dim
  float_dim: string[] | null
  virt_lines: string[]
  values: { line: number; text: string }[]
  signs: { line: number; text: string }[]
  calls: { line: number; text: string }[]
  user_float: boolean
  first_line: string
  modified: boolean
  path: string
  read_only: boolean
  diagnostics: boolean
  event: { path: string; shown: string; line: number } | null
  next_key_ours: boolean
  message: string
  floats: number
  notices: string[]
}

function isScreens(value: unknown): value is Screen[] {
  return (
    Array.isArray(value) && value.every((screen) => typeof screen === "object" && "view" in screen)
  )
}

// The band's text, without the rows that pad it above and below.
const onBand = (lines: string[] = []) => lines.filter((line) => !/^[▖▘][▄▀]*$/.test(line))

// Headless Neovim in `dir` with the checkout's plugin, running `actions` against the real
// trek serve.
async function drive(dir: string, actions: string[]): Promise<Screen[]> {
  const out = join(await tempDir("nvim-"), "screens.json")
  const nvim = Bun.spawn(
    [
      "nvim",
      "--headless",
      "--clean",
      "--cmd",
      `set rtp^=${PLUGIN}`,
      "-c",
      "runtime! plugin/srctrek.lua",
      "-c",
      `luafile ${DRIVER}`,
    ],
    {
      cwd: dir,
      env: {
        ...process.env,
        XDG_CACHE_HOME: await tempDir("cache-"),
        DRIVE_CMD: JSON.stringify(["bun", TREK, "serve"]),
        DRIVE_ACTIONS: actions.join(","),
        DRIVE_OUT: out,
      },
      stderr: "inherit",
    },
  )
  await nvim.exited

  const screens: unknown = await Bun.file(out).json()
  if (!isScreens(screens)) {
    throw new Error(`unexpected screens: ${JSON.stringify(screens)}`)
  }

  return screens
}

describe.skipIf(Bun.which("nvim") === null)("the Neovim plugin on trek serve", () => {
  test("opens a saved trek at its overview, then draws the step the server answers with", async () => {
    const [overview, first] = await drive(await repoWithTrek(), ["start:pay", "next"])

    expect(overview).toMatchObject({ view: "overview", notices: [] })
    for (const line of ["Outcome   paid", "Flags     1 likely wrong", "  ]t           next step"]) {
      expect(overview?.float).toContain(line)
    }
    expect(first).toMatchObject({ view: "step", file: "main.ts", line: 1 })
    // the repo is named after its temporary folder
    expect(first?.winbar).toStartWith(" srctrek   1/3  ¦  new file  ¦  ")
    expect(first?.winbar).toEndWith(": main.ts:1  ¦  main.ts:1")
    // the change adds main.ts whole, so the winbar says so instead of a + on every line
    expect(onBand(first?.virt_lines)).toEqual(["▌ main calls pay  next: into pay, line 1"])
    expect(first?.winbar).toContain("1/3  ¦  new file")
    expect(first?.signs).toEqual([{ line: 1, text: "▶" }])
    expect(first?.calls).toEqual([{ line: 1, text: "  →" }])
  }, 30_000)

  test("marks the lines a change edits, beside the step's first line", async () => {
    const [, step] = await drive(await repoWithEdit(), ["start:pay", "next"])

    // its context step is one key away
    expect(onBand(step?.virt_lines)).toEqual([
      "▌ main pays, then logs double  next: into pay.ts:1, line 1",
    ])
    expect(step?.winbar).toContain("1/2  ¦  context available")
    expect(step?.signs).toEqual([
      { line: 1, text: "▶" },
      { line: 2, text: "~" },
    ])
  }, 30_000)

  test("wraps a long narration at a readable width in a wide window, cutting nothing", async () => {
    const [, , step] = await drive(await repoWithLongNarration(), [
      "columns:220",
      "start:pay",
      "next",
    ])
    const lines = onBand(step?.virt_lines)

    expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(92)
    const text = lines
      .map((line) => line.replace(/^▌/, "").trim())
      .filter((line) => line !== "")
      .join(" ")
    expect(text).toStartWith(LONG_NARRATION)
  }, 30_000)

  test("shows a step's context code over it, and opens it as a step on enter", async () => {
    const [, , peek, opened] = await drive(await repoWithEdit(), [
      "start:pay",
      "next",
      "context",
      "enter:return 250",
    ])

    expect(peek?.float).toEqual(["export function pay() {", "  return 250", "}", ""])
    expect(opened).toMatchObject({ view: "step", file: "pay.ts", floats: 0 })
  }, 30_000)

  test("cuts a long predicted value and marks one the trek doubts", async () => {
    const [, step] = await drive(await repoWithLongNarration(), ["start:pay", "next"])

    expect(step?.values).toEqual([{ line: 1, text: `  total ≈? ${LONG_VALUE.slice(0, 39)}…` }])
  }, 30_000)

  test("draws a called step with its stack, high flag, and predicted values", async () => {
    const [, , into, hidden] = await drive(await repoWithTrek(), [
      "start:pay",
      "next",
      "into",
      "values",
    ])

    expect(into).toMatchObject({ file: "pay.ts", line: 1 })
    expect(into?.winbar).toContain(" srctrek   2/3  ¦  new file  ¦  ")
    expect(into?.winbar).toEndWith(": pay.ts:1  ¦  main.ts:1 › pay")
    expect(onBand(into?.virt_lines)).toEqual([
      "▌ s  next: back to main.ts:2",
      "▌ ⚠ 250 is hard-coded",
    ])
    expect(into?.values).toEqual([{ line: 2, text: "  returns ≈ 250" }])
    expect(hidden?.values).toEqual([])
  }, 30_000)

  test("steps out to the end and back, and clears the editor on quit", async () => {
    const [, , , out, end, back, quit] = await drive(await repoWithTrek(), [
      "start:pay",
      "next",
      "into",
      "out",
      "next",
      "previous",
      "quit",
    ])

    expect(out).toMatchObject({ file: "main.ts", line: 2 })
    expect(out?.winbar).toContain(" srctrek   3/3  ¦  new file  ¦  ")
    expect(end).toMatchObject({ view: "end" })
    expect(end?.float?.slice(0, 2)).toEqual(["End of trek", "paid"])
    expect(end?.float).toContain("⚠ likely wrong  ¦  2  ¦  pay.ts:1  ¦  pay")
    // the separators dim, though the flag's line is in its colour
    expect(end?.float_dim).toContain("¦")
    expect(back).toMatchObject({ view: "step", file: "main.ts", line: 2 })
    expect(quit).toMatchObject({ view: null, winbar: "", virt_lines: [], signs: [] })
  }, 30_000)

  test("marks each line that makes a call, and steps into the one under the cursor", async () => {
    const [, calling, , into] = await drive(await repoWithTwoCalls(), [
      "start:pay",
      "next",
      "cursor:2",
      "into",
    ])

    // the call to send is a guessed link
    expect(calling?.calls).toEqual([
      { line: 1, text: "  →" },
      { line: 2, text: "  →?" },
    ])
    expect(into).toMatchObject({ file: "send.ts", line: 1 })
    // the risky flag a reader stepping with next mustn't miss; the guessed link is in details
    expect(onBand(into?.virt_lines)).toEqual(["▌ s  ● risky  ¦  next: the end of the trek"])
    // it was reached by a guessed link
    expect(into?.winbar).toContain("  ¦  guessed link  ¦  ")
  }, 30_000)

  test("steps into the first call not yet visited when the cursor's line makes none", async () => {
    const [, , , into] = await drive(await repoWithTwoCalls(), [
      "start:pay",
      "next",
      "cursor:3",
      "into",
    ])

    expect(into).toMatchObject({ file: "pay.ts", line: 1 })
    expect(onBand(into?.virt_lines)).toEqual(["▌ s  next: send.ts:1"])
    expect(into?.winbar).toContain("context available")
  }, 30_000)

  test("opens the user's own file when it's the trek's version", async () => {
    const dir = await repoWithTrek()
    const [, step] = await drive(dir, ["start:pay", "next"])

    expect(step).toMatchObject({
      path: join(await realpath(dir), "main.ts"),
      read_only: false,
      diagnostics: true,
    })
    expect(step?.winbar).not.toContain("trek's version")
  }, 30_000)

  test("opens the trek's copy, read-only, of a file the user has edited since", async () => {
    const dir = await repoWithTrek()
    await writeFile(join(dir, "main.ts"), "const total = pay() * 2\nconsole.log(total)\n")
    const [, step] = await drive(dir, ["start:pay", "next"])

    // a copy in srctrek's cache has no dependencies installed, so its diagnostics are hidden
    expect(step).toMatchObject({ file: "main.ts", read_only: true, diagnostics: false })
    expect(step?.path.startsWith(await realpath(dir))).toBe(false)
    expect(step?.winbar).toContain("trek's version")
    // a file tree still follows to the user's own main.ts
    expect(step?.event).toMatchObject({
      path: join(await realpath(dir), "main.ts"),
      shown: step?.path,
    })
  }, 30_000)

  test("says in details where a step came from, with its evidence, and goes back there", async () => {
    const [, , , details, back] = await drive(await repoWithTrek(), [
      "start:pay",
      "next",
      "into",
      "details",
      "enter:Reached from",
    ])

    expect(details?.float).toContain("Reached from stop 1")
    // each line of evidence with its code under it
    expect(details?.float?.join("\n")).toMatch(/: main\.ts:1\n {4}const total = pay\(\)/)
    expect(back).toMatchObject({ view: "step", file: "main.ts", line: 1, floats: 0 })
  }, 30_000)

  test("goes from a flag at the end to its step", async () => {
    const [, , , flagged] = await drive(await repoWithTrek(), [
      "start:pay",
      "goto:s3",
      "next",
      "enter:likely wrong",
    ])

    expect(flagged).toMatchObject({ view: "step", file: "pay.ts", line: 1 })
  }, 30_000)

  test("says when a move has nowhere to go, and leaves the cursor where it is", async () => {
    // main's last line calls nothing
    const [, , , stayed] = await drive(await repoWithTrek(), [
      "start:pay",
      "goto:s3",
      "cursor:1",
      "into",
    ])

    expect(stayed).toMatchObject({
      file: "main.ts",
      line: 1,
      message: "srctrek: nothing to step into here",
    })
  }, 30_000)

  test("steps over a call to where the caller carries on", async () => {
    const [, , over] = await drive(await repoWithTrek(), ["start:pay", "next", "over"])

    expect(over).toMatchObject({ file: "main.ts", line: 2 })
  }, 30_000)

  test("says when the cursor leaves the step, and goes back to it", async () => {
    const [, , away, back] = await drive(await repoWithTrek(), [
      "start:pay",
      "next",
      "cursor:2",
      "current",
    ])

    expect(away?.winbar).toEndWith("away ")
    expect(back).toMatchObject({ file: "main.ts", line: 1 })
    expect(back?.winbar).not.toContain("away")
  }, 30_000)

  test("puts the user back on the file and line they had when the trek ends", async () => {
    // the trek is on main.ts when it ends
    const [, , , , quit] = await drive(await repoWithTrek(), [
      "edit:pay.ts",
      "cursor:2",
      "start:pay",
      "next",
      "quit",
    ])

    expect(quit).toMatchObject({ file: "pay.ts", line: 2, winbar: "" })
  }, 30_000)

  test("leaves a fresh Neovim's window empty again when the trek ends", async () => {
    const [, , , quit] = await drive(await repoWithTrek(), ["start:pay", "next", "next", "quit"])

    expect(quit).toMatchObject({ file: "", first_line: "", winbar: "" })
  }, 30_000)

  test("keeps unsaved changes and undo history with 'hidden' off, and steps on", async () => {
    const [, , , , stepped, quit] = await drive(await repoWithTrek(), [
      "nohidden",
      "edit:pay.ts",
      "type:// mine",
      "start:pay",
      "next",
      "quit",
    ])

    expect(stepped).toMatchObject({ file: "main.ts", notices: [] })
    expect(quit).toMatchObject({ file: "pay.ts", first_line: "// mine", modified: true })
  }, 30_000)

  test("puts the window's own winbar back off a step and on quit", async () => {
    const screens = await drive(await repoWithTrek(), [
      "winbar:mine",
      "start:pay",
      "next",
      "previous",
      "next",
      "quit",
    ])
    const winbars = screens.map((screen) => screen.winbar)

    expect(winbars[2]).toContain(" srctrek ")
    expect([winbars[1], winbars[3], winbars[5]]).toEqual(["mine", "mine", "mine"])
  }, 30_000)

  test("closes its own popups on a move, and leaves other plugins' floats open", async () => {
    const [, , moved] = await drive(await repoWithTrek(), ["start:pay", "userfloat", "next"])

    // the overview's popup closed, the other plugin's float still open
    expect(moved).toMatchObject({ view: "step", user_float: true, floats: 1 })
  }, 30_000)

  test("reports a trek the server can't find", async () => {
    const [screen] = await drive(await repoWithTrek(), ["start:nope"])

    // and leaves no keys of its own behind
    expect(screen).toMatchObject({ view: null, next_key_ours: false })
    expect(screen?.notices.join("\n")).toContain("no trek named nope")
  }, 30_000)
})
