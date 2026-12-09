"use client"

import {
  memo,
  useCallback,
  useMemo,
  type ComponentProps,
  type MouseEvent,
  type Ref,
} from "react"
import { Combobox } from "@base-ui/react/combobox"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { CheckIcon, XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DrawerSurfaceDescription,
  DrawerSurfaceHeader,
  DrawerSurfaceTitle,
  DrawerSurfaceTrigger,
  type DrawerSurfaceDescriptionProps,
  type DrawerSurfaceTitleProps,
} from "@/components/ui/drawer-surface"
import { InputGroup } from "@/components/ui/input-group"
import {
  guardComboboxImeKeyDown,
  useIsInsideComboboxContent,
  useAdaptiveComboboxCommitted,
  useAdaptiveComboboxContext,
  useAdaptiveComboboxOpen,
  useAdaptiveComboboxOverlay,
  useAdaptiveComboboxStatic,
} from "@/components/ui/adaptive-combobox-core"
import type { PolymorphicComboboxInputProps } from "@/components/ui/adaptive-combobox-helpers"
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
import { isEditableEventTarget } from "@/lib/dom-utils"
import {
  resolveEmptyStateClassName,
  type OverlaySheetSurfaceAdapter,
  type OverlaySheetSurfaceDescriptionProps,
  type OverlaySheetSurfaceTitleProps,
  type OverlaySheetSurfaceTriggerProps,
  type OverlaySurfaceRenderProp,
} from "@/lib/overlay-surface-contract"
import { createBlockedTriggerHandlers } from "@/lib/picker-value-utils"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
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
  "onClick",
  "onInput",
  "onInvalid",
  "onKeyDown",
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

export function filterAdaptedTriggerProps(
  source: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const forwardedProps: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(source)) {
    if (!INPUT_ONLY_PROP_KEYS.has(key) && value !== undefined) {
      forwardedProps[key] = value
    }
  }

  return forwardedProps
}

export function blockLockedChipEvent(event: {
  readonly preventDefault: () => void
  readonly preventBaseUIHandler: () => void
}) {
  event.preventDefault()
  event.preventBaseUIHandler()
}

function isOutsideComboboxList(
  currentTarget: EventTarget | null,
  target: EventTarget | null,
): boolean {
  if (
    currentTarget === null ||
    typeof currentTarget !== "object" ||
    typeof (currentTarget as { readonly contains?: unknown }).contains !==
      "function"
  ) {
    return false
  }
  if (typeof Node !== "undefined" && !(target instanceof Node)) {
    return true
  }
  return !(currentTarget as Node).contains(target as Node | null)
}

export interface AdaptiveComboboxHeaderProps extends ComponentProps<"div"> {
  readonly clearCloseButton?: boolean | undefined
}

