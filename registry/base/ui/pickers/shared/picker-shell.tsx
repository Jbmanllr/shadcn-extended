"use client"

import {
  cloneElement,
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { mergeProps } from "@base-ui/react/merge-props"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitFooter,
  SelectionCommitProvider,
  SelectionCommitReset,
  areValuesEqual,
  useSelectionCommit,
  useSelectionCommitContext,
  useSelectionCommitOpenChangeBridge,
  type PendingInputController,
  type SelectionCommitActionButtonProps,
  type SelectionCommitFooterProps,
  type SelectionCommitInput,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitSelectOptions,
  type SelectionCommitSurfaceKind,
  type StagedDismissPolicy,
  type UseSelectionCommitResult,
} from "@/components/ui/selection-commit"
import {
  useIsomorphicLayoutEffect,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import {
  normalizeSurfaceKind,
  warnDevOnce,
  type EdgeDirection,
} from "@/lib/responsive-engine"

const NOOP = () => {}
const RETURN_TRUE = () => true
const RETURN_FALSE = () => false
const SUBSCRIBE_NOOP = () => NOOP

interface OverlayContentStore {
  readonly countRef: RefObject<number>
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => boolean
  readonly getServerSnapshot: () => boolean
  readonly register: () => () => void
  readonly markMounted: () => void
}

function createOverlayContentStore(): OverlayContentStore {
  const countRef = { current: 0 }
  let initialized = false
  const listeners = new Set<() => void>()

  const getSnapshot = () => (initialized ? countRef.current > 0 : true)
  const notify = () => {
    for (const listener of listeners) {
      listener()
    }
  }

  return {
    countRef,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot,
    getServerSnapshot: RETURN_TRUE,
    register() {
      const prev = getSnapshot()
      countRef.current += 1
      initialized = true
      if (getSnapshot() !== prev) {
        notify()
      }
      let active = true
      return () => {
        if (!active) {
          return
        }
        active = false
        const prevCleanup = getSnapshot()
        countRef.current = Math.max(0, countRef.current - 1)
        if (getSnapshot() !== prevCleanup) {
          notify()
        }
      }
    },
    markMounted() {
      const prev = getSnapshot()
      initialized = true
      if (getSnapshot() !== prev) {
        notify()
      }
    },
  }
}

interface RootIdStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getOwner: () => symbol | null
  readonly register: (token: symbol, role: PickerRootIdRole) => () => void
}

