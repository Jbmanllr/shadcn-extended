"use client"

import {
  Fragment,
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  ActionSheetCheckboxItem,
  ActionSheetDrilldownProvider,
  ActionSheetGroup,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetList,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  useOptionalResponsiveMenu,
  type ActionSheetItemState,
} from "@/components/ui/responsive-action-sheet"
import {
  RESPONSIVE_OVERLAY_INNER_CLASS,
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  mergeRefs,
  useOptionalResponsiveOverlay,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type DrawerSnapPoint,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSnapshot,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayHandleRootBridge,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

declare const process: { readonly env: { readonly NODE_ENV?: string } }

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

export type ResponsiveDropdownMenuSurface = "dropdown" | "drawer" | "sheet"

export type ResponsiveDropdownMenuChangeEventDetails =
  | MenuPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export interface ResponsiveDropdownMenuActions {
  readonly unmount: () => void
  readonly close: () => void
}

export interface ResponsiveDropdownMenuDrawerProps {
  readonly showSwipeHandle?: boolean | undefined
  readonly snapPoints?: DrawerSnapPoint[] | undefined
  readonly snapPoint?: DrawerSnapPoint | null | undefined
  readonly defaultSnapPoint?: DrawerSnapPoint | null | undefined
  readonly onSnapPointChange?:
    DrawerPrimitive.Root.Props["onSnapPointChange"] | undefined
  readonly snapToSequentialPoints?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
}

export interface ResponsiveDropdownMenuSheetProps {
  readonly disablePointerDismissal?: boolean | undefined
}

export type ResponsiveDropdownMenuTransitionStatus =
  MenuPrimitive.Popup.State["transitionStatus"]

export interface ResponsiveDropdownMenuPopupState {
  readonly open: boolean
  readonly transitionStatus: ResponsiveDropdownMenuTransitionStatus
}

export interface ResponsiveDropdownMenuTriggerState {
  readonly disabled: boolean
  readonly open: boolean
}

export type ResponsiveDropdownMenuPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export type ResponsiveDropdownMenuHoverProps = Pick<
  MenuPrimitive.Trigger.Props,
  "openOnHover" | "delay" | "closeDelay"
>

/**
 * Narrows `OverlayModalMode` for `@base-ui/react/menu` on the `"dropdown"`
 * Native Surface, where `"trap-focus"` maps to `true`.
 */
export function resolveDropdownMenuModal(modal: OverlayModalMode): boolean {
  return modal !== false
}

/**
 * Pure anchor resolver for detached `ResponsiveOverlayHandle` usage on the
 * anchored `"dropdown"` Native Surface:
 * - When `requestedTriggerId` is provided, requires it to be mounted.
 * - When unanchored (`null` / `undefined`), falls back to a lone mounted inline
 *   trigger or lone mounted detached trigger; returns `null` when absent or
 *   ambiguous so the menu closes gracefully instead of letting Base UI throw.
 */
export function resolveDropdownMenuAnchorTriggerId(
  requestedTriggerId: string | null | undefined,
  detachedTriggerIds: readonly string[],
  inlineTriggerIds: readonly string[],
): string | null {
  const mounted = new Set<string>([...inlineTriggerIds, ...detachedTriggerIds])

  if (
    requestedTriggerId !== null &&
    requestedTriggerId !== undefined &&
    requestedTriggerId.length > 0
  ) {
    return mounted.has(requestedTriggerId) ? requestedTriggerId : null
  }

  if (inlineTriggerIds.length === 1) {
    return inlineTriggerIds[0] ?? null
  }

  if (inlineTriggerIds.length === 0 && detachedTriggerIds.length === 1) {
    return detachedTriggerIds[0] ?? null
  }

  return null
}

interface ResponsiveDropdownMenuInternalContextValue {
  readonly hasHandle: boolean
  readonly registerInlineTrigger: (triggerId: string) => () => void
}

const ResponsiveDropdownMenuInternalContext =
  createContext<ResponsiveDropdownMenuInternalContextValue | null>(null)

const ResponsiveDropdownMenuTitleRegistryContext = createContext<
  (() => () => void) | null
>(null)

export interface ResponsiveDropdownMenuProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveOverlayInput<"dropdown", TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveDropdownMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<ResponsiveDropdownMenuActions | null> | undefined
  readonly modal?:
    ResponsiveModalProp<ResponsiveDropdownMenuSurface> | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly loopFocus?: boolean | undefined
  readonly highlightItemOnHover?: boolean | undefined
  readonly orientation?: MenuPrimitive.Root.Orientation | undefined
  readonly disabled?: boolean | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly onItemHighlighted?:
    MenuPrimitive.Root.Props["onItemHighlighted"] | undefined
  readonly drawerProps?: ResponsiveDropdownMenuDrawerProps | undefined
  readonly sheetProps?: ResponsiveDropdownMenuSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

/**
 * 3-way responsive menu adapting across `"dropdown"` Native Surface, Action
 * Sheet Drawer, and Action Sheet Sheet while wrapping unmodified host
 * shadcn/ui Base UI `DropdownMenu`, `Drawer`, and `Sheet` primitives.
 */
export function ResponsiveDropdownMenu<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  modal,
  handle,
  triggerId,
  defaultTriggerId,
  loopFocus,
  highlightItemOnHover,
  orientation,
  disabled,
  closeParentOnEsc,
  onItemHighlighted,
  drawerProps,
  sheetProps,
  children,
}: ResponsiveDropdownMenuProps<Payload, TBreakpoint>) {
  const [inlineTriggerIds, setInlineTriggerIds] = useState<readonly string[]>(
    () => [],
  )
  const inlineTriggerIdsRef = useRef<readonly string[]>(inlineTriggerIds)

  const registerInlineTrigger = useCallback((inlineId: string) => {
    setInlineTriggerIds((previous) => {
      if (previous.includes(inlineId)) {
        return previous
      }
      const next = [...previous, inlineId]
      inlineTriggerIdsRef.current = next
      return next
    })
    return () => {
      setInlineTriggerIds((previous) => {
        if (!previous.includes(inlineId)) {
          return previous
        }
        const next = previous.filter((id) => id !== inlineId)
        inlineTriggerIdsRef.current = next
        return next
      })
    }
  }, [])

  const internalActionsRef = useRef<ResponsiveDropdownMenuActions | null>(null)
  const effectiveActionsRef = actionsRef ?? internalActionsRef
  const activeActionsRefHolder = useRef(effectiveActionsRef)
  const drilldownController = useActionSheetDrilldownController()

  const activeSurfaceRef = useRef<ResponsiveDropdownMenuSurface>("dropdown")
  const activeMenuHandleRef = useRef<MenuPrimitive.Handle<Payload> | null>(null)
  const activeDrawerHandleRef = useRef<DrawerPrimitive.Handle<Payload> | null>(
    null,
  )
  const activeSheetHandleRef = useRef<DialogPrimitive.Handle<Payload> | null>(
    null,
  )
  const handleRef = useRef(handle)

  const primitiveHandleAdapter = useMemo<
    ResponsiveOverlayHandleRootBridge<Payload>
  >(
    () => ({
      open(nextTriggerId) {
        const surface = activeSurfaceRef.current
        if (surface === "dropdown") {
          const menuHandle = activeMenuHandleRef.current
          const currentHandle = handleRef.current
          if (!menuHandle || !currentHandle) {
            return false
          }
          const anchorId = resolveDropdownMenuAnchorTriggerId(
            nextTriggerId,
            currentHandle.getTriggerIds(),
            inlineTriggerIdsRef.current,
          )
          if (anchorId === null) {
            return false
          }
          try {
            menuHandle.open(anchorId)
            return true
          } catch {
            return false
          }
        }
        if (surface === "drawer") {
          const drawerHandle = activeDrawerHandleRef.current
          if (!drawerHandle) {
            return false
          }
          drawerHandle.open(nextTriggerId)
          return true
        }
        const sheetHandle = activeSheetHandleRef.current
        if (!sheetHandle) {
          return false
        }
        sheetHandle.open(nextTriggerId)
        return true
      },
      openWithPayload(nextPayload) {
        const surface = activeSurfaceRef.current
        if (surface === "dropdown") {
          const menuHandle = activeMenuHandleRef.current
          const currentHandle = handleRef.current
          if (!menuHandle || !currentHandle) {
            return false
          }
          const anchorId = resolveDropdownMenuAnchorTriggerId(
            null,
            currentHandle.getTriggerIds(),
            inlineTriggerIdsRef.current,
          )
          if (anchorId === null) {
            return false
          }
          try {
            menuHandle.open(anchorId)
            return true
          } catch {
            return false
          }
        }
        if (surface === "drawer") {
          const drawerHandle = activeDrawerHandleRef.current
          if (!drawerHandle) {
            return false
          }
          drawerHandle.openWithPayload(nextPayload)
          return true
        }
        const sheetHandle = activeSheetHandleRef.current
        if (!sheetHandle) {
          return false
        }
        sheetHandle.openWithPayload(nextPayload)
        return true
      },
      close() {
        const surface = activeSurfaceRef.current
        if (surface === "dropdown") {
          const menuHandle = activeMenuHandleRef.current
          if (!menuHandle) {
            return false
          }
          menuHandle.close()
          return true
        }
        if (surface === "drawer") {
          const drawerHandle = activeDrawerHandleRef.current
          if (!drawerHandle) {
            return false
          }
          drawerHandle.close()
          return true
        }
        const sheetHandle = activeSheetHandleRef.current
        if (!sheetHandle) {
          return false
        }
        sheetHandle.close()
        return true
      },
    }),
    [],
  )

  const drawerSnapPointsConfig = useMemo(
    () =>
      drawerProps
        ? {
            snapPoints: drawerProps.snapPoints,
            snapPoint: drawerProps.snapPoint,
            defaultSnapPoint: drawerProps.defaultSnapPoint,
            onSnapPointChange: drawerProps.onSnapPointChange,
            snapToSequentialPoints: drawerProps.snapToSequentialPoints,
          }
        : undefined,
    [drawerProps],
  )

  const controller = useResponsiveOverlayController<
    ResponsiveDropdownMenuSurface,
    ResponsiveDropdownMenuChangeEventDetails,
    Payload,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "dropdown",
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: true,
    handle,
    triggerId,
    drawerSnapPoints: drawerSnapPointsConfig,
    componentName: "ResponsiveDropdownMenu",
    primitiveHandleAdapter: handle ? primitiveHandleAdapter : undefined,
  })

  const { resolved } = controller
  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined

  const menuHandle =
    handle && surface === "dropdown"
      ? handle.getPrimitiveHandle("dropdown", () =>
          MenuPrimitive.createHandle<Payload>(),
        )
      : undefined
  const drawerHandle =
    handle && surface === "drawer"
      ? handle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle<Payload>(),
        )
      : undefined
  const sheetHandle =
    handle && surface === "sheet"
      ? handle.getPrimitiveHandle("sheet", () =>
          DialogPrimitive.createHandle<Payload>(),
        )
      : undefined

  useIsomorphicLayoutEffect(() => {
    handleRef.current = handle
    activeSurfaceRef.current = surface
    activeMenuHandleRef.current = menuHandle ?? null
    activeDrawerHandleRef.current = drawerHandle ?? null
    activeSheetHandleRef.current = sheetHandle ?? null
    activeActionsRefHolder.current = effectiveActionsRef
  }, [
    drawerHandle,
    effectiveActionsRef,
    handle,
    menuHandle,
    sheetHandle,
    surface,
  ])

  // Reset open Sheet drill-down levels on any live Breakpoint Surface swap
  // while preserving root overlay open state (ADR-0006 Invariant 3).
  useIsomorphicLayoutEffect(() => {
    drilldownController.reset()
  }, [drilldownController, surface])

  const detachedTriggerIds = handle ? handle.getTriggerIds() : []
  const resolvedDropdownAnchorId =
    handle !== undefined && surface === "dropdown"
      ? resolveDropdownMenuAnchorTriggerId(
          controller.triggerId,
          detachedTriggerIds,
          inlineTriggerIds,
        )
      : controller.triggerId

  const canAnchorDropdown =
    handle === undefined ||
    surface !== "dropdown" ||
    resolvedDropdownAnchorId !== null

  // Guard unanchored or missing-trigger opens on anchored "dropdown" Surface
  // (including live Drawer/Sheet -> Dropdown resizes) so Base UI never throws.
  useIsomorphicLayoutEffect(() => {
    if (handle === undefined || surface !== "dropdown" || !controller.open) {
      return
    }
    const anchorId = resolveDropdownMenuAnchorTriggerId(
      controller.triggerId,
      handle.getTriggerIds(),
      inlineTriggerIdsRef.current,
    )
    if (anchorId !== null) {
      return
    }
    if (isDevEnvironment()) {
      console.warn(
        '[shadcn-extended] ResponsiveDropdownMenu: Cannot open anchored "dropdown" Surface without a mounted trigger. Pass a mounted trigger id to `handle.open(triggerId)` or mount a single trigger as fallback; closing gracefully.',
      )
    }
    handle.syncState({ open: false })
  }, [controller.open, controller.triggerId, handle, inlineTriggerIds, surface])

  const closeAll = useCallback(() => {
    drilldownController.reset()
    const currentActions = activeActionsRefHolder.current.current
    if (currentActions !== null) {
      currentActions.close()
      return
    }
    controller.contextValue.actions.close()
  }, [controller.contextValue.actions, drilldownController])

  const handleSheetOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DialogPrimitive.Root.ChangeEventDetails,
    ) => {
      drilldownController.handleSheetOpenChange(
        nextOpen,
        eventDetails,
        controller.onOpenChange,
      )
    },
    [controller.onOpenChange, drilldownController],
  )

  const internalContextValue =
    useMemo<ResponsiveDropdownMenuInternalContextValue>(
      () => ({
        hasHandle: handle !== undefined,
        registerInlineTrigger,
      }),
      [handle, registerInlineTrigger],
    )

  const renderedChildren = controller.renderPayloadChildren(children)

  const dropdownOpen =
    surface === "dropdown" && !canAnchorDropdown ? false : controller.open
  const dropdownTriggerId =
    handle !== undefined ? resolvedDropdownAnchorId : controller.triggerId

  return (
    <ResponsiveDropdownMenuInternalContext value={internalContextValue}>
      <ResponsiveOverlayProvider value={controller.contextValue}>
        <ResponsiveMenuProvider
          surface={surface}
          edge={edge}
          open={surface === "dropdown" ? dropdownOpen : controller.open}
          closeAll={closeAll}
          drilldownController={drilldownController}
        >
          {surface === "dropdown" ? (
            <DropdownMenu
              open={dropdownOpen}
              modal={resolveDropdownMenuModal(controller.modal)}
              onOpenChange={controller.onOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={effectiveActionsRef}
              handle={menuHandle as MenuPrimitive.Handle<unknown> | undefined}
              triggerId={dropdownTriggerId}
              defaultTriggerId={defaultTriggerId}
              loopFocus={loopFocus}
              highlightItemOnHover={highlightItemOnHover}
              orientation={orientation}
              disabled={disabled}
              closeParentOnEsc={closeParentOnEsc}
              onItemHighlighted={onItemHighlighted}
            >
              {renderedChildren}
            </DropdownMenu>
          ) : surface === "drawer" ? (
            <Drawer
              open={controller.open}
              modal={controller.modal}
              swipeDirection={resolved.swipeDirection}
              showSwipeHandle={drawerProps?.showSwipeHandle}
              disablePointerDismissal={drawerProps?.disablePointerDismissal}
              onOpenChange={controller.onOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={effectiveActionsRef}
              handle={
                drawerHandle as DrawerPrimitive.Handle<unknown> | undefined
              }
              triggerId={controller.triggerId}
              defaultTriggerId={defaultTriggerId}
              {...controller.snapPointsProps}
            >
              {renderedChildren}
            </Drawer>
          ) : (
            <Sheet
              open={controller.open}
              modal={controller.modal}
              disablePointerDismissal={sheetProps?.disablePointerDismissal}
              onOpenChange={handleSheetOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={effectiveActionsRef}
              handle={
                sheetHandle as DialogPrimitive.Handle<unknown> | undefined
              }
              triggerId={controller.triggerId}
              defaultTriggerId={defaultTriggerId}
            >
              {renderedChildren}
            </Sheet>
          )}
        </ResponsiveMenuProvider>
      </ResponsiveOverlayProvider>
    </ResponsiveDropdownMenuInternalContext>
  )
}

export type ResponsiveDropdownMenuPortalProps = MenuPrimitive.Portal.Props

/**
 * Delegates to host `DropdownMenuPortal` on `"dropdown"` and passes children
 * through as a fragment on Drawer and Sheet Surfaces.
 */
export function ResponsiveDropdownMenuPortal({
  children,
  ...props
}: ResponsiveDropdownMenuPortalProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return <DropdownMenuPortal {...props}>{children}</DropdownMenuPortal>
  }

  return <>{children}</>
}

export interface ResponsiveDropdownMenuTriggerProps<Payload = unknown>
  extends
    Omit<
      MenuPrimitive.Trigger.Props<Payload>,
      "handle" | "className" | "style" | "render" | "ref"
    >,
    ResponsiveDropdownMenuHoverProps {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly ref?: Ref<HTMLElement> | undefined
  readonly className?:
    | string
    | ((state: ResponsiveDropdownMenuTriggerState) => string | undefined)
    | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveDropdownMenuTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLElement>,
        state: ResponsiveDropdownMenuTriggerState,
      ) => ReactElement)
    | undefined
}

