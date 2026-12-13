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
  InlinePanelContext,
  InlinePanelProvider,
  usePickerFamily,
  usePickerTriggerId,
  useRegisterPickerOverlayContent,
} from "@/components/ui/shadcn-extended/picker-shell-core"
import {
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitFooter,
  SelectionCommitReset,
  type SelectionCommitActionButtonProps,
  type SelectionCommitFooterProps,
} from "@/components/ui/shadcn-extended/selection-commit"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import { NOOP } from "@/lib/runtime-primitives"

function isAriaInvalidActive(value: AriaAttributes["aria-invalid"]): boolean {
  return (
    value === true ||
    value === "true" ||
    value === "grammar" ||
    value === "spelling"
  )
}

const EMPTY_INLINE_RENDER_STATE: Record<string, never> = Object.freeze({})

const DEFAULT_TRIGGER_BUTTON_RENDER = <Button variant="outline" />
const PICKER_TRIGGER_BUTTON_BASE_CLASS =
  "justify-start font-normal tabular-nums"
const PICKER_SHELL_CONTENT_BASE_CLASS =
  "w-auto max-w-[calc(100vw-2rem)] gap-3 p-3 motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none"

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

export interface PickerTriggerButtonProps
  extends PopoverPrimitive.Trigger.Props {
  readonly skipFocusRegistration?: boolean | undefined
  readonly required?: boolean | undefined
}

