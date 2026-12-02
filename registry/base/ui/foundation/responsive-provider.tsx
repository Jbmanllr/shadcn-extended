"use client"

import { use, useMemo, useState, type ReactNode } from "react"

import {
  InputCapabilityContext,
  type InputCapability,
  type InputCapabilityContextValue,
} from "@/lib/input-capability-context"
import {
  responsiveBreakpoints,
  type DefaultResponsiveInput,
  type DefaultResponsiveSurfaceEntry,
  type ResponsiveConfig,
} from "@/lib/responsive-config"
import {
  ResponsiveConfigContext,
  useResponsiveConfig,
  type AnyResponsiveConfig,
} from "@/lib/responsive-config-context"
import {
  isEdgeDirection,
  warnUnknownResponsiveConfig,
} from "@/lib/responsive-engine"

export { useResponsiveConfig }

function areBreakpointsEqual(
  a: Readonly<Record<string, string>> | undefined,
  b: Readonly<Record<string, string>> | undefined,
): boolean {
  if (a === b) {
    return true
  }
  if (a === undefined || b === undefined) {
    return false
  }
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) {
    return false
  }
  for (let i = 0; i < keysA.length; i += 1) {
    const keyA = keysA[i]
    if (keyA === undefined || keyA !== keysB[i] || a[keyA] !== b[keyA]) {
      return false
    }
  }
  return true
}

function normalizeBreakpoints(
  breakpoints: Readonly<Record<string, string>> | undefined,
): Readonly<Record<string, string>> | undefined {
  if (breakpoints === undefined) {
    return undefined
  }
  if (Object.isFrozen(breakpoints)) {
    return breakpoints
  }
  return Object.freeze({ ...breakpoints })
}

function areDefaultResponsiveEntriesEqual(
  a: DefaultResponsiveSurfaceEntry | undefined,
  b: DefaultResponsiveSurfaceEntry | undefined,
): boolean {
  if (a === b) {
    return true
  }
  if (a === undefined || b === undefined) {
    return false
  }
  const surfaceA = typeof a === "string" ? a : a.surface
  const surfaceB = typeof b === "string" ? b : b.surface
  if (surfaceA !== surfaceB) {
    return false
  }
  const edgeA =
    typeof a === "string"
      ? undefined
      : isEdgeDirection(a.edge)
        ? a.edge
        : undefined
  const edgeB =
    typeof b === "string"
      ? undefined
      : isEdgeDirection(b.edge)
        ? b.edge
        : undefined
  return edgeA === edgeB
}

function areDefaultResponsiveEqual(
  a: DefaultResponsiveInput<string> | undefined,
  b: DefaultResponsiveInput<string> | undefined,
): boolean {
  if (a === b) {
    return true
  }
  if (a === undefined || b === undefined) {
    return false
  }
  if (typeof a === "string" || typeof b === "string") {
    return a === b
  }
  let definedCountA = 0
  for (const key of Object.keys(a)) {
    const entryA = a[key]
    if (entryA === undefined) {
      continue
    }
    definedCountA += 1
    if (!areDefaultResponsiveEntriesEqual(entryA, b[key])) {
      return false
    }
  }
  let definedCountB = 0
  for (const key of Object.keys(b)) {
    if (b[key] !== undefined) {
      definedCountB += 1
    }
  }
  return definedCountA === definedCountB
}

function normalizeDefaultResponsive(
  value: DefaultResponsiveInput<string> | undefined,
): DefaultResponsiveInput<string> | undefined {
  if (value === undefined || typeof value === "string") {
    return value
  }
  const result: Record<string, DefaultResponsiveSurfaceEntry> = {}
  for (const tier of Object.keys(value)) {
    const entry = value[tier]
    if (entry === undefined) {
      continue
    }
    if (typeof entry === "string") {
      result[tier] = entry
    } else {
      result[tier] = isEdgeDirection(entry.edge)
        ? Object.freeze({ surface: entry.surface, edge: entry.edge })
        : entry.surface
    }
  }
  return Object.freeze(result)
}

function useStableValue<T>(
  value: T,
  isEqual: (a: T, b: T) => boolean,
  normalize: (value: T) => T,
): T {
  const [stableValue, setStableValue] = useState<T>(() => normalize(value))

  if (!isEqual(stableValue, value)) {
    const nextValue = normalize(value)
    setStableValue(nextValue)
    return nextValue
  }

  return stableValue
}