function createRootIdStore(): RootIdStore {
  let claimants: PickerRootIdClaimant[] = []
  let seq = 0
  let owner: symbol | null = null
  const listeners = new Set<() => void>()

  const syncOwner = () => {
    const nextOwner = resolvePickerRootIdOwner(claimants)
    if (nextOwner !== owner) {
      owner = nextOwner
      for (const listener of listeners) {
        listener()
      }
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getOwner: () => owner,
    register(token, role) {
      seq += 1
      claimants.push({ token, role, order: seq })
      syncOwner()
      let active = true
      return () => {
        if (!active) {
          return
        }
        active = false
        claimants = claimants.filter((entry) => entry.token !== token)
        syncOwner()
      }
    },
  }
}

const EMPTY_INLINE_RENDER_STATE: Record<string, never> = Object.freeze({})

const warnedMissingOverlayContent = new Set<string>()

export type PickerContainerKind = "external" | "overlay" | "inline"

export type PickerRootIdRole = "external-input" | "trigger" | "panel-option"

export interface PickerRootIdClaimant {
  readonly token: symbol
  readonly role: PickerRootIdRole
  readonly order: number
}

const ROOT_ID_ROLE_PRIORITY: Readonly<Record<PickerRootIdRole, number>> =
  Object.freeze({
    "external-input": 0,
    trigger: 1,
    "panel-option": 2,
  })

/**
 * Resolves root `id` ownership under the canonical precedence
 * `external-input -> trigger -> first panel-option`.
 */
export function resolvePickerRootIdOwner(
  claimants: readonly PickerRootIdClaimant[],
): symbol | null {
  let winner: PickerRootIdClaimant | null = null
  for (const c of claimants) {
    if (
      winner === null ||
      ROOT_ID_ROLE_PRIORITY[c.role] < ROOT_ID_ROLE_PRIORITY[winner.role] ||
      (ROOT_ID_ROLE_PRIORITY[c.role] === ROOT_ID_ROLE_PRIORITY[winner.role] &&
        c.order < winner.order)
    ) {
      winner = c
    }
  }
  return winner?.token ?? null
}

export type PickerPresetsLayout = "auto" | "side" | "bottom" | "rail" | "wrap"

export type PickerResolvedPresetsLayout = "side" | "bottom" | "rail" | "wrap"

export type PickerPresetsPopoverPlacement = "side" | "bottom"

export function resolvePickerPresetsLayout(
  layout: PickerPresetsLayout,
  popoverPlacement: PickerPresetsPopoverPlacement,
  surface: string,
  edge: EdgeDirection | undefined,
  container?: PickerContainerKind | undefined,
): PickerResolvedPresetsLayout {
  if (layout !== "auto") {
    return layout
  }
  const normalizedSurface = normalizeSurfaceKind(surface)
  if (normalizedSurface === "native") {
    if (container === "external") {
      return "wrap"
    }
    return popoverPlacement === "bottom" ? "bottom" : "side"
  }
  if (
    normalizedSurface === "drawer" &&
    (edge === undefined || edge === "bottom" || edge === "top")
  ) {
    return "rail"
  }
  return "wrap"
}

export interface PickerAnnouncementState {
  readonly text: string
  readonly seq: number
}

const INITIAL_ANNOUNCEMENT: PickerAnnouncementState = Object.freeze({
  text: "",
  seq: 0,
})

export type PickerShellActionsHandle = PopoverPrimitive.Root.Actions

export interface PickerShellOverlayRenderProps<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> {
  readonly open: boolean
  readonly onOpenChange: (open: boolean, details: TDetails) => void
  readonly onOpenChangeComplete: ((open: boolean) => void) | undefined
  readonly children: ReactNode
}

export interface PickerShellState {
  readonly surface: string
  readonly normalizedSurface: SelectionCommitSurfaceKind
  readonly edge: EdgeDirection | undefined
  readonly open: boolean
  readonly id: string | undefined
}

export interface PickerShellActions<TValue = unknown> {
  readonly requestClose: () => void
  readonly announceValue: (value: TValue) => void
  readonly announceText: (text: string) => void
  readonly select: (
    next: TValue | ((prev: TValue) => TValue),
    options?: SelectionCommitSelectOptions,
  ) => void
  readonly registerPendingInput: (
    controller: PendingInputController,
  ) => () => void
  readonly flushPendingInputs: () => boolean
  readonly discardPendingInputs: () => void
  readonly hasDirtyPendingInputs: () => boolean
  readonly hasRegisteredPendingInputs: () => boolean
  readonly registerOverlayContent: () => () => void
  readonly setCommittedValue: (
    next: TValue | ((prev: TValue) => TValue),
  ) => void
}

export interface PickerShellMeta<TValue = unknown> {
  readonly emptyValue: TValue
  readonly isValueEqual: (a: TValue, b: TValue) => boolean
  readonly closeOnSelect: boolean
  readonly hasLiveRegion: boolean
  readonly overlayContentCountRef: RefObject<number>
  readonly overlayContentStore: OverlayContentStore
  readonly rootIdStore: RootIdStore
}

export interface PickerShellContextValue<TValue = unknown> {
  readonly state: PickerShellState
  readonly actions: PickerShellActions<TValue>
  readonly meta: PickerShellMeta<TValue>
  readonly commit: UseSelectionCommitResult<TValue>
}

export type PickerShellChromeContextValue<TValue = unknown> = Omit<
  PickerShellContextValue<TValue>,
  "commit"
>
const PickerShellContext = createContext<PickerShellContextValue | null>(null)
const PickerShellChromeContext =
  createContext<PickerShellChromeContextValue | null>(null)
const useOptionalPickerShellChrome = <TValue = unknown,>() =>
  use(PickerShellChromeContext) as PickerShellChromeContextValue<TValue> | null

export function usePickerShellChrome<
  TValue = unknown,
>(): PickerShellChromeContextValue<TValue> {
  const context = use(PickerShellChromeContext)
  if (context === null) {
    throw new Error("PickerShell parts must be used within a PickerShell root.")
  }
  return context as PickerShellChromeContextValue<TValue>
}

export function usePickerShell<
  TValue = unknown,
>(): PickerShellContextValue<TValue> {
  const context = use(PickerShellContext)
  if (context === null) {
    throw new Error("PickerShell parts must be used within a PickerShell root.")
  }
  return context as PickerShellContextValue<TValue>
}

export interface PickerContainerScopeContextValue {
  readonly container: PickerContainerKind
  readonly isContainerVisible: boolean
  readonly registerTitle: (id: string) => () => void
  readonly registerDescription: (id: string) => () => void
}

const DEFAULT_CONTAINER_SCOPE: PickerContainerScopeContextValue = Object.freeze(
  {
    container: "external",
    isContainerVisible: false,
    registerTitle: () => NOOP,
    registerDescription: () => NOOP,
  },
)

const PickerContainerScopeContext =
  createContext<PickerContainerScopeContextValue>(DEFAULT_CONTAINER_SCOPE)

export function usePickerContainerScope(): PickerContainerScopeContextValue {
  return use(PickerContainerScopeContext)
}

function useIdStackRegistrar(
  onChange: ((id: string | undefined) => void) | undefined,
): (id: string) => () => void {
  const idsRef = useRef<string[]>([])
  const cbRef = useRef(onChange)
  useIsomorphicLayoutEffect(() => {
    cbRef.current = onChange
  }, [onChange])
  return useCallback((id: string) => {
    idsRef.current.push(id)
    cbRef.current?.(idsRef.current[idsRef.current.length - 1])
    return () => {
      const idx = idsRef.current.lastIndexOf(id)
      if (idx !== -1) idsRef.current.splice(idx, 1)
      cbRef.current?.(idsRef.current[idsRef.current.length - 1])
    }
  }, [])
}

/**
 * Provides a scoped `Content` or `Panel` container boundary so `Title` and
 * `Description` IDs wire strictly to their enclosing container and inline
 * `Panel` views know they are visible on mount even when `open === false`.
 */
export function PickerContainerScopeProvider({
  container,
  isVisible,
  onTitleIdChange,
  onDescriptionIdChange,
  children,
}: {
  readonly container: PickerContainerKind
  readonly isVisible: boolean
  readonly onTitleIdChange?: ((id: string | undefined) => void) | undefined
  readonly onDescriptionIdChange?:
    ((id: string | undefined) => void) | undefined
  readonly children: ReactNode
}) {
  const registerTitle = useIdStackRegistrar(onTitleIdChange)
  const registerDescription = useIdStackRegistrar(onDescriptionIdChange)

  const value = useMemo<PickerContainerScopeContextValue>(
    () => ({
      container,
      isContainerVisible: isVisible,
      registerTitle,
      registerDescription,
    }),
    [container, isVisible, registerDescription, registerTitle],
  )

  return (
    <PickerContainerScopeContext value={value}>
      {children}
    </PickerContainerScopeContext>
  )
}

function isInsideHiddenTabPanel(el: HTMLElement | null): boolean {
  const tabPanel = el?.closest<HTMLElement>('[role="tabpanel"]') ?? null
  return (
    tabPanel !== null &&
    (tabPanel.hidden || tabPanel.hasAttribute("data-hidden") || tabPanel.inert)
  )
}

/**
 * Fires `onActivate` on mount inside inline `Panel`, on `false -> true` overlay
 * transitions, and (when `elementRef` is provided) whenever a `keepMounted`
 * `[role="tabpanel"]` ancestor or `0px` box becomes visible (zero re-renders).
 */
export function usePickerContainerActivation(
  onActivate: () => void,
  elementRef?: RefObject<HTMLElement | null> | undefined,
): void {
  const { isContainerVisible } = usePickerContainerScope()
  const wasVisibleRef = useRef(false)
  const onActivateRef = useRef(onActivate)
  useIsomorphicLayoutEffect(() => {
    onActivateRef.current = onActivate
  }, [onActivate])

  useIsomorphicLayoutEffect(() => {
    if (isContainerVisible && !wasVisibleRef.current) {
      wasVisibleRef.current = true
      if (!isInsideHiddenTabPanel(elementRef?.current ?? null))
        onActivateRef.current()
    } else if (!isContainerVisible) {
      wasVisibleRef.current = false
    }
  }, [elementRef, isContainerVisible])

  useEffect(() => {
    const el = isContainerVisible ? (elementRef?.current ?? null) : null
    if (el === null) return
    const tabPanel = el.closest<HTMLElement>('[role="tabpanel"]')
    let wasTabHidden = isInsideHiddenTabPanel(el)
    let prevHeight = el.getBoundingClientRect().height

    const fireIfRevealed = () => {
      if (isInsideHiddenTabPanel(el)) {
        wasTabHidden = true
        prevHeight = 0
        return
      }
      const nextHeight = el.getBoundingClientRect().height
      const revealed = wasTabHidden || (prevHeight === 0 && nextHeight > 0)
      wasTabHidden = false
      prevHeight = nextHeight
      if (revealed) onActivateRef.current()
    }

    const mo =
      tabPanel !== null && typeof MutationObserver !== "undefined"
        ? new MutationObserver(fireIfRevealed)
        : null
    mo?.observe(tabPanel!, {
      attributes: true,
      attributeFilter: ["hidden", "data-hidden", "inert"],
    })
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(fireIfRevealed)
        : null
    ro?.observe(el)
    return () => {
      mo?.disconnect()
      ro?.disconnect()
    }
  }, [elementRef, isContainerVisible])
}

/**
 * Coordinates root `id` ownership across `external-input -> trigger -> first
 * panel-option` without duplicating DOM IDs or invalidating the parent shell.
 */
export function usePickerRootIdOwner(
  role: PickerRootIdRole,
  explicitId?: string | undefined,
  enabled = true,
): string | undefined {
  const shell = useOptionalPickerShellChrome()
  const rootId = shell?.state.id
  const rootIdStore = shell?.meta.rootIdStore
  const [token] = useState(() => Symbol(role))

  const shouldClaim =
    enabled &&
    explicitId === undefined &&
    rootId !== undefined &&
    rootIdStore !== undefined

  useIsomorphicLayoutEffect(() => {
    if (!shouldClaim) {
      return
    }
    return rootIdStore.register(token, role)
  }, [role, rootIdStore, shouldClaim, token])

  const isOwner = useSyncExternalStore(
    rootIdStore !== undefined ? rootIdStore.subscribe : SUBSCRIBE_NOOP,
    () =>
      rootIdStore !== undefined ? rootIdStore.getOwner() === token : false,
    RETURN_FALSE,
  )

  if (explicitId !== undefined) {
    return explicitId
  }
  return shouldClaim && isOwner ? rootId : undefined
}

/**
 * Registers a mounted overlay `*Content` with `PickerShell` so external
 * `*Input` triggers know whether an overlay surface exists.
 */
export function useRegisterPickerOverlayContent(): void {
  const shell = useOptionalPickerShellChrome()
  const registerOverlayContent = shell?.actions.registerOverlayContent

  useIsomorphicLayoutEffect(() => {
    if (registerOverlayContent === undefined) {
      return
    }
    return registerOverlayContent()
  }, [registerOverlayContent])
}

/**
 * Subscribes strictly to whether an overlay `*Content` is mounted under the
 * enclosing `PickerShell`, synchronized before paint via `useSyncExternalStore`.
 */
export function usePickerHasOverlayContent(): boolean {
  const shell = useOptionalPickerShellChrome()
  const store = shell?.meta.overlayContentStore

  return useSyncExternalStore(
    store !== undefined ? store.subscribe : SUBSCRIBE_NOOP,
    store !== undefined ? store.getSnapshot : RETURN_TRUE,
    store !== undefined ? store.getServerSnapshot : RETURN_TRUE,
  )
}

/**
 * Guard #2 for inline `Panel` setups: auto-hides an external `*Input` clock
 * trigger before first paint and emits a single `warnDevOnce` warning when no
 * `*Content` overlay is mounted under the enclosing `PickerShell`.
 */
export function usePickerExternalInputTriggerGuard({
  componentName,
  enabled = true,
}: {
  readonly componentName: string
  readonly enabled?: boolean | undefined
}): boolean {
  const shell = useOptionalPickerShellChrome()
  const hasOverlayContent = usePickerHasOverlayContent()
  const overlayContentCountRef = shell?.meta.overlayContentCountRef

  useEffect(() => {
    if (
      !enabled ||
      overlayContentCountRef === undefined ||
      overlayContentCountRef.current > 0
    ) {
      return
    }
    warnDevOnce(
      warnedMissingOverlayContent,
      `${componentName}:external-input-without-content`,
      `[shadcn-extended] ${componentName} rendered an external Input with a trigger but no mounted Content overlay. The trigger button has been hidden automatically.`,
    )
  }, [componentName, enabled, overlayContentCountRef, hasOverlayContent])

  return enabled && hasOverlayContent
}

export interface PickerShellProps<
  TValue,
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> {
  readonly id?: string | undefined
  readonly surface?: string | undefined
  readonly edge?: EdgeDirection | undefined
  readonly value?: TValue | undefined
  readonly defaultValue?: TValue | undefined
  readonly resetValue?: TValue | undefined
  readonly isControlled?: boolean | undefined
  readonly emptyValue: TValue
  readonly onValueChange?: ((value: TValue) => boolean | void) | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    ((open: boolean, details: TDetails) => void) | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly preventOpen?: boolean | undefined
  readonly onAfterOpenChange?:
    ((open: boolean, details: TDetails) => void) | undefined
  readonly actionsRef?: RefObject<PickerShellActionsHandle | null> | undefined
  readonly modal?: PopoverPrimitive.Root.Props["modal"]
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly commitMode?: SelectionCommitInput | undefined
  readonly defaultCommitMode?:
    | SelectionCommitMode
    | Readonly<Record<SelectionCommitSurfaceKind, SelectionCommitMode>>
    | undefined
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly isEqual?: ((a: TValue, b: TValue) => boolean) | undefined
  readonly isEmpty?: ((value: TValue) => boolean) | undefined
  readonly isDraftValid?: ((value: TValue) => boolean) | undefined
  readonly canClear?: boolean | undefined
  readonly closeOnCommit?: boolean | undefined
  readonly closeOnSelect?: boolean | undefined
  readonly onCancel?:
    | ((draft: TValue, details?: SelectionCommitOpenChangeDetails) => void)
    | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly getSelectionAnnouncement?: ((value: TValue) => string) | undefined
  readonly enableLiveRegion?: boolean | undefined
  readonly liveRegionDataSlot?: string | undefined
  readonly renderOverlay?:
    ((props: PickerShellOverlayRenderProps<TDetails>) => ReactNode) | undefined
  readonly children?: ReactNode | undefined
}

export function PickerShell<
  TValue,
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
>({
  id,
  surface = "popover",
  edge,
  value,
  defaultValue,
  resetValue,
  isControlled,
  emptyValue,
  onValueChange,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  onOpenChangeComplete,
  preventOpen = false,
  onAfterOpenChange,
  actionsRef,
  modal,
  triggerId,
  defaultTriggerId,
  commitMode,
  defaultCommitMode = IMMEDIATE_COMMIT_DEFAULTS,
  dismissPolicy = "discard",
  isEqual = areValuesEqual,
  isEmpty,
  isDraftValid,
  canClear,
  closeOnCommit = true,
  closeOnSelect = true,
  onCancel,
  onDirtyDismissAttempt,
  getSelectionAnnouncement,
  enableLiveRegion = false,
  liveRegionDataSlot = "picker-live-region",
  renderOverlay,
  children,
}: PickerShellProps<TValue, TDetails>) {
  const normalizedSurface = normalizeSurfaceKind(surface)
  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const open = isOpenControlled ? openProp : uncontrolledOpen
  const openRef = useRef(open)

  const internalActionsRef = useRef<PickerShellActionsHandle | null>(null)
  const effectiveActionsRef = actionsRef ?? internalActionsRef

  const [announcement, setAnnouncement] =
    useState<PickerAnnouncementState>(INITIAL_ANNOUNCEMENT)
  const hasLiveRegion =
    getSelectionAnnouncement !== undefined || enableLiveRegion

  const [overlayContentStore] = useState(createOverlayContentStore)
  const [rootIdStore] = useState(createRootIdStore)

  useIsomorphicLayoutEffect(() => {
    openRef.current = open
  }, [open])

  useIsomorphicLayoutEffect(() => {
    overlayContentStore.markMounted()
  }, [overlayContentStore])

  const registerOverlayContent = overlayContentStore.register

  const getSelectionAnnouncementRef = useRef(getSelectionAnnouncement)
  useIsomorphicLayoutEffect(() => {
    getSelectionAnnouncementRef.current = getSelectionAnnouncement
  }, [getSelectionAnnouncement])

  const announceText = useCallback((nextText: string) => {
    setAnnouncement((prev) => ({ text: nextText, seq: prev.seq + 1 }))
  }, [])

  const announceValue = useCallback((nextValue: TValue) => {
    const formatter = getSelectionAnnouncementRef.current
    if (formatter === undefined) return
    const nextText = formatter(nextValue)
    setAnnouncement((prev) => ({ text: nextText, seq: prev.seq + 1 }))
  }, [])

  // Guard #1: `requestClose` is a strict no-op when already closed (`open === false`),
  // preventing inline Panels from firing spurious overlay close transitions.
  const requestClose = useCallback(() => {
    if (!openRef.current) {
      return
    }
    if (effectiveActionsRef.current !== null) {
      effectiveActionsRef.current.close()
      return
    }
    if (!isOpenControlled) {
      openRef.current = false
      setUncontrolledOpen(false)
    }
  }, [effectiveActionsRef, isOpenControlled])

  const handleAfterOpenChange = useCallback(
    (nextOpen: boolean, details: TDetails) => {
      if (!isOpenControlled) {
        openRef.current = nextOpen
        setUncontrolledOpen(nextOpen)
      }
      onAfterOpenChange?.(nextOpen, details)
    },
    [isOpenControlled, onAfterOpenChange],
  )

  const { onOverlayOpenChange, bindCommitOpenChange } =
    useSelectionCommitOpenChangeBridge<TDetails>({
      onOpenChange,
      preventOpen,
      onAfterOpenChange: handleAfterOpenChange,
    })

  const commit = useSelectionCommit<TValue>({
    value,
    defaultValue,
    resetValue,
    isControlled,
    emptyValue,
    onValueChange,
    open,
    isOpenControlled,
    surface,
    edge,
    commitMode,
    defaultCommitMode,
    dismissPolicy,
    isEqual,
    isEmpty,
    isDraftValid,
    canClear,
    closeOnCommit,
    closeOnImmediateSelect: closeOnSelect,
    requestClose,
    onCancel,
    onDirtyDismissAttempt,
  })

  useIsomorphicLayoutEffect(() => {
    bindCommitOpenChange(commit.handleOpenChange)
  }, [bindCommitOpenChange, commit.handleOpenChange])

  const shellState = useMemo<PickerShellState>(
    () => ({
      surface,
      normalizedSurface,
      edge,
      open,
      id,
    }),
    [edge, id, normalizedSurface, open, surface],
  )

  const shellActions = useMemo<PickerShellActions<TValue>>(
    () => ({
      requestClose,
      announceValue,
      announceText,
      select: commit.actions.select,
      registerPendingInput: commit.registerPendingInput,
      flushPendingInputs: commit.flushPendingInputs,
      discardPendingInputs: commit.discardPendingInputs,
      hasDirtyPendingInputs: commit.hasDirtyPendingInputs,
      hasRegisteredPendingInputs: commit.hasRegisteredPendingInputs,
      registerOverlayContent,
      setCommittedValue: commit.setCommittedValue,
    }),
    [
      announceText,
      announceValue,
      commit.actions.select,
      commit.discardPendingInputs,
      commit.flushPendingInputs,
      commit.hasDirtyPendingInputs,
      commit.hasRegisteredPendingInputs,
      commit.registerPendingInput,
      commit.setCommittedValue,
      registerOverlayContent,
      requestClose,
    ],
  )

  const shellMeta = useMemo<PickerShellMeta<TValue>>(
    () => ({
      emptyValue,
      isValueEqual: isEqual,
      closeOnSelect,
      hasLiveRegion,
      overlayContentCountRef: overlayContentStore.countRef,
      overlayContentStore,
      rootIdStore,
    }),
    [
      closeOnSelect,
      emptyValue,
      hasLiveRegion,
      isEqual,
      overlayContentStore,
      rootIdStore,
    ],
  )

  const shellChromeValue = useMemo<PickerShellChromeContextValue<TValue>>(
    () => ({ state: shellState, actions: shellActions, meta: shellMeta }),
    [shellActions, shellMeta, shellState],
  )
  const shellContextValue = useMemo<PickerShellContextValue<TValue>>(
    () => ({ ...shellChromeValue, commit }),
    [commit, shellChromeValue],
  )

  const handlePopoverOpenChange = useCallback(
    (nextOpen: boolean, details: PopoverPrimitive.Root.ChangeEventDetails) => {
      onOverlayOpenChange(nextOpen, details as unknown as TDetails)
    },
    [onOverlayOpenChange],
  )

  const overlayTree =
    renderOverlay !== undefined ? (
      renderOverlay({
        open,
        onOpenChange: onOverlayOpenChange,
        onOpenChangeComplete,
        children,
      })
    ) : (
      <Popover
        open={open}
        onOpenChange={handlePopoverOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={effectiveActionsRef}
        modal={modal}
        triggerId={triggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {children}
      </Popover>
    )

  return (
    <SelectionCommitProvider
      value={commit.contextValue}
      inputGuard={commit.inputGuard}
    >
      <PickerShellChromeContext
        value={shellChromeValue as PickerShellChromeContextValue}
      >
        <PickerShellContext
          value={shellContextValue as PickerShellContextValue}
        >
          {overlayTree}
          {hasLiveRegion ? (
            <div
              data-slot={liveRegionDataSlot}
              data-announcement-seq={announcement.seq}
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="sr-only"
            >
              <span key={announcement.seq}>{announcement.text}</span>
            </div>
          ) : null}
        </PickerShellContext>
      </PickerShellChromeContext>
    </SelectionCommitProvider>
  )
}

export type PickerShellTriggerProps = PopoverPrimitive.Trigger.Props

export function PickerShellTrigger({
  id: idProp,
  ...props
}: PickerShellTriggerProps) {
  const resolvedId = usePickerRootIdOwner("trigger", idProp)

  return (
    <PopoverTrigger
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      {...props}
    />
  )
}

export type PickerShellContentProps = ComponentProps<typeof PopoverContent>

export function PickerShellContent({
  align = "start",
  sideOffset = 4,
  className,
  children,
  ...props
}: PickerShellContentProps) {
  const chrome = useOptionalPickerShellChrome()
  if (chrome === null)
    throw new Error("PickerShell parts must be used within a PickerShell root.")
  useRegisterPickerOverlayContent()

  return (
    <PopoverContent
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "w-auto p-0 motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none",
        className,
      )}
      {...props}
    >
      <PickerContainerScopeProvider
        container="overlay"
        isVisible={chrome.state.open}
      >
        {children}
      </PickerContainerScopeProvider>
    </PopoverContent>
  )
}

export interface PickerShellPanelProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
}

