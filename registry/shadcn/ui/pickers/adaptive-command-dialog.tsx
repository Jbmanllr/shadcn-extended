"use client"

import {
  createContext,
  Fragment,
  memo,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  CommandPanelBody,
  CommandPanelItem,
  useCommandSearch,
  type CommandSearchSlice,
  type CommandPanelBodyProps,
  type CommandPanelItemProps,
  type CommandPanelItems,
  type CommandPanelProps,
  type UseCommandSearchOptions,
} from "@/components/ui/command-panel"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  drawerSurface,
  type DrawerSurfaceContentProps,
} from "@/components/ui/drawer-surface"
import {
  ResponsivePickerFrame,
  useTouchSafeInitialFocus,
} from "@/components/ui/responsive-picker-frame"
import {
  getOverlayPrimitiveHandle,
  useAdaptiveOverlay,
  useAdaptiveOverlayTrigger,
  useOverlayDrawerSnapPoints,
  useSyncHandleSheetSurface,
  type UseAdaptiveOverlayResult,
  type UseAdaptiveOverlayTriggerOptions,
} from "@/hooks/use-adaptive-overlay"
import { useInputCapability } from "@/hooks/use-input-capability"
import { useOverlayOutsideDismiss } from "@/hooks/use-overlay-outside-dismiss"
import {
  useCommandShortcut,
  type CommandShortcutOptions,
} from "@/lib/keyboard-shortcut-store"
import {
  resolveOverlayChildren,
  resolveOverlayShowCloseButton,
  type AdaptiveOverlaySurfaceHandleLike,
  type OverlayDrawerOptions,
  type OverlaySheetOptions,
  type OverlaySheetSurfaceAdapter,
  type OverlaySheetSurfaceContentProps,
  type OverlayShowCloseButton,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfacePayloadRenderFn,
  type OverlaySurfaceRenderProp,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
} from "@/lib/react-utils"
import {
  normalizeSurfaceKind,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"

const DIALOG_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0"

const DIALOG_RTL_CLOSE_FLIP_CLASS =
  "rtl:[&>:where([data-slot=dialog-close].right-2)]:right-auto rtl:[&>:where([data-slot=dialog-close].right-2)]:left-2 rtl:[&>:where([data-slot=dialog-close].right-4)]:right-auto rtl:[&>:where([data-slot=dialog-close].right-4)]:left-4"

const DIALOG_CLOSE_BUTTON_CLASS =
  "absolute top-2 end-2 after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 any-pointer-coarse:after:content-['']"

const DEFAULT_COMMAND_DIALOG_TITLE = "Command Palette"
const DEFAULT_COMMAND_DIALOG_DESCRIPTION = "Search for a command to run…"

const EMPTY_PAGES: readonly string[] = Object.freeze([])
const EMPTY_PAGE_LABELS: Readonly<Record<string, string>> = Object.freeze(
  Object.create(null) as Record<string, string>,
)

const CHEVRON_LEFT_ICON = (
  <ChevronLeftIcon
    aria-hidden="true"
    data-icon="inline-start"
    className="rtl:rotate-180"
  />
)
const CHEVRON_RIGHT_TRIGGER_ICON = (
  <ChevronRightIcon
    aria-hidden="true"
    className="ms-auto text-muted-foreground rtl:rotate-180"
  />
)

function refocusCommandInputIfTouchSafe(
  input: HTMLInputElement | null,
  isCoarse: boolean,
): void {
  if (input === null) {
    return
  }
  const doc = input.ownerDocument
  const isInputFocused =
    doc !== undefined && doc !== null && doc.activeElement === input
  if (!isCoarse || isInputFocused) {
    input.focus({ preventScroll: true })
  }
}

function arePagesEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false
    }
  }
  return true
}

function prunePageLabels(
  prev: Readonly<Record<string, string>>,
  nextPages: readonly string[],
  addedLabel?: { readonly page: string; readonly text: string } | undefined,
): Readonly<Record<string, string>> {
  const prevKeys = Object.keys(prev)
  if (nextPages.length === 0) {
    return prevKeys.length > 0 ? EMPTY_PAGE_LABELS : prev
  }
  const allowed = new Set(nextPages)
  let changed = false
  const next = Object.create(null) as Record<string, string>
  for (const key of prevKeys) {
    if (allowed.has(key)) {
      next[key] = prev[key]!
    } else {
      changed = true
    }
  }
  if (
    addedLabel !== undefined &&
    allowed.has(addedLabel.page) &&
    (!Object.hasOwn(next, addedLabel.page) ||
      next[addedLabel.page] !== addedLabel.text)
  ) {
    next[addedLabel.page] = addedLabel.text
    changed = true
  }
  return changed ? next : prev
}

export interface UseCommandNavigationOptions extends UseCommandSearchOptions {
  readonly pages?: readonly string[] | undefined
  readonly defaultPages?: readonly string[] | undefined
  readonly onPagesChange?: ((pages: readonly string[]) => void) | undefined
}

export interface AdaptiveCommandPagesState {
  readonly pages: readonly string[]
  readonly pageLabels: Readonly<Record<string, string>>
  readonly activePage: string | undefined
}

export interface AdaptiveCommandPagesActions {
  readonly pushPage: (page: string, label?: string) => void
  readonly popPage: () => void
  readonly goToPage: (index: number) => void
  readonly resetPages: () => void
}

export interface CommandNavigationSlice
  extends AdaptiveCommandPagesState, AdaptiveCommandPagesActions {
  readonly search: CommandSearchSlice
}

