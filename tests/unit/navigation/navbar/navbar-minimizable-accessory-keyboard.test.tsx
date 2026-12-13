import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { registryItemCssSchema } from "shadcn/schema"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import {
  Navbar,
  NavbarAccessory,
  NavbarActions,
  NavbarBadge,
  NavbarBrand,
  NavbarContent,
  NavbarItem,
  NavbarLabel,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
  NavbarSeparator,
} from "@/components/ui/shadcn-extended/navbar"
import { getAssembledRegistryMap } from "../../../setup/registry-test-helpers"
import { resolveTransitiveRegistryGraph } from "../../../../scripts/lib/capability-isolation.mjs"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("Navbar minimizable (iOS 26) SSR, CSS :has() selection, and per-slot minimizeBehavior", () => {
  it("accepts behavior='minimizable' and minimize config on edge='bottom' without applying inert or hidden when minimized", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const html = renderToString(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        behavior="minimizable"
        minimize={{
          threshold: 48,
          revealAtTop: 24,
          hideDelta: 12,
          showDelta: 8,
        }}
        visibility={{ atTop: "minimized", scrolled: "minimized" }}
      >
        <Navbar aria-label="Primary tabs">
          <NavbarContent>
            <NavbarBrand
              render={(props, state) => (
                <div {...props} data-brand-min={String(state.minimized)} />
              )}
            >
              Acme
            </NavbarBrand>
            <NavbarSeparator />
            <NavbarNav>
              <NavbarList>
                <NavbarItem
                  render={(props, state) => (
                    <li {...props} data-item-min={String(state.minimized)} />
                  )}
                >
                  <NavbarLink href="/feed" active>
                    <svg aria-hidden="true" />
                    <NavbarLabel>Feed</NavbarLabel>
                    <NavbarBadge count={4} />
                  </NavbarLink>
                </NavbarItem>
                <NavbarItem minimizeBehavior="keep">
                  <NavbarLink href="/live">
                    <svg aria-hidden="true" />
                    <NavbarLabel>Live</NavbarLabel>
                  </NavbarLink>
                </NavbarItem>
                <NavbarItem minimizeBehavior="hide">
                  <NavbarLink href="/more">
                    <svg aria-hidden="true" />
                    <NavbarLabel>More</NavbarLabel>
                  </NavbarLink>
                </NavbarItem>
              </NavbarList>
            </NavbarNav>
            <NavbarActions
              minimizeBehavior="keep"
              render={(props, state) => (
                <div {...props} data-actions-min={String(state.minimized)} />
              )}
            >
              <Button size="icon-sm" aria-label="Compose">
                +
              </Button>
            </NavbarActions>
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )

    expect(warnSpy).not.toHaveBeenCalled()

    // Minimized state sets data-minimized on Navbar, NavbarContent, and minimizable slots, NEVER inert or hidden
    const navTag = /<nav [^>]*data-slot="navbar"[^>]*>/.exec(html)?.[0] ?? ""
    const contentTag =
      /<div [^>]*data-slot="navbar-content"[^>]*>/.exec(html)?.[0] ?? ""
    expect(navTag).toContain('data-behavior="minimizable"')
    expect(navTag).toContain('data-minimized=""')
    expect(navTag).not.toContain("inert")
    expect(navTag).not.toMatch(/ hidden=""/)
    expect(contentTag).toContain('data-minimized=""')
    expect(contentTag).not.toMatch(/ hidden=""/)

    // Per-slot state.minimized + data-minimized + data-minimize-behavior
    expect(html).toContain('data-brand-min="true"')
    expect(html).toContain('data-item-min="true"')
    expect(html).toContain('data-actions-min="true"')

    const brandTag =
      /<div [^>]*data-slot="navbar-brand"[^>]*>/.exec(html)?.[0] ?? ""
    expect(brandTag).toContain('data-minimized=""')
    expect(brandTag).toContain('data-minimize-behavior="auto"')
    expect(brandTag).toContain("data-[minimized]:hidden")

    const actionsTag =
      /<div [^>]*data-slot="navbar-actions"[^>]*>/.exec(html)?.[0] ?? ""
    expect(actionsTag).toContain('data-minimized=""')
    expect(actionsTag).toContain('data-minimize-behavior="keep"')
    expect(actionsTag).not.toContain("data-[minimized]:hidden")

    // NavbarList delegates minimized :has() active-item + first auto-item fallback
    // selection to manifest "css" (mirrored in src/index.css) rather than repeating
    // the 4.6 KB inline utility matrix on every rendered <ul>.
    const listTag =
      /<ul [^>]*data-slot="navbar-list"[^>]*>/.exec(html)?.[0] ?? ""
    expect(listTag).toContain('data-minimized=""')
    expect(listTag).not.toContain(
      ":not(:has(:is([data-active],[aria-current]:not([aria-current=false]))))",
    )
    expect(listTag).not.toContain(
      ":not(:nth-child(1_of_[data-slot=navbar-item][data-minimize-behavior=auto]))",
    )
    // Internal pseudo-element indicator is omitted while minimized
    expect(listTag).not.toContain("before:content-['']")

    const navbarManifest = JSON.parse(
      fs.readFileSync(
        path.join(
          ROOT_DIR,
          "registry/shadcn/ui/navigation/navbar/navbar.manifest.json",
        ),
        "utf8",
      ),
    ) as { readonly css?: unknown; readonly cssVars?: unknown }
    expect(navbarManifest.cssVars).toBeUndefined()
    const parsedCss = registryItemCssSchema.safeParse(navbarManifest.css)
    expect(parsedCss.success).toBe(true)
    const manifestCssJson = JSON.stringify(navbarManifest.css)
    expect(manifestCssJson).toContain(
      ':where([data-slot=\\"navbar-list\\"][data-minimized]',
    )
    expect(manifestCssJson).toContain(
      ':nth-child(1 of [data-slot=\\"navbar-item\\"][data-minimize-behavior=\\"auto\\"])',
    )
    expect(manifestCssJson).toContain(
      "@supports not (interpolate-size: allow-keywords)",
    )
    expect(manifestCssJson).toContain('"display":"none"')
    expect(manifestCssJson).toContain('"max-width":"0px"')
    expect(manifestCssJson).toContain('"visibility":"hidden"')
    expect(manifestCssJson).toContain('"pointer-events":"none"')
    expect(manifestCssJson).not.toContain(":root")
    expect(manifestCssJson).not.toContain(".dark")

    const indexCss = fs.readFileSync(
      path.join(ROOT_DIR, "src/index.css"),
      "utf8",
    )
    const normalizedIndexCss = indexCss.replace(/\s+/g, " ")
    expect(normalizedIndexCss).toContain(
      '[data-slot="navbar-list"][data-minimized]:has(',
    )
    expect(normalizedIndexCss).toContain(
      ':nth-child( 1 of [data-slot="navbar-item"][data-minimize-behavior="auto"] )',
    )
    expect(normalizedIndexCss).toContain(
      "@supports not (interpolate-size: allow-keywords)",
    )

    // Item minimizeBehavior="hide" gets data-[minimized]:hidden; "keep" does not
    const itemTags = html.match(/<li [^>]*data-slot="navbar-item"[^>]*>/g) ?? []
    expect(itemTags).toHaveLength(3)
    expect(itemTags[0]).toContain('data-minimize-behavior="auto"')
    expect(itemTags[1]).toContain('data-minimize-behavior="keep"')
    expect(itemTags[1]).not.toContain("data-[minimized]:hidden")
    expect(itemTags[2]).toContain('data-minimize-behavior="hide"')
    expect(itemTags[2]).toContain("data-[minimized]:hidden")
  })
})

