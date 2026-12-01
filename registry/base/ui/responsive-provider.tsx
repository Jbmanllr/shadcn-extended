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
  type ResponsiveConfig,
} from "@/lib/responsive-config"

export type AnyResponsiveConfig = ResponsiveConfig<
  Readonly<Record<string, string>>
>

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

  const mergedConfig = useMemo<AnyResponsiveConfig>(() => {
    const nextBreakpoints = breakpoints ?? parentConfig.breakpoints
    const nextDefaultResponsive =
      defaultResponsive ?? parentConfig.defaultResponsive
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
    breakpoints,
    defaultResponsive,
    drawerEdge,
    parentConfig,
    sheetEdge,
    ssrBreakpoint,
    ssrInputCapability,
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
