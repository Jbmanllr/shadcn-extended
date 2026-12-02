"use client"

import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"
import type {
  ComponentProps,
  ComponentType,
  CSSProperties,
  HTMLAttributes,
  MouseEvent,
  ReactElement,
  ReactNode,
  Ref,
  RefObject,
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
  useOptionalResponsiveMenu,
  type ActionSheetCloseProps,
  type ActionSheetDescriptionProps,
  type ActionSheetFooterProps,
  type ActionSheetHeaderProps,
  type ActionSheetTitleProps,
} from "@/components/ui/responsive-action-sheet"
import {
  useMergedRefs,
  useResponsiveOverlay,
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

export interface ResponsiveMenuPositioningProps {
  readonly align?: "start" | "center" | "end" | undefined
  readonly alignOffset?: number | undefined
  readonly side?:
    | "top"
    | "bottom"
    | "left"
    | "right"
    | "inline-start"
    | "inline-end"
    | undefined
  readonly sideOffset?: number | undefined
}

export type ResponsiveMenuGroupProps = ComponentProps<"div">

export interface ResponsiveMenuLabelProps extends ComponentProps<"div"> {
  readonly inset?: boolean | undefined
}

export interface ResponsiveMenuItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "className" | "style" | "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly variant?: "default" | "destructive" | undefined
  readonly disabled?: boolean | undefined
  readonly closeOnClick?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveMenuItemState>
    | undefined
}

export interface ResponsiveMenuCheckboxItemProps<
  TChangeEventDetails = unknown,
> extends Omit<HTMLAttributes<HTMLElement>, "onClick"> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly checked?: boolean | undefined
  readonly defaultChecked?: boolean | undefined
  readonly onCheckedChange?:
    | ((
        checked: boolean,
        eventDetails?: TChangeEventDetails | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveMenuSelectableItemState>
    | undefined
}

export interface ResponsiveMenuRadioGroupProps<
  TChangeEventDetails = unknown,
> extends ComponentProps<"div"> {
  readonly value?: string | undefined
  readonly defaultValue?: string | undefined
  readonly onValueChange?:
    | ((
        value: string,
        eventDetails?: TChangeEventDetails | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly disabled?: boolean | undefined
}

export interface ResponsiveMenuRadioItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly value: string
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveMenuSelectableItemState>
    | undefined
}

export interface ResponsiveMenuSeparatorProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly className?: string | undefined
}

export type ResponsiveMenuShortcutProps = ComponentProps<"span">

export interface ResponsiveMenuSubProps<
  TChangeEventDetails = unknown,
  TSubActions = unknown,
> {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    ((open: boolean, eventDetails?: TChangeEventDetails) => void) | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly highlightItemOnHover?: boolean | undefined
  readonly orientation?: "horizontal" | "vertical" | undefined
  readonly disabled?: boolean | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly onItemHighlighted?:
    ((itemValue: unknown, eventDetails: unknown) => void) | undefined
  readonly actionsRef?: RefObject<TSubActions | null> | undefined
  readonly children?: ReactNode | undefined
}

export interface ResponsiveMenuSubTriggerProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly openOnHover?: boolean | undefined
  readonly delay?: number | undefined
  readonly closeDelay?: number | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveMenuSubTriggerState>
    | undefined
}

export interface ResponsiveMenuSubContentProps
  extends
    Omit<ComponentProps<"div">, "title" | "ref">,
    ResponsiveMenuPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus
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

type ElementCallbackRef = (node: HTMLElement | null) => () => void

export interface ResponsiveMenuNativePrimitives<
  TCheckboxDetails = unknown,
  TRadioDetails = unknown,
  TSubDetails = unknown,
  TSubActions = unknown,
