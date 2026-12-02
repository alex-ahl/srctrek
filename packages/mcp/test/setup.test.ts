import { afterEach, describe, expect, test } from "bun:test"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { McpTestClient } from "./support/mcp-client"
import { tempDir } from "@srctrek/testing"

let client: McpTestClient | undefined

afterEach(() => client?.close())

// trek mcp with its settings in a folder of their own, and no SRCTREK_AGENT to override them.
async function serverWithSettings() {
  const config = await tempDir("config-")
  client = new McpTestClient(await tempDir("cwd-"), { XDG_CONFIG_HOME: config, SRCTREK_AGENT: "" })
  await client.initialize()

  return { server: client, settings: join(config, "srctrek", "settings.json") }
}

// What trek mcp, started by the agent, writes to the log it's given.
const TOOLS_UP = `echo "trek: srctrek's tools started" >> "$SRCTREK_BUILD_LOG"`

describe("set_agent_command", () => {
  test("saves a command that starts and answers with srctrek's tools", async () => {
    const { server, settings } = await serverWithSettings()
    const command = `${TOOLS_UP}; test -n`
    const answer = await server.call("set_agent_command", { command })

    expect(answer.isError).toBe(false)
    expect(answer.text).toContain("it started and answered. trek runs it")
    expect(JSON.parse(await readFile(settings, "utf8"))).toEqual({ agent: command })
  })

  test("saves a command that answers without srctrek's tools, and says builds would fail", async () => {
    const { server, settings } = await serverWithSettings()
    const answer = await server.call("set_agent_command", { command: "test -n" })

    expect(answer.isError).toBe(false)
    expect(answer.text).toContain("srctrek's tools didn't start with it")
    expect(JSON.parse(await readFile(settings, "utf8"))).toEqual({ agent: "test -n" })
  })

  test("saves nothing when the command fails, and says what it printed", async () => {
    const { server, settings } = await serverWithSettings()
    const answer = await server.call("set_agent_command", {
      command: "echo 'unknown option' >&2; false",
    })

    expect(answer.isError).toBe(true)
    expect(answer.text).toContain("Not saved: running the command failed (unknown option)")
    expect(await readFile(settings, "utf8").catch(() => "missing")).toBe("missing")
  })
})
