"use client"

import {
  createContext,
  use,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { ChevronRightIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerClose, DrawerTrigger } from "@/components/ui/drawer"
import {
  DrilldownSubHeader,
  useDrilldownController,
  useDrilldownSelector,
  useNestedDrawerFinalFocus,
  useOptionalDrilldownStore,
  type DrilldownController,
  type DrilldownSnapshot,
} from "@/components/ui/responsive-drilldown"
import {
  ResponsiveAdaptedOverlayRoot,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayProvider,
  resolveForcedNativeNonModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlayController,
  useTitleRegistry,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
  createTouchSafeInitialFocus,
  useTouchSafeInitialFocus,
  type PickerInitialFocusTarget,
  type PickerInteractionType,
} from "@/components/ui/responsive-picker-frame"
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
  toDrawerSwipeDirection,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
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
  useResponsiveFiltersActions,
  useResponsiveFiltersSelector,
  type CountActiveFiltersOptions,
  type FilterRecord,
  type FilterSliceConstraint,
  type HubFacetContentRenderState,
  type HubFacetShellProps,
  type ResponsiveFiltersContextValue,
  type ResponsiveFiltersMeta,
  type ResponsiveFiltersState,
  type ResponsiveFiltersStore,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"
import { isUpdater } from "@/lib/selection-commit-core"

export type SysthemeFiltersChangeEventDetails =
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | ResponsiveOverlayChangeEventDetails

export type SysthemeFiltersActions = ResponsiveOverlayPrimitiveActions

export type SysthemeFiltersDrawerProps = ResponsiveDrawerOptions

export type SysthemeFiltersSheetProps = ResponsiveSheetOptions

const DEFAULT_FILTERS_MODAL: Readonly<
  Record<ResponsiveFiltersSurface, OverlayModalMode>
> = Object.freeze({
  bar: false,
  drawer: true,
  sheet: true,
})

const CHEVRON_RIGHT_ICON = (
  <ChevronRightIcon
    aria-hidden="true"
    className="shrink-0 text-muted-foreground rtl:rotate-180"
  />
)

const HUB_FACET_TRIGGER_ROW_CLASS =
  "h-auto min-h-11 w-full justify-start gap-2.5 px-3 py-2 text-start font-normal"

const HUB_FACET_TRIGGER_ROW_BUTTON = (
  <Button
    type="button"
    variant="ghost"
    className={HUB_FACET_TRIGGER_ROW_CLASS}
  />
)

const HUB_FACET_HEADER_ACTION_CLASS =
  "relative shrink-0 px-2.5 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

const HUB_FACET_DONE_BUTTON = (
  <Button
    type="button"
    variant="ghost"
    size="lg"
    className={HUB_FACET_HEADER_ACTION_CLASS}
  />
)

function isImeDismissEvent(event: unknown): boolean {
  if (event === null || typeof event !== "object") {
    return false
  }
  return (
    ("isComposing" in event && event.isComposing === true) ||
    ("keyCode" in event && event.keyCode === 229)
  )
}

export interface SysthemeFiltersInternalContextValue {
  readonly backLabel: string
  readonly doneLabel: string
  readonly clearFacetLabel: string
  readonly showSwipeHandle: boolean | undefined
  readonly drawerModal: OverlayModalMode
  readonly drawerDisablePointerDismissal: boolean | undefined
  readonly drilldownController: DrilldownController
  readonly handleSheetRootSectionChange: (sectionId: string | null) => void
  readonly registerTitle: (id?: string) => () => void
  readonly registerMountedFacet: (facetId: string) => () => void
}

const SysthemeFiltersInternalContext =
  createContext<SysthemeFiltersInternalContextValue | null>(null)

export const SysthemeFiltersTitlePresenceContext = createContext<boolean>(false)

export interface SysthemeFiltersContentMetaValue {
  readonly showCloseButton: boolean
}

const DEFAULT_CONTENT_META: SysthemeFiltersContentMetaValue = Object.freeze({
  showCloseButton: true,
})

export const SysthemeFiltersContentMetaContext =
  createContext<SysthemeFiltersContentMetaValue>(DEFAULT_CONTENT_META)

export function useSysthemeFiltersInternal(): SysthemeFiltersInternalContextValue {
  const ctx = use(SysthemeFiltersInternalContext)
  if (ctx === null) {
    throw new Error(
      "SysthemeFilters sub-components must be used within <SysthemeFilters>.",
    )
  }
  return ctx
}

function resolveTargetElement(
  target: PickerInitialFocusTarget | undefined,
): HTMLElement | null {
  if (target === undefined) {
    return null
  }
  return typeof target === "function" ? target() : target.current
}

interface FacetTriggerRowContentProps {
  readonly icon?: ReactNode | undefined
  readonly title: ReactNode
  readonly summary?: ReactNode | undefined
  readonly activeCount: number
}

function FacetTriggerRowContent({
  icon,
  title,
  summary,
  activeCount,
}: FacetTriggerRowContentProps) {
  return (
    <>
      {icon ? (
        <span
          aria-hidden="true"
          className="flex size-4 shrink-0 items-center justify-center text-muted-foreground"
        >
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-foreground">{title}</span>
        {summary ? (
          <span
            data-slot="systheme-filters-facet-summary"
            className="truncate text-xs text-muted-foreground"
          >
            {summary}
          </span>
        ) : null}
      </span>
      {activeCount > 0 ? (
        <Badge
          variant="secondary"
          data-filters-part="facet-count"
          className="ms-auto shrink-0 tabular-nums"
        >
          {activeCount}
          <span className="sr-only"> selected</span>
        </Badge>
      ) : null}
      {CHEVRON_RIGHT_ICON}
    </>
  )
}

interface HubFacetTriggerRowProps {
  readonly surface: "drawer" | "sheet"
  readonly name: string
  readonly icon?: ReactNode | undefined
  readonly title: ReactNode
  readonly summary?: ReactNode | undefined
  readonly activeCount: number
  readonly disabled?: boolean | undefined
  readonly isActive?: boolean | undefined
  readonly buttonRef: Ref<HTMLButtonElement>
  readonly onPointerDown?:
    ((event: PointerEvent<HTMLButtonElement>) => void) | undefined
  readonly onKeyDown?:
    ((event: KeyboardEvent<HTMLButtonElement>) => void) | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
}

function HubFacetTriggerRow({
  surface,
  name,
  icon,
  title,
  summary,
  activeCount,
  disabled = false,
  isActive = false,
  buttonRef,
  onPointerDown,
  onKeyDown,
  onClick,
}: HubFacetTriggerRowProps) {
  const content = (
    <FacetTriggerRowContent
      icon={icon}
      title={title}
      summary={summary}
      activeCount={activeCount}
    />
  )

  if (surface === "drawer") {
    return (
      <DrawerTrigger
        ref={buttonRef}
        disabled={disabled}
        data-slot="systheme-filters-facet-trigger"
        data-facet={name}
        data-surface="drawer"
        data-active={activeCount > 0 ? "" : undefined}
        render={HUB_FACET_TRIGGER_ROW_BUTTON}
      >
        {content}
      </DrawerTrigger>
    )
  }

  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="ghost"
      disabled={disabled}
      data-slot="systheme-filters-facet-trigger"
      data-facet={name}
      data-surface="sheet"
      data-active={activeCount > 0 ? "" : undefined}
      aria-expanded={isActive}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onClick={onClick}
      className={HUB_FACET_TRIGGER_ROW_CLASS}
    >
      {content}
    </Button>
  )
}

interface HubFacetTrailingActionsProps {
  readonly surface: "drawer" | "sheet"
  readonly canClear: boolean
  readonly onClear?: (() => void) | undefined
  readonly onClearFocusFallback: () => HTMLElement | null
  readonly clearFacetLabel: string
  readonly doneLabel: string
  readonly onDone?: (() => void) | undefined
}

function HubFacetTrailingActions({
  surface,
  canClear,
  onClear,
  onClearFocusFallback,
  clearFacetLabel,
  doneLabel,
  onDone,
}: HubFacetTrailingActionsProps) {
  const handleClearClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (!canClear || onClear === undefined) {
      return
    }
    const wasFocused = document.activeElement === event.currentTarget
    onClear()
    if (wasFocused) {
      const fallbackTarget = onClearFocusFallback()
      if (fallbackTarget !== null && fallbackTarget.isConnected) {
        fallbackTarget.focus()
      }
    }
  }

  return (
    <>
      {onClear !== undefined ? (
        <Button
          type="button"
          variant="ghost"
          size="lg"
          disabled={!canClear}
          data-filters-part="facet-clear"
          onClick={handleClearClick}
          className={HUB_FACET_HEADER_ACTION_CLASS}
        >
          {clearFacetLabel}
        </Button>
      ) : null}
      {surface === "drawer" ? (
        <DrawerClose
          data-filters-part="facet-done"
          render={HUB_FACET_DONE_BUTTON}
        >
          {doneLabel}
        </DrawerClose>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="lg"
          data-filters-part="facet-done"
          onClick={onDone}
          className={HUB_FACET_HEADER_ACTION_CLASS}
        >
          {doneLabel}
        </Button>
      )}
    </>
  )
}

interface DrawerFacetShellSnapshot {
  readonly isOpen: boolean
  readonly hubOpen: boolean
  readonly edge: EdgeDirection
}

function areDrawerFacetSnapshotsEqual(
  a: DrawerFacetShellSnapshot,
  b: DrawerFacetShellSnapshot,
): boolean {
  return a.isOpen === b.isOpen && a.hubOpen === b.hubOpen && a.edge === b.edge
}

/**
 * Mobile Drawer facet shell mounting a React-tree-nested host `<Drawer>`
 * inheriting the parent hub's Edge Direction (`--nested-drawers`,
 * `--stack-scale`, `isTopmost` isolation, per-facet `VirtualKeyboardProvider`,
 * and shared `DrilldownSubHeader` with persistent Clear / Done controls).
 */
function DrawerHubFacetShell({
  name,
  title,
  icon,
  activeCount,
  summary,
  disabled = false,
  canClear = false,
  onClear,
  initialFocusTargetRef,
  initialFocus,
  contentRef,
  contentClassName,
  contentInnerClassName,
  contentAriaLabel,
  contentAriaLabelledBy,
  contentRender,
  contentProps,
  children,
}: HubFacetShellProps) {
  const selectDrawerState = useCallback(
    (state: ResponsiveFiltersState): DrawerFacetShellSnapshot => ({
      isOpen:
        state.surface === "drawer" && state.open && state.activeFacet === name,
      hubOpen: state.open,
      edge: state.edge ?? "bottom",
    }),
    [name],
  )
  const {
    isOpen: rawIsOpen,
    hubOpen,
    edge,
  } = useResponsiveFiltersSelector(
    selectDrawerState,
    areDrawerFacetSnapshotsEqual,
  )
  const isOpen = !disabled && rawIsOpen
  const { openFacet, closeFacet } = useResponsiveFiltersActions()
  const internal = useSysthemeFiltersInternal()
  const { registerMountedFacet } = internal

  useIsomorphicLayoutEffect(
    () => registerMountedFacet(name),
    [name, registerMountedFacet],
  )

  useIsomorphicLayoutEffect(() => {
    if (disabled && rawIsOpen) {
      closeFacet()
    }
  }, [closeFacet, disabled, rawIsOpen])

  const rowButtonRef = useRef<HTMLButtonElement | null>(null)
  const backButtonRef = useRef<HTMLButtonElement | null>(null)
  const nestedPopupRef = useRef<HTMLDivElement | null>(null)
  const mergedNestedPopupRef = useMergedRefs(nestedPopupRef, contentRef)
  const isOpenRef = useRef(isOpen)
  const initialFocusTargetHolderRef = useRef(initialFocusTargetRef)

  useIsomorphicLayoutEffect(() => {
    isOpenRef.current = isOpen
    initialFocusTargetHolderRef.current = initialFocusTargetRef
  }, [initialFocusTargetRef, isOpen])

  const getTriggerElement = useCallback(() => rowButtonRef.current, [])
  const resolveNestedFocusTarget = useCallback(
    () => resolveTargetElement(initialFocusTargetHolderRef.current),
    [],
  )
  const resolveClearFocusFallback = useCallback(
    () =>
      resolveTargetElement(initialFocusTargetHolderRef.current) ??
      backButtonRef.current,
    [],
  )

  const nestedInitialFocus = useTouchSafeInitialFocus(
    resolveNestedFocusTarget,
    nestedPopupRef,
  )
  const nestedFinalFocus = useNestedDrawerFinalFocus({
    parentOpen: hubOpen,
    getTriggerElement,
  })

  const handleNestedOpenChange = useCallback(
    (nextOpen: boolean, details: DrawerPrimitive.Root.ChangeEventDetails) => {
      if (
        !nextOpen &&
        details.reason === "escape-key" &&
        isImeDismissEvent(details.event)
      ) {
        details.cancel()
        return
      }
      if (nextOpen) {
        if (disabled) {
          details.cancel()
          return
        }
        openFacet(name)
      } else if (isOpenRef.current) {
        closeFacet()
      }
    },
    [closeFacet, disabled, name, openFacet],
  )

  const drawerAriaProps = {
    ...(contentAriaLabel !== undefined
      ? {
          "aria-label": contentAriaLabel,
          ...(contentAriaLabelledBy === undefined
            ? { "aria-labelledby": undefined }
            : {}),
        }
      : {}),
    ...(contentAriaLabelledBy !== undefined
      ? { "aria-labelledby": contentAriaLabelledBy }
      : {}),
  }

  const drawerRender = useMemo<DrawerPrimitive.Popup.Props["render"]>(() => {
    if (typeof contentRender !== "function") {
      return contentRender
    }
    return (renderProps, drawerState) =>
      contentRender(renderProps, {
        open: drawerState.open,
        transitionStatus:
          drawerState.transitionStatus === "starting" ||
          drawerState.transitionStatus === "ending"
            ? drawerState.transitionStatus
            : undefined,
      })
  }, [contentRender])

  return (
    <Drawer
      open={isOpen}
      onOpenChange={handleNestedOpenChange}
      modal={internal.drawerModal}
      disablePointerDismissal={internal.drawerDisablePointerDismissal}
      swipeDirection={toDrawerSwipeDirection(edge)}
      showSwipeHandle={internal.showSwipeHandle}
    >
      <HubFacetTriggerRow
        surface="drawer"
        name={name}
        icon={icon}
        title={title}
        summary={summary}
        activeCount={activeCount}
        disabled={disabled}
        buttonRef={rowButtonRef}
      />

      <ResponsiveDrawerContentShell
        {...contentProps}
        ref={mergedNestedPopupRef}
        edge={edge}
        open={isOpen}
        render={drawerRender}
        initialFocus={
          initialFocus !== undefined
            ? (initialFocus as DrawerPrimitive.Popup.Props["initialFocus"])
            : nestedInitialFocus
        }
        finalFocus={nestedFinalFocus}
        componentName="SysthemeFiltersFacet"
        innerDataSlot="systheme-filters-facet-inner"
        innerClassName={contentInnerClassName}
        {...drawerAriaProps}
        data-filters-part="facet-content"
        data-facet={name}
        className={cn("gap-0 overflow-hidden p-0", contentClassName)}
      >
        <DrilldownSubHeader
          surface="drawer"
          edge={edge}
          title={title}
          backLabel={internal.backLabel}
          backButtonRef={backButtonRef}
          clearSheetCloseButton={false}
          data-filters-part="facet-header"
          trailingActions={
            <HubFacetTrailingActions
              surface="drawer"
              canClear={canClear}
              onClear={onClear}
              onClearFocusFallback={resolveClearFocusFallback}
              clearFacetLabel={internal.clearFacetLabel}
              doneLabel={internal.doneLabel}
            />
          }
        />
        <div
          data-slot="systheme-filters-facet-body"
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          {children}
        </div>
      </ResponsiveDrawerContentShell>
    </Drawer>
  )
}

interface SheetFacetShellSnapshot {
  readonly isSheetOpen: boolean
  readonly isStoreActive: boolean
}

function areSheetFacetSnapshotsEqual(
  a: SheetFacetShellSnapshot,
  b: SheetFacetShellSnapshot,
): boolean {
  return a.isSheetOpen === b.isSheetOpen && a.isStoreActive === b.isStoreActive
}

interface SheetDrilldownSnapshot {
  readonly isDrilldownActive: boolean
  readonly slotElement: HTMLDivElement | null
}

function areSheetDrilldownSnapshotsEqual(
  a: SheetDrilldownSnapshot,
  b: SheetDrilldownSnapshot,
): boolean {
  return (
    a.isDrilldownActive === b.isDrilldownActive &&
    a.slotElement === b.slotElement
  )
}

/**
 * Single-portal Sheet facet shell consuming Tier 1 `DrilldownProvider`
 * (zero nested Sheets, zero double backdrops, zero `motion/react`):
 * - Subscribes per facet via `useDrilldownSelector` so drilling into one facet
 *   never re-renders sibling facets.
 * - Portals active facet content (`role="region"` + `aria-labelledby` bound to
 *   `DrilldownSubHeader`'s `<h3>`) into the internal drill-down slot.
 * - Gates initial focus activation on `isPanelMounted = isActive && slotElement !== null`
 *   so opening a closed Sheet directly to a facet focuses cleanly without racing.
 * - Coordinates Back button & trigger elements with `DrilldownProvider`.
 */
const SHEET_FACET_PANEL_RENDER_STATE: HubFacetContentRenderState =
  Object.freeze({
    open: true,
    transitionStatus: undefined,
  })

interface SheetHubFacetPanelProps {
  readonly name: string
  readonly title: ReactNode
  readonly headingId: string
  readonly backLabel: string
  readonly clearFacetLabel: string
  readonly doneLabel: string
  readonly clearSheetCloseButton: boolean
  readonly canClear: boolean
  readonly onClear?: (() => void) | undefined
  readonly onBack: () => void
  readonly backButtonRef: RefObject<HTMLButtonElement | null>
  readonly resolveClearFocusFallback: () => HTMLElement | null
  readonly contentRef?: Ref<HTMLDivElement> | undefined
  readonly contentClassName?: string | undefined
  readonly contentAriaLabel?: string | undefined
  readonly contentAriaLabelledBy?: string | undefined
  readonly contentRender?: HubFacetShellProps["contentRender"]
  readonly contentProps?: HubFacetShellProps["contentProps"]
  readonly children: ReactNode
}

function SheetHubFacetPanel({
  name,
  title,
  headingId,
  backLabel,
  clearFacetLabel,
  doneLabel,
  clearSheetCloseButton,
  canClear,
  onClear,
  onBack,
  backButtonRef,
  resolveClearFocusFallback,
  contentRef,
  contentClassName,
  contentAriaLabel,
  contentAriaLabelledBy,
  contentRender,
  contentProps,
  children,
}: SheetHubFacetPanelProps) {
  const resolvedAriaLabelledBy =
    contentAriaLabelledBy ??
    (contentAriaLabel === undefined ? headingId : undefined)
  const panelChildren = (
    <>
      <DrilldownSubHeader
        surface="sheet"
        title={title}
        titleId={headingId}
        backLabel={backLabel}
        onBack={onBack}
        // Keep `backButtonRef` local so `useTouchSafeInitialFocus` owns initial focus.
        backButtonRef={backButtonRef}
        clearSheetCloseButton={clearSheetCloseButton}
        data-filters-part="facet-header"
        trailingActions={
          <HubFacetTrailingActions
            surface="sheet"
            canClear={canClear}
            onClear={onClear}
            onClearFocusFallback={resolveClearFocusFallback}
            clearFacetLabel={clearFacetLabel}
            doneLabel={doneLabel}
            onDone={onBack}
          />
        }
      />
      <div
        data-slot="systheme-filters-facet-body"
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        {children}
      </div>
    </>
  )

  return useRender({
    defaultTagName: "div",
    render: contentRender,
    ref: contentRef,
    state: SHEET_FACET_PANEL_RENDER_STATE,
    props: {
      "data-slot": "systheme-filters-facet-content",
      "data-filters-part": "facet-content",
      "data-facet": name,
      "data-surface": "sheet",
      ...mergeProps<"div">(contentProps, {
        role: "region",
        ...(contentAriaLabel !== undefined
          ? { "aria-label": contentAriaLabel }
          : {}),
        ...(resolvedAriaLabelledBy !== undefined
          ? { "aria-labelledby": resolvedAriaLabelledBy }
          : {}),
        className: cn(
          "flex min-h-0 flex-1 flex-col transition duration-150 ease-out starting:translate-x-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-x-0",
          contentClassName,
        ),
        children: panelChildren,
      }),
    },
  })
}

function SheetHubFacetShell({
  name,
  title,
  icon,
  activeCount,
  summary,
  disabled = false,
  canClear = false,
  onClear,
  initialFocusTargetRef,
  initialFocus,
  contentRef,
  contentClassName,
  contentAriaLabel,
  contentAriaLabelledBy,
  contentRender,
  contentProps,
  children,
}: HubFacetShellProps) {
  const drilldownStore = useOptionalDrilldownStore()
  const selectSheetState = useCallback(
    (state: ResponsiveFiltersState): SheetFacetShellSnapshot => ({
      isSheetOpen: state.surface === "sheet" && state.open,
      isStoreActive:
        drilldownStore === null &&
        state.surface === "sheet" &&
        state.open &&
        state.activeFacet === name,
    }),
    [drilldownStore, name],
  )
  const { isSheetOpen, isStoreActive } = useResponsiveFiltersSelector(
    selectSheetState,
    areSheetFacetSnapshotsEqual,
  )
  const selectDrilldownSlice = useCallback(
    (snapshot: DrilldownSnapshot): SheetDrilldownSnapshot => {
      const isDrilldownActive = snapshot.activeId === name
      return {
        isDrilldownActive,
        slotElement: isDrilldownActive ? snapshot.slotElement : null,
      }
    },
    [name],
  )
  const { isDrilldownActive, slotElement } = useDrilldownSelector(
    selectDrilldownSlice,
    areSheetDrilldownSnapshotsEqual,
  )
  const { openFacet, closeFacet } = useResponsiveFiltersActions()
  const internal = useSysthemeFiltersInternal()
  const { registerMountedFacet } = internal
  const contentMeta = use(SysthemeFiltersContentMetaContext)
  const headingId = useId()

  useIsomorphicLayoutEffect(
    () => registerMountedFacet(name),
    [name, registerMountedFacet],
  )

  const isRawActive =
    isSheetOpen && (drilldownStore !== null ? isDrilldownActive : isStoreActive)
  const isActive = !disabled && isRawActive
  const isPanelMounted = isActive && slotElement !== null

  useIsomorphicLayoutEffect(() => {
    if (!disabled || !isRawActive) {
      return
    }
    if (
      drilldownStore !== null &&
      drilldownStore.getSnapshot().activeId === name
    ) {
      drilldownStore.actions.pop()
      return
    }
    closeFacet()
  }, [closeFacet, disabled, drilldownStore, isRawActive, name])

  const rowButtonRef = useRef<HTMLButtonElement | null>(null)
  const backButtonRef = useRef<HTMLButtonElement | null>(null)
  const prevPanelMountedRef = useRef<boolean>(false)
  const rowInteractionTypeRef = useRef<PickerInteractionType>("")
  const initialFocusTargetHolderRef = useRef(initialFocusTargetRef)
  const initialFocusHolderRef = useRef(initialFocus)

  const setDrilldownTrigger = drilldownStore?.meta.setTriggerElement

  const attachDrilldownTrigger = useCallback(
    (node: HTMLButtonElement | null) => {
      setDrilldownTrigger?.(name, node)
    },
    [name, setDrilldownTrigger],
  )

  const mergedRowButtonRef = useMergedRefs(rowButtonRef, attachDrilldownTrigger)

  useIsomorphicLayoutEffect(() => {
    initialFocusTargetHolderRef.current = initialFocusTargetRef
    initialFocusHolderRef.current = initialFocus
  }, [initialFocus, initialFocusTargetRef])

  useIsomorphicLayoutEffect(() => {
    const wasPanelMounted = prevPanelMountedRef.current
    prevPanelMountedRef.current = isPanelMounted

    if (isPanelMounted && !wasPanelMounted) {
      const interactionType = rowInteractionTypeRef.current
      rowInteractionTypeRef.current = ""
      const explicitInitialFocus = initialFocusHolderRef.current
      const resolveDefaultFocus = createTouchSafeInitialFocus(
        () => resolveTargetElement(initialFocusTargetHolderRef.current),
        backButtonRef,
      )
      let target: HTMLElement | null = null
      if (explicitInitialFocus === false) {
        target = null
      } else if (typeof explicitInitialFocus === "function") {
        const result = explicitInitialFocus(interactionType)
        if (result instanceof HTMLElement) {
          target = result
        } else if (result === true || result === undefined) {
          const fallback = resolveDefaultFocus(interactionType)
          target = fallback instanceof HTMLElement ? fallback : null
        }
      } else if (
        explicitInitialFocus !== undefined &&
        explicitInitialFocus !== true
      ) {
        target = explicitInitialFocus.current
      } else {
        const fallback = resolveDefaultFocus(interactionType)
        target = fallback instanceof HTMLElement ? fallback : null
      }
      if (target !== null && target.isConnected) {
        target.focus()
      }
      return
    }

    if (
      wasPanelMounted &&
      !isPanelMounted &&
      isSheetOpen &&
      (drilldownStore === null || drilldownStore.getSnapshot().depth === 0)
    ) {
      const triggerEl = rowButtonRef.current
      if (
        triggerEl !== null &&
        triggerEl.isConnected &&
        document.activeElement !== triggerEl
      ) {
        triggerEl.focus()
      }
    }
  }, [drilldownStore, isPanelMounted, isSheetOpen])

  const resolveClearFocusFallback = useCallback(
    () =>
      resolveTargetElement(initialFocusTargetHolderRef.current) ??
      backButtonRef.current,
    [],
  )

  const handleRowPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "touch") {
      rowInteractionTypeRef.current = "touch"
    } else if (event.pointerType === "pen") {
      rowInteractionTypeRef.current = "pen"
    } else {
      rowInteractionTypeRef.current = "mouse"
    }
  }

  const handleRowKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      rowInteractionTypeRef.current = "keyboard"
    }
  }

  const handleRowClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) {
      return
    }
    const label =
      typeof title === "string" && title.length > 0
        ? title
        : (event.currentTarget.textContent?.trim() ?? name)

    if (drilldownStore !== null) {
      drilldownStore.actions.push({
        id: name,
        title: label,
        triggerElement: event.currentTarget,
      })
      return
    }
    openFacet(name)
  }

  const handleBack = () => {
    if (drilldownStore !== null && drilldownStore.getSnapshot().depth > 0) {
      drilldownStore.actions.pop()
      return
    }
    closeFacet()
  }

  return (
    <>
      <HubFacetTriggerRow
        surface="sheet"
        name={name}
        icon={icon}
        title={title}
        summary={summary}
        activeCount={activeCount}
        disabled={disabled}
        isActive={isActive}
        buttonRef={mergedRowButtonRef}
        onPointerDown={handleRowPointerDown}
        onKeyDown={handleRowKeyDown}
        onClick={handleRowClick}
      />

      {isPanelMounted
        ? createPortal(
            <SheetHubFacetPanel
              name={name}
              title={title}
              headingId={headingId}
              backLabel={internal.backLabel}
              clearFacetLabel={internal.clearFacetLabel}
              doneLabel={internal.doneLabel}
              clearSheetCloseButton={contentMeta.showCloseButton}
              canClear={canClear}
              onClear={onClear}
              onBack={handleBack}
              backButtonRef={backButtonRef}
              resolveClearFocusFallback={resolveClearFocusFallback}
              contentRef={contentRef}
              contentClassName={contentClassName}
              contentAriaLabel={contentAriaLabel}
              contentAriaLabelledBy={contentAriaLabelledBy}
              contentRender={contentRender}
              contentProps={contentProps}
            >
              {children}
            </SheetHubFacetPanel>,
            slotElement,
          )
        : null}
    </>
  )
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

