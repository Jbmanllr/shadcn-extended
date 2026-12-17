import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { ByInput } from "@/components/ui/shadcn-extended/by-input"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import {
  useBreakpoint,
  useBreakpointTier,
  useBreakpointValue,
} from "@/hooks/use-responsive-surface"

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

    // Explicit false counts as a configured tier (renders empty without inheriting lower tier)
    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <Adaptive base={false} md={<span>hi</span>} />
        </ResponsiveProvider>,
      ),
    ).toBe("")
    expect(renderToString(<Adaptive base={false} md={<span>hi</span>} />)).toBe(
      "<span>hi</span>",
    )
    expect(renderToString(<Adaptive base={<span>A</span>} md={false} />)).toBe(
      "",
    )
    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <Adaptive base={<span>A</span>} md={false} />
        </ResponsiveProvider>,
      ),
    ).toBe("<span>A</span>")

    // Below lowest configured tier renders empty (never falls back to Drawer)
    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="sm">
          <Adaptive md={<span>Desktop Sidebar</span>} />
        </ResponsiveProvider>,
      ),
    ).toBe("")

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

  it("resolves useBreakpoint and useBreakpointTier across default, custom, and prototype ssrBreakpoint values", () => {
    const customBreakpoints = { xs: "30rem", wide: "80rem" } as const
    type CustomTier = "base" | keyof typeof customBreakpoints

    function TierProbe() {
      const bp = useBreakpoint()
      const tier = useBreakpointTier({ base: true, lg: true })
      const highTier = useBreakpointTier({ lg: true })
      return (
        <output
          data-bp={bp}
          data-tier={String(tier)}
          data-high={String(highTier)}
        />
      )
    }

    const defaultHtml = renderToString(<TierProbe />)
    expect(defaultHtml).toContain('data-bp="md"')
    expect(defaultHtml).toContain('data-tier="base"')
    expect(defaultHtml).toContain('data-high="null"')

    function CustomProbe() {
      const bp = useBreakpoint<CustomTier>()
      const tier = useBreakpointTier<CustomTier>({ xs: true, wide: true })
      return <output data-bp={bp} data-tier={String(tier)} />
    }

    const customHtml = renderToString(
      <ResponsiveProvider
        breakpoints={customBreakpoints}
        defaultResponsive="wide"
        ssrBreakpoint="xs"
      >
        <CustomProbe />
      </ResponsiveProvider>,
    )
    expect(customHtml).toContain('data-bp="xs"')
    expect(customHtml).toContain('data-tier="xs"')

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const protoHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint={"valueOf" as unknown as "md"}>
          <TierProbe />
        </ResponsiveProvider>,
      )
      expect(protoHtml).toContain('data-bp="base"')
      expect(protoHtml).toContain('data-tier="base"')
      expect(protoHtml).toContain('data-high="null"')

      const customProtoHtml = renderToString(
        <ResponsiveProvider
          breakpoints={customBreakpoints}
          defaultResponsive="wide"
          ssrBreakpoint={"toString" as unknown as CustomTier}
        >
          <CustomProbe />
        </ResponsiveProvider>,
      )
      expect(customProtoHtml).toContain('data-bp="base"')
      expect(customProtoHtml).toContain('data-tier="null"')
    } finally {
      warnSpy.mockRestore()
    }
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

    expect(renderToString(<TwoAxisLayout />)).toBe(
      "<span>Wide Fine Mouse</span>",
    )

    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="coarse">
          <TwoAxisLayout />
        </ResponsiveProvider>,
      ),
    ).toBe("<span>Wide Coarse Touch</span>")

    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base" inputCapability="coarse">
          <TwoAxisLayout />
        </ResponsiveProvider>,
      ),
    ).toBe("<span>Compact Stacked</span>")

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
    const validAdaptive = <Adaptive base={<span>A</span>} md={null} />
    const validAdaptiveWithOverlay = (
      <Adaptive
        overlay={{
          renderBranch: (tier, branches) =>
            tier !== null ? (branches[tier] ?? null) : null,
        }}
        base={<span>A</span>}
        md={<span>B</span>}
      />
    )
    const validByInput = <ByInput fine={<span>F</span>} coarse={null} />

    void (
      <Adaptive
        // @ts-expect-error Adaptive requires overlay.renderBranch
        overlay={{}}
        base={<span>A</span>}
        md={<span>B</span>}
      />
    )

    // @ts-expect-error Adaptive forbids children
    void (<Adaptive base={<span>A</span>}>nope</Adaptive>)

    // @ts-expect-error Adaptive forbids ssr="css"
    void (<Adaptive ssr="css" base={<span>A</span>} />)

    // @ts-expect-error Adaptive forbids unknown Breakpoint prop by default
    void (<Adaptive bogus={<span>X</span>} />)

    // @ts-expect-error ByInput forbids children
    void (<ByInput fine={<span>F</span>}>nope</ByInput>)

    const markup = renderToString(
      <ResponsiveProvider ssrBreakpoint="base" inputCapability="fine">
        {validAdaptive}
        {validAdaptiveWithOverlay}
        {validByInput}
      </ResponsiveProvider>,
    )
    expect(markup).toBe("<span>A</span><span>A</span><span>F</span>")
  })
})
