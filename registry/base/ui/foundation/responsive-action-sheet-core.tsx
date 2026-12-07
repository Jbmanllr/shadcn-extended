"use client"

import {
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
  type RefObject,
} from "react"
import {
  DrilldownControllerContext,
  type DrilldownController,
} from "@/components/ui/responsive-drilldown"
import {
  createOverlayChangeEventDetails,
  resolveEmptyStateClassName,
  useIsomorphicLayoutEffect,
  useOptionalResponsiveOverlayActions,
  useOptionalResponsiveOverlayOpen,
  useOptionalResponsiveOverlaySurface,
  type ResponsiveOverlayChangeEventDetails,
} from "@/components/ui/responsive-overlay"
import { useRequiredContext } from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import {
  getResolvedSurfaceEdge,
  resolveSurfaceEdge,
  type EdgeDirection,
  type ResponsiveConfig,
} from "@/lib/responsive-engine"
import { NOOP, warnDevOnce } from "@/lib/runtime-primitives"

const warnedStandaloneActionSheetChrome = new Set<string>()
const SR_ONLY_TOKEN_RE = /(?:^|\s)sr-only(?=$|\s)/
const NOT_SR_ONLY_TOKEN_RE = /(?:^|\s)not-sr-only(?=$|\s)/

function hasSrOnlyClassString(className: unknown): boolean {
  return (
    typeof className === "string" &&
    SR_ONLY_TOKEN_RE.test(className) &&
    !NOT_SR_ONLY_TOKEN_RE.test(className)
  )
}

export function isVisuallyHiddenActionSheetChrome(
  element: HTMLElement | null,
  className: unknown,
  hidden?: boolean | undefined,
  render?: unknown,
): boolean {
  if (hidden === true) {
    return true
  }
  if (element !== null) {
    return (
      element.hidden ||
      (element.classList.contains("sr-only") &&
        !element.classList.contains("not-sr-only"))
    )
  }
  const resolvedClassName = resolveEmptyStateClassName(
    className as
      | string
      | ((state: Record<string, never>) => string | undefined)
      | undefined,
  )
  if (hasSrOnlyClassString(resolvedClassName)) {
    return true
  }
  if (
    isValidElement<{
      readonly className?: unknown
      readonly hidden?: unknown
    }>(render)
  ) {
    if (render.props.hidden === true) {
      return true
    }
    const resolvedRenderClassName = resolveEmptyStateClassName(
      render.props.className as
        | string
        | ((state: Record<string, never>) => string | undefined)
        | undefined,
    )
    if (hasSrOnlyClassString(resolvedRenderClassName)) {
      return true
    }
  }
  return false
}

export function useWarnStandaloneActionSheetChrome(
  part: "ActionSheetTitle" | "ActionSheetDescription",
  insideHeader: boolean,
  canRender: boolean,
  elementRef: RefObject<HTMLElement | null>,
  className: unknown,
): void {
  useEffect(() => {
    if (insideHeader || !canRender) {
      return
    }
    const element = elementRef.current
    if (isVisuallyHiddenActionSheetChrome(element, className)) {
      return
    }
    warnDevOnce(
      warnedStandaloneActionSheetChrome,
      part,
      `[shadcn-extended] <${part}> rendered outside <ActionSheetHeader> without \`sr-only\`. Wrap visible Action Sheet titles and descriptions inside <ActionSheetHeader> (or the corresponding *Header part) so Drawer/Sheet chrome padding and close-button clearance apply.`,
    )
  }, [canRender, className, elementRef, insideHeader, part])
}

export const MENU_ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'

export function getEnabledMenuItems(container: HTMLElement): HTMLElement[] {
  const candidates = container.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)
  const items: HTMLElement[] = []

  for (const candidate of candidates) {
    if (candidate.closest('[role="menu"]') !== container) {
      continue
    }
    if (candidate.closest("[hidden]") !== null) {
      continue
    }
    if (
      candidate.hasAttribute("disabled") ||
      candidate.getAttribute("aria-disabled") === "true" ||
      candidate.hasAttribute("data-disabled")
    ) {
      continue
    }
    items.push(candidate)
  }

  return items
}

