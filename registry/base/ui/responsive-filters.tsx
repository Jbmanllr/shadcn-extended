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
  type ComponentProps,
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
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { ChevronRightIcon, ListFilterIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  ActionSheetDrilldownProvider,
  ActionSheetSubHeader,
  useActionSheetDrilldownController,
  useNestedDrawerFinalFocus,
  useOptionalActionSheetDrilldown,
  useSafeDrilldownReset,
  type ActionSheetDrilldownController,
} from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveDrawerContentShell,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  useTitleRegistry,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
  ResponsivePickerFrame,
  ResponsivePickerScrollBody,
  createTouchSafeInitialFocus,
  useTouchSafeInitialFocus,
  type PickerInitialFocusTarget,
  type PickerInteractionType,
} from "@/components/ui/responsive-picker-frame"
import {
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitFooter,
  SelectionCommitProvider,
  SelectionCommitReset,
  useSelectionCommit,
  type SelectionCommitActionButtonProps,
  type SelectionCommitContextValue,
  type SelectionCommitFooterProps,
  type SelectionCommitInput,
  type SelectionCommitOpenChangeDetails,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  toDrawerSwipeDirection,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  ResponsiveFilterSliceItemProvider,
  ResponsiveFiltersProvider,
  areFilterRecordsEqual,
  countActiveFilters,
  countFilterSlice,
  createFacetItems,
  createResponsiveFiltersStore,
  deriveEmptyFilters,
  resolveSliceEmptyValue,
  useResponsiveFilterSlice,
  useResponsiveFilters,
  useResponsiveFiltersActions,
  useResponsiveFiltersMeta,
  useResponsiveFiltersSelector,
  type CountActiveFiltersOptions,
  type FilterRecord,
  type HubFacetShellProps,
  type ResponsiveFiltersContextValue,
  type ResponsiveFiltersMeta,
  type ResponsiveFiltersState,
  type ResponsiveFiltersStore,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"

export {
  areFilterRecordsEqual,
  countActiveFilters,
  countFilterSlice,
  createFacetItems,
  useResponsiveFilterSlice,
  useResponsiveFilters,
  type CountActiveFiltersOptions,
  type FilterRecord,
  type ResponsiveFiltersContextValue,
  type ResponsiveFiltersSurface,
}

export type ResponsiveFiltersChangeEventDetails =
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | ResponsiveOverlayChangeEventDetails

export type ResponsiveFiltersActions = ResponsiveOverlayPrimitiveActions

export type ResponsiveFiltersDrawerProps = ResponsiveDrawerOptions

export type ResponsiveFiltersSheetProps = ResponsiveSheetOptions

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
    className="size-4 shrink-0 text-muted-foreground"
  />
)

const LIST_FILTER_ICON = (
  <ListFilterIcon aria-hidden="true" data-icon="inline-start" />
)

const HUB_FACET_TRIGGER_ROW_CLASS =
  "flex min-h-11 w-full cursor-default items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-popover-foreground transition-colors outline-none select-none hover:bg-accent hover:text-accent-foreground focus-visible:border-ring focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-accent/80"

const HUB_FACET_HEADER_ACTION_CLASS =
  "relative shrink-0 px-2.5 after:absolute after:-inset-1.5"

interface ActiveFacetEntry {
  readonly surface: ResponsiveFiltersSurface
  readonly facetId: string
}

interface ResponsiveFiltersInternalContextValue {
  readonly countMode: CountActiveFiltersOptions["mode"]
  readonly backLabel: string
  readonly doneLabel: string
  readonly clearFacetLabel: string
  readonly showSwipeHandle: boolean | undefined
  readonly drilldownController: ActionSheetDrilldownController
  readonly handleSheetRootSectionChange: (sectionId: string | null) => void
  readonly registerTitle: (id?: string) => () => void
}

const ResponsiveFiltersInternalContext =
  createContext<ResponsiveFiltersInternalContextValue | null>(null)

const ResponsiveFiltersTitlePresenceContext = createContext<boolean>(false)

interface ResponsiveFiltersContentMetaValue {
  readonly showCloseButton: boolean
}

const DEFAULT_CONTENT_META: ResponsiveFiltersContentMetaValue = Object.freeze({
  showCloseButton: true,
})

const ResponsiveFiltersContentMetaContext =
  createContext<ResponsiveFiltersContentMetaValue>(DEFAULT_CONTENT_META)

function useResponsiveFiltersInternal(): ResponsiveFiltersInternalContextValue {
  const ctx = use(ResponsiveFiltersInternalContext)
  if (ctx === null) {
    throw new Error(
      "ResponsiveFilters sub-components must be used within <ResponsiveFilters>.",
    )
  }
  return ctx
}

function isUpdater<T>(next: T | ((prev: T) => T)): next is (prev: T) => T {
  return typeof next === "function"
}

function getFilterShapeSignature(source: FilterRecord | undefined): string {
  if (source === undefined) {
    return ""
  }
  const parts: string[] = []
  for (const [key, entry] of Object.entries(source)) {
    let kind: string
    if (Array.isArray(entry)) {
      kind = "arr"
    } else if (entry instanceof Set) {
      kind = "set"
    } else if (entry === null) {
      kind = "null"
    } else if (entry instanceof Date) {
      kind = "date"
    } else if (typeof entry === "object") {
      const subKeys = Object.keys(entry)
      const isRange =
        subKeys.length > 0 && subKeys.every((k) => k === "from" || k === "to")
      kind = isRange ? "range" : "obj"
    } else {
      kind = typeof entry
    }
    parts.push(`${key}:${kind}`)
  }
  return parts.join("|")
}

function resolveTargetElement(
  target: PickerInitialFocusTarget | undefined,
): HTMLElement | null {
  if (target === undefined) {
    return null
  }
  return typeof target === "function" ? target() : target.current
}

