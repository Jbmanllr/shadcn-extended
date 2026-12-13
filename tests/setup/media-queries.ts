import { onTestFinished, vi } from "vitest"

interface FakeMediaQueryList {
  readonly matches: boolean
  readonly media: string
  readonly addCalls: number
  readonly removeCalls: number
  readonly activeListenerCount: number
  addEventListener(type: string, listener: EventListener): void
  removeEventListener(type: string, listener: EventListener): void
  dispatchChange(): void
}

export function createMediaQueries(
  initialMatches: Record<string, boolean> = {},
) {
  const created = new Map<string, FakeMediaQueryList[]>()

  const overrides = new Map(Object.entries(initialMatches))
  const addEventListenerSpy = vi.fn()
  const removeEventListenerSpy = vi.fn()
  let width: number | undefined

  function matches(query: string) {
    if (width !== undefined) {
      const match = /\(min-width:\s*([\d.]+)(rem|px)\)/.exec(query)
      if (match)
        return width >= Number(match[1]) * (match[2] === "rem" ? 16 : 1)
    }
    return overrides.get(query) ?? false
  }

  const matchMedia = vi.fn((query: string): MediaQueryList => {
    const listeners = new Set<EventListener>()
    let addCalls = 0
    let removeCalls = 0

    const mql: FakeMediaQueryList = {
      get matches() {
        return matches(query)
      },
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
          addEventListenerSpy(query, type, listener)
          addCalls += 1
          listeners.add(listener)
        }
      },
      removeEventListener(type: string, listener: EventListener) {
        if (type === "change") {
          removeEventListenerSpy(query, type, listener)
          removeCalls += 1
          listeners.delete(listener)
        }
      },
      dispatchChange() {
        const event = {
          type: "change",
          matches: mql.matches,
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
    addEventListenerSpy,
    removeEventListenerSpy,
    setMatches(query: string, value: boolean) {
      overrides.set(query, value)
      for (const list of [...(created.get(query) ?? [])]) list.dispatchChange()
    },
    setWidth(px: number) {
      width = px
      // Reading any query during dispatch must see the new viewport.
      for (const lists of [...created.values()]) {
        for (const list of [...lists]) list.dispatchChange()
      }
    },
    getInstances(query: string): readonly FakeMediaQueryList[] {
      return created.get(query) ?? []
    },
  }
}

export function installMediaQueries(
  initialMatches: Record<string, boolean> = {},
) {
  const media = createMediaQueries(initialMatches)
  vi.stubGlobal("matchMedia", media.matchMedia)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  return media
}