export interface CommandNavigationController {
  readonly slice: CommandNavigationSlice
  readonly pagesState: AdaptiveCommandPagesState
  readonly pagesActions: AdaptiveCommandPagesActions
  readonly pagesRef: RefObject<readonly string[]>
  readonly pagesKey: string
  readonly isCoarse: boolean
}

export function useCommandNavigation({
  value,
  defaultValue = "",
  onValueChange,
  pages: pagesProp,
  defaultPages,
  onPagesChange,
}: UseCommandNavigationOptions): CommandNavigationController {
  const search = useCommandSearch({ value, defaultValue, onValueChange })
  const { setSearch, resetScroll, inputRef } = search

  const isPagesControlled = pagesProp !== undefined
  const [internalPages, setInternalPages] = useState<readonly string[]>(
    () => defaultPages ?? EMPTY_PAGES,
  )
  const pages = isPagesControlled ? pagesProp : internalPages
  const activePage = pages.length > 0 ? pages[pages.length - 1] : undefined
  const [rawPageLabels, setRawPageLabels] = useState<
    Readonly<Record<string, string>>
  >(() => EMPTY_PAGE_LABELS)
  const pageLabels = useMemo(
    () => prunePageLabels(rawPageLabels, pages),
    [pages, rawPageLabels],
  )

  const inputCapability = useInputCapability()
  const isCoarse = inputCapability === "coarse"
  const isCoarseRef = useRef<boolean>(isCoarse)
  const pagesRef = useRef<readonly string[]>(pages)
  const onPagesChangeRef = useRef(onPagesChange)

  useIsomorphicLayoutEffect(() => {
    pagesRef.current = pages
    onPagesChangeRef.current = onPagesChange
    isCoarseRef.current = isCoarse
  }, [isCoarse, onPagesChange, pages])

  const applyPostPageTransition = useCallback(
    (
      nextPages: readonly string[],
      label?: { readonly page: string; readonly text: string } | undefined,
    ) => {
      setRawPageLabels((prev) => prunePageLabels(prev, nextPages, label))
      setSearch("")
      resetScroll()
      refocusCommandInputIfTouchSafe(inputRef.current, isCoarseRef.current)
    },
    [inputRef, resetScroll, setSearch],
  )

  const prevControlledPagesRef = useRef<readonly string[]>(pages)
  const pendingControlledNavRef = useRef<{
    readonly expectedPages: readonly string[]
    readonly label?:
      { readonly page: string; readonly text: string } | undefined
  } | null>(null)
  const cancelPendingControlledNavRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    return () => {
      cancelPendingControlledNavRef.current?.()
      cancelPendingControlledNavRef.current = null
    }
  }, [])

  useIsomorphicLayoutEffect(() => {
    const prevPages = prevControlledPagesRef.current
    prevControlledPagesRef.current = pages
    if (!isPagesControlled || arePagesEqual(prevPages, pages)) {
      return
    }
    const pending = pendingControlledNavRef.current
    pendingControlledNavRef.current = null
    cancelPendingControlledNavRef.current?.()
    cancelPendingControlledNavRef.current = null
    if (pending !== null && arePagesEqual(pending.expectedPages, pages)) {
      applyPostPageTransition(pages, pending.label)
    }
  }, [applyPostPageTransition, isPagesControlled, pages])

  const commitPageTransition = useCallback(
    (
      next: readonly string[],
      label?: { readonly page: string; readonly text: string } | undefined,
    ) => {
      if (isPagesControlled) {
        cancelPendingControlledNavRef.current?.()
        const pending = { expectedPages: next, label }
        pendingControlledNavRef.current = pending
        onPagesChangeRef.current?.(next)
        cancelPendingControlledNavRef.current = scheduleDoubleAnimationFrame(
          () => {
            if (pendingControlledNavRef.current === pending) {
              pendingControlledNavRef.current = null
              cancelPendingControlledNavRef.current = null
            }
          },
        )
        return
      }
      pagesRef.current = next
      setInternalPages(next)
      onPagesChangeRef.current?.(next)
      applyPostPageTransition(next, label)
    },
    [applyPostPageTransition, isPagesControlled],
  )

  const pushPage = useCallback(
    (page: string, label?: string) => {
      const next = [...pagesRef.current, page]
      commitPageTransition(
        next,
        label !== undefined ? { page, text: label } : undefined,
      )
    },
    [commitPageTransition],
  )

  const popPage = useCallback(() => {
    if (pagesRef.current.length === 0) {
      return
    }
    commitPageTransition(pagesRef.current.slice(0, pagesRef.current.length - 1))
  }, [commitPageTransition])

  const goToPage = useCallback(
    (index: number) => {
      const next =
        index < 0 ? EMPTY_PAGES : pagesRef.current.slice(0, index + 1)
      commitPageTransition(next)
    },
    [commitPageTransition],
  )

  const resetPages = useCallback(() => {
    if (pagesRef.current.length > 0) {
      if (!isPagesControlled) {
        pagesRef.current = EMPTY_PAGES
        setInternalPages(EMPTY_PAGES)
      }
      onPagesChangeRef.current?.(EMPTY_PAGES)
    }
    if (!isPagesControlled) {
      setRawPageLabels((prev) =>
        Object.keys(prev).length > 0 ? EMPTY_PAGE_LABELS : prev,
      )
    }
  }, [isPagesControlled])

  const pagesState = useMemo<AdaptiveCommandPagesState>(
    () => ({
      pages,
      pageLabels,
      activePage,
    }),
    [activePage, pageLabels, pages],
  )

  const pagesActions = useMemo<AdaptiveCommandPagesActions>(
    () => ({
      pushPage,
      popPage,
      goToPage,
      resetPages,
    }),
    [goToPage, popPage, pushPage, resetPages],
  )

  const slice = useMemo<CommandNavigationSlice>(
    () => ({
      search,
      ...pagesState,
      ...pagesActions,
    }),
    [pagesActions, pagesState, search],
  )

  const pagesKey = useMemo(() => JSON.stringify(pages), [pages])

  return { slice, pagesState, pagesActions, pagesRef, pagesKey, isCoarse }
}

