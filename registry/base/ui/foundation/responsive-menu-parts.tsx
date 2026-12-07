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
  ActionSheetCheckboxItem,
  ActionSheetClose,
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetGroup,
  ActionSheetHeader,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ActionSheetTitle,
  ResponsiveMenuDisabledContext,
  useOptionalResponsiveMenuStable,
  useResponsiveMenuDisabled,
  type ActionSheetCloseProps,
  type ActionSheetDescriptionProps,
  type ActionSheetFooterProps,
  type ActionSheetHeaderProps,
  type ActionSheetItemChangeEventDetails,
  type ActionSheetSubChangeEventDetails,
  type ActionSheetTitleProps,
} from "@/components/ui/responsive-action-sheet"
import {
  useResponsiveOverlaySurface,
  type ResponsiveOverlayChangeEventDetails,
} from "@/components/ui/responsive-overlay"
import { warnDevOnce } from "@/lib/runtime-primitives"

const warnedDroppedPortalProps = new Set<string>()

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

type MenuPrimitiveComponent = (props: never) => ReactNode

export interface ResponsiveMenuPrimitivesMap {
  readonly Portal?: MenuPrimitiveComponent | undefined
  readonly Group: MenuPrimitiveComponent
  readonly Label: MenuPrimitiveComponent
  readonly Item: MenuPrimitiveComponent
  readonly CheckboxItem: MenuPrimitiveComponent
  readonly RadioGroup: MenuPrimitiveComponent
  readonly RadioItem: MenuPrimitiveComponent
  readonly Separator: MenuPrimitiveComponent
  readonly Shortcut: MenuPrimitiveComponent
  readonly Sub: MenuPrimitiveComponent
  readonly SubTrigger: MenuPrimitiveComponent
  readonly SubContent: MenuPrimitiveComponent
}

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

type ResponsiveMenuPortalProps<
  TPrimitives extends ResponsiveMenuPrimitivesMap,
> = TPrimitives["Portal"] extends MenuPrimitiveComponent
  ? HostProps<TPrimitives["Portal"]>
  : { readonly children?: ReactNode | undefined }

type ResponsiveMenuGroupProps<TPrimitives extends ResponsiveMenuPrimitivesMap> =
  WithStringClassName<HostProps<TPrimitives["Group"]>>

type ResponsiveMenuLabelProps<TPrimitives extends ResponsiveMenuPrimitivesMap> =
  WithStringClassName<HostProps<TPrimitives["Label"]>>

type ResponsiveMenuItemProps<TPrimitives extends ResponsiveMenuPrimitivesMap> =
  WithCrossSurfaceState<HostProps<TPrimitives["Item"]>, ResponsiveMenuItemState>

type ResponsiveMenuCheckboxItemProps<
  TPrimitives extends ResponsiveMenuPrimitivesMap,
> = Omit<
  WithCrossSurfaceState<
    HostProps<TPrimitives["CheckboxItem"]>,
    ResponsiveMenuSelectableItemState
  >,
  "onCheckedChange"
> & {
  readonly onCheckedChange?:
    | ((
        checked: boolean,
        eventDetails:
          | ExtractCheckboxChangeEventDetails<TPrimitives["CheckboxItem"]>
          | ActionSheetItemChangeEventDetails,
      ) => void)
    | undefined
}

type ResponsiveMenuRadioGroupProps<
  TPrimitives extends ResponsiveMenuPrimitivesMap,
> = Omit<
  WithStringClassName<HostProps<TPrimitives["RadioGroup"]>>,
  "onValueChange"
> & {
  readonly onValueChange?:
    | ((
        value: ExtractRadioGroupValue<TPrimitives["RadioGroup"]>,
        eventDetails:
          | ExtractRadioGroupChangeEventDetails<TPrimitives["RadioGroup"]>
          | ActionSheetItemChangeEventDetails,
      ) => void)
    | undefined
}

type ResponsiveMenuRadioItemProps<
  TPrimitives extends ResponsiveMenuPrimitivesMap,
> = WithCrossSurfaceState<
  HostProps<TPrimitives["RadioItem"]>,
  ResponsiveMenuSelectableItemState
>

type ResponsiveMenuSeparatorProps<
  TPrimitives extends ResponsiveMenuPrimitivesMap,
> = WithStringClassName<HostProps<TPrimitives["Separator"]>>

type ResponsiveMenuShortcutProps<
  TPrimitives extends ResponsiveMenuPrimitivesMap,
> = WithStringClassName<HostProps<TPrimitives["Shortcut"]>>