export interface SysthemeFiltersProps<
  TFilters extends FilterRecord = FilterRecord,
  TBreakpoint extends string = Breakpoint,
> {
  readonly value?: TFilters | undefined
  readonly defaultValue?: TFilters | undefined
  readonly resetValue?: TFilters | undefined
  readonly emptyValue?: TFilters | undefined
  readonly onValueChange?: ((value: TFilters) => void) | undefined
  readonly responsive?: ResponsiveOverlayInput<"bar", TBreakpoint> | undefined
  readonly commitMode?: SelectionCommitInput | undefined
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly countMode?: CountActiveFiltersOptions["mode"] | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: SysthemeFiltersChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<SysthemeFiltersActions | null> | undefined
  readonly modal?: ResponsiveModalProp<"drawer" | "sheet"> | undefined
  readonly drawerProps?: SysthemeFiltersDrawerProps | undefined
  readonly sheetProps?: SysthemeFiltersSheetProps | undefined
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

/**
 * State-agnostic multi-facet filter hub (`"bar" | "drawer" | "sheet"`):
 * - Lifts combined `TFilters` state into one root `useSelectionCommit<TFilters>`
 *   (`commitMode` defaulting to `{ native: "immediate", drawer: "staged", sheet: "staged" }`).
 * - Mounts `ResponsiveFiltersProvider` backed by `createResponsiveFiltersStore`
 *   so toggling Filter A re-renders ONLY Filter A's slice (zero O(N) sibling
 *   re-renders).
 * - Adapts seamlessly between inline `"bar"` popovers, React-tree-nested Base UI
 *   `<Drawer>` sub-panels, and single-portal `<Sheet>` drill-down via Tier 1
 *   `DrilldownProvider` (zero `motion/react`).
 */
export function SysthemeFilters<
  TFilters extends FilterRecord = FilterRecord,
  TBreakpoint extends string = Breakpoint,
>({
  value: valueProp,
  defaultValue: defaultValueProp,
  resetValue: resetValueProp,
  emptyValue: emptyValueProp,
  onValueChange,
  responsive,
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
}: SysthemeFiltersProps<TFilters, TBreakpoint>) {
  const drilldownController = useDrilldownController()
  const { onOverlayOpenChange, bindCommitOpenChange } =
    useSelectionCommitOpenChangeBridge<SysthemeFiltersChangeEventDetails>({
      onOpenChange,
    })

  const effectiveModal = useMemo(
    () => resolveForcedNativeNonModal(modal, "bar"),
    [modal],
  )
  const isOpenControlled = open !== undefined

  const controller = useResponsiveOverlayController<
    ResponsiveFiltersSurface,
    SysthemeFiltersChangeEventDetails,
    unknown,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "bar",
    open,
    defaultOpen,
    onOpenChange: onOverlayOpenChange,
    modal: effectiveModal,
    defaultModal: DEFAULT_FILTERS_MODAL,
    drawerSnapPoints: drawerProps,
    componentName: "SysthemeFilters",
    actionsRef,
  })

  const {
    resolved,
    open: controllerOpen,
    onOpenChange: handleControllerOpenChange,
  } = controller
  const { close: closeOverlay, setOpen: setOverlayOpen } =
    controller.contextValue.actions
  const surface: ResponsiveFiltersSurface = resolved.surface
  const edge: EdgeDirection | undefined =
    "edge" in resolved ? resolved.edge : undefined

  const resetDrilldownOnFacetUnmount = useCallback(() => {
    drilldownController.reset(undefined, { notify: false })
  }, [drilldownController])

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

  const requestClose = useCallback(() => {
    if (closeOverlay() !== false && !isOpenControlled) {
      applyActiveFacet(null)
      drilldownController.reset()
    }
  }, [applyActiveFacet, closeOverlay, drilldownController, isOpenControlled])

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
    (nextOpen: boolean, details: SysthemeFiltersChangeEventDetails) => {
      if (
        !nextOpen &&
        details.reason === "escape-key" &&
        isImeDismissEvent(details.event)
      ) {
        details.cancel()
        return
      }
      handleControllerOpenChange(nextOpen, details)
      if (!isOpenControlled && !details.isCanceled && !nextOpen) {
        applyActiveFacet(null)
      }
    },
    [applyActiveFacet, handleControllerOpenChange, isOpenControlled],
  )

  const handleSheetOpenChange = useCallback(
    (nextOpen: boolean, details: DialogPrimitive.Root.ChangeEventDetails) => {
      if (
        !nextOpen &&
        details.reason === "escape-key" &&
        isImeDismissEvent(details.event)
      ) {
        details.cancel()
        return
      }
      drilldownController.handleSheetOpenChange(
        nextOpen,
        details,
        handleRootOpenChange,
        { isOpenControlled },
      )
    },
    [drilldownController, handleRootOpenChange, isOpenControlled],
  )

  const openFacet = useCallback(
    (name: string) => {
      if (surface === "bar") {
        return
      }
      if (!controllerOpenRef.current && setOverlayOpen(true) === false) {
        return
      }
      applyActiveFacet({ surface, facetId: name })
    },
    [applyActiveFacet, setOverlayOpen, surface],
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
    surface === "sheet" ? SheetHubFacetShell : DrawerHubFacetShell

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

  const internalContextValue = useMemo<SysthemeFiltersInternalContextValue>(
    () => ({
      backLabel,
      doneLabel,
      clearFacetLabel,
      showSwipeHandle: drawerProps?.showSwipeHandle,
      drawerModal: controller.modal,
      drawerDisablePointerDismissal: drawerProps?.disablePointerDismissal,
      drilldownController,
      handleSheetRootSectionChange: onSheetRootSectionChange,
      registerTitle,
      registerMountedFacet,
    }),
    [
      backLabel,
      clearFacetLabel,
      controller.modal,
      doneLabel,
      drawerProps?.disablePointerDismissal,
      drawerProps?.showSwipeHandle,
      drilldownController,
      onSheetRootSectionChange,
      registerMountedFacet,
      registerTitle,
    ],
  )

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <SelectionCommitProvider value={selectionCommit.contextValue}>
        <ResponsiveFiltersProvider
          value={hubContextValue}
          store={filtersStore}
          sliceConstraints={sliceConstraints}
        >
          <SysthemeFiltersInternalContext value={internalContextValue}>
            <SysthemeFiltersTitlePresenceContext value={hasTitle}>
              {resolved.surface === "bar" ? (
                children
              ) : (
                <ResponsiveAdaptedOverlayRoot
                  surface={resolved.surface}
                  open={controllerOpen}
                  modal={controller.modal}
                  swipeDirection={
                    resolved.surface === "drawer"
                      ? resolved.swipeDirection
                      : "down"
                  }
                  showSwipeHandle={drawerProps?.showSwipeHandle}
                  drawerDisablePointerDismissal={
                    drawerProps?.disablePointerDismissal
                  }
                  sheetDisablePointerDismissal={
                    sheetProps?.disablePointerDismissal
                  }
                  onDrawerOpenChange={handleRootOpenChange}
                  onSheetOpenChange={handleSheetOpenChange}
                  onOpenChangeComplete={onOpenChangeComplete}
                  actionsRef={controller.actionsRef}
                  snapPointsProps={controller.snapPointsProps}
                >
                  {children}
                </ResponsiveAdaptedOverlayRoot>
              )}
            </SysthemeFiltersTitlePresenceContext>
          </SysthemeFiltersInternalContext>
        </ResponsiveFiltersProvider>
      </SelectionCommitProvider>
    </ResponsiveOverlayProvider>
  )
}

Object.defineProperty(SysthemeFilters, FILTER_HUB_BOUNDARY, {
  value: true,
})
