"use client"

import {
  createContext,
  use,
  useCallback,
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
import { cn } from "cn"
import { ChevronLeftIcon, ChevronRightIcon, ListFilterIcon } from "lucide-react"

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
  useActionSheetDrilldownController,
  useOptionalActionSheetDrilldown,
  type ActionSheetDrilldownController,
} from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
  ResponsiveOverlayProvider,
  mergeRefs,
  useIsomorphicLayoutEffect,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type DrawerSnapPointsConfig,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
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
  ResponsiveFiltersContext,
  areFilterRecordsEqual,
  countActiveFilters,
  countFilterSlice,
  createFacetItems,
  useResponsiveFilterSlice,
  useResponsiveFilters,
  type CountActiveFiltersOptions,
  type FilterRecord,
  type HubFacetShellProps,
  type ResponsiveFiltersContextValue,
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

export interface ResponsiveFiltersDrawerProps extends DrawerSnapPointsConfig {
  readonly showSwipeHandle?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
}

export interface ResponsiveFiltersSheetProps {
  readonly disablePointerDismissal?: boolean | undefined
}

const EMPTY_FILTERS: Readonly<Record<string, unknown>> = Object.freeze({})

const DEFAULT_FILTERS_MODAL: Readonly<
  Record<ResponsiveFiltersSurface, OverlayModalMode>
> = Object.freeze({
  bar: false,
  drawer: true,
  sheet: true,
})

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
  readonly hasTitle: boolean
  readonly registerTitle: (id: string) => () => void
}

const ResponsiveFiltersInternalContext =
  createContext<ResponsiveFiltersInternalContextValue | null>(null)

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

function deriveEmptyFilters<TFilters extends FilterRecord>(
  source: TFilters | undefined,
): TFilters {
  if (source === undefined) {
    return EMPTY_FILTERS as TFilters
  }
  const next: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(source)) {
    if (Array.isArray(entry)) {
      next[key] = []
    } else if (entry instanceof Set) {
      next[key] = new Set()
    } else if (entry === null) {
      next[key] = null
    } else {
      next[key] = undefined
    }
  }
  return next as TFilters
}

