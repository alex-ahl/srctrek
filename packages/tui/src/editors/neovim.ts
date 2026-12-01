import type { CliRenderer } from "@opentui/core"
import { writtenPlugin } from "./neovim-plugin"

/**
 * This trek's own `trek serve`, so the plugin talks to the same version: the binary itself
 * when compiled (its entry point is inside the binary), or bun with the entry point.
 */
function serveCommand(): string[] {
  const compiled = Bun.main.startsWith("/$bunfs/")

  return compiled ? [process.execPath, "serve"] : [process.execPath, Bun.main, "serve"]
}

// A JSON string is a Lua string literal too, for anything without control characters.
const luaList = (items: string[]) => `{ ${items.map((item) => JSON.stringify(item)).join(", ")} }`

export function neovimArgs(trekName: string, pluginDir: string, serve: string[]): string[] {
  // -c runs after the user's config, so a plugin manager that resets the runtimepath at
  // startup can't drop trek's plugin directory, and the user's settings are kept.
  const loadPlugin = ["-c", `set rtp^=${pluginDir}`, "-c", "runtime! plugin/srctrek.lua"]
  const useServe = `lua vim.g.srctrek = vim.tbl_deep_extend("force", vim.g.srctrek or {}, { cmd = ${luaList(serve)} })`

  return ["nvim", ...loadPlugin, "-c", useServe, "-c", `Trek ${trekName}`]
}

/** Hands the terminal to Neovim for the trek, and takes it back when Neovim exits. */
export async function openInNeovim(renderer: CliRenderer, trekName: string): Promise<void> {
  const pluginDir = await writtenPlugin()
  await renderer.suspend()

  const nvim = Bun.spawn(neovimArgs(trekName, pluginDir, serveCommand()), {
    stdio: ["inherit", "inherit", "inherit"],
  })
  await nvim.exited

  await renderer.resume()
}
