"use client"

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type ReactNode,
  type RefObject,
} from "react"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import {
  createCancelableChangeDetails,
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
  useValueWhileOpen,
} from "@/lib/react-utils"
import { NOOP } from "@/lib/runtime-primitives"

const RETURN_TRUE = () => true

export type TemporalCommitMode = "immediate" | "staged"

type TemporalValueUpdate<T> = T | ((current: T) => T)

function resolveValueUpdate<T>(next: TemporalValueUpdate<T>, current: T): T {
  return typeof next === "function"
    ? (next as (current: T) => T)(current)
    : next
}

type TemporalDismissPolicy = "discard" | "commit" | "prevent"

type DraftBuffer<T> =
  | { readonly active: false }
  | {
      readonly active: true
      readonly value: T
      readonly staged: boolean
      readonly selfCommitted?: T | undefined
    }

const INACTIVE_DRAFT: DraftBuffer<never> = Object.freeze({
  active: false,
})

const UNCONTROLLED_VALUE_KEY = Symbol("temporal-uncontrolled-value")

const PREVENTABLE_DISMISS_REASONS = new Set<string>([
  "outside-press",
  "swipe",
  "escape-key",
  "close-watcher",
])

function isImeComposingKeyEvent(event: Event | undefined): boolean {
  if (typeof event !== "object" || event === null) {
    return false
  }
  return (
    ("isComposing" in event && event.isComposing === true) ||
    ("keyCode" in event && event.keyCode === 229)
  )
}

interface TemporalOpenChangeDetails {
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
  readonly isIncomplete: (value: T) => boolean
}