function resolveSliceEmptyValue(current: unknown): unknown {
  if (Array.isArray(current)) {
    return []
  }
  if (current instanceof Set) {
    return new Set()
  }
  if (current === null) {
    return null
  }
  return undefined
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
// Top-level stable HubFacetShell implementations (zero inline remounts)
// ---------------------------------------------------------------------------

/**
 * Mobile Drawer facet shell mounting a React-tree-nested host `<Drawer>`
 * inheriting the parent hub's Edge Direction (`--nested-drawers`,
 * `--stack-scale`, `isTopmost` isolation, per-facet `VirtualKeyboardProvider`,
 * and `>= 44px` Back header with optional facet-local Clear / Done).
 */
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
          className="flex size-4 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4"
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
          data-slot="responsive-filters-facet-count"
          className="ml-auto shrink-0 rounded-sm px-1.5 font-normal tabular-nums"
        >
          {activeCount}
        </Badge>
      ) : null}
      <ChevronRightIcon
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground"
      />
    </>
  )
}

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
  const hub = useResponsiveFilters()
  const internal = useResponsiveFiltersInternal()

  const isOpen =
    hub.state.surface === "drawer" &&
    hub.state.open &&
    hub.state.activeFacet === name
  const edge: EdgeDirection = hub.state.edge ?? "bottom"

  const rowButtonRef = useRef<HTMLButtonElement | null>(null)
  const nestedPopupRef = useRef<HTMLDivElement | null>(null)
  const hubOpenRef = useRef(hub.state.open)
  const initialFocusTargetHolderRef = useRef(initialFocusTargetRef)

  useIsomorphicLayoutEffect(() => {
    hubOpenRef.current = hub.state.open
    initialFocusTargetHolderRef.current = initialFocusTargetRef
  }, [hub.state.open, initialFocusTargetRef])

  const resolveNestedFocusTarget = useCallback(
    () => resolveTargetElement(initialFocusTargetHolderRef.current),
    [],
  )
  const nestedInitialFocus = useTouchSafeInitialFocus(
    resolveNestedFocusTarget,
    nestedPopupRef,
  )

  const resolveNestedFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(() => {
    if (!hubOpenRef.current) {
      return false
    }
    const triggerEl = rowButtonRef.current
    if (triggerEl !== null && triggerEl.isConnected) {
      return triggerEl
    }
    return true
  }, [])

  const handleNestedOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        hub.actions.openFacet(name)
      } else if (hub.state.activeFacet === name) {
        hub.actions.closeFacet()
      }
    },
    [hub.actions, hub.state.activeFacet, name],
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
      <DrawerTrigger
        ref={rowButtonRef}
        type="button"
        data-slot="responsive-filters-facet-trigger"
        data-facet={name}
        data-surface="drawer"
        data-active={activeCount > 0 ? "" : undefined}
        className="flex min-h-11 w-full cursor-default items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-popover-foreground transition-colors outline-hidden select-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground active:bg-accent/80"
      >
        <FacetTriggerRowContent
          icon={icon}
          title={title}
          summary={summary}
          activeCount={activeCount}
        />
      </DrawerTrigger>

      <ResponsiveDrawerContentShell
        ref={nestedPopupRef}
        edge={edge}
        open={isOpen}
        initialFocus={nestedInitialFocus}
        finalFocus={resolveNestedFinalFocus}
        componentName="ResponsiveFiltersFacet"
        innerDataSlot="responsive-filters-facet-inner"
        innerClassName="data-[edge=bottom]:pb-0"
        data-filters-part="facet-content"
        data-facet={name}
        aria-label={accessibleFacetLabel}
        className="gap-0 overflow-hidden p-0"
      >
        <div
          data-slot="responsive-filters-facet-header"
          className="flex shrink-0 items-center gap-1 border-b border-border px-2 py-1"
        >
          <DrawerClose
            data-filters-part="facet-back"
            aria-label={internal.backLabel}
            render={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 min-w-11 shrink-0 gap-1 px-2"
              />
            }
          >
            <ChevronLeftIcon aria-hidden="true" className="size-4 shrink-0" />
            <span>{internal.backLabel}</span>
          </DrawerClose>
          <DrawerTitle className="min-w-0 flex-1 truncate text-sm font-medium">
            {title}
          </DrawerTitle>
          {onClear !== undefined && canClear ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-slot="responsive-filters-facet-clear"
              data-filters-part="facet-clear"
              onClick={onClear}
              className="min-h-11 shrink-0 px-2.5 text-muted-foreground"
            >
              {internal.clearFacetLabel}
            </Button>
          ) : null}
          <DrawerClose
            data-filters-part="facet-done"
            render={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 shrink-0 px-2.5"
              />
            }
          >
            {internal.doneLabel}
          </DrawerClose>
        </div>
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

