import { describe, expect, test } from "bun:test"
import { checkAgent } from "../../../src/index"

// What trek mcp, started by the agent, writes to the log it's given.
const TOOLS_UP = `echo "trek: srctrek's tools started" >> "$SRCTREK_BUILD_LOG"`

describe("checkAgent", () => {
  test("works when the command starts and exits cleanly, with the instruction as its last argument", async () => {
    expect(await checkAgent("test -n")).toEqual({ ok: true, tools: false })
  })

  test("sees srctrek's tools start with the agent, as trek mcp says in the log it's given", async () => {
    expect(await checkAgent(`${TOOLS_UP}; test -n`)).toEqual({ ok: true, tools: true })
  })

  test("says what a failing command printed last", async () => {
    expect(await checkAgent("echo 'not logged in' >&2; false")).toEqual({
      ok: false,
      problem: "not logged in",
    })
  })

  test("says what a failing agent said last, from the JSON summary its output ends with", async () => {
    const summary = JSON.stringify({ is_error: true, result: "Invalid API key\n\nRun /login" })

    expect(await checkAgent(`printf '%s\\n' '${summary}'; false`)).toEqual({
      ok: false,
      problem: "Invalid API key · Run /login",
    })
  })

  test("says when a command doesn't answer in time", async () => {
    expect(await checkAgent("sleep 5; true", 100)).toEqual({
      ok: false,
      problem: "it didn't answer in time",
    })
  })
})
