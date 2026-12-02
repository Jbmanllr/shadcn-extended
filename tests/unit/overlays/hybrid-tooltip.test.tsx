import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import {
  HybridActionTooltip,
  HybridTooltip,
  HybridTooltipContent,
  HybridTooltipProvider,
  HybridTooltipTrigger,
} from "@/components/ui/hybrid-tooltip"
import { InputCapabilityContext } from "@/lib/input-capability-context"
import * as mediaQueryStore from "@/lib/media-query-store"

import { HybridTooltipDemo } from "../../../registry/base/examples/overlays/hybrid-tooltip-demo"
import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"

interface RegistryItemShape {
  readonly name: string
  readonly type: string
  readonly dependencies?: readonly string[]
  readonly registryDependencies?: readonly string[]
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

describe("hybrid-tooltip manifest & capability isolation", () => {
  it("declares exact dependencies and excludes drawer, sheet, responsive-engine, use-responsive-surface, and responsive-overlay", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/base/ui/overlays/hybrid-tooltip.manifest.json",
    )
    const manifest = JSON.parse(
      fs.readFileSync(manifestPath, "utf8"),
    ) as RegistryItemShape

    expect(manifest.name).toBe("hybrid-tooltip")
    expect(manifest.type).toBe("registry:ui")
    expect(manifest.meta).toEqual({ base: "base", tier: 3 })
    expect(manifest.dependencies).toEqual(["@base-ui/react", "cn"])
    expect(manifest.registryDependencies).toEqual([
      "tooltip",
      "popover",
      "Jbmanllr/shadcn-extended/use-input-capability",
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
      "hybrid-tooltip",
      itemsByName,
    )

    expect(transitiveDeps).toEqual(
      new Set([
        "tooltip",
        "popover",
        "use-input-capability",
        "media-query-store",
        "input-capability-context",
      ]),
    )
    expect(transitiveDeps.has("drawer")).toBe(false)
    expect(transitiveDeps.has("sheet")).toBe(false)
    expect(transitiveDeps.has("responsive-engine")).toBe(false)
    expect(transitiveDeps.has("use-responsive-surface")).toBe(false)
    expect(transitiveDeps.has("responsive-overlay")).toBe(false)
  })

  it("declares hybrid-tooltip-demo as a tier 3 registry:component", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/base/examples/overlays/hybrid-tooltip-demo.manifest.json",
    )
    const manifest = JSON.parse(
      fs.readFileSync(manifestPath, "utf8"),
    ) as RegistryItemShape

    expect(manifest.name).toBe("hybrid-tooltip-demo")
    expect(manifest.type).toBe("registry:component")
    expect(manifest.meta).toEqual({ base: "base", tier: 3 })
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/hybrid-tooltip",
    )
  })
})

