"use client"

import {
  cloneElement,
  createContext,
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
  PickerContainerScopeProvider,
  getPickerShellPartProps,
  isAriaInvalidActive,
  useOptionalPickerShellChrome,
  useOptionalPickerShellOpen,
  usePickerContainerScope,
  usePickerRootIdOwner,
  usePickerShellChrome,
  useRegisterPickerOverlayContent,
  type PickerContainerKind,
  type PickerShellChromeContextValue,
  type PickerShellTriggerProps,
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
  areValuesEqual,
  useSelectionCommitContext,
  type SelectionCommitActionButtonProps,
  type SelectionCommitFooterProps,
  type SelectionCommitSelectOptions,
} from "@/components/ui/shadcn-extended/selection-commit"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import {
  NOOP,
  normalizeSurfaceKind,
  type EdgeDirection,
} from "@/lib/runtime-primitives"

const EMPTY_INLINE_RENDER_STATE: Record<string, never> = Object.freeze({})

const DEFAULT_TRIGGER_BUTTON_RENDER = <Button variant="outline" />
const PICKER_TRIGGER_BUTTON_BASE_CLASS =
  "justify-start font-normal tabular-nums"
const PICKER_SHELL_CONTENT_BASE_CLASS =
  "w-auto gap-0 p-0 motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none"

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
export function resolveTriggerAriaRequired(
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
export function mergePickerStateClassName<TState>(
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

export function PickerShellTrigger({
  id: idProp,
  ...props
}: PickerShellTriggerProps) {
  const resolvedId = usePickerRootIdOwner("trigger", idProp)

  return (
    <PopoverTrigger
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      {...props}
    />
  )
}

export interface PickerTriggerButtonProps extends PickerShellTriggerProps {
  readonly skipFocusRegistration?: boolean | undefined
  readonly required?: boolean | undefined
}

export function PickerTriggerButton({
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
  const { family } = usePickerShellChrome()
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
    <PickerShellTrigger
      ref={mergedRef}
      {...getPickerShellPartProps(family, "trigger")}
      data-readonly={family?.readOnly ? "" : undefined}
      data-required={resolvedRequired ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      disabled={resolvedDisabled}
      aria-required={resolvedAriaRequired}
      aria-invalid={resolvedAriaInvalid}
      render={render ?? DEFAULT_TRIGGER_BUTTON_RENDER}
      nativeButton={nativeButton ?? (render === undefined ? true : undefined)}
      // eslint-disable-next-line shadcn/require-static-classes -- preserve Base UI function-form className parity across PickerShellTrigger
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
  finalFocus,
  className,
  render,
  ref,
  children,
  ...props
}: PickerShellContentProps) {
  const chrome = useOptionalPickerShellChrome()
  if (chrome === null)
    throw new Error("PickerShell parts must be used within a PickerShell root.")
  const isOpen = useOptionalPickerShellOpen() ?? false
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
      {...getPickerShellPartProps(chrome.family, "content")}
      data-surface={chrome.state.surface}
      align={align}
      sideOffset={sideOffset}
      finalFocus={finalFocus ?? chrome.meta.finalFocus}
      className={resolvedClassName}
      render={resolvedRender}
      {...props}
    >
      <PickerContainerScopeProvider container="overlay" isVisible={isOpen}>
        {children}
      </PickerContainerScopeProvider>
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
  const shell = useOptionalPickerShellChrome()
  const family = shell?.family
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
  const resolvedDataSlot =
    dataSlot ??
    (family !== undefined ? `${family.slotPrefix}-panel` : "picker-panel")

  return (
    <PickerContainerScopeProvider
      container="inline"
      isVisible
      onTitleIdChange={handleTitleIdChange}
      onDescriptionIdChange={handleDescriptionIdChange}
    >
      <div
        ref={mergedRef}
        data-slot={resolvedDataSlot}
        data-surface={shell?.state.surface ?? "native"}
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
    </PickerContainerScopeProvider>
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
  const family = useOptionalPickerShellChrome()?.family
  const { container } = usePickerContainerScope()
  const partProps = getPickerShellPartProps(family, "header")
  const resolvedDataSlot =
    dataSlot ??
    (family !== undefined ? `${family.slotPrefix}-header` : "picker-header")

  if (container === "inline") {
    return (
      <div
        data-slot={resolvedDataSlot}
        {...partProps}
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
      {...partProps}
      className={cn(
        "col-span-full border-b border-border px-3 py-2.5",
        className,
      )}
      {...props}
    />
  )
}

function preventPendingInputBlurMouseDown(
  event: {
    readonly defaultPrevented: boolean
    readonly button: number
    preventDefault: () => void
  },
  hasRegisteredPendingInputs: (() => boolean) | undefined,
): void {
  if (
    !event.defaultPrevented &&
    event.button === 0 &&
    hasRegisteredPendingInputs?.()
  ) {
    event.preventDefault()
  }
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
  partProps,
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
  readonly partProps: Readonly<Record<string, string>> | undefined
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
      ...partProps,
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
  const family = useOptionalPickerShellChrome()?.family
  const { container, registerTitle, registerDescription } =
    usePickerContainerScope()
  const register = kind === "title" ? registerTitle : registerDescription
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
  useIsomorphicLayoutEffect(
    () => (container === "inline" ? register(syncedId) : undefined),
    [container, register, syncedId],
  )
  const isTitle = kind === "title"
  const partProps = getPickerShellPartProps(family, kind)
  const resolvedDataSlot =
    dataSlot ??
    (family !== undefined ? `${family.slotPrefix}-${kind}` : `picker-${kind}`)

  if (container === "inline") {
    return (
      <PickerShellInlineText
        tag={isTitle ? "h2" : "p"}
        baseClassName={isTitle ? "font-medium" : "text-muted-foreground"}
        ref={mergedRef}
        id={fallbackId}
        dataSlot={resolvedDataSlot}
        partProps={partProps}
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
      {...partProps}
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
  const family = useOptionalPickerShellChrome()?.family
  const { container } = usePickerContainerScope()

  if (container === "inline") {
    return null
  }

  return (
    <PopoverPrimitive.Close
      data-slot="popover-close"
      {...getPickerShellPartProps(family, "close")}
      {...props}
    />
  )
}

export interface PickerValueProps<
  TValue,
  TFormatted = NonNullable<TValue>,
> extends Omit<ComponentProps<"span">, "children"> {
  readonly dataSlot?: string | undefined
  readonly value?: TValue | undefined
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

function PickerValueDisplay<TValue, TFormatted = NonNullable<TValue>>({
  dataSlot = "picker-value",
  committed,
  isOpen,
  placeholder,
  hasValue,
  format,
  defaultFormat,
  className,
  children,
  ...props
}: Omit<PickerValueProps<TValue, TFormatted>, "value" | "open"> & {
  readonly committed: TValue
  readonly isOpen: boolean
}) {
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

function PickerValueFromCommit<TValue, TFormatted = NonNullable<TValue>>({
  isOpen,
  ...props
}: Omit<PickerValueProps<TValue, TFormatted>, "value" | "open"> & {
  readonly isOpen: boolean
}) {
  const commit = useSelectionCommitContext<TValue>()
  return (
    <PickerValueDisplay<TValue, TFormatted>
      committed={commit.state.committedValue}
      isOpen={isOpen}
      {...props}
    />
  )
}

function PickerValueResolved<TValue, TFormatted = NonNullable<TValue>>({
  value: valueProp,
  isOpen,
  ...props
}: Omit<PickerValueProps<TValue, TFormatted>, "open"> & {
  readonly isOpen: boolean
}) {
  if (valueProp !== undefined) {
    return (
      <PickerValueDisplay<TValue, TFormatted>
        committed={valueProp}
        isOpen={isOpen}
        {...props}
      />
    )
  }

  return (
    <PickerValueFromCommit<TValue, TFormatted> isOpen={isOpen} {...props} />
  )
}

function PickerValueWithShellOpen<TValue, TFormatted = NonNullable<TValue>>(
  props: Omit<PickerValueProps<TValue, TFormatted>, "open">,
) {
  const shellOpen = useOptionalPickerShellOpen()
  return (
    <PickerValueResolved<TValue, TFormatted>
      isOpen={shellOpen ?? false}
      {...props}
    />
  )
}

export function PickerValue<TValue, TFormatted = NonNullable<TValue>>({
  open: openProp,
  ...props
}: PickerValueProps<TValue, TFormatted>) {
  if (openProp !== undefined) {
    return (
      <PickerValueResolved<TValue, TFormatted> isOpen={openProp} {...props} />
    )
  }

  return <PickerValueWithShellOpen<TValue, TFormatted> {...props} />
}

export type PickerPresetsLayout = "auto" | "side" | "bottom" | "rail" | "wrap"

export type PickerResolvedPresetsLayout = "side" | "bottom" | "rail" | "wrap"

export type PickerPresetsPopoverPlacement = "side" | "bottom"

export function resolvePickerPresetsLayout(
  layout: PickerPresetsLayout,
  popoverPlacement: PickerPresetsPopoverPlacement,
  surface: string,
  edge: EdgeDirection | undefined,
  container?: PickerContainerKind | undefined,
): PickerResolvedPresetsLayout {
  if (layout !== "auto") {
    return layout
  }
  const normalizedSurface = normalizeSurfaceKind(surface)
  if (normalizedSurface === "native") {
    if (container === "external") {
      return "wrap"
    }
    return popoverPlacement === "bottom" ? "bottom" : "side"
  }
  if (
    normalizedSurface === "drawer" &&
    (edge === undefined || edge === "bottom" || edge === "top")
  ) {
    return "rail"
  }
  return "wrap"
}

const PickerPresetsLayoutContext =
  createContext<PickerResolvedPresetsLayout | null>(null)

export interface PickerPresetsProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
  readonly layout?: PickerPresetsLayout | undefined
  readonly popoverPlacement?: PickerPresetsPopoverPlacement | undefined
  readonly surface?: string | undefined
  readonly edge?: EdgeDirection | undefined
}

export function PickerPresets({
  dataSlot,
  layout = "auto",
  popoverPlacement = "side",
  surface: surfaceProp,
  edge: edgeProp,
  role = "group",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ...props
}: PickerPresetsProps) {
  const shell = useOptionalPickerShellChrome()
  const family = shell?.family
  const { container } = usePickerContainerScope()
  const activeSurface = surfaceProp ?? shell?.state.surface ?? "popover"
  const activeEdge = edgeProp ?? shell?.state.edge
  const resolvedLayout = resolvePickerPresetsLayout(
    layout,
    popoverPlacement,
    activeSurface,
    activeEdge,
    container,
  )
  const resolvedDataSlot =
    dataSlot ??
    (family !== undefined ? `${family.slotPrefix}-presets` : "picker-presets")
  const resolvedAriaLabel =
    ariaLabel ?? (ariaLabelledBy ? undefined : family?.presetsAriaLabel)

  return (
    <PickerPresetsLayoutContext value={resolvedLayout}>
      <div
        data-slot={resolvedDataSlot}
        data-surface={activeSurface}
        data-presets-layout={resolvedLayout}
        data-base-ui-swipe-ignore={resolvedLayout === "rail" ? "x" : undefined}
        role={role}
        aria-label={resolvedAriaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn(
          "shrink-0",
          resolvedLayout === "side" &&
            "flex min-w-36 flex-col gap-1 border-e border-border p-2",
          resolvedLayout === "side" &&
            container === "inline" &&
            "max-sm:min-w-0 max-sm:flex-row max-sm:flex-wrap max-sm:border-e-0 max-sm:border-b",
          resolvedLayout === "bottom" &&
            "order-2 flex flex-wrap items-center gap-1.5 border-t border-border p-2",
          resolvedLayout === "rail" &&
            "flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-border px-3 py-2",
          resolvedLayout === "wrap" &&
            (container === "external"
              ? "flex flex-wrap items-center gap-1.5"
              : "flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2"),
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </PickerPresetsLayoutContext>
  )
}

type PresetButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

export interface PickerPresetProps<TValue> extends Omit<
  ComponentProps<typeof Button>,
  "value" | "className"
> {
  readonly dataSlot?: string | undefined
  readonly value?: TValue | undefined
  readonly resolveOnSelect?: (() => TValue) | undefined
  readonly isActive?: boolean | undefined
  readonly selectOptions?: SelectionCommitSelectOptions | undefined
  readonly onSelectPreset?: ((nextValue: TValue) => void) | undefined
  readonly className?: string | undefined
}

function PickerPresetButton<TValue>({
  dataSlot = "picker-preset",
  value,
  resolveOnSelect,
  isActive,
  activeSurface,
  closeOnSelect,
  selectValue,
  selectOptions,
  onSelectPreset,
  hasRegisteredPendingInputs,
  variant,
  size,
  onClick,
  onMouseDown,
  className,
  ...props
}: Omit<PickerPresetProps<TValue>, "isActive"> & {
  readonly isActive: boolean
  readonly activeSurface: string
  readonly closeOnSelect: boolean
  readonly hasRegisteredPendingInputs?: (() => boolean) | undefined
  readonly selectValue: (
    next: TValue,
    options?: SelectionCommitSelectOptions,
  ) => void
}) {
  const { container } = usePickerContainerScope()
  const resolvedLayout = use(PickerPresetsLayoutContext)
  const isAdapted = normalizeSurfaceKind(activeSurface) !== "native"

  const resolvedVariant =
    variant ??
    (isActive ? "secondary" : resolvedLayout === "side" ? "ghost" : "outline")

  return (
    <Button
      data-slot={dataSlot}
      data-surface={activeSurface}
      data-active={isActive ? "true" : undefined}
      variant={resolvedVariant}
      size={size ?? (isAdapted ? "default" : "sm")}
      aria-current={isActive ? "true" : undefined}
      onMouseDown={(event) => {
        onMouseDown?.(event)
        preventPendingInputBlurMouseDown(event, hasRegisteredPendingInputs)
      }}
      onClick={(event: PresetButtonClickEvent) => {
        onClick?.(event)
        if (event.defaultPrevented) return
        const nextValue =
          resolveOnSelect !== undefined ? resolveOnSelect() : (value as TValue)
        if (onSelectPreset !== undefined) {
          onSelectPreset(nextValue)
          return
        }
        selectValue(nextValue, selectOptions ?? { close: closeOnSelect })
      }}
      className={cn(
        resolvedLayout === "side" &&
          (container === "inline"
            ? "sm:w-full sm:justify-start"
            : "w-full justify-start"),
        resolvedLayout === "rail" && "shrink-0",
        "min-h-(--picker-target) any-pointer-coarse:min-h-11",
        isAdapted && "min-h-11",
        className,
      )}
      {...props}
      data-selection-commit-discard-input=""
    />
  )
}

function PickerPresetWithCommit<TValue>({
  value,
  resolveOnSelect,
  isActive: isActiveProp,
  shell,
  ...props
}: PickerPresetProps<TValue> & {
  readonly shell: PickerShellChromeContextValue<TValue> | null
}) {
  const commit = useSelectionCommitContext<TValue>()
  const isValueEqual = shell?.meta.isValueEqual ?? areValuesEqual
  const isActive =
    isActiveProp ??
    (resolveOnSelect === undefined && value !== undefined
      ? isValueEqual(value, commit.state.value)
      : false)
  return (
    <PickerPresetButton<TValue>
      value={value}
      resolveOnSelect={resolveOnSelect}
      isActive={isActive}
      activeSurface={shell?.state.surface ?? commit.meta.activeSurface}
      closeOnSelect={shell?.meta.closeOnSelect ?? true}
      hasRegisteredPendingInputs={shell?.actions.hasRegisteredPendingInputs}
      selectValue={commit.actions.select}
      {...props}
    />
  )
}

export function PickerPreset<TValue>({
  dataSlot,
  value,
  resolveOnSelect,
  isActive: isActiveProp,
  ...props
}: PickerPresetProps<TValue>) {
  const shell = useOptionalPickerShellChrome<TValue>()
  const resolvedDataSlot =
    dataSlot ??
    (shell?.family !== undefined
      ? `${shell.family.slotPrefix}-preset`
      : "picker-preset")
  const needsCommitValue =
    isActiveProp === undefined &&
    resolveOnSelect === undefined &&
    value !== undefined

  if (shell !== null && !needsCommitValue) {
    return (
      <PickerPresetButton<TValue>
        dataSlot={resolvedDataSlot}
        value={value}
        resolveOnSelect={resolveOnSelect}
        isActive={isActiveProp ?? false}
        activeSurface={shell.state.surface}
        closeOnSelect={shell.meta.closeOnSelect}
        hasRegisteredPendingInputs={shell.actions.hasRegisteredPendingInputs}
        selectValue={shell.actions.select}
        {...props}
      />
    )
  }
  return (
    <PickerPresetWithCommit<TValue>
      dataSlot={resolvedDataSlot}
      value={value}
      resolveOnSelect={resolveOnSelect}
      isActive={isActiveProp}
      shell={shell}
      {...props}
    />
  )
}

export type PickerNowProps = Omit<
  ComponentProps<typeof Button>,
  "className"
> & {
  readonly dataSlot?: string | undefined
  readonly onNow?: (() => void) | undefined
  readonly className?: string | undefined
}

export function PickerNow({
  dataSlot,
  onNow,
  variant = "ghost",
  size,
  disabled: disabledProp,
  onClick,
  onMouseDown,
  className,
  children,
  ...props
}: PickerNowProps) {
  const shell = usePickerShellChrome()
  const family = shell.family
  const isAdapted = shell.state.normalizedSurface !== "native"
  const isNowDisabled =
    Boolean(disabledProp) ||
    Boolean(family?.disabled || family?.readOnly || family?.nowDisabled)

  return (
    <Button
      data-slot={
        dataSlot ??
        (family !== undefined ? `${family.slotPrefix}-now` : "picker-now")
      }
      data-surface={shell.state.surface}
      variant={variant}
      size={size ?? (isAdapted ? "default" : "sm")}
      disabled={isNowDisabled}
      onMouseDown={(event) => {
        onMouseDown?.(event)
        preventPendingInputBlurMouseDown(
          event,
          shell.actions.hasRegisteredPendingInputs,
        )
      }}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented && !isNowDisabled) {
          ;(onNow ?? family?.onNow)?.()
        }
      }}
      className={cn(
        "min-h-(--picker-target) any-pointer-coarse:min-h-11",
        isAdapted && "min-h-11",
        className,
      )}
      {...props}
      data-selection-commit-discard-input=""
    >
      {children ?? family?.labels?.now ?? "Now"}
    </Button>
  )
}

export type PickerFooterProps = SelectionCommitFooterProps

export type PickerActionProps = SelectionCommitActionButtonProps

const PICKER_COMMIT_ACTION_COMPONENTS = {
  apply: SelectionCommitApply,
  clear: SelectionCommitClear,
  reset: SelectionCommitReset,
  cancel: SelectionCommitCancel,
} as const

type PickerCommitActionKind = keyof typeof PICKER_COMMIT_ACTION_COMPONENTS

const FAMILY_ACTION_KEYS = {
  apply: "onApply",
  clear: "onClear",
  reset: "onReset",
  cancel: "onCancel",
} as const

function PickerCommitAction({
  kind,
  disabled: disabledProp,
  className,
  onClick,
  children,
  ...props
}: PickerActionProps & { readonly kind: PickerCommitActionKind }) {
  const family = useOptionalPickerShellChrome()?.family
  const registerApplyButton =
    kind === "apply" ? family?.registerApplyButton : undefined
  useIsomorphicLayoutEffect(
    () => registerApplyButton?.(),
    [registerApplyButton],
  )

  const ActionComponent = PICKER_COMMIT_ACTION_COMPONENTS[kind]
  const resolvedHandler = family?.[FAMILY_ACTION_KEYS[kind]]
  const isFamilyLocked = Boolean(family?.disabled || family?.readOnly)
  const resolvedDisabled =
    kind === "cancel" ? disabledProp : isFamilyLocked ? true : disabledProp

  return (
    <ActionComponent
      disabled={resolvedDisabled}
      className={cn(
        "min-h-(--picker-target,var(--selection-commit-action-min))",
        className,
      )}
      onClick={
        resolvedHandler !== undefined
          ? (event) => {
              onClick?.(event)
              if (!event.defaultPrevented) {
                event.preventDefault()
                if (kind === "cancel" || !isFamilyLocked) {
                  resolvedHandler()
                }
              }
            }
          : onClick
      }
      {...props}
    >
      {children ?? family?.labels?.[kind]}
    </ActionComponent>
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
  PickerFieldIsolation,
  PickerFormField,
  attachPickerFormResetListener,
  canDelegatePartialValidity,
  resolvePickerFormTarget,
  usePickerFormField,
  type PickerFieldIsolationProps,
  type PickerFormFieldController,
  type PickerFormFieldProps,
  type PickerFormResetContext,
  type ResolvePickerFormTargetOptions,
  type UsePickerFormFieldOptions,
} from "@/components/ui/shadcn-extended/picker-form-field"

export {
  PickerContainerScopeProvider,
  PickerShell,
  PickerShellFamilyProvider,
  getPickerShellPartProps,
  isAriaInvalidActive,
  makeSyntheticOpenDetails,
  resolvePickerRootIdOwner,
  usePickerContainerActivation,
  usePickerContainerScope,
  usePickerExternalInputTriggerGuard,
  usePickerRootIdOwner,
  usePickerShell,
  usePickerShellChrome,
  usePickerShellOpen,
  useOptionalPickerShellOpen,
  useRegisterPickerOverlayContent,
  type PickerAnnouncementState,
  type PickerContainerKind,
  type PickerContainerScopeContextValue,
  type PickerRootIdClaimant,
  type PickerRootIdRole,
  type PickerShellActionLabels,
  type PickerShellActions,
  type PickerShellActionsHandle,
  type PickerShellChromeContextValue,
  type PickerShellContextValue,
  type PickerShellFamilyConfig,
  type PickerShellFinalFocus,
  type PickerShellMeta,
  type PickerShellOverlayRenderProps,
  type PickerShellPartKind,
  type PickerShellProps,
  type PickerShellState,
  type PickerShellStaticState,
  type PickerShellTriggerProps,
  type UsePickerContainerActivationOptions,
} from "@/components/ui/shadcn-extended/picker-shell-core"
