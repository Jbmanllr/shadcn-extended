"use client"

import {
  createContext,
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react"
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
  AdaptiveDialog,
  AdaptiveDialogContent,
  AdaptiveDialogDescription,
  AdaptiveDialogHeader,
  AdaptiveDialogTitle,
  AdaptiveDialogTrigger,
  useAdaptiveDialogActions,
  useAdaptiveDialogOpen,
  useAdaptiveDialogSurface,
  type AdaptiveDialogChangeEventDetails,
  type AdaptiveDialogContentProps,
  type AdaptiveDialogProps,
  type AdaptiveDialogSheetProps,
  type AdaptiveDialogTriggerProps,
} from "@/components/ui/adaptive-dialog"
import {
  ResponsivePickerFrame,
  useTouchSafeInitialFocus,
} from "@/components/ui/responsive-picker-frame"
import { useInputCapability } from "@/hooks/use-input-capability"
import {
  useCommandShortcut,
  type CommandShortcutOptions,
} from "@/lib/keyboard-shortcut-store"
import type {
  OverlaySheetSurfaceAdapter,
  SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
} from "@/lib/react-utils"
import { normalizeSurfaceKind, type Breakpoint } from "@/lib/responsive-engine"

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
   * header when rendering a custom visible `AdaptiveDialogHeader`.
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
> = AdaptiveDialogProps<Payload, TBreakpoint> &
  AdaptiveCommandDialogOwnProps<ItemValue>

interface AdaptiveCommandDialogBridgeProps {
  readonly shortcut: AdaptiveCommandDialogProps["shortcut"]
  readonly openRef: RefObject<boolean>
  readonly pendingCloseResetRef: RefObject<boolean>
  readonly onFlushPendingCloseReset: () => void
}

function AdaptiveCommandDialogBridge({
  shortcut,
  openRef,
  pendingCloseResetRef,
  onFlushPendingCloseReset,
}: AdaptiveCommandDialogBridgeProps) {
  const isOpen = useAdaptiveDialogOpen()
  const dialogActions = useAdaptiveDialogActions()
  const wasOpenRef = useRef<boolean>(isOpen)

  useIsomorphicLayoutEffect(() => {
    const wasOpen = wasOpenRef.current
    wasOpenRef.current = isOpen
    openRef.current = isOpen
    if (wasOpen && !isOpen) {
      pendingCloseResetRef.current = true
    } else if (!wasOpen && isOpen && pendingCloseResetRef.current) {
      pendingCloseResetRef.current = false
      onFlushPendingCloseReset()
    }
  }, [isOpen, onFlushPendingCloseReset, openRef, pendingCloseResetRef])

  useCommandShortcut(shortcut, () => {
    dialogActions.setOpen(!openRef.current)
  })

  return null
}

