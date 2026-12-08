"use client"

import { cn } from "cn"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import {
  createElement,
  Fragment,
  type ComponentType,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react"

import {
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  type ActionSheetSubChangeEventDetails,
} from "@/components/ui/responsive-action-sheet"
import {
  ActionSheetClose,
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetHeader,
  ActionSheetTitle,
  type ActionSheetCloseProps,
  type ActionSheetDescriptionProps,
  type ActionSheetFooterProps,
  type ActionSheetHeaderProps,
  type ActionSheetTitleProps,
} from "@/components/ui/responsive-action-sheet-content"
import {
  ResponsiveMenuDisabledContext,
  useOptionalResponsiveMenuStable,
  useResponsiveMenuDisabled,
} from "@/components/ui/responsive-action-sheet-core"
import {
  ActionSheetCheckboxItem,
  ActionSheetGroup,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  type ActionSheetItemChangeEventDetails,
} from "@/components/ui/responsive-action-sheet-items"
import {
  useResponsiveOverlaySurface,
  type ResponsiveOverlayChangeEventDetails,
} from "@/components/ui/responsive-overlay"
import { warnDevOnce } from "@/lib/runtime-primitives"

const warnedDroppedPortalProps = /*#__PURE__*/ new Set<string>()

const NATIVE_SHORTCUT_HIDE_CLASS = "[@media(any-hover:none)]:hidden"
const DEFAULT_NATIVE_MENU_ITEM_CLASS = "any-pointer-coarse:min-h-11"
const SUB_TRIGGER_NATIVE_ONLY_KEYS = ["openOnHover", "delay", "closeDelay"]
const SUB_CONTENT_NATIVE_ONLY_KEYS = [
  "align",
  "alignOffset",
  "side",
  "sideOffset",
]
const SUB_CONTENT_ADAPTED_ONLY_KEYS = ["title", "backLabel", "loopFocus"]
const SUB_ADAPTED_ONLY_KEYS = ["id", "title"]

const NATIVE_MENU_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0"

function renderDynamic(
  component: unknown,
  props: Record<string, unknown>,
): ReactNode {
  return createElement(
    component as ComponentType<Record<string, unknown>>,
    props,
  )
}

function cloneProps(props: unknown): Record<string, unknown> {
  return Object.assign<Record<string, unknown>, object>(
    {},
    typeof props === "object" && props !== null ? props : {},
  )
}

function mergeOptionalClassName(
  base: string | undefined,
  extra: unknown,
): string | undefined {
  const extraClass = typeof extra === "string" ? extra : undefined
  return base !== undefined ? cn(base, extraClass) : extraClass
}

/**
 * Shared wrapper for host native menu Content surfaces (`ContextMenuContent`,
 * `DropdownMenuContent`, `MenubarContent`) applying the `w-auto` upstream
 * `shadcn-ui/ui#12330` anchor-width fix, `overscroll-contain` scroll-chaining
 * containment, and reduced-motion classes from one static site.
 */
export function NativeMenuContentSurface<TProps extends object>({
  as: NativeContent,
  className,
  ...props
}: Omit<TProps, "className"> & {
  readonly as: ComponentType<TProps>
  readonly className?: string | undefined
}) {
  const nextProps = cloneProps(props)
  nextProps.className = cn(
    "w-auto overscroll-contain",
    NATIVE_MENU_REDUCED_MOTION_CLASS,
    className,
  )
  return renderDynamic(NativeContent, nextProps)
}

export interface ResponsiveMenuItemState {
  readonly disabled: boolean
}

export interface ResponsiveMenuSelectableItemState {
  readonly checked: boolean
  readonly disabled: boolean
}

export interface ResponsiveMenuSubTriggerState {
  readonly open: boolean
  readonly disabled: boolean
}

export interface ResponsiveMenuSubContentState {
  readonly open: boolean
  readonly nested: boolean
}

export type ResponsiveMenuHeaderProps = Omit<
  ActionSheetHeaderProps,
  "surface" | "edge"
>
export type ResponsiveMenuTitleProps = Omit<
  ActionSheetTitleProps,
  "surface" | "edge"
>
export type ResponsiveMenuDescriptionProps = Omit<
  ActionSheetDescriptionProps,
  "surface" | "edge"
>
export type ResponsiveMenuFooterProps = Omit<
  ActionSheetFooterProps,
  "surface" | "edge"
>
export type ResponsiveMenuCloseProps = Omit<
  ActionSheetCloseProps,
  "surface" | "edge"
>

export interface ResponsiveMenuPartConfig<
  TNativeSurface extends string = string,
> {
  readonly nativeSurface: TNativeSurface
  readonly displayNamePrefix?: string | undefined
  readonly useIsNative?: (() => boolean) | undefined
  readonly nativeItemClassName?: string | undefined
  readonly nativeSubContentClassName?: string | undefined
  readonly defaultSubContentAlignOffset?: number | undefined
}

type MenuPrimitiveComponent = (props: never) => ReactNode

type WithStringClassName<TProps> = Omit<TProps, "className"> & {
  readonly className?: string | undefined
}

type WithCrossSurfaceState<TProps, TState> = Omit<
  TProps,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    CSSProperties | ((state: TState) => CSSProperties | undefined) | undefined
  readonly render?:
    ReactElement | ComponentRenderFn<HTMLProps, TState> | undefined
}

