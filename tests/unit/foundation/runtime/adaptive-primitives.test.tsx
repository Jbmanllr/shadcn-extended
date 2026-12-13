import { act, createElement, useState } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Adaptive } from "@/components/ui/adaptive"
import { ByInput } from "@/components/ui/by-input"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"
import * as mediaQueryStore from "@/lib/media-query-store"
import * as responsiveEngine from "@/lib/responsive-engine"

interface FakeDomElement {
  readonly nodeType: number
  readonly nodeName: string
  readonly tagName?: string
  readonly attributes: Map<string, string>
  readonly children: FakeDomNode[]
  parentNode: FakeDomElement | null
  namespaceURI: string
  ownerDocument: FakeDocument
  textContent: string
  get firstChild(): FakeDomNode | null
  get lastChild(): FakeDomNode | null
  get nextSibling(): FakeDomNode | null
  get previousSibling(): FakeDomNode | null
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
  getAttribute(name: string): string | null
  appendChild(child: FakeDomNode): FakeDomNode
  insertBefore(child: FakeDomNode, before: FakeDomNode | null): FakeDomNode
  removeChild(child: FakeDomNode): FakeDomNode
  addEventListener(): void
  removeEventListener(): void
}

interface FakeTextNode {
  readonly nodeType: number
  nodeValue: string
  parentNode: FakeDomElement | null
  ownerDocument: FakeDocument
  get nextSibling(): FakeDomNode | null
  get previousSibling(): FakeDomNode | null
}

type FakeDomNode = FakeDomElement | FakeTextNode

interface FakeDocument {
  readonly nodeType: number
  readonly documentElement: {
    readonly className: string
    readonly style: {
      readonly length: number
      readonly cssText: string
      getPropertyValue(prop: string): string
    }
  }
  readonly styleSheets: { readonly length: number }
  readonly defaultView: typeof window
  createElement(tag: string): FakeDomElement
  createElementNS(ns: string, tag: string): FakeDomElement
  createTextNode(text: string): FakeTextNode
  createComment(text: string): FakeTextNode
  addEventListener(): void
  removeEventListener(): void
}

interface ControllableMediaQueryController {
  readonly matchMedia: ReturnType<typeof vi.fn>
  readonly addEventListenerSpy: ReturnType<typeof vi.fn>
  readonly removeEventListenerSpy: ReturnType<typeof vi.fn>
  setMatches(query: string, matches: boolean): void
}

