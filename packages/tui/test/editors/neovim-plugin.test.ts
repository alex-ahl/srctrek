import { expect, test } from "bun:test"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { Glob } from "bun"
import { tempDir } from "@srctrek/testing"
import { PLUGIN_FILES, writtenPlugin } from "../../src/editors/neovim-plugin"

const PLUGIN = join(import.meta.dir, "../../../../editors/nvim")

test("embeds every Lua file of the Neovim plugin", async () => {
  const onDisk = await Array.fromAsync(new Glob("**/*.lua").scan(PLUGIN))

  expect(Object.keys(PLUGIN_FILES).sort()).toEqual(onDisk.sort())
})

test("writes the plugin out whole, once for its version", async () => {
  const cache = await tempDir("cache-")

  const dir = await writtenPlugin(cache)
  const again = await writtenPlugin(cache)

  expect(again).toBe(dir)
  for (const path of ["plugin/srctrek.lua", "lua/srctrek/step/init.lua"]) {
    expect(await readFile(join(dir, path), "utf8")).toBe(await readFile(join(PLUGIN, path), "utf8"))
  }
})