export function AdaptiveComboboxHeader({
  clearCloseButton,
  className,
  ...props
}: AdaptiveComboboxHeaderProps) {
  const staticState = useAdaptiveComboboxStatic()
  const overlay = useAdaptiveComboboxOverlay()

  if (staticState.surface === "drawer") {
    return (
      <DrawerSurfaceHeader
        edge={staticState.edge}
        clearCloseButton={clearCloseButton}
        data-combobox-part="header"
        className={cn("shrink-0 pb-2", className)}
        {...props}
      />
    )
  }

  if (staticState.surface === "sheet" && overlay.sheetSurface !== undefined) {
    const SheetHeaderPart = overlay.sheetSurface.Header
    return (
      <SheetHeaderPart
        edge={staticState.edge}
        clearCloseButton={clearCloseButton}
        data-combobox-part="header"
        className={className}
        {...props}
      />
    )
  }

  return (
    <div
      data-slot="adaptive-combobox-header"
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

export interface AdaptiveComboboxTitleProps extends Omit<
  DrawerSurfaceTitleProps,
  "className" | "edge"
> {
  readonly className?: DrawerSurfaceTitleProps["className"] | undefined
}

function AdaptiveComboboxNativeTitle({
  id,
  className,
  style,
  render,
  ref,
  ...props
}: AdaptiveComboboxTitleProps & { readonly id: string }) {
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_COMBOBOX_TEXT_STATE) : style
  const resolvedClassName = resolveEmptyStateClassName(className)

  return useRender({
    defaultTagName: "h2",
    render,
    ref,
    state: EMPTY_COMBOBOX_TEXT_STATE,
    props: {
      "data-slot": "adaptive-combobox-title",
      "data-combobox-part": "title",
      ...mergeProps<"h2">(
        {
          id,
          className: cn(
            "text-sm font-medium text-foreground",
            resolvedClassName,
          ),
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
        },
        props,
      ),
    },
  })
}

export function AdaptiveComboboxTitle({
  id: idProp,
  className,
  render,
  ref,
  ...props
}: AdaptiveComboboxTitleProps) {
  const staticState = useAdaptiveComboboxStatic()
  const overlay = useAdaptiveComboboxOverlay()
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

  if (staticState.surface === "sheet" && overlay.sheetSurface !== undefined) {
    const SheetTitlePart = overlay.sheetSurface.Title
    return (
      <SheetTitlePart
        edge={staticState.edge}
        ref={syncedTitleRef}
        id={fallbackId}
        data-combobox-part="title"
        className={resolveEmptyStateClassName(className)}
        render={render as OverlaySurfaceRenderProp | undefined}
        {...(props as Omit<
          OverlaySheetSurfaceTitleProps,
          "edge" | "ref" | "id" | "className" | "render"
        >)}
      />
    )
  }

  if (staticState.surface !== "combobox") {
    return (
      <DrawerSurfaceTitle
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
    <AdaptiveComboboxNativeTitle
      ref={syncedTitleRef}
      id={fallbackId}
      className={className}
      render={render}
      {...props}
    />
  )
}

export interface AdaptiveComboboxDescriptionProps extends Omit<
  DrawerSurfaceDescriptionProps,
  "className" | "edge"
> {
  readonly className?: DrawerSurfaceDescriptionProps["className"] | undefined
}

function AdaptiveComboboxNativeDescription({
  className,
  style,
  render,
  ref,
  ...props
}: AdaptiveComboboxDescriptionProps) {
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_COMBOBOX_TEXT_STATE) : style
  const resolvedClassName = resolveEmptyStateClassName(className)

  return useRender({
    defaultTagName: "p",
    render,
    ref,
    state: EMPTY_COMBOBOX_TEXT_STATE,
    props: {
      "data-slot": "adaptive-combobox-description",
      "data-combobox-part": "description",
      ...mergeProps<"p">(
        {
          className: cn("text-xs text-muted-foreground", resolvedClassName),
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
        },
        props,
      ),
    },
  })
}

export function AdaptiveComboboxDescription({
  className,
  render,
  ...props
}: AdaptiveComboboxDescriptionProps) {
  const staticState = useAdaptiveComboboxStatic()
  const overlay = useAdaptiveComboboxOverlay()

  if (staticState.surface === "sheet" && overlay.sheetSurface !== undefined) {
    const SheetDescriptionPart = overlay.sheetSurface.Description
    return (
      <SheetDescriptionPart
        edge={staticState.edge}
        data-combobox-part="description"
        className={resolveEmptyStateClassName(className)}
        render={render as OverlaySurfaceRenderProp | undefined}
        {...(props as Omit<
          OverlaySheetSurfaceDescriptionProps,
          "edge" | "className" | "render"
        >)}
      />
    )
  }

  if (staticState.surface !== "combobox") {
    return (
      <DrawerSurfaceDescription
        edge={staticState.edge}
        data-combobox-part="description"
        className={className}
        render={render}
        {...props}
      />
    )
  }

  return (
    <AdaptiveComboboxNativeDescription
      className={className}
      render={render}
      {...props}
    />
  )
}

export interface AdaptiveComboboxListProps extends Omit<
  Combobox.List.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

export function AdaptiveComboboxList({
  className,
  onKeyDown,
  ref,
  ...props
}: AdaptiveComboboxListProps) {
  const staticState = useAdaptiveComboboxStatic()
  const isAdapted = staticState.surface !== "combobox"

  return (
    <Combobox.List
      ref={ref}
      data-slot="combobox-list"
      data-surface={staticState.surface}
      data-picker-zone={isAdapted ? "body" : undefined}
      data-responsive-overlay-body={isAdapted ? "" : undefined}
      onKeyDown={(event) => {
        const isComposing =
          event.nativeEvent.isComposing || event.keyCode === 229
        if (
          isComposing ||
          isOutsideComboboxList(event.currentTarget, event.target) ||
          isEditableEventTarget(event.target)
        ) {
          event.preventBaseUIHandler()
        }
        onKeyDown?.(event)
      }}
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

export interface AdaptiveComboboxItemProps extends Omit<
  Combobox.Item.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

export const AdaptiveComboboxItem = memo(function AdaptiveComboboxItem({
  className,
  children,
  ref,
  ...props
}: AdaptiveComboboxItemProps) {
  const staticState = useAdaptiveComboboxStatic()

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

export interface AdaptiveComboboxGroupProps extends Omit<
  Combobox.Group.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function AdaptiveComboboxGroup({
  className,
  ...props
}: AdaptiveComboboxGroupProps) {
  return (
    <Combobox.Group
      data-slot="combobox-group"
      className={className}
      {...props}
    />
  )
}

export interface AdaptiveComboboxLabelProps extends Omit<
  Combobox.GroupLabel.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function AdaptiveComboboxLabel({
  className,
  ...props
}: AdaptiveComboboxLabelProps) {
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

export type AdaptiveComboboxCollectionProps = Combobox.Collection.Props

export function AdaptiveComboboxCollection(
  props: AdaptiveComboboxCollectionProps,
) {
  return <Combobox.Collection data-slot="combobox-collection" {...props} />
}

export interface AdaptiveComboboxSeparatorProps extends Omit<
  Combobox.Separator.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function AdaptiveComboboxSeparator({
  className,
  render,
  ...props
}: AdaptiveComboboxSeparatorProps) {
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

export interface AdaptiveComboboxEmptyProps extends Omit<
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
export function AdaptiveComboboxEmpty({
  className,
  ...props
}: AdaptiveComboboxEmptyProps) {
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

export interface AdaptiveComboboxStatusProps extends Omit<
  Combobox.Status.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function AdaptiveComboboxStatus({
  className,
  ...props
}: AdaptiveComboboxStatusProps) {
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

export interface AdaptiveComboboxChipsProps extends Omit<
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
 * - Inside `AdaptiveComboboxContent` on Drawer/Sheet: renders a horizontal
 *   scroll rail with `data-base-ui-swipe-ignore="x"` preserving vertical Drawer
 *   swipe-to-dismiss.
 */
export function AdaptiveComboboxChips({
  className,
  ref,
  ...props
}: AdaptiveComboboxChipsProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const staticState = useAdaptiveComboboxStatic()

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

export interface AdaptiveComboboxChipProps extends Omit<
  Combobox.Chip.Props,
  "className"
> {
  readonly showRemove?: boolean | undefined
  readonly removeLabel?: string | undefined
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

export const AdaptiveComboboxChip = memo(function AdaptiveComboboxChip({
  className,
  children,
  showRemove = true,
  removeLabel,
  render,
  onKeyDown,
  ref,
  ...props
}: AdaptiveComboboxChipProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const staticState = useAdaptiveComboboxStatic()
  const isOpen = useAdaptiveComboboxOpen()
  const isAdapted = staticState.surface !== "combobox"
  // In non-modal staged mode while the overlay is open, page chips render
  // committedValue while Combobox.Root selectedValue holds the divergent
  // Staged Draft; lock page ChipRemove and Chip Backspace/Delete so positional
  // deletion cannot corrupt the wrong Staged Draft entry.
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
      onKeyDown={(event) => {
        if (
          isPageChipLocked &&
          (event.key === "Backspace" || event.key === "Delete")
        ) {
          blockLockedChipEvent(event)
          return
        }
        onKeyDown?.(event)
      }}
    >
      {children}
      {showRemove ? (
        <Combobox.ChipRemove
          disabled={staticState.disabled || undefined}
          {...(isPageChipLocked ? { "aria-disabled": "true" as const } : {})}
          {...(isPageChipLocked
            ? { tabIndex: -1 }
            : isAdapted
              ? { tabIndex: 0 }
              : {})}
          aria-label={resolvedRemoveLabel}
          {...(isPageChipLocked
            ? {
                onClick: blockLockedChipEvent,
                onKeyDown: blockLockedChipEvent,
              }
            : {})}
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
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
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
  readonly trackTriggerClick: (event: MouseEvent<HTMLElement>) => void
  readonly userOnClick: PolymorphicComboboxInputProps["onClick"]
  readonly userOnKeyDown: PolymorphicComboboxInputProps["onKeyDown"]
  readonly userOnFocus: PolymorphicComboboxInputProps["onFocus"]
  readonly userOnBlur: PolymorphicComboboxInputProps["onBlur"]
  readonly onFieldFocus: (() => void) | undefined
  readonly onFieldBlur:
    ((relatedTarget: EventTarget | null) => void) | undefined
  readonly rawProps: Readonly<Record<string, unknown>>
}

function AdaptedComboboxChipsTrigger({
  surface,
  sheetSurface,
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
  trackTriggerClick,
  userOnClick,
  userOnKeyDown,
  userOnFocus,
  userOnBlur,
  onFieldFocus,
  onFieldBlur,
  rawProps,
}: AdaptedComboboxChipsTriggerProps) {
  const { isCommittedEmpty } = useAdaptiveComboboxCommitted()

  const triggerText = placeholder ?? "Add…"
  const visibleLabel = isCommittedEmpty ? triggerText : (placeholder ?? "")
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

  const sharedTriggerProps = {
    edge,
    ref: mergedAdaptedChipsTriggerRef,
    nativeButton: true as const,
    id: resolvedId,
    disabled: resolvedDisabled,
    "aria-required": resolvedAriaRequired,
    "aria-invalid": resolvedAriaInvalid,
    "data-required": required ? "" : undefined,
    "data-readonly": isReadOnly ? "" : undefined,
    "data-invalid": isInvalid ? "" : undefined,
    ...(resolvedChipsAriaLabel !== undefined
      ? { "aria-label": resolvedChipsAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
    ...(ariaDescribedBy !== undefined
      ? { "aria-describedby": ariaDescribedBy }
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
    className: cn(
      "min-w-16 flex-1 justify-start border-0 px-1 font-normal shadow-none focus-visible:ring-0 aria-expanded:bg-transparent",
      className,
    ),
    render: ADAPTED_CHIPS_TRIGGER_BUTTON,
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetTriggerPart = sheetSurface.Trigger
    return (
      <SheetTriggerPart
        {...(forwardedProps as Partial<OverlaySheetSurfaceTriggerProps>)}
        {...sharedTriggerProps}
      >
        <span className="truncate text-muted-foreground">{visibleLabel}</span>
      </SheetTriggerPart>
    )
  }

  return (
    <DrawerSurfaceTrigger
      {...sharedTriggerProps}
      {...(forwardedProps as Record<string, never>)}
    >
      <span className="truncate text-muted-foreground">{visibleLabel}</span>
    </DrawerSurfaceTrigger>
  )
}

export interface AdaptiveComboboxChipsInputProps extends PolymorphicComboboxInputProps {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLInputElement> | undefined
}

export function AdaptiveComboboxChipsInput({
  className,
  placeholder,
  disabled: disabledProp,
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
}: AdaptiveComboboxChipsInputProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const staticState = useAdaptiveComboboxStatic()
  const isOpen = useAdaptiveComboboxOpen()
  const overlay = useAdaptiveComboboxOverlay()
  const { state, actions, meta } = useAdaptiveComboboxContext()
  const { getTriggerProps } = overlay
  const {
    registerInputElement,
    registerTriggerElement,
    handleClosedMultiEscape,
  } = actions
  const isPageStagedLocked =
    !isInsideContent && staticState.commitMode === "staged" && isOpen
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
  const overlayTriggerProps = useMemo(
    () => getTriggerProps(),
    [getTriggerProps],
  )
  const mergedAdaptedChipsTriggerRef = useMergedRefs<HTMLButtonElement>(
    overlayTriggerProps.ref,
    attachAdaptedChipsTrigger,
  )

  if (state.surface === "combobox" || isInsideContent) {
    const baseKeyDown = guardComboboxImeKeyDown(
      onKeyDown,
      handleClosedMultiEscape,
    )
    const nativeAriaRequired =
      !isInsideContent && state.required ? true : undefined
    const pageFieldFocus = !isInsideContent ? meta.onFieldFocus : undefined
    const pageFieldBlur = !isInsideContent ? meta.onFieldBlur : undefined

    return (
      <Combobox.Input
        ref={mergedChipsInputRef}
        data-slot="combobox-chip-input"
        placeholder={placeholder}
        disabled={resolvedDisabled}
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
        className={cn(
          "min-w-16 flex-1 bg-transparent outline-none any-pointer-coarse:text-base",
          className,
        )}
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
        onKeyDown={(event) => {
          if (
            isPageStagedLocked &&
            event.key === "Backspace" &&
            event.currentTarget.value === "" &&
            !(event.nativeEvent.isComposing || event.keyCode === 229)
          ) {
            event.preventDefault()
            event.preventBaseUIHandler()
            onKeyDown?.(event)
            return
          }
          baseKeyDown?.(event)
        }}
        form={props.form ?? (isInsideContent ? "" : meta.form)}
      />
    )
  }

  return (
    <AdaptedComboboxChipsTrigger
      surface={state.surface}
      sheetSurface={overlay.sheetSurface}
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
      trackTriggerClick={overlayTriggerProps.onClick}
      userOnClick={onClick}
      userOnKeyDown={onKeyDown}
      userOnFocus={onFocus}
      userOnBlur={onBlur}
      onFieldFocus={meta.onFieldFocus}
      onFieldBlur={meta.onFieldBlur}
      rawProps={props as Readonly<Record<string, unknown>>}
    />
  )
}

export type AdaptiveComboboxFooterProps = SelectionCommitFooterProps

export function AdaptiveComboboxFooter({
  className,
  ...props
}: AdaptiveComboboxFooterProps) {
  return (
    <SelectionCommitFooter
      data-slot="adaptive-combobox-footer"
      className={className}
      {...props}
    />
  )
}

/** Props for `<AdaptiveComboboxApply>`. */
export type AdaptiveComboboxApplyProps = SelectionCommitActionButtonProps

export function AdaptiveComboboxApply({
  disabled,
  ...props
}: AdaptiveComboboxApplyProps) {
  const staticState = useAdaptiveComboboxStatic()
  const isLocked = staticState.disabled || staticState.readOnly
  return (
    <SelectionCommitApply
      data-slot="adaptive-combobox-apply"
      disabled={isLocked ? true : disabled}
      {...props}
    />
  )
}

/** Props for `<AdaptiveComboboxClear>`. */
export type AdaptiveComboboxClearProps = SelectionCommitActionButtonProps

export function AdaptiveComboboxClear({
  disabled,
  ...props
}: AdaptiveComboboxClearProps) {
  const staticState = useAdaptiveComboboxStatic()
  const isLocked = staticState.disabled || staticState.readOnly
  return (
    <SelectionCommitClear
      data-slot="adaptive-combobox-clear"
      disabled={isLocked ? true : disabled}
      {...props}
    />
  )
}

/** Props for `<AdaptiveComboboxReset>`. */
export type AdaptiveComboboxResetProps = SelectionCommitActionButtonProps

export function AdaptiveComboboxReset({
  disabled,
  ...props
}: AdaptiveComboboxResetProps) {
  const staticState = useAdaptiveComboboxStatic()
  const isLocked = staticState.disabled || staticState.readOnly
  return (
    <SelectionCommitReset
      data-slot="adaptive-combobox-reset"
      disabled={isLocked ? true : disabled}
      {...props}
    />
  )
}

/** Props for `<AdaptiveComboboxCancel>`. */
export type AdaptiveComboboxCancelProps = SelectionCommitActionButtonProps

export function AdaptiveComboboxCancel(props: AdaptiveComboboxCancelProps) {
  return (
    <SelectionCommitCancel data-slot="adaptive-combobox-cancel" {...props} />
  )
}
