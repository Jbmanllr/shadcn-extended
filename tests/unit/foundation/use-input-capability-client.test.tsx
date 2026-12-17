// @vitest-environment jsdom
import { act, createElement } from "react"
import { describe, expect, it, vi } from "vitest"

import {
  useHasAnyHover,
  useHasCoarsePointer,
  useInputCapability,
} from "@/hooks/use-input-capability"
import {
  InputCapabilityContext,
  type InputCapability,
} from "@/lib/input-capability-context"
import * as mediaQueryStore from "@/lib/media-query-store"

import { installMediaQueries } from "../../setup/media-queries"
import { createTestRoot } from "../../setup/react-client"

const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)"
const ANY_COARSE_POINTER_QUERY = "(any-pointer: coarse)"
const ANY_HOVER_QUERY = "(any-hover: hover)"
const ALL_QUERIES = [
  FINE_POINTER_QUERY,
  ANY_COARSE_POINTER_QUERY,
  ANY_HOVER_QUERY,
] as const

function InputCapabilityProbe({ tick }: { readonly tick?: number }) {
  const capability = useInputCapability()
  const hasCoarsePointer = useHasCoarsePointer()
  const hasAnyHover = useHasAnyHover()

  return (
    <output
      data-capability={capability}
      data-coarse={String(hasCoarsePointer)}
      data-hover={String(hasAnyHover)}
      {...(tick !== undefined ? { "data-tick": String(tick) } : {})}
    >
      {`${capability}:${String(hasCoarsePointer)}:${String(hasAnyHover)}`}
    </output>
  )
}

function readProbe(container: HTMLElement) {
  const output = container.querySelector("output")
  return {
    capability: output?.getAttribute("data-capability") ?? null,
    coarse: output?.getAttribute("data-coarse") ?? null,
    hover: output?.getAttribute("data-hover") ?? null,
    tick: output?.getAttribute("data-tick") ?? null,
  }
}

