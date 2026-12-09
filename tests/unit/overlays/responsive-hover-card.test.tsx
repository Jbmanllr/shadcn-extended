import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveHoverCardDemo } from "../../../registry/shadcn/examples/overlays/responsive-hover-card-demo"
import { Button } from "@/components/ui/button"
import {
  ResponsiveHoverCard,
  ResponsiveHoverCardBody,
  ResponsiveHoverCardClose,
  ResponsiveHoverCardContent,
  ResponsiveHoverCardDescription,
  ResponsiveHoverCardFooter,
  ResponsiveHoverCardHeader,
  ResponsiveHoverCardTitle,
  ResponsiveHoverCardTrigger,
  ResponsiveLinkHoverCard,
  type ResponsiveHoverCardCoarseSurface,
  type ResponsiveHoverCardProps,
  type ResponsiveHoverCardSurface,
} from "@/components/ui/responsive-hover-card"
import { useResponsiveOverlay } from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  compileResponsiveTable,
  type EdgeDirection,
  type InputCapability,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
} from "@/lib/responsive-engine"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

function resolveHoverCardViaSsr(options: {
  readonly ssrBreakpoint?: "base" | "sm" | "md"
  readonly inputCapability?: InputCapability
  readonly defaultEdge?: Partial<ResponsiveConfig["defaultEdge"]>
  readonly responsive?: ResponsiveHoverCardProps["responsive"]
  readonly coarseSurface?: ResponsiveHoverCardCoarseSurface
}) {
  let observedResolved:
    ResolvedSurfaceVariant<ResponsiveHoverCardSurface> | undefined
  let observedModal: unknown

  function Probe() {
    const { state } = useResponsiveOverlay<ResponsiveHoverCardSurface>()
    observedResolved = state.resolved
    observedModal = state.modal
    return null
  }

  renderToString(
    <ResponsiveProvider
      ssrBreakpoint={options.ssrBreakpoint ?? "md"}
      inputCapability={options.inputCapability ?? "fine"}
      defaultEdge={options.defaultEdge}
    >
      <ResponsiveHoverCard
        responsive={options.responsive}
        coarseSurface={options.coarseSurface}
      >
        <Probe />
      </ResponsiveHoverCard>
    </ResponsiveProvider>,
  )

  return { resolved: observedResolved!, modal: observedModal }
}

