"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Field } from "@base-ui/react/field"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import { Input } from "@/components/ui/input"
import {
  createCancelableChangeDetails,
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useValueWhileOpen,
} from "@/lib/react-utils"
import { NOOP, subscribeNoop } from "@/lib/runtime-primitives"

export type TemporalCommitMode = "immediate" | "staged"

export type TemporalDismissPolicy = "discard" | "commit" | "prevent"

export type DraftBuffer<T> =
  | { readonly active: false }
  | { readonly active: true; readonly value: T; readonly staged: boolean }

export const INACTIVE_DRAFT: DraftBuffer<never> = Object.freeze({
  active: false,
})

const PREVENTABLE_DISMISS_REASONS = new Set<string>([
  "outside-press",
  "swipe",
  "escape-key",
  "close-watcher",
])

export interface TemporalOpenChangeDetails {
  readonly reason: string
  readonly event?: Event | undefined
  cancel(): void
  readonly isCanceled: boolean
}

export interface TemporalCommitPolicy<T> {
  readonly emptyValue: T
  readonly resetValue: T
  readonly resolvedMode: TemporalCommitMode
  readonly isEqual: (a: T, b: T) => boolean
  readonly isDraftValid: (value: T) => boolean
}

export interface TemporalCommitSnapshot<T> {
  readonly value: T
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly isClearAllowed: boolean
  readonly canReset: boolean
  readonly mode: TemporalCommitMode
}

export function deriveTemporalCommitSnapshot<T>(
  {
    emptyValue,
    resetValue,
    resolvedMode,
    isEqual,
    isDraftValid,
  }: TemporalCommitPolicy<T>,
  committed: T,
  draft: DraftBuffer<T>,
): TemporalCommitSnapshot<T> {
  const value: T = draft.active ? draft.value : committed
  const isDirty = draft.active && !isEqual(draft.value, committed)
  const isEmpty = isEqual(value, emptyValue)
  const canCommit = isDraftValid(value)
  const isEmptyValid = isDraftValid(emptyValue)
  const isResetValid = isDraftValid(resetValue)
  const isClearAllowed = isEmptyValid
  const canClear = isClearAllowed && !isEmpty
  const canReset = !isEqual(value, resetValue) && isResetValid
  // Latch staged mode for dirty staged drafts; transient invalid immediate
  // drafts carry `staged: false` so they never flash the staged footer.
  const mode: TemporalCommitMode =
    draft.active && draft.staged && isDirty ? "staged" : resolvedMode

  return {
    value,
    isDirty,
    isEmpty,
    canCommit,
    canClear,
    isClearAllowed,
    canReset,
    mode,
  }
}

export interface TemporalSelectOptions {
  readonly close?: boolean | undefined
}

export interface TemporalFooterActions {
  readonly commit: () => boolean
  readonly clear: () => void
  readonly reset: () => void
  readonly cancel: () => void
}

export interface TemporalCommitActions<
  T = unknown,
> extends TemporalFooterActions {
  readonly select: (next: T, options?: TemporalSelectOptions) => void
}

export interface TemporalCommitFlags {
  readonly mode: TemporalCommitMode
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly canReset: boolean
  readonly locked: boolean
  readonly applyDisabled: boolean
}

export type TemporalOverlayOpenDetails =
  PopoverPrimitive.Root.ChangeEventDetails

// Before mounting, permit a server-rendered, initially open popover. Once the
// children register, only a mounted Content can own an overlay session.
export function createOverlayContentStore() {
  let count = 0
  let initialized = false
  const listeners = new Set<() => void>()
  const getSnapshot = () => !initialized || count > 0
  function update(delta: number) {
    const previous = getSnapshot()
    initialized = true
    count += delta
    if (getSnapshot() !== previous) listeners.forEach((notify) => notify())
  }
  return {
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => {
        listeners.delete(notify)
      }
    },
    getSnapshot,
    markMounted: () => update(0),
    register() {
      update(1)
      return () => update(-1)
    },
  }
}

