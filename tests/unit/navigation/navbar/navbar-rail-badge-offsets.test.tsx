import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  Navbar,
  NavbarActions,
  NavbarBadge,
  NavbarBrand,
  NavbarContent,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
  NavbarSeparator,
} from "@/components/ui/shadcn-extended/navbar"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import { getBarEdgeOffsetToken } from "@/lib/bar-axis-engine"
import {
  syncElementScrollPadding,
  type ScrollPaddingElementLike,
} from "@/lib/bar-scroll-padding"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("Navigation Rail tokens, itemDisplay defaults, scroll list, and right-edge Grid column", () => {
  it("uses locally overridable Tailwind v4 rail width tokens (64px, 80px, 240px) without shadowing ancestor overrides", () => {
    expect(
      getBarEdgeOffsetToken({
        edge: "left",
        behavior: "pinned",
        open: true,
        trackDensity: undefined,
        railMode: "icon",
        maxScrollEdgeOffset: "none",
        safeArea: false,
      }),
    ).toBe(
      "calc(var(--navbar-rail-icon-width, calc(var(--spacing, 0.25rem) * 16)))",
    )

    expect(
      getBarEdgeOffsetToken({
        edge: "left",
        behavior: "pinned",
        open: true,
        trackDensity: undefined,
        railMode: "collapsed",
        maxScrollEdgeOffset: "none",
        safeArea: true,
      }),
    ).toBe(
      "calc(var(--navbar-rail-collapsed-width, calc(var(--spacing, 0.25rem) * 20)) + env(safe-area-inset-left, 0px))",
    )

    expect(
      getBarEdgeOffsetToken({
        edge: "right",
        behavior: "pinned",
        open: true,
        trackDensity: undefined,
        railMode: "expanded",
        maxScrollEdgeOffset: "none",
        safeArea: false,
      }),
    ).toBe(
      "calc(var(--navbar-rail-expanded-width, calc(var(--spacing, 0.25rem) * 60)))",
    )

    const iconHtml = renderToString(
      <NavbarProvider edge="left" preset="rail" railMode="icon">
        <NavbarLayout className="[--navbar-rail-icon-width:72px]">
          <Navbar aria-label="Icon rail">
            <NavbarContent>
              <NavbarBrand>A</NavbarBrand>
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="/home" active>
                      <NavbarLabel>Home</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
              <NavbarActions>Act</NavbarActions>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main>Main</main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    const navTag = /<nav [^>]+>/.exec(iconHtml)?.[0] ?? ""
    const navStyleAttr = /style="([^"]*)"/.exec(navTag)?.[1] ?? ""
    // Inline style on <Navbar> must NOT hardcode --navbar-track-width, and className must NOT redefine --navbar-rail-icon-width unconditionally
    expect(navStyleAttr).not.toContain("--navbar-track-width:")
    expect(navTag).not.toContain(
      "[--navbar-rail-icon-width:calc(var(--spacing)*16)]",
    )
    expect(navTag).toContain(
      "data-[rail-mode=icon]:[--navbar-track-width:var(--navbar-rail-icon-width,calc(var(--spacing)*16))]",
    )
    expect(navTag).toContain('data-rail-mode="icon"')
    expect(navTag).toContain('data-item-display="icon"')

    // NavbarList (<ul>) is the sole scroll container with >= 4px vertical & >= 6px horizontal focus-ring clearance; NavbarNav does not scroll
    const navSlotTag =
      /<div [^>]*data-slot="navbar-nav"[^>]*>/.exec(iconHtml)?.[0] ?? ""
    const listSlotTag =
      /<ul [^>]*data-slot="navbar-list"[^>]*>/.exec(iconHtml)?.[0] ?? ""
    expect(navSlotTag).not.toContain("overflow-y-auto")
    expect(listSlotTag).toContain("overflow-y-auto")
    expect(listSlotTag).toContain("px-1.5")
    expect(listSlotTag).toContain("py-1")

    // Breakpoint-mappable railMode on right edge keeps constant DOM order (Navbar -> NavbarInset) and places Navbar in column 2
    const rightHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <NavbarProvider
          edge="right"
          preset="rail"
          railMode={{ base: "collapsed", lg: "expanded" }}
        >
          <NavbarLayout>
            <Navbar aria-label="Right rail">
              <NavbarContent>
                <NavbarBrand>Acme</NavbarBrand>
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="/docs">
                        <NavbarLabel>Docs</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main>Body</main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      </ResponsiveProvider>,
    )

    expect(rightHtml).toContain('data-edge="right"')
    expect(rightHtml).toContain('data-rail-mode="expanded"')
    expect(rightHtml).toContain('data-item-display="icon-label"')
    expect(rightHtml).toContain("col-start-2 row-start-1")
    const navbarPos = rightHtml.indexOf('data-slot="navbar"')
    const insetPos = rightHtml.indexOf('data-slot="navbar-inset"')
    expect(navbarPos).toBeGreaterThan(-1)
    expect(insetPos).toBeGreaterThan(navbarPos)

    // F17: RTL physical-edge mirroring for inline left and right rails (constant DOM order)
    const leftRailHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <NavbarProvider edge="left" preset="rail">
          <NavbarLayout>
            <Navbar aria-label="Left rail">
              <NavbarContent>
                <NavbarBrand>Acme</NavbarBrand>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main>Body</main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      </ResponsiveProvider>,
    )

    const leftLayoutTag =
      /<div [^>]*data-slot="navbar-layout"[^>]*>/.exec(leftRailHtml)?.[0] ?? ""
    const leftNavbarTag =
      /<nav [^>]*data-slot="navbar"[^>]*>/.exec(leftRailHtml)?.[0] ?? ""
    const leftInsetTag =
      /<div [^>]*data-slot="navbar-inset"[^>]*>/.exec(leftRailHtml)?.[0] ?? ""
    expect(leftLayoutTag).toContain("grid-cols-[auto_minmax(0,1fr)]")
    expect(leftLayoutTag).toContain("rtl:grid-cols-[minmax(0,1fr)_auto]")
    expect(leftNavbarTag).toContain("col-start-1 row-start-1 rtl:col-start-2")
    expect(leftInsetTag).toContain("col-start-2 row-start-1 rtl:col-start-1")

    const rightLayoutTag =
      /<div [^>]*data-slot="navbar-layout"[^>]*>/.exec(rightHtml)?.[0] ?? ""
    const rightNavbarTag =
      /<nav [^>]*data-slot="navbar"[^>]*>/.exec(rightHtml)?.[0] ?? ""
    const rightInsetTag =
      /<div [^>]*data-slot="navbar-inset"[^>]*>/.exec(rightHtml)?.[0] ?? ""
    expect(rightLayoutTag).toContain("grid-cols-[minmax(0,1fr)_auto]")
    expect(rightLayoutTag).toContain("rtl:grid-cols-[auto_minmax(0,1fr)]")
    expect(rightNavbarTag).toContain("col-start-2 row-start-1 rtl:col-start-1")
    expect(rightInsetTag).toContain("col-start-1 row-start-1 rtl:col-start-2")
  })
})

