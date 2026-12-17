"use client"

import {
  cloneElement,
  isValidElement,
  use,
  useCallback,
  useRef,
  type AriaAttributes,
  type ComponentProps,
  type ComponentType,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react"
import { mergeProps } from "@base-ui/react/merge-props"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  InlinePanelContext,
  InlinePanelProvider,
  TemporalPicker,
  usePickerTriggerId,
  useRegisterPickerOverlayContent,
  useTemporalChrome,
  useTemporalCommitActions,
  useTemporalCommitFlags,
  useTemporalCommitMode,
  useTemporalHost,
  useTemporalPicker,
  useTemporalSlot,
  type TemporalPickerProps,
} from "@/components/ui/shadcn-extended/temporal-picker-core"
import { normalizeTemporalSpaces } from "@/components/ui/shadcn-extended/temporal-segments"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { useSyncedRenderElementId } from "@/lib/render-element-id"
import { NOOP } from "@/lib/runtime-primitives"

export { TemporalPicker, useTemporalPicker, type TemporalPickerProps }

const EMPTY_INLINE_RENDER_STATE: Record<string, never> = Object.freeze({})

const DEFAULT_TRIGGER_BUTTON_RENDER = <Button variant="outline" />
const PICKER_TRIGGER_BUTTON_BASE_CLASS =
  "justify-start font-normal tabular-nums"
const PICKER_CONTENT_BASE_CLASS =
  "w-auto max-w-[calc(100vw-2rem)] gap-3 p-3 motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none"
const PICKER_PANEL_BASE_CLASS = cn(
  // A Panel may be portalled by its caller. The rendered host owns the
  // frame, while the picker's own surface still describes its Popover.
  "flex min-w-0 rounded-(--picker-frame,var(--radius-lg)) border-(length:--picker-frame,1px) border-border bg-(color:--picker-background,var(--popover)) text-popover-foreground [:where(&)]:[flex-flow:var(--picker-flow,column)]",
  "in-[:is([data-slot=drawer-content],[data-slot=sheet-content],[data-slot=dialog-content],[data-slot=popover-content])]:[--picker-frame:0px]",
  "in-[:is([data-slot=drawer-content],[data-slot=sheet-content],[data-slot=dialog-content],[data-slot=popover-content])]:[--picker-background:transparent]",
  "in-[:is([data-slot=dialog-content],[data-slot=popover-content])]:[--picker-columns:3]",
  // Inline-size containment would collapse intrinsic-width Popovers.
  "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:@container/picker",
  "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--picker-target:2.75rem]",
  "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--picker-inset:0px]",
  "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--picker-gap:--spacing(2)]",
  "[:where(:is([data-slot=drawer-content],[data-slot=sheet-content])_&)]:w-full",
)
const SELECTION_COMMIT_ACTION_BUTTON_CLASS =
  "[--selection-commit-action-min:auto] any-pointer-coarse:[--selection-commit-action-min:2.75rem] [:where(&)]:min-h-(--selection-commit-action-min) [:where(&)]:min-w-(--selection-commit-action-min) min-h-(--picker-target,var(--selection-commit-action-min))"

const ARIA_REQUIRED_ALLOWED_ROLES = new Set<string>([
  "checkbox",
  "columnheader",
  "combobox",
  "gridcell",
  "listbox",
  "radiogroup",
  "rowheader",
  "searchbox",
  "spinbutton",
  "switch",
  "textbox",
  "tree",
  "treegrid",
])

function isAriaInvalidActive(value: AriaAttributes["aria-invalid"]): boolean {
  return (
    value === true ||
    value === "true" ||
    value === "grammar" ||
    value === "spelling"
  )
}

/**
 * WAI-ARIA 1.2 / axe-core (`aria-allowed-attr`, WCAG 4.1.2) forbids
 * `aria-required` on `role="button"` triggers; auto-emit it only when the
 * trigger carries a role that permits `aria-required` (native `required`
 * lives on the committed-value `PickerFormField` proxy, and `data-required`
 * is always stamped on the trigger). Explicit consumer `aria-required`
 * overrides are always forwarded verbatim.
 */
