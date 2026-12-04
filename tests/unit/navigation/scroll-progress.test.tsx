import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Button } from "@/components/ui/button"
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

    // Wrapped <Button /> + onClick drops role="progressbar" and standalone pointer-events-none
    const wrappedButtonRingHtml = renderToString(
      <ScrollProgressRing
        render={<Button variant="outline" />}
        onClick={() => {}}
        aria-label="Back to top"
      >
        Top
      </ScrollProgressRing>,
    )
    const wrappedRingRoot =
      /<button [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
        wrappedButtonRingHtml,
      )?.[0]
    expect(wrappedRingRoot).toBeDefined()
    const wrappedRingClasses =
      /class="([^"]*)"/.exec(wrappedRingRoot ?? "")?.[1]?.split(/\s+/) ?? []
    expect(wrappedRingClasses).toContain("cursor-pointer")
    expect(wrappedRingClasses).not.toContain("pointer-events-none")
    expect(wrappedRingRoot).not.toContain('role="progressbar"')
    expect(wrappedRingRoot).not.toContain("aria-valuenow")
    expect(wrappedRingRoot).toContain('aria-label="Back to top"')

    // Function-form render + onClick drops role="progressbar" and pointer-events-none
    const fnButtonRingHtml = renderToString(
      <ScrollProgressRing
        render={(props) => <button type="button" {...props} />}
        onClick={() => {}}
      >
        Back to top
      </ScrollProgressRing>,
    )
    const fnRingRoot =
      /<button [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
        fnButtonRingHtml,
      )?.[0]
    expect(fnRingRoot).toBeDefined()
    expect(fnRingRoot).toContain("cursor-pointer")
    expect(fnRingRoot).not.toContain("pointer-events-none")
    expect(fnRingRoot).not.toContain('role="progressbar"')
    expect(fnRingRoot).not.toContain("aria-valuenow")
    expect(fnRingRoot).not.toContain('aria-label="Reading progress"')

    // Interactive props placed on non-intrinsic render elements (<Button onClick={...} />, <Link href="#top" />)
    const renderOnClickRingHtml = renderToString(
      <ScrollProgressRing
        render={<Button variant="outline" onClick={() => {}} />}
        aria-label="Back to top via render onClick"
      >
        Top
      </ScrollProgressRing>,
    )
    const renderOnClickRoot =
      /<button [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
        renderOnClickRingHtml,
      )?.[0]
    expect(renderOnClickRoot).toBeDefined()
    const renderOnClickClasses =
      /class="([^"]*)"/.exec(renderOnClickRoot ?? "")?.[1]?.split(/\s+/) ?? []
    expect(renderOnClickClasses).toContain("cursor-pointer")
    expect(renderOnClickClasses).not.toContain("pointer-events-none")
    expect(renderOnClickRoot).not.toContain('role="progressbar"')

    function CustomLink({
      href,
      ...rest
    }: React.ComponentPropsWithoutRef<"a"> & { readonly href: string }) {
      return <a href={href} {...rest} />
    }
    const renderHrefRingHtml = renderToString(
      <ScrollProgressRing
        render={<CustomLink href="#top" />}
        aria-label="Jump to top"
      >
        Top
      </ScrollProgressRing>,
    )
    const renderHrefRoot =
      /<a [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
        renderHrefRingHtml,
      )?.[0]
    expect(renderHrefRoot).toBeDefined()
    const renderHrefClasses =
      /class="([^"]*)"/.exec(renderHrefRoot ?? "")?.[1]?.split(/\s+/) ?? []
    expect(renderHrefClasses).toContain("cursor-pointer")
    expect(renderHrefClasses).not.toContain("pointer-events-none")
    expect(renderHrefRoot).not.toContain('role="progressbar"')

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
    // Inner scaled indicator omits rounded-full so non-uniform CSS scale never distorts pill caps
    const innerSegmentFill =
      /<div [^>]*data-slot="scroll-progress-segment-indicator"[^>]*>/.exec(
        html,
      )?.[0]
    expect(innerSegmentFill).not.toContain("rounded-full")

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