export function PickerShellPanel({
  dataSlot = "picker-panel",
  role = "group",
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  className,
  children,
  ...props
}: PickerShellPanelProps) {
  const shell = useOptionalPickerShellChrome()
  const [titleId, setTitleId] = useState<string | undefined>(undefined)
  const [descriptionId, setDescriptionId] = useState<string | undefined>(
    undefined,
  )

  // Never permit landmark `role="region"` on inline PickerShellPanel.
  const effectiveRole = role === "region" ? "group" : role
  const effectiveAriaLabelledBy = ariaLabelledByProp ?? titleId
  const effectiveAriaDescribedBy = ariaDescribedByProp ?? descriptionId

  return (
    <PickerContainerScopeProvider
      container="inline"
      isVisible
      onTitleIdChange={setTitleId}
      onDescriptionIdChange={setDescriptionId}
    >
      <div
        data-slot={dataSlot}
        data-surface={shell?.state.surface ?? "native"}
        role={effectiveRole}
        {...(effectiveAriaLabelledBy !== undefined
          ? { "aria-labelledby": effectiveAriaLabelledBy }
          : {})}
        {...(effectiveAriaDescribedBy !== undefined
          ? { "aria-describedby": effectiveAriaDescribedBy }
          : {})}
        className={cn(
          "flex flex-col rounded-lg border border-border bg-popover text-popover-foreground",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </PickerContainerScopeProvider>
  )
}

export interface PickerShellHeaderProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
}

export function PickerShellHeader({
  dataSlot = "picker-header",
  className,
  ...props
}: PickerShellHeaderProps) {
  const { container } = usePickerContainerScope()

  if (container === "inline") {
    return (
      <div
        data-slot={dataSlot}
        className={cn(
          "flex shrink-0 flex-col gap-0.5 border-b border-border px-3 py-2.5 text-sm",
          className,
        )}
        {...props}
      />
    )
  }

  return (
    <PopoverHeader
      className={cn("border-b border-border px-3 py-2.5", className)}
      {...props}
    />
  )
}

export function preventPendingInputBlurMouseDown(
  event: {
    readonly defaultPrevented: boolean
    readonly button: number
    preventDefault: () => void
  },
  hasRegisteredPendingInputs: (() => boolean) | undefined,
): void {
  if (
    !event.defaultPrevented &&
    event.button === 0 &&
    hasRegisteredPendingInputs?.()
  ) {
    event.preventDefault()
  }
}

export function useSyncedBaseUiElementProps<
  TElement extends HTMLElement,
  TRender,
>({
  render,
  id,
  ref,
}: {
  readonly render?: TRender
  readonly id?: string | undefined
  readonly ref?: Ref<TElement> | undefined
}): {
  readonly fallbackId: string
  readonly syncedId: string
  readonly resolvedId: string | undefined
  readonly render: TRender
  readonly ref: (node: TElement | null) => () => void
} {
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<TElement>({
    render,
    id,
    ref,
  })

  let effectiveRender: TRender = render as TRender
  if (syncedId !== fallbackId) {
    if (typeof render === "function") {
      effectiveRender = ((
        renderProps: Record<string, unknown>,
        state: unknown,
      ) =>
        (render as (p: Record<string, unknown>, s: unknown) => ReactNode)(
          { ...renderProps, id: fallbackId },
          state,
        )) as TRender
    } else if (isValidElement(render)) {
      effectiveRender = cloneElement(
        render as ReactElement<{ readonly id?: string | undefined }>,
        { id: fallbackId },
      ) as TRender
    }
  }

  return {
    fallbackId,
    syncedId,
    resolvedId: render === undefined ? id : syncedId,
    render: effectiveRender,
    ref: mergedRef,
  }
}

export interface PickerShellTitleProps extends Omit<
  PopoverPrimitive.Title.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly dataSlot?: string | undefined
}