describe("NavbarAccessory 4-edge dual-scope detection (sibling vs inner Navigation Rail)", () => {
  it("detects sibling vs inner content scope automatically via NavbarContentScopeContext, renders backdrop only on siblings, and exposes railMode & minimized state", () => {
    // 1. Sibling scope on bottom minimizable bar (above mini-player + trailing search + hidden leading)
    const bottomHtml = renderToString(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        behavior="minimizable"
        visibility={{ atTop: "minimized", scrolled: "minimized" }}
      >
        <Navbar aria-label="Media tabs">
          <NavbarContent>
            <NavbarNav>
              <NavbarList>
                <NavbarItem>
                  <NavbarLink href="/listen" active>
                    <NavbarLabel>Listen</NavbarLabel>
                  </NavbarLink>
                </NavbarItem>
              </NavbarList>
            </NavbarNav>
          </NavbarContent>
          <NavbarAccessory
            placement="above"
            render={(props, state) => (
              <div
                {...props}
                data-probe="above-acc"
                data-in-content={String(state.inContent)}
                data-acc-min={String(state.minimized)}
              />
            )}
          >
            <span>Mini player</span>
          </NavbarAccessory>
          <NavbarAccessory
            placement="trailing"
            render={<div data-probe="trailing-acc" />}
          >
            <input aria-label="Quick filter" />
          </NavbarAccessory>
          <NavbarAccessory placement="leading" minimizeBehavior="hide">
            <span>Hidden leading</span>
          </NavbarAccessory>
        </Navbar>
      </NavbarProvider>,
    )

    // NavbarContent + 3 sibling accessories = 4 backdrop layers
    const bottomBackdrops =
      bottomHtml.match(/data-slot="navbar-backdrop"/g) ?? []
    expect(bottomBackdrops).toHaveLength(4)
    expect(bottomHtml).toContain('data-probe="above-acc"')
    expect(bottomHtml).toContain('data-in-content="false"')
    expect(bottomHtml).toContain('data-acc-min="true"')
    expect(bottomHtml).toContain('data-probe="trailing-acc"')
    expect(bottomHtml).toContain('data-placement="above"')
    expect(bottomHtml).toContain('data-placement="trailing"')
    expect(bottomHtml).toContain('data-placement="leading"')
    // >= 16px input text sizing + inline collapse on minimized above (no dead vertical order-first on horizontal bottom bar)
    expect(bottomHtml).toContain("[&amp;_input]:text-base")
    expect(bottomHtml).toContain("data-[minimized]:row-start-2")
    expect(bottomHtml).not.toContain("order-first")

    // Expanded bottom floating-pill emits pure-CSS :where(&:has(...:is(...)))
    // accessory track rules on SSR first paint without JS ref-callback attributes
    const expandedBottomPillHtml = renderToString(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        visibility="visible"
        safeArea={false}
      >
        <Navbar aria-label="Media player">
          <NavbarContent>
            <NavbarBrand>Music</NavbarBrand>
          </NavbarContent>
          <NavbarAccessory placement="trailing">Search</NavbarAccessory>
        </Navbar>
      </NavbarProvider>,
    )
    const expandedNavTag =
      /<nav [^>]*data-slot="navbar"[^>]*>/.exec(expandedBottomPillHtml)?.[0] ??
      ""
    expect(expandedNavTag).not.toContain("data-has-horizontal-accessory")
    expect(expandedNavTag).toContain(
      "[:where(&amp;)]:grid-cols-[auto_minmax(0,1fr)_0px_auto]",
    )
    expect(expandedNavTag).toContain(
      "[:where(&amp;:has(&gt;[data-slot=navbar-accessory]:is([data-placement=leading],[data-placement=trailing])))]:grid-cols-[auto_minmax(0,var(--navbar-pill-max-width))_0px_auto]",
    )
    expect(expandedNavTag).toContain(
      "[:where(&amp;:has(&gt;[data-slot=navbar-accessory]:is([data-placement=leading],[data-placement=trailing])))]:[--navbar-pill-content-gutter:0px]",
    )

    // Vertical inline rail sibling accessory emits order-first for non-below placement
    const verticalInlineAccHtml = renderToString(
      <Navbar edge="left" flow="inline" chrome="full" aria-label="Inline rail">
        <NavbarContent>
          <NavbarBrand>Rail</NavbarBrand>
        </NavbarContent>
        <NavbarAccessory placement="trailing">Compose</NavbarAccessory>
      </Navbar>,
    )
    expect(verticalInlineAccHtml).toContain("order-first")

    // 2. Initial hidden mount on sibling NavbarAccessory starts directly with inert + hidden
    const hiddenAccHtml = renderToString(
      <Navbar
        edge="right"
        flow="overlay"
        chrome="pill"
        visibility={{ atTop: "retracted", scrolled: "visible" }}
        aria-label="Floating rail"
      >
        <NavbarContent>
          <NavbarBrand>Logo</NavbarBrand>
        </NavbarContent>
        <NavbarAccessory placement="above">
          <Button size="icon-sm" aria-label="Quick add">
            +
          </Button>
        </NavbarAccessory>
      </Navbar>,
    )
    const hiddenAccTag =
      /<div [^>]*data-slot="navbar-accessory"[^>]*>/.exec(hiddenAccHtml)?.[0] ??
      ""
    expect(hiddenAccTag).toMatch(/ hidden=""/)
    expect(hiddenAccTag).toContain("inert")

    // 3. Inner Navigation Rail scope (inside NavbarContent between NavbarBrand and NavbarNav): NO double backdrop, exposes data-rail-mode & state.railMode
    const innerRailHtml = renderToString(
      <Navbar edge="left" preset="rail" railMode="expanded" aria-label="Rail">
        <NavbarContent>
          <NavbarBrand>Acme</NavbarBrand>
          <NavbarAccessory
            render={(props, state) => (
              <div
                {...props}
                data-inner-probe="rail-fab"
                data-state-rail={state.railMode ?? "none"}
                data-state-in-content={String(state.inContent)}
              />
            )}
          >
            <Button size="sm">Compose</Button>
          </NavbarAccessory>
          <NavbarNav>
            <NavbarList>
              <NavbarItem>
                <NavbarLink href="/inbox" active>
                  <NavbarLabel>Inbox</NavbarLabel>
                </NavbarLink>
              </NavbarItem>
            </NavbarList>
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )

    // Only 1 backdrop (NavbarContent's own backdrop — inner NavbarAccessory has zero backdrop!)
    const innerBackdrops =
      innerRailHtml.match(/data-slot="navbar-backdrop"/g) ?? []
    expect(innerBackdrops).toHaveLength(1)
    expect(innerRailHtml).toContain('data-inner-probe="rail-fab"')
    expect(innerRailHtml).toContain('data-rail-mode="expanded"')
    expect(innerRailHtml).toContain('data-state-rail="expanded"')
    expect(innerRailHtml).toContain('data-state-in-content="true"')
    expect(innerRailHtml).toContain('data-scope="content"')
  })
})

