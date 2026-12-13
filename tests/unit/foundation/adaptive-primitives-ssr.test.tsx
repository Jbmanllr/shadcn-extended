import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { ByInput } from "@/components/ui/shadcn-extended/by-input"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"

describe("Brick 1 SSR semantics (<Adaptive>, <ByInput>, useBreakpointValue)", () => {
  it("renders deterministic SSR snapshots with zero wrapper DOM elements, undefined inheritance, explicit null hiding, and below-lowest empty render", () => {
    // Default ssrBreakpoint="md": base cascades to md when md omitted, md overrides when provided
    expect(
      renderToString(
        <Adaptive base={<span>Cards</span>} md={<span>Table</span>} />,
      ),
    ).toBe("<span>Table</span>")

    // undefined inherits nearest lower configured tier
    expect(
      renderToString(
        <Adaptive
          base={<span>Cards</span>}
          sm={undefined}
          md={undefined}
          lg={<span>Wide</span>}
        />,
      ),
    ).toBe("<span>Cards</span>")

    // Explicit null renders empty from that tier upward
    expect(
      renderToString(<Adaptive base={<span>Mobile Banner</span>} md={null} />),
    ).toBe("")
    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <Adaptive base={<span>Mobile Banner</span>} md={null} />
        </ResponsiveProvider>,
      ),
    ).toBe("<span>Mobile Banner</span>")

    // Below lowest configured tier renders empty (never falls back to Drawer)
    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="sm">
          <Adaptive md={<span>Desktop Sidebar</span>} />
        </ResponsiveProvider>,
      ),
    ).toBe("")

    // Preserves falsy valid ReactNode values like 0
    expect(renderToString(<Adaptive base={0} />)).toBe("0")

    // Single mounted branch guarantees zero duplicate form field names in SSR HTML
    const formHtml = renderToString(
      <Adaptive
        base={<input name="contact-email" defaultValue="mobile" />}
        md={<input name="contact-email" defaultValue="desktop" />}
      />,
    )
    expect(formHtml.match(/name="contact-email"/g)).toHaveLength(1)
    expect(formHtml).toContain('value="desktop"')
  })

  it("resolves custom <ResponsiveProvider> Breakpoints in both <Adaptive> and useBreakpointValue", () => {
    const customBreakpoints = { xs: "30rem", wide: "80rem" } as const
    type CustomTier = "base" | keyof typeof customBreakpoints

    function ValueProbe() {
      const columns = useBreakpointValue<number, CustomTier>({
        base: 1,
        xs: 2,
        wide: 4,
      })
      const optionalHint = useBreakpointValue<string, CustomTier>({
        wide: "desktop-hint",
      })
      return (
        <output
          data-cols={String(columns)}
          data-hint={optionalHint ?? "none"}
        />
      )
    }

    const xsHtml = renderToString(
      <ResponsiveProvider
        breakpoints={customBreakpoints}
        defaultResponsive="wide"
        ssrBreakpoint="xs"
      >
        <Adaptive<CustomTier>
          base={<span>Base Layout</span>}
          xs={<span>Compact Grid</span>}
          wide={<span>Full Table</span>}
        />
        <ValueProbe />
      </ResponsiveProvider>,
    )
    expect(xsHtml).toContain("<span>Compact Grid</span>")
    expect(xsHtml).toContain('data-cols="2"')
    expect(xsHtml).toContain('data-hint="none"')

    const wideHtml = renderToString(
      <ResponsiveProvider
        breakpoints={customBreakpoints}
        defaultResponsive="wide"
        ssrBreakpoint="wide"
      >
        <Adaptive<CustomTier>
          base={<span>Base Layout</span>}
          xs={<span>Compact Grid</span>}
          wide={<span>Full Table</span>}
        />
        <ValueProbe />
      </ResponsiveProvider>,
    )
    expect(wideHtml).toContain("<span>Full Table</span>")
    expect(wideHtml).toContain('data-cols="4"')
    expect(wideHtml).toContain('data-hint="desktop-hint"')
  })

  it("composes <Adaptive> and <ByInput> orthogonally across Breakpoint and Input Capability axes in SSR", () => {
    function TwoAxisLayout() {
      return (
        <Adaptive
          base={<span>Compact Stacked</span>}
          md={
            <ByInput
              fine={<span>Wide Fine Mouse</span>}
              coarse={<span>Wide Coarse Touch</span>}
            />
          }
        />
      )
    }

    // Default: md + fine
    expect(renderToString(<TwoAxisLayout />)).toBe(
      "<span>Wide Fine Mouse</span>",
    )

    // Tablet: wide (md) + coarse touch
    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="coarse">
          <TwoAxisLayout />
        </ResponsiveProvider>,
      ),
    ).toBe("<span>Wide Coarse Touch</span>")

    // Phone: compact (base) + coarse touch
    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base" inputCapability="coarse">
          <TwoAxisLayout />
        </ResponsiveProvider>,
      ),
    ).toBe("<span>Compact Stacked</span>")

    // Omitted ByInput branch renders empty
    expect(renderToString(<ByInput coarse={<span>Touch Only</span>} />)).toBe(
      "",
    )
    expect(
      renderToString(
        <ResponsiveProvider inputCapability="coarse">
          <ByInput coarse={<span>Touch Only</span>} />
        </ResponsiveProvider>,
      ),
    ).toBe("<span>Touch Only</span>")
  })

  it("enforces compile-time rejection of children, ssr='css', and unknown Breakpoint props", () => {
    // Type-only compile-time assertions (never executed at runtime)
    const _compileTimeGuards = () => {
      const validAdaptive = <Adaptive base={<span>A</span>} md={null} />
      const validAdaptiveWithOverlay = (
        <Adaptive
          overlay={{ swapPhase: "idle" }}
          base={<span>A</span>}
          md={<span>B</span>}
        />
      )
      const validSurface = (
        <Adaptive.Surface
          overlay={{ swapPhase: "idle", surface: "dropdown" }}
          drawer={<span>Drawer</span>}
          fallback={<span>Menu</span>}
        />
      )
      const unresolved = (
        <Adaptive.Surface
          // @ts-expect-error Surface requires the controller's committed Surface
          overlay={{ swapPhase: "idle" }}
          drawer={<span />}
          fallback={<span />}
        />
      )
      const missingFallback = (
        // @ts-expect-error Surface requires a live fallback when the Drawer is inactive
        <Adaptive.Surface
          overlay={{ swapPhase: "idle", surface: "drawer" }}
          drawer={<span />}
        />
      )
      const validByInput = <ByInput fine={<span>F</span>} coarse={null} />

      const badOverlayPhase = (
        <Adaptive
          // @ts-expect-error Adaptive rejects invalid overlay.swapPhase literal
          overlay={{ swapPhase: "bogus" }}
          base={<span>A</span>}
          md={<span>B</span>}
        />
      )

      // @ts-expect-error Adaptive forbids children
      const badChildren = <Adaptive base={<span>A</span>}>nope</Adaptive>

      // @ts-expect-error Adaptive forbids ssr="css"
      const badSsrCss = <Adaptive ssr="css" base={<span>A</span>} />

      // @ts-expect-error Adaptive forbids unknown Breakpoint prop by default
      const badBreakpoint = <Adaptive bogus={<span>X</span>} />

      // @ts-expect-error ByInput forbids children
      const badByInputChildren = <ByInput fine={<span>F</span>}>nope</ByInput>

      return [
        validAdaptive,
        validAdaptiveWithOverlay,
        validSurface,
        unresolved,
        missingFallback,
        validByInput,
        badOverlayPhase,
        badChildren,
        badSsrCss,
        badBreakpoint,
        badByInputChildren,
      ]
    }
    expect(typeof _compileTimeGuards).toBe("function")
  })
})
