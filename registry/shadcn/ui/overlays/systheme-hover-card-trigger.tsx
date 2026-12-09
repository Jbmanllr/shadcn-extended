"use client"

import {
  cloneElement,
  isValidElement,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type Ref,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"

import { DrawerSurfaceTrigger } from "@/components/ui/drawer-surface"
import { HoverCardTrigger } from "@/components/ui/hover-card"
import { PopoverSurfaceTrigger } from "@/components/ui/popover-surface"
import type { AdaptiveOverlayHandleLike } from "@/hooks/use-adaptive-overlay"
import type { OverlaySheetSurfaceAdapter } from "@/lib/overlay-surface-contract"
import type { EdgeDirection } from "@/lib/responsive-engine"

export type HoverCardRootKind = "entity" | "link"

export const SHEET_ADAPTER_HANDLE_KEY = "systheme-sheet-surface-adapter"

export const EMPTY_SURFACE_SNAPSHOT = Object.freeze({
  activeSurface: null as string | null,
  activeEdge: null as EdgeDirection | null,
})

export const EMPTY_INLINE_TRIGGER_IDS: readonly string[] = Object.freeze([])

export function getEmptySurfaceSnapshot() {
  return EMPTY_SURFACE_SNAPSHOT
}

export function getEmptyInlineTriggerIds(): readonly string[] {
  return EMPTY_INLINE_TRIGGER_IDS
}

export interface InlineTriggerStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => readonly string[]
  readonly register: (id: string) => () => void
}

export function createInlineTriggerStore(): InlineTriggerStore {
  let ids: readonly string[] = EMPTY_INLINE_TRIGGER_IDS
  const listeners = new Set<() => void>()

  function notify() {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot() {
      return ids
    },
    register(inlineId) {
      if (!ids.includes(inlineId)) {
        ids = Object.freeze([...ids, inlineId])
        notify()
      }
      return () => {
        if (ids.includes(inlineId)) {
          const next = ids.filter((id) => id !== inlineId)
          ids =
            next.length === 0 ? EMPTY_INLINE_TRIGGER_IDS : Object.freeze(next)
          notify()
        }
      }
    },
  }
}

export function resolveAnchoredTriggerId(
  requestedTriggerId: string | null | undefined,
  detachedTriggerIds: readonly string[],
  inlineTriggerIds: readonly string[],
): string | null {
  const mounted = new Set<string>([...inlineTriggerIds, ...detachedTriggerIds])
  if (
    requestedTriggerId !== null &&
    requestedTriggerId !== undefined &&
    requestedTriggerId.length > 0
  ) {
    return mounted.has(requestedTriggerId) ? requestedTriggerId : null
  }
  if (inlineTriggerIds.length === 1) {
    return inlineTriggerIds[0] ?? null
  }
  if (inlineTriggerIds.length === 0 && detachedTriggerIds.length === 1) {
    return detachedTriggerIds[0] ?? null
  }
  return null
}

export interface SysthemeHoverCardHandleLike<
  Payload = unknown,
> extends AdaptiveOverlayHandleLike<Payload> {
  readonly subscribeSurface?: ((listener: () => void) => () => void) | undefined
  readonly getSurfaceSnapshot?:
    | (() => {
        readonly activeSurface: string | null
        readonly activeEdge: EdgeDirection | null
      })
    | undefined
  readonly getServerSurfaceSnapshot?:
    | (() => {
        readonly activeSurface: string | null
        readonly activeEdge: EdgeDirection | null
      })
    | undefined
  readonly getPrimitiveHandle?:
    (<THandle>(key: string, factory: () => THandle) => THandle) | undefined
}

export type SysthemeHoverCardHoverProps = Pick<
  PreviewCardPrimitive.Trigger.Props,
  "delay" | "closeDelay"
> & {
  readonly openOnHover?: boolean | undefined
}

export interface SysthemeHoverCardTriggerState {
  readonly open: boolean
  readonly disabled?: boolean | undefined
}

const DEFAULT_HOVER_DELAY = 600
const DEFAULT_HOVER_CLOSE_DELAY = 300

