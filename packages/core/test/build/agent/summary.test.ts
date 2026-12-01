import { expect, test } from "bun:test"
import { agentSummary } from "../../../src/build/agent/summary"

const SUMMARY = JSON.stringify({
  type: "result",
  is_error: false,
  total_cost_usd: 0.21,
  result: "I couldn't build the trek: srctrek's tools aren't available.\n\n- **To fix:** add them.",
})

test("reads what the agent said last from the JSON summary its output ends with", () => {
  expect(agentSummary(["running claude", SUMMARY, ""])).toBe(
    "I couldn't build the trek: srctrek's tools aren't available.\n\n- **To fix:** add them.",
  )
})

test("has none for output that doesn't end with a summary holding what was said", () => {
  expect(agentSummary(["Error: not logged in", "run claude login"])).toBeUndefined()
  expect(agentSummary([SUMMARY, "Error: the process was killed"])).toBeUndefined()
  expect(agentSummary([JSON.stringify({ total_cost_usd: 0.2 })])).toBeUndefined()
  expect(agentSummary([JSON.stringify({ result: "  " })])).toBeUndefined()
  expect(agentSummary([])).toBeUndefined()
})
