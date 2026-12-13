import { afterEach, describe, expect, it, vi } from "vitest"

import {
  getMediaQuerySnapshot,
  subscribeMediaQuery,
} from "@/lib/media-query-store"

import { createMediaQueries } from "../../../setup/media-queries"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("media-query-store", () => {
  it("returns fallback snapshot and no-op unsubscribe with zero server-side mutable state when window is undefined", () => {
    expect(typeof window).toBe("undefined")

    const listener = vi.fn()
    const unsubscribe = subscribeMediaQuery("(min-width: 48rem)", listener)

    expect(getMediaQuerySnapshot("(min-width: 48rem)", false)).toBe(false)
    expect(getMediaQuerySnapshot("(min-width: 48rem)", true)).toBe(true)

    unsubscribe()
    expect(listener).not.toHaveBeenCalled()

    // Installing window later proves no stale server entry was cached in the store.
    const fake = createMediaQueries({ "(min-width: 48rem)": true })
    vi.stubGlobal("window", { matchMedia: fake.matchMedia })

    const clientListener = vi.fn()
    const unsubClient = subscribeMediaQuery(
      "(min-width: 48rem)",
      clientListener,
    )
    expect(fake.getInstances("(min-width: 48rem)")).toHaveLength(1)
    expect(getMediaQuerySnapshot("(min-width: 48rem)", false)).toBe(true)
    unsubClient()
  })

  it("shares a single MediaQueryList listener across N concurrent subscribers and tears it down when the last unmounts", () => {
    const query = "(min-width: 48rem)"
    const fake = createMediaQueries({ [query]: false })
    vi.stubGlobal("window", { matchMedia: fake.matchMedia })

    const listenerA = vi.fn()
    const listenerB = vi.fn()
    const listenerC = vi.fn()

    const unsubA = subscribeMediaQuery(query, listenerA)
    const unsubB = subscribeMediaQuery(query, listenerB)
    const unsubC = subscribeMediaQuery(query, listenerC)

    expect(fake.matchMedia).toHaveBeenCalledTimes(1)
    const instances = fake.getInstances(query)
    expect(instances).toHaveLength(1)
    const mql = instances[0]!
    expect(mql.addCalls).toBe(1)
    expect(mql.removeCalls).toBe(0)
    expect(mql.activeListenerCount).toBe(1)

    fake.setMatches(query, true)
    expect(getMediaQuerySnapshot(query)).toBe(true)
    expect(listenerA).toHaveBeenCalledTimes(1)
    expect(listenerB).toHaveBeenCalledTimes(1)
    expect(listenerC).toHaveBeenCalledTimes(1)

    // Unsubscribing first two subscribers keeps the single MQL listener alive.
    unsubA()
    unsubA() // Idempotent double-unsubscribe must not tear down siblings.
    unsubB()
    expect(mql.removeCalls).toBe(0)
    expect(mql.activeListenerCount).toBe(1)

    fake.setMatches(query, false)
    expect(listenerA).toHaveBeenCalledTimes(1)
    expect(listenerB).toHaveBeenCalledTimes(1)
    expect(listenerC).toHaveBeenCalledTimes(2)

    // Unsubscribing the final subscriber removes the underlying MQL listener cleanly.
    unsubC()
    expect(mql.removeCalls).toBe(1)
    expect(mql.activeListenerCount).toBe(0)

    // Re-subscribing later allocates a fresh MQL listener rather than reusing a torn-down entry.
    const listenerD = vi.fn()
    const unsubD = subscribeMediaQuery(query, listenerD)
    expect(fake.getInstances(query)).toHaveLength(2)
    expect(fake.getInstances(query)[1]!.addCalls).toBe(1)
    unsubD()
    expect(fake.getInstances(query)[1]!.removeCalls).toBe(1)
  })

  it("evaluates getMediaQuerySnapshot without leaking listeners when no subscribers exist", () => {
    const query = "(hover: hover) and (pointer: fine)"
    const fake = createMediaQueries({ [query]: true })
    vi.stubGlobal("window", { matchMedia: fake.matchMedia })

    expect(getMediaQuerySnapshot(query, false)).toBe(true)
    const instances = fake.getInstances(query)
    expect(instances).toHaveLength(1)
    expect(instances[0]!.addCalls).toBe(0)
    expect(instances[0]!.activeListenerCount).toBe(0)
  })

  it("tracks distinct queries independently", () => {
    const queryA = "(min-width: 40rem)"
    const queryB = "(any-pointer: coarse)"
    const fake = createMediaQueries({ [queryA]: false, [queryB]: true })
    vi.stubGlobal("window", { matchMedia: fake.matchMedia })

    const listenerA = vi.fn()
    const listenerB = vi.fn()

    const unsubA = subscribeMediaQuery(queryA, listenerA)
    const unsubB = subscribeMediaQuery(queryB, listenerB)

    expect(fake.getInstances(queryA)).toHaveLength(1)
    expect(fake.getInstances(queryB)).toHaveLength(1)

    fake.setMatches(queryA, true)
    expect(listenerA).toHaveBeenCalledTimes(1)
    expect(listenerB).not.toHaveBeenCalled()

    unsubA()
    expect(fake.getInstances(queryA)[0]!.removeCalls).toBe(1)
    expect(fake.getInstances(queryB)[0]!.removeCalls).toBe(0)

    unsubB()
    expect(fake.getInstances(queryB)[0]!.removeCalls).toBe(1)
  })

  it("observes a consistent viewport in the first listener when one resize crosses two breakpoints", () => {
    const media = createMediaQueries()
    media.setWidth(1100)
    vi.stubGlobal("window", { matchMedia: media.matchMedia })
    const large = "(min-width: 64rem)"
    const small = "(min-width: 640px)"
    const snapshots: boolean[][] = []
    const observe = () => {
      snapshots.push([
        getMediaQuerySnapshot(large),
        getMediaQuerySnapshot(small),
      ])
    }
    const offLarge = subscribeMediaQuery(large, observe)
    const offSmall = subscribeMediaQuery(small, observe)
    try {
      observe()
      media.setWidth(400)
      expect(snapshots).toEqual([
        [true, true],
        [false, false],
        [false, false],
      ])
    } finally {
      offLarge()
      offSmall()
    }
  })

  it("isolates duplicate registrations of the same listener callback so unsubscribing one keeps the other active", () => {
    const query = "(min-width: 48rem)"
    const fake = createMediaQueries({ [query]: false })
    vi.stubGlobal("window", { matchMedia: fake.matchMedia })

    const sharedListener = vi.fn()
    const unsubFirst = subscribeMediaQuery(query, sharedListener)
    const unsubSecond = subscribeMediaQuery(query, sharedListener)

    const mql = fake.getInstances(query)[0]!
    expect(mql.activeListenerCount).toBe(1)

    fake.setMatches(query, true)
    expect(sharedListener).toHaveBeenCalledTimes(2)

    // Unsubscribing only the first registration must NOT drop the second.
    unsubFirst()
    expect(mql.removeCalls).toBe(0)
    expect(mql.activeListenerCount).toBe(1)

    fake.setMatches(query, false)
    expect(sharedListener).toHaveBeenCalledTimes(3)

    unsubSecond()
    expect(mql.removeCalls).toBe(1)
    expect(mql.activeListenerCount).toBe(0)
  })
})
