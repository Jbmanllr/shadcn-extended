import {
  Profiler,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
} from "@/components/ui/shadcn-extended/nav-indicator-classes"
import {
  useNavIndicator,
  type NavIndicatorActivePolicy,
  type NavIndicatorState,
  type NavIndicatorStore,
} from "@/hooks/use-nav-indicator"
import { runAxe } from "../../setup/axe"
import {
  dispatchTouchTap,
  emulateReducedMotion,
  nextFrames,
  parsePx,
  resetEmulation,
} from "../../setup/browser-helpers"

function getPseudoMatrix(element: HTMLElement): DOMMatrixReadOnly {
  const { transform } = getComputedStyle(element, "::before")
  return new DOMMatrixReadOnly(transform === "none" ? undefined : transform)
}

function CustomIndicatorLeaf({ store }: { readonly store: NavIndicatorStore }) {
  const state = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  )

  return (
    <div
      data-testid="custom-indicator"
      data-visible={state.visible ? "" : undefined}
      data-instant={state.instant ? "" : undefined}
      data-reason={state.reason}
      data-x={state.rect ? String(Math.round(state.rect.x)) : ""}
      data-y={state.rect ? String(Math.round(state.rect.y)) : ""}
      data-w={state.rect ? String(Math.round(state.rect.width)) : ""}
      data-h={state.rect ? String(Math.round(state.rect.height)) : ""}
      aria-hidden="true"
    />
  )
}

beforeEach(async () => {
  await page.viewport(1280, 800)
  // Park the virtual pointer in the top-left padding corner before render so a
  // prior test file's final click/hover cannot land on a newly mounted nav link.
  await userEvent.hover(document.body, { position: { x: 0, y: 0 } })
})

afterEach(async () => {
  await resetEmulation()
  await page.viewport(1280, 800)
})

