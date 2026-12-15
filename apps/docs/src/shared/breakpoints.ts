import {
  responsiveBreakpoints,
  type Breakpoint,
  type NamedBreakpoint,
} from "@/lib/responsive-config"
import type { CompiledBreakpointTable } from "@/lib/responsive-engine"

function isNamedBreakpoint(tier: string): tier is NamedBreakpoint {
  return Object.hasOwn(responsiveBreakpoints, tier)
}

export function isBreakpoint(value: unknown): value is Breakpoint {
  return (
    typeof value === "string" && (value === "base" || isNamedBreakpoint(value))
  )
}

const named = Object.keys(responsiveBreakpoints).filter(isNamedBreakpoint)
export const BREAKPOINTS: readonly Breakpoint[] = ["base", ...named]

export function mapBreakpoints<T>(
  value: (tier: Breakpoint, index: number) => T,
): Readonly<Record<Breakpoint, T>> {
  // Object.fromEntries loses the keys even though we visit every Core tier.
  return Object.freeze(
    Object.fromEntries(
      BREAKPOINTS.map((tier, index) => [tier, value(tier, index)]),
    ),
  ) as Readonly<Record<Breakpoint, T>>
}

export const BREAKPOINT_TABLE: CompiledBreakpointTable<Breakpoint> = {
  table: mapBreakpoints((tier) => tier),
  transitions: named,
}

// Labels and host estimates assume a 16px rem. Live previews use media queries.
export const BREAKPOINT_MIN_WIDTH_PX = mapBreakpoints((tier) => {
  if (tier === "base") return 0
  const rem: `${number}rem` = responsiveBreakpoints[tier]
  return Number.parseFloat(rem) * 16
})