function PickerShellInlineTitle({
  id,
  dataSlot,
  className,
  style,
  render,
  ref,
  ...props
}: PickerShellTitleProps & { readonly id: string }) {
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_INLINE_RENDER_STATE) : style

  return useRender({
    defaultTagName: "h2",
    render,
    ref,
    state: EMPTY_INLINE_RENDER_STATE,
    props: {
      "data-slot": dataSlot ?? "picker-title",
      ...mergeProps<"h2">(
        {
          id,
          className: cn("font-medium", className),
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
        },
        props,
      ),
    },
  })
}

export function PickerShellTitle({
  id: idProp,
  dataSlot,
  className,
  render,
  ref,
  ...props
}: PickerShellTitleProps) {
  const { container, registerTitle } = usePickerContainerScope()
  const {
    fallbackId,
    syncedId,
    resolvedId,
    render: effectiveRender,
    ref: mergedRef,
  } = useSyncedBaseUiElementProps<
    HTMLHeadingElement,
    PickerShellTitleProps["render"]
  >({
    render,
    id: idProp,
    ref,
  })

  useIsomorphicLayoutEffect(() => {
    if (container !== "inline") {
      return
    }
    return registerTitle(syncedId)
  }, [container, registerTitle, syncedId])

  if (container === "inline") {
    return (
      <PickerShellInlineTitle
        ref={mergedRef}
        id={fallbackId}
        dataSlot={dataSlot}
        className={className}
        render={render}
        {...props}
      />
    )
  }

  return (
    <PopoverTitle
      ref={mergedRef}
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      className={className}
      render={effectiveRender}
      {...props}
    />
  )
}

