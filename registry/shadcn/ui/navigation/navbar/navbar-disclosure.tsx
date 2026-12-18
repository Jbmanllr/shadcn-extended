"use client"

import {
  isValidElement,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  useOptionalNavbarDisclosure,
  useOptionalNavbarDisclosureRuntime,
} from "@/components/ui/shadcn-extended/navbar-core"
import {
  useNavbarHandleDisclosure,
  type BarDisclosureControlBinding,
  type BarOpenInteractionModality,
  type NavbarHandle,
} from "@/hooks/use-bar-disclosure"

export type NavbarTriggerState = {
  readonly open: boolean
  readonly toggleable: boolean
}

export type NavbarCloseState = {
  readonly open: boolean
  readonly toggleable: boolean
}

type NavbarDisclosureButtonStyleProps = Pick<
  ComponentProps<typeof Button>,
  "variant" | "size"
>

type NavbarDisclosureRenderVariantProps<TState> =
  | ({
      readonly render?: undefined
    } & NavbarDisclosureButtonStyleProps)
  | {
      readonly render: NonNullable<
        useRender.ComponentProps<"button", TState>["render"]
      >
      readonly variant?: never
      readonly size?: never
    }

interface NavbarDisclosureCommonProps<TState> extends Omit<
  useRender.ComponentProps<"button", TState>,
  "render" | "style"
> {
  /** Inline style object or state-derived style callback receiving `{ open, toggleable }`. */
  readonly style?:
    CSSProperties | ((state: TState) => CSSProperties | undefined) | undefined
  /**
   * Whether the rendered element is a native `<button>`. Defaults to `true`
   * (automatically inferred as `false` for non-button intrinsic elements such
   * as `render={<div />}`). Pass `false` when rendering a non-`<button>` via a
   * function-form `render` prop or custom wrapper component.
   */
  readonly nativeButton?: boolean | undefined
}

interface NavbarTriggerBaseProps extends NavbarDisclosureCommonProps<NavbarTriggerState> {
  /**
   * Optional detached `NavbarHandle` (`createNavbarHandle()`). Overrides any
   * ambient `<NavbarProvider>` (enabling cross-bar triggers with zero scroll
   * re-renders), stays mounted across SSR and hydration with `data-toggleable`,
   * and executes safe no-op clicks when non-`toggleable` or unattached.
   */
  readonly handle?: NavbarHandle | undefined
}

export type NavbarTriggerProps = NavbarTriggerBaseProps &
  NavbarDisclosureRenderVariantProps<NavbarTriggerState>

interface NavbarCloseBaseProps extends NavbarDisclosureCommonProps<NavbarCloseState> {
  /** Optional detached `NavbarHandle` overriding any ambient `<NavbarProvider>`. */
  readonly handle?: NavbarHandle | undefined
}

export type NavbarCloseProps = NavbarCloseBaseProps &
  NavbarDisclosureRenderVariantProps<NavbarCloseState>

interface NavbarDisclosureInternalProps
  extends
    NavbarDisclosureCommonProps<NavbarTriggerState>,
    NavbarDisclosureButtonStyleProps {
  readonly render?:
    useRender.ComponentProps<"button", NavbarTriggerState>["render"] | undefined
}

function resolveDisclosureStyle(
  style: NavbarTriggerProps["style"],
  state: NavbarTriggerState,
): CSSProperties | undefined {
  return typeof style === "function" ? style(state) : style
}

interface NavbarDisclosureControlProps extends NavbarDisclosureInternalProps {
  readonly kind: "trigger" | "close"
  readonly isDetached: boolean
  readonly binding: BarDisclosureControlBinding
}

function resolveDisclosureModality(
  kind: "trigger" | "close",
  wasKeyboard: boolean,
  pointerType: "mouse" | "touch" | null,
  event: MouseEvent<HTMLButtonElement>,
): BarOpenInteractionModality {
  if (kind !== "trigger") {
    return "mouse"
  }
  if (
    wasKeyboard ||
    (pointerType === null && event.nativeEvent.isTrusted && event.detail === 0)
  ) {
    return "keyboard"
  }
  return pointerType === "touch" ? "touch" : "mouse"
}

