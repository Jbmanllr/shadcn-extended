import type { Breakpoint } from "@/lib/responsive-config"
import { BUILDER_BREAKPOINTS } from "../adaptive-builder-catalog"

export const indent = (lines: readonly string[], pad: string) =>
  lines.map((l) => (l.length === 0 ? "" : `${pad}${l}`))

export const splitBlock = (raw: string) => raw.split("\n")

export function formatCollapseRule(
  map: Partial<Record<Breakpoint, number>>,
): string {
  const entries = BUILDER_BREAKPOINTS.flatMap((bp) => {
    const v = map[bp]
    if (v === undefined) return []
    const k = bp === "2xl" ? '"2xl"' : bp
    return [`${k}: ${Number.isFinite(v) ? String(v) : "Infinity"}`]
  })
  return entries.length === 0 ? "{ base: 2 }" : `{ ${entries.join(", ")} }`
}

export function formatBranchProp(
  bp: Breakpoint,
  lines: readonly string[],
): string {
  if (lines.length === 1 && lines[0] === "null") {
    return bp === "2xl" ? '      {...{ "2xl": null }}' : `      ${bp}={null}`
  }
  if (bp === "2xl") {
    return `      {...{\n        "2xl": (\n${indent(lines, "          ").join("\n")}\n        ),\n      }}`
  }
  return `      ${bp}={\n${indent(lines, "        ").join("\n")}\n      }`
}