export interface PickerShellDescriptionProps extends Omit<
  PopoverPrimitive.Description.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly dataSlot?: string | undefined
}

function PickerShellInlineDescription({
  id,
  dataSlot,
  className,
  style,
  render,
  ref,
  ...props
}: PickerShellDescriptionProps & { readonly id: string }) {
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_INLINE_RENDER_STATE) : style

  return useRender({
    defaultTagName: "p",
    render,
    ref,
    state: EMPTY_INLINE_RENDER_STATE,
    props: {
      "data-slot": dataSlot ?? "picker-description",
      ...mergeProps<"p">(
        {
          id,
          className: cn("text-muted-foreground", className),
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
        },
        props,
      ),
    },
  })
}

export function PickerShellDescription({
  id: idProp,
  dataSlot,
  className,
  render,
  ref,
  ...props
}: PickerShellDescriptionProps) {
  const { container, registerDescription } = usePickerContainerScope()
  const {
    fallbackId,
    syncedId,
    resolvedId,
    render: effectiveRender,
    ref: mergedRef,
  } = useSyncedBaseUiElementProps<
    HTMLParagraphElement,
    PickerShellDescriptionProps["render"]
  >({
    render,
    id: idProp,
    ref,
  })

  useIsomorphicLayoutEffect(() => {
    if (container !== "inline") {
      return
    }
    return registerDescription(syncedId)
  }, [container, registerDescription, syncedId])

  if (container === "inline") {
    return (
      <PickerShellInlineDescription
        ref={mergedRef}
        id={fallbackId}
        dataSlot={dataSlot}
        className={className}
        render={render}
        {...props}
      />
    )
  }

  return (
    <PopoverDescription
      ref={mergedRef}
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      className={className}
      render={effectiveRender}
      {...props}
    />
  )
}