function resolveMenuSurfaceAttrs(
  menuContext: {
    readonly state: {
      readonly surface: string
      readonly edge: EdgeDirection | undefined
    }
  } | null,
  defaultEdge?: ResponsiveConfig["defaultEdge"],
): {
  readonly "data-surface"?: string | undefined
  readonly "data-edge"?: EdgeDirection | undefined
} {
  if (menuContext === null) {
    return {}
  }
  const { surface, edge } = menuContext.state
  const resolvedEdge =
    surface === "drawer" || surface === "sheet"
      ? resolveSurfaceEdge(surface, edge, defaultEdge)
      : edge
  return {
    "data-surface": surface,
    ...(resolvedEdge !== undefined ? { "data-edge": resolvedEdge } : {}),
  }
}

export function useMenuSurfaceAttrs(
  menuContext: {
    readonly state: {
      readonly surface: string
      readonly edge: EdgeDirection | undefined
    }
  } | null,
): {
  readonly "data-surface"?: string | undefined
  readonly "data-edge"?: EdgeDirection | undefined
} {
  const defaultEdge = useResponsiveDefaultEdge()
  return resolveMenuSurfaceAttrs(menuContext, defaultEdge)
}

export interface UseMenuAdaptedOpenChangeHandlersOptions<
  TDrawerDetails extends ResponsiveOverlayChangeEventDetails,
  TSheetDetails extends ResponsiveOverlayChangeEventDetails,
> {
  readonly disabled: boolean
  readonly drilldownController: DrilldownController
  readonly onOpenChange: (
    nextOpen: boolean,
    eventDetails: TDrawerDetails | TSheetDetails,
  ) => void
  readonly isOpenControlled?: boolean | undefined
  readonly open?: boolean | undefined
  readonly closeParentOnEsc?: boolean | undefined
}

/**
 * Shared Drawer & Sheet `onOpenChange` guards for menu overlays:
 * - Blocks opens when `disabled` is true via `eventDetails.cancel()`.
 * - Intercepts `Escape` / `close-watcher` on Sheet to pop one Action Sheet
 *   drill-down level before allowing the root Sheet to dismiss (unless
 *   `closeParentOnEsc` is `true`, in which case `Escape` dismisses the entire
 *   menu stack cleanly).
 * - Preserves Sheet drill-down depth on ignored controlled dismissal requests
 *   and silently resets drill-down once when controlled `open` transitions
 *   `true -> false` or `disabled` transitions `false -> true`.
 */
export function useMenuAdaptedOpenChangeHandlers<
  TDrawerDetails extends ResponsiveOverlayChangeEventDetails,
  TSheetDetails extends ResponsiveOverlayChangeEventDetails,
>({
  disabled,
  drilldownController,
  onOpenChange,
  isOpenControlled,
  open,
  closeParentOnEsc = false,
}: UseMenuAdaptedOpenChangeHandlersOptions<TDrawerDetails, TSheetDetails>) {
  const prevControlledOpenRef = useRef<boolean | undefined>(open)
  const prevDisabledRef = useRef<boolean>(disabled)

  useIsomorphicLayoutEffect(() => {
    const wasOpen = prevControlledOpenRef.current
    const wasDisabled = prevDisabledRef.current
    prevControlledOpenRef.current = open
    prevDisabledRef.current = disabled
    if (
      (isOpenControlled === true && wasOpen === true && open === false) ||
      (!wasDisabled && disabled)
    ) {
      drilldownController.reset(undefined, { notify: false })
    }
  }, [disabled, drilldownController, isOpenControlled, open])

  const handleDrawerOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: TDrawerDetails) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      onOpenChange(nextOpen, eventDetails)
    },
    [disabled, onOpenChange],
  )

  const handleSheetOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: TSheetDetails) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      if (
        closeParentOnEsc &&
        !nextOpen &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "close-watcher")
      ) {
        onOpenChange(nextOpen, eventDetails)
        if (!eventDetails.isCanceled && isOpenControlled !== true) {
          drilldownController.reset(
            createOverlayChangeEventDetails({
              reason: eventDetails.reason,
              event: eventDetails.event,
              trigger: eventDetails.trigger,
            }),
          )
        }
        return
      }
      drilldownController.handleSheetOpenChange(
        nextOpen,
        eventDetails,
        onOpenChange,
        { isOpenControlled: isOpenControlled === true },
      )
    },
    [
      closeParentOnEsc,
      disabled,
      drilldownController,
      isOpenControlled,
      onOpenChange,
    ],
  )

  return { handleDrawerOpenChange, handleSheetOpenChange }
}