/**
 * Trigger button for `ResponsiveDropdownMenu` supporting inline and detached
 * `handle` usage across all three Surfaces. Hover props apply strictly on
 * `"dropdown"` and are stripped on Drawer and Sheet.
 */
export function ResponsiveDropdownMenuTrigger<Payload = unknown>({
  handle: handleProp,
  id: idProp,
  payload,
  openOnHover,
  delay,
  closeDelay,
  ref,
  ...props
}: ResponsiveDropdownMenuTriggerProps<Payload>) {
  const overlayContext = useOptionalResponsiveOverlay()
  const internalContext = use(ResponsiveDropdownMenuInternalContext)
  const detachedSnapshot = useResponsiveOverlayHandleSnapshot(handleProp)
  const generatedId = useId()
  const elementRef = useRef<HTMLElement | null>(null)

  if (overlayContext === null && handleProp === undefined) {
    throw new Error(
      "ResponsiveDropdownMenuTrigger must be used within ResponsiveDropdownMenu or provided with a handle.",
    )
  }

  const isDetached = handleProp !== undefined
  const activeSurface: ResponsiveDropdownMenuSurface = isDetached
    ? ((detachedSnapshot.activeSurface as ResponsiveDropdownMenuSurface | null) ??
      "dropdown")
    : (overlayContext!.state.surface as ResponsiveDropdownMenuSurface)
  const activeEdge: EdgeDirection | undefined = isDetached
    ? undefined
    : overlayContext!.state.edge

  const needsStableInlineId =
    !isDetached && (internalContext?.hasHandle ?? false)
  const effectiveId =
    idProp ?? (isDetached || needsStableInlineId ? generatedId : undefined)

  useIsomorphicLayoutEffect(() => {
    if (!isDetached || handleProp === undefined || effectiveId === undefined) {
      return
    }
    return handleProp.registerTrigger(effectiveId, {
      payload,
      element: elementRef.current,
    })
  }, [effectiveId, handleProp, isDetached, payload])

  useIsomorphicLayoutEffect(() => {
    if (
      isDetached ||
      internalContext === null ||
      !internalContext.hasHandle ||
      effectiveId === undefined
    ) {
      return
    }
    return internalContext.registerInlineTrigger(effectiveId)
  }, [effectiveId, internalContext, isDetached])

  const handleElementRef = (node: HTMLElement | null) => {
    elementRef.current = node
    if (!isDetached && overlayContext !== null) {
      overlayContext.actions.setTriggerElement(node)
    }
    if (isDetached && handleProp !== undefined && effectiveId !== undefined) {
      if (node !== null) {
        handleProp.registerTrigger(effectiveId, { payload, element: node })
      }
    }
  }

  const mergedRef = mergeRefs<HTMLElement>(handleElementRef, ref)

  if (activeSurface === "dropdown") {
    const menuHandle = handleProp
      ? handleProp.getPrimitiveHandle("dropdown", () =>
          MenuPrimitive.createHandle<Payload>(),
        )
      : undefined

    return (
      <DropdownMenuTrigger
        ref={mergedRef}
        id={effectiveId}
        handle={menuHandle as MenuPrimitive.Handle<unknown> | undefined}
        payload={payload}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        data-surface="dropdown"
        {...(props as Omit<
          MenuPrimitive.Trigger.Props,
          | "ref"
          | "id"
          | "handle"
          | "payload"
          | "openOnHover"
          | "delay"
          | "closeDelay"
        >)}
      />
    )
  }

  if (activeSurface === "drawer") {
    const drawerHandle = handleProp
      ? handleProp.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle<Payload>(),
        )
      : undefined

    return (
      <DrawerTrigger
        ref={mergedRef}
        id={effectiveId}
        handle={drawerHandle as DrawerPrimitive.Handle<unknown> | undefined}
        payload={payload}
        data-surface="drawer"
        data-edge={activeEdge}
        {...(props as Omit<
          DrawerPrimitive.Trigger.Props,
          "ref" | "id" | "handle" | "payload"
        >)}
      />
    )
  }

  const sheetHandle = handleProp
    ? handleProp.getPrimitiveHandle("sheet", () =>
        DialogPrimitive.createHandle<Payload>(),
      )
    : undefined

  return (
    <SheetTrigger
      ref={mergedRef}
      id={effectiveId}
      handle={sheetHandle as DialogPrimitive.Handle<unknown> | undefined}
      payload={payload}
      data-surface="sheet"
      data-edge={activeEdge}
      {...(props as Omit<
        DialogPrimitive.Trigger.Props,
        "ref" | "id" | "handle" | "payload"
      >)}
    />
  )
}

