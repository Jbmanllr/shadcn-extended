"use client"

import { createContext, use, useMemo, type ReactNode } from "react"

import {
  InputCapabilityContext,
  type InputCapability,
  type InputCapabilityContextValue,
} from "@/lib/input-capability-context"
import {
  responsiveBreakpoints,
  responsiveConfig,
  type DefaultResponsiveInput,
  type DefaultResponsiveSurfaceEntry,
  type EdgeDirection,
  type ResponsiveConfig,
} from "@/lib/responsive-config"

export type AnyResponsiveConfig = ResponsiveConfig<
  Readonly<Record<string, string>>
>

function isEdgeDirection(value: unknown): value is EdgeDirection {
  return (
    value === "bottom" ||
    value === "top" ||
    value === "left" ||
    value === "right"
  )
}

function serializeBreakpoints(
  breakpoints: Readonly<Record<string, string>> | undefined,
): string | null {
  if (breakpoints === undefined) {
    return null
  }
  return JSON.stringify(Object.entries(breakpoints))
}

function parseBreakpointsKey(key: string): Readonly<Record<string, string>> {
  const parsed: unknown = JSON.parse(key)
  const result: Record<string, string> = {}
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (
        Array.isArray(item) &&
        typeof item[0] === "string" &&
        typeof item[1] === "string"
      ) {
        result[item[0]] = item[1]
      }
    }
  }
  return Object.freeze(result)
}

function serializeDefaultResponsive(
  value: DefaultResponsiveInput<string> | undefined,
): string | null {
  if (value === undefined) {
    return null
  }
  if (typeof value === "string") {
    return `s:${value}`
  }
  const entries: Array<readonly [string, string, EdgeDirection | undefined]> =
    []
  for (const tier of Object.keys(value).sort()) {
    const entry = value[tier]
    if (entry === undefined) {
      continue
    }
    if (typeof entry === "string") {
      entries.push([tier, entry, undefined])
    } else {
      entries.push([tier, entry.surface, entry.edge])
    }
  }
  return `m:${JSON.stringify(entries)}`
}

function parseDefaultResponsiveKey(
  key: string,
): DefaultResponsiveInput<string> {
  if (key.startsWith("s:")) {
    return key.slice(2)
  }
  const parsed: unknown = JSON.parse(key.slice(2))
  const result: Record<string, DefaultResponsiveSurfaceEntry> = {}
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (!Array.isArray(item) || typeof item[0] !== "string") {
        continue
      }
      const tier = item[0]
      const surface = item[1]
      const edge = item[2]
      if (surface === "native") {
        result[tier] = "native"
      } else if (surface === "drawer" || surface === "sheet") {
        result[tier] = isEdgeDirection(edge)
          ? Object.freeze({ surface, edge })
          : surface
      }
    }
  }
  return Object.freeze(result)
}

/**
 * React context holding the active responsive configuration.
 * Defaults directly to `responsiveConfig` so zero root Provider is required.
 */
export const ResponsiveConfigContext =
  createContext<AnyResponsiveConfig>(responsiveConfig)

export function useResponsiveConfig(): AnyResponsiveConfig {
  return use(ResponsiveConfigContext)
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

  const breakpointsKey = serializeBreakpoints(breakpoints)
  const defaultResponsiveKey = serializeDefaultResponsive(defaultResponsive)

  const stableBreakpoints = useMemo<
    Readonly<Record<string, string>> | undefined
  >(
    () =>
      breakpointsKey === null ? undefined : parseBreakpointsKey(breakpointsKey),
    [breakpointsKey],
  )

  const stableDefaultResponsive = useMemo<
    DefaultResponsiveInput<string> | undefined
  >(
    () =>
      defaultResponsiveKey === null
        ? undefined
        : parseDefaultResponsiveKey(defaultResponsiveKey),
    [defaultResponsiveKey],
  )

  const mergedConfig = useMemo<AnyResponsiveConfig>(() => {
    const parentBreakpointsKey = serializeBreakpoints(parentConfig.breakpoints)
    const nextBreakpoints =
      stableBreakpoints === undefined || breakpointsKey === parentBreakpointsKey
        ? parentConfig.breakpoints
        : stableBreakpoints

    const parentDefaultResponsiveKey = serializeDefaultResponsive(
      parentConfig.defaultResponsive,
    )
    const nextDefaultResponsive =
      stableDefaultResponsive === undefined ||
      defaultResponsiveKey === parentDefaultResponsiveKey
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
    breakpointsKey,
    defaultResponsiveKey,
    drawerEdge,
    parentConfig,
    sheetEdge,
    ssrBreakpoint,
    ssrInputCapability,
    stableBreakpoints,
    stableDefaultResponsive,
  ])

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
