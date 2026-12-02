import {
  ssrInputCapability,
  type InputCapability,
} from "@/lib/input-capability-context"

export type EdgeDirection = "bottom" | "top" | "left" | "right"

export { ssrInputCapability, type InputCapability }

/**
 * Canonical Tailwind CSS v4 breakpoints declared in ascending order.
 * Edit this object (e.g. adding `xs: "30rem"` or `"3xl": "112rem"` in ascending order)
 * to extend the `Breakpoint` TypeScript union across your project automatically.
 */
export const responsiveBreakpoints = {
  sm: "40rem",
  md: "48rem",
  lg: "64rem",
  xl: "80rem",
  "2xl": "96rem",
} as const

export type NamedBreakpoint = keyof typeof responsiveBreakpoints

export type Breakpoint = "base" | NamedBreakpoint

export type DefaultResponsiveSurfaceEntry =
  | "native"
  | "drawer"
  | "sheet"
  | { readonly surface: "drawer" | "sheet"; readonly edge?: EdgeDirection }

export type DefaultResponsiveInput<TBreakpoint extends string = Breakpoint> =
  TBreakpoint | Partial<Record<TBreakpoint, DefaultResponsiveSurfaceEntry>>

export interface ResponsiveConfig<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
> {
  readonly breakpoints: TBreakpoints
  /**
   * Accepts a Breakpoint shorthand or a generic map using `"native"`
   * (substituted at compile time with each component's concrete Native Surface).
   */
  readonly defaultResponsive: DefaultResponsiveInput<
    "base" | Extract<keyof TBreakpoints, string>
  >
  readonly defaultEdge: {
    readonly drawer: EdgeDirection
    readonly sheet: EdgeDirection
  }
  /** Deterministic Breakpoint used on the server before client matchMedia evaluation. */
  readonly ssrBreakpoint: "base" | Extract<keyof TBreakpoints, string>
  /** Deterministic Input Capability used on the server before client pointer evaluation. */
  readonly ssrInputCapability: InputCapability
}

export const responsiveConfig = {
  breakpoints: responsiveBreakpoints,
  defaultResponsive: "md",
  defaultEdge: {
    drawer: "bottom",
    sheet: "right",
  },
  ssrBreakpoint: "md",
  /**
   * Shared single source of truth from `@/lib/input-capability-context`
   * so editing `ssrInputCapability` applies identically with or without `<ResponsiveProvider>`
   * while keeping `input-capability-context` a zero-dependency leaf.
   */
  ssrInputCapability,
} as const satisfies ResponsiveConfig
