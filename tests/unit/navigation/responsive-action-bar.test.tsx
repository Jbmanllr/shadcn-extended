import fs from "node:fs"
import path from "node:path"
import { createRef } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveActionBarDemo } from "../../../registry/base/examples/navigation/responsive-action-bar-demo"
import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import { extractImportSpecifiers } from "../../../scripts/lib/registry-scan.mjs"

import {
  ResponsiveActionBar,
  ResponsiveActionBarAction,
  ResponsiveActionBarClear,
  ResponsiveActionBarContent,
  ResponsiveActionBarCount,
  ResponsiveActionBarDescription,
  ResponsiveActionBarGroup,
  ResponsiveActionBarInput,
  ResponsiveActionBarLink,
  ResponsiveActionBarOverflow,
  ResponsiveActionBarOverflowCheckboxItem,
  ResponsiveActionBarOverflowClose,
  ResponsiveActionBarOverflowContent,
  ResponsiveActionBarOverflowDescription,
  ResponsiveActionBarOverflowFooter,
  ResponsiveActionBarOverflowGroup,
  ResponsiveActionBarOverflowHeader,
  ResponsiveActionBarOverflowItem,
  ResponsiveActionBarOverflowLabel,
  ResponsiveActionBarOverflowRadioGroup,
  ResponsiveActionBarOverflowRadioItem,
  ResponsiveActionBarOverflowSeparator,
  ResponsiveActionBarOverflowShortcut,
  ResponsiveActionBarOverflowSub,
  ResponsiveActionBarOverflowSubContent,
  ResponsiveActionBarOverflowSubTrigger,
  ResponsiveActionBarOverflowTitle,
  ResponsiveActionBarOverflowTrigger,
  ResponsiveActionBarSelection,
  ResponsiveActionBarSeparator,
  ResponsiveActionBarTitle,
  computeActionBarKeyboardInset,
  type ResponsiveActionBarSheetProps,
} from "@/components/ui/responsive-action-bar"
import { useResponsiveMenu } from "@/components/ui/responsive-action-sheet"
import type { ResponsiveOverlayPrimitiveActions } from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import * as mediaQueryStore from "@/lib/media-query-store"

interface RegistryItemShape {
  readonly name: string
  readonly type: string
  readonly dependencies?: readonly string[]
  readonly registryDependencies?: readonly string[]
  readonly files?: ReadonlyArray<{
    readonly path: string
    readonly type: string
  }>
  readonly meta?: {
    readonly base?: string
    readonly tier?: number
  }
}

function collectTransitiveRegistryDeps(
  startName: string,
  itemsByName: ReadonlyMap<string, RegistryItemShape>,
): Set<string> {
  const visited = new Set<string>()
  const queue: string[] = [startName]

  while (queue.length > 0) {
    const current = queue.shift()
    if (!current || visited.has(current)) {
      continue
    }
    visited.add(current)

    const item = itemsByName.get(current)
    for (const dep of item?.registryDependencies ?? []) {
      const normalized = dep.startsWith("Jbmanllr/shadcn-extended/")
        ? dep.slice("Jbmanllr/shadcn-extended/".length)
        : dep
      if (!visited.has(normalized)) {
        queue.push(normalized)
      }
    }
  }

  visited.delete(startName)
  return visited
}