type HostProps<TComponent extends MenuPrimitiveComponent> = TComponent extends (
  props: infer TProps,
) => ReactNode
  ? TProps
  : never

type ExtractSubChangeEventDetails<TSub extends MenuPrimitiveComponent> =
  HostProps<TSub> extends {
    readonly onOpenChange?:
      ((open: boolean, eventDetails: infer TDetails) => void) | undefined
  }
    ? TDetails
    : ResponsiveOverlayChangeEventDetails

type ExtractCheckboxChangeEventDetails<
  TCheckboxItem extends MenuPrimitiveComponent,
> =
  HostProps<TCheckboxItem> extends {
    readonly onCheckedChange?:
      ((checked: boolean, eventDetails: infer TDetails) => void) | undefined
  }
    ? TDetails
    : ActionSheetItemChangeEventDetails

type ExtractRadioGroupChangeEventDetails<
  TRadioGroup extends MenuPrimitiveComponent,
> =
  HostProps<TRadioGroup> extends {
    readonly onValueChange?:
      ((value: never, eventDetails: infer TDetails) => void) | undefined
  }
    ? TDetails
    : ActionSheetItemChangeEventDetails

type ExtractRadioGroupValue<TRadioGroup extends MenuPrimitiveComponent> =
  HostProps<TRadioGroup> extends {
    readonly onValueChange?:
      ((value: infer TValue, eventDetails: never) => void) | undefined
  }
    ? TValue
    : unknown

type DisabledRowPartConfig = {
  readonly nativeClassName?: string | undefined
  readonly mapLabelToDataAttr?: boolean | undefined
  readonly defaultVariant?: "default" | undefined
  readonly nativeOnlyKeys?: readonly string[] | undefined
}

const EMPTY_DISABLED_ROW_CONFIG: DisabledRowPartConfig =
  /*#__PURE__*/ Object.freeze({})

function createIsNativeHook(config: ResponsiveMenuPartConfig): () => boolean {
  if (config.useIsNative !== undefined) {
    return config.useIsNative
  }
  const { nativeSurface } = config
  return function useDefaultIsNative(): boolean {
    return useResponsiveOverlaySurface().surface === nativeSurface
  }
}

function withDisplayName<TComponent extends (...args: never[]) => ReactNode>(
  config: ResponsiveMenuPartConfig,
  partName: string,
  component: TComponent,
): TComponent & { displayName?: string } {
  const named = component as TComponent & { displayName?: string }
  named.displayName = `${config.displayNamePrefix ?? "ResponsiveMenu"}${partName}`
  return named
}

