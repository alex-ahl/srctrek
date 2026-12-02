/** A release: its tag, whether it's a pre-release, and where to download each of its files. */
export type Release = Readonly<{
  tag: string
  prerelease: boolean
  assets: ReadonlyMap<string, string>
}>

/** Where srctrek's releases are listed. */
export const RELEASES_URL = "https://api.github.com/repos/alex-ahl/srctrek/releases"

type Fields = Record<string, unknown>

const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value)

// A file of a release as GitHub lists it: its name and where to download it.
function assetOf(value: unknown): [string, string][] {
  if (!isFields(value)) {
    return []
  }

  const { name, browser_download_url: url } = value
  return typeof name === "string" && typeof url === "string" ? [[name, url]] : []
}

// A published release as GitHub lists it; none for a draft or anything else.
function releaseOf(value: unknown): Release[] {
  if (!isFields(value) || value["draft"] === true || typeof value["tag_name"] !== "string") {
    return []
  }

  const assets = Array.isArray(value["assets"]) ? value["assets"].flatMap(assetOf) : []
  return [
    { tag: value["tag_name"], prerelease: value["prerelease"] === true, assets: new Map(assets) },
  ]
}

async function listed(url: string): Promise<Release[]> {
  const response = await fetch(`${url}?per_page=30`, {
    headers: { accept: "application/vnd.github+json" },
  })
  if (!response.ok) {
    throw new Error(`couldn't list srctrek's releases: ${response.status} ${response.statusText}`)
  }

  const answer: unknown = await response.json()
  return Array.isArray(answer) ? answer.flatMap(releaseOf) : []
}

/**
 * The release to upgrade to, newest first as listed: `version` when given ("0.1.0-rc.2"), else
 * the newest that isn't a pre-release, else, while there's none, the newest pre-release.
 */
export async function chosenRelease(version?: string, url = RELEASES_URL): Promise<Release> {
  const releases = await listed(url)
  const chosen =
    version === undefined
      ? (releases.find((release) => !release.prerelease) ?? releases[0])
      : releases.find((release) => release.tag === `v${version.replace(/^v/, "")}`)

  if (chosen === undefined) {
    throw new Error(version === undefined ? "no release yet" : `no release v${version}`)
  }

  return chosen
}
