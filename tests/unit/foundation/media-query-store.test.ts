import { afterEach, describe, expect, it, vi } from "vitest"

import {
  getMediaQuerySnapshot,
  subscribeMediaQuery,
} from "@/lib/media-query-store"

interface FakeMediaQueryList {
  matches: boolean
  readonly media: string
  readonly addCalls: number
  readonly removeCalls: number
  readonly activeListenerCount: number
  addEventListener(type: string, listener: EventListener): void
  removeEventListener(type: string, listener: EventListener): void
  dispatchChange(nextMatches: boolean): void
}

function createFakeMatchMedia(initialMatches: Record<string, boolean> = {}) {
  const created = new Map<string, FakeMediaQueryList[]>()

  const matchMedia = vi.fn((query: string): MediaQueryList => {
    const listeners = new Set<EventListener>()
    let addCalls = 0
    let removeCalls = 0

    const mql: FakeMediaQueryList = {
      matches: initialMatches[query] ?? false,
      media: query,
      get addCalls() {
        return addCalls
      },
      get removeCalls() {
        return removeCalls
      },
      get activeListenerCount() {
        return listeners.size
      },
      addEventListener(type: string, listener: EventListener) {
        if (type === "change") {
          addCalls += 1
          listeners.add(listener)
        }
      },
      removeEventListener(type: string, listener: EventListener) {
        if (type === "change") {
          removeCalls += 1
          listeners.delete(listener)
        }
      },
      dispatchChange(nextMatches: boolean) {
        mql.matches = nextMatches
        const event = {
          type: "change",
          matches: nextMatches,
          media: query,
        } as unknown as MediaQueryListEvent
        for (const listener of [...listeners]) {
          listener(event)
        }
      },
    }

    const list = created.get(query) ?? []
    list.push(mql)
    created.set(query, list)

    return mql as unknown as MediaQueryList
  })

  return {
    matchMedia,
    getInstances(query: string): readonly FakeMediaQueryList[] {
      return created.get(query) ?? []
    },
  }
}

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
    const fake = createFakeMatchMedia({ "(min-width: 48rem)": true })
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
    const fake = createFakeMatchMedia({ [query]: false })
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

    mql.dispatchChange(true)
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

    mql.dispatchChange(false)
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
    const fake = createFakeMatchMedia({ [query]: true })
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
    const fake = createFakeMatchMedia({ [queryA]: false, [queryB]: true })
    vi.stubGlobal("window", { matchMedia: fake.matchMedia })

    const listenerA = vi.fn()
    const listenerB = vi.fn()

    const unsubA = subscribeMediaQuery(queryA, listenerA)
    const unsubB = subscribeMediaQuery(queryB, listenerB)

    expect(fake.getInstances(queryA)).toHaveLength(1)
    expect(fake.getInstances(queryB)).toHaveLength(1)

    fake.getInstances(queryA)[0]!.dispatchChange(true)
    expect(listenerA).toHaveBeenCalledTimes(1)
    expect(listenerB).not.toHaveBeenCalled()

    unsubA()
    expect(fake.getInstances(queryA)[0]!.removeCalls).toBe(1)
    expect(fake.getInstances(queryB)[0]!.removeCalls).toBe(0)

    unsubB()
    expect(fake.getInstances(queryB)[0]!.removeCalls).toBe(1)
  })

  it("isolates duplicate registrations of the same listener callback so unsubscribing one keeps the other active", () => {
    const query = "(min-width: 48rem)"
    const fake = createFakeMatchMedia({ [query]: false })
    vi.stubGlobal("window", { matchMedia: fake.matchMedia })

    const sharedListener = vi.fn()
    const unsubFirst = subscribeMediaQuery(query, sharedListener)
    const unsubSecond = subscribeMediaQuery(query, sharedListener)

    const mql = fake.getInstances(query)[0]!
    expect(mql.activeListenerCount).toBe(1)

    mql.dispatchChange(true)
    expect(sharedListener).toHaveBeenCalledTimes(2)

    // Unsubscribing only the first registration must NOT drop the second.
    unsubFirst()
    expect(mql.removeCalls).toBe(0)
    expect(mql.activeListenerCount).toBe(1)

    mql.dispatchChange(false)
    expect(sharedListener).toHaveBeenCalledTimes(3)

    unsubSecond()
    expect(mql.removeCalls).toBe(1)
    expect(mql.activeListenerCount).toBe(0)
  })
})
