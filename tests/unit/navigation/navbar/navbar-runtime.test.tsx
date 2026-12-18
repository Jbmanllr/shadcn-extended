// @vitest-environment jsdom

import { act, memo, Profiler, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  createNavbarHandle,
  Navbar,
  NavbarAccessory,
  NavbarActions,
  NavbarClose,
  NavbarContent,
  NavbarInset,
  NavbarLayout,
  NavbarProvider,
  NavbarTrigger,
  useNavbarActions,
  useNavbarDisclosure,
  useNavbarLayout,
  useNavbarScroll,
  type BarDensity,
  type BarKeyboardBehavior,
  type BarRailMode,
  type NavbarActionsContextValue,
  type NavbarDisclosureContextValue,
  type NavbarHandleSnapshot,
  type NavbarLayoutContextValue,
  type NavbarOpenChangeReason,
} from "@/components/ui/shadcn-extended/navbar"
import { createTestRoot } from "../../../setup/react-client"

function installVisualViewport() {
  const listeners = new Map<string, Set<EventListener>>()
  const fakeVisualViewport = {
    width: window.innerWidth,
    height: window.innerHeight,
    offsetTop: 0,
    scale: 1,
    addEventListener(type: string, listener: EventListener) {
      let set = listeners.get(type)
      if (!set) {
        set = new Set()
        listeners.set(type, set)
      }
      set.add(listener)
    },
    removeEventListener(type: string, listener: EventListener) {
      listeners.get(type)?.delete(listener)
    },
  }

  const emitVisualViewportResize = (insetPx: number) => {
    act(() => {
      fakeVisualViewport.width = window.innerWidth
      fakeVisualViewport.height = window.innerHeight - insetPx
      for (const listener of listeners.get("resize") ?? []) {
        listener(new Event("resize"))
      }
    })
  }

  const originalVV = Object.getOwnPropertyDescriptor(window, "visualViewport")
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    get: () => fakeVisualViewport,
  })

  return {
    listeners,
    emitVisualViewportResize,
    restore() {
      if (originalVV) {
        Object.defineProperty(window, "visualViewport", originalVV)
      } else {
        Reflect.deleteProperty(window, "visualViewport")
      }
    },
  }
}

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

