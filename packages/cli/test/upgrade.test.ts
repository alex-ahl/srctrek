import { afterEach, describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { chmod, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tempDir } from "@srctrek/testing"
import { binaryName } from "../src/upgrade/binary"
import { chosenRelease } from "../src/upgrade/release"
import { upgrade } from "../src/upgrade/upgrade"

const NAME = binaryName()
const NEW_TREK = "#!/bin/sh\necho the new trek\n"

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex")

type Served = Readonly<{ tag: string; files: Record<string, string> }>

let server: ReturnType<typeof Bun.serve> | undefined

afterEach(() => server?.stop(true))

// A stand-in for GitHub's releases, newest first: releases/latest leading to the newest that
// isn't a pre-release (a tag with a "-", as "v0.1.0-rc.2"), else to the list, and each file served
// under its tag. The repo's URL.
function serveReleases(releases: readonly Served[]): string {
  server = Bun.serve({
    port: 0,
    fetch(request) {
      const { pathname, origin } = new URL(request.url)
      if (pathname === "/releases/latest") {
        const latest = releases.find((release) => !release.tag.includes("-"))
        const to = latest === undefined ? "/releases" : `/releases/tag/${latest.tag}`
        return Response.redirect(`${origin}${to}`, 302)
      }

      if (pathname === "/releases" || pathname.startsWith("/releases/tag/")) {
        return new Response("a page")
      }

      const [, , , tag, name] = pathname.split("/")
      const file = releases.find((release) => release.tag === tag)?.files[name ?? ""]
      return file === undefined ? new Response("missing", { status: 404 }) : new Response(file)
    },
  })

  return server.url.origin
}

// A release of `trek` and `more` files beside it, each listed in its checksums.
function releaseOf(tag: string, trek: string, more: Record<string, string> = {}): Served {
  const files = { [NAME]: trek, ...more }
  const sums = Object.entries(files).map(([name, text]) => `${sha256(text)}  ${name}\n`)
  return { tag, files: { ...files, SHA256SUMS: sums.join("") } }
}

// A trek installed in a folder of its own, to be replaced.
async function installedTrek(text = "#!/bin/sh\necho the old trek\n"): Promise<string> {
  const path = join(await tempDir("bin-"), "trek")
  await writeFile(path, text)
  await chmod(path, 0o755)
  return path
}

// A stand-in for VS Code's command-line tool, writing each install it's asked for to `calls`.
async function fakeCode(): Promise<{ cli: string; calls: () => Promise<string> }> {
  const dir = await tempDir("code-")
  const cli = join(dir, "code")
  await writeFile(cli, `#!/bin/sh\necho "$1 $(basename "$2") $3" >> "${dir}/calls"\n`)
  await chmod(cli, 0o755)
  return { cli, calls: () => readFile(join(dir, "calls"), "utf8").catch(() => "") }
}

describe("chosenRelease", () => {
  test("is the newest release that isn't a pre-release", async () => {
    const repo = serveReleases([releaseOf("v0.2.0-rc.1", NEW_TREK), releaseOf("v0.1.0", NEW_TREK)])

    expect((await chosenRelease(undefined, repo)).tag).toBe("v0.1.0")
  })

  test("names a pre-release to ask for while there's no full release", async () => {
    const repo = serveReleases([releaseOf("v0.1.0-rc.2", NEW_TREK)])

    expect(await chosenRelease(undefined, repo).catch(String)).toBe(
      "Error: no release yet; name a pre-release, as trek upgrade 0.1.0-rc.2",
    )
  })

  test("is the version asked for, with or without its v, and says when there's none", async () => {
    const repo = serveReleases([
      releaseOf("v0.1.0-rc.2", NEW_TREK),
      releaseOf("v0.1.0-rc.1", NEW_TREK),
    ])

    expect((await chosenRelease("0.1.0-rc.1", repo)).tag).toBe("v0.1.0-rc.1")
    expect((await chosenRelease("v0.1.0-rc.1", repo)).tag).toBe("v0.1.0-rc.1")
    expect(await chosenRelease("9.9.9", repo).catch(String)).toBe("Error: no release v9.9.9")
  })
})

describe("upgrade", () => {
  test("replaces trek with the release's build, then says it's already that release", async () => {
    const repo = serveReleases([releaseOf("v0.1.0", NEW_TREK)])
    const trek = await installedTrek()
    const said: string[] = []
    const ways = { repo, trek, clis: [], say: (line: string) => said.push(line) }

    await upgrade(undefined, ways)
    await upgrade(undefined, ways)

    expect(await readFile(trek, "utf8")).toBe(NEW_TREK)
    expect(said).toEqual([
      "trek: upgraded to v0.1.0",
      "trek: v0.1.0 has no VS Code extension",
      "trek: already v0.1.0",
      "trek: v0.1.0 has no VS Code extension",
    ])
  })

  test("changes nothing when the build doesn't match its checksum", async () => {
    const repo = serveReleases([
      {
        tag: "v0.1.0",
        files: {
          [NAME]: "#!/bin/sh\necho something else\n",
          SHA256SUMS: `${sha256(NEW_TREK)}  ${NAME}\n`,
        },
      },
    ])
    const trek = await installedTrek("the old trek")
    const ways = { repo, trek, clis: [], say: () => undefined }

    const failure = await upgrade(undefined, ways).catch(String)

    expect(failure).toContain("doesn't match its checksum; it wasn't installed")
    expect(await readFile(trek, "utf8")).toBe("the old trek")
  })

  test("installs the release's VS Code extension with each VS Code found", async () => {
    const repo = serveReleases([releaseOf("v0.1.0", NEW_TREK, { "srctrek.vsix": "the extension" })])
    const trek = await installedTrek()
    const code = await fakeCode()
    const said: string[] = []
    const missing = join(await tempDir("none-"), "code-insiders")

    await upgrade(undefined, {
      repo,
      trek,
      clis: [code.cli, missing],
      say: (line) => said.push(line),
    })

    expect(await code.calls()).toBe("--install-extension srctrek.vsix --force\n")
    expect(said).toContain(`trek: installed the VS Code extension of v0.1.0 (${code.cli})`)
  })

  test("installs no VS Code extension that doesn't match its checksum", async () => {
    const release = releaseOf("v0.1.0", NEW_TREK, { "srctrek.vsix": "the extension" })
    const files = { ...release.files, "srctrek.vsix": "another extension" }
    const repo = serveReleases([{ ...release, files }])
    const trek = await installedTrek()
    const code = await fakeCode()

    const failure = await upgrade(undefined, {
      repo,
      trek,
      clis: [code.cli],
      say: () => undefined,
    }).catch(String)

    expect(failure).toContain("srctrek.vsix doesn't match its checksum; it wasn't installed")
    expect(await code.calls()).toBe("")
  })
})