function resolveTriggerAriaRequired(
  required: boolean | undefined,
  role: string | undefined,
  ariaRequiredProp: AriaAttributes["aria-required"],
): AriaAttributes["aria-required"] {
  if (ariaRequiredProp !== undefined) {
    return ariaRequiredProp
  }
  return required &&
    typeof role === "string" &&
    ARIA_REQUIRED_ALLOWED_ROLES.has(role)
    ? true
    : undefined
}

/**
 * Merges a static base class string with a Base UI `className` prop without
 * silently dropping function-form callbacks through `cn()`.
 */
function mergePickerStateClassName<TState>(
  baseClassName: string,
  className: string | ((state: TState) => string | undefined) | undefined,
): string | ((state: TState) => string | undefined) {
  return typeof className === "function"
    ? (state) => cn(baseClassName, className(state))
    : cn(baseClassName, className)
}

function wrapPopupRenderWithStateClassName<TState>(
  render: ReactElement | ComponentRenderFn<HTMLProps, TState> | undefined,
  classNameFn: (state: TState) => string | undefined,
): ComponentRenderFn<HTMLProps, TState> {
  return (elementProps, state) => {
    const mergedClassName = cn(elementProps.className, classNameFn(state))
    const nextProps: HTMLProps = {
      ...elementProps,
      className: mergedClassName,
    }
    if (typeof render === "function") {
      return render(nextProps, state)
    }
    if (isValidElement<HTMLProps>(render)) {
      const merged = mergeProps(nextProps, render.props)
      return cloneElement(render, {
        ...merged,
        className: cn(mergedClassName, render.props.className),
        ref: elementProps.ref,
      } as HTMLProps)
    }
    return <div {...nextProps} />
  }
}

export interface TemporalPickerTriggerProps
  extends PopoverPrimitive.Trigger.Props {
  readonly skipFocusRegistration?: boolean | undefined
  readonly required?: boolean | undefined
}

