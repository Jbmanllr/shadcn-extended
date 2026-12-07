"use client"

import { createContext, use } from "react"

import {
  responsiveConfig,
  type DefaultResponsiveInput,
  type ResponsiveConfig,
} from "@/lib/responsive-config"

export type AnyResponsiveConfig = ResponsiveConfig<
  Readonly<Record<string, string>>
>

export interface ResponsiveBreakpointConfig {
  readonly breakpoints: Readonly<Record<string, string>>
  readonly ssrBreakpoint: string
}

export type ResponsiveDefaultEdge = ResponsiveConfig["defaultEdge"]

const DEFAULT_BREAKPOINT_CONFIG: ResponsiveBreakpointConfig = Object.freeze({
  breakpoints: responsiveConfig.breakpoints,
  ssrBreakpoint: responsiveConfig.ssrBreakpoint,
})

/**
 * React context holding the active responsive configuration.
 * Defaults directly to `responsiveConfig` so zero root Provider is required.
 */
export const ResponsiveConfigContext =
  createContext<AnyResponsiveConfig>(responsiveConfig)

/**
 * Narrow internal context carrying only Breakpoint definitions and SSR tier,
 * isolating Breakpoint consumers from unrelated `defaultResponsive` or
 * `defaultEdge` updates on `ResponsiveProvider`.
 */
export const ResponsiveBreakpointConfigContext =
  createContext<ResponsiveBreakpointConfig>(DEFAULT_BREAKPOINT_CONFIG)

/**
 * Narrow internal context carrying only default Edge Directions (`drawer`, `sheet`),
 * isolating edge-only consumers from `defaultResponsive` and Breakpoint updates.
 */
export const ResponsiveDefaultEdgeContext =
  createContext<ResponsiveDefaultEdge>(responsiveConfig.defaultEdge)

/**
 * Narrow internal context carrying only `defaultResponsive`, read conditionally
 * by `useResponsiveSurface` only when the caller omits an explicit `responsive` map.
 */
export const ResponsiveDefaultResponsiveContext = createContext<
  DefaultResponsiveInput<string>
>(responsiveConfig.defaultResponsive)

export function useResponsiveConfig(): AnyResponsiveConfig {
  return use(ResponsiveConfigContext)
}

export function useResponsiveBreakpointConfig(): ResponsiveBreakpointConfig {
  return use(ResponsiveBreakpointConfigContext)
}

export function useResponsiveDefaultEdge(): ResponsiveDefaultEdge {
  return use(ResponsiveDefaultEdgeContext)
}

export function useResponsiveDefaultResponsive(): DefaultResponsiveInput<string> {
  return use(ResponsiveDefaultResponsiveContext)
}
