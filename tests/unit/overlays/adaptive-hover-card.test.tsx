import { act, type ComponentProps, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { AdaptiveHoverCardDemo } from "../../../registry/shadcn/examples/overlays/adaptive-hover-card-demo"
import { Button } from "@/components/ui/button"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveHoverCard,
  AdaptiveHoverCardBody,
  AdaptiveHoverCardClose,
  AdaptiveHoverCardContent,
  AdaptiveHoverCardDescription,
  AdaptiveHoverCardFooter,
  AdaptiveHoverCardHeader,
  AdaptiveHoverCardTitle,
  AdaptiveHoverCardTrigger,
  AdaptiveLinkHoverCard,
  useAdaptiveHoverCardSurface,
  type AdaptiveHoverCardCoarseSurface,
  type AdaptiveHoverCardProps,
  type AdaptiveHoverCardSurface,
} from "@/components/ui/adaptive-hover-card"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  compileResponsiveTable,
  type EdgeDirection,
  type InputCapability,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
} from "@/lib/responsive-engine"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

function resolveHoverCardViaSsr(options: {
  readonly ssrBreakpoint?: "base" | "sm" | "md"
  readonly inputCapability?: InputCapability
  readonly defaultEdge?: Partial<ResponsiveConfig["defaultEdge"]>
  readonly responsive?: AdaptiveHoverCardProps["responsive"]
  readonly coarseSurface?: AdaptiveHoverCardCoarseSurface
}) {
  let observedResolved:
    ResolvedSurfaceVariant<AdaptiveHoverCardSurface> | undefined
  let observedModal: unknown

  function Probe() {
    const surfaceState = useAdaptiveHoverCardSurface()
    observedResolved = surfaceState.resolved
    observedModal = surfaceState.modal
    return null
  }

  renderToString(
    <ResponsiveProvider
      ssrBreakpoint={options.ssrBreakpoint ?? "md"}
      inputCapability={options.inputCapability ?? "fine"}
      defaultEdge={options.defaultEdge}
    >
      <AdaptiveHoverCard
        sheetSurface={sheetSurface}
        responsive={options.responsive}
        coarseSurface={options.coarseSurface}
      >
        <Probe />
      </AdaptiveHoverCard>
    </ResponsiveProvider>,
  )

  return { resolved: observedResolved!, modal: observedModal }
}