export interface ResponsiveMenuStableState<S extends string = string> {
  readonly surface: S
  readonly edge: EdgeDirection | undefined
  readonly isSubmenu: boolean
  readonly loopFocus: boolean
  readonly closeParentOnEsc: boolean
  readonly isOpenControlled: boolean
}

export interface ResponsiveMenuState<
  S extends string = string,
> extends ResponsiveMenuStableState<S> {
  readonly open: boolean
}

export interface ResponsiveMenuActions {
  readonly closeAll: () => boolean | void
  readonly closeCurrent: () => void
}

export interface ResponsiveMenuStableContextValue<S extends string = string> {
  readonly state: ResponsiveMenuStableState<S>
  readonly actions: ResponsiveMenuActions
}

export interface ResponsiveMenuContextValue<S extends string = string> {
  readonly state: ResponsiveMenuState<S>
  readonly actions: ResponsiveMenuActions
}

const ResponsiveMenuStableContext =
  createContext<ResponsiveMenuStableContextValue | null>(null)

const ResponsiveMenuContext = createContext<ResponsiveMenuContextValue | null>(
  null,
)

export function useResponsiveMenu<
  S extends string = string,
>(): ResponsiveMenuContextValue<S> {
  return useRequiredContext(
    ResponsiveMenuContext,
    "useResponsiveMenu",
    "a ResponsiveMenuProvider",
  ) as ResponsiveMenuContextValue<S>
}

export function useOptionalResponsiveMenu<
  S extends string = string,
>(): ResponsiveMenuContextValue<S> | null {
  return use(ResponsiveMenuContext) as ResponsiveMenuContextValue<S> | null
}

export function useOptionalResponsiveMenuStable<
  S extends string = string,
>(): ResponsiveMenuStableContextValue<S> | null {
  return use(
    ResponsiveMenuStableContext,
  ) as ResponsiveMenuStableContextValue<S> | null
}

export const ResponsiveMenuDisabledContext = createContext<boolean>(false)

export function useResponsiveMenuDisabled(): boolean {
  return use(ResponsiveMenuDisabledContext)
}

export interface ResponsiveMenuProviderProps<S extends string = string> {
  readonly surface?: S | undefined
  readonly edge?: EdgeDirection | undefined
  readonly open?: boolean | undefined
  readonly isOpenControlled?: boolean | undefined
  readonly isSubmenu?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly closeAll?: (() => boolean | void) | undefined
  readonly closeCurrent?: (() => void) | undefined
  readonly drilldownController?: DrilldownController | undefined
  readonly children: ReactNode
}

