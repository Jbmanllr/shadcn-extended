"use client"

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type ComponentProps,
  type Ref,
} from "react"
import { Combobox } from "@base-ui/react/combobox"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import {
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
  isDevEnvironment,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import {
  PICKER_SCROLL_BODY_CLASS,
  ResponsivePickerFrame,
  type PickerInitialFocusFn,
} from "@/components/ui/responsive-picker-frame"
import {
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitFooter,
  SelectionCommitReset,
  type SelectionCommitActionButtonProps,
  type SelectionCommitFooterProps,
} from "@/components/ui/selection-commit"
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import type { EdgeDirection } from "@/lib/responsive-engine"
import {
  CHEVRON_DOWN_ICON,
  CHEVRON_DOWN_END_ICON,
  X_ICON,
  CHECK_ICON,
  ComboboxContentScopeContext,
  useIsInsideComboboxContent,
  useResponsiveComboboxContext,
  extractAdaptedTriggerProps,
  isOpenTriggerKey,
  AdaptedComboboxSearchHeader,
  type ResponsiveComboboxInputProps,
} from "@/components/ui/responsive-combobox-core"

export {
  type ResponsiveComboboxSurface,
  type ResponsiveComboboxDrawerProps,
  type ResponsiveComboboxSheetProps,
  useComboboxFilter,
  useComboboxAnchor,
  type ResponsiveComboboxItemCollection,
  createComboboxItems,
  type ResponsiveComboboxProps,
  ResponsiveCombobox,
  type ResponsiveComboboxValueProps,
  ResponsiveComboboxValue,
  type ResponsiveComboboxTriggerProps,
  ResponsiveComboboxTrigger,
  type ResponsiveComboboxInputProps,
} from "@/components/ui/responsive-combobox-core"

/**
 * Dual-scope combobox input preserving Base UI's single `<Combobox.Input>` invariant:
 * - Inside `ResponsiveComboboxContent` (Pattern B): mounts `<Combobox.Input>` across
 *   all 3 Surfaces (wrapped in `ResponsivePickerHeader` on Drawer/Sheet).
 * - On the page (`!isInsideContent`) on `"combobox"` (Pattern A): wraps
 *   `<Combobox.InputGroup>` + `<Combobox.Input>` with optional trigger/clear addons.
 * - On the page (`!isInsideContent`) on Drawer/Sheet (Pattern A): omits `<Combobox.Input>`
 *   and renders a non-nested `InputGroup` with a stock `<Button>` trigger and a sibling
 *   clear `<InputGroupButton>` (zero `nested-interactive`).
 */
export function ResponsiveComboboxInput({
  className,
  children,
  disabled: disabledProp,
  showTrigger: showTriggerProp,
  showClear = false,
  triggerLabel = "Toggle options",
  clearLabel = "Clear selection",
  clearSearchLabel = "Clear search",
  placeholder,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  ref,
  ...props
}: ResponsiveComboboxInputProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const { state, actions, meta } = useResponsiveComboboxContext()
  const overlay = useResponsiveOverlay()
  const valueTextId = useId()
  const { registerInputElement, clearCommitted, clearSearchQuery } = actions
  const { setTriggerElement } = overlay.actions
  const resolvedId = isInsideContent ? id : (id ?? meta.rootId)
  const resolvedDisabled = disabledProp ?? state.disabled
  const isReadOnly = state.readOnly
  const isBlocked = resolvedDisabled || isReadOnly
  const showTrigger = showTriggerProp ?? !isInsideContent

  const attachInputRef = useCallback(
    (node: HTMLInputElement | null) =>
      registerInputElement(node, isInsideContent),
    [isInsideContent, registerInputElement],
  )
  const mergedInputRef = useMergedRefs(attachInputRef, ref)

  const attachAdaptedTriggerRef = useCallback(
    (node: HTMLElement | null) => {
      setTriggerElement(node)
    },
    [setTriggerElement],
  )

  if (state.surface === "combobox") {
    const showPatternBClear =
      isInsideContent && showClear && state.hasInputValue
    const showPatternAClear = !isInsideContent && showClear

    const nativeInputInner = (
      <>
        <Combobox.Input
          ref={mergedInputRef}
          disabled={resolvedDisabled}
          placeholder={placeholder}
          id={resolvedId}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={ariaDescribedBy}
          render={(inputProps) => (
            <InputGroupInput {...inputProps} id={resolvedId} />
          )}
          {...props}
        />
        {showPatternAClear || showPatternBClear || showTrigger ? (
          <InputGroupAddon align="inline-end">
            {showTrigger ? (
              <InputGroupButton
                size="icon-xs"
                variant="ghost"
                aria-label={triggerLabel}
                render={<Combobox.Trigger />}
                data-slot="input-group-button"
                className="group-has-data-[slot=combobox-clear]/input-group:hidden data-pressed:bg-transparent"
                disabled={resolvedDisabled}
              >
                {CHEVRON_DOWN_ICON}
              </InputGroupButton>
            ) : null}
            {showPatternAClear ? (
              <Combobox.Clear
                data-slot="combobox-clear"
                disabled={isBlocked}
                render={
                  <InputGroupButton
                    variant="ghost"
                    size="icon-xs"
                    aria-label={clearLabel}
                  />
                }
              >
                {X_ICON}
              </Combobox.Clear>
            ) : null}
            {showPatternBClear ? (
              <InputGroupButton
                variant="ghost"
                size="icon-xs"
                aria-label={clearSearchLabel}
                disabled={resolvedDisabled}
                onClick={clearSearchQuery}
              >
                {X_ICON}
              </InputGroupButton>
            ) : null}
          </InputGroupAddon>
        ) : null}
        {children}
      </>
    )

    if (isInsideContent) {
      return (
        <InputGroup
          className={cn(
            "m-1 mb-0 w-auto border-input/30 bg-input/30 shadow-none",
            className,
          )}
        >
          {nativeInputInner}
        </InputGroup>
      )
    }

    return (
      <Combobox.InputGroup
        render={<InputGroup className={cn("w-auto", className)} />}
      >
        {nativeInputInner}
      </Combobox.InputGroup>
    )
  }

  if (isInsideContent) {
    return (
      <AdaptedComboboxSearchHeader
        headerDataSlot="responsive-combobox-input-header"
        inputDataAttr="input"
        groupClassName={className}
        showClearButton={showClear}
        clearSearchLabel={clearSearchLabel}
        disabled={resolvedDisabled}
        placeholder={placeholder}
        id={resolvedId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        inputRef={mergedInputRef}
        {...props}
      >
        {children}
      </AdaptedComboboxSearchHeader>
    )
  }

  // Pattern A adapted page trigger on Drawer/Sheet: non-nested sibling Button + clear.
  const showAdaptedClear = showClear && !state.isCommittedEmpty
  const displayText = state.isCommittedEmpty
    ? (placeholder ?? "")
    : state.committedLabel

  const adaptedTriggerAriaLabel =
    ariaLabel !== undefined
      ? displayText.length > 0 &&
        !ariaLabel.toLowerCase().includes(displayText.toLowerCase())
        ? `${ariaLabel}: ${displayText}`
        : ariaLabel
      : undefined

  const shouldExposeSelectedValue =
    !state.isCommittedEmpty && displayText.length > 0

  const resolvedAriaLabelledBy =
    ariaLabelledBy !== undefined
      ? shouldExposeSelectedValue
        ? `${ariaLabelledBy} ${valueTextId}`
        : ariaLabelledBy
      : undefined

  const resolvedAriaDescribedBy =
    adaptedTriggerAriaLabel === undefined &&
    ariaLabelledBy === undefined &&
    resolvedId !== undefined &&
    shouldExposeSelectedValue
      ? ariaDescribedBy !== undefined
        ? `${valueTextId} ${ariaDescribedBy}`
        : valueTextId
      : ariaDescribedBy

  const forwardedProps = extractAdaptedTriggerProps(
    props as Readonly<Record<string, unknown>>,
  )
  const userOnClick =
    typeof forwardedProps.onClick === "function"
      ? (forwardedProps.onClick as ComponentProps<typeof Button>["onClick"])
      : undefined
  const userOnKeyDown =
    typeof forwardedProps.onKeyDown === "function"
      ? (forwardedProps.onKeyDown as ComponentProps<typeof Button>["onKeyDown"])
      : undefined
  delete forwardedProps.onClick
  delete forwardedProps.onKeyDown

  const adaptedTriggerButton = (
    <Button
      type="button"
      variant="ghost"
      id={resolvedId}
      disabled={resolvedDisabled}
      aria-readonly={isReadOnly || undefined}
      data-slot="input-group-control"
      data-readonly={isReadOnly ? "" : undefined}
      data-placeholder={state.isCommittedEmpty ? "" : undefined}
      {...(adaptedTriggerAriaLabel !== undefined
        ? { "aria-label": adaptedTriggerAriaLabel }
        : {})}
      {...(resolvedAriaLabelledBy !== undefined
        ? { "aria-labelledby": resolvedAriaLabelledBy }
        : {})}
      {...(resolvedAriaDescribedBy !== undefined
        ? { "aria-describedby": resolvedAriaDescribedBy }
        : {})}
      onClick={(event) => {
        userOnClick?.(event)
        if (isBlocked) {
          event.preventDefault()
        }
      }}
      onKeyDown={(event) => {
        userOnKeyDown?.(event)
        if (isBlocked && isOpenTriggerKey(event.key)) {
          event.preventDefault()
        }
      }}
      className="h-full min-w-0 flex-1 justify-start rounded-none border-0 px-2.5 font-normal shadow-none focus-visible:ring-0 aria-expanded:bg-transparent data-placeholder:text-muted-foreground"
      {...forwardedProps}
    >
      <span id={valueTextId} className="min-w-0 flex-1 truncate text-left">
        {displayText}
      </span>
      {showTrigger && !showAdaptedClear ? CHEVRON_DOWN_END_ICON : null}
    </Button>
  )

  return (
    <InputGroup
      data-slot="responsive-combobox-input-group"
      className={cn("w-auto", className)}
    >
      {state.surface === "drawer" ? (
        <DrawerTrigger
          ref={attachAdaptedTriggerRef}
          nativeButton
          disabled={resolvedDisabled}
          render={adaptedTriggerButton}
        />
      ) : (
        <SheetTrigger
          ref={attachAdaptedTriggerRef}
          nativeButton
          disabled={resolvedDisabled}
          render={adaptedTriggerButton}
        />
      )}
      {showAdaptedClear ? (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            data-slot="combobox-clear"
            variant="ghost"
            size="icon-xs"
            aria-label={clearLabel}
            disabled={isBlocked}
            onClick={clearCommitted}
            className="relative after:absolute after:-inset-2.5"
          >
            {X_ICON}
          </InputGroupButton>
        </InputGroupAddon>
      ) : null}
      {children}
    </InputGroup>
  )
}

export interface ResponsiveComboboxSearchProps extends Omit<
  Combobox.Input.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly clearLabel?: string | undefined
  readonly ref?: Ref<HTMLInputElement> | undefined
}

/**
 * Pattern A Zone 1 search input rendered inside `ResponsiveComboboxContent`:
 * - Returns `null` on `"combobox"` (where page `ResponsiveComboboxInput` or
 *   `ResponsiveComboboxChipsInput` owns the single `<Combobox.Input>`).
 * - Mounts the single `<Combobox.Input>` inside `ResponsivePickerHeader` on
 *   Drawer and Sheet.
 */
export function ResponsiveComboboxSearch({
  placeholder = "Search...",
  clearLabel = "Clear search",
  className,
  disabled: disabledProp,
  ref,
  ...props
}: ResponsiveComboboxSearchProps) {
  const { state, actions } = useResponsiveComboboxContext()
  const { registerInputElement } = actions

  const attachSearchRef = useCallback(
    (node: HTMLInputElement | null) => registerInputElement(node, true),
    [registerInputElement],
  )
  const mergedSearchRef = useMergedRefs(attachSearchRef, ref)

  if (state.surface === "combobox") {
    return null
  }

  return (
    <AdaptedComboboxSearchHeader
      headerDataSlot="responsive-combobox-search-header"
      inputDataAttr="search"
      inputClassName={className}
      showClearButton={true}
      clearSearchLabel={clearLabel}
      disabled={disabledProp ?? state.disabled}
      placeholder={placeholder}
      inputRef={mergedSearchRef}
      {...props}
    />
  )
}

export interface ResponsiveComboboxContentProps extends Omit<
  Combobox.Popup.Props,
  "className" | "initialFocus" | "finalFocus"
> {
  readonly side?: Combobox.Positioner.Props["side"]
  readonly align?: Combobox.Positioner.Props["align"]
  readonly sideOffset?: Combobox.Positioner.Props["sideOffset"]
  readonly alignOffset?: Combobox.Positioner.Props["alignOffset"]
  readonly anchor?: Combobox.Positioner.Props["anchor"]
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?:
    PickerInitialFocusFn | Combobox.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Adaptive overlay surface for `ResponsiveCombobox`:
 * - `"combobox"`: `@base-ui/react/combobox` `Portal` + `Positioner` + `Popup`.
 * - `"drawer"`: Tier 1 `ResponsiveDrawerContentShell` (unconditional
 *   `<Drawer.VirtualKeyboardProvider>` across all 4 Edge Directions) housing
 *   `ResponsivePickerFrame`.
 * - `"sheet"`: Tier 1 `ResponsiveNonModalSheetContent` (`max-h-dvh`) housing
 *   `ResponsivePickerFrame`.
 * - Emits a dev-only warning if opened on Drawer/Sheet with `initialFocusRef.current === null`.
 * - Applies fallback `aria-label="Combobox"` on adapted Surfaces, superseded by
 *   `ResponsiveComboboxTitle`, `aria-label`, or `aria-labelledby`.
 */
export function ResponsiveComboboxContent({
  side = "bottom",
  sideOffset = 6,
  align = "start",
  alignOffset = 0,
  anchor,
  showCloseButton = true,
  initialFocus: initialFocusProp,
  finalFocus: finalFocusProp,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  className,
  children,
  ref,
  ...props
}: ResponsiveComboboxContentProps) {
  const { state, actions, meta } = useResponsiveComboboxContext()
  const overlay = useResponsiveOverlay()
  const warnedMissingFocusRef = useRef(false)
  const mergedPopupRef = useMergedRefs(actions.registerPopupElement, ref)

  const isAdapted = state.surface !== "combobox"
  const checkHasInitialFocusTarget = meta.hasInitialFocusTarget

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !isAdapted ||
      !state.open ||
      warnedMissingFocusRef.current
    ) {
      return
    }
    const verify = () => {
      if (warnedMissingFocusRef.current) {
        return
      }
      if (!checkHasInitialFocusTarget()) {
        warnedMissingFocusRef.current = true
        console.warn(
          "[shadcn-extended] ResponsiveCombobox: Content opened on Drawer/Sheet with `initialFocusRef.current === null`. Render <ResponsiveComboboxSearch /> (Pattern A) or <ResponsiveComboboxInput /> (Pattern B) inside <ResponsiveComboboxContent> so focus and filtering work on adapted Surfaces.",
        )
      }
    }
    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(verify)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }
    verify()
    return undefined
  }, [checkHasInitialFocusTarget, isAdapted, state.open])

  if (state.surface === "drawer") {
    const edge: EdgeDirection = state.edge ?? "bottom"
    const resolvedAriaLabel =
      ariaLabelProp ??
      (ariaLabelledByProp === undefined && state.titleId === null
        ? "Combobox"
        : undefined)

    return (
      <ResponsiveDrawerContentShell
        ref={mergedPopupRef}
        edge={edge}
        data-combobox-content=""
        innerDataSlot="responsive-combobox-inner"
        innerClassName="data-[edge=bottom]:pb-0"
        initialFocus={
          (initialFocusProp ?? meta.initialFocus) as ComponentProps<
            typeof ResponsiveDrawerContentShell
          >["initialFocus"]
        }
        finalFocus={finalFocusProp}
        {...(resolvedAriaLabel !== undefined
          ? { "aria-label": resolvedAriaLabel }
          : {})}
        {...(ariaLabelledByProp !== undefined
          ? { "aria-labelledby": ariaLabelledByProp }
          : {})}
        componentName="ResponsiveCombobox"
        className={cn("gap-0 overflow-hidden p-0", className)}
        {...(props as Omit<
          ComponentProps<typeof ResponsiveDrawerContentShell>,
          "edge" | "className"
        >)}
      >
        <ResponsivePickerFrame surface="drawer" edge={edge}>
          <ComboboxContentScopeContext value={true}>
            {children}
          </ComboboxContentScopeContext>
        </ResponsivePickerFrame>
      </ResponsiveDrawerContentShell>
    )
  }

  if (state.surface === "sheet") {
    const edge: EdgeDirection = state.edge ?? "right"
    const resolvedAriaLabel =
      ariaLabelProp ??
      (ariaLabelledByProp === undefined && state.titleId === null
        ? "Combobox"
        : undefined)

    return (
      <ResponsiveNonModalSheetContent
        ref={mergedPopupRef}
        side={edge}
        modal={overlay.state.modal}
        showCloseButton={showCloseButton}
        data-combobox-content=""
        data-surface="sheet"
        data-edge={edge}
        initialFocus={
          (initialFocusProp ?? meta.initialFocus) as ComponentProps<
            typeof ResponsiveNonModalSheetContent
          >["initialFocus"]
        }
        finalFocus={finalFocusProp}
        {...(resolvedAriaLabel !== undefined
          ? { "aria-label": resolvedAriaLabel }
          : {})}
        {...(ariaLabelledByProp !== undefined
          ? { "aria-labelledby": ariaLabelledByProp }
          : {})}
        componentName="ResponsiveCombobox"
        className={cn("max-h-dvh gap-0 overflow-hidden p-0", className)}
        {...(props as Omit<
          ComponentProps<typeof ResponsiveNonModalSheetContent>,
          "className"
        >)}
      >
        <ResponsivePickerFrame surface="sheet" edge={edge}>
          <ComboboxContentScopeContext value={true}>
            {children}
          </ComboboxContentScopeContext>
        </ResponsivePickerFrame>
      </ResponsiveNonModalSheetContent>
    )
  }

  const nativeAriaLabelledBy =
    ariaLabelledByProp ??
    (ariaLabelProp === undefined && state.titleId !== null
      ? state.titleId
      : undefined)
  const nativeAriaLabel =
    ariaLabelProp ??
    (nativeAriaLabelledBy === undefined ? "Combobox" : undefined)

  return (
    <Combobox.Portal>
      <Combobox.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        className="isolate z-50"
      >
        <Combobox.Popup
          ref={mergedPopupRef}
          data-slot="combobox-content"
          data-combobox-content=""
          data-surface="combobox"
          data-chips={anchor ? "true" : "false"}
          initialFocus={
            initialFocusProp as Combobox.Popup.Props["initialFocus"]
          }
          finalFocus={overlay.meta.resolveFinalFocus(finalFocusProp)}
          {...(nativeAriaLabel !== undefined
            ? { "aria-label": nativeAriaLabel }
            : {})}
          {...(nativeAriaLabelledBy !== undefined
            ? { "aria-labelledby": nativeAriaLabelledBy }
            : {})}
          className={cn(
            "group/combobox-content relative flex max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) min-w-(--anchor-width) origin-(--transform-origin) flex-col overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            className,
          )}
          {...props}
        >
          <ComboboxContentScopeContext value={true}>
            {children}
          </ComboboxContentScopeContext>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  )
}

