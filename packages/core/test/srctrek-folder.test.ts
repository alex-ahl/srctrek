import { expect, test } from "bun:test"
import { mkdir, readdir, rm } from "node:fs/promises"
import { join } from "node:path"
import { parseTrek, runGit, saveTrek } from "../src"
import { makeSrctrekFolder } from "../src/srctrek-folder"
import { REFUND_TREK_PATH, makeRepo } from "@srctrek/testing"

const trek = parseTrek(await Bun.file(REFUND_TREK_PATH).json(), REFUND_TREK_PATH)

test("a trek saved in a repo leaves its status clean", async () => {
  const repo = await makeRepo()

  await saveTrek(repo, "refund", trek)

  expect(await runGit(repo, ["status", "--porcelain"])).toBe("")
  expect(await Bun.file(join(repo, ".srctrek/.gitignore")).text()).toBe("*\n")
})

test("a .srctrek that already exists is left without a .gitignore", async () => {
  const repo = await makeRepo()
  await mkdir(join(repo, ".srctrek"))

  await makeSrctrekFolder(repo, join(".srctrek", "treks"))

  expect(await readdir(join(repo, ".srctrek"))).toEqual(["treks"])
})

test("a .gitignore deleted from .srctrek stays deleted", async () => {
  const repo = await makeRepo()
  await saveTrek(repo, "refund", trek)
  await rm(join(repo, ".srctrek/.gitignore"))

  await saveTrek(repo, "refund", trek)

  expect(await runGit(repo, ["status", "--porcelain"])).toBe("?? .srctrek/")
})