// Only triggers without their own ID compete for the root's label. Keep the
// first mounted trigger connected when other triggers appear or disappear.
export function createTriggerIds() {
  const triggers = new Set<symbol>()
  const listeners = new Set<() => void>()
  const first = () => triggers.values().next().value
  return {
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => {
        listeners.delete(notify)
      }
    },
    owns(token: symbol) {
      return first() === token
    },
    register(token: symbol) {
      triggers.add(token)
      if (first() === token) listeners.forEach((notify) => notify())
      return () => {
        const owner = first() === token
        triggers.delete(token)
        if (owner) listeners.forEach((notify) => notify())
      }
    },
  }
}

export interface TemporalHostState {
  readonly id?: string | undefined
  readonly slot: string
  readonly triggerIds: ReturnType<typeof createTriggerIds>
  readonly registerContent: () => () => void
  readonly registerFocusTarget: (
    role: "trigger" | "panel",
    node: HTMLElement | null,
  ) => () => void
}

export const TemporalHostContext = createContext<TemporalHostState | null>(null)

export function useTemporalHost(): TemporalHostState {
  const host = use(TemporalHostContext)
  if (!host) throw new Error("Picker parts require their picker root.")
  return host
}

export const TemporalSlotContext = createContext<string | null>(null)

export function useTemporalSlot(): string {
  return use(TemporalSlotContext) ?? "picker"
}

export interface TemporalChromeState {
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly ariaInvalid: boolean
  readonly reportId: string | undefined
}

export const TemporalChromeContext = createContext<TemporalChromeState | null>(
  null,
)

export function useTemporalChrome(): TemporalChromeState | null {
  return use(TemporalChromeContext)
}

export const TemporalCommitModeContext =
  createContext<TemporalCommitMode | null>(null)

export const TemporalCommitFlagsContext =
  createContext<TemporalCommitFlags | null>(null)

export const TemporalCommitActionsContext =
  createContext<TemporalFooterActions | null>(null)

export function useTemporalCommitMode(): TemporalCommitMode {
  const mode = use(TemporalCommitModeContext)
  if (mode === null) {
    throw new Error("Picker parts require their picker root.")
  }
  return mode
}

export function useTemporalCommitFlags(): TemporalCommitFlags {
  const flags = use(TemporalCommitFlagsContext)
  if (flags === null) {
    throw new Error("Picker parts require their picker root.")
  }
  return flags
}

export function useTemporalCommitActions(): TemporalFooterActions {
  const actions = use(TemporalCommitActionsContext)
  if (actions === null) {
    throw new Error("Picker parts require their picker root.")
  }
  return actions
}

const RETURN_FALSE = () => false

export function usePickerTriggerId(explicitId?: string) {
  const { id, triggerIds } = useTemporalHost()
  const [token] = useState(() => Symbol("picker-trigger"))
  const claim = explicitId === undefined && id !== undefined
  useIsomorphicLayoutEffect(() => {
    if (claim) return triggerIds.register(token)
  }, [claim, token, triggerIds])
  const owns = useSyncExternalStore(
    claim ? triggerIds.subscribe : subscribeNoop,
    () => claim && triggerIds.owns(token),
    RETURN_FALSE,
  )
  return owns ? id : explicitId
}

export function useRegisterPickerOverlayContent() {
  const { registerContent } = useTemporalHost()
  useIsomorphicLayoutEffect(registerContent, [registerContent])
}

interface InlineLabels {
  readonly registerTitle: (id: string) => () => void
  readonly registerDescription: (id: string) => () => void
}

export const InlinePanelContext = createContext<InlineLabels | null>(null)

function useIdStackRegistrar(onChange: (id: string | undefined) => void) {
  const idsRef = useRef<string[]>([])
  return useCallback(
    (id: string) => {
      const ids = idsRef.current
      ids.push(id)
      onChange(id)
      return () => {
        const idx = ids.lastIndexOf(id)
        if (idx !== -1) ids.splice(idx, 1)
        onChange(ids.at(-1))
      }
    },
    [onChange],
  )
}

