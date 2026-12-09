"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { cn } from "cn"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DrawerSurfaceClose,
  DrawerSurfaceContent,
  DrawerSurfaceDescription,
  DrawerSurfaceHeader,
  DrawerSurfaceRoot,
  DrawerSurfaceTitle,
  DrawerSurfaceTrigger,
  useNestedDrawerFinalFocus,
} from "@/components/ui/drawer-surface"
import {
  ResponsivePickerFrame,
  useTouchSafeInitialFocus,
  type PickerInitialFocusTarget,
} from "@/components/ui/responsive-picker-frame"
import {
  edgeToDrawerSwipeDirection,
  isVerticalEdge,
  type OverlayDrawerOptions,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfaceFinalFocus,
  type OverlaySurfacePrimitiveActions,
} from "@/lib/overlay-surface-contract"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import type { EdgeDirection, OverlayModalMode } from "@/lib/responsive-engine"
import {
  useResponsiveFiltersActions,
  useResponsiveFiltersSelector,
  type HubFacetShellProps,
  type ResponsiveFiltersState,
} from "@/lib/responsive-filters-context"

const CHEVRON_RIGHT_ICON = (
  <ChevronRightIcon
    aria-hidden="true"
    className="shrink-0 text-muted-foreground rtl:rotate-180"
  />
)

const BACK_CHEVRON_ICON = (
  <ChevronLeftIcon
    aria-hidden="true"
    data-icon="inline-start"
    className="rtl:rotate-180"
  />
)

const SUB_BACK_BUTTON_CLASS =
  "relative shrink-0 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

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

function noopCleanup(): () => void {
  return () => {}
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

function resolveTargetElement(
  target: PickerInitialFocusTarget | undefined,
): HTMLElement | null {
  if (target === undefined) {
    return null
  }
  return typeof target === "function" ? target() : target.current
}

interface DrawerFiltersInternalContextValue {
  readonly backLabel: string
  readonly doneLabel: string
  readonly clearFacetLabel: string
  readonly showSwipeHandle: boolean | undefined
  readonly drawerModal: OverlayModalMode
  readonly drawerDisablePointerDismissal: boolean | undefined
  readonly registerMountedFacet: (facetId: string) => () => void
}

const DEFAULT_DRAWER_FILTERS_INTERNAL: DrawerFiltersInternalContextValue =
  Object.freeze({
    backLabel: "Back",
    doneLabel: "Done",
    clearFacetLabel: "Clear",
    showSwipeHandle: undefined,
    drawerModal: true,
    drawerDisablePointerDismissal: undefined,
    registerMountedFacet: noopCleanup,
  })

const DrawerFiltersInternalContext =
  createContext<DrawerFiltersInternalContextValue>(
    DEFAULT_DRAWER_FILTERS_INTERNAL,
  )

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
 * Default Drawer facet shell mounting a React-tree-nested host `<Drawer>`
 * inheriting the parent hub's Edge Direction (`--nested-drawers`,
 * `--stack-scale`, `isTopmost` isolation, per-facet `VirtualKeyboardProvider`,
 * and native Drawer sub-header with persistent Clear / Done controls) with
 * literal `0 B` `sheet.tsx` and `0 B` `responsive-drilldown.tsx`.
 */
export function DrawerHubFacetShell({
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
  const internal = use(DrawerFiltersInternalContext)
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

  const hasVisibleTitle =
    title !== undefined &&
    title !== null &&
    (typeof title !== "string" || title.trim().length > 0)

  return (
    <Drawer
      open={isOpen}
      onOpenChange={handleNestedOpenChange}
      modal={internal.drawerModal}
      disablePointerDismissal={internal.drawerDisablePointerDismissal}
      swipeDirection={edgeToDrawerSwipeDirection(edge)}
      showSwipeHandle={internal.showSwipeHandle}
    >
      <DrawerTrigger
        ref={rowButtonRef}
        disabled={disabled}
        data-slot="systheme-filters-facet-trigger"
        data-facet={name}
        data-surface="drawer"
        data-active={activeCount > 0 ? "" : undefined}
        render={HUB_FACET_TRIGGER_ROW_BUTTON}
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
      </DrawerTrigger>

      <DrawerSurfaceContent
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
        <DrawerSurfaceHeader
          edge={edge}
          clearCloseButton={false}
          data-drilldown-part="sub-header"
          data-filters-part="facet-header"
          className="flex-row items-center gap-1 border-b ps-2 pe-2 py-1 text-start group-data-[swipe-axis=y]/drawer-popup:text-start md:gap-1 md:text-start"
        >
          <DrawerClose
            data-drilldown-part="sub-back"
            aria-label={internal.backLabel}
            render={
              <Button
                ref={backButtonRef}
                type="button"
                variant="ghost"
                size="lg"
                className={SUB_BACK_BUTTON_CLASS}
              />
            }
          >
            {BACK_CHEVRON_ICON}
            <span>{internal.backLabel}</span>
          </DrawerClose>
          <DrawerTitle
            data-drilldown-part="sub-title"
            className="min-w-0 flex-1 truncate pe-2"
          >
            {hasVisibleTitle ? (
              title
            ) : (
              <span className="sr-only">Submenu</span>
            )}
          </DrawerTitle>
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
              {internal.clearFacetLabel}
            </Button>
          ) : null}
          <DrawerClose
            data-filters-part="facet-done"
            render={HUB_FACET_DONE_BUTTON}
          >
            {internal.doneLabel}
          </DrawerClose>
        </DrawerSurfaceHeader>
        <div
          data-slot="systheme-filters-facet-body"
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          {children}
        </div>
      </DrawerSurfaceContent>
    </Drawer>
  )
}