> {
  readonly Group: ComponentType<
    ComponentProps<"div"> & { readonly "data-surface"?: string | undefined }
  >
  readonly Label: ComponentType<
    ResponsiveMenuLabelProps & { readonly "data-surface"?: string | undefined }
  >
  readonly Item: ComponentType<
    Omit<ResponsiveMenuItemProps, "ref"> & {
      readonly ref?: ElementCallbackRef | undefined
      readonly "data-surface"?: string | undefined
    }
  >
  readonly CheckboxItem: ComponentType<
    Omit<ResponsiveMenuCheckboxItemProps<TCheckboxDetails>, "ref"> & {
      readonly ref?: ElementCallbackRef | undefined
      readonly "data-surface"?: string | undefined
    }
  >
  readonly RadioGroup: ComponentType<
    ResponsiveMenuRadioGroupProps<TRadioDetails> & {
      readonly "data-surface"?: string | undefined
    }
  >
  readonly RadioItem: ComponentType<
    Omit<ResponsiveMenuRadioItemProps, "ref"> & {
      readonly ref?: ElementCallbackRef | undefined
      readonly "data-surface"?: string | undefined
    }
  >
  readonly Separator: ComponentType<
    ResponsiveMenuSeparatorProps & {
      readonly "data-surface"?: string | undefined
    }
  >
  readonly Shortcut: ComponentType<
    ResponsiveMenuShortcutProps & {
      readonly "data-surface"?: string | undefined
    }
  >
  readonly Sub: ComponentType<
    Omit<ResponsiveMenuSubProps<TSubDetails, TSubActions>, "id" | "title">
  >
  readonly SubTrigger: ComponentType<
    Omit<ResponsiveMenuSubTriggerProps, "ref"> & {
      readonly ref?: ElementCallbackRef | undefined
      readonly "data-surface"?: string | undefined
    }
  >
  readonly SubContent: ComponentType<
    Omit<ResponsiveMenuSubContentProps, "title" | "backLabel" | "loopFocus"> & {
      readonly "data-surface"?: string | undefined
    }
  >
}

export interface CreateResponsiveMenuPartsOptions<
  TNativeSurface extends string,
  TCheckboxDetails = unknown,
  TRadioDetails = unknown,
  TSubDetails = unknown,
  TSubActions = unknown,
> {
  readonly nativeSurface: TNativeSurface
  readonly primitives: ResponsiveMenuNativePrimitives<
    TCheckboxDetails,
    TRadioDetails,
    TSubDetails,
    TSubActions
  >
  readonly useIsNativeSurface?: (() => boolean) | undefined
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
  readonly nativeCloseSlot?: string | undefined
  readonly nativeCloseBehavior?: "action-sheet" | "null" | undefined
}

function useOptionalElementRef(
  ref: Ref<HTMLElement> | undefined,
): ElementCallbackRef | undefined {
  const mergedRef = useMergedRefs(ref)
  return ref !== undefined ? mergedRef : undefined
}

function defaultUseParentDisabled(): boolean {
  return false
}

/**
 * Factory producing the 16 canonical surface-dispatching menu sub-components
 * (`Group`, `Label`, `Item`, `CheckboxItem`, `RadioGroup`, `RadioItem`,
 * `Separator`, `Shortcut`, `Sub`, `SubTrigger`, `SubContent`, `Header`,
 * `Title`, `Description`, `Footer`, `Close`) backed by host menu primitives on
 * the Native Surface and `ActionSheet*` primitives on Drawer/Sheet.
 *
 * Accepts host menu primitives via dependency injection so `responsive-action-sheet`
 * never imports `dropdown-menu`, `context-menu`, or `menubar` (preserving ADR-0004
 * capability isolation).
 */
export function createResponsiveMenuParts<
  TNativeSurface extends string,
  TCheckboxDetails = unknown,
  TRadioDetails = unknown,
  TSubDetails = unknown,
  TSubActions = unknown,