function createPassthroughPart<TProps extends object>(
  config: ResponsiveMenuPartConfig,
  partName: string,
  nativeComponent: MenuPrimitiveComponent,
  adaptedComponent: unknown,
  nativeClassName?: string,
) {
  const useIsNative = createIsNativeHook(config)
  const { nativeSurface } = config
  return withDisplayName(
    config,
    partName,
    function PassthroughPart(rawProps: TProps): ReactNode {
      const isNative = useIsNative()
      const nextProps = cloneProps(rawProps)
      if (!isNative) {
        return renderDynamic(adaptedComponent, nextProps)
      }
      nextProps["data-surface"] = nativeSurface
      nextProps.className = mergeOptionalClassName(
        nativeClassName,
        nextProps.className,
      )
      return renderDynamic(nativeComponent, nextProps)
    },
  )
}

function createDisabledRowPart<TProps extends object>(
  config: ResponsiveMenuPartConfig,
  partName: string,
  nativeComponent: MenuPrimitiveComponent,
  adaptedComponent: unknown,
  rowConfig: DisabledRowPartConfig = EMPTY_DISABLED_ROW_CONFIG,
) {
  const useIsNative = createIsNativeHook(config)
  const { nativeSurface } = config
  return withDisplayName(
    config,
    partName,
    function DisabledRowPart(rawProps: TProps): ReactNode {
      const isNative = useIsNative()
      const parentDisabled = useResponsiveMenuDisabled()
      const nextProps = cloneProps(rawProps)
      nextProps.disabled = parentDisabled ? true : nextProps.disabled
      if (
        rowConfig.defaultVariant !== undefined &&
        nextProps.variant === undefined
      ) {
        nextProps.variant = rowConfig.defaultVariant
      }
      if (isNative) {
        nextProps["data-surface"] = nativeSurface
        nextProps.className = mergeOptionalClassName(
          rowConfig.nativeClassName,
          nextProps.className,
        )
        return renderDynamic(nativeComponent, nextProps)
      }
      if (rowConfig.mapLabelToDataAttr) {
        const label = nextProps.label
        delete nextProps.label
        if (nextProps["data-label"] === undefined && label !== undefined) {
          nextProps["data-label"] = label
        }
      }
      if (rowConfig.nativeOnlyKeys !== undefined) {
        for (const key of rowConfig.nativeOnlyKeys) {
          delete nextProps[key]
        }
      }
      return renderDynamic(adaptedComponent, nextProps)
    },
  )
}

function createAdaptedOnlyPart<TProps extends object>(
  config: ResponsiveMenuPartConfig,
  partName: string,
  AdaptedComponent: ComponentType<TProps>,
) {
  const useIsNative = createIsNativeHook(config)
  return withDisplayName(
    config,
    partName,
    function AdaptedOnlyPart(props: TProps): ReactNode {
      return useIsNative() ? null : <AdaptedComponent {...props} />
    },
  )
}

/**
 * Per-part `Portal` creator rendering a `<Fragment>` passthrough on both
 * Native Surface (where unmodified stock `*Content` already mounts its own
 * Base UI portal, preventing double-portaling) and adapted Drawer/Sheet
 * surfaces, warning once in development if unsupported portal-only props
 * (`container`, `keepMounted`) are dropped. Accepts type-only host portal
 * props so callers do not import host `Portal` values at runtime.
 */
export function createResponsiveMenuPortal<
  TProps = { readonly children?: ReactNode | undefined },
