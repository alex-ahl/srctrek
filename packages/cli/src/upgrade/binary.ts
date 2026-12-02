import { createHash } from "node:crypto"
import { chmod, readFile, realpath, rename, rm, writeFile } from "node:fs/promises"
import { basename, dirname, join } from "node:path"
import type { Release } from "./release"

/** The file of a release built for this machine: "trek-darwin-arm64". */
export function binaryName(platform: string = process.platform, arch: string = process.arch) {
  const os = { darwin: "darwin", linux: "linux" }[platform]
  const cpu = { arm64: "arm64", x64: "x64" }[arch]
  if (os === undefined || cpu === undefined || `${os}-${cpu}` === "darwin-x64") {
    throw new Error(`no trek build for ${platform} ${arch}; build it from a checkout`)
  }

  return `trek-${os}-${cpu}`
}

/** A release's file, downloaded whole. */
export async function download(release: Release, name: string): Promise<Uint8Array> {
  const url = release.assets.get(name)
  if (url === undefined) {
    throw new Error(`${release.tag} has no ${name}`)
  }

  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`couldn't download ${name}: ${response.status} ${response.statusText}`)
  }

  return new Uint8Array(await response.arrayBuffer())
}

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")

// The checksum SHA256SUMS gives `name`, a line of "<sum>  <name>".
function listedSum(sums: string, name: string): string | undefined {
  const line = sums.split("\n").find((each) => each.trim().endsWith(` ${name}`))
  return line?.split(/\s+/)[0]
}

/** A release's file, checked against the release's SHA256SUMS. */
export async function checkedFile(release: Release, name: string): Promise<Uint8Array> {
  const [file, sums] = await Promise.all([
    download(release, name),
    download(release, "SHA256SUMS").then((bytes) => new TextDecoder().decode(bytes)),
  ])
  const expected = listedSum(sums, name)
  if (expected === undefined) {
    throw new Error(`${release.tag}'s SHA256SUMS lists no ${name}`)
  }

  if (sha256(file) !== expected) {
    throw new Error(`${name} doesn't match its checksum; it wasn't installed`)
  }

  return file
}

/**
 * Puts `binary` in place of the trek at `path`, unless it's that trek already: written beside it
 * and renamed over it, so a trek stopped halfway leaves the old one whole. Whether it changed.
 */
export async function replaced(path: string, binary: Uint8Array): Promise<boolean> {
  const target = await realpath(path)
  if (sha256(await readFile(target)) === sha256(binary)) {
    return false
  }

  const next = join(dirname(target), `.${basename(target)}.upgrade`)
  try {
    await writeFile(next, binary)
    await chmod(next, 0o755)
    await rename(next, target)
  } catch (error) {
    await rm(next, { force: true })
    throw error
  }

  return true
}
