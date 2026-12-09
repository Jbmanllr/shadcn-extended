import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { compile } from "tailwindcss"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  getBarBackdropClasses,
  getNavbarTrackLayoutClasses,
} from "@/components/ui/navbar-backdrop"
import {
  parseTransformTransitionMs,
  useBarHidingLifecycle,
} from "@/lib/bar-hiding"
import type { EdgeDirection } from "@/lib/responsive-config"

describe("bar-backdrop double-layer class generator", () => {
  it("keeps constant backdrop-blur-md when tierUsesGlass is true and transitions opacity only", () => {
    const transparentAtTop = getBarBackdropClasses({
      edge: "top",
      chrome: "full",
      fill: "transparent",
      border: "none",
      shadow: "none",
      tierUsesGlass: true,
      radiusClass: "rounded-none",
    })

    expect(transparentAtTop.backdropClassName).toContain("backdrop-blur-md")
    expect(transparentAtTop.backdropClassName).toContain("opacity-0")
    expect(transparentAtTop.backdropClassName).toContain(
      "motion-safe:transition-opacity",
    )
    expect(transparentAtTop.backdropClassName).not.toContain("transition-all")
    expect(transparentAtTop.backdropClassName).not.toContain("scaleX")
    expect(transparentAtTop.backdropClassName).not.toContain("scaleY")

    const glassScrolled = getBarBackdropClasses({
      edge: "top",
      chrome: "pill",
      fill: "glass",
      border: "hairline",
      shadow: "md",
      tierUsesGlass: true,
      radiusClass: "rounded-(--navbar-pill-radius)",
    })

    expect(glassScrolled.backdropClassName).toContain("backdrop-blur-md")
    expect(glassScrolled.backdropClassName).toContain("opacity-100")
    expect(glassScrolled.backdropClassName).toContain("bg-background/80")
    expect(glassScrolled.hasFrameDecoration).toBe(true)
    expect(glassScrolled.frameClassName).toContain("border border-border/60")
    expect(glassScrolled.frameClassName).toContain("shadow-md")
  })

  it("includes all four accessibility media queries (reduced-motion, contrast-more, reduced-transparency, forced-colors)", () => {
    const glassPill = getBarBackdropClasses({
      edge: "bottom",
      chrome: "pill",
      fill: "glass",
      border: "hairline",
      shadow: "sm",
      tierUsesGlass: true,
      radiusClass: "rounded-(--navbar-pill-radius)",
    })

    expect(glassPill.backdropClassName).toContain(
      "motion-reduce:transition-none",
    )
    expect(glassPill.backdropClassName).toContain("contrast-more:bg-background")
    expect(glassPill.backdropClassName).toContain(
      "contrast-more:backdrop-blur-none",
    )
    expect(glassPill.backdropClassName).toContain(
      "[@media(prefers-reduced-transparency:reduce)]:bg-background",
    )
    expect(glassPill.backdropClassName).toContain(
      "[@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none",
    )
    expect(glassPill.backdropClassName).toContain(
      "forced-colors:backdrop-blur-none",
    )

    expect(glassPill.frameClassName).toContain("contrast-more:border-border")
    expect(glassPill.frameClassName).toContain(
      "forced-colors:border forced-colors:border-transparent",
    )
  })

  it("emits inward physical hairline borders on chrome='full' across all 4 edges and 4-sided borders on pill/contained", () => {
    const expectedFullBorders: Readonly<Record<EdgeDirection, string>> = {
      top: "border-b",
      bottom: "border-t",
      left: "border-r",
      right: "border-l",
    }

    for (const [edge, expectedBorder] of Object.entries(
      expectedFullBorders,
    ) as [EdgeDirection, string][]) {
      const full = getBarBackdropClasses({
        edge,
        chrome: "full",
        fill: "solid",
        border: "hairline",
        shadow: "none",
        tierUsesGlass: false,
        radiusClass: "rounded-none",
      })
      expect(full.backdropClassName).not.toContain("backdrop-blur")
      expect(full.backdropClassName).toContain("bg-background")
      expect(full.hasFrameDecoration).toBe(true)
      expect(full.frameClassName).toContain(
        `${expectedBorder} border-border/60`,
      )
      expect(full.frameClassName).not.toContain(
        "forced-colors:border-transparent",
      )
    }

    const contained = getBarBackdropClasses({
      edge: "top",
      chrome: "contained",
      fill: "solid",
      border: "hairline",
      shadow: "none",
      tierUsesGlass: false,
      radiusClass: "rounded-xl",
    })
    expect(contained.frameClassName).toContain("border border-border/60")
    expect(contained.frameClassName).toContain(
      "forced-colors:border forced-colors:border-transparent",
    )
  })
})