describe("Navbar virtual-keyboard integration (use-virtual-keyboard manifest & safe-area cancellation)", () => {
  it("declares use-virtual-keyboard in navbar.manifest.json and wires keyboardBehavior & safe-area cancellation classes on bottom bars", () => {
    const itemsByName = getAssembledRegistryMap()
    const navbarGraph = resolveTransitiveRegistryGraph(
      "navbar",
      itemsByName,
      ROOT_DIR,
    )
    expect(navbarGraph.found).toBe(true)
    expect(navbarGraph.registryDependencies.has("use-virtual-keyboard")).toBe(
      true,
    )
    expect(navbarGraph.registryDependencies.has("button")).toBe(true)
    expect(navbarGraph.registryDependencies.has("separator")).toBe(true)
    expect(navbarGraph.registryDependencies.has("badge")).toBe(true)
    expect(navbarGraph.registryDependencies.has("react-utils")).toBe(true)
    expect(navbarGraph.transitiveDependencies.has("lucide-react")).toBe(false)

    const defaultBottomHtml = renderToString(
      <Navbar edge="bottom" preset="floating-pill" aria-label="Bottom tabs">
        <NavbarContent>
          <NavbarBrand>Tabs</NavbarBrand>
        </NavbarContent>
      </Navbar>,
    )
    const navTag =
      /<nav [^>]*data-slot="navbar"[^>]*>/.exec(defaultBottomHtml)?.[0] ?? ""
    const navStyleAttr = /style="([^"]*)"/.exec(navTag)?.[1] ?? ""

    expect(navTag).toContain('data-keyboard-behavior="hide"')
    // Bottom safe-area token is declared via CSS class (never inline style) so passive `data-keyboard-open` overrides it to 0px
    expect(navStyleAttr).not.toContain("--navbar-safe-area-bottom:")
    expect(navTag).toContain(
      "[--navbar-safe-area-bottom:env(safe-area-inset-bottom,0px)]",
    )
    expect(navTag).toContain(
      "data-[keyboard-open]:[--navbar-safe-area-bottom:0px]",
    )

    const liftBottomHtml = renderToString(
      <Navbar
        edge="bottom"
        chrome="full"
        keyboardBehavior="lift"
        aria-label="Lift bar"
      >
        <NavbarContent>
          <NavbarBrand>Lift</NavbarBrand>
        </NavbarContent>
      </Navbar>,
    )
    expect(liftBottomHtml).toContain('data-keyboard-behavior="lift"')
  })
})

