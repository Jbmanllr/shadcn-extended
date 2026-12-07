"use client"

import {
  createContext,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { mergeProps } from "@base-ui/react/merge-props"
import type { BaseUIEvent, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { ChevronRightIcon } from "lucide-react"
import { Drawer, DrawerTrigger } from "@/components/ui/drawer"
import {
  DrilldownSubHeader,
  useDrilldownSelector,
  useNestedDrawerFinalFocus,
  useOptionalDrilldownStore,
  type DrilldownController,
  type DrilldownSnapshot,
} from "@/components/ui/responsive-drilldown"
import {
  ResponsiveAdaptedOverlayRoot,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  createOverlayChangeEventDetails,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOverlayShowCloseButton,
  type DrawerSnapPointsConfig,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayContextValue,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
  type SyntheticOverlayChangeEventDetails,
} from "@/components/ui/responsive-overlay"
import { isEditableEventTarget, isRtlElement } from "@/lib/dom-utils"
import { useRequiredContext } from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import {
  resolveSurfaceEdge,
  toDrawerSwipeDirection,
  type DrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
} from "@/lib/responsive-engine"
import { NOOP } from "@/lib/runtime-primitives"
import {
  getEnabledMenuItems,
  useMenuSurfaceAttrs,
  useOptionalResponsiveMenu,
  useOptionalResponsiveMenuStable,
  ResponsiveMenuProvider,
} from "@/components/ui/responsive-action-sheet-core"
import {
  ACTION_SHEET_ROW_BASE_CLASS,
  ActionSheetList,
  ActionSheetRow,
  resolveActionSheetStyle,
  resolveNativeButton,
  useActionSheetRovingTabIndex,
} from "@/components/ui/responsive-action-sheet-items"

const CHEVRON_RIGHT_ICON = (
  <ChevronRightIcon aria-hidden="true" className="ms-auto rtl:rotate-180" />
)

export {
  useMenuAdaptedOpenChangeHandlers,
  type UseMenuAdaptedOpenChangeHandlersOptions,
  type ResponsiveMenuStableState,
  type ResponsiveMenuStableContextValue,
  type ResponsiveMenuState,
  type ResponsiveMenuActions,
  type ResponsiveMenuContextValue,
  useResponsiveMenu,
  useOptionalResponsiveMenuStable,
  ResponsiveMenuDisabledContext,
  useResponsiveMenuDisabled,
  type ResponsiveMenuProviderProps,
  ResponsiveMenuProvider,
} from "@/components/ui/responsive-action-sheet-core"
export {
  ActionSheetRovingContext,
  ActionSheetListRuntimeContext,
  type ActionSheetListRuntime,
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
  resolveNativeButton,
} from "@/components/ui/responsive-action-sheet-items"
export {
  type ActionSheetPopupState,
  type ActionSheetSurfaceContentProps,
  ActionSheetSurfaceContent,
  type ActionSheetHeaderProps,
  ActionSheetHeader,
  type ActionSheetTitleProps,
  ActionSheetTitle,
  type ActionSheetDescriptionProps,
  ActionSheetDescription,
  type ActionSheetFooterProps,
  ActionSheetFooter,
  type ActionSheetCloseProps,
  ActionSheetClose,
} from "@/components/ui/responsive-action-sheet-content"

export interface ResponsiveAdaptedMenuRootProps<
  S extends string = string,
  Payload = unknown,
> {
  readonly overlayContextValue: ResponsiveOverlayContextValue<S, Payload>
  readonly surface: S
  readonly edge?: EdgeDirection | undefined
  readonly open: boolean
  readonly isOpenControlled?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly swipeDirection?: DrawerSwipeDirection | undefined
  readonly loopFocus?: boolean | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly closeAll?: (() => boolean | void) | undefined
  readonly drilldownController: DrilldownController
  readonly drawerProps?: ResponsiveDrawerOptions | undefined
  readonly sheetProps?: ResponsiveSheetOptions | undefined
  readonly onDrawerOpenChange?:
    | ((
        open: boolean,
        eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onSheetOpenChange?:
    | ((
        open: boolean,
        eventDetails: DialogPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly drawerHandle?: DrawerPrimitive.Handle<Payload> | undefined
  readonly sheetHandle?: DialogPrimitive.Handle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly snapPointsProps?: DrawerSnapPointsConfig | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Shared menu root wiring `<ResponsiveOverlayProvider>`, `<ResponsiveMenuProvider>`
 * (including `disabled` -> `ResponsiveMenuDisabledContext` and `drilldownController`
 * bridging), and `<ResponsiveAdaptedOverlayRoot>` when `surface` is `"drawer"` or
 * `"sheet"`. On a Native Surface, renders `children` directly inside the providers.
 */
export function ResponsiveAdaptedMenuRoot<
  S extends string = string,
  Payload = unknown,
>({
  overlayContextValue,
  surface,
  edge,
  open,
  isOpenControlled,
  modal,
  swipeDirection,
  loopFocus,
  closeParentOnEsc,
  disabled,
  closeAll,
  drilldownController,
  drawerProps,
  sheetProps,
  onDrawerOpenChange,
  onSheetOpenChange,
  onOpenChangeComplete,
  actionsRef,
  drawerHandle,
  sheetHandle,
  triggerId,
  defaultTriggerId,
  snapPointsProps,
  children,
}: ResponsiveAdaptedMenuRootProps<S, Payload>) {
  const adaptedSurface: "drawer" | "sheet" | null =
    surface === "drawer" ? "drawer" : surface === "sheet" ? "sheet" : null

  return (
    <ResponsiveOverlayProvider value={overlayContextValue}>
      <ResponsiveMenuProvider
        surface={surface}
        edge={adaptedSurface !== null ? edge : undefined}
        open={open}
        isOpenControlled={isOpenControlled}
        loopFocus={loopFocus}
        closeParentOnEsc={closeParentOnEsc}
        disabled={disabled}
        closeAll={closeAll}
        drilldownController={drilldownController}
      >
        {adaptedSurface !== null ? (
          <ResponsiveAdaptedOverlayRoot
            surface={adaptedSurface}
            open={open}
            modal={modal}
            swipeDirection={
              adaptedSurface === "drawer" ? swipeDirection : undefined
            }
            showSwipeHandle={drawerProps?.showSwipeHandle}
            drawerDisablePointerDismissal={drawerProps?.disablePointerDismissal}
            sheetDisablePointerDismissal={sheetProps?.disablePointerDismissal}
            onDrawerOpenChange={onDrawerOpenChange}
            onSheetOpenChange={onSheetOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={actionsRef}
            drawerHandle={drawerHandle}
            sheetHandle={sheetHandle}
            triggerId={triggerId}
            defaultTriggerId={defaultTriggerId}
            snapPointsProps={snapPointsProps}
          >
            {children}
          </ResponsiveAdaptedOverlayRoot>
        ) : (
          children
        )}
      </ResponsiveMenuProvider>
    </ResponsiveOverlayProvider>
  )
}

interface ActionSheetSubDrilldownSlice {
  readonly inPath: boolean
  readonly isActive: boolean
}

const EMPTY_SUB_DRILLDOWN_SLICE: ActionSheetSubDrilldownSlice = Object.freeze({
  inPath: false,
  isActive: false,
})

function areSubDrilldownSlicesEqual(
  a: ActionSheetSubDrilldownSlice,
  b: ActionSheetSubDrilldownSlice,
): boolean {
  return a.inPath === b.inPath && a.isActive === b.isActive
}

interface ActionSheetSubContentDrilldownSlice {
  readonly slotElement: HTMLDivElement | null
  readonly entryTitle: string
}

const EMPTY_SUB_CONTENT_DRILLDOWN_SLICE: ActionSheetSubContentDrilldownSlice =
  Object.freeze({
    slotElement: null,
    entryTitle: "",
  })

function areSubContentDrilldownSlicesEqual(
  a: ActionSheetSubContentDrilldownSlice,
  b: ActionSheetSubContentDrilldownSlice,
): boolean {
  return a.slotElement === b.slotElement && a.entryTitle === b.entryTitle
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
  readonly closingAllRef: RefObject<boolean>
  readonly markClosingAll: () => void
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
  readonly closeParentOnEsc: boolean
}

const ActionSheetSubStateContext =
  createContext<ActionSheetSubStateValue | null>(null)
const ActionSheetSubActionsContext =
  createContext<ActionSheetSubActionsValue | null>(null)
const ActionSheetSubMetaContext = createContext<ActionSheetSubMetaValue | null>(
  null,
)

function useActionSheetSubState(): ActionSheetSubStateValue {
  return useRequiredContext(
    ActionSheetSubStateContext,
    "ActionSheetSubTrigger and ActionSheetSubContent",
    "an ActionSheetSub",
  )
}

function useActionSheetSubActions(): ActionSheetSubActionsValue {
  return useRequiredContext(
    ActionSheetSubActionsContext,
    "ActionSheetSubTrigger and ActionSheetSubContent",
    "an ActionSheetSub",
  )
}

function useActionSheetSubMeta(): ActionSheetSubMetaValue {
  return useRequiredContext(
    ActionSheetSubMetaContext,
    "ActionSheetSubTrigger and ActionSheetSubContent",
    "an ActionSheetSub",
  )
}

export interface ActionSheetSubProps {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: ActionSheetSubChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly children: ReactNode
}

export function ActionSheetSub({
  id: idProp,
  title,
  open: openProp,
  defaultOpen = false,
  disabled = false,
  loopFocus,
  closeParentOnEsc: closeParentOnEscProp,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  children,
}: ActionSheetSubProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const menuContext = useOptionalResponsiveMenuStable()
  const drilldownStore = useOptionalDrilldownStore()
  const generatedId = useId()
  const subId = idProp ?? generatedId
  const resolvedCloseParentOnEsc =
    closeParentOnEscProp ?? menuContext?.state.closeParentOnEsc ?? false

  const resolvedSurface: "drawer" | "sheet" =
    menuContext?.state.surface === "sheet" ||
    (menuContext === null && drilldownStore !== null)
      ? "sheet"
      : "drawer"
  const resolvedEdge = resolveSurfaceEdge(
    resolvedSurface,
    menuContext?.state.edge,
    defaultEdge,
  )

  const selectSubSlice = useCallback(
    (snapshot: DrilldownSnapshot): ActionSheetSubDrilldownSlice => {
      if (resolvedSurface !== "sheet") {
        return EMPTY_SUB_DRILLDOWN_SLICE
      }
      const index = snapshot.path.findIndex((entry) => entry.id === subId)
      if (index === -1) {
        return EMPTY_SUB_DRILLDOWN_SLICE
      }
      return {
        inPath: true,
        isActive: index === snapshot.path.length - 1,
      }
    },
    [resolvedSurface, subId],
  )
  const { inPath: sheetInPath, isActive: sheetIsActive } = useDrilldownSelector(
    selectSubSlice,
    areSubDrilldownSlicesEqual,
  )

  const isControlled = openProp !== undefined
  const [uncontrolledDrawerOpen, setUncontrolledDrawerOpen] = useState<boolean>(
    () => defaultOpen && !disabled,
  )
  const [sheetDefaultDismissed, setSheetDefaultDismissed] = useState<boolean>(
    () => disabled,
  )
  const [prevDisabled, setPrevDisabled] = useState<boolean>(disabled)
  if (prevDisabled !== disabled) {
    setPrevDisabled(disabled)
    if (disabled && !isControlled) {
      if (uncontrolledDrawerOpen) {
        setUncontrolledDrawerOpen(false)
      }
      if (!sheetDefaultDismissed) {
        setSheetDefaultDismissed(true)
      }
    }
  }
  const drawerOpen = isControlled ? openProp : uncontrolledDrawerOpen

  const [capturedTitle, setCapturedTitle] = useState<string>("")
  const triggerElementRef = useRef<HTMLElement | null>(null)
  const closingAllRef = useRef(false)
  const onOpenChangeRef = useRef(onOpenChange)
  const onOpenChangeCompleteRef = useRef(onOpenChangeComplete)
  const titleRef = useRef(title)
  const capturedTitleRef = useRef(capturedTitle)
  const closeAllRef = useRef(menuContext?.actions.closeAll)
  const closeParentOnEscRef = useRef(resolvedCloseParentOnEsc)

  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange
    onOpenChangeCompleteRef.current = onOpenChangeComplete
    titleRef.current = title
    capturedTitleRef.current = capturedTitle
    closeAllRef.current = menuContext?.actions.closeAll
    closeParentOnEscRef.current = resolvedCloseParentOnEsc
  }, [
    capturedTitle,
    menuContext?.actions.closeAll,
    onOpenChange,
    onOpenChangeComplete,
    resolvedCloseParentOnEsc,
    title,
  ])

  const markClosingAll = useCallback(() => {
    closingAllRef.current = true
  }, [])

  const drilldownSetTrigger = drilldownStore?.meta.setTriggerElement
  const drilldownPush = drilldownStore?.actions.push
  const drilldownPop = drilldownStore?.actions.pop
  const drilldownRemove = drilldownStore?.actions.remove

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
      if (nextOpen) {
        closingAllRef.current = false
      }
      onOpenChangeRef.current?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }
      if (
        !nextOpen &&
        closeParentOnEscRef.current &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "close-watcher")
      ) {
        const closedRoot = closeAllRef.current?.()
        if (closedRoot === false) {
          eventDetails.cancel()
          return
        }
        closingAllRef.current = true
      }
      if (!isControlled) {
        setUncontrolledDrawerOpen(nextOpen)
      }
    },
    [disabled, isControlled],
  )

  const handleDrawerOpenChangeComplete = useCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      closingAllRef.current = false
    }
    onOpenChangeCompleteRef.current?.(nextOpen)
  }, [])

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
      onAfterClose: (closeDetails: ResponsiveOverlayChangeEventDetails) => {
        setSheetDefaultDismissed(true)
        if (
          closeParentOnEscRef.current &&
          (closeDetails.reason === "escape-key" ||
            closeDetails.reason === "close-watcher")
        ) {
          closeAllRef.current?.()
        }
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
      drilldownRemove === undefined ||
      !disabled ||
      !sheetInPath
    ) {
      return
    }
    drilldownRemove(subId, { notify: false })
  }, [disabled, drilldownRemove, resolvedSurface, sheetInPath, subId])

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
    } else if (!openProp && sheetInPath) {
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
      closingAllRef.current = false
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
          onAfterClose: (closeDetails: ResponsiveOverlayChangeEventDetails) => {
            setSheetDefaultDismissed(true)
            if (
              closeParentOnEscRef.current &&
              (closeDetails.reason === "escape-key" ||
                closeDetails.reason === "close-watcher")
            ) {
              closeAllRef.current?.()
            }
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
        if (sheetIsActive) {
          drilldownPop?.(closeDetails)
        } else if (sheetInPath) {
          drilldownRemove?.(subId)
        }
        return
      }
      handleDrawerOpenChange(false, closeDetails)
    },
    [
      drilldownPop,
      drilldownRemove,
      handleDrawerOpenChange,
      isControlled,
      resolvedSurface,
      sheetInPath,
      sheetIsActive,
      subId,
    ],
  )

  let subOpen: boolean
  let subIsActive: boolean
  if (resolvedSurface === "sheet") {
    const allowed = !disabled && (!isControlled || Boolean(openProp))
    subOpen = allowed && sheetInPath
    subIsActive = allowed && sheetIsActive
  } else {
    subOpen = drawerOpen && !disabled
    subIsActive = subOpen
  }

  useIsomorphicLayoutEffect(() => {
    if (resolvedSurface !== "sheet" || actionsRef === undefined) {
      return
    }
    const actions: ResponsiveOverlayPrimitiveActions = {
      unmount: NOOP,
      close() {
        closeSub(
          createOverlayChangeEventDetails({ reason: "imperative-action" }),
        )
      },
    }
    actionsRef.current = actions
    return () => {
      if (actionsRef.current === actions) {
        actionsRef.current = null
      }
    }
  }, [actionsRef, closeSub, resolvedSurface])

  const prevSheetSubOpenRef = useRef<boolean>(
    resolvedSurface === "sheet" ? subOpen : false,
  )
  useEffect(() => {
    if (resolvedSurface !== "sheet") {
      prevSheetSubOpenRef.current = false
      return
    }
    if (prevSheetSubOpenRef.current === subOpen) {
      return
    }
    prevSheetSubOpenRef.current = subOpen
    onOpenChangeCompleteRef.current?.(subOpen)
  }, [resolvedSurface, subOpen])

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
      closingAllRef,
      markClosingAll,
      openSub,
      closeSub,
    }),
    [closeSub, getTriggerElement, markClosingAll, openSub, setTriggerElement],
  )

  const metaValue = useMemo<ActionSheetSubMetaValue>(
    () => ({
      id: subId,
      surface: resolvedSurface,
      edge: resolvedEdge,
      loopFocus,
      closeParentOnEsc: resolvedCloseParentOnEsc,
    }),
    [loopFocus, resolvedCloseParentOnEsc, resolvedEdge, resolvedSurface, subId],
  )

  const content =
    resolvedSurface === "drawer" ? (
      <Drawer
        open={drawerOpen && !disabled}
        onOpenChange={handleDrawerOpenChange}
        onOpenChangeComplete={handleDrawerOpenChangeComplete}
        actionsRef={actionsRef}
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
  "disabled" | "className" | "style" | "onClick" | "onKeyDown"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetSubTriggerState) => CSSProperties | undefined)
    | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?:
    ((event: BaseUIEvent<MouseEvent<HTMLButtonElement>>) => void) | undefined
  readonly onKeyDown?:
    ((event: BaseUIEvent<KeyboardEvent<HTMLButtonElement>>) => void) | undefined
}