describe("responsive-action-bar manifest & capability isolation", () => {
  it("declares exact dependencies with zero use-input-capability, standalone toolbar, responsive-dropdown-menu, or motion/react", () => {
    const uiManifestPath = path.resolve(
      process.cwd(),
      "registry/base/ui/navigation/responsive-action-bar.manifest.json",
    )
    const uiManifest = JSON.parse(
      fs.readFileSync(uiManifestPath, "utf8"),
    ) as RegistryItemShape

    expect(uiManifest.name).toBe("responsive-action-bar")
    expect(uiManifest.type).toBe("registry:ui")
    expect(uiManifest.meta).toEqual({ base: "base", tier: 3 })
    expect(uiManifest.dependencies).toEqual([
      "@base-ui/react",
      "class-variance-authority",
      "cn",
      "lucide-react",
    ])
    expect(uiManifest.registryDependencies).toEqual([
      "button",
      "badge",
      "input",
      "dropdown-menu",
      "drawer",
      "sheet",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/responsive-action-sheet",
      "Jbmanllr/shadcn-extended/responsive-engine",
      "Jbmanllr/shadcn-extended/use-responsive-surface",
    ])
    expect(uiManifest.files).toEqual([
      {
        path: "registry/base/ui/navigation/responsive-action-bar-core.tsx",
        type: "registry:ui",
        target: "@ui/responsive-action-bar-core.tsx",
      },
      {
        path: "registry/base/ui/navigation/responsive-action-bar.tsx",
        type: "registry:ui",
        target: "@ui/responsive-action-bar.tsx",
      },
    ])

    const registry = assembleRegistryObject()
    const itemsByName = new Map<string, RegistryItemShape>()
    for (const rawItem of registry.items) {
      if (
        typeof rawItem.name === "string" &&
        typeof rawItem.type === "string"
      ) {
        itemsByName.set(rawItem.name, rawItem as unknown as RegistryItemShape)
      }
    }

    const transitiveDeps = collectTransitiveRegistryDeps(
      "responsive-action-bar",
      itemsByName,
    )
    expect(transitiveDeps.has("use-input-capability")).toBe(false)
    expect(transitiveDeps.has("toolbar")).toBe(false)
    expect(transitiveDeps.has("responsive-dropdown-menu")).toBe(false)

    const sourceImports = [
      "registry/base/ui/navigation/responsive-action-bar-core.tsx",
      "registry/base/ui/navigation/responsive-action-bar.tsx",
    ].flatMap((filePath) =>
      extractImportSpecifiers(
        fs.readFileSync(path.resolve(process.cwd(), filePath), "utf8"),
      ),
    )
    for (const spec of sourceImports) {
      expect(spec).not.toBe("@base-ui/react")
      expect(spec).not.toContain("use-input-capability")
      expect(spec).not.toContain("responsive-dropdown-menu")
      expect(spec).not.toContain("motion")
    }
    expect(sourceImports).toContain("@base-ui/react/toolbar")

    const demoManifestPath = path.resolve(
      process.cwd(),
      "registry/base/examples/navigation/responsive-action-bar-demo.manifest.json",
    )
    const demoManifest = JSON.parse(
      fs.readFileSync(demoManifestPath, "utf8"),
    ) as RegistryItemShape

    expect(demoManifest.name).toBe("responsive-action-bar-demo")
    expect(demoManifest.type).toBe("registry:component")
    expect(demoManifest.meta).toEqual({ base: "base", tier: 3 })
    expect(demoManifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/responsive-action-bar",
    )
    const demoTransitive = collectTransitiveRegistryDeps(
      "responsive-action-bar-demo",
      itemsByName,
    )
    expect(demoTransitive.has("use-input-capability")).toBe(false)
    expect(demoTransitive.has("toolbar")).toBe(false)
    expect(demoTransitive.has("responsive-dropdown-menu")).toBe(false)
  })
})