>(config: ResponsiveMenuPartConfig) {
  const useIsNative = createIsNativeHook(config)
  const { nativeSurface } = config
  const displayNamePrefix = config.displayNamePrefix ?? "ResponsiveMenu"
  return withDisplayName(
    config,
    "Portal",
    function Portal(rawProps: TProps): ReactNode {
      const isNative = useIsNative()
      const nextProps = cloneProps(rawProps)
      const droppedProps: string[] = []
      if (nextProps.container !== undefined) {
        droppedProps.push("container")
      }
      if (nextProps.keepMounted !== undefined) {
        droppedProps.push("keepMounted")
      }
      if (droppedProps.length > 0) {
        const portalName = `${displayNamePrefix}Portal`
        const surfaceLabel = isNative
          ? `native "${nativeSurface}"`
          : "adapted Drawer/Sheet"
        warnDevOnce(
          warnedDroppedPortalProps,
          `${portalName}:${isNative ? nativeSurface : "adapted"}:${droppedProps.join(",")}`,
          `[shadcn-extended] <${portalName}> ignores \`${droppedProps.join("`, `")}\` on ${surfaceLabel} because stock Content and adapted Drawer/Sheet shells own their own portals.`,
        )
      }
      return renderDynamic(Fragment, { children: nextProps.children })
    },
  )
}

export function createResponsiveMenuGroup<
  TPrimitive extends MenuPrimitiveComponent,
>(config: ResponsiveMenuPartConfig, nativeGroup: TPrimitive) {
  return createPassthroughPart<WithStringClassName<HostProps<TPrimitive>>>(
    config,
    "Group",
    nativeGroup,
    ActionSheetGroup,
  )
}

export function createResponsiveMenuLabel<
  TPrimitive extends MenuPrimitiveComponent,
>(config: ResponsiveMenuPartConfig, nativeLabel: TPrimitive) {
  return createPassthroughPart<WithStringClassName<HostProps<TPrimitive>>>(
    config,
    "Label",
    nativeLabel,
    ActionSheetLabel,
  )
}

export function createResponsiveMenuItem<
  TPrimitive extends MenuPrimitiveComponent,
>(config: ResponsiveMenuPartConfig, nativeItem: TPrimitive) {
  return createDisabledRowPart<
    WithCrossSurfaceState<HostProps<TPrimitive>, ResponsiveMenuItemState>
  >(config, "Item", nativeItem, ActionSheetItem, {
    nativeClassName:
      config.nativeItemClassName ?? DEFAULT_NATIVE_MENU_ITEM_CLASS,
    mapLabelToDataAttr: true,
    defaultVariant: "default",
  })
}

export function createResponsiveMenuCheckboxItem<
  TPrimitive extends MenuPrimitiveComponent,
>(config: ResponsiveMenuPartConfig, nativeCheckboxItem: TPrimitive) {
  return createDisabledRowPart<
    Omit<
      WithCrossSurfaceState<
        HostProps<TPrimitive>,
        ResponsiveMenuSelectableItemState
      >,
      "onCheckedChange"
    > & {
      readonly onCheckedChange?:
        | ((
            checked: boolean,
            eventDetails:
              | ExtractCheckboxChangeEventDetails<TPrimitive>
              | ActionSheetItemChangeEventDetails,
          ) => void)
        | undefined
    }
  >(config, "CheckboxItem", nativeCheckboxItem, ActionSheetCheckboxItem, {
    nativeClassName:
      config.nativeItemClassName ?? DEFAULT_NATIVE_MENU_ITEM_CLASS,
    mapLabelToDataAttr: true,
  })
}

export function createResponsiveMenuRadioGroup<
  TPrimitive extends MenuPrimitiveComponent,
>(config: ResponsiveMenuPartConfig, nativeRadioGroup: TPrimitive) {
  return createDisabledRowPart<
    Omit<WithStringClassName<HostProps<TPrimitive>>, "onValueChange"> & {
      readonly onValueChange?:
        | ((
            value: ExtractRadioGroupValue<TPrimitive>,
            eventDetails:
              | ExtractRadioGroupChangeEventDetails<TPrimitive>
              | ActionSheetItemChangeEventDetails,
          ) => void)
        | undefined
    }
  >(config, "RadioGroup", nativeRadioGroup, ActionSheetRadioGroup)
}