interface ActionSheetDrawerSubTriggerRowProps {
  readonly triggerProps: HTMLProps
  readonly render: ActionSheetSubTriggerProps["render"]
  readonly state: ActionSheetSubTriggerState
  readonly inset: boolean
  readonly disabled: boolean
  readonly itemId: string
  readonly tabIndex: number | undefined
  readonly type: ActionSheetSubTriggerProps["type"]
  readonly role: string | undefined
  readonly surfaceAttrs: {
    readonly "data-surface"?: string | undefined
    readonly "data-edge"?: EdgeDirection | undefined
  }
  readonly className: string | undefined
  readonly style: ActionSheetSubTriggerProps["style"]
  readonly onClick: ActionSheetSubTriggerProps["onClick"]
  readonly onKeyDown: ActionSheetSubTriggerProps["onKeyDown"]
  readonly onRowClick: (event: BaseUIEvent<MouseEvent<HTMLElement>>) => void
  readonly onRowKeyDown: (
    event: BaseUIEvent<KeyboardEvent<HTMLElement>>,
  ) => void
  readonly rowRestProps: Record<string, unknown>
  readonly children: ReactNode
}

function ActionSheetDrawerSubTriggerRow({
  triggerProps,
  render,
  state,
  inset,
  disabled,
  itemId,
  tabIndex,
  type,
  role,
  surfaceAttrs,
  className,
  style,
  onClick,
  onKeyDown,
  onRowClick,
  onRowKeyDown,
  rowRestProps,
  children,
}: ActionSheetDrawerSubTriggerRowProps) {
  const { ref: triggerRef, ...restTriggerProps } = triggerProps as HTMLProps & {
    readonly ref?: Ref<HTMLElement> | undefined
  }

  const rowProps: HTMLProps & Record<string, unknown> = {
    role: role ?? "menuitem",
    "aria-haspopup": "menu",
    ...(state.open
      ? { "aria-expanded": true as const }
      : { "aria-expanded": false as const }),
    ...(disabled ? { "aria-disabled": "true" as const } : {}),
    "data-slot": "action-sheet-sub-trigger",
    "data-action-sheet-item-id": itemId,
    ...surfaceAttrs,
    "data-inset": inset ? "" : undefined,
    "data-disabled": disabled ? "" : undefined,
    "data-popup-open": state.open ? "" : undefined,
    ...(tabIndex !== undefined ? { tabIndex } : {}),
    ...(type !== undefined ? { type } : {}),
    onClick: onRowClick,
    onKeyDown: onRowKeyDown,
  }

  const guardedConsumerOnClick =
    onClick !== undefined
      ? (event: BaseUIEvent<MouseEvent<HTMLElement>>) => {
          if (
            !(event.target instanceof Node) ||
            !event.currentTarget.contains(event.target)
          ) {
            event.preventBaseUIHandler()
            return
          }
          if (disabled) {
            event.preventDefault()
            event.stopPropagation()
            event.preventBaseUIHandler()
            return
          }
          onClick(event as BaseUIEvent<MouseEvent<HTMLButtonElement>>)
        }
      : undefined

  const consumerProps: HTMLProps = {
    ...(rowRestProps as HTMLProps),
    ...(guardedConsumerOnClick !== undefined
      ? { onClick: guardedConsumerOnClick }
      : {}),
    ...(onKeyDown !== undefined
      ? { onKeyDown: onKeyDown as HTMLProps["onKeyDown"] }
      : {}),
  }

  const resolvedStyle = resolveActionSheetStyle(style, state)
  const mergedProps = mergeProps(
    { "data-slot": "action-sheet-sub-trigger" } as HTMLProps,
    restTriggerProps,
    rowProps,
    consumerProps,
    resolvedStyle !== undefined ? { style: resolvedStyle } : undefined,
  )

  return useRender<ActionSheetSubTriggerState, HTMLElement>({
    defaultTagName: "button",
    render,
    ref: triggerRef,
    state,
    stateAttributesMapping: ACTION_SHEET_SUB_TRIGGER_STATE_MAPPING,
    props: {
      ...mergedProps,
      className: cn(ACTION_SHEET_ROW_BASE_CLASS, className),
      children,
    },
  })
}

