"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import type { EdgeDirection } from "@/lib/responsive-engine"

export type SelectionCommitMode = "immediate" | "staged"

export type SelectionCommitSurfaceKind = "native" | "drawer" | "sheet"

export type SelectionCommitInput =
  | SelectionCommitMode
  | Partial<Record<SelectionCommitSurfaceKind, SelectionCommitMode>>

export type StagedDismissPolicy = "discard" | "commit" | "prevent"

export type DraftBuffer<T> =
  | { readonly active: false }
  | { readonly active: true; readonly value: T; readonly staged: boolean }

export interface SelectionCommitOpenChangeDetails {
  readonly reason: string
  readonly event?: Event | undefined
  cancel(): void
  readonly isCanceled: boolean
}

export interface SelectionCommitState<T = unknown> {
  readonly value: T
  readonly committedValue: T
  readonly mode: SelectionCommitMode
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly canCommit: boolean
}

export interface SelectionCommitActions<T = unknown> {
  readonly select: (next: T | ((prev: T) => T)) => void
  readonly commit: () => boolean
  readonly clear: () => void
  readonly reset: () => void
  readonly cancel: () => void
}

export interface SelectionCommitMeta {
  readonly activeSurface: SelectionCommitSurfaceKind
  readonly edge: EdgeDirection | undefined
  readonly hasVirtualKeyboardProvider: boolean
  readonly dismissPolicy: StagedDismissPolicy
  readonly initialFocusRef: RefObject<HTMLElement | null>
  readonly popupRef: RefObject<HTMLElement | null>
}

export interface SelectionCommitContextValue<T = unknown> {
  readonly state: SelectionCommitState<T>
  readonly actions: SelectionCommitActions<T>
  readonly meta: SelectionCommitMeta
}

export interface SelectionDateRange {
  readonly from?: Date | undefined
  readonly to?: Date | undefined
}

export const IMMEDIATE_COMMIT_DEFAULTS: Readonly<
  Record<SelectionCommitSurfaceKind, SelectionCommitMode>
> = Object.freeze({
  native: "immediate",
  drawer: "immediate",
  sheet: "immediate",
})

export const STAGED_ADAPTED_COMMIT_DEFAULTS: Readonly<
  Record<SelectionCommitSurfaceKind, SelectionCommitMode>
> = Object.freeze({
  native: "immediate",
  drawer: "staged",
  sheet: "staged",
})

const INACTIVE_DRAFT: DraftBuffer<never> = Object.freeze({ active: false })

const PREVENTABLE_DISMISS_REASONS = new Set<string>([
  "outside-press",
  "swipe",
  "escape-key",
  "close-watcher",
])

function isUpdater<T>(next: T | ((prev: T) => T)): next is (prev: T) => T {
  return typeof next === "function"
}

/**
 * Normalizes concrete Native Surface literals (`"popover"`, `"dialog"`,
 * `"combobox"`, `"select"`, `"bar"`, etc.) to `"native"`, preserving `"drawer"`
 * and `"sheet"`.
 */
export function normalizeCommitSurface(
  surface: string,
): SelectionCommitSurfaceKind {
  if (surface === "drawer") {
    return "drawer"
  }
  if (surface === "sheet") {
    return "sheet"
  }
  return "native"
}

/**
 * Resolves a scalar or per-Surface `commitMode` against the active Surface and
 * component defaults in O(1) time.
 */
export function resolveCommitMode(
  commitMode: SelectionCommitInput | undefined,
  surface: string,
  defaults:
    | SelectionCommitMode
    | Readonly<
        Record<SelectionCommitSurfaceKind, SelectionCommitMode>
      > = IMMEDIATE_COMMIT_DEFAULTS,
): SelectionCommitMode {
  const normalizedSurface = normalizeCommitSurface(surface)
  const surfaceDefault =
    typeof defaults === "string" ? defaults : defaults[normalizedSurface]

  if (commitMode === undefined) {
    return surfaceDefault
  }
  if (typeof commitMode === "string") {
    return commitMode
  }
  return commitMode[normalizedSurface] ?? surfaceDefault
}

/**
 * Default scalar comparator using `Object.is`.
 */
export function areValuesEqual<T>(a: T, b: T): boolean {
  return Object.is(a, b)
}

/**
 * Length-first O(n) order-insensitive comparator for multi-select arrays.
 * Uses `Set` when no custom item predicate is supplied, or matched-index
 * comparison when a custom `isItemEqual` predicate is provided.
 */