describe("NavbarBadge and NavbarSeparator zero-dependency primitives", () => {
  it("renders NavbarBadge across dot, count/max (99+), children, srLabel, group CSS modes, and useRender", () => {
    const html = renderToString(
      <Navbar edge="top" aria-label="Primary">
        <NavbarContent>
          <NavbarNav>
            <NavbarList>
              <NavbarItem>
                <NavbarLink href="/inbox">
                  <NavbarLabel>Inbox</NavbarLabel>
                  <NavbarBadge count={7} />
                </NavbarLink>
              </NavbarItem>
              <NavbarItem>
                <NavbarLink href="/mentions">
                  <NavbarLabel>Mentions</NavbarLabel>
                  <NavbarBadge count={120} srLabel="99+ unread mentions" />
                </NavbarLink>
              </NavbarItem>
              <NavbarItem>
                <NavbarLink href="/capped">
                  <NavbarLabel>Capped</NavbarLabel>
                  <NavbarBadge count={12} max={9} />
                </NavbarLink>
              </NavbarItem>
              <NavbarItem>
                <NavbarLink href="/alerts">
                  <NavbarLabel>Alerts</NavbarLabel>
                  <NavbarBadge dot />
                </NavbarLink>
              </NavbarItem>
              <NavbarItem>
                <NavbarLink href="/status">
                  <NavbarLabel>Status</NavbarLabel>
                  <NavbarBadge dot srLabel="Online status" />
                </NavbarLink>
              </NavbarItem>
              <NavbarItem>
                <NavbarLink href="/labs">
                  <NavbarLabel>Labs</NavbarLabel>
                  <NavbarBadge
                    render={(props, state) => (
                      <span {...props} data-custom-badge={String(state.dot)} />
                    )}
                  >
                    Beta
                  </NavbarBadge>
                </NavbarLink>
              </NavbarItem>
            </NavbarList>
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )

    expect(html).toContain('data-slot="navbar-badge"')
    expect(html).toContain("tabular-nums")
    expect(html).toContain(">7</span>")
    expect(html).toContain(">9+</span>")
    // srLabel wraps visual count in aria-hidden and provides sr-only text so assistive tech never double-announces
    expect(html).toContain('<span aria-hidden="true">99+</span>')
    expect(html).toContain('<span class="sr-only">99+ unread mentions</span>')
    // Decorative dot without srLabel is aria-hidden; dot with srLabel announces srLabel
    expect(html).toMatch(/<span [^>]*data-dot=""[^>]*aria-hidden="true"/)
    expect(html).toContain('<span class="sr-only">Online status</span>')
    expect(html).toContain('data-custom-badge="false"')
    expect(html).toContain(">Beta</span>")
    // Group CSS switches between inline ms-auto pill and corner-anchored dot/counter
    expect(html).toContain("ms-auto")
    expect(html).toContain("group-data-[minimized]/navbar:absolute")
    expect(html).toContain(
      "group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:absolute",
    )
    expect(html).toContain(
      "group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:absolute",
    )

    // Counter/text badges wrap stock <Badge> (group/badge + variant), while dot stays a compact <span>
    const counterBadgeHtml = renderToString(
      <Navbar edge="top" aria-label="Variants">
        <NavbarContent>
          <NavbarBadge data-testid="b-default" count={3} />
          <NavbarBadge
            data-testid="b-destructive"
            variant="destructive"
            count={5}
          />
          <NavbarBadge data-testid="b-dot" dot />
        </NavbarContent>
      </Navbar>,
    )
    const defaultBadgeTag =
      /<span [^>]*data-testid="b-default"[^>]*>/.exec(counterBadgeHtml)?.[0] ??
      ""
    const destructiveBadgeTag =
      /<span [^>]*data-testid="b-destructive"[^>]*>/.exec(
        counterBadgeHtml,
      )?.[0] ?? ""
    const dotBadgeTag =
      /<span [^>]*data-testid="b-dot"[^>]*>/.exec(counterBadgeHtml)?.[0] ?? ""

    expect(defaultBadgeTag).toContain("group/badge")
    expect(defaultBadgeTag).toContain('data-slot="navbar-badge"')
    expect(defaultBadgeTag).toContain('data-variant="default"')
    expect(destructiveBadgeTag).toContain("group/badge")
    expect(destructiveBadgeTag).toContain('data-variant="destructive"')
    expect(dotBadgeTag).toContain('data-dot=""')
    expect(dotBadgeTag).toContain("size-2")
    expect(dotBadgeTag).not.toContain("group/badge")
  })

  it("auto-inverts NavbarSeparator orientation from layout.orientation, allows explicit overrides, centers vertically, hides when minimized, and supports useRender", () => {
    const horizontalBarHtml = renderToString(
      <Navbar edge="top" aria-label="Primary">
        <NavbarContent>
          <NavbarBrand>Acme</NavbarBrand>
          <NavbarSeparator />
          <NavbarSeparator
            orientation="horizontal"
            className="opacity-50"
            render={(props, state) => (
              <div {...props} data-explicit-orient={state.orientation} />
            )}
          />
        </NavbarContent>
      </Navbar>,
    )

    // In a horizontal bar, default NavbarSeparator inverts to vertical and wraps stock Separator
    const sepTags = horizontalBarHtml.match(
      /<div [^>]*data-slot="navbar-separator"[^>]*>/g,
    )
    expect(sepTags).toHaveLength(2)
    expect(sepTags?.[0]).toContain('role="separator"')
    expect(sepTags?.[0]).toContain('aria-orientation="vertical"')
    expect(sepTags?.[0]).toContain('data-orientation="vertical"')
    expect(sepTags?.[0]).toContain("bg-border")
    expect(sepTags?.[0]).toContain("data-vertical:self-center")
    expect(sepTags?.[0]).toContain("group-data-[minimized]/navbar:hidden")
    // Explicit orientation override and className passthrough both apply
    expect(sepTags?.[1]).toContain('aria-orientation="horizontal"')
    expect(sepTags?.[1]).toContain('data-orientation="horizontal"')
    expect(sepTags?.[1]).toContain("opacity-50")
    expect(sepTags?.[1]).toContain('data-explicit-orient="horizontal"')

    const verticalRailHtml = renderToString(
      <Navbar edge="left" preset="rail" aria-label="Rail">
        <NavbarContent>
          <NavbarBrand>Acme</NavbarBrand>
          <NavbarSeparator />
        </NavbarContent>
      </Navbar>,
    )

    // In a vertical rail, default NavbarSeparator inverts to horizontal
    const verticalSepTag =
      /<div [^>]*data-slot="navbar-separator"[^>]*>/.exec(
        verticalRailHtml,
      )?.[0] ?? ""
    expect(verticalSepTag).toContain('role="separator"')
    expect(verticalSepTag).toContain('aria-orientation="horizontal"')
    expect(verticalSepTag).toContain('data-orientation="horizontal"')
  })

  it("resolves function-form className callbacks with resolved SeparatorPrimitive.State orientation", () => {
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const classForOrientation = (state: {
      readonly orientation: "horizontal" | "vertical"
    }) => (state.orientation === "vertical" ? "my-v" : "my-h")
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const emptyClassForOrientation = () => undefined

    const horizontalBarHtml = renderToString(
      <Navbar edge="top" aria-label="Primary">
        <NavbarContent>
          <NavbarBrand>Acme</NavbarBrand>
          <NavbarSeparator className={classForOrientation} />
          <NavbarSeparator
            orientation="horizontal"
            className={classForOrientation}
          />
          <NavbarSeparator className={emptyClassForOrientation} />
        </NavbarContent>
      </Navbar>,
    )

    const sepTags = horizontalBarHtml.match(
      /<div [^>]*data-slot="navbar-separator"[^>]*>/g,
    )
    expect(sepTags).toHaveLength(3)
    expect(sepTags?.[0]).toContain("my-v")
    expect(sepTags?.[0]).not.toContain("my-h")
    expect(sepTags?.[0]).toContain("bg-border")
    expect(sepTags?.[1]).toContain("my-h")
    expect(sepTags?.[1]).not.toContain("my-v")
    expect(sepTags?.[2]).toContain("bg-border")
    expect(sepTags?.[2]).toContain("data-vertical:self-center")

    const verticalRailHtml = renderToString(
      <Navbar edge="left" preset="rail" aria-label="Rail">
        <NavbarContent>
          <NavbarBrand>Acme</NavbarBrand>
          <NavbarSeparator className={classForOrientation} />
        </NavbarContent>
      </Navbar>,
    )
    const railSepTag =
      /<div [^>]*data-slot="navbar-separator"[^>]*>/.exec(
        verticalRailHtml,
      )?.[0] ?? ""
    expect(railSepTag).toContain("my-h")
    expect(railSepTag).not.toContain("my-v")
  })
})