export function InlinePanelProvider({
  onTitleIdChange,
  onDescriptionIdChange,
  children,
}: {
  readonly onTitleIdChange: (id: string | undefined) => void
  readonly onDescriptionIdChange: (id: string | undefined) => void
  readonly children: ReactNode
}) {
  const registerTitle = useIdStackRegistrar(onTitleIdChange)
  const registerDescription = useIdStackRegistrar(onDescriptionIdChange)
  const labels = useMemo(
    () => ({ registerTitle, registerDescription }),
    [registerTitle, registerDescription],
  )
  return <InlinePanelContext value={labels}>{children}</InlinePanelContext>
}

interface PendingControlledClose {
  readonly details: TemporalOpenChangeDetails
  readonly explicit: boolean
  cancel: () => void
}

export interface UseTemporalSessionOptions<T> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    ((open: boolean, details: TemporalOverlayOpenDetails) => void) | undefined
  readonly preventOpen: boolean
  readonly closeOnSelect: boolean
  readonly commitMode?: TemporalCommitMode | undefined
  readonly dismissPolicy: TemporalDismissPolicy
  readonly onDirtyDismissAttempt?:
    ((details: TemporalOpenChangeDetails) => void) | undefined
  readonly onCancel?: (() => void) | undefined
  readonly committedValue: T
  readonly getCommittedValue: () => T
  readonly emptyValue: T
  readonly resetValue: T
  readonly isEqual: (a: T, b: T) => boolean
  readonly isDraftValid: (value: T) => boolean
  readonly isIncomplete: (value: T) => boolean
  readonly onCommitValue: (value: T) => boolean | void
  readonly onDiscardInputs: () => void
  readonly contentStore: ReturnType<typeof createOverlayContentStore>
  readonly popoverActionsRef: RefObject<PopoverPrimitive.Root.Actions | null>
}

export interface UseTemporalSessionResult<T> {
  readonly open: boolean
  readonly snapshot: TemporalCommitSnapshot<T>
  readonly actions: TemporalCommitActions<T>
  readonly onOverlayOpenChange: (
    nextOpen: boolean,
    details: TemporalOverlayOpenDetails,
  ) => void
  readonly resetForForm: () => void
}

/**
 * Unified Temporal Picker overlay-session and Selection Commit controller.
 * Owns open/close mediation, Overlay Session Continuity (`useValueWhileOpen`),
 * discriminated `DraftBuffer`, controlled `open` dismissal deferral, and
 * referentially stable commit actions with zero circular hook bridges.
 */
