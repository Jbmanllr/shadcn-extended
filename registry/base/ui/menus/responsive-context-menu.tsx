"use client"

import type {
  ComponentProps,
  CSSProperties,
  HTMLAttributes,
  MouseEvent,
  ReactElement,
  ReactNode,
  Ref,
} from "react"
import type { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"
import {
  ContextMenuCheckboxItem,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/components/ui/context-menu"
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
import type {
  ResponsiveContextMenuSurface,
  ResponsiveContextMenuPositioningProps,
} from "@/components/ui/responsive-context-menu-root"

export {
  type ResponsiveContextMenuSurface,
  type ResponsiveContextMenuOpenSource,
  type ResponsiveContextMenuMobileTriggerVisibility,
  type ResponsiveContextMenuChangeEventDetails,
  type ResponsiveContextMenuActions,
  type ResponsiveContextMenuDrawerProps,
  type ResponsiveContextMenuSheetProps,
  type ResponsiveContextMenuTransitionStatus,
  type ResponsiveContextMenuPopupState,
  type ResponsiveContextMenuTriggerState,
  type ResponsiveContextMenuPositioningProps,
  resolveContextMenuModal,
  resolveContextMenuSurface,
  resolveContextMenuFallbackSurface,
  type ResponsiveContextMenuProps,
  ResponsiveContextMenu,
  type ResponsiveContextMenuPortalProps,
  ResponsiveContextMenuPortal,
  type ResponsiveContextMenuTriggerProps,
  ResponsiveContextMenuTrigger,
  type ResponsiveContextMenuMobileTriggerProps,
  ResponsiveContextMenuMobileTrigger,
  type ResponsiveContextMenuContentProps,
  ResponsiveContextMenuContent,
} from "@/components/ui/responsive-context-menu-root"

export type ResponsiveContextMenuGroupProps = ComponentProps<"div">

export function ResponsiveContextMenuGroup({
  className,
  ...props
}: ResponsiveContextMenuGroupProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuGroup
        data-surface="context-menu"
        className={className}
        {...props}
      />
    )
  }

  return <ActionSheetGroup className={className} {...props} />
}

export interface ResponsiveContextMenuLabelProps extends ComponentProps<"div"> {
  readonly inset?: boolean | undefined
}

export function ResponsiveContextMenuLabel({
  className,
  inset,
  ...props
}: ResponsiveContextMenuLabelProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuLabel
        data-surface="context-menu"
        inset={inset}
        className={className}
        {...props}
      />
    )
  }

  return <ActionSheetLabel inset={inset} className={className} {...props} />
}

export interface ResponsiveContextMenuItemState {
  readonly disabled: boolean
}

export interface ResponsiveContextMenuSelectableItemState {
  readonly checked: boolean
  readonly disabled: boolean
}

export interface ResponsiveContextMenuSubTriggerState {
  readonly open: boolean
  readonly disabled: boolean
}

export interface ResponsiveContextMenuItemProps extends Omit<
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
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuItemState>
    | undefined
}

export function ResponsiveContextMenuItem({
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
}: ResponsiveContextMenuItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "context-menu") {
    return (
      <ContextMenuItem
        ref={elementRef}
        data-surface="context-menu"
        inset={inset}
        variant={variant}
        disabled={disabled}
        closeOnClick={closeOnClick}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick}
        className={className}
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
      disabled={disabled}
      closeOnClick={closeOnClick}
      onClick={onClick}
      className={className}
      style={style}
      render={render}
      {...props}
    />
  )
}

export interface ResponsiveContextMenuCheckboxItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly checked?: boolean | undefined
  readonly defaultChecked?: boolean | undefined
  readonly onCheckedChange?:
    | ((
        checked: boolean,
        eventDetails?:
          | ContextMenuPrimitive.CheckboxItem.ChangeEventDetails
          | MouseEvent<HTMLButtonElement>,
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
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuSelectableItemState>
    | undefined
}

export function ResponsiveContextMenuCheckboxItem({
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
}: ResponsiveContextMenuCheckboxItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "context-menu") {
    return (
      <ContextMenuCheckboxItem
        ref={elementRef}
        data-surface="context-menu"
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={onCheckedChange}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick}
        render={render}
        className={className}
        {...props}
      >
        {children}
      </ContextMenuCheckboxItem>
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
      disabled={disabled}
      onClick={onClick}
      render={render}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetCheckboxItem>
  )
}

export interface ResponsiveContextMenuRadioGroupProps extends ComponentProps<"div"> {
  readonly value?: string | undefined
  readonly defaultValue?: string | undefined
  readonly onValueChange?:
    | ((
        value: string,
        eventDetails?:
          | ContextMenuPrimitive.RadioGroup.ChangeEventDetails
          | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly disabled?: boolean | undefined
}

export function ResponsiveContextMenuRadioGroup({
  className,
  value,
  defaultValue,
  onValueChange,
  disabled,
  ...props
}: ResponsiveContextMenuRadioGroupProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuRadioGroup
        data-surface="context-menu"
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        disabled={disabled}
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
      disabled={disabled}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveContextMenuRadioItemProps extends Omit<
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
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuSelectableItemState>
    | undefined
}

export function ResponsiveContextMenuRadioItem({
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
}: ResponsiveContextMenuRadioItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "context-menu") {
    return (
      <ContextMenuRadioItem
        ref={elementRef}
        data-surface="context-menu"
        value={value}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick}
        render={render}
        className={className}
        {...props}
      >
        {children}
      </ContextMenuRadioItem>
    )
  }

  return (
    <ActionSheetRadioItem
      ref={elementRef}
      value={value}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={disabled}
      onClick={onClick}
      render={render}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetRadioItem>
  )
}

export type ResponsiveContextMenuSeparatorProps =
  ContextMenuPrimitive.Separator.Props

export function ResponsiveContextMenuSeparator({
  className,
  ...props
}: ResponsiveContextMenuSeparatorProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuSeparator
        data-surface="context-menu"
        className={className}
        {...props}
      />
    )
  }

  return <ActionSheetSeparator className={className} {...props} />
}

export type ResponsiveContextMenuShortcutProps = ComponentProps<"span">

/**
 * Keyboard shortcut hint (ADR-0003 & ADR-0006):
 * - `"context-menu"` & `"sheet"`: hidden via pure CSS `[@media(any-hover:none)]:hidden`
 *   (preventing hydration mismatches while staying visible on hybrid iPad +
 *   Magic Keyboard hardware).
 * - `"drawer"`: omitted (`null`).
 */
export function ResponsiveContextMenuShortcut({
  className,
  ...props
}: ResponsiveContextMenuShortcutProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuShortcut
        data-surface="context-menu"
        className={cn("[@media(any-hover:none)]:hidden", className)}
        {...props}
      />
    )
  }

  return <ActionSheetShortcut className={className} {...props} />
}

export interface ResponsiveContextMenuSubProps extends Omit<
  ContextMenuPrimitive.SubmenuRoot.Props,
  "onOpenChange"
> {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails?: ContextMenuPrimitive.SubmenuRoot.ChangeEventDetails,
      ) => void)
    | undefined
}

export function ResponsiveContextMenuSub({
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
}: ResponsiveContextMenuSubProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuSub
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={onOpenChange}
        closeParentOnEsc={closeParentOnEsc}
        loopFocus={loopFocus}
        highlightItemOnHover={highlightItemOnHover}
        orientation={orientation}
        disabled={disabled}
        onOpenChangeComplete={onOpenChangeComplete}
        onItemHighlighted={onItemHighlighted}
        actionsRef={actionsRef}
      >
        {children}
      </ContextMenuSub>
    )
  }

  return (
    <ActionSheetSub
      id={id}
      title={title}
      open={open}
      defaultOpen={defaultOpen}
      disabled={disabled}
      loopFocus={loopFocus}
      onOpenChange={onOpenChange}
    >
      {children}
    </ActionSheetSub>
  )
}