interface PartitionedActionSheetChildren {
  readonly leading: ReactNode[]
  readonly body: ReactNode[]
  readonly trailing: ReactNode[]
}

function collectPartitionedChildren(
  node: ReactNode,
  buckets: PartitionedActionSheetChildren,
): void {
  if (node === null || node === undefined || typeof node === "boolean") {
    return
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectPartitionedChildren(item, buckets)
    }
    return
  }
  if (isValidElement(node)) {
    if (node.type === Fragment) {
      collectPartitionedChildren(
        (node.props as { readonly children?: ReactNode }).children,
        buckets,
      )
      return
    }
    if (
      node.type === ResponsiveDropdownMenuHeader ||
      node.type === ResponsiveDropdownMenuTitle ||
      node.type === ResponsiveDropdownMenuDescription
    ) {
      buckets.leading.push(node)
      return
    }
    if (
      node.type === ResponsiveDropdownMenuFooter ||
      node.type === ResponsiveDropdownMenuClose
    ) {
      buckets.trailing.push(node)
      return
    }
  }
  buckets.body.push(node)
}

function partitionActionSheetContentChildren(
  children: ReactNode,
): PartitionedActionSheetChildren {
  const buckets: PartitionedActionSheetChildren = {
    leading: [],
    body: [],
    trailing: [],
  }
  collectPartitionedChildren(children, buckets)
  return buckets
}