export function areSetValuesEqual<T>(
  a: readonly T[],
  b: readonly T[],
  isItemEqual?: (x: T, y: T) => boolean,
): boolean {
  if (Object.is(a, b)) {
    return true
  }
  if (a.length !== b.length) {
    return false
  }
  if (a.length === 0) {
    return true
  }
  if (a.length === 1) {
    const firstA = a[0] as T
    const firstB = b[0] as T
    return isItemEqual ? isItemEqual(firstA, firstB) : Object.is(firstA, firstB)
  }

  if (isItemEqual === undefined) {
    const setA = new Set<T>(a)
    const setB = new Set<T>(b)
    if (setA.size !== setB.size) {
      return false
    }
    for (const item of setA) {
      if (!setB.has(item)) {
        return false
      }
    }
    return true
  }

  const matched = new Uint8Array(b.length)
  for (let i = 0; i < a.length; i += 1) {
    const itemA = a[i] as T
    let found = false
    for (let j = 0; j < b.length; j += 1) {
      if (matched[j] === 0 && isItemEqual(itemA, b[j] as T)) {
        matched[j] = 1
        found = true
        break
      }
    }
    if (!found) {
      return false
    }
  }
  return true
}

/**
 * Timestamp comparator for `Date | undefined | null`.
 */
export function areDatesEqual(
  a: Date | undefined | null,
  b: Date | undefined | null,
): boolean {
  if (a === b) {
    return true
  }
  if (a == null || b == null) {
    return false
  }
  return Object.is(a.getTime(), b.getTime())
}

/**
 * Timestamp comparator for `{ from?: Date; to?: Date } | undefined | null`.
 */
export function areDateRangesEqual(
  a: SelectionDateRange | undefined | null,
  b: SelectionDateRange | undefined | null,
): boolean {
  if (a === b) {
    return true
  }
  if (a == null || b == null) {
    return false
  }
  return areDatesEqual(a.from, b.from) && areDatesEqual(a.to, b.to)
}