type ResponsiveMenuSubProps<TPrimitives extends ResponsiveMenuPrimitivesMap> =
  Omit<HostProps<TPrimitives["Sub"]>, "onOpenChange"> & {
    readonly id?: string | undefined
    readonly title?: ReactNode | undefined
    readonly onOpenChange?:
      | ((
          open: boolean,
          eventDetails:
            | ExtractSubChangeEventDetails<TPrimitives["Sub"]>
            | ActionSheetSubChangeEventDetails,
        ) => void)
      | undefined
  }

type ResponsiveMenuSubTriggerProps<
  TPrimitives extends ResponsiveMenuPrimitivesMap,
> = WithCrossSurfaceState<
  HostProps<TPrimitives["SubTrigger"]>,
  ResponsiveMenuSubTriggerState
>

type ResponsiveMenuSubContentProps<
  TPrimitives extends ResponsiveMenuPrimitivesMap,
> = Omit<
  WithCrossSurfaceState<
    HostProps<TPrimitives["SubContent"]>,
    ResponsiveMenuSubContentState
  >,
  "title"
> & {
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
}

export interface CreateResponsiveMenuPartsOptions<
  TNativeSurface extends string,
  TPrimitives extends ResponsiveMenuPrimitivesMap,
> {
  readonly nativeSurface: TNativeSurface
  readonly primitives: TPrimitives
  readonly displayNamePrefix?: string | undefined
  readonly useIsNative?: (() => boolean) | undefined
  readonly nativeItemClassName?: string | undefined
  readonly nativeSubContentClassName?: string | undefined
  readonly defaultSubContentAlignOffset?: number | undefined
}

type DisabledRowPartConfig = {
  readonly nativeClassName?: string | undefined
  readonly mapLabelToDataAttr?: boolean | undefined
  readonly defaultVariant?: "default" | undefined
  readonly nativeOnlyKeys?: readonly string[] | undefined
}

const EMPTY_DISABLED_ROW_CONFIG: DisabledRowPartConfig = Object.freeze({})

/**
 * Factory producing the 17 canonical surface-dispatching menu sub-components
 * (`Portal`, `Group`, `Label`, `Item`, `CheckboxItem`, `RadioGroup`,
 * `RadioItem`, `Separator`, `Shortcut`, `Sub`, `SubTrigger`, `SubContent`,
 * `Header`, `Title`, `Description`, `Footer`, `Close`) backed by host menu
 * primitives on the Native Surface and `ActionSheet*` primitives on Drawer/Sheet.
 *
 * `Portal` renders as a `<Fragment>` passthrough on both Native Surface (because
 * unmodified stock `*Content` already mounts its own Base UI portal, preventing
 * double-portaling) and adapted Drawer/Sheet surfaces (where `DrawerContent` and
 * `SheetContent` own their own portals), warning once in development if
 * unsupported portal-only props (`container`, `keepMounted`) are dropped.
 */
export function createResponsiveMenuParts<
  TNativeSurface extends string,
  TPrimitives extends ResponsiveMenuPrimitivesMap,
