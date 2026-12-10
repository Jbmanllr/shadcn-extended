"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"

import {
  DrawerFiltersRoot,
  DrawerHubFacetShell,
} from "@/components/ui/drawer-filters-surface"
import {
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  SelectionCommitProvider,
  useSelectionCommit,
  useSelectionCommitOpenChangeBridge,
  type SelectionCommitInput,
  type SelectionCommitOpenChangeDetails,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayActions,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayContentPropOverrides,
  type AdaptiveOverlayContentProps,
  type AdaptiveOverlayTriggerPropOverrides,
  type AdaptiveOverlayTriggerProps,
} from "@/hooks/use-adaptive-overlay"
import type {
  OverlayDrawerOptions,
  OverlaySheetOptions,
  OverlaySheetSurfaceCloseProps,
  OverlaySheetSurfaceDescriptionProps,
  OverlaySheetSurfaceHeaderProps,
  OverlaySheetSurfaceTitleProps,
  OverlaySheetSurfaceTriggerProps,
  OverlaySurfaceChangeEventDetails,
  OverlaySurfaceFinalFocus,
  OverlaySurfacePrimitiveActions,
  SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import { useIsomorphicLayoutEffect, useTitleRegistry } from "@/lib/react-utils"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"
import {
  FILTER_HUB_BOUNDARY,
  ResponsiveFiltersProvider,
  areFilterRecordsEqual,
  areFilterSliceValuesEqual,
  countActiveFilters,
  createResponsiveFiltersStore,
  extractDeclarativeSliceConstraints,
  reconcileDerivedEmptyFilters,
  resolveSliceEmptyValue,
  type CountActiveFiltersOptions,
  type FilterRecord,
  type FilterSliceConstraint,
  type HubFacetShellProps,
  type ResponsiveFiltersContextValue,
  type ResponsiveFiltersMeta,
  type ResponsiveFiltersState,
  type ResponsiveFiltersStore,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"
import { isUpdater } from "@/lib/selection-commit-core"

export type AdaptiveFiltersChangeEventDetails =
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | AdaptiveOverlayChangeEventDetails

export type AdaptiveFiltersActions = AdaptiveOverlayActions

export type AdaptiveFiltersDrawerProps = OverlayDrawerOptions

export type AdaptiveFiltersSheetProps = OverlaySheetOptions

export interface AdaptiveFiltersSheetSurfaceRootProps {
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly disablePointerDismissal?: boolean | undefined
  readonly isOpenControlled: boolean
  readonly onOpenChange: (
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<OverlaySurfacePrimitiveActions | null> | undefined
  readonly activeFacet: string | null
  readonly onSheetRootSectionChange: (sectionId: string | null) => void
  readonly resetDrilldownRef: RefObject<
    ((options?: { readonly notify?: boolean }) => void) | null
  >
  readonly backLabel: string
  readonly doneLabel: string
  readonly clearFacetLabel: string
  readonly registerMountedFacet: (facetId: string) => () => void
  readonly children?: ReactNode | undefined
}

export interface AdaptiveFiltersSheetSurfaceContentProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly edge: EdgeDirection
  readonly modal: OverlayModalMode
  readonly open: boolean
  readonly mode: "immediate" | "staged"
  readonly showCloseButton: boolean
  readonly closeIcon?: ReactNode | undefined
  readonly initialFocus?: OverlaySurfaceFinalFocus | undefined
  readonly finalFocus?: OverlaySurfaceFinalFocus | undefined
  readonly getDismissTriggerElement?: (() => HTMLElement | null) | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Structural opt-in adapter interface satisfied by `sheetFiltersSurface`
 * exported from `@/components/ui/sheet-filters-surface`. Declared with zero
 * `sheet.tsx` or `responsive-drilldown.tsx` imports so default `AdaptiveFilters`
 * installs bundle literal `0 B` Sheet and `0 B` drill-down.
 */
export interface AdaptiveFiltersSheetSurfaceAdapter {
  readonly kind: "sheet"
  readonly Root: (props: AdaptiveFiltersSheetSurfaceRootProps) => ReactNode
  readonly Trigger: (props: OverlaySheetSurfaceTriggerProps) => ReactNode
  readonly Content: (
    props: AdaptiveFiltersSheetSurfaceContentProps,
  ) => ReactNode
  readonly Header: (props: OverlaySheetSurfaceHeaderProps) => ReactNode
  readonly Title: (props: OverlaySheetSurfaceTitleProps) => ReactNode
  readonly Description: (
    props: OverlaySheetSurfaceDescriptionProps,
  ) => ReactNode
  readonly Close: (props: OverlaySheetSurfaceCloseProps) => ReactNode
  readonly HubFacetShell: ComponentType<HubFacetShellProps>
}

const DEFAULT_FILTERS_MODAL: Readonly<
  Record<ResponsiveFiltersSurface, OverlayModalMode>
> = Object.freeze({
  bar: false,
  drawer: true,
  sheet: true,
})

function resolveBarNonModal(
  modal: ResponsiveModalProp<"drawer" | "sheet"> | undefined,
): ResponsiveModalProp<ResponsiveFiltersSurface> | undefined {
  if (modal === undefined) {
    return undefined
  }
  if (typeof modal === "boolean" || modal === "trap-focus") {
    return {
      bar: false,
      drawer: modal,
      sheet: modal,
    }
  }
  return {
    ...modal,
    bar: false,
  }
}

function isImeDismissEvent(event: unknown): boolean {
  if (event === null || typeof event !== "object") {
    return false
  }
  return (
    ("isComposing" in event && event.isComposing === true) ||
    ("keyCode" in event && event.keyCode === 229)
  )
}

function createFiltersChangeEventDetails(
  reason = "none",
): OverlaySurfaceChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  return {
    reason,
    event: new Event("close"),
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose() {},
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

export interface AdaptiveFiltersInternalContextValue {
  readonly modal: OverlayModalMode
  readonly sheetSurface: AdaptiveFiltersSheetSurfaceAdapter | undefined
  readonly getTriggerProps: <
    TProps extends AdaptiveOverlayTriggerPropOverrides<unknown> = Record<
      string,
      never
    >,
  >(
    overrides?: TProps,
  ) => Omit<TProps, "ref" | "onClick" | "payload"> & AdaptiveOverlayTriggerProps
  readonly getContentProps: <
    TProps extends AdaptiveOverlayContentPropOverrides = Record<string, never>,
  >(
    overrides?: TProps,
  ) => Omit<
    TProps,
    "ref" | "finalFocus" | "data-adaptive-swapped" | "data-non-modal"
  > &
    AdaptiveOverlayContentProps
  readonly getDismissTriggerElement: () => HTMLElement | null
  readonly registerTitle: (id?: string) => () => void
}

const AdaptiveFiltersInternalContext =
  createContext<AdaptiveFiltersInternalContextValue | null>(null)

export const AdaptiveFiltersTitlePresenceContext = createContext<boolean>(false)

export interface AdaptiveFiltersContentMetaValue {
  readonly showCloseButton: boolean
}

const DEFAULT_CONTENT_META: AdaptiveFiltersContentMetaValue = Object.freeze({
  showCloseButton: true,
})

export const AdaptiveFiltersContentMetaContext =
  createContext<AdaptiveFiltersContentMetaValue>(DEFAULT_CONTENT_META)

export function useAdaptiveFiltersInternal(): AdaptiveFiltersInternalContextValue {
  const ctx = use(AdaptiveFiltersInternalContext)
  if (ctx === null) {
    throw new Error(
      "AdaptiveFilters sub-components must be used within <AdaptiveFilters>.",
    )
  }
  return ctx
}

function readExplicitHubEmpty<TFilters extends FilterRecord>(
  emptyRecord: TFilters,
  name: keyof TFilters,
): unknown {
  return Object.hasOwn(emptyRecord, name)
    ? Reflect.get(emptyRecord, name)
    : undefined
}

interface ActiveFacetEntry {
  readonly surface: ResponsiveFiltersSurface
  readonly facetId: string
}

function useActiveFacetState(
  surface: ResponsiveFiltersSurface,
  open: boolean,
  onActiveFacetChange: ((facetId: string | null) => void) | undefined,
  onActiveFacetUnmount: () => void,
) {
  // Track `{ surface, facetId }` and previous `open` so live Surface swaps and
  // external `open: true -> false` transitions reset open sub-panels
  // synchronously during render (while preserving `openFacet(name)` on a closed
  // controlled hub transitioning `false -> true`), notifying
  // `onActiveFacetChange?.(null)` cleanly once post-commit.
  const [activeFacetEntry, setActiveFacetEntry] =
    useState<ActiveFacetEntry | null>(null)
  const [prevOpen, setPrevOpen] = useState<boolean>(open)

  const closedExternally = prevOpen && !open
  if (prevOpen !== open) {
    setPrevOpen(open)
  }

  if (
    activeFacetEntry !== null &&
    (activeFacetEntry.surface !== surface || closedExternally)
  ) {
    setActiveFacetEntry(null)
  }

  const activeFacet: string | null =
    activeFacetEntry !== null &&
    activeFacetEntry.surface === surface &&
    !closedExternally
      ? activeFacetEntry.facetId
      : null

  const activeFacetRef = useRef<string | null>(activeFacet)
  const openRef = useRef<boolean>(open)
  const isMountedRef = useRef<boolean>(false)
  const mountedFacetCountsRef = useRef<Map<string, number>>(new Map())
  const lastNotifiedFacetRef = useRef<string | null>(activeFacet)
  const onActiveFacetChangeRef = useRef(onActiveFacetChange)
  const onActiveFacetUnmountRef = useRef(onActiveFacetUnmount)

  useIsomorphicLayoutEffect(() => {
    activeFacetRef.current = activeFacet
    openRef.current = open
    onActiveFacetChangeRef.current = onActiveFacetChange
    onActiveFacetUnmountRef.current = onActiveFacetUnmount
  }, [activeFacet, onActiveFacetChange, onActiveFacetUnmount, open])

  useIsomorphicLayoutEffect(() => {
    if (activeFacet === null && lastNotifiedFacetRef.current !== null) {
      lastNotifiedFacetRef.current = null
      onActiveFacetChangeRef.current?.(null)
    }
  }, [activeFacet])

  useIsomorphicLayoutEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const setActiveFacet = useCallback((nextEntry: ActiveFacetEntry | null) => {
    const nextFacetId = nextEntry?.facetId ?? null
    const changed = activeFacetRef.current !== nextFacetId
    activeFacetRef.current = nextFacetId
    setActiveFacetEntry(nextEntry)
    if (changed) {
      lastNotifiedFacetRef.current = nextFacetId
      onActiveFacetChangeRef.current?.(nextFacetId)
    }
  }, [])

  const registerMountedFacet = useCallback((facetId: string): (() => void) => {
    const counts = mountedFacetCountsRef.current
    counts.set(facetId, (counts.get(facetId) ?? 0) + 1)
    return () => {
      const nextCount = (counts.get(facetId) ?? 1) - 1
      if (nextCount <= 0) {
        counts.delete(facetId)
      } else {
        counts.set(facetId, nextCount)
      }
      if (
        nextCount <= 0 &&
        activeFacetRef.current === facetId &&
        openRef.current
      ) {
        queueMicrotask(() => {
          if (
            isMountedRef.current &&
            !mountedFacetCountsRef.current.has(facetId) &&
            activeFacetRef.current === facetId &&
            openRef.current
          ) {
            activeFacetRef.current = null
            onActiveFacetUnmountRef.current()
            setActiveFacetEntry(null)
            if (lastNotifiedFacetRef.current !== null) {
              lastNotifiedFacetRef.current = null
              onActiveFacetChangeRef.current?.(null)
            }
          }
        })
      }
    }
  }, [])

  return { activeFacet, setActiveFacet, registerMountedFacet }
}

interface AdaptiveFiltersBaseProps<
  TFilters extends FilterRecord = FilterRecord,
> {
  readonly value?: TFilters | undefined
  readonly defaultValue?: TFilters | undefined
  readonly resetValue?: TFilters | undefined
  readonly emptyValue?: TFilters | undefined
  readonly onValueChange?: ((value: TFilters) => void) | undefined
  readonly commitMode?: SelectionCommitInput | undefined
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly countMode?: CountActiveFiltersOptions["mode"] | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: AdaptiveFiltersChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<AdaptiveFiltersActions | null> | undefined
  readonly modal?: ResponsiveModalProp<"drawer" | "sheet"> | undefined
  readonly drawerProps?: AdaptiveFiltersDrawerProps | undefined
  readonly onActiveFacetChange?: ((facetId: string | null) => void) | undefined
  readonly isDraftValid?: ((value: TFilters) => boolean) | undefined
  readonly onCancel?:
    | ((draft: TFilters, details?: SelectionCommitOpenChangeDetails) => void)
    | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly backLabel?: string | undefined
  readonly doneLabel?: string | undefined
  readonly clearFacetLabel?: string | undefined
  readonly children?: ReactNode | undefined
}

export type AdaptiveFiltersProps<
  TFilters extends FilterRecord = FilterRecord,
  TBreakpoint extends string = Breakpoint,
> = AdaptiveFiltersBaseProps<TFilters> &
  SheetSurfaceOptInProps<
    "bar",
    AdaptiveFiltersSheetSurfaceAdapter,
    AdaptiveFiltersSheetProps,
    TBreakpoint
  >

/**
 * State-agnostic multi-facet filter hub (`"bar" | "drawer" | "sheet"`):
 * - Lifts combined `TFilters` state into one root `useSelectionCommit<TFilters>`
 *   (`commitMode` defaulting to `{ native: "immediate", drawer: "staged", sheet: "staged" }`).
 * - Mounts `ResponsiveFiltersProvider` backed by `createResponsiveFiltersStore`
 *   so toggling Filter A re-renders ONLY Filter A's slice (zero O(N) sibling
 *   re-renders).
 * - Defaults to inline `"bar"` + React-tree-nested `<Drawer>` sub-panels
 *   (`0 B` stock `Sheet`, `0 B` `responsive-drilldown`), and unlocks
 *   single-portal `<Sheet>` drill-down via opt-in `sheetSurface={sheetFiltersSurface}`.
 */
export function AdaptiveFilters<
  TFilters extends FilterRecord = FilterRecord,
  TBreakpoint extends string = Breakpoint,
>({
  value: valueProp,
  defaultValue: defaultValueProp,
  resetValue: resetValueProp,
  emptyValue: emptyValueProp,
  onValueChange,
  responsive,
  sheetSurface,
  commitMode,
  dismissPolicy = "discard",
  countMode = "values",
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  modal,
  drawerProps,
  sheetProps,
  onActiveFacetChange,
  isDraftValid,
  onCancel,
  onDirtyDismissAttempt,
  backLabel = "Back",
  doneLabel = "Done",
  clearFacetLabel = "Clear",
  children,
}: AdaptiveFiltersProps<TFilters, TBreakpoint>) {
  const { onOverlayOpenChange, bindCommitOpenChange } =
    useSelectionCommitOpenChangeBridge<AdaptiveFiltersChangeEventDetails>({
      onOpenChange,
    })

  const effectiveModal = useMemo(() => resolveBarNonModal(modal), [modal])
  const isOpenControlled = open !== undefined

  const overlay = useAdaptiveOverlay<"bar", unknown, TBreakpoint>({
    responsive,
    nativeSurface: "bar",
    allowSheet: sheetSurface !== undefined,
    open,
    defaultOpen,
    onOpenChange: onOverlayOpenChange,
    onOpenChangeComplete,
    modal: effectiveModal,
    defaultModal: DEFAULT_FILTERS_MODAL,
    actionsRef,
    componentName: "AdaptiveFilters",
  })

  const {
    surface,
    edge,
    open: controllerOpen,
    modal: resolvedModal,
    triggerRef,
    getRootProps,
    getTriggerProps,
    getContentProps,
  } = overlay

  const rootProps = getRootProps()
  const rootOnOpenChangeRef = useRef(rootProps.onOpenChange)
  const resetDrilldownRef = useRef<
    ((options?: { readonly notify?: boolean }) => void) | null
  >(null)

  const resetDrilldownOnFacetUnmount = useCallback(() => {
    resetDrilldownRef.current?.({ notify: false })
  }, [])

  const {
    activeFacet,
    setActiveFacet: applyActiveFacet,
    registerMountedFacet,
  } = useActiveFacetState(
    surface,
    controllerOpen,
    onActiveFacetChange,
    resetDrilldownOnFacetUnmount,
  )

  const controllerOpenRef = useRef(controllerOpen)

  const { hasMountedTitle: hasTitle, registerTitle } = useTitleRegistry()

  // Reconcile per-key auto-derived empty filters without delimiter signatures
  // and without overwriting previously observed nullable (`null`) slices.
  const shapeSource =
    emptyValueProp === undefined ? (valueProp ?? defaultValueProp) : undefined
  const [derivedEmptyValue, setDerivedEmptyValue] = useState<
    Record<PropertyKey, unknown>
  >(() =>
    reconcileDerivedEmptyFilters(undefined, shapeSource, [
      defaultValueProp,
      resetValueProp,
    ]),
  )
  const nextDerivedEmptyValue =
    emptyValueProp === undefined
      ? reconcileDerivedEmptyFilters(derivedEmptyValue, shapeSource, [
          defaultValueProp,
          resetValueProp,
        ])
      : derivedEmptyValue

  if (nextDerivedEmptyValue !== derivedEmptyValue) {
    setDerivedEmptyValue(nextDerivedEmptyValue)
  }

  const resolvedEmptyValue = (
    emptyValueProp !== undefined ? emptyValueProp : nextDerivedEmptyValue
  ) as TFilters

  const resolvedEmptyValueRef = useRef<TFilters>(resolvedEmptyValue)

  const isFiltersEmpty = useCallback(
    (filters: TFilters) =>
      countActiveFilters(filters, { emptyValue: resolvedEmptyValue }) === 0,
    [resolvedEmptyValue],
  )

  const requestOverlayOpen = useCallback((nextOpen: boolean): boolean => {
    const details = createFiltersChangeEventDetails("imperative-action")
    rootOnOpenChangeRef.current(nextOpen, details)
    return !details.isCanceled
  }, [])

  const requestClose = useCallback(() => {
    if (requestOverlayOpen(false) && !isOpenControlled) {
      applyActiveFacet(null)
      resetDrilldownRef.current?.()
    }
  }, [applyActiveFacet, isOpenControlled, requestOverlayOpen])

  const extractedDeclarativeConstraints = useMemo(
    () => extractDeclarativeSliceConstraints(children),
    [children],
  )
  const [declarativeConstraintsCache, setDeclarativeConstraintsCache] =
    useState(() => extractedDeclarativeConstraints)

  if (
    declarativeConstraintsCache.signature !==
    extractedDeclarativeConstraints.signature
  ) {
    setDeclarativeConstraintsCache(extractedDeclarativeConstraints)
  }
  const declarativeConstraints = declarativeConstraintsCache.constraints

  const [registeredSliceConstraints, setRegisteredSliceConstraints] = useState<
    ReadonlyMap<string, FilterSliceConstraint>
  >(() => new Map())
  const registeredConstraintsRef = useRef<Map<string, FilterSliceConstraint>>(
    new Map(),
  )

  const registerSliceConstraint = useCallback(
    (name: string, constraint: FilterSliceConstraint): (() => void) => {
      registeredConstraintsRef.current.set(name, constraint)
      setRegisteredSliceConstraints((prev) => {
        if (prev.get(name) === constraint) {
          return prev
        }
        const next = new Map(prev)
        next.set(name, constraint)
        return next
      })
      return () => {
        if (registeredConstraintsRef.current.get(name) === constraint) {
          registeredConstraintsRef.current.delete(name)
        }
        setRegisteredSliceConstraints((prev) => {
          if (prev.get(name) !== constraint) {
            return prev
          }
          const next = new Map(prev)
          next.delete(name)
          return next
        })
      }
    },
    [],
  )

  const sliceConstraints = useMemo<
    ReadonlyMap<string, FilterSliceConstraint>
  >(() => {
    if (declarativeConstraints.size === 0) {
      return registeredSliceConstraints
    }
    if (registeredSliceConstraints.size === 0) {
      return declarativeConstraints
    }
    const merged = new Map(declarativeConstraints)
    for (const [key, value] of registeredSliceConstraints) {
      merged.set(key, value)
    }
    return merged
  }, [declarativeConstraints, registeredSliceConstraints])
  const declarativeConstraintsRef = useRef(declarativeConstraints)

  const combinedIsDraftValid = useMemo(() => {
    if (isDraftValid === undefined && sliceConstraints.size === 0) {
      return undefined
    }
    return (draft: TFilters): boolean => {
      if (isDraftValid !== undefined && !isDraftValid(draft)) {
        return false
      }
      for (const [sliceName, constraint] of sliceConstraints) {
        if (!constraint.isValid(Reflect.get(draft, sliceName))) {
          return false
        }
      }
      return true
    }
  }, [isDraftValid, sliceConstraints])

  let allSlicesCanClearEmpty = true
  for (const constraint of sliceConstraints.values()) {
    if (!constraint.canClearEmpty) {
      allSlicesCanClearEmpty = false
      break
    }
  }

  const selectionCommit = useSelectionCommit<TFilters>({
    value: valueProp,
    defaultValue: defaultValueProp,
    resetValue: resetValueProp,
    isControlled: valueProp !== undefined,
    open: controllerOpen,
    isOpenControlled,
    emptyValue: resolvedEmptyValue,
    onValueChange,
    surface,
    edge,
    commitMode,
    defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
    dismissPolicy,
    isEqual: areFilterRecordsEqual,
    isEmpty: isFiltersEmpty,
    isDraftValid: combinedIsDraftValid,
    canClear: allSlicesCanClearEmpty,
    closeOnCommit: true,
    closeOnImmediateSelect: false,
    requestClose,
    onCancel,
    onDirtyDismissAttempt,
  })

  const { handleOpenChange: handleCommitOpenChange } = selectionCommit

  useIsomorphicLayoutEffect(() => {
    bindCommitOpenChange(handleCommitOpenChange)
  }, [bindCommitOpenChange, handleCommitOpenChange])

  const handleRootOpenChange = useCallback(
    (nextOpen: boolean, details: OverlaySurfaceChangeEventDetails) => {
      if (
        !nextOpen &&
        details.reason === "escape-key" &&
        isImeDismissEvent(details.event)
      ) {
        details.cancel()
        return
      }
      rootOnOpenChangeRef.current(nextOpen, details)
      if (!isOpenControlled && !details.isCanceled && !nextOpen) {
        applyActiveFacet(null)
      }
    },
    [applyActiveFacet, isOpenControlled],
  )

  const openFacet = useCallback(
    (name: string) => {
      if (surface === "bar") {
        return
      }
      if (!controllerOpenRef.current && !requestOverlayOpen(true)) {
        return
      }
      applyActiveFacet({ surface, facetId: name })
    },
    [applyActiveFacet, requestOverlayOpen, surface],
  )

  const closeFacet = useCallback(() => {
    applyActiveFacet(null)
  }, [applyActiveFacet])

  const onSheetRootSectionChange = useCallback(
    (sectionId: string | null) => {
      applyActiveFacet(
        sectionId === null ? null : { surface: "sheet", facetId: sectionId },
      )
    },
    [applyActiveFacet],
  )

  const selectFilters = selectionCommit.actions.select
  const commitFilters = selectionCommit.actions.commit
  const clearAllFilters = selectionCommit.actions.clear
  const resetAllFilters = selectionCommit.actions.reset
  const discardAllFilters = selectionCommit.actions.discard
  const cancelFilters = selectionCommit.actions.cancel
  const setCommittedFilters = selectionCommit.setCommittedValue
  const draftFilters = selectionCommit.state.value
  const committedFilters = selectionCommit.state.committedValue
  const selectionCommitMode = selectionCommit.state.mode
  const isValueControlled = valueProp !== undefined
  const rawResetFilters = selectionCommit.state.resetValue
  const [stableResetFilters, setStableResetFilters] = useState<TFilters>(
    () => rawResetFilters,
  )
  if (!areFilterRecordsEqual(stableResetFilters, rawResetFilters)) {
    setStableResetFilters(rawResetFilters)
  }
  const resolvedResetFilters = stableResetFilters

  const draftFiltersRef = useRef<TFilters>(draftFilters)
  const committedFiltersRef = useRef<TFilters>(committedFilters)
  const selectionCommitModeRef = useRef(selectionCommitMode)
  const isValueControlledRef = useRef(isValueControlled)
  const onValueChangeRef = useRef(onValueChange)
  const combinedIsDraftValidRef = useRef(combinedIsDraftValid)
  const resolvedResetFiltersRef = useRef<TFilters>(resolvedResetFilters)
  useIsomorphicLayoutEffect(() => {
    rootOnOpenChangeRef.current = rootProps.onOpenChange
    controllerOpenRef.current = controllerOpen
    resolvedEmptyValueRef.current = resolvedEmptyValue
    declarativeConstraintsRef.current = declarativeConstraints
    draftFiltersRef.current = draftFilters
    committedFiltersRef.current = committedFilters
    selectionCommitModeRef.current = selectionCommitMode
    isValueControlledRef.current = isValueControlled
    onValueChangeRef.current = onValueChange
    combinedIsDraftValidRef.current = combinedIsDraftValid
    resolvedResetFiltersRef.current = resolvedResetFilters
  }, [
    combinedIsDraftValid,
    committedFilters,
    controllerOpen,
    declarativeConstraints,
    draftFilters,
    isValueControlled,
    onValueChange,
    resolvedEmptyValue,
    resolvedResetFilters,
    rootProps.onOpenChange,
    selectionCommitMode,
  ])

  const setFilter = useCallback(
    <K extends keyof TFilters>(
      name: K,
      next: TFilters[K] | ((prev: TFilters[K]) => TFilters[K]),
    ) => {
      selectFilters((prev) => {
        const currentSlice = prev[name]
        const nextSlice = isUpdater(next) ? next(currentSlice) : next
        if (Object.is(currentSlice, nextSlice)) {
          return prev
        }
        return {
          ...prev,
          [name]: nextSlice,
        }
      })
    },
    [selectFilters],
  )

  const clearFilter = useCallback(
    <K extends keyof TFilters>(name: K, sliceEmpty?: TFilters[K]) => {
      selectFilters((prev) => {
        const currentSlice = prev[name]
        const explicitHubEmpty = readExplicitHubEmpty(
          resolvedEmptyValueRef.current,
          name,
        )
        const nextSlice =
          sliceEmpty !== undefined
            ? sliceEmpty
            : resolveSliceEmptyValue(currentSlice, explicitHubEmpty)
        const constraint =
          typeof name === "string"
            ? (registeredConstraintsRef.current.get(name) ??
              declarativeConstraintsRef.current.get(name))
            : undefined
        if (
          constraint !== undefined &&
          (!constraint.canClearEmpty || !constraint.isValid(nextSlice))
        ) {
          return prev
        }
        if (Object.is(currentSlice, nextSlice)) {
          return prev
        }
        return {
          ...prev,
          [name]: nextSlice,
        }
      })
    },
    [selectFilters],
  )

  const clearCommittedFilter = useCallback(
    <K extends keyof TFilters>(name: K, sliceEmpty?: TFilters[K]) => {
      if (
        selectionCommitModeRef.current === "staged" &&
        controllerOpenRef.current
      ) {
        return
      }
      const currentCommitted = committedFiltersRef.current
      const currentSlice = currentCommitted[name]
      const explicitHubEmpty = readExplicitHubEmpty(
        resolvedEmptyValueRef.current,
        name,
      )
      const nextSlice =
        sliceEmpty !== undefined
          ? sliceEmpty
          : resolveSliceEmptyValue(currentSlice, explicitHubEmpty)
      const constraint =
        typeof name === "string"
          ? (registeredConstraintsRef.current.get(name) ??
            declarativeConstraintsRef.current.get(name))
          : undefined
      if (
        constraint !== undefined &&
        (!constraint.canClearEmpty || !constraint.isValid(nextSlice))
      ) {
        return
      }
      if (areFilterSliceValuesEqual(currentSlice, nextSlice)) {
        return
      }
      const nextCommitted: TFilters = {
        ...currentCommitted,
        [name]: nextSlice,
      }
      if (
        combinedIsDraftValidRef.current !== undefined &&
        !combinedIsDraftValidRef.current(nextCommitted)
      ) {
        return
      }
      const prevDraft = draftFiltersRef.current
      const hadOtherSliceDraft =
        selectionCommitModeRef.current === "staged" &&
        !areFilterRecordsEqual(prevDraft, currentCommitted)
      if (!isValueControlledRef.current) {
        committedFiltersRef.current = nextCommitted
      }
      onValueChangeRef.current?.(nextCommitted)
      setCommittedFilters(nextCommitted)
      if (hadOtherSliceDraft && !isValueControlledRef.current) {
        const nextDraft: TFilters = {
          ...prevDraft,
          [name]: nextSlice,
        }
        if (!areFilterRecordsEqual(nextDraft, nextCommitted)) {
          selectFilters(nextDraft)
        }
      }
    },
    [selectFilters, setCommittedFilters],
  )

  const resetFilter = useCallback(
    <K extends keyof TFilters>(name: K) => {
      selectFilters((prev) => {
        const currentSlice = prev[name]
        const explicitHubEmpty = readExplicitHubEmpty(
          resolvedEmptyValueRef.current,
          name,
        )
        const rawResetSlice = Object.hasOwn(
          resolvedResetFiltersRef.current,
          name,
        )
          ? Reflect.get(resolvedResetFiltersRef.current, name)
          : undefined
        const nextSlice =
          rawResetSlice !== undefined
            ? rawResetSlice
            : resolveSliceEmptyValue(currentSlice, explicitHubEmpty)
        const constraint =
          typeof name === "string"
            ? (registeredConstraintsRef.current.get(name) ??
              declarativeConstraintsRef.current.get(name))
            : undefined
        if (constraint !== undefined && !constraint.isValid(nextSlice)) {
          return prev
        }
        if (Object.is(currentSlice, nextSlice)) {
          return prev
        }
        return {
          ...prev,
          [name]: nextSlice,
        }
      })
    },
    [selectFilters],
  )

  const discardFilter = useCallback(
    <K extends keyof TFilters>(name: K) => {
      selectFilters((prev) => {
        const committedSlice = committedFiltersRef.current[name]
        if (Object.is(prev[name], committedSlice)) {
          return prev
        }
        return {
          ...prev,
          [name]: committedSlice,
        }
      })
    },
    [selectFilters],
  )

  const activeCount = countActiveFilters(selectionCommit.state.value, {
    mode: countMode,
    emptyValue: resolvedEmptyValue,
  })
  const committedActiveCount = countActiveFilters(
    selectionCommit.state.committedValue,
    { mode: countMode, emptyValue: resolvedEmptyValue },
  )

  const hasHubState =
    valueProp !== undefined ||
    defaultValueProp !== undefined ||
    onValueChange !== undefined

  const HubFacetShell =
    surface === "sheet" && sheetSurface !== undefined
      ? sheetSurface.HubFacetShell
      : DrawerHubFacetShell

  const hubState = useMemo<ResponsiveFiltersState<TFilters>>(
    () => ({
      value: selectionCommit.state.value,
      committedValue: selectionCommit.state.committedValue,
      resetValue: resolvedResetFilters,
      mode: selectionCommit.state.mode,
      isDirty: selectionCommit.state.isDirty,
      isEmpty: selectionCommit.state.isEmpty,
      canCommit: selectionCommit.state.canCommit,
      canClear: selectionCommit.state.canClear,
      canReset: selectionCommit.state.canReset,
      activeCount,
      committedActiveCount,
      surface,
      edge,
      open: controllerOpen,
      activeFacet,
    }),
    [
      activeCount,
      activeFacet,
      committedActiveCount,
      controllerOpen,
      edge,
      resolvedResetFilters,
      selectionCommit.state.canClear,
      selectionCommit.state.canCommit,
      selectionCommit.state.canReset,
      selectionCommit.state.committedValue,
      selectionCommit.state.isDirty,
      selectionCommit.state.isEmpty,
      selectionCommit.state.mode,
      selectionCommit.state.value,
      surface,
    ],
  )

  const [filtersStore] = useState<ResponsiveFiltersStore<TFilters>>(() =>
    createResponsiveFiltersStore(hubState),
  )

  const hubActions = useMemo(
    () => ({
      setFilter,
      clearFilter,
      clearCommittedFilter,
      resetFilter,
      discardFilter,
      commit: commitFilters,
      clearAll: clearAllFilters,
      resetAll: resetAllFilters,
      discardAll: discardAllFilters,
      cancel: cancelFilters,
      openFacet,
      closeFacet,
      registerSliceConstraint,
    }),
    [
      cancelFilters,
      clearAllFilters,
      clearCommittedFilter,
      clearFilter,
      closeFacet,
      commitFilters,
      discardAllFilters,
      discardFilter,
      openFacet,
      registerSliceConstraint,
      resetAllFilters,
      resetFilter,
      setFilter,
    ],
  )

  const hubMeta = useMemo<ResponsiveFiltersMeta<TFilters>>(
    () => ({
      HubFacetShell,
      hasHubState,
      emptyFilters: resolvedEmptyValue,
      resetFilters: resolvedResetFilters,
      dismissPolicy,
    }),
    [
      HubFacetShell,
      dismissPolicy,
      hasHubState,
      resolvedEmptyValue,
      resolvedResetFilters,
    ],
  )

  const hubContextValue = useMemo<ResponsiveFiltersContextValue<TFilters>>(
    () => ({
      state: hubState,
      actions: hubActions,
      meta: hubMeta,
    }),
    [hubActions, hubMeta, hubState],
  )

  const getDismissTriggerElement = useCallback(
    () => triggerRef.current,
    [triggerRef],
  )

  const internalContextValue = useMemo<AdaptiveFiltersInternalContextValue>(
    () => ({
      modal: resolvedModal,
      sheetSurface,
      getTriggerProps,
      getContentProps,
      getDismissTriggerElement,
      registerTitle,
    }),
    [
      getContentProps,
      getDismissTriggerElement,
      getTriggerProps,
      registerTitle,
      resolvedModal,
      sheetSurface,
    ],
  )

  const SheetRoot =
    surface === "sheet" && sheetSurface !== undefined ? sheetSurface.Root : null

  return (
    <SelectionCommitProvider value={selectionCommit.contextValue}>
      <ResponsiveFiltersProvider
        value={hubContextValue}
        store={filtersStore}
        sliceConstraints={sliceConstraints}
      >
        <AdaptiveFiltersInternalContext value={internalContextValue}>
          <AdaptiveFiltersTitlePresenceContext value={hasTitle}>
            {surface === "bar" ? (
              children
            ) : SheetRoot !== null ? (
              <SheetRoot
                open={rootProps.open}
                modal={rootProps.modal}
                disablePointerDismissal={sheetProps?.disablePointerDismissal}
                isOpenControlled={isOpenControlled}
                onOpenChange={handleRootOpenChange}
                onOpenChangeComplete={rootProps.onOpenChangeComplete}
                actionsRef={rootProps.actionsRef}
                activeFacet={activeFacet}
                onSheetRootSectionChange={onSheetRootSectionChange}
                resetDrilldownRef={resetDrilldownRef}
                backLabel={backLabel}
                doneLabel={doneLabel}
                clearFacetLabel={clearFacetLabel}
                registerMountedFacet={registerMountedFacet}
              >
                {children}
              </SheetRoot>
            ) : (
              <DrawerFiltersRoot
                open={rootProps.open}
                edge={edge ?? "bottom"}
                modal={rootProps.modal}
                drawerProps={drawerProps}
                onOpenChange={handleRootOpenChange}
                onOpenChangeComplete={rootProps.onOpenChangeComplete}
                actionsRef={rootProps.actionsRef}
                backLabel={backLabel}
                doneLabel={doneLabel}
                clearFacetLabel={clearFacetLabel}
                registerMountedFacet={registerMountedFacet}
              >
                {children}
              </DrawerFiltersRoot>
            )}
          </AdaptiveFiltersTitlePresenceContext>
        </AdaptiveFiltersInternalContext>
      </ResponsiveFiltersProvider>
    </SelectionCommitProvider>
  )
}

Object.defineProperty(AdaptiveFilters, FILTER_HUB_BOUNDARY, {
  value: true,
})