export function createResponsiveMenuRadioItem<
  TPrimitive extends MenuPrimitiveComponent,
>(config: ResponsiveMenuPartConfig, nativeRadioItem: TPrimitive) {
  return createDisabledRowPart<
    WithCrossSurfaceState<
      HostProps<TPrimitive>,
      ResponsiveMenuSelectableItemState
    >
  >(config, "RadioItem", nativeRadioItem, ActionSheetRadioItem, {
    nativeClassName:
      config.nativeItemClassName ?? DEFAULT_NATIVE_MENU_ITEM_CLASS,
    mapLabelToDataAttr: true,
  })
}

export function createResponsiveMenuSeparator<
  TPrimitive extends MenuPrimitiveComponent,
>(config: ResponsiveMenuPartConfig, nativeSeparator: TPrimitive) {
  return createPassthroughPart<WithStringClassName<HostProps<TPrimitive>>>(
    config,
    "Separator",
    nativeSeparator,
    ActionSheetSeparator,
  )
}

export function createResponsiveMenuShortcut<
  TPrimitive extends MenuPrimitiveComponent,
>(config: ResponsiveMenuPartConfig, nativeShortcut: TPrimitive) {
  return createPassthroughPart<WithStringClassName<HostProps<TPrimitive>>>(
    config,
    "Shortcut",
    nativeShortcut,
    ActionSheetShortcut,
    NATIVE_SHORTCUT_HIDE_CLASS,
  )
}

export function createResponsiveMenuSub<
  TPrimitive extends MenuPrimitiveComponent,
>(config: ResponsiveMenuPartConfig, nativeSub: TPrimitive) {
  const useIsNative = createIsNativeHook(config)
  return withDisplayName(
    config,
    "Sub",
    function Sub(
      rawProps: Omit<HostProps<TPrimitive>, "onOpenChange"> & {
        readonly id?: string | undefined
        readonly title?: ReactNode | undefined
        readonly onOpenChange?:
          | ((
              open: boolean,
              eventDetails:
                | ExtractSubChangeEventDetails<TPrimitive>
                | ActionSheetSubChangeEventDetails,
            ) => void)
          | undefined
      },
    ): ReactNode {
      const isNative = useIsNative()
      const menuContext = useOptionalResponsiveMenuStable()
      const parentDisabled = useResponsiveMenuDisabled()
      const nextProps = cloneProps(rawProps)
      const effectiveDisabled = parentDisabled || Boolean(nextProps.disabled)
      const effectiveLoopFocus =
        nextProps.loopFocus ?? menuContext?.state.loopFocus
      const effectiveCloseParentOnEsc =
        nextProps.closeParentOnEsc ?? menuContext?.state.closeParentOnEsc
      const content = renderDynamic(ResponsiveMenuDisabledContext, {
        value: effectiveDisabled,
        children: nextProps.children,
      })

      if (isNative) {
        for (const key of SUB_ADAPTED_ONLY_KEYS) {
          delete nextProps[key]
        }
        nextProps.disabled = effectiveDisabled
        nextProps.loopFocus = effectiveLoopFocus
        if (effectiveCloseParentOnEsc !== undefined) {
          nextProps.closeParentOnEsc = effectiveCloseParentOnEsc
        }
        nextProps.children = content
        return renderDynamic(nativeSub, nextProps)
      }

      return renderDynamic(ActionSheetSub, {
        id: nextProps.id,
        title: nextProps.title,
        open: nextProps.open,
        defaultOpen: nextProps.defaultOpen,
        disabled: effectiveDisabled,
        loopFocus: effectiveLoopFocus,
        closeParentOnEsc: effectiveCloseParentOnEsc,
        onOpenChange: nextProps.onOpenChange,
        onOpenChangeComplete: nextProps.onOpenChangeComplete,
        actionsRef: nextProps.actionsRef,
        children: content,
      })
    },
  )
}

