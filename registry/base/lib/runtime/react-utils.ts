"use client"

import {
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react"

/**
 * SSR-safe `useLayoutEffect` that falls back to `useEffect` in non-DOM
 * environments to avoid React SSR warnings.
 */
export const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

/**
 * Merges multiple React 19 callback or object refs into a single callback ref
 * that preserves React 19 callback ref cleanup return values (falling back to
 * calling `ref(null)` when a callback ref returns no cleanup function).
 */
export function mergeRefs<T>(
  ...refs: ReadonlyArray<Ref<T> | undefined>
): (value: T | null) => () => void {
  return (value: T | null) => {
    const cleanups: Array<() => void> = []

    for (const ref of refs) {
      if (ref == null) {
        continue
      }
      if (typeof ref === "function") {
        const cleanup = ref(value)
        if (typeof cleanup === "function") {
          cleanups.push(cleanup)
        } else if (value !== null) {
          cleanups.push(() => {
            ref(null)
          })
        }
      } else {
        ref.current = value
        if (value !== null) {
          cleanups.push(() => {
            ref.current = null
          })
        }
      }
    }

    return () => {
      for (const cleanup of cleanups) {
        cleanup()
      }
    }
  }
}

/**
 * Memoized React 19 ref merger so JSX call sites avoid detaching and
 * re-attaching refs on every render while preserving callback ref cleanups.
 */
export function useMergedRefs<T>(
  refA: Ref<T> | undefined,
  refB?: Ref<T> | undefined,
  refC?: Ref<T> | undefined,
  refD?: Ref<T> | undefined,
): (value: T | null) => () => void {
  return useMemo(
    () => mergeRefs(refA, refB, refC, refD),
    [refA, refB, refC, refD],
  )
}

/**
 * Extracts a non-empty static `id` prop from an element-form Base UI `render`
 * prop, or returns `undefined` for function-form / absent `render` values.
 */
export function getRenderElementId(render: unknown): string | undefined {
  if (
    isValidElement<{ readonly id?: unknown }>(render) &&
    typeof render.props.id === "string" &&
    render.props.id.length > 0
  ) {
    return render.props.id
  }
  return undefined
}

export interface UseSyncedRenderElementIdOptions<
  TElement extends HTMLElement = HTMLElement,
> {
  readonly render?: unknown
  readonly id?: string | undefined
  readonly fallbackId?: string | undefined
  readonly ref?: Ref<TElement> | undefined
  /**
   * Optional readiness flag for Pass-2 slot-portal consumers whose DOM element
   * mounts after the portal target attaches. Defaults to `true`.
   */
  readonly ready?: boolean | undefined
}

export interface SyncedRenderElementIdResult<
  TElement extends HTMLElement = HTMLElement,
> {
  /**
   * Static fallback ID to pass into the rendered element's `id` prop. Never
   * reflects the mounted DOM `id` derived from a custom `render` override so
   * changing or removing `render` cannot create a sticky feedback loop.
   */
  readonly fallbackId: string
  /**
   * Effective mounted DOM `id` for `aria-labelledby`, `aria-describedby`, or
   * `aria-controls` consumers (tracks custom `render` DOM `id` overrides once
   * mounted, falling back immediately to `fallbackId` when `render` changes or
   * is removed).
   */
  readonly syncedId: string
  /** Merged ref combining internal DOM measurement with the caller's `ref`. */
  readonly ref: (node: TElement | null) => () => void
}

/**
 * Synchronizes a custom `render` element's mounted DOM `id` (both element-form
 * and function-form) without feeding the derived DOM `id` back into the
 * rendered element's `id` prop (`Coding Standards` §4).
 */
export function useSyncedRenderElementId<
  TElement extends HTMLElement = HTMLElement,
>({
  render,
  id: idProp,
  fallbackId: fallbackIdProp,
  ref,
  ready = true,
}: UseSyncedRenderElementIdOptions<TElement> = {}): SyncedRenderElementIdResult<TElement> {
  const generatedId = useId()
  const fallbackId =
    getRenderElementId(render) ?? idProp ?? fallbackIdProp ?? generatedId
  const elementRef = useRef<TElement | null>(null)
  const renderKind: "none" | "function" | "element" =
    render === undefined
      ? "none"
      : typeof render === "function"
        ? "function"
        : "element"
  const renderElementType = isValidElement(render) ? render.type : null
  const [mountedIdState, setMountedIdState] = useState<{
    readonly renderKind: "function" | "element"
    readonly renderElementType: unknown
    readonly fallbackId: string
    readonly id: string
  } | null>(null)

  const activeMountedId =
    renderKind !== "none" &&
    ready &&
    mountedIdState !== null &&
    mountedIdState.renderKind === renderKind &&
    mountedIdState.renderElementType === renderElementType &&
    mountedIdState.fallbackId === fallbackId
      ? mountedIdState.id
      : null

  const mergedRef = useMergedRefs<TElement>(elementRef, ref)

  useIsomorphicLayoutEffect(() => {
    if (!ready || renderKind === "none") {
      setMountedIdState((prev) => (prev === null ? prev : null))
      return
    }
    const domId = elementRef.current?.id
    const nextMountedId =
      domId !== undefined && domId.length > 0 && domId !== fallbackId
        ? domId
        : null
    setMountedIdState((prev) => {
      if (nextMountedId === null) {
        return prev === null ? prev : null
      }
      if (
        prev !== null &&
        prev.renderKind === renderKind &&
        prev.renderElementType === renderElementType &&
        prev.fallbackId === fallbackId &&
        prev.id === nextMountedId
      ) {
        return prev
      }
      return {
        renderKind,
        renderElementType,
        fallbackId,
        id: nextMountedId,
      }
    })
  }, [fallbackId, ready, render, renderElementType, renderKind])

  return {
    fallbackId,
    syncedId: activeMountedId ?? fallbackId,
    ref: mergedRef,
  }
}

export interface TitleRegistryResult {
  /** Ordered deduplicated list of registered explicit title element IDs. */
  readonly titleIds: readonly string[]
  /** Primary (first) registered explicit title ID, or `null` when none is registered. */
  readonly titleId: string | null
  /** Whether at least one title (with or without an explicit ID) is currently mounted. */
  readonly hasMountedTitle: boolean
  /**
   * Stable callback (identity never churns when titles register or unregister).
   * Pass an element `id` for `aria-labelledby` wiring, or omit it to track
   * mounted-title presence only. Returns an ownership-scoped, idempotent
   * cleanup function safe under same-ID two-owner handover.
   */
  readonly registerTitle: (id?: string) => () => void
}

interface TitleRegistrationEntry {
  readonly id: string | undefined
}

/**
 * Tracks mounted overlay titles and explicit title IDs with a referentially
 * stable `registerTitle` callback and per-registration ownership so same-ID
 * two-owner handovers never lose registration when the departing owner unmounts.
 */
export function useTitleRegistry(): TitleRegistryResult {
  const [entries, setEntries] = useState<readonly TitleRegistrationEntry[]>(
    () => [],
  )

  const registerTitle = useCallback((id?: string) => {
    const entry: TitleRegistrationEntry = { id }
    setEntries((previous) => [...previous, entry])

    let unregistered = false
    return () => {
      if (unregistered) {
        return
      }
      unregistered = true
      setEntries((previous) => {
        const next = previous.filter((item) => item !== entry)
        return next.length === previous.length ? previous : next
      })
    }
  }, [])

  const titleIds = useMemo<readonly string[]>(() => {
    const ids: string[] = []
    const seen = new Set<string>()
    for (const entry of entries) {
      if (entry.id !== undefined && !seen.has(entry.id)) {
        seen.add(entry.id)
        ids.push(entry.id)
      }
    }
    return ids
  }, [entries])

  return {
    titleIds,
    titleId: titleIds[0] ?? null,
    hasMountedTitle: entries.length > 0,
    registerTitle,
  }
}
