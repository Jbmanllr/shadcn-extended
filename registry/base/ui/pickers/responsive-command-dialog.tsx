"use client"

import {
  createContext,
  Fragment,
  useCallback,
  useEffect,
  useEffectEvent,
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
  ResponsiveCommandBody,
  ResponsiveCommandItem,
  useCommandSearch,
  type CommandSearchSlice,
  type ResponsiveCommandBodyProps,
  type ResponsiveCommandItemProps,
  type ResponsiveCommandItems,
  type ResponsiveCommandProps,
  type UseCommandSearchOptions,
} from "@/components/ui/responsive-command"
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
  type ResponsiveDialogChangeEventDetails,
  type ResponsiveDialogContentProps,
  type ResponsiveDialogProps,
  type ResponsiveDialogSurface,
  type ResponsiveDialogTriggerProps,
} from "@/components/ui/responsive-dialog"
import {
  useResponsiveOverlay,
  useResponsiveOverlayActions,
  useResponsiveOverlaySurface,
} from "@/components/ui/responsive-overlay"
import {
  ResponsivePickerFrame,
  useTouchSafeInitialFocus,
} from "@/components/ui/responsive-picker-frame"
import { useInputCapability } from "@/hooks/use-input-capability"
import {
  useCommandShortcut,
  type CommandShortcutOptions,
} from "@/lib/keyboard-shortcut-store"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
} from "@/lib/react-utils"
import {
  getResolvedSurfaceEdge,
  normalizeSurfaceKind,
  type Breakpoint,
} from "@/lib/responsive-engine"

const DEFAULT_COMMAND_DIALOG_TITLE = "Command Palette"
const DEFAULT_COMMAND_DIALOG_DESCRIPTION = "Search for a command to run..."

const EMPTY_PAGES: readonly string[] = Object.freeze([])
const EMPTY_PAGE_LABELS: Readonly<Record<string, string>> = Object.freeze({})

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
  const next: Record<string, string> = {}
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
    next[addedLabel.page] !== addedLabel.text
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

export interface ResponsiveCommandPagesState {
  readonly pages: readonly string[]
  readonly pageLabels: Readonly<Record<string, string>>
  readonly activePage: string | undefined
}

export interface ResponsiveCommandPagesActions {
  readonly pushPage: (page: string, label?: string) => void
  readonly popPage: () => void
  readonly goToPage: (index: number) => void
  readonly resetPages: () => void
}

export interface CommandNavigationSlice
  extends ResponsiveCommandPagesState, ResponsiveCommandPagesActions {
  readonly search: CommandSearchSlice
}

export interface CommandNavigationController {
  readonly slice: CommandNavigationSlice
  readonly pagesState: ResponsiveCommandPagesState
  readonly pagesActions: ResponsiveCommandPagesActions
  readonly pagesRef: RefObject<readonly string[]>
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
  const [pageLabels, setPageLabels] = useState<
    Readonly<Record<string, string>>
  >(() => EMPTY_PAGE_LABELS)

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
      setPageLabels((prev) => prunePageLabels(prev, nextPages, label))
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

  useIsomorphicLayoutEffect(() => {
    const prevPages = prevControlledPagesRef.current
    prevControlledPagesRef.current = pages
    if (!isPagesControlled || arePagesEqual(prevPages, pages)) {
      return
    }
    const pending = pendingControlledNavRef.current
    pendingControlledNavRef.current = null
    if (pending !== null && arePagesEqual(pending.expectedPages, pages)) {
      applyPostPageTransition(pages, pending.label)
    } else {
      setPageLabels((prev) => prunePageLabels(prev, pages))
    }
  }, [applyPostPageTransition, isPagesControlled, pages])

  const commitPageTransition = useCallback(
    (
      next: readonly string[],
      label?: { readonly page: string; readonly text: string } | undefined,
    ) => {
      if (isPagesControlled) {
        const pending = { expectedPages: next, label }
        pendingControlledNavRef.current = pending
        onPagesChangeRef.current?.(next)
        queueMicrotask(() => {
          if (pendingControlledNavRef.current === pending) {
            pendingControlledNavRef.current = null
          }
        })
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
      setPageLabels((prev) =>
        Object.keys(prev).length > 0 ? EMPTY_PAGE_LABELS : prev,
      )
    }
  }, [isPagesControlled])

  const pagesState = useMemo<ResponsiveCommandPagesState>(
    () => ({
      pages,
      pageLabels,
      activePage,
    }),
    [activePage, pageLabels, pages],
  )

