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
  type CSSProperties,
  type FocusEvent,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react"
import { createPortal } from "react-dom"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveSheetContentShell,
  createOverlayChangeEventDetails,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOptionalResponsiveOverlay,
  useOptionalResponsiveOverlaySurface,
  useTitleRegistry,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type SyntheticOverlayChangeEventDetails,
} from "@/components/ui/responsive-overlay"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import {
  getResolvedSurfaceEdge,
  resolveSurfaceEdge,
  toDrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
} from "@/lib/responsive-engine"
import {
  ACTION_SHEET_ROW_BASE_CLASS,
  isEditableElement,
  isRtlElement,
  getEnabledMenuItems,
  handleActionSheetRowKeyDown,
  renderInOptionalActionSheetSlot,
  useMenuSurfaceAttrs,
  useNestedDrawerFinalFocus,
  useOptionalResponsiveMenu,
  useOptionalResponsiveMenuStable,
  useSlotRegistrationCounter,
  useWarnStandaloneActionSheetChrome,
  ResponsiveMenuProvider,
  ActionSheetDrilldownContext,
  ActionSheetDrilldownStableContext,
  useOptionalActionSheetDrilldown,
  ActionSheetDrilldownProvider,
  type ActionSheetDrilldownContextValue,
  type ActionSheetDrilldownStableValue,
} from "@/components/ui/responsive-action-sheet-core"
import {
  resolveActionSheetRowTabIndex,
  useActionSheetRovingTabIndex,
  ActionSheetList,
  ActionSheetGroupContext,
  ActionSheetRovingContext,
  type ActionSheetListPortalRuntime,
  type ActionSheetRovingStore,
} from "@/components/ui/responsive-action-sheet-items"

const CHEVRON_RIGHT_ICON = (
  <ChevronRightIcon aria-hidden="true" className="ml-auto" />
)
const CHEVRON_LEFT_ICON = (
  <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
)

export {
  type ActionSheetEscapeDismissTarget,
  type ActionSheetDrilldownControllerBinding,
  type ActionSheetDrilldownController,
  useActionSheetDrilldownController,
  useMenuAdaptedOpenChangeHandlers,
  type UseMenuAdaptedOpenChangeHandlersOptions,
  type UseNestedDrawerFinalFocusOptions,
  useNestedDrawerFinalFocus,
  type ResponsiveMenuStableState,
  type ResponsiveMenuStableContextValue,
  type ResponsiveMenuState,
  type ResponsiveMenuActions,
  type ResponsiveMenuContextValue,
  useResponsiveMenu,
  useOptionalResponsiveMenuStable,
  type ResponsiveMenuProviderProps,
  ResponsiveMenuProvider,
  type ActionSheetDrilldownEntry,
  type ActionSheetDrilldownRemoveOptions,
  type ActionSheetDrilldownState,
  type ActionSheetDrilldownActions,
  type ActionSheetDrilldownMeta,
  type ActionSheetDrilldownContextValue,
  useOptionalActionSheetDrilldown,
  type ActionSheetDrilldownProviderProps,
  ActionSheetDrilldownProvider,
} from "@/components/ui/responsive-action-sheet-core"
export {
  type ActionSheetListState,
  type ActionSheetListProps,
  ActionSheetList,
  type ActionSheetGroupState,
  type ActionSheetGroupProps,
  ActionSheetGroup,
  type ActionSheetLabelState,
  type ActionSheetLabelProps,
  ActionSheetLabel,
  type ActionSheetItemState,
  type ActionSheetItemProps,
  ActionSheetItem,
  type ActionSheetItemChangeEventDetails,
  type ActionSheetSelectableItemState,
  type ActionSheetCheckboxItemProps,
  ActionSheetCheckboxItem,
  type ActionSheetRadioGroupState,
  type ActionSheetRadioGroupProps,
  ActionSheetRadioGroup,
  type ActionSheetRadioItemProps,
  ActionSheetRadioItem,
  type ActionSheetSeparatorProps,
  ActionSheetSeparator,
  type ActionSheetShortcutProps,
  ActionSheetShortcut,
} from "@/components/ui/responsive-action-sheet-items"

export interface ActionSheetSubHeaderProps extends Omit<
  ComponentProps<"div">,
  "title"
> {
  readonly surface: "drawer" | "sheet"
  readonly title?: ReactNode | undefined
  readonly titleId?: string | undefined
  readonly backLabel?: string | undefined
  readonly onBack?: ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly backButtonRef?: Ref<HTMLButtonElement> | undefined
  readonly trailingActions?: ReactNode | undefined
  readonly clearSheetCloseButton?: boolean | undefined
}

const SUB_BACK_BUTTON_CLASS =
  "relative shrink-0 gap-1 px-2 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

/**
 * Unified submenu / drill-down Back header composing stock `<Button variant="ghost" size="lg">`
 * (wrapped in `<DrawerClose render={...}>` on Drawer) with a centered >= 44px touch hit target
 * and `text-base` heading parity across Drawer and Sheet.
 */
export function ActionSheetSubHeader({
  surface,
  title,
  titleId,
  backLabel = "Back",
  onBack,
  backButtonRef,
  trailingActions,
  clearSheetCloseButton = surface === "sheet",
  className,
  ...props
}: ActionSheetSubHeaderProps) {
  return (
    <div
      data-slot="action-sheet-sub-header"
      className={cn(
        "flex shrink-0 items-center gap-1 border-b px-2",
        surface === "sheet" ? "py-2" : "py-1",
        clearSheetCloseButton && "pe-12",
        className,
      )}
      {...props}
    >
      {surface === "drawer" ? (
        <>
          <DrawerClose
            data-action-sheet-part="sub-back"
            aria-label={backLabel}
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
            {CHEVRON_LEFT_ICON}
            <span>{backLabel}</span>
          </DrawerClose>
          <DrawerTitle
            id={titleId}
            data-action-sheet-part="sub-title"
            className="min-w-0 flex-1 truncate pr-2"
          >
            {title ?? <span className="sr-only">{backLabel}</span>}
          </DrawerTitle>
        </>
      ) : (
        <>
          <Button
            ref={backButtonRef}
            type="button"
            variant="ghost"
            size="lg"
            data-action-sheet-part="sub-back"
            aria-label={backLabel}
            onClick={onBack}
            className={SUB_BACK_BUTTON_CLASS}
          >
            {CHEVRON_LEFT_ICON}
            <span>{backLabel}</span>
          </Button>
          <h3
            id={titleId}
            data-slot="action-sheet-sub-title"
            data-action-sheet-part="sub-title"
            className="min-w-0 flex-1 truncate font-heading text-base font-medium text-foreground"
          >
            {title ?? <span className="sr-only">{backLabel}</span>}
          </h3>
        </>
      )}
      {trailingActions}
    </div>
  )
}

