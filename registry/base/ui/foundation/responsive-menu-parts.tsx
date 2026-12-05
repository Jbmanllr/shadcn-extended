"use client"

import { cn } from "cn"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import type {
  ComponentType,
  CSSProperties,
  ReactElement,
  ReactNode,
  Ref,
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
  useOptionalResponsiveMenuStable,
  type ActionSheetCheckboxItemProps,
  type ActionSheetCloseProps,
  type ActionSheetDescriptionProps,
  type ActionSheetFooterProps,
  type ActionSheetGroupProps,
  type ActionSheetHeaderProps,
  type ActionSheetItemChangeEventDetails,
  type ActionSheetItemProps,
  type ActionSheetLabelProps,
  type ActionSheetRadioGroupProps,
  type ActionSheetRadioItemProps,
  type ActionSheetSeparatorProps,
  type ActionSheetShortcutProps,
  type ActionSheetSubChangeEventDetails,
  type ActionSheetSubContentProps,
  type ActionSheetSubProps,
  type ActionSheetSubTriggerProps,
  type ActionSheetTitleProps,
} from "@/components/ui/responsive-action-sheet"
import {
  useResponsiveOverlaySurface,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"

const NATIVE_SHORTCUT_HIDE_CLASS = "[@media(any-hover:none)]:hidden"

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
type RuntimePrimitiveComponent = ComponentType<Record<string, unknown>>

export interface ResponsiveMenuPrimitivesMap {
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

type ResponsiveMenuGroupProps<TPrimitives extends ResponsiveMenuPrimitivesMap> =
  WithStringClassName<HostProps<TPrimitives["Group"]>>

type ResponsiveMenuLabelProps<TPrimitives extends ResponsiveMenuPrimitivesMap> =
  WithStringClassName<HostProps<TPrimitives["Label"]>>

type ResponsiveMenuItemProps<TPrimitives extends ResponsiveMenuPrimitivesMap> =
  WithCrossSurfaceState<HostProps<TPrimitives["Item"]>, ResponsiveMenuItemState>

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
  readonly useParentDisabled?: (() => boolean) | undefined
  readonly DisabledProvider?:
    | ComponentType<{
        readonly value: boolean
        readonly children: ReactNode
      }>
    | undefined
  readonly nativeItemClassName?: string | undefined
  readonly nativeSubContentClassName?: string | undefined
  readonly defaultSubContentAlignOffset?: number | undefined
}

interface InternalLabelRestProps extends Record<string, unknown> {
  readonly inset?: boolean | undefined
}

interface InternalItemRestProps extends Record<string, unknown> {
  readonly inset?: boolean | undefined
  readonly variant?: "default" | "destructive" | undefined
  readonly disabled?: boolean | undefined
  readonly closeOnClick?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ActionSheetItemProps["onClick"]
  readonly render?: ActionSheetItemProps["render"]
  readonly ref?: ActionSheetItemProps["ref"]
}

interface InternalCheckboxItemRestProps extends Record<string, unknown> {
  readonly children?: ReactNode | undefined
  readonly checked?: boolean | undefined
  readonly defaultChecked?: boolean | undefined
  readonly onCheckedChange?: ActionSheetCheckboxItemProps["onCheckedChange"]
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ActionSheetCheckboxItemProps["onClick"]
  readonly render?: ActionSheetCheckboxItemProps["render"]
  readonly ref?: ActionSheetCheckboxItemProps["ref"]
}

interface InternalRadioGroupRestProps extends Record<string, unknown> {
  readonly value?: unknown
  readonly defaultValue?: unknown
  readonly onValueChange?: ActionSheetRadioGroupProps["onValueChange"]
  readonly disabled?: boolean | undefined
  readonly render?: ActionSheetRadioGroupProps["render"]
  readonly ref?: Ref<HTMLDivElement> | undefined
}

interface InternalRadioItemRestProps extends Record<string, unknown> {
  readonly children?: ReactNode | undefined
  readonly value?: unknown
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ActionSheetRadioItemProps["onClick"]
  readonly render?: ActionSheetRadioItemProps["render"]
  readonly ref?: ActionSheetRadioItemProps["ref"]
}

interface InternalSubProps extends Record<string, unknown> {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?: ActionSheetSubProps["onOpenChange"]
  readonly loopFocus?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly children?: ReactNode | undefined
}

interface InternalSubTriggerRestProps extends Record<string, unknown> {
  readonly children?: ReactNode | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly openOnHover?: boolean | undefined
  readonly delay?: number | undefined
  readonly closeDelay?: number | undefined
  readonly onClick?: ActionSheetSubTriggerProps["onClick"]
  readonly render?: ActionSheetSubTriggerProps["render"]
  readonly ref?: ActionSheetSubTriggerProps["ref"]
}

interface InternalSubContentRestProps extends Record<string, unknown> {
  readonly align?: unknown
  readonly alignOffset?: unknown
  readonly side?: unknown
  readonly sideOffset?: unknown
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
  readonly render?: ActionSheetSubContentProps["render"]
  readonly children?: ReactNode | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

function asRuntimePrimitive(
  component: MenuPrimitiveComponent,
): RuntimePrimitiveComponent {
  return component as RuntimePrimitiveComponent
}

function defaultUseParentDisabled(): boolean {
  return false
}

function mergeOptionalClassName(
  base: string | undefined,
  extra: string | undefined,
): string | undefined {
  return base !== undefined ? cn(base, extra) : extra
}

/**
 * Factory producing the 16 canonical surface-dispatching menu sub-components
 * (`Group`, `Label`, `Item`, `CheckboxItem`, `RadioGroup`, `RadioItem`,
 * `Separator`, `Shortcut`, `Sub`, `SubTrigger`, `SubContent`, `Header`,
 * `Title`, `Description`, `Footer`, `Close`) backed by host menu primitives on
 * the Native Surface and `ActionSheet*` primitives on Drawer/Sheet.
 *
 * Parameterized over the injected host primitives map so prop contracts are
 * derived directly from unmodified host `shadcn/ui` primitives while keeping
 * `className?: string` wherever `cn()` is used and zero `@base-ui/react/menu`
 * imports in `responsive-action-sheet` (preserving ADR-0004 & ADR-0006
 * capability isolation).
 */
export function createResponsiveMenuParts<
  TNativeSurface extends string,
  TPrimitives extends ResponsiveMenuPrimitivesMap,
>({
  nativeSurface,
  primitives,
  useParentDisabled = defaultUseParentDisabled,
  DisabledProvider,
  nativeItemClassName,
  nativeSubContentClassName,
  defaultSubContentAlignOffset = -3,
}: CreateResponsiveMenuPartsOptions<TNativeSurface, TPrimitives>) {
  const NativeGroup = asRuntimePrimitive(primitives.Group)
  const NativeLabel = asRuntimePrimitive(primitives.Label)
  const NativeItem = asRuntimePrimitive(primitives.Item)
  const NativeCheckboxItem = asRuntimePrimitive(primitives.CheckboxItem)
  const NativeRadioGroup = asRuntimePrimitive(primitives.RadioGroup)
  const NativeRadioItem = asRuntimePrimitive(primitives.RadioItem)
  const NativeSeparator = asRuntimePrimitive(primitives.Separator)
  const NativeShortcut = asRuntimePrimitive(primitives.Shortcut)
  const NativeSub = asRuntimePrimitive(primitives.Sub)
  const NativeSubTrigger = asRuntimePrimitive(primitives.SubTrigger)
  const NativeSubContent = asRuntimePrimitive(primitives.SubContent)

  function useIsNative(): boolean {
    const surfaceState = useResponsiveOverlaySurface()
    return surfaceState.surface === nativeSurface
  }

  function Group({
    className,
    ...restProps
  }: ResponsiveMenuGroupProps<TPrimitives>) {
    const props = restProps as Record<string, unknown>
    if (useIsNative()) {
      return (
        <NativeGroup
          data-surface={nativeSurface}
          className={className}
          {...props}
        />
      )
    }
    return (
      <ActionSheetGroup
        className={className}
        {...(props as Omit<ActionSheetGroupProps, "className">)}
      />
    )
  }

  function Label({
    className,
    ...restProps
  }: ResponsiveMenuLabelProps<TPrimitives>) {
    const { inset, ...props } = restProps as InternalLabelRestProps
    if (useIsNative()) {
      return (
        <NativeLabel
          data-surface={nativeSurface}
          inset={inset}
          className={className}
          {...props}
        />
      )
    }
    return (
      <ActionSheetLabel
        inset={inset}
        className={className}
        {...(props as Omit<ActionSheetLabelProps, "className" | "inset">)}
      />
    )
  }

  function Item({
    className,
    ...restProps
  }: ResponsiveMenuItemProps<TPrimitives>) {
    const {
      inset,
      variant = "default",
      disabled,
      closeOnClick,
      label,
      nativeButton,
      onClick,
      render,
      ref,
      ...props
    } = restProps as InternalItemRestProps
    const isNative = useIsNative()
    const parentDisabled = useParentDisabled()
    const effectiveDisabled = parentDisabled || disabled

    if (isNative) {
      return (
        <NativeItem
          ref={ref}
          data-surface={nativeSurface}
          inset={inset}
          variant={variant}
          disabled={effectiveDisabled}
          closeOnClick={closeOnClick}
          label={label}
          nativeButton={nativeButton}
          onClick={onClick}
          className={mergeOptionalClassName(nativeItemClassName, className)}
          render={render}
          {...props}
        />
      )
    }

    return (
      <ActionSheetItem
        ref={ref}
        inset={inset}
        variant={variant}
        disabled={effectiveDisabled}
        closeOnClick={closeOnClick}
        nativeButton={nativeButton}
        data-label={label}
        onClick={onClick}
        className={className}
        render={render}
        {...(props as Omit<
          ActionSheetItemProps,
          | "ref"
          | "inset"
          | "variant"
          | "disabled"
          | "closeOnClick"
          | "nativeButton"
          | "onClick"
          | "className"
          | "render"
        >)}
      />
    )
  }

  function CheckboxItem({
    className,
    ...restProps
  }: ResponsiveMenuCheckboxItemProps<TPrimitives>) {
    const {
      children,
      checked,
      defaultChecked,
      onCheckedChange,
      closeOnClick,
      inset,
      disabled,
      label,
      nativeButton,
      onClick,
      render,
      ref,
      ...props
    } = restProps as InternalCheckboxItemRestProps
    const isNative = useIsNative()
    const parentDisabled = useParentDisabled()
    const effectiveDisabled = parentDisabled || disabled

    if (isNative) {
      return (
        <NativeCheckboxItem
          ref={ref}
          data-surface={nativeSurface}
          checked={checked}
          defaultChecked={defaultChecked}
          onCheckedChange={onCheckedChange}
          closeOnClick={closeOnClick}
          inset={inset}
          disabled={effectiveDisabled}
          label={label}
          nativeButton={nativeButton}
          onClick={onClick}
          render={render}
          className={mergeOptionalClassName(nativeItemClassName, className)}
          {...props}
        >
          {children}
        </NativeCheckboxItem>
      )
    }

    return (
      <ActionSheetCheckboxItem
        ref={ref}
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={onCheckedChange}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={effectiveDisabled}
        nativeButton={nativeButton}
        data-label={label}
        onClick={onClick}
        render={render}
        className={className}
        {...(props as Omit<
          ActionSheetCheckboxItemProps,
          | "ref"
          | "checked"
          | "defaultChecked"
          | "onCheckedChange"
          | "closeOnClick"
          | "inset"
          | "disabled"
          | "nativeButton"
          | "onClick"
          | "render"
          | "className"
          | "children"
        >)}
      >
        {children}
      </ActionSheetCheckboxItem>
    )
  }

  function RadioGroup({
    className,
    ...restProps
  }: ResponsiveMenuRadioGroupProps<TPrimitives>) {
    const {
      value,
      defaultValue,
      onValueChange,
      disabled,
      render,
      ref,
      ...props
    } = restProps as InternalRadioGroupRestProps
    const isNative = useIsNative()
    const parentDisabled = useParentDisabled()
    const effectiveDisabled = parentDisabled || disabled

    if (isNative) {
      return (
        <NativeRadioGroup
          ref={ref}
          data-surface={nativeSurface}
          value={value}
          defaultValue={defaultValue}
          onValueChange={onValueChange}
          disabled={effectiveDisabled}
          render={render}
          className={className}
          {...props}
        />
      )
    }

    return (
      <ActionSheetRadioGroup
        ref={ref}
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        disabled={effectiveDisabled}
        render={render}
        className={className}
        {...(props as Omit<
          ActionSheetRadioGroupProps,
          | "ref"
          | "value"
          | "defaultValue"
          | "onValueChange"
          | "disabled"
          | "render"
          | "className"
        >)}
      />
    )
  }

  function RadioItem({
    className,
    ...restProps
  }: ResponsiveMenuRadioItemProps<TPrimitives>) {
    const {
      children,
      value,
      closeOnClick,
      inset,
      disabled,
      label,
      nativeButton,
      onClick,
      render,
      ref,
      ...props
    } = restProps as InternalRadioItemRestProps
    const isNative = useIsNative()
    const parentDisabled = useParentDisabled()
    const effectiveDisabled = parentDisabled || disabled

    if (isNative) {
      return (
        <NativeRadioItem
          ref={ref}
          data-surface={nativeSurface}
          value={value}
          closeOnClick={closeOnClick}
          inset={inset}
          disabled={effectiveDisabled}
          label={label}
          nativeButton={nativeButton}
          onClick={onClick}
          render={render}
          className={mergeOptionalClassName(nativeItemClassName, className)}
          {...props}
        >
          {children}
        </NativeRadioItem>
      )
    }

    return (
      <ActionSheetRadioItem
        ref={ref}
        value={value}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={effectiveDisabled}
        nativeButton={nativeButton}
        data-label={label}
        onClick={onClick}
        render={render}
        className={className}
        {...(props as Omit<
          ActionSheetRadioItemProps,
          | "ref"
          | "value"
          | "closeOnClick"
          | "inset"
          | "disabled"
          | "nativeButton"
          | "onClick"
          | "render"
          | "className"
          | "children"
        >)}
      >
        {children}
      </ActionSheetRadioItem>
    )
  }

  function Separator({
    className,
    ...restProps
  }: ResponsiveMenuSeparatorProps<TPrimitives>) {
    const props = restProps as Record<string, unknown>
    if (useIsNative()) {
      return (
        <NativeSeparator
          data-surface={nativeSurface}
          className={className}
          {...props}
        />
      )
    }
    return (
      <ActionSheetSeparator
        className={className}
        {...(props as Omit<ActionSheetSeparatorProps, "className">)}
      />
    )
  }

  function Shortcut({
    className,
    ...restProps
  }: ResponsiveMenuShortcutProps<TPrimitives>) {
    const props = restProps as Record<string, unknown>
    if (useIsNative()) {
      return (
        <NativeShortcut
          data-surface={nativeSurface}
          className={cn(NATIVE_SHORTCUT_HIDE_CLASS, className)}
          {...props}
        />
      )
    }
    return (
      <ActionSheetShortcut
        className={className}
        {...(props as Omit<ActionSheetShortcutProps, "className">)}
      />
    )
  }

  function Sub(rawProps: ResponsiveMenuSubProps<TPrimitives>) {
    const {
      id,
      title,
      open,
      defaultOpen,
      onOpenChange,
      loopFocus,
      disabled,
      children,
      ...nativeSubProps
    } = rawProps as InternalSubProps
    const isNative = useIsNative()
    const menuContext = useOptionalResponsiveMenuStable()
    const parentDisabled = useParentDisabled()
    const effectiveDisabled = parentDisabled || Boolean(disabled)
    const effectiveLoopFocus = loopFocus ?? menuContext?.state.loopFocus
    const content =
      DisabledProvider !== undefined ? (
        <DisabledProvider value={effectiveDisabled}>
          {children}
        </DisabledProvider>
      ) : (
        children
      )

    if (isNative) {
      return (
        <NativeSub
          {...nativeSubProps}
          open={open}
          defaultOpen={defaultOpen}
          onOpenChange={onOpenChange}
          loopFocus={effectiveLoopFocus}
          disabled={effectiveDisabled}
        >
          {content}
        </NativeSub>
      )
    }

    return (
      <ActionSheetSub
        id={id}
        title={title}
        open={open}
        defaultOpen={defaultOpen}
        disabled={effectiveDisabled}
        loopFocus={effectiveLoopFocus}
        onOpenChange={onOpenChange}
      >
        {content}
      </ActionSheetSub>
    )
  }

  function SubTrigger({
    className,
    ...restProps
  }: ResponsiveMenuSubTriggerProps<TPrimitives>) {
    const {
      children,
      inset,
      disabled,
      label,
      nativeButton,
      openOnHover,
      delay,
      closeDelay,
      onClick,
      render,
      ref,
      ...props
    } = restProps as InternalSubTriggerRestProps
    const isNative = useIsNative()
    const parentDisabled = useParentDisabled()
    const effectiveDisabled = parentDisabled || disabled

    if (isNative) {
      return (
        <NativeSubTrigger
          ref={ref}
          data-surface={nativeSurface}
          inset={inset}
          disabled={effectiveDisabled}
          label={label}
          nativeButton={nativeButton}
          openOnHover={openOnHover}
          delay={delay}
          closeDelay={closeDelay}
          onClick={onClick}
          render={render}
          className={mergeOptionalClassName(nativeItemClassName, className)}
          {...props}
        >
          {children}
        </NativeSubTrigger>
      )
    }

    return (
      <ActionSheetSubTrigger
        ref={ref}
        inset={inset}
        disabled={effectiveDisabled}
        nativeButton={nativeButton}
        data-label={label}
        onClick={onClick}
        render={render}
        className={className}
        {...(props as Omit<
          ActionSheetSubTriggerProps,
          | "ref"
          | "inset"
          | "disabled"
          | "nativeButton"
          | "onClick"
          | "render"
          | "className"
          | "children"
        >)}
      >
        {children}
      </ActionSheetSubTrigger>
    )
  }

  function SubContent({
    className,
    ...restProps
  }: ResponsiveMenuSubContentProps<TPrimitives>) {
    const {
      align = "start",
      alignOffset = defaultSubContentAlignOffset,
      side = "right",
      sideOffset = 0,
      title,
      backLabel,
      loopFocus,
      finalFocus,
      render,
      children,
      ref,
      ...props
    } = restProps as InternalSubContentRestProps

    if (useIsNative()) {
      return (
        <NativeSubContent
          ref={ref}
          data-surface={nativeSurface}
          align={align}
          alignOffset={alignOffset}
          side={side}
          sideOffset={sideOffset}
          finalFocus={finalFocus}
          render={render}
          className={mergeOptionalClassName(
            nativeSubContentClassName,
            className,
          )}
          {...props}
        >
          {children}
        </NativeSubContent>
      )
    }

    return (
      <ActionSheetSubContent
        ref={ref}
        title={title}
        backLabel={backLabel}
        loopFocus={loopFocus}
        finalFocus={finalFocus}
        render={render}
        className={className}
        {...(props as Omit<
          ActionSheetSubContentProps,
          | "ref"
          | "title"
          | "backLabel"
          | "loopFocus"
          | "finalFocus"
          | "render"
          | "className"
          | "children"
        >)}
      >
        {children}
      </ActionSheetSubContent>
    )
  }

  function Header(props: ResponsiveMenuHeaderProps) {
    if (useIsNative()) {
      return null
    }
    return <ActionSheetHeader {...props} />
  }

  function Title(props: ResponsiveMenuTitleProps) {
    if (useIsNative()) {
      return null
    }
    return <ActionSheetTitle {...props} />
  }

  function Description(props: ResponsiveMenuDescriptionProps) {
    if (useIsNative()) {
      return null
    }
    return <ActionSheetDescription {...props} />
  }

  function Footer(props: ResponsiveMenuFooterProps) {
    if (useIsNative()) {
      return null
    }
    return <ActionSheetFooter {...props} />
  }

  function Close(props: ResponsiveMenuCloseProps) {
    if (useIsNative()) {
      return null
    }
    return <ActionSheetClose {...props} />
  }

  return {
    Group,
    Label,
    Item,
    CheckboxItem,
    RadioGroup,
    RadioItem,
    Separator,
    Shortcut,
    Sub,
    SubTrigger,
    SubContent,
    Header,
    Title,
    Description,
    Footer,
    Close,
  }
}
