"use client"

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react"

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

function isCanceledDetails(details: unknown): boolean {
  return (
    typeof details === "object" &&
    details !== null &&
    "isCanceled" in details &&
    (details as { readonly isCanceled?: unknown }).isCanceled === true
  )
}

type StagedValueOverlayOpenChangeHandler = {
  bivarianceHack(open: boolean, details?: unknown): void
}["bivarianceHack"]

type CloseObserverRegistrar = (callback: () => void) => (() => void) | void

function noop(): void {}

/**
 * Structural root prop shape shared by `useAdaptiveOverlay().root` and
 * standalone `Dialog`, `Sheet`, and `Drawer` root objects without importing
 * any overlay module.
 */
export interface StagedValueOverlayRootLike {
  readonly open?: boolean | undefined
  readonly onOpenChange?: StagedValueOverlayOpenChangeHandler | undefined
  readonly onOpenChangeComplete?:
    | (((open: boolean) => void) & {
        readonly observeClose?: CloseObserverRegistrar | undefined
      })
    | undefined
}

/**
 * Structural overlay wrapper shape accepted by `bindOverlay()`.
 */
export interface StagedValueOverlayLike {
  readonly root: StagedValueOverlayRootLike
}

interface StagedValueBaseOptions<T> {
  /** Called when a staged draft is committed or reset to a different value. */
  readonly onValueChange?: ((value: T) => void) | undefined
  /**
   * Custom equality comparator used for `isDirty` and change deduplication.
   * Defaults to `Object.is`.
   */
  readonly isEqual?: ((a: T, b: T) => boolean) | undefined
}

export type UseStagedValueOptions<T> = StagedValueBaseOptions<T> &
  (
    | {
        /** Controlled committed value. */
        readonly value: T
        /** Optional initial fallback value (ignored while `value` is provided). */
        readonly defaultValue?: T | undefined
      }
    | {
        readonly value?: T | undefined
        /** Initial committed value for uncontrolled usage. */
        readonly defaultValue: T
      }
  )

export interface UseStagedValueResult<T> {
  /** Current committed value (mirrors controlled `value` when provided). */
  readonly committed: T
  /** Live Staged Draft edited inside the overlay before confirmation. */
  readonly draft: T
  /** Updates the Staged Draft without invoking `onValueChange`. */
  readonly setDraft: Dispatch<SetStateAction<T>>
  /** Whether `draft` differs from `committed` according to `isEqual`. */
  readonly isDirty: boolean
  /**
   * Commits `overrideValue` (when passed) or the current `draft`, updates
   * internal committed state when uncontrolled, and invokes `onValueChange`
   * when the committed value changes.
   */
  readonly commit: (overrideValue?: T) => void
  /** Resets `draft` back to `committed` without invoking `onValueChange`. */
  readonly discard: () => void
  /**
   * Sets both `committed` (when uncontrolled) and `draft` to `nextValue` and
   * invokes `onValueChange` when the committed value changes.
   */
  readonly reset: (nextValue: T) => void
  /**
   * Non-destructively wraps an overlay object (such as `useAdaptiveOverlay()`
   * or a standalone `{ root: { onOpenChangeComplete } }`) to discard
   * uncommitted drafts after exit animations complete and sync drafts on open.
   */
  readonly bindOverlay: <TOverlay extends StagedValueOverlayLike>(
    overlay: TOverlay,
  ) => TOverlay
}

/**
 * Overlay-agnostic Staged Draft hook for buffering draft edits inside
 * `Dialog`, `Sheet`, and `Drawer` overlays with explicit `Apply` (`commit`),
 * `Cancel` (`discard`), and `Reset` (`reset`) semantics.
 */