function buildDisclosureControlAttributes(params: {
  readonly kind: "trigger" | "close"
  readonly isOpen: boolean
  readonly isToggleable: boolean
  readonly resolvedBarId: string | null
  readonly nativeButton: boolean | undefined
  readonly render: NavbarTriggerProps["render"]
  readonly type: NavbarTriggerProps["type"]
  readonly ariaExpandedProp: NavbarTriggerProps["aria-expanded"]
  readonly ariaControlsProp: NavbarTriggerProps["aria-controls"]
  readonly style: NavbarTriggerProps["style"]
  readonly state: NavbarTriggerState
}) {
  const {
    kind,
    isOpen,
    isToggleable,
    resolvedBarId,
    nativeButton,
    render,
    type,
    ariaExpandedProp,
    ariaControlsProp,
    style,
    state,
  } = params
  const slotName = kind === "trigger" ? "navbar-trigger" : "navbar-close"
  const resolvedNativeButton =
    nativeButton ??
    !(
      isValidElement(render) &&
      typeof render.type === "string" &&
      render.type !== "button"
    )
  const ariaExpanded =
    kind === "trigger" ? (ariaExpandedProp ?? isOpen) : ariaExpandedProp
  const ariaControls =
    ariaControlsProp !== undefined
      ? ariaControlsProp
      : (resolvedBarId ?? undefined)
  const resolvedStyle = resolveDisclosureStyle(style, state)

  return {
    "data-slot": slotName,
    "data-open": isOpen ? "" : undefined,
    "data-closed": !isOpen ? "" : undefined,
    "data-toggleable": isToggleable ? "" : undefined,
    nativeButton: resolvedNativeButton,
    ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
    ...(type !== undefined ? { type } : {}),
    ...(ariaExpanded !== undefined ? { "aria-expanded": ariaExpanded } : {}),
    ...(ariaControls !== undefined ? { "aria-controls": ariaControls } : {}),
  }
}

function NavbarDisclosureControl({
  kind,
  isDetached,
  binding,
  variant = "ghost",
  size = "default",
  nativeButton,
  type,
  disabled,
  "aria-expanded": ariaExpandedProp,
  "aria-controls": ariaControlsProp,
  className,
  style,
  render,
  ref,
  onPointerDown,
  onKeyDown,
  onClick,
  ...props
}: NavbarDisclosureControlProps) {
  const {
    open: isOpen,
    toggleable: isToggleable,
    barId: resolvedBarId,
    dispatchTriggerPress,
    dispatchClosePress,
  } = binding
  const lastPointerTypeRef = useRef<"mouse" | "touch" | null>(null)
  const lastKeyboardTriggerRef = useRef(false)

  const state: NavbarTriggerState = {
    open: isOpen,
    toggleable: isToggleable,
  }

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (kind === "trigger") {
      lastKeyboardTriggerRef.current = false
      lastPointerTypeRef.current =
        event.pointerType === "touch" ? "touch" : "mouse"
    }
    onPointerDown?.(event)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (
      kind === "trigger" &&
      !disabled &&
      (event.key === "Enter" || event.key === " ")
    ) {
      lastKeyboardTriggerRef.current = true
      lastPointerTypeRef.current = null
    }
    onKeyDown?.(event)
  }

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event)
    const wasKeyboard = lastKeyboardTriggerRef.current
    const pointerType = lastPointerTypeRef.current
    lastKeyboardTriggerRef.current = false
    lastPointerTypeRef.current = null
    if (event.defaultPrevented || disabled) {
      return
    }
    const modality = resolveDisclosureModality(
      kind,
      wasKeyboard,
      pointerType,
      event,
    )
    if (kind === "trigger") {
      dispatchTriggerPress(event.currentTarget, event.nativeEvent, modality)
    } else {
      dispatchClosePress(event.nativeEvent)
    }
  }

  if (!isDetached && !isToggleable) {
    return null
  }

  const controlProps = {
    ...buildDisclosureControlAttributes({
      kind,
      isOpen,
      isToggleable,
      resolvedBarId,
      nativeButton,
      render,
      type,
      ariaExpandedProp,
      ariaControlsProp,
      style,
      state,
    }),
    ref,
    disabled,
    ...props,
    onPointerDown: handlePointerDown,
    onKeyDown: handleKeyDown,
    onClick: handleClick,
  }
  if (render === undefined) {
    return (
      <Button
        variant={variant}
        size={size}
        className={cn(
          "relative pointer-coarse:after:absolute pointer-coarse:after:top-1/2 pointer-coarse:after:left-1/2 pointer-coarse:after:min-h-11 pointer-coarse:after:min-w-11 pointer-coarse:after:size-full pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:-translate-y-1/2 pointer-coarse:after:content-['']",
          className,
        )}
        {...controlProps}
      />
    )
  }

  const resolvedRender: ButtonPrimitive.Props["render"] =
    typeof render === "function"
      ? (renderProps) => render(renderProps, state)
      : render

  return (
    <ButtonPrimitive
      render={resolvedRender}
      className={className}
      {...controlProps}
    />
  )
}