const DEFAULT_ENTITY_TRIGGER_ELEMENT: ReactElement = (
  <ButtonPrimitive type="button" />
)
const DEFAULT_DISABLED_ENTITY_TRIGGER_ELEMENT: ReactElement = (
  <ButtonPrimitive type="button" disabled />
)
const DEFAULT_LINK_TRIGGER_ELEMENT: ReactElement = <a />

const ANCHOR_ATTR_KEYS = [
  "download",
  "href",
  "hrefLang",
  "ping",
  "referrerPolicy",
  "rel",
  "target",
] as const

type AnchorAttrKey = (typeof ANCHOR_ATTR_KEYS)[number]
type AnchorOnlyAttributes = Pick<ComponentProps<"a">, AnchorAttrKey>

export function getPreviewCardPrimitiveHandle<Payload>(
  handle: SysthemeHoverCardHandleLike<Payload> | undefined,
  active = true,
): PreviewCardPrimitive.Handle<Payload> | undefined {
  return handle !== undefined &&
    active &&
    handle.getPrimitiveHandle !== undefined
    ? handle.getPrimitiveHandle("hover-card", () =>
        PreviewCardPrimitive.createHandle<Payload>(),
      )
    : undefined
}

export function getPopoverPrimitiveHandle<Payload>(
  handle: SysthemeHoverCardHandleLike<Payload> | undefined,
  active = true,
): PopoverPrimitive.Handle<Payload> | undefined {
  return handle !== undefined &&
    active &&
    handle.getPrimitiveHandle !== undefined
    ? handle.getPrimitiveHandle("popover", () =>
        PopoverPrimitive.createHandle<Payload>(),
      )
    : undefined
}

export function getDrawerPrimitiveHandle<Payload>(
  handle: SysthemeHoverCardHandleLike<Payload> | undefined,
  active = true,
): DrawerPrimitive.Handle<Payload> | undefined {
  return handle !== undefined &&
    active &&
    handle.getPrimitiveHandle !== undefined
    ? handle.getPrimitiveHandle("drawer", () =>
        DrawerPrimitive.createHandle<Payload>(),
      )
    : undefined
}

export function getSheetPrimitiveHandle<Payload>(
  handle: SysthemeHoverCardHandleLike<Payload> | undefined,
  active = true,
): DialogPrimitive.Handle<Payload> | undefined {
  return handle !== undefined &&
    active &&
    handle.getPrimitiveHandle !== undefined
    ? handle.getPrimitiveHandle("sheet", () =>
        DialogPrimitive.createHandle<Payload>(),
      )
    : undefined
}

export function isAnchorRenderElement(render: unknown): boolean {
  return isValidElement(render) && render.type === "a"
}

export function isDisabledTriggerElement(
  trigger: Element | undefined,
): boolean {
  if (trigger === undefined) {
    return false
  }
  return (
    trigger.hasAttribute("data-trigger-disabled") ||
    trigger.hasAttribute("disabled") ||
    trigger.getAttribute("aria-disabled") === "true"
  )
}

