import {
  responsiveBreakpoints,
  type Breakpoint,
  type NamedBreakpoint,
} from "@/lib/responsive-config"

const named = Object.keys(responsiveBreakpoints).filter(
  (tier): tier is NamedBreakpoint => Object.hasOwn(responsiveBreakpoints, tier),
)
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

// Labels and host estimates assume a 16px rem. Live previews use media queries.
export const BREAKPOINT_MIN_WIDTH_PX = mapBreakpoints((tier) => {
  if (tier === "base") return 0
  const rem: `${number}rem` = responsiveBreakpoints[tier]
  return Number.parseFloat(rem) * 16
})