describe("use-input-capability client subscriptions and live transitions", () => {
  it("tracks live client transitions independently across all three Input Capability media queries", () => {
    const media = installMediaQueries({
      [FINE_POINTER_QUERY]: true,
      [ANY_COARSE_POINTER_QUERY]: false,
      [ANY_HOVER_QUERY]: true,
    })

    const root = createTestRoot()
    root.render(createElement(InputCapabilityProbe))
    expect(readProbe(root.container)).toEqual({
      capability: "fine",
      coarse: "false",
      hover: "true",
      tick: null,
    })

    act(() => {
      media.setMatches(ANY_COARSE_POINTER_QUERY, true)
    })
    expect(readProbe(root.container)).toEqual({
      capability: "fine",
      coarse: "true",
      hover: "true",
      tick: null,
    })

    act(() => {
      media.setMatches(FINE_POINTER_QUERY, false)
    })
    expect(readProbe(root.container)).toEqual({
      capability: "coarse",
      coarse: "true",
      hover: "true",
      tick: null,
    })

    act(() => {
      media.setMatches(ANY_HOVER_QUERY, false)
    })
    expect(readProbe(root.container)).toEqual({
      capability: "coarse",
      coarse: "true",
      hover: "false",
      tick: null,
    })

    act(() => {
      media.setMatches(ANY_HOVER_QUERY, true)
      media.setMatches(FINE_POINTER_QUERY, true)
      media.setMatches(ANY_COARSE_POINTER_QUERY, false)
    })
    expect(readProbe(root.container)).toEqual({
      capability: "fine",
      coarse: "false",
      hover: "true",
      tick: null,
    })
  })

  it("evaluates independent hybrid-device states without collapsing coarse pointer and hover axes", () => {
    const media = installMediaQueries({
      [FINE_POINTER_QUERY]: true,
      [ANY_COARSE_POINTER_QUERY]: true,
      [ANY_HOVER_QUERY]: true,
    })

    const laptopRoot = createTestRoot()
    laptopRoot.render(createElement(InputCapabilityProbe))
    expect(readProbe(laptopRoot.container)).toEqual({
      capability: "fine",
      coarse: "true",
      hover: "true",
      tick: null,
    })
    laptopRoot.unmount()

    media.setMatches(FINE_POINTER_QUERY, false)
    const tabletWithMouseRoot = createTestRoot()
    tabletWithMouseRoot.render(createElement(InputCapabilityProbe))
    expect(readProbe(tabletWithMouseRoot.container)).toEqual({
      capability: "coarse",
      coarse: "true",
      hover: "true",
      tick: null,
    })
    tabletWithMouseRoot.unmount()
  })

  it("incurs zero post-mount matchMedia, subscribeMediaQuery, or addEventListener churn across 12 parent re-renders and tears down cleanly on unmount", () => {
    const media = installMediaQueries({
      [FINE_POINTER_QUERY]: true,
      [ANY_COARSE_POINTER_QUERY]: false,
      [ANY_HOVER_QUERY]: true,
    })
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const RERENDER_COUNT = 12

    function Harness({ tick }: { readonly tick: number }) {
      return (
        <InputCapabilityContext value={{ ssrInputCapability: "fine" }}>
          <InputCapabilityProbe tick={tick} />
        </InputCapabilityContext>
      )
    }

    const root = createTestRoot()
    root.render(createElement(Harness, { tick: 0 }))

    expect(readProbe(root.container)).toEqual({
      capability: "fine",
      coarse: "false",
      hover: "true",
      tick: "0",
    })
    const mountMatchMediaCalls = media.matchMedia.mock.calls.length
    expect(mountMatchMediaCalls).toBeGreaterThanOrEqual(ALL_QUERIES.length)
    expect(subscribeSpy).toHaveBeenCalledTimes(ALL_QUERIES.length)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(ALL_QUERIES.length)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)

    for (let tick = 1; tick <= RERENDER_COUNT; tick += 1) {
      root.render(createElement(Harness, { tick }))
    }

    expect(readProbe(root.container)).toEqual({
      capability: "fine",
      coarse: "false",
      hover: "true",
      tick: String(RERENDER_COUNT),
    })
    expect(media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
    expect(subscribeSpy).toHaveBeenCalledTimes(ALL_QUERIES.length)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(ALL_QUERIES.length)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)

    act(() => {
      media.setMatches(FINE_POINTER_QUERY, false)
    })
    root.render(createElement(Harness, { tick: RERENDER_COUNT + 1 }))
    expect(readProbe(root.container)).toEqual({
      capability: "coarse",
      coarse: "false",
      hover: "true",
      tick: String(RERENDER_COUNT + 1),
    })
    expect(media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
    expect(subscribeSpy).toHaveBeenCalledTimes(ALL_QUERIES.length)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(ALL_QUERIES.length)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)

    root.unmount()
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(
      ALL_QUERIES.length,
    )
    for (const query of ALL_QUERIES) {
      for (const instance of media.getInstances(query)) {
        expect(instance.activeListenerCount).toBe(0)
      }
    }
  })

  it("attaches zero matchMedia listeners under InputCapabilityContext overrides and subscribes cleanly when cleared", () => {
    const media = installMediaQueries({
      [FINE_POINTER_QUERY]: true,
      [ANY_COARSE_POINTER_QUERY]: true,
      [ANY_HOVER_QUERY]: true,
    })
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")

    function OverrideHarness({
      override,
    }: {
      readonly override?: InputCapability | undefined
    }) {
      return (
        <InputCapabilityContext
          value={{
            ...(override !== undefined ? { inputCapability: override } : {}),
            ssrInputCapability: "fine",
          }}
        >
          <InputCapabilityProbe />
        </InputCapabilityContext>
      )
    }

    const root = createTestRoot()
    root.render(createElement(OverrideHarness, { override: "coarse" }))

    expect(readProbe(root.container)).toEqual({
      capability: "coarse",
      coarse: "true",
      hover: "false",
      tick: null,
    })
    expect(media.matchMedia).toHaveBeenCalledTimes(0)
    expect(subscribeSpy).toHaveBeenCalledTimes(0)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(0)

    root.render(createElement(OverrideHarness, { override: "fine" }))
    expect(readProbe(root.container)).toEqual({
      capability: "fine",
      coarse: "false",
      hover: "true",
      tick: null,
    })
    expect(media.matchMedia).toHaveBeenCalledTimes(0)
    expect(subscribeSpy).toHaveBeenCalledTimes(0)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(0)

    root.render(createElement(OverrideHarness, { override: undefined }))
    expect(readProbe(root.container)).toEqual({
      capability: "fine",
      coarse: "true",
      hover: "true",
      tick: null,
    })
    expect(subscribeSpy).toHaveBeenCalledTimes(ALL_QUERIES.length)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(ALL_QUERIES.length)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)

    act(() => {
      media.setMatches(FINE_POINTER_QUERY, false)
    })
    expect(readProbe(root.container)).toEqual({
      capability: "coarse",
      coarse: "true",
      hover: "true",
      tick: null,
    })

    root.render(createElement(OverrideHarness, { override: "fine" }))
    expect(readProbe(root.container)).toEqual({
      capability: "fine",
      coarse: "false",
      hover: "true",
      tick: null,
    })
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(
      ALL_QUERIES.length,
    )
    for (const query of ALL_QUERIES) {
      for (const instance of media.getInstances(query)) {
        expect(instance.activeListenerCount).toBe(0)
      }
    }

    act(() => {
      media.setMatches(ANY_HOVER_QUERY, false)
    })
    expect(readProbe(root.container)).toEqual({
      capability: "fine",
      coarse: "false",
      hover: "true",
      tick: null,
    })
    expect(subscribeSpy).toHaveBeenCalledTimes(ALL_QUERIES.length)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(ALL_QUERIES.length)

    root.unmount()
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(
      ALL_QUERIES.length,
    )
  })
})