type ForwardedCommandProps<ItemValue = string> = Pick<
  CommandPanelProps<ItemValue>,
  | "value"
  | "defaultValue"
  | "onValueChange"
  | "items"
  | "filteredItems"
  | "itemToStringValue"
  | "filter"
  | "shouldFilter"
  | "virtualized"
  | "autoHighlight"
  | "highlightItemOnHover"
  | "loopFocus"
  | "locale"
  | "disabled"
  | "onItemHighlighted"
>

type DialogCommandProps = Omit<
  CommandPanelBodyProps<unknown>,
  | "nav"
  | "surface"
  | "isCoarse"
  | "pageKey"
  | "hasActivePage"
  | "onPopPage"
  | "closeDialog"
  | "children"
>

interface AdaptiveCommandDialogContextValue {
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly pagesKey: string
  readonly hasActivePage: boolean
  readonly popPage: () => void
  readonly isCoarse: boolean
  readonly title: ReactNode
  readonly description: ReactNode
  readonly commandProps: DialogCommandProps
}

const AdaptiveCommandDialogContext =
  createContext<AdaptiveCommandDialogContextValue | null>(null)

const AdaptiveCommandDialogSearchContext =
  createContext<CommandSearchSlice | null>(null)

const AdaptiveCommandPagesContext =
  createContext<AdaptiveCommandPagesState | null>(null)

const AdaptiveCommandPagesActionsContext =
  createContext<AdaptiveCommandPagesActions | null>(null)

export function useCommandPages(): AdaptiveCommandPagesState {
  return useRequiredContext(
    AdaptiveCommandPagesContext,
    "AdaptiveCommandPage sub-components",
    "<AdaptiveCommandDialog>",
  )
}

export function useCommandPagesActions(): AdaptiveCommandPagesActions {
  return useRequiredContext(
    AdaptiveCommandPagesActionsContext,
    "AdaptiveCommandPage sub-components",
    "<AdaptiveCommandDialog>",
  )
}

type CommandOverlaySurface = "dialog" | "drawer" | "sheet"
type CommandOverlayChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
type CommandOverlayContentState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

interface CommandOverlaySurfaceState {
  readonly resolved: ResolvedSurfaceVariant<CommandOverlaySurface>
  readonly surface: CommandOverlaySurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
}