describe("Dual-Navbar offset merging, stacked same-edge offsetting, NavbarInset clearance, and syncDocumentScrollPadding", () => {
  it("merges sibling offsets across renderless nested NavbarProviders without an outer NavbarLayout and offsets stacked same-edge bars", () => {
    // 1. Renderless outer NavbarProviders (top + right) without outer NavbarLayout -> innermost NavbarLayout & NavbarInset emit all non-zero merged offsets
    const multiEdgeHtml = renderToString(
      <NavbarProvider edge="top" preset="solid">
        <Navbar aria-label="Top masthead">
          <NavbarContent>Top</NavbarContent>
        </Navbar>
        <NavbarProvider edge="right" flow="overlay" chrome="pill">
          <Navbar aria-label="Right floating rail">
            <NavbarContent>Right</NavbarContent>
          </Navbar>
          <NavbarProvider edge="bottom" preset="floating-pill">
            <NavbarLayout>
              <Navbar aria-label="Bottom tabs">
                <NavbarContent>Bottom</NavbarContent>
              </Navbar>
              <NavbarInset>
                <main>Content</main>
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </NavbarProvider>
      </NavbarProvider>,
    )

    const layoutTag =
      /<div [^>]*data-slot="navbar-layout"[^>]*>/.exec(multiEdgeHtml)?.[0] ?? ""
    const insetTag =
      /<div [^>]*data-slot="navbar-inset"[^>]*>/.exec(multiEdgeHtml)?.[0] ?? ""
    expect(layoutTag).toContain("--navbar-offset-top:")
    expect(layoutTag).toContain("--navbar-offset-right:")
    expect(layoutTag).toContain("--navbar-offset-bottom:")
    expect(layoutTag).not.toContain("--navbar-offset-left:")
    expect(insetTag).toContain("--navbar-offset-top:")
    expect(insetTag).toContain("--navbar-offset-right:")
    expect(insetTag).toContain("--navbar-offset-bottom:")
    // NavbarInset reserves bottom clearance only (never top/left/right padding in overlay flow) while applying local scroll-padding-*
    expect(insetTag).toContain("pb-(--navbar-offset-bottom,0px)")
    expect(insetTag).toContain("scroll-pt-(--navbar-offset-top,0px)")
    expect(insetTag).toContain("scroll-pb-(--navbar-offset-bottom,0px)")
    expect(insetTag).not.toMatch(/(?:^|[\s"])pt-\(/)
    expect(insetTag).not.toMatch(/(?:^|[\s"])(?:pl|ps)-\(/)
    expect(insetTag).not.toMatch(/(?:^|[\s"])(?:pr|pe)-\(/)

    // 2. Stacked same-edge bars accumulate offsets additively and offset the inner bar by parentSameEdgeOffset (while static bars contribute 0px and do not shift)
    const stackedBottomHtml = renderToString(
      <NavbarProvider edge="bottom" chrome="full" safeArea={false}>
        <Navbar aria-label="Outer bottom">
          <NavbarContent>Outer</NavbarContent>
        </Navbar>
        <NavbarProvider
          edge="bottom"
          chrome="full"
          density="sm"
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar aria-label="Inner bottom">
              <NavbarContent>Inner</NavbarContent>
            </Navbar>
            <NavbarInset>
              <main>Stacked content</main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      </NavbarProvider>,
    )

    const navTags = stackedBottomHtml.match(
      /<nav [^>]*data-slot="navbar"[^>]*>/g,
    )
    expect(navTags).toHaveLength(2)
    // Inner bottom bar offsets its own `bottom` position by parent's 56px offset
    expect(navTags?.[1]).toContain(
      "--navbar-parent-offset:calc(var(--spacing, 0.25rem) * 14)",
    )
    expect(navTags?.[1]).toContain(";bottom:calc(var(--spacing, 0.25rem) * 14)")
    // Merged bottom offset accumulates both bars (14 + 12)
    const stackedInsetTag =
      /<div [^>]*data-slot="navbar-inset"[^>]*>/.exec(stackedBottomHtml)?.[0] ??
      ""
    expect(stackedInsetTag).toContain(
      "--navbar-offset-bottom:calc(calc(var(--spacing, 0.25rem) * 14) + calc(var(--spacing, 0.25rem) * 12))",
    )

    // 3. Static top bar contributes 0px and inner static top bar does NOT set relative `top:` offset
    const staticTopHtml = renderToString(
      <NavbarProvider edge="top" behavior="static">
        <Navbar aria-label="Banner">
          <NavbarContent>Banner</NavbarContent>
        </Navbar>
        <NavbarInset>
          <main>Static content</main>
        </NavbarInset>
      </NavbarProvider>,
    )
    const staticInsetTag =
      /<div [^>]*data-slot="navbar-inset"[^>]*>/.exec(staticTopHtml)?.[0] ?? ""
    expect(staticInsetTag).not.toContain("--navbar-offset-top:")
  })

  it("synchronizes per-edge scrollPadding with reference counting, additive same-edge stacking, and clean restoration, and accepts syncDocumentScrollPadding prop", () => {
    const mockDocEl: ScrollPaddingElementLike = {
      style: {
        scrollPaddingTop: "12px",
        scrollPaddingBottom: "",
        scrollPaddingLeft: "",
        scrollPaddingRight: "",
      },
    }

    // Zero offset is a safe no-op
    const releaseZero = syncElementScrollPadding(mockDocEl, "bottom", "0px")
    expect(mockDocEl.style.scrollPaddingBottom).toBe("")
    releaseZero()

    // Single bottom bar registers and restores empty string on release
    const releaseBottom1 = syncElementScrollPadding(mockDocEl, "bottom", "56px")
    expect(mockDocEl.style.scrollPaddingBottom).toBe("56px")

    // Second stacked bottom bar accumulates additively; releasing inner keeps outer 56px
    const releaseBottom2 = syncElementScrollPadding(mockDocEl, "bottom", "68px")
    expect(mockDocEl.style.scrollPaddingBottom).toBe("calc(56px + 68px)")

    // Sibling top bar preserves pre-existing "12px" baseline for final restoration
    const releaseTop = syncElementScrollPadding(mockDocEl, "top", "64px")
    expect(mockDocEl.style.scrollPaddingTop).toBe("64px")

    // Release inner bottom -> outer bottom still active ("56px")
    releaseBottom2()
    releaseBottom2() // idempotent
    expect(mockDocEl.style.scrollPaddingBottom).toBe("56px")

    // Release outer bottom -> restored to ""
    releaseBottom1()
    expect(mockDocEl.style.scrollPaddingBottom).toBe("")

    // Release top -> restored to pre-existing "12px"
    releaseTop()
    expect(mockDocEl.style.scrollPaddingTop).toBe("12px")

    // Navbar & NavbarProvider accept syncDocumentScrollPadding={false} cleanly
    const optOutHtml = renderToString(
      <Navbar
        edge="bottom"
        preset="floating-pill"
        syncDocumentScrollPadding={false}
        aria-label="Opt out"
      >
        <NavbarContent>Opt out</NavbarContent>
      </Navbar>,
    )
    expect(optOutHtml).toContain('data-edge="bottom"')
    expect(optOutHtml).not.toContain("syncDocumentScrollPadding")
  })

  it("does not double-apply safe-area-inset-* on stacked same-edge NavbarProviders when safeArea is omitted", () => {
    const stackedHtml = renderToString(
      <NavbarProvider edge="bottom" chrome="full">
        <Navbar data-testid="outer-bottom" aria-label="Outer bottom">
          <NavbarContent data-testid="outer-bottom-content">
            Outer
          </NavbarContent>
        </Navbar>
        <NavbarProvider edge="bottom" chrome="full">
          <NavbarLayout data-testid="inner-layout">
            <Navbar data-testid="inner-bottom" aria-label="Inner bottom">
              <NavbarContent data-testid="inner-bottom-content">
                Inner
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main>Stacked</main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      </NavbarProvider>,
    )

    const outerNavTag =
      /<nav [^>]*data-testid="outer-bottom"[^>]*>/.exec(stackedHtml)?.[0] ?? ""
    const innerNavTag =
      /<nav [^>]*data-testid="inner-bottom"[^>]*>/.exec(stackedHtml)?.[0] ?? ""
    const outerContentTag =
      /<div [^>]*data-testid="outer-bottom-content"[^>]*>/.exec(
        stackedHtml,
      )?.[0] ?? ""
    const innerContentTag =
      /<div [^>]*data-testid="inner-bottom-content"[^>]*>/.exec(
        stackedHtml,
      )?.[0] ?? ""
    const innerLayoutTag =
      /<div [^>]*data-testid="inner-layout"[^>]*>/.exec(stackedHtml)?.[0] ?? ""

    // Outer owns bottom safe-area inset; inner disables bottom safe-area by default
    expect(outerNavTag).toContain(
      "[--navbar-safe-area-bottom:env(safe-area-inset-bottom,0px)]",
    )
    expect(outerContentTag).toContain("pb-(--navbar-safe-area-bottom)")

    expect(innerNavTag).toContain("[--navbar-safe-area-bottom:0px]")
    expect(innerContentTag).not.toContain("pb-(--navbar-safe-area-bottom)")

    // Combined --navbar-offset-bottom includes env(safe-area-inset-bottom, 0px) exactly once
    const safeAreaMatches =
      innerLayoutTag.match(/env\(safe-area-inset-bottom,\s*0px\)/g) ?? []
    expect(safeAreaMatches).toHaveLength(1)
  })
})