/**
 * Single-portal Sheet facet shell consuming Tier 1 `ActionSheetDrilldownProvider`
 * (zero nested Sheets, zero double backdrops, zero `motion/react`):
 * - Portals active facet content into the internal drill-down slot with CSS
 *   `@starting-style` transition.
 * - Renders a `>= 44px` Back header clearing `SheetContent`'s close button.
 * - Runs `createTouchSafeInitialFocus(initialFocusTargetRef, backButtonRef)` on
 *   drill-in and restores focus to the originating facet row on back / Escape.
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
  const hub = useResponsiveFilters()
  const internal = useResponsiveFiltersInternal()
  const drilldown = useOptionalActionSheetDrilldown()

  const isActive =
    hub.state.surface === "sheet" &&
    hub.state.open &&
    hub.state.activeFacet === name

  const rowButtonRef = useRef<HTMLButtonElement | null>(null)
  const backButtonRef = useRef<HTMLButtonElement | null>(null)
  const prevActiveRef = useRef<boolean>(false)
  const rowInteractionTypeRef = useRef<PickerInteractionType>("")
  const initialFocusTargetHolderRef = useRef(initialFocusTargetRef)

  useIsomorphicLayoutEffect(() => {
    initialFocusTargetHolderRef.current = initialFocusTargetRef
  }, [initialFocusTargetRef])

  useIsomorphicLayoutEffect(() => {
    const wasActive = prevActiveRef.current
    prevActiveRef.current = isActive

    if (isActive && !wasActive) {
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

    if (
      wasActive &&
      !isActive &&
      hub.state.open &&
      hub.state.surface === "sheet" &&
      hub.state.activeFacet === null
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
  }, [hub.state.activeFacet, hub.state.open, hub.state.surface, isActive])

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
    hub.actions.openFacet(name)
  }

  const handleBack = () => {
    if (drilldown !== null && drilldown.state.depth > 0) {
      drilldown.actions.pop()
      return
    }
    hub.actions.closeFacet()
  }

  const slotElement = drilldown?.meta.slotElement ?? null

  return (
    <>
      <button
        ref={rowButtonRef}
        type="button"
        data-slot="responsive-filters-facet-trigger"
        data-facet={name}
        data-surface="sheet"
        data-active={activeCount > 0 ? "" : undefined}
        aria-expanded={isActive}
        onPointerDown={handleRowPointerDown}
        onKeyDown={handleRowKeyDown}
        onClick={handleRowClick}
        className="flex min-h-11 w-full cursor-default items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-popover-foreground transition-colors outline-hidden select-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground active:bg-accent/80"
      >
        <FacetTriggerRowContent
          icon={icon}
          title={title}
          summary={summary}
          activeCount={activeCount}
        />
      </button>

      {isActive && slotElement !== null
        ? createPortal(
            <div
              data-slot="responsive-filters-facet-content"
              data-filters-part="facet-content"
              data-facet={name}
              data-surface="sheet"
              className="flex min-h-0 flex-1 flex-col transition duration-150 ease-out starting:translate-x-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-x-0"
            >
              <div
                data-slot="responsive-filters-facet-header"
                className="flex shrink-0 items-center gap-1 border-b border-border px-2 py-1 pr-12"
              >
                <Button
                  ref={backButtonRef}
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-slot="responsive-filters-facet-back"
                  data-filters-part="facet-back"
                  aria-label={internal.backLabel}
                  onClick={handleBack}
                  className="min-h-11 min-w-11 shrink-0 gap-1 px-2"
                >
                  <ChevronLeftIcon
                    aria-hidden="true"
                    className="size-4 shrink-0"
                  />
                  <span>{internal.backLabel}</span>
                </Button>
                <span
                  data-slot="responsive-filters-facet-title"
                  className="min-w-0 flex-1 truncate font-heading text-sm font-medium text-foreground"
                >
                  {title}
                </span>
                {onClear !== undefined && canClear ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    data-slot="responsive-filters-facet-clear"
                    data-filters-part="facet-clear"
                    onClick={onClear}
                    className="min-h-11 shrink-0 px-2.5 text-muted-foreground"
                  >
                    {internal.clearFacetLabel}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-slot="responsive-filters-facet-done"
                  data-filters-part="facet-done"
                  onClick={handleBack}
                  className="min-h-11 shrink-0 px-2.5"
                >
                  {internal.doneLabel}
                </Button>
              </div>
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
 * - Shares atomic Staged Draft with nested `<ResponsiveFacetedFilter name="...">`
 *   and custom `<ResponsiveFiltersItem name="..." title="...">` facets via
 *   `ResponsiveFiltersContext` slice DI.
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

  const { resolved } = controller
  const surface: ResponsiveFiltersSurface = resolved.surface
  const edge: EdgeDirection | undefined =
    "edge" in resolved ? resolved.edge : undefined

  // Track `{ surface, facetId }` so live Surface swaps reset open sub-panels
  // synchronously during render (zero `useEffect`) while keeping root open
  // state and Staged Draft intact.
  const [activeFacetEntry, setActiveFacetEntry] =
    useState<ActiveFacetEntry | null>(null)

  if (activeFacetEntry !== null && activeFacetEntry.surface !== surface) {
    setActiveFacetEntry(null)
  }

  const activeFacet: string | null =
    activeFacetEntry !== null && activeFacetEntry.surface === surface
      ? activeFacetEntry.facetId
      : null

  const [titleIds, setTitleIds] = useState<readonly string[]>(() => [])

  const registerTitle = useCallback((id: string) => {
    setTitleIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
    return () => {
      setTitleIds((prev) => prev.filter((entry) => entry !== id))
    }
  }, [])

  const resolvedEmptyValue = useMemo<TFilters>(
    () =>
      emptyValueProp !== undefined
        ? emptyValueProp
        : deriveEmptyFilters<TFilters>(valueProp ?? defaultValueProp),
    [defaultValueProp, emptyValueProp, valueProp],
  )

  const isFiltersEmpty = useCallback(
    (filters: TFilters) => countActiveFilters(filters) === 0,
    [],
  )

  const requestClose = useCallback(() => {
    setActiveFacetEntry(null)
    onActiveFacetChange?.(null)
    drilldownController.reset()
    controller.contextValue.actions.close()
  }, [
    controller.contextValue.actions,
    drilldownController,
    onActiveFacetChange,
  ])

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

  const handleRootOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsiveFiltersChangeEventDetails) => {
      selectionCommit.handleOpenChange(nextOpen, details)
      controller.onOpenChange(nextOpen, details)
      if (!details.isCanceled && !nextOpen) {
        setActiveFacetEntry(null)
        onActiveFacetChange?.(null)
      }
    },
    [controller, onActiveFacetChange, selectionCommit],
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
      if (!controller.open) {
        controller.contextValue.actions.setOpen(true)
      }
    },
    [
      controller.contextValue.actions,
      controller.open,
      onActiveFacetChange,
      surface,
    ],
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
        const nextSlice =
          sliceEmpty !== undefined
            ? sliceEmpty
            : (resolveSliceEmptyValue(prev[name]) as TFilters[K])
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
      selectFilters((prev) => ({
        ...prev,
        [name]: committedFilters[name],
      }))
    },
    [committedFilters, selectFilters],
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

  const hubContextValue = useMemo<ResponsiveFiltersContextValue<TFilters>>(
    () => ({
      state: {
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
        open: controller.open,
        activeFacet,
      },
      actions: {
        setFilter,
        clearFilter,
        resetFilter,
        commit: commitFilters,
        clearAll: clearAllFilters,
        resetAll: resetAllFilters,
        cancel: cancelFilters,
        openFacet,
        closeFacet,
      },
      meta: {
        HubFacetShell,
        selectionCommit: selectionCommit.contextValue,
        hasHubState,
        emptyFilters: resolvedEmptyValue,
        dismissPolicy,
      },
    }),
    [
      HubFacetShell,
      activeCount,
      activeFacet,
      cancelFilters,
      clearAllFilters,
      clearFilter,
      closeFacet,
      commitFilters,
      committedActiveCount,
      controller.open,
      dismissPolicy,
      edge,
      hasHubState,
      openFacet,
      resetAllFilters,
      resetFilter,
      resolvedEmptyValue,
      selectionCommit.contextValue,
      selectionCommit.state.canCommit,
      selectionCommit.state.committedValue,
      selectionCommit.state.isDirty,
      selectionCommit.state.isEmpty,
      selectionCommit.state.mode,
      selectionCommit.state.value,
      setFilter,
      surface,
    ],
  )

  const hasTitle = titleIds.length > 0

  const internalContextValue = useMemo<ResponsiveFiltersInternalContextValue>(
    () => ({
      countMode,
      backLabel,
      doneLabel,
      clearFacetLabel,
      showSwipeHandle: drawerProps?.showSwipeHandle,
      drilldownController,
      handleSheetRootSectionChange,
      hasTitle,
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
      hasTitle,
      registerTitle,
    ],
  )

  const wrappedChildren = (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <SelectionCommitProvider value={selectionCommit.contextValue}>
        <ResponsiveFiltersContext
          value={
            hubContextValue as unknown as ResponsiveFiltersContextValue<FilterRecord>
          }
        >
          <ResponsiveFiltersInternalContext value={internalContextValue}>
            {resolved.surface === "bar" ? (
              children
            ) : resolved.surface === "drawer" ? (
              <Drawer
                open={controller.open}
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
                open={controller.open}
                modal={controller.modal}
                disablePointerDismissal={sheetProps?.disablePointerDismissal}
                onOpenChange={handleSheetOpenChange}
                onOpenChangeComplete={onOpenChangeComplete}
                actionsRef={controller.actionsRef}
              >
                {children}
              </Sheet>
            )}
          </ResponsiveFiltersInternalContext>
        </ResponsiveFiltersContext>
      </SelectionCommitProvider>
    </ResponsiveOverlayProvider>
  )

  return wrappedChildren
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
  const hub = useResponsiveFilters()

  const count =
    mode !== undefined
      ? countActiveFilters(
          scope === "draft" ? hub.state.value : hub.state.committedValue,
          { mode },
        )
      : scope === "draft"
        ? hub.state.activeCount
        : hub.state.committedActiveCount

  if (hideWhenZero && count === 0) {
    return null
  }

  return (
    <Badge
      variant={variant}
      data-slot="responsive-filters-count"
      data-scope={scope}
      className={cn("rounded-sm px-1.5 font-normal tabular-nums", className)}
      {...props}
    >
      {format ? format(count) : count}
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

/**
 * Mobile hub trigger rendered on `"drawer"` and `"sheet"` Surfaces (returns
 * `null` on `"bar"` where facets render inline). Displays committed counts
 * (`scope="committed"`) until `Apply` and captures `triggerRef` for post-swap
 * `finalFocus` restoration.
 */