interface CommandOverlayRuntimeContextValue {
  readonly open: boolean
  readonly close: () => void
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly dialogDisablePointerDismissal: boolean
  readonly sheetDisablePointerDismissal: boolean
  readonly handle: AdaptiveOverlaySurfaceHandleLike<unknown> | undefined
  readonly getTriggerProps: UseAdaptiveOverlayResult<"dialog">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"dialog">["getContentProps"]
  readonly getDismissTriggerElement: () => HTMLElement | null
  readonly onOutsideDismissOpenChange: (
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
}

const CommandOverlaySurfaceContext =
  createContext<CommandOverlaySurfaceState | null>(null)
const CommandOverlayRuntimeContext =
  createContext<CommandOverlayRuntimeContextValue | null>(null)

function isCommandOverlaySurface(
  value: string | null | undefined,
): value is CommandOverlaySurface {
  return value === "dialog" || value === "drawer" || value === "sheet"
}

interface AdaptiveCommandDialogOverlayBaseProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly modal?: ResponsiveModalProp<CommandOverlaySurface> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: CommandOverlayChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<DialogPrimitive.Root.Actions | null> | undefined
  readonly handle?: AdaptiveOverlaySurfaceHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly drawerProps?: OverlayDrawerOptions | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

interface AdaptiveCommandDialogOwnProps<
  ItemValue = string,
> extends ForwardedCommandProps<ItemValue> {
  /**
   * Opt-in global keyboard shortcut (e.g. `"mod+k"` or `{ key: "mod+k", ignoreEditable: "contenteditable" }`).
   * Defaults to `undefined` (no global listener attached unless opted in).
   */
  readonly shortcut?: string | CommandShortcutOptions | false | undefined
  /**
   * Accessible dialog title rendered inside an `sr-only` header.
   * Defaults to `"Command Palette"`. Pass `null` to omit the default `sr-only`
   * header when rendering a custom visible header.
   */
  readonly title?: ReactNode | undefined
  /**
   * Accessible dialog description rendered inside an `sr-only` header.
   * Defaults to `"Search for a command to run…"`. Pass `null` to omit.
   */
  readonly description?: ReactNode | undefined
  readonly pages?: readonly string[] | undefined
  readonly defaultPages?: readonly string[] | undefined
  readonly onPagesChange?: ((pages: readonly string[]) => void) | undefined
}

export type AdaptiveCommandDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  ItemValue = string,
> = AdaptiveCommandDialogOverlayBaseProps<Payload> &
  SheetSurfaceOptInProps<
    "dialog",
    OverlaySheetSurfaceAdapter,
    OverlaySheetOptions,
    TBreakpoint
  > &
  AdaptiveCommandDialogOwnProps<ItemValue>

/**
 * Adaptive modal command palette across stock `Dialog` and `Drawer`
 * (`0 B` stock `Sheet` by default; pass `sheetSurface={sheetSurface}` to opt
 * into `"sheet"` adaptation), composing embedded `CommandPanelBody`,
 * deduplicated `keyboard-shortcut-store`, `useInputCapability`,
 * `ResponsivePickerFrame` 3-zone scrolling, and in-place nested sub-pages.
 */
export function AdaptiveCommandDialog<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  ItemValue = string,
>(props: AdaptiveCommandDialogProps<Payload, TBreakpoint, ItemValue>) {
  const {
    open: openProp,
    defaultOpen,
    modal,
    disablePointerDismissal,
    onOpenChange: onOpenChangeProp,
    onOpenChangeComplete,
    actionsRef,
    handle,
    triggerId,
    defaultTriggerId,
    drawerProps,
    sheetSurface,
    sheetProps,
    responsive,
    shortcut,
    title = DEFAULT_COMMAND_DIALOG_TITLE,
    description = DEFAULT_COMMAND_DIALOG_DESCRIPTION,
    pages: pagesProp,
    defaultPages,
    onPagesChange,
    value: valueProp,
    defaultValue = "",
    onValueChange,
    items,
    filteredItems,
    itemToStringValue,
    filter,
    shouldFilter,
    virtualized,
    autoHighlight,
    highlightItemOnHover,
    loopFocus,
    locale,
    disabled,
    onItemHighlighted,
    children,
  } = props

  useSyncHandleSheetSurface(handle, sheetSurface)

  const {
    slice: navSlice,
    pagesState,
    pagesActions,
    pagesRef: navPagesRef,
    pagesKey,
    isCoarse,
  } = useCommandNavigation({
    value: valueProp,
    defaultValue,
    onValueChange,
    pages: pagesProp,
    defaultPages,
    onPagesChange,
  })

  const { popPage: navPopPage, resetPages: navResetPages } = pagesActions
  const { setSearch: navSetSearch, inputRef: navInputRef } = navSlice.search
  const hasActivePage = pagesState.pages.length > 0

  const openRef = useRef<boolean>(openProp ?? defaultOpen ?? false)
  const pendingCloseResetRef = useRef<boolean>(false)
  const defaultValueRef = useRef<string>(defaultValue)
  const onOpenChangeCompleteRef = useRef(onOpenChangeComplete)

  useIsomorphicLayoutEffect(() => {
    defaultValueRef.current = defaultValue
    onOpenChangeCompleteRef.current = onOpenChangeComplete
  }, [defaultValue, onOpenChangeComplete])

  const performCloseReset = useCallback(() => {
    navResetPages()
    navSetSearch(defaultValueRef.current)
  }, [navResetPages, navSetSearch])

  const handleOpenChangeComplete = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen && !openRef.current) {
        pendingCloseResetRef.current = false
        performCloseReset()
      }
      onOpenChangeCompleteRef.current?.(nextOpen)
    },
    [performCloseReset],
  )

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: CommandOverlayChangeEventDetails) => {
      // Ignore Escape dispatched during an active IME composition (CODING_STANDARDS §8).
      if (
        !nextOpen &&
        eventDetails.reason === "escape-key" &&
        typeof KeyboardEvent !== "undefined" &&
        eventDetails.event instanceof KeyboardEvent &&
        (eventDetails.event.isComposing || eventDetails.event.keyCode === 229)
      ) {
        eventDetails.cancel()
        return
      }

      // Intercept non-root Escape / Android close-watcher via details.cancel()
      // (never React e.stopPropagation(), because Base UI useDismiss listens on document).
      if (
        !nextOpen &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "close-watcher") &&
        navPagesRef.current.length > 0
      ) {
        eventDetails.cancel()
        navPopPage()
        return
      }

      onOpenChangeProp?.(nextOpen, eventDetails)
    },
    [navPagesRef, navPopPage, onOpenChangeProp],
  )

  const overlay = useAdaptiveOverlay<"dialog", Payload, TBreakpoint>({
    responsive,
    open: openProp,
    defaultOpen,
    modal,
    onOpenChange: handleDialogOpenChange,
    onOpenChangeComplete: handleOpenChangeComplete,
    actionsRef,
    handle,
    triggerId,
    defaultTriggerId,
    nativeSurface: "dialog",
    allowSheet: sheetSurface !== undefined,
    defaultModal: true,
    componentName: "AdaptiveCommandDialog",
  })

  const wasOpenRef = useRef<boolean>(overlay.open)
  useIsomorphicLayoutEffect(() => {
    const wasOpen = wasOpenRef.current
    wasOpenRef.current = overlay.open
    openRef.current = overlay.open
    if (wasOpen && !overlay.open) {
      pendingCloseResetRef.current = true
    } else if (!wasOpen && overlay.open && pendingCloseResetRef.current) {
      pendingCloseResetRef.current = false
      performCloseReset()
    }
  }, [overlay.open, performCloseReset])

  useCommandShortcut(shortcut, () => {
    overlay.setOpen(!openRef.current)
  })

  const surface: CommandOverlaySurface =
    overlay.surface === "sheet" && sheetSurface !== undefined
      ? "sheet"
      : overlay.surface === "drawer"
        ? "drawer"
        : "dialog"
  const edge = surface === "dialog" ? undefined : overlay.edge

  const snapPointsProps = useOverlayDrawerSnapPoints(
    overlay.hasVerticalDrawer,
    surface,
    edge,
    drawerProps,
    "AdaptiveCommandDialog",
  )

  const fallbackAdaptedDismissal =
    disablePointerDismissal ?? overlay.modal === false
  const drawerDismissal =
    drawerProps?.disablePointerDismissal ?? fallbackAdaptedDismissal
  const sheetDismissal =
    sheetProps?.disablePointerDismissal ?? fallbackAdaptedDismissal
  const dialogDismissal = Boolean(disablePointerDismissal)
  const resolvedTriggerId =
    triggerId !== undefined
      ? triggerId
      : handle !== undefined
        ? overlay.activeTriggerId
        : undefined

  const overlaySurfaceState = useMemo<CommandOverlaySurfaceState>(
    () => ({ resolved: overlay.resolved, surface, edge, modal: overlay.modal }),
    [edge, overlay.modal, overlay.resolved, surface],
  )
  const overlayRuntimeValue = useMemo<CommandOverlayRuntimeContextValue>(
    () => ({
      open: overlay.open,
      close: overlay.close,
      sheetSurface,
      dialogDisablePointerDismissal: dialogDismissal,
      sheetDisablePointerDismissal: sheetDismissal,
      handle: handle as AdaptiveOverlaySurfaceHandleLike<unknown> | undefined,
      getTriggerProps:
        overlay.getTriggerProps as UseAdaptiveOverlayResult<"dialog">["getTriggerProps"],
      getContentProps: overlay.getContentProps,
      getDismissTriggerElement: overlay.getDismissTriggerElement,
      onOutsideDismissOpenChange: overlay.onOutsideDismissOpenChange,
    }),
    [
      dialogDismissal,
      handle,
      overlay.close,
      overlay.getContentProps,
      overlay.getDismissTriggerElement,
      overlay.getTriggerProps,
      overlay.onOutsideDismissOpenChange,
      overlay.open,
      sheetDismissal,
      sheetSurface,
    ],
  )

  const commandProps = useMemo<DialogCommandProps>(
    () => ({
      items: items as CommandPanelItems<unknown> | undefined,
      filteredItems: filteredItems as CommandPanelItems<unknown> | undefined,
      itemToStringValue: itemToStringValue as
        ((item: unknown) => string) | undefined,
      filter,
      shouldFilter,
      virtualized,
      autoHighlight,
      highlightItemOnHover,
      loopFocus,
      locale,
      disabled,
      onItemHighlighted:
        onItemHighlighted as CommandPanelBodyProps<unknown>["onItemHighlighted"],
    }),
    [
      autoHighlight,
      disabled,
      filter,
      filteredItems,
      highlightItemOnHover,
      itemToStringValue,
      items,
      locale,
      loopFocus,
      onItemHighlighted,
      shouldFilter,
      virtualized,
    ],
  )

  const dialogContextValue = useMemo<AdaptiveCommandDialogContextValue>(
    () => ({
      inputRef: navInputRef,
      pagesKey,
      hasActivePage,
      popPage: navPopPage,
      isCoarse,
      title,
      description,
      commandProps,
    }),
    [
      commandProps,
      description,
      hasActivePage,
      isCoarse,
      navInputRef,
      navPopPage,
      pagesKey,
      title,
    ],
  )

  const renderedChildren = resolveOverlayChildren(children, overlay.payload)

  let rootTree: ReactNode
  if (surface === "drawer") {
    rootTree = (
      <drawerSurface.Root
        {...overlay.root}
        {...snapPointsProps}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
        edge={edge}
        swipeDirection={overlay.drawerSwipeDirection}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        disablePointerDismissal={drawerDismissal}
        onOpenChange={
          overlay.root
            .onOpenChange as DrawerPrimitive.Root.Props["onOpenChange"]
        }
        handle={getOverlayPrimitiveHandle(handle, "drawer", () =>
          DrawerPrimitive.createHandle<Payload>(),
        )}
      >
        {renderedChildren}
      </drawerSurface.Root>
    )
  } else if (surface === "sheet" && sheetSurface !== undefined) {
    rootTree = (
      <sheetSurface.Root
        {...overlay.root}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
        disablePointerDismissal={sheetDismissal}
        handle={getOverlayPrimitiveHandle(handle, "sheet", () =>
          DialogPrimitive.createHandle<Payload>(),
        )}
      >
        {renderedChildren}
      </sheetSurface.Root>
    )
  } else {
    rootTree = (
      <Dialog
        {...overlay.root}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
        disablePointerDismissal={dialogDismissal}
        onOpenChange={
          overlay.root
            .onOpenChange as DialogPrimitive.Root.Props["onOpenChange"]
        }
        handle={
          getOverlayPrimitiveHandle(handle, "dialog", () =>
            DialogPrimitive.createHandle<Payload>(),
          ) as DialogPrimitive.Handle<unknown> | undefined
        }
      >
        {renderedChildren}
      </Dialog>
    )
  }

  return (
    <AdaptiveCommandDialogContext value={dialogContextValue}>
      <AdaptiveCommandDialogSearchContext value={navSlice.search}>
        <AdaptiveCommandPagesContext value={pagesState}>
          <AdaptiveCommandPagesActionsContext value={pagesActions}>
            <CommandOverlaySurfaceContext value={overlaySurfaceState}>
              <CommandOverlayRuntimeContext value={overlayRuntimeValue}>
                {rootTree}
              </CommandOverlayRuntimeContext>
            </CommandOverlaySurfaceContext>
          </AdaptiveCommandPagesActionsContext>
        </AdaptiveCommandPagesContext>
      </AdaptiveCommandDialogSearchContext>
    </AdaptiveCommandDialogContext>
  )
}