// ---------------------------------------------------------------------------
// Shared Hub Facet Chrome (Trigger Row, Sub-Header Trailing Actions, Shells)
// ---------------------------------------------------------------------------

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
          className="flex size-4 shrink-0 items-center justify-center text-muted-foreground [&_svg:not([class*='size-'])]:size-4"
        >
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-foreground">{title}</span>
        {summary ? (
          <span
            data-slot="responsive-filters-facet-summary"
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
          className="ml-auto shrink-0 rounded-sm font-normal tabular-nums"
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
  readonly isActive?: boolean | undefined
  readonly buttonRef: Ref<HTMLButtonElement>
  readonly onPointerDown?:
    ((event: PointerEvent<HTMLButtonElement>) => void) | undefined
  readonly onKeyDown?:
    ((event: KeyboardEvent<HTMLButtonElement>) => void) | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
}

function SheetFacetTriggerRow({
  name,
  icon,
  title,
  summary,
  activeCount,
  isActive = false,
  buttonRef,
  onPointerDown,
  onKeyDown,
  onClick,
}: Omit<HubFacetTriggerRowProps, "surface">) {
  const rowContent = (
    <FacetTriggerRowContent
      icon={icon}
      title={title}
      summary={summary}
      activeCount={activeCount}
    />
  )

  return useRender<Record<string, never>, HTMLButtonElement>({
    defaultTagName: "button",
    ref: buttonRef,
    props: {
      type: "button",
      "data-slot": "responsive-filters-facet-trigger",
      "data-facet": name,
      "data-surface": "sheet",
      "data-active": activeCount > 0 ? "" : undefined,
      "aria-expanded": isActive,
      onPointerDown,
      onKeyDown,
      onClick,
      className: HUB_FACET_TRIGGER_ROW_CLASS,
      children: rowContent,
    },
  })
}

function HubFacetTriggerRow({
  surface,
  name,
  icon,
  title,
  summary,
  activeCount,
  isActive = false,
  buttonRef,
  onPointerDown,
  onKeyDown,
  onClick,
}: HubFacetTriggerRowProps) {
  if (surface === "drawer") {
    return (
      <DrawerTrigger
        ref={buttonRef}
        type="button"
        data-slot="responsive-filters-facet-trigger"
        data-facet={name}
        data-surface="drawer"
        data-active={activeCount > 0 ? "" : undefined}
        className={HUB_FACET_TRIGGER_ROW_CLASS}
      >
        <FacetTriggerRowContent
          icon={icon}
          title={title}
          summary={summary}
          activeCount={activeCount}
        />
      </DrawerTrigger>
    )
  }

  return (
    <SheetFacetTriggerRow
      name={name}
      icon={icon}
      title={title}
      summary={summary}
      activeCount={activeCount}
      isActive={isActive}
      buttonRef={buttonRef}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onClick={onClick}
    />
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
          render={
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className={HUB_FACET_HEADER_ACTION_CLASS}
            />
          }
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
 * and shared `ActionSheetSubHeader` with persistent Clear / Done controls).
 */
function DrawerHubFacetShell({
  name,
  title,
  icon,
  activeCount,
  summary,
  canClear = false,
  onClear,
  initialFocusTargetRef,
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
  const { isOpen, hubOpen, edge } = useResponsiveFiltersSelector(
    selectDrawerState,
    areDrawerFacetSnapshotsEqual,
  )
  const { openFacet, closeFacet } = useResponsiveFiltersActions()
  const internal = useResponsiveFiltersInternal()

  const rowButtonRef = useRef<HTMLButtonElement | null>(null)
  const backButtonRef = useRef<HTMLButtonElement | null>(null)
  const nestedPopupRef = useRef<HTMLDivElement | null>(null)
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
    (nextOpen: boolean) => {
      if (nextOpen) {
        openFacet(name)
      } else if (isOpenRef.current) {
        closeFacet()
      }
    },
    [closeFacet, name, openFacet],
  )

  const accessibleFacetLabel =
    typeof title === "string" && title.length > 0 ? title : name || "Filter"

  return (
    <Drawer
      open={isOpen}
      onOpenChange={handleNestedOpenChange}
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
        buttonRef={rowButtonRef}
      />

      <ResponsiveDrawerContentShell
        ref={nestedPopupRef}
        edge={edge}
        open={isOpen}
        initialFocus={nestedInitialFocus}
        finalFocus={nestedFinalFocus}
        componentName="ResponsiveFiltersFacet"
        innerDataSlot="responsive-filters-facet-inner"
        innerClassName="data-[edge=bottom]:pb-0"
        data-filters-part="facet-content"
        data-facet={name}
        aria-label={accessibleFacetLabel}
        className="gap-0 overflow-hidden p-0"
      >
        <ActionSheetSubHeader
          surface="drawer"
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
          data-slot="responsive-filters-facet-body"
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          {children}
        </div>
      </ResponsiveDrawerContentShell>
    </Drawer>
  )
}

interface SheetFacetShellSnapshot {
  readonly isActive: boolean
  readonly isSheetRootOpen: boolean
}

function areSheetFacetSnapshotsEqual(
  a: SheetFacetShellSnapshot,
  b: SheetFacetShellSnapshot,
): boolean {
  return a.isActive === b.isActive && a.isSheetRootOpen === b.isSheetRootOpen
}

/**
 * Single-portal Sheet facet shell consuming Tier 1 `ActionSheetDrilldownProvider`
 * (zero nested Sheets, zero double backdrops, zero `motion/react`):
 * - Portals active facet content (`role="region"` + `aria-labelledby` bound to
 *   `ActionSheetSubHeader`'s `<h3>`) into the internal drill-down slot.
 * - Gates initial focus activation on `isPanelMounted = isActive && slotElement !== null`
 *   so opening a closed Sheet directly to a facet focuses cleanly without racing.
 * - Coordinates Back button & trigger elements with `ActionSheetDrilldownProvider`.
 */
function SheetHubFacetShell({
  name,
  title,
  icon,
  activeCount,
  summary,
  canClear = false,
  onClear,
  initialFocusTargetRef,
  children,
}: HubFacetShellProps) {
  const selectSheetState = useCallback(
    (state: ResponsiveFiltersState): SheetFacetShellSnapshot => ({
      isActive:
        state.surface === "sheet" && state.open && state.activeFacet === name,
      isSheetRootOpen:
        state.surface === "sheet" && state.open && state.activeFacet === null,
    }),
    [name],
  )
  const { isActive, isSheetRootOpen } = useResponsiveFiltersSelector(
    selectSheetState,
    areSheetFacetSnapshotsEqual,
  )
  const { openFacet, closeFacet } = useResponsiveFiltersActions()
  const internal = useResponsiveFiltersInternal()
  const contentMeta = use(ResponsiveFiltersContentMetaContext)
  const drilldown = useOptionalActionSheetDrilldown()
  const headingId = useId()

  const slotElement = drilldown?.meta.slotElement ?? null
  const isPanelMounted = isActive && slotElement !== null

  const rowButtonRef = useRef<HTMLButtonElement | null>(null)
  const backButtonRef = useRef<HTMLButtonElement | null>(null)
  const prevPanelMountedRef = useRef<boolean>(false)
  const rowInteractionTypeRef = useRef<PickerInteractionType>("")
  const initialFocusTargetHolderRef = useRef(initialFocusTargetRef)

  const setDrilldownTrigger = drilldown?.meta.setTriggerElement
  const setDrilldownBackButton = drilldown?.meta.setBackButtonElement

  const attachDrilldownTrigger = useCallback(
    (node: HTMLButtonElement | null) => {
      setDrilldownTrigger?.(name, node)
    },
    [name, setDrilldownTrigger],
  )
  const attachDrilldownBackButton = useCallback(
    (node: HTMLButtonElement | null) => {
      setDrilldownBackButton?.(name, node)
    },
    [name, setDrilldownBackButton],
  )

  const mergedRowButtonRef = useMergedRefs(rowButtonRef, attachDrilldownTrigger)
  const mergedBackButtonRef = useMergedRefs(
    backButtonRef,
    attachDrilldownBackButton,
  )

  useIsomorphicLayoutEffect(() => {
    initialFocusTargetHolderRef.current = initialFocusTargetRef
  }, [initialFocusTargetRef])

  useIsomorphicLayoutEffect(() => {
    const wasPanelMounted = prevPanelMountedRef.current
    prevPanelMountedRef.current = isPanelMounted

    if (isPanelMounted && !wasPanelMounted) {
      const interactionType = rowInteractionTypeRef.current
      rowInteractionTypeRef.current = ""
      const resolveFocus = createTouchSafeInitialFocus(
        () => resolveTargetElement(initialFocusTargetHolderRef.current),
        backButtonRef,
      )
      const target = resolveFocus(interactionType)
      if (target instanceof HTMLElement && target.isConnected) {
        target.focus()
      }
      return
    }

    if (wasPanelMounted && !isPanelMounted && isSheetRootOpen) {
      const triggerEl = rowButtonRef.current
      if (
        triggerEl !== null &&
        triggerEl.isConnected &&
        document.activeElement !== triggerEl
      ) {
        triggerEl.focus()
      }
    }
  }, [isPanelMounted, isSheetRootOpen])

  const resolveClearFocusFallback = useCallback(
    () =>
      resolveTargetElement(initialFocusTargetHolderRef.current) ??
      backButtonRef.current,
    [],
  )

  const handleRowPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    const type: PickerInteractionType =
      event.pointerType === "touch"
        ? "touch"
        : event.pointerType === "pen"
          ? "pen"
          : "mouse"
    rowInteractionTypeRef.current = type
  }

  const handleRowKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      rowInteractionTypeRef.current = "keyboard"
    }
  }

  const handleRowClick = (event: MouseEvent<HTMLButtonElement>) => {
    const label =
      typeof title === "string" && title.length > 0
        ? title
        : (event.currentTarget.textContent?.trim() ?? name)

    if (drilldown !== null) {
      drilldown.actions.push({
        id: name,
        title: label,
        triggerElement: event.currentTarget,
      })
      return
    }
    openFacet(name)
  }

  const handleBack = () => {
    if (drilldown !== null && drilldown.state.depth > 0) {
      drilldown.actions.pop()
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
        isActive={isActive}
        buttonRef={mergedRowButtonRef}
        onPointerDown={handleRowPointerDown}
        onKeyDown={handleRowKeyDown}
        onClick={handleRowClick}
      />

      {isPanelMounted
        ? createPortal(
            <div
              role="region"
              aria-labelledby={headingId}
              data-slot="responsive-filters-facet-content"
              data-filters-part="facet-content"
              data-facet={name}
              data-surface="sheet"
              className="flex min-h-0 flex-1 flex-col transition duration-150 ease-out starting:translate-x-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-x-0"
            >
              <ActionSheetSubHeader
                surface="sheet"
                title={title}
                titleId={headingId}
                backLabel={internal.backLabel}
                onBack={handleBack}
                backButtonRef={mergedBackButtonRef}
                clearSheetCloseButton={contentMeta.showCloseButton}
                data-filters-part="facet-header"
                trailingActions={
                  <HubFacetTrailingActions
                    surface="sheet"
                    canClear={canClear}
                    onClear={onClear}
                    onClearFocusFallback={resolveClearFocusFallback}
                    clearFacetLabel={internal.clearFacetLabel}
                    doneLabel={internal.doneLabel}
                    onDone={handleBack}
                  />
                }
              />
              <div
                data-slot="responsive-filters-facet-body"
                className="flex min-h-0 flex-1 flex-col overflow-hidden"
              >
                {children}
              </div>
            </div>,
            slotElement,
          )
        : null}
    </>
  )
}