describe("ResponsiveHoverCard Stage 1 x Stage 2 arbitration", () => {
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

  const coarseSurfaces: readonly ResponsiveHoverCardCoarseSurface[] = [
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
          "sheet-hover-invalid" as unknown as ResponsiveHoverCardCoarseSurface,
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
    const responsive: ResponsiveHoverCardProps["responsive"] = {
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

describe("ResponsiveHoverCard default modal & anchor guard", () => {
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

describe("ResponsiveHoverCard & ResponsiveLinkHoverCard SSR", () => {
  it("compiles zero viewport transitions for default ResponsiveLinkHoverCard (responsive='base') and renders native anchor on SSR", () => {
    const compiled = compileResponsiveTable("base", "hover-card")
    expect(compiled.transitions).toEqual([])

    const html = renderToString(
      <ResponsiveLinkHoverCard>
        <ResponsiveHoverCardTrigger href="https://example.com/ada">
          @ada
        </ResponsiveHoverCardTrigger>
        <ResponsiveHoverCardContent>
          <ResponsiveHoverCardHeader>
            <ResponsiveHoverCardTitle>Ada Lovelace</ResponsiveHoverCardTitle>
          </ResponsiveHoverCardHeader>
        </ResponsiveHoverCardContent>
      </ResponsiveLinkHoverCard>,
    )

    expect(html).toContain("<a ")
    expect(html).toContain('href="https://example.com/ada"')
    expect(html).toContain('data-slot="hover-card-trigger"')
    expect(html).toContain('data-surface="hover-card"')
    expect(html).not.toContain('aria-haspopup="dialog"')
  })

  it("renders ResponsiveHoverCard as semantic <button type='button'> on hover-card SSR and adapts across ResponsiveProvider overrides", () => {
    const fineDesktopHtml = renderToString(
      <ResponsiveHoverCard>
        <ResponsiveHoverCardTrigger>@ada</ResponsiveHoverCardTrigger>
        <ResponsiveHoverCardContent>
          <ResponsiveHoverCardHeader>
            <ResponsiveHoverCardTitle>Ada Lovelace</ResponsiveHoverCardTitle>
            <ResponsiveHoverCardDescription>
              Mathematician
            </ResponsiveHoverCardDescription>
          </ResponsiveHoverCardHeader>
          <ResponsiveHoverCardBody>
            <p>First programmer</p>
          </ResponsiveHoverCardBody>
          <ResponsiveHoverCardFooter>
            <ResponsiveHoverCardClose>Done</ResponsiveHoverCardClose>
          </ResponsiveHoverCardFooter>
        </ResponsiveHoverCardContent>
      </ResponsiveHoverCard>,
    )

    expect(fineDesktopHtml).toContain("<button")
    expect(fineDesktopHtml).toContain('type="button"')
    expect(fineDesktopHtml).toContain('data-slot="hover-card-trigger"')
    expect(fineDesktopHtml).toContain('data-surface="hover-card"')

    const coarseDesktopHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="coarse">
        <ResponsiveHoverCard>
          <ResponsiveHoverCardTrigger>@ada</ResponsiveHoverCardTrigger>
          <ResponsiveHoverCardContent>
            <ResponsiveHoverCardTitle>Ada Lovelace</ResponsiveHoverCardTitle>
          </ResponsiveHoverCardContent>
        </ResponsiveHoverCard>
      </ResponsiveProvider>,
    )

    expect(coarseDesktopHtml).toContain('data-slot="popover-trigger"')
    expect(coarseDesktopHtml).toContain('data-surface="popover"')

    const mobileDrawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base" inputCapability="fine">
        <ResponsiveHoverCard>
          <ResponsiveHoverCardTrigger>@ada</ResponsiveHoverCardTrigger>
          <ResponsiveHoverCardContent>
            <ResponsiveHoverCardTitle>Ada Lovelace</ResponsiveHoverCardTitle>
          </ResponsiveHoverCardContent>
        </ResponsiveHoverCard>
      </ResponsiveProvider>,
    )

    expect(mobileDrawerHtml).toContain('data-slot="drawer-trigger"')
    expect(mobileDrawerHtml).toContain('data-surface="drawer"')
    expect(mobileDrawerHtml).toContain('data-edge="bottom"')

    const coarseSheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="coarse">
        <ResponsiveHoverCard coarseSurface="sheet-left">
          <ResponsiveHoverCardTrigger>@ada</ResponsiveHoverCardTrigger>
          <ResponsiveHoverCardContent>
            <ResponsiveHoverCardTitle>Ada Lovelace</ResponsiveHoverCardTitle>
          </ResponsiveHoverCardContent>
        </ResponsiveHoverCard>
      </ResponsiveProvider>,
    )

    expect(coarseSheetHtml).toContain('data-slot="sheet-trigger"')
    expect(coarseSheetHtml).toContain('data-surface="sheet"')
    expect(coarseSheetHtml).toContain('data-edge="left"')
  })

  it("renders detached handle triggers cleanly during SSR", () => {
    const handle = createResponsiveOverlayHandle<{ readonly name: string }>()
    const html = renderToString(
      <div>
        <ResponsiveHoverCardTrigger
          handle={handle}
          id="author-ada"
          payload={{ name: "Ada" }}
        >
          @ada
        </ResponsiveHoverCardTrigger>
        <ResponsiveHoverCard handle={handle}>
          {({ payload }) => (
            <ResponsiveHoverCardContent>
              <ResponsiveHoverCardTitle>
                {payload?.name ?? "Unknown"}
              </ResponsiveHoverCardTitle>
            </ResponsiveHoverCardContent>
          )}
        </ResponsiveHoverCard>
      </div>,
    )

    expect(html).toContain('id="author-ada"')
    expect(html).toContain('data-slot="hover-card-trigger"')
    expect(html).toContain("<button")
  })

  it("renders HoverCardNativeClose with accessible role, tabIndex, and aria-disabled when nativeButton={false}", () => {
    const enabledHtml = renderToString(
      <ResponsiveHoverCard>
        <ResponsiveHoverCardClose nativeButton={false} render={<span />}>
          Dismiss span
        </ResponsiveHoverCardClose>
      </ResponsiveHoverCard>,
    )

    expect(enabledHtml).toContain("<span")
    expect(enabledHtml).toContain('role="button"')
    expect(enabledHtml).toContain('tabindex="0"')
    expect(enabledHtml).toContain('data-slot="responsive-hover-card-close"')
    expect(enabledHtml).toContain('data-surface="hover-card"')

    const disabledHtml = renderToString(
      <ResponsiveHoverCard>
        <ResponsiveHoverCardClose
          nativeButton={false}
          disabled
          render={<span />}
        >
          Disabled dismiss
        </ResponsiveHoverCardClose>
      </ResponsiveHoverCard>,
    )

    expect(disabledHtml).toContain('role="button"')
    expect(disabledHtml).toContain('aria-disabled="true"')
    expect(disabledHtml).not.toContain('tabindex="0"')
  })

  it("never emits invalid HTML disabled attribute on ResponsiveLinkHoverCard <a> trigger", () => {
    const html = renderToString(
      <ResponsiveLinkHoverCard>
        <ResponsiveHoverCardTrigger href="https://example.com/ada" disabled>
          @ada
        </ResponsiveHoverCardTrigger>
      </ResponsiveLinkHoverCard>,
    )

    expect(html).toContain("<a ")
    expect(html).toContain('aria-disabled="true"')
    expect(html).toContain('data-trigger-disabled=""')
    expect(html).not.toMatch(/<a[^>]*\sdisabled(?:=|\s|>)/)
  })

  it("preserves custom render props on ResponsiveHoverCardTitle and ResponsiveHoverCardDescription on hover-card surface", () => {
    const html = renderToString(
      <ResponsiveHoverCard>
        <ResponsiveHoverCardTitle render={<span data-custom-title="yes" />}>
          Ada Lovelace
        </ResponsiveHoverCardTitle>
        <ResponsiveHoverCardDescription render={<div data-custom-desc="yes" />}>
          Mathematician
        </ResponsiveHoverCardDescription>
      </ResponsiveHoverCard>,
    )

    expect(html).toContain('<span data-custom-title="yes"')
    expect(html).toContain('data-slot="responsive-hover-card-title"')
    expect(html).toContain('<div data-custom-desc="yes"')
    expect(html).toContain('data-slot="responsive-hover-card-description"')
  })

  it("preserves all anchor attributes for both element and function render props on adapted ResponsiveLinkHoverCard Surfaces", () => {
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
          <ResponsiveLinkHoverCard
            responsive="md"
            coarseSurface={surfaceCase.coarseSurface}
          >
            <ResponsiveHoverCardTrigger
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
            </ResponsiveHoverCardTrigger>
          </ResponsiveLinkHoverCard>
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
          <ResponsiveLinkHoverCard
            responsive="md"
            coarseSurface={surfaceCase.coarseSurface}
          >
            <ResponsiveHoverCardTrigger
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
            </ResponsiveHoverCardTrigger>
          </ResponsiveLinkHoverCard>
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
        <ResponsiveLinkHoverCard responsive="md" coarseSurface="popover">
          <ResponsiveHoverCardTrigger
            href="https://example.com/fallback"
            target="_blank"
            rel="noopener"
            render={<a href="https://example.com/explicit" />}
          >
            Override link
          </ResponsiveHoverCardTrigger>
        </ResponsiveLinkHoverCard>
      </ResponsiveProvider>,
    )

    expect(html).toContain('href="https://example.com/explicit"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noopener"')
  })

  it("suppresses href, stamps disabled/aria-disabled semantics, and forwards disabled to native button entity custom renders across render forms", () => {
    const elLinkHtml = renderToString(
      <ResponsiveLinkHoverCard>
        <ResponsiveHoverCardTrigger
          disabled
          render={<a href="https://example.com/el-blocked" />}
        >
          Disabled element link
        </ResponsiveHoverCardTrigger>
      </ResponsiveLinkHoverCard>,
    )
    expect(elLinkHtml).not.toContain("href=")
    expect(elLinkHtml).toContain('role="link"')
    expect(elLinkHtml).toContain('aria-disabled="true"')
    expect(elLinkHtml).toContain('data-disabled=""')
    expect(elLinkHtml).toContain('data-trigger-disabled=""')
    expect(elLinkHtml).not.toMatch(/<a[^>]*\sdisabled(?:=|\s|>)/)

    const fnLinkHtml = renderToString(
      <ResponsiveLinkHoverCard>
        <ResponsiveHoverCardTrigger
          disabled
          render={(props) => (
            <a {...props} href="https://example.com/fn-blocked" />
          )}
        >
          Disabled function link
        </ResponsiveHoverCardTrigger>
      </ResponsiveLinkHoverCard>,
    )
    expect(fnLinkHtml).not.toContain("href=")
    expect(fnLinkHtml).toContain('role="link"')
    expect(fnLinkHtml).toContain('aria-disabled="true"')
    expect(fnLinkHtml).toContain('data-disabled=""')
    expect(fnLinkHtml).toContain('data-trigger-disabled=""')
    expect(fnLinkHtml).not.toMatch(/<a[^>]*\sdisabled(?:=|\s|>)/)

    const entityBtnHtml = renderToString(
      <ResponsiveHoverCard>
        <ResponsiveHoverCardTrigger
          disabled
          render={<Button variant="outline" />}
        >
          Disabled entity button
        </ResponsiveHoverCardTrigger>
      </ResponsiveHoverCard>,
    )
    expect(entityBtnHtml).toMatch(/<button[^>]*\sdisabled(?:=|\s|>)/)
    expect(entityBtnHtml).toContain('data-disabled=""')
    expect(entityBtnHtml).toContain('data-trigger-disabled=""')

    const entityNonButtonHtml = renderToString(
      <ResponsiveHoverCard>
        <ResponsiveHoverCardTrigger
          disabled
          nativeButton={false}
          render={<span tabIndex={0} />}
        >
          Disabled span entity
        </ResponsiveHoverCardTrigger>
      </ResponsiveHoverCard>,
    )
    expect(entityNonButtonHtml).toContain('aria-disabled="true"')
    expect(entityNonButtonHtml).toContain('data-disabled=""')
    expect(entityNonButtonHtml).toContain('data-trigger-disabled=""')
    expect(entityNonButtonHtml).not.toMatch(/<span[^>]*\sdisabled(?:=|\s|>)/)

    // Function-form <a> on rootKind="entity" strips href + invalid disabled and stamps role="link" + aria-disabled
    const entityFnLinkHtml = renderToString(
      <ResponsiveHoverCard>
        <ResponsiveHoverCardTrigger
          disabled
          render={(props) => (
            <a {...props} href="https://example.com/entity-fn" />
          )}
        >
          Disabled entity fn link
        </ResponsiveHoverCardTrigger>
      </ResponsiveHoverCard>,
    )
    expect(entityFnLinkHtml).not.toContain("href=")
    expect(entityFnLinkHtml).toContain('role="link"')
    expect(entityFnLinkHtml).toContain('aria-disabled="true"')
    expect(entityFnLinkHtml).not.toMatch(/<a[^>]*\sdisabled(?:=|\s|>)/)
  })

  it("isolates ResponsiveHoverCardContent from volatile state.open in production SSR", () => {
    vi.stubEnv("NODE_ENV", "production")
    try {
      const closedHtml = renderToString(
        <ResponsiveHoverCard open={false}>
          <ResponsiveHoverCardTrigger>Open</ResponsiveHoverCardTrigger>
          <ResponsiveHoverCardContent>Prod Body</ResponsiveHoverCardContent>
        </ResponsiveHoverCard>,
      )
      const openHtml = renderToString(
        <ResponsiveHoverCard open>
          <ResponsiveHoverCardTrigger>Open</ResponsiveHoverCardTrigger>
          <ResponsiveHoverCardContent>Prod Body</ResponsiveHoverCardContent>
        </ResponsiveHoverCard>,
      )
      expect(closedHtml).toContain("Open")
      expect(openHtml).toContain("Open")
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it("reuses nativeHandle from useAnchoredOverlayController without duplicate getPrimitiveHandle lookups and aligns adapted Sheet body spacing", () => {
    const handle = createResponsiveOverlayHandle<{ readonly name: string }>()
    const getPrimitiveSpy = vi.spyOn(handle, "getPrimitiveHandle")

    renderToString(
      <ResponsiveHoverCard handle={handle}>
        <span>Root only</span>
      </ResponsiveHoverCard>,
    )
    expect(getPrimitiveSpy).toHaveBeenCalledTimes(1)
    expect(getPrimitiveSpy).toHaveBeenCalledWith(
      "hover-card",
      expect.any(Function),
    )

    getPrimitiveSpy.mockClear()
    renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="coarse">
        <ResponsiveHoverCard handle={handle} coarseSurface="popover">
          <span>Popover root</span>
        </ResponsiveHoverCard>
      </ResponsiveProvider>,
    )
    expect(getPrimitiveSpy).toHaveBeenCalledTimes(1)
    expect(getPrimitiveSpy).toHaveBeenCalledWith(
      "popover",
      expect.any(Function),
    )

    const sheetBodyHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="coarse">
        <ResponsiveHoverCard coarseSurface="sheet-right">
          <ResponsiveHoverCardBody data-testid="hc-sheet-body">
            Sheet details
          </ResponsiveHoverCardBody>
        </ResponsiveHoverCard>
      </ResponsiveProvider>,
    )
    expect(sheetBodyHtml).toContain('data-surface="sheet"')
    expect(sheetBodyHtml).toContain("-my-1")
    expect(sheetBodyHtml).toContain("first:pt-4")
    expect(sheetBodyHtml).toContain("last:pb-4")
  })

  it("renders ResponsiveHoverCardDemo with entity, native/opted link, and detached handle rows cleanly on SSR", () => {
    const demoHtml = renderToString(<ResponsiveHoverCardDemo />)
    expect(demoHtml).toContain("@ada_lovelace")
    expect(demoHtml).toContain("@grace_hopper")
    expect(demoHtml).toContain("@alan_turing")
    expect(demoHtml).toContain("Detached")
  })
})