describe("HybridTooltip and HybridActionTooltip SSR & zero-listener invariants", () => {
  it("renders HybridTooltip deterministically on the server as tooltip under default ssrInputCapability ('fine')", () => {
    const html = renderToString(
      <HybridTooltipProvider delay={200} closeDelay={50}>
        <HybridTooltip>
          <HybridTooltipTrigger render={<Button variant="outline" />}>
            Info
          </HybridTooltipTrigger>
          <HybridTooltipContent>Helpful explanation</HybridTooltipContent>
        </HybridTooltip>
      </HybridTooltipProvider>,
    )

    expect(html).toContain('data-slot="tooltip-trigger"')
    expect(html).toContain('data-surface="tooltip"')
    expect(html).toContain("Info")
  })

  it("switches HybridTooltip to popover under coarse InputCapabilityContext or explicit surface='popover'", () => {
    const coarseHtml = renderToString(
      <InputCapabilityContext
        value={{ inputCapability: "coarse", ssrInputCapability: "coarse" }}
      >
        <HybridTooltip>
          <HybridTooltipTrigger render={<Button variant="outline" />}>
            Touch info
          </HybridTooltipTrigger>
          <HybridTooltipContent>Touch explanation</HybridTooltipContent>
        </HybridTooltip>
      </InputCapabilityContext>,
    )

    expect(coarseHtml).toContain('data-slot="popover-trigger"')
    expect(coarseHtml).toContain('data-surface="popover"')

    const forcedPopoverHtml = renderToString(
      <HybridTooltip surface="popover">
        <HybridTooltipTrigger render={<Button variant="outline" />}>
          Always popover
        </HybridTooltipTrigger>
        <HybridTooltipContent>Essential help</HybridTooltipContent>
      </HybridTooltip>,
    )

    expect(forcedPopoverHtml).toContain('data-slot="popover-trigger"')
    expect(forcedPopoverHtml).toContain('data-surface="popover"')

    const forcedTooltipHtml = renderToString(
      <InputCapabilityContext
        value={{ inputCapability: "coarse", ssrInputCapability: "coarse" }}
      >
        <HybridTooltip surface="tooltip">
          <HybridTooltipTrigger render={<Button variant="outline" />}>
            Always tooltip
          </HybridTooltipTrigger>
          <HybridTooltipContent>Desktop only</HybridTooltipContent>
        </HybridTooltip>
      </InputCapabilityContext>,
    )

    expect(forcedTooltipHtml).toContain('data-slot="tooltip-trigger"')
    expect(forcedTooltipHtml).toContain('data-surface="tooltip"')
  })

  it("keeps HybridActionTooltip statically locked to tooltip with zero media-query-store subscriptions even under coarse InputCapabilityContext", () => {
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const snapshotSpy = vi.spyOn(mediaQueryStore, "getMediaQuerySnapshot")

    const html = renderToString(
      <InputCapabilityContext
        value={{ inputCapability: "coarse", ssrInputCapability: "coarse" }}
      >
        <HybridActionTooltip>
          <HybridTooltipTrigger render={<Button variant="outline" />}>
            Archive
          </HybridTooltipTrigger>
          <HybridTooltipContent>Archive item</HybridTooltipContent>
        </HybridActionTooltip>
      </InputCapabilityContext>,
    )

    expect(html).toContain('data-slot="tooltip-trigger"')
    expect(html).toContain('data-surface="tooltip"')
    expect(html).not.toContain('aria-haspopup="dialog"')
    expect(subscribeSpy).not.toHaveBeenCalled()
    expect(snapshotSpy).not.toHaveBeenCalled()
  })

  it("renders HybridTooltipDemo cleanly on the server", () => {
    const html = renderToString(<HybridTooltipDemo />)

    expect(html).toContain("Billing cycle")
    expect(html).toContain("Essential info")
    expect(html).toContain("Archive (0)")
    expect(html).toContain("Documentation")
    expect(html).toContain('href="#hybrid-tooltip-docs"')
  })

  it("keeps disabled semantics identical across tooltip and popover without applying native HTML disabled to the trigger", () => {
    const tooltipRootDisabledHtml = renderToString(
      <HybridTooltip surface="tooltip" disabled>
        <HybridTooltipTrigger render={<Button variant="outline" />}>
          Root disabled tooltip
        </HybridTooltipTrigger>
        <HybridTooltipContent>Hidden tip</HybridTooltipContent>
      </HybridTooltip>,
    )

    const popoverRootDisabledHtml = renderToString(
      <HybridTooltip surface="popover" disabled>
        <HybridTooltipTrigger render={<Button variant="outline" />}>
          Root disabled popover
        </HybridTooltipTrigger>
        <HybridTooltipContent>Hidden tip</HybridTooltipContent>
      </HybridTooltip>,
    )

    expect(tooltipRootDisabledHtml).toContain('data-trigger-disabled=""')
    expect(popoverRootDisabledHtml).toContain('data-trigger-disabled=""')
    expect(tooltipRootDisabledHtml).not.toMatch(
      /<button[^>]*\sdisabled(?:=|\s|>)/,
    )
    expect(popoverRootDisabledHtml).not.toMatch(
      /<button[^>]*\sdisabled(?:=|\s|>)/,
    )

    const popoverTriggerDisabledHtml = renderToString(
      <HybridTooltip surface="popover">
        <HybridTooltipTrigger disabled render={<Button variant="outline" />}>
          Trigger disabled popover
        </HybridTooltipTrigger>
        <HybridTooltipContent>Hidden tip</HybridTooltipContent>
      </HybridTooltip>,
    )

    expect(popoverTriggerDisabledHtml).toContain('data-trigger-disabled=""')
    expect(popoverTriggerDisabledHtml).not.toMatch(
      /<button[^>]*\sdisabled(?:=|\s|>)/,
    )

    // disabled={false} on trigger overrides root disabled attribute consistently on both surfaces.
    const tooltipOverrideFalseHtml = renderToString(
      <HybridTooltip surface="tooltip" disabled>
        <HybridTooltipTrigger
          disabled={false}
          render={<Button variant="outline" />}
        >
          Override tooltip
        </HybridTooltipTrigger>
        <HybridTooltipContent>Hidden tip</HybridTooltipContent>
      </HybridTooltip>,
    )

    const popoverOverrideFalseHtml = renderToString(
      <HybridTooltip surface="popover" disabled>
        <HybridTooltipTrigger
          disabled={false}
          render={<Button variant="outline" />}
        >
          Override popover
        </HybridTooltipTrigger>
        <HybridTooltipContent>Hidden tip</HybridTooltipContent>
      </HybridTooltip>,
    )

    expect(tooltipOverrideFalseHtml).not.toContain("data-trigger-disabled")
    expect(popoverOverrideFalseHtml).not.toContain("data-trigger-disabled")
  })
})