/**
 * Adaptive modal command palette composing Tier 1 `AdaptiveDialog`
 * (`"dialog" | "drawer"` with `0 B` stock `Sheet` by default; pass
 * `sheetSurface={sheetSurface}` to opt into `"sheet"` adaptation), embedded
 * `CommandPanelBody`, deduplicated `keyboard-shortcut-store`,
 * `useInputCapability`, `ResponsivePickerFrame` 3-zone scrolling, and in-place
 * nested sub-pages.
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

  const surfaceOptInProps: SheetSurfaceOptInProps<
    "dialog",
    OverlaySheetSurfaceAdapter,
    AdaptiveDialogSheetProps,
    TBreakpoint
  > =
    props.sheetSurface !== undefined
      ? {
          sheetSurface: props.sheetSurface,
          responsive: props.responsive,
          sheetProps: props.sheetProps,
        }
      : {
          sheetSurface: undefined,
          responsive: props.responsive,
        }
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
    (nextOpen: boolean, eventDetails: AdaptiveDialogChangeEventDetails) => {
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

  const dialogChildren = useMemo<
    AdaptiveDialogProps<Payload, TBreakpoint>["children"]
  >(() => {
    const bridgeElement = (
      <AdaptiveCommandDialogBridge
        shortcut={shortcut}
        openRef={openRef}
        pendingCloseResetRef={pendingCloseResetRef}
        onFlushPendingCloseReset={performCloseReset}
      />
    )
    return typeof children === "function" ? (
      (renderProps) => (
        <>
          {bridgeElement}
          {children(renderProps)}
        </>
      )
    ) : (
      <>
        {bridgeElement}
        {children}
      </>
    )
  }, [children, performCloseReset, shortcut])

  return (
    <AdaptiveCommandDialogContext value={dialogContextValue}>
      <AdaptiveCommandDialogSearchContext value={navSlice.search}>
        <AdaptiveCommandPagesContext value={pagesState}>
          <AdaptiveCommandPagesActionsContext value={pagesActions}>
            <AdaptiveDialog
              {...surfaceOptInProps}
              open={openProp}
              defaultOpen={defaultOpen}
              modal={modal}
              disablePointerDismissal={disablePointerDismissal}
              onOpenChange={handleDialogOpenChange}
              onOpenChangeComplete={handleOpenChangeComplete}
              actionsRef={actionsRef}
              handle={handle}
              triggerId={triggerId}
              defaultTriggerId={defaultTriggerId}
              drawerProps={drawerProps}
            >
              {dialogChildren}
            </AdaptiveDialog>
          </AdaptiveCommandPagesActionsContext>
        </AdaptiveCommandPagesContext>
      </AdaptiveCommandDialogSearchContext>
    </AdaptiveCommandDialogContext>
  )
}

export type AdaptiveCommandTriggerProps<Payload = unknown> =
  AdaptiveDialogTriggerProps<Payload>

export const AdaptiveCommandTrigger = AdaptiveDialogTrigger

export interface AdaptiveCommandDialogContentProps extends Omit<
  AdaptiveDialogContentProps,
  "title"
> {
  /**
   * Optional override for the `sr-only` accessible dialog title.
   * Pass `null` to suppress the default `sr-only` header when rendering a
   * custom visible `AdaptiveDialogHeader` inside `children`.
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
  const dialogSurface = useAdaptiveDialogSurface()
  const dialogActions = useAdaptiveDialogActions()

  return (
    <CommandPanelBody
      {...dialogCtx.commandProps}
      nav={searchSlice}
      surface={dialogSurface.surface}
      isCoarse={dialogCtx.isCoarse}
      pageKey={dialogCtx.pagesKey}
      hasActivePage={dialogCtx.hasActivePage}
      onPopPage={dialogCtx.popPage}
      closeDialog={dialogActions.close}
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
  initialFocus,
  className,
  innerClassName,
  children,
  ...props
}: AdaptiveCommandDialogContentProps) {
  const dialogCtx = useRequiredContext(
    AdaptiveCommandDialogContext,
    "AdaptiveCommandDialogContent",
    "<AdaptiveCommandDialog>",
  )

  const dialogSurface = useAdaptiveDialogSurface()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs(popupRef, ref)

  const touchSafeInitialFocus = useTouchSafeInitialFocus(
    dialogCtx.inputRef,
    popupRef,
  )

  const resolvedTitle = titleProp !== undefined ? titleProp : dialogCtx.title
  const resolvedDescription =
    descriptionProp !== undefined ? descriptionProp : dialogCtx.description

  return (
    <AdaptiveDialogContent
      ref={mergedPopupRef}
      showCloseButton={showCloseButton}
      initialFocus={initialFocus ?? touchSafeInitialFocus}
      innerClassName={cn(
        dialogSurface.surface !== "dialog" && "gap-0",
        innerClassName,
      )}
      className={cn(
        dialogSurface.surface === "dialog" &&
          "flex max-h-[min(32rem,85dvh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg",
        dialogSurface.surface === "drawer" &&
          "data-[edge=bottom]:max-h-[85dvh] data-[edge=top]:max-h-[85dvh]",
        className,
      )}
      {...props}
    >
      {resolvedTitle !== null ? (
        <AdaptiveDialogHeader className="sr-only">
          <AdaptiveDialogTitle>{resolvedTitle}</AdaptiveDialogTitle>
          {resolvedDescription !== null ? (
            <AdaptiveDialogDescription>
              {resolvedDescription}
            </AdaptiveDialogDescription>
          ) : null}
        </AdaptiveDialogHeader>
      ) : null}
      <ResponsivePickerFrame
        surface={normalizeSurfaceKind(dialogSurface.surface)}
        edge={dialogSurface.edge}
      >
        <AdaptiveCommandDialogBody>{children}</AdaptiveCommandDialogBody>
      </ResponsivePickerFrame>
    </AdaptiveDialogContent>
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
  const dialogSurface = useAdaptiveDialogSurface()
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