export interface UseSelectionCommitOptions<T> {
  readonly value?: T | undefined
  readonly defaultValue?: T | undefined
  readonly isControlled?: boolean | undefined
  readonly emptyValue: T
  readonly onValueChange?: ((value: T) => void) | undefined
  readonly surface: string
  readonly edge?: EdgeDirection | undefined
  readonly commitMode?: SelectionCommitInput | undefined
  readonly defaultCommitMode?:
    | SelectionCommitMode
    | Readonly<Record<SelectionCommitSurfaceKind, SelectionCommitMode>>
    | undefined
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly isEqual?: ((a: T, b: T) => boolean) | undefined
  readonly isEmpty?: ((value: T) => boolean) | undefined
  readonly isDraftValid?: ((value: T) => boolean) | undefined
  readonly closeOnCommit?: boolean | undefined
  readonly closeOnImmediateSelect?: boolean | undefined
  readonly requestClose?: (() => void) | undefined
  readonly onCancel?:
    ((draft: T, details?: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly initialFocusRef?: RefObject<HTMLElement | null> | undefined
  readonly popupRef?: RefObject<HTMLElement | null> | undefined
}

export interface UseSelectionCommitResult<
  T,
> extends SelectionCommitContextValue<T> {
  readonly contextValue: SelectionCommitContextValue<T>
  readonly handleOpenChange: (
    nextOpen: boolean,
    details: SelectionCommitOpenChangeDetails,
  ) => void
}

/**
 * Pure render-time derivation and event-handler Selection Commit engine.
 * - Derives `value`, `isDirty`, `isEmpty`, `canCommit`, and the Surface-swap
 *   latch (`draftBuffer.active && draftBuffer.staged && isDirty ? "staged" : resolvedMode`)
 *   synchronously during render with zero effects.
 * - Transient immediate drafts (such as half-ranges) carry `staged: false` so
 *   they never trigger the latch or flash `SelectionCommitFooter`.
 * - Handles `dismissPolicy` (`"discard"`, `"commit"`, `"prevent"`) and staged
 *   `item-press` cancellation inside `handleOpenChange`.
 */
export function useSelectionCommit<T>({
  value: valueProp,
  defaultValue,
  isControlled: isControlledProp,
  emptyValue,
  onValueChange,
  surface,
  edge,
  commitMode,
  defaultCommitMode = IMMEDIATE_COMMIT_DEFAULTS,
  dismissPolicy = "discard",
  isEqual = areValuesEqual,
  isEmpty: isEmptyProp,
  isDraftValid,
  closeOnCommit = true,
  closeOnImmediateSelect = false,
  requestClose,
  onCancel,
  onDirtyDismissAttempt,
  initialFocusRef: initialFocusRefProp,
  popupRef: popupRefProp,
}: UseSelectionCommitOptions<T>): UseSelectionCommitResult<T> {
  const isControlled = isControlledProp ?? valueProp !== undefined

  const [uncontrolledValue, setUncontrolledValue] = useState<T>(() =>
    defaultValue !== undefined ? defaultValue : emptyValue,
  )
  const [draftBuffer, setDraftBuffer] = useState<DraftBuffer<T>>(
    () => INACTIVE_DRAFT,
  )

  const internalInitialFocusRef = useRef<HTMLElement | null>(null)
  const internalPopupRef = useRef<HTMLElement | null>(null)
  const explicitCloseRef = useRef(false)

  const initialFocusRef = initialFocusRefProp ?? internalInitialFocusRef
  const popupRef = popupRefProp ?? internalPopupRef

  const committedValue: T = isControlled ? (valueProp as T) : uncontrolledValue

  const activeSurface = normalizeCommitSurface(surface)
  const resolvedMode = resolveCommitMode(
    commitMode,
    activeSurface,
    defaultCommitMode,
  )

  const value: T = draftBuffer.active ? draftBuffer.value : committedValue
  const isDirty =
    draftBuffer.active && !isEqual(draftBuffer.value, committedValue)
  const isEmpty = isEmptyProp ? isEmptyProp(value) : isEqual(value, emptyValue)
  const canCommit = isDraftValid ? isDraftValid(value) : true
  const mode: SelectionCommitMode =
    draftBuffer.active && draftBuffer.staged && isDirty
      ? "staged"
      : resolvedMode

  const closeExplicitly = useCallback(() => {
    if (requestClose === undefined) {
      return
    }
    explicitCloseRef.current = true
    try {
      requestClose()
    } finally {
      explicitCloseRef.current = false
    }
  }, [requestClose])

  const select = useCallback(
    (next: T | ((prev: T) => T)) => {
      if (mode === "staged") {
        setDraftBuffer((prevBuffer) => {
          const baseValue = prevBuffer.active
            ? prevBuffer.value
            : committedValue
          const nextValue = isUpdater(next) ? next(baseValue) : next
          if (isEqual(nextValue, committedValue)) {
            return INACTIVE_DRAFT
          }
          return {
            active: true,
            value: nextValue,
            staged: true,
          }
        })
        return
      }

      const baseValue = draftBuffer.active ? draftBuffer.value : committedValue
      const nextValue = isUpdater(next) ? next(baseValue) : next
      const nextValid = isDraftValid ? isDraftValid(nextValue) : true

      if (!nextValid) {
        setDraftBuffer(
          isEqual(nextValue, committedValue)
            ? INACTIVE_DRAFT
            : {
                active: true,
                value: nextValue,
                staged: false,
              },
        )
        return
      }

      setDraftBuffer(INACTIVE_DRAFT)
      if (!isEqual(nextValue, committedValue)) {
        if (!isControlled) {
          setUncontrolledValue(nextValue)
        }
        onValueChange?.(nextValue)
      }
      if (closeOnImmediateSelect) {
        closeExplicitly()
      }
    },
    [
      closeExplicitly,
      closeOnImmediateSelect,
      committedValue,
      draftBuffer,
      isControlled,
      isDraftValid,
      isEqual,
      mode,
      onValueChange,
    ],
  )

  const commit = useCallback((): boolean => {
    if (!canCommit) {
      return false
    }
    if (isDirty) {
      if (!isControlled) {
        setUncontrolledValue(value)
      }
      onValueChange?.(value)
    }
    setDraftBuffer(INACTIVE_DRAFT)
    if (closeOnCommit) {
      closeExplicitly()
    }
    return true
  }, [
    canCommit,
    closeExplicitly,
    closeOnCommit,
    isControlled,
    isDirty,
    onValueChange,
    value,
  ])

  const clear = useCallback(() => {
    if (mode === "staged") {
      setDraftBuffer(() => {
        if (isEqual(emptyValue, committedValue)) {
          return INACTIVE_DRAFT
        }
        return {
          active: true,
          value: emptyValue,
          staged: true,
        }
      })
      return
    }

    const emptyValid = isDraftValid ? isDraftValid(emptyValue) : true
    if (!emptyValid) {
      setDraftBuffer(
        isEqual(emptyValue, committedValue)
          ? INACTIVE_DRAFT
          : {
              active: true,
              value: emptyValue,
              staged: false,
            },
      )
      return
    }

    setDraftBuffer(INACTIVE_DRAFT)
    if (!isEqual(emptyValue, committedValue)) {
      if (!isControlled) {
        setUncontrolledValue(emptyValue)
      }
      onValueChange?.(emptyValue)
    }
  }, [
    committedValue,
    emptyValue,
    isControlled,
    isDraftValid,
    isEqual,
    mode,
    onValueChange,
  ])

  const reset = useCallback(() => {
    setDraftBuffer(INACTIVE_DRAFT)
  }, [])

  const cancel = useCallback(() => {
    if (isDirty) {
      onCancel?.(value)
    }
    setDraftBuffer(INACTIVE_DRAFT)
    closeExplicitly()
  }, [closeExplicitly, isDirty, onCancel, value])

  const handleOpenChange = useCallback(
    (nextOpen: boolean, details: SelectionCommitOpenChangeDetails) => {
      if (nextOpen) {
        return
      }
      if (explicitCloseRef.current) {
        return
      }

      if (mode === "staged" && details.reason === "item-press") {
        details.cancel()
        return
      }

      if (mode === "immediate") {
        if (draftBuffer.active) {
          setDraftBuffer(INACTIVE_DRAFT)
        }
        return
      }

      if (dismissPolicy === "prevent") {
        if (isDirty && PREVENTABLE_DISMISS_REASONS.has(details.reason)) {
          details.cancel()
          onDirtyDismissAttempt?.(details)
          return
        }
        if (isDirty) {
          onCancel?.(value, details)
        }
        setDraftBuffer(INACTIVE_DRAFT)
        return
      }

      if (dismissPolicy === "commit") {
        if (isDirty && canCommit) {
          if (!isControlled) {
            setUncontrolledValue(value)
          }
          onValueChange?.(value)
        } else if (isDirty) {
          onCancel?.(value, details)
        }
        setDraftBuffer(INACTIVE_DRAFT)
        return
      }

      if (isDirty) {
        onCancel?.(value, details)
      }
      setDraftBuffer(INACTIVE_DRAFT)
    },
    [
      canCommit,
      dismissPolicy,
      draftBuffer.active,
      isControlled,
      isDirty,
      mode,
      onCancel,
      onDirtyDismissAttempt,
      onValueChange,
      value,
    ],
  )

  const state = useMemo<SelectionCommitState<T>>(
    () => ({
      value,
      committedValue,
      mode,
      isDirty,
      isEmpty,
      canCommit,
    }),
    [canCommit, committedValue, isDirty, isEmpty, mode, value],
  )

  const actions = useMemo<SelectionCommitActions<T>>(
    () => ({
      select,
      commit,
      clear,
      reset,
      cancel,
    }),
    [cancel, clear, commit, reset, select],
  )

  const meta = useMemo<SelectionCommitMeta>(
    () => ({
      activeSurface,
      edge,
      hasVirtualKeyboardProvider: activeSurface === "drawer",
      dismissPolicy,
      initialFocusRef,
      popupRef,
    }),
    [activeSurface, dismissPolicy, edge, initialFocusRef, popupRef],
  )

  const contextValue = useMemo<SelectionCommitContextValue<T>>(
    () => ({
      state,
      actions,
      meta,
    }),
    [actions, meta, state],
  )

  return {
    state,
    actions,
    meta,
    contextValue,
    handleOpenChange,
  }
}

export const SelectionCommitContext =
  createContext<SelectionCommitContextValue | null>(null)

export interface SelectionCommitProviderProps<T = unknown> {
  readonly value: SelectionCommitContextValue<T>
  readonly children: ReactNode
}

export function SelectionCommitProvider<T = unknown>({
  value,
  children,
}: SelectionCommitProviderProps<T>) {
  return (
    <SelectionCommitContext value={value as SelectionCommitContextValue}>
      {children}
    </SelectionCommitContext>
  )
}

export function useSelectionCommitContext<
  T = unknown,
>(): SelectionCommitContextValue<T> {
  const context = use(SelectionCommitContext)
  if (context === null) {
    throw new Error(
      "useSelectionCommitContext must be used within a SelectionCommitProvider.",
    )
  }
  return context as SelectionCommitContextValue<T>
}

export function useOptionalSelectionCommitContext<
  T = unknown,
>(): SelectionCommitContextValue<T> | null {
  return use(SelectionCommitContext) as SelectionCommitContextValue<T> | null
}

export interface SelectionCommitFooterProps extends ComponentProps<"div"> {
  readonly visibility?: "staged" | "always" | undefined
}

/**
 * Sticky Zone 3 footer for staged pickers.
 * - Defaults `visibility="staged"`, returning `null` in `"immediate"` mode.
 * - Renders `SelectionCommitClear` + `SelectionCommitApply` when given no children.
 * - Clears `max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))`
 *   on bottom Drawers and `env(safe-area-inset-bottom, 0px)` on Sheets.
 */
export function SelectionCommitFooter({
  visibility = "staged",
  className,
  children,
  ...props
}: SelectionCommitFooterProps) {
  const { state, meta } = useSelectionCommitContext()

  if (visibility === "staged" && state.mode === "immediate") {
    return null
  }

  return (
    <div
      data-slot="selection-commit-footer"
      data-picker-zone="footer"
      data-surface={meta.activeSurface}
      data-edge={meta.edge}
      data-mode={state.mode}
      className={cn(
        "flex shrink-0 items-center justify-end gap-2 border-t border-border bg-popover px-3 py-2.5",
        "data-[surface=drawer]:data-[edge=bottom]:pb-[calc(0.625rem+max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px)))]",
        "data-[surface=sheet]:pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))]",
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <SelectionCommitClear className="mr-auto" />
          <SelectionCommitApply />
        </>
      )}
    </div>
  )
}

type ActionButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

export interface SelectionCommitActionButtonProps extends Omit<
  ComponentProps<typeof Button>,
  "className"
> {
  readonly className?: string | undefined
}

export function SelectionCommitApply({
  variant = "default",
  type = "button",
  disabled: disabledProp,
  onClick,
  className,
  children = "Apply",
  ...props
}: SelectionCommitActionButtonProps) {
  const { state, actions, meta } = useSelectionCommitContext()

  const handleClick = (event: ActionButtonClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      actions.commit()
    }
  }

  return (
    <Button
      data-slot="selection-commit-apply"
      data-surface={meta.activeSurface}
      variant={variant}
      type={type}
      disabled={disabledProp ?? !state.canCommit}
      onClick={handleClick}
      className={cn(
        "data-[surface=drawer]:min-h-11 data-[surface=drawer]:px-4 data-[surface=sheet]:min-h-11 data-[surface=sheet]:px-4",
        className,
      )}
      {...props}
    >
      {children}
    </Button>
  )
}

export function SelectionCommitClear({
  variant = "ghost",
  type = "button",
  disabled: disabledProp,
  onClick,
  className,
  children = "Clear",
  ...props
}: SelectionCommitActionButtonProps) {
  const { state, actions, meta } = useSelectionCommitContext()

  const handleClick = (event: ActionButtonClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      actions.clear()
    }
  }

