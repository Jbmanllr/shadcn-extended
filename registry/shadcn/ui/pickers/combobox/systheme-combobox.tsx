"use client"

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react"
import { Combobox } from "@base-ui/react/combobox"
import { cn } from "cn"
import { ChevronDownIcon, SearchIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DrawerSurfaceContent,
  DrawerSurfaceTrigger,
} from "@/components/ui/drawer-surface"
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
  useSysthemeComboboxCommitted,
  useSysthemeComboboxContext,
  useSysthemeComboboxHasInput,
  useSysthemeComboboxOpen,
  useSysthemeComboboxOverlay,
  useSysthemeComboboxStatic,
  useSysthemeComboboxTitleId,
  type SysthemeComboboxInputProps,
} from "@/components/ui/systheme-combobox-core"
import {
  COMBOBOX_X_ICON,
  blockLockedChipEvent,
  filterAdaptedTriggerProps,
  resolveButtonTriggerAriaRequired,
} from "@/components/ui/systheme-combobox-parts"
import {
  RETURN_FALSE,
  type PolymorphicComboboxInputProps,
} from "@/components/ui/systheme-combobox-helpers"
import {
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  type PickerInitialFocusFn,
} from "@/components/ui/responsive-picker-frame"
import {
  type OverlaySheetSurfaceAdapter,
  type OverlaySheetSurfaceContentProps,
  type OverlaySheetSurfaceTriggerProps,
  type OverlaySurfaceFinalFocus,
} from "@/lib/overlay-surface-contract"
import { createBlockedTriggerHandlers } from "@/lib/picker-value-utils"
import { useMergedRefs } from "@/lib/react-utils"
import { isDevEnvironment, type EdgeDirection } from "@/lib/responsive-engine"

export {
  SysthemeCombobox,
  createComboboxItems,
  useComboboxAnchor,
  useComboboxFilter,
  type SysthemeComboboxDrawerProps,
  type SysthemeComboboxInputProps,
  type SysthemeComboboxItemCollection,
  type SysthemeComboboxProps,
  type SysthemeComboboxSheetProps,
  type SysthemeComboboxSurface,
} from "@/components/ui/systheme-combobox-core"
export {
  SysthemeComboboxApply,
  SysthemeComboboxCancel,
  SysthemeComboboxChip,
  SysthemeComboboxChips,
  SysthemeComboboxChipsInput,
  SysthemeComboboxClear,
  SysthemeComboboxCollection,
  SysthemeComboboxDescription,
  SysthemeComboboxEmpty,
  SysthemeComboboxFooter,
  SysthemeComboboxGroup,
  SysthemeComboboxHeader,
  SysthemeComboboxItem,
  SysthemeComboboxLabel,
  SysthemeComboboxList,
  SysthemeComboboxReset,
  SysthemeComboboxSeparator,
  SysthemeComboboxStatus,
  SysthemeComboboxTitle,
  type SysthemeComboboxApplyProps,
  type SysthemeComboboxCancelProps,
  type SysthemeComboboxChipProps,
  type SysthemeComboboxChipsInputProps,
  type SysthemeComboboxChipsProps,
  type SysthemeComboboxClearProps,
  type SysthemeComboboxCollectionProps,
  type SysthemeComboboxDescriptionProps,
  type SysthemeComboboxEmptyProps,
  type SysthemeComboboxFooterProps,
  type SysthemeComboboxGroupProps,
  type SysthemeComboboxHeaderProps,
  type SysthemeComboboxItemProps,
  type SysthemeComboboxLabelProps,
  type SysthemeComboboxListProps,
  type SysthemeComboboxResetProps,
  type SysthemeComboboxSeparatorProps,
  type SysthemeComboboxStatusProps,
  type SysthemeComboboxTitleProps,
} from "@/components/ui/systheme-combobox-parts"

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

export type SysthemeComboboxValueProps = Combobox.Value.Props