export interface DrawerFiltersRootProps {
  readonly open: boolean
  readonly edge: EdgeDirection
  readonly modal: OverlayModalMode
  readonly drawerProps?: OverlayDrawerOptions | undefined
  readonly onOpenChange: (
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<OverlaySurfacePrimitiveActions | null> | undefined
  readonly backLabel: string
  readonly doneLabel: string
  readonly clearFacetLabel: string
  readonly registerMountedFacet: (facetId: string) => () => void
  readonly children?: ReactNode | undefined
}

export function DrawerFiltersRoot({
  open,
  edge,
  modal,
  drawerProps,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  backLabel,
  doneLabel,
  clearFacetLabel,
  registerMountedFacet,
  children,
}: DrawerFiltersRootProps) {
  const internalValue = useMemo<DrawerFiltersInternalContextValue>(
    () => ({
      backLabel,
      doneLabel,
      clearFacetLabel,
      showSwipeHandle: drawerProps?.showSwipeHandle,
      drawerModal: modal,
      drawerDisablePointerDismissal: drawerProps?.disablePointerDismissal,
      registerMountedFacet,
    }),
    [
      backLabel,
      clearFacetLabel,
      doneLabel,
      drawerProps?.disablePointerDismissal,
      drawerProps?.showSwipeHandle,
      modal,
      registerMountedFacet,
    ],
  )

  const allowVerticalSnapPoints = isVerticalEdge(edge)

  return (
    <DrawerFiltersInternalContext value={internalValue}>
      <DrawerSurfaceRoot
        open={open}
        edge={edge}
        modal={modal}
        swipeDirection={edgeToDrawerSwipeDirection(edge)}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        disablePointerDismissal={drawerProps?.disablePointerDismissal}
        onOpenChange={onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={actionsRef}
        snapPoints={
          allowVerticalSnapPoints ? drawerProps?.snapPoints : undefined
        }
        snapPoint={allowVerticalSnapPoints ? drawerProps?.snapPoint : undefined}
        defaultSnapPoint={
          allowVerticalSnapPoints ? drawerProps?.defaultSnapPoint : undefined
        }
        onSnapPointChange={
          allowVerticalSnapPoints ? drawerProps?.onSnapPointChange : undefined
        }
        snapToSequentialPoints={
          allowVerticalSnapPoints
            ? drawerProps?.snapToSequentialPoints
            : undefined
        }
      >
        {children}
      </DrawerSurfaceRoot>
    </DrawerFiltersInternalContext>
  )
}

export interface DrawerFiltersContentProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly edge: EdgeDirection
  readonly open: boolean
  readonly mode: "immediate" | "staged"
  readonly showCloseButton: boolean
  readonly closeIcon?: ReactNode | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: OverlaySurfaceFinalFocus | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

export function DrawerFiltersContent({
  edge,
  open,
  mode,
  showCloseButton,
  closeIcon,
  initialFocus,
  finalFocus,
  className,
  innerClassName,
  ref,
  children,
  ...props
}: DrawerFiltersContentProps) {
  return (
    <DrawerSurfaceContent
      ref={ref}
      edge={edge}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      open={open}
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      componentName="SysthemeFilters"
      warnMissingAccessibleName={false}
      innerDataSlot="systheme-filters-inner"
      innerClassName={innerClassName}
      data-filters-content=""
      data-mode={mode}
      className={cn("gap-0 overflow-hidden p-0", className)}
      {...props}
    >
      <ResponsivePickerFrame
        surface="drawer"
        edge={edge}
        data-slot="systheme-filters-frame"
        // overflow-y-auto: fallback scroll when no SysthemeFiltersList mounts; child sections supply px-2/p-4
        className="[&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto"
      >
        {children}
      </ResponsivePickerFrame>
    </DrawerSurfaceContent>
  )
}

export const drawerFiltersSurface = Object.freeze({
  kind: "drawer" as const,
  Root: DrawerFiltersRoot,
  Trigger: DrawerSurfaceTrigger,
  Content: DrawerFiltersContent,
  Header: DrawerSurfaceHeader,
  Title: DrawerSurfaceTitle,
  Description: DrawerSurfaceDescription,
  Close: DrawerSurfaceClose,
  HubFacetShell: DrawerHubFacetShell,
})
