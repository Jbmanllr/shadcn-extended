import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import {
  ScrollProgress,
  ScrollProgressBar,
  ScrollProgressRing,
  ScrollProgressSegments,
  ScrollProgressValue,
} from "@/components/ui/scroll-progress"

import { getAssembledRegistryMap } from "../../setup/registry-test-helpers"
import { resolveTransitiveRegistryGraph } from "../../../scripts/lib/capability-isolation.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import { ScrollProgressDemo } from "../../../registry/shadcn/examples/navigation/scroll-progress-demo"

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

    // Direct `onClick` or `interactive` without `render` renders a native keyboard-accessible stock <Button>
    const directOnClickRingHtml = renderToString(
      <ScrollProgressRing onClick={() => {}} aria-label="Back to top">
        Top
      </ScrollProgressRing>,
    )
    const directOnClickRoot =
      /<button [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
        directOnClickRingHtml,
      )?.[0]
    const directOnClickClasses =
      /class="([^"]*)"/.exec(directOnClickRoot ?? "")?.[1]?.split(/\s+/) ?? []
    expect(directOnClickRoot).toBeDefined()
    expect(directOnClickRoot).toContain('type="button"')
    expect(directOnClickClasses).toContain("group/button")
    expect(directOnClickClasses).toContain("cursor-pointer")
    expect(directOnClickClasses).not.toContain("pointer-events-none")
    expect(directOnClickRoot).toContain('aria-label="Back to top"')
    expect(directOnClickRoot).not.toContain('role="progressbar"')

    const directInteractiveRingHtml = renderToString(
      <ScrollProgressRing interactive aria-label="Jump up">
        Up
      </ScrollProgressRing>,
    )
    const directInteractiveRoot =
      /<button [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
        directInteractiveRingHtml,
      )?.[0]
    expect(directInteractiveRoot).toBeDefined()
    expect(directInteractiveRoot).toContain('type="button"')
    expect(directInteractiveRoot).toContain("group/button")
    expect(directInteractiveRoot).not.toContain('role="progressbar"')

    // Stock <Button /> in `render` is recognized as interactive even when onClick is omitted
    const bareStockButtonRingHtml = renderToString(
      <ScrollProgressRing
        render={<Button variant="outline" />}
        aria-label="Back to top bare"
      >
        Top
      </ScrollProgressRing>,
    )
    const bareStockButtonRoot =
      /<button [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
        bareStockButtonRingHtml,
      )?.[0]
    const bareStockButtonClasses =
      /class="([^"]*)"/.exec(bareStockButtonRoot ?? "")?.[1]?.split(/\s+/) ?? []
    expect(bareStockButtonRoot).toBeDefined()
    expect(bareStockButtonClasses).toContain("cursor-pointer")
    expect(bareStockButtonClasses).not.toContain("pointer-events-none")
    expect(bareStockButtonRoot).not.toContain('role="progressbar"')

    // Fixed/sticky bars and corner rings use z-40 (staying beneath z-50 stock overlays)
    expect(progressRingHtml).toContain("z-40")
    expect(progressRingHtml).not.toContain("z-50")
    const fixedBarHtml = renderToString(
      <ScrollProgressBar edge="top" position="fixed" />,
    )
    expect(fixedBarHtml).toContain("z-40")
    expect(fixedBarHtml).not.toContain("z-50")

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

    // RouterLink (`to` prop) is inferred interactive zero-config
    function RouterLink({
      to,
      ...rest
    }: React.ComponentPropsWithoutRef<"a"> & { readonly to: string }) {
      return <a href={to} {...rest} />
    }
    const routerLinkHtml = renderToString(
      <ScrollProgressRing render={<RouterLink to="#top" />}>
        Top
      </ScrollProgressRing>,
    )
    const routerLinkRoot =
      /<a [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(routerLinkHtml)?.[0]
    expect(routerLinkRoot).toBeDefined()
    expect(routerLinkRoot).toContain("cursor-pointer")
    expect(routerLinkRoot).not.toContain("pointer-events-none")
    expect(routerLinkRoot).not.toContain('role="progressbar"')

    // Explicit `interactive` supports function-form render and encapsulated wrapper without clobbering inner aria-label or leaking `interactive`
    const fnInteractiveHtml = renderToString(
      <ScrollProgressRing
        interactive
        render={(props) => (
          <button type="button" aria-label="Scroll up" {...props} />
        )}
      >
        Up
      </ScrollProgressRing>,
    )
    const fnInteractiveRoot =
      /<button [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
        fnInteractiveHtml,
      )?.[0]
    expect(fnInteractiveRoot).toBeDefined()
    expect(fnInteractiveRoot).toContain("cursor-pointer")
    expect(fnInteractiveRoot).not.toContain("pointer-events-none")
    expect(fnInteractiveRoot).not.toContain('role="progressbar"')
    expect(fnInteractiveRoot).not.toContain("interactive=")
    expect(fnInteractiveRoot).toContain('aria-label="Scroll up"')

    function BackToTopButton(props: React.ComponentPropsWithoutRef<"button">) {
      return (
        <button
          type="button"
          aria-label="Back to top wrapper"
          onClick={() => {}}
          {...props}
        />
      )
    }
    const wrapperInteractiveHtml = renderToString(
      <ScrollProgressRing interactive render={<BackToTopButton />}>
        Up
      </ScrollProgressRing>,
    )
    const wrapperInteractiveRoot =
      /<button [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
        wrapperInteractiveHtml,
      )?.[0]
    expect(wrapperInteractiveRoot).toBeDefined()
    expect(wrapperInteractiveRoot).toContain("cursor-pointer")
    expect(wrapperInteractiveRoot).not.toContain("pointer-events-none")
    expect(wrapperInteractiveRoot).not.toContain('role="progressbar"')
    expect(wrapperInteractiveRoot).toContain('aria-label="Back to top wrapper"')

    // Explicit `interactive={false}` forces passive progressbar even when onClick or `to` is present
    const forcedPassiveHtml = renderToString(
      <ScrollProgressRing
        interactive={false}
        render={<RouterLink to="#top" />}
        onClick={() => {}}
      >
        0%
      </ScrollProgressRing>,
    )
    const forcedPassiveRoot =
      /<a [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
        forcedPassiveHtml,
      )?.[0]
    expect(forcedPassiveRoot).toBeDefined()
    expect(forcedPassiveRoot).toContain('role="progressbar"')
    expect(forcedPassiveRoot).toContain("pointer-events-none")
    expect(forcedPassiveRoot).not.toContain("cursor-pointer")

    // `role="link"` without `interactive` is inferred interactive
    const roleLinkHtml = renderToString(
      <ScrollProgressRing role="link" aria-label="Jump to top" tabIndex={0}>
        Top
      </ScrollProgressRing>,
    )
    const roleLinkRoot =
      /<div [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(roleLinkHtml)?.[0]
    expect(roleLinkRoot).toBeDefined()
    expect(roleLinkRoot).toContain('role="link"')
    expect(roleLinkRoot).toContain("cursor-pointer")
    expect(roleLinkRoot).not.toContain("pointer-events-none")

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

  it("marks ScrollProgressRing centered children wrapper aria-hidden only on explicitly named interactive rings", () => {
    const namedByLabelHtml = renderToString(
      <ScrollProgressRing onClick={() => {}} aria-label="Back to top direct">
        <ScrollProgressValue />
      </ScrollProgressRing>,
    )
    const namedByLabelWrapper =
      /<span [^>]*class="relative z-10 inline-flex items-center justify-center"[^>]*>/.exec(
        namedByLabelHtml,
      )?.[0] ?? ""
    expect(namedByLabelWrapper).toContain('aria-hidden="true"')

    const namedByLabelledByHtml = renderToString(
      <ScrollProgressRing onClick={() => {}} aria-labelledby="top-heading">
        <ScrollProgressValue />
      </ScrollProgressRing>,
    )
    const namedByLabelledByWrapper =
      /<span [^>]*class="relative z-10 inline-flex items-center justify-center"[^>]*>/.exec(
        namedByLabelledByHtml,
      )?.[0] ?? ""
    expect(namedByLabelledByWrapper).toContain('aria-hidden="true"')

    const unnamedInteractiveHtml = renderToString(
      <ScrollProgressRing onClick={() => {}}>Back to top</ScrollProgressRing>,
    )
    const unnamedWrapper =
      /<span [^>]*class="relative z-10 inline-flex items-center justify-center"[^>]*>/.exec(
        unnamedInteractiveHtml,
      )?.[0] ?? ""
    expect(unnamedWrapper).not.toBe("")
    expect(unnamedWrapper).not.toContain("aria-hidden")

    const passiveNamedHtml = renderToString(
      <ScrollProgressRing aria-label="Article progress">
        <span>40%</span>
      </ScrollProgressRing>,
    )
    const passiveWrapper =
      /<span [^>]*class="relative z-10 inline-flex items-center justify-center"[^>]*>/.exec(
        passiveNamedHtml,
      )?.[0] ?? ""
    expect(passiveWrapper).not.toBe("")
    expect(passiveWrapper).not.toContain("aria-hidden")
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

  it("falls back to safe defaults when given NaN or infinite strokeWidth or segments", () => {
    for (const invalid of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      const ringHtml = renderToString(
        <ScrollProgressRing strokeWidth={invalid} />,
      )
      expect(ringHtml).not.toContain("NaN")
      expect(ringHtml).not.toContain("Infinity")
      expect(ringHtml).toContain('stroke-width="3"')
      expect(ringHtml).toContain('r="18.5"')

      const segmentsHtml = renderToString(
        <ScrollProgressSegments segments={invalid} />,
      )
      expect(segmentsHtml).toContain('data-segments="5"')
      expect(
        segmentsHtml.match(/data-slot="scroll-progress-segment"/g),
      ).toHaveLength(5)
    }
  })

  it("applies edge-appropriate safe-area insets on fixed ScrollProgressBar and ScrollProgressSegments while preserving className overrides", () => {
    const expectedByEdge = {
      top: [
        "top-[env(safe-area-inset-top,0px)]",
        "left-[env(safe-area-inset-left,0px)]",
        "right-[env(safe-area-inset-right,0px)]",
      ],
      bottom: [
        "bottom-[env(safe-area-inset-bottom,0px)]",
        "left-[env(safe-area-inset-left,0px)]",
        "right-[env(safe-area-inset-right,0px)]",
      ],
      left: [
        "left-[env(safe-area-inset-left,0px)]",
        "top-[env(safe-area-inset-top,0px)]",
        "bottom-[env(safe-area-inset-bottom,0px)]",
      ],
      right: [
        "right-[env(safe-area-inset-right,0px)]",
        "top-[env(safe-area-inset-top,0px)]",
        "bottom-[env(safe-area-inset-bottom,0px)]",
      ],
    } as const

    for (const edge of ["top", "bottom", "left", "right"] as const) {
      const barHtml = renderToString(
        <ScrollProgressBar edge={edge} position="fixed" />,
      )
      const segmentsHtml = renderToString(
        <ScrollProgressSegments edge={edge} position="fixed" />,
      )
      for (const token of expectedByEdge[edge]) {
        expect(barHtml).toContain(token)
        expect(segmentsHtml).toContain(token)
      }
    }

    // Consumer className override replaces the default safe-area edge offset cleanly via cn()
    const overriddenBar = renderToString(
      <ScrollProgressBar edge="top" position="fixed" className="top-14" />,
    )
    expect(overriddenBar).toContain("top-14")
    expect(overriddenBar).not.toContain("top-[env(safe-area-inset-top,0px)]")

    const overriddenSegments = renderToString(
      <ScrollProgressSegments
        edge="bottom"
        position="fixed"
        className="inset-x-4 bottom-6"
      />,
    )
    expect(overriddenSegments).toContain("bottom-6")
    expect(overriddenSegments).toContain("inset-x-4")
    expect(overriddenSegments).not.toContain(
      "bottom-[env(safe-area-inset-bottom,0px)]",
    )
    expect(overriddenSegments).not.toContain(
      "left-[env(safe-area-inset-left,0px)]",
    )
    expect(overriddenSegments).not.toContain(
      "right-[env(safe-area-inset-right,0px)]",
    )
  })

  it("applies touch-manipulation and coarse-pointer 44x44 hit-area expansion only on interactive ScrollProgressRing while preserving visual diameter", () => {
    const interactiveSmallHtml = renderToString(
      <ScrollProgressRing size="sm" onClick={() => {}} aria-label="Back to top">
        Top
      </ScrollProgressRing>,
    )
    const interactiveRoot =
      /<button [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
        interactiveSmallHtml,
      )?.[0]
    expect(interactiveRoot).toBeDefined()
    expect(interactiveRoot).toContain("size-9")
    expect(interactiveRoot).toContain("touch-manipulation")
    expect(interactiveRoot).toContain("pointer-coarse:after:min-h-11")
    expect(interactiveRoot).toContain("pointer-coarse:after:min-w-11")

    const passiveSmallHtml = renderToString(
      <ScrollProgressRing size="sm" aria-label="Reading ring" />,
    )
    const passiveRoot = /<div [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
      passiveSmallHtml,
    )?.[0]
    expect(passiveRoot).toBeDefined()
    expect(passiveRoot).toContain("size-9")
    expect(passiveRoot).not.toContain("touch-manipulation")
    expect(passiveRoot).not.toContain("pointer-coarse:after:min-h-11")
  })

  it("renders ScrollProgressDemo deterministically on SSR", () => {
    const html = renderToString(<ScrollProgressDemo />)
    expect(html).toContain('data-slot="scroll-progress-bar"')
    expect(html).toContain('data-slot="scroll-progress-ring"')
    expect(html).toContain('data-slot="scroll-progress-segments"')
    expect(html).toContain('data-slot="scroll-progress-value"')
    expect(html).toContain('aria-label="Scroll progress edge"')
    expect(html).toContain('aria-label="Scroll progress semantics"')
    expect(html).toContain('aria-label="Scroll progress range"')
    expect(html).toContain('aria-label="Scroll progress format"')
    expect(html).toContain('data-slot="scroll-progress-demo-telemetry"')
    expect(html).toContain("<h4")
    expect(html).not.toMatch(/<h[1-3][\s>]/)
    const backToTopBtn =
      /<button [^>]*aria-label="Scroll preview to top"[^>]*>/.exec(html)?.[0]
    expect(backToTopBtn).toBeDefined()
    expect(backToTopBtn).toContain("group/button")
  })

  it("isolates scroll-progress strictly to button + use-scroll-state with zero navbar, overlay, or icon-library coupling", () => {
    const itemsByName = getAssembledRegistryMap()

    const graph = resolveTransitiveRegistryGraph(
      "scroll-progress",
      itemsByName,
      ROOT_DIR,
    )
    expect(graph.found).toBe(true)
    expect(Array.from(graph.registryDependencies).sort()).toEqual([
      "button",
      "use-scroll-state",
    ])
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

  it("makes interactive ScrollProgressRing with role='link' keyboard-focusable (tabIndex=0) and Enter-activatable while preserving explicit overrides and custom anchors", () => {
    // 1. SSR without explicit tabIndex: gets tabIndex=0 automatically
    const defaultLinkHtml = renderToString(
      <ScrollProgressRing
        role="link"
        aria-label="Jump to top"
        onClick={() => {}}
      >
        Top
      </ScrollProgressRing>,
    )
    const defaultLinkRoot =
      /<div [^>]*data-slot="scroll-progress-ring"[^>]*>/.exec(
        defaultLinkHtml,
      )?.[0]
    expect(defaultLinkRoot).toBeDefined()
    expect(defaultLinkRoot).toContain('role="link"')
    expect(defaultLinkRoot).toContain('tabindex="0"')

    // 2. Explicit tabIndex={-1} is preserved
    const explicitTabIndexHtml = renderToString(
      <ScrollProgressRing
        role="link"
        aria-label="Jump to top"
        tabIndex={-1}
        onClick={() => {}}
      >
        Top
      </ScrollProgressRing>,
    )
    expect(explicitTabIndexHtml).toContain('tabindex="-1"')

    // 3. Explicit interactive={false} with role="link" does NOT inject tabIndex=0
    const passiveLinkHtml = renderToString(
      <ScrollProgressRing
        role="link"
        interactive={false}
        aria-label="Passive ring"
      >
        0%
      </ScrollProgressRing>,
    )
    expect(passiveLinkHtml).not.toContain("tabindex=")

    // 4. Inspect rendered element props via a component inside renderToString to exercise Enter activation & guards
    let capturedProps:
      | {
          readonly tabIndex?: number
          readonly onKeyDown?: (event: unknown) => void
        }
      | undefined
    const consumerKeyDown = vi.fn()
    function CaptureLinkRing({
      ariaDisabled,
      onKeyDown,
    }: {
      readonly ariaDisabled?: boolean | "true" | "false"
      readonly onKeyDown?: (event: unknown) => void
    }) {
      const el = ScrollProgressRing({
        role: "link",
        "aria-label": "Jump to top",
        "aria-disabled": ariaDisabled,
        onClick: () => {},
        onKeyDown: onKeyDown as never,
        children: "Top",
      }) as ReactElement<{
        readonly children?: ReactElement<{
          readonly tabIndex?: number
          readonly onKeyDown?: (event: unknown) => void
        }>
      }>
      capturedProps = el.props.children?.props
      return el
    }

    renderToString(<CaptureLinkRing onKeyDown={consumerKeyDown} />)
    expect(capturedProps?.tabIndex).toBe(0)
    expect(typeof capturedProps?.onKeyDown).toBe("function")

    const makeKeyEvent = (overrides: {
      readonly key?: string
      readonly defaultPrevented?: boolean
      readonly isComposing?: boolean
      readonly keyCode?: number
      readonly ctrlKey?: boolean
      readonly metaKey?: boolean
      readonly shiftKey?: boolean
      readonly altKey?: boolean
      readonly repeat?: boolean
      readonly differentTarget?: boolean
    }) => {
      const click = vi.fn()
      const currentTarget = { click }
      let defaultPrevented = overrides.defaultPrevented ?? false
      const preventDefault = vi.fn(() => {
        defaultPrevented = true
      })
      const event = {
        key: overrides.key ?? "Enter",
        ctrlKey: overrides.ctrlKey ?? false,
        metaKey: overrides.metaKey ?? false,
        shiftKey: overrides.shiftKey ?? false,
        altKey: overrides.altKey ?? false,
        repeat: overrides.repeat ?? false,
        keyCode: overrides.keyCode ?? 13,
        nativeEvent: { isComposing: overrides.isComposing ?? false },
        currentTarget,
        target: overrides.differentTarget ? {} : currentTarget,
        get defaultPrevented() {
          return defaultPrevented
        },
        preventDefault,
      }
      return { event, click, preventDefault }
    }

    // Unmodified Enter activates click and prevents default
    const enterAttempt = makeKeyEvent({ key: "Enter" })
    capturedProps!.onKeyDown!(enterAttempt.event)
    expect(consumerKeyDown).toHaveBeenCalledTimes(1)
    expect(enterAttempt.preventDefault).toHaveBeenCalledTimes(1)
    expect(enterAttempt.click).toHaveBeenCalledTimes(1)

    // Space does NOT activate a link (native link behavior)
    const spaceAttempt = makeKeyEvent({ key: " " })
    capturedProps!.onKeyDown!(spaceAttempt.event)
    expect(spaceAttempt.click).not.toHaveBeenCalled()

    // IME composition is ignored
    const imeComposing = makeKeyEvent({ key: "Enter", isComposing: true })
    capturedProps!.onKeyDown!(imeComposing.event)
    expect(imeComposing.click).not.toHaveBeenCalled()

    const imeKeyCode229 = makeKeyEvent({ key: "Enter", keyCode: 229 })
    capturedProps!.onKeyDown!(imeKeyCode229.event)
    expect(imeKeyCode229.click).not.toHaveBeenCalled()

    // defaultPrevented by consumer handler suppresses synthetic click
    const preventedAttempt = makeKeyEvent({
      key: "Enter",
      defaultPrevented: true,
    })
    capturedProps!.onKeyDown!(preventedAttempt.event)
    expect(preventedAttempt.click).not.toHaveBeenCalled()

    // Event from a different target (nested portal/child) does not trigger ring click
    const nestedTargetAttempt = makeKeyEvent({
      key: "Enter",
      differentTarget: true,
    })
    capturedProps!.onKeyDown!(nestedTargetAttempt.event)
    expect(nestedTargetAttempt.click).not.toHaveBeenCalled()

    // aria-disabled="true" suppresses Enter activation
    renderToString(<CaptureLinkRing ariaDisabled="true" />)
    const disabledAttempt = makeKeyEvent({ key: "Enter" })
    capturedProps!.onKeyDown!(disabledAttempt.event)
    expect(disabledAttempt.click).not.toHaveBeenCalled()

    // Custom anchor renderer does NOT receive a synthetic onKeyDown or forced tabIndex
    let capturedAnchorProps: Record<string, unknown> | undefined
    renderToString(
      <ScrollProgressRing
        role="link"
        aria-label="Custom anchor"
        render={(props) => {
          capturedAnchorProps = props as Record<string, unknown>
          return <a href="#top" {...props} />
        }}
      >
        Top
      </ScrollProgressRing>,
    )
    expect(capturedAnchorProps?.onKeyDown).toBeUndefined()
    expect(capturedAnchorProps?.tabIndex).toBeUndefined()
  })

  it("clears ScrollProgressValue textContent when format transitions to returning an empty string", async () => {
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    class FakeSpanElement {
      readonly nodeType = 1
      readonly tagName: string
      readonly namespaceURI = "http://www.w3.org/1999/xhtml"
      readonly ownerDocument: unknown
      readonly style: Record<string, string> = {}
      readonly attributes = new Map<string, string>()
      parentNode: FakeSpanElement | null = null
      readonly childNodes: FakeSpanElement[] = []
      private _textContent = ""

      constructor(tagName: string, ownerDocument: unknown) {
        this.tagName = tagName.toUpperCase()
        this.ownerDocument = ownerDocument
      }

      get textContent(): string {
        if (this.childNodes.length === 0) {
          return this._textContent
        }
        return this.childNodes.map((child) => child.textContent).join("")
      }

      set textContent(value: string) {
        this.childNodes.length = 0
        this._textContent = value
      }

      get firstChild(): FakeSpanElement | null {
        return this.childNodes[0] ?? null
      }

      appendChild(child: FakeSpanElement): FakeSpanElement {
        child.parentNode = this
        this.childNodes.push(child)
        return child
      }

      removeChild(child: FakeSpanElement): FakeSpanElement {
        const idx = this.childNodes.indexOf(child)
        if (idx >= 0) {
          this.childNodes.splice(idx, 1)
        }
        child.parentNode = null
        return child
      }

      setAttribute(name: string, value: string): void {
        this.attributes.set(name, String(value))
      }

      removeAttribute(name: string): void {
        this.attributes.delete(name)
      }

      addEventListener(): void {}
      removeEventListener(): void {}
    }

    const fakeDoc = {
      nodeType: 9,
      activeElement: null,
      documentElement: {
        scrollHeight: 1000,
        clientHeight: 500,
        scrollTop: 0,
      },
      createElement(tag: string) {
        return new FakeSpanElement(tag, fakeDoc)
      },
      createTextNode(text: string) {
        const node = new FakeSpanElement("#text", fakeDoc)
        ;(node as unknown as { nodeType: number }).nodeType = 3
        node.textContent = text
        return node
      },
      addEventListener() {},
      removeEventListener() {},
    }
    const fakeWin = {
      document: fakeDoc,
      scrollY: 0,
      innerHeight: 500,
      HTMLIFrameElement: class {},
      addEventListener() {},
      removeEventListener() {},
      requestAnimationFrame: () => 1,
      cancelAnimationFrame() {},
    }
    ;(fakeDoc as { defaultView?: unknown }).defaultView = fakeWin

    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("document", fakeDoc)
    vi.stubGlobal("requestAnimationFrame", fakeWin.requestAnimationFrame)
    vi.stubGlobal("cancelAnimationFrame", fakeWin.cancelAnimationFrame)

    const rootEl = new FakeSpanElement("div", fakeDoc)
    let mountedSpan: HTMLSpanElement | null = null
    const root = createRoot(rootEl as unknown as HTMLElement)
    try {
      await act(async () => {
        root.render(
          <ScrollProgressValue
            ref={(el) => {
              mountedSpan = el
            }}
            format={(p) => `${Math.round(p * 100)}%`}
          />,
        )
      })
      expect(mountedSpan).not.toBeNull()
      expect(mountedSpan!.textContent).toBe("0%")

      // Switch formatter to return empty string -> textContent must clear to ""
      await act(async () => {
        root.render(
          <ScrollProgressValue
            ref={(el) => {
              mountedSpan = el
            }}
            format={() => ""}
          />,
        )
      })
      expect(mountedSpan!.textContent).toBe("")
    } finally {
      await act(async () => {
        root.unmount()
      })
      vi.unstubAllGlobals()
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = undefined
    }
  })
})