export type PickerShellCloseProps = PopoverPrimitive.Close.Props

export function PickerShellClose({ ...props }: PickerShellCloseProps) {
  const { container } = usePickerContainerScope()

  if (container === "inline") {
    return null
  }

  return <PopoverPrimitive.Close data-slot="popover-close" {...props} />
}

export interface PickerValueProps<
  TValue,
  TFormatted = NonNullable<TValue>,
> extends Omit<ComponentProps<"span">, "children"> {
  readonly dataSlot?: string | undefined
  readonly value?: TValue | undefined
  readonly open?: boolean | undefined
  readonly placeholder?: ReactNode | undefined
  readonly hasValue?:
    ((value: TValue) => value is TFormatted & TValue) | undefined
  readonly format?: ((value: TFormatted) => ReactNode) | undefined
  readonly defaultFormat?: ((value: TFormatted) => ReactNode) | undefined
  readonly children?: ReactNode | ((value: TValue) => ReactNode) | undefined
}

function defaultHasValue<TValue, TFormatted>(
  value: TValue,
): value is TFormatted & TValue {
  return value !== null && value !== undefined && value !== ""
}

function PickerValueDisplay<TValue, TFormatted = NonNullable<TValue>>({
  dataSlot = "picker-value",
  committed,
  isOpen,
  placeholder,
  hasValue,
  format,
  defaultFormat,
  className,
  children,
  ...props
}: Omit<PickerValueProps<TValue, TFormatted>, "value" | "open"> & {
  readonly committed: TValue
  readonly isOpen: boolean
}) {
  const checkValue =
    hasValue ??
    (defaultHasValue as (value: TValue) => value is TFormatted & TValue)

  let content: ReactNode
  let isPlaceholder = false

  if (typeof children === "function") {
    content = children(committed)
  } else if (children !== undefined) {
    content = children
  } else if (checkValue(committed)) {
    content =
      format !== undefined
        ? format(committed)
        : defaultFormat !== undefined
          ? defaultFormat(committed)
          : String(committed)
  } else {
    content = placeholder ?? null
    isPlaceholder = true
  }

  return (
    <span
      data-slot={dataSlot}
      data-placeholder={isPlaceholder ? "" : undefined}
      className={cn(
        "truncate",
        isPlaceholder && !isOpen && "text-muted-foreground",
        className,
      )}
      {...props}
    >
      {content}
    </span>
  )
}