interface ActionSheetSubStateValue {
  readonly open: boolean
  readonly isActive: boolean
  readonly disabled: boolean
  readonly title: ReactNode | undefined
  readonly capturedTitle: string
}

export type ActionSheetSubChangeEventReason =
  | "trigger-press"
  | "close-press"
  | "escape-key"
  | "close-watcher"
  | "outside-press"
  | "item-press"
  | "imperative-action"
  | "none"

export type ActionSheetSubChangeEventDetails =
  | DrawerPrimitive.Root.ChangeEventDetails
  | SyntheticOverlayChangeEventDetails<ActionSheetSubChangeEventReason>

interface ActionSheetSubActionsValue {
  readonly setCapturedTitle: (title: string) => void
  readonly setTriggerElement: (element: HTMLElement | null) => void
  readonly getTriggerElement: () => HTMLElement | null
  readonly openSub: (
    capturedLabel: string,
    triggerElement: HTMLElement | null,
    nativeEvent?: Event,
  ) => void
  readonly closeSub: (eventDetails?: ActionSheetSubChangeEventDetails) => void
}

interface ActionSheetSubMetaValue {
  readonly id: string
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly loopFocus: boolean | undefined
}

const ActionSheetSubStateContext =
  createContext<ActionSheetSubStateValue | null>(null)
const ActionSheetSubActionsContext =
  createContext<ActionSheetSubActionsValue | null>(null)
const ActionSheetSubMetaContext = createContext<ActionSheetSubMetaValue | null>(
  null,
)

function useActionSheetSubState(): ActionSheetSubStateValue {
  const context = use(ActionSheetSubStateContext)
  if (context === null) {
    throw new Error(
      "ActionSheetSubTrigger and ActionSheetSubContent must be used within an ActionSheetSub.",
    )
  }
  return context
}

function useActionSheetSubActions(): ActionSheetSubActionsValue {
  const context = use(ActionSheetSubActionsContext)
  if (context === null) {
    throw new Error(
      "ActionSheetSubTrigger and ActionSheetSubContent must be used within an ActionSheetSub.",
    )
  }
  return context
}

function useActionSheetSubMeta(): ActionSheetSubMetaValue {
  const context = use(ActionSheetSubMetaContext)
  if (context === null) {
    throw new Error(
      "ActionSheetSubTrigger and ActionSheetSubContent must be used within an ActionSheetSub.",
    )
  }
  return context
}

export interface ActionSheetSubProps {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: ActionSheetSubChangeEventDetails) => void)
    | undefined
  readonly children: ReactNode
}