// ---------------------------------------------------------------------------
// ResponsiveFilters Root
// ---------------------------------------------------------------------------

export interface ResponsiveFiltersProps<
  TFilters extends FilterRecord = FilterRecord,
  TBreakpoint extends string = Breakpoint,
> {
  readonly value?: TFilters | undefined
  readonly defaultValue?: TFilters | undefined
  readonly emptyValue?: TFilters | undefined
  readonly onValueChange?: ((value: TFilters) => void) | undefined
  readonly responsive?: ResponsiveOverlayInput<"bar", TBreakpoint> | undefined
  readonly commitMode?: SelectionCommitInput | undefined
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly countMode?: CountActiveFiltersOptions["mode"] | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveFiltersChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<ResponsiveFiltersActions | null> | undefined
  readonly modal?: ResponsiveModalProp<ResponsiveFiltersSurface> | undefined
  readonly drawerProps?: ResponsiveFiltersDrawerProps | undefined
  readonly sheetProps?: ResponsiveFiltersSheetProps | undefined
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
 *   `ActionSheetDrilldownProvider` (zero `motion/react`).
 */
export function ResponsiveFilters<
  TFilters extends FilterRecord = FilterRecord,
  TBreakpoint extends string = Breakpoint,
>({
  value: valueProp,
  defaultValue: defaultValueProp,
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
}: ResponsiveFiltersProps<TFilters, TBreakpoint>) {
  const drilldownController = useActionSheetDrilldownController()

  const controller = useResponsiveOverlayController<
    ResponsiveFiltersSurface,
    ResponsiveFiltersChangeEventDetails,
    unknown,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "bar",
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: DEFAULT_FILTERS_MODAL,
    drawerSnapPoints: drawerProps,
    componentName: "ResponsiveFilters",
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

  useSafeDrilldownReset(drilldownController, surface)

  // Track `{ surface, facetId }` so live Surface swaps reset open sub-panels
  // synchronously during render while keeping root open state and Staged Draft
  // intact, and notify `onActiveFacetChange?.(null)` cleanly post-commit.
  const [activeFacetEntry, setActiveFacetEntry] =
    useState<ActiveFacetEntry | null>(null)

  if (activeFacetEntry !== null && activeFacetEntry.surface !== surface) {
    setActiveFacetEntry(null)
  }

  const activeFacet: string | null =
    activeFacetEntry !== null && activeFacetEntry.surface === surface
      ? activeFacetEntry.facetId
      : null

  const controllerOpenRef = useRef(controllerOpen)

  useIsomorphicLayoutEffect(() => {
    controllerOpenRef.current = controllerOpen
  }, [controllerOpen])

  const notifySurfaceSwapFacetReset = useEffectEvent(() => {
    onActiveFacetChange?.(null)
  })

  const prevSurfaceFacetRef = useRef<{
    readonly surface: ResponsiveFiltersSurface
    readonly facet: string | null
  }>({ surface, facet: activeFacet })

  useEffect(() => {
    const prev = prevSurfaceFacetRef.current
    prevSurfaceFacetRef.current = { surface, facet: activeFacet }
    if (
      prev.surface !== surface &&
      prev.facet !== null &&
      activeFacet === null
    ) {
      notifySurfaceSwapFacetReset()
    }
  }, [activeFacet, surface])

  const { hasMountedTitle: hasTitle, registerTitle } = useTitleRegistry()

  // Stabilize derived empty filters on the filter record's key+shape signature
  // rather than re-allocating on every controlled `valueProp` update.
  const shapeSource =
    emptyValueProp === undefined ? (valueProp ?? defaultValueProp) : undefined
  const shapeSignature = getFilterShapeSignature(shapeSource)
  const [derivedEmptyCache, setDerivedEmptyCache] = useState<{
    readonly signature: string
    readonly value: Record<string, unknown>
  }>(() => ({
    signature: shapeSignature,
    value: deriveEmptyFilters(shapeSource),
  }))

  if (
    emptyValueProp === undefined &&
    derivedEmptyCache.signature !== shapeSignature
  ) {
    setDerivedEmptyCache({
      signature: shapeSignature,
      value: deriveEmptyFilters(shapeSource),
    })
  }

  const resolvedEmptyValue = (
    emptyValueProp !== undefined ? emptyValueProp : derivedEmptyCache.value
  ) as TFilters

  const resolvedEmptyValueRef = useRef<TFilters>(resolvedEmptyValue)
  useIsomorphicLayoutEffect(() => {
    resolvedEmptyValueRef.current = resolvedEmptyValue
  }, [resolvedEmptyValue])

  const isFiltersEmpty = useCallback(
    (filters: TFilters) => countActiveFilters(filters) === 0,
    [],
  )

  const requestClose = useCallback(() => {
    setActiveFacetEntry(null)
    onActiveFacetChange?.(null)
    drilldownController.reset()
    closeOverlay()
  }, [closeOverlay, drilldownController, onActiveFacetChange])

  const selectionCommit = useSelectionCommit<TFilters>({
    value: valueProp,
    defaultValue: defaultValueProp,
    isControlled: valueProp !== undefined,
    emptyValue: resolvedEmptyValue,
    onValueChange,
    surface,
    edge,
    commitMode,
    defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
    dismissPolicy,
    isEqual: areFilterRecordsEqual,
    isEmpty: isFiltersEmpty,
    isDraftValid,
    closeOnCommit: true,
    closeOnImmediateSelect: false,
    requestClose,
    onCancel,
    onDirtyDismissAttempt,
  })

  const { handleOpenChange: handleCommitOpenChange } = selectionCommit

  const handleRootOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsiveFiltersChangeEventDetails) => {
      handleCommitOpenChange(nextOpen, details)
      handleControllerOpenChange(nextOpen, details)
      if (!details.isCanceled && !nextOpen) {
        setActiveFacetEntry(null)
        onActiveFacetChange?.(null)
      }
    },
    [handleCommitOpenChange, handleControllerOpenChange, onActiveFacetChange],
  )

  const handleSheetOpenChange = useCallback(
    (nextOpen: boolean, details: DialogPrimitive.Root.ChangeEventDetails) => {
      drilldownController.handleSheetOpenChange(
        nextOpen,
        details,
        handleRootOpenChange,
      )
    },
    [drilldownController, handleRootOpenChange],
  )

  const openFacet = useCallback(
    (name: string) => {
      if (surface === "bar") {
        return
      }
      setActiveFacetEntry({ surface, facetId: name })
      onActiveFacetChange?.(name)
      if (!controllerOpenRef.current) {
        setOverlayOpen(true)
      }
    },
    [onActiveFacetChange, setOverlayOpen, surface],
  )

  const closeFacet = useCallback(() => {
    setActiveFacetEntry(null)
    onActiveFacetChange?.(null)
  }, [onActiveFacetChange])

  const handleSheetRootSectionChange = useCallback(
    (sectionId: string | null) => {
      if (sectionId === null) {
        setActiveFacetEntry(null)
        onActiveFacetChange?.(null)
        return
      }
      setActiveFacetEntry({ surface: "sheet", facetId: sectionId })
      onActiveFacetChange?.(sectionId)
    },
    [onActiveFacetChange],
  )

  const selectFilters = selectionCommit.actions.select
  const commitFilters = selectionCommit.actions.commit
  const clearAllFilters = selectionCommit.actions.clear
  const resetAllFilters = selectionCommit.actions.reset
  const cancelFilters = selectionCommit.actions.cancel
  const committedFilters = selectionCommit.state.committedValue

  const committedFiltersRef = useRef<TFilters>(committedFilters)
  useIsomorphicLayoutEffect(() => {
    committedFiltersRef.current = committedFilters
  }, [committedFilters])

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
        const explicitHubEmpty = Object.hasOwn(
          resolvedEmptyValueRef.current,
          name,
        )
          ? Reflect.get(resolvedEmptyValueRef.current, name)
          : undefined
        const nextSlice =
          sliceEmpty !== undefined
            ? sliceEmpty
            : resolveSliceEmptyValue(currentSlice, explicitHubEmpty)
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

  const resetFilter = useCallback(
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

  const activeCount = useMemo(
    () => countActiveFilters(selectionCommit.state.value, { mode: countMode }),
    [countMode, selectionCommit.state.value],
  )
  const committedActiveCount = useMemo(
    () =>
      countActiveFilters(selectionCommit.state.committedValue, {
        mode: countMode,
      }),
    [countMode, selectionCommit.state.committedValue],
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
      mode: selectionCommit.state.mode,
      isDirty: selectionCommit.state.isDirty,
      isEmpty: selectionCommit.state.isEmpty,
      canCommit: selectionCommit.state.canCommit,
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
      selectionCommit.state.canCommit,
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
      resetFilter,
      commit: commitFilters,
      clearAll: clearAllFilters,
      resetAll: resetAllFilters,
      cancel: cancelFilters,
      openFacet,
      closeFacet,
    }),
    [
      cancelFilters,
      clearAllFilters,
      clearFilter,
      closeFacet,
      commitFilters,
      openFacet,
      resetAllFilters,
      resetFilter,
      setFilter,
    ],
  )

  const selectionCommitActions = selectionCommit.actions
  const selectionCommitMeta = selectionCommit.meta

  // Keep `hubMeta` referentially stable across filter value edits so slice
  // consumers reading `ResponsiveFiltersMetaContext` (e.g. `HubFacetShell` or
  // `hasHubState`) never re-render when sibling facets toggle.
  const hubMeta = useMemo<ResponsiveFiltersMeta<TFilters>>(() => {
    const stableSelectionCommit: SelectionCommitContextValue<TFilters> = {
      get state() {
        return filtersStore.getSnapshot()
      },
      actions: selectionCommitActions,
      meta: selectionCommitMeta,
    }
    return {
      HubFacetShell,
      selectionCommit: stableSelectionCommit,
      hasHubState,
      emptyFilters: resolvedEmptyValue,
      dismissPolicy,
    }
  }, [
    HubFacetShell,
    dismissPolicy,
    filtersStore,
    hasHubState,
    resolvedEmptyValue,
    selectionCommitActions,
    selectionCommitMeta,
  ])

  const hubContextValue = useMemo<ResponsiveFiltersContextValue<TFilters>>(
    () => ({
      state: hubState,
      actions: hubActions,
      meta: hubMeta,
    }),
    [hubActions, hubMeta, hubState],
  )

  const internalContextValue = useMemo<ResponsiveFiltersInternalContextValue>(
    () => ({
      countMode,
      backLabel,
      doneLabel,
      clearFacetLabel,
      showSwipeHandle: drawerProps?.showSwipeHandle,
      drilldownController,
      handleSheetRootSectionChange,
      registerTitle,
    }),
    [
      backLabel,
      clearFacetLabel,
      countMode,
      doneLabel,
      drawerProps?.showSwipeHandle,
      drilldownController,
      handleSheetRootSectionChange,
      registerTitle,
    ],
  )

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <SelectionCommitProvider value={selectionCommit.contextValue}>
        <ResponsiveFiltersProvider value={hubContextValue} store={filtersStore}>
          <ResponsiveFiltersInternalContext value={internalContextValue}>
            <ResponsiveFiltersTitlePresenceContext value={hasTitle}>
              {resolved.surface === "bar" ? (
                children
              ) : resolved.surface === "drawer" ? (
                <Drawer
                  open={controllerOpen}
                  modal={controller.modal}
                  swipeDirection={resolved.swipeDirection}
                  showSwipeHandle={drawerProps?.showSwipeHandle}
                  disablePointerDismissal={drawerProps?.disablePointerDismissal}
                  onOpenChange={handleRootOpenChange}
                  onOpenChangeComplete={onOpenChangeComplete}
                  actionsRef={controller.actionsRef}
                  {...controller.snapPointsProps}
                >
                  {children}
                </Drawer>
              ) : (
                <Sheet
                  open={controllerOpen}
                  modal={controller.modal}
                  disablePointerDismissal={sheetProps?.disablePointerDismissal}
                  onOpenChange={handleSheetOpenChange}
                  onOpenChangeComplete={onOpenChangeComplete}
                  actionsRef={controller.actionsRef}
                >
                  {children}
                </Sheet>
              )}
            </ResponsiveFiltersTitlePresenceContext>
          </ResponsiveFiltersInternalContext>
        </ResponsiveFiltersProvider>
      </SelectionCommitProvider>
    </ResponsiveOverlayProvider>
  )
}