function createFakeDomAndMediaEnv(
  initialMatches: Readonly<Record<string, boolean>> = {},
): {
  readonly container: HTMLElement
  readonly media: ControllableMediaQueryController
  readonly cleanup: () => void
} {
  const prevActEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
    .IS_REACT_ACT_ENVIRONMENT
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true

  const stateByQuery = new Map<string, boolean>(Object.entries(initialMatches))
  const listenersByQuery = new Map<string, Set<EventListener>>()
  const mqlByQuery = new Map<string, { matches: boolean }>()

  const addEventListenerSpy = vi.fn(
    (query: string, type: string, listener: EventListener) => {
      if (type !== "change") {
        return
      }
      let set = listenersByQuery.get(query)
      if (set === undefined) {
        set = new Set()
        listenersByQuery.set(query, set)
      }
      set.add(listener)
    },
  )

  const removeEventListenerSpy = vi.fn(
    (query: string, type: string, listener: EventListener) => {
      if (type !== "change") {
        return
      }
      listenersByQuery.get(query)?.delete(listener)
    },
  )

  const matchMedia = vi.fn((query: string): MediaQueryList => {
    const mqlState = {
      matches: stateByQuery.get(query) ?? false,
    }
    mqlByQuery.set(query, mqlState)
    return {
      get matches() {
        return mqlState.matches
      },
      media: query,
      onchange: null,
      addEventListener: (
        type: string,
        listener: EventListenerOrEventListenerObject,
      ) => {
        if (typeof listener === "function") {
          addEventListenerSpy(query, type, listener)
        }
      },
      removeEventListener: (
        type: string,
        listener: EventListenerOrEventListenerObject,
      ) => {
        if (typeof listener === "function") {
          removeEventListenerSpy(query, type, listener)
        }
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => true,
    } as unknown as MediaQueryList
  })

  function detach(node: FakeDomNode): void {
    const parent = node.parentNode
    if (parent !== null) {
      const idx = parent.children.indexOf(node)
      if (idx >= 0) {
        parent.children.splice(idx, 1)
      }
      node.parentNode = null
    }
  }

  function createFakeText(
    ownerDocument: FakeDocument,
    nodeType: number,
    value: string,
  ): FakeTextNode {
    const textNode: FakeTextNode = {
      nodeType,
      nodeValue: value,
      parentNode: null,
      ownerDocument,
      get nextSibling() {
        const siblings = textNode.parentNode?.children
        if (!siblings) return null
        const idx = siblings.indexOf(textNode)
        return idx >= 0 && idx + 1 < siblings.length
          ? (siblings[idx + 1] ?? null)
          : null
      },
      get previousSibling() {
        const siblings = textNode.parentNode?.children
        if (!siblings) return null
        const idx = siblings.indexOf(textNode)
        return idx > 0 ? (siblings[idx - 1] ?? null) : null
      },
    }
    return textNode
  }

  function createFakeElement(
    ownerDocument: FakeDocument,
    tag: string,
    ns = "http://www.w3.org/1999/xhtml",
  ): FakeDomElement {
    const upper = tag.toUpperCase()
    const el: FakeDomElement = {
      nodeType: 1,
      nodeName: upper,
      tagName: upper,
      attributes: new Map(),
      children: [],
      parentNode: null,
      namespaceURI: ns,
      ownerDocument,
      get firstChild() {
        return el.children[0] ?? null
      },
      get lastChild() {
        return el.children[el.children.length - 1] ?? null
      },
      get nextSibling() {
        const siblings = el.parentNode?.children
        if (!siblings) return null
        const idx = siblings.indexOf(el)
        return idx >= 0 && idx + 1 < siblings.length
          ? (siblings[idx + 1] ?? null)
          : null
      },
      get previousSibling() {
        const siblings = el.parentNode?.children
        if (!siblings) return null
        const idx = siblings.indexOf(el)
        return idx > 0 ? (siblings[idx - 1] ?? null) : null
      },
      get textContent() {
        return el.children
          .map((child) =>
            "textContent" in child
              ? child.textContent
              : child.nodeType === 3
                ? child.nodeValue
                : "",
          )
          .join("")
      },
      set textContent(next: string) {
        for (const child of [...el.children]) {
          detach(child)
        }
        if (next.length > 0) {
          el.appendChild(createFakeText(ownerDocument, 3, next))
        }
      },
      setAttribute(name: string, value: string) {
        el.attributes.set(name, String(value))
      },
      removeAttribute(name: string) {
        el.attributes.delete(name)
      },
      getAttribute(name: string) {
        return el.attributes.get(name) ?? null
      },
      appendChild(child: FakeDomNode) {
        detach(child)
        child.parentNode = el
        el.children.push(child)
        return child
      },
      insertBefore(child: FakeDomNode, before: FakeDomNode | null) {
        detach(child)
        child.parentNode = el
        if (before === null) {
          el.children.push(child)
        } else {
          const idx = el.children.indexOf(before)
          if (idx >= 0) {
            el.children.splice(idx, 0, child)
          } else {
            el.children.push(child)
          }
        }
        return child
      },
      removeChild(child: FakeDomNode) {
        const idx = el.children.indexOf(child)
        if (idx >= 0) {
          el.children.splice(idx, 1)
          child.parentNode = null
        }
        return child
      },
      addEventListener() {},
      removeEventListener() {},
    }
    return el
  }

  class FakeHTMLElement {}
  class FakeHTMLIFrameElement {}

  const fakeWindow = {
    matchMedia,
    HTMLElement: FakeHTMLElement,
    HTMLIFrameElement: FakeHTMLIFrameElement,
    getComputedStyle: () =>
      ({
        getPropertyValue: () => "",
      }) as unknown as CSSStyleDeclaration,
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as Window & typeof globalThis

  const fakeDocument: FakeDocument = {
    nodeType: 9,
    documentElement: {
      className: "",
      style: {
        length: 0,
        cssText: "",
        getPropertyValue: () => "",
      },
    },
    styleSheets: { length: 0 },
    defaultView: fakeWindow,
    createElement(tag: string) {
      return createFakeElement(fakeDocument, tag)
    },
    createElementNS(ns: string, tag: string) {
      return createFakeElement(fakeDocument, tag, ns)
    },
    createTextNode(text: string) {
      return createFakeText(fakeDocument, 3, text)
    },
    createComment(text: string) {
      return createFakeText(fakeDocument, 8, text)
    },
    addEventListener() {},
    removeEventListener() {},
  }
  ;(
    fakeDocument as unknown as { activeElement: null; body: null }
  ).activeElement = null
  ;(fakeDocument as unknown as { activeElement: null; body: null }).body = null
  ;(fakeWindow as unknown as { document: FakeDocument }).document = fakeDocument

  class FakeNode {
    static readonly ELEMENT_NODE = 1
    static readonly TEXT_NODE = 3
    static readonly COMMENT_NODE = 8
  }

  vi.stubGlobal("window", fakeWindow)
  vi.stubGlobal("document", fakeDocument)
  vi.stubGlobal("HTMLElement", FakeHTMLElement)
  vi.stubGlobal("HTMLIFrameElement", FakeHTMLIFrameElement)
  vi.stubGlobal("Node", FakeNode)

  const container = fakeDocument.createElement("div") as unknown as HTMLElement

  return {
    container,
    media: {
      matchMedia,
      addEventListenerSpy,
      removeEventListenerSpy,
      setMatches(query: string, matches: boolean) {
        stateByQuery.set(query, matches)
        const mqlState = mqlByQuery.get(query)
        if (mqlState !== undefined) {
          mqlState.matches = matches
        }
        for (const listener of [...(listenersByQuery.get(query) ?? [])]) {
          listener({} as Event)
        }
      },
    },
    cleanup() {
      vi.unstubAllGlobals()
      if (prevActEnv === undefined) {
        delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
          .IS_REACT_ACT_ENVIRONMENT
      } else {
        ;(
          globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
        ).IS_REACT_ACT_ENVIRONMENT = prevActEnv
      }
    },
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe("Brick 1 SSR semantics (<Adaptive>, <ByInput>, useBreakpointValue)", () => {
  it("renders deterministic SSR snapshots with zero wrapper DOM elements, undefined inheritance, explicit null hiding, and below-lowest empty render", () => {
    // Default ssrBreakpoint="md": base cascades to md when md omitted, md overrides when provided
    expect(
      renderToString(
        <Adaptive base={<span>Cards</span>} md={<span>Table</span>} />,
      ),
    ).toBe("<span>Table</span>")

    // undefined inherits nearest lower configured tier
    expect(
      renderToString(
        <Adaptive
          base={<span>Cards</span>}
          sm={undefined}
          md={undefined}
          lg={<span>Wide</span>}
        />,
      ),
    ).toBe("<span>Cards</span>")

    // Explicit null renders empty from that tier upward
    expect(
      renderToString(<Adaptive base={<span>Mobile Banner</span>} md={null} />),
    ).toBe("")
    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <Adaptive base={<span>Mobile Banner</span>} md={null} />
        </ResponsiveProvider>,
      ),
    ).toBe("<span>Mobile Banner</span>")

    // Below lowest configured tier renders empty (never falls back to Drawer)
    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="sm">
          <Adaptive md={<span>Desktop Sidebar</span>} />
        </ResponsiveProvider>,
      ),
    ).toBe("")

    // Preserves falsy valid ReactNode values like 0
    expect(renderToString(<Adaptive base={0} />)).toBe("0")

    // Single mounted branch guarantees zero duplicate form field names in SSR HTML
    const formHtml = renderToString(
      <Adaptive
        base={<input name="contact-email" defaultValue="mobile" />}
        md={<input name="contact-email" defaultValue="desktop" />}
      />,
    )
    expect(formHtml.match(/name="contact-email"/g)).toHaveLength(1)
    expect(formHtml).toContain('value="desktop"')
  })

  it("resolves custom <ResponsiveProvider> Breakpoints in both <Adaptive> and useBreakpointValue", () => {
    const customBreakpoints = { xs: "30rem", wide: "80rem" } as const
    type CustomTier = "base" | keyof typeof customBreakpoints

    function ValueProbe() {
      const columns = useBreakpointValue<number, CustomTier>({
        base: 1,
        xs: 2,
        wide: 4,
      })
      const optionalHint = useBreakpointValue<string, CustomTier>({
        wide: "desktop-hint",
      })
      return (
        <output
          data-cols={String(columns)}
          data-hint={optionalHint ?? "none"}
        />
      )
    }

    const xsHtml = renderToString(
      <ResponsiveProvider
        breakpoints={customBreakpoints}
        defaultResponsive="wide"
        ssrBreakpoint="xs"
      >
        <Adaptive<CustomTier>
          base={<span>Base Layout</span>}
          xs={<span>Compact Grid</span>}
          wide={<span>Full Table</span>}
        />
        <ValueProbe />
      </ResponsiveProvider>,
    )
    expect(xsHtml).toContain("<span>Compact Grid</span>")
    expect(xsHtml).toContain('data-cols="2"')
    expect(xsHtml).toContain('data-hint="none"')

    const wideHtml = renderToString(
      <ResponsiveProvider
        breakpoints={customBreakpoints}
        defaultResponsive="wide"
        ssrBreakpoint="wide"
      >
        <Adaptive<CustomTier>
          base={<span>Base Layout</span>}
          xs={<span>Compact Grid</span>}
          wide={<span>Full Table</span>}
        />
        <ValueProbe />
      </ResponsiveProvider>,
    )
    expect(wideHtml).toContain("<span>Full Table</span>")
    expect(wideHtml).toContain('data-cols="4"')
    expect(wideHtml).toContain('data-hint="desktop-hint"')
  })

  it("composes <Adaptive> and <ByInput> orthogonally across Breakpoint and Input Capability axes in SSR", () => {
    function TwoAxisLayout() {
      return (
        <Adaptive
          base={<span>Compact Stacked</span>}
          md={
            <ByInput
              fine={<span>Wide Fine Mouse</span>}
              coarse={<span>Wide Coarse Touch</span>}
            />
          }
        />
      )
    }

    // Default: md + fine
    expect(renderToString(<TwoAxisLayout />)).toBe(
      "<span>Wide Fine Mouse</span>",
    )

    // Tablet: wide (md) + coarse touch
    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="coarse">
          <TwoAxisLayout />
        </ResponsiveProvider>,
      ),
    ).toBe("<span>Wide Coarse Touch</span>")

    // Phone: compact (base) + coarse touch
    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base" inputCapability="coarse">
          <TwoAxisLayout />
        </ResponsiveProvider>,
      ),
    ).toBe("<span>Compact Stacked</span>")

    // Omitted ByInput branch renders empty
    expect(renderToString(<ByInput coarse={<span>Touch Only</span>} />)).toBe(
      "",
    )
    expect(
      renderToString(
        <ResponsiveProvider inputCapability="coarse">
          <ByInput coarse={<span>Touch Only</span>} />
        </ResponsiveProvider>,
      ),
    ).toBe("<span>Touch Only</span>")
  })

  it("enforces compile-time rejection of children, ssr='css', and unknown Breakpoint props", () => {
    // Type-only compile-time assertions (never executed at runtime)
    const _compileTimeGuards = () => {
      const validAdaptive = <Adaptive base={<span>A</span>} md={null} />
      const validAdaptiveWithOverlay = (
        <Adaptive
          overlay={{ swapPhase: "idle" }}
          base={<span>A</span>}
          md={<span>B</span>}
        />
      )
      const validSurface = (
        <Adaptive.Surface
          overlay={{ swapPhase: "idle", surface: "dropdown" }}
          drawer={<span>Drawer</span>}
          fallback={<span>Menu</span>}
        />
      )
      const unresolved = (
        <Adaptive.Surface
          // @ts-expect-error Surface requires the controller's committed Surface
          overlay={{ swapPhase: "idle" }}
          drawer={<span />}
          fallback={<span />}
        />
      )
      const missingFallback = (
        // @ts-expect-error Surface requires a live fallback when the Drawer is inactive
        <Adaptive.Surface
          overlay={{ swapPhase: "idle", surface: "drawer" }}
          drawer={<span />}
        />
      )
      const validByInput = <ByInput fine={<span>F</span>} coarse={null} />

      const badOverlayPhase = (
        <Adaptive
          // @ts-expect-error Adaptive rejects invalid overlay.swapPhase literal
          overlay={{ swapPhase: "bogus" }}
          base={<span>A</span>}
          md={<span>B</span>}
        />
      )

      // @ts-expect-error Adaptive forbids children
      const badChildren = <Adaptive base={<span>A</span>}>nope</Adaptive>

      // @ts-expect-error Adaptive forbids ssr="css"
      const badSsrCss = <Adaptive ssr="css" base={<span>A</span>} />

      // @ts-expect-error Adaptive forbids unknown Breakpoint prop by default
      const badBreakpoint = <Adaptive bogus={<span>X</span>} />

      // @ts-expect-error ByInput forbids children
      const badByInputChildren = <ByInput fine={<span>F</span>}>nope</ByInput>

      return [
        validAdaptive,
        validAdaptiveWithOverlay,
        validSurface,
        unresolved,
        missingFallback,
        validByInput,
        badOverlayPhase,
        badChildren,
        badSsrCss,
        badBreakpoint,
        badByInputChildren,
      ]
    }
    expect(typeof _compileTimeGuards).toBe("function")
  })
})

