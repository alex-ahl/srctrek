import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { checkedFile, hasFile } from "./binary"
import type { Release } from "./release"

/** The VS Code extension's file in a release. */
export const EXTENSION = "srctrek.vsix"

/** The command-line tools of VS Code found on the PATH, which install extensions. */
export const VS_CODE_CLIS = ["code", "code-insiders"]

// Installs `vsix` with `cli`, over any version there; whether it did.
async function installedWith(cli: string, vsix: string): Promise<boolean> {
  const run = Bun.spawn([cli, "--install-extension", vsix, "--force"], {
    stdout: "ignore",
    stderr: "ignore",
  })

  return (await run.exited) === 0
}

/**
 * Installs the release's VS Code extension with each of `clis` found on the PATH: the tools it was
 * installed with, none when there's no VS Code or the release has no extension.
 */
export async function installedExtension(
  release: Release,
  clis: readonly string[] = VS_CODE_CLIS,
): Promise<string[]> {
  const found = clis.filter((cli) => Bun.which(cli) !== null)
  if (found.length === 0 || !hasFile(release, EXTENSION)) {
    return []
  }

  const extension = await checkedFile(release, EXTENSION)
  // a folder of its own, the file only the user's, so no one else can put another extension there
  const dir = await mkdtemp(join(tmpdir(), "srctrek-"))
  try {
    const vsix = join(dir, EXTENSION)
    await writeFile(vsix, extension, { flag: "wx", mode: 0o600 })
    const installed = await Promise.all(found.map((cli) => installedWith(cli, vsix)))
    return found.filter((_, i) => installed[i])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
