import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { mkdir, rename, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { defaultCacheDir } from "@srctrek/core"
import actions from "../../../../editors/nvim/lua/srctrek/actions.lua" with { type: "text" }
import contextCode from "../../../../editors/nvim/lua/srctrek/context_code.lua" with { type: "text" }
import detailsDoc from "../../../../editors/nvim/lua/srctrek/details/doc.lua" with { type: "text" }
import detailsFinish from "../../../../editors/nvim/lua/srctrek/details/finish.lua" with { type: "text" }
import detailsInit from "../../../../editors/nvim/lua/srctrek/details/init.lua" with { type: "text" }
import detailsOverview from "../../../../editors/nvim/lua/srctrek/details/overview.lua" with { type: "text" }
import detailsStep from "../../../../editors/nvim/lua/srctrek/details/step.lua" with { type: "text" }
import flags from "../../../../editors/nvim/lua/srctrek/flags.lua" with { type: "text" }
import highlights from "../../../../editors/nvim/lua/srctrek/highlights.lua" with { type: "text" }
import init from "../../../../editors/nvim/lua/srctrek/init.lua" with { type: "text" }
import inlineValues from "../../../../editors/nvim/lua/srctrek/inline_values.lua" with { type: "text" }
import navigation from "../../../../editors/nvim/lua/srctrek/navigation.lua" with { type: "text" }
import origin from "../../../../editors/nvim/lua/srctrek/origin.lua" with { type: "text" }
import popup from "../../../../editors/nvim/lua/srctrek/popup.lua" with { type: "text" }
import server from "../../../../editors/nvim/lua/srctrek/server.lua" with { type: "text" }
import state from "../../../../editors/nvim/lua/srctrek/state.lua" with { type: "text" }
import stepArrows from "../../../../editors/nvim/lua/srctrek/step/arrows.lua" with { type: "text" }
import stepInit from "../../../../editors/nvim/lua/srctrek/step/init.lua" with { type: "text" }
import stepNarration from "../../../../editors/nvim/lua/srctrek/step/narration.lua" with { type: "text" }
import text from "../../../../editors/nvim/lua/srctrek/text.lua" with { type: "text" }
import winbar from "../../../../editors/nvim/lua/srctrek/winbar.lua" with { type: "text" }
import pluginSrctrek from "../../../../editors/nvim/plugin/srctrek.lua" with { type: "text" }

/**
 * The Neovim plugin's files by their path in editors/nvim, embedded in the binary as the prompts
 * are.
 */
export const PLUGIN_FILES: Readonly<Record<string, string>> = {
  "lua/srctrek/actions.lua": actions,
  "lua/srctrek/context_code.lua": contextCode,
  "lua/srctrek/details/doc.lua": detailsDoc,
  "lua/srctrek/details/finish.lua": detailsFinish,
  "lua/srctrek/details/init.lua": detailsInit,
  "lua/srctrek/details/overview.lua": detailsOverview,
  "lua/srctrek/details/step.lua": detailsStep,
  "lua/srctrek/flags.lua": flags,
  "lua/srctrek/highlights.lua": highlights,
  "lua/srctrek/init.lua": init,
  "lua/srctrek/inline_values.lua": inlineValues,
  "lua/srctrek/navigation.lua": navigation,
  "lua/srctrek/origin.lua": origin,
  "lua/srctrek/popup.lua": popup,
  "lua/srctrek/server.lua": server,
  "lua/srctrek/state.lua": state,
  "lua/srctrek/step/arrows.lua": stepArrows,
  "lua/srctrek/step/init.lua": stepInit,
  "lua/srctrek/step/narration.lua": stepNarration,
  "lua/srctrek/text.lua": text,
  "lua/srctrek/winbar.lua": winbar,
  "plugin/srctrek.lua": pluginSrctrek,
}

function contentHash(): string {
  const hash = createHash("sha256")
  for (const [path, contents] of Object.entries(PLUGIN_FILES)) {
    hash.update(path).update("\0").update(contents).update("\0")
  }

  return hash.digest("hex").slice(0, 12)
}

async function writeFiles(dir: string): Promise<void> {
  for (const [path, contents] of Object.entries(PLUGIN_FILES)) {
    await mkdir(dirname(join(dir, path)), { recursive: true })
    await writeFile(join(dir, path), contents)
  }
}

/**
 * The plugin written out for Neovim to load, once per version: a folder named for its contents,
 * so another trek's version is never loaded. Written beside it and renamed in, so a trek stopped
 * halfway leaves no partial plugin behind, and two treks starting at once both end up with a
 * whole one.
 */
export async function writtenPlugin(cacheDir = defaultCacheDir()): Promise<string> {
  const dir = join(cacheDir, "nvim", contentHash())
  if (existsSync(dir)) {
    return dir
  }

  const partial = `${dir}.${String(process.pid)}`
  await writeFiles(partial)
  await rename(partial, dir).catch(() => rm(partial, { recursive: true, force: true }))

  return dir
}
