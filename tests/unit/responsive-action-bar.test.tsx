import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveActionBarDemo } from "../../registry/base/examples/responsive-action-bar-demo"
import { assembleRegistryObject } from "../../scripts/build-registry.mjs"
import { extractImportSpecifiers } from "../../scripts/lib/registry-scan.mjs"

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
  ResponsiveActionBarOverflowContent,
  ResponsiveActionBarOverflowGroup,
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
} from "@/components/ui/responsive-action-bar"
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
      "registry/base/ui/responsive-action-bar.manifest.json",
    )
    const uiManifest = JSON.parse(
      fs.readFileSync(uiManifestPath, "utf8"),
    ) as RegistryItemShape

    expect(uiManifest.name).toBe("responsive-action-bar")
    expect(uiManifest.type).toBe("registry:ui")
    expect(uiManifest.meta).toEqual({ base: "base", tier: 3 })
    expect(uiManifest.dependencies).toEqual([
      "@base-ui/react",
      "cn",
      "lucide-react",
    ])
    expect(uiManifest.registryDependencies).toEqual([
      "button",
      "badge",
      "dropdown-menu",
      "drawer",
      "sheet",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/responsive-action-sheet",
    ])
    expect(uiManifest.files).toEqual([
      {
        path: "registry/base/ui/responsive-action-bar.tsx",
        type: "registry:ui",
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

    const sourceImports = extractImportSpecifiers(
      fs.readFileSync(
        path.resolve(
          process.cwd(),
          "registry/base/ui/responsive-action-bar.tsx",
        ),
        "utf8",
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
      "registry/base/examples/responsive-action-bar-demo.manifest.json",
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
  it("allocates zero root media-query-store listeners on default { base: 'bar' }", () => {
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const snapshotSpy = vi.spyOn(mediaQueryStore, "getMediaQuerySnapshot")

    const html = renderToString(
      <ResponsiveActionBar open>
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
    expect(html).toContain('role="status"')
    expect(html).toContain("3 selected")
    expect(html).toContain('aria-label="Clear selection"')
    expect(html).toContain("Archive")
    expect(html).toContain('href="#export"')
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
                <ResponsiveActionBarOverflowTitle>
                  More Actions
                </ResponsiveActionBarOverflowTitle>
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
    // Default Overflow resolves to "dropdown" at default ssrBreakpoint="md"
    expect(barWithOverflowHtml).toContain('data-slot="dropdown-menu-trigger"')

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
    expect(mobileOverflowHtml).toContain('data-slot="drawer-trigger"')
    expect(mobileOverflowHtml).toContain('data-surface="drawer"')

    // Closed bar renders no toolbar DOM on "bar"
    const closedBarHtml = renderToString(
      <ResponsiveActionBar open={false}>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarAction>Hidden</ResponsiveActionBarAction>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    expect(closedBarHtml).not.toContain('role="toolbar"')
    expect(closedBarHtml).not.toContain("Hidden")

    // Demo renders cleanly on SSR
    const demoHtml = renderToString(<ResponsiveActionBarDemo />)
    expect(demoHtml).toContain("Selected")
  })
})