export function ResponsiveFiltersTrigger({
  variant = "outline",
  size = "sm",
  label = "Filters",
  className,
  children,
  ref,
  ...props
}: ResponsiveFiltersTriggerProps) {
  const hub = useResponsiveFilters()
  const overlayContext = useResponsiveOverlay<ResponsiveFiltersSurface>()

  const attachTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      overlayContext.actions.setTriggerElement(node)
    },
    [overlayContext.actions],
  )

  if (hub.state.surface === "bar") {
    return null
  }

  const content = children ?? (
    <>
      <ListFilterIcon aria-hidden="true" className="size-4" />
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
      data-surface={hub.state.surface}
      data-active={hub.state.committedActiveCount > 0 ? "" : undefined}
      className={cn("min-h-10 any-pointer-coarse:min-h-11", className)}
      {...props}
    />
  )

  if (hub.state.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergeRefs(attachTriggerRef, ref)}
        render={buttonElement}
      >
        {content}
      </DrawerTrigger>
    )
  }

  return (
    <SheetTrigger ref={mergeRefs(attachTriggerRef, ref)} render={buttonElement}>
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
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Adaptive container for `ResponsiveFilters`:
 * - On `"bar"`: renders facets inline as a toolbar region; when resized from a
 *   dirty mobile Drawer/Sheet, latches staged mode and renders
 *   `ResponsiveFiltersFooter` inline so edits are never lost or silently committed.
 * - On `"drawer"`: renders `ResponsiveDrawerContentShell` (unconditional
 *   `<Drawer.VirtualKeyboardProvider>`) + `ResponsivePickerFrame`.
 * - On `"sheet"`: renders a single `<SheetContent>` portal wrapping Tier 1
 *   `ActionSheetDrilldownProvider` (`controlledSectionId` / `onRootSectionChange`)
 *   for zero-backdrop-duplication, zero-`motion/react` drill-down.
 */
export function ResponsiveFiltersContent({
  showCloseButton = true,
  finalFocus,
  className,
  children,
  ref,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: ResponsiveFiltersContentProps) {
  const hub = useResponsiveFilters()
  const internal = useResponsiveFiltersInternal()
  const overlayContext = useResponsiveOverlay<ResponsiveFiltersSurface>()

  const barAriaLabel =
    ariaLabelProp ?? (ariaLabelledByProp !== undefined ? undefined : "Filters")

  if (hub.state.surface === "bar") {
    return (
      <div
        ref={ref}
        role="group"
        {...(barAriaLabel !== undefined ? { "aria-label": barAriaLabel } : {})}
        {...(ariaLabelledByProp !== undefined
          ? { "aria-labelledby": ariaLabelledByProp }
          : {})}
        data-slot="responsive-filters-content"
        data-filters-content=""
        data-surface="bar"
        data-mode={hub.state.mode}
        className={cn("flex flex-wrap items-center gap-2", className)}
        {...props}
      >
        {children}
      </div>
    )
  }

  const adaptedFallbackAriaLabel =
    ariaLabelProp ??
    (ariaLabelledByProp !== undefined || internal.hasTitle
      ? undefined
      : "Filters")
  const adaptedAriaProps = {
    ...(adaptedFallbackAriaLabel !== undefined
      ? { "aria-label": adaptedFallbackAriaLabel }
      : {}),
    ...(ariaLabelledByProp !== undefined
      ? { "aria-labelledby": ariaLabelledByProp }
      : {}),
  }

  if (hub.state.surface === "drawer") {
    const edge: EdgeDirection = hub.state.edge ?? "bottom"
    return (
      <ResponsiveDrawerContentShell
        ref={ref}
        edge={edge}
        open={hub.state.open}
        finalFocus={finalFocus}
        componentName="ResponsiveFilters"
        warnMissingAccessibleName={false}
        innerDataSlot="responsive-filters-inner"
        innerClassName="data-[edge=bottom]:pb-0"
        {...adaptedAriaProps}
        data-filters-content=""
        data-mode={hub.state.mode}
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
    )
  }

  const edge: EdgeDirection = hub.state.edge ?? "right"
  return (
    <ResponsiveNonModalSheetContent
      ref={ref}
      side={edge}
      modal={overlayContext.state.modal}
      showCloseButton={showCloseButton}
      open={hub.state.open}
      finalFocus={finalFocus}
      componentName="ResponsiveFilters"
      warnMissingAccessibleName={false}
      {...adaptedAriaProps}
      data-filters-content=""
      data-surface="sheet"
      data-edge={edge}
      data-mode={hub.state.mode}
      className={cn("max-h-dvh gap-0 overflow-hidden p-0", className)}
      {...props}
    >
      <ActionSheetDrilldownProvider
        controlledSectionId={hub.state.activeFacet}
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
    </ResponsiveNonModalSheetContent>
  )
}

export type ResponsiveFiltersHeaderProps = ComponentProps<"div">

export function ResponsiveFiltersHeader({
  className,
  ...props
}: ResponsiveFiltersHeaderProps) {
  const hub = useResponsiveFilters()

  if (hub.state.surface === "bar") {
    return null
  }

  if (hub.state.surface === "drawer") {
    return (
      <DrawerHeader
        data-slot="responsive-filters-header"
        data-surface="drawer"
        className={cn("border-b border-border px-4 py-3 text-left", className)}
        {...props}
      />
    )
  }

  return (
    <SheetHeader
      data-slot="responsive-filters-header"
      data-surface="sheet"
      className={cn("border-b border-border px-4 py-3 pr-12", className)}
      {...props}
    />
  )
}

export type ResponsiveFiltersTitleProps = ComponentProps<"h2">

export function ResponsiveFiltersTitle({
  id: idProp,
  className,
  ...props
}: ResponsiveFiltersTitleProps) {
  const hub = useResponsiveFilters()
  const internal = useResponsiveFiltersInternal()
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId

  useIsomorphicLayoutEffect(() => {
    if (hub.state.surface === "bar") {
      return
    }
    return internal.registerTitle(resolvedId)
  }, [hub.state.surface, internal, resolvedId])

  if (hub.state.surface === "bar") {
    return null
  }

  if (hub.state.surface === "drawer") {
    return (
      <DrawerTitle
        id={resolvedId}
        data-slot="responsive-filters-title"
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetTitle
      id={resolvedId}
      data-slot="responsive-filters-title"
      className={className}
      {...props}
    />
  )
}

export type ResponsiveFiltersDescriptionProps = ComponentProps<"p">

export function ResponsiveFiltersDescription({
  className,
  ...props
}: ResponsiveFiltersDescriptionProps) {
  const hub = useResponsiveFilters()

  if (hub.state.surface === "bar") {
    return null
  }

  if (hub.state.surface === "drawer") {
    return (
      <DrawerDescription
        data-slot="responsive-filters-description"
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetDescription
      data-slot="responsive-filters-description"
      className={className}
      {...props}
    />
  )
}

export type ResponsiveFiltersCloseProps = ComponentProps<typeof DrawerClose>

export function ResponsiveFiltersClose(props: ResponsiveFiltersCloseProps) {
  const hub = useResponsiveFilters()

  if (hub.state.surface === "bar") {
    return null
  }

  if (hub.state.surface === "drawer") {
    return <DrawerClose data-slot="responsive-filters-close" {...props} />
  }

  return (
    <SheetClose
      data-slot="responsive-filters-close"
      {...(props as ComponentProps<typeof SheetClose>)}
    />
  )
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
  const hub = useResponsiveFilters()

  if (hub.state.surface === "bar") {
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
      data-surface={hub.state.surface}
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

/**
 * Custom facet adapter (`<ResponsiveFiltersItem name title>`) enabling
 * arbitrary filter controls (date ranges, sliders, switches, numeric bounds)
 * paired with `useResponsiveFilterSlice<TFilters, K>(name)` to share the hub's
 * atomic Staged Draft and surface-native mobile drill-down.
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
  const hub = useResponsiveFilters<TFilters>()
  const sliceValue = hub.state.value[name]
  const resolvedCount = activeCountProp ?? countFilterSlice(sliceValue)
  const resolvedSummary =
    typeof summary === "function" ? summary(sliceValue) : summary

  const handleClear = useCallback(() => {
    hub.actions.clearFilter(name, emptyValue)
  }, [emptyValue, hub.actions, name])

  if (hub.state.surface === "bar") {
    return (
      <div
        data-slot="responsive-filters-item"
        data-surface="bar"
        data-facet={name}
        className={cn("inline-flex items-center", className)}
      >
        {barContent ?? children}
      </div>
    )
  }

  const HubFacetShell = hub.meta.HubFacetShell

  return (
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
        surface={hub.state.surface}
        edge={hub.state.edge}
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
  const hub = useResponsiveFilters()
  const resolvedOrientation =
    orientation ?? (hub.state.surface === "bar" ? "vertical" : "horizontal")

  return (
    <Separator
      orientation={resolvedOrientation}
      data-slot="responsive-filters-separator"
      data-surface={hub.state.surface}
      className={cn(
        hub.state.surface === "bar" ? "mx-1 h-5" : "my-1",
        className,
      )}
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