function PickerValueFromCommit<TValue, TFormatted = NonNullable<TValue>>({
  isOpen,
  ...props
}: Omit<PickerValueProps<TValue, TFormatted>, "value" | "open"> & {
  readonly isOpen: boolean
}) {
  const commit = useSelectionCommitContext<TValue>()
  return (
    <PickerValueDisplay<TValue, TFormatted>
      committed={commit.state.committedValue}
      isOpen={isOpen}
      {...props}
    />
  )
}

export function PickerValue<TValue, TFormatted = NonNullable<TValue>>({
  value: valueProp,
  open: openProp,
  ...props
}: PickerValueProps<TValue, TFormatted>) {
  const shell = useOptionalPickerShellChrome<TValue>()
  const isOpen = openProp ?? shell?.state.open ?? false

  if (valueProp !== undefined) {
    return (
      <PickerValueDisplay<TValue, TFormatted>
        committed={valueProp}
        isOpen={isOpen}
        {...props}
      />
    )
  }

  return (
    <PickerValueFromCommit<TValue, TFormatted> isOpen={isOpen} {...props} />
  )
}

const PickerPresetsLayoutContext =
  createContext<PickerResolvedPresetsLayout | null>(null)

export interface PickerPresetsProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
  readonly layout?: PickerPresetsLayout | undefined
  readonly popoverPlacement?: PickerPresetsPopoverPlacement | undefined
  readonly surface?: string | undefined
  readonly edge?: EdgeDirection | undefined
}