export function ResponsiveMenuProvider<S extends string = string>({
  surface: surfaceProp,
  edge: edgeProp,
  open: openProp,
  isOpenControlled: isOpenControlledProp,
  isSubmenu: isSubmenuProp,
  loopFocus: loopFocusProp,
  closeParentOnEsc: closeParentOnEscProp,
  disabled: disabledProp,
  closeAll: closeAllProp,
  closeCurrent: closeCurrentProp,
  drilldownController: drilldownControllerProp,
  children,
}: ResponsiveMenuProviderProps<S>) {
  const defaultEdge = useResponsiveDefaultEdge()
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const overlayActions = useOptionalResponsiveOverlayActions()
  const overlayOpen = useOptionalResponsiveOverlayOpen()
  const parentMenuStable = useOptionalResponsiveMenuStable()
  const parentMenuContext = useOptionalResponsiveMenu()
  const parentDisabled = use(ResponsiveMenuDisabledContext)
  const parentBridge = use(DrilldownControllerContext)

  const resolvedSurface: string =
    surfaceProp ??
    parentMenuStable?.state.surface ??
    overlaySurface?.surface ??
    "drawer"
  const rawEdge =
    edgeProp !== undefined
      ? edgeProp
      : (parentMenuStable?.state.edge ??
        getResolvedSurfaceEdge(overlaySurface?.resolved))
  const resolvedEdge =
    resolvedSurface === "drawer" || resolvedSurface === "sheet"
      ? resolveSurfaceEdge(resolvedSurface, rawEdge, defaultEdge)
      : rawEdge
  const resolvedOpen =
    openProp ?? parentMenuContext?.state.open ?? overlayOpen ?? false
  const resolvedIsSubmenu =
    isSubmenuProp ?? parentMenuStable?.state.isSubmenu ?? false
  const resolvedLoopFocus =
    loopFocusProp ?? parentMenuStable?.state.loopFocus ?? true
  const resolvedCloseParentOnEsc =
    closeParentOnEscProp ?? parentMenuStable?.state.closeParentOnEsc ?? false
  const resolvedIsOpenControlled =
    isOpenControlledProp ?? parentMenuStable?.state.isOpenControlled ?? false
  const resolvedDisabled = parentDisabled || Boolean(disabledProp)

  const resolvedCloseAll =
    closeAllProp ??
    parentMenuStable?.actions.closeAll ??
    overlayActions?.actions.close ??
    NOOP
  const resolvedCloseCurrent =
    closeCurrentProp ??
    parentMenuStable?.actions.closeCurrent ??
    resolvedCloseAll

  const actionsValue = useMemo<ResponsiveMenuActions>(
    () => ({
      closeAll: resolvedCloseAll,
      closeCurrent: resolvedCloseCurrent,
    }),
    [resolvedCloseAll, resolvedCloseCurrent],
  )

  const stableValue = useMemo<ResponsiveMenuStableContextValue>(
    () => ({
      state: {
        surface: resolvedSurface,
        edge: resolvedEdge,
        isSubmenu: resolvedIsSubmenu,
        loopFocus: resolvedLoopFocus,
        closeParentOnEsc: resolvedCloseParentOnEsc,
        isOpenControlled: resolvedIsOpenControlled,
      },
      actions: actionsValue,
    }),
    [
      actionsValue,
      resolvedCloseParentOnEsc,
      resolvedEdge,
      resolvedIsOpenControlled,
      resolvedIsSubmenu,
      resolvedLoopFocus,
      resolvedSurface,
    ],
  )

  const value = useMemo<ResponsiveMenuContextValue>(
    () => ({
      state: {
        ...stableValue.state,
        open: resolvedOpen,
      },
      actions: actionsValue,
    }),
    [actionsValue, resolvedOpen, stableValue.state],
  )

  const bridgeController = drilldownControllerProp ?? parentBridge

  const content = (
    <ResponsiveMenuDisabledContext value={resolvedDisabled}>
      <ResponsiveMenuStableContext value={stableValue}>
        <ResponsiveMenuContext value={value}>{children}</ResponsiveMenuContext>
      </ResponsiveMenuStableContext>
    </ResponsiveMenuDisabledContext>
  )

  if (bridgeController !== null) {
    return (
      <DrilldownControllerContext value={bridgeController}>
        {content}
      </DrilldownControllerContext>
    )
  }

  return content
}
