import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ResponsiveContextMenuDemo } from "../../registry/base/examples/responsive-context-menu-demo"
import { assembleRegistryObject } from "../../scripts/build-registry.mjs"
import { validateManifestItemMetadata } from "../../scripts/check-registry-invariants.mjs"
import { Button } from "@/components/ui/button"
import {
  ResponsiveContextMenu,
  ResponsiveContextMenuCheckboxItem,
  ResponsiveContextMenuClose,
  ResponsiveContextMenuContent,
  ResponsiveContextMenuDescription,
  ResponsiveContextMenuFooter,
  ResponsiveContextMenuGroup,
  ResponsiveContextMenuHeader,
  ResponsiveContextMenuItem,
  ResponsiveContextMenuLabel,
  ResponsiveContextMenuMobileTrigger,
  ResponsiveContextMenuPortal,
  ResponsiveContextMenuRadioGroup,
  ResponsiveContextMenuRadioItem,
  ResponsiveContextMenuSeparator,
  ResponsiveContextMenuShortcut,
  ResponsiveContextMenuSub,
  ResponsiveContextMenuSubContent,
  ResponsiveContextMenuSubTrigger,
  ResponsiveContextMenuTitle,
  ResponsiveContextMenuTrigger,
  resolveContextMenuFallbackSurface,
  resolveContextMenuModal,
  resolveContextMenuSurface,
} from "@/components/ui/responsive-context-menu"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { responsiveConfig } from "@/lib/responsive-config"

describe("resolveContextMenuModal", () => {
  it('narrows "trap-focus" to true on the "context-menu" Native Surface and preserves booleans', () => {
    expect(resolveContextMenuModal(true)).toBe(true)
    expect(resolveContextMenuModal("trap-focus")).toBe(true)
    expect(resolveContextMenuModal(false)).toBe(false)
  })
})

describe("resolveContextMenuSurface (Stage 1 x Stage 2 arbitration)", () => {
  const defaultEdge = responsiveConfig.defaultEdge

  it('keeps "context-menu" when inputCapability is "fine"', () => {
    const stage1 = { surface: "context-menu" } as const
    expect(
      resolveContextMenuSurface(stage1, "fine", undefined, defaultEdge),
    ).toEqual({ surface: "context-menu" })
    expect(
      resolveContextMenuSurface(stage1, "fine", "sheet", defaultEdge),
    ).toEqual({ surface: "context-menu" })
  })

  it('escalates Stage 1 "context-menu" to Drawer (default) or configured coarseSurface when inputCapability is "coarse"', () => {
    const stage1 = { surface: "context-menu" } as const

    expect(
      resolveContextMenuSurface(stage1, "coarse", undefined, defaultEdge),
    ).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })

    expect(
      resolveContextMenuSurface(
        stage1,
        "coarse",
        { surface: "drawer", edge: "left" },
        defaultEdge,
      ),
    ).toEqual({
      surface: "drawer",
      edge: "left",
      swipeDirection: "left",
    })

    expect(
      resolveContextMenuSurface(stage1, "coarse", "sheet", defaultEdge),
    ).toEqual({
      surface: "sheet",
      edge: "right",
    })

    expect(
      resolveContextMenuSurface(
        stage1,
        "coarse",
        { surface: "sheet", edge: "left" },
        defaultEdge,
      ),
    ).toEqual({
      surface: "sheet",
      edge: "left",
    })

    expect(
      resolveContextMenuSurface(stage1, "coarse", "context-menu", defaultEdge),
    ).toEqual({
      surface: "context-menu",
    })
  })

  it("never downgrades a Stage 1 Drawer or Sheet regardless of inputCapability or coarseSurface", () => {
    const stage1Drawer = {
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    } as const
    const stage1Sheet = {
      surface: "sheet",
      edge: "left",
    } as const

    expect(
      resolveContextMenuSurface(
        stage1Drawer,
        "coarse",
        "context-menu",
        defaultEdge,
      ),
    ).toBe(stage1Drawer)
    expect(
      resolveContextMenuSurface(stage1Drawer, "coarse", "sheet", defaultEdge),
    ).toBe(stage1Drawer)
    expect(
      resolveContextMenuSurface(
        stage1Sheet,
        "coarse",
        "context-menu",
        defaultEdge,
      ),
    ).toBe(stage1Sheet)
    expect(
      resolveContextMenuSurface(stage1Sheet, "coarse", "drawer", defaultEdge),
    ).toBe(stage1Sheet)
  })
})

