"use client"

import { memo, useCallback, type ComponentProps, type Ref } from "react"
import { Combobox } from "@base-ui/react/combobox"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { CheckIcon, XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup } from "@/components/ui/input-group"
import {
  guardComboboxImeKeyDown,
  useIsInsideComboboxContent,
  useResponsiveComboboxCommitted,
  useResponsiveComboboxContext,
  useResponsiveComboboxStatic,
} from "@/components/ui/responsive-combobox-core"
import {
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveAdaptedOverlayTrigger,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlayActions,
  useResponsiveOverlayOpen,
} from "@/components/ui/responsive-overlay"
import { PICKER_SCROLL_BODY_CLASS } from "@/components/ui/responsive-picker-frame"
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
import { useSyncedRenderElementId } from "@/lib/react-utils"
import type { EdgeDirection } from "@/lib/responsive-engine"

export const COMBOBOX_X_ICON = (
  <XIcon aria-hidden="true" className="pointer-events-none" />
)

const CHECK_ICON = (
  <CheckIcon aria-hidden="true" className="pointer-events-none" />
)

const COMBOBOX_SEPARATOR_ELEMENT = (
  <Separator role="presentation" aria-hidden="true" />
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
export function resolveButtonTriggerAriaRequired(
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

export interface ExtractedAdaptedTriggerProps {
  readonly forwardedProps: Record<string, unknown>
  readonly userOnClick: ComponentProps<"button">["onClick"] | undefined
  readonly userOnKeyDown: ComponentProps<"button">["onKeyDown"] | undefined
}

export function extractAdaptedTriggerProps(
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

function blockLockedChipEvent(event: {
  readonly preventDefault: () => void
  readonly preventBaseUIHandler: () => void
}) {
  event.preventDefault()
  event.preventBaseUIHandler()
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
          {COMBOBOX_X_ICON}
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

/** Props for `<ResponsiveComboboxApply>`. */
export type ResponsiveComboboxApplyProps = SelectionCommitActionButtonProps

export function ResponsiveComboboxApply(props: ResponsiveComboboxApplyProps) {
  return (
    <SelectionCommitApply data-slot="responsive-combobox-apply" {...props} />
  )
}

/** Props for `<ResponsiveComboboxClear>`. */
export type ResponsiveComboboxClearProps = SelectionCommitActionButtonProps

export function ResponsiveComboboxClear(props: ResponsiveComboboxClearProps) {
  return (
    <SelectionCommitClear data-slot="responsive-combobox-clear" {...props} />
  )
}

/** Props for `<ResponsiveComboboxReset>`. */
export type ResponsiveComboboxResetProps = SelectionCommitActionButtonProps

export function ResponsiveComboboxReset(props: ResponsiveComboboxResetProps) {
  return (
    <SelectionCommitReset data-slot="responsive-combobox-reset" {...props} />
  )
}

/** Props for `<ResponsiveComboboxCancel>`. */
export type ResponsiveComboboxCancelProps = SelectionCommitActionButtonProps

export function ResponsiveComboboxCancel(props: ResponsiveComboboxCancelProps) {
  return (
    <SelectionCommitCancel data-slot="responsive-combobox-cancel" {...props} />
  )
}
