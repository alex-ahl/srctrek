import type { StepView } from "@srctrek/core"
import { wrap } from "../ui/text"
import type { Tone } from "../ui/theme"
import { wrapValues } from "../ui/values"
import type { NarrationLine } from "./narration"
import type { Look } from "./peek"
import { SEPARATOR } from "../ui/separator"

/** A run of a detail line's text in one look: its tone, the text colour when none. */
export type DetailPart = Readonly<{ text: string; tone?: Tone; bold?: boolean }>

/**
 * A line of a step's details: its runs of text, and, for a line that leads somewhere, the step
 * enter goes to, or the cited line it opens beside the trek.
 */
export type DetailLine = Readonly<{
  parts: readonly DetailPart[]
  goes?: string
  opens?: Look
}>

/** A cited line's code, as the file has it now; empty where it can't be read. */
export type CodeAt = (path: string, line: number) => string

// Before the lines under a heading.
const INDENT = "  "

const blank: DetailLine = { parts: [] }
const plain = (text: string, look: Omit<DetailPart, "text"> = {}): DetailLine => ({
  parts: [{ text, ...look }],
})
const heading = (text: string): DetailLine => plain(text, { tone: "dim" })

// Text with the example's values marked «so», wrapped to `width`, each line `indent` in, the values
// in their tone.
function valued(text: string, width: number, indent = ""): DetailLine[] {
  return wrapValues(text, Math.max(10, width - indent.length)).map((parts) => ({
    parts: [
      { text: indent },
      ...parts.map((part) => (part.value ? { text: part.text, tone: "value" as const } : part)),
    ],
  }))
}

// "REACHED FROM  receiptEmail, line 25", enter going to it; then each cited line's code, the
// step's name lit in it, enter opening it; a link with no evidence of its own says it's guessed.
function cameFromLines(view: StepView, width: number, codeAt: CodeAt): DetailLine[] {
  const link = view.came_from
  if (link === null) {
    return []
  }

  const [only] = link.cites
  const single = link.cites.length === 1 && only !== undefined && only.file === link.file
  const name = link.name ?? link.file
  const head: DetailLine = {
    parts: [
      { text: `${link.label.toUpperCase()}  `, tone: "dim" },
      { text: name, bold: true },
      {
        text: single ? `, line ${String(only.line)}` : `${SEPARATOR}stop ${String(link.number)}`,
        tone: "dim",
      },
    ],
    goes: link.id,
  }
  const cites = link.cites.flatMap((cite): DetailLine[] => {
    const opens = {
      path: cite.path,
      line: cite.line,
      label: `evidence${SEPARATOR}${cite.file}:${String(cite.line)}`,
    }
    const code = wrap(codeAt(cite.path, cite.line), Math.max(10, width - INDENT.length))
    return [
      ...(single
        ? []
        : [plain(`${INDENT}${cite.file}, line ${String(cite.line)}`, { tone: "dim" })]),
      ...code.map((text, at) => ({
        parts: lit(text, view.name ?? ""),
        ...(at === 0 ? { opens } : {}),
      })),
    ]
  })
  const guessed = link.guessed
    ? [plain(`${INDENT}guessed: matched by name, no line cited`, { tone: "warn" })]
    : []

  return [blank, head, ...cites, ...guessed]
}

// A line of code `INDENT` in, every `name` in it lit, the part that leads to the step.
function lit(code: string, name: string): DetailPart[] {
  const pieces = name === "" ? [code] : code.split(name)
  return [
    { text: INDENT },
    ...pieces.flatMap((piece, i): DetailPart[] => [
      ...(i > 0 ? [{ text: name, tone: "accent" as const, bold: true }] : []),
      { text: piece },
    ]),
  ]
}

// Each piece of context by name and place, enter going there, its reason wrapped under it.
function contextLines(view: StepView, width: number): DetailLine[] {
  if (view.context.length === 0) {
    return []
  }

  const piece = (ref: StepView["context"][number]): DetailLine[] => [
    {
      parts: [
        { text: INDENT },
        { text: ref.name ?? ref.file, bold: true },
        { text: `${SEPARATOR}${ref.file}:${String(ref.start_line)}`, tone: "dim" },
      ],
      goes: ref.id,
    },
    ...wrap(ref.summary, Math.max(10, width - 2 * INDENT.length)).map((text) =>
      plain(`${INDENT}${INDENT}${text}`, { tone: "dim" }),
    ),
  ]
  return [blank, heading("CONTEXT"), ...view.context.flatMap(piece)]
}

function questionLines(view: StepView, width: number): DetailLine[] {
  if (view.notes.length === 0) {
    return []
  }

  const note = (each: StepView["notes"][number]): DetailLine[] => [
    blank,
    plain(`${INDENT}Q: ${each.question}`, { bold: true }),
    ...wrap(each.answer, width - 4).map((text) => plain(`    ${text}`)),
  ]
  return [blank, heading("QUESTIONS"), ...view.notes.flatMap(note)]
}

/**
 * What a step's details add to its narration, `width` wide: its details, how it was reached with
 * the evidence, its context, and its questions.
 */
export function detailLines(view: StepView, width: number, codeAt: CodeAt): DetailLine[] {
  const paragraphs = view.details?.split("\n") ?? []

  return [
    ...paragraphs.flatMap((paragraph) => [blank, ...valued(paragraph, width)]),
    ...cameFromLines(view, width, codeAt),
    ...contextLines(view, width),
    ...questionLines(view, width),
  ]
}

/** A line of the narration as a detail line: its mark, then its words, its values in their tone. */
export function asDetail(line: NarrationLine): DetailLine {
  return {
    parts: [
      ...(line.mark === undefined ? [] : [{ text: line.mark.text, tone: line.mark.tone }]),
      ...line.parts.map((part) => ({
        text: part.text,
        ...(part.value
          ? { tone: "value" as const }
          : line.tone === undefined
            ? {}
            : { tone: line.tone }),
      })),
    ],
  }
}