export function TemporalPickerTrigger({
  id,
  skipFocusRegistration = false,
  render,
  nativeButton,
  disabled: disabledProp,
  required: requiredProp,
  "aria-invalid": ariaInvalidProp,
  "aria-required": ariaRequiredProp,
  "aria-describedby": ariaDescribedByProp,
  className,
  ref,
  ...props
}: TemporalPickerTriggerProps) {
  const { registerFocusTarget } = useTemporalHost()
  const chrome = useTemporalChrome()
  const resolvedId = usePickerTriggerId(id)

  const registerTriggerRef = useCallback(
    (node: HTMLElement | null) =>
      skipFocusRegistration ? NOOP : registerFocusTarget("trigger", node),
    [registerFocusTarget, skipFocusRegistration],
  )
  const mergedRef = useMergedRefs(registerTriggerRef, ref)

  const resolvedDisabled = Boolean(chrome?.disabled) || disabledProp
  const resolvedRequired = Boolean(chrome?.required || requiredProp)
  const resolvedAriaRequired = resolveTriggerAriaRequired(
    resolvedRequired,
    props.role,
    ariaRequiredProp,
  )
  const resolvedAriaInvalid =
    ariaInvalidProp ??
    (isAriaInvalidActive(chrome?.ariaInvalid) ? true : undefined)
  const isInvalid = isAriaInvalidActive(resolvedAriaInvalid)
  const describedBy =
    [ariaDescribedByProp, chrome?.reportId].filter(Boolean).join(" ") ||
    undefined

  return (
    <PopoverTrigger
      ref={mergedRef}
      id={resolvedId}
      data-readonly={chrome?.readOnly ? "" : undefined}
      data-required={resolvedRequired ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      disabled={resolvedDisabled}
      aria-required={resolvedAriaRequired}
      aria-invalid={resolvedAriaInvalid}
      aria-describedby={describedBy}
      render={render ?? DEFAULT_TRIGGER_BUTTON_RENDER}
      nativeButton={nativeButton ?? (render === undefined ? true : undefined)}
      // eslint-disable-next-line shadcn/require-static-classes -- preserve Base UI function-form className parity across picker triggers
      className={mergePickerStateClassName(
        PICKER_TRIGGER_BUTTON_BASE_CLASS,
        className,
      )}
      {...props}
    />
  )
}

export interface TemporalPickerValueProps<
  TValue,
  TFormatted = NonNullable<TValue>,
> extends Omit<ComponentProps<"span">, "children"> {
  readonly dataSlot?: string | undefined
  readonly placeholder?: ReactNode | undefined
  readonly hasValue?:
    ((value: TValue) => value is TFormatted & TValue) | undefined
  readonly format?: ((value: TFormatted) => ReactNode) | undefined
  readonly children?: ReactNode | ((value: TValue) => ReactNode) | undefined
}

function defaultHasValue<TValue, TFormatted>(
  value: TValue,
): value is TFormatted & TValue {
  return value !== null && value !== undefined && value !== ""
}

export function TemporalPickerValue<T>({
  dataSlot,
  placeholder,
  hasValue,
  format,
  className,
  children,
  ...props
}: TemporalPickerValueProps<T | null, T>) {
  const {
    slot,
    value: committed,
    format: defaultFormat,
    open,
  } = useTemporalPicker<T, unknown>()
  const checkValue =
    hasValue ??
    (defaultHasValue as (value: T | null) => value is T & (T | null))

  let content: ReactNode
  let isPlaceholder = false

  if (typeof children === "function") {
    content = children(committed)
  } else if (children !== undefined) {
    content = children
  } else if (checkValue(committed)) {
    content =
      format !== undefined
        ? format(committed)
        : normalizeTemporalSpaces(defaultFormat(committed))
  } else {
    content = placeholder ?? null
    isPlaceholder = true
  }

  return (
    <span
      data-slot={dataSlot ?? `${slot}-value`}
      data-placeholder={isPlaceholder ? "" : undefined}
      className={cn(
        "truncate",
        isPlaceholder && !open && "text-muted-foreground",
        className,
      )}
      {...props}
    >
      {content}
    </span>
  )
}

function TemporalError() {
  const { error, reportId, open } = useTemporalPicker()
  return error && (!reportId || open) ? (
    <p role="alert" id={reportId} className="text-sm text-destructive">
      {error}
    </p>
  ) : null
}

export type TemporalPickerContentProps = ComponentProps<typeof PopoverContent>

export function TemporalPickerContent({
  align = "start",
  sideOffset = 4,
  className,
  render,
  ref,
  children,
  ...props
}: TemporalPickerContentProps) {
  useRegisterPickerOverlayContent()

  const isFnClassName = typeof className === "function"
  const renderElementRef =
    isFnClassName &&
    isValidElement<{ readonly ref?: Ref<HTMLDivElement> | undefined }>(render)
      ? render.props.ref
      : undefined
  const mergedRef = useMergedRefs(ref, renderElementRef)
  const resolvedRender = isFnClassName
    ? wrapPopupRenderWithStateClassName(render, className)
    : render
  const resolvedClassName = isFnClassName
    ? PICKER_CONTENT_BASE_CLASS
    : cn(PICKER_CONTENT_BASE_CLASS, className)

  return (
    <PopoverContent
      ref={mergedRef}
      data-surface="popover"
      align={align}
      sideOffset={sideOffset}
      className={resolvedClassName}
      render={resolvedRender}
      {...props}
    >
      <InlinePanelContext value={null}>
        {children}
        <TemporalError />
      </InlinePanelContext>
    </PopoverContent>
  )
}

function syncPanelAriaAttribute(
  element: HTMLElement | null,
  attribute: "aria-labelledby" | "aria-describedby",
  explicitValue: string | undefined,
  registeredValue: string | undefined,
): void {
  if (element === null) return
  const effective = explicitValue ?? registeredValue
  if (effective !== undefined) {
    if (element.getAttribute(attribute) !== effective) {
      element.setAttribute(attribute, effective)
    }
    return
  }
  if (element.hasAttribute(attribute)) {
    element.removeAttribute(attribute)
  }
}

export interface TemporalPickerPanelProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
}