describe("Navbar unified headless runtime (useBarRuntime via <NavbarProvider>)", () => {
  it("cleans up ignored controlled open intents with double requestAnimationFrame (or microtask fallback, never setTimeout) and cancels superseded frames", async () => {
    const queuedFrames = new Map<number, FrameRequestCallback>()
    let nextFrameId = 1
    const rafSpy = vi.fn((cb: FrameRequestCallback) => {
      const id = nextFrameId++
      queuedFrames.set(id, cb)
      return id
    })
    const cafSpy = vi.fn((id: number) => {
      queuedFrames.delete(id)
    })
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout")

    vi.stubGlobal("requestAnimationFrame", rafSpy)
    vi.stubGlobal("cancelAnimationFrame", cafSpy)

    const root = createTestRoot()
    const handle = createNavbarHandle()
    const onOpenChange = vi.fn()

    function ControlledBar({ open }: { readonly open: boolean }) {
      return (
        <div>
          <button type="button" data-testid="outside-btn">
            Outside
          </button>
          <NavbarProvider
            edge="top"
            behavior="toggleable"
            open={open}
            focusOnOpen="auto"
            handle={handle}
            onOpenChange={onOpenChange}
          >
            <NavbarTrigger data-testid="ctrl-trigger">Toggle</NavbarTrigger>
            <Navbar data-testid="ctrl-nav" aria-label="Controlled nav">
              <NavbarContent>
                <a href="#item" data-testid="ctrl-link">
                  Item
                </a>
                <NavbarClose data-testid="ctrl-close">Close</NavbarClose>
              </NavbarContent>
            </Navbar>
          </NavbarProvider>
        </div>
      )
    }

    root.render(<ControlledBar open={false} />)
    const trigger = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="ctrl-trigger"]',
    )!
    const outsideBtn = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="outside-btn"]',
    )!

    setTimeoutSpy.mockClear()
    rafSpy.mockClear()
    cafSpy.mockClear()

    // Ignored controlled open schedules 1 rAF (never setTimeout)
    handle.open(null)
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(setTimeoutSpy).not.toHaveBeenCalled()
    expect(rafSpy).toHaveBeenCalledTimes(1)
    const firstFrameId = [...queuedFrames.keys()][0]!

    // A superseded controlled open request cancels the prior frame before scheduling the next
    handle.open(null)
    expect(cafSpy).toHaveBeenCalledWith(firstFrameId)
    expect(rafSpy).toHaveBeenCalledTimes(2)
    expect(queuedFrames.size).toBe(1)

    // Drain frame 1 -> queues frame 2 -> drain frame 2
    const [f1Id, f1Cb] = [...queuedFrames.entries()][0]!
    queuedFrames.delete(f1Id)
    f1Cb(16)
    expect(queuedFrames.size).toBe(1)
    const [f2Id, f2Cb] = [...queuedFrames.entries()][0]!
    queuedFrames.delete(f2Id)
    f2Cb(32)
    expect(queuedFrames.size).toBe(0)
    expect(setTimeoutSpy).not.toHaveBeenCalled()

    // Ignored keyboard trigger open also clears stale keyboard intent after 2 frames so a later
    // unrelated programmatic open does NOT steal focus from outside button
    act(() => {
      trigger.focus()
      trigger.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      )
      trigger.click()
    })
    expect(queuedFrames.size).toBe(1)
    const [k1Id, k1Cb] = [...queuedFrames.entries()][0]!
    queuedFrames.delete(k1Id)
    k1Cb(48)
    const [k2Id, k2Cb] = [...queuedFrames.entries()][0]!
    queuedFrames.delete(k2Id)
    k2Cb(64)
    expect(queuedFrames.size).toBe(0)

    act(() => {
      outsideBtn.focus()
    })
    expect(document.activeElement).toBe(outsideBtn)
    root.render(<ControlledBar open={true} />)
    expect(document.activeElement).toBe(outsideBtn)

    // Without requestAnimationFrame, falls back to queueMicrotask without calling setTimeout
    root.render(<ControlledBar open={false} />)
    vi.stubGlobal("requestAnimationFrame", undefined)
    vi.stubGlobal("cancelAnimationFrame", undefined)
    setTimeoutSpy.mockClear()
    onOpenChange.mockClear()

    handle.open(null)
    await Promise.resolve()
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(setTimeoutSpy).not.toHaveBeenCalled()

    act(() => {
      outsideBtn.focus()
    })
    root.render(<ControlledBar open={true} />)
    expect(document.activeElement).toBe(outsideBtn)
  })

  it("handles bottom OSK keyboardBehavior (none, passive lift, hide with external superseding retractionLocked, internal auto-lift, zero idle re-renders, and zero hide->lift->hide leak)", async () => {
    const { listeners, emitVisualViewportResize, restore } =
      installVisualViewport()

    try {
      const root = createTestRoot()
      let providerRenders = 0
      const observedHiddenOnReenter: boolean[] = []
      let recordReenterHidden = false

      function HiddenProbe() {
        const scroll = useNavbarScroll()
        if (recordReenterHidden) {
          observedHiddenOnReenter.push(scroll.hidden)
        }
        return null
      }

      function KeyboardHarness({
        keyboardBehavior,
        retractionLocked = false,
      }: {
        readonly keyboardBehavior: BarKeyboardBehavior
        readonly retractionLocked?: boolean
      }) {
        return (
          <div>
            <input
              type="text"
              aria-label="External message"
              data-testid="external-input"
            />
            <button type="button" data-testid="neutral-btn">
              Neutral
            </button>
            <Profiler
              id="kb-runtime-profiler"
              onRender={() => {
                providerRenders += 1
              }}
            >
              <NavbarProvider
                edge="bottom"
                preset="floating-pill"
                keyboardBehavior={keyboardBehavior}
                retractionLocked={retractionLocked}
              >
                <Navbar data-testid="kb-nav" aria-label="Bottom tabs">
                  <HiddenProbe />
                  <NavbarContent data-testid="kb-content">
                    <NavbarActions>
                      <input
                        type="text"
                        aria-label="Internal bar input"
                        data-testid="internal-bar-input"
                      />
                    </NavbarActions>
                  </NavbarContent>
                  <NavbarAccessory placement="trailing" data-testid="kb-acc">
                    <input
                      type="search"
                      aria-label="Accessory input"
                      data-testid="internal-acc-input"
                    />
                  </NavbarAccessory>
                </Navbar>
              </NavbarProvider>
            </Profiler>
          </div>
        )
      }

      // 1. keyboardBehavior="none" attaches ZERO visualViewport listeners
      root.render(<KeyboardHarness keyboardBehavior="none" />)
      expect(listeners.get("resize")?.size ?? 0).toBe(0)

      // 2. keyboardBehavior="lift" writes passive CSS var + data-keyboard-open at 0 re-renders
      root.render(<KeyboardHarness keyboardBehavior="lift" />)
      const liftNav = root.container.querySelector<HTMLElement>(
        '[data-testid="kb-nav"]',
      )!
      const rendersBeforeLift = providerRenders
      emitVisualViewportResize(280)
      expect(liftNav.style.getPropertyValue("--navbar-keyboard-inset")).toBe(
        "280px",
      )
      expect(liftNav.hasAttribute("data-keyboard-open")).toBe(true)
      expect(liftNav.hasAttribute("inert")).toBe(false)
      expect(providerRenders).toBe(rendersBeforeLift)
      emitVisualViewportResize(0)
      expect(liftNav.hasAttribute("data-keyboard-open")).toBe(false)

      // 3. keyboardBehavior="hide" with retractionLocked=true
      root.render(
        <KeyboardHarness keyboardBehavior="hide" retractionLocked={true} />,
      )
      const hideNav = root.container.querySelector<HTMLElement>(
        '[data-testid="kb-nav"]',
      )!
      const externalInput = root.container.querySelector<HTMLInputElement>(
        '[data-testid="external-input"]',
      )!
      const internalBarInput = root.container.querySelector<HTMLInputElement>(
        '[data-testid="internal-bar-input"]',
      )!
      const internalAccInput = root.container.querySelector<HTMLInputElement>(
        '[data-testid="internal-acc-input"]',
      )!
      const neutralBtn = root.container.querySelector<HTMLButtonElement>(
        '[data-testid="neutral-btn"]',
      )!

      // 3a. OSK closed: focusing & blurring external input causes ZERO provider re-renders
      const rendersBeforeIdleFocus = providerRenders
      act(() => {
        externalInput.focus()
        externalInput.blur()
        externalInput.focus()
        externalInput.blur()
      })
      await flushMicrotasks()
      expect(providerRenders).toBe(rendersBeforeIdleFocus)
      expect(hideNav.hasAttribute("inert")).toBe(false)

      // 3b. OSK open with no editable focus keeps bar visible
      emitVisualViewportResize(280)
      await flushMicrotasks()
      expect(hideNav.hasAttribute("inert")).toBe(false)

      // 3c. Internal bar input and accessory input auto-lift without hiding
      act(() => {
        internalBarInput.focus()
      })
      await flushMicrotasks()
      expect(hideNav.hasAttribute("inert")).toBe(false)
      expect(hideNav.hasAttribute("data-keyboard-open")).toBe(true)
      expect(hideNav.style.getPropertyValue("--navbar-keyboard-inset")).toBe(
        "280px",
      )

      act(() => {
        internalAccInput.focus()
      })
      await flushMicrotasks()
      expect(hideNav.hasAttribute("inert")).toBe(false)
      expect(hideNav.hasAttribute("data-keyboard-open")).toBe(true)

      // 3d. External editable input hides bar (superseding retractionLocked=true!)
      act(() => {
        externalInput.focus()
      })
      await flushMicrotasks()
      expect(hideNav.hasAttribute("inert")).toBe(true)
      expect(hideNav.hasAttribute("data-hidden")).toBe(true)

      // 3e. Toggle hide -> lift, blur to neutral button, toggle back to hide while OSK still open:
      // must NEVER leak stale "external" hidden state for even 1 render
      root.render(
        <KeyboardHarness keyboardBehavior="lift" retractionLocked={true} />,
      )
      expect(hideNav.hasAttribute("inert")).toBe(false)
      act(() => {
        neutralBtn.focus()
      })
      await flushMicrotasks()

      recordReenterHidden = true
      root.render(
        <KeyboardHarness keyboardBehavior="hide" retractionLocked={true} />,
      )
      await flushMicrotasks()
      recordReenterHidden = false
      expect(observedHiddenOnReenter.length).toBeGreaterThan(0)
      expect(observedHiddenOnReenter).not.toContain(true)
      expect(hideNav.hasAttribute("inert")).toBe(false)

      // 3f. Closing OSK restores clean state
      act(() => {
        externalInput.focus()
      })
      await flushMicrotasks()
      expect(hideNav.hasAttribute("inert")).toBe(true)
      emitVisualViewportResize(0)
      await flushMicrotasks()
      expect(hideNav.hasAttribute("inert")).toBe(false)
      expect(hideNav.hasAttribute("data-hidden")).toBe(false)
    } finally {
      restore()
    }
  })

  it("attaches at most one document capture focusin listener when both hasFocusWithin and OSK hide tracking are active, and zero when idle", async () => {
    const { emitVisualViewportResize, restore } = installVisualViewport()

    const activeFocusInListeners = new Set<EventListenerOrEventListenerObject>()
    const origAdd = document.addEventListener.bind(document)
    const origRemove = document.removeEventListener.bind(document)
    vi.spyOn(document, "addEventListener").mockImplementation(
      (
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | AddEventListenerOptions,
      ) => {
        if (listener === null) {
          return
        }
        const capture =
          typeof options === "boolean" ? options : Boolean(options?.capture)
        if (type === "focusin" && capture) {
          activeFocusInListeners.add(listener)
        }
        origAdd(type, listener, options)
      },
    )
    vi.spyOn(document, "removeEventListener").mockImplementation(
      (
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | EventListenerOptions,
      ) => {
        if (listener === null) {
          return
        }
        const capture =
          typeof options === "boolean" ? options : Boolean(options?.capture)
        if (type === "focusin" && capture) {
          activeFocusInListeners.delete(listener)
        }
        origRemove(type, listener, options)
      },
    )

    try {
      const root = createTestRoot()
      root.render(
        <div>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <NavbarProvider
            edge="bottom"
            preset="floating-pill"
            keyboardBehavior="hide"
          >
            <Navbar data-testid="bar" aria-label="Bottom tabs">
              <NavbarContent>
                <input
                  type="text"
                  aria-label="Bar filter"
                  data-testid="bar-input"
                />
              </NavbarContent>
            </Navbar>
          </NavbarProvider>
        </div>,
      )

      const barInput = root.container.querySelector<HTMLInputElement>(
        '[data-testid="bar-input"]',
      )!
      const outside = root.container.querySelector<HTMLButtonElement>(
        '[data-testid="outside"]',
      )!

      // Idle: zero capture focusin listeners
      expect(activeFocusInListeners.size).toBe(0)

      // Both hasFocusWithin (editable focus inside bar) AND trackEditableFocus (OSK open) active -> still ONE listener!
      act(() => {
        barInput.focus()
      })
      emitVisualViewportResize(260)
      await flushMicrotasks()
      expect(activeFocusInListeners.size).toBe(1)

      // Leaving bar and closing OSK detaches back to zero listeners
      act(() => {
        outside.focus()
      })
      emitVisualViewportResize(0)
      await flushMicrotasks()
      expect(activeFocusInListeners.size).toBe(0)
    } finally {
      restore()
    }
  })

  it("synchronizes per-edge scrollPadding with reference counting, additive same-edge stacking, pre-existing restoration, opt-out, and custom container handling", () => {
    document.documentElement.style.scrollPaddingTop = "12px"
    const root = createTestRoot()

    // 1. Static bar (0px offset) leaves scrollPaddingBottom untouched
    root.render(
      <NavbarProvider edge="top" behavior="static" safeArea={false}>
        <Navbar aria-label="Static top">
          <NavbarContent>Static</NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )
    expect(document.documentElement.style.scrollPaddingTop).toBe("12px")
    expect(document.documentElement.style.scrollPaddingBottom).toBe("")

    // 2. Stacked bottom bars accumulate additively, independent top bar tracks separately, and unmounting restores pre-existing values cleanly
    function MultiBarScene({
      showBottom1,
      showBottom2,
      showTop,
      syncBottom1 = true,
    }: {
      readonly showBottom1: boolean
      readonly showBottom2: boolean
      readonly showTop: boolean
      readonly syncBottom1?: boolean
    }) {
      return (
        <>
          {showBottom1 ? (
            <NavbarProvider
              edge="bottom"
              chrome="full"
              safeArea={false}
              syncDocumentScrollPadding={syncBottom1}
            >
              <Navbar aria-label="Bottom 1">
                <NavbarContent>B1</NavbarContent>
              </Navbar>
            </NavbarProvider>
          ) : null}
          {showBottom2 ? (
            <NavbarProvider
              edge="bottom"
              chrome="full"
              density="sm"
              safeArea={false}
            >
              <Navbar aria-label="Bottom 2">
                <NavbarContent>B2</NavbarContent>
              </Navbar>
            </NavbarProvider>
          ) : null}
          {showTop ? (
            <NavbarProvider edge="top" chrome="full" safeArea={false}>
              <Navbar aria-label="Top bar">
                <NavbarContent>T1</NavbarContent>
              </Navbar>
            </NavbarProvider>
          ) : null}
        </>
      )
    }

    root.render(
      <MultiBarScene showBottom1 showBottom2={false} showTop={false} />,
    )
    const bottom1Offset = document.documentElement.style.scrollPaddingBottom
    expect(bottom1Offset).toContain("var(--spacing, 0.25rem) * 14")

    root.render(<MultiBarScene showBottom1 showBottom2 showTop />)
    expect(document.documentElement.style.scrollPaddingBottom).toBe(
      `calc(${bottom1Offset} + calc(var(--spacing, 0.25rem) * 12))`,
    )
    expect(document.documentElement.style.scrollPaddingTop).toContain(
      "var(--spacing, 0.25rem) * 14",
    )

    // Unmount bottom 2 -> drops back to bottom 1 offset
    root.render(<MultiBarScene showBottom1 showBottom2={false} showTop />)
    expect(document.documentElement.style.scrollPaddingBottom).toBe(
      bottom1Offset,
    )

    // Opt out on bottom 1 -> clears scrollPaddingBottom immediately
    root.render(
      <MultiBarScene
        showBottom1
        showBottom2={false}
        showTop
        syncBottom1={false}
      />,
    )
    expect(document.documentElement.style.scrollPaddingBottom).toBe("")

    // Unmount top -> restores original inline scrollPaddingTop ("12px")
    root.render(
      <MultiBarScene showBottom1={false} showBottom2={false} showTop={false} />,
    )
    expect(document.documentElement.style.scrollPaddingBottom).toBe("")
    expect(document.documentElement.style.scrollPaddingTop).toBe("12px")

    // 3. Custom scroll container writes scrollPadding onto container element (leaving documentElement untouched) and skips data-slot="navbar-inset"
    function CustomContainerScene({
      asInsetSlot,
    }: {
      readonly asInsetSlot: boolean
    }) {
      const containerRef = useRef<HTMLDivElement | null>(null)
      return (
        <div
          ref={containerRef}
          data-testid="custom-scroller"
          data-slot={asInsetSlot ? "navbar-inset" : undefined}
        >
          <NavbarProvider
            edge="bottom"
            chrome="full"
            container={containerRef}
            safeArea={false}
          >
            <NavbarLayout>
              <Navbar aria-label="Custom bar">
                <NavbarContent>Body</NavbarContent>
              </Navbar>
              <NavbarInset>Content</NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </div>
      )
    }

    root.render(<CustomContainerScene asInsetSlot={false} />)
    const scroller = root.container.querySelector<HTMLElement>(
      '[data-testid="custom-scroller"]',
    )!
    expect(document.documentElement.style.scrollPaddingBottom).toBe("")
    expect(scroller.style.scrollPaddingBottom).toContain(
      "var(--spacing, 0.25rem) * 14",
    )

    root.render(<CustomContainerScene asInsetSlot={true} />)
    expect(scroller.style.scrollPaddingBottom).toBe("")
  })

  it("flushes onOpenChangeComplete via internal fallback when no <NavbarContent> is mounted and preserves split-context memoization identity", () => {
    const root = createTestRoot()
    const handle = createNavbarHandle()
    const completions: boolean[] = []
    const seenActions: NavbarActionsContextValue[] = []
    const seenLayouts: NavbarLayoutContextValue[] = []
    const seenDisclosures: NavbarDisclosureContextValue[] = []

    function ContextProbe() {
      seenActions.push(useNavbarActions())
      seenLayouts.push(useNavbarLayout())
      seenDisclosures.push(useNavbarDisclosure())
      return null
    }

    function FallbackAndMemoHarness() {
      const [locked, setLocked] = useState(false)
      return (
        <NavbarProvider
          edge="top"
          behavior="toggleable"
          defaultOpen={false}
          retractionLocked={locked}
          handle={handle}
          onOpenChangeComplete={(settled) => {
            completions.push(settled)
          }}
        >
          <ContextProbe />
          <Navbar data-testid="contentless-nav" aria-label="Contentless">
            <button
              type="button"
              data-testid="toggle-lock"
              onClick={() => setLocked((prev) => !prev)}
            >
              Toggle lock
            </button>
          </Navbar>
        </NavbarProvider>
      )
    }

    root.render(<FallbackAndMemoHarness />)
    const initialActions = seenActions.at(-1)!

    // Open and close without any <NavbarContent> mounted -> fallback fires onOpenChangeComplete both times
    act(() => {
      handle.open()
    })
    expect(completions).toEqual([true])
    expect(seenActions.at(-1)).toBe(initialActions)

    const layoutWhenOpen = seenLayouts.at(-1)!
    const disclosureWhenOpen = seenDisclosures.at(-1)!

    // Toggling retractionLocked must NOT invalidate layout, disclosure, or actions context references
    const toggleLockBtn = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="toggle-lock"]',
    )!
    act(() => {
      toggleLockBtn.click()
    })
    expect(seenActions.at(-1)).toBe(initialActions)
    expect(seenLayouts.at(-1)).toBe(layoutWhenOpen)
    expect(seenDisclosures.at(-1)).toBe(disclosureWhenOpen)

    act(() => {
      handle.close()
    })
    expect(completions).toEqual([true, false])
    expect(seenActions.at(-1)).toBe(initialActions)
  })

  it("preserves hasFocusWithin Retraction Lock across inline ref identity changes and clears it only on landmark unmount", () => {
    const root = createTestRoot()
    const observedRefs: Array<HTMLElement | null> = []
    let latestLocked = false

    function LockProbe() {
      latestLocked = useNavbarScroll().locked
      return null
    }

    function InlineRefHarness({
      tick,
      mountLandmark,
    }: {
      readonly tick: number
      readonly mountLandmark: boolean
    }) {
      return (
        <NavbarProvider edge="top" behavior="retractable">
          <LockProbe />
          {mountLandmark ? (
            <Navbar
              data-testid="inline-ref-nav"
              data-tick={tick}
              aria-label="Inline ref nav"
              ref={(node) => {
                observedRefs.push(node)
              }}
            >
              <NavbarContent>
                <input
                  type="text"
                  aria-label="Search navigation"
                  data-testid="inline-ref-input"
                />
              </NavbarContent>
            </Navbar>
          ) : null}
        </NavbarProvider>
      )
    }

    root.render(<InlineRefHarness tick={0} mountLandmark />)
    const nav = root.container.querySelector<HTMLElement>(
      '[data-testid="inline-ref-nav"]',
    )!
    const input = root.container.querySelector<HTMLInputElement>(
      '[data-testid="inline-ref-input"]',
    )!

    act(() => {
      input.focus()
    })
    expect(document.activeElement).toBe(input)
    expect(nav.hasAttribute("data-locked")).toBe(true)
    expect(latestLocked).toBe(true)

    observedRefs.length = 0
    root.render(<InlineRefHarness tick={1} mountLandmark />)

    // React detached and re-attached the inline callback ref on the same DOM node.
    expect(observedRefs).toEqual([null, nav])
    expect(document.activeElement).toBe(input)
    expect(nav.hasAttribute("data-locked")).toBe(true)
    expect(latestLocked).toBe(true)

    // Unmounting the landmark shell while the provider stays mounted clears the lock.
    root.render(<InlineRefHarness tick={2} mountLandmark={false} />)
    expect(latestLocked).toBe(false)
  })

  it("preserves focusOnOpen, lastTriggerRef across 2 rAFs, and close focus restoration when controlled onOpenChange calls flushSync(() => setOpen(next))", () => {
    const queuedFrames = new Map<number, FrameRequestCallback>()
    let nextFrameId = 1
    const rafSpy = vi.fn((cb: FrameRequestCallback) => {
      const id = nextFrameId++
      queuedFrames.set(id, cb)
      return id
    })
    const cafSpy = vi.fn((id: number) => {
      queuedFrames.delete(id)
    })

    vi.stubGlobal("requestAnimationFrame", rafSpy)
    vi.stubGlobal("cancelAnimationFrame", cafSpy)

    const drainQueuedFrames = () => {
      let guard = 0
      while (queuedFrames.size > 0 && guard < 8) {
        guard += 1
        const entries = [...queuedFrames.entries()]
        queuedFrames.clear()
        for (const [, cb] of entries) {
          cb(guard * 16)
        }
      }
    }

    const root = createTestRoot()
    let cancelNext = false

    function FlushSyncControlledHarness() {
      const [open, setOpen] = useState(false)
      return (
        <NavbarProvider
          edge="top"
          behavior="toggleable"
          open={open}
          focusOnOpen="auto"
          onOpenChange={(next, details) => {
            if (cancelNext) {
              details.cancel()
              return
            }
            flushSync(() => {
              setOpen(next)
            })
          }}
        >
          <NavbarTrigger data-testid="fs-trigger">Toggle</NavbarTrigger>
          <Navbar data-testid="fs-nav" aria-label="FlushSync controlled nav">
            <NavbarContent>
              <a href="#item" data-testid="fs-link">
                Item
              </a>
              <NavbarClose data-testid="fs-close">Close</NavbarClose>
            </NavbarContent>
          </Navbar>
        </NavbarProvider>
      )
    }

    root.render(<FlushSyncControlledHarness />)
    const trigger = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="fs-trigger"]',
    )!
    const nav = root.container.querySelector<HTMLElement>(
      '[data-testid="fs-nav"]',
    )!
    const link = root.container.querySelector<HTMLAnchorElement>(
      '[data-testid="fs-link"]',
    )!
    const closeBtn = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="fs-close"]',
    )!

    // 1. Keyboard open via flushSync moves focus inside immediately.
    act(() => {
      trigger.focus()
      trigger.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      )
      trigger.click()
    })
    expect(nav.hasAttribute("data-open")).toBe(true)
    expect(document.activeElement).toBe(link)
    expect(nav.hasAttribute("data-locked")).toBe(true)

    // 2. Draining 2+ animation frames must NOT clobber lastTriggerRef.
    act(() => {
      drainQueuedFrames()
    })

    // 3. A canceled close leaves open state, focus, and lastTriggerRef untouched.
    cancelNext = true
    act(() => {
      closeBtn.click()
    })
    cancelNext = false
    expect(nav.hasAttribute("data-open")).toBe(true)
    expect(document.activeElement).toBe(link)

    // 4. Voluntary close via flushSync restores focus to trigger.
    act(() => {
      closeBtn.click()
    })
    expect(nav.hasAttribute("data-closed")).toBe(true)
    expect(document.activeElement).toBe(trigger)
  })

  it("does not fire onOpenChangeComplete(false) when transitioning from pinned to toggleable while open is false, while still clearing focus-within and firing on later genuine closes", () => {
    vi.useFakeTimers()
    try {
      const root = createTestRoot()
      const completions: boolean[] = []

      function BehaviorTransitionHarness({
        behavior,
        open,
        withContent = true,
      }: {
        readonly behavior: "pinned" | "toggleable"
        readonly open: boolean
        readonly withContent?: boolean
      }) {
        return (
          <NavbarProvider
            edge="top"
            behavior={behavior}
            open={open}
            onOpenChangeComplete={(settled) => {
              completions.push(settled)
            }}
          >
            <Navbar data-testid="bt-nav" aria-label="Behavior transition nav">
              {withContent ? (
                <NavbarContent>
                  <input
                    type="text"
                    aria-label="Filter items"
                    data-testid="bt-input"
                  />
                </NavbarContent>
              ) : (
                <input
                  type="text"
                  aria-label="Filter items"
                  data-testid="bt-input"
                />
              )}
            </Navbar>
          </NavbarProvider>
        )
      }

      // 1. Start pinned with open={false} and focus inside the bar.
      root.render(<BehaviorTransitionHarness behavior="pinned" open={false} />)
      const nav = root.container.querySelector<HTMLElement>(
        '[data-testid="bt-nav"]',
      )!
      const input = root.container.querySelector<HTMLInputElement>(
        '[data-testid="bt-input"]',
      )!
      act(() => {
        input.focus()
      })
      expect(nav.hasAttribute("data-locked")).toBe(true)
      expect(completions).toEqual([])

      const flushHidingTimers = () => {
        act(() => {
          vi.runAllTimers()
        })
        act(() => {
          vi.runAllTimers()
        })
      }

      // 2. Transition pinned -> toggleable with open={false}: must NOT fire onOpenChangeComplete(false),
      //    and MUST release the focus-within Retraction Lock.
      root.render(
        <BehaviorTransitionHarness behavior="toggleable" open={false} />,
      )
      flushHidingTimers()
      expect(nav.hasAttribute("data-closed")).toBe(true)
      expect(nav.hasAttribute("data-locked")).toBe(false)
      expect(completions).toEqual([])

      // 3. Genuine open/close while toggleable still fires onOpenChangeComplete.
      root.render(
        <BehaviorTransitionHarness behavior="toggleable" open={true} />,
      )
      flushHidingTimers()
      expect(completions).toEqual([true])

      root.render(
        <BehaviorTransitionHarness behavior="toggleable" open={false} />,
      )
      flushHidingTimers()
      expect(completions).toEqual([true, false])

      // 4. Contentless fallback path: pinned -> toggleable (open=false) stays silent,
      //    and pinned (open=true) -> toggleable (open=true) -> toggleable (open=false)
      //    fires onOpenChangeComplete(false) only on the genuine close.
      completions.length = 0
      root.render(
        <BehaviorTransitionHarness
          key="contentless-pinned-closed"
          behavior="pinned"
          open={false}
          withContent={false}
        />,
      )
      root.render(
        <BehaviorTransitionHarness
          key="contentless-pinned-closed"
          behavior="toggleable"
          open={false}
          withContent={false}
        />,
      )
      expect(completions).toEqual([])

      root.render(
        <BehaviorTransitionHarness
          key="contentless-pinned-open"
          behavior="pinned"
          open={true}
          withContent={false}
        />,
      )
      root.render(
        <BehaviorTransitionHarness
          key="contentless-pinned-open"
          behavior="toggleable"
          open={true}
          withContent={false}
        />,
      )
      expect(completions).toEqual([])
      root.render(
        <BehaviorTransitionHarness
          key="contentless-pinned-open"
          behavior="toggleable"
          open={false}
          withContent={false}
        />,
      )
      expect(completions).toEqual([false])
    } finally {
      vi.useRealTimers()
    }
  })

  it("routes NavbarHandle imperative actions through mounted providers with cancelable onOpenChange, focus restoration, minimize/expand/reveal at y=0, LIFO precedence with deduplicated warning, non-top isolation, detach rollback, and subscribe/unsubscribe", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const root = createTestRoot()
    const handle = createNavbarHandle()
    const notifications: NavbarHandleSnapshot[] = []
    const unsubscribe = handle.subscribe(() => {
      notifications.push(handle.getSnapshot())
    })

    let vetoNextA = false
    const openChangesA: Array<{
      readonly nextOpen: boolean
      readonly reason: NavbarOpenChangeReason
      readonly trigger: HTMLElement | null | undefined
    }> = []
    let actionsA: NavbarActionsContextValue | null = null

    function ActionsCaptureA() {
      actionsA = useNavbarActions()
      return null
    }

    function MountedHandleHarness({
      mountA,
      mountB,
    }: {
      readonly mountA: boolean
      readonly mountB: boolean
    }) {
      return (
        <div>
          <button type="button" data-testid="ext-trigger">
            External trigger
          </button>
          {mountA ? (
            <NavbarProvider
              id="navbar-a"
              edge="bottom"
              behavior="toggleable"
              scrollBehavior="minimizable"
              defaultOpen={false}
              handle={handle}
              onOpenChange={(nextOpen, details) => {
                if (vetoNextA) {
                  details.cancel()
                }
                openChangesA.push({
                  nextOpen,
                  reason: details.reason,
                  trigger: details.trigger,
                })
              }}
            >
              <ActionsCaptureA />
              <Navbar data-testid="nav-a" aria-label="Primary bottom bar">
                <NavbarContent>
                  <button type="button" data-testid="nav-a-inner-btn">
                    Inner action
                  </button>
                </NavbarContent>
              </Navbar>
            </NavbarProvider>
          ) : null}
          {mountB ? (
            <NavbarProvider
              id="navbar-b"
              edge="bottom"
              behavior="minimizable"
              handle={handle}
            >
              <Navbar data-testid="nav-b" aria-label="Secondary bottom bar">
                <NavbarContent>Secondary</NavbarContent>
              </Navbar>
            </NavbarProvider>
          ) : null}
        </div>
      )
    }

    root.render(<MountedHandleHarness mountA mountB={false} />)
    const extTrigger = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="ext-trigger"]',
    )!
    const navA = root.container.querySelector<HTMLElement>(
      '[data-testid="nav-a"]',
    )!
    const innerBtnA = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="nav-a-inner-btn"]',
    )!

    expect(warnSpy).not.toHaveBeenCalled()
    expect(handle.getSnapshot()).toEqual({
      open: false,
      toggleable: true,
      barId: "navbar-a",
      attached: true,
    })

    // 1. Cancelable onOpenChange veto blocks imperative open and preserves trigger + reason
    vetoNextA = true
    act(() => {
      handle.open(extTrigger)
    })
    expect(handle.isOpen).toBe(false)
    expect(openChangesA).toEqual([
      {
        nextOpen: true,
        reason: "imperative-action",
        trigger: extTrigger,
      },
    ])

    // 2. Non-vetoed open -> focus inside -> close({ restoreFocus: true }) restores focus to trigger
    vetoNextA = false
    act(() => {
      handle.open(extTrigger)
    })
    expect(handle.isOpen).toBe(true)
    expect(navA.hasAttribute("data-open")).toBe(true)

    act(() => {
      innerBtnA.focus()
    })
    expect(document.activeElement).toBe(innerBtnA)

    act(() => {
      handle.close({ restoreFocus: true })
    })
    expect(handle.isOpen).toBe(false)
    expect(document.activeElement).toBe(extTrigger)
    expect(openChangesA[2]).toEqual({
      nextOpen: false,
      reason: "imperative-action",
      trigger: undefined,
    })

    // 3. handle.toggle(trigger) passes trigger on both open and close
    act(() => {
      handle.toggle(extTrigger)
    })
    expect(handle.isOpen).toBe(true)
    expect(openChangesA[3]).toEqual({
      nextOpen: true,
      reason: "imperative-action",
      trigger: extTrigger,
    })

    // 4. handle.minimize() / expand() / reveal() operate cleanly at y = 0
    act(() => {
      handle.minimize()
    })
    expect(navA.hasAttribute("data-minimized")).toBe(true)
    act(() => {
      handle.expand()
    })
    expect(navA.hasAttribute("data-minimized")).toBe(false)
    act(() => {
      handle.minimize()
    })
    expect(navA.hasAttribute("data-minimized")).toBe(true)
    act(() => {
      handle.reveal()
    })
    expect(navA.hasAttribute("data-minimized")).toBe(false)

    act(() => {
      handle.toggle(extTrigger)
    })
    expect(handle.isOpen).toBe(false)
    expect(openChangesA[4]).toEqual({
      nextOpen: false,
      reason: "imperative-action",
      trigger: extTrigger,
    })

    // 5. Second mounted provider emits deduplicated warning & takes LIFO precedence
    root.render(<MountedHandleHarness mountA mountB />)
    const navB = root.container.querySelector<HTMLElement>(
      '[data-testid="nav-b"]',
    )!
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(handle.getSnapshot()).toEqual({
      open: true,
      toggleable: false,
      barId: "navbar-b",
      attached: true,
    })

    // Non-top provider A state change must NOT overwrite top provider B snapshot
    act(() => {
      actionsA?.open(extTrigger)
    })
    expect(navA.hasAttribute("data-open")).toBe(true)
    expect(handle.getSnapshot()).toEqual({
      open: true,
      toggleable: false,
      barId: "navbar-b",
      attached: true,
    })

    // Imperative calls route exclusively to top provider B
    act(() => {
      handle.minimize()
    })
    expect(navB.hasAttribute("data-minimized")).toBe(true)
    expect(navA.hasAttribute("data-minimized")).toBe(false)
    act(() => {
      handle.reveal()
    })
    expect(navB.hasAttribute("data-minimized")).toBe(false)

    // Detaching top provider B rolls snapshot back to provider A's live state
    root.render(<MountedHandleHarness mountA mountB={false} />)
    expect(handle.getSnapshot()).toEqual({
      open: true,
      toggleable: true,
      barId: "navbar-a",
      attached: true,
    })

    // Re-mounting provider B does not emit a duplicate warning
    root.render(<MountedHandleHarness mountA mountB />)
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Full detach restores unattached snapshot
    root.render(<MountedHandleHarness mountA={false} mountB={false} />)
    expect(handle.getSnapshot()).toEqual({
      open: false,
      toggleable: false,
      barId: null,
      attached: false,
    })

    const countBeforeUnsubscribe = notifications.length
    expect(countBeforeUnsubscribe).toBeGreaterThan(0)
    unsubscribe()
    root.render(<MountedHandleHarness mountA mountB={false} />)
    expect(notifications.length).toBe(countBeforeUnsubscribe)
  })

  it("synchronizes --navbar-scrollport-height across conditional <Navbar> mount/unmount, render tag swaps, and inline ref churn without tearing down ResizeObserver", async () => {
    let observeCalls = 0
    let disconnectCalls = 0
    const activeCallbacks = new Set<ResizeObserverCallback>()

    class FakeResizeObserver {
      readonly #cb: ResizeObserverCallback
      constructor(cb: ResizeObserverCallback) {
        this.#cb = cb
      }
      observe(): void {
        observeCalls += 1
        activeCallbacks.add(this.#cb)
      }
      unobserve(): void {}
      disconnect(): void {
        disconnectCalls += 1
        activeCallbacks.delete(this.#cb)
      }
    }

    vi.stubGlobal("ResizeObserver", FakeResizeObserver)

    const root = createTestRoot()
    let scrollerClientHeight = 480
    const observedRefs: Array<HTMLElement | null> = []

    let setShowNav!: (next: boolean) => void
    let setTick!: (next: number) => void
    let setUseSection!: (next: boolean) => void

    function ConditionalNavChild() {
      const [showNav, setShowNavState] = useState(false)
      const [tick, setTickState] = useState(0)
      const [useSection, setUseSectionState] = useState(false)
      setShowNav = setShowNavState
      setTick = setTickState
      setUseSection = setUseSectionState

      if (!showNav) {
        return null
      }
      return (
        <Navbar
          data-testid="sp-nav"
          data-tick={tick}
          aria-label="Scrollport rail"
          render={useSection ? <section /> : undefined}
          ref={(node) => {
            observedRefs.push(node)
          }}
        >
          <NavbarContent>Rail</NavbarContent>
        </Navbar>
      )
    }

    function ScrollportHarness() {
      const containerRef = useRef<HTMLDivElement | null>(null)
      return (
        <div
          ref={(el) => {
            containerRef.current = el
            if (el !== null) {
              Object.defineProperty(el, "clientHeight", {
                configurable: true,
                get: () => scrollerClientHeight,
              })
            }
          }}
          data-testid="sp-scroller"
        >
          <NavbarProvider
            edge="left"
            flow="overlay"
            chrome="pill"
            container={containerRef}
            safeArea={false}
          >
            <NavbarLayout>
              <ConditionalNavChild />
              <NavbarInset>Main</NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </div>
      )
    }

    root.render(<ScrollportHarness />)
    expect(observeCalls).toBe(0)
    expect(disconnectCalls).toBe(0)

    // 1. Conditional <Navbar> mount inside long-lived <NavbarProvider> syncs immediately
    act(() => {
      setShowNav(true)
    })
    await flushMicrotasks()
    const navEl = root.container.querySelector<HTMLElement>(
      '[data-testid="sp-nav"]',
    )!
    expect(navEl.tagName).toBe("NAV")
    expect(navEl.style.getPropertyValue("--navbar-scrollport-height")).toBe(
      "480px",
    )
    expect(observeCalls).toBe(1)
    expect(disconnectCalls).toBe(0)

    // 2. ResizeObserver updates --navbar-scrollport-height
    scrollerClientHeight = 640
    for (const cb of activeCallbacks) {
      cb([], {} as ResizeObserver)
    }
    expect(navEl.style.getPropertyValue("--navbar-scrollport-height")).toBe(
      "640px",
    )

    // 3. Inline ref churn (null -> sameEl) must NOT tear down or recreate ResizeObserver
    observedRefs.length = 0
    act(() => {
      setTick(1)
    })
    await flushMicrotasks()
    expect(observedRefs).toEqual([null, navEl])
    expect(observeCalls).toBe(1)
    expect(disconnectCalls).toBe(0)
    expect(navEl.style.getPropertyValue("--navbar-scrollport-height")).toBe(
      "640px",
    )

    // 4. render tag swap (<nav> -> <section>) cleanly moves observer & CSS var to the new element
    act(() => {
      setUseSection(true)
    })
    await flushMicrotasks()
    const sectionEl = root.container.querySelector<HTMLElement>(
      '[data-testid="sp-nav"]',
    )!
    expect(sectionEl.tagName).toBe("SECTION")
    expect(sectionEl).not.toBe(navEl)
    expect(navEl.style.getPropertyValue("--navbar-scrollport-height")).toBe("")
    expect(sectionEl.style.getPropertyValue("--navbar-scrollport-height")).toBe(
      "640px",
    )
    expect(disconnectCalls).toBe(1)
    expect(observeCalls).toBe(2)

    // 5. Conditional <Navbar> unmount tears down ResizeObserver & removes CSS var while provider stays mounted
    act(() => {
      setShowNav(false)
    })
    await flushMicrotasks()
    expect(disconnectCalls).toBe(2)
    expect(sectionEl.style.getPropertyValue("--navbar-scrollport-height")).toBe(
      "",
    )
    expect(activeCallbacks.size).toBe(0)
  })

  it("isolates ambient <NavbarTrigger> and <NavbarClose> from layout, parent-offset, density, railMode, and scroll updates", () => {
    const root = createTestRoot()
    const handle = createNavbarHandle()
    let triggerRenders = 0
    let closeRenders = 0

    const IsolatedControls = memo(function IsolatedControls() {
      return (
        <>
          <Profiler
            id="ambient-trigger"
            onRender={() => {
              triggerRenders += 1
            }}
          >
            <NavbarTrigger data-testid="iso-trigger">Toggle</NavbarTrigger>
          </Profiler>
          <Profiler
            id="ambient-close"
            onRender={() => {
              closeRenders += 1
            }}
          >
            <NavbarClose data-testid="iso-close">Close</NavbarClose>
          </Profiler>
        </>
      )
    })

    function IsolationHarness({
      outerDensity,
      edge,
      density,
      railMode,
      retractionLocked,
      barId,
    }: {
      readonly outerDensity: BarDensity
      readonly edge: "left" | "right"
      readonly density: BarDensity
      readonly railMode: BarRailMode
      readonly retractionLocked: boolean
      readonly barId?: string | undefined
    }) {
      return (
        <NavbarProvider edge="top" density={outerDensity} safeArea={false}>
          <NavbarProvider
            edge={edge}
            behavior="toggleable"
            defaultOpen
            density={density}
            railMode={railMode}
            retractionLocked={retractionLocked}
            handle={handle}
            safeArea={false}
          >
            <IsolatedControls />
            <Navbar id={barId} aria-label="Isolated toggleable rail">
              <NavbarContent>Body</NavbarContent>
            </Navbar>
          </NavbarProvider>
        </NavbarProvider>
      )
    }

    root.render(
      <IsolationHarness
        outerDensity="md"
        edge="left"
        density="md"
        railMode="collapsed"
        retractionLocked={false}
      />,
    )
    expect(triggerRenders).toBe(1)
    expect(closeRenders).toBe(1)

    // Layout, parent-offset, density, railMode, and retractionLocked updates must cause ZERO re-renders
    root.render(
      <IsolationHarness
        outerDensity="lg"
        edge="right"
        density="sm"
        railMode="expanded"
        retractionLocked
      />,
    )
    expect(triggerRenders).toBe(1)
    expect(closeRenders).toBe(1)

    // Disclosure open transition DOES re-render ambient controls
    act(() => {
      handle.close()
    })
    expect(triggerRenders).toBe(2)
    expect(closeRenders).toBe(2)
    const trigger = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="iso-trigger"]',
    )!
    const close = root.container.querySelector<HTMLButtonElement>(
      '[data-testid="iso-close"]',
    )!
    expect(trigger.getAttribute("aria-expanded")).toBe("false")
    expect(trigger.hasAttribute("data-closed")).toBe(true)

    // Explicit Navbar id change propagates barId to aria-controls on both controls
    root.render(
      <IsolationHarness
        outerDensity="lg"
        edge="right"
        density="sm"
        railMode="expanded"
        retractionLocked
        barId="custom-iso-bar"
      />,
    )
    expect(trigger.getAttribute("aria-controls")).toBe("custom-iso-bar")
    expect(close.getAttribute("aria-controls")).toBe("custom-iso-bar")
  })

  it("flushes onOpenChangeComplete when a toggleable bar closes while already hidden by OSK and avoids premature flush on unrelated re-renders", async () => {
    vi.useFakeTimers()
    const { emitVisualViewportResize, restore } = installVisualViewport()

    try {
      const root = createTestRoot()
      const handle = createNavbarHandle()
      const completions: boolean[] = []

      function OskCompletionHarness({
        retractionLocked = false,
      }: {
        readonly retractionLocked?: boolean
      }) {
        return (
          <div>
            <input
              type="text"
              aria-label="External field"
              data-testid="osk-external-input"
            />
            <NavbarProvider
              edge="bottom"
              behavior="toggleable"
              keyboardBehavior="hide"
              defaultOpen
              retractionLocked={retractionLocked}
              handle={handle}
              onOpenChangeComplete={(settled) => {
                completions.push(settled)
              }}
            >
              <Navbar data-testid="osk-nav" aria-label="Bottom toggleable">
                <NavbarContent data-testid="osk-content">Body</NavbarContent>
              </Navbar>
            </NavbarProvider>
          </div>
        )
      }

      root.render(<OskCompletionHarness />)
      const externalInput = root.container.querySelector<HTMLInputElement>(
        '[data-testid="osk-external-input"]',
      )!
      const nav = root.container.querySelector<HTMLElement>(
        '[data-testid="osk-nav"]',
      )!

      // 1. Open OSK and focus external input -> bar is already hidden while open=true
      emitVisualViewportResize(280)
      act(() => {
        externalInput.focus()
      })
      await flushMicrotasks()
      act(() => {
        vi.runAllTimers()
      })
      expect(nav.hasAttribute("data-hidden")).toBe(true)
      expect(completions).toEqual([])

      // 2. Closing while hidden stays true -> true flushes onOpenChangeComplete(false) cleanly
      act(() => {
        handle.close()
      })
      expect(completions).toEqual([false])

      // 3. Reopening while still OSK-hidden (hidden stays true -> true) flushes onOpenChangeComplete(true)
      act(() => {
        handle.open()
      })
      expect(completions).toEqual([false, true])

      // 4. Close OSK so bar becomes visible and settles, then initiate animated close and trigger unrelated
      //    re-render before transition timers settle -> must NOT fire onOpenChangeComplete twice or prematurely.
      emitVisualViewportResize(0)
      await flushMicrotasks()
      act(() => {
        vi.runAllTimers()
      })
      expect(nav.hasAttribute("data-hidden")).toBe(false)

      completions.length = 0
      act(() => {
        handle.close()
      })
      root.render(<OskCompletionHarness retractionLocked />)
      expect(completions).toEqual([])

      act(() => {
        vi.runAllTimers()
      })
      expect(completions).toEqual([false])
    } finally {
      vi.useRealTimers()
      restore()
    }
  })

  it("keeps NavbarLayoutContext snapshot referentially stable across fresh inline safeArea object literals with identical booleans", () => {
    const root = createTestRoot()
    const seenLayouts: NavbarLayoutContextValue[] = []

    function LayoutProbe() {
      seenLayouts.push(useNavbarLayout())
      return null
    }

    function Harness({
      tick,
      top = true,
    }: {
      readonly tick: number
      readonly top?: boolean
    }) {
      return (
        <div data-tick={tick}>
          <NavbarProvider safeArea={{ top }}>
            <LayoutProbe />
          </NavbarProvider>
        </div>
      )
    }

    root.render(<Harness tick={0} top={true} />)
    root.render(<Harness tick={1} top={true} />)
    expect(seenLayouts).toHaveLength(2)
    expect(Object.is(seenLayouts[1], seenLayouts[0])).toBe(true)
    expect(Object.is(seenLayouts[1]?.safeArea, seenLayouts[0]?.safeArea)).toBe(
      true,
    )

    // Changing a safeArea boolean produces an updated snapshot
    root.render(<Harness tick={2} top={false} />)
    expect(seenLayouts).toHaveLength(3)
    expect(Object.is(seenLayouts[2], seenLayouts[1])).toBe(false)
    expect(seenLayouts[2]?.safeArea.top).toBe(false)
  })
})