function isModifiedOrSecondaryClick(event: MouseEvent<HTMLElement>): boolean {
  return (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
}

function hasPreventBaseUIHandler(
  event: MouseEvent<HTMLElement>,
): event is MouseEvent<HTMLElement> & { preventBaseUIHandler: () => void } {
  return (
    "preventBaseUIHandler" in event &&
    typeof event.preventBaseUIHandler === "function"
  )
}

function splitAnchorAttributes<T extends AnchorOnlyAttributes>(
  source: T,
): {
  readonly anchorAttrs: AnchorOnlyAttributes | undefined
  readonly restProps: Omit<T, AnchorAttrKey>
} {
  const anchorAttrs: Record<string, unknown> = {}
  const restProps: Record<string, unknown> = { ...source }
  let hasAny = false
  for (const key of ANCHOR_ATTR_KEYS) {
    if (key in restProps) {
      const value = restProps[key]
      delete restProps[key]
      if (value !== undefined) {
        anchorAttrs[key] = value
        hasAny = true
      }
    }
  }
  return {
    anchorAttrs: hasAny ? (anchorAttrs as AnchorOnlyAttributes) : undefined,
    restProps: restProps as Omit<T, AnchorAttrKey>,
  }
}

function mergeElementAnchorAttributes(
  element: ReactElement<AnchorOnlyAttributes>,
  anchorAttrs: AnchorOnlyAttributes,
): ReactElement<AnchorOnlyAttributes> {
  const overrides: Record<string, unknown> = {}
  let hasAny = false
  for (const key of ANCHOR_ATTR_KEYS) {
    const value = anchorAttrs[key]
    if (value !== undefined && element.props[key] === undefined) {
      overrides[key] = value
      hasAny = true
    }
  }
  return hasAny
    ? cloneElement(element, overrides as Partial<AnchorOnlyAttributes>)
    : element
}

export interface SysthemeHoverCardTriggerProps<Payload = unknown>
  extends
    Omit<HTMLAttributes<HTMLElement>, "className" | "style" | "onClick">,
    AnchorOnlyAttributes,
    SysthemeHoverCardHoverProps {
  readonly handle?: SysthemeHoverCardHandleLike<Payload> | undefined
  readonly sheetSurface?: OverlaySheetSurfaceAdapter | undefined
  readonly payload?: Payload | undefined
  readonly disabled?: boolean | undefined
  readonly nativeButton?: boolean | undefined
  readonly type?: ComponentProps<"button">["type"] | undefined
  readonly ref?: Ref<HTMLElement> | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly className?:
    | string
    | ((state: SysthemeHoverCardTriggerState) => string | undefined)
    | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeHoverCardTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeHoverCardTriggerState>
    | undefined
}

export interface HoverCardTriggerBaseInternalProps<
  Payload,
> extends SysthemeHoverCardTriggerProps<Payload> {
  readonly rootKind: HoverCardRootKind
  readonly effectiveId: string | undefined
  readonly mergedRef: (node: HTMLElement | null) => () => void
  readonly isDetached: boolean
}

function applyDisabledAnchorElementOverrides(
  element: ReactElement,
): ReactElement {
  const elementProps = element.props as Record<string, unknown>
  const overrides: Record<string, unknown> = {}
  if (elementProps.href !== undefined) {
    overrides.href = undefined
  }
  if (elementProps.disabled !== undefined) {
    overrides.disabled = undefined
  }
  if (element.type === "a" && elementProps.role === undefined) {
    overrides.role = "link"
  }
  if (elementProps["aria-disabled"] === undefined) {
    overrides["aria-disabled"] = "true"
  }
  return Object.keys(overrides).length > 0
    ? cloneElement(element, overrides)
    : element
}

function applyDisabledRenderOverrides(
  render: SysthemeHoverCardTriggerProps["render"],
  isLinkTrigger: boolean,
  isNativeButtonEntity: boolean,
): SysthemeHoverCardTriggerProps["render"] {
  if (render === undefined) {
    return undefined
  }
  if (isValidElement(render)) {
    if (isLinkTrigger) {
      return applyDisabledAnchorElementOverrides(render)
    }
    if (isNativeButtonEntity) {
      return cloneElement(
        render as ReactElement<{ readonly disabled?: boolean | undefined }>,
        { disabled: true },
      )
    }
    return render
  }
  if (typeof render === "function") {
    const renderFn = render
    return (renderProps, state) => {
      const nextProps: HTMLProps = isLinkTrigger
        ? ({ ...renderProps, href: undefined } as HTMLProps)
        : isNativeButtonEntity
          ? ({ ...renderProps, disabled: true } as HTMLProps)
          : renderProps
      const rendered = renderFn(nextProps, state)
      if (
        isValidElement(rendered) &&
        (isLinkTrigger || rendered.type === "a")
      ) {
        return applyDisabledAnchorElementOverrides(rendered)
      }
      return rendered
    }
  }
  return render
}

function blockDisabledTriggerClick(event: MouseEvent<HTMLElement>): void {
  if (hasPreventBaseUIHandler(event)) {
    event.preventBaseUIHandler()
  }
  event.preventDefault()
  event.stopPropagation()
}

function blockDisabledTriggerAuxClick(event: MouseEvent<HTMLElement>): void {
  event.preventDefault()
  event.stopPropagation()
}

function blockDisabledTriggerKeyDown(event: KeyboardEvent<HTMLElement>): void {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault()
    event.stopPropagation()
  }
}

