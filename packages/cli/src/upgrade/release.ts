/** A release: its tag, where its files are downloaded from, and its SHA256SUMS, which lists them. */
export type Release = Readonly<{
  tag: string
  files: string
  sums: string
}>

/** Where srctrek's releases are published. */
export const REPO_URL = "https://github.com/alex-ahl/srctrek"

// The newest full release's tag, from where releases/latest leads: .../releases/tag/v0.1.0. None
// while there's no full release, as it then leads to .../releases.
async function latestTag(repo: string): Promise<string> {
  const response = await fetch(`${repo}/releases/latest`, { method: "HEAD" })
  const [, tag] = new URL(response.url).pathname.split("/releases/tag/")
  if (!response.ok || !tag) {
    throw new Error("no release yet; name a pre-release, as trek upgrade 0.1.0-rc.2")
  }

  return decodeURIComponent(tag)
}

// The release tagged `tag`, with its SHA256SUMS; a tag with none isn't a release.
async function releaseAt(repo: string, tag: string): Promise<Release> {
  const files = `${repo}/releases/download/${tag}`
  const response = await fetch(`${files}/SHA256SUMS`)
  if (response.status === 404) {
    throw new Error(`no release ${tag}`)
  }

  if (!response.ok) {
    throw new Error(`couldn't download SHA256SUMS: ${response.status} ${response.statusText}`)
  }

  return { tag, files, sums: await response.text() }
}

/** The release to upgrade to: `version` when given ("0.1.0-rc.2"), else the newest full release. */
export async function chosenRelease(version?: string, repo = REPO_URL): Promise<Release> {
  const tag = version === undefined ? await latestTag(repo) : `v${version.replace(/^v/, "")}`
  return releaseAt(repo, tag)
}
