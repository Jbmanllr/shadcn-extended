"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"
import type { AutocompleteRootChangeEventDetails } from "@base-ui/react/autocomplete"
import { cn } from "cn"

import {
  createCommandVisibilityStore,
  createProgrammaticSearchChangeEventDetails,
  EMPTY_PAGES,
  ResponsiveCommand,
  ResponsiveCommandBreadcrumb,
  ResponsiveCommandContext,
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandHostContext,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandLoading,
  ResponsiveCommandPage,
  ResponsiveCommandPageTrigger,
  ResponsiveCommandSeparator,
  ResponsiveCommandShortcut,
  useCommandNavigation,
  useResponsiveCommand,
  type CommandVisibilityStore,
  type ResponsiveCommandActions,
  type ResponsiveCommandBreadcrumbProps,
  type ResponsiveCommandContextValue,
  type ResponsiveCommandEmptyProps,
  type ResponsiveCommandFilter,
  type ResponsiveCommandFooterProps,
  type ResponsiveCommandGroupProps,
  type ResponsiveCommandHostBridge,
  type ResponsiveCommandInputProps,
  type ResponsiveCommandItemProps,
  type ResponsiveCommandListProps,
  type ResponsiveCommandLoadingProps,
  type ResponsiveCommandMeta,
  type ResponsiveCommandPageProps,
  type ResponsiveCommandPageTriggerProps,
  type ResponsiveCommandProps,
  type ResponsiveCommandSeparatorProps,
  type ResponsiveCommandShortcutProps,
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
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
} from "@/components/ui/responsive-overlay"
import {
  ResponsivePickerFrame,
  normalizePickerSurface,
  useTouchSafeInitialFocus,
} from "@/components/ui/responsive-picker-frame"
import {
  useCommandShortcut,
  type CommandShortcutOptions,
} from "@/lib/keyboard-shortcut-store"
import type { Breakpoint } from "@/lib/responsive-engine"

const DEFAULT_COMMAND_DIALOG_TITLE = "Command Palette"
const DEFAULT_COMMAND_DIALOG_DESCRIPTION = "Search for a command to run..."