export interface AdaptiveCommandTriggerProps<Payload = unknown> extends Omit<
  DialogPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: AdaptiveOverlaySurfaceHandleLike<Payload> | undefined
  /** Optional opt-in Sheet adapter for detached triggers; usually inferred from `handle`. */
  readonly sheetSurface?: OverlaySheetSurfaceAdapter | undefined
}

export function AdaptiveCommandTrigger<Payload = unknown>({
  handle,
  sheetSurface: sheetSurfaceProp,
  id,
  payload,
  onClick,
  ref,
  ...props
}: AdaptiveCommandTriggerProps<Payload>) {
  const surfaceContext = use(CommandOverlaySurfaceContext)
  const runtimeContext = use(CommandOverlayRuntimeContext)
  const isDetached = handle !== undefined

  if (!isDetached && (surfaceContext === null || runtimeContext === null)) {
    throw new Error(
      "AdaptiveCommandTrigger must be used within an AdaptiveCommandDialog or provided a handle prop.",
    )
  }

  const {
    surface,
    edge,
    resolvedSheetSurface,
    resolvedId,
    triggerRef,
    triggerOnClick,
  } = useAdaptiveOverlayTrigger<CommandOverlaySurface, Payload>({
    handle,
    id,
    payload,
    onClick: onClick as ComponentProps<"button">["onClick"],
    ref,
    nativeSurface: "dialog",
    isValidSurface: isCommandOverlaySurface,
    contextSurface: surfaceContext?.surface,
    contextEdge: surfaceContext?.edge,
    contextSheetSurface: runtimeContext?.sheetSurface,
    sheetSurface: sheetSurfaceProp,
    runtimeGetTriggerProps: runtimeContext?.getTriggerProps as
      | UseAdaptiveOverlayTriggerOptions<
          CommandOverlaySurface,
          Payload
        >["runtimeGetTriggerProps"]
      | undefined,
  })

  const primitiveHandle = getOverlayPrimitiveHandle(
    handle,
    surface,
    () =>
      surface === "drawer"
        ? DrawerPrimitive.createHandle<Payload>()
        : DialogPrimitive.createHandle<Payload>(),
    isDetached,
  )

  if (surface === "dialog") {
    const NativeTrigger = DialogTrigger as ComponentType<
      Omit<AdaptiveCommandTriggerProps<Payload>, "handle" | "sheetSurface"> & {
        readonly "data-surface": "dialog"
        readonly handle?: unknown
      }
    >
    return (
      <NativeTrigger
        {...props}
        data-surface="dialog"
        ref={triggerRef}
        id={resolvedId}
        handle={primitiveHandle}
        payload={payload}
        onClick={triggerOnClick}
      />
    )
  }

  const SurfaceTrigger = (
    surface === "sheet" && resolvedSheetSurface
      ? resolvedSheetSurface.Trigger
      : drawerSurface.Trigger
  ) as ComponentType<
    Omit<AdaptiveCommandTriggerProps<Payload>, "handle" | "sheetSurface"> & {
      readonly edge?: EdgeDirection | undefined
      readonly handle?: unknown
    }
  >

  return (
    <SurfaceTrigger
      {...props}
      edge={edge}
      ref={triggerRef}
      id={resolvedId}
      handle={primitiveHandle}
      payload={payload}
      onClick={triggerOnClick}
    />
  )
}

export interface AdaptiveCommandDialogContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "render" | "style" | "title"
> {
  /** Corner close-button visibility per **Surface** (`false` by default on `AdaptiveCommandDialogContent`). */
  readonly showCloseButton?:
    OverlayShowCloseButton<CommandOverlaySurface> | undefined
  /** Custom icon rendered inside the corner close button across all **Surfaces**. */
  readonly closeIcon?: ReactNode | undefined
  /** String-only CSS classes forwarded to unmodified host Content primitives (ADR-0002). */
  readonly className?: string | undefined
  /** CSS classes for the adapted **Drawer** and **Sheet** inner layout shell; ignored on `"dialog"`. */
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: CommandOverlayContentState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, CommandOverlayContentState>
    | undefined
  /**
   * Optional override for the `sr-only` accessible dialog title.
   * Pass `null` to suppress the default `sr-only` header when rendering a
   * custom visible header inside `children`.
   */
  readonly title?: ReactNode | undefined
  /** Optional override for the `sr-only` accessible dialog description. Pass `null` to omit. */
  readonly description?: ReactNode | undefined
}

function AdaptiveCommandDialogBody({
  children,
}: {
  readonly children: ReactNode
}) {
  const dialogCtx = useRequiredContext(
    AdaptiveCommandDialogContext,
    "AdaptiveCommandDialogContent",
    "<AdaptiveCommandDialog>",
  )
  const searchSlice = useRequiredContext(
    AdaptiveCommandDialogSearchContext,
    "AdaptiveCommandDialogContent",
    "<AdaptiveCommandDialog>",
  )
  const overlaySurface = useRequiredContext(
    CommandOverlaySurfaceContext,
    "AdaptiveCommandDialogContent",
    "<AdaptiveCommandDialog>",
  )
  const overlayRuntime = useRequiredContext(
    CommandOverlayRuntimeContext,
    "AdaptiveCommandDialogContent",
    "<AdaptiveCommandDialog>",
  )

  return (
    <CommandPanelBody
      {...dialogCtx.commandProps}
      nav={searchSlice}
      surface={overlaySurface.surface}
      isCoarse={dialogCtx.isCoarse}
      pageKey={dialogCtx.pagesKey}
      hasActivePage={dialogCtx.hasActivePage}
      onPopPage={dialogCtx.popPage}
      closeDialog={overlayRuntime.close}
    >
      {children}
    </CommandPanelBody>
  )
}