function containsDropdownMenuTitle(node: ReactNode): boolean {
  if (node === null || node === undefined || typeof node === "boolean") {
    return false
  }
  if (Array.isArray(node)) {
    return node.some((item) => containsDropdownMenuTitle(item))
  }
  if (isValidElement(node)) {
    if (node.type === ResponsiveDropdownMenuTitle) {
      return true
    }
    if (node.type === Fragment || node.type === ResponsiveDropdownMenuHeader) {
      return containsDropdownMenuTitle(
        (node.props as { readonly children?: ReactNode }).children,
      )
    }
  }
  return false
}

export interface ResponsiveDropdownMenuContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    ResponsiveDropdownMenuPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
  readonly className?:
    | string
    | ((state: ResponsiveDropdownMenuPopupState) => string | undefined)
    | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveDropdownMenuPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLDivElement>,
        state: ResponsiveDropdownMenuPopupState,
      ) => ReactElement)
    | undefined
}

/**
 * Adaptive content container for `ResponsiveDropdownMenu`:
 * - `"dropdown"`: delegates to host `DropdownMenuContent` with positioning
 *   props (`align`, `alignOffset`, `side`, `sideOffset`).
 * - `"drawer"`: wraps host `DrawerContent` in `ResponsiveDrawerContentShell`
 *   with `ActionSheetList` and default `aria-label="Menu"` (superseded by
 *   WAI-ARIA AccName when `ResponsiveDropdownMenuTitle` mounts).
 * - `"sheet"`: renders `ResponsiveNonModalSheetContent` + single-portal
 *   `ActionSheetDrilldownProvider` + `ActionSheetList` with default
 *   `aria-label="Menu"`.
 */
export function ResponsiveDropdownMenuContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  showCloseButton = true,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: ResponsiveDropdownMenuContentProps) {
  const { state, meta } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()
  const [mountedTitleCount, setMountedTitleCount] = useState(0)

  const registerTitle = useCallback(() => {
    setMountedTitleCount((count) => count + 1)
    return () => {
      setMountedTitleCount((count) => Math.max(0, count - 1))
    }
  }, [])

  if (state.surface === "dropdown") {
    const dropdownAriaProps = {
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    }

    return (
      <DropdownMenuContent
        ref={ref}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        data-surface="dropdown"
        className={className as MenuPrimitive.Popup.Props["className"]}
        style={style as MenuPrimitive.Popup.Props["style"]}
        render={render as MenuPrimitive.Popup.Props["render"]}
        {...dropdownAriaProps}
        {...props}
      >
        {children}
      </DropdownMenuContent>
    )
  }

  const { leading, body, trailing } =
    partitionActionSheetContentChildren(children)
  const hasTitle = mountedTitleCount > 0 || containsDropdownMenuTitle(leading)
  const resolvedAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : ariaLabelledBy === undefined && !hasTitle
        ? "Menu"
        : undefined
  const popupAriaProps = {
    ...(resolvedAriaLabel !== undefined
      ? { "aria-label": resolvedAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }
  const listAriaProps = {
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : { "aria-label": ariaLabel ?? "Menu" }),
    ...(ariaLabel !== undefined && ariaLabelledBy !== undefined
      ? { "aria-label": ariaLabel }
      : {}),
  }

  if (state.surface === "drawer") {
    const edge: EdgeDirection = state.edge ?? "bottom"
    return (
      <ResponsiveDropdownMenuTitleRegistryContext value={registerTitle}>
        <ResponsiveDrawerContentShell
          ref={ref}
          edge={edge}
          open={state.open}
          componentName="ResponsiveDropdownMenu"
          warnMissingAccessibleName={false}
          innerDataSlot="responsive-dropdown-menu-inner"
          initialFocus={initialFocus}
          finalFocus={finalFocus}
          className={className as DrawerPrimitive.Popup.Props["className"]}
          style={style as DrawerPrimitive.Popup.Props["style"]}
          render={render as DrawerPrimitive.Popup.Props["render"]}
          {...popupAriaProps}
          {...props}
        >
          {leading}
          <ResponsiveOverlayBody dataSlot="responsive-dropdown-menu-body">
            <ActionSheetList className="p-2" {...listAriaProps}>
              {body}
            </ActionSheetList>
          </ResponsiveOverlayBody>
          {trailing}
        </ResponsiveDrawerContentShell>
      </ResponsiveDropdownMenuTitleRegistryContext>
    )
  }

  const edge: EdgeDirection = state.edge ?? "right"
  const needsSheetCloseClearance = leading.length === 0 && showCloseButton

  return (
    <ResponsiveDropdownMenuTitleRegistryContext value={registerTitle}>
      <ResponsiveNonModalSheetContent
        ref={ref}
        side={edge}
        modal={state.modal}
        showCloseButton={showCloseButton}
        open={state.open}
        componentName="ResponsiveDropdownMenu"
        warnMissingAccessibleName={false}
        data-surface="sheet"
        data-edge={edge}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={className as DialogPrimitive.Popup.Props["className"]}
        style={style as DialogPrimitive.Popup.Props["style"]}
        render={render as DialogPrimitive.Popup.Props["render"]}
        {...popupAriaProps}
        {...props}
      >
        <div
          data-slot="responsive-dropdown-menu-inner"
          data-edge={edge}
          className={cn(
            RESPONSIVE_OVERLAY_INNER_CLASS,
            "data-[edge=bottom]:pb-[env(safe-area-inset-bottom,0px)]",
          )}
        >
          {leading}
          <ActionSheetDrilldownProvider>
            <ResponsiveOverlayBody dataSlot="responsive-dropdown-menu-body">
              <ActionSheetList
                className={cn("p-2", needsSheetCloseClearance && "pt-12")}
                {...listAriaProps}
              >
                {body}
              </ActionSheetList>
            </ResponsiveOverlayBody>
          </ActionSheetDrilldownProvider>
          {trailing}
        </div>
      </ResponsiveNonModalSheetContent>
    </ResponsiveDropdownMenuTitleRegistryContext>
  )
}

export type ResponsiveDropdownMenuGroupProps = ComponentProps<"div">

export function ResponsiveDropdownMenuGroup({
  className,
  ...props
}: ResponsiveDropdownMenuGroupProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuGroup
        data-surface="dropdown"
        className={className}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetGroup
      data-surface={state.surface}
      data-edge={edge}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveDropdownMenuLabelProps extends ComponentProps<"div"> {
  readonly inset?: boolean | undefined
}

export function ResponsiveDropdownMenuLabel({
  className,
  inset,
  ...props
}: ResponsiveDropdownMenuLabelProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuLabel
        data-surface="dropdown"
        inset={inset}
        className={className}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetLabel
      data-surface={state.surface}
      data-edge={edge}
      inset={inset}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveDropdownMenuItemState {
  readonly disabled: boolean
}

export interface ResponsiveDropdownMenuItemProps extends Omit<
  ComponentProps<"div">,
  "className" | "style" | "onClick" | "ref"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly variant?: "default" | "destructive" | undefined
  readonly disabled?: boolean | undefined
  readonly closeOnClick?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLElement>,
        state: ResponsiveDropdownMenuItemState,
      ) => ReactElement)
    | undefined
}