>({
  nativeSurface,
  primitives,
  displayNamePrefix = "ResponsiveMenu",
  useIsNative: useIsNativeOverride,
  nativeItemClassName = DEFAULT_NATIVE_MENU_ITEM_CLASS,
  nativeSubContentClassName,
  defaultSubContentAlignOffset = -3,
}: CreateResponsiveMenuPartsOptions<TNativeSurface, TPrimitives>) {
  function useDefaultIsNative(): boolean {
    return useResponsiveOverlaySurface().surface === nativeSurface
  }
  const useIsNative = useIsNativeOverride ?? useDefaultIsNative

  function withDisplayName<TComponent extends (...args: never[]) => ReactNode>(
    partName: string,
    component: TComponent,
  ): TComponent & { displayName?: string } {
    const named = component as TComponent & { displayName?: string }
    named.displayName = `${displayNamePrefix}${partName}`
    return named
  }

  function createPassthroughPart<TProps extends object>(
    partName: string,
    nativeComponent: MenuPrimitiveComponent,
    adaptedComponent: unknown,
    nativeClassName?: string,
  ) {
    return withDisplayName(
      partName,
      function PassthroughPart(rawProps: TProps): ReactNode {
        const nextProps = cloneProps(rawProps)
        if (!useIsNative()) {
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
    partName: string,
    nativeComponent: MenuPrimitiveComponent,
    adaptedComponent: unknown,
    config: DisabledRowPartConfig = EMPTY_DISABLED_ROW_CONFIG,
  ) {
    return withDisplayName(
      partName,
      function DisabledRowPart(rawProps: TProps): ReactNode {
        const isNative = useIsNative()
        const parentDisabled = useResponsiveMenuDisabled()
        const nextProps = cloneProps(rawProps)
        nextProps.disabled = parentDisabled ? true : nextProps.disabled
        if (
          config.defaultVariant !== undefined &&
          nextProps.variant === undefined
        ) {
          nextProps.variant = config.defaultVariant
        }
        if (isNative) {
          nextProps["data-surface"] = nativeSurface
          nextProps.className = mergeOptionalClassName(
            config.nativeClassName,
            nextProps.className,
          )
          return renderDynamic(nativeComponent, nextProps)
        }
        if (config.mapLabelToDataAttr) {
          const label = nextProps.label
          delete nextProps.label
          if (nextProps["data-label"] === undefined && label !== undefined) {
            nextProps["data-label"] = label
          }
        }
        if (config.nativeOnlyKeys !== undefined) {
          for (const key of config.nativeOnlyKeys) {
            delete nextProps[key]
          }
        }
        return renderDynamic(adaptedComponent, nextProps)
      },
    )
  }

  function createAdaptedOnlyPart<TProps extends object>(
    partName: string,
    AdaptedComponent: ComponentType<TProps>,
  ) {
    return withDisplayName(
      partName,
      function AdaptedOnlyPart(props: TProps): ReactNode {
        return useIsNative() ? null : <AdaptedComponent {...props} />
      },
    )
  }

  const Portal = withDisplayName(
    "Portal",
    function Portal(
      rawProps: ResponsiveMenuPortalProps<TPrimitives>,
    ): ReactNode {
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

  const Sub = withDisplayName(
    "Sub",
    function Sub(rawProps: ResponsiveMenuSubProps<TPrimitives>): ReactNode {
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
        return renderDynamic(primitives.Sub, nextProps)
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

  const SubContent = withDisplayName(
    "SubContent",
    function SubContent(
      rawProps: ResponsiveMenuSubContentProps<TPrimitives>,
    ): ReactNode {
      const nextProps = cloneProps(rawProps)
      if (useIsNative()) {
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
        return renderDynamic(primitives.SubContent, nextProps)
      }

      for (const key of SUB_CONTENT_NATIVE_ONLY_KEYS) {
        delete nextProps[key]
      }
      return renderDynamic(ActionSheetSubContent, nextProps)
    },
  )

  const labeledRow: DisabledRowPartConfig = {
    nativeClassName: nativeItemClassName,
    mapLabelToDataAttr: true,
  }

  return {
    Portal,
    Group: createPassthroughPart<ResponsiveMenuGroupProps<TPrimitives>>(
      "Group",
      primitives.Group,
      ActionSheetGroup,
    ),
    Label: createPassthroughPart<ResponsiveMenuLabelProps<TPrimitives>>(
      "Label",
      primitives.Label,
      ActionSheetLabel,
    ),
    Item: createDisabledRowPart<ResponsiveMenuItemProps<TPrimitives>>(
      "Item",
      primitives.Item,
      ActionSheetItem,
      { ...labeledRow, defaultVariant: "default" },
    ),
    CheckboxItem: createDisabledRowPart<
      ResponsiveMenuCheckboxItemProps<TPrimitives>
    >(
      "CheckboxItem",
      primitives.CheckboxItem,
      ActionSheetCheckboxItem,
      labeledRow,
    ),
    RadioGroup: createDisabledRowPart<
      ResponsiveMenuRadioGroupProps<TPrimitives>
    >("RadioGroup", primitives.RadioGroup, ActionSheetRadioGroup),
    RadioItem: createDisabledRowPart<ResponsiveMenuRadioItemProps<TPrimitives>>(
      "RadioItem",
      primitives.RadioItem,
      ActionSheetRadioItem,
      labeledRow,
    ),
    Separator: createPassthroughPart<ResponsiveMenuSeparatorProps<TPrimitives>>(
      "Separator",
      primitives.Separator,
      ActionSheetSeparator,
    ),
    Shortcut: createPassthroughPart<ResponsiveMenuShortcutProps<TPrimitives>>(
      "Shortcut",
      primitives.Shortcut,
      ActionSheetShortcut,
      NATIVE_SHORTCUT_HIDE_CLASS,
    ),
    Sub,
    SubTrigger: createDisabledRowPart<
      ResponsiveMenuSubTriggerProps<TPrimitives>
    >("SubTrigger", primitives.SubTrigger, ActionSheetSubTrigger, {
      ...labeledRow,
      nativeOnlyKeys: SUB_TRIGGER_NATIVE_ONLY_KEYS,
    }),
    SubContent,
    Header: createAdaptedOnlyPart("Header", ActionSheetHeader),
    Title: createAdaptedOnlyPart("Title", ActionSheetTitle),
    Description: createAdaptedOnlyPart("Description", ActionSheetDescription),
    Footer: createAdaptedOnlyPart("Footer", ActionSheetFooter),
    Close: createAdaptedOnlyPart("Close", ActionSheetClose),
  }
}
