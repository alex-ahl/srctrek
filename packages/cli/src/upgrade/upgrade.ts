import { binaryName, checkedFile, hasFile, replaced } from "./binary"
import { EXTENSION, VS_CODE_CLIS, installedExtension } from "./extension"
import { REPO_URL, chosenRelease } from "./release"

/** Where an upgrade looks and what it changes, all but the release given for tests. */
export type UpgradeWays = Readonly<{
  repo: string
  // the running trek, replaced in place
  trek: string
  clis: readonly string[]
  say: (line: string) => void
}>

const WAYS: UpgradeWays = {
  repo: REPO_URL,
  trek: process.execPath,
  clis: VS_CODE_CLIS,
  say: (line) => console.log(line),
}

/**
 * `trek upgrade [version]`: trek replaced by the release's build for this machine, then the
 * release's VS Code extension installed wherever VS Code is found, each checked against the
 * release's checksums.
 */
export async function upgrade(version?: string, ways: UpgradeWays = WAYS): Promise<void> {
  const { say } = ways
  const release = await chosenRelease(version, ways.repo)

  const binary = await checkedFile(release, binaryName())
  const changed = await replaced(ways.trek, binary)
  say(changed ? `trek: upgraded to ${release.tag}` : `trek: already ${release.tag}`)

  const editors = await installedExtension(release, ways.clis)
  if (editors.length > 0) {
    say(`trek: installed the VS Code extension of ${release.tag} (${editors.join(", ")})`)
  } else if (!hasFile(release, EXTENSION)) {
    say(`trek: ${release.tag} has no VS Code extension`)
  }
}
