"use client"

import {
  createContext,
  Fragment,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react"
import { Autocomplete } from "@base-ui/react/autocomplete"
import { cn } from "cn"
import { ChevronLeftIcon, ChevronRightIcon, SearchIcon } from "lucide-react"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import {
  ResponsiveCommand,
  ResponsiveCommandBody,
  useCommandActions,
  useCommandFilter,
  useCommandMeta,
  useCommandNavigation,
  useCommandPages,
  useResponsiveCommand,
  type CommandNavigationSlice,
  type ResponsiveCommandActions,
  type ResponsiveCommandContextValue,
  type ResponsiveCommandFilter,
  type ResponsiveCommandMeta,
  type ResponsiveCommandProps,
  type ResponsiveCommandState,
  type ResponsiveCommandSurface,
} from "@/components/ui/responsive-command-core"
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
  createOverlayChangeEventDetails,
  extractPlainText,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
} from "@/components/ui/responsive-overlay"
import {
  PICKER_FOOTER_CLASS,
  PICKER_SCROLL_BODY_CLASS,
  ResponsivePickerFrame,
  useTouchSafeInitialFocus,
} from "@/components/ui/responsive-picker-frame"
import {
  useCommandShortcut,
  type CommandShortcutOptions,
} from "@/lib/keyboard-shortcut-store"
import {
  getResolvedSurfaceEdge,
  normalizeSurfaceKind,
  type Breakpoint,
} from "@/lib/responsive-engine"

const DEFAULT_COMMAND_DIALOG_TITLE = "Command Palette"
const DEFAULT_COMMAND_DIALOG_DESCRIPTION = "Search for a command to run..."

const COMMAND_INPUT_ELEMENT = <InputGroupInput />
const SEARCH_ICON = (
  <SearchIcon aria-hidden="true" className="shrink-0 opacity-50" />
)
const CHEVRON_LEFT_ICON = (
  <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
)
const CHEVRON_RIGHT_TRIGGER_ICON = (
  <ChevronRightIcon
    aria-hidden="true"
    className="ml-auto text-muted-foreground"
  />
)

function getFalseServerSnapshot(): boolean {
  return false
}

const ResponsiveCommandGroupContext = createContext<string | null>(null)

export {
  ResponsiveCommand,
  useResponsiveCommand,
  type ResponsiveCommandActions,
  type ResponsiveCommandContextValue,
  type ResponsiveCommandFilter,
  type ResponsiveCommandMeta,
  type ResponsiveCommandProps,
  type ResponsiveCommandState,
  type ResponsiveCommandSurface,
}

type ForwardedCommandProps = Pick<
  ResponsiveCommandProps,
  | "value"
  | "defaultValue"
  | "onValueChange"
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

interface ResponsiveCommandDialogMeta extends Omit<
  ForwardedCommandProps,
  "value" | "defaultValue" | "onValueChange"
> {
  readonly title: ReactNode
  readonly description: ReactNode
}

interface ResponsiveCommandDialogContextValue {
  readonly nav: CommandNavigationSlice
  readonly meta: ResponsiveCommandDialogMeta
}

const ResponsiveCommandDialogContext =
  createContext<ResponsiveCommandDialogContextValue | null>(null)