export interface ResponsiveProviderProps<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
> {
  readonly breakpoints?: TBreakpoints
  readonly defaultResponsive?: DefaultResponsiveInput<
    "base" | Extract<keyof TBreakpoints, string>
  >
  readonly defaultEdge?: Partial<ResponsiveConfig["defaultEdge"]>
  readonly ssrBreakpoint?: "base" | Extract<keyof TBreakpoints, string>
  readonly ssrInputCapability?: InputCapability
  /**
   * Optional deterministic Input Capability override (`"fine"` | `"coarse"`)
   * propagated to `InputCapabilityContext` for previews and tests without
   * mocking browser globals.
   */
  readonly inputCapability?: InputCapability
  readonly children: ReactNode
}

/**
 * Optional subtree configuration provider that merges partial responsive
 * defaults and Input Capability overrides without mutating global config.
 */
export function ResponsiveProvider<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
>({
  breakpoints,
  defaultResponsive,
  defaultEdge,
  ssrBreakpoint,
  ssrInputCapability,
  inputCapability,
  children,
}: ResponsiveProviderProps<TBreakpoints>) {
  const parentConfig = use(ResponsiveConfigContext)
  const parentInputCapability = use(InputCapabilityContext)

  const drawerEdge = defaultEdge?.drawer
  const sheetEdge = defaultEdge?.sheet

  const stableBreakpoints = useStableValue<
    Readonly<Record<string, string>> | undefined
  >(breakpoints, areBreakpointsEqual, normalizeBreakpoints)

  const stableDefaultResponsive = useStableValue<
    DefaultResponsiveInput<string> | undefined
  >(defaultResponsive, areDefaultResponsiveEqual, normalizeDefaultResponsive)

  const mergedConfig = useMemo<AnyResponsiveConfig>(() => {
    const nextBreakpoints =
      stableBreakpoints === undefined ||
      areBreakpointsEqual(stableBreakpoints, parentConfig.breakpoints)
        ? parentConfig.breakpoints
        : stableBreakpoints

    const nextDefaultResponsive =
      stableDefaultResponsive === undefined ||
      areDefaultResponsiveEqual(
        stableDefaultResponsive,
        parentConfig.defaultResponsive,
      )
        ? parentConfig.defaultResponsive
        : stableDefaultResponsive

    const nextDrawerEdge = drawerEdge ?? parentConfig.defaultEdge.drawer
    const nextSheetEdge = sheetEdge ?? parentConfig.defaultEdge.sheet
    const nextSsrBreakpoint = ssrBreakpoint ?? parentConfig.ssrBreakpoint
    const nextSsrInputCapability =
      ssrInputCapability ?? parentConfig.ssrInputCapability

    const edgeUnchanged =
      nextDrawerEdge === parentConfig.defaultEdge.drawer &&
      nextSheetEdge === parentConfig.defaultEdge.sheet

    if (
      nextBreakpoints === parentConfig.breakpoints &&
      nextDefaultResponsive === parentConfig.defaultResponsive &&
      edgeUnchanged &&
      nextSsrBreakpoint === parentConfig.ssrBreakpoint &&
      nextSsrInputCapability === parentConfig.ssrInputCapability
    ) {
      return parentConfig
    }

    return Object.freeze({
      breakpoints: nextBreakpoints,
      defaultResponsive: nextDefaultResponsive,
      defaultEdge: edgeUnchanged
        ? parentConfig.defaultEdge
        : Object.freeze({
            drawer: nextDrawerEdge,
            sheet: nextSheetEdge,
          }),
      ssrBreakpoint: nextSsrBreakpoint,
      ssrInputCapability: nextSsrInputCapability,
    })
  }, [
    drawerEdge,
    parentConfig,
    sheetEdge,
    ssrBreakpoint,
    ssrInputCapability,
    stableBreakpoints,
    stableDefaultResponsive,
  ])

  warnUnknownResponsiveConfig(mergedConfig)

  const mergedInputCapabilityValue =
    useMemo<InputCapabilityContextValue>(() => {
      const nextInputCapability =
        inputCapability ?? parentInputCapability.inputCapability
      const nextSsrInputCapability = mergedConfig.ssrInputCapability

      if (
        nextInputCapability === parentInputCapability.inputCapability &&
        nextSsrInputCapability === parentInputCapability.ssrInputCapability
      ) {
        return parentInputCapability
      }

      return Object.freeze(
        nextInputCapability !== undefined
          ? {
              inputCapability: nextInputCapability,
              ssrInputCapability: nextSsrInputCapability,
            }
          : {
              ssrInputCapability: nextSsrInputCapability,
            },
      )
    }, [
      inputCapability,
      mergedConfig.ssrInputCapability,
      parentInputCapability,
    ])

  return (
    <ResponsiveConfigContext value={mergedConfig}>
      <InputCapabilityContext value={mergedInputCapabilityValue}>
        {children}
      </InputCapabilityContext>
    </ResponsiveConfigContext>
  )
}