export function useTemporalSession<T>({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  preventOpen,
  closeOnSelect,
  commitMode,
  dismissPolicy,
  onDirtyDismissAttempt,
  onCancel,
  committedValue,
  getCommittedValue,
  emptyValue,
  resetValue,
  isEqual,
  isDraftValid,
  isIncomplete,
  onCommitValue,
  onDiscardInputs,
  contentStore,
  popoverActionsRef,
}: UseTemporalSessionOptions<T>): UseTemporalSessionResult<T> {
  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const open = openProp ?? uncontrolledOpen

  const [draftBuffer, setDraftBuffer] = useState<DraftBuffer<T>>(
    () => INACTIVE_DRAFT,
  )

  const openRef = useRef(open)
  const draftBufferRef = useRef<DraftBuffer<T>>(INACTIVE_DRAFT)
  const explicitCloseRef = useRef(false)
  const transitionSeqRef = useRef(0)
  const commitGenRef = useRef(0)
  const prevOpenRef = useRef<boolean | undefined>(open)
  const pendingControlledCloseRef = useRef<PendingControlledClose | null>(null)

  const resolvedMode = useValueWhileOpen(
    open === true,
    commitMode ?? "immediate",
  )

  const renderConfig = {
    isOpenControlled,
    onOpenChange,
    preventOpen,
    closeOnSelect,
    resolvedMode,
    dismissPolicy,
    onDirtyDismissAttempt,
    onCancel,
    getCommittedValue,
    emptyValue,
    resetValue,
    isEqual,
    isDraftValid,
    isIncomplete,
    onCommitValue,
    onDiscardInputs,
  }

  const snapshot = deriveTemporalCommitSnapshot(
    renderConfig,
    committedValue,
    draftBuffer,
  )

  const latestConfigRef = useRef(renderConfig)

  useIsomorphicLayoutEffect(() => {
    commitGenRef.current += 1
    openRef.current = open
    Object.assign(latestConfigRef.current, renderConfig)
  })

  const clearPendingControlledClose = useCallback(() => {
    const pending = pendingControlledCloseRef.current
    if (pending !== null) {
      pending.cancel()
      pendingControlledCloseRef.current = null
    }
  }, [])

  const schedulePendingControlledClose = useCallback(
    (details: TemporalOpenChangeDetails, explicit: boolean) => {
      clearPendingControlledClose()
      const scheduledAtCommitGen = commitGenRef.current
      const record: PendingControlledClose = {
        details,
        explicit,
        cancel: NOOP,
      }
      pendingControlledCloseRef.current = record
      record.cancel = scheduleDoubleAnimationFrame(
        () => {
          if (pendingControlledCloseRef.current === record) {
            pendingControlledCloseRef.current = null
          }
        },
        () => commitGenRef.current > scheduledAtCommitGen,
      )
      return record
    },
    [clearPendingControlledClose],
  )

  useIsomorphicLayoutEffect(
    () => () => {
      clearPendingControlledClose()
    },
    [clearPendingControlledClose],
  )

  const updateDraftBuffer = useCallback((next: DraftBuffer<T>) => {
    transitionSeqRef.current += 1
    draftBufferRef.current = next
    setDraftBuffer(next)
  }, [])

  const readCurrentSnapshot = useCallback(() => {
    const config = latestConfigRef.current
    const currentDraft = draftBufferRef.current
    const currentCommitted = config.getCommittedValue()
    return {
      config,
      currentDraft,
      currentCommitted,
      snapshot: deriveTemporalCommitSnapshot(
        config,
        currentCommitted,
        currentDraft,
      ),
    }
  }, [])

  const settleDismissal = useCallback(() => {
    const { config, currentDraft, snapshot: current } = readCurrentSnapshot()

    if (current.mode === "immediate") {
      if (currentDraft.active) {
        updateDraftBuffer(INACTIVE_DRAFT)
      }
      config.onDiscardInputs()
      return
    }

    if (config.dismissPolicy === "commit") {
      const complete = !config.isIncomplete(current.value)
      if (complete && current.isDirty && current.canCommit) {
        const seq = ++transitionSeqRef.current
        const vetoResult = config.onCommitValue(current.value)
        if (vetoResult === false) {
          config.onDiscardInputs()
        } else if (transitionSeqRef.current !== seq) {
          return
        }
      } else {
        if (current.isDirty) {
          config.onCancel?.()
        }
        if (!complete || !current.canCommit) {
          config.onDiscardInputs()
        }
      }
      updateDraftBuffer(INACTIVE_DRAFT)
      return
    }

    if (current.isDirty) {
      config.onCancel?.()
    }
    updateDraftBuffer(INACTIVE_DRAFT)
    config.onDiscardInputs()
  }, [readCurrentSnapshot, updateDraftBuffer])

  useIsomorphicLayoutEffect(() => {
    const prevOpen = prevOpenRef.current
    prevOpenRef.current = open

    if (!isOpenControlled) {
      return
    }

    if (prevOpen === true && open === false) {
      const pending = pendingControlledCloseRef.current
      clearPendingControlledClose()
      if (pending !== null) {
        if (!pending.explicit) {
          settleDismissal()
        }
        return
      }
      // External `open: true -> false` transition: silently discard draft and
      // segment state without invoking `onCancel`, `onValueChange`, or
      // `onDirtyDismissAttempt`.
      latestConfigRef.current.onDiscardInputs()
      if (draftBufferRef.current.active) {
        updateDraftBuffer(INACTIVE_DRAFT)
      }
    } else if (open === true) {
      clearPendingControlledClose()
    }
  }, [
    clearPendingControlledClose,
    isOpenControlled,
    open,
    settleDismissal,
    updateDraftBuffer,
  ])

  const onOverlayOpenChange = useCallback(
    (nextOpen: boolean, details: TemporalOverlayOpenDetails) => {
      if (details.isCanceled) {
        return
      }

      const config = latestConfigRef.current
      if (nextOpen && config.preventOpen) {
        details.cancel()
        return
      }

      if (nextOpen) {
        clearPendingControlledClose()
        config.onOpenChange?.(nextOpen, details)
        if (!details.isCanceled && !config.isOpenControlled) {
          openRef.current = true
          setUncontrolledOpen(true)
        }
        return
      }

      const explicit = explicitCloseRef.current
      if (!explicit) {
        const { snapshot: current } = readCurrentSnapshot()

        if (
          config.dismissPolicy === "prevent" &&
          (PREVENTABLE_DISMISS_REASONS.has(details.reason) ||
            (details.reason === "none" && details.event?.type === "keydown")) &&
          ((current.mode === "staged" && current.isDirty) ||
            config.isIncomplete(current.value))
        ) {
          details.cancel()
          config.onDirtyDismissAttempt?.(details)
          return
        }
      }

      if (config.isOpenControlled) {
        // Arm before notifying so synchronous `flushSync(() => setOpen(false))`
        // settles the dismissal cleanly.
        const scheduled = schedulePendingControlledClose(details, explicit)
        try {
          config.onOpenChange?.(nextOpen, details)
        } catch (error) {
          if (pendingControlledCloseRef.current === scheduled) {
            clearPendingControlledClose()
          }
          throw error
        }
        if (
          details.isCanceled &&
          pendingControlledCloseRef.current === scheduled
        ) {
          clearPendingControlledClose()
        }
        return
      }

      config.onOpenChange?.(nextOpen, details)
      if (!details.isCanceled) {
        if (!explicit) {
          settleDismissal()
        }
        openRef.current = false
        setUncontrolledOpen(false)
      }
    },
    [
      clearPendingControlledClose,
      readCurrentSnapshot,
      schedulePendingControlledClose,
      settleDismissal,
    ],
  )

  const closeExplicitly = useCallback(() => {
    if (!openRef.current) return
    explicitCloseRef.current = true
    try {
      if (!contentStore.getSnapshot()) {
        // A Panel inside an external Surface must ask that owner to close.
        onOverlayOpenChange(
          false,
          createCancelableChangeDetails({
            reason: "none",
            event: new Event("none"),
            trigger: undefined,
            preventUnmountOnClose: NOOP,
          }),
        )
      } else if (popoverActionsRef.current) {
        popoverActionsRef.current.close()
      } else if (!latestConfigRef.current.isOpenControlled) {
        openRef.current = false
        setUncontrolledOpen(false)
      }
    } finally {
      explicitCloseRef.current = false
    }
  }, [contentStore, onOverlayOpenChange, popoverActionsRef])

  const applyValueTransition = useCallback(
    (next: T, shouldCloseOnImmediate: boolean) => {
      clearPendingControlledClose()
      const {
        config,
        currentCommitted,
        snapshot: current,
      } = readCurrentSnapshot()

      if (current.mode === "staged") {
        updateDraftBuffer(
          config.isEqual(next, currentCommitted)
            ? INACTIVE_DRAFT
            : { active: true, value: next, staged: true },
        )
        return
      }

      if (!config.isDraftValid(next)) {
        updateDraftBuffer(
          config.isEqual(next, currentCommitted)
            ? INACTIVE_DRAFT
            : { active: true, value: next, staged: false },
        )
        return
      }

      if (!config.isEqual(next, currentCommitted)) {
        const seq = ++transitionSeqRef.current
        const vetoResult = config.onCommitValue(next)
        if (vetoResult === false) {
          return
        }
        if (transitionSeqRef.current !== seq) {
          return
        }
      }
      updateDraftBuffer(INACTIVE_DRAFT)
      if (shouldCloseOnImmediate) {
        closeExplicitly()
      }
    },
    [
      clearPendingControlledClose,
      closeExplicitly,
      readCurrentSnapshot,
      updateDraftBuffer,
    ],
  )

  const select = useCallback(
    (next: T, options?: TemporalSelectOptions) => {
      const shouldClose =
        options?.close ?? latestConfigRef.current.closeOnSelect
      applyValueTransition(next, shouldClose)
    },
    [applyValueTransition],
  )

  const commit = useCallback((): boolean => {
    clearPendingControlledClose()
    const { config, snapshot: current } = readCurrentSnapshot()
    if (config.isIncomplete(current.value) || !current.canCommit) {
      return false
    }
    if (current.isDirty) {
      const seq = ++transitionSeqRef.current
      const vetoResult = config.onCommitValue(current.value)
      if (vetoResult === false) {
        return false
      }
      if (transitionSeqRef.current !== seq) {
        return true
      }
    }
    updateDraftBuffer(INACTIVE_DRAFT)
    closeExplicitly()
    return true
  }, [
    clearPendingControlledClose,
    closeExplicitly,
    readCurrentSnapshot,
    updateDraftBuffer,
  ])

  const clear = useCallback(() => {
    const { config, snapshot: current } = readCurrentSnapshot()
    if (!current.isClearAllowed) {
      return
    }
    if (!current.canClear) {
      if (config.isIncomplete(current.value)) {
        clearPendingControlledClose()
        config.onDiscardInputs()
      }
      return
    }
    clearPendingControlledClose()
    config.onDiscardInputs()
    applyValueTransition(config.emptyValue, false)
  }, [applyValueTransition, clearPendingControlledClose, readCurrentSnapshot])

  const reset = useCallback(() => {
    clearPendingControlledClose()
    const { config, snapshot: current } = readCurrentSnapshot()
    if (!current.canReset) {
      if (config.isIncomplete(current.value)) {
        config.onDiscardInputs()
      }
      return
    }
    config.onDiscardInputs()
    applyValueTransition(config.resetValue, false)
  }, [applyValueTransition, clearPendingControlledClose, readCurrentSnapshot])

  const cancel = useCallback(() => {
    clearPendingControlledClose()
    const { config, snapshot: current } = readCurrentSnapshot()
    config.onDiscardInputs()
    if (current.isDirty) {
      config.onCancel?.()
    }
    updateDraftBuffer(INACTIVE_DRAFT)
    closeExplicitly()
  }, [
    clearPendingControlledClose,
    closeExplicitly,
    readCurrentSnapshot,
    updateDraftBuffer,
  ])

  const resetForForm = useCallback(() => {
    clearPendingControlledClose()
    latestConfigRef.current.onDiscardInputs()
    updateDraftBuffer(INACTIVE_DRAFT)
  }, [clearPendingControlledClose, updateDraftBuffer])

  const actions = useMemo<TemporalCommitActions<T>>(
    () => ({
      select,
      commit,
      clear,
      reset,
      cancel,
    }),
    [cancel, clear, commit, reset, select],
  )

  return {
    open,
    snapshot,
    actions,
    onOverlayOpenChange,
    resetForForm,
  }
}

