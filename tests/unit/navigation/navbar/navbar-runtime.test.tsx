// @vitest-environment jsdom

import { act, Profiler, useRef, useState } from "react"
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
  type BarKeyboardBehavior,
  type NavbarActionsContextValue,
  type NavbarDisclosureContextValue,
  type NavbarLayoutContextValue,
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
})