describe("AdaptiveHoverCard Stage 1 x Stage 2 arbitration", () => {
  const drawerEdges: readonly EdgeDirection[] = [
    "bottom",
    "top",
    "left",
    "right",
  ]
  const sheetEdges: readonly EdgeDirection[] = [
    "bottom",
    "top",
    "left",
    "right",
  ]

  const coarseSurfaces: readonly AdaptiveHoverCardCoarseSurface[] = [
    "hover-card",
    "popover",
    "drawer",
    "drawer-bottom",
    "drawer-top",
    "drawer-left",
    "drawer-right",
    "sheet",
    "sheet-bottom",
    "sheet-top",
    "sheet-left",
    "sheet-right",
  ]

  it("keeps hover-card whenever Input Capability is fine regardless of coarseSurface", () => {
    for (const coarseSurface of coarseSurfaces) {
      expect(
        resolveHoverCardViaSsr({ inputCapability: "fine", coarseSurface })
          .resolved,
      ).toEqual({ surface: "hover-card" })
    }
  })

  it("resolves every coarseSurface entry from a frozen 10-entry singleton table when Stage 1 is hover-card and capability is coarse", () => {
    const seenSingletons = new Set<object>()

    const hc = resolveHoverCardViaSsr({
      inputCapability: "coarse",
      coarseSurface: "hover-card",
    }).resolved
    expect(hc).toEqual({ surface: "hover-card" })
    expect(Object.isFrozen(hc)).toBe(true)
    expect(
      resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface: "hover-card",
      }).resolved,
    ).toBe(hc)
    seenSingletons.add(hc)

    const pop = resolveHoverCardViaSsr({
      inputCapability: "coarse",
      coarseSurface: "popover",
    }).resolved
    expect(pop).toEqual({ surface: "popover" })
    expect(Object.isFrozen(pop)).toBe(true)
    expect(
      resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface: "popover",
      }).resolved,
    ).toBe(pop)
    seenSingletons.add(pop)

    const expectedSwipes = {
      bottom: "down",
      top: "up",
      left: "left",
      right: "right",
    } as const

    for (const edge of drawerEdges) {
      const resolved = resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface: `drawer-${edge}`,
      }).resolved
      expect(resolved).toEqual({
        surface: "drawer",
        edge,
        swipeDirection: expectedSwipes[edge],
      })
      expect(Object.isFrozen(resolved)).toBe(true)
      expect(
        resolveHoverCardViaSsr({
          inputCapability: "coarse",
          coarseSurface: `drawer-${edge}`,
        }).resolved,
      ).toBe(resolved)
      seenSingletons.add(resolved)
    }

    for (const edge of sheetEdges) {
      const resolved = resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface: `sheet-${edge}`,
      }).resolved
      expect(resolved).toEqual({
        surface: "sheet",
        edge,
      })
      expect(Object.isFrozen(resolved)).toBe(true)
      expect(
        resolveHoverCardViaSsr({
          inputCapability: "coarse",
          coarseSurface: `sheet-${edge}`,
        }).resolved,
      ).toBe(resolved)
      seenSingletons.add(resolved)
    }

    // Bare "drawer" / "sheet" use defaultEdge and return the exact same singletons.
    expect(
      resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface: "drawer",
      }).resolved,
    ).toBe(
      resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface: "drawer-bottom",
      }).resolved,
    )
    expect(
      resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface: "drawer",
        defaultEdge: { drawer: "top", sheet: "left" },
      }).resolved,
    ).toBe(
      resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface: "drawer-top",
      }).resolved,
    )
    expect(
      resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface: "sheet",
      }).resolved,
    ).toBe(
      resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface: "sheet-right",
      }).resolved,
    )
    expect(
      resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface: "sheet",
        defaultEdge: { drawer: "top", sheet: "left" },
      }).resolved,
    ).toBe(
      resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface: "sheet-left",
      }).resolved,
    )

    expect(seenSingletons.size).toBe(10)
  })

  it("falls back to Default Fallback Surface (drawer) with a dev warning when coarseSurface is malformed", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const resolved = resolveHoverCardViaSsr({
        inputCapability: "coarse",
        coarseSurface:
          "sheet-hover-invalid" as unknown as AdaptiveHoverCardCoarseSurface,
      }).resolved
      expect(resolved).toEqual({
        surface: "drawer",
        edge: "bottom",
        swipeDirection: "down",
      })
      expect(warnSpy).toHaveBeenCalledTimes(1)
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("never downgrades a Stage 1 Drawer or Sheet across any Input Capability or coarseSurface", () => {
    const capabilities: readonly InputCapability[] = ["fine", "coarse"]
    const stage1Entries: readonly (
      `drawer-${EdgeDirection}` | `sheet-${EdgeDirection}`
    )[] = [
      ...drawerEdges.map((edge) => `drawer-${edge}` as const),
      ...sheetEdges.map((edge) => `sheet-${edge}` as const),
    ]

    for (const stage1Entry of stage1Entries) {
      const expected = resolveHoverCardViaSsr({
        ssrBreakpoint: "base",
        inputCapability: "fine",
        responsive: { base: stage1Entry },
      }).resolved
      for (const capability of capabilities) {
        for (const coarseSurface of coarseSurfaces) {
          expect(
            resolveHoverCardViaSsr({
              ssrBreakpoint: "base",
              inputCapability: capability,
              responsive: { base: stage1Entry },
              coarseSurface,
            }).resolved,
          ).toBe(expected)
        }
      }
    }
  })

  it("resolves the full Breakpoint x Input Capability x coarseSurface matrix cleanly", () => {
    const responsive: AdaptiveHoverCardProps["responsive"] = {
      base: "drawer-bottom",
      sm: "sheet-left",
      md: "hover-card",
    }

    expect(
      resolveHoverCardViaSsr({
        ssrBreakpoint: "base",
        inputCapability: "coarse",
        responsive,
        coarseSurface: "popover",
      }).resolved,
    ).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(
      resolveHoverCardViaSsr({
        ssrBreakpoint: "sm",
        inputCapability: "coarse",
        responsive,
        coarseSurface: "hover-card",
      }).resolved,
    ).toEqual({
      surface: "sheet",
      edge: "left",
    })
    expect(
      resolveHoverCardViaSsr({
        ssrBreakpoint: "md",
        inputCapability: "fine",
        responsive,
        coarseSurface: "popover",
      }).resolved,
    ).toEqual({
      surface: "hover-card",
    })
    expect(
      resolveHoverCardViaSsr({
        ssrBreakpoint: "md",
        inputCapability: "coarse",
        responsive,
        coarseSurface: "popover",
      }).resolved,
    ).toEqual({
      surface: "popover",
    })
  })
})

describe("AdaptiveHoverCard default modal & anchor guard", () => {
  it("defaults hover-card and popover to non-modal and Drawer/Sheet to modal", () => {
    expect(
      resolveHoverCardViaSsr({ ssrBreakpoint: "md", inputCapability: "fine" })
        .modal,
    ).toBe(false)
    expect(
      resolveHoverCardViaSsr({
        ssrBreakpoint: "md",
        inputCapability: "coarse",
        coarseSurface: "popover",
      }).modal,
    ).toBe(false)
    expect(
      resolveHoverCardViaSsr({ ssrBreakpoint: "base", inputCapability: "fine" })
        .modal,
    ).toBe(true)
    expect(
      resolveHoverCardViaSsr({
        ssrBreakpoint: "md",
        inputCapability: "coarse",
        coarseSurface: "sheet",
      }).modal,
    ).toBe(true)
  })
})