interface TemporalCommitSnapshot<T> {
  readonly value: T
  readonly isDirty: boolean
  readonly canCommit: boolean
  readonly canClear: boolean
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
    isIncomplete,
  }: TemporalCommitPolicy<T>,
  committed: T,
  draft: DraftBuffer<T>,
): TemporalCommitSnapshot<T> {
  const value: T = draft.active ? draft.value : committed
  const incomplete = isIncomplete(value)
  const isDirty = draft.active && !isEqual(draft.value, committed)
  const isEmpty = isEqual(value, emptyValue)
  const canCommit = isDraftValid(value) && !incomplete
  const isClearAllowed = isDraftValid(emptyValue)
  const isResetValid = isDraftValid(resetValue)
  const canClear = isClearAllowed && (!isEmpty || incomplete)
  const canReset = isResetValid && (!isEqual(value, resetValue) || incomplete)
  // Latch staged mode for dirty staged drafts; transient invalid immediate
  // drafts carry `staged: false` so they never flash the staged footer.
  const mode: TemporalCommitMode =
    draft.active && draft.staged && isDirty ? "staged" : resolvedMode

  return {
    value,
    isDirty,
    canCommit,
    canClear,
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
  readonly select: (
    next: TemporalValueUpdate<T>,
    options?: TemporalSelectOptions,
  ) => void
}

export interface TemporalCommitFlags {
  readonly mode: TemporalCommitMode
  readonly canCommit: boolean
  readonly incomplete: boolean
  readonly canClear: boolean
  readonly canReset: boolean
  readonly locked: boolean
}

type TemporalOverlayOpenDetails = PopoverPrimitive.Root.ChangeEventDetails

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

export interface TemporalChromeState {
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly ariaInvalid: boolean
  readonly reportId: string | undefined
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
  readonly disabled: boolean
  readonly preventOpen: boolean
  readonly closeOnSelect: boolean
  readonly commitMode?: TemporalCommitMode | undefined
  readonly dismissPolicy: TemporalDismissPolicy
  readonly onDirtyDismissAttempt?:
    ((details: TemporalOpenChangeDetails) => void) | undefined
  readonly onCancel?: (() => void) | undefined
  readonly committedValue: T
  readonly controlledCommittedKey: unknown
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

function useTemporalSession<T>({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  disabled,
  preventOpen,
  closeOnSelect,
  commitMode,
  dismissPolicy,
  onDirtyDismissAttempt,
  onCancel,
  committedValue,
  controlledCommittedKey,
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
  const [uncontrolledOpen, setUncontrolledOpen] = useState(() =>
    disabled ? false : defaultOpen,
  )

  const [draftBuffer, setDraftBuffer] = useState<DraftBuffer<T>>(
    () => INACTIVE_DRAFT,
  )
  const [trackedCommittedKey, setTrackedCommittedKey] = useState(
    controlledCommittedKey,
  )

  let effectiveDraft = draftBuffer
  if (!Object.is(trackedCommittedKey, controlledCommittedKey)) {
    setTrackedCommittedKey(controlledCommittedKey)
    if (
      controlledCommittedKey !== UNCONTROLLED_VALUE_KEY &&
      effectiveDraft.active
    ) {
      if (
        effectiveDraft.selfCommitted !== undefined &&
        isEqual(effectiveDraft.selfCommitted, committedValue)
      ) {
        effectiveDraft = {
          active: true,
          value: effectiveDraft.value,
          staged: effectiveDraft.staged,
        }
        setDraftBuffer(effectiveDraft)
      } else {
        effectiveDraft = INACTIVE_DRAFT
        setDraftBuffer(INACTIVE_DRAFT)
      }
    }
  }

  const [prevDisabled, setPrevDisabled] = useState(disabled)
  if (prevDisabled !== disabled) {
    setPrevDisabled(disabled)
    if (disabled) {
      const wasOpen = isOpenControlled ? openProp : uncontrolledOpen
      if (!isOpenControlled && uncontrolledOpen) {
        setUncontrolledOpen(false)
      }
      if (wasOpen && effectiveDraft.active) {
        effectiveDraft = INACTIVE_DRAFT
        setDraftBuffer(INACTIVE_DRAFT)
      }
    }
  }

  const open = disabled ? false : (openProp ?? uncontrolledOpen)

  const openRef = useRef(open)
  const draftBufferRef = useRef<DraftBuffer<T>>(effectiveDraft)
  const pendingBatchCommitRef = useRef<{
    readonly gen: number
    readonly value: T
  } | null>(null)
  const explicitCloseRef = useRef(false)
  const transitionSeqRef = useRef(0)
  const commitGenRef = useRef(0)
  const prevOpenRef = useRef<boolean | undefined>(open)
  const prevControlledKeyRef = useRef(controlledCommittedKey)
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
    effectiveDraft,
  )

  const latestConfigRef = useRef(renderConfig)

  useIsomorphicLayoutEffect(() => {
    commitGenRef.current += 1
    pendingBatchCommitRef.current = null
    openRef.current = open
    draftBufferRef.current = effectiveDraft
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

  const tagReentrantDraft = useCallback((committedCandidate: T) => {
    const currentDraft = draftBufferRef.current
    if (!currentDraft.active) return
    const tagged: DraftBuffer<T> = {
      active: true,
      value: currentDraft.value,
      staged: currentDraft.staged,
      selfCommitted: committedCandidate,
    }
    draftBufferRef.current = tagged
    setDraftBuffer(tagged)
  }, [])

  const recordPendingBatchCommit = useCallback((value: T) => {
    const record = { gen: commitGenRef.current, value }
    pendingBatchCommitRef.current = record
    queueMicrotask(() => {
      if (pendingBatchCommitRef.current === record) {
        pendingBatchCommitRef.current = null
      }
    })
  }, [])

  const readCurrentSnapshot = useCallback(() => {
    const config = latestConfigRef.current
    const currentDraft = draftBufferRef.current
    const pendingCommit = pendingBatchCommitRef.current
    const currentCommitted =
      pendingCommit !== null && pendingCommit.gen === commitGenRef.current
        ? pendingCommit.value
        : config.getCommittedValue()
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
    pendingBatchCommitRef.current = null
    const { config, currentDraft, snapshot: current } = readCurrentSnapshot()

    if (current.mode === "immediate") {
      if (currentDraft.active) {
        updateDraftBuffer(INACTIVE_DRAFT)
      }
      config.onDiscardInputs()
      return
    }

    if (config.dismissPolicy === "commit") {
      if (current.isDirty && current.canCommit) {
        const seq = ++transitionSeqRef.current
        const vetoResult = config.onCommitValue(current.value)
        if (vetoResult === false) {
          config.onDiscardInputs()
        } else if (transitionSeqRef.current !== seq) {
          tagReentrantDraft(current.value)
          return
        }
      } else {
        if (current.isDirty) {
          config.onCancel?.()
        }
        if (!current.canCommit) {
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
  }, [readCurrentSnapshot, tagReentrantDraft, updateDraftBuffer])

  useIsomorphicLayoutEffect(() => {
    const prevKey = prevControlledKeyRef.current
    prevControlledKeyRef.current = controlledCommittedKey
    if (
      !Object.is(prevKey, controlledCommittedKey) &&
      controlledCommittedKey !== UNCONTROLLED_VALUE_KEY
    ) {
      const { config, snapshot: current } = readCurrentSnapshot()
      if (config.isIncomplete(current.value)) {
        config.onDiscardInputs()
      }
    }
  }, [controlledCommittedKey, readCurrentSnapshot])

  useIsomorphicLayoutEffect(() => {
    const prevOpen = prevOpenRef.current
    prevOpenRef.current = open

    if (!isOpenControlled) {
      if (prevOpen === true && open === false && disabled) {
        latestConfigRef.current.onDiscardInputs()
      }
      return
    }

    if (prevOpen === true && open === false) {
      const pending = pendingControlledCloseRef.current
      clearPendingControlledClose()
      if (pending !== null && !disabled) {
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
    disabled,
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

      if (
        details.reason === "escape-key" &&
        isImeComposingKeyEvent(details.event)
      ) {
        details.cancel()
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
    (nextUpdate: TemporalValueUpdate<T>, shouldCloseOnImmediate: boolean) => {
      clearPendingControlledClose()
      const {
        config,
        currentCommitted,
        snapshot: current,
      } = readCurrentSnapshot()
      const next = resolveValueUpdate(nextUpdate, current.value)
      if (typeof nextUpdate === "function" && Object.is(next, current.value)) {
        return
      }

      const pendingCommit = pendingBatchCommitRef.current
      const pendingSelfCommit =
        pendingCommit !== null && pendingCommit.gen === commitGenRef.current
          ? { selfCommitted: pendingCommit.value }
          : undefined

      if (current.mode === "staged") {
        updateDraftBuffer(
          config.isEqual(next, currentCommitted)
            ? INACTIVE_DRAFT
            : { active: true, value: next, staged: true, ...pendingSelfCommit },
        )
        return
      }

      if (!config.isDraftValid(next)) {
        updateDraftBuffer(
          config.isEqual(next, currentCommitted)
            ? INACTIVE_DRAFT
            : {
                active: true,
                value: next,
                staged: false,
                ...pendingSelfCommit,
              },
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
          tagReentrantDraft(next)
          return
        }
        recordPendingBatchCommit(next)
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
      recordPendingBatchCommit,
      tagReentrantDraft,
      updateDraftBuffer,
    ],
  )

  const select = useCallback(
    (next: TemporalValueUpdate<T>, options?: TemporalSelectOptions) => {
      const shouldClose =
        options?.close ?? latestConfigRef.current.closeOnSelect
      applyValueTransition(next, shouldClose)
    },
    [applyValueTransition],
  )

  const commit = useCallback((): boolean => {
    clearPendingControlledClose()
    const { config, snapshot: current } = readCurrentSnapshot()
    if (!current.canCommit) {
      return false
    }
    if (current.isDirty) {
      const seq = ++transitionSeqRef.current
      const vetoResult = config.onCommitValue(current.value)
      if (vetoResult === false) {
        return false
      }
      if (transitionSeqRef.current !== seq) {
        tagReentrantDraft(current.value)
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
    tagReentrantDraft,
    updateDraftBuffer,
  ])

  const clear = useCallback(() => {
    const { config, snapshot: current } = readCurrentSnapshot()
    if (!current.canClear) {
      return
    }
    clearPendingControlledClose()
    config.onDiscardInputs()
    applyValueTransition(config.emptyValue, false)
  }, [applyValueTransition, clearPendingControlledClose, readCurrentSnapshot])

  const reset = useCallback(() => {
    const { config, snapshot: current } = readCurrentSnapshot()
    if (!current.canReset) {
      return
    }
    clearPendingControlledClose()
    config.onDiscardInputs()
    applyValueTransition(config.resetValue, false)
  }, [applyValueTransition, clearPendingControlledClose, readCurrentSnapshot])

  const cancel = useCallback(() => {
    clearPendingControlledClose()
    pendingBatchCommitRef.current = null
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
    pendingBatchCommitRef.current = null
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

export type PickerFormFieldController = (
  node: HTMLInputElement | null,
) => (() => void) | undefined

function usePickerFormField({
  triggerRef,
  panelRef,
  onFormReset,
}: ResetOptions): PickerFormFieldController {
  const [proxies] = useState(() => new Set<HTMLInputElement>())
  const [tree, setTree] = useState<Node | null>(null)
  const register = useCallback(
    (node: HTMLInputElement | null) => {
      if (!node) return
      proxies.add(node)
      setTree(node.getRootNode())
      return () => {
        proxies.delete(node)
        if (proxies.size === 0) setTree(null)
      }
    },
    [proxies],
  )
  const reset = useEffectEvent(onFormReset)

  useEffect(() => {
    const fallback = () => triggerRef?.current ?? panelRef?.current
    const root = tree ?? fallback()?.getRootNode() ?? document
    return subscribeFormReset({
      root,
      getOwner: () => {
        const proxy = proxies.values().next().value
        return proxy ? proxy.form : fallback()?.closest("form")
      },
      onReset: reset,
    })
  }, [proxies, tree, triggerRef, panelRef])

  return register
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

export interface TemporalPickerConfig<T, D> extends TemporalPickerProps<T> {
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
      sameDraftFieldValue(Reflect.get(a, key), Reflect.get(b, key)),
  )
}

interface TemporalEdit<D> {
  readonly fields: D
  readonly pending?: readonly HTMLDivElement[]
  readonly finish?: boolean
}

export interface TemporalPickerState<T, D> {
  readonly draft: D
  readonly value: T | null
  readonly setDraft: (next: TemporalValueUpdate<D>, finish?: boolean) => void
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
  const reportFocusFrameRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (
        reportFocusFrameRef.current !== null &&
        typeof cancelAnimationFrame === "function"
      ) {
        cancelAnimationFrame(reportFocusFrameRef.current)
        reportFocusFrameRef.current = null
      }
    }
  }, [])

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
      if (
        proxy.matches(":focus") &&
        typeof requestAnimationFrame === "function"
      ) {
        if (
          reportFocusFrameRef.current !== null &&
          typeof cancelAnimationFrame === "function"
        ) {
          cancelAnimationFrame(reportFocusFrameRef.current)
        }
        reportFocusFrameRef.current = requestAnimationFrame(() => {
          reportFocusFrameRef.current = null
          if (proxy.matches(":focus")) messageRef.current?.focus()
        })
      }
    },
    [panelRef, triggerRef, validationFocusRef],
  )

  return {
    setReported,
    messageRef,
    report,
    reportId,
    controller,
    reportValidity,
  }
}

interface TemporalPickerControllerResult<T, D> {
  readonly host: TemporalHostState
  readonly chrome: TemporalChromeState
  readonly mode: TemporalCommitMode
  readonly flags: TemporalCommitFlags
  readonly actions: TemporalFooterActions
  readonly context: TemporalPickerState<T, D>
  readonly popover: {
    readonly open: boolean
    readonly onOpenChange: (
      nextOpen: boolean,
      details: TemporalOverlayOpenDetails,
    ) => void
    readonly actionsRef: RefObject<PopoverPrimitive.Root.Actions | null>
  }
  readonly registerIncomplete: (field: HTMLDivElement) => () => void
  readonly formFields: {
    readonly report: string | undefined
    readonly messageRef: RefObject<HTMLParagraphElement | null>
    readonly invalid: string | undefined
    readonly serialized: string | readonly [string, string]
    readonly controller: PickerFormFieldController
    readonly onFocus: (event: FocusEvent<HTMLInputElement>) => void
  }
}

/**
 * Headless Temporal Picker state, Overlay Session, Selection Commit,
 * Partial Selection, and form-validation controller.
 *
 * Keeps the public value in its original type so changing the display zone
 * never reinterprets an instant, while staging incomplete and uncommitted edits.
 */
export function useTemporalPickerController<T, D>({
  id,
  slot,
  locale,
  value,
  defaultValue = null,
  onValueChange,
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
}: Omit<
  TemporalPickerConfig<T, D>,
  "children" | "name" | "startName" | "endName" | "form"
>): TemporalPickerControllerResult<T, D> {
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
  const committedDraftRef = useRef(committedDraft)
  useIsomorphicLayoutEffect(() => {
    committedDraftRef.current = committedDraft
  }, [committedDraft])
  const committedEdit: TemporalEdit<D> = { fields: committedDraft }
  const emptyEdit: TemporalEdit<D> = { fields: toDraft(null) }
  const resetEdit: TemporalEdit<D> = { fields: toDraft(initial) }

  const session = useTemporalSession<TemporalEdit<D>>({
    open: openProp,
    defaultOpen,
    onOpenChange,
    disabled,
    preventOpen: disabled || !hasOverlay,
    closeOnSelect,
    commitMode,
    dismissPolicy,
    onDirtyDismissAttempt,
    onCancel,
    committedValue: committedEdit,
    controlledCommittedKey:
      value === undefined ? UNCONTROLLED_VALUE_KEY : committedDraft,
    getCommittedValue: () => {
      const nextRaw = toDraft(value === undefined ? localRef.current : value)
      if (sameDraftFieldValue(committedDraftRef.current, nextRaw)) {
        return { fields: committedDraftRef.current }
      }
      committedDraftRef.current = nextRaw
      return { fields: nextRaw }
    },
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
      incomplete,
      canClear,
      canReset,
      locked,
    }),
    [canClear, canCommit, canReset, incomplete, locked, mode],
  )

  const contextError = error ?? report
  const setDraft = useCallback(
    (next: TemporalValueUpdate<D>, finish = false) => {
      if (locked) return
      let changed = true
      session.actions.select(
        (current) => {
          const fields = resolveValueUpdate(next, current.fields)
          if (
            typeof next === "function" &&
            Object.is(fields, current.fields) &&
            !finish &&
            pending.length === 0
          ) {
            changed = false
            return current
          }
          return pending.length ? { fields, pending, finish } : { fields }
        },
        { close: finish ? undefined : false },
      )
      if (changed) {
        setReported(false)
      }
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

  return {
    host,
    chrome,
    mode,
    flags,
    actions: session.actions,
    context,
    popover: {
      open: session.open && hasOverlay,
      onOpenChange: session.onOverlayOpenChange,
      actionsRef: popoverActionsRef,
    },
    registerIncomplete,
    formFields: {
      report,
      messageRef,
      invalid,
      serialized: serialize(committed),
      controller,
      onFocus: reportValidity,
    },
  }
}
