import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  RESPONSIVE_HOVER_CARD_DEFAULT_MODAL,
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
  resolveHoverCardSurface,
  type ResponsiveHoverCardCoarseSurface,
  type ResponsiveHoverCardStage1Surface,
} from "@/components/ui/responsive-hover-card"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  compileResponsiveTable,
  type EdgeDirection,
  type InputCapability,
  type ResolvedSurfaceVariant,
} from "@/lib/responsive-engine"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("resolveHoverCardSurface", () => {
  const stage1HoverCard: ResolvedSurfaceVariant<ResponsiveHoverCardStage1Surface> =
    Object.freeze({ surface: "hover-card" })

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
    { surface: "drawer", edge: "bottom" },
    { surface: "drawer", edge: "top" },
    { surface: "drawer", edge: "left" },
    { surface: "drawer", edge: "right" },
    "sheet",
    { surface: "sheet", edge: "bottom" },
    { surface: "sheet", edge: "top" },
    { surface: "sheet", edge: "left" },
    { surface: "sheet", edge: "right" },
  ]

  it("keeps hover-card whenever Input Capability is fine regardless of coarseSurface", () => {
    for (const coarseSurface of coarseSurfaces) {
      expect(
        resolveHoverCardSurface(stage1HoverCard, "fine", coarseSurface),
      ).toEqual({ surface: "hover-card" })
    }
  })

  it("resolves every coarseSurface entry from a frozen 10-entry singleton table when Stage 1 is hover-card and capability is coarse", () => {
    const seenSingletons = new Set<object>()

    const hc = resolveHoverCardSurface(stage1HoverCard, "coarse", "hover-card")
    expect(hc).toEqual({ surface: "hover-card" })
    expect(Object.isFrozen(hc)).toBe(true)
    expect(
      resolveHoverCardSurface(stage1HoverCard, "coarse", "hover-card"),
    ).toBe(hc)
    seenSingletons.add(hc)

    const pop = resolveHoverCardSurface(stage1HoverCard, "coarse", "popover")
    expect(pop).toEqual({ surface: "popover" })
    expect(Object.isFrozen(pop)).toBe(true)
    expect(resolveHoverCardSurface(stage1HoverCard, "coarse", "popover")).toBe(
      pop,
    )
    seenSingletons.add(pop)

    const expectedSwipes = {
      bottom: "down",
      top: "up",
      left: "left",
      right: "right",
    } as const

    for (const edge of drawerEdges) {
      const resolved = resolveHoverCardSurface(stage1HoverCard, "coarse", {
        surface: "drawer",
        edge,
      })
      expect(resolved).toEqual({
        surface: "drawer",
        edge,
        swipeDirection: expectedSwipes[edge],
      })
      expect(Object.isFrozen(resolved)).toBe(true)
      expect(
        resolveHoverCardSurface(stage1HoverCard, "coarse", {
          surface: "drawer",
          edge,
        }),
      ).toBe(resolved)
      seenSingletons.add(resolved)
    }

    for (const edge of sheetEdges) {
      const resolved = resolveHoverCardSurface(stage1HoverCard, "coarse", {
        surface: "sheet",
        edge,
      })
      expect(resolved).toEqual({
        surface: "sheet",
        edge,
      })
      expect(Object.isFrozen(resolved)).toBe(true)
      expect(
        resolveHoverCardSurface(stage1HoverCard, "coarse", {
          surface: "sheet",
          edge,
        }),
      ).toBe(resolved)
      seenSingletons.add(resolved)
    }

    // Bare "drawer" / "sheet" use defaultEdge and return the exact same singletons.
    expect(resolveHoverCardSurface(stage1HoverCard, "coarse", "drawer")).toBe(
      resolveHoverCardSurface(stage1HoverCard, "coarse", {
        surface: "drawer",
        edge: "bottom",
      }),
    )
    expect(
      resolveHoverCardSurface(stage1HoverCard, "coarse", "drawer", {
        drawer: "top",
        sheet: "left",
      }),
    ).toBe(
      resolveHoverCardSurface(stage1HoverCard, "coarse", {
        surface: "drawer",
        edge: "top",
      }),
    )
    expect(resolveHoverCardSurface(stage1HoverCard, "coarse", "sheet")).toBe(
      resolveHoverCardSurface(stage1HoverCard, "coarse", {
        surface: "sheet",
        edge: "right",
      }),
    )
    expect(
      resolveHoverCardSurface(stage1HoverCard, "coarse", "sheet", {
        drawer: "top",
        sheet: "left",
      }),
    ).toBe(
      resolveHoverCardSurface(stage1HoverCard, "coarse", {
        surface: "sheet",
        edge: "left",
      }),
    )

    expect(seenSingletons.size).toBe(10)
  })

  it("never downgrades a Stage 1 Drawer or Sheet across any Input Capability or coarseSurface", () => {
    const capabilities: readonly InputCapability[] = ["fine", "coarse"]
    const stage1DrawerVariants: readonly ResolvedSurfaceVariant<ResponsiveHoverCardStage1Surface>[] =
      drawerEdges.map((edge) =>
        Object.freeze({
          surface: "drawer",
          edge,
          swipeDirection:
            edge === "bottom"
              ? "down"
              : edge === "top"
                ? "up"
                : edge === "left"
                  ? "left"
                  : "right",
        }),
      )
    const stage1SheetVariants: readonly ResolvedSurfaceVariant<ResponsiveHoverCardStage1Surface>[] =
      sheetEdges.map((edge) => Object.freeze({ surface: "sheet", edge }))

    for (const stage1 of [...stage1DrawerVariants, ...stage1SheetVariants]) {
      for (const capability of capabilities) {
        for (const coarseSurface of coarseSurfaces) {
          expect(
            resolveHoverCardSurface(stage1, capability, coarseSurface),
          ).toBe(stage1)
        }
      }
    }
  })

  it("resolves the full Breakpoint x Input Capability x coarseSurface matrix cleanly", () => {
    const compiled = compileResponsiveTable<ResponsiveHoverCardStage1Surface>(
      {
        base: { surface: "drawer", edge: "bottom" },
        sm: { surface: "sheet", edge: "left" },
        md: "hover-card",
      },
      "hover-card",
    )

    expect(
      resolveHoverCardSurface(compiled.table.base, "coarse", "popover"),
    ).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(
      resolveHoverCardSurface(compiled.table.sm, "coarse", "hover-card"),
    ).toEqual({
      surface: "sheet",
      edge: "left",
    })
    expect(
      resolveHoverCardSurface(compiled.table.md, "fine", "popover"),
    ).toEqual({
      surface: "hover-card",
    })
    expect(
      resolveHoverCardSurface(compiled.table.md, "coarse", "popover"),
    ).toEqual({
      surface: "popover",
    })
  })
})

describe("RESPONSIVE_HOVER_CARD_DEFAULT_MODAL & anchor guard", () => {
  it("defaults hover-card and popover to non-modal and Drawer/Sheet to modal", () => {
    expect(RESPONSIVE_HOVER_CARD_DEFAULT_MODAL).toEqual({
      "hover-card": false,
      popover: false,
      drawer: true,
      sheet: true,
    })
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
        <ResponsiveHoverCard coarseSurface={{ surface: "sheet", edge: "left" }}>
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
        coarseSurface: { surface: "sheet" as const, edge: "right" as const },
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
})