export function ActionSheetSub({
  id: idProp,
  title,
  open: openProp,
  defaultOpen = false,
  disabled = false,
  loopFocus,
  onOpenChange,
  children,
}: ActionSheetSubProps) {
  const { defaultEdge } = useResponsiveConfig()
  const menuContext = useOptionalResponsiveMenuStable()
  const drilldown = useOptionalActionSheetDrilldown()
  const drilldownStable = use(ActionSheetDrilldownStableContext)
  const generatedId = useId()
  const subId = idProp ?? generatedId

  const resolvedSurface: "drawer" | "sheet" =
    menuContext?.state.surface === "sheet" ||
    (menuContext === null && drilldown !== null)
      ? "sheet"
      : "drawer"
  const resolvedEdge = resolveSurfaceEdge(
    resolvedSurface,
    menuContext?.state.edge,
    defaultEdge,
  )

  const isControlled = openProp !== undefined
  const [uncontrolledDrawerOpen, setUncontrolledDrawerOpen] = useState<boolean>(
    () => defaultOpen && !disabled,
  )
  const [sheetDefaultDismissed, setSheetDefaultDismissed] =
    useState<boolean>(false)
  const drawerOpen = isControlled ? openProp : uncontrolledDrawerOpen

  const [capturedTitle, setCapturedTitle] = useState<string>("")
  const triggerElementRef = useRef<HTMLElement | null>(null)
  const onOpenChangeRef = useRef(onOpenChange)
  const titleRef = useRef(title)
  const capturedTitleRef = useRef(capturedTitle)

  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange
    titleRef.current = title
    capturedTitleRef.current = capturedTitle
  }, [capturedTitle, onOpenChange, title])

  const drilldownSetTrigger = drilldownStable?.setTriggerElement
  const drilldownPush = drilldownStable?.actions.push
  const drilldownPop = drilldownStable?.actions.pop
  const drilldownRemove = drilldownStable?.actions.remove

  const setTriggerElement = useCallback(
    (element: HTMLElement | null) => {
      triggerElementRef.current = element
      drilldownSetTrigger?.(subId, element)
    },
    [drilldownSetTrigger, subId],
  )

  const getTriggerElement = useCallback(() => triggerElementRef.current, [])

  const handleDrawerOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ActionSheetSubChangeEventDetails) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      onOpenChangeRef.current?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }
      if (!isControlled) {
        setUncontrolledDrawerOpen(nextOpen)
      }
    },
    [disabled, isControlled],
  )

  const sheetStackIndex =
    resolvedSurface === "sheet" && drilldown !== null
      ? drilldown.state.path.findIndex((entry) => entry.id === subId)
      : -1
  const sheetInPath = sheetStackIndex !== -1
  const sheetIsActive =
    sheetInPath &&
    drilldown !== null &&
    sheetStackIndex === drilldown.state.path.length - 1

  const resolveSheetEntryTitle = useCallback((fallbackLabel?: string) => {
    const currentTitle = titleRef.current
    if (typeof currentTitle === "string" && currentTitle.length > 0) {
      return currentTitle
    }
    if (fallbackLabel !== undefined && fallbackLabel.length > 0) {
      return fallbackLabel
    }
    if (capturedTitleRef.current.length > 0) {
      return capturedTitleRef.current
    }
    return triggerElementRef.current?.textContent?.trim() ?? ""
  }, [])

  // Unmount cleanup on Sheet: remove subId from drilldown path so unmounting
  // an open submenu never strands the Sheet on a blank hidden root panel.
  useIsomorphicLayoutEffect(() => {
    if (resolvedSurface !== "sheet" || drilldownRemove === undefined) {
      return
    }
    return () => {
      drilldownRemove(subId, { notify: false })
      drilldownSetTrigger?.(subId, null)
    }
  }, [drilldownRemove, drilldownSetTrigger, resolvedSurface, subId])

  useIsomorphicLayoutEffect(() => {
    if (
      resolvedSurface !== "sheet" ||
      drilldownPush === undefined ||
      isControlled ||
      !defaultOpen ||
      disabled ||
      sheetDefaultDismissed ||
      sheetInPath
    ) {
      return
    }
    drilldownPush({
      id: subId,
      title: resolveSheetEntryTitle(),
      triggerElement: triggerElementRef.current,
      onBeforeClose: (closeDetails: ResponsiveOverlayChangeEventDetails) => {
        onOpenChangeRef.current?.(
          false,
          closeDetails as ActionSheetSubChangeEventDetails,
        )
      },
      onAfterClose: () => {
        setSheetDefaultDismissed(true)
      },
    })
  }, [
    defaultOpen,
    disabled,
    drilldownPush,
    isControlled,
    resolveSheetEntryTitle,
    resolvedSurface,
    sheetDefaultDismissed,
    sheetInPath,
    subId,
  ])

  useIsomorphicLayoutEffect(() => {
    if (
      resolvedSurface !== "sheet" ||
      drilldownPush === undefined ||
      drilldownRemove === undefined ||
      !isControlled
    ) {
      return
    }
    if (openProp && !disabled && !sheetInPath) {
      drilldownPush({
        id: subId,
        title: resolveSheetEntryTitle(),
        triggerElement: triggerElementRef.current,
        onRequestClose: (closeDetails: ResponsiveOverlayChangeEventDetails) => {
          onOpenChangeRef.current?.(
            false,
            closeDetails as ActionSheetSubChangeEventDetails,
          )
        },
      })
    } else if ((!openProp || disabled) && sheetInPath) {
      drilldownRemove(subId, { notify: false })
    }
  }, [
    disabled,
    drilldownPush,
    drilldownRemove,
    isControlled,
    openProp,
    resolveSheetEntryTitle,
    resolvedSurface,
    sheetInPath,
    subId,
  ])

  const openSub = useCallback(
    (
      capturedLabel: string,
      triggerElement: HTMLElement | null,
      nativeEvent?: Event,
    ) => {
      if (disabled) {
        return
      }
      const eventDetails = createOverlayChangeEventDetails({
        reason: "trigger-press",
        event: nativeEvent,
        trigger: triggerElement ?? undefined,
      })
      if (resolvedSurface === "sheet") {
        onOpenChangeRef.current?.(true, eventDetails)
        if (isControlled || eventDetails.isCanceled) {
          return
        }
        const entryTitle =
          typeof titleRef.current === "string" && titleRef.current.length > 0
            ? titleRef.current
            : capturedLabel
        drilldownPush?.({
          id: subId,
          title: entryTitle,
          triggerElement,
          onBeforeClose: (
            closeDetails: ResponsiveOverlayChangeEventDetails,
          ) => {
            onOpenChangeRef.current?.(
              false,
              closeDetails as ActionSheetSubChangeEventDetails,
            )
          },
          onAfterClose: () => {
            setSheetDefaultDismissed(true)
          },
        })
        return
      }
      handleDrawerOpenChange(true, eventDetails)
    },
    [
      disabled,
      drilldownPush,
      handleDrawerOpenChange,
      isControlled,
      resolvedSurface,
      subId,
    ],
  )

  const closeSub = useCallback(
    (eventDetails?: ActionSheetSubChangeEventDetails) => {
      const closeDetails =
        eventDetails ??
        createOverlayChangeEventDetails({ reason: "close-press" })
      if (resolvedSurface === "sheet") {
        if (isControlled) {
          onOpenChangeRef.current?.(false, closeDetails)
          return
        }
        drilldownPop?.(closeDetails)
        return
      }
      handleDrawerOpenChange(false, closeDetails)
    },
    [drilldownPop, handleDrawerOpenChange, isControlled, resolvedSurface],
  )

  let subOpen: boolean
  let subIsActive: boolean
  if (resolvedSurface === "sheet") {
    const allowed = !isControlled || (Boolean(openProp) && !disabled)
    subOpen = allowed && sheetInPath
    subIsActive = allowed && sheetIsActive
  } else {
    subOpen = drawerOpen && !disabled
    subIsActive = subOpen
  }

  const stateValue = useMemo<ActionSheetSubStateValue>(
    () => ({
      open: subOpen,
      isActive: subIsActive,
      disabled,
      title,
      capturedTitle,
    }),
    [capturedTitle, disabled, subIsActive, subOpen, title],
  )

  const actionsValue = useMemo<ActionSheetSubActionsValue>(
    () => ({
      setCapturedTitle,
      setTriggerElement,
      getTriggerElement,
      openSub,
      closeSub,
    }),
    [closeSub, getTriggerElement, openSub, setTriggerElement],
  )

  const metaValue = useMemo<ActionSheetSubMetaValue>(
    () => ({
      id: subId,
      surface: resolvedSurface,
      edge: resolvedEdge,
      loopFocus,
    }),
    [loopFocus, resolvedEdge, resolvedSurface, subId],
  )

  const content =
    resolvedSurface === "drawer" ? (
      <Drawer
        open={drawerOpen && !disabled}
        onOpenChange={handleDrawerOpenChange}
        swipeDirection={toDrawerSwipeDirection(resolvedEdge)}
      >
        {children}
      </Drawer>
    ) : (
      children
    )

  return (
    <ActionSheetSubMetaContext value={metaValue}>
      <ActionSheetSubActionsContext value={actionsValue}>
        <ActionSheetSubStateContext value={stateValue}>
          {content}
        </ActionSheetSubStateContext>
      </ActionSheetSubActionsContext>
    </ActionSheetSubMetaContext>
  )
}

export type ActionSheetSubTriggerState = {
  readonly open: boolean
  readonly disabled: boolean
}

const ACTION_SHEET_SUB_TRIGGER_STATE_MAPPING = {
  open(value: boolean) {
    return value ? { "data-popup-open": "" } : null
  },
  disabled(value: boolean) {
    return value ? { "data-disabled": "" } : null
  },
}

export interface ActionSheetSubTriggerProps extends Omit<
  useRender.ComponentProps<"button", ActionSheetSubTriggerState>,
  "disabled" | "className" | "style"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetSubTriggerState) => CSSProperties | undefined)
    | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly nativeButton?: boolean | undefined
}

interface ActionSheetSheetSubTriggerProps extends Omit<
  ActionSheetSubTriggerProps,
  | "disabled"
  | "inset"
  | "nativeButton"
  | "onClick"
  | "onKeyDown"
  | "ref"
  | "tabIndex"
