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
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { mergeProps } from "@base-ui/react/merge-props"
import type { BaseUIEvent, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { ChevronRightIcon } from "lucide-react"
import { Drawer, DrawerTrigger } from "@/components/ui/drawer"
import {
  DrilldownSubHeader,
  createDrilldownHostAdapter,
  useDrilldownSelector,
  useNestedDrawerFinalFocus,
  useOptionalDrilldownHost,
  useOptionalDrilldownStore,
  type DrilldownSnapshot,
} from "@/components/ui/responsive-drilldown"
import {
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  createOverlayChangeEventDetails,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOverlayShowCloseButton,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type SyntheticOverlayChangeEventDetails,
} from "@/components/ui/responsive-overlay"
import { isEditableEventTarget, isRtlElement } from "@/lib/dom-utils"
import {
  scheduleDoubleAnimationFrame,
  useRequiredContext,
} from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import {
  resolveSurfaceEdge,
  toDrawerSwipeDirection,
  type EdgeDirection,
} from "@/lib/responsive-engine"
import { NOOP } from "@/lib/runtime-primitives"
import {
  getEnabledMenuItems,
  isHTMLElementInRealm,
  isNodeInRealm,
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
  type ResponsiveAdaptedMenuRootProps,
  ResponsiveAdaptedMenuRoot,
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

interface ActionSheetSubDrilldownSlice {
  readonly inPath: boolean
  readonly isActive: boolean
}

const EMPTY_SUB_DRILLDOWN_SLICE: ActionSheetSubDrilldownSlice =
  /*#__PURE__*/ Object.freeze({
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
  /*#__PURE__*/ Object.freeze({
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
  /*#__PURE__*/ createContext<ActionSheetSubStateValue | null>(null)
const ActionSheetSubActionsContext =
  /*#__PURE__*/ createContext<ActionSheetSubActionsValue | null>(null)
const ActionSheetSubMetaContext =
  /*#__PURE__*/ createContext<ActionSheetSubMetaValue | null>(null)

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

function isEscapeDismissReason(reason: string): boolean {
  return reason === "escape-key" || reason === "close-watcher"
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
  const drilldownHost = useOptionalDrilldownHost()
  const generatedId = useId()
  const subId = idProp ?? generatedId
  const resolvedCloseParentOnEsc =
    closeParentOnEscProp ?? menuContext?.state.closeParentOnEsc ?? false

  const resolvedSurface: "drawer" | "sheet" =
    menuContext?.state.surface === "sheet" ||
    (menuContext === null &&
      (drilldownStore !== null || drilldownHost !== null))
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
  const closingFromEscapeRef = useRef(false)
  const commitGenRef = useRef(0)
  const pendingControlledEscapeCloseParentRef = useRef<{
    cancel: () => void
  } | null>(null)

  const clearPendingControlledEscapeCloseParent = useCallback(() => {
    const pending = pendingControlledEscapeCloseParentRef.current
    if (pending !== null) {
      pending.cancel()
      pendingControlledEscapeCloseParentRef.current = null
    }
  }, [])

  const armPendingControlledEscapeCloseParent = useCallback(() => {
    clearPendingControlledEscapeCloseParent()
    const scheduledAtCommitGen = commitGenRef.current
    const record = { cancel: NOOP }
    pendingControlledEscapeCloseParentRef.current = record
    record.cancel = scheduleDoubleAnimationFrame(
      () => {
        if (pendingControlledEscapeCloseParentRef.current === record) {
          pendingControlledEscapeCloseParentRef.current = null
        }
      },
      () => commitGenRef.current > scheduledAtCommitGen,
    )
    return record
  }, [clearPendingControlledEscapeCloseParent])

  useIsomorphicLayoutEffect(
    () => () => {
      clearPendingControlledEscapeCloseParent()
    },
    [clearPendingControlledEscapeCloseParent],
  )

  const handleDrawerOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ActionSheetSubChangeEventDetails) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      if (nextOpen) {
        closingAllRef.current = false
      }
      const shouldCloseParentOnEsc =
        !nextOpen &&
        closeParentOnEscRef.current &&
        isEscapeDismissReason(eventDetails.reason)
      // Check child cancelable veto BEFORE closing the parent so a child
      // calling `eventDetails.cancel()` never leaves an uncontrolled parent closed.
      onOpenChangeRef.current?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }
      if (shouldCloseParentOnEsc) {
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

  const handleUncontrolledSheetBeforeClose = useCallback(
    (closeDetails: ResponsiveOverlayChangeEventDetails) => {
      if (closingFromEscapeRef.current) {
        return
      }
      onOpenChangeRef.current?.(
        false,
        closeDetails as ActionSheetSubChangeEventDetails,
      )
      if (closeDetails.isCanceled) {
        return
      }
      if (
        closeParentOnEscRef.current &&
        isEscapeDismissReason(closeDetails.reason)
      ) {
        closingFromEscapeRef.current = true
        try {
          const closedRoot = closeAllRef.current?.()
          if (closedRoot === false) {
            closeDetails.cancel()
          }
        } finally {
          closingFromEscapeRef.current = false
        }
      }
    },
    [],
  )

  const handleUncontrolledSheetAfterClose = useCallback(() => {
    setSheetDefaultDismissed(true)
  }, [])

  const handleControlledSheetRequestClose = useCallback(
    (
      closeDetails: ResponsiveOverlayChangeEventDetails,
      context?: { readonly isReset?: boolean },
    ) => {
      if (closingFromEscapeRef.current) {
        return
      }
      const shouldCloseParent =
        !context?.isReset &&
        closeParentOnEscRef.current &&
        isEscapeDismissReason(closeDetails.reason)
      const armed = shouldCloseParent
        ? armPendingControlledEscapeCloseParent()
        : null
      try {
        onOpenChangeRef.current?.(
          false,
          closeDetails as ActionSheetSubChangeEventDetails,
        )
      } catch (error) {
        if (
          armed !== null &&
          pendingControlledEscapeCloseParentRef.current === armed
        ) {
          clearPendingControlledEscapeCloseParent()
        }
        throw error
      }
      if (
        closeDetails.isCanceled &&
        armed !== null &&
        pendingControlledEscapeCloseParentRef.current === armed
      ) {
        clearPendingControlledEscapeCloseParent()
      }
    },
    [
      armPendingControlledEscapeCloseParent,
      clearPendingControlledEscapeCloseParent,
    ],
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

  // Lazily activate the passive Sheet drill-down host (and restore mounted
  // state, root/slot refs, and controller binding on StrictMode remounts)
  // before defaultOpen / controlled open push effects run.
  useIsomorphicLayoutEffect(() => {
    if (resolvedSurface === "sheet" && drilldownHost !== null) {
      drilldownHost.ensureStore(createDrilldownHostAdapter)
    }
  }, [drilldownHost, resolvedSurface])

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
      onBeforeClose: handleUncontrolledSheetBeforeClose,
      onAfterClose: handleUncontrolledSheetAfterClose,
    })
  }, [
    defaultOpen,
    disabled,
    drilldownPush,
    handleUncontrolledSheetAfterClose,
    handleUncontrolledSheetBeforeClose,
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
    commitGenRef.current += 1
    if (
      resolvedSurface !== "sheet" ||
      drilldownPush === undefined ||
      drilldownRemove === undefined ||
      !isControlled
    ) {
      return
    }
    if (openProp && !disabled && !sheetInPath) {
      clearPendingControlledEscapeCloseParent()
      drilldownPush({
        id: subId,
        title: resolveSheetEntryTitle(),
        triggerElement: triggerElementRef.current,
        onRequestClose: handleControlledSheetRequestClose,
      })
    } else if (!openProp && sheetInPath) {
      const shouldCloseParent =
        pendingControlledEscapeCloseParentRef.current !== null
      clearPendingControlledEscapeCloseParent()
      drilldownRemove(subId, { notify: false })
      if (shouldCloseParent) {
        closingFromEscapeRef.current = true
        try {
          closeAllRef.current?.()
        } finally {
          closingFromEscapeRef.current = false
        }
      }
    }
  }, [
    clearPendingControlledEscapeCloseParent,
    disabled,
    drilldownPush,
    drilldownRemove,
    handleControlledSheetRequestClose,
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
        const targetPush =
          drilldownPush ??
          drilldownHost?.ensureStore(createDrilldownHostAdapter).actions.push
        targetPush?.({
          id: subId,
          title: entryTitle,
          triggerElement,
          onBeforeClose: handleUncontrolledSheetBeforeClose,
          onAfterClose: handleUncontrolledSheetAfterClose,
        })
        return
      }
      handleDrawerOpenChange(true, eventDetails)
    },
    [
      disabled,
      drilldownHost,
      drilldownPush,
      handleDrawerOpenChange,
      handleUncontrolledSheetAfterClose,
      handleUncontrolledSheetBeforeClose,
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
          handleControlledSheetRequestClose(closeDetails)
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
      handleControlledSheetRequestClose,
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
            !isNodeInRealm(event.target, event.currentTarget.ownerDocument) ||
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
      !isNodeInRealm(event.target, event.currentTarget.ownerDocument) ||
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
        !isNodeInRealm(event.target, event.currentTarget.ownerDocument) ||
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
            <ChevronRightIcon
              aria-hidden="true"
              className="ms-auto rtl:rotate-180"
            />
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
      <ChevronRightIcon aria-hidden="true" className="ms-auto rtl:rotate-180" />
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
    const doc = event.currentTarget.ownerDocument
    if (
      event.defaultPrevented ||
      !isNodeInRealm(event.target, doc) ||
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
          reason: "none",
          event: event.nativeEvent,
        }),
      )
      return
    }

    if (
      event.key === "ArrowDown" &&
      isHTMLElementInRealm(event.target, doc) &&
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