function StagedPageComboboxValue({
  children,
  placeholder,
  hasNullItemLabel,
}: SysthemeComboboxValueProps & { readonly hasNullItemLabel: boolean }) {
  const { committedValue, committedLabel, isCommittedEmpty } =
    useSysthemeComboboxCommitted()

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
 * - Inside `SysthemeComboboxContent` or in `"immediate"` mode, reads the live
 *   `Combobox.Root` value.
 */
export function SysthemeComboboxValue({
  children,
  placeholder,
}: SysthemeComboboxValueProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const staticState = useSysthemeComboboxStatic()
  const { meta } = useSysthemeComboboxContext()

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

export interface SysthemeComboboxTriggerProps extends Omit<
  Combobox.Trigger.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

export function SysthemeComboboxTrigger({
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
  onFocus,
  onBlur,
  ref,
  ...props
}: SysthemeComboboxTriggerProps) {
  const staticState = useSysthemeComboboxStatic()
  const overlay = useSysthemeComboboxOverlay()
  const hasPageInput = useSyncExternalStore(
    staticState.subscribeHasPageInput,
    staticState.getHasPageInput,
    RETURN_FALSE,
  )
  const { getTriggerProps } = overlay
  const { registerTriggerElement } = staticState
  const resolvedId = idProp ?? staticState.rootId
  const resolvedDisabled = disabledProp ?? staticState.disabled
  const resolvedAriaInvalid = ariaInvalidProp ?? staticState.fieldAriaInvalid
  const resolvedAriaLabelledBy =
    ariaLabelledByProp ?? staticState.fieldAriaLabelledBy
  const resolvedAriaDescribedBy =
    ariaDescribedByProp ?? staticState.fieldAriaDescribedBy
  const effectiveTriggerRole =
    staticState.surface === "combobox"
      ? (props.role ?? (hasPageInput ? undefined : "combobox"))
      : props.role
  const resolvedAriaRequired = resolveButtonTriggerAriaRequired(
    staticState.required,
    ariaRequiredProp,
    effectiveTriggerRole,
  )
  const isReadOnly = staticState.readOnly
  const isBlocked = resolvedDisabled || isReadOnly

  const attachPageTrigger = useCallback(
    (node: HTMLButtonElement | null) => registerTriggerElement(node, true),
    [registerTriggerElement],
  )
  const overlayTriggerProps = useMemo(
    () => getTriggerProps(),
    [getTriggerProps],
  )
  const mergedRef = useMergedRefs<HTMLButtonElement>(
    overlayTriggerProps.ref,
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

  const handleTriggerFocus: SysthemeComboboxTriggerProps["onFocus"] =
    onFocus !== undefined || staticState.onFieldFocus !== undefined
      ? (event) => {
          onFocus?.(event)
          staticState.onFieldFocus?.()
        }
      : undefined
  const handleTriggerBlur: SysthemeComboboxTriggerProps["onBlur"] =
    onBlur !== undefined || staticState.onFieldBlur !== undefined
      ? (event) => {
          onBlur?.(event)
          staticState.onFieldBlur?.(event.relatedTarget)
        }
      : undefined

  if (staticState.surface !== "combobox") {
    const sharedAdaptedProps = {
      edge: staticState.edge,
      ref: mergedRef,
      id: resolvedId,
      "data-slot": "combobox-trigger",
      disabled: resolvedDisabled,
      "aria-invalid": resolvedAriaInvalid,
      "aria-labelledby": resolvedAriaLabelledBy,
      "aria-describedby": resolvedAriaDescribedBy,
      "aria-required": resolvedAriaRequired,
      "data-required": staticState.required ? "" : undefined,
      "data-readonly": isReadOnly ? "" : undefined,
      onClick: (
        event: Parameters<
          NonNullable<SysthemeComboboxTriggerProps["onClick"]>
        >[0],
      ) => {
        blockedHandlers.onClick(event)
        if (!event.defaultPrevented) {
          overlayTriggerProps.onClick(event)
        }
      },
      onKeyDown: blockedHandlers.onKeyDown,
      ...(handleTriggerFocus !== undefined
        ? { onFocus: handleTriggerFocus }
        : {}),
      ...(handleTriggerBlur !== undefined ? { onBlur: handleTriggerBlur } : {}),
      className: sharedClassName,
    }

    if (staticState.surface === "sheet" && overlay.sheetSurface !== undefined) {
      const SheetTriggerPart = overlay.sheetSurface.Trigger
      return (
        <SheetTriggerPart
          {...(props as Omit<
            OverlaySheetSurfaceTriggerProps,
            keyof typeof sharedAdaptedProps
          >)}
          {...sharedAdaptedProps}
        >
          {triggerContent}
        </SheetTriggerPart>
      )
    }

    return (
      <DrawerSurfaceTrigger
        {...sharedAdaptedProps}
        {...(props as Omit<
          ComponentProps<typeof DrawerSurfaceTrigger>,
          keyof typeof sharedAdaptedProps
        >)}
      >
        {triggerContent}
      </DrawerSurfaceTrigger>
    )
  }

  return (
    <Combobox.Trigger
      ref={mergedRef}
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      data-slot="combobox-trigger"
      disabled={resolvedDisabled}
      {...(resolvedAriaInvalid !== undefined
        ? { "aria-invalid": resolvedAriaInvalid }
        : {})}
      {...(resolvedAriaLabelledBy !== undefined
        ? { "aria-labelledby": resolvedAriaLabelledBy }
        : {})}
      {...(resolvedAriaDescribedBy !== undefined
        ? { "aria-describedby": resolvedAriaDescribedBy }
        : {})}
      {...(resolvedAriaRequired !== undefined
        ? { "aria-required": resolvedAriaRequired }
        : {})}
      data-required={staticState.required ? "" : undefined}
      data-readonly={isReadOnly ? "" : undefined}
      onClick={(event) => {
        blockedHandlers.onClick(event)
        if (!event.defaultPrevented) {
          overlayTriggerProps.onClick(event)
        }
      }}
      onKeyDown={blockedHandlers.onKeyDown}
      {...(handleTriggerFocus !== undefined
        ? { onFocus: handleTriggerFocus }
        : {})}
      {...(handleTriggerBlur !== undefined
        ? { onBlur: handleTriggerBlur }
        : {})}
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
  const hasInputValue = useSysthemeComboboxHasInput()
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
  const { state, actions } = useSysthemeComboboxContext()
  const isClearSearchDisabled = Boolean(disabled) || state.readOnly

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
            disabled={isClearSearchDisabled}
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
  const hasInputValue = useSysthemeComboboxHasInput()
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
  const hasInputValue = useSysthemeComboboxHasInput()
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
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly edge: EdgeDirection | undefined
  readonly className: string | undefined
  readonly placeholder: string | undefined
  readonly showTrigger: boolean
  readonly showClear: boolean
  readonly clearLabel: string
  readonly resolvedId: string | undefined
  readonly resolvedDisabled: boolean
  readonly multiple: boolean
  readonly hasNullItemLabel: boolean
  readonly required: boolean
  readonly isReadOnly: boolean
  readonly isBlocked: boolean
  readonly isInvalid: boolean
  readonly resolvedAriaInvalid: ComponentProps<"input">["aria-invalid"]
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
  readonly ariaDescribedBy: string | undefined
  readonly mergedAdaptedTriggerRef: Ref<HTMLButtonElement>
  readonly trackTriggerClick: (event: MouseEvent<HTMLElement>) => void
  readonly clearCommitted: () => void
  readonly userOnClick: PolymorphicComboboxInputProps["onClick"]
  readonly userOnKeyDown: PolymorphicComboboxInputProps["onKeyDown"]
  readonly userOnFocus: PolymorphicComboboxInputProps["onFocus"]
  readonly userOnBlur: PolymorphicComboboxInputProps["onBlur"]
  readonly onFieldFocus: (() => void) | undefined
  readonly onFieldBlur:
    ((relatedTarget: EventTarget | null) => void) | undefined
  readonly rawProps: Readonly<Record<string, unknown>>
  readonly children: ReactNode
}

function AdaptedComboboxInputTrigger({
  surface,
  sheetSurface,
  edge,
  className,
  placeholder,
  showTrigger,
  showClear,
  clearLabel,
  resolvedId,
  resolvedDisabled,
  multiple,
  hasNullItemLabel,
  required,
  isReadOnly,
  isBlocked,
  isInvalid,
  resolvedAriaInvalid,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  mergedAdaptedTriggerRef,
  trackTriggerClick,
  clearCommitted,
  userOnClick,
  userOnKeyDown,
  userOnFocus,
  userOnBlur,
  onFieldFocus,
  onFieldBlur,
  rawProps,
  children,
}: AdaptedComboboxInputTriggerProps) {
  const valueTextId = useId()
  const { committedLabel, isCommittedEmpty } = useSysthemeComboboxCommitted()

  const showPlaceholder = isCommittedEmpty && (multiple || !hasNullItemLabel)
  const showAdaptedClear = showClear && !isCommittedEmpty
  const displayText = showPlaceholder ? (placeholder ?? "") : committedLabel

  let adaptedTriggerAriaLabel: string | undefined = ariaLabel
  if (
    ariaLabel !== undefined &&
    displayText.length > 0 &&
    !ariaLabel.toLowerCase().includes(displayText.toLowerCase())
  ) {
    adaptedTriggerAriaLabel = `${ariaLabel}: ${displayText}`
  }

  const shouldExposeSelectedValue = !showPlaceholder && displayText.length > 0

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

  const forwardedProps = filterAdaptedTriggerProps(rawProps)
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

  const sharedTriggerProps = {
    edge,
    ref: mergedAdaptedTriggerRef,
    nativeButton: true as const,
    id: resolvedId,
    disabled: resolvedDisabled,
    "aria-required": resolvedAriaRequired,
    "aria-invalid": resolvedAriaInvalid,
    "data-required": required ? "" : undefined,
    "data-readonly": isReadOnly ? "" : undefined,
    "data-invalid": isInvalid ? "" : undefined,
    "data-placeholder": showPlaceholder ? "" : undefined,
    ...(adaptedTriggerAriaLabel !== undefined
      ? { "aria-label": adaptedTriggerAriaLabel }
      : {}),
    ...(resolvedAriaLabelledBy !== undefined
      ? { "aria-labelledby": resolvedAriaLabelledBy }
      : {}),
    ...(resolvedAriaDescribedBy !== undefined
      ? { "aria-describedby": resolvedAriaDescribedBy }
      : {}),
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      blockedHandlers.onClick(event)
      if (!event.defaultPrevented) {
        trackTriggerClick(event)
      }
    },
    onKeyDown: blockedHandlers.onKeyDown,
    ...(userOnFocus !== undefined || onFieldFocus !== undefined
      ? {
          onFocus: (
            event: Parameters<
              NonNullable<ComponentProps<"button">["onFocus"]>
            >[0],
          ) => {
            userOnFocus?.(event)
            onFieldFocus?.()
          },
        }
      : {}),
    ...(userOnBlur !== undefined || onFieldBlur !== undefined
      ? {
          onBlur: (
            event: Parameters<
              NonNullable<ComponentProps<"button">["onBlur"]>
            >[0],
          ) => {
            userOnBlur?.(event)
            onFieldBlur?.(event.relatedTarget)
          },
        }
      : {}),
    render: ADAPTED_INPUT_TRIGGER_BUTTON,
  }

  const triggerInner = (
    <>
      <span id={valueTextId} className="min-w-0 flex-1 truncate text-start">
        {displayText}
      </span>
      {showTrigger && !showAdaptedClear ? CHEVRON_DOWN_END_ICON : null}
    </>
  )

  let adaptedTrigger: ReactNode
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetTriggerPart = sheetSurface.Trigger
    adaptedTrigger = (
      <SheetTriggerPart
        {...(forwardedProps as Partial<OverlaySheetSurfaceTriggerProps>)}
        {...sharedTriggerProps}
      >
        {triggerInner}
      </SheetTriggerPart>
    )
  } else {
    adaptedTrigger = (
      <DrawerSurfaceTrigger
        {...sharedTriggerProps}
        {...(forwardedProps as Record<string, never>)}
      >
        {triggerInner}
      </DrawerSurfaceTrigger>
    )
  }

  return (
    <InputGroup
      data-combobox-part="input-group"
      className={cn("w-auto", className)}
    >
      {adaptedTrigger}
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
            onClick={isReadOnly ? undefined : clearCommitted}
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
 * - Inside `SysthemeComboboxContent` (Pattern B): mounts `<Combobox.Input>` across
 *   all 3 Surfaces (wrapped in `ResponsivePickerHeader` on Drawer/Sheet).
 * - On the page (`!isInsideContent`) on `"combobox"` (Pattern A): wraps
 *   `<Combobox.InputGroup>` + `<Combobox.Input>` with optional trigger/clear addons.
 * - On the page (`!isInsideContent`) on Drawer/Sheet (Pattern A): omits `<Combobox.Input>`
 *   and renders a non-nested `InputGroup` with a stock `<Button>` trigger and a sibling
 *   clear `<InputGroupButton>` (zero `nested-interactive`).
 */
export function SysthemeComboboxInput({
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
  onClick,
  onKeyDown,
  onFocus,
  onBlur,
  ref,
  ...props
}: SysthemeComboboxInputProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const staticState = useSysthemeComboboxStatic()
  const isOpen = useSysthemeComboboxOpen()
  const overlay = useSysthemeComboboxOverlay()
  const { state, actions, meta } = useSysthemeComboboxContext()
  const { getTriggerProps } = overlay
  const {
    registerInputElement,
    registerTriggerElement,
    clearCommitted,
    clearSearchQuery,
    handleClosedMultiEscape,
  } = actions
  const isPageStagedLocked =
    !isInsideContent && staticState.commitMode === "staged" && isOpen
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
  const overlayTriggerProps = useMemo(
    () => getTriggerProps(),
    [getTriggerProps],
  )
  const mergedAdaptedTriggerRef = useMergedRefs<HTMLButtonElement>(
    overlayTriggerProps.ref,
    attachAdaptedTrigger,
  )

  if (state.surface === "combobox") {
    const showPatternBClearSlot = isInsideContent && showClear
    const showPatternAClear = !isInsideContent && showClear
    const hasStaticAddon = showPatternAClear || showTrigger
    const isPatternAClearLocked = isReadOnly || isPageStagedLocked
    const nativeAriaRequired =
      !isInsideContent && state.required ? true : undefined
    const pageFieldFocus = !isInsideContent ? meta.onFieldFocus : undefined
    const pageFieldBlur = !isInsideContent ? meta.onFieldBlur : undefined

    const nativeInputInner = (
      <>
        <Combobox.Input
          ref={mergedInputRef}
          disabled={resolvedDisabled}
          placeholder={placeholder}
          {...(resolvedId !== undefined ? { id: resolvedId } : {})}
          {...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {})}
          {...(ariaLabelledBy !== undefined
            ? { "aria-labelledby": ariaLabelledBy }
            : {})}
          {...(ariaDescribedBy !== undefined
            ? { "aria-describedby": ariaDescribedBy }
            : {})}
          {...(resolvedAriaInvalid !== undefined
            ? { "aria-invalid": resolvedAriaInvalid }
            : {})}
          {...(nativeAriaRequired !== undefined
            ? { "aria-required": nativeAriaRequired }
            : {})}
          data-required={!isInsideContent && state.required ? "" : undefined}
          data-invalid={isInvalid ? "" : undefined}
          render={ISOLATED_INPUT_GROUP_INPUT}
          onClick={onClick}
          {...(onFocus !== undefined || pageFieldFocus !== undefined
            ? {
                onFocus: (event) => {
                  onFocus?.(event)
                  pageFieldFocus?.()
                },
              }
            : {})}
          {...(onBlur !== undefined || pageFieldBlur !== undefined
            ? {
                onBlur: (event) => {
                  onBlur?.(event)
                  pageFieldBlur?.(event.relatedTarget)
                },
              }
            : {})}
          {...props}
          onKeyDown={guardComboboxImeKeyDown(
            onKeyDown,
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
                {...(isPatternAClearLocked ? { "aria-disabled": true } : {})}
                {...(isPageStagedLocked
                  ? {
                      onClick: blockLockedChipEvent,
                      onKeyDown: blockLockedChipEvent,
                    }
                  : {})}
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
                disabled={isBlocked}
                onClear={clearSearchQuery}
              />
            ) : null}
          </InputGroupAddon>
        ) : showPatternBClearSlot ? (
          <PatternBClearAddon
            clearSearchLabel={clearSearchLabel}
            disabled={isBlocked}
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
        headerDataSlot="systheme-combobox-input-header"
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
        onClick={onClick}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onBlur={onBlur}
        {...props}
      >
        {children}
      </AdaptedComboboxSearchHeader>
    )
  }

  return (
    <AdaptedComboboxInputTrigger
      surface={state.surface}
      sheetSurface={overlay.sheetSurface}
      edge={state.edge}
      className={className}
      placeholder={placeholder}
      showTrigger={showTrigger}
      showClear={showClear}
      clearLabel={clearLabel}
      resolvedId={resolvedId}
      resolvedDisabled={resolvedDisabled}
      multiple={state.multiple}
      hasNullItemLabel={meta.hasNullItemLabel}
      required={state.required}
      isReadOnly={isReadOnly}
      isBlocked={isBlocked}
      isInvalid={isInvalid}
      resolvedAriaInvalid={resolvedAriaInvalid}
      ariaLabel={ariaLabel}
      ariaLabelledBy={ariaLabelledBy}
      ariaDescribedBy={ariaDescribedBy}
      mergedAdaptedTriggerRef={mergedAdaptedTriggerRef}
      trackTriggerClick={overlayTriggerProps.onClick}
      clearCommitted={clearCommitted}
      userOnClick={onClick}
      userOnKeyDown={onKeyDown}
      userOnFocus={onFocus}
      userOnBlur={onBlur}
      onFieldFocus={meta.onFieldFocus}
      onFieldBlur={meta.onFieldBlur}
      rawProps={props as Readonly<Record<string, unknown>>}
    >
      {children}
    </AdaptedComboboxInputTrigger>
  )
}

export interface SysthemeComboboxSearchProps extends Omit<
  Combobox.Input.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly clearLabel?: string | undefined
  readonly ref?: Ref<HTMLInputElement> | undefined
}

export function SysthemeComboboxSearch({
  placeholder = "Search…",
  clearLabel = "Clear search",
  className,
  disabled: disabledProp,
  ref,
  ...props
}: SysthemeComboboxSearchProps) {
  const staticState = useSysthemeComboboxStatic()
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
      headerDataSlot="systheme-combobox-search-header"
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

export interface SysthemeComboboxContentProps extends Omit<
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
  readonly finalFocus?: OverlaySurfaceFinalFocus
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

export function SysthemeComboboxContent({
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
  onBlur: onBlurProp,
  className,
  children,
  ref,
  ...props
}: SysthemeComboboxContentProps) {
  const { state, actions, meta } = useSysthemeComboboxContext()
  const activeTitleId = useSysthemeComboboxTitleId()
  const overlay = useSysthemeComboboxOverlay()
  const isOpen = useSysthemeComboboxOpen()
  const { getContentProps, triggerRef } = overlay
  const overlayContentRef = useMemo(
    () => getContentProps().ref,
    [getContentProps],
  )
  const {
    ref: _overlayContentRef,
    finalFocus: resolvedFinalFocus,
    "data-adaptive-swapped": dataAdaptiveSwapped,
  } = getContentProps({ finalFocus: finalFocusProp })
  const mergedPopupRef = useMergedRefs<HTMLDivElement>(
    overlayContentRef,
    actions.registerPopupElement,
    ref,
  )
  const getDismissTriggerElement = useCallback(
    () => triggerRef.current,
    [triggerRef],
  )
  const handlePopupBlur =
    onBlurProp !== undefined || meta.onPopupFieldBlur !== undefined
      ? (
          event: Parameters<
            NonNullable<SysthemeComboboxContentProps["onBlur"]>
          >[0],
        ) => {
          onBlurProp?.(event)
          meta.onPopupFieldBlur?.(event.relatedTarget)
        }
      : undefined

  const isAdapted = state.surface !== "combobox"
  const checkHasInitialFocusTarget = meta.hasInitialFocusTarget
  const warnedMissingInitialFocusRef = useRef(false)

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !isAdapted ||
      !isOpen ||
      warnedMissingInitialFocusRef.current
    ) {
      return
    }
    const runCheck = () => {
      if (
        warnedMissingInitialFocusRef.current ||
        checkHasInitialFocusTarget()
      ) {
        return
      }
      warnedMissingInitialFocusRef.current = true
      console.warn(
        "[systheme] SysthemeCombobox: Content opened on Drawer/Sheet with `initialFocusRef.current === null`. Render <SysthemeComboboxSearch /> (Pattern A) or <SysthemeComboboxInput /> (Pattern B) inside <SysthemeComboboxContent> so focus and filtering work on adapted Surfaces.",
      )
    }
    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(runCheck)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }
    runCheck()
    return undefined
  }, [checkHasInitialFocusTarget, isAdapted, isOpen])

  if (state.surface === "sheet" && overlay.sheetSurface !== undefined) {
    const edge: EdgeDirection = state.edge ?? "right"
    const SheetContentPart = overlay.sheetSurface.Content
    const resolvedAriaLabel =
      ariaLabelProp ??
      (ariaLabelledByProp === undefined && activeTitleId === null
        ? "Combobox"
        : undefined)

    return (
      <SheetContentPart
        ref={mergedPopupRef}
        edge={edge}
        open={isOpen}
        modal={overlay.modal}
        showCloseButton={showCloseButton}
        data-combobox-content=""
        data-adaptive-swapped={dataAdaptiveSwapped}
        innerDataSlot="systheme-combobox-inner"
        initialFocus={
          (initialFocusProp ?? meta.initialFocus) as OverlaySurfaceFinalFocus
        }
        finalFocus={resolvedFinalFocus}
        getDismissTriggerElement={getDismissTriggerElement}
        {...(resolvedAriaLabel !== undefined
          ? { "aria-label": resolvedAriaLabel }
          : {})}
        {...(ariaLabelledByProp !== undefined
          ? { "aria-labelledby": ariaLabelledByProp }
          : {})}
        componentName="SysthemeCombobox"
        {...(handlePopupBlur !== undefined
          ? {
              onBlur:
                handlePopupBlur as OverlaySheetSurfaceContentProps["onBlur"],
            }
          : {})}
        className={cn("gap-0 overflow-hidden p-0", className)}
        {...(props as Omit<
          OverlaySheetSurfaceContentProps,
          "className" | "edge"
        >)}
      >
        <ResponsivePickerFrame surface="sheet" edge={edge}>
          <ComboboxContentScopeContext value={true}>
            {children}
          </ComboboxContentScopeContext>
        </ResponsivePickerFrame>
      </SheetContentPart>
    )
  }

  if (state.surface !== "combobox") {
    const edge: EdgeDirection = state.edge ?? "bottom"
    const resolvedAriaLabel =
      ariaLabelProp ??
      (ariaLabelledByProp === undefined && activeTitleId === null
        ? "Combobox"
        : undefined)

    return (
      <DrawerSurfaceContent
        ref={mergedPopupRef}
        edge={edge}
        open={isOpen}
        data-combobox-content=""
        data-adaptive-swapped={dataAdaptiveSwapped}
        innerDataSlot="systheme-combobox-inner"
        initialFocus={
          (initialFocusProp ?? meta.initialFocus) as ComponentProps<
            typeof DrawerSurfaceContent
          >["initialFocus"]
        }
        finalFocus={resolvedFinalFocus}
        {...(resolvedAriaLabel !== undefined
          ? { "aria-label": resolvedAriaLabel }
          : {})}
        {...(ariaLabelledByProp !== undefined
          ? { "aria-labelledby": ariaLabelledByProp }
          : {})}
        componentName="SysthemeCombobox"
        {...(handlePopupBlur !== undefined
          ? {
              onBlur: handlePopupBlur as ComponentProps<
                typeof DrawerSurfaceContent
              >["onBlur"],
            }
          : {})}
        className={cn("gap-0 overflow-hidden p-0", className)}
        {...(props as Omit<
          ComponentProps<typeof DrawerSurfaceContent>,
          "edge" | "className"
        >)}
      >
        <ResponsivePickerFrame surface="drawer" edge={edge}>
          <ComboboxContentScopeContext value={true}>
            {children}
          </ComboboxContentScopeContext>
        </ResponsivePickerFrame>
      </DrawerSurfaceContent>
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
          data-adaptive-swapped={dataAdaptiveSwapped}
          data-chips={anchor ? "true" : "false"}
          initialFocus={
            initialFocusProp as Combobox.Popup.Props["initialFocus"]
          }
          finalFocus={resolvedFinalFocus}
          {...(nativeAriaLabel !== undefined
            ? { "aria-label": nativeAriaLabel }
            : {})}
          {...(nativeAriaLabelledBy !== undefined
            ? { "aria-labelledby": nativeAriaLabelledBy }
            : {})}
          {...(handlePopupBlur !== undefined
            ? { onBlur: handlePopupBlur }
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