export function TemporalPickerPanel({
  dataSlot,
  role = "group",
  tabIndex = -1,
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  "aria-invalid": ariaInvalidProp,
  "aria-errormessage": ariaErrorMessageProp,
  className,
  children,
  ref,
  ...props
}: TemporalPickerPanelProps) {
  const { registerFocusTarget, slot } = useTemporalHost()
  const chrome = useTemporalChrome()
  const panelRef = useRef<HTMLDivElement | null>(null)
  const registeredTitleIdRef = useRef<string | undefined>(undefined)
  const registeredDescriptionIdRef = useRef<string | undefined>(undefined)
  const explicitLabelledByRef = useRef(ariaLabelledByProp)
  const explicitDescribedByRef = useRef(ariaDescribedByProp)

  const handleTitleIdChange = useCallback((nextId: string | undefined) => {
    registeredTitleIdRef.current = nextId
    syncPanelAriaAttribute(
      panelRef.current,
      "aria-labelledby",
      explicitLabelledByRef.current,
      nextId,
    )
  }, [])

  const handleDescriptionIdChange = useCallback(
    (nextId: string | undefined) => {
      registeredDescriptionIdRef.current = nextId
      syncPanelAriaAttribute(
        panelRef.current,
        "aria-describedby",
        explicitDescribedByRef.current,
        nextId,
      )
    },
    [],
  )

  useIsomorphicLayoutEffect(() => {
    explicitLabelledByRef.current = ariaLabelledByProp
    explicitDescribedByRef.current = ariaDescribedByProp
    syncPanelAriaAttribute(
      panelRef.current,
      "aria-labelledby",
      ariaLabelledByProp,
      registeredTitleIdRef.current,
    )
    syncPanelAriaAttribute(
      panelRef.current,
      "aria-describedby",
      ariaDescribedByProp,
      registeredDescriptionIdRef.current,
    )
  }, [ariaDescribedByProp, ariaLabelledByProp])

  const attachPanelRef = useCallback((node: HTMLDivElement | null) => {
    panelRef.current = node
    if (node !== null) {
      syncPanelAriaAttribute(
        node,
        "aria-labelledby",
        explicitLabelledByRef.current,
        registeredTitleIdRef.current,
      )
      syncPanelAriaAttribute(
        node,
        "aria-describedby",
        explicitDescribedByRef.current,
        registeredDescriptionIdRef.current,
      )
    }
  }, [])

  const registerPanelRef = useCallback(
    (node: HTMLDivElement | null) => registerFocusTarget("panel", node),
    [registerFocusTarget],
  )
  const mergedRef = useMergedRefs(attachPanelRef, registerPanelRef, ref)

  // Never permit landmark `role="region"` on inline TemporalPickerPanel.
  const effectiveRole = role === "region" ? "group" : role
  const resolvedDataSlot = dataSlot ?? `${slot}-panel`
  const reportId = chrome?.reportId

  return (
    <InlinePanelProvider
      onTitleIdChange={handleTitleIdChange}
      onDescriptionIdChange={handleDescriptionIdChange}
    >
      <div
        ref={mergedRef}
        tabIndex={tabIndex}
        data-slot={resolvedDataSlot}
        data-surface="popover"
        data-readonly={chrome?.readOnly ? "" : undefined}
        data-disabled={chrome?.disabled ? "" : undefined}
        data-invalid={isAriaInvalidActive(chrome?.ariaInvalid) ? "" : undefined}
        role={effectiveRole}
        aria-invalid={ariaInvalidProp ?? (reportId ? true : undefined)}
        aria-errormessage={ariaErrorMessageProp ?? reportId}
        {...(ariaLabelledByProp !== undefined
          ? { "aria-labelledby": ariaLabelledByProp }
          : {})}
        {...(ariaDescribedByProp !== undefined
          ? { "aria-describedby": ariaDescribedByProp }
          : {})}
        className={cn(PICKER_PANEL_BASE_CLASS, "gap-3 p-3", className)}
        {...props}
      >
        {children}
        <TemporalError />
      </div>
    </InlinePanelProvider>
  )
}

export interface TemporalPickerHeaderProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
}

export function TemporalPickerHeader({
  dataSlot,
  className,
  ...props
}: TemporalPickerHeaderProps) {
  const slot = useTemporalSlot()
  const panel = use(InlinePanelContext)
  const resolvedDataSlot = dataSlot ?? `${slot}-header`

  if (panel) {
    return (
      <div
        data-slot={resolvedDataSlot}
        className={cn(
          "col-span-full flex w-full shrink-0 flex-col gap-0.5 border-b border-border px-(--picker-inset,--spacing(3)) py-2.5 text-sm",
          className,
        )}
        {...props}
      />
    )
  }

  return (
    <PopoverHeader
      className={cn(
        "col-span-full border-b border-border px-3 py-2.5",
        className,
      )}
      {...props}
    />
  )
}