describe("AdaptiveHoverCard & AdaptiveLinkHoverCard SSR", () => {
  it("compiles zero viewport transitions for default AdaptiveLinkHoverCard (responsive='base') and renders native anchor on SSR", () => {
    const compiled = compileResponsiveTable("base", "hover-card")
    expect(compiled.transitions).toEqual([])

    const html = renderToString(
      <AdaptiveLinkHoverCard>
        <AdaptiveHoverCardTrigger href="https://example.com/ada">
          @ada
        </AdaptiveHoverCardTrigger>
        <AdaptiveHoverCardContent>
          <AdaptiveHoverCardHeader>
            <AdaptiveHoverCardTitle>Ada Lovelace</AdaptiveHoverCardTitle>
          </AdaptiveHoverCardHeader>
        </AdaptiveHoverCardContent>
      </AdaptiveLinkHoverCard>,
    )

    expect(html).toContain("<a ")
    expect(html).toContain('href="https://example.com/ada"')
    expect(html).toContain('data-slot="hover-card-trigger"')
    expect(html).toContain('data-surface="hover-card"')
    expect(html).not.toContain('aria-haspopup="dialog"')
  })

  it("renders AdaptiveHoverCard as semantic <button type='button'> on hover-card SSR and adapts across ResponsiveProvider overrides", () => {
    const fineDesktopHtml = renderToString(
      <AdaptiveHoverCard>
        <AdaptiveHoverCardTrigger>@ada</AdaptiveHoverCardTrigger>
        <AdaptiveHoverCardContent>
          <AdaptiveHoverCardHeader>
            <AdaptiveHoverCardTitle>Ada Lovelace</AdaptiveHoverCardTitle>
            <AdaptiveHoverCardDescription>
              Mathematician
            </AdaptiveHoverCardDescription>
          </AdaptiveHoverCardHeader>
          <AdaptiveHoverCardBody>
            <p>First programmer</p>
          </AdaptiveHoverCardBody>
          <AdaptiveHoverCardFooter>
            <AdaptiveHoverCardClose>Done</AdaptiveHoverCardClose>
          </AdaptiveHoverCardFooter>
        </AdaptiveHoverCardContent>
      </AdaptiveHoverCard>,
    )

    expect(fineDesktopHtml).toContain("<button")
    expect(fineDesktopHtml).toContain('type="button"')
    expect(fineDesktopHtml).toContain('data-slot="hover-card-trigger"')
    expect(fineDesktopHtml).toContain('data-surface="hover-card"')

    const coarseDesktopHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="coarse">
        <AdaptiveHoverCard>
          <AdaptiveHoverCardTrigger>@ada</AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            <AdaptiveHoverCardTitle>Ada Lovelace</AdaptiveHoverCardTitle>
          </AdaptiveHoverCardContent>
        </AdaptiveHoverCard>
      </ResponsiveProvider>,
    )

    expect(coarseDesktopHtml).toContain('data-slot="popover-trigger"')
    expect(coarseDesktopHtml).toContain('data-surface="popover"')

    const mobileDrawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base" inputCapability="fine">
        <AdaptiveHoverCard>
          <AdaptiveHoverCardTrigger>@ada</AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            <AdaptiveHoverCardTitle>Ada Lovelace</AdaptiveHoverCardTitle>
          </AdaptiveHoverCardContent>
        </AdaptiveHoverCard>
      </ResponsiveProvider>,
    )

    expect(mobileDrawerHtml).toContain('data-slot="drawer-trigger"')
    expect(mobileDrawerHtml).toContain('data-surface="drawer"')
    expect(mobileDrawerHtml).toContain('data-edge="bottom"')

    const coarseSheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="coarse">
        <AdaptiveHoverCard
          sheetSurface={sheetSurface}
          coarseSurface="sheet-left"
        >
          <AdaptiveHoverCardTrigger>@ada</AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            <AdaptiveHoverCardTitle>Ada Lovelace</AdaptiveHoverCardTitle>
          </AdaptiveHoverCardContent>
        </AdaptiveHoverCard>
      </ResponsiveProvider>,
    )

    expect(coarseSheetHtml).toContain('data-slot="sheet-trigger"')
    expect(coarseSheetHtml).toContain('data-surface="sheet"')
    expect(coarseSheetHtml).toContain('data-edge="left"')
  })

  it("renders detached handle triggers cleanly during SSR", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly name: string }>()
    const html = renderToString(
      <div>
        <AdaptiveHoverCardTrigger
          handle={handle}
          id="author-ada"
          payload={{ name: "Ada" }}
        >
          @ada
        </AdaptiveHoverCardTrigger>
        <AdaptiveHoverCard handle={handle}>
          {({ payload }) => (
            <AdaptiveHoverCardContent>
              <AdaptiveHoverCardTitle>
                {payload?.name ?? "Unknown"}
              </AdaptiveHoverCardTitle>
            </AdaptiveHoverCardContent>
          )}
        </AdaptiveHoverCard>
      </div>,
    )

    expect(html).toContain('id="author-ada"')
    expect(html).toContain('data-slot="hover-card-trigger"')
    expect(html).toContain("<button")
  })

  it("renders HoverCardNativeClose with accessible role, tabIndex, and aria-disabled when nativeButton={false}", () => {
    const enabledHtml = renderToString(
      <AdaptiveHoverCard>
        <AdaptiveHoverCardClose nativeButton={false} render={<span />}>
          Dismiss span
        </AdaptiveHoverCardClose>
      </AdaptiveHoverCard>,
    )

    expect(enabledHtml).toContain("<span")
    expect(enabledHtml).toContain('role="button"')
    expect(enabledHtml).toContain('tabindex="0"')
    expect(enabledHtml).toContain('data-slot="adaptive-hover-card-close"')
    expect(enabledHtml).toContain('data-surface="hover-card"')

    const disabledHtml = renderToString(
      <AdaptiveHoverCard>
        <AdaptiveHoverCardClose nativeButton={false} disabled render={<span />}>
          Disabled dismiss
        </AdaptiveHoverCardClose>
      </AdaptiveHoverCard>,
    )

    expect(disabledHtml).toContain('role="button"')
    expect(disabledHtml).toContain('aria-disabled="true"')
    expect(disabledHtml).not.toContain('tabindex="0"')
  })

  it("never emits invalid HTML disabled attribute on AdaptiveLinkHoverCard <a> trigger", () => {
    const html = renderToString(
      <AdaptiveLinkHoverCard>
        <AdaptiveHoverCardTrigger href="https://example.com/ada" disabled>
          @ada
        </AdaptiveHoverCardTrigger>
      </AdaptiveLinkHoverCard>,
    )

    expect(html).toContain("<a ")
    expect(html).toContain('aria-disabled="true"')
    expect(html).toContain('data-trigger-disabled=""')
    expect(html).not.toMatch(/<a[^>]*\sdisabled(?:=|\s|>)/)
  })

  it("preserves custom render props on AdaptiveHoverCardTitle and AdaptiveHoverCardDescription on hover-card surface", () => {
    const html = renderToString(
      <AdaptiveHoverCard>
        <AdaptiveHoverCardTitle render={<span data-custom-title="yes" />}>
          Ada Lovelace
        </AdaptiveHoverCardTitle>
        <AdaptiveHoverCardDescription render={<div data-custom-desc="yes" />}>
          Mathematician
        </AdaptiveHoverCardDescription>
      </AdaptiveHoverCard>,
    )

    expect(html).toContain('<span data-custom-title="yes"')
    expect(html).toContain('data-slot="adaptive-hover-card-title"')
    expect(html).toContain('<div data-custom-desc="yes"')
    expect(html).toContain('data-slot="adaptive-hover-card-description"')
  })

  it("preserves all anchor attributes for both element and function render props on adapted AdaptiveLinkHoverCard Surfaces", () => {
    const surfaces = [
      {
        label: "popover",
        ssrBreakpoint: "md" as const,
        inputCapability: "coarse" as const,
        coarseSurface: "popover" as const,
        expectedSlot: "popover-trigger",
      },
      {
        label: "drawer",
        ssrBreakpoint: "base" as const,
        inputCapability: "fine" as const,
        coarseSurface: "popover" as const,
        expectedSlot: "drawer-trigger",
      },
      {
        label: "sheet",
        ssrBreakpoint: "md" as const,
        inputCapability: "coarse" as const,
        coarseSurface: "sheet-right" as const,
        expectedSlot: "sheet-trigger",
      },
    ]

    for (const surfaceCase of surfaces) {
      const elementRenderHtml = renderToString(
        <ResponsiveProvider
          ssrBreakpoint={surfaceCase.ssrBreakpoint}
          inputCapability={surfaceCase.inputCapability}
        >
          <AdaptiveLinkHoverCard
            sheetSurface={sheetSurface}
            responsive="md"
            coarseSurface={surfaceCase.coarseSurface}
          >
            <AdaptiveHoverCardTrigger
              href="https://example.com/spec"
              target="_blank"
              rel="noopener noreferrer"
              download="spec.pdf"
              hrefLang="en-US"
              ping="https://example.com/ping"
              referrerPolicy="no-referrer"
              render={<a data-kind="element-link" />}
            >
              Element link
            </AdaptiveHoverCardTrigger>
          </AdaptiveLinkHoverCard>
        </ResponsiveProvider>,
      )

      expect(elementRenderHtml).toContain(
        `data-slot="${surfaceCase.expectedSlot}"`,
      )
      expect(elementRenderHtml).toContain('data-kind="element-link"')
      expect(elementRenderHtml).toContain('href="https://example.com/spec"')
      expect(elementRenderHtml).toContain('target="_blank"')
      expect(elementRenderHtml).toContain('rel="noopener noreferrer"')
      expect(elementRenderHtml).toContain('download="spec.pdf"')
      expect(elementRenderHtml).toContain('hrefLang="en-US"')
      expect(elementRenderHtml).toContain('ping="https://example.com/ping"')
      expect(elementRenderHtml).toContain('referrerPolicy="no-referrer"')

      const functionRenderHtml = renderToString(
        <ResponsiveProvider
          ssrBreakpoint={surfaceCase.ssrBreakpoint}
          inputCapability={surfaceCase.inputCapability}
        >
          <AdaptiveLinkHoverCard
            sheetSurface={sheetSurface}
            responsive="md"
            coarseSurface={surfaceCase.coarseSurface}
          >
            <AdaptiveHoverCardTrigger
              href="https://example.com/fn-spec"
              target="_blank"
              rel="noopener noreferrer"
              download="fn-spec.pdf"
              hrefLang="fr"
              ping="https://example.com/fn-ping"
              referrerPolicy="origin"
              render={(props, state) => (
                <a
                  {...props}
                  data-kind="function-link"
                  data-state-open={String(state.open)}
                />
              )}
            >
              Function link
            </AdaptiveHoverCardTrigger>
          </AdaptiveLinkHoverCard>
        </ResponsiveProvider>,
      )

      expect(functionRenderHtml).toContain(
        `data-slot="${surfaceCase.expectedSlot}"`,
      )
      expect(functionRenderHtml).toContain('data-kind="function-link"')
      expect(functionRenderHtml).toContain('data-state-open="false"')
      expect(functionRenderHtml).toContain('href="https://example.com/fn-spec"')
      expect(functionRenderHtml).toContain('target="_blank"')
      expect(functionRenderHtml).toContain('rel="noopener noreferrer"')
      expect(functionRenderHtml).toContain('download="fn-spec.pdf"')
      expect(functionRenderHtml).toContain('hrefLang="fr"')
      expect(functionRenderHtml).toContain('ping="https://example.com/fn-ping"')
      expect(functionRenderHtml).toContain('referrerPolicy="origin"')
    }
  })

  it("preserves explicit anchor attributes on element render over trigger fallback attributes matching native hover-card", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="coarse">
        <AdaptiveLinkHoverCard responsive="md" coarseSurface="popover">
          <AdaptiveHoverCardTrigger
            href="https://example.com/fallback"
            target="_blank"
            rel="noopener"
            render={<a href="https://example.com/explicit" />}
          >
            Override link
          </AdaptiveHoverCardTrigger>
        </AdaptiveLinkHoverCard>
      </ResponsiveProvider>,
    )

    expect(html).toContain('href="https://example.com/explicit"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noopener"')
  })

  it("suppresses href, stamps disabled/aria-disabled semantics, and forwards disabled to native button entity custom renders across render forms", () => {
    const elLinkHtml = renderToString(
      <AdaptiveLinkHoverCard>
        <AdaptiveHoverCardTrigger
          disabled
          render={<a href="https://example.com/el-blocked" />}
        >
          Disabled element link
        </AdaptiveHoverCardTrigger>
      </AdaptiveLinkHoverCard>,
    )
    expect(elLinkHtml).not.toContain("href=")
    expect(elLinkHtml).toContain('role="link"')
    expect(elLinkHtml).toContain('aria-disabled="true"')
    expect(elLinkHtml).toContain('data-disabled=""')
    expect(elLinkHtml).toContain('data-trigger-disabled=""')
    expect(elLinkHtml).not.toMatch(/<a[^>]*\sdisabled(?:=|\s|>)/)

    const fnLinkHtml = renderToString(
      <AdaptiveLinkHoverCard>
        <AdaptiveHoverCardTrigger
          disabled
          render={(props) => (
            <a {...props} href="https://example.com/fn-blocked" />
          )}
        >
          Disabled function link
        </AdaptiveHoverCardTrigger>
      </AdaptiveLinkHoverCard>,
    )
    expect(fnLinkHtml).not.toContain("href=")
    expect(fnLinkHtml).toContain('role="link"')
    expect(fnLinkHtml).toContain('aria-disabled="true"')
    expect(fnLinkHtml).toContain('data-disabled=""')
    expect(fnLinkHtml).toContain('data-trigger-disabled=""')
    expect(fnLinkHtml).not.toMatch(/<a[^>]*\sdisabled(?:=|\s|>)/)

    const entityBtnHtml = renderToString(
      <AdaptiveHoverCard>
        <AdaptiveHoverCardTrigger
          disabled
          render={<Button variant="outline" />}
        >
          Disabled entity button
        </AdaptiveHoverCardTrigger>
      </AdaptiveHoverCard>,
    )
    expect(entityBtnHtml).toMatch(/<button[^>]*\sdisabled(?:=|\s|>)/)
    expect(entityBtnHtml).toContain('data-disabled=""')
    expect(entityBtnHtml).toContain('data-trigger-disabled=""')

    const entityNonButtonHtml = renderToString(
      <AdaptiveHoverCard>
        <AdaptiveHoverCardTrigger
          disabled
          nativeButton={false}
          render={<span tabIndex={0} />}
        >
          Disabled span entity
        </AdaptiveHoverCardTrigger>
      </AdaptiveHoverCard>,
    )
    expect(entityNonButtonHtml).toContain('aria-disabled="true"')
    expect(entityNonButtonHtml).toContain('data-disabled=""')
    expect(entityNonButtonHtml).toContain('data-trigger-disabled=""')
    expect(entityNonButtonHtml).not.toMatch(/<span[^>]*\sdisabled(?:=|\s|>)/)

    // Function-form <a> on rootKind="entity" strips href + invalid disabled and stamps role="link" + aria-disabled
    const entityFnLinkHtml = renderToString(
      <AdaptiveHoverCard>
        <AdaptiveHoverCardTrigger
          disabled
          render={(props) => (
            <a {...props} href="https://example.com/entity-fn" />
          )}
        >
          Disabled entity fn link
        </AdaptiveHoverCardTrigger>
      </AdaptiveHoverCard>,
    )
    expect(entityFnLinkHtml).not.toContain("href=")
    expect(entityFnLinkHtml).toContain('role="link"')
    expect(entityFnLinkHtml).toContain('aria-disabled="true"')
    expect(entityFnLinkHtml).not.toMatch(/<a[^>]*\sdisabled(?:=|\s|>)/)
  })

  it("isolates AdaptiveHoverCardContent from volatile state.open in production SSR", () => {
    vi.stubEnv("NODE_ENV", "production")
    try {
      const closedHtml = renderToString(
        <AdaptiveHoverCard open={false}>
          <AdaptiveHoverCardTrigger>Open</AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>Prod Body</AdaptiveHoverCardContent>
        </AdaptiveHoverCard>,
      )
      const openHtml = renderToString(
        <AdaptiveHoverCard open>
          <AdaptiveHoverCardTrigger>Open</AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>Prod Body</AdaptiveHoverCardContent>
        </AdaptiveHoverCard>,
      )
      expect(closedHtml).toContain("Open")
      expect(openHtml).toContain("Open")
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it("reuses nativeHandle from useAnchoredOverlayController without duplicate getPrimitiveHandle lookups and aligns adapted Sheet body spacing", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly name: string }>()
    const getPrimitiveSpy = vi.spyOn(handle, "getPrimitiveHandle")

    renderToString(
      <AdaptiveHoverCard handle={handle}>
        <span>Root only</span>
      </AdaptiveHoverCard>,
    )
    expect(getPrimitiveSpy).toHaveBeenCalledTimes(1)
    expect(getPrimitiveSpy).toHaveBeenCalledWith(
      "hover-card",
      expect.any(Function),
    )

    getPrimitiveSpy.mockClear()
    renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="coarse">
        <AdaptiveHoverCard handle={handle} coarseSurface="popover">
          <span>Popover root</span>
        </AdaptiveHoverCard>
      </ResponsiveProvider>,
    )
    expect(getPrimitiveSpy).toHaveBeenCalledTimes(1)
    expect(getPrimitiveSpy).toHaveBeenCalledWith(
      "popover",
      expect.any(Function),
    )

    const sheetBodyHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="coarse">
        <AdaptiveHoverCard
          sheetSurface={sheetSurface}
          coarseSurface="sheet-right"
        >
          <AdaptiveHoverCardBody data-testid="hc-sheet-body">
            Sheet details
          </AdaptiveHoverCardBody>
        </AdaptiveHoverCard>
      </ResponsiveProvider>,
    )
    expect(sheetBodyHtml).toContain('data-surface="sheet"')
    expect(sheetBodyHtml).toContain("-my-1")
    expect(sheetBodyHtml).toContain("first:pt-4")
    expect(sheetBodyHtml).toContain("last:pb-4")
  })

  it("renders AdaptiveHoverCardDemo with entity, native/opted link, and detached handle rows cleanly on SSR", () => {
    const demoHtml = renderToString(<AdaptiveHoverCardDemo />)
    expect(demoHtml).toContain("@ada_lovelace")
    expect(demoHtml).toContain("@grace_hopper")
    expect(demoHtml).toContain("@alan_turing")
    expect(demoHtml).toContain("Detached")
  })

  it("forwards explicit button type on native HoverCard Surface for default entity and custom button renders while omitting type on link triggers (astra:F23)", () => {
    const defaultResetHtml = renderToString(
      <AdaptiveHoverCard>
        <AdaptiveHoverCardTrigger type="reset">
          Reset entity
        </AdaptiveHoverCardTrigger>
      </AdaptiveHoverCard>,
    )
    expect(defaultResetHtml).toMatch(/<button[^>]*type="reset"/)

    const defaultSubmitHtml = renderToString(
      <AdaptiveHoverCard>
        <AdaptiveHoverCardTrigger type="submit">
          Submit entity
        </AdaptiveHoverCardTrigger>
      </AdaptiveHoverCard>,
    )
    expect(defaultSubmitHtml).toMatch(/<button[^>]*type="submit"/)

    const fnRenderResetHtml = renderToString(
      <AdaptiveHoverCard>
        <AdaptiveHoverCardTrigger
          type="reset"
          render={(props) => <button {...props} />}
        >
          Custom reset
        </AdaptiveHoverCardTrigger>
      </AdaptiveHoverCard>,
    )
    expect(fnRenderResetHtml).toMatch(/<button[^>]*type="reset"/)

    const linkTriggerHtml = renderToString(
      <AdaptiveLinkHoverCard>
        <AdaptiveHoverCardTrigger href="https://example.com" type="reset">
          Docs link
        </AdaptiveHoverCardTrigger>
      </AdaptiveLinkHoverCard>,
    )
    expect(linkTriggerHtml).toContain('href="https://example.com"')
    expect(linkTriggerHtml).not.toContain('type="reset"')
  })

  it("does not synchronously schedule trigger focus restoration inside controlled open={true} onOpenChange before open transitions to false (astra:F10 / neon:F5)", () => {
    const focusSpy = vi.fn()
    const fakeTrigger = {
      isConnected: true,
      focus: focusSpy,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as HTMLElement
    const fakeDoc = { activeElement: null }
    const queuedMicrotasks: Array<() => void> = []

    vi.stubGlobal("document", fakeDoc)
    vi.stubGlobal(
      "queueMicrotask",
      vi.fn((cb: () => void) => {
        queuedMicrotasks.push(cb)
      }),
    )

    try {
      let capturedHoverCardOnOpenChange:
        | ((
            open: boolean,
            details: {
              readonly reason: string
              readonly isCanceled: boolean
              cancel(): void
              allowPropagation(): void
              readonly isPropagationAllowed: boolean
              readonly event: Event
              readonly trigger?: Element
            },
          ) => void)
        | null = null
      const tree = AdaptiveHoverCard({
        open: true,
        onOpenChange: () => {
          // Controlled consumer intentionally ignores Escape without calling cancel()
        },
        children: <span>Trigger body</span>,
      }) as {
        readonly type: (props: Record<string, unknown>) => {
          readonly props?: {
            readonly children?: {
              readonly props?: {
                readonly children?: {
                  readonly props?: {
                    readonly children?: {
                      readonly props?: {
                        readonly onOpenChange?: typeof capturedHoverCardOnOpenChange
                      }
                    }
                  }
                }
              }
            }
          }
        }
        readonly props: Record<string, unknown>
      }

      function CaptureHoverCardRoot({
        onCapture,
      }: {
        readonly onCapture: (
          handler: typeof capturedHoverCardOnOpenChange,
        ) => void
      }) {
        const rendered = tree.type(tree.props)
        onCapture(
          rendered.props?.children?.props?.children?.props?.children?.props
            ?.onOpenChange ?? null,
        )
        return rendered as React.ReactNode
      }

      renderToString(
        <CaptureHoverCardRoot
          onCapture={(handler) => {
            capturedHoverCardOnOpenChange = handler
          }}
        />,
      )

      expect(capturedHoverCardOnOpenChange).toBeTypeOf("function")

      for (const reason of ["escape-key", "imperative-action"] as const) {
        let canceled = false
        capturedHoverCardOnOpenChange!(false, {
          reason,
          event: new Event("close"),
          trigger: fakeTrigger,
          cancel() {
            canceled = true
          },
          allowPropagation() {},
          get isCanceled() {
            return canceled
          },
          isPropagationAllowed: false,
        })
      }

      while (queuedMicrotasks.length > 0) {
        queuedMicrotasks.shift()!()
      }

      // Controlled open stayed true -> focus must NEVER be stolen back to trigger
      expect(focusSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("applies Tailwind v4-safe motion-reduce animation suppression on hover-card and popover Surfaces (neon:F6)", () => {
    const requiredTokens = [
      "motion-reduce:animate-none",
      "motion-reduce:data-open:animate-none",
      "motion-reduce:data-closed:animate-none",
      "motion-reduce:transition-none",
      "motion-reduce:duration-0",
    ] as const

    function CaptureContentClass({
      onCapture,
    }: {
      readonly onCapture: (className: string | undefined) => void
    }) {
      const element = AdaptiveHoverCardContent({
        children: <span>Hover card body</span>,
      }) as ReactElement<{ readonly className?: string }>
      onCapture(element.props.className)
      return null
    }

    let hoverCardClassName: string | undefined
    renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
        <AdaptiveHoverCard responsive="md">
          <CaptureContentClass
            onCapture={(cls) => {
              hoverCardClassName = cls
            }}
          />
        </AdaptiveHoverCard>
      </ResponsiveProvider>,
    )

    expect(hoverCardClassName).toBeDefined()
    for (const token of requiredTokens) {
      expect(hoverCardClassName).toContain(token)
    }

    let popoverClassName: string | undefined
    renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="coarse">
        <AdaptiveHoverCard responsive="md" coarseSurface="popover">
          <CaptureContentClass
            onCapture={(cls) => {
              popoverClassName = cls
            }}
          />
        </AdaptiveHoverCard>
      </ResponsiveProvider>,
    )

    expect(popoverClassName).toBeDefined()
    expect(popoverClassName).toContain("w-64")
    for (const token of requiredTokens) {
      expect(popoverClassName).toContain(token)
    }
  })

  it("restores focus to opener trigger A (not last-mounted trigger B) on inline multi-trigger Escape and imperative close (#1)", async () => {
    class FakeHoverElement {
      readonly nodeType: number
      readonly tagName: string
      readonly ownerDocument: unknown
      readonly childNodes: FakeHoverElement[] = []
      readonly attributes = new Map<string, string>()
      readonly style: Record<string, string> = {}
      parentNode: FakeHoverElement | null = null
      nodeValue: string | null = null
      focusCalls = 0
      constructor(tag: string, doc: unknown, nodeType = 1) {
        this.tagName = tag.toUpperCase()
        this.ownerDocument = doc
        this.nodeType = nodeType
      }
      get firstChild() {
        return this.childNodes[0] ?? null
      }
      get isConnected() {
        return true
      }
      appendChild(child: FakeHoverElement) {
        child.parentNode = this
        this.childNodes.push(child)
        return child
      }
      insertBefore(child: FakeHoverElement, refNode: FakeHoverElement | null) {
        child.parentNode = this
        const idx = refNode ? this.childNodes.indexOf(refNode) : -1
        if (idx >= 0) {
          this.childNodes.splice(idx, 0, child)
        } else {
          this.childNodes.push(child)
        }
        return child
      }
      removeChild(child: FakeHoverElement) {
        const idx = this.childNodes.indexOf(child)
        if (idx >= 0) {
          this.childNodes.splice(idx, 1)
        }
        child.parentNode = null
        return child
      }
      setAttribute(name: string, value: string) {
        this.attributes.set(name, String(value))
      }
      removeAttribute(name: string) {
        this.attributes.delete(name)
      }
      getAttribute(name: string) {
        return this.attributes.get(name) ?? null
      }
      hasAttribute(name: string) {
        return this.attributes.has(name)
      }
      contains(other: unknown): boolean {
        return (
          other === this ||
          this.childNodes.some((child) => child.contains(other))
        )
      }
      focus() {
        this.focusCalls += 1
        ;(this.ownerDocument as { activeElement: unknown }).activeElement = this
      }
      addEventListener() {}
      removeEventListener() {}
    }

    const prevActEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    const queuedMicrotasks: Array<() => void> = []
    const fakeDoc = {
      nodeType: 9,
      activeElement: null as unknown,
      defaultView: null as unknown,
      createElement: (tag: string) => new FakeHoverElement(tag, fakeDoc, 1),
      createElementNS: (_ns: string, tag: string) =>
        new FakeHoverElement(tag, fakeDoc, 1),
      createTextNode: (text: string) => {
        const node = new FakeHoverElement("#text", fakeDoc, 3)
        node.nodeValue = text
        return node
      },
      createComment: (text: string) => {
        const node = new FakeHoverElement("#comment", fakeDoc, 8)
        node.nodeValue = text
        return node
      },
      addEventListener() {},
      removeEventListener() {},
    }
    const fakeWin = {
      document: fakeDoc,
      Node: FakeHoverElement,
      Element: FakeHoverElement,
      HTMLElement: FakeHoverElement,
      HTMLButtonElement: FakeHoverElement,
      HTMLIFrameElement: class {},
      matchMedia: () => ({
        matches: false,
        media: "",
        addEventListener() {},
        removeEventListener() {},
        removeListener() {},
      }),
      addEventListener() {},
      removeEventListener() {},
    }
    fakeDoc.defaultView = fakeWin

    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("document", fakeDoc)
    vi.stubGlobal("Node", FakeHoverElement)
    vi.stubGlobal("Element", FakeHoverElement)
    vi.stubGlobal("HTMLElement", FakeHoverElement)
    vi.stubGlobal(
      "queueMicrotask",
      vi.fn((cb: () => void) => {
        queuedMicrotasks.push(cb)
      }),
    )

    let capturedOnOpenChange:
      | ((
          nextOpen: boolean,
          details: {
            readonly reason: string
            readonly isCanceled: boolean
            cancel(): void
            allowPropagation(): void
            readonly isPropagationAllowed: boolean
            readonly event: Event
            readonly trigger?: Element
          },
        ) => void)
      | null = null

    vi.resetModules()
    vi.doMock("@/components/ui/hover-card", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("@/components/ui/hover-card")>()
      return {
        ...actual,
        HoverCard(props: ComponentProps<typeof actual.HoverCard>) {
          capturedOnOpenChange = (props.onOpenChange ??
            null) as typeof capturedOnOpenChange
          return actual.HoverCard(props)
        },
      }
    })

    const rootEl = new FakeHoverElement("div", fakeDoc, 1)
    const root = createRoot(rootEl as unknown as HTMLElement)
    try {
      const [
        { ResponsiveProvider: ScopedResponsiveProvider },
        {
          AdaptiveHoverCard: ScopedHoverCard,
          AdaptiveHoverCardTrigger: ScopedHoverCardTrigger,
        },
      ] = await Promise.all([
        import("@/components/ui/responsive-provider"),
        import("@/components/ui/adaptive-hover-card"),
      ])

      let triggerA: FakeHoverElement | null = null
      let triggerB: FakeHoverElement | null = null
      const actionsRef: {
        current: { close(): void; unmount(): void } | null
      } = { current: null }

      await act(async () => {
        root.render(
          <ScopedResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
            <ScopedHoverCard responsive="base" actionsRef={actionsRef}>
              <ScopedHoverCardTrigger
                id="trigger-a"
                payload="A"
                ref={(node) => {
                  triggerA = node as unknown as FakeHoverElement | null
                }}
              >
                Trigger A
              </ScopedHoverCardTrigger>
              <ScopedHoverCardTrigger
                id="trigger-b"
                payload="B"
                ref={(node) => {
                  triggerB = node as unknown as FakeHoverElement | null
                }}
              >
                Trigger B
              </ScopedHoverCardTrigger>
            </ScopedHoverCard>
          </ScopedResponsiveProvider>,
        )
      })

      expect(triggerA).not.toBeNull()
      expect(triggerB).not.toBeNull()
      expect(capturedOnOpenChange).toBeTypeOf("function")

      const makeDetails = (reason: string, trigger?: Element) => {
        let canceled = false
        return {
          reason,
          event: new Event(reason),
          trigger,
          cancel() {
            canceled = true
          },
          allowPropagation() {},
          get isCanceled() {
            return canceled
          },
          isPropagationAllowed: false,
        }
      }

      // Case 1: Open from trigger A and dismiss via Escape
      await act(async () => {
        capturedOnOpenChange!(
          true,
          makeDetails("trigger-hover", triggerA as unknown as Element),
        )
      })
      fakeDoc.activeElement = null
      await act(async () => {
        capturedOnOpenChange!(false, makeDetails("escape-key"))
      })
      while (queuedMicrotasks.length > 0) {
        queuedMicrotasks.shift()!()
      }
      expect(triggerA!.focusCalls).toBe(1)
      expect(triggerB!.focusCalls).toBe(0)

      // Case 2: Open from trigger A and dismiss via imperative close()
      await act(async () => {
        capturedOnOpenChange!(
          true,
          makeDetails("trigger-hover", triggerA as unknown as Element),
        )
      })
      fakeDoc.activeElement = null
      await act(async () => {
        actionsRef.current!.close()
      })
      while (queuedMicrotasks.length > 0) {
        queuedMicrotasks.shift()!()
      }
      expect(triggerA!.focusCalls).toBe(2)
      expect(triggerB!.focusCalls).toBe(0)
    } finally {
      await act(async () => {
        root.unmount()
      })
      vi.doUnmock("@/components/ui/hover-card")
      vi.resetModules()
      vi.unstubAllGlobals()
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv
    }
  })

  it("enforces HybridSheetSurfaceOptInProps compile-time narrowing on both responsive and coarseSurface and falls back to drawer at runtime when sheetSurface is omitted", () => {
    // @ts-expect-error "sheet" in responsive requires sheetSurface
    const invalidResponsiveProps: AdaptiveHoverCardProps = {
      responsive: { base: "drawer", sm: "sheet", md: "hover-card" },
    }
    // @ts-expect-error "sheet-left" in coarseSurface requires sheetSurface
    const invalidCoarseProps: AdaptiveHoverCardProps = {
      coarseSurface: "sheet-left",
    }
    // @ts-expect-error sheetProps requires sheetSurface
    const invalidSheetProps: AdaptiveHoverCardProps = {
      sheetProps: { disablePointerDismissal: true },
    }
    expect(invalidResponsiveProps).toBeDefined()
    expect(invalidCoarseProps).toBeDefined()
    expect(invalidSheetProps).toBeDefined()

    const fallbackResponsiveHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="md"
        defaultResponsive={{ base: "drawer", md: "sheet-left" }}
      >
        <AdaptiveHoverCard>
          <AdaptiveHoverCardTrigger>@ada</AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            <AdaptiveHoverCardTitle>Ada</AdaptiveHoverCardTitle>
          </AdaptiveHoverCardContent>
        </AdaptiveHoverCard>
      </ResponsiveProvider>,
    )
    expect(fallbackResponsiveHtml).toContain('data-slot="drawer-trigger"')
    expect(fallbackResponsiveHtml).toContain('data-surface="drawer"')
    expect(fallbackResponsiveHtml).not.toContain('data-slot="sheet-trigger"')
  })
})