/** Keep an explicit name or a range bound independent of any outer Field. */
function PickerFieldIsolation({ children }: { readonly children: ReactNode }) {
  return (
    <Field.Root
      name={undefined}
      disabled={false}
      render={() => <>{children}</>}
    />
  )
}

interface ResetOptions {
  readonly triggerRef?: RefObject<HTMLElement | null>
  readonly panelRef?: RefObject<HTMLElement | null>
  readonly onFormReset: () => void
}

/**
 * Both bounds of a range share one owner and one reset. Listen on the
 * owning tree so replacing the form, including inside a ShadowRoot, works
 * without a DOM observer. The browser resolves form="", IDs and ancestors.
 */
export function usePickerFormField({
  triggerRef,
  panelRef,
  onFormReset,
}: ResetOptions) {
  const proxies = useRef(new Set<HTMLInputElement>())
  const [tree, setTree] = useState<Node | null>(null)
  const register = useCallback((node: HTMLInputElement | null) => {
    if (!node) return
    const mounted = proxies.current
    mounted.add(node)
    setTree(node.getRootNode())
    return () => {
      mounted.delete(node)
      if (mounted.size === 0) setTree(null)
    }
  }, [])
  const reset = useEffectEvent(onFormReset)

  useEffect(() => {
    const fallback = () => triggerRef?.current ?? panelRef?.current
    const root = tree ?? fallback()?.getRootNode() ?? document
    const timers = new Set<ReturnType<typeof setTimeout>>()
    function handleReset(event: Event) {
      const proxy = proxies.current.values().next().value
      const owner = proxy ? proxy.form : fallback()?.closest("form")
      if (!owner || event.target !== owner) return
      // Wait until all handlers have had a chance to prevent the native reset.
      const id = setTimeout(() => {
        timers.delete(id)
        if (!event.defaultPrevented) reset()
      }, 0)
      timers.add(id)
    }
    root.addEventListener("reset", handleReset, {
      capture: true,
      passive: true,
    })
    return () => {
      root.removeEventListener("reset", handleReset, true)
      for (const id of timers) clearTimeout(id)
    }
  }, [tree, triggerRef, panelRef])

  return register
}

