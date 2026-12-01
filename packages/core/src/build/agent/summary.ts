type Fields = Record<string, unknown>

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parsedFields(line: string): Fields | undefined {
  try {
    const value: unknown = JSON.parse(line)
    return isFields(value) ? value : undefined
  } catch {
    return undefined
  }
}

/**
 * What the agent said last, from the JSON summary its output ends with when run with the option
 * for one: Claude's `result`. None when the output doesn't end with one that has it.
 */
export function agentSummary(output: readonly string[]): string | undefined {
  const last = output.findLast((line) => line.trim() !== "")
  if (last === undefined) {
    return undefined
  }

  const result = parsedFields(last.trim())?.["result"]
  return typeof result === "string" && result.trim() !== "" ? result : undefined
}