export interface TemporalPickerTitleProps extends Omit<
  PopoverPrimitive.Title.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly dataSlot?: string | undefined
}

export interface TemporalPickerDescriptionProps extends Omit<
  PopoverPrimitive.Description.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly dataSlot?: string | undefined
}

function TemporalInlineText({
  tag,
  baseClassName,
  id,
  dataSlot,
  className,
  style,
  render,
  ref,
  ...props
}: Record<string, unknown> & {
  readonly tag: "h2" | "p"
  readonly baseClassName: string
  readonly id: string
  readonly dataSlot: string
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLElement> | undefined
}) {
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_INLINE_RENDER_STATE) : style
  return useRender({
    defaultTagName: tag,
    render: render as useRender.RenderProp<Record<string, never>> | undefined,
    ref,
    state: EMPTY_INLINE_RENDER_STATE,
    props: {
      "data-slot": dataSlot,
      ...mergeProps(
        {
          id,
          className: cn(baseClassName, className),
          ...(resolvedStyle !== undefined
            ? { style: resolvedStyle as ComponentProps<"div">["style"] }
            : {}),
        },
        props as ComponentProps<"div">,
      ),
    },
  })
}

function TemporalPickerText({
  kind,
  id: idProp,
  dataSlot,
  className,
  style,
  render,
  ref,
  ...props
}: {
  readonly kind: "title" | "description"
  readonly id?: string | undefined
  readonly dataSlot?: string | undefined
  readonly className?: string | undefined
  readonly style?: unknown
  readonly render?: unknown
  readonly ref?: Ref<HTMLElement> | undefined
} & Record<string, unknown>) {
  const slot = useTemporalSlot()
  const panel = use(InlinePanelContext)
  const register =
    kind === "title" ? panel?.registerTitle : panel?.registerDescription
  const {
    fallbackId,
    syncedId,
    effectiveRender,
    ref: mergedRef,
  } = useSyncedRenderElementId({
    render,
    id: idProp,
    ref,
  })
  const resolvedId = render === undefined ? idProp : syncedId
  useIsomorphicLayoutEffect(() => register?.(syncedId), [register, syncedId])
  const isTitle = kind === "title"
  const resolvedDataSlot = dataSlot ?? `${slot}-${kind}`

  if (panel) {
    return (
      <TemporalInlineText
        tag={isTitle ? "h2" : "p"}
        baseClassName={isTitle ? "font-medium" : "text-muted-foreground"}
        ref={mergedRef}
        id={fallbackId}
        dataSlot={resolvedDataSlot}
        className={className}
        style={style}
        render={render}
        {...props}
      />
    )
  }

  const OverlayText = (
    isTitle ? PopoverTitle : PopoverDescription
  ) as ComponentType<Record<string, unknown>>
  return (
    <OverlayText
      ref={mergedRef}
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      className={className}
      style={style}
      render={effectiveRender}
      {...props}
    />
  )
}

export function TemporalPickerTitle(props: TemporalPickerTitleProps) {
  return (
    <TemporalPickerText kind="title" {...(props as Record<string, unknown>)} />
  )
}

export function TemporalPickerDescription(
  props: TemporalPickerDescriptionProps,
) {
  return (
    <TemporalPickerText
      kind="description"
      {...(props as Record<string, unknown>)}
    />
  )
}

export type TemporalPickerCloseProps = PopoverPrimitive.Close.Props

export function TemporalPickerClose(props: TemporalPickerCloseProps) {
  const panel = use(InlinePanelContext)
  if (panel) {
    return null
  }
  return <PopoverPrimitive.Close data-slot="popover-close" {...props} />
}

type ActionButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

type ActionButtonMouseDownEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onMouseDown"]>
>[0]

export interface TemporalPickerActionButtonProps extends Omit<
  ComponentProps<typeof Button>,
  "className"
> {
  readonly className?: string | undefined
}