describe("useNavIndicator in Chromium", () => {
  it("fades in on place with data-indicator-instant, clears instant after double rAF, glides on retarget, holds CSS vars on leave, and causes zero React re-renders", async () => {
    const events: NavIndicatorState[] = []
    let renderCount = 0

    function Demo() {
      const listRef = useRef<HTMLUListElement | null>(null)
      useNavIndicator({
        listRef,
        onIndicatorChange: (state) => {
          events.push(state)
        },
      })

      return (
        <main className="p-8">
          <button type="button" data-testid="outside">
            Outside
          </button>
          <nav aria-label="Primary" className="mt-4">
            <ul
              ref={listRef}
              data-testid="nav-list"
              className={`flex items-center gap-2 p-1 ${NAV_INDICATOR_PSEUDO_CLASS} ${NAV_INDICATOR_TRIGGER_RESET_CLASS}`}
            >
              <li className="relative">
                <a
                  href="#overview"
                  data-slot="navbar-link"
                  className="inline-flex h-9 items-center rounded-lg px-3 text-sm"
                  onClick={(event) => event.preventDefault()}
                >
                  Overview
                </a>
              </li>
              <li className="relative">
                <a
                  href="#pricing"
                  data-slot="navbar-link"
                  className="inline-flex h-9 items-center rounded-lg px-4 text-sm"
                  onClick={(event) => event.preventDefault()}
                >
                  Pricing
                </a>
              </li>
              <li className="relative">
                <a
                  href="#docs"
                  data-slot="navbar-link"
                  className="inline-flex h-9 items-center rounded-lg px-5 text-sm"
                  onClick={(event) => event.preventDefault()}
                >
                  Documentation
                </a>
              </li>
            </ul>
          </nav>
        </main>
      )
    }

    const view = await render(
      <Profiler
        id="nav-indicator-demo"
        onRender={() => {
          renderCount += 1
        }}
      >
        <Demo />
      </Profiler>,
    )
    const list = view.getByTestId("nav-list").element() as HTMLElement
    const pricingLink = view
      .getByRole("link", { name: "Pricing" })
      .element() as HTMLElement
    const docsLink = view
      .getByRole("link", { name: "Documentation" })
      .element() as HTMLElement

    expect(renderCount).toBe(1)
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(list.hasAttribute("data-indicator-instant")).toBe(false)

    // First appearance on Pricing (x > 0): snaps in place with instant = true
    await userEvent.hover(view.getByRole("link", { name: "Pricing" }))
    await expect
      .poll(() => list.hasAttribute("data-indicator-visible"))
      .toBe(true)

    const pricingRect = pricingLink.getBoundingClientRect()
    const listRect = list.getBoundingClientRect()
    const expectedPricingX =
      pricingRect.left - listRect.left - list.clientLeft + list.scrollLeft

    expect(events[0]?.visible).toBe(true)
    expect(events[0]?.instant).toBe(true)
    expect(events[0]?.reason).toBe("pointer")
    expect(events[0]?.rect?.x ?? -1).toBeCloseTo(expectedPricingX, 0)

    // After double rAF, data-indicator-instant clears and geometry transitions enable
    await expect
      .poll(() => list.hasAttribute("data-indicator-instant"))
      .toBe(false)

    const pseudoStyle = getComputedStyle(list, "::before")
    expect(pseudoStyle.transitionProperty).toContain("transform")
    expect(pseudoStyle.transitionProperty).toContain("width")
    expect(pseudoStyle.transitionProperty).toContain("height")
    expect(pseudoStyle.transitionProperty).toContain("opacity")

    const pricingMatrix = getPseudoMatrix(list)
    expect(pricingMatrix.a).toBe(1)
    expect(pricingMatrix.d).toBe(1)
    expect(Math.abs(pricingMatrix.e - expectedPricingX)).toBeLessThanOrEqual(1)

    // Retargeting while visible glides smoothly without re-applying instant
    const eventsBeforeRetarget = events.length
    await userEvent.hover(view.getByRole("link", { name: "Documentation" }))

    const docsRect = docsLink.getBoundingClientRect()
    const expectedDocsX =
      docsRect.left - listRect.left - list.clientLeft + list.scrollLeft

    await expect
      .poll(() => parsePx(list.style.getPropertyValue("--nav-indicator-x")))
      .toBeCloseTo(expectedDocsX, 0)

    const retargetEvent = events[eventsBeforeRetarget]
    expect(retargetEvent?.visible).toBe(true)
    expect(retargetEvent?.instant).toBe(false)
    expect(retargetEvent?.reason).toBe("pointer")
    expect(list.hasAttribute("data-indicator-instant")).toBe(false)

    // Moving pointer outside hides indicator while holding last CSS vars during fade-out
    await userEvent.hover(view.getByTestId("outside"))
    await expect
      .poll(() => list.hasAttribute("data-indicator-visible"))
      .toBe(false)
    expect(
      parsePx(list.style.getPropertyValue("--nav-indicator-x")),
    ).toBeCloseTo(expectedDocsX, 0)
    expect(
      parsePx(list.style.getPropertyValue("--nav-indicator-w")),
    ).toBeCloseTo(docsRect.width, 0)

    // Default ::before mode causes ZERO React re-renders across the entire interaction
    expect(renderCount).toBe(1)

    // ::before adds zero child DOM nodes inside <ul>, keeping HTML5/axe-core list valid
    const axeResults = await runAxe(view.container)
    expect(axeResults.violations).toEqual([])
  })

  it("aligns identically in RTL with container borders (padding-box subtraction) and never uses scaleX/scaleY", async () => {
    function RtlDemo() {
      const listRef = useRef<HTMLUListElement | null>(null)
      useNavIndicator({ listRef })

      return (
        <div dir="rtl" className="p-8">
          <ul
            ref={listRef}
            data-testid="rtl-list"
            className={`flex items-center gap-3 border-2 p-2 ${NAV_INDICATOR_PSEUDO_CLASS}`}
          >
            <li className="relative">
              <a
                href="#first"
                className="inline-flex h-9 items-center rounded-lg px-3 text-sm"
                onClick={(event) => event.preventDefault()}
              >
                First
              </a>
            </li>
            <li className="relative">
              <a
                href="#second"
                className="inline-flex h-9 items-center rounded-lg px-6 text-sm"
                onClick={(event) => event.preventDefault()}
              >
                Second Wide
              </a>
            </li>
          </ul>
        </div>
      )
    }

    const view = await render(<RtlDemo />)
    const list = view.getByTestId("rtl-list").element() as HTMLElement
    const secondLink = view
      .getByRole("link", { name: "Second Wide" })
      .element() as HTMLElement

    await userEvent.hover(view.getByRole("link", { name: "Second Wide" }))
    await expect
      .poll(() => list.hasAttribute("data-indicator-visible"))
      .toBe(true)
    await expect
      .poll(() => list.hasAttribute("data-indicator-instant"))
      .toBe(false)

    const itemRect = secondLink.getBoundingClientRect()
    const listRect = list.getBoundingClientRect()
    const expectedX =
      itemRect.left - listRect.left - list.clientLeft + list.scrollLeft
    const expectedY =
      itemRect.top - listRect.top - list.clientTop + list.scrollTop

    expect(
      parsePx(list.style.getPropertyValue("--nav-indicator-x")),
    ).toBeCloseTo(expectedX, 0)
    expect(
      parsePx(list.style.getPropertyValue("--nav-indicator-y")),
    ).toBeCloseTo(expectedY, 0)
    expect(
      parsePx(list.style.getPropertyValue("--nav-indicator-w")),
    ).toBeCloseTo(itemRect.width, 0)
    expect(
      parsePx(list.style.getPropertyValue("--nav-indicator-h")),
    ).toBeCloseTo(itemRect.height, 0)

    const matrix = getPseudoMatrix(list)
    expect(matrix.a).toBe(1)
    expect(matrix.d).toBe(1)
    expect(Math.abs(matrix.e - expectedX)).toBeLessThanOrEqual(1)
    expect(Math.abs(matrix.f - expectedY)).toBeLessThanOrEqual(1)
  })

  it("ignores touch pointer interactions without depending on use-input-capability", async () => {
    const changes: NavIndicatorState[] = []

    function TouchDemo() {
      const listRef = useRef<HTMLUListElement | null>(null)
      useNavIndicator({
        listRef,
        onIndicatorChange: (state) => changes.push(state),
      })

      return (
        <ul
          ref={listRef}
          data-testid="touch-list"
          className={`flex items-center gap-2 p-2 ${NAV_INDICATOR_PSEUDO_CLASS}`}
        >
          <li className="relative">
            <a
              href="#home"
              className="inline-flex h-10 items-center px-4 text-sm"
              onClick={(event) => event.preventDefault()}
            >
              Home
            </a>
          </li>
          <li className="relative">
            <a
              href="#blog"
              className="inline-flex h-10 items-center px-4 text-sm"
              onClick={(event) => event.preventDefault()}
            >
              Blog
            </a>
          </li>
        </ul>
      )
    }

    const view = await render(<TouchDemo />)
    const list = view.getByTestId("touch-list").element() as HTMLElement
    const blogLink = view
      .getByRole("link", { name: "Blog" })
      .element() as HTMLElement

    await dispatchTouchTap(blogLink, { enableTouch: true, settleFrames: 3 })
    blogLink.dispatchEvent(
      new PointerEvent("pointerover", {
        bubbles: true,
        pointerType: "touch",
      }),
    )
    await nextFrames(2)

    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(changes).toHaveLength(0)
  })

  it("tracks keyboard :focus-visible navigation and anchors to [data-popup-open] when pointer leaves the list", async () => {
    const states: NavIndicatorState[] = []

    function FocusAndPopupDemo() {
      const listRef = useRef<HTMLUListElement | null>(null)
      const [popupOpen, setPopupOpen] = useState(false)
      useNavIndicator({
        listRef,
        onIndicatorChange: (state) => states.push(state),
      })

      return (
        <div className="p-8">
          <button
            type="button"
            data-testid="toggle-popup"
            onClick={() => setPopupOpen((open) => !open)}
          >
            Toggle Popup
          </button>
          <ul
            ref={listRef}
            data-testid="fp-list"
            className={`mt-4 flex items-center gap-2 p-1 ${NAV_INDICATOR_PSEUDO_CLASS}`}
          >
            <li className="relative">
              <button
                type="button"
                data-slot="navigation-menu-trigger"
                data-popup-open={popupOpen ? "" : undefined}
                className="inline-flex h-9 items-center px-3 text-sm"
              >
                Products
              </button>
            </li>
            <li className="relative">
              <a
                href="#about"
                className="inline-flex h-9 items-center px-3 text-sm"
                onClick={(event) => event.preventDefault()}
              >
                About
              </a>
            </li>
          </ul>
          <button type="button" data-testid="after">
            After
          </button>
        </div>
      )
    }

    const view = await render(<FocusAndPopupDemo />)
    const list = view.getByTestId("fp-list").element() as HTMLElement
    const togglePopup = view
      .getByTestId("toggle-popup")
      .element() as HTMLElement

    // Keyboard Tab focuses Products with :focus-visible
    togglePopup.focus()
    await userEvent.tab()
    await expect
      .poll(() => list.hasAttribute("data-indicator-visible"))
      .toBe(true)
    expect(states.at(-1)?.reason).toBe("focus")

    // Tab to About
    await userEvent.tab()
    const aboutLink = view
      .getByRole("link", { name: "About" })
      .element() as HTMLElement
    const expectedAboutX =
      aboutLink.getBoundingClientRect().left - list.getBoundingClientRect().left
    await expect
      .poll(() => parsePx(list.style.getPropertyValue("--nav-indicator-x")))
      .toBeCloseTo(expectedAboutX, 0)
    expect(states.at(-1)?.reason).toBe("focus")

    // Tab outside the list -> indicator hides
    await userEvent.tab()
    await expect
      .poll(() => list.hasAttribute("data-indicator-visible"))
      .toBe(false)
    expect(states.at(-1)?.reason).toBe("idle")

    // Open popup on Products -> MutationObserver anchors indicator with reason "popup"
    await userEvent.click(view.getByTestId("toggle-popup"))
    await expect
      .poll(() => list.hasAttribute("data-indicator-visible"))
      .toBe(true)
    expect(states.at(-1)?.reason).toBe("popup")

    // Hover About (pointer wins), then leave list -> falls back to popup anchor on Products
    await userEvent.hover(view.getByRole("link", { name: "About" }))
    await expect.poll(() => states.at(-1)?.reason).toBe("pointer")
    await userEvent.hover(view.getByTestId("after"))
    await expect.poll(() => states.at(-1)?.reason).toBe("popup")
    expect(list.hasAttribute("data-indicator-visible")).toBe(true)

    // Close popup -> MutationObserver hides indicator
    await userEvent.click(view.getByTestId("toggle-popup"))
    await expect
      .poll(() => list.hasAttribute("data-indicator-visible"))
      .toBe(false)
    expect(states.at(-1)?.reason).toBe("idle")
  })

  it("supports activePolicy modes ('separate', 'rest', 'none'), ResizeObserver re-measurement, syncKey, sync(), and hide()", async () => {
    const states: NavIndicatorState[] = []

    function PolicyAndResizeDemo() {
      const listRef = useRef<HTMLUListElement | null>(null)
      const [policy, setPolicy] = useState<NavIndicatorActivePolicy>("rest")
      const [activeRoute, setActiveRoute] = useState<"home" | "docs">("home")
      const [wideFirst, setWideFirst] = useState(false)

      const indicator = useNavIndicator({
        listRef,
        activePolicy: policy,
        syncKey: activeRoute,
        onIndicatorChange: (state) => states.push(state),
      })

      return (
        <div className="p-8">
          <div className="flex gap-2">
            <button
              type="button"
              data-testid="policy-separate"
              onClick={() => setPolicy("separate")}
            >
              Separate
            </button>
            <button
              type="button"
              data-testid="policy-none"
              onClick={() => setPolicy("none")}
            >
              None
            </button>
            <button
              type="button"
              data-testid="route-docs"
              onClick={() => setActiveRoute("docs")}
            >
              Go Docs
            </button>
            <button
              type="button"
              data-testid="widen-first"
              onClick={() => setWideFirst(true)}
            >
              Widen
            </button>
            <button
              type="button"
              data-testid="btn-hide"
              onClick={() => indicator.hide()}
            >
              Hide
            </button>
            <button
              type="button"
              data-testid="btn-sync"
              onClick={() => indicator.sync()}
            >
              Sync
            </button>
          </div>
          <ul
            ref={listRef}
            data-testid="policy-list"
            className={`mt-4 flex items-center gap-2 p-1 ${NAV_INDICATOR_PSEUDO_CLASS}`}
          >
            <li className="relative">
              <a
                href="#home"
                aria-current={activeRoute === "home" ? "page" : undefined}
                className={`inline-flex h-9 items-center text-sm ${wideFirst ? "w-44 px-6" : "px-3"}`}
                onClick={(event) => event.preventDefault()}
              >
                Home
              </a>
            </li>
            <li className="relative">
              <a
                href="#docs"
                aria-current={activeRoute === "docs" ? "page" : undefined}
                className="inline-flex h-9 items-center px-4 text-sm"
                onClick={(event) => event.preventDefault()}
              >
                Docs
              </a>
            </li>
          </ul>
        </div>
      )
    }

    const view = await render(<PolicyAndResizeDemo />)
    const list = view.getByTestId("policy-list").element() as HTMLElement
    const homeLink = view
      .getByRole("link", { name: "Home" })
      .element() as HTMLElement
    const docsLink = view
      .getByRole("link", { name: "Docs" })
      .element() as HTMLElement

    // In "rest" mode, indicator rests on active Home link immediately
    await expect
      .poll(() => list.hasAttribute("data-indicator-visible"))
      .toBe(true)
    await expect
      .poll(() => list.hasAttribute("data-indicator-instant"))
      .toBe(false)
    expect(states.at(-1)?.reason).toBe("active")
    const initialHomeWidth = homeLink.getBoundingClientRect().width
    expect(
      parsePx(list.style.getPropertyValue("--nav-indicator-w")),
    ).toBeCloseTo(initialHomeWidth, 0)

    // ResizeObserver re-measures with instant=true when active item widens
    const beforeResizeIndex = states.length
    await userEvent.click(view.getByTestId("widen-first"))
    await expect
      .poll(() => parsePx(list.style.getPropertyValue("--nav-indicator-w")))
      .toBeGreaterThan(initialHomeWidth + 40)
    expect(states.slice(beforeResizeIndex).some((entry) => entry.instant)).toBe(
      true,
    )
    await expect
      .poll(() => list.hasAttribute("data-indicator-instant"))
      .toBe(false)

    // SPA route change (aria-current + syncKey) smoothly moves indicator to Docs
    await userEvent.click(view.getByTestId("route-docs"))
    const expectedDocsX =
      docsLink.getBoundingClientRect().left - list.getBoundingClientRect().left
    await expect
      .poll(() => parsePx(list.style.getPropertyValue("--nav-indicator-x")))
      .toBeCloseTo(expectedDocsX, 0)
    expect(states.at(-1)?.reason).toBe("active")

    // hide() hides indicator; sync() restores resting active link
    await userEvent.click(view.getByTestId("btn-hide"))
    await expect
      .poll(() => list.hasAttribute("data-indicator-visible"))
      .toBe(false)
    await userEvent.click(view.getByTestId("btn-sync"))
    await expect
      .poll(() => list.hasAttribute("data-indicator-visible"))
      .toBe(true)

    // Switching to "separate" hides resting active indicator
    await userEvent.click(view.getByTestId("policy-separate"))
    await expect
      .poll(() => list.hasAttribute("data-indicator-visible"))
      .toBe(false)

    // Switching to "none" stays hidden
    await userEvent.click(view.getByTestId("policy-none"))
    await nextFrames(2)
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
  })

  it("supports custom measureContainerRef + useSyncExternalStore leaf renderer without re-rendering the parent list", async () => {
    let parentRenderCount = 0
    const receivedLabels: string[] = []

    function CustomRendererDemo() {
      const navRef = useRef<HTMLElement | null>(null)
      const listRef = useRef<HTMLUListElement | null>(null)
      const [label, setLabel] = useState("v1")

      useEffect(() => {
        parentRenderCount += 1
      })

      const indicator = useNavIndicator({
        listRef,
        measureContainerRef: navRef,
        onIndicatorChange: (state) => {
          if (state.visible) {
            receivedLabels.push(`${label}:${state.reason}`)
          }
        },
      })

      return (
        <div className="p-8">
          <button
            type="button"
            data-testid="bump-label"
            onClick={() => setLabel("v2")}
          >
            Bump
          </button>
          <nav
            ref={navRef}
            data-testid="outer-nav"
            aria-label="Custom indicator nav"
            className="relative mt-4 pl-10"
          >
            <CustomIndicatorLeaf store={indicator.store} />
            <ul
              ref={listRef}
              data-testid="inner-list"
              className="flex items-center gap-2"
            >
              <li>
                <a
                  href="#features"
                  className="inline-flex h-9 items-center px-3 text-sm"
                  onClick={(event) => event.preventDefault()}
                >
                  Features
                </a>
              </li>
              <li>
                <a
                  href="#changelog"
                  className="inline-flex h-9 items-center px-3 text-sm"
                  onClick={(event) => event.preventDefault()}
                >
                  Changelog
                </a>
              </li>
            </ul>
          </nav>
        </div>
      )
    }

    const view = await render(<CustomRendererDemo />)
    const nav = view.getByTestId("outer-nav").element() as HTMLElement
    const list = view.getByTestId("inner-list").element() as HTMLElement
    const leaf = view.getByTestId("custom-indicator").element() as HTMLElement
    const featuresLink = view
      .getByRole("link", { name: "Features" })
      .element() as HTMLElement

    expect(parentRenderCount).toBe(1)

    await userEvent.hover(view.getByRole("link", { name: "Features" }))
    await expect.poll(() => leaf.hasAttribute("data-visible")).toBe(true)

    // Coordinates are measured relative to <nav> (which has pl-10 = 40px), not <ul>
    const expectedNavX = Math.round(
      featuresLink.getBoundingClientRect().left -
        nav.getBoundingClientRect().left,
    )
    expect(Number(leaf.getAttribute("data-x"))).toBeCloseTo(expectedNavX, 0)
    expect(expectedNavX).toBeGreaterThanOrEqual(36)
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(parentRenderCount).toBe(1)

    // Inline onIndicatorChange picks up fresh closure after parent re-render without tearing down
    await userEvent.click(view.getByTestId("bump-label"))
    expect(parentRenderCount).toBe(2)
    await userEvent.hover(view.getByRole("link", { name: "Changelog" }))
    await expect.poll(() => receivedLabels.includes("v2:pointer")).toBe(true)
  })

  it("disables transitions completely under prefers-reduced-motion: reduce", async () => {
    await emulateReducedMotion("reduce")

    function ReducedMotionDemo() {
      const listRef = useRef<HTMLUListElement | null>(null)
      useNavIndicator({ listRef })

      return (
        <ul
          ref={listRef}
          data-testid="rm-list"
          className={`flex items-center gap-2 p-2 ${NAV_INDICATOR_PSEUDO_CLASS}`}
        >
          <li className="relative">
            <a
              href="#one"
              className="inline-flex h-9 items-center px-3 text-sm"
              onClick={(event) => event.preventDefault()}
            >
              One
            </a>
          </li>
          <li className="relative">
            <a
              href="#two"
              className="inline-flex h-9 items-center px-3 text-sm"
              onClick={(event) => event.preventDefault()}
            >
              Two
            </a>
          </li>
        </ul>
      )
    }

    const view = await render(<ReducedMotionDemo />)
    const list = view.getByTestId("rm-list").element() as HTMLElement

    await userEvent.hover(view.getByRole("link", { name: "Two" }))
    await expect
      .poll(() => list.hasAttribute("data-indicator-visible"))
      .toBe(true)

    // Even during instant and after instant clears, transition-property is none under reduced motion
    expect(getComputedStyle(list, "::before").transitionProperty).toBe("none")
    await nextFrames(3)
    expect(getComputedStyle(list, "::before").transitionProperty).toBe("none")
  })

  it("retargets measureContainerRef and writeCssVars dynamically in place without tearing down observers or listeners", async () => {
    const resizeDisconnectSpy = vi.spyOn(ResizeObserver.prototype, "disconnect")
    const mutationDisconnectSpy = vi.spyOn(
      MutationObserver.prototype,
      "disconnect",
    )

    function DynamicTargetDemo() {
      const navRef = useRef<HTMLElement | null>(null)
      const listRef = useRef<HTMLUListElement | null>(null)
      const [useOuterContainer, setUseOuterContainer] = useState(false)
      const [writeCssVars, setWriteCssVars] = useState(true)

      const indicator = useNavIndicator({
        listRef,
        measureContainerRef: useOuterContainer ? navRef : undefined,
        activePolicy: "rest",
        writeCssVars,
      })

      return (
        <div className="p-8">
          <button
            type="button"
            data-testid="toggle-container"
            onClick={() => setUseOuterContainer((v) => !v)}
          >
            Toggle Container
          </button>
          <button
            type="button"
            data-testid="toggle-css-vars"
            onClick={() => setWriteCssVars((v) => !v)}
          >
            Toggle CSS Vars
          </button>
          <nav
            ref={navRef}
            data-testid="dynamic-nav"
            aria-label="Dynamic indicator nav"
            className="relative mt-4 pl-10"
          >
            <CustomIndicatorLeaf store={indicator.store} />
            <ul
              ref={listRef}
              data-testid="dynamic-list"
              className={`flex items-center gap-2 ${NAV_INDICATOR_PSEUDO_CLASS}`}
            >
              <li className="relative">
                <a
                  href="#home"
                  aria-current="page"
                  className="inline-flex h-9 items-center px-3 text-sm"
                  onClick={(event) => event.preventDefault()}
                >
                  Home
                </a>
              </li>
              <li className="relative">
                <a
                  href="#settings"
                  className="inline-flex h-9 items-center px-3 text-sm"
                  onClick={(event) => event.preventDefault()}
                >
                  Settings
                </a>
              </li>
            </ul>
          </nav>
        </div>
      )
    }

    try {
      const view = await render(<DynamicTargetDemo />)
      const nav = view.getByTestId("dynamic-nav").element() as HTMLElement
      const list = view.getByTestId("dynamic-list").element() as HTMLElement
      const leaf = view.getByTestId("custom-indicator").element() as HTMLElement
      const homeLink = view
        .getByRole("link", { name: "Home" })
        .element() as HTMLElement

      // Initial mount writes CSS vars onto <ul>
      await expect
        .poll(() => list.hasAttribute("data-indicator-visible"))
        .toBe(true)
      expect(nav.hasAttribute("data-indicator-visible")).toBe(false)

      const removeListenerSpy = vi.spyOn(list, "removeEventListener")
      resizeDisconnectSpy.mockClear()
      mutationDisconnectSpy.mockClear()

      // Switch measureContainerRef -> navRef in place: migrates CSS vars from <ul> to <nav>
      await userEvent.click(view.getByTestId("toggle-container"))
      await expect
        .poll(() => nav.hasAttribute("data-indicator-visible"))
        .toBe(true)
      expect(list.hasAttribute("data-indicator-visible")).toBe(false)
      expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")

      const expectedNavX = Math.round(
        homeLink.getBoundingClientRect().left -
          nav.getBoundingClientRect().left,
      )
      expect(Number(leaf.getAttribute("data-x"))).toBeCloseTo(expectedNavX, 0)
      expect(
        parsePx(nav.style.getPropertyValue("--nav-indicator-x")),
      ).toBeCloseTo(expectedNavX, 0)

      // Toggle writeCssVars -> false: clears CSS vars & attributes from <nav> while keeping store active
      await userEvent.click(view.getByTestId("toggle-css-vars"))
      await expect
        .poll(() => nav.hasAttribute("data-indicator-visible"))
        .toBe(false)
      expect(nav.style.getPropertyValue("--nav-indicator-x")).toBe("")
      expect(leaf.hasAttribute("data-visible")).toBe(true)

      // Toggle writeCssVars -> true: restores CSS vars & attributes on <nav>
      await userEvent.click(view.getByTestId("toggle-css-vars"))
      await expect
        .poll(() => nav.hasAttribute("data-indicator-visible"))
        .toBe(true)
      expect(
        parsePx(nav.style.getPropertyValue("--nav-indicator-x")),
      ).toBeCloseTo(expectedNavX, 0)

      // Observers and pointer/focus listeners were NEVER torn down across any dynamic update
      expect(resizeDisconnectSpy).not.toHaveBeenCalled()
      expect(mutationDisconnectSpy).not.toHaveBeenCalled()
      expect(
        removeListenerSpy.mock.calls.filter(([type]) => type !== "scroll"),
      ).toHaveLength(0)
    } finally {
      resizeDisconnectSpy.mockRestore()
      mutationDisconnectSpy.mockRestore()
    }
  })
})