> {
  readonly open: boolean
  readonly disabled: boolean
  readonly inset: boolean
  readonly itemId: string
  readonly tabIndex: number | undefined
  readonly surfaceAttrs: {
    readonly "data-surface"?: string | undefined
    readonly "data-edge"?: EdgeDirection | undefined
  }
  readonly mergedRef: (value: HTMLButtonElement | null) => () => void
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void
  readonly onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
}

function ActionSheetSheetSubTrigger({
  render,
  className,
  style,
  children,
  open,
  disabled,
  inset,
  itemId,
  tabIndex,
  surfaceAttrs,
  mergedRef,
  type,
  onClick,
  onKeyDown,
  ...props
}: ActionSheetSheetSubTriggerProps) {
  const state: ActionSheetSubTriggerState = {
    open,
    disabled,
  }

  const defaultButtonProps =
    render === undefined
      ? {
          type: type ?? "button",
          disabled,
        }
      : {
          ...(type !== undefined ? { type } : {}),
        }

  return useRender<ActionSheetSubTriggerState, HTMLElement>({
    defaultTagName: "button",
    render,
    ref: mergedRef as Ref<HTMLElement>,
    state,
    stateAttributesMapping: ACTION_SHEET_SUB_TRIGGER_STATE_MAPPING,
    props: {
      role: "menuitem",
      "aria-haspopup": "menu",
      "aria-expanded": open,
      "aria-disabled": disabled ? "true" : undefined,
      "data-slot": "action-sheet-sub-trigger",
      "data-action-sheet-item-id": itemId,
      ...surfaceAttrs,
      "data-inset": inset ? "" : undefined,
      tabIndex: resolveActionSheetRowTabIndex(
        tabIndex,
        render !== undefined,
        disabled,
      ),
      className: cn(ACTION_SHEET_ROW_BASE_CLASS, className),
      style: typeof style === "function" ? style(state) : style,
      ...defaultButtonProps,
      ...props,
      onClick,
      onKeyDown,
      children: (
        <>
          {children}
          {CHEVRON_RIGHT_ICON}
        </>
      ),
    },
  })
}

export function ActionSheetSubTrigger({
  render,
  className,
  children,
  inset = false,
  disabled = false,
  nativeButton,
  type,
  onClick,
  onKeyDown,
  tabIndex: tabIndexProp,
  ref,
  ...props
}: ActionSheetSubTriggerProps) {
  const menuContext = useOptionalResponsiveMenuStable()
  const subState = useActionSheetSubState()
  const subActions = useActionSheetSubActions()
  const subMeta = useActionSheetSubMeta()
  const surfaceAttrs = useMenuSurfaceAttrs(menuContext)

  const isDisabled = disabled || subState.disabled
  const { itemId, tabIndex } = useActionSheetRovingTabIndex(
    isDisabled,
    tabIndexProp,
  )

  const { setTriggerElement, setCapturedTitle, openSub } = subActions
  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, setTriggerElement)

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target)
    ) {
      return
    }
    if (isDisabled) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    const label = event.currentTarget.textContent?.trim() ?? ""
    setCapturedTitle(label)
    onClick?.(event)

    if (subMeta.surface === "sheet") {
      openSub(label, event.currentTarget, event.nativeEvent)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event)
    if (
      event.defaultPrevented ||
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target) ||
      isEditableElement(event.target)
    ) {
      return
    }

    const openKey = isRtlElement(event.currentTarget)
      ? "ArrowLeft"
      : "ArrowRight"

    if (event.key === openKey && !isDisabled) {
      event.preventDefault()
      const label = event.currentTarget.textContent?.trim() ?? ""
      setCapturedTitle(label)
      openSub(label, event.currentTarget, event.nativeEvent)
      return
    }

    handleActionSheetRowKeyDown(event, isDisabled)
  }

  if (subMeta.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergedRef}
        type={render === undefined ? (type ?? "button") : type}
        nativeButton={nativeButton}
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={subState.open}
        aria-disabled={isDisabled ? "true" : undefined}
        disabled={isDisabled}
        tabIndex={resolveActionSheetRowTabIndex(
          tabIndex,
          render !== undefined,
          isDisabled,
        )}
        data-slot="action-sheet-sub-trigger"
        data-action-sheet-item-id={itemId}
        {...surfaceAttrs}
        data-inset={inset ? "" : undefined}
        data-disabled={isDisabled ? "" : undefined}
        // Static literal required by @shadcn/lint `require-static-classes` on stock DrawerTrigger;
        // must match ACTION_SHEET_ROW_BASE_CLASS.
        className={cn(
          "group/action-sheet-item relative flex min-h-11 w-full cursor-default items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-popover-foreground outline-hidden select-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground not-data-[variant=destructive]:focus-visible:**:text-accent-foreground active:bg-accent/80 data-inset:pl-9 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
          className,
        )}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        render={render as DrawerPrimitive.Trigger.Props["render"]}
        {...(props as Omit<
          DrawerPrimitive.Trigger.Props,
          | "ref"
          | "type"
          | "nativeButton"
          | "role"
          | "disabled"
          | "className"
          | "onClick"
          | "onKeyDown"
          | "render"
          | "children"
        >)}
      >
        {children}
        {CHEVRON_RIGHT_ICON}
      </DrawerTrigger>
    )
  }

  return (
    <ActionSheetSheetSubTrigger
      render={render}
      className={className}
      open={subState.open}
      disabled={isDisabled}
      inset={inset}
      itemId={itemId}
      tabIndex={tabIndex}
      surfaceAttrs={surfaceAttrs}
      mergedRef={mergedRef}
      type={type}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      {...props}
    >
      {children}
    </ActionSheetSheetSubTrigger>
  )
}

export type ActionSheetSubContentState = {
  readonly open: boolean
  readonly nested: boolean
}

export interface ActionSheetSubContentProps extends Omit<
  useRender.ComponentProps<"div", ActionSheetSubContentState>,
  "title" | "className" | "style"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetSubContentState) => CSSProperties | undefined)
    | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
}

