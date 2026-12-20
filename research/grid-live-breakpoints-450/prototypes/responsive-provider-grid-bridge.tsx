"use client"

import { useMemo } from "react"

import { GRID_BREAKPOINTS } from "@/components/ui/shadcn-extended/grid-breakpoints"
import { useResponsiveBreakpointConfig } from "@/hooks/use-responsive-surface"

import {
  GridBreakpointScope,
  useGridBreakpointTable,
} from "./grid-breakpoint-scope"
import type {
  GridViewportOverrideInput,
  ResponsiveProviderGridBridgeProps,
} from "./types"

export type { ResponsiveProviderGridBridgeProps }

/**
 * Optional decoupled bridge connecting Core's `<ResponsiveProvider>` viewport
 * breakpoint overrides (`overriddenBreakpoints` from `#483`) to `<Grid>` via
 * `<GridBreakpointScope>`, while keeping container overrides strictly
 * independent and adopting zero stylesheets when no Grid viewport keys are
 * overridden.
 *
 * Lives in a separate module from `GridBreakpointScope` so standalone
 * Mechanism A consumers ship `0 B` of Core (`registry/core/`) runtime code.
 */
export function ResponsiveProviderGridBridge({
  children,
  container,
  breakpointTable,
  className,
  "data-testid": dataTestId,
}: ResponsiveProviderGridBridgeProps) {
  const breakpointConfig = useResponsiveBreakpointConfig()
  const parentTable = useGridBreakpointTable()
  const viewportTable =
    breakpointTable?.viewport ??
    parentTable?.viewport ??
    GRID_BREAKPOINTS.viewport

  const bridgedViewport = useMemo<GridViewportOverrideInput>(() => {
    const overridden = breakpointConfig.overriddenBreakpoints
    if (overridden === undefined || overridden.size === 0) {
      return undefined
    }
    const next: Record<string, string> = {}
    let count = 0
    for (const tier of overridden) {
      if (!Object.hasOwn(viewportTable, tier)) {
        continue
      }
      const value = Object.hasOwn(breakpointConfig.breakpoints, tier)
        ? breakpointConfig.breakpoints[tier]
        : undefined
      if (typeof value === "string") {
        next[tier] = value
        count += 1
      }
    }
    return count > 0 ? Object.freeze(next) : undefined
  }, [
    breakpointConfig.breakpoints,
    breakpointConfig.overriddenBreakpoints,
    viewportTable,
  ])

  return (
    <GridBreakpointScope
      viewport={bridgedViewport}
      container={container}
      breakpointTable={breakpointTable}
      className={className}
      data-testid={dataTestId}
    >
      {children}
    </GridBreakpointScope>
  )
}
