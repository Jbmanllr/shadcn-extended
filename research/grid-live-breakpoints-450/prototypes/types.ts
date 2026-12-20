import type { ReactNode } from "react"

import type {
  GridBreakpointClasses,
  GridContainerBreakpoint,
  GridViewportBreakpoint,
} from "@/components/ui/shadcn-extended/grid-breakpoints"

export type GridBreakpointOverrideMap<TKey extends string = string> = Readonly<
  Partial<Record<TKey, string | null | undefined>>
>

export type GridModeOverrideInput<TKey extends string = string> =
  GridBreakpointOverrideMap<TKey> | null | undefined

export type GridViewportOverrideInput = GridModeOverrideInput<
  GridViewportBreakpoint | (string & {})
>

export type GridContainerOverrideInput = GridModeOverrideInput<
  GridContainerBreakpoint | (string & {})
>

export type GridBreakpointTableOverride = Readonly<{
  viewport?: Readonly<Record<string, GridBreakpointClasses>>
  container?: Readonly<Record<string, GridBreakpointClasses>>
}>

export interface GridBreakpointScopeOptions {
  viewport?: GridViewportOverrideInput
  container?: GridContainerOverrideInput
  breakpointTable?: GridBreakpointTableOverride
  targetDocument?: Document | null
}

export interface GridBreakpointScopeProps extends GridBreakpointScopeOptions {
  children?: ReactNode
  className?: string
  "data-testid"?: string
}

export interface UseGridBreakpointScopeResult {
  scopeProps: {
    "data-grid-bp-vp"?: string
    "data-grid-bp-cq"?: string
  }
  activeViewportScopeId: string | undefined
  activeContainerScopeId: string | undefined
  effectiveViewportOverrides: Readonly<Record<string, string>>
  effectiveContainerOverrides: Readonly<Record<string, string>>
}

export interface ResponsiveProviderGridBridgeProps {
  children?: ReactNode
  container?: GridContainerOverrideInput
  breakpointTable?: GridBreakpointTableOverride
  className?: string
  "data-testid"?: string
}