>({
  nativeSurface,
  primitives,
  useIsNativeSurface,
  useParentDisabled = defaultUseParentDisabled,
  DisabledProvider,
  nativeItemClassName,
  nativeSubContentClassName,
  defaultSubContentAlignOffset = -3,
  nativeCloseSlot,
  nativeCloseBehavior = "action-sheet",
}: CreateResponsiveMenuPartsOptions<
  TNativeSurface,
  TCheckboxDetails,
  TRadioDetails,
  TSubDetails,
  TSubActions
>) {
  const {
    Group: NativeGroup,
    Label: NativeLabel,
    Item: NativeItem,
    CheckboxItem: NativeCheckboxItem,
    RadioGroup: NativeRadioGroup,
    RadioItem: NativeRadioItem,
    Separator: NativeSeparator,
    Shortcut: NativeShortcut,
    Sub: NativeSub,
    SubTrigger: NativeSubTrigger,
    SubContent: NativeSubContent,
  } = primitives

  function useOverlayIsNative(): boolean {
    const { state } = useResponsiveOverlay()
    return state.surface === nativeSurface
  }

  const useIsNative = useIsNativeSurface ?? useOverlayIsNative

  function Group({ className, ...props }: ResponsiveMenuGroupProps) {
    if (useIsNative()) {
      return (
        <NativeGroup
          data-surface={nativeSurface}
          className={className}
          {...props}
        />
      )
    }
    return <ActionSheetGroup className={className} {...props} />
  }

  function Label({ className, inset, ...props }: ResponsiveMenuLabelProps) {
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
    return <ActionSheetLabel inset={inset} className={className} {...props} />
  }

  function Item({
    className,
    style,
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
  }: ResponsiveMenuItemProps) {
    const isNative = useIsNative()
    const parentDisabled = useParentDisabled()
    const effectiveDisabled = parentDisabled || disabled
    const elementRef = useOptionalElementRef(ref)

    if (isNative) {
      return (
        <NativeItem
          ref={elementRef}
          data-surface={nativeSurface}
          inset={inset}
          variant={variant}
          disabled={effectiveDisabled}
          closeOnClick={closeOnClick}
          label={label}
          nativeButton={nativeButton}
          onClick={onClick}
          className={
            nativeItemClassName !== undefined
              ? cn(nativeItemClassName, className)
              : className
          }
          style={style}
          render={render}
          {...props}
        />
      )
    }

    return (
      <ActionSheetItem
        ref={elementRef}
        inset={inset}
        variant={variant}
        disabled={effectiveDisabled}
        closeOnClick={closeOnClick}
        data-label={label}
        onClick={onClick}
        className={className}
        style={style}
        render={render}
        {...props}
      />
    )
  }

  function CheckboxItem({
    className,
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
  }: ResponsiveMenuCheckboxItemProps<TCheckboxDetails>) {
    const isNative = useIsNative()
    const parentDisabled = useParentDisabled()
    const effectiveDisabled = parentDisabled || disabled
    const elementRef = useOptionalElementRef(ref)

    if (isNative) {
      return (
        <NativeCheckboxItem
          ref={elementRef}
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
          className={
            nativeItemClassName !== undefined
              ? cn(nativeItemClassName, className)
              : className
          }
          {...props}
        >
          {children}
        </NativeCheckboxItem>
      )
    }

    return (
      <ActionSheetCheckboxItem
        ref={elementRef}
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={onCheckedChange}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={effectiveDisabled}
        data-label={label}
        onClick={onClick}
        render={render}
        className={className}
        {...props}
      >
        {children}
      </ActionSheetCheckboxItem>
    )
  }

  function RadioGroup({
    className,
    value,
    defaultValue,
    onValueChange,
    disabled,
    ...props
  }: ResponsiveMenuRadioGroupProps<TRadioDetails>) {
    const isNative = useIsNative()
    const parentDisabled = useParentDisabled()
    const effectiveDisabled = parentDisabled || disabled

    if (isNative) {
      return (
        <NativeRadioGroup
          data-surface={nativeSurface}
          value={value}
          defaultValue={defaultValue}
          onValueChange={onValueChange}
          disabled={effectiveDisabled}
          className={className}
          {...props}
        />
      )
    }

    return (
      <ActionSheetRadioGroup
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        disabled={effectiveDisabled}
        className={className}
        {...props}
      />
    )
  }

  function RadioItem({
    className,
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
  }: ResponsiveMenuRadioItemProps) {
    const isNative = useIsNative()
    const parentDisabled = useParentDisabled()
    const effectiveDisabled = parentDisabled || disabled
    const elementRef = useOptionalElementRef(ref)

    if (isNative) {
      return (
        <NativeRadioItem
          ref={elementRef}
          data-surface={nativeSurface}
          value={value}
          closeOnClick={closeOnClick}
          inset={inset}
          disabled={effectiveDisabled}
          label={label}
          nativeButton={nativeButton}
          onClick={onClick}
          render={render}
          className={
            nativeItemClassName !== undefined
              ? cn(nativeItemClassName, className)
              : className
          }
          {...props}
        >
          {children}
        </NativeRadioItem>
      )
    }

    return (
      <ActionSheetRadioItem
        ref={elementRef}
        value={value}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={effectiveDisabled}
        data-label={label}
        onClick={onClick}
        render={render}
        className={className}
        {...props}
      >
        {children}
      </ActionSheetRadioItem>
    )
  }

  function Separator({ className, ...props }: ResponsiveMenuSeparatorProps) {
    if (useIsNative()) {
      return (
        <NativeSeparator
          data-surface={nativeSurface}
          className={className}
          {...props}
        />
      )
    }
    return <ActionSheetSeparator className={className} {...props} />
  }

  function Shortcut({ className, ...props }: ResponsiveMenuShortcutProps) {
    if (useIsNative()) {
      return (
        <NativeShortcut
          data-surface={nativeSurface}
          className={cn(NATIVE_SHORTCUT_HIDE_CLASS, className)}
          {...props}
        />
      )
    }
    return <ActionSheetShortcut className={className} {...props} />
  }

  function Sub({
    id,
    title,
    open,
    defaultOpen,
    onOpenChange,
    closeParentOnEsc,
    loopFocus,
    highlightItemOnHover,
    orientation,
    disabled,
    onOpenChangeComplete,
    onItemHighlighted,
    actionsRef,
    children,
  }: ResponsiveMenuSubProps<TSubDetails, TSubActions>) {
    const isNative = useIsNative()
    const menuContext = useOptionalResponsiveMenu()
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
          open={open}
          defaultOpen={defaultOpen}
          onOpenChange={onOpenChange}
          closeParentOnEsc={closeParentOnEsc}
          loopFocus={effectiveLoopFocus}
          highlightItemOnHover={highlightItemOnHover}
          orientation={orientation}
          disabled={effectiveDisabled}
          onOpenChangeComplete={onOpenChangeComplete}
          onItemHighlighted={onItemHighlighted}
          actionsRef={actionsRef}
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
  }: ResponsiveMenuSubTriggerProps) {
    const isNative = useIsNative()
    const parentDisabled = useParentDisabled()
    const effectiveDisabled = parentDisabled || disabled
    const elementRef = useOptionalElementRef(ref)

    if (isNative) {
      return (
        <NativeSubTrigger
          ref={elementRef}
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
          className={
            nativeItemClassName !== undefined
              ? cn(nativeItemClassName, className)
              : className
          }
          {...props}
        >
          {children}
        </NativeSubTrigger>
      )
    }

    return (
      <ActionSheetSubTrigger
        ref={elementRef}
        inset={inset}
        disabled={effectiveDisabled}
        data-label={label}
        onClick={onClick}
        render={render}
        className={className}
        {...props}
      >
        {children}
      </ActionSheetSubTrigger>
    )
  }

  function SubContent({
    align = "start",
    alignOffset = defaultSubContentAlignOffset,
    side = "right",
    sideOffset = 0,
    title,
    backLabel,
    loopFocus,
    finalFocus,
    className,
    children,
    ref,
    ...props
  }: ResponsiveMenuSubContentProps) {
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
          className={
            nativeSubContentClassName !== undefined
              ? cn(nativeSubContentClassName, className)
              : className
          }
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
        className={className}
        {...props}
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
      if (nativeCloseBehavior === "null") {
        return null
      }
      return (
        <ActionSheetClose
          surface={nativeSurface}
          data-slot={nativeCloseSlot}
          {...props}
        />
      )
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
