"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type AriaAttributes,
  type ReactNode,
  type RefObject,
} from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import { Popover } from "@/components/ui/popover"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  SelectionCommitProvider,
  areValuesEqual,
  useSelectionCommit,
  useSelectionCommitOpenChangeBridge,
  type PendingInputController,
  type SelectionCommitInput,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitSelectOptions,
  type SelectionCommitSurfaceKind,
  type StagedDismissPolicy,
  type UseSelectionCommitResult,
} from "@/components/ui/selection-commit"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import {
  NOOP,
  normalizeSurfaceKind,
  subscribeNoop,
  warnDevOnce,
  type EdgeDirection,
} from "@/lib/runtime-primitives"

const RETURN_TRUE = () => true
const RETURN_FALSE = () => false

export function isAriaInvalidActive(
  value: AriaAttributes["aria-invalid"],
): boolean {
  return (
    value === true ||
    value === "true" ||
    value === "grammar" ||
    value === "spelling"
  )
}

export function makeSyntheticOpenDetails<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
>(dismissKey?: KeyboardEvent): TDetails {
  let canceled = false
  let propagationAllowed = false
  const event =
    typeof Event === "function"
      ? new Event("none")
      : ({ type: "none" } as Event)

  return {
    reason: "none",
    event: dismissKey ?? event,
    trigger: undefined,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose: NOOP,
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  } as unknown as TDetails
}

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
  const notifyIfChanged = (prev: boolean) => {
    if (getSnapshot() !== prev) listeners.forEach((fn) => fn())
  }
  return {
    countRef,
    subscribe: (listener) => {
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
      notifyIfChanged(prev)
      let active = true
      return () => {
        if (!active) return
        active = false
        const before = getSnapshot()
        countRef.current = Math.max(0, countRef.current - 1)
        notifyIfChanged(before)
      }
    },
    markMounted() {
      const prev = getSnapshot()
      initialized = true
      notifyIfChanged(prev)
    },
  }
}

interface RootIdStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getOwner: () => symbol | null
  readonly claimOptimistic: (token: symbol, role: PickerRootIdRole) => void
  readonly register: (token: symbol, role: PickerRootIdRole) => () => void
}

function createRootIdStore(): RootIdStore {
  let claimants: PickerRootIdClaimant[] = []
  let seq = 0
  let owner: symbol | null = null
  let optimistic: {
    readonly token: symbol
    readonly role: PickerRootIdRole
  } | null = null
  const listeners = new Set<() => void>()
  const getEffectiveOwner = () => owner ?? optimistic?.token ?? null
  const syncOwner = () => {
    const prevEffective = getEffectiveOwner()
    owner = resolvePickerRootIdOwner(claimants)
    if (claimants.length > 0) {
      optimistic = null
    }
    const nextEffective = getEffectiveOwner()
    if (nextEffective === prevEffective) return
    listeners.forEach((fn) => fn())
  }
  return {
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getOwner: getEffectiveOwner,
    claimOptimistic(token, role) {
      if (owner !== null) return
      if (
        optimistic === null ||
        ROOT_ID_ROLE_PRIORITY[role] < ROOT_ID_ROLE_PRIORITY[optimistic.role]
      ) {
        optimistic = { token, role }
      }
    },
    register(token, role) {
      claimants.push({ token, role, order: ++seq })
      syncOwner()
      let active = true
      return () => {
        if (!active) return
        active = false
        claimants = claimants.filter((entry) => entry.token !== token)
        if (optimistic?.token === token) {
          optimistic = null
        }
        syncOwner()
      }
    },
  }
}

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

export interface PickerAnnouncementState {
  readonly text: string
  readonly seq: number
}

const INITIAL_ANNOUNCEMENT: PickerAnnouncementState = Object.freeze({
  text: "",
  seq: 0,
})

export type PickerShellActionsHandle = PopoverPrimitive.Root.Actions

export type PickerShellTriggerProps = PopoverPrimitive.Trigger.Props

export type PickerShellFinalFocus = PopoverPrimitive.Popup.Props["finalFocus"]

