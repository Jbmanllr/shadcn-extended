interface ListenerRegistration {
  readonly callback: () => void
}

interface MediaQueryStoreEntry {
  readonly mql: MediaQueryList
  readonly listeners: Set<ListenerRegistration>
  readonly handleChange: () => void
}

let clientStores: Map<string, MediaQueryStoreEntry> | null = null

function canUseMatchMedia(): boolean {
  return (
    typeof window !== "undefined" && typeof window.matchMedia === "function"
  )
}

function getClientStores(): Map<string, MediaQueryStoreEntry> {
  if (clientStores === null) {
    clientStores = new Map()
  }
  return clientStores
}

function noop(): void {}

/**
 * Subscribes to a CSS media query using a client-only reference-counted
 * singleton `MediaQueryList` listener per unique query string.
 * Maintains zero server-side mutable state when `window.matchMedia` is absent.
 */
export function subscribeMediaQuery(
  query: string,
  listener: () => void,
): () => void {
  if (!canUseMatchMedia()) {
    return noop
  }

  const stores = getClientStores()
  let entry = stores.get(query)

  if (entry === undefined) {
    const mql = window.matchMedia(query)
    const listeners = new Set<ListenerRegistration>()
    const handleChange = () => {
      for (const registration of [...listeners]) {
        if (listeners.has(registration)) {
          registration.callback()
        }
      }
    }
    mql.addEventListener("change", handleChange)
    entry = { mql, listeners, handleChange }
    stores.set(query, entry)
  }

  const registration: ListenerRegistration = { callback: listener }
  entry.listeners.add(registration)
  let unsubscribed = false
  const activeEntry = entry

  return () => {
    if (unsubscribed) {
      return
    }
    unsubscribed = true
    activeEntry.listeners.delete(registration)

    if (activeEntry.listeners.size === 0) {
      activeEntry.mql.removeEventListener("change", activeEntry.handleChange)
      if (stores.get(query) === activeEntry) {
        stores.delete(query)
      }
    }
  }
}

/**
 * Evaluates the current match state for a CSS media query on the client,
 * reusing an active store entry when subscribed and returning `fallback`
 * on the server without creating mutable server-side state.
 */
export function getMediaQuerySnapshot(
  query: string,
  fallback = false,
): boolean {
  if (!canUseMatchMedia()) {
    return fallback
  }

  const existing = clientStores?.get(query)
  if (existing !== undefined) {
    return existing.mql.matches
  }

  return window.matchMedia(query).matches
}
