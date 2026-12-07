"use client"

import {
  memo,
  useCallback,
  useId,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from "react"
import { Combobox } from "@base-ui/react/combobox"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { CheckIcon, ChevronDownIcon, SearchIcon, XIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { PickerFieldIsolation } from "@/components/ui/picker-form-field"
import {
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveDrawerContentShell,
  ResponsiveSheetContentShell,
  useDevPostOpenCheck,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayActions,
  useResponsiveOverlayOpen,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import { useSyncedRenderElementId } from "@/lib/react-utils"
import {
  PICKER_SCROLL_BODY_CLASS,
  ResponsivePickerFrame,
  ResponsivePickerHeader,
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
import { Separator } from "@/components/ui/separator"
import { createBlockedTriggerHandlers } from "@/lib/picker-value-utils"
import type { EdgeDirection } from "@/lib/responsive-engine"
import {
  ComboboxContentScopeContext,
  useIsInsideComboboxContent,
  useResponsiveComboboxCommitted,
  useResponsiveComboboxContext,
  useResponsiveComboboxHasInput,
  useResponsiveComboboxStatic,
  useResponsiveComboboxTitleId,
  guardComboboxImeKeyDown,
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
  type ResponsiveComboboxInputProps,
} from "@/components/ui/responsive-combobox-core"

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
const X_ICON = <XIcon aria-hidden="true" className="pointer-events-none" />

const CHECK_ICON = (
  <CheckIcon aria-hidden="true" className="pointer-events-none" />
)

const COMBOBOX_SEPARATOR_ELEMENT = (
  <Separator role="presentation" aria-hidden="true" />
)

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
const ITEM_INDICATOR_SPAN = (
  <span className="pointer-events-none absolute end-2 flex size-4 items-center justify-center" />
)
const INPUT_GROUP_ELEMENT = <InputGroup />
const CHIP_DIV_ELEMENT = <div />
const CHIP_BADGE_ELEMENT = (
  <Badge variant="secondary" render={CHIP_DIV_ELEMENT} />
)
const CHIP_REMOVE_BUTTON_ELEMENT = <Button variant="ghost" size="icon-xs" />
const CHIP_REMOVE_DISABLED_BUTTON_ELEMENT = (
  <Button variant="ghost" size="icon-xs" disabled />
)
const ADAPTED_CHIPS_TRIGGER_BUTTON = (
  <Button
    type="button"
    variant="ghost"
    size="sm"
    data-slot="combobox-chip-trigger"
  />
)

function blockLockedChipEvent(event: {
  readonly preventDefault: () => void
  readonly preventBaseUIHandler: () => void
}) {
  event.preventDefault()
  event.preventBaseUIHandler()
}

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

const ARIA_REQUIRED_ALLOWED_ROLES = new Set<string>([
  "checkbox",
  "columnheader",
  "combobox",
  "grid",
  "gridcell",
  "listbox",
  "radiogroup",
  "rowheader",
  "searchbox",
  "slider",
  "spinbutton",
  "switch",
  "textbox",
  "tree",
  "treegrid",
])

// WAI-ARIA 1.2 / axe-core (`aria-allowed-attr`, WCAG 4.1.2) forbids
// `aria-required` on `role="button"` triggers; auto-emit it only when the
// trigger carries a role that permits `aria-required` (native `required`
// lives on the committed-value form proxy, and `data-required` is always
// stamped on the trigger).
function resolveButtonTriggerAriaRequired(
  required: boolean,
  ariaRequiredProp: ComponentProps<"button">["aria-required"],
  role: unknown,
): ComponentProps<"button">["aria-required"] {
  if (ariaRequiredProp !== undefined) {
    return ariaRequiredProp
  }
  return required &&
    typeof role === "string" &&
    ARIA_REQUIRED_ALLOWED_ROLES.has(role)
    ? true
    : undefined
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
        {X_ICON}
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

const INPUT_ONLY_PROP_KEYS = new Set<string>([
  "accept",
  "alt",
  "autoCapitalize",
  "autoComplete",
  "autoCorrect",
  "capture",
  "checked",
  "defaultChecked",
  "defaultValue",
  "enterKeyHint",
  "formAction",
  "formEncType",
  "formMethod",
  "formNoValidate",
  "formTarget",
  "height",
  "inputMode",
  "list",
  "max",
  "maxLength",
  "min",
  "minLength",
  "multiple",
  "name",
  "onChange",
  "onInput",
  "onInvalid",
  "onSelect",
  "pattern",
  "placeholder",
  "readOnly",
  "render",
  "required",
  "size",
  "spellCheck",
  "src",
  "step",
  "type",
  "value",
  "width",
])

interface ExtractedAdaptedTriggerProps {
  readonly forwardedProps: Record<string, unknown>
  readonly userOnClick: ComponentProps<"button">["onClick"] | undefined
  readonly userOnKeyDown: ComponentProps<"button">["onKeyDown"] | undefined
}

function extractAdaptedTriggerProps(
  source: Readonly<Record<string, unknown>>,
): ExtractedAdaptedTriggerProps {
  const forwardedProps: Record<string, unknown> = {}
  let userOnClick: ComponentProps<"button">["onClick"] | undefined
  let userOnKeyDown: ComponentProps<"button">["onKeyDown"] | undefined

  for (const [key, value] of Object.entries(source)) {
    if (key === "onClick") {
      if (typeof value === "function") {
        userOnClick = value as ComponentProps<"button">["onClick"]
      }
      continue
    }
    if (key === "onKeyDown") {
      if (typeof value === "function") {
        userOnKeyDown = value as ComponentProps<"button">["onKeyDown"]
      }
      continue
    }
    if (!INPUT_ONLY_PROP_KEYS.has(key) && value !== undefined) {
      forwardedProps[key] = value
    }
  }

  return { forwardedProps, userOnClick, userOnKeyDown }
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
        {X_ICON}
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
      {X_ICON}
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
            {X_ICON}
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
                {X_ICON}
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

export type ResponsiveComboboxHeaderProps = ComponentProps<"div">

export function ResponsiveComboboxHeader({
  className,
  ...props
}: ResponsiveComboboxHeaderProps) {
  const staticState = useResponsiveComboboxStatic()

  if (staticState.surface === "drawer") {
    return (
      <ResponsiveAdaptedOverlayHeader
        surface="drawer"
        edge={staticState.edge}
        data-combobox-part="header"
        className={cn("shrink-0 pb-2", className)}
        {...props}
      />
    )
  }

  if (staticState.surface === "sheet") {
    return (
      <ResponsiveAdaptedOverlayHeader
        surface="sheet"
        edge={staticState.edge}
        data-combobox-part="header"
        className={className}
        {...props}
      />
    )
  }

  return (
    <div
      data-slot="responsive-combobox-header"
      data-combobox-part="header"
      className={cn(
        "flex shrink-0 flex-col gap-0.5 px-3 pt-2.5 pb-1",
        className,
      )}
      {...props}
    />
  )
}

const EMPTY_COMBOBOX_TEXT_STATE: Record<string, never> = Object.freeze({})

export interface ResponsiveComboboxTitleProps extends Omit<
  ComponentProps<typeof ResponsiveAdaptedOverlayTitle>,
  "className" | "surface" | "edge"
> {
  readonly className?: string | undefined
}

function ResponsiveComboboxNativeTitle({
  id,
  className,
  style,
  render,
  ref,
  ...props
}: ResponsiveComboboxTitleProps & { readonly id: string }) {
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_COMBOBOX_TEXT_STATE) : style

  return useRender({
    defaultTagName: "h2",
    render,
    ref,
    state: EMPTY_COMBOBOX_TEXT_STATE,
    props: {
      "data-slot": "responsive-combobox-title",
      "data-combobox-part": "title",
      ...mergeProps<"h2">(
        {
          id,
          className: cn("text-sm font-medium text-foreground", className),
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
        },
        props,
      ),
    },
  })
}

export function ResponsiveComboboxTitle({
  id: idProp,
  className,
  render,
  ref,
  ...props
}: ResponsiveComboboxTitleProps) {
  const staticState = useResponsiveComboboxStatic()
  const { registerTitle } = staticState
  const {
    fallbackId,
    syncedId,
    ref: syncedTitleRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({
    render,
    id: idProp,
    ref,
  })

  useIsomorphicLayoutEffect(
    () => registerTitle(syncedId),
    [registerTitle, syncedId],
  )

  if (staticState.surface !== "combobox") {
    return (
      <ResponsiveAdaptedOverlayTitle
        surface={staticState.surface}
        edge={staticState.edge}
        ref={syncedTitleRef}
        id={fallbackId}
        data-combobox-part="title"
        className={className}
        render={render}
        {...props}
      />
    )
  }

  return (
    <ResponsiveComboboxNativeTitle
      ref={syncedTitleRef}
      id={fallbackId}
      className={className}
      render={render}
      {...props}
    />
  )
}

export interface ResponsiveComboboxDescriptionProps extends Omit<
  ComponentProps<typeof ResponsiveAdaptedOverlayDescription>,
  "className" | "surface" | "edge"
> {
  readonly className?: string | undefined
}

function ResponsiveComboboxNativeDescription({
  className,
  style,
  render,
  ref,
  ...props
}: ResponsiveComboboxDescriptionProps) {
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_COMBOBOX_TEXT_STATE) : style

  return useRender({
    defaultTagName: "p",
    render,
    ref,
    state: EMPTY_COMBOBOX_TEXT_STATE,
    props: {
      "data-slot": "responsive-combobox-description",
      "data-combobox-part": "description",
      ...mergeProps<"p">(
        {
          className: cn("text-xs text-muted-foreground", className),
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
        },
        props,
      ),
    },
  })
}

export function ResponsiveComboboxDescription({
  className,
  render,
  ...props
}: ResponsiveComboboxDescriptionProps) {
  const staticState = useResponsiveComboboxStatic()

  if (staticState.surface !== "combobox") {
    return (
      <ResponsiveAdaptedOverlayDescription
        surface={staticState.surface}
        edge={staticState.edge}
        data-combobox-part="description"
        className={className}
        render={render}
        {...props}
      />
    )
  }

  return (
    <ResponsiveComboboxNativeDescription
      className={className}
      render={render}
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

export function ResponsiveComboboxList({
  className,
  ref,
  ...props
}: ResponsiveComboboxListProps) {
  const staticState = useResponsiveComboboxStatic()
  const isAdapted = staticState.surface !== "combobox"

  return (
    <Combobox.List
      ref={ref}
      data-slot="combobox-list"
      data-surface={staticState.surface}
      data-picker-zone={isAdapted ? "body" : undefined}
      data-responsive-overlay-body={isAdapted ? "" : undefined}
      className={cn(
        "min-h-0 flex-1 scroll-py-1 overflow-y-auto overscroll-contain p-1 data-empty:flex-none data-empty:p-0",
        staticState.surface === "drawer" && "p-2",
        staticState.surface === "combobox" && "max-h-72",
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

export const ResponsiveComboboxItem = memo(function ResponsiveComboboxItem({
  className,
  children,
  ref,
  ...props
}: ResponsiveComboboxItemProps) {
  const staticState = useResponsiveComboboxStatic()

  return (
    <Combobox.Item
      ref={ref}
      data-slot="combobox-item"
      data-surface={staticState.pickerSurface}
      className={cn(
        "relative flex w-full cursor-default items-center gap-2 rounded-md py-1.5 ps-2 pe-8 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        "any-pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11 data-[surface=drawer]:px-3 data-[surface=drawer]:pe-9 data-[surface=sheet]:min-h-11 data-[surface=sheet]:px-3 data-[surface=sheet]:pe-9",
        !staticState.virtualized &&
          "[content-visibility:auto] [contain-intrinsic-size:auto_2.75rem]",
        className,
      )}
      {...props}
    >
      {children}
      <Combobox.ItemIndicator render={ITEM_INDICATOR_SPAN}>
        {CHECK_ICON}
      </Combobox.ItemIndicator>
    </Combobox.Item>
  )
})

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
      className={className}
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
  render,
  ...props
}: ResponsiveComboboxSeparatorProps) {
  return (
    <Combobox.Separator
      data-slot="combobox-separator"
      render={render ?? COMBOBOX_SEPARATOR_ELEMENT}
      className={cn(
        "pointer-events-none -mx-1 my-1 data-horizontal:w-auto",
        className,
      )}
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
  const staticState = useResponsiveComboboxStatic()

  if (isInsideContent && staticState.surface !== "combobox") {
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
      render={INPUT_GROUP_ELEMENT}
      data-slot="combobox-chips"
      data-scope={isInsideContent ? "content" : "page"}
      className={cn(
        "h-auto min-h-8 flex-wrap gap-1 px-2.5 py-1 text-sm has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-data-[slot=combobox-chip]:px-1",
        className,
      )}
      {...props}
    />
  )

  if (staticState.surface === "combobox" && !isInsideContent) {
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

export const ResponsiveComboboxChip = memo(function ResponsiveComboboxChip({
  className,
  children,
  showRemove = true,
  removeLabel,
  render,
  ref,
  ...props
}: ResponsiveComboboxChipProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const staticState = useResponsiveComboboxStatic()
  const isOpen = useResponsiveOverlayOpen()
  const isAdapted = staticState.surface !== "combobox"
  // In non-modal staged mode while the overlay is open, page chips render
  // committedValue while Combobox.Root selectedValue holds the divergent
  // Staged Draft; lock page ChipRemove so positional deletion cannot corrupt
  // the wrong Staged Draft entry. Reading staticState.commitMode +
  // useResponsiveOverlayOpen() keeps page chips isolated even on clean->dirty
  // Staged Draft toggles.
  const isPageChipLocked =
    !isInsideContent && staticState.commitMode === "staged" && isOpen
  const resolvedRemoveLabel =
    removeLabel ??
    (typeof children === "string" && children.trim().length > 0
      ? `Remove ${children.trim()}`
      : "Remove")

  return (
    <Combobox.Chip
      ref={ref}
      render={render ?? CHIP_BADGE_ELEMENT}
      data-slot="combobox-chip"
      className={cn(
        "h-auto min-h-6 overflow-visible px-1.5 py-0 any-pointer-coarse:min-h-8 has-disabled:pointer-events-none has-disabled:cursor-not-allowed has-disabled:opacity-50 has-data-[slot=combobox-chip-remove]:pe-0.5",
        className,
      )}
      {...props}
    >
      {children}
      {showRemove ? (
        <Combobox.ChipRemove
          disabled={staticState.disabled || undefined}
          aria-disabled={isPageChipLocked ? "true" : undefined}
          tabIndex={isPageChipLocked ? -1 : isAdapted ? 0 : undefined}
          aria-label={resolvedRemoveLabel}
          onClick={isPageChipLocked ? blockLockedChipEvent : undefined}
          onKeyDown={isPageChipLocked ? blockLockedChipEvent : undefined}
          render={
            staticState.disabled
              ? CHIP_REMOVE_DISABLED_BUTTON_ELEMENT
              : CHIP_REMOVE_BUTTON_ELEMENT
          }
          className={cn(
            "relative -ms-0.5 min-h-7 min-w-7 opacity-60 hover:opacity-100 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2",
            isAdapted
              ? "after:content-['']"
              : "after:content-none any-pointer-coarse:after:content-['']",
            isPageChipLocked && "cursor-not-allowed",
          )}
          data-slot="combobox-chip-remove"
        >
          {X_ICON}
        </Combobox.ChipRemove>
      ) : null}
    </Combobox.Chip>
  )
})

interface AdaptedComboboxChipsTriggerProps {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
  readonly className: string | undefined
  readonly placeholder: string | undefined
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
  readonly mergedAdaptedChipsTriggerRef: Ref<HTMLButtonElement>
  readonly rawProps: Readonly<Record<string, unknown>>
}

function AdaptedComboboxChipsTrigger({
  surface,
  edge,
  className,
  placeholder,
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
  mergedAdaptedChipsTriggerRef,
  rawProps,
}: AdaptedComboboxChipsTriggerProps) {
  const { isCommittedEmpty } = useResponsiveComboboxCommitted()

  const triggerText = placeholder ?? "Add…"
  const visibleLabel = isCommittedEmpty ? triggerText : (placeholder ?? "")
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

  let resolvedChipsAriaLabel: string | undefined = ariaLabel
  if (
    ariaLabel !== undefined &&
    visibleLabel.length > 0 &&
    !ariaLabel.toLowerCase().includes(visibleLabel.toLowerCase())
  ) {
    resolvedChipsAriaLabel = `${ariaLabel}: ${visibleLabel}`
  } else if (
    resolvedChipsAriaLabel === undefined &&
    visibleLabel.length === 0 &&
    ariaLabelledBy === undefined
  ) {
    resolvedChipsAriaLabel = triggerText
  }

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={surface}
      edge={edge}
      ref={mergedAdaptedChipsTriggerRef}
      nativeButton
      id={resolvedId}
      disabled={resolvedDisabled}
      aria-required={resolvedAriaRequired}
      aria-invalid={resolvedAriaInvalid}
      data-required={required ? "" : undefined}
      data-readonly={isReadOnly ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      {...(resolvedChipsAriaLabel !== undefined
        ? { "aria-label": resolvedChipsAriaLabel }
        : {})}
      {...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {})}
      {...(ariaDescribedBy !== undefined
        ? { "aria-describedby": ariaDescribedBy }
        : {})}
      onClick={blockedHandlers.onClick}
      onKeyDown={blockedHandlers.onKeyDown}
      className={cn(
        "min-w-16 flex-1 justify-start border-0 px-1 font-normal shadow-none focus-visible:ring-0 aria-expanded:bg-transparent",
        className,
      )}
      render={ADAPTED_CHIPS_TRIGGER_BUTTON}
      {...(forwardedProps as Record<string, never>)}
    >
      <span className="truncate text-muted-foreground">{visibleLabel}</span>
    </ResponsiveAdaptedOverlayTrigger>
  )
}

export interface ResponsiveComboboxChipsInputProps extends Omit<
  Combobox.Input.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLInputElement> | undefined
}

export function ResponsiveComboboxChipsInput({
  className,
  placeholder,
  disabled: disabledProp,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  "aria-invalid": ariaInvalidProp,
  ref,
  ...props
}: ResponsiveComboboxChipsInputProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const { state, actions, meta } = useResponsiveComboboxContext()
  const { setTriggerElement } = useResponsiveOverlayActions().actions
  const {
    registerInputElement,
    registerTriggerElement,
    handleClosedMultiEscape,
  } = actions
  const resolvedId = isInsideContent ? id : (id ?? meta.rootId)
  const resolvedDisabled = disabledProp ?? state.disabled
  const isReadOnly = state.readOnly
  const isBlocked = resolvedDisabled || isReadOnly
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

  const attachChipsInput = useCallback(
    (node: HTMLInputElement | null) =>
      registerInputElement(node, isInsideContent),
    [isInsideContent, registerInputElement],
  )
  const mergedChipsInputRef = useMergedRefs(attachChipsInput, ref)

  const attachAdaptedChipsTrigger = useCallback(
    (node: HTMLElement | null) => registerTriggerElement(node, false),
    [registerTriggerElement],
  )
  const mergedAdaptedChipsTriggerRef = useMergedRefs<HTMLButtonElement>(
    setTriggerElement,
    attachAdaptedChipsTrigger,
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
        aria-describedby={ariaDescribedBy}
        aria-invalid={resolvedAriaInvalid}
        aria-required={!isInsideContent && state.required ? true : undefined}
        data-required={!isInsideContent && state.required ? "" : undefined}
        data-invalid={isInvalid ? "" : undefined}
        className={cn(
          "min-w-16 flex-1 bg-transparent outline-none any-pointer-coarse:text-base",
          className,
        )}
        {...props}
        onKeyDown={guardComboboxImeKeyDown(
          props.onKeyDown,
          handleClosedMultiEscape,
        )}
        form={props.form ?? (isInsideContent ? "" : meta.form)}
      />
    )
  }

  return (
    <AdaptedComboboxChipsTrigger
      surface={state.surface}
      edge={state.edge}
      className={className}
      placeholder={placeholder}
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
      mergedAdaptedChipsTriggerRef={mergedAdaptedChipsTriggerRef}
      rawProps={props as Readonly<Record<string, unknown>>}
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
