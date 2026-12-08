"use client"

import {
  useCallback,
  useId,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from "react"
import { Combobox } from "@base-ui/react/combobox"
import { cn } from "cn"
import { ChevronDownIcon, SearchIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { PickerFieldIsolation } from "@/components/ui/picker-form-field"
import {
  ComboboxContentScopeContext,
  guardComboboxImeKeyDown,
  useIsInsideComboboxContent,
  useResponsiveComboboxCommitted,
  useResponsiveComboboxContext,
  useResponsiveComboboxHasInput,
  useResponsiveComboboxStatic,
  useResponsiveComboboxTitleId,
  type ResponsiveComboboxInputProps,
} from "@/components/ui/responsive-combobox-core"
import {
  COMBOBOX_X_ICON,
  extractAdaptedTriggerProps,
  resolveButtonTriggerAriaRequired,
} from "@/components/ui/responsive-combobox-parts"
import {
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveDrawerContentShell,
  ResponsiveSheetContentShell,
  useDevPostOpenCheck,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayActions,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import {
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  type PickerInitialFocusFn,
} from "@/components/ui/responsive-picker-frame"
import { createBlockedTriggerHandlers } from "@/lib/picker-value-utils"
import type { EdgeDirection } from "@/lib/responsive-engine"

export {
  ResponsiveCombobox,
  createComboboxItems,
  useComboboxAnchor,
  useComboboxFilter,
  type ResponsiveComboboxDrawerProps,
  type ResponsiveComboboxInputProps,
  type ResponsiveComboboxItemCollection,
  type ResponsiveComboboxProps,
  type ResponsiveComboboxSheetProps,
  type ResponsiveComboboxSurface,
} from "@/components/ui/responsive-combobox-core"
export {
  ResponsiveComboboxApply,
  ResponsiveComboboxCancel,
  ResponsiveComboboxChip,
  ResponsiveComboboxChips,
  ResponsiveComboboxChipsInput,
  ResponsiveComboboxClear,
  ResponsiveComboboxCollection,
  ResponsiveComboboxDescription,
  ResponsiveComboboxEmpty,
  ResponsiveComboboxFooter,
  ResponsiveComboboxGroup,
  ResponsiveComboboxHeader,
  ResponsiveComboboxItem,
  ResponsiveComboboxLabel,
  ResponsiveComboboxList,
  ResponsiveComboboxReset,
  ResponsiveComboboxSeparator,
  ResponsiveComboboxStatus,
  ResponsiveComboboxTitle,
  type ResponsiveComboboxApplyProps,
  type ResponsiveComboboxCancelProps,
  type ResponsiveComboboxChipProps,
  type ResponsiveComboboxChipsInputProps,
  type ResponsiveComboboxChipsProps,
  type ResponsiveComboboxClearProps,
  type ResponsiveComboboxCollectionProps,
  type ResponsiveComboboxDescriptionProps,
  type ResponsiveComboboxEmptyProps,
  type ResponsiveComboboxFooterProps,
  type ResponsiveComboboxGroupProps,
  type ResponsiveComboboxHeaderProps,
  type ResponsiveComboboxItemProps,
  type ResponsiveComboboxLabelProps,
  type ResponsiveComboboxListProps,
  type ResponsiveComboboxResetProps,
  type ResponsiveComboboxSeparatorProps,
  type ResponsiveComboboxStatusProps,
  type ResponsiveComboboxTitleProps,
} from "@/components/ui/responsive-combobox-parts"

const CHEVRON_DOWN_ICON = (
  <ChevronDownIcon
    aria-hidden="true"
    className="pointer-events-none shrink-0 text-muted-foreground"
  />
)

const CHEVRON_DOWN_END_ICON = (
  <ChevronDownIcon
    aria-hidden="true"
    data-icon="inline-end"
    className="pointer-events-none shrink-0 text-muted-foreground"
  />
)

const SEARCH_ICON = <SearchIcon aria-hidden="true" />

function IsolatedInputGroupInput(
  props: ComponentProps<typeof InputGroupInput>,
) {
  return (
    <PickerFieldIsolation>
      <InputGroupInput {...props} />
    </PickerFieldIsolation>
  )
}

const ISOLATED_INPUT_GROUP_INPUT = <IsolatedInputGroupInput />
const COMBOBOX_TRIGGER_ELEMENT = <Combobox.Trigger />
const INPUT_GROUP_ICON_XS_BUTTON = (
  <InputGroupButton variant="ghost" size="icon-xs" />
)
const COMBOBOX_INPUT_GROUP_ELEMENT = (
  <InputGroup data-combobox-part="input-group" />
)
const ADAPTED_INPUT_TRIGGER_BUTTON = (
  <Button
    type="button"
    variant="ghost"
    data-slot="input-group-control"
    className="h-full min-w-0 flex-1 justify-start rounded-none border-0 px-2.5 font-normal shadow-none focus-visible:ring-0 aria-expanded:bg-transparent data-placeholder:text-muted-foreground"
  />
)

const COARSE_ICON_HIT_PAD_CLASS =
  "relative after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-none any-pointer-coarse:after:content-['']"

export type ResponsiveComboboxValueProps = Combobox.Value.Props

function StagedPageComboboxValue({
  children,
  placeholder,
  hasNullItemLabel,
}: ResponsiveComboboxValueProps & { readonly hasNullItemLabel: boolean }) {
  const { committedValue, committedLabel, isCommittedEmpty } =
    useResponsiveComboboxCommitted()

  if (typeof children === "function") {
    return <>{children(committedValue)}</>
  }
  if (children != null) {
    return <>{children}</>
  }
  if (isCommittedEmpty && placeholder != null && !hasNullItemLabel) {
    return <>{placeholder}</>
  }
  return <>{committedLabel}</>
}

/**
 * Displays the current combobox value.
 * - On the page (`!isInsideContent`) in `"staged"` mode, reads `committedValue`
 *   so background triggers and chips never flicker while editing a Staged Draft.
 * - Inside `ResponsiveComboboxContent` or in `"immediate"` mode, reads the live
 *   `Combobox.Root` value.
 */
export function ResponsiveComboboxValue({
  children,
  placeholder,
}: ResponsiveComboboxValueProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const staticState = useResponsiveComboboxStatic()
  const { meta } = useResponsiveComboboxContext()

  if (!isInsideContent && staticState.commitMode === "staged") {
    return (
      <StagedPageComboboxValue
        placeholder={placeholder}
        hasNullItemLabel={meta.hasNullItemLabel}
      >
        {children}
      </StagedPageComboboxValue>
    )
  }

  return <Combobox.Value placeholder={placeholder}>{children}</Combobox.Value>
}

export interface ResponsiveComboboxTriggerProps extends Omit<
  Combobox.Trigger.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

export function ResponsiveComboboxTrigger({
  className,
  children,
  id: idProp,
  disabled: disabledProp,
  "aria-invalid": ariaInvalidProp,
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  "aria-required": ariaRequiredProp,
  onClick,
  onKeyDown,
  ref,
  ...props
}: ResponsiveComboboxTriggerProps) {
  const staticState = useResponsiveComboboxStatic()
  const { setTriggerElement } = useResponsiveOverlayActions().actions
  const { registerTriggerElement } = staticState
  const resolvedId = idProp ?? staticState.rootId
  const resolvedDisabled = disabledProp ?? staticState.disabled
  const resolvedAriaInvalid = ariaInvalidProp ?? staticState.fieldAriaInvalid
  const resolvedAriaLabelledBy =
    ariaLabelledByProp ?? staticState.fieldAriaLabelledBy
  const resolvedAriaDescribedBy =
    ariaDescribedByProp ?? staticState.fieldAriaDescribedBy
  const resolvedAriaRequired = resolveButtonTriggerAriaRequired(
    staticState.required,
    ariaRequiredProp,
    props.role,
  )
  const isReadOnly = staticState.readOnly
  const isBlocked = resolvedDisabled || isReadOnly

  const attachPageTrigger = useCallback(
    (node: HTMLButtonElement | null) => registerTriggerElement(node, true),
    [registerTriggerElement],
  )
  const mergedRef = useMergedRefs<HTMLButtonElement>(
    setTriggerElement,
    attachPageTrigger,
    ref,
  )
  const blockedHandlers = createBlockedTriggerHandlers(
    isBlocked,
    onClick,
    onKeyDown,
  )

  const sharedClassName = cn(
    "inline-flex items-center justify-between gap-2",
    className,
  )
  const triggerContent = (
    <>
      {children}
      {CHEVRON_DOWN_END_ICON}
    </>
  )

  if (staticState.surface !== "combobox") {
    return (
      <ResponsiveAdaptedOverlayTrigger
        surface={staticState.surface}
        edge={staticState.edge}
        ref={mergedRef}
        id={resolvedId}
        data-slot="combobox-trigger"
        disabled={resolvedDisabled}
        aria-invalid={resolvedAriaInvalid}
        aria-labelledby={resolvedAriaLabelledBy}
        aria-describedby={resolvedAriaDescribedBy}
        aria-required={resolvedAriaRequired}
        data-required={staticState.required ? "" : undefined}
        data-readonly={isReadOnly ? "" : undefined}
        onClick={blockedHandlers.onClick}
        onKeyDown={blockedHandlers.onKeyDown}
        className={sharedClassName}
        {...(props as Omit<
          ComponentProps<typeof ResponsiveAdaptedOverlayTrigger>,
          | "surface"
          | "edge"
          | "ref"
          | "id"
          | "disabled"
          | "onClick"
          | "onKeyDown"
          | "className"
        >)}
      >
        {triggerContent}
      </ResponsiveAdaptedOverlayTrigger>
    )
  }

  return (
    <Combobox.Trigger
      ref={mergedRef}
      id={resolvedId}
      data-slot="combobox-trigger"
      disabled={resolvedDisabled}
      aria-invalid={resolvedAriaInvalid}
      aria-labelledby={resolvedAriaLabelledBy}
      aria-describedby={resolvedAriaDescribedBy}
      aria-required={resolvedAriaRequired}
      data-required={staticState.required ? "" : undefined}
      data-readonly={isReadOnly ? "" : undefined}
      onClick={blockedHandlers.onClick}
      onKeyDown={blockedHandlers.onKeyDown}
      className={sharedClassName}
      {...props}
    >
      {triggerContent}
    </Combobox.Trigger>
  )
}

interface AdaptedComboboxSearchHeaderProps extends Omit<
  Combobox.Input.Props,
  "className"
> {
  readonly headerDataSlot: string
  readonly inputDataAttr: "input" | "search"
  readonly groupClassName?: string | undefined
  readonly inputClassName?: string | undefined
  readonly showClearButton: boolean
  readonly clearSearchLabel: string
  readonly children?: ReactNode | undefined
  readonly inputRef: Ref<HTMLInputElement>
}

function AdaptedSearchClearButton({
  clearSearchLabel,
  disabled,
  onClear,
}: {
  readonly clearSearchLabel: string
  readonly disabled: boolean | undefined
  readonly onClear: () => void
}) {
  const hasInputValue = useResponsiveComboboxHasInput()
  if (!hasInputValue) {
    return null
  }
  return (
    <InputGroupAddon align="inline-end">
      <InputGroupButton
        variant="ghost"
        size="icon-sm"
        aria-label={clearSearchLabel}
        disabled={disabled}
        onClick={onClear}
        className="relative after:absolute after:-inset-1.5"
      >
        {COMBOBOX_X_ICON}
      </InputGroupButton>
    </InputGroupAddon>
  )
}

function AdaptedComboboxSearchHeader({
  headerDataSlot,
  inputDataAttr,
  groupClassName,
  inputClassName,
  showClearButton,
  clearSearchLabel,
  disabled,
  placeholder,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  onKeyDown,
  children,
  inputRef,
  ...props
}: AdaptedComboboxSearchHeaderProps) {
  const { actions } = useResponsiveComboboxContext()

  return (
    <ResponsivePickerHeader
      data-slot={headerDataSlot}
      className="border-b border-border p-2"
    >
      <InputGroup
        data-combobox-part="input-group"
        data-base-ui-swipe-ignore=""
        className={cn("any-pointer-coarse:min-h-11", groupClassName)}
      >
        <InputGroupAddon align="inline-start">{SEARCH_ICON}</InputGroupAddon>
        <Combobox.Input
          ref={inputRef}
          {...(inputDataAttr === "search"
            ? { "data-combobox-search": "" }
            : { "data-combobox-input": "" })}
          disabled={disabled}
          placeholder={placeholder}
          id={id}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          className={cn("any-pointer-coarse:text-base", inputClassName)}
          render={ISOLATED_INPUT_GROUP_INPUT}
          {...props}
          onKeyDown={guardComboboxImeKeyDown(onKeyDown)}
          form={props.form ?? ""}
        />
        {showClearButton ? (
          <AdaptedSearchClearButton
            clearSearchLabel={clearSearchLabel}
            disabled={disabled}
            onClear={actions.clearSearchQuery}
          />
        ) : null}
        {children}
      </InputGroup>
    </ResponsivePickerHeader>
  )
}

function PatternBClearAddon({
  clearSearchLabel,
  disabled,
  onClear,
}: {
  readonly clearSearchLabel: string
  readonly disabled: boolean
  readonly onClear: () => void
}) {
  const hasInputValue = useResponsiveComboboxHasInput()
  if (!hasInputValue) {
    return null
  }
  return (
    <InputGroupAddon align="inline-end">
      <InputGroupButton
        variant="ghost"
        size="icon-xs"
        aria-label={clearSearchLabel}
        disabled={disabled}
        onClick={onClear}
        className={COARSE_ICON_HIT_PAD_CLASS}
      >
        {COMBOBOX_X_ICON}
      </InputGroupButton>
    </InputGroupAddon>
  )
}

function PatternBClearButton({
  clearSearchLabel,
  disabled,
  onClear,
}: {
  readonly clearSearchLabel: string
  readonly disabled: boolean
  readonly onClear: () => void
}) {
  const hasInputValue = useResponsiveComboboxHasInput()
  if (!hasInputValue) {
    return null
  }
  return (
    <InputGroupButton
      variant="ghost"
      size="icon-xs"
      aria-label={clearSearchLabel}
      disabled={disabled}
      onClick={onClear}
      className={COARSE_ICON_HIT_PAD_CLASS}
    >
      {COMBOBOX_X_ICON}
    </InputGroupButton>
  )
}

interface AdaptedComboboxInputTriggerProps {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
  readonly className: string | undefined
  readonly placeholder: string | undefined
  readonly showTrigger: boolean
  readonly showClear: boolean
  readonly clearLabel: string
  readonly resolvedId: string | undefined
  readonly resolvedDisabled: boolean
  readonly required: boolean
  readonly isReadOnly: boolean
  readonly isBlocked: boolean
  readonly isInvalid: boolean
  readonly resolvedAriaInvalid: ComponentProps<"input">["aria-invalid"]
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
  readonly ariaDescribedBy: string | undefined
  readonly mergedAdaptedTriggerRef: Ref<HTMLButtonElement>
  readonly clearCommitted: () => void
  readonly rawProps: Readonly<Record<string, unknown>>
  readonly children: ReactNode
}

function AdaptedComboboxInputTrigger({
  surface,
  edge,
  className,
  placeholder,
  showTrigger,
  showClear,
  clearLabel,
  resolvedId,
  resolvedDisabled,
  required,
  isReadOnly,
  isBlocked,
  isInvalid,
  resolvedAriaInvalid,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  mergedAdaptedTriggerRef,
  clearCommitted,
  rawProps,
  children,
}: AdaptedComboboxInputTriggerProps) {
  const valueTextId = useId()
  const { committedLabel, isCommittedEmpty } = useResponsiveComboboxCommitted()

  const showAdaptedClear = showClear && !isCommittedEmpty
  const displayText = isCommittedEmpty ? (placeholder ?? "") : committedLabel

  let adaptedTriggerAriaLabel: string | undefined = ariaLabel
  if (
    ariaLabel !== undefined &&
    displayText.length > 0 &&
    !ariaLabel.toLowerCase().includes(displayText.toLowerCase())
  ) {
    adaptedTriggerAriaLabel = `${ariaLabel}: ${displayText}`
  }

  const shouldExposeSelectedValue = !isCommittedEmpty && displayText.length > 0

  let resolvedAriaLabelledBy: string | undefined = ariaLabelledBy
  if (ariaLabelledBy !== undefined && shouldExposeSelectedValue) {
    resolvedAriaLabelledBy = `${ariaLabelledBy} ${valueTextId}`
  }

  let resolvedAriaDescribedBy: string | undefined = ariaDescribedBy
  if (
    adaptedTriggerAriaLabel === undefined &&
    ariaLabelledBy === undefined &&
    resolvedId !== undefined &&
    shouldExposeSelectedValue
  ) {
    resolvedAriaDescribedBy =
      ariaDescribedBy !== undefined
        ? `${valueTextId} ${ariaDescribedBy}`
        : valueTextId
  }

  const { forwardedProps, userOnClick, userOnKeyDown } =
    extractAdaptedTriggerProps(rawProps)
  const resolvedAriaRequired = resolveButtonTriggerAriaRequired(
    required,
    rawProps["aria-required"] as ComponentProps<"button">["aria-required"],
    rawProps["role"],
  )
  const blockedHandlers = createBlockedTriggerHandlers(
    isBlocked,
    userOnClick,
    userOnKeyDown,
  )

  return (
    <InputGroup
      data-combobox-part="input-group"
      className={cn("w-auto", className)}
    >
      <ResponsiveAdaptedOverlayTrigger
        surface={surface}
        edge={edge}
        ref={mergedAdaptedTriggerRef}
        nativeButton
        id={resolvedId}
        disabled={resolvedDisabled}
        aria-required={resolvedAriaRequired}
        aria-invalid={resolvedAriaInvalid}
        data-required={required ? "" : undefined}
        data-readonly={isReadOnly ? "" : undefined}
        data-invalid={isInvalid ? "" : undefined}
        data-placeholder={isCommittedEmpty ? "" : undefined}
        {...(adaptedTriggerAriaLabel !== undefined
          ? { "aria-label": adaptedTriggerAriaLabel }
          : {})}
        {...(resolvedAriaLabelledBy !== undefined
          ? { "aria-labelledby": resolvedAriaLabelledBy }
          : {})}
        {...(resolvedAriaDescribedBy !== undefined
          ? { "aria-describedby": resolvedAriaDescribedBy }
          : {})}
        onClick={blockedHandlers.onClick}
        onKeyDown={blockedHandlers.onKeyDown}
        render={ADAPTED_INPUT_TRIGGER_BUTTON}
        {...(forwardedProps as Record<string, never>)}
      >
        <span id={valueTextId} className="min-w-0 flex-1 truncate text-start">
          {displayText}
        </span>
        {showTrigger && !showAdaptedClear ? CHEVRON_DOWN_END_ICON : null}
      </ResponsiveAdaptedOverlayTrigger>
      {showAdaptedClear ? (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            data-slot="combobox-clear"
            variant="ghost"
            size="icon-xs"
            aria-label={clearLabel}
            disabled={resolvedDisabled}
            aria-disabled={isReadOnly || undefined}
            tabIndex={isReadOnly ? -1 : undefined}
            onClick={clearCommitted}
            className="relative after:absolute after:-inset-2.5 aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            {COMBOBOX_X_ICON}
          </InputGroupButton>
        </InputGroupAddon>
      ) : null}
      {children}
    </InputGroup>
  )
}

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
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  "aria-invalid": ariaInvalidProp,
  ref,
  ...props
}: ResponsiveComboboxInputProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const { state, actions, meta } = useResponsiveComboboxContext()
  const { setTriggerElement } = useResponsiveOverlayActions().actions
  const {
    registerInputElement,
    registerTriggerElement,
    clearCommitted,
    clearSearchQuery,
    handleClosedMultiEscape,
  } = actions
  const resolvedId = isInsideContent ? id : (id ?? meta.rootId)
  const resolvedDisabled = disabledProp ?? state.disabled
  const isReadOnly = state.readOnly
  const isBlocked = resolvedDisabled || isReadOnly
  const showTrigger = showTriggerProp ?? !isInsideContent
  const ariaLabelledBy =
    ariaLabelledByProp ??
    (!isInsideContent ? meta.fieldAriaLabelledBy : undefined)
  const ariaDescribedBy =
    ariaDescribedByProp ??
    (!isInsideContent ? meta.fieldAriaDescribedBy : undefined)
  const resolvedAriaInvalid =
    ariaInvalidProp ?? (!isInsideContent ? meta.fieldAriaInvalid : undefined)
  const isInvalid =
    resolvedAriaInvalid === true || resolvedAriaInvalid === "true"

  const attachInput = useCallback(
    (node: HTMLInputElement | null) =>
      registerInputElement(node, isInsideContent),
    [isInsideContent, registerInputElement],
  )
  const mergedInputRef = useMergedRefs(attachInput, ref)

  const attachAdaptedTrigger = useCallback(
    (node: HTMLElement | null) => registerTriggerElement(node, false),
    [registerTriggerElement],
  )
  const mergedAdaptedTriggerRef = useMergedRefs<HTMLButtonElement>(
    setTriggerElement,
    attachAdaptedTrigger,
  )

  if (state.surface === "combobox") {
    const showPatternBClearSlot = isInsideContent && showClear
    const showPatternAClear = !isInsideContent && showClear
    const hasStaticAddon = showPatternAClear || showTrigger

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
          aria-invalid={resolvedAriaInvalid}
          aria-required={!isInsideContent && state.required ? true : undefined}
          data-required={!isInsideContent && state.required ? "" : undefined}
          data-invalid={isInvalid ? "" : undefined}
          render={ISOLATED_INPUT_GROUP_INPUT}
          {...props}
          onKeyDown={guardComboboxImeKeyDown(
            props.onKeyDown,
            handleClosedMultiEscape,
          )}
          form={props.form ?? (isInsideContent ? "" : meta.form)}
        />
        {hasStaticAddon ? (
          <InputGroupAddon align="inline-end">
            {showTrigger ? (
              <InputGroupButton
                size="icon-xs"
                variant="ghost"
                aria-label={triggerLabel}
                render={COMBOBOX_TRIGGER_ELEMENT}
                data-slot="input-group-button"
                className={cn(
                  COARSE_ICON_HIT_PAD_CLASS,
                  "group-has-data-[slot=combobox-clear]/input-group:hidden data-pressed:bg-transparent",
                )}
                disabled={resolvedDisabled}
              >
                {CHEVRON_DOWN_ICON}
              </InputGroupButton>
            ) : null}
            {showPatternAClear ? (
              <Combobox.Clear
                data-slot="combobox-clear"
                aria-label={clearLabel}
                disabled={resolvedDisabled}
                aria-disabled={isReadOnly || undefined}
                className={cn(
                  COARSE_ICON_HIT_PAD_CLASS,
                  "aria-disabled:pointer-events-none aria-disabled:opacity-50",
                )}
                render={INPUT_GROUP_ICON_XS_BUTTON}
              >
                {COMBOBOX_X_ICON}
              </Combobox.Clear>
            ) : null}
            {showPatternBClearSlot ? (
              <PatternBClearButton
                clearSearchLabel={clearSearchLabel}
                disabled={resolvedDisabled}
                onClear={clearSearchQuery}
              />
            ) : null}
          </InputGroupAddon>
        ) : showPatternBClearSlot ? (
          <PatternBClearAddon
            clearSearchLabel={clearSearchLabel}
            disabled={resolvedDisabled}
            onClear={clearSearchQuery}
          />
        ) : null}
        {children}
      </>
    )

    if (isInsideContent) {
      return (
        <InputGroup
          data-combobox-part="input-group"
          className={cn("m-1 mb-0 w-auto shadow-none", className)}
        >
          {nativeInputInner}
        </InputGroup>
      )
    }

    return (
      <Combobox.InputGroup
        className={cn("w-auto", className)}
        render={COMBOBOX_INPUT_GROUP_ELEMENT}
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

  return (
    <AdaptedComboboxInputTrigger
      surface={state.surface}
      edge={state.edge}
      className={className}
      placeholder={placeholder}
      showTrigger={showTrigger}
      showClear={showClear}
      clearLabel={clearLabel}
      resolvedId={resolvedId}
      resolvedDisabled={resolvedDisabled}
      required={state.required}
      isReadOnly={isReadOnly}
      isBlocked={isBlocked}
      isInvalid={isInvalid}
      resolvedAriaInvalid={resolvedAriaInvalid}
      ariaLabel={ariaLabel}
      ariaLabelledBy={ariaLabelledBy}
      ariaDescribedBy={ariaDescribedBy}
      mergedAdaptedTriggerRef={mergedAdaptedTriggerRef}
      clearCommitted={clearCommitted}
      rawProps={props as Readonly<Record<string, unknown>>}
    >
      {children}
    </AdaptedComboboxInputTrigger>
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

export function ResponsiveComboboxSearch({
  placeholder = "Search…",
  clearLabel = "Clear search",
  className,
  disabled: disabledProp,
  ref,
  ...props
}: ResponsiveComboboxSearchProps) {
  const staticState = useResponsiveComboboxStatic()
  const { registerInputElement } = staticState

  const attachSearchInput = useCallback(
    (node: HTMLInputElement | null) => registerInputElement(node, true),
    [registerInputElement],
  )
  const mergedSearchRef = useMergedRefs(attachSearchInput, ref)

  if (staticState.surface === "combobox") {
    return null
  }

  return (
    <AdaptedComboboxSearchHeader
      headerDataSlot="responsive-combobox-search-header"
      inputDataAttr="search"
      inputClassName={className}
      showClearButton={true}
      clearSearchLabel={clearLabel}
      disabled={disabledProp ?? staticState.disabled}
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
  const activeTitleId = useResponsiveComboboxTitleId()
  const overlay = useResponsiveOverlay()
  const mergedPopupRef = useMergedRefs(actions.registerPopupElement, ref)

  const isAdapted = state.surface !== "combobox"
  const checkHasInitialFocusTarget = meta.hasInitialFocusTarget

  useDevPostOpenCheck({
    active: isAdapted && overlay.state.open,
    check: () => {
      if (checkHasInitialFocusTarget()) {
        return false
      }
      console.warn(
        "[shadcn-extended] ResponsiveCombobox: Content opened on Drawer/Sheet with `initialFocusRef.current === null`. Render <ResponsiveComboboxSearch /> (Pattern A) or <ResponsiveComboboxInput /> (Pattern B) inside <ResponsiveComboboxContent> so focus and filtering work on adapted Surfaces.",
      )
      return true
    },
  })

  if (state.surface === "drawer") {
    const edge: EdgeDirection = state.edge ?? "bottom"
    const resolvedAriaLabel =
      ariaLabelProp ??
      (ariaLabelledByProp === undefined && activeTitleId === null
        ? "Combobox"
        : undefined)

    return (
      <ResponsiveDrawerContentShell
        ref={mergedPopupRef}
        edge={edge}
        data-combobox-content=""
        innerDataSlot="responsive-combobox-inner"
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
      (ariaLabelledByProp === undefined && activeTitleId === null
        ? "Combobox"
        : undefined)

    return (
      <ResponsiveSheetContentShell
        ref={mergedPopupRef}
        edge={edge}
        open={overlay.state.open}
        modal={overlay.state.modal}
        showCloseButton={showCloseButton}
        data-combobox-content=""
        initialFocus={
          (initialFocusProp ?? meta.initialFocus) as ComponentProps<
            typeof ResponsiveSheetContentShell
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
          ComponentProps<typeof ResponsiveSheetContentShell>,
          "className" | "edge"
        >)}
      >
        <ResponsivePickerFrame surface="sheet" edge={edge}>
          <ComboboxContentScopeContext value={true}>
            {children}
          </ComboboxContentScopeContext>
        </ResponsivePickerFrame>
      </ResponsiveSheetContentShell>
    )
  }

  const nativeAriaLabelledBy =
    ariaLabelledByProp ??
    (ariaLabelProp === undefined && activeTitleId !== null
      ? activeTitleId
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
