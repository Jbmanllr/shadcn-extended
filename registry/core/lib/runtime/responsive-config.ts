export type EdgeDirection = "bottom" | "top" | "left" | "right"

export type InputCapability = "fine" | "coarse"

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

export type AdaptedSurface = "drawer" | "sheet"

export type AdaptedSurfaceWithEdge = `${AdaptedSurface}-${EdgeDirection}`

/**
 * Canonical adapted Surface literal: bare `"drawer"` or `"sheet"` (inherits
 * `config.defaultEdge`), or an explicit hyphenated Edge Direction literal such
 * as `"drawer-bottom"` or `"sheet-left"`.
 */
export type AdaptedSurfaceSpec = AdaptedSurface | AdaptedSurfaceWithEdge

export type DefaultResponsiveSurfaceSpec = "native" | AdaptedSurfaceSpec

export type DefaultResponsiveInput<TBreakpoint extends string = Breakpoint> =
  | TBreakpoint
  | Readonly<
      Partial<Record<TBreakpoint, DefaultResponsiveSurfaceSpec | undefined>>
    >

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
   * Single source of truth for the deterministic SSR Input Capability default
   * (`"fine"` | `"coarse"`), consumed by `input-capability-context` and
   * `<ResponsiveProvider>` so editing this file applies everywhere while
   * keeping `responsive-config` 100% pure RSC-safe TypeScript.
   */
  ssrInputCapability: "fine",
} as const satisfies ResponsiveConfig