export function ActionSheetSubContent({
  render,
  className,
  style,
  children,
  title: titleProp,
  backLabel = "Back",
  loopFocus: loopFocusProp,
  finalFocus: finalFocusProp,
  ...props
}: ActionSheetSubContentProps) {
  const subState = useActionSheetSubState()
  const subActions = useActionSheetSubActions()
  const subMeta = useActionSheetSubMeta()
  const menuContext = useOptionalResponsiveMenu()
  const drilldown = useOptionalActionSheetDrilldown()
  const drilldownStable = use(ActionSheetDrilldownStableContext)
  const titleId = useId()

  const closingAllRef = useRef(false)

  useIsomorphicLayoutEffect(() => {
    if (subState.open) {
      closingAllRef.current = false
    }
  }, [subState.open])

  const flushPendingPopFocus = drilldownStable?.flushPendingPopFocus
  useIsomorphicLayoutEffect(() => {
    if (subState.isActive) {
      flushPendingPopFocus?.()
    }
  }, [flushPendingPopFocus, subState.isActive])

  const parentCloseAll = menuContext?.actions.closeAll
  const drilldownReset = drilldownStable?.actions.reset
  const { closeSub, getTriggerElement } = subActions
  const { id: subId, surface: subSurface, edge: subEdge } = subMeta

  const closeAllFromSub = useCallback((): boolean => {
    const parentResult = parentCloseAll?.()
    if (parentResult === false) {
      return false
    }
    closingAllRef.current = true
    const itemCloseDetails = createOverlayChangeEventDetails({
      reason: "item-press",
    })
    if (subSurface === "sheet") {
      drilldownReset?.(itemCloseDetails)
    } else {
      closeSub(itemCloseDetails)
    }
    return true
  }, [closeSub, drilldownReset, parentCloseAll, subSurface])

  const resolvedFinalFocus = useNestedDrawerFinalFocus({
    parentOpen: menuContext?.state.open ?? true,
    getTriggerElement,
    closingAllRef,
    userFinalFocus: finalFocusProp,
  })

  const setBackButtonElement = drilldownStable?.setBackButtonElement
  const attachSheetBackButtonRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setBackButtonElement?.(subId, node)
    },
    [setBackButtonElement, subId],
  )

  const handleSheetBackClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      closeSub(
        createOverlayChangeEventDetails({
          reason: "close-press",
          event: event.nativeEvent,
          trigger: event.currentTarget,
        }),
      )
    },
    [closeSub],
  )

  const handleSubContainerKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (
        event.defaultPrevented ||
        !(event.target instanceof Node) ||
        !event.currentTarget.contains(event.target) ||
        isEditableElement(event.target)
      ) {
        return
      }

      const closeKey = isRtlElement(event.currentTarget)
        ? "ArrowRight"
        : "ArrowLeft"

      if (event.key === closeKey) {
        event.preventDefault()
        event.stopPropagation()
        closeSub(
          createOverlayChangeEventDetails({
            reason: "escape-key",
            event: event.nativeEvent,
          }),
        )
        return
      }

      if (
        event.key === "ArrowDown" &&
        event.target instanceof HTMLElement &&
        event.target.closest('[data-slot="action-sheet-sub-header"]') !== null
      ) {
        const listEl = event.currentTarget.querySelector<HTMLElement>(
          '[data-slot="action-sheet-list"][role="menu"]',
        )
        if (listEl === null) {
          return
        }
        const items = getEnabledMenuItems(listEl)
        if (items.length === 0) {
          return
        }
        event.preventDefault()
        const rovingTarget =
          items.find((item) => item.tabIndex === 0) ?? items[0]
        rovingTarget?.focus()
      }
    },
    [closeSub],
  )

  const stackEntry =
    subSurface === "sheet" && drilldown !== null
      ? drilldown.state.path.find((entry) => entry.id === subId)
      : undefined

  let resolvedTitle: ReactNode | undefined = titleProp ?? subState.title
  if (resolvedTitle === undefined) {
    if (subState.capturedTitle.length > 0) {
      resolvedTitle = subState.capturedTitle
    } else if (stackEntry?.title && stackEntry.title.length > 0) {
      resolvedTitle = stackEntry.title
    }
  }

  const resolvedLoopFocus =
    loopFocusProp ?? subMeta.loopFocus ?? menuContext?.state.loopFocus

  const subContentState: ActionSheetSubContentState = {
    open: subState.open,
    nested: true,
  }
  const slots = use(ActionSheetSurfaceSlotsContext)

  if (subSurface === "drawer") {
    return (
      <ResponsiveDrawerContentShell
        edge={subEdge}
        open={subState.open}
        finalFocus={resolvedFinalFocus}
        componentName="ActionSheetSub"
      >
        <ResponsiveMenuProvider
          isSubmenu
          open={subState.open}
          loopFocus={resolvedLoopFocus}
          closeCurrent={closeSub}
          closeAll={closeAllFromSub}
        >
          <div
            data-slot="action-sheet-sub-panel"
            className="flex min-h-0 flex-1 flex-col"
            onKeyDown={handleSubContainerKeyDown}
          >
            <ActionSheetSubHeader
              surface="drawer"
              title={resolvedTitle}
              titleId={titleId}
              backLabel={backLabel}
            />
            <ResponsiveOverlayBody dataSlot="action-sheet-sub-body">
              <ActionSheetList<ActionSheetSubContentState>
                aria-labelledby={titleId}
                loopFocus={resolvedLoopFocus}
                render={render}
                renderState={subContentState}
                style={style}
                className={cn("p-2 pb-4", className)}
                {...props}
              >
                {children}
              </ActionSheetList>
            </ResponsiveOverlayBody>
          </div>
        </ResponsiveMenuProvider>
      </ResponsiveDrawerContentShell>
    )
  }

  if (
    drilldown === null ||
    !subState.open ||
    drilldown.meta.slotElement === null
  ) {
    return null
  }

  return createPortal(
    <ResponsiveMenuProvider
      isSubmenu
      open={subState.open}
      loopFocus={resolvedLoopFocus}
      closeCurrent={closeSub}
      closeAll={closeAllFromSub}
    >
      <div
        role="region"
        aria-labelledby={titleId}
        data-slot="action-sheet-sub-content"
        data-active={subState.isActive ? "" : undefined}
        hidden={!subState.isActive}
        className="flex min-h-0 flex-1 flex-col transition duration-150 ease-out starting:translate-x-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-x-0"
        onKeyDown={handleSubContainerKeyDown}
      >
        <ActionSheetSubHeader
          surface="sheet"
          title={resolvedTitle}
          titleId={titleId}
          backLabel={backLabel}
          clearSheetCloseButton={slots?.showCloseButton ?? true}
          onBack={handleSheetBackClick}
          backButtonRef={attachSheetBackButtonRef}
        />
        <ResponsiveOverlayBody dataSlot="action-sheet-sub-body">
          <ActionSheetList<ActionSheetSubContentState>
            aria-labelledby={titleId}
            loopFocus={resolvedLoopFocus}
            render={render}
            renderState={subContentState}
            style={style}
            className={cn("p-2", className)}
            {...props}
          >
            {children}
          </ActionSheetList>
        </ResponsiveOverlayBody>
      </div>
    </ResponsiveMenuProvider>,
    drilldown.meta.slotElement,
  )
}

