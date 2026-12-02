import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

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
  resolveHoverCardAnchorTriggerId,
  resolveHoverCardSurface,
  type ResponsiveHoverCardCoarseSurface,
  type ResponsiveHoverCardStage1Surface,
} from "@/components/ui/responsive-hover-card"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import * as mediaQueryStore from "@/lib/media-query-store"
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

  it("resolves anchored trigger ids cleanly for detached and lone inline triggers", () => {
    expect(
      resolveHoverCardAnchorTriggerId("author-1", ["author-1", "author-2"], []),
    ).toBe("author-1")
    expect(resolveHoverCardAnchorTriggerId(null, [], ["lone-inline"])).toBe(
      "lone-inline",
    )
    expect(
      resolveHoverCardAnchorTriggerId(null, ["author-1", "author-2"], []),
    ).toBeNull()
  })
})

describe("ResponsiveHoverCard & ResponsiveLinkHoverCard SSR and zero-listener invariants", () => {
  it("allocates zero viewport transitions for default ResponsiveLinkHoverCard (responsive='base')", () => {
    const compiled = compileResponsiveTable("base", "hover-card")
    expect(compiled.transitions).toEqual([])

    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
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

    expect(subscribeSpy).not.toHaveBeenCalled()
    expect(html).toContain("<a ")
    expect(html).toContain('href="https://example.com/ada"')
    expect(html).toContain('data-slot="hover-card-trigger"')
    expect(html).toContain('data-surface="hover-card"')
    expect(html).not.toContain('aria-haspopup="dialog"')
    subscribeSpy.mockRestore()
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

  it("declares exact direct registry dependencies and Tier 3 metadata in manifests", () => {
    const uiManifest = JSON.parse(
      fs.readFileSync(
        path.resolve(
          process.cwd(),
          "registry/base/ui/overlays/responsive-hover-card.manifest.json",
        ),
        "utf8",
      ),
    ) as {
      readonly name: string
      readonly type: string
      readonly dependencies: readonly string[]
      readonly registryDependencies: readonly string[]
      readonly meta: { readonly base: string; readonly tier: number }
    }

    expect(uiManifest.name).toBe("responsive-hover-card")
    expect(uiManifest.type).toBe("registry:ui")
    expect(uiManifest.dependencies).toEqual(["@base-ui/react", "cn"])
    expect(uiManifest.registryDependencies).toEqual([
      "hover-card",
      "Jbmanllr/shadcn-extended/responsive-popover",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/use-input-capability",
      "Jbmanllr/shadcn-extended/responsive-engine",
      "Jbmanllr/shadcn-extended/use-responsive-surface",
    ])
    expect(uiManifest.meta).toEqual({ base: "base", tier: 3 })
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
})
