import { type ChildProcess, spawn } from "node:child_process"
import type { SessionView, TreksResult } from "@srctrek/core"
import {
  type MessageConnection,
  StreamMessageReader,
  StreamMessageWriter,
  createMessageConnection,
} from "vscode-jsonrpc/node"

// The protocol version this extension speaks; trek serve refuses another. The extension bundles
// none of core's code, so it keeps its own copy, which the contract tests check.
export const PROTOCOL_VERSION = 1
const CLIENT = { name: "srctrek-vscode", version: "0.0.0" }

/** The moves that answer with the session's view. */
export type Move = "next" | "prev" | "over" | "out" | "into" | "goto"

// An editor started from the Dock or a launcher doesn't see the shell's PATH, so a `trek` the
// terminal finds can be missing here.
function startError(command: readonly string[], error: NodeJS.ErrnoException): Error {
  const [program] = command
  const why =
    error.code === "ENOENT"
      ? `${String(program)} isn't on the PATH this editor was started with; set srctrek.serveCommand to its full path`
      : error.message
  return new Error(`can't start ${command.join(" ")}: ${why}`)
}

/** The extension's side of the protocol: `trek serve` as a child process, started in `cwd`. */
export class TrekClient {
  private readonly proc: ChildProcess
  private readonly connection: MessageConnection
  // Rejects once trek serve can't start or stops, ending whatever request is waiting on it.
  private readonly stopped: Promise<never>

  constructor(command: readonly string[], cwd: string) {
    const [program, ...args] = command
    if (program === undefined) {
      throw new Error("no command to start trek serve")
    }
    this.proc = spawn(program, args, { cwd, stdio: ["pipe", "pipe", "inherit"] })
    this.stopped = new Promise((_, reject) => {
      this.proc.once("error", (error) => reject(startError(command, error)))
      this.proc.once("exit", (code) =>
        reject(new Error(`trek serve stopped (exit ${String(code)})`)),
      )
    })
    // reported through the request it ends; with none waiting, there's no one to tell
    this.stopped.catch(() => undefined)

    const { stdout, stdin } = this.proc
    if (stdout === null || stdin === null) {
      throw new Error("trek serve started without pipes")
    }
    this.connection = createMessageConnection(
      new StreamMessageReader(stdout),
      new StreamMessageWriter(stdin),
    )
    this.connection.listen()
  }

  initialize(): Promise<unknown> {
    return this.request("initialize", { protocol_version: PROTOCOL_VERSION, client: CLIENT })
  }

  treks(): Promise<TreksResult> {
    return this.request("treks")
  }

  open(trek: string): Promise<SessionView> {
    return this.request("open", { trek })
  }

  move(move: Move, params?: object): Promise<SessionView> {
    return this.request(move, params)
  }

  private request<T>(method: string, params?: object): Promise<T> {
    const answer =
      params === undefined
        ? this.connection.sendRequest<T>(method)
        : this.connection.sendRequest<T>(method, params)

    return Promise.race([answer, this.stopped])
  }

  close(): void {
    this.connection.dispose()
    this.proc.kill()
  }
}
