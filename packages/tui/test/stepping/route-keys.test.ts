import { expect, test } from "bun:test"
import type { RouteStop } from "../../src/stepping/route"
import { viewsOf } from "../../src/stepping/route-keys"

const stop = (id: string, repo: string): RouteStop => ({
  id,
  number: Number(id.slice(1)),
  depth: 0,
  kind: "call",
  from: undefined,
  hop: false,
  through: undefined,
  repo,
  repoChange: undefined,
  name: id,
  file: "main.ts",
  line: 1,
  summary: "",
  values: [],
  changed: false,
  flag: undefined,
  visited: false,
})

test("tab goes by repo only in a trek through several", () => {
  expect(viewsOf([stop("s1", "web"), stop("s2", "api")])).toEqual(["calls", "repos", "files"])
  expect(viewsOf([stop("s1", "web"), stop("s2", "web")])).toEqual(["calls", "files"])
})
