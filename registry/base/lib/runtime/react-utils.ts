"use client"

import { useEffect, useLayoutEffect, useMemo, type Ref } from "react"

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