// ---------------------------------------------------------------------------
// ResponsiveFiltersTrigger & ResponsiveFiltersCount
// ---------------------------------------------------------------------------

export interface ResponsiveFiltersCountProps extends Omit<
  ComponentProps<typeof Badge>,
  "className" | "children"
> {
  /**
   * - `"committed"` (default): reads committed filter values so page triggers
   *   never flicker before `Apply`.
   * - `"draft"`: reads live Staged Draft counts (e.g. `Apply (N)` inside the hub).
   */
  readonly scope?: "committed" | "draft" | undefined
  /** Optional override for counting `"values"` vs `"facets"`. */
  readonly mode?: CountActiveFiltersOptions["mode"] | undefined
  /** Hide badge when active count is `0`. Defaults to `true`. */
  readonly hideWhenZero?: boolean | undefined
  /** Optional i18n-safe formatter for the active count. */
  readonly format?: ((count: number) => ReactNode) | undefined
  readonly className?: string | undefined
}

export function ResponsiveFiltersCount({
  scope = "committed",
  mode,
  hideWhenZero = true,
  format,
  variant = "secondary",
  className,
  ...props
}: ResponsiveFiltersCountProps) {
  const selectCount = useCallback(
    (state: ResponsiveFiltersState): number => {
      if (mode !== undefined) {
        return countActiveFilters(
          scope === "draft" ? state.value : state.committedValue,
          { mode },
        )
      }
      return scope === "draft" ? state.activeCount : state.committedActiveCount
    },
    [mode, scope],
  )

  const count = useResponsiveFiltersSelector(selectCount)

  if (hideWhenZero && count === 0) {
    return null
  }

  return (
    <Badge
      variant={variant}
      data-filters-part="count"
      data-scope={scope}
      className={cn("rounded-sm font-normal tabular-nums", className)}
      {...props}
    >
      {format ? (
        format(count)
      ) : (
        <>
          {count}
          <span className="sr-only"> active filters</span>
        </>
      )}
    </Badge>
  )
}