describe("bar-hiding transition duration parser", () => {
  it("parses transform duration + delay across single and multi-property transition lists", () => {
    expect(
      parseTransformTransitionMs({
        transitionProperty: "max-width, border-radius, height, transform",
        transitionDuration: "0.3s, 0.3s, 0.3s, 0.25s",
        transitionDelay: "0s, 0s, 0s, 50ms",
      }),
    ).toBe(300)

    expect(
      parseTransformTransitionMs({
        transitionProperty: "width, max-height, border-radius, transform",
        transitionDuration: "300ms",
        transitionDelay: "0s",
      }),
    ).toBe(300)

    expect(
      parseTransformTransitionMs({
        transitionProperty: "none",
        transitionDuration: "0.3s",
        transitionDelay: "0s",
      }),
    ).toBe(0)

    expect(
      parseTransformTransitionMs({
        transitionProperty: "opacity",
        transitionDuration: "0.2s",
        transitionDelay: "0s",
      }),
    ).toBe(0)

    expect(
      parseTransformTransitionMs({
        transitionProperty: "transform",
        transitionDuration: "0s",
        transitionDelay: "0s",
      }),
    ).toBe(0)
  })
})

describe("bar-backdrop horizontal pill grid track morphing", () => {
  it("keeps grid track at minmax(0,1fr) when chrome='pill' has no horizontal sibling accessories so max-width transitions smoothly in both directions", () => {
    const safeArea = { top: true, bottom: true, left: true, right: true }
    const fullClasses = getNavbarTrackLayoutClasses(
      {
        edge: "top",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "full",
      false,
      true,
    )
    const pillClasses = getNavbarTrackLayoutClasses(
      {
        edge: "top",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      true,
    )

    // Unconditional grid track stays minmax(0,1fr) without snapping px-(--navbar-pill-gutter)
    expect(fullClasses).toContain("grid-cols-[auto_minmax(0,1fr)_0px_auto]")
    const pillTokens = pillClasses.split(/\s+/)
    expect(pillTokens).toContain(
      "[:where(&)]:grid-cols-[auto_minmax(0,1fr)_0px_auto]",
    )
    expect(pillTokens).not.toContain("grid-cols-[auto_minmax(0,1fr)_0px_auto]")
    expect(pillTokens).not.toContain(
      "grid-cols-[auto_minmax(0,var(--navbar-pill-max-width))_0px_auto]",
    )
    expect(pillTokens).not.toContain("px-(--navbar-pill-gutter)")
    // Horizontal sibling accessories engage paired pill-hugging track sizing via
    // a compact 4-clause pure-CSS zero-specificity `:where(&:has(...:is(...)))`
    // variant (0 SSR CLS, no JS ref callback, and consumer `cn()` utilities win).
    const horizontalAccessoryVariant =
      "[:where(&:has(>[data-slot=navbar-accessory]:is([data-placement=leading],[data-placement=trailing])))]"
    expect(pillTokens).toContain(
      `${horizontalAccessoryVariant}:px-(--navbar-pill-gutter)`,
    )
    expect(pillTokens).toContain(`${horizontalAccessoryVariant}:justify-center`)
    expect(pillTokens).toContain(
      `${horizontalAccessoryVariant}:grid-cols-[auto_minmax(0,var(--navbar-pill-max-width))_0px_auto]`,
    )
    expect(pillTokens).toContain(
      `${horizontalAccessoryVariant}:[--navbar-pill-content-gutter:0px]`,
    )
    expect(pillClasses).not.toContain("data-[has-horizontal-accessory]")
    expect(pillClasses).not.toContain(
      "has-[>[data-slot=navbar-accessory][data-placement=",
    )

    const bottomPillClasses = getNavbarTrackLayoutClasses(
      {
        edge: "bottom",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      true,
    )
    expect(bottomPillClasses.split(/\s+/)).toContain(
      `${horizontalAccessoryVariant}:grid-cols-[auto_minmax(0,var(--navbar-pill-max-width))_0px_auto]`,
    )

    const bottomMinimizedClasses = getNavbarTrackLayoutClasses(
      {
        edge: "bottom",
        behavior: "minimizable",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      true,
      true,
    )
    expect(bottomMinimizedClasses).toContain(
      "has-[>[data-slot=navbar-accessory]]:grid-cols-[auto_auto_auto_auto]",
    )
    expect(bottomMinimizedClasses).toContain(
      "has-[>[data-slot=navbar-accessory]]:px-(--navbar-pill-gutter)",
    )
    expect(bottomMinimizedClasses).toContain(
      "has-[>[data-slot=navbar-accessory]]:justify-center",
    )
    expect(bottomMinimizedClasses).toContain(
      "has-[>[data-slot=navbar-accessory]]:[--navbar-pill-content-gutter:0px]",
    )
  })

  it("compiles horizontal pill accessory grid rules at (0,0,0) specificity in deterministic Tailwind v4 cascade order below consumer utilities", async () => {
    const safeArea = { top: false, bottom: false, left: false, right: false }
    const pillTokens = getNavbarTrackLayoutClasses(
      {
        edge: "bottom",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      true,
    ).split(/\s+/)
    const consumerOverrides = [
      "px-6",
      "justify-between",
      "grid-cols-2",
      "[--navbar-pill-content-gutter:12px]",
    ]
    const compiler = await compile(
      "@theme { --spacing: 0.25rem; } @tailwind utilities;",
    )
    const forwardCss = compiler.build([...pillTokens, ...consumerOverrides])
    const reversedCss = compiler.build(
      [...pillTokens, ...consumerOverrides].reverse(),
    )

    for (const css of [forwardCss, reversedCss]) {
      const baseGridMatch =
        /:where\([^{]*grid-cols-\\\[auto_minmax\\\(0\\,1fr\\\)_0px_auto\\\]\)\s*\{/.exec(
          css,
        )
      const accessoryGridMatch =
        /:where\([^{]*grid-cols-\\\[auto_minmax\\\(0\\,var\\\(--navbar-pill-max-width\\\)\\\)_0px_auto\\\]:has\(\s*>\s*\[data-slot=navbar-accessory\]:is\(\[data-placement=leading\],\s*\[data-placement=trailing\]\)\)\)\s*\{/.exec(
          css,
        )
      expect(baseGridMatch).not.toBeNull()
      expect(accessoryGridMatch).not.toBeNull()
      expect(accessoryGridMatch!.index).toBeGreaterThan(baseGridMatch!.index)

      // All four accessory overrides are wrapped in :where(...) => (0,0,0) specificity
      expect(css).toMatch(
        /:where\([^{]*px-\\\(--navbar-pill-gutter\\\):has\([^)]*:is\(\[data-placement=leading\],\s*\[data-placement=trailing\]\)\)\)\s*\{/,
      )
      expect(css).toMatch(
        /:where\([^{]*justify-center:has\([^)]*:is\(\[data-placement=leading\],\s*\[data-placement=trailing\]\)\)\)\s*\{/,
      )
      expect(css).toMatch(
        /:where\([^{]*--navbar-pill-content-gutter\\:0px\\\]:has\([^)]*:is\(\[data-placement=leading\],\s*\[data-placement=trailing\]\)\)\)\s*\{/,
      )

      // Consumer single-class overrides stay at (0,1,0) specificity outside :where(...)
      expect(css).toMatch(/^\.px-6\s*\{/m)
      expect(css).toMatch(/^\.justify-between\s*\{/m)
      expect(css).toMatch(/^\.grid-cols-2\s*\{/m)
      expect(css).toMatch(
        /^\.\\\[--navbar-pill-content-gutter\\:12px\\\]\s*\{/m,
      )
    }
  })

  it("emits static Tailwind v4 safe-area track-width utilities on inline left and right rails", () => {
    const safeArea = { top: true, bottom: true, left: true, right: true }
    const leftRail = getNavbarTrackLayoutClasses(
      {
        edge: "left",
        behavior: "pinned",
        flow: "inline",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "full",
      false,
      true,
    )
    const rightRail = getNavbarTrackLayoutClasses(
      {
        edge: "right",
        behavior: "pinned",
        flow: "inline",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "full",
      false,
      true,
    )
    expect(leftRail).toContain(
      "w-[calc(var(--navbar-track-width)+var(--navbar-safe-area-left))]",
    )
    expect(rightRail).toContain(
      "w-[calc(var(--navbar-track-width)+var(--navbar-safe-area-right))]",
    )
  })

  it("mirrors lateral inline and overlay track grid/justify classes in RTL so edge='left' and edge='right' stay on their physical edges", async () => {
    const safeArea = { top: false, bottom: false, left: false, right: false }

    const leftInline = getNavbarTrackLayoutClasses(
      {
        edge: "left",
        behavior: "pinned",
        flow: "inline",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "full",
      false,
      true,
    )
    const rightInline = getNavbarTrackLayoutClasses(
      {
        edge: "right",
        behavior: "pinned",
        flow: "inline",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "full",
      false,
      true,
    )

    expect(leftInline).toContain("col-start-1 row-start-1 rtl:col-start-2")
    expect(rightInline).toContain("col-start-2 row-start-1 rtl:col-start-1")

    const leftCustomOverlay = getNavbarTrackLayoutClasses(
      {
        edge: "left",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: true,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      true,
    )
    const rightCustomOverlay = getNavbarTrackLayoutClasses(
      {
        edge: "right",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: true,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      true,
    )

    expect(leftCustomOverlay).toContain("justify-self-start")
    expect(leftCustomOverlay).toContain("rtl:justify-self-end")
    expect(leftCustomOverlay).toContain("justify-start")
    expect(leftCustomOverlay).toContain("rtl:justify-end")

    expect(rightCustomOverlay).toContain("justify-self-end")
    expect(rightCustomOverlay).toContain("rtl:justify-self-start")
    expect(rightCustomOverlay).toContain("justify-end")
    expect(rightCustomOverlay).toContain("rtl:justify-start")

    const leftFixedOverlay = getNavbarTrackLayoutClasses(
      {
        edge: "left",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      false,
    )
    const rightFixedOverlay = getNavbarTrackLayoutClasses(
      {
        edge: "right",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      false,
    )

    expect(leftFixedOverlay).toContain("justify-start")
    expect(leftFixedOverlay).toContain("rtl:justify-end")
    expect(rightFixedOverlay).toContain("justify-end")
    expect(rightFixedOverlay).toContain("rtl:justify-start")

    // Verify Tailwind v4 emits rtl:* override rules after their LTR counterparts
    const compiler = await compile("@tailwind utilities;")
    const css = compiler.build([
      "grid-cols-[auto_minmax(0,1fr)]",
      "rtl:grid-cols-[minmax(0,1fr)_auto]",
      "col-start-1",
      "rtl:col-start-2",
      "justify-start",
      "rtl:justify-end",
      "justify-self-start",
      "rtl:justify-self-end",
    ])
    expect(css.indexOf("rtl\\:grid-cols-")).toBeGreaterThan(
      css.indexOf(".grid-cols-"),
    )
    expect(css.indexOf("rtl\\:col-start-2")).toBeGreaterThan(
      css.indexOf(".col-start-1"),
    )
    expect(css.indexOf("rtl\\:justify-end")).toBeGreaterThan(
      css.indexOf(".justify-start"),
    )
    expect(css.indexOf("rtl\\:justify-self-end")).toBeGreaterThan(
      css.indexOf(".justify-self-start"),
    )
  })
})

describe("bar-hiding exit transition watcher (F31)", () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = undefined
  })

  function installFakeBarHidingEnv(
    computedStyle: Pick<
      CSSStyleDeclaration,
      "transitionProperty" | "transitionDuration" | "transitionDelay"
    >,
  ) {
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const fakeDoc = {
      nodeType: 9,
      activeElement: null,
      addEventListener() {},
      removeEventListener() {},
      createElement: () => ({
        nodeType: 1,
        addEventListener() {},
        removeEventListener() {},
      }),
    }
    const fakeWin = {
      document: fakeDoc,
      HTMLIFrameElement: class {},
      addEventListener() {},
      removeEventListener() {},
      matchMedia: () => ({
        matches: false,
        media: "(prefers-reduced-motion: reduce)",
        addEventListener() {},
        removeEventListener() {},
        removeListener() {},
      }),
      getComputedStyle: () => computedStyle,
      requestAnimationFrame(cb: FrameRequestCallback): number {
        const id = nextRafId++
        rafQueue.set(id, cb)
        return id
      },
      cancelAnimationFrame(id: number): void {
        rafQueue.delete(id)
      },
    }
    ;(fakeDoc as { defaultView?: unknown }).defaultView = fakeWin
    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("document", fakeDoc)
    vi.stubGlobal("requestAnimationFrame", fakeWin.requestAnimationFrame)
    vi.stubGlobal("cancelAnimationFrame", fakeWin.cancelAnimationFrame)

    const rootContainer = {
      nodeType: 1,
      tagName: "DIV",
      namespaceURI: "http://www.w3.org/1999/xhtml",
      ownerDocument: fakeDoc,
      firstChild: null,
      childNodes: [],
      addEventListener() {},
      removeEventListener() {},
      appendChild() {},
      removeChild() {},
    } as unknown as HTMLElement

    return {
      rootContainer,
      flushRaf() {
        const batch = [...rafQueue.entries()]
        rafQueue.clear()
        for (const [, cb] of batch) {
          cb(0)
        }
      },
    }
  }

  it("allows active finite WAAPI transform exit transitions longer than 1,200 ms to complete without premature truncation", async () => {
    vi.useFakeTimers()
    const env = installFakeBarHidingEnv({
      transitionProperty: "transform",
      transitionDuration: "2s",
      transitionDelay: "0s",
    })

    let resolveAnim: (() => void) | null = null
    let animRunning = true
    const fakeAnim = {
      pending: false,
      get playState() {
        return animRunning ? "running" : "finished"
      },
      transitionProperty: "transform",
      effect: {
        getTiming: () => ({ duration: 2000, iterations: 1 }),
      },
      finished: new Promise<void>((resolve) => {
        resolveAnim = resolve
      }),
    }
    const barEl = {
      offsetWidth: 400,
      getAnimations: () => (animRunning ? [fakeAnim] : []),
      addEventListener() {},
      removeEventListener() {},
    } as unknown as HTMLElement

    const elementRef = { current: barEl }
    const completions: boolean[] = []
    const latestState: {
      current: ReturnType<typeof useBarHidingLifecycle> | null
    } = { current: null }

    function Probe({ hidden }: { readonly hidden: boolean }) {
      latestState.current = useBarHidingLifecycle({
        hidden,
        elementRef,
        onTransitionComplete: (h) => completions.push(h),
      })
      return null
    }

    const root = createRoot(env.rootContainer)
    try {
      await act(async () => {
        root.render(createElement(Probe, { hidden: false }))
      })
      expect(latestState.current).toEqual({
        domHidden: false,
        startingStyle: false,
        endingStyle: false,
      })

      await act(async () => {
        root.render(createElement(Probe, { hidden: true }))
      })
      expect(latestState.current).toEqual({
        domHidden: false,
        startingStyle: false,
        endingStyle: true,
      })

      // Flush both rAFs so WAAPI animation watcher attaches to the running 2,000ms transition.
      await act(async () => {
        env.flushRaf()
        env.flushRaf()
      })

      // At 1,300ms (past the legacy 1,200ms hard cap), exit must STILL be animating.
      await act(async () => {
        vi.advanceTimersByTime(1300)
      })
      expect(latestState.current).toEqual({
        domHidden: false,
        startingStyle: false,
        endingStyle: true,
      })
      expect(completions).toEqual([])

      // Even after 2,200ms, active finite WAAPI transition owns settlement until finished resolves.
      await act(async () => {
        vi.advanceTimersByTime(900)
      })
      expect(latestState.current?.domHidden).toBe(false)
      expect(completions).toEqual([])

      // Once WAAPI animation finishes, domHidden commits true and onTransitionComplete(true) fires.
      await act(async () => {
        animRunning = false
        resolveAnim?.()
        await Promise.resolve()
        await Promise.resolve()
      })
      expect(latestState.current).toEqual({
        domHidden: true,
        startingStyle: false,
        endingStyle: false,
      })
      expect(completions).toEqual([true])
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("honors full finite duration and propertyName='translate' in the non-WAAPI transitionend fallback", async () => {
    vi.useFakeTimers()
    const env = installFakeBarHidingEnv({
      transitionProperty: "translate",
      transitionDuration: "2s",
      transitionDelay: "0s",
    })

    const listeners = new Set<(event: unknown) => void>()
    const barEl = {
      offsetWidth: 400,
      addEventListener(type: string, cb: (event: unknown) => void) {
        if (type === "transitionend") {
          listeners.add(cb)
        }
      },
      removeEventListener(type: string, cb: (event: unknown) => void) {
        if (type === "transitionend") {
          listeners.delete(cb)
        }
      },
    } as unknown as HTMLElement

    const elementRef = { current: barEl }
    const completions: boolean[] = []
    const latestState: {
      current: ReturnType<typeof useBarHidingLifecycle> | null
    } = { current: null }

    function Probe({ hidden }: { readonly hidden: boolean }) {
      latestState.current = useBarHidingLifecycle({
        hidden,
        elementRef,
        onTransitionComplete: (h) => completions.push(h),
      })
      return null
    }

    const root = createRoot(env.rootContainer)
    try {
      await act(async () => {
        root.render(createElement(Probe, { hidden: false }))
      })
      await act(async () => {
        root.render(createElement(Probe, { hidden: true }))
      })

      // At 1,300ms (past legacy 1,200ms cap), fallback timer must NOT have fired yet.
      await act(async () => {
        vi.advanceTimersByTime(1300)
      })
      expect(latestState.current?.domHidden).toBe(false)
      expect(completions).toEqual([])

      // Dispatching transitionend for propertyName="translate" settles immediately.
      await act(async () => {
        for (const cb of [...listeners]) {
          cb({ target: barEl, propertyName: "translate" })
        }
      })
      expect(latestState.current).toEqual({
        domHidden: true,
        startingStyle: false,
        endingStyle: false,
      })
      expect(completions).toEqual([true])
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("settles via the full finite fallback timeout when non-WAAPI transitionend never fires", async () => {
    vi.useFakeTimers()
    const env = installFakeBarHidingEnv({
      transitionProperty: "transform",
      transitionDuration: "2s",
      transitionDelay: "0s",
    })

    const barEl = {
      offsetWidth: 400,
      addEventListener() {},
      removeEventListener() {},
    } as unknown as HTMLElement

    const elementRef = { current: barEl }
    const latestState: {
      current: ReturnType<typeof useBarHidingLifecycle> | null
    } = { current: null }

    function Probe({ hidden }: { readonly hidden: boolean }) {
      latestState.current = useBarHidingLifecycle({
        hidden,
        elementRef,
      })
      return null
    }

    const root = createRoot(env.rootContainer)
    try {
      await act(async () => {
        root.render(createElement(Probe, { hidden: false }))
      })
      await act(async () => {
        root.render(createElement(Probe, { hidden: true }))
      })

      await act(async () => {
        vi.advanceTimersByTime(2000)
      })
      expect(latestState.current?.domHidden).toBe(false)

      await act(async () => {
        vi.advanceTimersByTime(80)
      })
      expect(latestState.current?.domHidden).toBe(true)
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })
})
