"use client"

import { use, useMemo, useState, type ReactNode } from "react"

import {
  ResponsiveBreakpointConfigContext,
  ResponsiveConfigContext,
  ResponsiveDefaultEdgeContext,
  ResponsiveDefaultResponsiveContext,
  useResponsiveConfig,
  type AnyResponsiveConfig,
  type ResponsiveBreakpointConfig,
  type ResponsiveDefaultEdge,
} from "@/hooks/use-responsive-surface"
import {
  InputCapabilityContext,
  type InputCapability,
  type InputCapabilityContextValue,
} from "@/lib/input-capability-context"
import {
  responsiveBreakpoints,
  type Breakpoint,
  type DefaultResponsiveInput,
  type NamedBreakpoint,
  type ResponsiveConfig,
} from "@/lib/responsive-config"
import {
  areResponsiveInputsEqual,
  cloneAndFreezeResponsiveInput,
  warnUnknownResponsiveConfig,
} from "@/lib/responsive-engine"

export { useResponsiveConfig }

const EMPTY_OVERRIDDEN_BREAKPOINTS: ReadonlySet<string> =
  /*#__PURE__*/ new Set<string>()

function setOwnBreakpointEntry(
  target: Record<string, string>,
  key: string,
  value: string,
): void {
  if (key === "__proto__") {
    Object.defineProperty(target, key, {
      value,
      enumerable: true,
      configurable: true,
      writable: false,
    })
  } else {
    target[key] = value
  }
}

function areBreakpointsEqual(
  a: Readonly<Record<string, string | undefined>> | undefined,
  b: Readonly<Record<string, string | undefined>> | undefined,
): boolean {
  const hasA = a != null && typeof a === "object"
  const hasB = b != null && typeof b === "object"
  if (!hasA && !hasB) {
    return true
  }
  if (!hasA || !hasB) {
    return false
  }
  if (a === b) {
    return true
  }
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  let indexA = 0
  let indexB = 0
  while (indexA < keysA.length || indexB < keysB.length) {
    while (indexA < keysA.length) {
      const key = keysA[indexA]
      if (key !== undefined && typeof a[key] === "string") {
        break
      }
      indexA += 1
    }
    while (indexB < keysB.length) {
      const key = keysB[indexB]
      if (key !== undefined && typeof b[key] === "string") {
        break
      }
      indexB += 1
    }
    const keyA = keysA[indexA]
    const keyB = keysB[indexB]
    if (keyA === undefined || keyB === undefined) {
      return keyA === undefined && keyB === undefined
    }
    if (keyA !== keyB || a[keyA] !== b[keyB]) {
      return false
    }
    indexA += 1
    indexB += 1
  }
  return true
}

function isStringRecord(
  record: Readonly<Record<string, string | undefined>>,
): record is Readonly<Record<string, string>> {
  for (const key of Object.keys(record)) {
    if (typeof record[key] !== "string") {
      return false
    }
  }
  return true
}

function normalizeBreakpoints(
  breakpoints: Readonly<Record<string, string | undefined>> | undefined,
): Readonly<Record<string, string>> | undefined {
  if (breakpoints == null || typeof breakpoints !== "object") {
    return undefined
  }
  if (Object.isFrozen(breakpoints) && isStringRecord(breakpoints)) {
    return breakpoints
  }
  const copy: Record<string, string> = {}
  for (const key of Object.keys(breakpoints)) {
    const value = breakpoints[key]
    if (typeof value === "string") {
      setOwnBreakpointEntry(copy, key, value)
    }
  }
  return Object.freeze(copy)
}

function areOverriddenBreakpointsEqual(
  a: ReadonlySet<string> | undefined,
  b: ReadonlySet<string> | undefined,
): boolean {
  if (a === b) {
    return true
  }
  const sizeA = a?.size ?? 0
  const sizeB = b?.size ?? 0
  if (sizeA !== sizeB) {
    return false
  }
  if (sizeA === 0 || a === undefined || b === undefined) {
    return true
  }
  for (const key of a) {
    if (!b.has(key)) {
      return false
    }
  }
  return true
}

interface MergedBreakpointsResult {
  readonly breakpoints: Readonly<Record<string, string>>
  readonly overriddenBreakpoints: ReadonlySet<string>
}