export function ResponsiveDropdownMenuItem({
  className,
  style,
  inset,
  variant = "default",
  disabled,
  closeOnClick,
  label,
  nativeButton,
  onClick,
  render,
  ref,
  ...props
}: ResponsiveDropdownMenuItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuItem
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="dropdown"
        inset={inset}
        variant={variant}
        disabled={disabled}
        closeOnClick={closeOnClick}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick as MenuPrimitive.Item.Props["onClick"]}
        className={className}
        style={style}
        render={render as MenuPrimitive.Item.Props["render"]}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetItem
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      inset={inset}
      variant={variant}
      disabled={disabled}
      closeOnClick={closeOnClick}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      style={style}
      render={
        render as
          | ReactElement
          | ((
              props: HTMLAttributes<HTMLElement>,
              state: ActionSheetItemState,
            ) => ReactElement)
          | undefined
      }
      {...(props as Omit<
        ComponentProps<"button">,
        "className" | "style" | "disabled" | "onClick" | "ref"
      >)}
    />
  )
}

export interface ResponsiveDropdownMenuCheckboxItemProps extends Omit<
  ComponentProps<"div">,
  "onClick" | "ref"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly checked?: boolean | undefined
  readonly defaultChecked?: boolean | undefined
  readonly onCheckedChange?:
    | ((
        checked: boolean,
        eventDetails?:
          | MenuPrimitive.CheckboxItem.ChangeEventDetails
          | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveDropdownMenuCheckboxItem({
  className,
  children,
  checked,
  defaultChecked,
  onCheckedChange,
  closeOnClick,
  inset,
  disabled,
  label,
  nativeButton,
  onClick,
  ref,
  ...props
}: ResponsiveDropdownMenuCheckboxItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuCheckboxItem
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="dropdown"
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={
          onCheckedChange as MenuPrimitive.CheckboxItem.Props["onCheckedChange"]
        }
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick as MenuPrimitive.CheckboxItem.Props["onClick"]}
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuCheckboxItem>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetCheckboxItem
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={disabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...(props as Omit<
        ComponentProps<"button">,
        "type" | "disabled" | "onClick" | "ref"
      >)}
    >
      {children}
    </ActionSheetCheckboxItem>
  )
}