export function createResponsiveMenuSubTrigger<
  TPrimitive extends MenuPrimitiveComponent,
>(config: ResponsiveMenuPartConfig, nativeSubTrigger: TPrimitive) {
  return createDisabledRowPart<
    WithCrossSurfaceState<HostProps<TPrimitive>, ResponsiveMenuSubTriggerState>
  >(config, "SubTrigger", nativeSubTrigger, ActionSheetSubTrigger, {
    nativeClassName:
      config.nativeItemClassName ?? DEFAULT_NATIVE_MENU_ITEM_CLASS,
    mapLabelToDataAttr: true,
    nativeOnlyKeys: SUB_TRIGGER_NATIVE_ONLY_KEYS,
  })
}

export function createResponsiveMenuSubContent<
  TPrimitive extends MenuPrimitiveComponent,
>(config: ResponsiveMenuPartConfig, nativeSubContent: TPrimitive) {
  const useIsNative = createIsNativeHook(config)
  const { nativeSurface, nativeSubContentClassName } = config
  const defaultSubContentAlignOffset = config.defaultSubContentAlignOffset ?? -3
  return withDisplayName(
    config,
    "SubContent",
    function SubContent(
      rawProps: Omit<
        WithCrossSurfaceState<
          HostProps<TPrimitive>,
          ResponsiveMenuSubContentState
        >,
        "title"
      > & {
        readonly title?: ReactNode | undefined
        readonly backLabel?: string | undefined
        readonly loopFocus?: boolean | undefined
      },
    ): ReactNode {
      const isNative = useIsNative()
      const nextProps = cloneProps(rawProps)
      if (isNative) {
        for (const key of SUB_CONTENT_ADAPTED_ONLY_KEYS) {
          delete nextProps[key]
        }
        nextProps["data-surface"] = nativeSurface
        nextProps.align ??= "start"
        nextProps.alignOffset ??= defaultSubContentAlignOffset
        nextProps.side ??= "inline-end"
        nextProps.sideOffset ??= 0
        nextProps.className = cn(
          NATIVE_MENU_REDUCED_MOTION_CLASS,
          nativeSubContentClassName,
          typeof nextProps.className === "string"
            ? nextProps.className
            : undefined,
        )
        return renderDynamic(nativeSubContent, nextProps)
      }

      for (const key of SUB_CONTENT_NATIVE_ONLY_KEYS) {
        delete nextProps[key]
      }
      return renderDynamic(ActionSheetSubContent, nextProps)
    },
  )
}

export function createResponsiveMenuHeader(config: ResponsiveMenuPartConfig) {
  return createAdaptedOnlyPart<ResponsiveMenuHeaderProps>(
    config,
    "Header",
    ActionSheetHeader,
  )
}

export function createResponsiveMenuTitle(config: ResponsiveMenuPartConfig) {
  return createAdaptedOnlyPart<ResponsiveMenuTitleProps>(
    config,
    "Title",
    ActionSheetTitle,
  )
}

export function createResponsiveMenuDescription(
  config: ResponsiveMenuPartConfig,
) {
  return createAdaptedOnlyPart<ResponsiveMenuDescriptionProps>(
    config,
    "Description",
    ActionSheetDescription,
  )
}

export function createResponsiveMenuFooter(config: ResponsiveMenuPartConfig) {
  return createAdaptedOnlyPart<ResponsiveMenuFooterProps>(
    config,
    "Footer",
    ActionSheetFooter,
  )
}

export function createResponsiveMenuClose(config: ResponsiveMenuPartConfig) {
  return createAdaptedOnlyPart<ResponsiveMenuCloseProps>(
    config,
    "Close",
    ActionSheetClose,
  )
}