function mergeBreakpointsWithParent(
  parentBreakpoints: Readonly<Record<string, string>>,
  parentOverridden: ReadonlySet<string> | undefined,
  incoming: Readonly<Record<string, string>> | undefined,
): MergedBreakpointsResult {
  const effectiveParentOverridden =
    parentOverridden ?? EMPTY_OVERRIDDEN_BREAKPOINTS

  if (incoming === undefined) {
    return {
      breakpoints: parentBreakpoints,
      overriddenBreakpoints: effectiveParentOverridden,
    }
  }

  const incomingKeys = Object.keys(incoming)
  if (incomingKeys.length === 0) {
    return {
      breakpoints: parentBreakpoints,
      overriddenBreakpoints: effectiveParentOverridden,
    }
  }

  const isSubsetOfParent = incomingKeys.every((key) =>
    Object.hasOwn(parentBreakpoints, key),
  )

  if (!isSubsetOfParent) {
    return {
      breakpoints: incoming,
      overriddenBreakpoints: new Set<string>(incomingKeys),
    }
  }

  let anyWidthChanged = false
  for (const key of incomingKeys) {
    if (parentBreakpoints[key] !== incoming[key]) {
      anyWidthChanged = true
      break
    }
  }

  let nextBreakpoints: Readonly<Record<string, string>>
  if (!anyWidthChanged) {
    nextBreakpoints = parentBreakpoints
  } else {
    const merged: Record<string, string> = {}
    for (const tier of Object.keys(parentBreakpoints)) {
      const value = Object.hasOwn(incoming, tier)
        ? incoming[tier]
        : parentBreakpoints[tier]
      if (value !== undefined) {
        setOwnBreakpointEntry(merged, tier, value)
      }
    }
    nextBreakpoints = Object.freeze(merged)
  }

  let anyNewOverride = false
  for (const key of incomingKeys) {
    if (!effectiveParentOverridden.has(key)) {
      anyNewOverride = true
      break
    }
  }

  const nextOverridden = anyNewOverride
    ? new Set<string>([...effectiveParentOverridden, ...incomingKeys])
    : effectiveParentOverridden

  return {
    breakpoints: nextBreakpoints,
    overriddenBreakpoints: nextOverridden,
  }
}

function useStableValue<TInput, TNormalized extends TInput = TInput>(
  value: TInput,
  isEqual: (a: TInput, b: TInput) => boolean,
  normalize: (value: TInput) => TNormalized,
): TNormalized {
  const [stableValue, setStableValue] = useState<TNormalized>(() =>
    normalize(value),
  )

  if (!isEqual(stableValue, value)) {
    const nextValue = normalize(value)
    if (!isEqual(stableValue, nextValue)) {
      setStableValue(nextValue)
      return nextValue
    }
  }

  return stableValue
}

export type ResponsiveProviderTier<
  TBreakpoints extends Readonly<Record<string, string | undefined>> =
    typeof responsiveBreakpoints,
> = [keyof TBreakpoints] extends [never]
  ? Breakpoint
  : [Exclude<Extract<keyof TBreakpoints, string>, NamedBreakpoint>] extends [
        never,
      ]
    ? Breakpoint
    : "base" | Extract<keyof TBreakpoints, string>

export interface ResponsiveProviderProps<
  TBreakpoints extends Readonly<Record<string, string | undefined>> =
    typeof responsiveBreakpoints,
> {
  readonly breakpoints?: TBreakpoints
  readonly defaultResponsive?: DefaultResponsiveInput<
    ResponsiveProviderTier<TBreakpoints>
  >
  readonly defaultEdge?: Partial<ResponsiveConfig["defaultEdge"]>
  readonly ssrBreakpoint?: ResponsiveProviderTier<TBreakpoints>
  readonly ssrInputCapability?: InputCapability
  readonly inputCapability?: InputCapability
  readonly children: ReactNode
}

export function ResponsiveProvider<
  TBreakpoints extends Readonly<Record<string, string | undefined>> =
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
    Readonly<Record<string, string | undefined>> | undefined,
    Readonly<Record<string, string>> | undefined
  >(breakpoints, areBreakpointsEqual, normalizeBreakpoints)

  const stableDefaultResponsive = useStableValue<
    DefaultResponsiveInput<string> | undefined
  >(defaultResponsive, areResponsiveInputsEqual, cloneAndFreezeResponsiveInput)

  const nextSsrBreakpoint = ssrBreakpoint ?? parentConfig.ssrBreakpoint

  const mergedBreakpointConfig = useMemo<ResponsiveBreakpointConfig>(() => {
    const {
      breakpoints: nextBreakpoints,
      overriddenBreakpoints: nextOverriddenBreakpoints,
    } = mergeBreakpointsWithParent(
      parentBreakpointConfig.breakpoints,
      parentBreakpointConfig.overriddenBreakpoints,
      stableBreakpoints,
    )

    if (
      nextBreakpoints === parentBreakpointConfig.breakpoints &&
      nextSsrBreakpoint === parentBreakpointConfig.ssrBreakpoint &&
      areOverriddenBreakpointsEqual(
        nextOverriddenBreakpoints,
        parentBreakpointConfig.overriddenBreakpoints,
      )
    ) {
      return parentBreakpointConfig
    }
    return Object.freeze({
      breakpoints: nextBreakpoints,
      ssrBreakpoint: nextSsrBreakpoint,
      overriddenBreakpoints: nextOverriddenBreakpoints,
    })
  }, [stableBreakpoints, nextSsrBreakpoint, parentBreakpointConfig])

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