interface PickerFormFieldProps {
  readonly controller?: ReturnType<typeof usePickerFormField>
  readonly name?: string | undefined
  readonly form?: string | undefined
  readonly value: string
  readonly disabled?: boolean
  readonly readOnly?: boolean
  readonly required?: boolean
  readonly inheritFieldName?: boolean | undefined
  readonly error?: string | undefined
  readonly onFocus?: ComponentProps<"input">["onFocus"]
}

function ProxyInput({
  controlRef,
  controller,
  error,
  ...props
}: ComponentProps<"input"> & {
  readonly controlRef?: Ref<HTMLInputElement> | undefined
  readonly controller: PickerFormFieldProps["controller"]
  readonly error: string | undefined
}) {
  const validate = useCallback(
    (node: HTMLInputElement | null) => {
      node?.setCustomValidity(error ?? "")
    },
    [error],
  )
  const ref = useMergedRefs<HTMLInputElement>(controller, controlRef, validate)
  return (
    <Input
      {...props}
      ref={ref}
      type="text"
      data-slot="picker-form-field"
      onChange={NOOP}
      tabIndex={-1}
      aria-hidden="true"
      autoComplete="off"
      className="pointer-events-none sr-only m-0 top-0 left-0 size-px border-0 p-0"
    />
  )
}