function TemporalActionButton({
  slot,
  onAction,
  guardDiscard = false,
  onClick,
  onMouseDown,
  className,
  ...props
}: TemporalPickerActionButtonProps & {
  readonly slot: string
  readonly onAction: () => void
  readonly guardDiscard?: boolean | undefined
}) {
  const handleClick = (event: ActionButtonClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      onAction()
    }
  }

  const handleMouseDown = guardDiscard
    ? (event: ActionButtonMouseDownEvent) => {
        onMouseDown?.(event)
        if (!event.defaultPrevented && event.button === 0) {
          event.preventDefault()
        }
      }
    : onMouseDown

  return (
    <Button
      data-slot={slot}
      data-surface="popover"
      data-selection-commit-discard-input={guardDiscard ? "" : undefined}
      onClick={handleClick}
      onMouseDown={handleMouseDown}
      className={cn(SELECTION_COMMIT_ACTION_BUTTON_CLASS, className)}
      {...props}
    />
  )
}

export function TemporalPickerApply({
  variant = "default",
  disabled: disabledProp,
  children = "Apply",
  ...props
}: TemporalPickerActionButtonProps) {
  const flags = useTemporalCommitFlags()
  const actions = useTemporalCommitActions()

  if (flags.mode === "immediate") {
    return null
  }

  return (
    <TemporalActionButton
      slot="selection-commit-apply"
      variant={variant}
      disabled={
        flags.locked || flags.applyDisabled
          ? true
          : (disabledProp ?? !flags.canCommit)
      }
      onAction={actions.commit}
      {...props}
    >
      {children}
    </TemporalActionButton>
  )
}

export function TemporalPickerClear({
  variant = "ghost",
  disabled: disabledProp,
  children = "Clear",
  ...props
}: TemporalPickerActionButtonProps) {
  const flags = useTemporalCommitFlags()
  const actions = useTemporalCommitActions()

  return (
    <TemporalActionButton
      slot="selection-commit-clear"
      guardDiscard
      variant={variant}
      disabled={flags.locked ? true : (disabledProp ?? !flags.canClear)}
      onAction={actions.clear}
      {...props}
    >
      {children}
    </TemporalActionButton>
  )
}

export function TemporalPickerReset({
  variant = "ghost",
  disabled: disabledProp,
  children = "Reset",
  ...props
}: TemporalPickerActionButtonProps) {
  const flags = useTemporalCommitFlags()
  const actions = useTemporalCommitActions()

  return (
    <TemporalActionButton
      slot="selection-commit-reset"
      guardDiscard
      variant={variant}
      disabled={flags.locked ? true : (disabledProp ?? !flags.canReset)}
      onAction={actions.reset}
      {...props}
    >
      {children}
    </TemporalActionButton>
  )
}

export function TemporalPickerCancel({
  variant = "outline",
  disabled = false,
  children = "Cancel",
  ...props
}: TemporalPickerActionButtonProps) {
  const mode = useTemporalCommitMode()
  const actions = useTemporalCommitActions()

  if (mode === "immediate") {
    return null
  }

  return (
    <TemporalActionButton
      slot="selection-commit-cancel"
      guardDiscard
      variant={variant}
      disabled={disabled}
      onAction={actions.cancel}
      {...props}
    >
      {children}
    </TemporalActionButton>
  )
}

const DEFAULT_TEMPORAL_FOOTER_ACTIONS = (
  <>
    <TemporalPickerClear className="me-auto" />
    <TemporalPickerApply />
  </>
)

export interface TemporalPickerFooterProps extends ComponentProps<"div"> {
  readonly visibility?: "staged" | "always" | undefined
}

export function TemporalPickerFooter({
  visibility = "staged",
  className,
  children,
  ...props
}: TemporalPickerFooterProps) {
  const mode = useTemporalCommitMode()

  if (visibility === "staged" && mode === "immediate") {
    return null
  }

  return (
    <div
      data-slot="selection-commit-footer"
      data-picker-zone="footer"
      data-surface="popover"
      data-mode={mode}
      className={cn(
        "order-3 col-span-full flex w-full shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border px-(--picker-inset,--spacing(3)) py-2.5",
        className,
      )}
      {...props}
    >
      {children ?? DEFAULT_TEMPORAL_FOOTER_ACTIONS}
    </div>
  )
}