export function useStagedValue<T>(
  options: UseStagedValueOptions<T>,
): UseStagedValueResult<T> {
  const { onValueChange, isEqual: isEqualProp } = options
  const isEqual = isEqualProp ?? Object.is

  const hasExplicitValueKey = Object.hasOwn(options, "value")
  const hasExplicitDefaultKey = Object.hasOwn(options, "defaultValue")
  const isControlled =
    options.value !== undefined ||
    (hasExplicitValueKey && !hasExplicitDefaultKey)

  const initialValue = (
    isControlled ? options.value : options.defaultValue
  ) as T

  const [uncontrolledCommitted, setUncontrolledCommitted] =
    useState<T>(initialValue)
  const committed: T = isControlled
    ? (options.value as T)
    : uncontrolledCommitted

  // Keep the baseline with the edit. A new controlled reference can clear
  // an edit once, but cannot schedule another render when no edit remains.
  const [edit, setEdit] = useState<{ baseline: T; value: T } | null>(null)
  const currentEdit = edit !== null && isEqual(edit.baseline, committed)
  if (edit !== null && !currentEdit) setEdit(null)
  const draft = currentEdit ? edit.value : committed
  const isDirty = !isEqual(draft, committed)

  const snapshot = {
    committed,
    draft,
    isControlled,
    isEqual,
    onValueChange,
  }
  const latestRef = useRef(snapshot)

  useIsomorphicLayoutEffect(() => {
    latestRef.current = snapshot
  })

  const setDraft: Dispatch<SetStateAction<T>> = useCallback((action) => {
    const latest = latestRef.current
    const nextDraft =
      typeof action === "function"
        ? (action as (prev: T) => T)(latest.draft)
        : action
    latest.draft = nextDraft
    setEdit({ baseline: latest.committed, value: nextDraft })
  }, [])

  const applyCommittedValue = useCallback((nextValue: T) => {
    const latest = latestRef.current
    const changed = !latest.isEqual(nextValue, latest.committed)

    latest.draft = nextValue
    setEdit(
      latest.isControlled
        ? { baseline: latest.committed, value: nextValue }
        : null,
    )

    if (!latest.isControlled && changed) {
      latest.committed = nextValue
      setUncontrolledCommitted(nextValue)
    }

    if (changed) {
      latest.onValueChange?.(nextValue)
    }
  }, [])

  const commit = useCallback(
    (...args: [] | [overrideValue?: T]) => {
      const nextValue =
        args.length > 0 ? (args[0] as T) : latestRef.current.draft
      applyCommittedValue(nextValue)
    },
    [applyCommittedValue],
  )

  const discard = useCallback(() => {
    const latest = latestRef.current
    if (Object.is(latest.draft, latest.committed)) {
      return
    }
    latest.draft = latest.committed
    setEdit(null)
  }, [])

  const discardIfDirty = useCallback(() => {
    const latest = latestRef.current
    if (latest.isEqual(latest.draft, latest.committed)) {
      return
    }
    latest.draft = latest.committed
    setEdit(null)
  }, [])

  const reset = useCallback(
    (nextValue: T) => {
      applyCommittedValue(nextValue)
    },
    [applyCommittedValue],
  )

  const [closeBinding] = useState(() => {
    const seen = new Set<CloseObserverRegistrar>()
    const committedRegistrars = new Set<CloseObserverRegistrar>()
    const active = new Map<CloseObserverRegistrar, () => void>()
    let sawBind = false
    let committedOpen = false
    let observedOpen: boolean | undefined = undefined
    let onClose: () => void = noop
    let onOpenTransition: () => void = noop
    let disposed = false
    let flushScheduled = false
    const notify = () => onClose()

    function applySync(): void {
      flushScheduled = false
      if (disposed) return
      if (sawBind) {
        committedRegistrars.clear()
        for (const registrar of seen) {
          committedRegistrars.add(registrar)
        }
        seen.clear()
        sawBind = false
      }
      for (const [registrar, unsubscribe] of active) {
        if (!committedRegistrars.has(registrar)) {
          unsubscribe()
          active.delete(registrar)
        }
      }
      for (const registrar of committedRegistrars) {
        if (!active.has(registrar)) {
          const cleanup = registrar(notify)
          active.set(registrar, typeof cleanup === "function" ? cleanup : noop)
        }
      }
      if (observedOpen !== undefined) {
        const nextOpen = observedOpen
        observedOpen = undefined
        if (nextOpen !== committedOpen) {
          committedOpen = nextOpen
          if (nextOpen) {
            onOpenTransition()
          }
        }
      }
    }

    return {
      record(
        registrar: CloseObserverRegistrar | undefined,
        nextOpen: boolean | undefined,
      ): void {
        sawBind = true
        if (registrar !== undefined) {
          seen.add(registrar)
        }
        if (nextOpen !== undefined) {
          observedOpen = nextOpen
        }
        if (!flushScheduled) {
          flushScheduled = true
          queueMicrotask(applySync)
        }
      },
      sync(closeCallback: () => void, openCallback: () => void): void {
        disposed = false
        onClose = closeCallback
        onOpenTransition = openCallback
        applySync()
      },
      clear(): void {
        disposed = true
        for (const unsubscribe of active.values()) unsubscribe()
        active.clear()
      },
    }
  })

  const bindOverlay = useCallback(
    <TOverlay extends StagedValueOverlayLike>(overlay: TOverlay): TOverlay => {
      const nextOpen = overlay.root.open
      const origOnOpenChange = overlay.root.onOpenChange
      const origOnOpenChangeComplete = overlay.root.onOpenChangeComplete

      closeBinding.record(
        origOnOpenChangeComplete?.observeClose,
        typeof nextOpen === "boolean" ? nextOpen : undefined,
      )
      const boundRoot: StagedValueOverlayRootLike = {
        ...overlay.root,
        ...(origOnOpenChange !== undefined
          ? {
              onOpenChange(open: boolean, details?: unknown) {
                origOnOpenChange(open, details)
                if (open && nextOpen !== true && !isCanceledDetails(details)) {
                  discard()
                }
              },
            }
          : {}),
        onOpenChangeComplete: origOnOpenChangeComplete?.observeClose
          ? origOnOpenChangeComplete
          : (completedOpen: boolean) => {
              origOnOpenChangeComplete?.(completedOpen)
              if (!completedOpen) {
                discard()
              }
            },
      }

      return {
        ...overlay,
        root: boundRoot,
      }
    },
    [closeBinding, discard],
  )

  useIsomorphicLayoutEffect(() => {
    closeBinding.sync(discard, discardIfDirty)
  })
  useIsomorphicLayoutEffect(() => () => closeBinding.clear(), [closeBinding])

  return useMemo<UseStagedValueResult<T>>(
    () => ({
      committed,
      draft,
      setDraft,
      isDirty,
      commit,
      discard,
      reset,
      bindOverlay,
    }),
    [bindOverlay, commit, committed, discard, draft, isDirty, reset, setDraft],
  )
}