  const pagesActions = useMemo<ResponsiveCommandPagesActions>(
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

  return { slice, pagesState, pagesActions, pagesRef, isCoarse }
}

type ForwardedCommandProps<ItemValue = string> = Pick<
  ResponsiveCommandProps<ItemValue>,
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
  ResponsiveCommandBodyProps<unknown>,
  | "nav"
  | "surface"
  | "isCoarse"
  | "pageKey"
  | "hasActivePage"
  | "onPopPage"
  | "closeDialog"
  | "children"
>

interface ResponsiveCommandDialogContextValue {
  readonly nav: CommandNavigationSlice
  readonly pagesKey: string
  readonly isCoarse: boolean
  readonly title: ReactNode
  readonly description: ReactNode
  readonly commandProps: DialogCommandProps
}

const ResponsiveCommandDialogContext =
  createContext<ResponsiveCommandDialogContextValue | null>(null)

const ResponsiveCommandPagesContext =
  createContext<ResponsiveCommandPagesState | null>(null)

const ResponsiveCommandPagesActionsContext =
  createContext<ResponsiveCommandPagesActions | null>(null)

export function useCommandPages(): ResponsiveCommandPagesState {
  return useRequiredContext(
    ResponsiveCommandPagesContext,
    "ResponsiveCommandPage sub-components",
    "<ResponsiveCommandDialog>",
  )
}

export function useCommandPagesActions(): ResponsiveCommandPagesActions {
  return useRequiredContext(
    ResponsiveCommandPagesActionsContext,
    "ResponsiveCommandPage sub-components",
    "<ResponsiveCommandDialog>",
  )
}

export interface ResponsiveCommandDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  ItemValue = string,
>
  extends
    ResponsiveDialogProps<Payload, TBreakpoint>,
    ForwardedCommandProps<ItemValue> {
  /**
   * Opt-in global keyboard shortcut (e.g. `"mod+k"` or `{ key: "mod+k", ignoreEditable: "contenteditable" }`).
   * Defaults to `undefined` (no global listener attached unless opted in).
   */
  readonly shortcut?: string | CommandShortcutOptions | false | undefined
  /**
   * Accessible dialog title rendered inside an `sr-only` header.
   * Defaults to `"Command Palette"`. Pass `null` to omit the default `sr-only`
   * header when rendering a custom visible `ResponsiveDialogHeader`.
   */
  readonly title?: ReactNode | undefined
  /**
   * Accessible dialog description rendered inside an `sr-only` header.
   * Defaults to `"Search for a command to run..."`. Pass `null` to omit.
   */
  readonly description?: ReactNode | undefined
  readonly pages?: readonly string[] | undefined
  readonly defaultPages?: readonly string[] | undefined
  readonly onPagesChange?: ((pages: readonly string[]) => void) | undefined
}

interface ResponsiveCommandDialogBridgeProps {
  readonly shortcut: ResponsiveCommandDialogProps["shortcut"]
  readonly defaultValue: string
  readonly resetPages: () => void
  readonly setSearch: (next: string) => void
}

function ResponsiveCommandDialogBridge({
  shortcut,
  defaultValue,
  resetPages,
  setSearch,
}: ResponsiveCommandDialogBridgeProps) {
  const overlay = useResponsiveOverlay<ResponsiveDialogSurface>()
  const wasOpenRef = useRef<boolean>(overlay.state.open)

  const handleCloseReset = useEffectEvent(() => {
    resetPages()
    setSearch(defaultValue)
  })

  useEffect(() => {
    const wasOpen = wasOpenRef.current
    wasOpenRef.current = overlay.state.open
    if (wasOpen && !overlay.state.open) {
      handleCloseReset()
    }
  }, [overlay.state.open])

  useCommandShortcut(shortcut, () => {
    overlay.actions.setOpen(!overlay.state.open)
  })

  return null
}

/**
 * 3-way modal command palette composing Tier 1 `ResponsiveDialog`
 * (`"dialog" | "drawer" | "sheet"`), embedded `ResponsiveCommandBody`,
 * deduplicated `keyboard-shortcut-store`, `useInputCapability`,
 * `ResponsivePickerFrame` 3-zone scrolling, and in-place nested sub-pages.
 */
export function ResponsiveCommandDialog<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  ItemValue = string,
>({
  responsive,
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
  sheetProps,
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
}: ResponsiveCommandDialogProps<Payload, TBreakpoint, ItemValue>) {
  const {
    slice: navSlice,
    pagesState,
    pagesActions,
    pagesRef: navPagesRef,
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
  const { setSearch: navSetSearch } = navSlice.search
  const pagesKey = pagesState.pages.join("\0")

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ResponsiveDialogChangeEventDetails) => {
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
      items: items as ResponsiveCommandItems<unknown> | undefined,
      filteredItems: filteredItems as
        ResponsiveCommandItems<unknown> | undefined,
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
        onItemHighlighted as ResponsiveCommandBodyProps<unknown>["onItemHighlighted"],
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

  const dialogContextValue = useMemo<ResponsiveCommandDialogContextValue>(
    () => ({
      nav: navSlice,
      pagesKey,
      isCoarse,
      title,
      description,
      commandProps,
    }),
    [commandProps, description, isCoarse, navSlice, pagesKey, title],
  )

  const bridgeElement = (
    <ResponsiveCommandDialogBridge
      shortcut={shortcut}
      defaultValue={defaultValue}
      resetPages={navResetPages}
      setSearch={navSetSearch}
    />
  )

  const dialogChildren: ResponsiveDialogProps<
    Payload,
    TBreakpoint
  >["children"] =
    typeof children === "function" ? (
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

  return (
    <ResponsiveCommandDialogContext value={dialogContextValue}>
      <ResponsiveCommandPagesContext value={pagesState}>
        <ResponsiveCommandPagesActionsContext value={pagesActions}>
          <ResponsiveDialog
            responsive={responsive}
            open={openProp}
            defaultOpen={defaultOpen}
            modal={modal}
            disablePointerDismissal={disablePointerDismissal}
            onOpenChange={handleDialogOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={actionsRef}
            handle={handle}
            triggerId={triggerId}
            defaultTriggerId={defaultTriggerId}
            drawerProps={drawerProps}
            sheetProps={sheetProps}
          >
            {dialogChildren}
          </ResponsiveDialog>
        </ResponsiveCommandPagesActionsContext>
      </ResponsiveCommandPagesContext>
    </ResponsiveCommandDialogContext>
  )
}

export type ResponsiveCommandTriggerProps<Payload = unknown> =
  ResponsiveDialogTriggerProps<Payload>

export const ResponsiveCommandTrigger = ResponsiveDialogTrigger

export interface ResponsiveCommandDialogContentProps extends Omit<
  ResponsiveDialogContentProps,
  "title"
> {
  /**
   * Optional override for the `sr-only` accessible dialog title.
   * Pass `null` to suppress the default `sr-only` header when rendering a
   * custom visible `ResponsiveDialogHeader` inside `children`.
   */
  readonly title?: ReactNode | undefined
  /** Optional override for the `sr-only` accessible dialog description. Pass `null` to omit. */
  readonly description?: ReactNode | undefined
}

export function ResponsiveCommandDialogContent({
  ref,
  title: titleProp,
  description: descriptionProp,
  showCloseButton = false,
  initialFocus,
  className,
  innerClassName,
  children,
  ...props
}: ResponsiveCommandDialogContentProps) {
  const dialogCtx = useRequiredContext(
    ResponsiveCommandDialogContext,
    "ResponsiveCommandDialogContent",
    "<ResponsiveCommandDialog>",
  )

  const overlaySurface = useResponsiveOverlaySurface<ResponsiveDialogSurface>()
  const overlayActions = useResponsiveOverlayActions()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs(popupRef, ref)

  const touchSafeInitialFocus = useTouchSafeInitialFocus(
    dialogCtx.nav.search.inputRef,
    popupRef,
  )

  const resolvedTitle = titleProp !== undefined ? titleProp : dialogCtx.title
  const resolvedDescription =
    descriptionProp !== undefined ? descriptionProp : dialogCtx.description

  return (
    <ResponsiveDialogContent
      ref={mergedPopupRef}
      showCloseButton={showCloseButton}
      initialFocus={initialFocus ?? touchSafeInitialFocus}
      innerClassName={cn(
        overlaySurface.surface !== "dialog" && "gap-0",
        innerClassName,
      )}
      className={cn(
        overlaySurface.surface === "dialog" &&
          "flex max-h-[min(32rem,85dvh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg",
        overlaySurface.surface === "drawer" &&
          "data-[edge=bottom]:max-h-[85dvh]",
        className,
      )}
      {...props}
    >
      {resolvedTitle !== null ? (
        <ResponsiveDialogHeader className="sr-only">
          <ResponsiveDialogTitle>{resolvedTitle}</ResponsiveDialogTitle>
          {resolvedDescription !== null ? (
            <ResponsiveDialogDescription>
              {resolvedDescription}
            </ResponsiveDialogDescription>
          ) : null}
        </ResponsiveDialogHeader>
      ) : null}
      <ResponsivePickerFrame
        surface={normalizeSurfaceKind(overlaySurface.surface)}
        edge={getResolvedSurfaceEdge(overlaySurface.resolved)}
      >
        <ResponsiveCommandBody
          {...dialogCtx.commandProps}
          nav={dialogCtx.nav.search}
          surface={overlaySurface.surface}
          isCoarse={dialogCtx.isCoarse}
          pageKey={dialogCtx.pagesKey}
          hasActivePage={dialogCtx.nav.pages.length > 0}
          onPopPage={dialogCtx.nav.popPage}
          closeDialog={overlayActions.actions.close}
        >
          {children}
        </ResponsiveCommandBody>
      </ResponsivePickerFrame>
    </ResponsiveDialogContent>
  )
}

export interface ResponsiveCommandPageProps {
  /**
   * Sub-page identifier. Omit (or pass `undefined`) for the root page rendered
   * when `pages.length === 0`.
   */
  readonly page?: string | undefined
  readonly children?: ReactNode | undefined
}

export function ResponsiveCommandPage({
  page,
  children,
}: ResponsiveCommandPageProps) {
  const pagesState = useCommandPages()

  if (page === undefined) {
    return pagesState.activePage === undefined ? <>{children}</> : null
  }

  return pagesState.activePage === page ? <>{children}</> : null
}

export interface ResponsiveCommandPageTriggerProps extends Omit<
  ResponsiveCommandItemProps<string>,
  "closeOnSelect"
> {
  readonly page: string
  readonly pageLabel?: string | undefined
}

export function ResponsiveCommandPageTrigger({
  page,
  pageLabel,
  onSelect,
  children,
  ...props
}: ResponsiveCommandPageTriggerProps) {
  const actions = useCommandPagesActions()

  return (
    <ResponsiveCommandItem
      data-slot="responsive-command-page-trigger"
      closeOnSelect={false}
      onSelect={(selectedValue) => {
        onSelect?.(selectedValue)
        actions.pushPage(page, pageLabel)
      }}
      {...props}
    >
      {children}
      {CHEVRON_RIGHT_TRIGGER_ICON}
    </ResponsiveCommandItem>
  )
}

export interface ResponsiveCommandBreadcrumbProps extends ComponentProps<
  typeof Breadcrumb
> {
  readonly backLabel?: string | undefined
  readonly getPageLabel?: ((page: string) => ReactNode) | undefined
}

export function ResponsiveCommandBreadcrumb({
  backLabel = "Back",
  getPageLabel,
  "aria-label": ariaLabel,
  className,
  ...props
}: ResponsiveCommandBreadcrumbProps) {
  const overlaySurface = useResponsiveOverlaySurface<ResponsiveDialogSurface>()
  const pagesState = useCommandPages()
  const actions = useCommandPagesActions()

  if (pagesState.pages.length === 0) {
    return null
  }

  return (
    <Breadcrumb
      data-slot="responsive-command-breadcrumb"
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
        data-slot="responsive-command-breadcrumb-back"
        data-surface={overlaySurface.surface}
        onClick={() => {
          actions.popPage()
        }}
        className="shrink-0 any-pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11"
      >
        {CHEVRON_LEFT_ICON}
        <span>{backLabel}</span>
      </Button>
      <BreadcrumbList className="min-w-0 flex-nowrap gap-1 text-xs">
        {pagesState.pages.map((pageId, index) => {
          const isCurrent = index === pagesState.pages.length - 1
          const label =
            getPageLabel?.(pageId) ?? pagesState.pageLabels[pageId] ?? pageId

          return (
            <Fragment key={`${pageId}-${index}`}>
              <BreadcrumbSeparator className="shrink-0 opacity-50 rtl:[&>svg]:rotate-180" />
              <BreadcrumbItem className="shrink-0">
                {isCurrent ? (
                  <BreadcrumbPage
                    data-slot="responsive-command-breadcrumb-current"
                    className="px-1 font-medium"
                  >
                    {label}
                  </BreadcrumbPage>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    data-slot="responsive-command-breadcrumb-segment"
                    data-surface={overlaySurface.surface}
                    onClick={() => {
                      actions.goToPage(index)
                    }}
                    className="any-pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11"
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
