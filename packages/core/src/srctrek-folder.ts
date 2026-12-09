import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"

/** The folder in a repo where trek keeps what it saves: treks, triggers, and repos. */
const SRCTREK_FOLDER = ".srctrek"

/**
 * Makes `folder`, relative to `root`: .srctrek or a folder inside it. A .srctrek it creates gets
 * a .gitignore of `*`, so what trek saves stays out of the repo's status; one that already exists
 * is left as it is, so a deleted .gitignore, or a .srctrek a team commits, stays that way.
 */
export async function makeSrctrekFolder(root: string, folder = SRCTREK_FOLDER): Promise<void> {
  const srctrek = join(root, SRCTREK_FOLDER)
  const created = await mkdir(join(root, folder), { recursive: true })
  if (created !== srctrek) {
    return
  }

  await writeFile(join(srctrek, ".gitignore"), "*\n")
}