describe("resolveContextMenuFallbackSurface", () => {
  const defaultEdge = responsiveConfig.defaultEdge

  it('defaults to Drawer when coarseSurface is omitted or "context-menu"', () => {
    expect(resolveContextMenuFallbackSurface(undefined, defaultEdge)).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(
      resolveContextMenuFallbackSurface("context-menu", defaultEdge),
    ).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
  })

  it("honors coarseSurface Drawer/Sheet and explicit Edge Direction", () => {
    expect(
      resolveContextMenuFallbackSurface(
        { surface: "drawer", edge: "top" },
        defaultEdge,
      ),
    ).toEqual({
      surface: "drawer",
      edge: "top",
      swipeDirection: "up",
    })
    expect(resolveContextMenuFallbackSurface("sheet", defaultEdge)).toEqual({
      surface: "sheet",
      edge: "right",
    })
    expect(
      resolveContextMenuFallbackSurface(
        { surface: "sheet", edge: "left" },
        defaultEdge,
      ),
    ).toEqual({
      surface: "sheet",
      edge: "left",
    })
  })
})

describe("ResponsiveContextMenu SSR", () => {
  it("renders deterministically on the server as context-menu at default ssrBreakpoint (md) with all 21 exports and CSS-first MobileTrigger", () => {
    const html = renderToString(
      <ResponsiveContextMenu>
        <ResponsiveContextMenuTrigger>
          <span>Invoice #1042</span>
          <ResponsiveContextMenuMobileTrigger />
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuPortal>
          <ResponsiveContextMenuContent align="start" sideOffset={4}>
            <ResponsiveContextMenuHeader>
              <ResponsiveContextMenuTitle>
                Row Actions
              </ResponsiveContextMenuTitle>
              <ResponsiveContextMenuDescription>
                Manage this invoice row.
              </ResponsiveContextMenuDescription>
            </ResponsiveContextMenuHeader>
            <ResponsiveContextMenuGroup>
              <ResponsiveContextMenuLabel>Invoice</ResponsiveContextMenuLabel>
              <ResponsiveContextMenuItem>
                Rename
                <ResponsiveContextMenuShortcut>
                  ⌘R
                </ResponsiveContextMenuShortcut>
              </ResponsiveContextMenuItem>
              <ResponsiveContextMenuCheckboxItem defaultChecked>
                Pinned
              </ResponsiveContextMenuCheckboxItem>
            </ResponsiveContextMenuGroup>
            <ResponsiveContextMenuSeparator />
            <ResponsiveContextMenuRadioGroup defaultValue="usd">
              <ResponsiveContextMenuRadioItem value="usd">
                USD
              </ResponsiveContextMenuRadioItem>
            </ResponsiveContextMenuRadioGroup>
            <ResponsiveContextMenuSub>
              <ResponsiveContextMenuSubTrigger>
                Export
              </ResponsiveContextMenuSubTrigger>
              <ResponsiveContextMenuSubContent>
                <ResponsiveContextMenuItem>PDF</ResponsiveContextMenuItem>
              </ResponsiveContextMenuSubContent>
            </ResponsiveContextMenuSub>
            <ResponsiveContextMenuFooter>
              <ResponsiveContextMenuClose render={<Button variant="outline" />}>
                Cancel
              </ResponsiveContextMenuClose>
            </ResponsiveContextMenuFooter>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenuPortal>
      </ResponsiveContextMenu>,
    )

    expect(html).toContain('data-slot="context-menu-trigger"')
    expect(html).toContain('data-surface="context-menu"')
    expect(html).toContain("select-auto")
    expect(html).toContain('data-slot="responsive-context-menu-mobile-trigger"')
    expect(html).toContain('aria-label="Open menu"')
    expect(html).toContain("size-11")
    expect(html).toContain("hidden")
    expect(html).toContain("any-pointer-coarse:inline-flex")
  })

  it("renders Drawer, Sheet, and Stage 2 coarse escalation deterministically via ResponsiveProvider", () => {
    const responsive = {
      base: "drawer",
      sm: { surface: "sheet", edge: "left" },
      lg: "context-menu",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveContextMenu responsive={responsive}>
          <ResponsiveContextMenuTrigger>
            <span>Mobile row</span>
            <ResponsiveContextMenuMobileTrigger />
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="context-menu-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')
    // On adapted Drawer Surface, visibility="auto" renders visible inline-flex without hidden.
    expect(drawerHtml).not.toContain("any-pointer-coarse:inline-flex")

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <ResponsiveContextMenu responsive={responsive}>
          <ResponsiveContextMenuTrigger>
            <span>Tablet row</span>
            <ResponsiveContextMenuMobileTrigger visibility="coarse" />
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
    // Explicit visibility="coarse" keeps CSS-first coarse-only visibility even on Sheet.
    expect(sheetHtml).toContain("any-pointer-coarse:inline-flex")

    const coarseTabletHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg" inputCapability="coarse">
        <ResponsiveContextMenu
          responsive={responsive}
          coarseSurface={{ surface: "sheet", edge: "right" }}
        >
          <ResponsiveContextMenuTrigger>
            <span>Coarse tablet row</span>
            <ResponsiveContextMenuMobileTrigger />
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(coarseTabletHtml).toContain('data-surface="sheet"')
    expect(coarseTabletHtml).toContain('data-edge="right"')
  })

  it("renders ResponsiveContextMenuDemo deterministically on the server", () => {
    const html = renderToString(<ResponsiveContextMenuDemo />)

    expect(html).toContain('data-slot="context-menu-trigger"')
    expect(html).toContain("select-auto")
    expect(html).toContain('data-slot="responsive-context-menu-mobile-trigger"')
    expect(html).toContain("Invoice #2048")
  })
})

describe("ResponsiveContextMenu registry manifest & capability isolation", () => {
  it("declares exact dependencies with zero dropdown-menu, selection-commit, or motion/react", () => {
    const registry = assembleRegistryObject()
    const itemByName = new Map(registry.items.map((item) => [item.name, item]))

    const uiItem = itemByName.get("responsive-context-menu")
    expect(uiItem).toBeDefined()
    if (!uiItem) {
      return
    }

    expect(uiItem.type).toBe("registry:ui")
    expect(uiItem.meta).toEqual({ base: "base", tier: 2 })
    expect(
      validateManifestItemMetadata(
        uiItem,
        "responsive-context-menu.manifest.json",
      ),
    ).toEqual([])
    expect(uiItem.dependencies).toEqual([
      "@base-ui/react",
      "cn",
      "lucide-react",
    ])
    expect(uiItem.registryDependencies).toEqual([
      "context-menu",
      "drawer",
      "sheet",
      "button",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/use-input-capability",
      "Jbmanllr/shadcn-extended/responsive-action-sheet",
    ])
    expect(uiItem.registryDependencies).not.toContain("dropdown-menu")
    expect(uiItem.registryDependencies).not.toContain(
      "Jbmanllr/shadcn-extended/selection-commit",
    )
    expect(uiItem.dependencies).not.toContain("motion/react")

    const demoItem = itemByName.get("responsive-context-menu-demo")
    expect(demoItem).toBeDefined()
    if (!demoItem) {
      return
    }

    expect(demoItem.type).toBe("registry:component")
    expect(demoItem.meta).toEqual({ base: "base", tier: 2 })
    expect(
      validateManifestItemMetadata(
        demoItem,
        "responsive-context-menu-demo.manifest.json",
      ),
    ).toEqual([])
    expect(demoItem.registryDependencies).toEqual([
      "button",
      "Jbmanllr/shadcn-extended/responsive-context-menu",
    ])
  })
})