export interface ResponsiveFiltersTriggerProps extends Omit<
  ComponentProps<typeof Button>,
  "className"
> {
  /** Default button label when `children` is omitted. Defaults to `"Filters"`. */
  readonly label?: ReactNode | undefined
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

interface TriggerSnapshot {
  readonly surface: ResponsiveFiltersSurface
  readonly committedActiveCount: number
}

function areTriggerSnapshotsEqual(
  a: TriggerSnapshot,
  b: TriggerSnapshot,
): boolean {
  return (
    a.surface === b.surface && a.committedActiveCount === b.committedActiveCount
  )
}

function selectTriggerSnapshot(state: ResponsiveFiltersState): TriggerSnapshot {
  return {
    surface: state.surface,
    committedActiveCount: state.committedActiveCount,
  }
}

/**
 * Mobile hub trigger rendered on `"drawer"` and `"sheet"` Surfaces (returns
 * `null` on `"bar"` where facets render inline). Displays committed counts
 * (`scope="committed"`) until `Apply` and captures `triggerRef` for post-swap
 * `finalFocus` restoration.
 */
export function ResponsiveFiltersTrigger({
  variant = "outline",
  size = "lg",
  label = "Filters",
  className,
  children,
  ref,
  ...props
}: ResponsiveFiltersTriggerProps) {
  const { surface, committedActiveCount } = useResponsiveFiltersSelector(
    selectTriggerSnapshot,
    areTriggerSnapshotsEqual,
  )
  const overlayContext = useResponsiveOverlay<ResponsiveFiltersSurface>()
  const { setTriggerElement } = overlayContext.actions

  const attachTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setTriggerElement(node)
    },
    [setTriggerElement],
  )
  const mergedTriggerRef = useMergedRefs(attachTriggerRef, ref)

  if (surface === "bar") {
    return null
  }

  const content = children ?? (
    <>
      {LIST_FILTER_ICON}
      <span>{label}</span>
      <ResponsiveFiltersCount scope="committed" />
    </>
  )

  const buttonElement = (
    <Button
      type="button"
      variant={variant}
      size={size}
      data-slot="responsive-filters-trigger"
      data-surface={surface}
      data-active={committedActiveCount > 0 ? "" : undefined}
      className={cn(
        "relative any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-y-1 any-pointer-coarse:after:inset-x-0",
        className,
      )}
      {...props}
    />
  )

  if (surface === "drawer") {
    return (
      <DrawerTrigger ref={mergedTriggerRef} render={buttonElement}>
        {content}
      </DrawerTrigger>
    )
  }

  return (
    <SheetTrigger ref={mergedTriggerRef} render={buttonElement}>
      {content}
    </SheetTrigger>
  )
}