interface ActionSheetSurfaceSlotsContextValue {
  readonly leadingSlot: HTMLDivElement | null
  readonly trailingSlot: HTMLDivElement | null
  readonly showCloseButton: boolean
  readonly registerTitle: (id?: string) => () => void
  readonly registerLeading: () => () => void
  readonly registerTrailing: () => () => void
}

const ActionSheetSurfaceSlotsContext =
  createContext<ActionSheetSurfaceSlotsContextValue | null>(null)

const ActionSheetInsideHeaderContext = createContext<boolean>(false)
const ActionSheetInsideFooterContext = createContext<boolean>(false)

export interface ActionSheetPopupState {
  readonly open: boolean
  readonly transitionStatus: DrawerPrimitive.Popup.State["transitionStatus"]
}

export interface ActionSheetPortalTarget {
  readonly listElement: HTMLDivElement
  readonly slots: ActionSheetSurfaceSlotsContextValue
  readonly rovingStore: ActionSheetRovingStore
  readonly drilldown: ActionSheetDrilldownContextValue | null
  readonly drilldownStable: ActionSheetDrilldownStableValue | null
  readonly handleListFocus: (event: FocusEvent<HTMLDivElement>) => void
  readonly handleListKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
}

function ActionSheetPortalPublisher({
  listRuntime,
  slots,
  onPortalTargetChange,
}: {
  readonly listRuntime: ActionSheetListPortalRuntime | null
  readonly slots: ActionSheetSurfaceSlotsContextValue
  readonly onPortalTargetChange: (
    target: ActionSheetPortalTarget | null,
  ) => void
}) {
  const drilldown = useOptionalActionSheetDrilldown()
  const drilldownStable = use(ActionSheetDrilldownStableContext)
  const onPortalTargetChangeRef = useRef(onPortalTargetChange)

  useIsomorphicLayoutEffect(() => {
    onPortalTargetChangeRef.current = onPortalTargetChange
  }, [onPortalTargetChange])

  useIsomorphicLayoutEffect(() => {
    if (listRuntime === null) {
      return
    }
    onPortalTargetChangeRef.current({
      listElement: listRuntime.listElement,
      slots,
      rovingStore: listRuntime.rovingStore,
      drilldown,
      drilldownStable,
      handleListFocus: listRuntime.handleFocus,
      handleListKeyDown: listRuntime.handleKeyDown,
    })
  }, [drilldown, drilldownStable, listRuntime, slots])

  useIsomorphicLayoutEffect(() => {
    return () => {
      onPortalTargetChangeRef.current(null)
    }
  }, [])

  return null
}

export function ActionSheetPortalContextProvider({
  target,
  children,
}: {
  readonly target: ActionSheetPortalTarget
  readonly children: ReactNode
}) {
  return (
    <ActionSheetSurfaceSlotsContext value={target.slots}>
      <ActionSheetRovingContext value={target.rovingStore}>
        <ActionSheetDrilldownStableContext value={target.drilldownStable}>
          <ActionSheetDrilldownContext value={target.drilldown}>
            {children}
          </ActionSheetDrilldownContext>
        </ActionSheetDrilldownStableContext>
      </ActionSheetRovingContext>
    </ActionSheetSurfaceSlotsContext>
  )
}

export interface ActionSheetSurfaceContentProps extends Omit<
  ComponentProps<"div">,
  "className" | "style" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
  readonly open?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly showCloseButton?: boolean | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly defaultAriaLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
  readonly componentName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly bodyDataSlot?: string | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
  readonly onPortalTargetChange?:
    ((target: ActionSheetPortalTarget | null) => void) | undefined
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLDivElement>,
        state: ActionSheetPopupState,
      ) => ReactElement)
    | undefined
}

