// @vitest-environment jsdom

import { act } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  createNavbarHandle,
  Navbar,
  NavbarContent,
  NavbarProvider,
} from "@/components/ui/shadcn-extended/navbar"
import { installMediaQueries } from "../../../setup/media-queries"
import { createTestRoot } from "../../../setup/react-client"
import { installVisualViewport as installRawVisualViewport } from "../../../setup/visual-viewport"

const installVisualViewport = () =>
  installRawVisualViewport({
    wrapEmit: (run) => {
      act(run)
    },
  })

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.documentElement.style.scrollPaddingTop = ""
  document.documentElement.style.scrollPaddingBottom = ""
  document.documentElement.style.scrollPaddingLeft = ""
  document.documentElement.style.scrollPaddingRight = ""
})

describe("Navbar runtime lifecycle & completion regressions", () => {
  it("does not synthesize a phantom manualRevealActive override when switching breakpoints from closed toggleable to non-toggleable with explicit visibility='retracted' or 'minimized'", () => {
    const media = installMediaQueries()
    media.setWidth(390)

    const root = createTestRoot()
    const topHandle = createNavbarHandle()

    root.render(
      <>
        <NavbarProvider
          edge="top"
          behavior={{ base: "toggleable", md: "pinned" }}
          visibility={{ base: "retracted", md: "retracted" }}
          defaultOpen={false}
          handle={topHandle}
        >
          <Navbar data-testid="bp-top-nav" aria-label="Responsive top nav">
            <NavbarContent>Top</NavbarContent>
          </Navbar>
        </NavbarProvider>
        <NavbarProvider
          edge="bottom"
          behavior={{ base: "toggleable", md: "minimizable" }}
          visibility={{ base: "auto", md: "minimized" }}
          defaultOpen={false}
        >
          <Navbar
            data-testid="bp-bottom-nav"
            aria-label="Responsive bottom nav"
          >
            <NavbarContent>Bottom</NavbarContent>
          </Navbar>
        </NavbarProvider>
      </>,
    )

    const topNav = root.container.querySelector<HTMLElement>(
      '[data-testid="bp-top-nav"]',
    )!
    const bottomNav = root.container.querySelector<HTMLElement>(
      '[data-testid="bp-bottom-nav"]',
    )!

    // Closed at base (toggleable): hidden via closed disclosure, not retracted/minimized
    expect(topNav.hasAttribute("data-closed")).toBe(true)
    expect(topNav.hasAttribute("data-hidden")).toBe(true)
    expect(bottomNav.hasAttribute("data-closed")).toBe(true)
    expect(bottomNav.hasAttribute("data-minimized")).toBe(false)

    // Cross into md (non-toggleable pinned / minimizable): explicit visibility MUST hold
    act(() => {
      media.setWidth(800)
    })
    expect(topNav.getAttribute("data-behavior")).toBe("pinned")
    expect(topNav.hasAttribute("data-retracted")).toBe(true)
    expect(topNav.hasAttribute("data-hidden")).toBe(true)

    expect(bottomNav.getAttribute("data-behavior")).toBe("minimizable")
    expect(bottomNav.hasAttribute("data-minimized")).toBe(true)

    // Explicit manual reveal on desktop still overrides visibility="retracted"
    act(() => {
      topHandle.reveal()
    })
    expect(topNav.hasAttribute("data-retracted")).toBe(false)
    expect(topNav.hasAttribute("data-hidden")).toBe(false)

    // Returning to base (closed toggleable) and genuinely opening while toggleable activates manual reveal
    act(() => {
      media.setWidth(390)
    })
    expect(topNav.hasAttribute("data-closed")).toBe(true)
    act(() => {
      topHandle.open()
    })
    expect(topNav.hasAttribute("data-open")).toBe(true)
    expect(topNav.hasAttribute("data-retracted")).toBe(false)
    expect(topNav.hasAttribute("data-hidden")).toBe(false)
  })

  it("flushes pending onOpenChangeComplete when <NavbarContent> unmounts or remounts mid-transition, avoids stale flush on same-commit reversal, and stays silent when <NavbarProvider> unmounts", async () => {
    vi.useFakeTimers()
    try {
      const root = createTestRoot()
      const completions: boolean[] = []

      function ContentUnmountHarness({
        mountProvider = true,
        mountContent = true,
        contentKey = "a",
        open,
      }: {
        readonly mountProvider?: boolean
        readonly mountContent?: boolean
        readonly contentKey?: string
        readonly open: boolean
      }) {
        if (!mountProvider) {
          return null
        }
        return (
          <NavbarProvider
            edge="top"
            behavior="toggleable"
            open={open}
            onOpenChangeComplete={(settled) => {
              completions.push(settled)
            }}
          >
            <Navbar data-testid="unmount-nav" aria-label="Unmount nav">
              {mountContent ? (
                <NavbarContent
                  key={contentKey}
                  data-testid="unmount-content"
                  style={{
                    transitionProperty: "transform",
                    transitionDuration: "300ms",
                  }}
                >
                  Body
                </NavbarContent>
              ) : null}
            </Navbar>
          </NavbarProvider>
        )
      }

      // 1. Open starts animated transition; unmounting <NavbarContent> mid-transition flushes onOpenChangeComplete(true)
      root.render(<ContentUnmountHarness open={false} />)
      root.render(<ContentUnmountHarness open={true} />)
      expect(completions).toEqual([])

      root.render(<ContentUnmountHarness open={true} mountContent={false} />)
      await flushMicrotasks()
      expect(completions).toEqual([true])

      // 2. Remount content, initiate close, then swap <NavbarContent key> mid-transition -> flushes false
      completions.length = 0
      root.render(
        <ContentUnmountHarness open={true} mountContent contentKey="a" />,
      )
      root.render(
        <ContentUnmountHarness open={false} mountContent contentKey="a" />,
      )
      expect(completions).toEqual([])

      root.render(
        <ContentUnmountHarness open={false} mountContent contentKey="b" />,
      )
      await flushMicrotasks()
      expect(completions).toEqual([false])

      // 3. Same-commit reversal (open -> close) + content unmount fires ONLY [false], never stale true
      completions.length = 0
      root.render(
        <ContentUnmountHarness open={true} mountContent contentKey="b" />,
      )
      expect(completions).toEqual([])
      root.render(<ContentUnmountHarness open={false} mountContent={false} />)
      await flushMicrotasks()
      expect(completions).toEqual([false])

      // 4. Unmounting <NavbarProvider> itself mid-transition must NOT fire a spurious completion
      completions.length = 0
      root.render(<ContentUnmountHarness open={false} mountContent />)
      root.render(<ContentUnmountHarness open={true} mountContent />)
      expect(completions).toEqual([])
      root.render(<ContentUnmountHarness open={true} mountProvider={false} />)
      await flushMicrotasks()
      expect(completions).toEqual([])
    } finally {
      vi.useRealTimers()
    }
  })

  it("ignores stale pointerup microtasks across same-turn pointerup -> pointerdown and still disarms after press #2 ends", async () => {
    const root = createTestRoot()
    root.render(
      <div>
        <button type="button" data-testid="fg-outside">
          Outside
        </button>
        <NavbarProvider edge="top" behavior="retractable">
          <Navbar data-testid="fg-nav" aria-label="Focus guard nav">
            <NavbarContent>
              <button type="button" data-testid="fg-btn">
                Nav action
              </button>
            </NavbarContent>
          </Navbar>
        </NavbarProvider>
      </div>,
    )

    const nav = root.container.querySelector<HTMLElement>(
      '[data-testid="fg-nav"]',
    )!
    const btn = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="fg-btn"]',
    )!
    const outside = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="fg-outside"]',
    )!

    // jsdom always reports `:focus-visible` as false; emulate a `:focus-visible`-matching button
    // so `shouldLockFocusTarget` distinguishes `pointerOrigin === true` vs `false`.
    vi.spyOn(btn, "matches").mockImplementation(
      (selector) => selector === ":focus-visible",
    )

    // 1. Same-turn pointerdown #1 -> pointerup #1 -> pointerdown #2 before microtask drains:
    //    press #1's stale microtask must NOT clear pointerOrigin for press #2.
    act(() => {
      nav.dispatchEvent(new Event("pointerdown", { bubbles: true }))
      window.dispatchEvent(new Event("pointerup", { bubbles: true }))
      btn.dispatchEvent(new Event("pointerdown", { bubbles: true }))
    })
    await flushMicrotasks()

    act(() => {
      btn.focus()
    })
    expect(document.activeElement).toBe(btn)
    expect(nav.hasAttribute("data-locked")).toBe(false)

    act(() => {
      outside.focus()
    })
    expect(nav.hasAttribute("data-locked")).toBe(false)

    // 2. Press #2 must have attached a fresh pointerup listener so ending press #2
    //    without focusing still disarms pointerOrigin before a later keyboard focus.
    act(() => {
      nav.dispatchEvent(new Event("pointerdown", { bubbles: true }))
      window.dispatchEvent(new Event("pointerup", { bubbles: true }))
      nav.dispatchEvent(new Event("pointerdown", { bubbles: true }))
    })
    await flushMicrotasks()

    act(() => {
      window.dispatchEvent(new Event("pointerup", { bubbles: true }))
    })
    await flushMicrotasks()

    act(() => {
      btn.focus()
    })
    expect(document.activeElement).toBe(btn)
    expect(nav.hasAttribute("data-locked")).toBe(true)

    act(() => {
      outside.focus()
    })
    expect(nav.hasAttribute("data-locked")).toBe(false)

    // 3. Synchronous pointerdown -> pointerup -> window keydown("Tab") -> btn.focus()
    //    before the pointerup microtask drains: keydown must remain armed after pointerup
    //    so keyboard focus immediately disarms pointerOrigin and activates data-locked.
    act(() => {
      nav.dispatchEvent(new Event("pointerdown", { bubbles: true }))
      window.dispatchEvent(new Event("pointerup", { bubbles: true }))
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
      )
      btn.focus()
    })
    expect(document.activeElement).toBe(btn)
    expect(nav.hasAttribute("data-locked")).toBe(true)
  })

  it("delivers onOpenChangeComplete after rapid reduced-motion toggle reversal before the settlement microtask drains", async () => {
    installMediaQueries({ "(prefers-reduced-motion: reduce)": true })
    const root = createTestRoot()
    const completions: boolean[] = []

    function ReducedMotionToggleHarness({ open }: { readonly open: boolean }) {
      return (
        <NavbarProvider
          edge="top"
          behavior="toggleable"
          open={open}
          onOpenChangeComplete={(settled) => {
            completions.push(settled)
          }}
        >
          <Navbar data-testid="rm-nav" aria-label="Reduced motion nav">
            <NavbarContent data-testid="rm-content">Body</NavbarContent>
          </Navbar>
        </NavbarProvider>
      )
    }

    root.render(<ReducedMotionToggleHarness open={true} />)
    await flushMicrotasks()
    expect(completions).toEqual([])

    // Rapid open -> closed -> open before microtask drains
    root.render(<ReducedMotionToggleHarness open={false} />)
    root.render(<ReducedMotionToggleHarness open={true} />)
    await flushMicrotasks()
    expect(completions).toEqual([true])
  })

  it("delivers onOpenChangeComplete(true) when an entering toggleable bar is hidden mid-enter by external OSK", async () => {
    vi.useFakeTimers()
    const { emitVisualViewportResize, restore } = installVisualViewport()

    try {
      const root = createTestRoot()
      const handle = createNavbarHandle()
      const completions: boolean[] = []

      root.render(
        <div>
          <input
            type="text"
            aria-label="External field"
            data-testid="mid-enter-ext-input"
          />
          <NavbarProvider
            edge="bottom"
            behavior="toggleable"
            keyboardBehavior="hide"
            defaultOpen={false}
            handle={handle}
            onOpenChangeComplete={(settled) => {
              completions.push(settled)
            }}
          >
            <Navbar data-testid="mid-enter-nav" aria-label="Mid-enter nav">
              <NavbarContent
                data-testid="mid-enter-content"
                style={{
                  transitionProperty: "transform",
                  transitionDuration: "300ms",
                }}
              >
                Body
              </NavbarContent>
            </Navbar>
          </NavbarProvider>
        </div>,
      )

      const externalInput = root.container.querySelector<HTMLInputElement>(
        '[data-testid="mid-enter-ext-input"]',
      )!

      // 1. Open bar -> enters animated transition (hidden: true -> false)
      act(() => {
        handle.open()
      })
      expect(completions).toEqual([])

      // 2. Before enter settles, OSK opens on external input -> hidden flips false -> true while open remains true
      emitVisualViewportResize(280)
      act(() => {
        externalInput.focus()
      })
      await flushMicrotasks()

      // 3. Exit transition settles (notifyHidingSettled(true)) -> must flush pending onOpenChangeComplete(true)
      act(() => {
        vi.runAllTimers()
      })
      expect(completions).toEqual([true])
    } finally {
      vi.useRealTimers()
      restore()
    }
  })
})