export function PickerTriggerButton({
  id,
  skipFocusRegistration = false,
  render,
  nativeButton,
  disabled: disabledProp,
  required: requiredProp,
  "aria-invalid": ariaInvalidProp,
  "aria-required": ariaRequiredProp,
  className,
  ref,
  ...props
}: PickerTriggerButtonProps) {
  const family = usePickerFamily()
  const resolvedId = usePickerTriggerId(id)
  const registerFocusTarget = family?.registerFocusTarget

  const registerTriggerRef = useCallback(
    (node: HTMLElement | null) =>
      skipFocusRegistration || registerFocusTarget === undefined
        ? NOOP
        : registerFocusTarget("trigger", node),
    [registerFocusTarget, skipFocusRegistration],
  )
  const mergedRef = useMergedRefs(registerTriggerRef, ref)

  const resolvedDisabled = disabledProp ?? family?.disabled
  const resolvedRequired = Boolean(requiredProp)
  const resolvedAriaRequired = resolveTriggerAriaRequired(
    resolvedRequired,
    props.role,
    ariaRequiredProp,
  )
  const resolvedAriaInvalid =
    ariaInvalidProp ??
    (isAriaInvalidActive(family?.ariaInvalid) ? true : undefined)
  const isInvalid = isAriaInvalidActive(resolvedAriaInvalid)

  return (
    <PopoverTrigger
      ref={mergedRef}
      id={resolvedId}
      data-readonly={family?.readOnly ? "" : undefined}
      data-required={resolvedRequired ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      disabled={resolvedDisabled}
      aria-required={resolvedAriaRequired}
      aria-invalid={resolvedAriaInvalid}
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

export type PickerShellContentProps = ComponentProps<typeof PopoverContent>

export function PickerShellContent({
  align = "start",
  sideOffset = 4,
  className,
  render,
  ref,
  children,
  ...props
}: PickerShellContentProps) {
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
    ? PICKER_SHELL_CONTENT_BASE_CLASS
    : cn(PICKER_SHELL_CONTENT_BASE_CLASS, className)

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
      <InlinePanelContext value={null}>{children}</InlinePanelContext>
    </PopoverContent>
  )
}

export interface PickerShellPanelProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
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

export function PickerShellPanel({
  dataSlot,
  role = "group",
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  className,
  children,
  ref,
  ...props
}: PickerShellPanelProps) {
  const family = usePickerFamily()
  const registerFocusTarget = family?.registerFocusTarget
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
    (node: HTMLDivElement | null) =>
      registerFocusTarget !== undefined
        ? registerFocusTarget("panel", node)
        : NOOP,
    [registerFocusTarget],
  )
  const mergedRef = useMergedRefs(attachPanelRef, registerPanelRef, ref)

  // Never permit landmark `role="region"` on inline PickerShellPanel.
  const effectiveRole = role === "region" ? "group" : role
  const resolvedDataSlot = dataSlot ?? `${family?.slotPrefix ?? "picker"}-panel`

  return (
    <InlinePanelProvider
      onTitleIdChange={handleTitleIdChange}
      onDescriptionIdChange={handleDescriptionIdChange}
    >
      <div
        ref={mergedRef}
        data-slot={resolvedDataSlot}
        data-surface="popover"
        data-readonly={family?.readOnly ? "" : undefined}
        data-disabled={family?.disabled ? "" : undefined}
        data-invalid={isAriaInvalidActive(family?.ariaInvalid) ? "" : undefined}
        role={effectiveRole}
        {...(ariaLabelledByProp !== undefined
          ? { "aria-labelledby": ariaLabelledByProp }
          : {})}
        {...(ariaDescribedByProp !== undefined
          ? { "aria-describedby": ariaDescribedByProp }
          : {})}
        className={cn(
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
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </InlinePanelProvider>
  )
}

export interface PickerShellHeaderProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
}

export function PickerShellHeader({
  dataSlot,
  className,
  ...props
}: PickerShellHeaderProps) {
  const family = usePickerFamily()
  const panel = use(InlinePanelContext)
  const resolvedDataSlot =
    dataSlot ?? `${family?.slotPrefix ?? "picker"}-header`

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

function useSyncedBaseUiElementProps<TElement extends HTMLElement, TRender>({
  render,
  id,
  ref,
}: {
  readonly render?: TRender
  readonly id?: string | undefined
  readonly ref?: Ref<TElement> | undefined
}): {
  readonly fallbackId: string
  readonly syncedId: string
  readonly resolvedId: string | undefined
  readonly render: TRender
  readonly ref: (node: TElement | null) => () => void
} {
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<TElement>({
    render,
    id,
    ref,
  })

  const effectiveRender = useSyncedFallbackRender(
    render as TRender,
    fallbackId,
    syncedId,
  )

  return {
    fallbackId,
    syncedId,
    resolvedId: render === undefined ? id : syncedId,
    render: effectiveRender,
    ref: mergedRef,
  }
}

export interface PickerShellTitleProps extends Omit<
  PopoverPrimitive.Title.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly dataSlot?: string | undefined
}

export interface PickerShellDescriptionProps extends Omit<
  PopoverPrimitive.Description.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly dataSlot?: string | undefined
}

function PickerShellInlineText({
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

function PickerShellText({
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
  const family = usePickerFamily()
  const panel = use(InlinePanelContext)
  const register =
    kind === "title" ? panel?.registerTitle : panel?.registerDescription
  const {
    fallbackId,
    syncedId,
    resolvedId,
    render: effectiveRender,
    ref: mergedRef,
  } = useSyncedBaseUiElementProps<HTMLElement, unknown>({
    render,
    id: idProp,
    ref,
  })
  useIsomorphicLayoutEffect(() => register?.(syncedId), [register, syncedId])
  const isTitle = kind === "title"
  const resolvedDataSlot =
    dataSlot ?? `${family?.slotPrefix ?? "picker"}-${kind}`

  if (panel) {
    return (
      <PickerShellInlineText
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

export function PickerShellTitle(props: PickerShellTitleProps) {
  return (
    <PickerShellText kind="title" {...(props as Record<string, unknown>)} />
  )
}

export function PickerShellDescription(props: PickerShellDescriptionProps) {
  return (
    <PickerShellText
      kind="description"
      {...(props as Record<string, unknown>)}
    />
  )
}

export type PickerShellCloseProps = PopoverPrimitive.Close.Props

export function PickerShellClose({ ...props }: PickerShellCloseProps) {
  const panel = use(InlinePanelContext)

  if (panel) {
    return null
  }

  return <PopoverPrimitive.Close data-slot="popover-close" {...props} />
}

export interface PickerValueProps<
  TValue,
  TFormatted = NonNullable<TValue>,
> extends Omit<ComponentProps<"span">, "children"> {
  readonly dataSlot?: string | undefined
  readonly value: TValue
  readonly open?: boolean | undefined
  readonly placeholder?: ReactNode | undefined
  readonly hasValue?:
    ((value: TValue) => value is TFormatted & TValue) | undefined
  readonly format?: ((value: TFormatted) => ReactNode) | undefined
  readonly defaultFormat?: ((value: TFormatted) => ReactNode) | undefined
  readonly children?: ReactNode | ((value: TValue) => ReactNode) | undefined
}

function defaultHasValue<TValue, TFormatted>(
  value: TValue,
): value is TFormatted & TValue {
  return value !== null && value !== undefined && value !== ""
}

export function PickerValue<TValue, TFormatted = NonNullable<TValue>>({
  dataSlot = "picker-value",
  value: committed,
  open: isOpen = false,
  placeholder,
  hasValue,
  format,
  defaultFormat,
  className,
  children,
  ...props
}: PickerValueProps<TValue, TFormatted>) {
  const checkValue =
    hasValue ??
    (defaultHasValue as (value: TValue) => value is TFormatted & TValue)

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
        : defaultFormat !== undefined
          ? defaultFormat(committed)
          : String(committed)
  } else {
    content = placeholder ?? null
    isPlaceholder = true
  }

  return (
    <span
      data-slot={dataSlot}
      data-placeholder={isPlaceholder ? "" : undefined}
      className={cn(
        "truncate",
        isPlaceholder && !isOpen && "text-muted-foreground",
        className,
      )}
      {...props}
    >
      {content}
    </span>
  )
}

type PickerFooterProps = SelectionCommitFooterProps

type PickerActionProps = SelectionCommitActionButtonProps

const PICKER_COMMIT_ACTION_COMPONENTS = {
  apply: SelectionCommitApply,
  clear: SelectionCommitClear,
  reset: SelectionCommitReset,
  cancel: SelectionCommitCancel,
} as const

type PickerCommitActionKind = keyof typeof PICKER_COMMIT_ACTION_COMPONENTS

function PickerCommitAction({
  kind,
  disabled,
  className,
  ...props
}: PickerActionProps & { kind: PickerCommitActionKind }) {
  const family = usePickerFamily()
  const Action = PICKER_COMMIT_ACTION_COMPONENTS[kind]
  const locked =
    kind !== "cancel" &&
    (family?.disabled ||
      family?.readOnly ||
      (kind === "apply" && family?.applyDisabled))
  return (
    <Action
      {...props}
      disabled={locked || disabled}
      className={cn(
        "min-h-(--picker-target,var(--selection-commit-action-min))",
        className,
      )}
    />
  )
}

export function PickerApply(props: PickerActionProps) {
  return <PickerCommitAction kind="apply" {...props} />
}

export function PickerClear(props: PickerActionProps) {
  return <PickerCommitAction kind="clear" {...props} />
}

export function PickerReset(props: PickerActionProps) {
  return <PickerCommitAction kind="reset" {...props} />
}

export function PickerCancel(props: PickerActionProps) {
  return <PickerCommitAction kind="cancel" {...props} />
}

const DEFAULT_PICKER_FOOTER_ACTIONS = (
  <>
    <PickerClear className="me-auto" />
    <PickerApply />
  </>
)

export function PickerFooter({
  className,
  children,
  ...props
}: PickerFooterProps) {
  return (
    <SelectionCommitFooter
      className={cn(
        "order-3 col-span-full w-full px-(--picker-inset,--spacing(3))",
        className,
      )}
      {...props}
    >
      {children ?? DEFAULT_PICKER_FOOTER_ACTIONS}
    </SelectionCommitFooter>
  )
}

export {
  PickerFormField,
  usePickerFormField,
} from "@/components/ui/shadcn-extended/picker-form-field"

export {
  PickerShell,
  PickerShellFamilyProvider,
  usePickerShell,
  type PickerShellProps,
} from "@/components/ui/shadcn-extended/picker-shell-core"
