import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  ScrollProgress,
  ScrollProgressBar,
  ScrollProgressRing,
  ScrollProgressSegments,
  ScrollProgressValue,
} from "@/components/ui/scroll-progress"

import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import { resolveTransitiveRegistryGraph } from "../../../scripts/lib/capability-isolation.mjs"
import { ScrollProgressDemo } from "../../../registry/base/examples/navigation/scroll-progress-demo"

const ROOT_DIR = process.cwd()

describe("ScrollProgress SSR & capability isolation", () => {
  it("renders ScrollProgressBar across all four edges with deterministic SSR attributes", () => {
    for (const edge of ["top", "bottom", "left", "right"] as const) {
      const html = renderToString(<ScrollProgressBar edge={edge} />)
      const expectedOrientation =
        edge === "left" || edge === "right" ? "vertical" : "horizontal"
      const expectedPosition =
        edge === "left" || edge === "right" ? "fixed" : "sticky"

      expect(html).toContain('data-slot="scroll-progress-bar"')
      expect(html).toContain(`data-edge="${edge}"`)
      expect(html).toContain(`data-orientation="${expectedOrientation}"`)
      expect(html).toContain(`data-position="${expectedPosition}"`)
      expect(html).toContain('role="progressbar"')
      expect(html).toContain('aria-valuenow="0"')
    }
  })

  it("renders ScrollProgressRing with SVG pathLength={100}, centered value, and button render without progressbar role", () => {
    const progressRingHtml = renderToString(
      <ScrollProgress>
        <ScrollProgressRing size="lg" placement="bottom-right">
          <ScrollProgressValue />
        </ScrollProgressRing>
      </ScrollProgress>,
    )
    expect(progressRingHtml).toContain('data-slot="scroll-progress-ring"')
    expect(progressRingHtml).toContain('data-size="lg"')
    expect(progressRingHtml).toContain('data-placement="bottom-right"')
    expect(progressRingHtml).toContain('role="progressbar"')
    expect(progressRingHtml).toContain('pathLength="100"')
    expect(progressRingHtml).toContain("forced-colors:stroke-[Highlight]")
    expect(progressRingHtml).toContain('data-slot="scroll-progress-value"')
    expect(progressRingHtml).toContain('aria-hidden="true"')
    expect(progressRingHtml).toContain("0%")

    // Button render omits progressbar role and does NOT clobber visible button name with default aria-label
    const buttonRingHtml = renderToString(
      <ScrollProgressRing render={<button type="button" />}>
        Top
      </ScrollProgressRing>,
    )
    expect(buttonRingHtml).toContain("<button")
    expect(buttonRingHtml).toContain("cursor-pointer")
    expect(buttonRingHtml).not.toContain('role="progressbar"')
    expect(buttonRingHtml).not.toContain("aria-valuenow")
    expect(buttonRingHtml).not.toContain('aria-label="Reading progress"')

    // Non-interactive custom render preserves progressbar semantics & avoids interactive button styles
    const figureRingHtml = renderToString(
      <ScrollProgressRing render={<figure />} />,
    )
    expect(figureRingHtml).toContain("<figure")
    expect(figureRingHtml).toContain('role="progressbar"')
    expect(figureRingHtml).not.toContain("cursor-pointer")

    // Custom `render` on Bar and Segments preserves progressbar role & ARIA attributes + forced-colors + RTL
    const customBarHtml = renderToString(<ScrollProgressBar render={<div />} />)
    expect(customBarHtml).toContain('role="progressbar"')
    expect(customBarHtml).toContain('aria-valuenow="0"')
    expect(customBarHtml).toContain("forced-colors:bg-[Highlight]")
    expect(customBarHtml).toContain("rtl:origin-right")

    // Custom formatter renders `format(0)` on SSR (not hardcoded "0%")
    const formattedValueHtml = renderToString(
      <ScrollProgressValue format={(p) => `Step ${Math.round(p * 10)}`} />,
    )
    expect(formattedValueHtml).toContain("Step 0")
    expect(formattedValueHtml).not.toContain("aria-hidden")
  })

  it("renders ScrollProgressSegments with clamped segment count across horizontal and vertical edges", () => {
    const html = renderToString(
      <ScrollProgressSegments edge="left" segments={4} position="static" />,
    )
    expect(html).toContain('data-slot="scroll-progress-segments"')
    expect(html).toContain('data-edge="left"')
    expect(html).toContain('data-orientation="vertical"')
    expect(html).toContain('data-segments="4"')
    const segmentMatches = html.match(/data-slot="scroll-progress-segment"/g)
    expect(segmentMatches).toHaveLength(4)

    const clampedLow = renderToString(<ScrollProgressSegments segments={1} />)
    expect(clampedLow).toContain('data-segments="2"')

    const clampedHigh = renderToString(<ScrollProgressSegments segments={99} />)
    expect(clampedHigh).toContain('data-segments="24"')
  })

  it("renders ScrollProgressDemo deterministically on SSR", () => {
    const html = renderToString(<ScrollProgressDemo />)
    expect(html).toContain('data-slot="scroll-progress-bar"')
    expect(html).toContain('data-slot="scroll-progress-ring"')
    expect(html).toContain('data-slot="scroll-progress-segments"')
    expect(html).toContain('data-slot="scroll-progress-value"')
  })

  it("isolates scroll-progress strictly to use-scroll-state with zero navbar, overlay, or icon-library coupling", () => {
    const registry = assembleRegistryObject()
    const itemsByName = new Map<string, Record<string, unknown>>()
    for (const item of registry.items) {
      if (typeof item.name === "string") {
        itemsByName.set(item.name, item)
      }
    }

    const graph = resolveTransitiveRegistryGraph(
      "scroll-progress",
      itemsByName,
      ROOT_DIR,
    )
    expect(graph.found).toBe(true)
    expect(Array.from(graph.registryDependencies)).toEqual(["use-scroll-state"])
    const externalDeps = Array.from(graph.transitiveDependencies).filter(
      (dep) => !dep.startsWith("@/"),
    )
    expect(externalDeps).not.toContain("lucide-react")
    expect(externalDeps).not.toContain("motion")
    expect(Array.from(graph.registryDependencies)).not.toContain("navbar")
    expect(Array.from(graph.registryDependencies)).not.toContain(
      "responsive-engine",
    )
  })
})