export function ActionSheetSubTrigger({
  render,
  className,
  style,
  children,
  inset = false,
  disabled = false,
  nativeButton,
  type,
  role: roleProp,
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

  const handleRowKeyDown = (event: BaseUIEvent<KeyboardEvent<HTMLElement>>) => {
    if (
      event.defaultPrevented ||
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target) ||
      isEditableEventTarget(event.target)
    ) {
      return
    }

    const openKey = isRtlElement(event.currentTarget)
      ? "ArrowLeft"
      : "ArrowRight"

    if (event.key === openKey && !isDisabled) {
      event.preventDefault()
      event.preventBaseUIHandler()
      const label = event.currentTarget.textContent?.trim() ?? ""
      setCapturedTitle(label)
      openSub(label, event.currentTarget, event.nativeEvent)
    }
  }

  const triggerState: ActionSheetSubTriggerState = {
    open: subState.open,
    disabled: isDisabled,
  }

  if (subMeta.surface === "drawer") {
    const resolvedNativeButton = resolveNativeButton(render, nativeButton)
    const handleDrawerRowClick = (
      event: BaseUIEvent<MouseEvent<HTMLElement>>,
    ) => {
      if (
        !(event.target instanceof Node) ||
        !event.currentTarget.contains(event.target)
      ) {
        event.preventBaseUIHandler()
        return
      }
      if (isDisabled) {
        event.preventDefault()
        event.stopPropagation()
        event.preventBaseUIHandler()
        return
      }
      const label = event.currentTarget.textContent?.trim() ?? ""
      setCapturedTitle(label)
    }

    return (
      <DrawerTrigger
        ref={mergedRef}
        disabled={isDisabled}
        nativeButton={resolvedNativeButton}
        render={(triggerProps) => (
          <ActionSheetDrawerSubTriggerRow
            triggerProps={triggerProps}
            render={render}
            state={triggerState}
            inset={inset}
            disabled={isDisabled}
            itemId={itemId}
            tabIndex={tabIndex}
            type={type}
            role={roleProp}
            surfaceAttrs={surfaceAttrs}
            className={className}
            style={style}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onRowClick={handleDrawerRowClick}
            onRowKeyDown={handleRowKeyDown}
            rowRestProps={props}
          >
            {children}
            {CHEVRON_RIGHT_ICON}
          </ActionSheetDrawerSubTriggerRow>
        )}
      />
    )
  }

  return (
    <ActionSheetRow
      render={render}
      state={triggerState}
      ref={mergedRef as Ref<HTMLElement>}
      role={roleProp ?? "menuitem"}
      dataSlot="action-sheet-sub-trigger"
      disabled={isDisabled}
      inset={inset}
      nativeButton={nativeButton}
      type={type}
      tabIndex={tabIndexProp}
      className={className}
      style={style}
      rowAttrs={{
        "aria-haspopup": "menu",
        "aria-expanded": subState.open,
        "data-popup-open": subState.open ? "" : undefined,
      }}
      onActivate={(event) => {
        const label = event.currentTarget.textContent?.trim() ?? ""
        setCapturedTitle(label)
        openSub(label, event.currentTarget, event.nativeEvent)
      }}
      onRowKeyDown={handleRowKeyDown}
      onClick={onClick}
      onKeyDown={onKeyDown}
      restProps={props}
    >
      {children}
      {CHEVRON_RIGHT_ICON}
    </ActionSheetRow>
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
  const drilldownStore = useOptionalDrilldownStore()
  const titleId = useId()

  const flushPendingPopFocus = drilldownStore?.meta.flushPendingPopFocus
  useIsomorphicLayoutEffect(() => {
    if (subState.isActive) {
      flushPendingPopFocus?.()
    }
  }, [flushPendingPopFocus, subState.isActive])

  const parentCloseAll = menuContext?.actions.closeAll
  const isOpenControlled = menuContext?.state.isOpenControlled ?? false
  const drilldownReset = drilldownStore?.actions.reset
  const { closeSub, getTriggerElement, closingAllRef, markClosingAll } =
    subActions
  const {
    id: subId,
    surface: subSurface,
    edge: subEdge,
    closeParentOnEsc: subCloseParentOnEsc,
  } = subMeta

  const selectSubContentSlice = useCallback(
    (snapshot: DrilldownSnapshot): ActionSheetSubContentDrilldownSlice => {
      if (subSurface !== "sheet" || !subState.open) {
        return EMPTY_SUB_CONTENT_DRILLDOWN_SLICE
      }
      const entry = snapshot.path.find((item) => item.id === subId)
      return {
        slotElement: snapshot.slotElement,
        entryTitle: entry?.title ?? "",
      }
    },
    [subId, subState.open, subSurface],
  )
  const { slotElement, entryTitle } = useDrilldownSelector(
    selectSubContentSlice,
    areSubContentDrilldownSlicesEqual,
  )

  const closeAllFromSub = useCallback((): boolean => {
    const parentResult = parentCloseAll?.()
    if (parentResult === false) {
      return false
    }
    if (isOpenControlled) {
      return true
    }
    markClosingAll()
    const itemCloseDetails = createOverlayChangeEventDetails({
      reason: "item-press",
    })
    if (subSurface === "sheet") {
      drilldownReset?.(itemCloseDetails)
    } else {
      closeSub(itemCloseDetails)
    }
    return true
  }, [
    closeSub,
    drilldownReset,
    isOpenControlled,
    markClosingAll,
    parentCloseAll,
    subSurface,
  ])

  const resolvedFinalFocus = useNestedDrawerFinalFocus({
    parentOpen: menuContext?.state.open ?? true,
    getTriggerElement,
    closingAllRef,
    userFinalFocus: finalFocusProp,
  })

  const setBackButtonElement = drilldownStore?.meta.setBackButtonElement
  const attachSheetBackButtonRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setBackButtonElement?.(subId, node)
    },
    [setBackButtonElement, subId],
  )

  const handleSheetBackClick = (event: MouseEvent<HTMLButtonElement>) => {
    closeSub(
      createOverlayChangeEventDetails({
        reason: "close-press",
        event: event.nativeEvent,
        trigger: event.currentTarget,
      }),
    )
  }

  const handleSubContainerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.defaultPrevented ||
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target) ||
      isEditableEventTarget(event.target)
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
      event.target.closest('[data-drilldown-part="sub-header"]') !== null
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
      const rovingTarget = items.find((item) => item.tabIndex === 0) ?? items[0]
      rovingTarget?.focus()
    }
  }

  let resolvedTitle: ReactNode | undefined = titleProp ?? subState.title
  if (resolvedTitle === undefined) {
    if (subState.capturedTitle.length > 0) {
      resolvedTitle = subState.capturedTitle
    } else if (entryTitle.length > 0) {
      resolvedTitle = entryTitle
    }
  }

  const resolvedLoopFocus =
    loopFocusProp ?? subMeta.loopFocus ?? menuContext?.state.loopFocus

  const subContentState: ActionSheetSubContentState = {
    open: subState.open,
    nested: true,
  }
  const showCloseButton = useOverlayShowCloseButton() ?? true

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
          closeParentOnEsc={subCloseParentOnEsc}
          closeCurrent={closeSub}
          closeAll={closeAllFromSub}
        >
          <div
            data-slot="action-sheet-sub-panel"
            className="flex min-h-0 flex-1 flex-col"
            onKeyDown={handleSubContainerKeyDown}
          >
            <DrilldownSubHeader
              surface="drawer"
              edge={subEdge}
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

  if (drilldownStore === null || !subState.open || slotElement === null) {
    return null
  }

  return createPortal(
    <ResponsiveMenuProvider
      isSubmenu
      open={subState.open}
      loopFocus={resolvedLoopFocus}
      closeParentOnEsc={subCloseParentOnEsc}
      closeCurrent={closeSub}
      closeAll={closeAllFromSub}
    >
      <div
        role="region"
        aria-labelledby={titleId}
        data-slot="action-sheet-sub-content"
        data-active={subState.isActive ? "" : undefined}
        hidden={!subState.isActive}
        className="flex min-h-0 flex-1 flex-col transition-[translate,opacity] duration-150 ease-out starting:translate-x-2 rtl:starting:-translate-x-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-x-0"
        onKeyDown={handleSubContainerKeyDown}
      >
        <DrilldownSubHeader
          surface="sheet"
          title={resolvedTitle}
          titleId={titleId}
          backLabel={backLabel}
          clearSheetCloseButton={showCloseButton}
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
    slotElement,
  )
}