export {
  createCommandVisibilityStore,
  ResponsiveCommand,
  ResponsiveCommandBreadcrumb,
  ResponsiveCommandContext,
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandHostContext,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandLoading,
  ResponsiveCommandPage,
  ResponsiveCommandPageTrigger,
  ResponsiveCommandSeparator,
  ResponsiveCommandShortcut,
  useResponsiveCommand,
  type CommandVisibilityStore,
  type ResponsiveCommandActions,
  type ResponsiveCommandBreadcrumbProps,
  type ResponsiveCommandContextValue,
  type ResponsiveCommandEmptyProps,
  type ResponsiveCommandFilter,
  type ResponsiveCommandFooterProps,
  type ResponsiveCommandGroupProps,
  type ResponsiveCommandHostBridge,
  type ResponsiveCommandInputProps,
  type ResponsiveCommandItemProps,
  type ResponsiveCommandListProps,
  type ResponsiveCommandLoadingProps,
  type ResponsiveCommandMeta,
  type ResponsiveCommandPageProps,
  type ResponsiveCommandPageTriggerProps,
  type ResponsiveCommandProps,
  type ResponsiveCommandSeparatorProps,
  type ResponsiveCommandShortcutProps,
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

interface ResponsiveCommandDialogState {
  readonly search: string
  readonly pages: readonly string[]
  readonly pageLabels: Readonly<Record<string, string>>
}

interface ResponsiveCommandDialogActions {
  readonly setSearch: (next: string) => void
  readonly handleSearchChange: (
    nextValue: string,
    eventDetails: AutocompleteRootChangeEventDetails,
  ) => void
  readonly pushPage: (page: string, label?: string) => void
  readonly popPage: () => void
  readonly goToPage: (index: number) => void
  readonly resetPages: () => void
}

interface ResponsiveCommandDialogMeta extends Omit<
  ForwardedCommandProps,
  "value" | "defaultValue" | "onValueChange"
> {
  readonly title: ReactNode
  readonly description: ReactNode
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly listRef: RefObject<HTMLDivElement | null>
}

interface ResponsiveCommandDialogContextValue {
  readonly state: ResponsiveCommandDialogState
  readonly actions: ResponsiveCommandDialogActions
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
  /** Controlled nested sub-page stack. */
  readonly pages?: readonly string[] | undefined
  /** Uncontrolled initial sub-page stack. */
  readonly defaultPages?: readonly string[] | undefined
  /** Called whenever the nested sub-page stack changes. */
  readonly onPagesChange?: ((pages: readonly string[]) => void) | undefined
}

/**
 * 3-way responsive command palette composing Tier 1 `ResponsiveDialog`
 * (`"dialog" | "drawer" | "sheet"`), Tier 2 `ResponsivePickerFrame`, opt-in
 * deduplicated `useCommandShortcut`, and in-place nested sub-page navigation
 * with `onOpenChange` `details.cancel()` Escape / `close-watcher` interception.
 */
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

  const isOpenRef = useRef<boolean>(isOpen)
  const prevCommittedOpenRef = useRef<boolean>(isOpen)
  const prevCommittedPagesLenRef = useRef<number>(nav.pages.length)
  const prevCommittedSearchRef = useRef<string>(nav.search)
  const handledCloseResetRef = useRef<boolean>(false)

  // Reset uncontrolled pages/search if a controlled parent closes the overlay externally.
  const [prevOpen, setPrevOpen] = useState<boolean>(isOpen)
  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen)
    if (!isOpen) {
      nav.resetUncontrolledForExternalClose()
    }
  }

  useIsomorphicLayoutEffect(() => {
    isOpenRef.current = isOpen
    const wasOpen = prevCommittedOpenRef.current
    const prevPagesLen = prevCommittedPagesLenRef.current
    const prevSearch = prevCommittedSearchRef.current

    prevCommittedOpenRef.current = isOpen
    prevCommittedPagesLenRef.current = nav.pages.length
    prevCommittedSearchRef.current = nav.search

    if (wasOpen && !isOpen) {
      const alreadyResetInHandler = handledCloseResetRef.current
      handledCloseResetRef.current = false
      if (!alreadyResetInHandler) {
        if (prevPagesLen > 0) {
          onPagesChange?.(EMPTY_PAGES)
        }
        if (prevSearch !== defaultValue) {
          onValueChange?.(
            defaultValue,
            createProgrammaticSearchChangeEventDetails(),
          )
        }
      }
    } else if (isOpen) {
      handledCloseResetRef.current = false
    }
  }, [
    defaultValue,
    isOpen,
    nav.pages.length,
    nav.search,
    onPagesChange,
    onValueChange,
  ])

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

    const nextOpen = !isOpenRef.current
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

  const dialogState = useMemo<ResponsiveCommandDialogState>(
    () => ({
      search: nav.search,
      pages: nav.pages,
      pageLabels: nav.pageLabels,
    }),
    [nav.pageLabels, nav.pages, nav.search],
  )

  const dialogActions = useMemo<ResponsiveCommandDialogActions>(
    () => ({
      setSearch: nav.setSearch,
      handleSearchChange: nav.handleSearchChange,
      pushPage: nav.pushPage,
      popPage: nav.popPage,
      goToPage: nav.goToPage,
      resetPages: nav.resetPages,
    }),
    [
      nav.goToPage,
      nav.handleSearchChange,
      nav.popPage,
      nav.pushPage,
      nav.resetPages,
      nav.setSearch,
    ],
  )

  const dialogMeta = useMemo<ResponsiveCommandDialogMeta>(
    () => ({
      title,
      description,
      inputRef: nav.inputRef,
      listRef: nav.listRef,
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
      nav.inputRef,
      nav.listRef,
      onItemHighlighted,
      shouldFilter,
      title,
      virtualized,
    ],
  )

  const dialogContextValue = useMemo<ResponsiveCommandDialogContextValue>(
    () => ({
      state: dialogState,
      actions: dialogActions,
      meta: dialogMeta,
    }),
    [dialogActions, dialogMeta, dialogState],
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

/**
 * Optional visible trigger opening `ResponsiveCommandDialog` (supporting Base UI
 * `render`, `nativeButton`, and detached `ResponsiveOverlayHandle`). Touch taps
 * focus the dialog popup via `useTouchSafeInitialFocus` to prevent unwanted
 * software keyboard pop-up.
 */
export function ResponsiveCommandTrigger<Payload = unknown>(
  props: ResponsiveCommandTriggerProps<Payload>,
) {
  return <ResponsiveDialogTrigger {...props} />
}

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

/**
 * 3-way overlay content container for `ResponsiveCommandDialog`.
 * Composes `ResponsiveDialogContent`, `sr-only` accessible header,
 * `ResponsivePickerFrame`, `useTouchSafeInitialFocus(inputRef, popupRef)`, and
 * `ResponsiveCommand` bridged via `ResponsiveCommandHostContext`.
 */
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
    dialogCtx.meta.inputRef,
    popupRef,
  )

  const closeDialog = useCallback(() => {
    overlay.actions.close()
  }, [overlay.actions])

  const hostBridge = useMemo<ResponsiveCommandHostBridge>(
    () => ({
      surface: overlay.state.surface,
      closeDialog,
      inputRef: dialogCtx.meta.inputRef,
      listRef: dialogCtx.meta.listRef,
      pages: dialogCtx.state.pages,
      pageLabels: dialogCtx.state.pageLabels,
      onSetSearch: dialogCtx.actions.setSearch,
      onPushPage: dialogCtx.actions.pushPage,
      onPopPage: dialogCtx.actions.popPage,
      onGoToPage: dialogCtx.actions.goToPage,
      onResetPages: dialogCtx.actions.resetPages,
    }),
    [
      closeDialog,
      dialogCtx.actions.goToPage,
      dialogCtx.actions.popPage,
      dialogCtx.actions.pushPage,
      dialogCtx.actions.resetPages,
      dialogCtx.actions.setSearch,
      dialogCtx.meta.inputRef,
      dialogCtx.meta.listRef,
      dialogCtx.state.pageLabels,
      dialogCtx.state.pages,
      overlay.state.surface,
    ],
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
        overlay.state.surface !== "dialog" && "gap-0 pb-0",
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
        surface={normalizePickerSurface(overlay.state.surface)}
        edge={overlay.state.edge}
      >
        <ResponsiveCommandHostContext value={hostBridge}>
          <ResponsiveCommand
            value={dialogCtx.state.search}
            onValueChange={dialogCtx.actions.handleSearchChange}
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
          </ResponsiveCommand>
        </ResponsiveCommandHostContext>
      </ResponsivePickerFrame>
    </ResponsiveDialogContent>
  )
}