function NavbarDetachedDisclosure({
  kind,
  handle,
  ...props
}: NavbarDisclosureInternalProps & {
  readonly kind: "trigger" | "close"
  readonly handle: NavbarHandle
}) {
  const binding = useNavbarHandleDisclosure(handle)
  return (
    <NavbarDisclosureControl
      kind={kind}
      isDetached
      binding={binding}
      {...props}
    />
  )
}

function NavbarAmbientDisclosure({
  kind,
  ...props
}: NavbarDisclosureInternalProps & { readonly kind: "trigger" | "close" }) {
  const ambientDisclosure = useOptionalNavbarDisclosure()
  const ambientDisclosureRuntime = useOptionalNavbarDisclosureRuntime()

  if (ambientDisclosure === null || ambientDisclosureRuntime === null) {
    const partName = kind === "trigger" ? "NavbarTrigger" : "NavbarClose"
    throw new Error(
      `<${partName}> must be used within <NavbarProvider> or <Navbar>, or receive an explicit \`handle\` prop.`,
    )
  }

  const binding: BarDisclosureControlBinding = {
    open: ambientDisclosure.open,
    toggleable: ambientDisclosure.toggleable,
    barId: ambientDisclosureRuntime.barId,
    dispatchTriggerPress: ambientDisclosureRuntime.dispatchTriggerPress,
    dispatchClosePress: ambientDisclosureRuntime.dispatchClosePress,
  }

  return (
    <NavbarDisclosureControl
      kind={kind}
      isDetached={false}
      binding={binding}
      {...props}
    />
  )
}

/**
 * Disclosure trigger (`<button type="button">`, `data-slot="navbar-trigger"`)
 * for `<Navbar behavior="toggleable">`.
 *
 * - **Ambient context-wired (`handle` omitted):** resolves deterministically on
 *   SSR via `ssrBreakpoint` and returns `null` on non-`toggleable` **Breakpoints**.
 * - **Handle-wired (`handle` provided):** overrides any ambient `<NavbarProvider>`
 *   with zero ambient context subscriptions, stays mounted across SSR and
 *   hydration with `data-toggleable` when active, acts as a safe no-op when
 *   non-`toggleable` or unattached, and pairs with CSS responsive utilities
 *   (such as `md:hidden`) to avoid hydration CLS.
 */
export function NavbarTrigger({ handle, ...props }: NavbarTriggerProps) {
  if (handle !== undefined) {
    return (
      <NavbarDetachedDisclosure kind="trigger" handle={handle} {...props} />
    )
  }
  return <NavbarAmbientDisclosure kind="trigger" {...props} />
}

/**
 * Voluntary dismissal button (`<button type="button">`, `data-slot="navbar-close"`)
 * for `<Navbar behavior="toggleable">`. Restores focus to the last activated
 * `triggerRef` when focus was inside the bar prior to dismissal.
 */
export function NavbarClose({ handle, ...props }: NavbarCloseProps) {
  if (handle !== undefined) {
    return <NavbarDetachedDisclosure kind="close" handle={handle} {...props} />
  }
  return <NavbarAmbientDisclosure kind="close" {...props} />
}