function resolveDisabledTriggerProps(
  disabled: boolean | undefined,
  isLinkTrigger: boolean,
  isNativeButtonEntity: boolean,
  props: {
    readonly role?: string | undefined
    readonly "aria-disabled"?: HTMLAttributes<HTMLElement>["aria-disabled"]
  },
) {
  if (!disabled) {
    return undefined
  }
  return {
    onClick: blockDisabledTriggerClick,
    onAuxClick: blockDisabledTriggerAuxClick,
    onKeyDown: blockDisabledTriggerKeyDown,
    role: isLinkTrigger ? (props.role ?? "link") : props.role,
    "aria-disabled":
      isLinkTrigger || !isNativeButtonEntity
        ? ("true" as const)
        : props["aria-disabled"],
    "data-disabled": "",
    "data-trigger-disabled": "",
  }
}

export function HoverCardNativeTrigger<Payload>({
  rootKind,
  effectiveId,
  mergedRef,
  isDetached,
  handle: handleProp,
  sheetSurface: _sheetSurface,
  id: _id,
  payload,
  delay = DEFAULT_HOVER_DELAY,
  closeDelay = DEFAULT_HOVER_CLOSE_DELAY,
  openOnHover: _openOnHover,
  nativeButton,
  disabled,
  type,
  render,
  ref: _ref,
  ...rawProps
}: HoverCardTriggerBaseInternalProps<Payload>) {
  const { anchorAttrs, restProps: props } = splitAnchorAttributes(rawProps)
  const isLinkTrigger =
    rootKind === "link" ||
    isAnchorRenderElement(render) ||
    anchorAttrs?.href !== undefined
  const isNativeButtonEntity = !isLinkTrigger && (nativeButton ?? true)
  const resolvedButtonType = !isLinkTrigger ? type : undefined

  let resolvedRender = render
  if (resolvedRender === undefined && rootKind === "entity") {
    if (resolvedButtonType !== undefined && resolvedButtonType !== "button") {
      resolvedRender = disabled ? (
        <ButtonPrimitive type={resolvedButtonType} disabled />
      ) : (
        <ButtonPrimitive type={resolvedButtonType} />
      )
    } else {
      resolvedRender = disabled
        ? DEFAULT_DISABLED_ENTITY_TRIGGER_ELEMENT
        : DEFAULT_ENTITY_TRIGGER_ELEMENT
    }
  } else if (disabled) {
    resolvedRender = applyDisabledRenderOverrides(
      resolvedRender,
      isLinkTrigger,
      isNativeButtonEntity,
    )
  }

  const shouldForwardHref =
    !disabled && (rootKind === "link" || render !== undefined)

  return (
    <HoverCardTrigger
      ref={mergedRef}
      id={effectiveId}
      handle={getPreviewCardPrimitiveHandle(handleProp, isDetached)}
      payload={payload}
      delay={delay}
      closeDelay={closeDelay}
      {...(shouldForwardHref ? anchorAttrs : undefined)}
      {...(resolvedButtonType !== undefined
        ? { type: resolvedButtonType }
        : undefined)}
      render={resolvedRender}
      data-surface="hover-card"
      {...props}
      {...resolveDisabledTriggerProps(
        disabled,
        isLinkTrigger,
        isNativeButtonEntity,
        props,
      )}
    />
  )
}

export interface HoverCardAdaptedTriggerProps<
  Payload,
> extends HoverCardTriggerBaseInternalProps<Payload> {
  readonly activeSurface: "popover" | "drawer" | "sheet"
  readonly activeEdge: EdgeDirection | undefined
}