export interface PickerShellOverlayRenderProps<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> {
  readonly open: boolean
  readonly onOpenChange: (open: boolean, details: TDetails) => void
  readonly onOpenChangeComplete: ((open: boolean) => void) | undefined
  readonly actionsRef: RefObject<PickerShellActionsHandle | null>
  readonly triggerRef: RefObject<HTMLElement | null> | undefined
  readonly finalFocus: PickerShellFinalFocus | undefined
  readonly modal: PopoverPrimitive.Root.Props["modal"]
  readonly edge: EdgeDirection | undefined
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
  readonly requestClose: (dismissKey?: KeyboardEvent) => void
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
  readonly finalFocus: PickerShellFinalFocus | undefined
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

export type PickerShellPartKind =
  "trigger" | "content" | "header" | "title" | "description" | "close"

export interface PickerShellActionLabels {
  readonly apply?: string | undefined
  readonly clear?: string | undefined
  readonly reset?: string | undefined
  readonly cancel?: string | undefined
  readonly now?: string | undefined
}

export interface PickerShellFamilyConfig {
  readonly slotPrefix: string
  readonly partAttrName?: string | undefined
  readonly partAttrPrefix?: string | undefined
  readonly disabled?: boolean | undefined
  readonly readOnly?: boolean | undefined
  readonly ariaInvalid?: AriaAttributes["aria-invalid"]
  readonly labels?: PickerShellActionLabels | undefined
  readonly presetsAriaLabel?: string | undefined
  readonly nowDisabled?: boolean | undefined
  readonly onApply?: (() => void) | undefined
  readonly onClear?: (() => void) | undefined
  readonly onReset?: (() => void) | undefined
  readonly onCancel?: (() => void) | undefined
  readonly onNow?: (() => void) | undefined
  readonly registerApplyButton?: (() => () => void) | undefined
  readonly registerFocusTarget?:
    | ((role: "trigger" | "panel", element: HTMLElement | null) => () => void)
    | undefined
}

export function getPickerShellPartProps(
  family: PickerShellFamilyConfig | undefined,
  part: PickerShellPartKind,
): Readonly<Record<string, string>> | undefined {
  if (family?.partAttrName !== undefined) {
    return { [family.partAttrName]: part }
  }
  if (family?.partAttrPrefix !== undefined && part !== "header") {
    return { [`${family.partAttrPrefix}-${part}`]: "" }
  }
  return undefined
}

export type PickerShellStaticState = Omit<PickerShellState, "open">

export interface PickerShellChromeContextValue<TValue = unknown> {
  readonly state: PickerShellStaticState
  readonly actions: PickerShellActions<TValue>
  readonly meta: PickerShellMeta<TValue>
  readonly family?: PickerShellFamilyConfig | undefined
}
const PickerShellContext = createContext<PickerShellContextValue | null>(null)
const PickerShellChromeContext =
  createContext<PickerShellChromeContextValue | null>(null)
const PickerShellOpenContext = createContext<boolean | null>(null)

export const useOptionalPickerShellChrome = <TValue = unknown,>() =>
  use(PickerShellChromeContext) as PickerShellChromeContextValue<TValue> | null

export const useOptionalPickerShellOpen = (): boolean | null =>
  use(PickerShellOpenContext)

export function usePickerShellOpen(): boolean {
  const open = use(PickerShellOpenContext)
  if (open === null) {
    throw new Error("PickerShell parts must be used within a PickerShell root.")
  }
  return open
}

export function PickerShellFamilyProvider({
  family,
  children,
}: {
  readonly family: PickerShellFamilyConfig
  readonly children: ReactNode
}) {
  const parent = usePickerShellChrome()
  const value = useMemo<PickerShellChromeContextValue>(
    () => ({ ...parent, family }),
    [family, parent],
  )
  return (
    <PickerShellChromeContext value={value}>
      {children}
    </PickerShellChromeContext>
  )
}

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

export interface UsePickerContainerActivationOptions {
  readonly getElement?: (() => HTMLElement | null) | undefined
  readonly onResize?:
    | ((element: HTMLElement, contentHeight: number) => void | (() => void))
    | undefined
  readonly contentKey?: number | string | undefined
}

/**
 * Fires `onActivate` on mount inside inline `Panel`, on `false -> true` overlay
 * transitions, and (when `elementRef` or `options.getElement` is provided)
 * whenever a `keepMounted` `[role="tabpanel"]` ancestor or `0px` box becomes
 * visible. Unifies resize overflow tracking onto a single `ResizeObserver` per
 * container reading `entry.contentRect.height` with zero `getBoundingClientRect`
 * calls, and cancels pending activation/resize cleanups on close or unmount.
 */
export function usePickerContainerActivation(
  onActivate: () => void | (() => void),
  elementRef?: RefObject<HTMLElement | null> | undefined,
  options?: UsePickerContainerActivationOptions | undefined,
): void {
  const { isContainerVisible } = usePickerContainerScope()
  const wasVisibleRef = useRef(false)
  const onActivateRef = useRef(onActivate)
  const onResizeRef = useRef(options?.onResize)
  const getElementOption = options?.getElement
  const contentKey = options?.contentKey
  const activationCleanupRef = useRef<(() => void) | null>(null)
  const resizeCleanupRef = useRef<(() => void) | null>(null)

  useIsomorphicLayoutEffect(() => {
    onActivateRef.current = onActivate
    onResizeRef.current = options?.onResize
  }, [onActivate, options?.onResize])

  const getObservedElement = useCallback(
    () => getElementOption?.() ?? elementRef?.current ?? null,
    [elementRef, getElementOption],
  )

  const cancelPending = useCallback(() => {
    activationCleanupRef.current?.()
    activationCleanupRef.current = null
    resizeCleanupRef.current?.()
    resizeCleanupRef.current = null
  }, [])

  const runActivate = useCallback(() => {
    activationCleanupRef.current?.()
    activationCleanupRef.current = null
    const cleanup = onActivateRef.current()
    if (typeof cleanup === "function") {
      activationCleanupRef.current = cleanup
    }
  }, [])

  const runResize = useCallback((el: HTMLElement, contentHeight: number) => {
    resizeCleanupRef.current?.()
    resizeCleanupRef.current = null
    const cleanup = onResizeRef.current?.(el, contentHeight)
    if (typeof cleanup === "function") {
      resizeCleanupRef.current = cleanup
    }
  }, [])

  useIsomorphicLayoutEffect(() => {
    if (isContainerVisible && !wasVisibleRef.current) {
      wasVisibleRef.current = true
      if (!isInsideHiddenTabPanel(getObservedElement())) {
        runActivate()
      }
    } else if (!isContainerVisible) {
      wasVisibleRef.current = false
      cancelPending()
    }
  }, [cancelPending, getObservedElement, isContainerVisible, runActivate])

  useEffect(() => cancelPending, [cancelPending])

  const prevContentKeyRef = useRef(contentKey)
  useEffect(() => {
    if (prevContentKeyRef.current === contentKey) return
    prevContentKeyRef.current = contentKey
    if (!isContainerVisible) return
    const el = getObservedElement()
    if (el !== null && !isInsideHiddenTabPanel(el)) {
      runResize(el, el.clientHeight)
    }
  }, [contentKey, getObservedElement, isContainerVisible, runResize])

  useEffect(() => {
    const el = isContainerVisible ? getObservedElement() : null
    if (el === null) return
    const tabPanel = el.closest<HTMLElement>('[role="tabpanel"]')
    let wasTabHidden = isInsideHiddenTabPanel(el)
    let prevHeight: number | null = wasTabHidden ? 0 : null

    const handleTabMutation = () => {
      if (isInsideHiddenTabPanel(el)) {
        wasTabHidden = true
        prevHeight = 0
        cancelPending()
        return
      }
      const revealed = wasTabHidden
      wasTabHidden = false
      if (revealed) {
        runActivate()
      }
    }

    const handleResize = (entries: ResizeObserverEntry[]) => {
      const entry = entries[entries.length - 1]
      const nextHeight = entry?.contentRect.height ?? 0
      if (isInsideHiddenTabPanel(el)) {
        wasTabHidden = true
        prevHeight = 0
        cancelPending()
        return
      }
      const revealed =
        wasTabHidden ||
        (prevHeight !== null && prevHeight === 0 && nextHeight > 0)
      wasTabHidden = false
      prevHeight = nextHeight
      if (revealed) {
        runActivate()
      } else if (nextHeight > 0) {
        runResize(el, nextHeight)
      }
    }

    const mo =
      tabPanel !== null && typeof MutationObserver !== "undefined"
        ? new MutationObserver(handleTabMutation)
        : null
    mo?.observe(tabPanel!, {
      attributes: true,
      attributeFilter: ["hidden", "data-hidden", "inert"],
    })
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(handleResize)
        : null
    ro?.observe(el)
    return () => {
      mo?.disconnect()
      ro?.disconnect()
      cancelPending()
    }
  }, [
    cancelPending,
    getObservedElement,
    isContainerVisible,
    runActivate,
    runResize,
  ])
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

  if (typeof document !== "undefined" && shouldClaim) {
    rootIdStore.claimOptimistic(token, role)
  }

  useIsomorphicLayoutEffect(() => {
    if (!shouldClaim) {
      return
    }
    return rootIdStore.register(token, role)
  }, [role, rootIdStore, shouldClaim, token])

  const isOwner = useSyncExternalStore(
    rootIdStore !== undefined ? rootIdStore.subscribe : subscribeNoop,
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
function usePickerHasOverlayContent(): boolean {
  const shell = useOptionalPickerShellChrome()
  const store = shell?.meta.overlayContentStore

  return useSyncExternalStore(
    store !== undefined ? store.subscribe : subscribeNoop,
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
      `[systheme] ${componentName} rendered an external Input with a trigger but no mounted Content overlay. The trigger button has been hidden automatically.`,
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
  readonly triggerRef?: RefObject<HTMLElement | null> | undefined
  readonly finalFocus?: PickerShellFinalFocus | undefined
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

function PickerShellOverlayHost<
  TDetails extends SelectionCommitOpenChangeDetails,
>({
  renderOverlay,
  ...overlayProps
}: PickerShellOverlayRenderProps<TDetails> & {
  readonly renderOverlay: (
    props: PickerShellOverlayRenderProps<TDetails>,
  ) => ReactNode
}) {
  return renderOverlay(overlayProps)
}

export function PickerShell<
  TValue,
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
>({
  id,
  surface = "popover",
  edge,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  onOpenChangeComplete,
  preventOpen = false,
  onAfterOpenChange,
  actionsRef,
  triggerRef,
  finalFocus,
  modal,
  triggerId,
  defaultTriggerId,
  closeOnSelect = true,
  getSelectionAnnouncement,
  enableLiveRegion = false,
  liveRegionDataSlot = "picker-live-region",
  renderOverlay,
  children,
  defaultCommitMode = IMMEDIATE_COMMIT_DEFAULTS,
  dismissPolicy = "discard",
  isEqual = areValuesEqual,
  closeOnCommit = true,
  ...commitProps
}: PickerShellProps<TValue, TDetails>) {
  const { emptyValue } = commitProps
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
  // Without Content, an external Surface owns the Panel. Its trigger alone
  // can open the session, and its host handles outside presses and Escape.
  const getHasOverlay =
    renderOverlay === undefined ? overlayContentStore.getSnapshot : RETURN_TRUE
  const hasOverlay = useSyncExternalStore(
    overlayContentStore.subscribe,
    getHasOverlay,
    overlayContentStore.getServerSnapshot,
  )
  const [rootIdStore] = useState(createRootIdStore)
  const getSelectionAnnouncementRef = useRef(getSelectionAnnouncement)

  useIsomorphicLayoutEffect(() => {
    openRef.current = open
    getSelectionAnnouncementRef.current = getSelectionAnnouncement
  }, [getSelectionAnnouncement, open])
  useIsomorphicLayoutEffect(() => {
    overlayContentStore.markMounted()
  }, [overlayContentStore])

  const announceText = useCallback((text: string) => {
    setAnnouncement((prev) => ({ text, seq: prev.seq + 1 }))
  }, [])
  const announceValue = useCallback((nextValue: TValue) => {
    const formatter = getSelectionAnnouncementRef.current
    if (formatter === undefined) return
    const text = formatter(nextValue)
    setAnnouncement((prev) => ({ text, seq: prev.seq + 1 }))
  }, [])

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
      preventOpen: preventOpen || !hasOverlay,
      onAfterOpenChange: handleAfterOpenChange,
    })

  // Guard #1: `requestClose` is a strict no-op when already closed (`open === false`),
  // preventing inline Panels from firing spurious overlay close transitions.
  const requestClose = useCallback(
    (dismissKey?: KeyboardEvent) => {
      if (!openRef.current) return
      // Read presence at dismissal so registering Content keeps actions stable.
      if (dismissKey || !getHasOverlay()) {
        // Keep the initiating key available to selection policy and consumers.
        // Primitive close() produces an unrelated imperative-action event.
        onOverlayOpenChange(
          false,
          makeSyntheticOpenDetails<TDetails>(dismissKey),
        )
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
    },
    [effectiveActionsRef, getHasOverlay, isOpenControlled, onOverlayOpenChange],
  )

  const commit = useSelectionCommit<TValue>({
    ...commitProps,
    open,
    isOpenControlled,
    surface,
    edge,
    defaultCommitMode,
    dismissPolicy,
    isEqual,
    closeOnCommit,
    closeOnImmediateSelect: closeOnSelect,
    requestClose,
  })

  useIsomorphicLayoutEffect(() => {
    bindCommitOpenChange(commit.handleOpenChange)
  }, [bindCommitOpenChange, commit.handleOpenChange])

  const shellStaticState = useMemo<PickerShellStaticState>(
    () => ({ surface, normalizedSurface, edge, id }),
    [edge, id, normalizedSurface, surface],
  )
  const shellState = useMemo<PickerShellState>(
    () => ({ ...shellStaticState, open }),
    [open, shellStaticState],
  )
  const registerOverlayContent = overlayContentStore.register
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
      finalFocus,
      overlayContentCountRef: overlayContentStore.countRef,
      overlayContentStore,
      rootIdStore,
    }),
    [
      closeOnSelect,
      emptyValue,
      finalFocus,
      hasLiveRegion,
      isEqual,
      overlayContentStore,
      rootIdStore,
    ],
  )

  const shellChromeValue = useMemo<PickerShellChromeContextValue<TValue>>(
    () => ({
      state: shellStaticState,
      actions: shellActions,
      meta: shellMeta,
    }),
    [shellActions, shellMeta, shellStaticState],
  )
  const shellContextValue = useMemo<PickerShellContextValue<TValue>>(
    () => ({
      state: shellState,
      actions: shellActions,
      meta: shellMeta,
      commit,
    }),
    [commit, shellActions, shellMeta, shellState],
  )

  const handlePopoverOpenChange = useCallback(
    (nextOpen: boolean, details: PopoverPrimitive.Root.ChangeEventDetails) => {
      onOverlayOpenChange(nextOpen, details as unknown as TDetails)
    },
    [onOverlayOpenChange],
  )

  const overlayTree =
    renderOverlay !== undefined ? (
      <PickerShellOverlayHost
        renderOverlay={renderOverlay}
        open={open}
        onOpenChange={onOverlayOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={effectiveActionsRef}
        triggerRef={triggerRef}
        finalFocus={finalFocus}
        modal={modal}
        edge={edge}
      >
        {children}
      </PickerShellOverlayHost>
    ) : (
      <Popover
        open={open && hasOverlay}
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
      <PickerShellOpenContext value={open}>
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
      </PickerShellOpenContext>
    </SelectionCommitProvider>
  )
}