export function AdaptiveCommandDialogContent({
  ref,
  title: titleProp,
  description: descriptionProp,
  showCloseButton = false,
  closeIcon,
  initialFocus,
  finalFocus,
  className,
  innerClassName,
  style,
  render,
  children,
  ...props
}: AdaptiveCommandDialogContentProps) {
  const dialogCtx = useRequiredContext(
    AdaptiveCommandDialogContext,
    "AdaptiveCommandDialogContent",
    "<AdaptiveCommandDialog>",
  )
  const overlaySurface = useRequiredContext(
    CommandOverlaySurfaceContext,
    "AdaptiveCommandDialogContent",
    "<AdaptiveCommandDialog>",
  )
  const overlayRuntime = useRequiredContext(
    CommandOverlayRuntimeContext,
    "AdaptiveCommandDialogContent",
    "<AdaptiveCommandDialog>",
  )

  const { surface, edge, modal } = overlaySurface
  const contentProps = overlayRuntime.getContentProps({ finalFocus })
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs<HTMLDivElement>(
    contentProps.ref as Ref<HTMLDivElement>,
    popupRef,
    ref,
  )

  useOverlayOutsideDismiss({
    open: overlayRuntime.open && surface === "dialog",
    modal,
    popupRef,
    disablePointerDismissal: overlayRuntime.dialogDisablePointerDismissal,
    onOpenChange: overlayRuntime.onOutsideDismissOpenChange,
    handle: overlayRuntime.handle,
    getTriggerElement: overlayRuntime.getDismissTriggerElement,
  })

  const touchSafeInitialFocus = useTouchSafeInitialFocus(
    dialogCtx.inputRef,
    popupRef,
  )

  const resolvedTitle = titleProp !== undefined ? titleProp : dialogCtx.title
  const resolvedDescription =
    descriptionProp !== undefined ? descriptionProp : dialogCtx.description
  const resolvedShowCloseButton = resolveOverlayShowCloseButton(
    showCloseButton,
    surface,
  )
  const resolvedInitialFocus = initialFocus ?? touchSafeInitialFocus

  const pickerFrame = (
    <ResponsivePickerFrame surface={normalizeSurfaceKind(surface)} edge={edge}>
      <AdaptiveCommandDialogBody>{children}</AdaptiveCommandDialogBody>
    </ResponsivePickerFrame>
  )

  if (surface === "dialog") {
    const hasCustomCloseControl = closeIcon !== undefined
    return (
      <DialogContent
        ref={mergedPopupRef}
        data-surface="dialog"
        data-non-modal={modal !== true ? "" : undefined}
        data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
        showCloseButton={
          hasCustomCloseControl ? false : resolvedShowCloseButton
        }
        initialFocus={resolvedInitialFocus}
        finalFocus={contentProps.finalFocus}
        style={style}
        render={render}
        className={cn(
          "flex max-h-[min(32rem,85dvh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg",
          DIALOG_REDUCED_MOTION_CLASS,
          !hasCustomCloseControl && DIALOG_RTL_CLOSE_FLIP_CLASS,
          className,
        )}
        {...props}
      >
        {resolvedTitle !== null ? (
          <DialogHeader data-surface="dialog" className="sr-only">
            <DialogTitle data-surface="dialog">{resolvedTitle}</DialogTitle>
            {resolvedDescription !== null ? (
              <DialogDescription data-surface="dialog">
                {resolvedDescription}
              </DialogDescription>
            ) : null}
          </DialogHeader>
        ) : null}
        {pickerFrame}
        {hasCustomCloseControl && resolvedShowCloseButton ? (
          <DialogClose
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className={DIALOG_CLOSE_BUTTON_CLASS}
              />
            }
          >
            <span aria-hidden="true" className="contents">
              {closeIcon}
            </span>
            <span className="sr-only">Close</span>
          </DialogClose>
        ) : null}
      </DialogContent>
    )
  }

  const adaptedProps = {
    ref: mergedPopupRef,
    open: overlayRuntime.open,
    showCloseButton: resolvedShowCloseButton,
    closeIcon,
    initialFocus: resolvedInitialFocus,
    finalFocus: contentProps.finalFocus,
    "data-adaptive-swapped": contentProps["data-adaptive-swapped"],
    componentName: "AdaptiveCommandDialog",
    innerDataSlot: "adaptive-command-dialog-inner",
    padUnstructured: true,
    innerClassName: cn("gap-0", innerClassName),
  }

  if (surface === "sheet" && overlayRuntime.sheetSurface !== undefined) {
    const { sheetSurface: activeSheet } = overlayRuntime
    return (
      <activeSheet.Content
        {...(props as OverlaySheetSurfaceContentProps)}
        {...adaptedProps}
        edge={edge ?? "right"}
        modal={modal}
        disablePointerDismissal={overlayRuntime.sheetDisablePointerDismissal}
        onOutsideDismissOpenChange={overlayRuntime.onOutsideDismissOpenChange}
        outsideDismissHandle={overlayRuntime.handle}
        getDismissTriggerElement={overlayRuntime.getDismissTriggerElement}
        className={className}
        render={render as OverlaySurfaceRenderProp | undefined}
      >
        {resolvedTitle !== null ? (
          <activeSheet.Header edge={edge} className="sr-only">
            <activeSheet.Title edge={edge}>{resolvedTitle}</activeSheet.Title>
            {resolvedDescription !== null ? (
              <activeSheet.Description edge={edge}>
                {resolvedDescription}
              </activeSheet.Description>
            ) : null}
          </activeSheet.Header>
        ) : null}
        {pickerFrame}
      </activeSheet.Content>
    )
  }

  return (
    <drawerSurface.Content
      {...(props as DrawerSurfaceContentProps)}
      {...adaptedProps}
      edge={edge ?? "bottom"}
      className={cn(
        "data-[edge=bottom]:max-h-[85dvh] data-[edge=top]:max-h-[85dvh]",
        className,
      )}
      style={style as DrawerSurfaceContentProps["style"]}
      render={render as DrawerSurfaceContentProps["render"]}
    >
      {resolvedTitle !== null ? (
        <drawerSurface.Header edge={edge} className="sr-only">
          <drawerSurface.Title edge={edge}>{resolvedTitle}</drawerSurface.Title>
          {resolvedDescription !== null ? (
            <drawerSurface.Description edge={edge}>
              {resolvedDescription}
            </drawerSurface.Description>
          ) : null}
        </drawerSurface.Header>
      ) : null}
      {pickerFrame}
    </drawerSurface.Content>
  )
}