  return (
    <Button
      data-slot="selection-commit-clear"
      data-surface={meta.activeSurface}
      variant={variant}
      type={type}
      disabled={disabledProp ?? state.isEmpty}
      onClick={handleClick}
      className={cn(
        "data-[surface=drawer]:min-h-11 data-[surface=drawer]:px-4 data-[surface=sheet]:min-h-11 data-[surface=sheet]:px-4",
        className,
      )}
      {...props}
    >
      {children}
    </Button>
  )
}

export function SelectionCommitReset({
  variant = "ghost",
  type = "button",
  disabled: disabledProp,
  onClick,
  className,
  children = "Reset",
  ...props
}: SelectionCommitActionButtonProps) {
  const { state, actions, meta } = useSelectionCommitContext()

  const handleClick = (event: ActionButtonClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      actions.reset()
    }
  }

  return (
    <Button
      data-slot="selection-commit-reset"
      data-surface={meta.activeSurface}
      variant={variant}
      type={type}
      disabled={disabledProp ?? !state.isDirty}
      onClick={handleClick}
      className={cn(
        "data-[surface=drawer]:min-h-11 data-[surface=drawer]:px-4 data-[surface=sheet]:min-h-11 data-[surface=sheet]:px-4",
        className,
      )}
      {...props}
    >
      {children}
    </Button>
  )
}

export function SelectionCommitCancel({
  variant = "outline",
  type = "button",
  disabled: disabledProp,
  onClick,
  className,
  children = "Cancel",
  ...props
}: SelectionCommitActionButtonProps) {
  const { actions, meta } = useSelectionCommitContext()

  const handleClick = (event: ActionButtonClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      actions.cancel()
    }
  }

  return (
    <Button
      data-slot="selection-commit-cancel"
      data-surface={meta.activeSurface}
      variant={variant}
      type={type}
      disabled={disabledProp ?? false}
      onClick={handleClick}
      className={cn(
        "data-[surface=drawer]:min-h-11 data-[surface=drawer]:px-4 data-[surface=sheet]:min-h-11 data-[surface=sheet]:px-4",
        className,
      )}
      {...props}
    >
      {children}
    </Button>
  )
}