export interface ResponsiveDropdownMenuRadioGroupProps extends ComponentProps<"div"> {
  readonly value?: string | undefined
  readonly defaultValue?: string | undefined
  readonly onValueChange?:
    | ((
        value: string,
        eventDetails?:
          | MenuPrimitive.RadioGroup.ChangeEventDetails
          | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly disabled?: boolean | undefined
}

export function ResponsiveDropdownMenuRadioGroup({
  className,
  value,
  defaultValue,
  onValueChange,
  disabled,
  ...props
}: ResponsiveDropdownMenuRadioGroupProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuRadioGroup
        data-surface="dropdown"
        value={value}
        defaultValue={defaultValue}
        onValueChange={
          onValueChange as MenuPrimitive.RadioGroup.Props["onValueChange"]
        }
        disabled={disabled}
        className={className}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetRadioGroup
      data-surface={state.surface}
      data-edge={edge}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      disabled={disabled}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveDropdownMenuRadioItemProps extends Omit<
  ComponentProps<"div">,
  "onClick" | "ref"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly value: string
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveDropdownMenuRadioItem({
  className,
  children,
  value,
  closeOnClick,
  inset,
  disabled,
  label,
  nativeButton,
  onClick,
  ref,
  ...props
}: ResponsiveDropdownMenuRadioItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuRadioItem
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="dropdown"
        value={value}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick as MenuPrimitive.RadioItem.Props["onClick"]}
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuRadioItem>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetRadioItem
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      value={value}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={disabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...(props as Omit<
        ComponentProps<"button">,
        "type" | "value" | "disabled" | "onClick" | "ref"
      >)}
    >
      {children}
    </ActionSheetRadioItem>
  )
}

export type ResponsiveDropdownMenuSeparatorProps = MenuPrimitive.Separator.Props

export function ResponsiveDropdownMenuSeparator({
  className,
  ...props
}: ResponsiveDropdownMenuSeparatorProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuSeparator
        data-surface="dropdown"
        className={className}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetSeparator
      data-surface={state.surface}
      data-edge={edge}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveDropdownMenuShortcutProps = ComponentProps<"span">

/**
 * Keyboard shortcut hint:
 * - `"dropdown"` & `"sheet"`: hidden via pure CSS `[@media(any-hover:none)]:hidden`
 *   (preventing hydration mismatches while staying visible on hybrid iPad +
 *   Magic Keyboard hardware per ADR-0003).
 * - `"drawer"`: omitted (`null`).
 */
export function ResponsiveDropdownMenuShortcut({
  className,
  ...props
}: ResponsiveDropdownMenuShortcutProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuShortcut
        data-surface="dropdown"
        className={cn("[@media(any-hover:none)]:hidden", className)}
        {...props}
      />
    )
  }

  if (state.surface === "drawer") {
    return null
  }

  return (
    <ActionSheetShortcut
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveDropdownMenuSubProps extends Omit<
  MenuPrimitive.SubmenuRoot.Props,
  "onOpenChange"
> {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails?: MenuPrimitive.SubmenuRoot.ChangeEventDetails,
      ) => void)
    | undefined
}

export function ResponsiveDropdownMenuSub({
  id,
  title,
  open,
  defaultOpen,
  onOpenChange,
  closeParentOnEsc,
  loopFocus,
  highlightItemOnHover,
  orientation,
  disabled,
  onOpenChangeComplete,
  onItemHighlighted,
  actionsRef,
  children,
}: ResponsiveDropdownMenuSubProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuSub
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={
          onOpenChange as MenuPrimitive.SubmenuRoot.Props["onOpenChange"]
        }
        closeParentOnEsc={closeParentOnEsc}
        loopFocus={loopFocus}
        highlightItemOnHover={highlightItemOnHover}
        orientation={orientation}
        disabled={disabled}
        onOpenChangeComplete={onOpenChangeComplete}
        onItemHighlighted={onItemHighlighted}
        actionsRef={actionsRef}
      >
        {children}
      </DropdownMenuSub>
    )
  }

  return (
    <ActionSheetSub
      id={id}
      title={title}
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
    >
      {children}
    </ActionSheetSub>
  )
}