export type ResponsiveComboboxHeaderProps = ComponentProps<"div">

export function ResponsiveComboboxHeader({
  className,
  ...props
}: ResponsiveComboboxHeaderProps) {
  const { state } = useResponsiveComboboxContext()

  if (state.surface === "drawer") {
    return (
      <DrawerHeader
        data-slot="responsive-combobox-header"
        className={cn("shrink-0 pb-2", className)}
        {...props}
      />
    )
  }

  if (state.surface === "sheet") {
    return (
      <div className="shrink-0 pr-8">
        <SheetHeader
          data-slot="responsive-combobox-header"
          className={className}
          {...props}
        />
      </div>
    )
  }

  return (
    <div
      data-slot="responsive-combobox-header"
      className={cn(
        "flex shrink-0 flex-col gap-0.5 px-3 pt-2.5 pb-1",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveComboboxTitleProps extends ComponentProps<"h2"> {
  readonly className?: string | undefined
}

export function ResponsiveComboboxTitle({
  id: idProp,
  className,
  ...props
}: ResponsiveComboboxTitleProps) {
  const { state, actions } = useResponsiveComboboxContext()
  const { registerTitle } = actions
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId

  useIsomorphicLayoutEffect(
    () => registerTitle(resolvedId),
    [registerTitle, resolvedId],
  )

  if (state.surface === "drawer") {
    return (
      <DrawerTitle
        id={resolvedId}
        data-slot="responsive-combobox-title"
        className={className}
        {...props}
      />
    )
  }

  if (state.surface === "sheet") {
    return (
      <SheetTitle
        id={resolvedId}
        data-slot="responsive-combobox-title"
        className={className}
        {...props}
      />
    )
  }

  return (
    <h2
      id={resolvedId}
      data-slot="responsive-combobox-title"
      className={cn("text-sm font-medium text-foreground", className)}
      {...props}
    />
  )
}

export interface ResponsiveComboboxDescriptionProps extends ComponentProps<"p"> {
  readonly className?: string | undefined
}

export function ResponsiveComboboxDescription({
  className,
  ...props
}: ResponsiveComboboxDescriptionProps) {
  const { state } = useResponsiveComboboxContext()

  if (state.surface === "drawer") {
    return (
      <DrawerDescription
        data-slot="responsive-combobox-description"
        className={className}
        {...props}
      />
    )
  }

  if (state.surface === "sheet") {
    return (
      <SheetDescription
        data-slot="responsive-combobox-description"
        className={className}
        {...props}
      />
    )
  }

  return (
    <p
      data-slot="responsive-combobox-description"
      className={cn("text-xs text-muted-foreground", className)}
      {...props}
    />
  )
}

export interface ResponsiveComboboxListProps extends Omit<
  Combobox.List.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Zone 2 scrollable listbox container built on `<Combobox.List>`.
 * - Fills Zone 2 height cleanly on Drawer/Sheet with zero `--available-height`
 *   clipping and delegates scroll ownership via `data-responsive-overlay-body`.
 * - Forwards React 19 `ref` directly to the scrollable element for external
 *   virtualizers such as `@tanstack/react-virtual`.
 */
export function ResponsiveComboboxList({
  className,
  ref,
  ...props
}: ResponsiveComboboxListProps) {
  const { state } = useResponsiveComboboxContext()
  const isAdapted = state.surface !== "combobox"

  return (
    <Combobox.List
      ref={ref}
      data-slot="combobox-list"
      data-surface={state.surface}
      data-picker-zone={isAdapted ? "body" : undefined}
      data-responsive-overlay-body={isAdapted ? "" : undefined}
      className={cn(
        "min-h-0 flex-1 scroll-py-1 overflow-y-auto overscroll-contain p-1 data-empty:flex-none data-empty:p-0",
        state.surface === "combobox" && "max-h-72",
        isAdapted && PICKER_SCROLL_BODY_CLASS,
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveComboboxItemProps extends Omit<
  Combobox.Item.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Selectable option item built on `<Combobox.Item>`.
 * Enforces `min-h-11` touch rows on Drawer/Sheet and applies
 * `[content-visibility:auto]` only when `!virtualized`.
 */
export function ResponsiveComboboxItem({
  className,
  children,
  ref,
  ...props
}: ResponsiveComboboxItemProps) {
  const { state } = useResponsiveComboboxContext()

  return (
    <Combobox.Item
      ref={ref}
      data-slot="combobox-item"
      data-surface={state.pickerSurface}
      className={cn(
        "relative flex w-full cursor-default items-center gap-2 rounded-md py-1.5 pr-8 pl-2 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        "data-[surface=drawer]:min-h-11 data-[surface=drawer]:px-3 data-[surface=drawer]:pr-9 data-[surface=sheet]:min-h-11 data-[surface=sheet]:px-3 data-[surface=sheet]:pr-9",
        !state.virtualized &&
          "[content-visibility:auto] [contain-intrinsic-size:auto_2.75rem]",
        className,
      )}
      {...props}
    >
      {children}
      <Combobox.ItemIndicator
        render={
          <span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center" />
        }
      >
        {CHECK_ICON}
      </Combobox.ItemIndicator>
    </Combobox.Item>
  )
}

export interface ResponsiveComboboxGroupProps extends Omit<
  Combobox.Group.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveComboboxGroup({
  className,
  ...props
}: ResponsiveComboboxGroupProps) {
  return (
    <Combobox.Group
      data-slot="combobox-group"
      className={cn(className)}
      {...props}
    />
  )
}

export interface ResponsiveComboboxLabelProps extends Omit<
  Combobox.GroupLabel.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveComboboxLabel({
  className,
  ...props
}: ResponsiveComboboxLabelProps) {
  return (
    <Combobox.GroupLabel
      data-slot="combobox-label"
      className={cn(
        "px-2 py-1.5 text-xs font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveComboboxCollectionProps = Combobox.Collection.Props

export function ResponsiveComboboxCollection(
  props: ResponsiveComboboxCollectionProps,
) {
  return <Combobox.Collection data-slot="combobox-collection" {...props} />
}

export interface ResponsiveComboboxSeparatorProps extends Omit<
  Combobox.Separator.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveComboboxSeparator({
  className,
  ...props
}: ResponsiveComboboxSeparatorProps) {
  return (
    <Combobox.Separator
      data-slot="combobox-separator"
      className={cn("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  )
}

export interface ResponsiveComboboxEmptyProps extends Omit<
  Combobox.Empty.Props,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Inline-safe empty state built on `<Combobox.Empty>` (`role="status"`
 * `aria-live="polite"`). Uses `empty:p-0` instead of `hidden` so it stays
 * visible when zero items match inside Drawer and Sheet.
 */
export function ResponsiveComboboxEmpty({
  className,
  ...props
}: ResponsiveComboboxEmptyProps) {
  return (
    <Combobox.Empty
      data-slot="combobox-empty"
      className={cn(
        "w-full shrink-0 py-6 text-center text-sm text-muted-foreground empty:p-0",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveComboboxStatusProps extends Omit<
  Combobox.Status.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveComboboxStatus({
  className,
  ...props
}: ResponsiveComboboxStatusProps) {
  return (
    <Combobox.Status
      data-slot="combobox-status"
      className={cn(
        "shrink-0 px-3 py-2 text-center text-xs text-muted-foreground empty:p-0",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveComboboxChipsProps extends Omit<
  Combobox.Chips.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Multi-select chip container adapting across placement and Surface:
 * - Page `"combobox"` (Pattern A): wraps `<Combobox.InputGroup>` for automatic
 *   `Positioner` anchoring and mounts `<Combobox.Chips>`.
 * - Page Drawer/Sheet (Pattern A): renders non-nested chips + sibling trigger
 *   allowing closed chip removal without opening the overlay.
 * - Inside `ResponsiveComboboxContent` on Drawer/Sheet: renders a horizontal
 *   scroll rail with `data-base-ui-swipe-ignore="x"` preserving vertical Drawer
 *   swipe-to-dismiss.
 */
export function ResponsiveComboboxChips({
  className,
  ref,
  ...props
}: ResponsiveComboboxChipsProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const { state } = useResponsiveComboboxContext()

  if (isInsideContent && state.surface !== "combobox") {
    return (
      <Combobox.Chips
        ref={ref}
        data-slot="combobox-chips"
        data-scope="content"
        data-base-ui-swipe-ignore="x"
        className={cn(
          "flex shrink-0 flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-border px-3 py-2 text-sm empty:hidden",
          className,
        )}
        {...props}
      />
    )
  }

  const chips = (
    <Combobox.Chips
      ref={ref}
      data-slot="combobox-chips"
      data-scope={isInsideContent ? "content" : "page"}
      className={cn(
        "flex min-h-8 flex-wrap items-center gap-1 rounded-lg border border-input bg-transparent bg-clip-padding px-2.5 py-1 text-sm transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-3 has-aria-invalid:ring-destructive/20 has-data-[slot=combobox-chip]:px-1 dark:bg-input/30 dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40",
        className,
      )}
      {...props}
    />
  )

  if (state.surface === "combobox" && !isInsideContent) {
    return <Combobox.InputGroup className="w-full">{chips}</Combobox.InputGroup>
  }

  return chips
}

export interface ResponsiveComboboxChipProps extends Omit<
  Combobox.Chip.Props,
  "className"
> {
  readonly showRemove?: boolean | undefined
  readonly removeLabel?: string | undefined
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Multi-select chip with `any-pointer-coarse:min-h-8` sizing and a sibling
 * `ChipRemove` button (`min-w-7 min-h-7`) supporting closed chip removal without
 * opening the Drawer/Sheet.
 */
export function ResponsiveComboboxChip({
  className,
  children,
  showRemove = true,
  removeLabel,
  ref,
  ...props
}: ResponsiveComboboxChipProps) {
  const { state } = useResponsiveComboboxContext()
  const isAdapted = state.surface !== "combobox"
  const resolvedRemoveLabel =
    removeLabel ??
    (typeof children === "string" && children.trim().length > 0
      ? `Remove ${children.trim()}`
      : "Remove")

  return (
    <Combobox.Chip
      ref={ref}
      data-slot="combobox-chip"
      className={cn(
        "flex min-h-6 w-fit shrink-0 items-center justify-center gap-1 rounded-sm bg-muted px-1.5 text-xs font-medium whitespace-nowrap text-foreground any-pointer-coarse:min-h-8 has-disabled:pointer-events-none has-disabled:cursor-not-allowed has-disabled:opacity-50 has-data-[slot=combobox-chip-remove]:pr-0.5",
        className,
      )}
      {...props}
    >
      {children}
      {showRemove ? (
        <Combobox.ChipRemove
          tabIndex={isAdapted ? 0 : undefined}
          aria-label={resolvedRemoveLabel}
          render={<Button variant="ghost" size="icon-xs" />}
          className={cn(
            "relative -ml-0.5 min-h-7 min-w-7 opacity-60 hover:opacity-100 any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-2",
            isAdapted && "after:absolute after:-inset-2",
          )}
          data-slot="combobox-chip-remove"
        >
          {X_ICON}
        </Combobox.ChipRemove>
      ) : null}
    </Combobox.Chip>
  )
}

export interface ResponsiveComboboxChipsInputProps extends Omit<
  Combobox.Input.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLInputElement> | undefined
}

/**
 * Pattern A multi-select chips input:
 * - On `"combobox"` (or inside `Content`): mounts `<Combobox.Input>`.
 * - On the page on Drawer/Sheet: omits `<Combobox.Input>` and renders a sibling
 *   `<DrawerTrigger>` / `<SheetTrigger>` wrapping stock `<Button>` (zero `nested-interactive`).
 */
export function ResponsiveComboboxChipsInput({
  className,
  placeholder,
  disabled: disabledProp,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ref,
  ...props
}: ResponsiveComboboxChipsInputProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const { state, actions, meta } = useResponsiveComboboxContext()
  const overlay = useResponsiveOverlay()
  const { registerInputElement } = actions
  const { setTriggerElement } = overlay.actions
  const resolvedId = isInsideContent ? id : (id ?? meta.rootId)
  const resolvedDisabled = disabledProp ?? state.disabled
  const isReadOnly = state.readOnly
  const isBlocked = resolvedDisabled || isReadOnly

  const attachChipsInputRef = useCallback(
    (node: HTMLInputElement | null) =>
      registerInputElement(node, isInsideContent),
    [isInsideContent, registerInputElement],
  )
  const mergedChipsInputRef = useMergedRefs(attachChipsInputRef, ref)

  const attachChipsTriggerRef = useCallback(
    (node: HTMLElement | null) => {
      setTriggerElement(node)
    },
    [setTriggerElement],
  )

  if (state.surface === "combobox" || isInsideContent) {
    return (
      <Combobox.Input
        ref={mergedChipsInputRef}
        data-slot="combobox-chip-input"
        placeholder={placeholder}
        disabled={resolvedDisabled}
        id={resolvedId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn(
          "min-w-16 flex-1 bg-transparent outline-none any-pointer-coarse:text-base",
          className,
        )}
        {...props}
      />
    )
  }

  const triggerText = placeholder ?? "Add..."
  const visibleLabel = state.isCommittedEmpty
    ? triggerText
    : (placeholder ?? "")
  const forwardedProps = extractAdaptedTriggerProps(
    props as Readonly<Record<string, unknown>>,
  )
  const userOnClick =
    typeof forwardedProps.onClick === "function"
      ? (forwardedProps.onClick as ComponentProps<typeof Button>["onClick"])
      : undefined
  const userOnKeyDown =
    typeof forwardedProps.onKeyDown === "function"
      ? (forwardedProps.onKeyDown as ComponentProps<typeof Button>["onKeyDown"])
      : undefined
  delete forwardedProps.onClick
  delete forwardedProps.onKeyDown

  const adaptedButton = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      id={resolvedId}
      disabled={resolvedDisabled}
      aria-readonly={isReadOnly || undefined}
      data-slot="combobox-chip-trigger"
      data-readonly={isReadOnly ? "" : undefined}
      {...(ariaLabel !== undefined
        ? { "aria-label": ariaLabel }
        : visibleLabel.length === 0 && ariaLabelledBy === undefined
          ? { "aria-label": triggerText }
          : {})}
      {...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {})}
      onClick={(event) => {
        userOnClick?.(event)
        if (isBlocked) {
          event.preventDefault()
        }
      }}
      onKeyDown={(event) => {
        userOnKeyDown?.(event)
        if (isBlocked && isOpenTriggerKey(event.key)) {
          event.preventDefault()
        }
      }}
      className={cn(
        "min-w-16 flex-1 justify-start border-0 px-1 font-normal shadow-none focus-visible:ring-0 aria-expanded:bg-transparent",
        className,
      )}
      {...forwardedProps}
    >
      <span className="truncate text-muted-foreground">{visibleLabel}</span>
    </Button>
  )

  if (state.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={attachChipsTriggerRef}
        nativeButton
        disabled={resolvedDisabled}
        render={adaptedButton}
      />
    )
  }

  return (
    <SheetTrigger
      ref={attachChipsTriggerRef}
      nativeButton
      disabled={resolvedDisabled}
      render={adaptedButton}
    />
  )
}

export type ResponsiveComboboxFooterProps = SelectionCommitFooterProps

export function ResponsiveComboboxFooter({
  className,
  ...props
}: ResponsiveComboboxFooterProps) {
  return (
    <SelectionCommitFooter
      data-slot="responsive-combobox-footer"
      className={className}
      {...props}
    />
  )
}

export function ResponsiveComboboxApply(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitApply data-slot="responsive-combobox-apply" {...props} />
  )
}

export function ResponsiveComboboxClear(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitClear data-slot="responsive-combobox-clear" {...props} />
  )
}

export function ResponsiveComboboxReset(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitReset data-slot="responsive-combobox-reset" {...props} />
  )
}

export function ResponsiveComboboxCancel(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitCancel data-slot="responsive-combobox-cancel" {...props} />
  )
}