export function PickerPresets({
  dataSlot = "picker-presets",
  layout = "auto",
  popoverPlacement = "side",
  surface: surfaceProp,
  edge: edgeProp,
  role = "group",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ...props
}: PickerPresetsProps) {
  const shell = useOptionalPickerShellChrome()
  const { container } = usePickerContainerScope()
  const activeSurface = surfaceProp ?? shell?.state.surface ?? "popover"
  const activeEdge = edgeProp ?? shell?.state.edge
  const resolvedLayout = resolvePickerPresetsLayout(
    layout,
    popoverPlacement,
    activeSurface,
    activeEdge,
    container,
  )

  return (
    <PickerPresetsLayoutContext value={resolvedLayout}>
      <div
        data-slot={dataSlot}
        data-surface={activeSurface}
        data-presets-layout={resolvedLayout}
        data-base-ui-swipe-ignore={resolvedLayout === "rail" ? "x" : undefined}
        role={role}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn(
          "shrink-0",
          resolvedLayout === "side" &&
            "flex min-w-36 flex-col gap-1 border-e border-border p-2",
          resolvedLayout === "side" &&
            container === "inline" &&
            "max-sm:min-w-0 max-sm:flex-row max-sm:flex-wrap max-sm:border-e-0 max-sm:border-b",
          resolvedLayout === "bottom" &&
            "order-2 flex flex-wrap items-center gap-1.5 border-t border-border p-2",
          resolvedLayout === "rail" &&
            "flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-border px-3 py-2",
          resolvedLayout === "wrap" &&
            (container === "external"
              ? "flex flex-wrap items-center gap-1.5"
              : "flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2"),
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </PickerPresetsLayoutContext>
  )
}

type PresetButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

export interface PickerPresetProps<TValue> extends Omit<
  ComponentProps<typeof Button>,
  "value" | "className"
> {
  readonly dataSlot?: string | undefined
  readonly value?: TValue | undefined
  readonly resolveOnSelect?: (() => TValue) | undefined
  readonly isActive?: boolean | undefined
  readonly selectOptions?: SelectionCommitSelectOptions | undefined
  readonly onSelectPreset?: ((nextValue: TValue) => void) | undefined
  readonly className?: string | undefined
}

function PickerPresetButton<TValue>({
  dataSlot = "picker-preset",
  value,
  resolveOnSelect,
  isActive,
  activeSurface,
  closeOnSelect,
  selectValue,
  selectOptions,
  onSelectPreset,
  hasRegisteredPendingInputs,
  variant,
  size,
  onClick,
  onMouseDown,
  className,
  ...props
}: Omit<PickerPresetProps<TValue>, "isActive"> & {
  readonly isActive: boolean
  readonly activeSurface: string
  readonly closeOnSelect: boolean
  readonly hasRegisteredPendingInputs?: (() => boolean) | undefined
  readonly selectValue: (
    next: TValue,
    options?: SelectionCommitSelectOptions,
  ) => void
}) {
  const { container } = usePickerContainerScope()
  const resolvedLayout = use(PickerPresetsLayoutContext)
  const isAdapted = normalizeSurfaceKind(activeSurface) !== "native"

  let resolvedVariant = variant
  if (resolvedVariant === undefined) {
    if (isActive) {
      resolvedVariant = "secondary"
    } else if (resolvedLayout === "side") {
      resolvedVariant = "ghost"
    } else {
      resolvedVariant = "outline"
    }
  }
  const resolvedSize = size ?? (isAdapted ? "default" : "sm")

  const handleMouseDown: ComponentProps<typeof Button>["onMouseDown"] = (
    event,
  ) => {
    onMouseDown?.(event)
    preventPendingInputBlurMouseDown(event, hasRegisteredPendingInputs)
  }

  const handleClick = (event: PresetButtonClickEvent) => {
    onClick?.(event)
    if (event.defaultPrevented) {
      return
    }
    const nextValue =
      resolveOnSelect !== undefined ? resolveOnSelect() : (value as TValue)
    if (onSelectPreset !== undefined) {
      onSelectPreset(nextValue)
      return
    }
    selectValue(nextValue, selectOptions ?? { close: closeOnSelect })
  }

  return (
    <Button
      data-slot={dataSlot}
      data-surface={activeSurface}
      data-active={isActive ? "true" : undefined}
      data-time-picker-discard-input=""
      variant={resolvedVariant}
      size={resolvedSize}
      aria-current={isActive ? "true" : undefined}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      className={cn(
        resolvedLayout === "side" &&
          (container === "inline"
            ? "sm:w-full sm:justify-start"
            : "w-full justify-start"),
        resolvedLayout === "rail" && "shrink-0",
        "any-pointer-coarse:min-h-11",
        isAdapted && "min-h-11 px-3",
        className,
      )}
      {...props}
    />
  )
}

function PickerPresetWithCommit<TValue>({
  value,
  resolveOnSelect,
  isActive: isActiveProp,
  shell,
  ...props
}: PickerPresetProps<TValue> & {
  readonly shell: PickerShellChromeContextValue<TValue> | null
}) {
  const commit = useSelectionCommitContext<TValue>()
  const activeSurface = shell?.state.surface ?? commit.meta.activeSurface
  const isValueEqual = shell?.meta.isValueEqual ?? areValuesEqual
  const isActive =
    isActiveProp !== undefined
      ? isActiveProp
      : resolveOnSelect === undefined && value !== undefined
        ? isValueEqual(value, commit.state.value)
        : false

  return (
    <PickerPresetButton<TValue>
      value={value}
      resolveOnSelect={resolveOnSelect}
      isActive={isActive}
      activeSurface={activeSurface}
      closeOnSelect={shell?.meta.closeOnSelect ?? true}
      hasRegisteredPendingInputs={shell?.actions.hasRegisteredPendingInputs}
      selectValue={commit.actions.select}
      {...props}
    />
  )
}

export function PickerPreset<TValue>({
  value,
  resolveOnSelect,
  isActive: isActiveProp,
  ...props
}: PickerPresetProps<TValue>) {
  const shell = useOptionalPickerShellChrome<TValue>()
  const needsCommitValue =
    isActiveProp === undefined &&
    resolveOnSelect === undefined &&
    value !== undefined

  if (shell !== null && !needsCommitValue) {
    return (
      <PickerPresetButton<TValue>
        value={value}
        resolveOnSelect={resolveOnSelect}
        isActive={isActiveProp ?? false}
        activeSurface={shell.state.surface}
        closeOnSelect={shell.meta.closeOnSelect}
        hasRegisteredPendingInputs={shell.actions.hasRegisteredPendingInputs}
        selectValue={shell.actions.select}
        {...props}
      />
    )
  }

  return (
    <PickerPresetWithCommit<TValue>
      value={value}
      resolveOnSelect={resolveOnSelect}
      isActive={isActiveProp}
      shell={shell}
      {...props}
    />
  )
}

export type PickerFooterProps = SelectionCommitFooterProps

export type PickerActionProps = SelectionCommitActionButtonProps

export function PickerApply(props: PickerActionProps) {
  return <SelectionCommitApply {...props} />
}

export function PickerClear(props: PickerActionProps) {
  return <SelectionCommitClear {...props} />
}

export function PickerReset(props: PickerActionProps) {
  return <SelectionCommitReset {...props} />
}

export function PickerCancel(props: PickerActionProps) {
  return <SelectionCommitCancel {...props} />
}

const DEFAULT_PICKER_FOOTER_ACTIONS = (
  <>
    <PickerClear className="me-auto" />
    <PickerApply />
  </>
)

export function PickerFooter({
  className,
  children,
  ...props
}: PickerFooterProps) {
  return (
    <SelectionCommitFooter
      className={cn("order-3 col-span-full", className)}
      {...props}
    >
      {children ?? DEFAULT_PICKER_FOOTER_ACTIONS}
    </SelectionCommitFooter>
  )
}

export {
  PickerFormField,
  attachPickerFormResetListener,
  canDelegatePartialValidity,
  resolvePickerFormTarget,
  usePickerFormField,
  type PickerFormFieldController,
  type PickerFormFieldProps,
  type PickerFormResetContext,
  type ResolvePickerFormTargetOptions,
  type UsePickerFormFieldOptions,
} from "@/components/ui/picker-form-field"
