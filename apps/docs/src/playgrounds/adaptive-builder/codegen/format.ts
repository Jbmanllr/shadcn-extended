import { formatPropertyKey } from "../../format-property-key"
import { BREAKPOINTS } from "../../../shared/breakpoints"
import type { Breakpoint } from "@/lib/responsive-config"

export const indent = (lines: readonly string[], pad: string) =>
  lines.map((l) => (l.length === 0 ? "" : `${pad}${l}`))

export const splitBlock = (raw: string) => raw.split("\n")

export function formatCollapseRule(
  map: Partial<Record<Breakpoint, number>>,
): string {
  const entries = BREAKPOINTS.flatMap((bp) => {
    const v = map[bp]
    if (v === undefined) return []
    const key = formatPropertyKey(bp)
    return [`${key}: ${Number.isFinite(v) ? String(v) : "Infinity"}`]
  })
  return entries.length === 0 ? "{ base: 2 }" : `{ ${entries.join(", ")} }`
}

export function formatBranchProp(
  bp: Breakpoint,
  lines: readonly string[],
): string {
  const key = formatPropertyKey(bp)
  if (lines.length === 1 && lines[0] === "null") {
    return key !== bp ? `      {...{ ${key}: null }}` : `      ${bp}={null}`
  }
  if (key !== bp) {
    return `      {...{\n        ${key}: (\n${indent(lines, "          ").join("\n")}\n        ),\n      }}`
  }
  return `      ${bp}={\n${indent(lines, "        ").join("\n")}\n      }`
}