export interface ResponsiveContextMenuSubTriggerProps extends Omit<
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
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuSubTriggerState>
    | undefined
}

export function ResponsiveContextMenuSubTrigger({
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
}: ResponsiveContextMenuSubTriggerProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "context-menu") {
    return (
      <ContextMenuSubTrigger
        ref={elementRef}
        data-surface="context-menu"
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        onClick={onClick}
        render={render}
        className={className}
        {...props}
      >
        {children}
      </ContextMenuSubTrigger>
    )
  }

  return (
    <ActionSheetSubTrigger
      ref={elementRef}
      inset={inset}
      disabled={disabled}
      onClick={onClick}
      render={render}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSubTrigger>
  )
}

export interface ResponsiveContextMenuSubContentProps
  extends
    Omit<ComponentProps<"div">, "title" | "ref">,
    ResponsiveContextMenuPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus
}

export function ResponsiveContextMenuSubContent({
  align = "start",
  alignOffset = 4,
  side = "right",
  sideOffset = 0,
  title,
  backLabel,
  finalFocus,
  className,
  children,
  ref,
  ...props
}: ResponsiveContextMenuSubContentProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuSubContent
        ref={ref}
        data-surface="context-menu"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={finalFocus}
        className={cn("shadow-lg", className)}
        {...props}
      >
        {children}
      </ContextMenuSubContent>
    )
  }

  return (
    <ActionSheetSubContent
      ref={ref}
      title={title}
      backLabel={backLabel}
      finalFocus={finalFocus}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSubContent>
  )
}

// ---------------------------------------------------------------------------
// Opt-in Action Sheet Composition Helpers
// ---------------------------------------------------------------------------

export type ResponsiveContextMenuHeaderProps = Omit<
  ActionSheetHeaderProps,
  "surface" | "edge"
>

export function ResponsiveContextMenuHeader(
  props: ResponsiveContextMenuHeaderProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  if (state.surface === "context-menu") {
    return null
  }
  return <ActionSheetHeader {...props} />
}

export type ResponsiveContextMenuTitleProps = Omit<
  ActionSheetTitleProps,
  "surface" | "edge"
>

export function ResponsiveContextMenuTitle(
  props: ResponsiveContextMenuTitleProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  if (state.surface === "context-menu") {
    return null
  }
  return <ActionSheetTitle {...props} />
}

export type ResponsiveContextMenuDescriptionProps = Omit<
  ActionSheetDescriptionProps,
  "surface" | "edge"
>

export function ResponsiveContextMenuDescription(
  props: ResponsiveContextMenuDescriptionProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  if (state.surface === "context-menu") {
    return null
  }
  return <ActionSheetDescription {...props} />
}

export type ResponsiveContextMenuFooterProps = Omit<
  ActionSheetFooterProps,
  "surface" | "edge"
>

export function ResponsiveContextMenuFooter(
  props: ResponsiveContextMenuFooterProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  if (state.surface === "context-menu") {
    return null
  }
  return <ActionSheetFooter {...props} />
}

export type ResponsiveContextMenuCloseProps = Omit<
  ActionSheetCloseProps,
  "surface" | "edge"
>

/**
 * Dismiss button for `ResponsiveContextMenu`:
 * - `"context-menu"`: delegates to `ActionSheetClose` (`closeAll()`, `nativeButton={false}` support).
 * - `"drawer"`: delegates to host `DrawerClose`.
 * - `"sheet"`: delegates to host `SheetClose`.
 */
export function ResponsiveContextMenuClose(
  props: ResponsiveContextMenuCloseProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ActionSheetClose
        surface="context-menu"
        data-slot="responsive-context-menu-close"
        {...props}
      />
    )
  }

  return <ActionSheetClose {...props} />
}