// ---------------------------------------------------------------------------
// ResponsiveFiltersContent, Header, Title, Description, Close, List, Item
// ---------------------------------------------------------------------------

export interface ResponsiveFiltersContentProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: DialogPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

interface ContentSnapshot {
  readonly surface: ResponsiveFiltersSurface
  readonly edge: EdgeDirection | undefined
  readonly open: boolean
  readonly mode: ResponsiveFiltersState["mode"]
  readonly activeFacet: string | null
}

function areContentSnapshotsEqual(
  a: ContentSnapshot,
  b: ContentSnapshot,
): boolean {
  return (
    a.surface === b.surface &&
    a.edge === b.edge &&
    a.open === b.open &&
    a.mode === b.mode &&
    a.activeFacet === b.activeFacet
  )
}

function selectContentSnapshot(state: ResponsiveFiltersState): ContentSnapshot {
  return {
    surface: state.surface,
    edge: state.edge,
    open: state.open,
    mode: state.mode,
    activeFacet: state.activeFacet,
  }
}

/**
 * Adaptive container for `ResponsiveFilters`:
 * - On `"bar"`: renders facets inline as a toolbar region; when resized from a
 *   dirty mobile Drawer/Sheet, latches staged mode and renders
 *   `ResponsiveFiltersFooter` inline so edits are never lost or silently committed.
 * - On `"drawer"`: renders `ResponsiveDrawerContentShell` (unconditional
 *   `<Drawer.VirtualKeyboardProvider>`) + `ResponsivePickerFrame`.
 * - On `"sheet"`: renders `ResponsiveSheetContentShell` wrapping Tier 1
 *   `ActionSheetDrilldownProvider` (`controlledSectionId` / `onRootSectionChange`)
 *   for zero-backdrop-duplication, zero-`motion/react` drill-down.
 */