export function PickerFormField({
  controller,
  error,
  inheritFieldName = true,
  ...props
}: PickerFormFieldProps) {
  const input = { ...props, controller, error }
  if (props.name !== undefined || !inheritFieldName) {
    if (
      props.name === undefined &&
      props.form === undefined &&
      !props.required &&
      !error
    ) {
      return null
    }
    return (
      <PickerFieldIsolation>
        <ProxyInput {...input} />
      </PickerFieldIsolation>
    )
  }
  if (props.form !== undefined || props.required || error) {
    return <ProxyInput {...input} />
  }

  // With no explicit owner, probe Field.Control before mounting an input.
  // An unnamed standalone picker still resets via its trigger or inline panel.
  return (
    <Field.Control
      value={props.value}
      render={(controlProps, state) => {
        const control = controlProps as ComponentProps<"input">
        const invalid =
          state.valid === false ||
          control["aria-invalid"] === true ||
          control["aria-invalid"] === "true"
        if (
          control.name === undefined &&
          !control.disabled &&
          !invalid &&
          control["aria-labelledby"] === undefined
        )
          return <></>
        return (
          <PickerFieldIsolation>
            <ProxyInput
              {...input}
              controlRef={control.ref}
              id={control.id}
              name={control.name}
              disabled={Boolean(control.disabled || props.disabled)}
              aria-labelledby={control["aria-labelledby"]}
              aria-describedby={control["aria-describedby"]}
              aria-invalid={
                invalid
                  ? (control["aria-invalid"] ?? !control.disabled)
                  : undefined
              }
              data-invalid={invalid ? "" : undefined}
            />
          </PickerFieldIsolation>
        )
      }}
    />
  )
}