export function HoverCardAdaptedTrigger<Payload>({
  rootKind,
  activeSurface,
  activeEdge,
  effectiveId,
  mergedRef,
  isDetached,
  handle: handleProp,
  sheetSurface,
  id: _id,
  payload,
  openOnHover,
  delay = DEFAULT_HOVER_DELAY,
  closeDelay = DEFAULT_HOVER_CLOSE_DELAY,
  nativeButton,
  disabled,
  render,
  onClick,
  ref: _ref,
  ...rawProps
}: HoverCardAdaptedTriggerProps<Payload>) {
  const { anchorAttrs: rawAnchorAttrs, restProps: props } =
    splitAnchorAttributes(rawProps)
  const handleLinkClick = (event: MouseEvent<HTMLElement>) => {
    onClick?.(event)
    if (isModifiedOrSecondaryClick(event)) {
      if (hasPreventBaseUIHandler(event)) {
        event.preventBaseUIHandler()
      }
      return
    }
    if (!event.defaultPrevented) {
      event.preventDefault()
    }
  }

  const isLinkTrigger =
    rootKind === "link" ||
    isAnchorRenderElement(render) ||
    rawAnchorAttrs?.href !== undefined
  const resolvedNativeButton =
    rootKind === "link" ? (nativeButton ?? false) : nativeButton
  const isNativeButtonEntity = !isLinkTrigger && (resolvedNativeButton ?? true)

  const anchorAttrs =
    !disabled && (rootKind === "link" || render !== undefined)
      ? rawAnchorAttrs
      : undefined

  let resolvedRender = render
  if (rootKind === "link" && render === undefined) {
    resolvedRender =
      anchorAttrs !== undefined ? (
        <a {...anchorAttrs} />
      ) : (
        DEFAULT_LINK_TRIGGER_ELEMENT
      )
  } else if (anchorAttrs !== undefined) {
    if (isValidElement<AnchorOnlyAttributes>(render)) {
      resolvedRender = mergeElementAnchorAttributes(render, anchorAttrs)
    } else if (typeof render === "function") {
      const renderFn = render
      resolvedRender = (renderProps, state) =>
        renderFn({ ...renderProps, ...anchorAttrs }, state)
    }
  }

  if (disabled) {
    resolvedRender = applyDisabledRenderOverrides(
      resolvedRender,
      isLinkTrigger,
      isNativeButtonEntity,
    )
  }

  const sharedTriggerProps = {
    ref: mergedRef,
    id: effectiveId,
    payload,
    disabled,
    nativeButton: resolvedNativeButton,
    render: resolvedRender,
    ...props,
    onClick: rootKind === "link" ? handleLinkClick : onClick,
    ...resolveDisabledTriggerProps(
      disabled,
      isLinkTrigger,
      isNativeButtonEntity,
      props,
    ),
  }

  if (activeSurface === "popover") {
    return (
      <PopoverSurfaceTrigger
        handle={getPopoverPrimitiveHandle(handleProp, isDetached)}
        openOnHover={disabled ? false : (openOnHover ?? true)}
        delay={delay}
        closeDelay={closeDelay}
        {...(sharedTriggerProps as Omit<
          ComponentProps<typeof PopoverSurfaceTrigger<Payload>>,
          "handle" | "openOnHover" | "delay" | "closeDelay"
        >)}
      />
    )
  }

  if (activeSurface === "sheet" && sheetSurface !== undefined) {
    const SheetTrigger = sheetSurface.Trigger
    return (
      <SheetTrigger
        edge={activeEdge}
        handle={getSheetPrimitiveHandle(handleProp, isDetached)}
        {...(sharedTriggerProps as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Trigger"]>[0],
          "edge" | "handle"
        >)}
      />
    )
  }

  return (
    <DrawerSurfaceTrigger
      edge={activeEdge}
      handle={getDrawerPrimitiveHandle(handleProp, isDetached)}
      {...(sharedTriggerProps as Omit<
        ComponentProps<typeof DrawerSurfaceTrigger<Payload>>,
        "edge" | "handle"
      >)}
    />
  )
}
