import { Profiler, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, server, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  createNavbarHandle,
  Navbar,
  NavbarAccessory,
  NavbarActions,
  NavbarBrand,
  NavbarClose,
  NavbarContent,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
  NavbarTrigger,
  type NavbarOpenChangeEventDetails,
} from "@/components/ui/navbar"
import {
  ResponsiveActionBar,
  ResponsiveActionBarClear,
  ResponsiveActionBarContent,
  ResponsiveActionBarSelection,
} from "@/components/ui/responsive-action-bar"
import { useBarRetractionLock } from "@/lib/bar-retraction-lock-context"
import { runAxe } from "../../../setup/axe"
import {
  dispatchTouchTap,
  dispatchTouchTapAt,
  emulateCoarseTouch,
  emulateFineDesktop,
  emulateReducedMotion,
  nextFrames,
  parsePx,
  resetEmulation,
  scrollWindowTo,
  supportsCdp,
} from "../../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  window.scrollTo({ top: 0, behavior: "instant" })
  await resetEmulation()
  await page.viewport(1280, 800)
  await nextFrames(2)
})

function LockHolder({ locked }: { readonly locked: boolean }) {
  useBarRetractionLock(locked)
  return <span data-testid="lock-holder" data-locked={String(locked)} />
}

describe("Navbar Toggleable & Handle Behaviors", () => {
  it("supports 4-edge toggleable lifecycle, cancelable onOpenChange before state mutation, onOpenChangeComplete, Safari 26 hiding, 0px closed offsets, and axe-core", async () => {
    await emulateFineDesktop(1280, 800)

    for (const edge of ["top", "bottom", "left", "right"] as const) {
      let vetoNext = false
      const events: Array<{
        readonly open: boolean
        readonly reason: NavbarOpenChangeEventDetails["reason"]
        readonly hadTrigger: boolean
      }> = []
      const completions: boolean[] = []

      const { unmount } = await render(
        <NavbarProvider
          edge={edge}
          preset={edge === "bottom" ? "floating-pill" : "glass"}
          behavior="toggleable"
          defaultOpen={false}
          onOpenChange={(next, details) => {
            events.push({
              open: next,
              reason: details.reason,
              hadTrigger: details.trigger instanceof HTMLElement,
            })
            if (vetoNext) {
              details.cancel()
            }
          }}
          onOpenChangeComplete={(settledOpen) => {
            completions.push(settledOpen)
          }}
        >
          <NavbarLayout data-testid="layout">
            <Navbar data-testid="navbar" aria-label={`${edge} toggleable`}>
              <NavbarContent data-testid="content">
                <NavbarBrand>Acme</NavbarBrand>
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#home" active>
                        <NavbarLabel>Home</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
                <NavbarActions>
                  <NavbarClose data-testid="close-btn">Close</NavbarClose>
                </NavbarActions>
              </NavbarContent>
              <NavbarAccessory placement="trailing" data-testid="accessory">
                <Button size="sm" variant="outline">
                  Quick
                </Button>
              </NavbarAccessory>
            </Navbar>
            <NavbarInset data-testid="inset">
              <main style={{ minHeight: 600 }}>
                <h1>Toggleable {edge}</h1>
                <NavbarTrigger data-testid="trigger">
                  Toggle {edge}
                </NavbarTrigger>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      )

      await nextFrames(2)

      const navEl = page.getByTestId("navbar").element() as HTMLElement
      const contentEl = page.getByTestId("content").element() as HTMLElement
      const accessoryEl = page.getByTestId("accessory").element() as HTMLElement
      const insetEl = page.getByTestId("inset").element() as HTMLElement
      const triggerEl = page.getByTestId("trigger").element() as HTMLElement

      // Initial closed mount: inert on Navbar + accessory, hidden on content + accessory, 0px offset
      expect(navEl.getAttribute("data-flow")).toBe("overlay")
      expect(navEl.hasAttribute("inert")).toBe(true)
      expect(navEl.hasAttribute("hidden")).toBe(false)
      expect(contentEl.hasAttribute("hidden")).toBe(true)
      expect(getComputedStyle(contentEl).display).toBe("none")
      expect(accessoryEl.hasAttribute("inert")).toBe(true)
      expect(accessoryEl.hasAttribute("hidden")).toBe(true)
      expect(insetEl.style.getPropertyValue(`--navbar-offset-${edge}`)).toBe("")
      expect(triggerEl.getAttribute("aria-expanded")).toBe("false")
      expect(triggerEl.getAttribute("aria-controls")).toBe(navEl.id)

      if (edge === "bottom") {
        expect(getComputedStyle(insetEl).paddingBottom).toBe("0px")
        await runAxe(document.body)
      }

      // Cancelable veto aborts uncontrolled state mutation completely
      vetoNext = true
      await userEvent.click(page.getByTestId("trigger"))
      await nextFrames(2)
      expect(events).toEqual([
        { open: true, reason: "trigger-press", hadTrigger: true },
      ])
      expect(navEl.hasAttribute("inert")).toBe(true)
      expect(contentEl.hasAttribute("hidden")).toBe(true)
      expect(triggerEl.getAttribute("aria-expanded")).toBe("false")
      expect(completions).toEqual([])

      // Unvetoed open removes inert & hidden immediately, emits offset token, and fires onOpenChangeComplete(true)
      vetoNext = false
      await userEvent.click(page.getByTestId("trigger"))
      await expect
        .element(page.getByTestId("trigger"))
        .toHaveAttribute("aria-expanded", "true")
      expect(navEl.hasAttribute("inert")).toBe(false)
      expect(contentEl.hasAttribute("hidden")).toBe(false)
      expect(accessoryEl.hasAttribute("inert")).toBe(false)
      expect(accessoryEl.hasAttribute("hidden")).toBe(false)
      expect(
        insetEl.style.getPropertyValue(`--navbar-offset-${edge}`),
      ).not.toBe("")

      await expect.poll(() => completions).toEqual([true])

      if (edge === "bottom") {
        await runAxe(document.body)
      }

      // Mid-flight reopen cancellation on bottom edge: close then immediately reopen before transitionend
      if (edge === "bottom") {
        completions.length = 0
        await userEvent.click(page.getByTestId("close-btn"))
        expect(navEl.hasAttribute("inert")).toBe(true)
        await userEvent.click(page.getByTestId("trigger"))
        await nextFrames(2)
        expect(navEl.hasAttribute("inert")).toBe(false)
        expect(contentEl.hasAttribute("hidden")).toBe(false)
        await expect.poll(() => completions).toEqual([true])
      }

      // Voluntary close via NavbarClose commits post-transition hidden on content + accessory (never outer track)
      completions.length = 0
      await userEvent.click(page.getByTestId("close-btn"))
      expect(events.at(-1)?.reason).toBe("close-press")
      expect(navEl.hasAttribute("inert")).toBe(true)
      expect(navEl.hasAttribute("hidden")).toBe(false)
      expect(insetEl.style.getPropertyValue(`--navbar-offset-${edge}`)).toBe("")

      await expect.poll(() => contentEl.hasAttribute("hidden")).toBe(true)
      await expect.poll(() => accessoryEl.hasAttribute("hidden")).toBe(true)
      await expect.poll(() => completions).toEqual([false])

      await unmount()
    }

    // Immediate completion under prefers-reduced-motion: reduce (Chromium CDP)
    if (await emulateReducedMotion("reduce")) {
      const reducedCompletions: boolean[] = []
      function ControlledReducedHarness() {
        const [open, setOpen] = useState(false)
        return (
          <NavbarProvider
            edge="bottom"
            behavior="toggleable"
            open={open}
            onOpenChange={(next) => setOpen(next)}
            onOpenChangeComplete={(settled) => reducedCompletions.push(settled)}
          >
            <Navbar aria-label="Reduced motion bar">
              <NavbarContent data-testid="rm-content">
                <NavbarClose data-testid="rm-close">Close</NavbarClose>
              </NavbarContent>
            </Navbar>
            <NavbarTrigger data-testid="rm-trigger">Open</NavbarTrigger>
          </NavbarProvider>
        )
      }

      const { unmount } = await render(<ControlledReducedHarness />)
      const rmContent = page.getByTestId("rm-content").element() as HTMLElement

      await userEvent.click(page.getByTestId("rm-trigger"))
      await nextFrames(1)
      expect(rmContent.hasAttribute("hidden")).toBe(false)
      expect(reducedCompletions).toEqual([true])

      await userEvent.click(page.getByTestId("rm-close"))
      await nextFrames(1)
      expect(rmContent.hasAttribute("hidden")).toBe(true)
      expect(reducedCompletions).toEqual([true, false])
      await unmount()
    }
  })

  it("preserves rawOpen across responsive Breakpoint maps and calls reveal() on every open transition for scrollBehavior ('retractable' & 'minimizable')", async () => {
    // 1. Responsive Breakpoint map preserves rawOpen while ambient trigger/close return null off toggleable tiers
    await page.viewport(390, 844)
    await nextFrames(2)

    const { unmount: unmountResponsive } = await render(
      <NavbarProvider
        edge="top"
        behavior={{ base: "toggleable", md: "pinned" }}
        defaultOpen={false}
      >
        <NavbarLayout>
          <Navbar data-testid="resp-navbar" aria-label="Adaptive bar">
            <NavbarContent data-testid="resp-content">
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#docs" active>
                      <NavbarLabel>Docs</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
              <NavbarActions>
                <NavbarClose data-testid="resp-close">Close</NavbarClose>
              </NavbarActions>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main>
              <NavbarTrigger data-testid="resp-trigger">Menu</NavbarTrigger>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(2)
    const respNav = page.getByTestId("resp-navbar").element() as HTMLElement
    expect(respNav.hasAttribute("inert")).toBe(true)
    expect(
      document.querySelector('[data-testid="resp-trigger"]'),
    ).not.toBeNull()

    // Resize to desktop (md: pinned) -> bar is open/visible, ambient trigger & close return null
    await page.viewport(1024, 768)
    await nextFrames(3)
    expect(respNav.getAttribute("data-behavior")).toBe("pinned")
    expect(respNav.hasAttribute("inert")).toBe(false)
    expect(document.querySelector('[data-testid="resp-trigger"]')).toBeNull()
    expect(document.querySelector('[data-testid="resp-close"]')).toBeNull()

    // Resize back to mobile (base: toggleable) -> rawOpen=false preserved!
    await page.viewport(390, 844)
    await nextFrames(3)
    expect(respNav.getAttribute("data-behavior")).toBe("toggleable")
    expect(respNav.hasAttribute("inert")).toBe(true)

    // Open on mobile (rawOpen=true), resize to desktop and back -> rawOpen=true preserved!
    await userEvent.click(page.getByTestId("resp-trigger"))
    await nextFrames(2)
    expect(respNav.hasAttribute("inert")).toBe(false)

    await page.viewport(1024, 768)
    await nextFrames(3)
    await page.viewport(390, 844)
    await nextFrames(3)
    expect(respNav.hasAttribute("inert")).toBe(false)
    await unmountResponsive()

    // 2. scrollBehavior="minimizable" on bottom toggleable bar calls reveal() on every false -> true open
    await page.viewport(390, 844)
    await scrollWindowTo(0)

    const { unmount: unmountScroll } = await render(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        behavior="toggleable"
        scrollBehavior="minimizable"
        minimize={{
          threshold: 40,
          revealAtTop: 16,
          hideDelta: 12,
          showDelta: 10,
          minVelocity: 0,
        }}
        defaultOpen
      >
        <NavbarLayout>
          <Navbar data-testid="min-toggle-nav" aria-label="Bottom toggleable">
            <NavbarContent>
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#feed" active>
                      <NavbarLabel>Feed</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                  <NavbarItem>
                    <NavbarLink href="#explore">
                      <NavbarLabel>Explore</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 2400 }}>
              <NavbarTrigger
                data-testid="min-toggle-trigger"
                style={{ position: "fixed", top: 12, right: 12, zIndex: 50 }}
              >
                Toggle bottom
              </NavbarTrigger>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(2)
    const minNav = page.getByTestId("min-toggle-nav").element() as HTMLElement

    await scrollWindowTo(120)
    await scrollWindowTo(280)
    await expect
      .element(page.getByTestId("min-toggle-nav"))
      .toHaveAttribute("data-minimized", "")

    // Close then reopen while still scrolled at y=280: reopened bar must start expanded (not minimized!)
    await userEvent.click(page.getByTestId("min-toggle-trigger"))
    await nextFrames(2)
    expect(minNav.hasAttribute("inert")).toBe(true)

    await userEvent.click(page.getByTestId("min-toggle-trigger"))
    await nextFrames(2)
    expect(minNav.hasAttribute("inert")).toBe(false)
    expect(minNav.hasAttribute("data-minimized")).toBe(false)

    await unmountScroll()
  })

  it("wires cross-bar createNavbarHandle() triggers with zero scroll re-renders, data-toggleable SSR/resize stability, and safe no-op clicks when non-toggleable", async () => {
    await page.viewport(390, 844)
    await scrollWindowTo(0)
    await nextFrames(2)

    const bottomHandle = createNavbarHandle()
    let crossBarTriggerRenders = 0
    const openChanges: boolean[] = []

    const { unmount } = await render(
      <NavbarProvider edge="top" preset="solid" behavior="pinned">
        <Navbar aria-label="Top masthead">
          <NavbarContent>
            <NavbarBrand>Suite</NavbarBrand>
            <NavbarActions>
              <Profiler
                id="cross-bar-trigger"
                onRender={() => {
                  crossBarTriggerRenders += 1
                }}
              >
                <NavbarTrigger
                  handle={bottomHandle}
                  className="md:hidden"
                  render={<Button variant="outline" size="sm" />}
                  data-testid="cross-trigger"
                >
                  Open dock
                </NavbarTrigger>
              </Profiler>
            </NavbarActions>
          </NavbarContent>
        </Navbar>
        <NavbarProvider
          edge={{ base: "bottom", md: "left" }}
          preset={{ base: "floating-pill", md: "rail" }}
          behavior={{ base: "toggleable", md: "pinned" }}
          scrollBehavior="retractable"
          retract={{
            threshold: 40,
            revealAtTop: 16,
            hideDelta: 12,
            showDelta: 10,
            minVelocity: 0,
          }}
          handle={bottomHandle}
          defaultOpen={false}
          onOpenChange={(next) => {
            openChanges.push(next)
          }}
        >
          <NavbarLayout>
            <Navbar data-testid="bottom-bar" aria-label="Secondary">
              <NavbarContent>
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#inbox" active>
                        <NavbarLabel>Inbox</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <NavbarInset data-testid="dual-inset">
              <main style={{ height: 2400 }}>
                <h1>Dual bar page</h1>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      </NavbarProvider>,
    )

    await nextFrames(3)

    const crossTriggerEl = page
      .getByTestId("cross-trigger")
      .element() as HTMLElement
    const bottomBarEl = page.getByTestId("bottom-bar").element() as HTMLElement
    const dualInsetEl = page.getByTestId("dual-inset").element() as HTMLElement

    // Cross-bar trigger inside top Navbar controls bottom toggleable Navbar (not top Navbar!)
    expect(crossTriggerEl.hasAttribute("data-toggleable")).toBe(true)
    expect(crossTriggerEl.getAttribute("aria-controls")).toBe(bottomBarEl.id)
    expect(crossTriggerEl.getAttribute("aria-expanded")).toBe("false")
    expect(dualInsetEl.style.getPropertyValue("--navbar-offset-top")).not.toBe(
      "",
    )
    expect(dualInsetEl.style.getPropertyValue("--navbar-offset-bottom")).toBe(
      "",
    )

    // Click cross-bar trigger -> opens bottom bar and merges BOTH top and bottom offsets
    await userEvent.click(page.getByTestId("cross-trigger"))
    await nextFrames(2)
    expect(bottomHandle.isOpen).toBe(true)
    expect(crossTriggerEl.getAttribute("aria-expanded")).toBe("true")
    expect(
      dualInsetEl.style.getPropertyValue("--navbar-offset-bottom"),
    ).not.toBe("")

    const baselineRenders = crossBarTriggerRenders

    // Scroll extensively: cross-bar trigger must incur ZERO scroll re-renders!
    await scrollWindowTo(120)
    await scrollWindowTo(320)
    await scrollWindowTo(80)
    await scrollWindowTo(0)
    await nextFrames(2)
    expect(crossBarTriggerRenders).toBe(baselineRenders)

    // Imperative handle methods (minimize / reveal / close / open)
    await scrollWindowTo(120)
    bottomHandle.minimize()
    await nextFrames(2)
    expect(bottomBarEl.hasAttribute("data-retracted")).toBe(true)

    bottomHandle.reveal()
    await nextFrames(2)
    expect(bottomBarEl.hasAttribute("data-retracted")).toBe(false)

    // Resize to desktop (md: left rail, pinned -> non-toggleable):
    // Handle-wired trigger stays mounted in DOM (zero unmount), drops data-toggleable, and acts as safe no-op on click
    const openChangesBeforeDesktop = openChanges.length
    await page.viewport(1024, 768)
    await nextFrames(3)

    expect(crossTriggerEl.isConnected).toBe(true)
    expect(crossTriggerEl.hasAttribute("data-toggleable")).toBe(false)
    expect(getComputedStyle(crossTriggerEl).display).toBe("none")

    // Programmatic click while non-toggleable is a safe no-op
    crossTriggerEl.click()
    await nextFrames(1)
    expect(openChanges.length).toBe(openChangesBeforeDesktop)

    await unmount()
  })

  it("handles opt-in shortcut and global LIFO closeOnEscape isolated from editable targets, defaultPrevented, and Retraction Lock across Navbar and ResponsiveActionBar", async () => {
    await emulateFineDesktop(1280, 800)

    const navOneHandle = createNavbarHandle()
    const navTwoHandle = createNavbarHandle()

    function StackedEscapeHarness() {
      const [childLocked, setChildLocked] = useState(false)
      const [actionBarOpen, setActionBarOpen] = useState(false)

      return (
        <div>
          <NavbarProvider
            edge="top"
            behavior="toggleable"
            handle={navOneHandle}
            defaultOpen={false}
            shortcut="alt+shift+n"
          >
            <Navbar data-testid="nav-one" aria-label="First toggleable">
              <NavbarContent>
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#one" data-testid="nav-one-link">
                        <NavbarLabel>One</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
          </NavbarProvider>

          <ResponsiveActionBar
            open={actionBarOpen}
            onOpenChange={(next) => setActionBarOpen(next)}
          >
            <ResponsiveActionBarContent aria-label="Bulk selection actions">
              <ResponsiveActionBarSelection>
                2 selected
              </ResponsiveActionBarSelection>
              <ResponsiveActionBarClear>Clear</ResponsiveActionBarClear>
            </ResponsiveActionBarContent>
          </ResponsiveActionBar>

          <NavbarProvider
            edge="bottom"
            preset="floating-pill"
            behavior="toggleable"
            handle={navTwoHandle}
            defaultOpen={false}
          >
            <Navbar data-testid="nav-two" aria-label="Second toggleable">
              <NavbarContent>
                <LockHolder locked={childLocked} />
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#two">
                        <NavbarLabel>Two</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
          </NavbarProvider>

          <main
            style={{
              paddingTop: 96,
              paddingBottom: 120,
              display: "flex",
              gap: 8,
            }}
          >
            <NavbarTrigger handle={navOneHandle} data-testid="trigger-one">
              Open 1
            </NavbarTrigger>
            <NavbarTrigger handle={navTwoHandle} data-testid="trigger-two">
              Open 2
            </NavbarTrigger>
            <button type="button" data-testid="outside-btn">
              Outside button
            </button>
            <input
              type="text"
              aria-label="External search"
              data-testid="outside-input"
            />
            <button
              type="button"
              data-testid="toggle-lock"
              onClick={() => setChildLocked((v) => !v)}
            >
              Toggle lock
            </button>
            <button
              type="button"
              data-testid="open-action-bar"
              onClick={() => setActionBarOpen(true)}
            >
              Open action bar
            </button>
          </main>
        </div>
      )
    }

    const { unmount } = await render(<StackedEscapeHarness />)
    await nextFrames(2)

    const navOne = page.getByTestId("nav-one").element() as HTMLElement
    const navTwo = page.getByTestId("nav-two").element() as HTMLElement
    const outsideBtn = page.getByTestId("outside-btn").element() as HTMLElement
    const outsideInput = page
      .getByTestId("outside-input")
      .element() as HTMLInputElement

    // 1. Opt-in shortcut ("alt+shift+n") opens nav-one and moves focus to first tabbable link
    await userEvent.keyboard("{Alt>}{Shift>}n{/Shift}{/Alt}")
    await nextFrames(2)
    expect(navOne.hasAttribute("inert")).toBe(false)
    expect(document.activeElement).toBe(
      page.getByTestId("nav-one-link").element(),
    )

    // 2. Open ResponsiveActionBar second, then nav-two third
    await userEvent.click(page.getByTestId("open-action-bar"))
    await nextFrames(2)
    await userEvent.click(page.getByTestId("trigger-two"))
    await nextFrames(2)
    expect(navTwo.hasAttribute("inert")).toBe(false)

    // 3. Focused editable input suppresses Escape dismissal completely
    outsideInput.focus()
    const escInInput = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    })
    outsideInput.dispatchEvent(escInInput)
    await nextFrames(1)
    expect(escInInput.defaultPrevented).toBe(false)
    expect(navTwo.hasAttribute("inert")).toBe(false)

    // 4. Child Retraction Lock on nav-two causes nav-two to yield on Escape without closing!
    await userEvent.click(page.getByTestId("toggle-lock"))
    await nextFrames(1)
    outsideBtn.focus()

    // Also verify pre-prevented Escape event is ignored by all subscribers
    const prePrevented = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    })
    prePrevented.preventDefault()
    window.dispatchEvent(prePrevented)
    await nextFrames(1)
    expect(navTwo.hasAttribute("inert")).toBe(false)

    // Real Escape while nav-two holds Retraction Lock: nav-two yields (stays open!) and falls through to ResponsiveActionBar!
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(navTwo.hasAttribute("inert")).toBe(false)
    expect(navOne.hasAttribute("inert")).toBe(false)

    // Re-open ResponsiveActionBar and release child lock on nav-two to verify full 3-layer LIFO unwinding: nav-two -> ResponsiveActionBar -> nav-one
    await userEvent.click(page.getByTestId("open-action-bar"))
    await nextFrames(2)
    // Close and re-open nav-two so nav-two is again the most recent LIFO subscriber above ResponsiveActionBar
    navTwoHandle.close()
    await nextFrames(2)
    await userEvent.click(page.getByTestId("toggle-lock"))
    await nextFrames(1)
    await userEvent.click(page.getByTestId("trigger-two"))
    await nextFrames(2)
    outsideBtn.focus()
    expect(document.activeElement).toBe(outsideBtn)

    // Escape #1: closes nav-two (most recently opened), keeps focus on outsideBtn!
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(navTwo.hasAttribute("inert")).toBe(true)
    expect(navOne.hasAttribute("inert")).toBe(false)
    expect(document.activeElement).toBe(outsideBtn)

    // Escape #2: dismisses ResponsiveActionBar (second opened), nav-one STILL stays open!
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(navOne.hasAttribute("inert")).toBe(false)

    // Escape #3: closes nav-one (first opened), still keeping focus on outsideBtn!
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(navOne.hasAttribute("inert")).toBe(true)
    expect(document.activeElement).toBe(outsideBtn)

    await unmount()
  })

  it("manages focusOnOpen without scroll jumps or touch steals and restores triggerRef focus on voluntary inside-bar dismissal", async () => {
    await emulateFineDesktop(1280, 800)

    const detachedHandle = createNavbarHandle()

    function FocusHarness({
      focusOnOpen = "auto",
      controlledOpen,
    }: {
      readonly focusOnOpen?: "auto" | "first" | "container" | "none"
      readonly controlledOpen?: boolean
    }) {
      return (
        <div>
          <main style={{ height: 2200, paddingTop: 20 }}>
            <NavbarTrigger
              handle={detachedHandle}
              data-testid="focus-trigger"
              style={{ position: "fixed", top: 16, left: 16, zIndex: 50 }}
            >
              Toggle bar
            </NavbarTrigger>
            <button
              type="button"
              data-testid="page-btn"
              style={{ position: "fixed", top: 16, left: 160, zIndex: 50 }}
            >
              Page action
            </button>
          </main>

          <NavbarProvider
            edge="bottom"
            preset="floating-pill"
            behavior="toggleable"
            handle={detachedHandle}
            focusOnOpen={focusOnOpen}
            open={controlledOpen}
            defaultOpen={controlledOpen === undefined ? false : undefined}
          >
            <Navbar data-testid="focus-navbar" aria-label="Focus test bar">
              <NavbarContent>
                <input
                  type="search"
                  aria-label="Filter items"
                  data-testid="bar-search-input"
                />
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#first" data-testid="first-link">
                        <NavbarLabel>First</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
                <NavbarActions>
                  <NavbarClose data-testid="focus-close">Close</NavbarClose>
                </NavbarActions>
              </NavbarContent>
            </Navbar>
          </NavbarProvider>
        </div>
      )
    }

    const { rerender, unmount } = await render(
      <FocusHarness focusOnOpen="auto" />,
    )
    await nextFrames(2)

    const triggerEl = page
      .getByTestId("focus-trigger")
      .element() as HTMLButtonElement
    const searchInputEl = page
      .getByTestId("bar-search-input")
      .element() as HTMLInputElement
    const firstLinkEl = page
      .getByTestId("first-link")
      .element() as HTMLAnchorElement
    const navbarEl = page.getByTestId("focus-navbar").element() as HTMLElement
    const pageBtnEl = page
      .getByTestId("page-btn")
      .element() as HTMLButtonElement

    // 1. Mouse click with focusOnOpen="auto": zero focus steal into bar
    await userEvent.click(page.getByTestId("focus-trigger"))
    await nextFrames(2)
    expect(navbarEl.contains(document.activeElement)).toBe(false)

    // Move focus inside bar (to Close button), then click Close -> voluntary dismissal restores focus to detached triggerRef!
    const closeBtnEl = page
      .getByTestId("focus-close")
      .element() as HTMLButtonElement
    closeBtnEl.focus()
    expect(navbarEl.contains(document.activeElement)).toBe(true)

    await userEvent.click(page.getByTestId("focus-close"))
    await nextFrames(2)
    expect(document.activeElement).toBe(triggerEl)

    // 2. Keyboard Enter on trigger with focusOnOpen="auto": focuses first tabbable inside bar with preventScroll: true
    await scrollWindowTo(400)
    triggerEl.focus()
    await userEvent.keyboard("{Enter}")
    await nextFrames(2)
    expect(document.activeElement).toBe(searchInputEl)
    expect(Math.round(window.scrollY)).toBe(400)

    // Move focus to non-editable link inside bar and press Escape -> restores focus to triggerEl without scrolling!
    firstLinkEl.focus()
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(document.activeElement).toBe(triggerEl)
    expect(Math.round(window.scrollY)).toBe(400)

    // 3. Imperative close() suppresses restoration by default; close({ restoreFocus: true }) opts in when focus was inside bar
    await userEvent.keyboard("{Enter}")
    await nextFrames(2)
    firstLinkEl.focus()
    detachedHandle.close()
    await nextFrames(2)
    expect(document.activeElement).not.toBe(triggerEl)

    triggerEl.focus()
    await userEvent.keyboard("{Enter}")
    await nextFrames(2)
    firstLinkEl.focus()
    detachedHandle.close({ restoreFocus: true })
    await nextFrames(2)
    expect(document.activeElement).toBe(triggerEl)

    // When focus is outside on pageBtnEl, even close({ restoreFocus: true }) NEVER steals focus!
    await userEvent.click(page.getByTestId("focus-trigger"))
    await nextFrames(2)
    pageBtnEl.focus()
    detachedHandle.close({ restoreFocus: true })
    await nextFrames(2)
    expect(document.activeElement).toBe(pageBtnEl)

    // 4. focusOnOpen="container" focuses Navbar container; focusOnOpen="none" leaves focus on trigger
    await rerender(<FocusHarness focusOnOpen="container" />)
    await nextFrames(1)
    await userEvent.click(page.getByTestId("focus-trigger"))
    await nextFrames(2)
    expect(document.activeElement).toBe(navbarEl)
    detachedHandle.close()
    await nextFrames(2)

    await rerender(<FocusHarness focusOnOpen="none" />)
    await nextFrames(1)
    triggerEl.focus()
    await userEvent.keyboard("{Enter}")
    await nextFrames(2)
    expect(document.activeElement).toBe(triggerEl)
    detachedHandle.close()
    await nextFrames(2)

    // 5. Touch tap (Chromium CDP): focusOnOpen="auto" steals zero focus; focusOnOpen="first" skips editable input and focuses firstLinkEl!
    if (supportsCdp()) {
      await emulateCoarseTouch(390, 844)
      await rerender(<FocusHarness focusOnOpen="auto" />)
      await nextFrames(2)

      await dispatchTouchTap(triggerEl)
      await nextFrames(2)
      expect(detachedHandle.isOpen).toBe(true)
      expect(navbarEl.contains(document.activeElement)).toBe(false)
      detachedHandle.close()
      await nextFrames(2)

      await rerender(<FocusHarness focusOnOpen="first" />)
      await nextFrames(2)
      await dispatchTouchTap(triggerEl)
      await nextFrames(2)
      expect(document.activeElement).toBe(firstLinkEl)
      detachedHandle.close()
      await nextFrames(2)
    }

    // 6. Controlled open: true -> false (route change) does NOT restore focus to trigger
    await resetEmulation()
    await emulateFineDesktop(1280, 800)
    await rerender(<FocusHarness focusOnOpen="first" controlledOpen />)
    await nextFrames(2)
    firstLinkEl.focus()
    expect(document.activeElement).toBe(firstLinkEl)

    await rerender(<FocusHarness focusOnOpen="first" controlledOpen={false} />)
    await nextFrames(2)
    expect(document.activeElement).not.toBe(triggerEl)

    await unmount()
  })

  it("fires onOpenChangeComplete on both mid-exit reopen (true -> false -> true) and symmetric mid-enter close (false -> true -> false) before transitionend", async () => {
    await emulateFineDesktop(1280, 800)

    const completions: boolean[] = []
    const handle = createNavbarHandle()

    const { unmount } = await render(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        behavior="toggleable"
        defaultOpen
        handle={handle}
        onOpenChangeComplete={(settledOpen) => {
          completions.push(settledOpen)
        }}
      >
        <NavbarLayout>
          <Navbar data-testid="rev-navbar" aria-label="Reversal nav">
            <NavbarContent data-testid="rev-content">
              <NavbarActions>
                <NavbarClose data-testid="rev-close">Close</NavbarClose>
              </NavbarActions>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main>
              <NavbarTrigger data-testid="rev-trigger">Toggle</NavbarTrigger>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(2)
    const contentEl = page.getByTestId("rev-content").element() as HTMLElement
    expect(contentEl.hasAttribute("hidden")).toBe(false)
    expect(completions).toEqual([])

    // 1. Mid-exit reopen: open true -> false -> true before transitionend
    handle.close()
    await nextFrames(1)
    expect(contentEl.hasAttribute("data-ending-style")).toBe(true)
    expect(contentEl.hasAttribute("hidden")).toBe(false)

    handle.open()
    await expect.poll(() => completions).toEqual([true])
    expect(contentEl.hasAttribute("hidden")).toBe(false)

    // Settle fully closed before testing symmetric mid-enter close
    completions.length = 0
    handle.close()
    await expect.poll(() => contentEl.hasAttribute("hidden")).toBe(true)
    await expect.poll(() => completions).toEqual([false])

    // 2. Symmetric mid-enter close: open false -> true -> false before transitionend
    completions.length = 0
    await userEvent.click(page.getByTestId("rev-trigger"))
    await nextFrames(2)
    expect(contentEl.hasAttribute("hidden")).toBe(false)
    expect(completions).toEqual([])

    handle.close()
    await expect.poll(() => contentEl.hasAttribute("hidden")).toBe(true)
    await expect.poll(() => completions).toEqual([false])

    await unmount()
  })

  it("clears unconsumed controlled pending focus/restore intent when onOpenChange is ignored without details.cancel()", async () => {
    await emulateFineDesktop(1280, 800)

    const control = { ignoreChanges: true }

    function ControlledIgnoredHarness() {
      const [open, setOpen] = useState(false)
      return (
        <NavbarProvider
          edge="top"
          behavior="toggleable"
          open={open}
          focusOnOpen="auto"
          onOpenChange={(next) => {
            if (!control.ignoreChanges) {
              setOpen(next)
            }
          }}
        >
          <NavbarLayout>
            <Navbar data-testid="ctrl-navbar" aria-label="Controlled nav">
              <NavbarContent>
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink
                        href="#item"
                        active
                        data-testid="ctrl-first-link"
                      >
                        <NavbarLabel>Item</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
                <NavbarActions>
                  <NavbarClose data-testid="ctrl-close">Close</NavbarClose>
                </NavbarActions>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main>
                <NavbarTrigger data-testid="ctrl-trigger">
                  Open menu
                </NavbarTrigger>
                <button type="button" data-testid="ctrl-page-btn">
                  Outside action
                </button>
                <button
                  type="button"
                  data-testid="ctrl-programmatic-open"
                  onClick={() => setOpen(true)}
                >
                  Programmatic open
                </button>
                <button
                  type="button"
                  data-testid="ctrl-programmatic-close"
                  onClick={() => setOpen(false)}
                >
                  Programmatic close
                </button>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      )
    }

    const { unmount } = await render(<ControlledIgnoredHarness />)
    await nextFrames(2)

    const triggerEl = page.getByTestId("ctrl-trigger").element() as HTMLElement
    const firstLinkEl = page
      .getByTestId("ctrl-first-link")
      .element() as HTMLElement
    const pageBtnEl = page.getByTestId("ctrl-page-btn").element() as HTMLElement
    const programmaticOpenBtn = page
      .getByTestId("ctrl-programmatic-open")
      .element() as HTMLButtonElement
    const programmaticCloseBtn = page
      .getByTestId("ctrl-programmatic-close")
      .element() as HTMLButtonElement

    // 1. Ignored keyboard open must NOT leave stale keyboard open-focus intent
    control.ignoreChanges = true
    triggerEl.focus()
    await userEvent.keyboard("{Enter}")
    await nextFrames(2)
    expect(triggerEl.getAttribute("aria-expanded")).toBe("false")

    pageBtnEl.focus()
    expect(document.activeElement).toBe(pageBtnEl)

    // Later unrelated programmatic open (without moving focus) must NOT steal focus into the navbar
    programmaticOpenBtn.dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    )
    await expect
      .element(page.getByTestId("ctrl-trigger"))
      .toHaveAttribute("aria-expanded", "true")
    await nextFrames(2)
    expect(document.activeElement).toBe(pageBtnEl)

    // 2. Ignored voluntary close must NOT leave stale close-restore intent
    control.ignoreChanges = false
    programmaticCloseBtn.dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    )
    await expect
      .element(page.getByTestId("ctrl-trigger"))
      .toHaveAttribute("aria-expanded", "false")
    await nextFrames(2)

    // Open via trigger so lastTriggerRef records triggerEl
    await userEvent.click(page.getByTestId("ctrl-trigger"))
    await expect
      .element(page.getByTestId("ctrl-trigger"))
      .toHaveAttribute("aria-expanded", "true")
    await nextFrames(2)

    // Focus inside navbar and press Close while parent ignores onOpenChange
    firstLinkEl.focus()
    expect(document.activeElement).toBe(firstLinkEl)
    control.ignoreChanges = true
    await userEvent.click(page.getByTestId("ctrl-close"))
    await nextFrames(2)
    expect(triggerEl.getAttribute("aria-expanded")).toBe("true")

    // User moves focus outside; later programmatic close must NOT rip focus to triggerEl
    pageBtnEl.focus()
    expect(document.activeElement).toBe(pageBtnEl)
    programmaticCloseBtn.dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    )
    await expect
      .element(page.getByTestId("ctrl-trigger"))
      .toHaveAttribute("aria-expanded", "false")
    await nextFrames(2)
    expect(document.activeElement).toBe(pageBtnEl)

    await unmount()
  })

  it("synchronizes explicit <Navbar id='main-nav'> into ambient and handle-wired NavbarTrigger/NavbarClose aria-controls", async () => {
    await emulateFineDesktop(1280, 800)
    const handle = createNavbarHandle()

    const { unmount } = await render(
      <>
        <NavbarProvider
          edge="top"
          behavior="toggleable"
          defaultOpen
          handle={handle}
        >
          <NavbarLayout>
            <Navbar id="main-nav" data-testid="id-nav" aria-label="Main nav">
              <NavbarContent>
                <NavbarActions>
                  <NavbarClose data-testid="id-ambient-close">
                    Close
                  </NavbarClose>
                </NavbarActions>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main>
                <NavbarTrigger data-testid="id-ambient-trigger">
                  Ambient toggle
                </NavbarTrigger>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
        <NavbarTrigger handle={handle} data-testid="id-handle-trigger">
          Handle toggle
        </NavbarTrigger>
        <NavbarClose handle={handle} data-testid="id-handle-close">
          Handle close
        </NavbarClose>
      </>,
    )

    await nextFrames(2)
    expect(page.getByTestId("id-nav").element().id).toBe("main-nav")
    await expect
      .element(page.getByTestId("id-ambient-trigger"))
      .toHaveAttribute("aria-controls", "main-nav")
    await expect
      .element(page.getByTestId("id-ambient-close"))
      .toHaveAttribute("aria-controls", "main-nav")
    await expect
      .element(page.getByTestId("id-handle-trigger"))
      .toHaveAttribute("aria-controls", "main-nav")
    await expect
      .element(page.getByTestId("id-handle-close"))
      .toHaveAttribute("aria-controls", "main-nav")

    await unmount()
  })

  it("supports Enter/Space keyboard activation on non-button render props and avoids focus-driven re-renders on ambient NavbarTrigger/NavbarClose", async () => {
    await emulateFineDesktop(1280, 800)

    let triggerRenders = 0
    let closeRenders = 0

    const { unmount } = await render(
      <NavbarProvider edge="top" behavior="toggleable" defaultOpen={false}>
        <NavbarLayout>
          <Navbar data-testid="parity-nav" aria-label="Parity nav">
            <NavbarContent>
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#one" data-testid="parity-link">
                      <NavbarLabel>One</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
              <NavbarActions>
                <Profiler
                  id="ambient-close"
                  onRender={() => {
                    closeRenders += 1
                  }}
                >
                  <NavbarClose
                    data-testid="fn-div-close"
                    nativeButton={false}
                    render={(props) => <div {...props} />}
                  >
                    Close
                  </NavbarClose>
                </Profiler>
              </NavbarActions>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main>
              <Profiler
                id="ambient-trigger"
                onRender={() => {
                  triggerRenders += 1
                }}
              >
                <NavbarTrigger
                  data-testid="intrinsic-div-trigger"
                  render={<div />}
                >
                  Open menu
                </NavbarTrigger>
              </Profiler>
              <button type="button" data-testid="outside-btn">
                Outside
              </button>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(2)
    const divTrigger = page
      .getByTestId("intrinsic-div-trigger")
      .element() as HTMLElement
    const divClose = page.getByTestId("fn-div-close").element() as HTMLElement

    expect(divTrigger.getAttribute("role")).toBe("button")
    expect(divTrigger.tabIndex).toBe(0)
    expect(divClose.getAttribute("role")).toBe("button")
    expect(divClose.tabIndex).toBe(0)

    // Keyboard Enter on intrinsic <div /> trigger opens bar
    divTrigger.focus()
    await userEvent.keyboard("{Enter}")
    await expect
      .element(page.getByTestId("intrinsic-div-trigger"))
      .toHaveAttribute("aria-expanded", "true")

    // Moving keyboard focus in and out of Navbar must NOT re-render ambient NavbarTrigger or NavbarClose
    const linkEl = page.getByTestId("parity-link").element() as HTMLElement
    const outsideEl = page.getByTestId("outside-btn").element() as HTMLElement
    await nextFrames(2)
    const triggerRendersBeforeFocus = triggerRenders
    const closeRendersBeforeFocus = closeRenders

    linkEl.focus()
    await nextFrames(2)
    outsideEl.focus()
    await nextFrames(2)
    linkEl.focus()
    await nextFrames(2)

    expect(triggerRenders).toBe(triggerRendersBeforeFocus)
    expect(closeRenders).toBe(closeRendersBeforeFocus)

    // Keyboard Space on function-form <div /> close button closes bar
    divClose.focus()
    await userEvent.keyboard(" ")
    await expect
      .element(page.getByTestId("intrinsic-div-trigger"))
      .toHaveAttribute("aria-expanded", "false")

    await unmount()
  })

  it("avoids redundant synchronous layout-effect commit when opening a toggleable Navbar", async () => {
    await emulateFineDesktop(1280, 800)

    let providerCommits = 0
    let navbarCommits = 0
    let nestedUpdateCommits = 0
    const providerPhases: string[] = []
    const completions: boolean[] = []
    let recording = false
    const handle = createNavbarHandle()

    const { unmount } = await render(
      <Profiler
        id="toggleable-provider"
        onRender={(_id, phase) => {
          if (recording) {
            providerCommits += 1
            providerPhases.push(phase)
            if (phase === "nested-update") {
              nestedUpdateCommits += 1
            }
          }
        }}
      >
        <NavbarProvider
          edge="bottom"
          preset="floating-pill"
          behavior="toggleable"
          defaultOpen={false}
          handle={handle}
          onOpenChangeComplete={(settledOpen) => {
            completions.push(settledOpen)
          }}
        >
          <NavbarLayout>
            <Profiler
              id="toggleable-navbar"
              onRender={() => {
                if (recording) {
                  navbarCommits += 1
                }
              }}
            >
              <Navbar data-testid="commit-nav" aria-label="Commit test nav">
                <NavbarContent data-testid="commit-content">
                  <NavbarNav>
                    <NavbarList>
                      <NavbarItem>
                        <NavbarLink href="#home" active>
                          <NavbarLabel>Home</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                    </NavbarList>
                  </NavbarNav>
                  <NavbarActions>
                    <NavbarClose data-testid="commit-close">Close</NavbarClose>
                  </NavbarActions>
                </NavbarContent>
              </Navbar>
            </Profiler>
            <NavbarInset>
              <main>
                <NavbarTrigger data-testid="commit-trigger">
                  Open dock
                </NavbarTrigger>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      </Profiler>,
    )

    await nextFrames(3)
    recording = true

    await userEvent.click(page.getByTestId("commit-trigger"))
    await expect.poll(() => completions).toEqual([true])
    await nextFrames(2)

    // Baseline before #201 (full open -> settled): 4 commits (update + redundant synchronous nested-update + rAF startingStyle clear + entering settle), 1 nested-update.
    // After #201 (full open -> settled): 3 commits (update + rAF startingStyle clear + entering settle), 0 nested-update commits across Chromium & WebKit.
    expect(nestedUpdateCommits).toBe(0)
    expect(providerCommits).toBe(3)
    expect(providerPhases).toEqual(["update", "update", "update"])

    const providerAfterSettle = providerCommits
    const navbarAfterSettle = navbarCommits
    handle.reveal()
    await nextFrames(2)
    expect(providerCommits).toBe(providerAfterSettle)
    expect(navbarCommits).toBe(navbarAfterSettle)

    handle.minimize()
    await nextFrames(2)
    const navbarAfterMinimize = navbarCommits
    handle.minimize()
    await nextFrames(2)
    // Repeated retract/minimize at the same scroll signature bails out without re-rendering descendants
    expect(navbarCommits).toBe(navbarAfterMinimize)
    const providerAfterSecondMinimize = providerCommits
    handle.minimize()
    await nextFrames(2)
    expect(providerCommits).toBe(providerAfterSecondMinimize)

    await unmount()
  })

  it("provides >= 44x44px coarse-pointer hit areas on default NavbarTrigger and icon-only NavbarClose without increasing fine-pointer height (32px)", async (context) => {
    await emulateFineDesktop(1280, 800)

    const completions: boolean[] = []

    const { unmount } = await render(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        behavior="toggleable"
        defaultOpen={false}
        onOpenChangeComplete={(settledOpen) => {
          completions.push(settledOpen)
        }}
      >
        <NavbarLayout>
          <Navbar data-testid="hit-nav" aria-label="Touch target nav">
            <NavbarContent data-testid="hit-content">
              <NavbarActions>
                <NavbarClose
                  data-testid="default-hit-close"
                  aria-label="Close dock"
                >
                  <svg aria-hidden="true" viewBox="0 0 16 16" />
                </NavbarClose>
              </NavbarActions>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ padding: 48 }}>
              <NavbarTrigger data-testid="default-hit-trigger">
                Menu
              </NavbarTrigger>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(2)

    const triggerEl = page
      .getByTestId("default-hit-trigger")
      .element() as HTMLElement
    // Fine pointer preserves compact 32px height (`h-8`)
    expect(Math.round(triggerEl.getBoundingClientRect().height)).toBe(32)

    if (server.browser === "chromium") {
      expect(supportsCdp()).toBe(true)
    }
    if (!supportsCdp()) {
      await unmount()
      context.skip()
      return
    }

    await emulateCoarseTouch(390, 844)
    expect(window.matchMedia("(pointer: coarse)").matches).toBe(true)
    await nextFrames(2)

    // Visual height remains 32px, while ::after coarse hit target expands to >= 44x44px
    expect(Math.round(triggerEl.getBoundingClientRect().height)).toBe(32)
    const triggerAfter = getComputedStyle(triggerEl, "::after")
    expect(parsePx(triggerAfter.width)).toBeGreaterThanOrEqual(44)
    expect(parsePx(triggerAfter.height)).toBeGreaterThanOrEqual(44)

    // Tapping inside the expanded coarse ::after band (below the 32px button edge) opens the bar
    const triggerRect = triggerEl.getBoundingClientRect()
    const frameRect = window.frameElement?.getBoundingClientRect()
    await dispatchTouchTapAt(
      (frameRect?.left ?? 0) + triggerRect.left + triggerRect.width / 2,
      (frameRect?.top ?? 0) + triggerRect.top + triggerRect.height / 2 + 19,
    )
    await expect
      .element(page.getByTestId("default-hit-trigger"))
      .toHaveAttribute("aria-expanded", "true")
    await expect.poll(() => completions).toEqual([true])
    await nextFrames(2)

    const closeEl = page
      .getByTestId("default-hit-close")
      .element() as HTMLElement
    expect(Math.round(closeEl.getBoundingClientRect().height)).toBe(32)
    const closeAfter = getComputedStyle(closeEl, "::after")
    expect(parsePx(closeAfter.width)).toBeGreaterThanOrEqual(44)
    expect(parsePx(closeAfter.height)).toBeGreaterThanOrEqual(44)

    // Tapping inside the expanded coarse ::after band of icon-only NavbarClose dismisses the bar
    const closeRect = closeEl.getBoundingClientRect()
    await dispatchTouchTapAt(
      (frameRect?.left ?? 0) + closeRect.left + closeRect.width / 2,
      (frameRect?.top ?? 0) + closeRect.top + closeRect.height / 2 - 19,
    )
    await expect
      .element(page.getByTestId("default-hit-trigger"))
      .toHaveAttribute("aria-expanded", "false")

    await unmount()
  })

  it("synchronizes element-form and function-form Navbar custom render id into aria-controls without sticky feedback loops or false missing-label warnings", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    await emulateFineDesktop(1280, 800)

    function CustomRenderIdHarness({
      mode,
    }: {
      readonly mode: "element" | "function" | "none"
    }) {
      const renderProp =
        mode === "element" ? (
          <aside id="el-workspace-nav" aria-label="Workspace" />
        ) : mode === "function" ? (
          (props: React.ComponentPropsWithoutRef<"nav">) => (
            <aside {...props} id="fn-workspace-nav" aria-label="Workspace" />
          )
        ) : undefined

      return (
        <NavbarProvider edge="left" behavior="toggleable" defaultOpen>
          <Navbar
            data-testid="custom-render-nav"
            render={renderProp}
            aria-label={mode === "none" ? "Workspace" : undefined}
          >
            <NavbarContent>
              <NavbarActions>
                <NavbarClose data-testid="custom-render-close" size="icon-sm">
                  X
                </NavbarClose>
              </NavbarActions>
            </NavbarContent>
          </Navbar>
          <NavbarTrigger
            data-testid="custom-render-trigger"
            variant="outline"
            size="sm"
          >
            Menu
          </NavbarTrigger>
        </NavbarProvider>
      )
    }

    const view = await render(<CustomRenderIdHarness mode="element" />)
    await nextFrames(2)

    const navEl = page.getByTestId("custom-render-nav").element() as HTMLElement
    const triggerEl = page
      .getByTestId("custom-render-trigger")
      .element() as HTMLElement
    const closeEl = page
      .getByTestId("custom-render-close")
      .element() as HTMLElement

    expect(navEl.id).toBe("el-workspace-nav")
    expect(triggerEl.getAttribute("aria-controls")).toBe("el-workspace-nav")
    expect(closeEl.getAttribute("aria-controls")).toBe("el-workspace-nav")

    // Switch to function-form render id
    await view.rerender(<CustomRenderIdHarness mode="function" />)
    await nextFrames(2)
    expect(
      (page.getByTestId("custom-render-nav").element() as HTMLElement).id,
    ).toBe("fn-workspace-nav")
    expect(triggerEl.getAttribute("aria-controls")).toBe("fn-workspace-nav")
    expect(closeEl.getAttribute("aria-controls")).toBe("fn-workspace-nav")

    // Remove custom render -> reverts cleanly to generated navbar-* id (no sticky feedback loop)
    await view.rerender(<CustomRenderIdHarness mode="none" />)
    await nextFrames(2)
    const revertedId = (
      page.getByTestId("custom-render-nav").element() as HTMLElement
    ).id
    expect(revertedId).toMatch(/^navbar-/)
    expect(revertedId).not.toBe("fn-workspace-nav")
    expect(triggerEl.getAttribute("aria-controls")).toBe(revertedId)
    expect(
      page
        .getByTestId("custom-render-close")
        .element()
        .getAttribute("aria-controls"),
    ).toBe(revertedId)
    expect(warnSpy).not.toHaveBeenCalled()

    await view.unmount()
  })
})