describe("Brick 1 zero-churn client subscriptions & live viewport/pointer transitions", () => {
  it("incurs 1 mount subscription and 0 post-mount matchMedia / listener / store re-subscribes across 20 parent re-renders and N concurrent instances", async () => {
    const env = createFakeDomAndMediaEnv({ "(min-width: 48rem)": false })
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const compileSpy = vi.spyOn(responsiveEngine, "compileBreakpointCascade")
    const buildQueriesSpy = vi.spyOn(responsiveEngine, "buildTransitionQueries")

    const INSTANCE_COUNT = 12
    const RERENDER_COUNT = 20
    let triggerParentRerender: (() => void) | null = null

    function Row({
      index,
      tick,
    }: {
      readonly index: number
      readonly tick: number
    }) {
      const cols = useBreakpointValue({ base: 1, md: 3 })
      return (
        <Adaptive
          base={<span>{`row-${index}-mobile-c${cols}-t${tick}`}</span>}
          md={<span>{`row-${index}-desktop-c${cols}-t${tick}`}</span>}
        />
      )
    }

    function Harness() {
      const [tick, setTick] = useState(0)
      triggerParentRerender = () => setTick((n) => n + 1)
      return (
        <div>
          {Array.from({ length: INSTANCE_COUNT }, (_, index) => (
            <Row key={index} index={index} tick={tick} />
          ))}
        </div>
      )
    }

    const root = createRoot(env.container)
    try {
      await act(async () => {
        root.render(createElement(Harness))
      })

      expect(env.container.textContent).toContain("row-0-mobile-c1-t0")
      expect(env.container.textContent).toContain("row-11-mobile-c1-t0")

      // Across 24 mounted consumers (12 <Adaptive> + 12 useBreakpointValue) sharing
      // the same (breakpoints, presentTiersKey), only 1 DOM change listener is
      // registered on mount via MediaQueryStore's singleton MediaQueryList.
      expect(env.media.addEventListenerSpy).toHaveBeenCalledTimes(1)
      expect(env.media.removeEventListenerSpy).toHaveBeenCalledTimes(0)

      const mountMatchMediaCalls = env.media.matchMedia.mock.calls.length
      const mountSubscribeCalls = subscribeSpy.mock.calls.length
      const mountCompileCalls = compileSpy.mock.calls.length
      const mountBuildQueriesCalls = buildQueriesSpy.mock.calls.length
      expect(mountMatchMediaCalls).toBeGreaterThanOrEqual(1)
      expect(mountSubscribeCalls).toBe(INSTANCE_COUNT * 2)
      expect(mountCompileCalls).toBeLessThanOrEqual(1)

      // Trigger 20 parent re-renders with fresh inline JSX props & maps
      for (let i = 0; i < RERENDER_COUNT; i += 1) {
        await act(async () => {
          triggerParentRerender?.()
        })
      }

      expect(env.container.textContent).toContain(
        `row-0-mobile-c1-t${RERENDER_COUNT}`,
      )
      expect(env.container.textContent).toContain(
        `row-11-mobile-c1-t${RERENDER_COUNT}`,
      )

      // Zero post-mount churn across all 20 parent re-renders
      expect(env.media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
      expect(env.media.addEventListenerSpy).toHaveBeenCalledTimes(1)
      expect(env.media.removeEventListenerSpy).toHaveBeenCalledTimes(0)
      expect(subscribeSpy).toHaveBeenCalledTimes(mountSubscribeCalls)
      expect(compileSpy).toHaveBeenCalledTimes(mountCompileCalls)
      expect(buildQueriesSpy).toHaveBeenCalledTimes(mountBuildQueriesCalls)

      // Live media-query transition updates all N instances without re-subscribing
      await act(async () => {
        env.media.setMatches("(min-width: 48rem)", true)
      })
      expect(env.container.textContent).toContain(
        `row-0-desktop-c3-t${RERENDER_COUNT}`,
      )
      expect(env.container.textContent).toContain(
        `row-11-desktop-c3-t${RERENDER_COUNT}`,
      )
      expect(env.media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
      expect(env.media.addEventListenerSpy).toHaveBeenCalledTimes(1)
      expect(env.media.removeEventListenerSpy).toHaveBeenCalledTimes(0)
      expect(subscribeSpy).toHaveBeenCalledTimes(mountSubscribeCalls)

      await act(async () => {
        root.unmount()
      })
      expect(env.media.removeEventListenerSpy).toHaveBeenCalledTimes(1)
    } finally {
      env.cleanup()
    }
  })

  it("updates <ByInput> live on (hover: hover) and (pointer: fine) transitions with 0 post-mount re-subscribes", async () => {
    const FINE_QUERY = "(hover: hover) and (pointer: fine)"
    const env = createFakeDomAndMediaEnv({ [FINE_QUERY]: true })
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    let triggerRerender: (() => void) | null = null

    function Harness() {
      const [tick, setTick] = useState(0)
      triggerRerender = () => setTick((n) => n + 1)
      return (
        <ByInput
          fine={<span>{`fine-view-${tick}`}</span>}
          coarse={<span>{`coarse-view-${tick}`}</span>}
        />
      )
    }

    const root = createRoot(env.container)
    try {
      await act(async () => {
        root.render(createElement(Harness))
      })
      expect(env.container.textContent).toBe("fine-view-0")
      const mountMatchMediaCalls = env.media.matchMedia.mock.calls.length
      expect(env.media.addEventListenerSpy).toHaveBeenCalledTimes(1)
      expect(subscribeSpy).toHaveBeenCalledTimes(1)

      for (let i = 0; i < 10; i += 1) {
        await act(async () => {
          triggerRerender?.()
        })
      }
      expect(env.container.textContent).toBe("fine-view-10")
      expect(env.media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
      expect(env.media.addEventListenerSpy).toHaveBeenCalledTimes(1)
      expect(env.media.removeEventListenerSpy).toHaveBeenCalledTimes(0)
      expect(subscribeSpy).toHaveBeenCalledTimes(1)

      await act(async () => {
        env.media.setMatches(FINE_QUERY, false)
      })
      expect(env.container.textContent).toBe("coarse-view-10")

      await act(async () => {
        root.unmount()
      })
      expect(env.media.removeEventListenerSpy).toHaveBeenCalledTimes(1)
    } finally {
      env.cleanup()
    }
  })

  it("holds the departing branch during overlay.swapPhase='withdrawing' without unknown-breakpoint warnings or re-subscribe churn, then swaps on 'idle'", async () => {
    const env = createFakeDomAndMediaEnv({ "(min-width: 48rem)": false })
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    let setPhase: ((phase: "idle" | "withdrawing") => void) | null = null
    let setTick: ((fn: (n: number) => number) => void) | null = null

    function OverlaySwapHarness() {
      const [swapPhase, setSwapPhase] = useState<"idle" | "withdrawing">("idle")
      const [tick, setTickState] = useState(0)
      setPhase = setSwapPhase
      setTick = setTickState
      const overlay = { swapPhase } as const

      return (
        <Adaptive
          overlay={overlay}
          base={<span>{`drawer-branch-phase:${swapPhase}-tick:${tick}`}</span>}
          md={<span>{`dialog-branch-phase:${swapPhase}-tick:${tick}`}</span>}
        />
      )
    }

    const root = createRoot(env.container)
    try {
      await act(async () => {
        root.render(createElement(OverlaySwapHarness))
      })

      expect(env.container.textContent).toBe("drawer-branch-phase:idle-tick:0")
      // `overlay` must never be treated as an unknown Breakpoint prop
      expect(warnSpy).not.toHaveBeenCalled()
      expect(env.media.addEventListenerSpy).toHaveBeenCalledTimes(1)
      expect(subscribeSpy).toHaveBeenCalledTimes(1)
      const mountMatchMediaCalls = env.media.matchMedia.mock.calls.length

      // Parent re-renders while idle incur 0 re-subscribe churn
      for (let i = 0; i < 5; i += 1) {
        await act(async () => {
          setTick?.((n) => n + 1)
        })
      }
      expect(env.container.textContent).toBe("drawer-branch-phase:idle-tick:5")
      expect(env.media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
      expect(subscribeSpy).toHaveBeenCalledTimes(1)

      // Viewport crosses to md while overlay enters Phase 1 withdrawal:
      // departing `base` branch stays mounted with fresh props (`phase:withdrawing`)
      await act(async () => {
        setPhase?.("withdrawing")
        env.media.setMatches("(min-width: 48rem)", true)
      })
      expect(env.container.textContent).toBe(
        "drawer-branch-phase:withdrawing-tick:5",
      )

      // Phase 2 completes (`idle`): swaps cleanly to `md` branch
      await act(async () => {
        setPhase?.("idle")
      })
      expect(env.container.textContent).toBe("dialog-branch-phase:idle-tick:5")

      // Reverse swap (md -> base) while withdrawing holds `md`, then swaps to `base`
      await act(async () => {
        setPhase?.("withdrawing")
        env.media.setMatches("(min-width: 48rem)", false)
      })
      expect(env.container.textContent).toBe(
        "dialog-branch-phase:withdrawing-tick:5",
      )

      await act(async () => {
        setPhase?.("idle")
      })
      expect(env.container.textContent).toBe("drawer-branch-phase:idle-tick:5")

      // Still zero unknown-breakpoint warnings and zero re-subscribe churn
      expect(warnSpy).not.toHaveBeenCalled()
      expect(env.media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
      expect(env.media.addEventListenerSpy).toHaveBeenCalledTimes(1)
      expect(subscribeSpy).toHaveBeenCalledTimes(1)

      await act(async () => {
        root.unmount()
      })
      expect(env.media.removeEventListenerSpy).toHaveBeenCalledTimes(1)
    } finally {
      env.cleanup()
    }
  })
})
