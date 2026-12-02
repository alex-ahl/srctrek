import { describe, expect, test } from "bun:test"
import { join } from "node:path"
import { makeRepo } from "@srctrek/testing"

const MAIN = join(import.meta.dir, "../src/main.ts")

async function runTrek(
  cwd: string,
  args: string[],
): Promise<{ code: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(["bun", MAIN, ...args], { cwd, stdout: "pipe", stderr: "pipe" })
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])

  return { code, stdout, stderr }
}

describe("trek", () => {
  test("says which release it is, 0.0.0 from a checkout", async () => {
    expect(await runTrek(await makeRepo(), ["--version"])).toEqual({
      code: 0,
      stdout: "trek 0.0.0\n",
      stderr: "",
    })
  })

  test("says what's wrong with its arguments, and exits 1", async () => {
    const repo = await makeRepo()

    expect(await runTrek(repo, ["../nowhere-srctrek"])).toMatchObject({
      code: 1,
      stderr: "trek: no repo at ../nowhere-srctrek\n",
    })
  })

  test("prints its help with -h or --help anywhere, or help first, and exits 0", async () => {
    const repo = await makeRepo()

    for (const args of [
      ["--help"],
      ["-h"],
      ["help"],
      ["main...feature", "--help"],
      ["mcp", "--help"],
    ]) {
      const { code, stdout, stderr } = await runTrek(repo, args)
      expect({ code, stderr }).toEqual({ code: 0, stderr: "" })
      expect(stdout).toContain('trek --code="<trigger>"')
    }
  })

  test("names an unknown option, and where the options are listed", async () => {
    const repo = await makeRepo()

    expect(await runTrek(repo, ["--verbose"])).toMatchObject({
      code: 1,
      stderr: "trek: unknown option --verbose; trek --help lists them\n",
    })
  })
})