export function ResponsiveFiltersContent({
  showCloseButton = true,
  initialFocus,
  finalFocus,
  className,
  children,
  ref,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: ResponsiveFiltersContentProps) {
  const {
    surface,
    edge: stateEdge,
    open,
    mode,
    activeFacet,
  } = useResponsiveFiltersSelector(
    selectContentSnapshot,
    areContentSnapshotsEqual,
  )
  const internal = useResponsiveFiltersInternal()
  const hasTitle = use(ResponsiveFiltersTitlePresenceContext)
  const overlayContext = useResponsiveOverlay<ResponsiveFiltersSurface>()

  const contentMeta = useMemo<ResponsiveFiltersContentMetaValue>(
    () => ({ showCloseButton }),
    [showCloseButton],
  )

  const barAriaLabel =
    ariaLabelProp ?? (ariaLabelledByProp !== undefined ? undefined : "Filters")

  if (surface === "bar") {
    return (
      <ResponsiveFiltersContentMetaContext value={contentMeta}>
        <div
          ref={ref}
          role="group"
          {...(barAriaLabel !== undefined
            ? { "aria-label": barAriaLabel }
            : {})}
          {...(ariaLabelledByProp !== undefined
            ? { "aria-labelledby": ariaLabelledByProp }
            : {})}
          data-slot="responsive-filters-content"
          data-filters-content=""
          data-surface="bar"
          data-mode={mode}
          className={cn("flex flex-wrap items-center gap-2", className)}
          {...props}
        >
          {children}
        </div>
      </ResponsiveFiltersContentMetaContext>
    )
  }

  const adaptedFallbackAriaLabel =
    ariaLabelProp ??
    (ariaLabelledByProp !== undefined || hasTitle ? undefined : "Filters")
  const adaptedAriaProps = {
    ...(adaptedFallbackAriaLabel !== undefined
      ? { "aria-label": adaptedFallbackAriaLabel }
      : {}),
    ...(ariaLabelledByProp !== undefined
      ? { "aria-labelledby": ariaLabelledByProp }
      : {}),
  }

  if (surface === "drawer") {
    const edge: EdgeDirection = stateEdge ?? "bottom"
    return (
      <ResponsiveFiltersContentMetaContext value={contentMeta}>
        <ResponsiveDrawerContentShell
          ref={ref}
          edge={edge}
          open={open}
          initialFocus={initialFocus}
          finalFocus={finalFocus}
          componentName="ResponsiveFilters"
          warnMissingAccessibleName={false}
          innerDataSlot="responsive-filters-inner"
          innerClassName="data-[edge=bottom]:pb-0"
          {...adaptedAriaProps}
          data-filters-content=""
          data-mode={mode}
          className={cn("gap-0 overflow-hidden p-0", className)}
          {...props}
        >
          <ResponsivePickerFrame
            surface="drawer"
            edge={edge}
            data-slot="responsive-filters-frame"
            className="[&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto"
          >
            {children}
          </ResponsivePickerFrame>
        </ResponsiveDrawerContentShell>
      </ResponsiveFiltersContentMetaContext>
    )
  }

  const edge: EdgeDirection = stateEdge ?? "right"
  return (
    <ResponsiveFiltersContentMetaContext value={contentMeta}>
      <ResponsiveSheetContentShell
        ref={ref}
        edge={edge}
        modal={overlayContext.state.modal}
        showCloseButton={showCloseButton}
        open={open}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        componentName="ResponsiveFilters"
        warnMissingAccessibleName={false}
        innerDataSlot="responsive-filters-inner"
        innerClassName="data-[edge=bottom]:pb-0"
        {...adaptedAriaProps}
        data-filters-content=""
        data-mode={mode}
        className={cn("gap-0 overflow-hidden p-0", className)}
        {...props}
      >
        <ActionSheetDrilldownProvider
          controlledSectionId={activeFacet}
          onRootSectionChange={internal.handleSheetRootSectionChange}
          controller={internal.drilldownController}
          className="min-h-0 flex-1"
        >
          <ResponsivePickerFrame
            surface="sheet"
            edge={edge}
            data-slot="responsive-filters-frame"
            className="[&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto"
          >
            {children}
          </ResponsivePickerFrame>
        </ActionSheetDrilldownProvider>
      </ResponsiveSheetContentShell>
    </ResponsiveFiltersContentMetaContext>
  )
}

function selectSurface(
  state: ResponsiveFiltersState,
): ResponsiveFiltersSurface {
  return state.surface
}

export type ResponsiveFiltersHeaderProps = ComponentProps<"div">

export function ResponsiveFiltersHeader({
  className,
  ...props
}: ResponsiveFiltersHeaderProps) {
  const surface = useResponsiveFiltersSelector(selectSurface)
  const contentMeta = use(ResponsiveFiltersContentMetaContext)

  if (surface === "bar") {
    return null
  }

  if (surface === "drawer") {
    return (
      <DrawerHeader
        data-filters-part="header"
        data-surface="drawer"
        className={cn(
          "border-b border-border pb-3 group-data-[swipe-axis=y]/drawer-popup:text-left",
          className,
        )}
        {...props}
      />
    )
  }

  return (
    <SheetHeader
      data-filters-part="header"
      data-surface="sheet"
      data-has-close={contentMeta.showCloseButton ? "" : undefined}
      className={cn("border-b border-border data-[has-close]:pe-12", className)}
      {...props}
    />
  )
}

export type ResponsiveFiltersTitleProps = DialogPrimitive.Title.Props

export function ResponsiveFiltersTitle({
  id: idProp,
  className,
  ...props
}: ResponsiveFiltersTitleProps) {
  const surface = useResponsiveFiltersSelector(selectSurface)
  const { registerTitle } = useResponsiveFiltersInternal()
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const isBar = surface === "bar"

  useIsomorphicLayoutEffect(() => {
    if (isBar) {
      return
    }
    return registerTitle(resolvedId)
  }, [isBar, registerTitle, resolvedId])

  if (isBar) {
    return null
  }

  if (surface === "drawer") {
    return (
      <DrawerTitle
        id={resolvedId}
        data-filters-part="title"
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetTitle
      id={resolvedId}
      data-filters-part="title"
      className={className}
      {...props}
    />
  )
}

export type ResponsiveFiltersDescriptionProps =
  DialogPrimitive.Description.Props

export function ResponsiveFiltersDescription({
  className,
  ...props
}: ResponsiveFiltersDescriptionProps) {
  const surface = useResponsiveFiltersSelector(selectSurface)

  if (surface === "bar") {
    return null
  }

  if (surface === "drawer") {
    return (
      <DrawerDescription
        data-filters-part="description"
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetDescription
      data-filters-part="description"
      className={className}
      {...props}
    />
  )
}

export type ResponsiveFiltersCloseProps = DialogPrimitive.Close.Props

export function ResponsiveFiltersClose(props: ResponsiveFiltersCloseProps) {
  const surface = useResponsiveFiltersSelector(selectSurface)

  if (surface === "bar") {
    return null
  }

  if (surface === "drawer") {
    return <DrawerClose data-filters-part="close" {...props} />
  }

  return <SheetClose data-filters-part="close" {...props} />
}

export interface ResponsiveFiltersListProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Container for facet children inside `ResponsiveFiltersContent`.
 * Renders inline flex wrap on `"bar"` and a Zone 2 `ResponsivePickerScrollBody`
 * facet list on `"drawer"` and `"sheet"`.
 */
export function ResponsiveFiltersList({
  className,
  ...props
}: ResponsiveFiltersListProps) {
  const surface = useResponsiveFiltersSelector(selectSurface)

  if (surface === "bar") {
    return (
      <div
        data-slot="responsive-filters-list"
        data-surface="bar"
        className={cn("flex flex-wrap items-center gap-2", className)}
        {...props}
      />
    )
  }

  return (
    <ResponsivePickerScrollBody
      data-slot="responsive-filters-list"
      data-surface={surface}
      className={cn(
        "flex flex-col divide-y divide-border px-2 py-1",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveFiltersItemProps<
  TFilters extends FilterRecord = FilterRecord,
  K extends Extract<keyof TFilters, string> = Extract<keyof TFilters, string>,
> {
  /** Filter slice key matching a property in the enclosing `ResponsiveFilters` value record. */
  readonly name: K
  /** Display title rendered on the mobile hub row and nested sub-panel header. */
  readonly title: ReactNode
  /** Optional leading icon rendered on the mobile hub row. */
  readonly icon?: ReactNode | undefined
  /** Optional empty value applied when facet-local Clear runs. */
  readonly emptyValue?: TFilters[K] | undefined
  /** Optional active count override (defaults to `countFilterSlice(sliceValue)`). */
  readonly activeCount?: number | undefined
  /** Optional summary preview rendered below the title on mobile hub rows. */
  readonly summary?: ReactNode | ((value: TFilters[K]) => ReactNode) | undefined
  /** Focus target for touch-safe `initialFocus` when drilling into this facet. */
  readonly initialFocusTargetRef?: PickerInitialFocusTarget | undefined
  /** Optional distinct inline control rendered on `"bar"` (defaults to `children`). */
  readonly barContent?: ReactNode | undefined
  readonly className?: string | undefined
  readonly children: ReactNode
}

interface ItemSurfaceSnapshot {
  readonly surface: ResponsiveFiltersSurface
  readonly edge: EdgeDirection | undefined
}

function areItemSurfaceSnapshotsEqual(
  a: ItemSurfaceSnapshot,
  b: ItemSurfaceSnapshot,
): boolean {
  return a.surface === b.surface && a.edge === b.edge
}

function selectItemSurfaceSnapshot(
  state: ResponsiveFiltersState,
): ItemSurfaceSnapshot {
  return {
    surface: state.surface,
    edge: state.edge,
  }
}

/**
 * Custom facet adapter (`<ResponsiveFiltersItem name title>`) enabling
 * arbitrary filter controls (date ranges, sliders, switches, numeric bounds)
 * paired with `useResponsiveFilterSlice()` (inheriting `name` and `emptyValue`
 * automatically via `ResponsiveFilterSliceItemProvider`) to share the hub's
 * atomic Staged Draft and surface-native mobile drill-down with O(1) slice
 * isolation.
 */
export function ResponsiveFiltersItem<
  TFilters extends FilterRecord = FilterRecord,
  K extends Extract<keyof TFilters, string> = Extract<keyof TFilters, string>,
>({
  name,
  title,
  icon,
  emptyValue,
  activeCount: activeCountProp,
  summary,
  initialFocusTargetRef,
  barContent,
  className,
  children,
}: ResponsiveFiltersItemProps<TFilters, K>) {
  const { surface, edge } = useResponsiveFiltersSelector(
    selectItemSurfaceSnapshot,
    areItemSurfaceSnapshotsEqual,
  )
  const { clearFilter } = useResponsiveFiltersActions<TFilters>()
  const { HubFacetShell } = useResponsiveFiltersMeta<TFilters>()
  const sliceOptions = useMemo(
    () => (emptyValue !== undefined ? { emptyValue } : undefined),
    [emptyValue],
  )
  const slice = useResponsiveFilterSlice<TFilters, K>(name, sliceOptions)
  const sliceValue = slice.state.value
  const resolvedCount = activeCountProp ?? countFilterSlice(sliceValue)
  const resolvedSummary =
    typeof summary === "function" ? summary(sliceValue) : summary

  const handleClear = useCallback(() => {
    clearFilter(name, emptyValue)
  }, [clearFilter, emptyValue, name])

  if (surface === "bar") {
    return (
      <ResponsiveFilterSliceItemProvider<TFilters[K], K>
        name={name}
        emptyValue={emptyValue}
      >
        <div
          data-slot="responsive-filters-item"
          data-surface="bar"
          data-facet={name}
          className={cn("inline-flex items-center", className)}
        >
          {barContent ?? children}
        </div>
      </ResponsiveFilterSliceItemProvider>
    )
  }

  return (
    <ResponsiveFilterSliceItemProvider<TFilters[K], K>
      name={name}
      emptyValue={emptyValue}
    >
      <HubFacetShell
        name={name}
        title={title}
        icon={icon}
        activeCount={resolvedCount}
        summary={resolvedSummary}
        canClear={resolvedCount > 0}
        onClear={handleClear}
        initialFocusTargetRef={initialFocusTargetRef}
      >
        <ResponsivePickerFrame
          surface={surface}
          edge={edge}
          data-slot="responsive-filters-item-frame"
        >
          <ResponsivePickerScrollBody
            data-slot="responsive-filters-item-body"
            className={cn("p-4", className)}
          >
            {children}
          </ResponsivePickerScrollBody>
        </ResponsivePickerFrame>
      </HubFacetShell>
    </ResponsiveFilterSliceItemProvider>
  )
}

export interface ResponsiveFiltersSeparatorProps extends Omit<
  ComponentProps<typeof Separator>,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveFiltersSeparator({
  orientation,
  className,
  ...props
}: ResponsiveFiltersSeparatorProps) {
  const surface = useResponsiveFiltersSelector(selectSurface)
  const resolvedOrientation =
    orientation ?? (surface === "bar" ? "vertical" : "horizontal")

  return (
    <Separator
      orientation={resolvedOrientation}
      data-filters-part="separator"
      data-surface={surface}
      className={cn(surface === "bar" ? "mx-1 h-5" : "my-1", className)}
      {...props}
    />
  )
}

// ---------------------------------------------------------------------------
// Atomic Hub Footer & Selection Commit Action Primitives
// ---------------------------------------------------------------------------

export type ResponsiveFiltersFooterProps = SelectionCommitFooterProps

/**
 * Atomic hub footer composing `SelectionCommitFooter`:
 * - Auto-hides on `"bar"` in `"immediate"` mode (`visibility="staged"` default).
 * - Renders inline inside the `"bar"` toolbar when latched to `"staged"` after
 *   a live resize from a dirty Drawer/Sheet (or when `commitMode="staged"`).
 * - Renders sticky Zone 3 footer on Drawer and Sheet with safe-area and
 *   `--drawer-keyboard-inset` clearance.
 */
export function ResponsiveFiltersFooter({
  visibility = "staged",
  className,
  ...props
}: ResponsiveFiltersFooterProps) {
  return (
    <SelectionCommitFooter
      data-slot="responsive-filters-footer"
      visibility={visibility}
      className={cn(
        "data-[surface=native]:border-t-0 data-[surface=native]:bg-transparent data-[surface=native]:p-0",
        className,
      )}
      {...props}
    />
  )
}

export function ResponsiveFiltersApply(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitApply data-slot="responsive-filters-apply" {...props} />
  )
}

export function ResponsiveFiltersClear(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitClear data-slot="responsive-filters-clear" {...props} />
  )
}

export function ResponsiveFiltersReset(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitReset data-slot="responsive-filters-reset" {...props} />
  )
}

export function ResponsiveFiltersCancel(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitCancel data-slot="responsive-filters-cancel" {...props} />
  )
}