export interface ResponsiveCommandDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>
  extends ResponsiveDialogProps<Payload, TBreakpoint>, ForwardedCommandProps {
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

export function ResponsiveCommandDialog<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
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
}: ResponsiveCommandDialogProps<Payload, TBreakpoint>) {
  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen ?? false,
  )
  const isOpen = isOpenControlled ? openProp : uncontrolledOpen

  const nav = useCommandNavigation({
    value: valueProp,
    defaultValue,
    onValueChange,
    pages: pagesProp,
    defaultPages,
    onPagesChange,
  })

  const prevOpenRef = useRef<boolean>(isOpen)
  const handledCloseResetRef = useRef<boolean>(false)

  const handleExternalClose = useEffectEvent(() => {
    const alreadyResetInHandler = handledCloseResetRef.current
    handledCloseResetRef.current = false
    if (!alreadyResetInHandler) {
      nav.resetPages()
      nav.setSearch(defaultValue)
    }
  })

  useEffect(() => {
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = isOpen

    if (wasOpen && !isOpen) {
      handleExternalClose()
    } else if (isOpen) {
      handledCloseResetRef.current = false
    }
  }, [isOpen])

  const {
    pagesRef: navPagesRef,
    popPage: navPopPage,
    resetPages: navResetPages,
    setSearch: navSetSearch,
  } = nav

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ResponsiveDialogChangeEventDetails) => {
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
      if (eventDetails.isCanceled) {
        return
      }

      if (!isOpenControlled && handle === undefined) {
        setUncontrolledOpen(nextOpen)
      }

      if (!nextOpen) {
        handledCloseResetRef.current = true
        navResetPages()
        navSetSearch(defaultValue)
      }
    },
    [
      defaultValue,
      handle,
      isOpenControlled,
      navPagesRef,
      navPopPage,
      navResetPages,
      navSetSearch,
      onOpenChangeProp,
    ],
  )

  useCommandShortcut(shortcut, (event) => {
    if (handle !== undefined && !isOpenControlled) {
      if (handle.isOpen) {
        handle.close()
      } else {
        handle.open(null)
      }
      return
    }

    const nextOpen = !isOpen
    const details: ResponsiveDialogChangeEventDetails =
      createOverlayChangeEventDetails({
        reason: "none",
        event,
      })
    onOpenChangeProp?.(nextOpen, details)
    if (details.isCanceled) {
      return
    }

    if (!isOpenControlled) {
      setUncontrolledOpen(nextOpen)
    }

    if (!nextOpen) {
      handledCloseResetRef.current = true
      nav.resetPages()
      nav.setSearch(defaultValue)
    }
  })

  const dialogNav = useMemo<CommandNavigationSlice>(
    () => ({
      search: nav.search,
      pages: nav.pages,
      pageLabels: nav.pageLabels,
      inputRef: nav.inputRef,
      listRef: nav.listRef,
      setSearch: nav.setSearch,
      handleSearchChange: nav.handleSearchChange,
      pushPage: nav.pushPage,
      popPage: nav.popPage,
      goToPage: nav.goToPage,
      resetPages: nav.resetPages,
      resetScroll: nav.resetScroll,
    }),
    [
      nav.goToPage,
      nav.handleSearchChange,
      nav.inputRef,
      nav.listRef,
      nav.pageLabels,
      nav.pages,
      nav.popPage,
      nav.pushPage,
      nav.resetPages,
      nav.resetScroll,
      nav.search,
      nav.setSearch,
    ],
  )

  const dialogMeta = useMemo<ResponsiveCommandDialogMeta>(
    () => ({
      title,
      description,
      filter,
      shouldFilter,
      virtualized,
      autoHighlight,
      highlightItemOnHover,
      loopFocus,
      locale,
      disabled,
      onItemHighlighted,
    }),
    [
      autoHighlight,
      description,
      disabled,
      filter,
      highlightItemOnHover,
      locale,
      loopFocus,
      onItemHighlighted,
      shouldFilter,
      title,
      virtualized,
    ],
  )

  const dialogContextValue = useMemo<ResponsiveCommandDialogContextValue>(
    () => ({
      nav: dialogNav,
      meta: dialogMeta,
    }),
    [dialogMeta, dialogNav],
  )

  return (
    <ResponsiveCommandDialogContext value={dialogContextValue}>
      <ResponsiveDialog
        responsive={responsive}
        open={handle !== undefined && !isOpenControlled ? undefined : isOpen}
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
        {children}
      </ResponsiveDialog>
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
  const dialogCtx = use(ResponsiveCommandDialogContext)
  if (dialogCtx === null) {
    throw new Error(
      "ResponsiveCommandDialogContent must be rendered inside <ResponsiveCommandDialog>.",
    )
  }

  const overlay = useResponsiveOverlay<ResponsiveDialogSurface>()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs(popupRef, ref)

  const touchSafeInitialFocus = useTouchSafeInitialFocus(
    dialogCtx.nav.inputRef,
    popupRef,
  )

  const resolvedTitle =
    titleProp !== undefined ? titleProp : dialogCtx.meta.title
  const resolvedDescription =
    descriptionProp !== undefined ? descriptionProp : dialogCtx.meta.description

  return (
    <ResponsiveDialogContent
      ref={mergedPopupRef}
      showCloseButton={showCloseButton}
      initialFocus={initialFocus ?? touchSafeInitialFocus}
      innerClassName={cn(
        overlay.state.surface !== "dialog" && "gap-0",
        innerClassName,
      )}
      className={cn(
        overlay.state.surface === "dialog" &&
          "flex max-h-[min(32rem,85dvh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg",
        overlay.state.surface === "drawer" &&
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
        surface={normalizeSurfaceKind(overlay.state.surface)}
        edge={getResolvedSurfaceEdge(overlay.state.resolved)}
      >
        <ResponsiveCommandBody
          nav={dialogCtx.nav}
          surface={overlay.state.surface}
          closeDialog={overlay.actions.close}
          filter={dialogCtx.meta.filter}
          shouldFilter={dialogCtx.meta.shouldFilter}
          virtualized={dialogCtx.meta.virtualized}
          autoHighlight={dialogCtx.meta.autoHighlight}
          highlightItemOnHover={dialogCtx.meta.highlightItemOnHover}
          loopFocus={dialogCtx.meta.loopFocus}
          locale={dialogCtx.meta.locale}
          disabled={dialogCtx.meta.disabled}
          onItemHighlighted={dialogCtx.meta.onItemHighlighted}
        >
          {children}
        </ResponsiveCommandBody>
      </ResponsivePickerFrame>
    </ResponsiveDialogContent>
  )
}

export interface ResponsiveCommandInputProps extends Omit<
  ComponentProps<typeof Autocomplete.Input>,
  "className"
> {
  readonly className?: string | undefined
  readonly wrapperClassName?: string | undefined
}

/**
 * Search input inside `ResponsiveCommand` backed by `@base-ui/react/autocomplete`
 * `Autocomplete.Input` composed with host `InputGroup` + `InputGroupAddon` +
 * `InputGroupInput`.
 * Marks `data-base-ui-swipe-ignore` and enforces `16px` (`text-base`) on
 * coarse pointers to prevent iOS Safari focus auto-zoom.
 */
export function ResponsiveCommandInput({
  ref,
  className,
  wrapperClassName,
  placeholder,
  onKeyDown,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: ResponsiveCommandInputProps) {
  const meta = useCommandMeta()
  const actions = useCommandActions()
  const pagesState = useCommandPages()

  const isEmpty = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    meta.visibilityStore.getIsListEmpty,
    getFalseServerSnapshot,
  )

  const mergedRef = useMergedRefs(meta.inputRef, ref)

  return (
    <div
      data-slot="responsive-command-input-wrapper"
      data-picker-zone="header"
      className={cn("shrink-0 p-1 pb-0", wrapperClassName)}
    >
      <InputGroup>
        <InputGroupAddon align="inline-start">{SEARCH_ICON}</InputGroupAddon>
        <Autocomplete.Input
          ref={mergedRef}
          render={COMMAND_INPUT_ELEMENT}
          data-base-ui-swipe-ignore=""
          placeholder={placeholder}
          aria-label={
            ariaLabel ??
            (ariaLabelledBy ? undefined : (placeholder ?? "Search commands"))
          }
          aria-labelledby={ariaLabelledBy}
          onKeyDown={(event) => {
            onKeyDown?.(event)
            if (event.defaultPrevented) {
              return
            }
            if (
              event.key === "Backspace" &&
              event.currentTarget.value.length === 0 &&
              pagesState.pages.length > 0
            ) {
              event.preventDefault()
              actions.popPage()
              return
            }
            // In embedded mode (outside ResponsiveCommandDialog), pop one sub-page on Escape.
            // Inside ResponsiveCommandDialog, Escape propagates to ResponsiveDialog's
            // onOpenChange handler where `details.cancel()` + `popPage()` intercepts it.
            if (
              !meta.isDialog &&
              event.key === "Escape" &&
              pagesState.pages.length > 0
            ) {
              event.preventDefault()
              actions.popPage()
            }
          }}
          className={cn("any-pointer-coarse:text-base", className)}
          {...props}
          {...(isEmpty ? { "aria-activedescendant": undefined } : {})}
        />
      </InputGroup>
    </div>
  )
}

export interface ResponsiveCommandListProps extends Omit<
  ComponentProps<typeof Autocomplete.List>,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Scrollable `role="listbox"` container for `ResponsiveCommandGroup` and
 * `ResponsiveCommandItem` nodes. Hides itself via `data-empty:hidden` when zero
 * items match so `ResponsiveCommandEmpty` and `ResponsiveCommandLoading` render
 * outside `role="listbox"` with zero `axe` `aria-required-children` errors.
 */
export function ResponsiveCommandList({
  ref,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: ResponsiveCommandListProps) {
  const meta = useCommandMeta()

  const isEmpty = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    meta.visibilityStore.getIsListEmpty,
    getFalseServerSnapshot,
  )

  const isLoading = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    meta.visibilityStore.getIsLoading,
    getFalseServerSnapshot,
  )

  const mergedRef = useMergedRefs(meta.listRef, ref)

  return (
    <Autocomplete.List
      ref={mergedRef}
      data-slot="responsive-command-list"
      data-surface={meta.surface}
      data-picker-zone="body"
      data-responsive-overlay-body={meta.isDialog ? "" : undefined}
      data-empty={isEmpty ? "" : undefined}
      aria-busy={isLoading ? true : undefined}
      aria-label={ariaLabel ?? (ariaLabelledBy ? undefined : "Commands")}
      aria-labelledby={ariaLabelledBy}
      className={cn(
        PICKER_SCROLL_BODY_CLASS,
        "scroll-py-1 overflow-x-hidden outline-none data-empty:hidden",
        (meta.surface === "embedded" || meta.surface === "dialog") &&
          "max-h-72",
        "[@media(any-hover:none)]:group-[[data-surface=sheet]:has([data-slot=responsive-command-footer])]/picker-frame:pb-[env(safe-area-inset-bottom,0px)]",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveCommandEmptyProps = ComponentProps<"div">

/**
 * Empty state rendered outside `ResponsiveCommandList` (`role="listbox"`) so
 * screen readers receive polite announcements without triggering `axe`
 * `aria-required-children` violations. Keeps the live region mounted in the
 * accessibility tree (using `empty:h-0 empty:overflow-hidden empty:p-0` rather
 * than `display: none`) so dynamic empty-state transitions announce reliably.
 */
export function ResponsiveCommandEmpty({
  className,
  children,
  ...props
}: ResponsiveCommandEmptyProps) {
  const meta = useCommandMeta()

  const shouldShow = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    () =>
      meta.visibilityStore.getIsListEmpty() &&
      !meta.visibilityStore.getIsLoading(),
    getFalseServerSnapshot,
  )

  return (
    <div
      data-slot="responsive-command-empty"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={cn(
        "py-6 text-center text-sm text-muted-foreground empty:h-0 empty:overflow-hidden empty:p-0",
        className,
      )}
      {...props}
    >
      {shouldShow ? children : null}
    </div>
  )
}

export interface ResponsiveCommandLoadingProps extends ComponentProps<"div"> {
  readonly progress?: number | undefined
  readonly label?: string | undefined
}

export function ResponsiveCommandLoading({
  progress,
  label,
  className,
  children,
  ...props
}: ResponsiveCommandLoadingProps) {
  const meta = useCommandMeta()

  useIsomorphicLayoutEffect(() => {
    return meta.visibilityStore.registerLoading()
  }, [meta.visibilityStore])

  if (progress !== undefined) {
    return (
      <div
        data-slot="responsive-command-loading"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "Loading"}
        className={cn(
          "py-6 text-center text-sm text-muted-foreground",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    )
  }

  return (
    <div
      data-slot="responsive-command-loading"
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "py-6 text-center text-sm text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export interface ResponsiveCommandGroupProps extends Omit<
  ComponentProps<typeof Autocomplete.Group>,
  "className"
> {
  readonly heading?: ReactNode | undefined
  readonly forceMount?: boolean | undefined
  readonly className?: string | undefined
}

export function ResponsiveCommandGroup({
  heading,
  forceMount = false,
  className,
  children,
  ...props
}: ResponsiveCommandGroupProps) {
  const meta = useCommandMeta()
  const groupId = useId()

  const isGroupEmpty = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    () => !forceMount && meta.visibilityStore.getIsGroupEmpty(groupId),
    getFalseServerSnapshot,
  )

  return (
    <ResponsiveCommandGroupContext value={groupId}>
      <Autocomplete.Group
        data-slot="responsive-command-group"
        hidden={isGroupEmpty}
        className={cn("overflow-hidden p-1 text-foreground", className)}
        {...props}
      >
        {heading !== undefined ? (
          <Autocomplete.GroupLabel
            data-slot="responsive-command-group-heading"
            className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
          >
            {heading}
          </Autocomplete.GroupLabel>
        ) : null}
        {children}
      </Autocomplete.Group>
    </ResponsiveCommandGroupContext>
  )
}

export interface ResponsiveCommandItemProps extends Omit<
  ComponentProps<typeof Autocomplete.Item>,
  "className" | "value" | "onSelect"
> {
  readonly value?: string | undefined
  readonly keywords?: readonly string[] | undefined
  readonly onSelect?: ((value: string) => void) | undefined
  /**
   * Whether activating this item closes an enclosing `ResponsiveCommandDialog`.
   * Defaults to `true` when rendered inside a dialog overlay.
   */
  readonly closeOnSelect?: boolean | undefined
  readonly forceMount?: boolean | undefined
  readonly className?: string | undefined
}

/**
 * Individual command item backed by `@base-ui/react/autocomplete`
 * `Autocomplete.Item` (`focusableWhenDisabled: true`, `data-highlighted`,
 * `data-disabled`). Registers visibility strictly in the commit phase and
 * applies `content-visibility: auto; contain-intrinsic-size: auto 44px` when
 * not `virtualized`.
 */
export function ResponsiveCommandItem({
  value: valueProp,
  keywords,
  onSelect,
  closeOnSelect,
  disabled = false,
  forceMount = false,
  onClick,
  className,
  children,
  ...props
}: ResponsiveCommandItemProps) {
  const filter = useCommandFilter()
  const actions = useCommandActions()
  const meta = useCommandMeta()
  const groupId = use(ResponsiveCommandGroupContext)
  const itemId = useId()

  const resolvedValue = useMemo(
    () => valueProp ?? extractPlainText(children, " "),
    [children, valueProp],
  )

  const isVisible =
    forceMount ||
    !filter.shouldFilter ||
    filter.matchesItem(resolvedValue, keywords)

  useIsomorphicLayoutEffect(() => {
    meta.visibilityStore.setItem(itemId, groupId, isVisible)
  }, [meta.visibilityStore, itemId, groupId, isVisible])

  useIsomorphicLayoutEffect(() => {
    return () => {
      meta.visibilityStore.deleteItem(itemId)
    }
  }, [meta.visibilityStore, itemId])

  if (!isVisible) {
    return null
  }

  const shouldCloseOnSelect = closeOnSelect ?? meta.isDialog

  return (
    <Autocomplete.Item
      data-slot="responsive-command-item"
      value={resolvedValue}
      disabled={disabled}
      onClick={(event) => {
        onClick?.(event)
        if (disabled || event.defaultPrevented) {
          return
        }
        onSelect?.(resolvedValue)
        if (shouldCloseOnSelect) {
          actions.closeDialog?.()
        }
      }}
      className={cn(
        "group/command-item relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground any-pointer-coarse:min-h-11 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        !filter.virtualized &&
          "[content-visibility:auto] [contain-intrinsic-size:auto_44px]",
        className,
      )}
      {...props}
    >
      {children}
    </Autocomplete.Item>
  )
}

export interface ResponsiveCommandSeparatorProps extends Omit<
  ComponentProps<typeof Autocomplete.Separator>,
  "className"
> {
  readonly alwaysRender?: boolean | undefined
  readonly className?: string | undefined
}

/**
 * Presentational separator (`role="presentation"` via `Autocomplete.Separator`)
 * safe inside `role="listbox"` with zero `axe` violations.
 */
export function ResponsiveCommandSeparator({
  alwaysRender = false,
  className,
  ...props
}: ResponsiveCommandSeparatorProps) {
  const meta = useCommandMeta()
  const groupId = use(ResponsiveCommandGroupContext)

  const isHidden = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    () => {
      if (alwaysRender) {
        return false
      }
      if (meta.visibilityStore.getIsListEmpty()) {
        return true
      }
      return groupId !== null && meta.visibilityStore.getIsGroupEmpty(groupId)
    },
    getFalseServerSnapshot,
  )

  return (
    <Autocomplete.Separator
      data-slot="responsive-command-separator"
      hidden={isHidden}
      className={cn("-mx-1 h-px bg-border", className)}
      {...props}
    />
  )
}

export type ResponsiveCommandShortcutProps = ComponentProps<typeof Kbd>

export function ResponsiveCommandShortcut({
  className,
  ...props
}: ResponsiveCommandShortcutProps) {
  const meta = useCommandMeta()

  if (meta.surface === "drawer") {
    return null
  }

  return (
    <Kbd
      data-slot="responsive-command-shortcut"
      className={cn(
        "ml-auto bg-transparent tracking-widest text-muted-foreground group-data-highlighted/command-item:text-accent-foreground [@media(any-hover:none)]:hidden",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveCommandFooterProps = ComponentProps<"div">

export function ResponsiveCommandFooter({
  className,
  ...props
}: ResponsiveCommandFooterProps) {
  const meta = useCommandMeta()

  if (meta.surface === "drawer") {
    return null
  }

  return (
    <div
      data-slot="responsive-command-footer"
      data-picker-zone="footer"
      className={cn(
        PICKER_FOOTER_CLASS,
        "flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground [@media(any-hover:none)]:hidden",
        "group-data-[surface=sheet]/picker-frame:pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]",
        className,
      )}
      {...props}
    />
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
  ResponsiveCommandItemProps,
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
  const actions = useCommandActions()
  const meta = useCommandMeta()

  return (
    <ResponsiveCommandItem
      data-slot="responsive-command-page-trigger"
      closeOnSelect={false}
      onSelect={(selectedValue) => {
        onSelect?.(selectedValue)
        actions.pushPage(page, pageLabel)
        actions.setSearch("")
        actions.resetScroll()
        meta.inputRef.current?.focus({ preventScroll: true })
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
  const pagesState = useCommandPages()
  const actions = useCommandActions()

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
        onClick={() => {
          actions.popPage()
        }}
        className="min-h-11 shrink-0"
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
              <BreadcrumbSeparator className="shrink-0 opacity-50" />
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
                    onClick={() => {
                      actions.goToPage(index)
                    }}
                    className="min-h-11"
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