export function ActionSheetSurfaceContent({
  surface: surfaceProp,
  edge: edgeProp,
  open: openProp,
  modal: modalProp,
  showCloseButton = true,
  closeIcon,
  defaultAriaLabel = "Menu",
  loopFocus: loopFocusProp,
  componentName = "ActionSheet",
  innerDataSlot = "action-sheet-inner",
  bodyDataSlot = "action-sheet-body",
  initialFocus,
  finalFocus,
  onPortalTargetChange,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: ActionSheetSurfaceContentProps) {
  const menuContext = useOptionalResponsiveMenu()
  const overlayContext = useOptionalResponsiveOverlay()
  const { surface: resolvedSurface, edge: resolvedEdge } =
    useResolvedActionSheetChromeSurface(surfaceProp, edgeProp)
  const resolvedOpen =
    openProp ?? menuContext?.state.open ?? overlayContext?.state.open ?? true
  const resolvedModal = modalProp ?? overlayContext?.state.modal ?? true
  const resolvedLoopFocus =
    loopFocusProp ?? menuContext?.state.loopFocus ?? true

  const titleRegistry = useTitleRegistry()
  const { count: leadingCount, register: registerLeading } =
    useSlotRegistrationCounter()
  const { count: trailingCount, register: registerTrailing } =
    useSlotRegistrationCounter()
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null)
  const [trailingSlot, setTrailingSlot] = useState<HTMLDivElement | null>(null)
  const [listRuntime, setListRuntime] =
    useState<ActionSheetListPortalRuntime | null>(null)

  const slotsContextValue = useMemo<ActionSheetSurfaceSlotsContextValue>(
    () => ({
      leadingSlot,
      trailingSlot,
      showCloseButton,
      registerTitle: titleRegistry.registerTitle,
      registerLeading,
      registerTrailing,
    }),
    [
      leadingSlot,
      registerLeading,
      registerTrailing,
      showCloseButton,
      titleRegistry.registerTitle,
      trailingSlot,
    ],
  )

  const fallbackAriaLabel =
    defaultAriaLabel !== undefined && defaultAriaLabel.trim().length > 0
      ? defaultAriaLabel
      : undefined

  let resolvedPopupAriaLabel: string | undefined = ariaLabel
  if (
    resolvedPopupAriaLabel === undefined &&
    ariaLabelledBy === undefined &&
    !titleRegistry.hasMountedTitle
  ) {
    resolvedPopupAriaLabel = fallbackAriaLabel
  }
  const popupAriaProps = {
    ...(resolvedPopupAriaLabel !== undefined
      ? { "aria-label": resolvedPopupAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }

  let listAriaProps: {
    readonly "aria-labelledby"?: string
    readonly "aria-label"?: string
  } = {}
  if (ariaLabelledBy !== undefined) {
    listAriaProps = {
      "aria-labelledby": ariaLabelledBy,
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
    }
  } else if (ariaLabel !== undefined) {
    listAriaProps = { "aria-label": ariaLabel }
  } else if (titleRegistry.titleId !== null) {
    listAriaProps = { "aria-labelledby": titleRegistry.titleId }
  } else if (fallbackAriaLabel !== undefined) {
    listAriaProps = { "aria-label": fallbackAriaLabel }
  }

  const leadingSlotNode = (
    <div
      ref={setLeadingSlot}
      data-slot="action-sheet-leading-slot"
      className="contents"
    />
  )

  const trailingSlotNode = (
    <div
      ref={setTrailingSlot}
      data-slot="action-sheet-trailing-slot"
      className="contents"
    />
  )

  const externalPortalHandler =
    onPortalTargetChange !== undefined ? setListRuntime : undefined

  if (resolvedSurface === "drawer") {
    return (
      <ActionSheetSurfaceSlotsContext value={slotsContextValue}>
        <ResponsiveDrawerContentShell
          ref={ref}
          edge={resolvedEdge}
          open={resolvedOpen}
          componentName={componentName}
          warnMissingAccessibleName={false}
          innerDataSlot={innerDataSlot}
          initialFocus={initialFocus}
          finalFocus={finalFocus}
          className={className}
          style={style}
          render={render}
          {...popupAriaProps}
          {...props}
        >
          {leadingSlotNode}
          <ResponsiveOverlayBody dataSlot={bodyDataSlot}>
            <ActionSheetList
              loopFocus={resolvedLoopFocus}
              onExternalPortalReady={externalPortalHandler}
              {...listAriaProps}
              className={cn("p-2", trailingCount === 0 && "pb-4")}
            >
              {children}
            </ActionSheetList>
          </ResponsiveOverlayBody>
          {onPortalTargetChange !== undefined ? (
            <ActionSheetPortalPublisher
              listRuntime={listRuntime}
              slots={slotsContextValue}
              onPortalTargetChange={onPortalTargetChange}
            />
          ) : null}
          {trailingSlotNode}
        </ResponsiveDrawerContentShell>
      </ActionSheetSurfaceSlotsContext>
    )
  }

  const needsSheetCloseClearance = leadingCount === 0 && showCloseButton

  return (
    <ActionSheetSurfaceSlotsContext value={slotsContextValue}>
      <ResponsiveSheetContentShell
        ref={ref}
        edge={resolvedEdge}
        modal={resolvedModal}
        showCloseButton={showCloseButton}
        closeIcon={closeIcon}
        open={resolvedOpen}
        componentName={componentName}
        warnMissingAccessibleName={false}
        innerDataSlot={innerDataSlot}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={className}
        style={style}
        render={render}
        {...popupAriaProps}
        {...props}
      >
        <ActionSheetDrilldownProvider>
          {leadingSlotNode}
          <ResponsiveOverlayBody dataSlot={bodyDataSlot}>
            <ActionSheetList
              loopFocus={resolvedLoopFocus}
              onExternalPortalReady={externalPortalHandler}
              {...listAriaProps}
              className={cn("p-2", needsSheetCloseClearance && "pt-12")}
            >
              {children}
            </ActionSheetList>
          </ResponsiveOverlayBody>
          {onPortalTargetChange !== undefined ? (
            <ActionSheetPortalPublisher
              listRuntime={listRuntime}
              slots={slotsContextValue}
              onPortalTargetChange={onPortalTargetChange}
            />
          ) : null}
          {trailingSlotNode}
        </ActionSheetDrilldownProvider>
      </ResponsiveSheetContentShell>
    </ActionSheetSurfaceSlotsContext>
  )
}

function useResolvedActionSheetChromeSurface(
  surfaceProp: "drawer" | "sheet" | undefined,
  edgeProp: EdgeDirection | undefined,
): {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
} {
  const { defaultEdge } = useResponsiveConfig()
  const menuContext = useOptionalResponsiveMenuStable()
  const overlaySurface = useOptionalResponsiveOverlaySurface()

  const inheritedSurface =
    menuContext !== null ? menuContext.state.surface : overlaySurface?.surface
  const surface: "drawer" | "sheet" =
    surfaceProp ?? (inheritedSurface === "sheet" ? "sheet" : "drawer")
  const edge = resolveSurfaceEdge(
    surface,
    edgeProp ??
      menuContext?.state.edge ??
      getResolvedSurfaceEdge(overlaySurface?.resolved),
    defaultEdge,
  )

  return { surface, edge }
}

export interface ActionSheetHeaderProps extends ComponentProps<"div"> {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
  readonly clearSheetCloseButton?: boolean | undefined
}

export function ActionSheetHeader({
  surface: surfaceProp,
  edge: edgeProp,
  clearSheetCloseButton: clearSheetCloseButtonProp,
  className,
  children,
  ...props
}: ActionSheetHeaderProps) {
  const { surface, edge } = useResolvedActionSheetChromeSurface(
    surfaceProp,
    edgeProp,
  )
  const slots = use(ActionSheetSurfaceSlotsContext)
  const registerLeading = slots?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [registerLeading])

  const hasSheetClose =
    surface === "sheet" &&
    (clearSheetCloseButtonProp ?? slots?.showCloseButton ?? true)

  const content = (
    <ActionSheetInsideHeaderContext value={true}>
      <ResponsiveAdaptedOverlayHeader
        surface={surface}
        edge={edge}
        data-has-close={hasSheetClose ? "" : undefined}
        className={cn(hasSheetClose && "pe-12", className)}
        {...props}
      >
        {children}
      </ResponsiveAdaptedOverlayHeader>
    </ActionSheetInsideHeaderContext>
  )

  return renderInOptionalActionSheetSlot(
    content,
    slots !== null,
    slots?.leadingSlot,
  )
}

export interface ActionSheetTitleProps extends DrawerPrimitive.Title.Props {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
}

export function ActionSheetTitle({
  surface: surfaceProp,
  edge: edgeProp,
  id: idProp,
  className,
  ref,
  ...props
}: ActionSheetTitleProps) {
  const { surface, edge } = useResolvedActionSheetChromeSurface(
    surfaceProp,
    edgeProp,
  )
  const slots = use(ActionSheetSurfaceSlotsContext)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const localRef = useRef<HTMLHeadingElement | null>(null)
  const mergedRef = useMergedRefs<HTMLHeadingElement>(localRef, ref)

  const registerTitle = slots?.registerTitle
  const registerLeading = slots?.registerLeading
  const needsSlotPortal = !insideHeader && slots !== null
  const canRender = !needsSlotPortal || slots.leadingSlot !== null

  useIsomorphicLayoutEffect(() => {
    if (registerTitle === undefined) {
      return
    }
    return registerTitle(resolvedId)
  }, [registerTitle, resolvedId])

  useIsomorphicLayoutEffect(() => {
    if (insideHeader || registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [insideHeader, registerLeading])

  useWarnStandaloneActionSheetChrome(
    "ActionSheetTitle",
    insideHeader,
    canRender,
    localRef,
    className,
  )

  const content = (
    <ResponsiveAdaptedOverlayTitle
      ref={mergedRef}
      surface={surface}
      edge={edge}
      id={resolvedId}
      className={className}
      {...props}
    />
  )

  return renderInOptionalActionSheetSlot(
    content,
    needsSlotPortal,
    slots?.leadingSlot,
  )
}

export interface ActionSheetDescriptionProps
  extends DrawerPrimitive.Description.Props {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
}

export function ActionSheetDescription({
  surface: surfaceProp,
  edge: edgeProp,
  className,
  ref,
  ...props
}: ActionSheetDescriptionProps) {
  const { surface, edge } = useResolvedActionSheetChromeSurface(
    surfaceProp,
    edgeProp,
  )
  const slots = use(ActionSheetSurfaceSlotsContext)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const localRef = useRef<HTMLParagraphElement | null>(null)
  const mergedRef = useMergedRefs<HTMLParagraphElement>(localRef, ref)
  const registerLeading = slots?.registerLeading
  const needsSlotPortal = !insideHeader && slots !== null
  const canRender = !needsSlotPortal || slots.leadingSlot !== null

  useIsomorphicLayoutEffect(() => {
    if (insideHeader || registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [insideHeader, registerLeading])

  useWarnStandaloneActionSheetChrome(
    "ActionSheetDescription",
    insideHeader,
    canRender,
    localRef,
    className,
  )

  const content = (
    <ResponsiveAdaptedOverlayDescription
      ref={mergedRef}
      surface={surface}
      edge={edge}
      className={className}
      {...props}
    />
  )

  return renderInOptionalActionSheetSlot(
    content,
    needsSlotPortal,
    slots?.leadingSlot,
  )
}

export interface ActionSheetFooterProps extends ComponentProps<"div"> {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
}

export function ActionSheetFooter({
  surface: surfaceProp,
  edge: edgeProp,
  className,
  children,
  ...props
}: ActionSheetFooterProps) {
  const { surface, edge } = useResolvedActionSheetChromeSurface(
    surfaceProp,
    edgeProp,
  )
  const slots = use(ActionSheetSurfaceSlotsContext)
  const registerTrailing = slots?.registerTrailing

  useIsomorphicLayoutEffect(() => {
    if (registerTrailing === undefined) {
      return
    }
    return registerTrailing()
  }, [registerTrailing])

  const content = (
    <ActionSheetInsideFooterContext value={true}>
      <ResponsiveAdaptedOverlayFooter
        surface={surface}
        edge={edge}
        className={className}
        {...props}
      >
        {children}
      </ResponsiveAdaptedOverlayFooter>
    </ActionSheetInsideFooterContext>
  )

  return renderInOptionalActionSheetSlot(
    content,
    slots !== null,
    slots?.trailingSlot,
  )
}

export type ActionSheetCloseProps = Omit<
  DrawerPrimitive.Close.Props,
  "onClick" | "onKeyDown"
> & {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly surface?: string | undefined
  readonly edge?: EdgeDirection | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly onKeyDown?:
    ((event: KeyboardEvent<HTMLButtonElement>) => void) | undefined
}

function ActionSheetFallbackClose({
  surface,
  disabled,
  nativeButton = true,
  onClick,
  onKeyDown,
  render,
  type,
  ref,
  ...props
}: Omit<ActionSheetCloseProps, "edge"> & { readonly surface: string }) {
  const menuContext = useOptionalResponsiveMenuStable()

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) {
      return
    }
    onClick?.(event)
    if (!event.defaultPrevented) {
      menuContext?.actions.closeAll()
    }
  }

  return (
    <ButtonPrimitive
      data-slot="action-sheet-close"
      data-surface={surface}
      ref={ref}
      nativeButton={nativeButton}
      disabled={disabled}
      render={render}
      type={render === undefined ? (type ?? "button") : type}
      onClick={handleClick}
      onKeyDown={onKeyDown}
      {...props}
    />
  )
}

/**
 * Shared dismiss control across Native Surface menus and adapted Action Sheets:
 * - `"drawer"`: delegates to unmodified host `DrawerClose`.
 * - `"sheet"`: delegates to unmodified host `SheetClose`.
 * - Any other Native Surface (e.g. `"dropdown"`, `"context-menu"`, `"menubar"`):
 *   delegates to Base UI `ButtonPrimitive` (ADR-0002 Exception #5) for
 *   `nativeButton={false}`, `{ disabled }` state parity, keyboard activation,
 *   and calls `ResponsiveMenuContext.actions.closeAll()`.
 */
export function ActionSheetClose({
  surface: surfaceProp,
  edge: edgeProp,
  disabled,
  onClick,
  render,
  nativeButton,
  type,
  ref,
  ...props
}: ActionSheetCloseProps) {
  const { defaultEdge } = useResponsiveConfig()
  const menuContext = useOptionalResponsiveMenuStable()
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const slots = use(ActionSheetSurfaceSlotsContext)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const insideFooter = use(ActionSheetInsideFooterContext)
  const insideGroup = use(ActionSheetGroupContext) !== null

  const resolvedSurface =
    surfaceProp ??
    menuContext?.state.surface ??
    overlaySurface?.surface ??
    "drawer"
  const resolvedEdge =
    resolvedSurface === "drawer" || resolvedSurface === "sheet"
      ? resolveSurfaceEdge(
          resolvedSurface,
          edgeProp ??
            menuContext?.state.edge ??
            getResolvedSurfaceEdge(overlaySurface?.resolved),
          defaultEdge,
        )
      : undefined

  if (resolvedSurface !== "drawer" && resolvedSurface !== "sheet") {
    return (
      <ActionSheetFallbackClose
        ref={ref}
        surface={resolvedSurface}
        disabled={disabled}
        onClick={onClick}
        render={render}
        nativeButton={nativeButton}
        type={type}
        {...props}
      />
    )
  }

  const content = (
    <ResponsiveAdaptedOverlayClose
      surface={resolvedSurface}
      edge={resolvedEdge}
      ref={ref}
      disabled={disabled}
      onClick={onClick}
      render={render}
      nativeButton={nativeButton}
      type={type}
      {...props}
    />
  )

  if (
    !insideHeader &&
    !insideFooter &&
    !insideGroup &&
    slots !== null &&
    slots.trailingSlot !== null
  ) {
    return createPortal(content, slots.trailingSlot)
  }

  return content
}
