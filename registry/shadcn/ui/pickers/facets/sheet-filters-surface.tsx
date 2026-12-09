"use client"

import {
  createContext,
  use,
  useCallback,
  useId,
  useMemo,
  useRef,
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { ChevronRightIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DrilldownProvider,
  DrilldownSubHeader,
  useDrilldownController,
  useDrilldownSelector,
  useOptionalDrilldownStore,
  type DrilldownController,
  type DrilldownSnapshot,
} from "@/components/ui/responsive-drilldown"
import {
  ResponsivePickerFrame,
  createTouchSafeInitialFocus,
  type PickerInitialFocusTarget,
  type PickerInteractionType,
} from "@/components/ui/responsive-picker-frame"
import {
  SheetSurfaceClose,
  SheetSurfaceContent,
  SheetSurfaceDescription,
  SheetSurfaceHeader,
  SheetSurfaceRoot,
  SheetSurfaceTitle,
  SheetSurfaceTrigger,
} from "@/components/ui/sheet-surface"
import type {
  OverlaySurfaceChangeEventDetails,
  OverlaySurfaceFinalFocus,
  OverlaySurfacePrimitiveActions,
} from "@/lib/overlay-surface-contract"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import type { EdgeDirection, OverlayModalMode } from "@/lib/responsive-engine"
import {
  useResponsiveFiltersActions,
  useResponsiveFiltersSelector,
  type HubFacetContentRenderState,
  type HubFacetShellProps,
  type ResponsiveFiltersState,
} from "@/lib/responsive-filters-context"

const CHEVRON_RIGHT_ICON = (
  <ChevronRightIcon
    aria-hidden="true"
    className="shrink-0 text-muted-foreground rtl:rotate-180"
  />
)

const HUB_FACET_TRIGGER_ROW_CLASS =
  "h-auto min-h-11 w-full justify-start gap-2.5 px-3 py-2 text-start font-normal"

const HUB_FACET_HEADER_ACTION_CLASS =
  "relative shrink-0 px-2.5 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

const SHEET_FACET_PANEL_RENDER_STATE: HubFacetContentRenderState =
  Object.freeze({
    open: true,
    transitionStatus: undefined,
  })

function noopCleanup(): () => void {
  return () => {}
}

function noopSectionChange(_sectionId: string | null): void {}

function isImeDismissEvent(event: unknown): boolean {
  if (event === null || typeof event !== "object") {
    return false
  }
  return (
    ("isComposing" in event && event.isComposing === true) ||
    ("keyCode" in event && event.keyCode === 229)
  )
}

function resolveTargetElement(
  target: PickerInitialFocusTarget | undefined,
): HTMLElement | null {
  if (target === undefined) {
    return null
  }
  return typeof target === "function" ? target() : target.current
}

interface SheetFiltersInternalContextValue {
  readonly backLabel: string
  readonly doneLabel: string
  readonly clearFacetLabel: string
  readonly registerMountedFacet: (facetId: string) => () => void
  readonly drilldownController: DrilldownController | undefined
  readonly activeFacet: string | null
  readonly onSheetRootSectionChange: (sectionId: string | null) => void
}

const DEFAULT_SHEET_FILTERS_INTERNAL: SheetFiltersInternalContextValue =
  Object.freeze({
    backLabel: "Back",
    doneLabel: "Done",
    clearFacetLabel: "Clear",
    registerMountedFacet: noopCleanup,
    drilldownController: undefined,
    activeFacet: null,
    onSheetRootSectionChange: noopSectionChange,
  })

const SheetFiltersInternalContext =
  createContext<SheetFiltersInternalContextValue>(
    DEFAULT_SHEET_FILTERS_INTERNAL,
  )

const SheetFiltersShowCloseContext = createContext<boolean>(true)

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
  const handleClearClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (!canClear || onClear === undefined) {
      return
    }
    const wasFocused = document.activeElement === event.currentTarget
    onClear()
    if (wasFocused) {
      const fallbackTarget = resolveClearFocusFallback()
      if (fallbackTarget !== null && fallbackTarget.isConnected) {
        fallbackTarget.focus()
      }
    }
  }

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
            <Button
              type="button"
              variant="ghost"
              size="lg"
              data-filters-part="facet-done"
              onClick={onBack}
              className={HUB_FACET_HEADER_ACTION_CLASS}
            >
              {doneLabel}
            </Button>
          </>
        }
      />
      <div
        data-slot="adaptive-filters-facet-body"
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
      "data-slot": "adaptive-filters-facet-content",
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
export function SheetHubFacetShell({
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
  const internal = use(SheetFiltersInternalContext)
  const { registerMountedFacet } = internal
  const showCloseButton = use(SheetFiltersShowCloseContext)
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
      <Button
        ref={mergedRowButtonRef}
        type="button"
        variant="ghost"
        disabled={disabled}
        data-slot="adaptive-filters-facet-trigger"
        data-facet={name}
        data-surface="sheet"
        data-active={activeCount > 0 ? "" : undefined}
        aria-expanded={isActive}
        onPointerDown={handleRowPointerDown}
        onKeyDown={handleRowKeyDown}
        onClick={handleRowClick}
        className={HUB_FACET_TRIGGER_ROW_CLASS}
      >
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
              data-slot="adaptive-filters-facet-summary"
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
      </Button>

      {isPanelMounted
        ? createPortal(
            <SheetHubFacetPanel
              name={name}
              title={title}
              headingId={headingId}
              backLabel={internal.backLabel}
              clearFacetLabel={internal.clearFacetLabel}
              doneLabel={internal.doneLabel}
              clearSheetCloseButton={showCloseButton}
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

export interface SheetFiltersRootProps {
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

export function SheetFiltersRoot({
  open,
  modal,
  disablePointerDismissal,
  isOpenControlled,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  activeFacet,
  onSheetRootSectionChange,
  resetDrilldownRef,
  backLabel,
  doneLabel,
  clearFacetLabel,
  registerMountedFacet,
  children,
}: SheetFiltersRootProps) {
  const drilldownController = useDrilldownController()

  useIsomorphicLayoutEffect(() => {
    resetDrilldownRef.current = (options) => {
      drilldownController.reset(undefined, options)
    }
    return () => {
      resetDrilldownRef.current = null
    }
  }, [drilldownController, resetDrilldownRef])

  const handleSheetOpenChange = useCallback(
    (nextOpen: boolean, details: OverlaySurfaceChangeEventDetails) => {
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
        onOpenChange,
        { isOpenControlled },
      )
    },
    [drilldownController, isOpenControlled, onOpenChange],
  )

  const internalValue = useMemo<SheetFiltersInternalContextValue>(
    () => ({
      backLabel,
      doneLabel,
      clearFacetLabel,
      registerMountedFacet,
      drilldownController,
      activeFacet,
      onSheetRootSectionChange,
    }),
    [
      activeFacet,
      backLabel,
      clearFacetLabel,
      doneLabel,
      drilldownController,
      onSheetRootSectionChange,
      registerMountedFacet,
    ],
  )

  return (
    <SheetFiltersInternalContext value={internalValue}>
      <SheetSurfaceRoot
        open={open}
        modal={modal}
        disablePointerDismissal={disablePointerDismissal}
        onOpenChange={handleSheetOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={actionsRef}
      >
        {children}
      </SheetSurfaceRoot>
    </SheetFiltersInternalContext>
  )
}

export interface SheetFiltersContentProps extends Omit<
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

export function SheetFiltersContent({
  edge,
  modal,
  open,
  mode,
  showCloseButton,
  closeIcon,
  initialFocus,
  finalFocus,
  getDismissTriggerElement,
  className,
  innerClassName,
  ref,
  children,
  ...props
}: SheetFiltersContentProps) {
  const internal = use(SheetFiltersInternalContext)

  return (
    <SheetFiltersShowCloseContext value={showCloseButton}>
      <SheetSurfaceContent
        ref={ref}
        edge={edge}
        modal={modal}
        showCloseButton={showCloseButton}
        closeIcon={closeIcon}
        open={open}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        getDismissTriggerElement={getDismissTriggerElement}
        componentName="AdaptiveFilters"
        warnMissingAccessibleName={false}
        innerDataSlot="adaptive-filters-inner"
        innerClassName={innerClassName}
        data-filters-content=""
        data-mode={mode}
        className={cn("gap-0 overflow-hidden p-0", className)}
        {...props}
      >
        <DrilldownProvider
          controlledSectionId={internal.activeFacet}
          onRootSectionChange={internal.onSheetRootSectionChange}
          controller={internal.drilldownController}
          className="min-h-0 flex-1"
        >
          <ResponsivePickerFrame
            surface="sheet"
            edge={edge}
            data-slot="adaptive-filters-frame"
            // overflow-y-auto: fallback scroll when no AdaptiveFiltersList mounts; child sections supply px-2/p-4
            className="[&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto"
          >
            {children}
          </ResponsivePickerFrame>
        </DrilldownProvider>
      </SheetSurfaceContent>
    </SheetFiltersShowCloseContext>
  )
}

/**
 * Opt-in `sheetSurface` adapter passed to `<AdaptiveFilters sheetSurface={sheetFiltersSurface}>`
 * to unlock `"sheet"` / `"sheet-*"` adaptation, `sheetProps`, and single-portal
 * Sheet drill-down filter hub navigation while keeping default `AdaptiveFilters`
 * installs literal `0 B` stock `Sheet` and `0 B` `responsive-drilldown`.
 */
export const sheetFiltersSurface = Object.freeze({
  kind: "sheet" as const,
  Root: SheetFiltersRoot,
  Trigger: SheetSurfaceTrigger,
  Content: SheetFiltersContent,
  Header: SheetSurfaceHeader,
  Title: SheetSurfaceTitle,
  Description: SheetSurfaceDescription,
  Close: SheetSurfaceClose,
  HubFacetShell: SheetHubFacetShell,
})
