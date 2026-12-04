"use client"

import {
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type FocusEvent,
  type FormEvent,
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
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import {
  normalizeSurfaceKind,
  warnDevOnce,
  type EdgeDirection,
} from "@/lib/responsive-engine"

const NOOP = () => {}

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
  for (const claimant of claimants) {
    if (winner === null) {
      winner = claimant
      continue
    }
    const candidatePriority = ROOT_ID_ROLE_PRIORITY[claimant.role]
    const winnerPriority = ROOT_ID_ROLE_PRIORITY[winner.role]
    if (
      candidatePriority < winnerPriority ||
      (candidatePriority === winnerPriority && claimant.order < winner.order)
    ) {
      winner = claimant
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
): PickerResolvedPresetsLayout {
  if (layout !== "auto") {
    return layout
  }
  const normalizedSurface = normalizeSurfaceKind(surface)
  if (normalizedSurface === "native") {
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
  readonly hasOverlayContent: boolean
  readonly hasPendingInputRegistrations: boolean
}

export interface PickerShellActions<TValue = unknown> {
  readonly requestClose: () => void
  readonly announceValue: (value: TValue) => void
  readonly announceText: (text: string) => void
  readonly registerPendingInput: (
    controller: PendingInputController,
  ) => () => void
  readonly flushPendingInputs: () => boolean
  readonly discardPendingInputs: () => void
  readonly hasDirtyPendingInputs: () => boolean
  readonly hasRegisteredPendingInputs: () => boolean
  readonly registerOverlayContent: () => () => void
  readonly registerRootIdClaimant: (role: PickerRootIdRole) => {
    readonly token: symbol
    readonly unregister: () => void
  }
  readonly setCommittedValue: (
    next: TValue | ((prev: TValue) => TValue),
  ) => void
}

export interface PickerShellMeta<TValue = unknown> {
  readonly emptyValue: TValue
  readonly isValueEqual: (a: TValue, b: TValue) => boolean
  readonly rootIdOwner: symbol | null
  readonly closeOnSelect: boolean
  readonly hasLiveRegion: boolean
  readonly overlayContentCountRef: RefObject<number>
}

export interface PickerShellContextValue<TValue = unknown> {
  readonly state: PickerShellState
  readonly actions: PickerShellActions<TValue>
  readonly meta: PickerShellMeta<TValue>
  readonly commit: UseSelectionCommitResult<TValue>
}

const PickerShellContext = createContext<PickerShellContextValue | null>(null)

export function usePickerShell<
  TValue = unknown,
>(): PickerShellContextValue<TValue> {
  const context = use(PickerShellContext)
  if (context === null) {
    throw new Error("PickerShell parts must be used within a PickerShell root.")
  }
  return context as PickerShellContextValue<TValue>
}

export function useOptionalPickerShell<
  TValue = unknown,
>(): PickerShellContextValue<TValue> | null {
  return use(PickerShellContext) as PickerShellContextValue<TValue> | null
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
  const titleIdsRef = useRef<string[]>([])
  const descriptionIdsRef = useRef<string[]>([])
  const onTitleIdChangeRef = useRef(onTitleIdChange)
  const onDescriptionIdChangeRef = useRef(onDescriptionIdChange)

  useIsomorphicLayoutEffect(() => {
    onTitleIdChangeRef.current = onTitleIdChange
    onDescriptionIdChangeRef.current = onDescriptionIdChange
  }, [onDescriptionIdChange, onTitleIdChange])

  const registerTitle = useCallback((id: string) => {
    titleIdsRef.current.push(id)
    onTitleIdChangeRef.current?.(
      titleIdsRef.current[titleIdsRef.current.length - 1],
    )
    return () => {
      const idx = titleIdsRef.current.lastIndexOf(id)
      if (idx !== -1) {
        titleIdsRef.current.splice(idx, 1)
      }
      onTitleIdChangeRef.current?.(
        titleIdsRef.current[titleIdsRef.current.length - 1],
      )
    }
  }, [])

  const registerDescription = useCallback((id: string) => {
    descriptionIdsRef.current.push(id)
    onDescriptionIdChangeRef.current?.(
      descriptionIdsRef.current[descriptionIdsRef.current.length - 1],
    )
    return () => {
      const idx = descriptionIdsRef.current.lastIndexOf(id)
      if (idx !== -1) {
        descriptionIdsRef.current.splice(idx, 1)
      }
      onDescriptionIdChangeRef.current?.(
        descriptionIdsRef.current[descriptionIdsRef.current.length - 1],
      )
    }
  }, [])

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

/**
 * Fires `onActivate` on mount inside inline `Panel` (even when `open === false`)
 * and on `false -> true` transitions inside overlay `Content`. Uses
 * `useEffectEvent` so fresh inline callback identities never re-fire the effect.
 */
export function usePickerContainerActivation(onActivate: () => void): void {
  const { isContainerVisible } = usePickerContainerScope()
  const wasVisibleRef = useRef(false)
  const onActivateRef = useRef(onActivate)

  useIsomorphicLayoutEffect(() => {
    onActivateRef.current = onActivate
  }, [onActivate])

  useIsomorphicLayoutEffect(() => {
    if (isContainerVisible && !wasVisibleRef.current) {
      wasVisibleRef.current = true
      onActivateRef.current()
    } else if (!isContainerVisible) {
      wasVisibleRef.current = false
    }
  }, [isContainerVisible])
}

/**
 * Coordinates root `id` ownership across `external-input -> trigger -> first
 * panel-option` without duplicating DOM IDs.
 */
export function usePickerRootIdOwner(
  role: PickerRootIdRole,
  explicitId?: string | undefined,
): string | undefined {
  const shell = useOptionalPickerShell()
  const rootId = shell?.state.id
  const registerRootIdClaimant = shell?.actions.registerRootIdClaimant
  const rootIdOwner = shell?.meta.rootIdOwner ?? null
  const [claimToken, setClaimToken] = useState<symbol | null>(null)

  useIsomorphicLayoutEffect(() => {
    if (
      explicitId !== undefined ||
      rootId === undefined ||
      registerRootIdClaimant === undefined
    ) {
      setClaimToken(null)
      return
    }
    const { token, unregister } = registerRootIdClaimant(role)
    setClaimToken(token)
    return () => {
      unregister()
      setClaimToken(null)
    }
  }, [explicitId, registerRootIdClaimant, role, rootId])

  if (explicitId !== undefined) {
    return explicitId
  }
  if (
    rootId !== undefined &&
    claimToken !== null &&
    rootIdOwner === claimToken
  ) {
    return rootId
  }
  return undefined
}

/**
 * Registers a mounted overlay `*Content` with `PickerShell` so external
 * `*Input` triggers know whether an overlay surface exists.
 */
export function useRegisterPickerOverlayContent(): void {
  const shell = useOptionalPickerShell()
  const registerOverlayContent = shell?.actions.registerOverlayContent

  useIsomorphicLayoutEffect(() => {
    if (registerOverlayContent === undefined) {
      return
    }
    return registerOverlayContent()
  }, [registerOverlayContent])
}

/**
 * Guard #2 for inline `Panel` setups: auto-hides an external `*Input` clock
 * trigger and emits a single `warnDevOnce` warning when no `*Content` overlay
 * is mounted under the enclosing `PickerShell`.
 */
export function usePickerExternalInputTriggerGuard({
  componentName,
  enabled = true,
}: {
  readonly componentName: string
  readonly enabled?: boolean | undefined
}): boolean {
  const shell = useOptionalPickerShell()
  const hasOverlayContent = shell?.state.hasOverlayContent ?? true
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
  readonly onValueChange?: ((value: TValue) => void) | undefined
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

  const overlayContentCountRef = useRef(0)
  const [hasOverlayContent, setHasOverlayContent] = useState(true)

  const claimantsRef = useRef<PickerRootIdClaimant[]>([])
  const claimantSeqRef = useRef(0)
  const [rootIdOwner, setRootIdOwner] = useState<symbol | null>(null)

  useIsomorphicLayoutEffect(() => {
    openRef.current = open
  }, [open])

  useEffect(() => {
    if (overlayContentCountRef.current === 0) {
      setHasOverlayContent(false)
    }
  }, [])

  const registerOverlayContent = useCallback(() => {
    overlayContentCountRef.current += 1
    setHasOverlayContent(true)
    return () => {
      overlayContentCountRef.current = Math.max(
        0,
        overlayContentCountRef.current - 1,
      )
      if (overlayContentCountRef.current === 0) {
        setHasOverlayContent(false)
      }
    }
  }, [])

  const registerRootIdClaimant = useCallback((role: PickerRootIdRole) => {
    const token = Symbol(role)
    claimantSeqRef.current += 1
    claimantsRef.current.push({ token, role, order: claimantSeqRef.current })
    setRootIdOwner(resolvePickerRootIdOwner(claimantsRef.current))
    return {
      token,
      unregister: () => {
        claimantsRef.current = claimantsRef.current.filter(
          (entry) => entry.token !== token,
        )
        setRootIdOwner(resolvePickerRootIdOwner(claimantsRef.current))
      },
    }
  }, [])

  const announceText = useCallback((nextText: string) => {
    setAnnouncement((prev) => ({
      text: nextText,
      seq: prev.seq + 1,
    }))
  }, [])

  const announceValue = useCallback(
    (nextValue: TValue) => {
      if (getSelectionAnnouncement === undefined) {
        return
      }
      const nextText = getSelectionAnnouncement(nextValue)
      setAnnouncement((prev) => ({
        text: nextText,
        seq: prev.seq + 1,
      }))
    },
    [getSelectionAnnouncement],
  )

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
      openRef.current = nextOpen
      if (!isOpenControlled) {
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
      hasOverlayContent,
      hasPendingInputRegistrations: commit.hasPendingInputRegistrations,
    }),
    [
      commit.hasPendingInputRegistrations,
      edge,
      hasOverlayContent,
      id,
      normalizedSurface,
      open,
      surface,
    ],
  )

  const shellActions = useMemo<PickerShellActions<TValue>>(
    () => ({
      requestClose,
      announceValue,
      announceText,
      registerPendingInput: commit.registerPendingInput,
      flushPendingInputs: commit.flushPendingInputs,
      discardPendingInputs: commit.discardPendingInputs,
      hasDirtyPendingInputs: commit.hasDirtyPendingInputs,
      hasRegisteredPendingInputs: commit.hasRegisteredPendingInputs,
      registerOverlayContent,
      registerRootIdClaimant,
      setCommittedValue: commit.setCommittedValue,
    }),
    [
      announceText,
      announceValue,
      commit.discardPendingInputs,
      commit.flushPendingInputs,
      commit.hasDirtyPendingInputs,
      commit.hasRegisteredPendingInputs,
      commit.registerPendingInput,
      commit.setCommittedValue,
      registerOverlayContent,
      registerRootIdClaimant,
      requestClose,
    ],
  )

  const shellMeta = useMemo<PickerShellMeta<TValue>>(
    () => ({
      emptyValue,
      isValueEqual: isEqual,
      rootIdOwner,
      closeOnSelect,
      hasLiveRegion,
      overlayContentCountRef,
    }),
    [closeOnSelect, emptyValue, hasLiveRegion, isEqual, rootIdOwner],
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
        onOpenChange={(nextOpen, details) => {
          onOverlayOpenChange(nextOpen, details as unknown as TDetails)
        }}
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
      <PickerShellContext value={shellContextValue as PickerShellContextValue}>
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
  const { state } = usePickerShell()
  useRegisterPickerOverlayContent()

  return (
    <PopoverContent
      align={align}
      sideOffset={sideOffset}
      className={cn("w-auto p-0", className)}
      {...props}
    >
      <PickerContainerScopeProvider container="overlay" isVisible={state.open}>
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
  const shell = useOptionalPickerShell()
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

function getRenderElementId(
  render: PopoverPrimitive.Title.Props["render"],
): string | undefined {
  if (
    isValidElement<{ readonly id?: unknown }>(render) &&
    typeof render.props.id === "string" &&
    render.props.id.length > 0
  ) {
    return render.props.id
  }
  return undefined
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
  const generatedId = useId()
  const fallbackId = getRenderElementId(render) ?? idProp ?? generatedId
  const titleNodeRef = useRef<HTMLHeadingElement | null>(null)
  const [mountedIdState, setMountedIdState] = useState<{
    readonly render: PickerShellTitleProps["render"]
    readonly fallbackId: string
    readonly id: string
  } | null>(null)

  const activeMountedId =
    typeof render === "function" &&
    mountedIdState !== null &&
    mountedIdState.render === render &&
    mountedIdState.fallbackId === fallbackId
      ? mountedIdState.id
      : null

  const mergedRef = useMergedRefs(titleNodeRef, ref)

  useIsomorphicLayoutEffect(() => {
    const domId = titleNodeRef.current?.id
    const nextMountedId =
      typeof render === "function" &&
      domId !== undefined &&
      domId.length > 0 &&
      domId !== fallbackId
        ? domId
        : null
    setMountedIdState((prev) => {
      if (nextMountedId === null) {
        return prev === null ? prev : null
      }
      if (
        prev !== null &&
        prev.render === render &&
        prev.fallbackId === fallbackId &&
        prev.id === nextMountedId
      ) {
        return prev
      }
      return { render, fallbackId, id: nextMountedId }
    })
    return registerTitle(nextMountedId ?? fallbackId)
  }, [fallbackId, registerTitle, render])

  if (container === "inline") {
    // Pass `fallbackId` (never `activeMountedId`) to prevent sticky feedback loops
    // when a function-form `render` changes or is removed.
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
      id={activeMountedId ?? fallbackId}
      className={className}
      render={render}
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
  ...props
}: PickerShellDescriptionProps) {
  const { container, registerDescription } = usePickerContainerScope()
  const generatedId = useId()
  const effectiveId = idProp ?? generatedId

  useIsomorphicLayoutEffect(() => {
    if (container !== "inline") {
      return
    }
    return registerDescription(effectiveId)
  }, [container, effectiveId, registerDescription])

  if (container === "inline") {
    return (
      <PickerShellInlineDescription
        id={effectiveId}
        dataSlot={dataSlot}
        className={className}
        render={render}
        {...props}
      />
    )
  }

  return (
    <PopoverDescription
      id={idProp}
      className={className}
      render={render}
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

export function PickerValue<TValue, TFormatted = NonNullable<TValue>>({
  dataSlot = "picker-value",
  value: valueProp,
  open: openProp,
  placeholder,
  hasValue,
  format,
  defaultFormat,
  className,
  children,
  ...props
}: PickerValueProps<TValue, TFormatted>) {
  const shell = useOptionalPickerShell<TValue>()
  const commit = useSelectionCommitContext<TValue>()
  const committed =
    valueProp !== undefined ? valueProp : commit.state.committedValue
  const isOpen = openProp ?? shell?.state.open ?? false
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
  const shell = useOptionalPickerShell()
  const activeSurface = surfaceProp ?? shell?.state.surface ?? "popover"
  const activeEdge = edgeProp ?? shell?.state.edge
  const resolvedLayout = resolvePickerPresetsLayout(
    layout,
    popoverPlacement,
    activeSurface,
    activeEdge,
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
            "flex min-w-36 flex-col gap-1 border-r border-border p-2",
          resolvedLayout === "bottom" &&
            "order-2 flex flex-wrap items-center gap-1.5 border-t border-border p-2",
          resolvedLayout === "rail" &&
            "flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-border px-3 py-2",
          resolvedLayout === "wrap" &&
            "flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2",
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

export function PickerPreset<TValue>({
  dataSlot = "picker-preset",
  value,
  resolveOnSelect,
  isActive: isActiveProp,
  selectOptions,
  onSelectPreset,
  variant,
  size,
  type = "button",
  onClick,
  className,
  ...props
}: PickerPresetProps<TValue>) {
  const shell = useOptionalPickerShell<TValue>()
  const commit = useSelectionCommitContext<TValue>()
  const resolvedLayout = use(PickerPresetsLayoutContext)

  const activeSurface = shell?.state.surface ?? commit.meta.activeSurface
  const isAdapted = normalizeSurfaceKind(activeSurface) !== "native"
  const isValueEqual = shell?.meta.isValueEqual ?? areValuesEqual

  const isActive =
    isActiveProp !== undefined
      ? isActiveProp
      : resolveOnSelect === undefined && value !== undefined
        ? isValueEqual(value, commit.state.value)
        : false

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
    commit.actions.select(
      nextValue,
      selectOptions ?? { close: shell?.meta.closeOnSelect ?? true },
    )
  }

  return (
    <Button
      data-slot={dataSlot}
      data-surface={activeSurface}
      data-active={isActive ? "true" : undefined}
      type={type}
      variant={resolvedVariant}
      size={resolvedSize}
      aria-current={isActive ? "true" : undefined}
      onClick={handleClick}
      className={cn(
        resolvedLayout === "side" && "w-full justify-start",
        resolvedLayout === "rail" && "shrink-0",
        "any-pointer-coarse:min-h-11",
        isAdapted && "min-h-11 px-3",
        className,
      )}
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
    <PickerClear className="mr-auto" />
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

// ---------------------------------------------------------------------------
// Opt-in PickerFormField & usePickerFormField (never auto-mounted on date pickers)
// ---------------------------------------------------------------------------

export interface ResolvePickerFormTargetOptions {
  readonly formAttr?: string | undefined
  readonly proxies: Iterable<HTMLInputElement>
  readonly fallbackElement?: HTMLElement | null | undefined
  readonly getElementById?: ((id: string) => Element | null) | undefined
}

function isFormElementLike(node: unknown): node is HTMLFormElement {
  if (node === null || typeof node !== "object") {
    return false
  }
  if (
    typeof HTMLFormElement !== "undefined" &&
    node instanceof HTMLFormElement
  ) {
    return true
  }
  return (node as { readonly tagName?: unknown }).tagName === "FORM"
}

/**
 * Resolves the owning `<form>` honoring HTML `form` attribute precedence over
 * ancestor `<form>`, active even when no `name` prop is supplied.
 */
export function resolvePickerFormTarget({
  formAttr,
  proxies,
  fallbackElement,
  getElementById,
}: ResolvePickerFormTargetOptions): HTMLFormElement | null {
  if (formAttr !== undefined && formAttr.length > 0) {
    const lookup =
      getElementById ??
      (typeof document !== "undefined"
        ? (id: string) => document.getElementById(id)
        : undefined)
    const byId = lookup?.(formAttr) ?? null
    if (isFormElementLike(byId)) {
      return byId
    }
  }

  for (const proxy of proxies) {
    if (proxy.form !== null && proxy.form !== undefined) {
      return proxy.form
    }
  }

  if (fallbackElement !== null && fallbackElement !== undefined) {
    const closestForm = fallbackElement.closest("form")
    if (isFormElementLike(closestForm)) {
      return closestForm
    }
  }

  return null
}

/**
 * Attaches a single passive native `<form>` `reset` listener using
 * `setTimeout(0)` with full cleanup and `!event.defaultPrevented` gating.
 */
export function attachPickerFormResetListener(
  targetForm: HTMLFormElement,
  onReset: () => void,
): () => void {
  let active = true
  const pendingTimers = new Set<ReturnType<typeof setTimeout>>()

  const handleReset = (event: Event) => {
    const timerId = setTimeout(() => {
      pendingTimers.delete(timerId)
      if (!active || event.defaultPrevented) {
        return
      }
      onReset()
    }, 0)
    pendingTimers.add(timerId)
  }

  targetForm.addEventListener("reset", handleReset, { passive: true })

  return () => {
    active = false
    for (const timerId of pendingTimers) {
      clearTimeout(timerId)
    }
    pendingTimers.clear()
    targetForm.removeEventListener("reset", handleReset)
  }
}

export interface PickerFormResetContext<TValue> {
  readonly isControlled: boolean
  readonly initialDefaultValue: TValue
}

export interface UsePickerFormFieldOptions<TValue> {
  readonly form?: string | undefined
  readonly isControlled: boolean
  readonly defaultValue: TValue
  readonly emptyValue: TValue
  readonly fallbackElementRef?: RefObject<HTMLElement | null> | undefined
  readonly resetCommittedValue?: ((nextValue: TValue) => void) | undefined
  readonly discardPendingInputs?: (() => void) | undefined
  readonly onFormReset?:
    ((context: PickerFormResetContext<TValue>) => void) | undefined
}

export interface PickerFormFieldController<TValue = unknown> {
  readonly form: string | undefined
  readonly initialDefaultValueRef: RefObject<TValue>
  readonly registerProxy: (node: HTMLInputElement | null) => () => void
  readonly getProxyNodes: () => readonly HTMLInputElement[]
}

export function usePickerFormField<TValue>({
  form,
  isControlled,
  defaultValue,
  emptyValue,
  fallbackElementRef,
  resetCommittedValue,
  discardPendingInputs,
  onFormReset,
}: UsePickerFormFieldOptions<TValue>): PickerFormFieldController<TValue> {
  const initialDefaultValueRef = useRef<TValue>(
    defaultValue !== undefined ? defaultValue : emptyValue,
  )
  const proxyNodesRef = useRef<Set<HTMLInputElement>>(new Set())
  const [proxyVersion, setProxyVersion] = useState(0)

  const registerProxy = useCallback((node: HTMLInputElement | null) => {
    if (node === null) {
      return NOOP
    }
    const set = proxyNodesRef.current
    if (!set.has(node)) {
      set.add(node)
      setProxyVersion((prev) => prev + 1)
    }
    return () => {
      if (set.delete(node)) {
        setProxyVersion((prev) => prev + 1)
      }
    }
  }, [])

  const getProxyNodes = useCallback(() => Array.from(proxyNodesRef.current), [])

  const handleNativeFormReset = useEffectEvent(() => {
    discardPendingInputs?.()
    if (isControlled) {
      // Controlled: re-derive display from controlled value without mutating
      // `initialDefaultValueRef`.
      onFormReset?.({
        isControlled: true,
        initialDefaultValue: initialDefaultValueRef.current,
      })
      return
    }
    const baseline = initialDefaultValueRef.current
    resetCommittedValue?.(baseline)
    onFormReset?.({
      isControlled: false,
      initialDefaultValue: baseline,
    })
  })

  useEffect(() => {
    const targetForm = resolvePickerFormTarget({
      formAttr: form,
      proxies: proxyNodesRef.current,
      fallbackElement: fallbackElementRef?.current ?? null,
    })
    if (targetForm === null) {
      return
    }
    return attachPickerFormResetListener(targetForm, handleNativeFormReset)
  }, [fallbackElementRef, form, proxyVersion])

  return useMemo<PickerFormFieldController<TValue>>(
    () => ({
      form,
      initialDefaultValueRef,
      registerProxy,
      getProxyNodes,
    }),
    [form, getProxyNodes, registerProxy],
  )
}

export interface PickerFormFieldProps {
  readonly controller?: PickerFormFieldController | undefined
  readonly name?: string | undefined
  readonly form?: string | undefined
  readonly value: string
  readonly disabled?: boolean | undefined
  readonly readOnly?: boolean | undefined
  readonly required?: boolean | undefined
  readonly inputRef?: Ref<HTMLInputElement> | undefined
  readonly focusTargetRef?: RefObject<HTMLElement | null> | undefined
  readonly dataSlot?: string | undefined
  readonly onInvalid?:
    ((event: FormEvent<HTMLInputElement>) => void) | undefined
  readonly onFocus?: ((event: FocusEvent<HTMLInputElement>) => void) | undefined
}

export function PickerFormField({
  controller,
  name,
  form,
  value,
  disabled,
  readOnly,
  required,
  inputRef,
  focusTargetRef,
  dataSlot = "picker-form-field",
  onInvalid,
  onFocus,
}: PickerFormFieldProps) {
  const registerProxy = controller?.registerProxy
  const proxyCallbackRef = useCallback(
    (node: HTMLInputElement | null) => {
      if (registerProxy === undefined) {
        return
      }
      return registerProxy(node)
    },
    [registerProxy],
  )
  const mergedRef = useMergedRefs(proxyCallbackRef, inputRef)
  const resolvedForm = form ?? controller?.form

  const handleInvalid = (event: FormEvent<HTMLInputElement>) => {
    onInvalid?.(event)
    if (!event.defaultPrevented) {
      focusTargetRef?.current?.focus()
    }
  }

  const handleFocus = (event: FocusEvent<HTMLInputElement>) => {
    onFocus?.(event)
    if (!event.defaultPrevented) {
      focusTargetRef?.current?.focus()
    }
  }

  return (
    <input
      ref={mergedRef}
      type="text"
      data-slot={dataSlot}
      name={name}
      form={resolvedForm}
      value={value}
      onChange={NOOP}
      disabled={disabled}
      readOnly={readOnly}
      required={required}
      tabIndex={-1}
      aria-hidden="true"
      autoComplete="off"
      className="pointer-events-none sr-only"
      onInvalid={handleInvalid}
      onFocus={handleFocus}
    />
  )
}