describe("NavbarAccessory lateral edge alignment (left/right above & below)", () => {
  it("aligns sibling above/below accessories flush with the lateral edge instead of centering past the viewport", () => {
    const leftHtml = renderToString(
      <Navbar edge="left" flow="overlay" chrome="pill" aria-label="Left rail">
        <NavbarContent>
          <NavbarBrand>L</NavbarBrand>
        </NavbarContent>
        <NavbarAccessory placement="above">Quick filter</NavbarAccessory>
        <NavbarAccessory placement="below">Status</NavbarAccessory>
      </Navbar>,
    )
    const rightHtml = renderToString(
      <Navbar edge="right" flow="overlay" chrome="pill" aria-label="Right rail">
        <NavbarContent>
          <NavbarBrand>R</NavbarBrand>
        </NavbarContent>
        <NavbarAccessory placement="above">Quick filter</NavbarAccessory>
        <NavbarAccessory placement="below">Status</NavbarAccessory>
      </Navbar>,
    )

    expect(leftHtml).toContain("justify-self-start")
    expect(leftHtml).not.toContain("justify-self-center")
    expect(rightHtml).toContain("justify-self-end")
    expect(rightHtml).not.toContain("justify-self-center")
  })
})

describe("NavbarContent transition overrides & dual-path minimizable CSS", () => {
  it("allows plain duration/ease className overrides without motion-safe prefix conflicts while preserving motion-reduce:transition-none", () => {
    const html = renderToString(
      <Navbar edge="top" preset="morph-pill" aria-label="Primary">
        <NavbarContent className="duration-500 ease-out">
          <NavbarBrand>Acme</NavbarBrand>
        </NavbarContent>
      </Navbar>,
    )
    const contentTag =
      /<div [^>]*data-slot="navbar-content"[^>]*>/.exec(html)?.[0] ?? ""
    expect(contentTag).toContain("duration-500")
    expect(contentTag).toContain("ease-out")
    expect(contentTag).not.toContain("duration-300")
    expect(contentTag).not.toContain("ease-in-out")
    expect(contentTag).toContain("motion-reduce:transition-none")
  })

  it("emits supports-[interpolate-size:allow-keywords] progressive enhancement and not-supports 2B CSS fallback on minimizable slots", () => {
    const html = renderToString(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        behavior="minimizable"
        visibility={{ atTop: "minimized", scrolled: "minimized" }}
      >
        <Navbar aria-label="Tabs">
          <NavbarContent>
            <NavbarBrand>Acme</NavbarBrand>
            <NavbarNav>
              <NavbarList>
                <NavbarItem>
                  <NavbarLink href="/a" active>
                    <NavbarLabel>A</NavbarLabel>
                  </NavbarLink>
                </NavbarItem>
                <NavbarItem minimizeBehavior="hide">
                  <NavbarLink href="/b">
                    <NavbarLabel>B</NavbarLabel>
                  </NavbarLink>
                </NavbarItem>
              </NavbarList>
            </NavbarNav>
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )
    const contentTag =
      /<div [^>]*data-slot="navbar-content"[^>]*>/.exec(html)?.[0] ?? ""
    const brandTag =
      /<div [^>]*data-slot="navbar-brand"[^>]*>/.exec(html)?.[0] ?? ""
    expect(contentTag).toContain(
      "supports-[interpolate-size:allow-keywords]:[interpolate-size:allow-keywords]",
    )
    expect(contentTag).toContain("w-fit")
    expect(brandTag).toContain("data-[minimized]:hidden")
    expect(brandTag).toContain(
      "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:max-w-0",
    )
    expect(brandTag).toContain(
      "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:invisible",
    )
  })
})