describe("ResponsiveActionBar SSR & zero-listener invariants", () => {
  it("allocates zero root media-query-store listeners on default { base: 'bar' } and composes stock Badge & Input", () => {
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const snapshotSpy = vi.spyOn(mediaQueryStore, "getMediaQuerySnapshot")
    const actionsRef = createRef<ResponsiveOverlayPrimitiveActions | null>()

    const html = renderToString(
      <ResponsiveActionBar open actionsRef={actionsRef}>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarSelection>
            <ResponsiveActionBarCount>3 selected</ResponsiveActionBarCount>
            <ResponsiveActionBarClear />
          </ResponsiveActionBarSelection>
          <ResponsiveActionBarSeparator />
          <ResponsiveActionBarGroup>
            <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
            <ResponsiveActionBarLink href="#export">
              Export
            </ResponsiveActionBarLink>
            <ResponsiveActionBarInput
              aria-label="Tag filter"
              defaultValue="urgent"
            />
          </ResponsiveActionBarGroup>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )

    expect(subscribeSpy).not.toHaveBeenCalled()
    expect(snapshotSpy).not.toHaveBeenCalled()

    expect(html).toContain('role="toolbar"')
    expect(html).toContain('data-surface="bar"')
    expect(html).toContain('data-slot="responsive-action-bar-live-region"')
    expect(html).toContain('data-slot="responsive-action-bar-count"')
    // Wraps stock Badge (group/badge + data-variant="secondary")
    expect(html).toContain("group/badge")
    expect(html).toContain('data-variant="secondary"')
    expect(html).toContain('role="status"')
    expect(html).toContain("3 selected")
    expect(html).toContain('aria-label="Clear selection"')
    expect(html).toContain("Archive")
    expect(html).toContain('href="#export"')
    // ResponsiveActionBarLink includes disabled opacity styling and symmetrical hit-target expansion
    expect(html).toContain("data-disabled:opacity-50")
    expect(html).toContain("pointer-coarse:after:-inset-2")
    // ResponsiveActionBarInput composes stock Input (text-base md:text-sm prevents iOS Safari zoom)
    expect(html).toContain('data-slot="responsive-action-bar-input"')
    expect(html).toContain("text-base")
    expect(html).toContain("md:text-sm")
    expect(html).toContain('value="urgent"')
  })

  it("renders all core and Overflow parts deterministically on the server across Surfaces and ssrBreakpoint", () => {
    const barWithOverflowHtml = renderToString(
      <ResponsiveActionBar open>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarTitle>Bulk Actions</ResponsiveActionBarTitle>
          <ResponsiveActionBarDescription>
            Apply changes to selected rows.
          </ResponsiveActionBarDescription>
          <ResponsiveActionBarSelection>
            <ResponsiveActionBarCount>2 selected</ResponsiveActionBarCount>
            <ResponsiveActionBarClear />
          </ResponsiveActionBarSelection>
          <ResponsiveActionBarSeparator />
          <ResponsiveActionBarGroup>
            <ResponsiveActionBarAction>Duplicate</ResponsiveActionBarAction>
            <ResponsiveActionBarOverflow>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowHeader>
                  <ResponsiveActionBarOverflowTitle>
                    More Actions
                  </ResponsiveActionBarOverflowTitle>
                  <ResponsiveActionBarOverflowDescription>
                    Secondary operations
                  </ResponsiveActionBarOverflowDescription>
                </ResponsiveActionBarOverflowHeader>
                <ResponsiveActionBarOverflowGroup>
                  <ResponsiveActionBarOverflowLabel>
                    Status
                  </ResponsiveActionBarOverflowLabel>
                  <ResponsiveActionBarOverflowItem>
                    Export CSV
                    <ResponsiveActionBarOverflowShortcut>
                      ⌘E
                    </ResponsiveActionBarOverflowShortcut>
                  </ResponsiveActionBarOverflowItem>
                  <ResponsiveActionBarOverflowCheckboxItem defaultChecked>
                    Notify owners
                  </ResponsiveActionBarOverflowCheckboxItem>
                </ResponsiveActionBarOverflowGroup>
                <ResponsiveActionBarOverflowSeparator />
                <ResponsiveActionBarOverflowRadioGroup defaultValue="normal">
                  <ResponsiveActionBarOverflowRadioItem value="normal">
                    Normal priority
                  </ResponsiveActionBarOverflowRadioItem>
                </ResponsiveActionBarOverflowRadioGroup>
                <ResponsiveActionBarOverflowSub>
                  <ResponsiveActionBarOverflowSubTrigger>
                    Move to
                  </ResponsiveActionBarOverflowSubTrigger>
                  <ResponsiveActionBarOverflowSubContent>
                    <ResponsiveActionBarOverflowItem>
                      Archive folder
                    </ResponsiveActionBarOverflowItem>
                  </ResponsiveActionBarOverflowSubContent>
                </ResponsiveActionBarOverflowSub>
                <ResponsiveActionBarOverflowFooter>
                  <ResponsiveActionBarOverflowClose>
                    Done
                  </ResponsiveActionBarOverflowClose>
                </ResponsiveActionBarOverflowFooter>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarGroup>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )

    expect(barWithOverflowHtml).toContain('data-surface="bar"')
    expect(barWithOverflowHtml).toContain('aria-label="More actions"')
    // Title / Description return null on "bar"
    expect(barWithOverflowHtml).not.toContain("Bulk Actions")
    expect(barWithOverflowHtml).not.toContain("Apply changes to selected rows.")
    // OverflowTrigger stamps canonical data-slot and resolves "dropdown" at default ssrBreakpoint="md"
    expect(barWithOverflowHtml).toContain(
      'data-slot="responsive-action-bar-overflow-trigger"',
    )
    expect(barWithOverflowHtml).toContain('data-surface="dropdown"')

    const mobileOverflowHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveActionBar open>
          <ResponsiveActionBarContent>
            <ResponsiveActionBarOverflow>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowItem>
                  Export
                </ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </ResponsiveProvider>,
    )
    expect(mobileOverflowHtml).toContain(
      'data-slot="responsive-action-bar-overflow-trigger"',
    )
    expect(mobileOverflowHtml).toContain('data-surface="drawer"')

    // Closed bar renders no toolbar DOM on "bar", while keeping the persistent live region mounted
    const closedBarHtml = renderToString(
      <ResponsiveActionBar open={false}>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarAction>Hidden</ResponsiveActionBarAction>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(closedBarHtml).not.toContain('role="toolbar"')
    expect(closedBarHtml).not.toContain("Hidden")
    expect(closedBarHtml).toContain(
      'data-slot="responsive-action-bar-live-region"',
    )
    expect(closedBarHtml).toContain('role="status"')
    expect(closedBarHtml).toContain('aria-live="polite"')
    expect(closedBarHtml).toContain('aria-atomic="true"')

    // Demo renders cleanly on SSR
    const demoHtml = renderToString(<ResponsiveActionBarDemo />)
    expect(demoHtml).toContain("Selected")
  })

  it("propagates disabled and loopFocus on Overflow across drawer and sheet, omits redundant aria-label when aria-labelledby is set, and guards pinch-zoom in computeActionBarKeyboardInset", () => {
    function OverflowMenuProbe() {
      const { state } = useResponsiveMenu()
      return (
        <output
          data-probe-surface={state.surface}
          data-probe-loop={String(state.loopFocus)}
        />
      )
    }

    const drawerOverflowHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveActionBar open>
          <ResponsiveActionBarContent aria-labelledby="custom-bar-heading">
            <ResponsiveActionBarOverflow disabled loopFocus={false}>
              <OverflowMenuProbe />
              <ResponsiveActionBarOverflowTrigger />
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </ResponsiveProvider>,
    )
    expect(drawerOverflowHtml).toContain('aria-labelledby="custom-bar-heading"')
    expect(drawerOverflowHtml).not.toContain('aria-label="Selection actions"')
    expect(drawerOverflowHtml).toContain(
      'data-probe-surface="drawer" data-probe-loop="false"',
    )
    expect(drawerOverflowHtml).toContain('aria-disabled="true"')

    const sheetOverflowHtml = renderToString(
      <ResponsiveActionBar open>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarOverflow
            responsive={{ base: { surface: "sheet", edge: "right" } }}
            disabled
            loopFocus={false}
          >
            <OverflowMenuProbe />
            <ResponsiveActionBarOverflowTrigger />
          </ResponsiveActionBarOverflow>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(sheetOverflowHtml).toContain(
      'data-probe-surface="sheet" data-probe-loop="false"',
    )
    expect(sheetOverflowHtml).toContain('aria-disabled="true"')

    // Pure visualViewport keyboard inset guard: tracks keyboard when scale <= 1.01, bails out on pinch-zoom (scale > 1.01)
    expect(
      computeActionBarKeyboardInset(844, {
        height: 544,
        offsetTop: 0,
        scale: 1,
      }),
    ).toBe(300)
    expect(
      computeActionBarKeyboardInset(844, {
        height: 500,
        offsetTop: 44,
        scale: 1.01,
      }),
    ).toBe(300)
    expect(
      computeActionBarKeyboardInset(844, {
        height: 422,
        offsetTop: 0,
        scale: 2,
      }),
    ).toBe(0)
    expect(
      computeActionBarKeyboardInset(844, {
        height: 544,
        offsetTop: 0,
        scale: 1.02,
      }),
    ).toBe(0)
    expect(
      computeActionBarKeyboardInset(844, {
        height: 900,
        offsetTop: 0,
        scale: 1,
      }),
    ).toBe(0)
    expect(computeActionBarKeyboardInset(844, null)).toBe(0)

    // Sheet options no longer carry duplicate showCloseButton (owned solely by Content)
    const validSheetProps: ResponsiveActionBarSheetProps = {
      disablePointerDismissal: true,
    }
    const invalidSheetProps: ResponsiveActionBarSheetProps = {
      // @ts-expect-error showCloseButton belongs on Content, not sheetProps
      showCloseButton: true,
    }
    expect([validSheetProps, invalidSheetProps]).toBeDefined()
  })
})
