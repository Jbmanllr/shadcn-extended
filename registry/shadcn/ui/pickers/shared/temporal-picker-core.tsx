"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type FocusEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Field } from "@base-ui/react/field"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { I18nProvider } from "react-aria-components/I18nProvider"

import { Input } from "@/components/ui/input"
import { Popover } from "@/components/ui/popover"
import { IncompleteFieldContext } from "@/components/ui/shadcn-extended/temporal-segments"
import {
  createCancelableChangeDetails,
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useValueWhileOpen,
} from "@/lib/react-utils"
import { NOOP, subscribeNoop } from "@/lib/runtime-primitives"

const RETURN_TRUE = () => true

export type TemporalCommitMode = "immediate" | "staged"

export type TemporalDismissPolicy = "discard" | "commit" | "prevent"

type DraftBuffer<T> =
  | { readonly active: false }
  | { readonly active: true; readonly value: T; readonly staged: boolean }

const INACTIVE_DRAFT: DraftBuffer<never> = Object.freeze({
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

interface TemporalCommitPolicy<T> {
  readonly emptyValue: T
  readonly resetValue: T
  readonly resolvedMode: TemporalCommitMode
  readonly isEqual: (a: T, b: T) => boolean
  readonly isDraftValid: (value: T) => boolean
}

interface TemporalCommitSnapshot<T> {
  readonly value: T
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly isClearAllowed: boolean
  readonly canReset: boolean
  readonly mode: TemporalCommitMode
}

function deriveTemporalCommitSnapshot<T>(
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

interface TemporalSelectOptions {
  readonly close?: boolean | undefined
}

export interface TemporalFooterActions {
  readonly commit: () => boolean
  readonly clear: () => void
  readonly reset: () => void
  readonly cancel: () => void
}

interface TemporalCommitActions<T = unknown> extends TemporalFooterActions {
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
function createOverlayContentStore() {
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
function createTriggerIds() {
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

const TemporalHostContext = createContext<TemporalHostState | null>(null)

export function useTemporalHost(): TemporalHostState {
  const host = use(TemporalHostContext)
  if (!host) throw new Error("Picker parts require their picker root.")
  return host
}

export function useTemporalSlot(): string {
  return use(TemporalHostContext)?.slot ?? "picker"
}

export interface TemporalChromeState {
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly ariaInvalid: boolean
  readonly reportId: string | undefined
}

const TemporalChromeContext = createContext<TemporalChromeState | null>(null)

export function useTemporalChrome(): TemporalChromeState | null {
  return use(TemporalChromeContext)
}

const TemporalCommitModeContext = createContext<TemporalCommitMode | null>(null)

const TemporalCommitFlagsContext = createContext<TemporalCommitFlags | null>(
  null,
)

const TemporalCommitActionsContext =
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

interface UseTemporalSessionOptions<T> {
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

interface UseTemporalSessionResult<T> {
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
function useTemporalSession<T>({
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
function subscribeFormReset({
  root,
  getOwner,
  onReset,
}: {
  readonly root: Node
  readonly getOwner: () => HTMLFormElement | null | undefined
  readonly onReset: () => void
}): () => void {
  const timers = new Set<ReturnType<typeof setTimeout>>()
  function handleReset(event: Event) {
    const owner = getOwner()
    if (!owner || event.target !== owner) return
    // Wait until all handlers have had a chance to prevent the native reset.
    const id = setTimeout(() => {
      timers.delete(id)
      if (!event.defaultPrevented) onReset()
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
}

function usePickerFormField({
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
    return subscribeFormReset({
      root,
      getOwner: () => {
        const proxy = proxies.current.values().next().value
        return proxy ? proxy.form : fallback()?.closest("form")
      },
      onReset: reset,
    })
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

function PickerFormField({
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

export interface TemporalPickerProps<T> {
  readonly children?: ReactNode
  readonly id?: string
  readonly locale?: string
  readonly value?: T | null
  readonly defaultValue?: T | null
  readonly onValueChange?: (value: T | null) => void
  readonly name?: string
  readonly startName?: string
  readonly endName?: string
  readonly form?: string
  /** Trigger of an external Drawer or Popover when the picker panel is unmounted. */
  readonly validationFocusRef?: RefObject<HTMLElement | null>
  readonly required?: boolean
  readonly disabled?: boolean
  readonly readOnly?: boolean
  readonly open?: boolean
  readonly defaultOpen?: boolean
  readonly onOpenChange?: (
    open: boolean,
    details: TemporalOverlayOpenDetails,
  ) => void
  readonly commitMode?: TemporalCommitMode
  readonly dismissPolicy?: TemporalDismissPolicy
  readonly onDirtyDismissAttempt?: (details: TemporalOpenChangeDetails) => void
  readonly closeOnSelect?: boolean
  readonly onCancel?: () => void
}

interface TemporalPickerConfig<T, D> extends TemporalPickerProps<T> {
  readonly slot: string
  readonly toDraft: (value: T | null) => D
  readonly resolve: (draft: D) => { value: T | null; error?: string }
  readonly format: (value: T) => string
  readonly serialize: (value: T | null) => string | readonly [string, string]
}

function getCalendarIdentifier(value: object): unknown {
  if (!("calendar" in value)) return undefined
  const { calendar } = value
  if (
    calendar !== null &&
    typeof calendar === "object" &&
    "identifier" in calendar
  ) {
    return calendar.identifier
  }
  return calendar
}

function sameDraftFieldValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object"
  ) {
    return false
  }
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false
  if (a instanceof Date) {
    return b instanceof Date && Object.is(a.getTime(), b.getTime())
  }
  if (
    "compare" in a &&
    typeof a.compare === "function" &&
    "compare" in b &&
    typeof b.compare === "function"
  ) {
    return (
      Object.is(getCalendarIdentifier(a), getCalendarIdentifier(b)) &&
      String(a) === String(b)
    )
  }
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false
    for (let i = 0; i < a.length; i += 1) {
      if (!sameDraftFieldValue(a[i], b[i])) return false
    }
    return true
  }
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every(
    (key) =>
      Object.hasOwn(b, key) &&
      sameDraftFieldValue(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
      ),
  )
}

interface TemporalEdit<D> {
  readonly fields: D
  readonly pending?: readonly HTMLDivElement[]
  readonly finish?: boolean
}

interface TemporalPickerState<T, D> {
  readonly draft: D
  readonly value: T | null
  readonly setDraft: (next: D, finish?: boolean) => void
  readonly error: string | undefined
  readonly reportId: string | undefined
  readonly locale: string | undefined
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly open: boolean
  readonly resetKey: number
  readonly format: (value: T) => string
  readonly slot: string
}

const TemporalContext = createContext<TemporalPickerState<
  unknown,
  unknown
> | null>(null)

export function useTemporalPicker<T, D>(): TemporalPickerState<T, D> {
  const state = use(TemporalContext)
  if (!state) throw new Error("Picker parts require their picker root.")
  return state as TemporalPickerState<T, D>
}

const VALIDATION_FOCUS_SELECTOR =
  '[role="spinbutton"]:not([aria-disabled="true"]), [tabindex="0"]:not([aria-disabled="true"]):not(:disabled), button:not(:disabled):not([tabindex="-1"])'

function focusValidationTarget(
  panel: HTMLElement | null,
  trigger: HTMLElement | null,
  validationFocus: HTMLElement | null | undefined,
) {
  const target =
    panel?.querySelector<HTMLElement>(VALIDATION_FOCUS_SELECTOR) ??
    panel ??
    trigger ??
    validationFocus
  target?.focus()
}

function areTemporalEditsEqual<T, D>(
  leftEdit: TemporalEdit<D>,
  rightEdit: TemporalEdit<D>,
  resolve: TemporalPickerConfig<T, D>["resolve"],
  serialize: TemporalPickerConfig<T, D>["serialize"],
): boolean {
  if (leftEdit.pending || rightEdit.pending) return false
  const a = leftEdit.fields
  const b = rightEdit.fields
  if (Object.is(a, b)) return true
  const left = resolve(a)
  const right = resolve(b)
  if (left.error || right.error) return false
  if (left.value === null || right.value === null)
    return left.value === right.value
  return String(serialize(left.value)) === String(serialize(right.value))
}

function isTemporalEditValid<T, D>(
  { fields: candidate, pending: candidatePending }: TemporalEdit<D>,
  resolve: TemporalPickerConfig<T, D>["resolve"],
  required: boolean,
): boolean {
  if (candidatePending) return false
  const result = resolve(candidate)
  return !result.error && (!required || result.value !== null)
}

function resolveTemporalReport({
  reported,
  disabled,
  readOnly,
  invalid,
  required,
  isCommittedNull,
}: {
  readonly reported: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly invalid: string | undefined
  readonly required: boolean
  readonly isCommittedNull: boolean
}): string | undefined {
  if (!reported || disabled || readOnly) return undefined
  if (invalid !== undefined) return invalid
  return required && isCommittedNull ? "Choose a value." : undefined
}

function useStableCommittedDraft<D>(rawCommittedDraft: D): D {
  // Preserve stable draft object identity across internal re-renders (such as
  // incomplete segment registration) so React Aria's field state never sees a
  // synthetic `value` identity change and resets placeholder segments.
  const [stableCommittedDraft, setStableCommittedDraft] =
    useState(rawCommittedDraft)
  const committedDraft = sameDraftFieldValue(
    stableCommittedDraft,
    rawCommittedDraft,
  )
    ? stableCommittedDraft
    : rawCommittedDraft
  if (committedDraft !== stableCommittedDraft) {
    setStableCommittedDraft(committedDraft)
  }
  return committedDraft
}

function useTemporalPickerValidation({
  disabled,
  readOnly,
  required,
  isCommittedNull,
  invalid,
  triggerRef,
  panelRef,
  validationFocusRef,
  onFormReset,
}: {
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly isCommittedNull: boolean
  readonly invalid: string | undefined
  readonly triggerRef: RefObject<HTMLElement | null>
  readonly panelRef: RefObject<HTMLElement | null>
  readonly validationFocusRef?: RefObject<HTMLElement | null>
  readonly onFormReset: () => void
}) {
  const [reported, setReported] = useState(false)
  const messageId = useId()
  const messageRef = useRef<HTMLParagraphElement>(null)

  const report = resolveTemporalReport({
    reported,
    disabled,
    readOnly,
    invalid,
    required,
    isCommittedNull,
  })
  const reportId = report ? messageId : undefined

  const controller = usePickerFormField({
    triggerRef: validationFocusRef ?? triggerRef,
    panelRef,
    onFormReset: () => {
      setReported(false)
      onFormReset()
    },
  })

  const reportValidity = useCallback(
    (event: FocusEvent<HTMLInputElement>) => {
      setReported(true)
      focusValidationTarget(
        panelRef.current,
        triggerRef.current,
        validationFocusRef?.current,
      )
      const proxy = event.currentTarget
      // A responsive host can be absent while the form remains mounted. Wait for
      // the alert to render and only move focus if it is still on the proxy.
      if (proxy.matches(":focus")) {
        requestAnimationFrame(() => {
          if (proxy.matches(":focus")) messageRef.current?.focus()
        })
      }
    },
    [panelRef, triggerRef, validationFocusRef],
  )

  return {
    setReported,
    messageId,
    messageRef,
    report,
    reportId,
    controller,
    reportValidity,
  }
}

function TemporalPickerFormFields({
  report,
  open,
  messageRef,
  messageId,
  invalid,
  serialized,
  name,
  startName,
  endName,
  controller,
  form,
  disabled,
  readOnly,
  required,
  onFocus,
}: {
  readonly report: string | undefined
  readonly open: boolean
  readonly messageRef: RefObject<HTMLParagraphElement | null>
  readonly messageId: string
  readonly invalid: string | undefined
  readonly serialized: string | readonly [string, string]
  readonly name?: string
  readonly startName?: string
  readonly endName?: string
  readonly controller: ReturnType<typeof usePickerFormField>
  readonly form?: string
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly onFocus: (event: FocusEvent<HTMLInputElement>) => void
}) {
  const isRange = typeof serialized !== "string"
  const commonFormProps = {
    controller,
    form,
    disabled,
    readOnly,
    required,
    onFocus,
  }

  return (
    <>
      {report && !open && (
        <p
          ref={messageRef}
          tabIndex={-1}
          role="alert"
          id={messageId}
          className="text-sm text-destructive"
        >
          {report}
        </p>
      )}
      <PickerFormField
        {...commonFormProps}
        error={invalid}
        inheritFieldName={!isRange}
        name={isRange ? startName : name}
        value={isRange ? serialized[0] : serialized}
      />
      {isRange && (
        <PickerFormField
          {...commonFormProps}
          name={endName}
          value={serialized[1]}
          inheritFieldName={false}
        />
      )}
    </>
  )
}

// Keep the public value in its original type so changing the display zone
// never reinterprets an instant, while staging incomplete and uncommitted edits.
export function TemporalPicker<T, D>({
  id,
  slot,
  locale,
  value,
  defaultValue = null,
  onValueChange,
  name,
  startName,
  endName,
  form,
  validationFocusRef,
  required = false,
  disabled = false,
  readOnly = false,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  commitMode,
  dismissPolicy = "discard",
  onDirtyDismissAttempt,
  closeOnSelect = true,
  onCancel,
  toDraft,
  resolve,
  format,
  serialize,
  children,
}: TemporalPickerConfig<T, D>) {
  const [initial] = useState(defaultValue)
  const [local, setLocal] = useState(initial)
  const localRef = useRef(initial)
  const committed = value === undefined ? local : value

  useIsomorphicLayoutEffect(() => {
    localRef.current = local
  }, [local])

  const [resetKey, setResetKey] = useState(0)
  const [pending, setPending] = useState<HTMLDivElement[]>([])
  const triggerRef = useRef<HTMLElement | null>(null)
  const panelRef = useRef<HTMLElement | null>(null)
  const popoverActionsRef = useRef<PopoverPrimitive.Root.Actions | null>(null)
  const [contentStore] = useState(createOverlayContentStore)
  const [triggerIds] = useState(createTriggerIds)

  const hasOverlay = useSyncExternalStore(
    contentStore.subscribe,
    contentStore.getSnapshot,
    RETURN_TRUE,
  )
  useIsomorphicLayoutEffect(contentStore.markMounted, [contentStore])

  const registerIncomplete = useCallback((field: HTMLDivElement) => {
    setPending((fields) => [...fields, field])
    return () => setPending((fields) => fields.filter((item) => item !== field))
  }, [])

  const registerFocusTarget = useCallback(
    (role: "trigger" | "panel", node: HTMLElement | null) => {
      const ref = role === "trigger" ? triggerRef : panelRef
      ref.current = node
      return () => {
        if (ref.current === node) ref.current = null
      }
    },
    [],
  )

  const discardInputs = useCallback(() => {
    setResetKey((key) => key + 1)
  }, [])

  const committedDraft = useStableCommittedDraft(toDraft(committed))
  const committedEdit: TemporalEdit<D> = { fields: committedDraft }
  const emptyEdit: TemporalEdit<D> = { fields: toDraft(null) }
  const resetEdit: TemporalEdit<D> = { fields: toDraft(initial) }

  const session = useTemporalSession<TemporalEdit<D>>({
    open: openProp,
    defaultOpen,
    onOpenChange,
    preventOpen: disabled || !hasOverlay,
    closeOnSelect,
    commitMode,
    dismissPolicy,
    onDirtyDismissAttempt,
    onCancel,
    committedValue: committedEdit,
    getCommittedValue: () => ({
      fields: toDraft(value === undefined ? localRef.current : value),
    }),
    emptyValue: emptyEdit,
    resetValue: resetEdit,
    isEqual: (leftEdit, rightEdit) =>
      areTemporalEditsEqual(leftEdit, rightEdit, resolve, serialize),
    isDraftValid: (candidate) =>
      isTemporalEditValid(candidate, resolve, required),
    isIncomplete: (currentEdit) =>
      pending.length > 0 || Boolean(currentEdit.pending),
    onCommitValue: ({ fields: nextDraft }) => {
      if (disabled || readOnly) return false
      const result = resolve(nextDraft)
      if (result.error) return false
      if (value === undefined) {
        localRef.current = result.value
        setLocal(result.value)
      }
      onValueChange?.(result.value)
    },
    onDiscardInputs: discardInputs,
    contentStore,
    popoverActionsRef,
  })

  const edit = session.snapshot.value
  const draft = edit.fields
  const incomplete = pending.length > 0 || Boolean(edit.pending)
  const locked = disabled || readOnly

  // React Aria keeps the previous value for incomplete segments, and completing
  // them with that same value does not emit another change. Resume the draft
  // only when the original fields are complete and still mounted.
  useEffect(() => {
    if (!edit.pending || pending.length || locked) return
    if (edit.pending.every((field) => field.isConnected)) {
      session.actions.select(
        { fields: draft },
        { close: edit.finish ? undefined : false },
      )
    }
  }, [edit, pending, locked, session.actions, draft])

  const error = incomplete ? "Complete all segments." : resolve(draft).error
  const invalid =
    session.snapshot.mode === "immediate"
      ? error
      : resolve(committedEdit.fields).error

  const {
    setReported,
    messageId,
    messageRef,
    report,
    reportId,
    controller,
    reportValidity,
  } = useTemporalPickerValidation({
    disabled,
    readOnly,
    required,
    isCommittedNull: committed === null,
    invalid,
    triggerRef,
    panelRef,
    validationFocusRef,
    onFormReset: () => {
      if (value === undefined) {
        localRef.current = initial
        setLocal(initial)
      }
      session.resetForForm()
    },
  })

  const host = useMemo<TemporalHostState>(
    () => ({
      id,
      slot,
      triggerIds,
      registerContent: contentStore.register,
      registerFocusTarget,
    }),
    [contentStore, id, registerFocusTarget, slot, triggerIds],
  )

  const ariaInvalid = Boolean(error || report)
  const chrome = useMemo<TemporalChromeState>(
    () => ({
      disabled,
      readOnly,
      required,
      ariaInvalid,
      reportId,
    }),
    [ariaInvalid, disabled, readOnly, reportId, required],
  )

  const { mode, canCommit, canClear, canReset } = session.snapshot
  const flags = useMemo<TemporalCommitFlags>(
    () => ({
      mode,
      canCommit,
      canClear,
      canReset,
      locked,
      applyDisabled: incomplete,
    }),
    [canClear, canCommit, canReset, incomplete, locked, mode],
  )

  const contextError = error ?? report
  const setDraft = useCallback(
    (next: D, finish = false) => {
      if (locked) return
      setReported(false)
      session.actions.select(
        pending.length ? { fields: next, pending, finish } : { fields: next },
        { close: finish ? undefined : false },
      )
    },
    [locked, pending, session.actions, setReported],
  )
  const context = useMemo<TemporalPickerState<T, D>>(
    () => ({
      draft,
      value: committed,
      error: contextError,
      reportId,
      disabled,
      required,
      readOnly,
      locale,
      slot,
      format,
      open: session.open,
      resetKey,
      setDraft,
    }),
    [
      committed,
      contextError,
      disabled,
      draft,
      format,
      locale,
      readOnly,
      reportId,
      required,
      resetKey,
      session.open,
      setDraft,
      slot,
    ],
  )

  const picker = (
    <TemporalHostContext value={host}>
      <TemporalChromeContext value={chrome}>
        <TemporalCommitModeContext value={mode}>
          <TemporalCommitFlagsContext value={flags}>
            <TemporalCommitActionsContext value={session.actions}>
              <TemporalContext
                value={context as TemporalPickerState<unknown, unknown>}
              >
                <Popover
                  open={session.open && hasOverlay}
                  onOpenChange={session.onOverlayOpenChange}
                  actionsRef={popoverActionsRef}
                >
                  <IncompleteFieldContext value={registerIncomplete}>
                    {children}
                  </IncompleteFieldContext>
                  <TemporalPickerFormFields
                    report={report}
                    open={session.open}
                    messageRef={messageRef}
                    messageId={messageId}
                    invalid={invalid}
                    serialized={serialize(committed)}
                    name={name}
                    startName={startName}
                    endName={endName}
                    controller={controller}
                    form={form}
                    disabled={disabled}
                    readOnly={readOnly}
                    required={required}
                    onFocus={reportValidity}
                  />
                </Popover>
              </TemporalContext>
            </TemporalCommitActionsContext>
          </TemporalCommitFlagsContext>
        </TemporalCommitModeContext>
      </TemporalChromeContext>
    </TemporalHostContext>
  )

  return locale ? <I18nProvider locale={locale}>{picker}</I18nProvider> : picker
}
