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
  type ResponsiveConfig,
} from "@/lib/responsive-config"
import {
  ResponsiveBreakpointConfigContext,
  ResponsiveConfigContext,
  ResponsiveDefaultEdgeContext,
  ResponsiveDefaultResponsiveContext,
  useResponsiveConfig,
  type AnyResponsiveConfig,
  type ResponsiveBreakpointConfig,
  type ResponsiveDefaultEdge,
} from "@/lib/responsive-config-context"
import {
  areResponsiveInputsEqual,
  cloneAndFreezeResponsiveInput,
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

function useStableValue<T>(
  value: T,
  isEqual: (a: T, b: T) => boolean,
  normalize: (value: T) => T,
): T {
  const [stableValue, setStableValue] = useState<T>(() => normalize(value))

  if (!isEqual(stableValue, value)) {
    const nextValue = normalize(value)
    if (!isEqual(stableValue, nextValue)) {
      setStableValue(nextValue)
      return nextValue
    }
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
  readonly inputCapability?: InputCapability
  readonly children: ReactNode
}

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
  const parentBreakpointConfig = use(ResponsiveBreakpointConfigContext)
  const parentInputCapability = use(InputCapabilityContext)

  const drawerEdge = defaultEdge?.drawer
  const sheetEdge = defaultEdge?.sheet

  const stableBreakpoints = useStableValue<
    Readonly<Record<string, string>> | undefined
  >(breakpoints, areBreakpointsEqual, normalizeBreakpoints)

  const stableDefaultResponsive = useStableValue<
    DefaultResponsiveInput<string> | undefined
  >(defaultResponsive, areResponsiveInputsEqual, cloneAndFreezeResponsiveInput)

  const nextBreakpoints =
    stableBreakpoints === undefined ||
    areBreakpointsEqual(stableBreakpoints, parentConfig.breakpoints)
      ? parentConfig.breakpoints
      : stableBreakpoints

  const nextSsrBreakpoint = ssrBreakpoint ?? parentConfig.ssrBreakpoint

  const mergedBreakpointConfig = useMemo<ResponsiveBreakpointConfig>(() => {
    if (
      nextBreakpoints === parentBreakpointConfig.breakpoints &&
      nextSsrBreakpoint === parentBreakpointConfig.ssrBreakpoint
    ) {
      return parentBreakpointConfig
    }
    return Object.freeze({
      breakpoints: nextBreakpoints,
      ssrBreakpoint: nextSsrBreakpoint,
    })
  }, [nextBreakpoints, nextSsrBreakpoint, parentBreakpointConfig])

  const nextDrawerEdge = drawerEdge ?? parentConfig.defaultEdge.drawer
  const nextSheetEdge = sheetEdge ?? parentConfig.defaultEdge.sheet

  const mergedDefaultEdge = useMemo<ResponsiveDefaultEdge>(() => {
    if (
      nextDrawerEdge === parentConfig.defaultEdge.drawer &&
      nextSheetEdge === parentConfig.defaultEdge.sheet
    ) {
      return parentConfig.defaultEdge
    }
    return Object.freeze({
      drawer: nextDrawerEdge,
      sheet: nextSheetEdge,
    })
  }, [nextDrawerEdge, nextSheetEdge, parentConfig.defaultEdge])

  const nextDefaultResponsive =
    stableDefaultResponsive === undefined ||
    areResponsiveInputsEqual(
      stableDefaultResponsive,
      parentConfig.defaultResponsive,
    )
      ? parentConfig.defaultResponsive
      : stableDefaultResponsive

  const nextSsrInputCapability =
    ssrInputCapability ?? parentConfig.ssrInputCapability

  const mergedConfig = useMemo<AnyResponsiveConfig>(() => {
    if (
      mergedBreakpointConfig.breakpoints === parentConfig.breakpoints &&
      nextDefaultResponsive === parentConfig.defaultResponsive &&
      mergedDefaultEdge === parentConfig.defaultEdge &&
      mergedBreakpointConfig.ssrBreakpoint === parentConfig.ssrBreakpoint &&
      nextSsrInputCapability === parentConfig.ssrInputCapability
    ) {
      return parentConfig
    }

    return Object.freeze({
      breakpoints: mergedBreakpointConfig.breakpoints,
      defaultResponsive: nextDefaultResponsive,
      defaultEdge: mergedDefaultEdge,
      ssrBreakpoint: mergedBreakpointConfig.ssrBreakpoint,
      ssrInputCapability: nextSsrInputCapability,
    })
  }, [
    mergedBreakpointConfig,
    mergedDefaultEdge,
    nextDefaultResponsive,
    nextSsrInputCapability,
    parentConfig,
  ])

  // Run synchronously so SSR renders also surface misconfigured Breakpoints.
  warnUnknownResponsiveConfig(mergedConfig)

  const mergedInputCapabilityValue =
    useMemo<InputCapabilityContextValue>(() => {
      const nextInputCapability =
        inputCapability ?? parentInputCapability.inputCapability
      const nextSsrInputCapabilityValue = mergedConfig.ssrInputCapability

      if (
        nextInputCapability === parentInputCapability.inputCapability &&
        nextSsrInputCapabilityValue === parentInputCapability.ssrInputCapability
      ) {
        return parentInputCapability
      }

      return Object.freeze(
        nextInputCapability !== undefined
          ? {
              inputCapability: nextInputCapability,
              ssrInputCapability: nextSsrInputCapabilityValue,
            }
          : {
              ssrInputCapability: nextSsrInputCapabilityValue,
            },
      )
    }, [
      inputCapability,
      mergedConfig.ssrInputCapability,
      parentInputCapability,
    ])

  return (
    <ResponsiveConfigContext value={mergedConfig}>
      <ResponsiveBreakpointConfigContext value={mergedBreakpointConfig}>
        <ResponsiveDefaultEdgeContext value={mergedDefaultEdge}>
          <ResponsiveDefaultResponsiveContext
            value={mergedConfig.defaultResponsive}
          >
            <InputCapabilityContext value={mergedInputCapabilityValue}>
              {children}
            </InputCapabilityContext>
          </ResponsiveDefaultResponsiveContext>
        </ResponsiveDefaultEdgeContext>
      </ResponsiveBreakpointConfigContext>
    </ResponsiveConfigContext>
  )
}