export interface ResponsiveDropdownMenuSubTriggerProps extends Omit<
  ComponentProps<"div">,
  "onClick" | "ref"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly openOnHover?: boolean | undefined
  readonly delay?: number | undefined
  readonly closeDelay?: number | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveDropdownMenuSubTrigger({
  className,
  children,
  inset,
  disabled,
  label,
  nativeButton,
  openOnHover,
  delay,
  closeDelay,
  onClick,
  ref,
  ...props
}: ResponsiveDropdownMenuSubTriggerProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuSubTrigger
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="dropdown"
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        onClick={onClick as MenuPrimitive.SubmenuTrigger.Props["onClick"]}
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuSubTrigger>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetSubTrigger
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      inset={inset}
      disabled={disabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...(props as Omit<
        ComponentProps<"button">,
        "type" | "disabled" | "onClick" | "ref"
      >)}
    >
      {children}
    </ActionSheetSubTrigger>
  )
}

export interface ResponsiveDropdownMenuSubContentProps
  extends
    Omit<ComponentProps<"div">, "title" | "ref">,
    ResponsiveDropdownMenuPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus
}

export function ResponsiveDropdownMenuSubContent({
  align = "start",
  alignOffset = -3,
  side = "right",
  sideOffset = 0,
  title,
  backLabel,
  finalFocus,
  className,
  children,
  ref,
  ...props
}: ResponsiveDropdownMenuSubContentProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuSubContent
        ref={ref}
        data-surface="dropdown"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={finalFocus}
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuSubContent>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetSubContent
      data-surface={state.surface}
      data-edge={edge}
      title={title}
      backLabel={backLabel}
      finalFocus={finalFocus}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSubContent>
  )
}

// ---------------------------------------------------------------------------
// Opt-in Action Sheet Composition Helpers
// ---------------------------------------------------------------------------

export type ResponsiveDropdownMenuHeaderProps = ComponentProps<"div">

export function ResponsiveDropdownMenuHeader({
  className,
  ...props
}: ResponsiveDropdownMenuHeaderProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerHeader
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetHeader
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveDropdownMenuTitleProps = DrawerPrimitive.Title.Props

export function ResponsiveDropdownMenuTitle({
  className,
  ...props
}: ResponsiveDropdownMenuTitleProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()
  const registerTitle = use(ResponsiveDropdownMenuTitleRegistryContext)

  useIsomorphicLayoutEffect(() => {
    if (state.surface === "dropdown" || registerTitle === null) {
      return
    }
    return registerTitle()
  }, [registerTitle, state.surface])

  if (state.surface === "dropdown") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerTitle
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetTitle
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...(props as DialogPrimitive.Title.Props)}
    />
  )
}

export type ResponsiveDropdownMenuDescriptionProps =
  DrawerPrimitive.Description.Props

export function ResponsiveDropdownMenuDescription({
  className,
  ...props
}: ResponsiveDropdownMenuDescriptionProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerDescription
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetDescription
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...(props as DialogPrimitive.Description.Props)}
    />
  )
}

export type ResponsiveDropdownMenuFooterProps = ComponentProps<"div">

export function ResponsiveDropdownMenuFooter({
  className,
  ...props
}: ResponsiveDropdownMenuFooterProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerFooter
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetFooter
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveDropdownMenuCloseProps = Omit<
  DrawerPrimitive.Close.Props,
  "onClick"
> & {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
}

function DropdownMenuCloseButton({
  disabled,
  onClick,
  render,
  type,
  ref,
  ...props
}: Omit<ResponsiveDropdownMenuCloseProps, "nativeButton">) {
  const menuContext = useOptionalResponsiveMenu()

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) {
      event.preventDefault()
      return
    }
    onClick?.(event)
    if (!event.defaultPrevented) {
      menuContext?.actions.closeAll()
    }
  }

  const defaultButtonProps =
    render === undefined
      ? {
          type: type ?? "button",
          disabled,
        }
      : {
          ...(type !== undefined ? { type } : {}),
          ...(disabled !== undefined ? { disabled } : {}),
        }

  return useRender({
    defaultTagName: "button",
    render: render as useRender.ComponentProps<"button">["render"],
    ref,
    props: {
      "data-slot": "responsive-dropdown-menu-close",
      "data-surface": "dropdown",
      ...defaultButtonProps,
      ...(props as Omit<
        ComponentProps<"button">,
        "type" | "disabled" | "onClick" | "ref"
      >),
      onClick: handleClick,
    },
  })
}

/**
 * Dismiss button for `ResponsiveDropdownMenu`:
 * - `"dropdown"`: invokes `closeAll()` from `ResponsiveMenuContext`.
 * - `"drawer"`: delegates to host `DrawerClose`.
 * - `"sheet"`: delegates to host `SheetClose`.
 */
export function ResponsiveDropdownMenuClose({
  disabled,
  onClick,
  render,
  nativeButton,
  type,
  ref,
  ...props
}: ResponsiveDropdownMenuCloseProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuCloseButton
        ref={ref}
        disabled={disabled}
        onClick={onClick}
        render={render}
        type={type}
        {...props}
      />
    )
  }

  if (state.surface === "drawer") {
    return (
      <DrawerClose
        ref={ref}
        disabled={disabled}
        onClick={onClick}
        render={render}
        nativeButton={nativeButton}
        type={type}
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        {...props}
      />
    )
  }

  return (
    <SheetClose
      ref={ref}
      disabled={disabled}
      onClick={onClick}
      render={render}
      nativeButton={nativeButton}
      type={type}
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      {...(props as DialogPrimitive.Close.Props)}
    />
  )
}