export interface AdaptiveCommandPageProps {
  /**
   * Sub-page identifier. Omit (or pass `undefined`) for the root page rendered
   * when `pages.length === 0`.
   */
  readonly page?: string | undefined
  readonly children?: ReactNode | undefined
}

export function AdaptiveCommandPage({
  page,
  children,
}: AdaptiveCommandPageProps) {
  const pagesState = useCommandPages()

  if (page === undefined) {
    return pagesState.activePage === undefined ? <>{children}</> : null
  }

  return pagesState.activePage === page ? <>{children}</> : null
}

export interface AdaptiveCommandPageTriggerProps extends Omit<
  CommandPanelItemProps<string>,
  "closeOnSelect"
> {
  readonly page: string
  readonly pageLabel?: string | undefined
}

export const AdaptiveCommandPageTrigger = memo(
  function AdaptiveCommandPageTrigger({
    page,
    pageLabel,
    onSelect,
    children,
    ...props
  }: AdaptiveCommandPageTriggerProps) {
    const actions = useCommandPagesActions()

    const handleSelect = useCallback(
      (selectedValue: string) => {
        onSelect?.(selectedValue)
        actions.pushPage(page, pageLabel)
      },
      [actions, onSelect, page, pageLabel],
    )

    return (
      <CommandPanelItem
        data-slot="adaptive-command-dialog-page-trigger"
        closeOnSelect={false}
        onSelect={handleSelect}
        {...props}
      >
        {children}
        {CHEVRON_RIGHT_TRIGGER_ICON}
      </CommandPanelItem>
    )
  },
)

export interface AdaptiveCommandBreadcrumbProps extends ComponentProps<
  typeof Breadcrumb
> {
  readonly backLabel?: string | undefined
  readonly getPageLabel?: ((page: string) => ReactNode) | undefined
}

export function AdaptiveCommandBreadcrumb({
  backLabel = "Back",
  getPageLabel,
  "aria-label": ariaLabel,
  className,
  ...props
}: AdaptiveCommandBreadcrumbProps) {
  const dialogSurface = useRequiredContext(
    CommandOverlaySurfaceContext,
    "AdaptiveCommandBreadcrumb",
    "<AdaptiveCommandDialog>",
  )
  const pagesState = useCommandPages()
  const actions = useCommandPagesActions()

  if (pagesState.pages.length === 0) {
    return null
  }

  return (
    <Breadcrumb
      data-slot="adaptive-command-dialog-breadcrumb"
      data-picker-zone="header"
      data-base-ui-swipe-ignore="x"
      aria-label={ariaLabel ?? "Command breadcrumb"}
      className={cn(
        "flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-2 py-1 text-xs",
        className,
      )}
      {...props}
    >
      <Button
        type="button"
        variant="ghost"
        size="xs"
        data-slot="adaptive-command-dialog-breadcrumb-back"
        data-surface={dialogSurface.surface}
        onClick={() => {
          actions.popPage()
        }}
        className="shrink-0 any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11 data-[surface=drawer]:min-h-11 data-[surface=drawer]:min-w-11 data-[surface=sheet]:min-h-11 data-[surface=sheet]:min-w-11"
      >
        {CHEVRON_LEFT_ICON}
        <span>{backLabel}</span>
      </Button>
      <BreadcrumbList className="min-w-0 flex-nowrap gap-1 text-xs">
        {pagesState.pages.map((pageId, index) => {
          const isCurrent = index === pagesState.pages.length - 1
          const storedPageLabel = Object.hasOwn(pagesState.pageLabels, pageId)
            ? pagesState.pageLabels[pageId]
            : undefined
          const label = getPageLabel?.(pageId) ?? storedPageLabel ?? pageId

          return (
            <Fragment key={`${pageId}-${index}`}>
              <BreadcrumbSeparator className="shrink-0 opacity-50 rtl:[&>svg]:rotate-180" />
              <BreadcrumbItem className="shrink-0">
                {isCurrent ? (
                  <BreadcrumbPage
                    data-slot="adaptive-command-dialog-breadcrumb-current"
                    className="px-1 font-medium"
                  >
                    {label}
                  </BreadcrumbPage>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    data-slot="adaptive-command-dialog-breadcrumb-segment"
                    data-surface={dialogSurface.surface}
                    onClick={() => {
                      actions.goToPage(index)
                    }}
                    className="any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11 data-[surface=drawer]:min-h-11 data-[surface=drawer]:min-w-11 data-[surface=sheet]:min-h-11 data-[surface=sheet]:min-w-11"
                  >
                    {label}
                  </Button>
                )}
              </BreadcrumbItem>
            </Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
