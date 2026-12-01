import type { StepView } from "@srctrek/core"
import { useEffect, useState } from "react"

/**
 * The lines of the files a step's link cites, read once each, by path; read again only when the
 * cited paths change, as a view is built afresh on every draw.
 */
export function useCitedFiles(view: StepView | undefined): ReadonlyMap<string, readonly string[]> {
  const [files, setFiles] = useState<ReadonlyMap<string, readonly string[]>>(new Map())
  const key = [...new Set(view?.came_from?.cites.map((cite) => cite.path) ?? [])].join("\n")

  useEffect(() => {
    let current = true
    const paths = key === "" ? [] : key.split("\n")
    void Promise.all(
      paths.map(async (path) => {
        const text = await Bun.file(path)
          .text()
          .catch(() => "")
        return [path, text.split("\n")] as const
      }),
    ).then((read) => current && setFiles(new Map(read)))
    return () => {
      current = false
    }
  }, [key])

  return files
}

/** A cited line's code, trimmed, from the files read; empty until read, or where it can't be. */
export const codeIn =
  (files: ReadonlyMap<string, readonly string[]>) => (path: string, line: number) =>
    files.get(path)?.[line - 1]?.trim() ?? ""
