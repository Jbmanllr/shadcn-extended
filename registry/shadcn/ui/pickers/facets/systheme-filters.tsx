"use client"

import {
  use,
  useCallback,
  useMemo,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { cn } from "cn"
import { ListFilterIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DrawerFiltersContent } from "@/components/ui/drawer-filters-surface"
import {
  DrawerSurfaceClose,
  DrawerSurfaceDescription,
  DrawerSurfaceHeader,
  DrawerSurfaceTitle,
  DrawerSurfaceTrigger,
} from "@/components/ui/drawer-surface"
import {
  ResponsivePickerFrame,
  ResponsivePickerScrollBody,
  type PickerInitialFocusTarget,
} from "@/components/ui/responsive-picker-frame"
import {
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitFooter,
  SelectionCommitReset,
  type SelectionCommitActionButtonProps,
  type SelectionCommitFooterProps,
} from "@/components/ui/selection-commit"
import { Separator } from "@/components/ui/separator"
import {
  SysthemeFiltersContentMetaContext,
  SysthemeFiltersTitlePresenceContext,
  useSysthemeFiltersInternal,
  type SysthemeFiltersContentMetaValue,
} from "@/components/ui/systheme-filters-root"
import {
  resolveEmptyStateClassName,
  resolveOverlayShowCloseButton,
  type OverlayShowCloseButton,
  type OverlaySurfaceFinalFocus,
  type OverlaySurfaceRenderProp,
} from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import type { EdgeDirection } from "@/lib/responsive-engine"
import {
  ResponsiveFilterSliceItemProvider,
  countActiveFilters,
  countFilterSlice,
  useResponsiveFilterSlice,
  useResponsiveFiltersMeta,
  useResponsiveFiltersSelector,
  type CountActiveFiltersOptions,
  type FilterRecord,
  type ResponsiveFiltersState,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"

const LIST_FILTER_ICON = (
  <ListFilterIcon aria-hidden="true" data-icon="inline-start" />
)

const FILTERS_TRIGGER_COARSE_CLASS =
  "relative any-pointer-coarse:after:absolute any-pointer-coarse:after:top-1/2 any-pointer-coarse:after:left-1/2 any-pointer-coarse:after:size-full any-pointer-coarse:after:min-h-11 any-pointer-coarse:after:min-w-11 any-pointer-coarse:after:-translate-x-1/2 any-pointer-coarse:after:-translate-y-1/2 any-pointer-coarse:after:content-['']"

type FiltersTriggerButtonVariant = ComponentProps<typeof Button>["variant"]
type FiltersTriggerButtonSize = ComponentProps<typeof Button>["size"]

const DEFAULT_FILTERS_TRIGGER_BUTTON: ReactElement = (
  <Button type="button" variant="outline" size="lg" />
)

const FILTERS_TRIGGER_BUTTON_CACHE = new Map<string, ReactElement>([
  ["outline:lg", DEFAULT_FILTERS_TRIGGER_BUTTON],
])

function resolveEmptyStateStyle<
  TState extends object = Record<string, never>,
>(
  style:
    | CSSProperties
    | ((state: TState) => CSSProperties | undefined)
    | undefined,
): CSSProperties | undefined {
  return typeof style === "function" ? style({} as TState) : style
}

function getFiltersTriggerButton(
  variant: FiltersTriggerButtonVariant,
  size: FiltersTriggerButtonSize,
): ReactElement {
  const key = `${variant ?? ""}:${size ?? ""}`
  let element = FILTERS_TRIGGER_BUTTON_CACHE.get(key)
  if (element === undefined) {
    element = <Button type="button" variant={variant} size={size} />
    FILTERS_TRIGGER_BUTTON_CACHE.set(key, element)
  }
  return element
}

export {
  areFilterRecordsEqual,
  countActiveFilters,
  countFilterSlice,
  createFacetItems,
  groupFacetOptions,
  useResponsiveFilterSlice,
  useResponsiveFilters,
  type CountActiveFiltersOptions,
  type FacetGroup,
  type FacetItemCollection,
  type FacetOption,
  type FilterRecord,
  type FilterSliceConstraint,
  type ResponsiveFiltersContextValue,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"

export {
  type SysthemeFiltersChangeEventDetails,
  type SysthemeFiltersActions,
  type SysthemeFiltersDrawerProps,
  type SysthemeFiltersSheetProps,
  type SysthemeFiltersSheetSurfaceAdapter,
  type SysthemeFiltersSheetSurfaceContentProps,
  type SysthemeFiltersSheetSurfaceRootProps,
  type SysthemeFiltersProps,
  SysthemeFilters,
} from "@/components/ui/systheme-filters-root"

export interface SysthemeFiltersCountProps extends Omit<
  ComponentProps<typeof Badge>,
  "className" | "children"
> {
  /**
   * - `"committed"` (default): reads committed filter values so page triggers
   *   never flicker before `Apply`.
   * - `"draft"`: reads live Staged Draft counts (e.g. `Apply (N)` inside the hub).
   */
  readonly scope?: "committed" | "draft" | undefined
  /** Optional override for counting `"values"` vs `"facets"`. */
  readonly mode?: CountActiveFiltersOptions["mode"] | undefined
  /** Hide badge when active count is `0`. Defaults to `true`. */
  readonly hideWhenZero?: boolean | undefined
  /** Optional i18n-safe formatter for the active count. */
  readonly format?: ((count: number) => ReactNode) | undefined
  readonly className?: string | undefined
}

export function SysthemeFiltersCount({
  scope = "committed",
  mode,
  hideWhenZero = true,
  format,
  variant = "secondary",
  className,
  ...props
}: SysthemeFiltersCountProps) {
  const { emptyFilters } = useResponsiveFiltersMeta()
  const selectCount = useCallback(
    (state: ResponsiveFiltersState): number => {
      if (mode !== undefined) {
        return countActiveFilters(
          scope === "draft" ? state.value : state.committedValue,
          { mode, emptyValue: emptyFilters },
        )
      }
      return scope === "draft" ? state.activeCount : state.committedActiveCount
    },
    [emptyFilters, mode, scope],
  )

  const count = useResponsiveFiltersSelector(selectCount)

  if (hideWhenZero && count === 0) {
    return null
  }

  return (
    <Badge
      variant={variant}
      data-filters-part="count"
      data-scope={scope}
      className={cn("tabular-nums", className)}
      {...props}
    >
      {format ? (
        format(count)
      ) : (
        <>
          {count}
          <span className="sr-only"> active filters</span>
        </>
      )}
    </Badge>
  )
}

export interface SysthemeFiltersTriggerProps extends Omit<
  ComponentProps<typeof Button>,
  "className" | "render" | "nativeButton"
> {
  /** Default button label when `children` is omitted. Defaults to `"Filters"`. */
  readonly label?: ReactNode | undefined
  readonly render?: DrawerPrimitive.Trigger.Props["render"]
  readonly nativeButton?: boolean | undefined
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

interface TriggerSnapshot {
  readonly surface: ResponsiveFiltersSurface
  readonly edge: EdgeDirection | undefined
  readonly committedActiveCount: number
}

function areTriggerSnapshotsEqual(
  a: TriggerSnapshot,
  b: TriggerSnapshot,
): boolean {
  return (
    a.surface === b.surface &&
    a.edge === b.edge &&
    a.committedActiveCount === b.committedActiveCount
  )
}

function selectTriggerSnapshot(state: ResponsiveFiltersState): TriggerSnapshot {
  return {
    surface: state.surface,
    edge: state.edge,
    committedActiveCount: state.committedActiveCount,
  }
}

export function SysthemeFiltersTrigger({
  variant = "outline",
  size = "lg",
  label = "Filters",
  render,
  nativeButton,
  disabled,
  className,
  style,
  children,
  onClick,
  ref,
  ...props
}: SysthemeFiltersTriggerProps) {
  const { surface, edge, committedActiveCount } = useResponsiveFiltersSelector(
    selectTriggerSnapshot,
    areTriggerSnapshotsEqual,
  )
  const internal = useSysthemeFiltersInternal()
  const { ref: overlayTriggerRef, onClick: overlayOnClick } =
    internal.getTriggerProps()
  const mergedTriggerRef = useMergedRefs<HTMLButtonElement>(
    overlayTriggerRef,
    ref,
  )

  if (surface === "bar") {
    return null
  }

  type TriggerClickEvent = Parameters<
    NonNullable<SysthemeFiltersTriggerProps["onClick"]>
  >[0]

  const handleDrawerClick = (event: TriggerClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      overlayOnClick(event)
    }
  }

  const handleSheetClick = (event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event as TriggerClickEvent)
    if (!event.defaultPrevented) {
      overlayOnClick(event)
    }
  }

  const content = children ?? (
    <>
      {LIST_FILTER_ICON}
      <span>{label}</span>
      <SysthemeFiltersCount scope="committed" />
    </>
  )

  const isCustomRender = render !== undefined
  const buttonRenderElement = isCustomRender
    ? render
    : getFiltersTriggerButton(variant, size)
  const triggerClassName = isCustomRender
    ? className
    : cn(FILTERS_TRIGGER_COARSE_CLASS, className)
  const triggerDataAttrs = {
    ...(!isCustomRender ? { "data-slot": "systheme-filters-trigger" } : {}),
    "data-filters-part": "trigger",
    "data-active": committedActiveCount > 0 ? "" : undefined,
  } as const

  const SheetTrigger =
    surface === "sheet" && internal.sheetSurface !== undefined
      ? internal.sheetSurface.Trigger
      : null

  if (SheetTrigger !== null) {
    const resolvedStyle = resolveEmptyStateStyle(style)
    return (
      <SheetTrigger
        ref={mergedTriggerRef}
        edge={edge}
        render={buttonRenderElement as OverlaySurfaceRenderProp}
        nativeButton={nativeButton}
        disabled={disabled}
        onClick={handleSheetClick}
        {...triggerDataAttrs}
        className={triggerClassName}
        {...props}
        {...(resolvedStyle !== undefined ? { style: resolvedStyle } : {})}
      >
        {content}
      </SheetTrigger>
    )
  }

  return (
    <DrawerSurfaceTrigger
      ref={mergedTriggerRef}
      edge={edge}
      render={buttonRenderElement}
      nativeButton={nativeButton}
      disabled={disabled}
      onClick={handleDrawerClick}
      style={style}
      {...triggerDataAttrs}
      className={triggerClassName}
      {...props}
    >
      {content}
    </DrawerSurfaceTrigger>
  )
}

export interface SysthemeFiltersContentProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly showCloseButton?:
    OverlayShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly initialFocus?: DialogPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: OverlaySurfaceFinalFocus | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

interface ContentSnapshot {
  readonly surface: ResponsiveFiltersSurface
  readonly edge: EdgeDirection | undefined
  readonly open: boolean
  readonly mode: ResponsiveFiltersState["mode"]
}

function areContentSnapshotsEqual(
  a: ContentSnapshot,
  b: ContentSnapshot,
): boolean {
  return (
    a.surface === b.surface &&
    a.edge === b.edge &&
    a.open === b.open &&
    a.mode === b.mode
  )
}

function selectContentSnapshot(state: ResponsiveFiltersState): ContentSnapshot {
  return {
    surface: state.surface,
    edge: state.edge,
    open: state.open,
    mode: state.mode,
  }
}

export function SysthemeFiltersContent({
  showCloseButton,
  closeIcon,
  initialFocus,
  finalFocus,
  className,
  innerClassName,
  children,
  ref,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: SysthemeFiltersContentProps) {
  const {
    surface,
    edge: stateEdge,
    open,
    mode,
  } = useResponsiveFiltersSelector(
    selectContentSnapshot,
    areContentSnapshotsEqual,
  )
  const internal = useSysthemeFiltersInternal()
  const hasTitle = use(SysthemeFiltersTitlePresenceContext)

  const resolvedShowCloseButton =
    surface === "bar"
      ? false
      : resolveOverlayShowCloseButton(showCloseButton, surface)

  const contentMeta = useMemo<SysthemeFiltersContentMetaValue>(
    () => ({ showCloseButton: resolvedShowCloseButton }),
    [resolvedShowCloseButton],
  )

  const { ref: overlayContentRef, ...contentOverlayProps } =
    internal.getContentProps({ finalFocus })
  const mergedContentRef = useMergedRefs<HTMLDivElement>(overlayContentRef, ref)

  const fallbackAriaLabel =
    ariaLabelProp ??
    (ariaLabelledByProp !== undefined || (surface !== "bar" && hasTitle)
      ? undefined
      : "Filters")
  const contentAriaProps = {
    ...(fallbackAriaLabel !== undefined
      ? { "aria-label": fallbackAriaLabel }
      : {}),
    ...(ariaLabelledByProp !== undefined
      ? { "aria-labelledby": ariaLabelledByProp }
      : {}),
  }

  if (surface === "bar") {
    return (
      <SysthemeFiltersContentMetaContext value={contentMeta}>
        <div
          ref={ref}
          role="group"
          {...contentAriaProps}
          data-slot="systheme-filters-content"
          data-filters-content=""
          data-surface="bar"
          data-mode={mode}
          className={cn("flex flex-wrap items-center gap-2", className)}
          {...props}
        >
          {children}
        </div>
      </SysthemeFiltersContentMetaContext>
    )
  }

  const SheetContent =
    surface === "sheet" && internal.sheetSurface !== undefined
      ? internal.sheetSurface.Content
      : null

  if (SheetContent !== null) {
    const edge: EdgeDirection = stateEdge ?? "right"
    return (
      <SysthemeFiltersContentMetaContext value={contentMeta}>
        <SheetContent
          ref={mergedContentRef}
          edge={edge}
          modal={internal.modal}
          open={open}
          mode={mode}
          showCloseButton={resolvedShowCloseButton}
          closeIcon={closeIcon}
          initialFocus={initialFocus as OverlaySurfaceFinalFocus | undefined}
          getDismissTriggerElement={internal.getDismissTriggerElement}
          innerClassName={innerClassName}
          {...contentOverlayProps}
          {...contentAriaProps}
          className={className}
          {...props}
        >
          {children}
        </SheetContent>
      </SysthemeFiltersContentMetaContext>
    )
  }

  const edge: EdgeDirection = stateEdge ?? "bottom"
  return (
    <SysthemeFiltersContentMetaContext value={contentMeta}>
      <DrawerFiltersContent
        ref={mergedContentRef}
        edge={edge}
        open={open}
        mode={mode}
        showCloseButton={resolvedShowCloseButton}
        closeIcon={closeIcon}
        initialFocus={initialFocus}
        innerClassName={innerClassName}
        {...contentOverlayProps}
        {...contentAriaProps}
        className={className}
        {...props}
      >
        {children}
      </DrawerFiltersContent>
    </SysthemeFiltersContentMetaContext>
  )
}

interface SurfaceEdgeSnapshot {
  readonly surface: ResponsiveFiltersSurface
  readonly edge: EdgeDirection | undefined
}

function areSurfaceEdgeSnapshotsEqual(
  a: SurfaceEdgeSnapshot,
  b: SurfaceEdgeSnapshot,
): boolean {
  return a.surface === b.surface && a.edge === b.edge
}

function selectSurfaceEdge(state: ResponsiveFiltersState): SurfaceEdgeSnapshot {
  return {
    surface: state.surface,
    edge: state.edge,
  }
}

function selectSurface(
  state: ResponsiveFiltersState,
): ResponsiveFiltersSurface {
  return state.surface
}

export type SysthemeFiltersHeaderProps = ComponentProps<"div">

export function SysthemeFiltersHeader({
  className,
  ...props
}: SysthemeFiltersHeaderProps) {
  const { surface, edge } = useResponsiveFiltersSelector(
    selectSurfaceEdge,
    areSurfaceEdgeSnapshotsEqual,
  )
  const internal = useSysthemeFiltersInternal()
  const contentMeta = use(SysthemeFiltersContentMetaContext)

  if (surface === "bar") {
    return null
  }

  const SheetHeader =
    surface === "sheet" && internal.sheetSurface !== undefined
      ? internal.sheetSurface.Header
      : null

  if (SheetHeader !== null) {
    return (
      <SheetHeader
        edge={edge}
        clearCloseButton={contentMeta.showCloseButton}
        data-filters-part="header"
        className={cn("border-b border-border", className)}
        {...props}
      />
    )
  }

  return (
    <DrawerSurfaceHeader
      edge={edge}
      clearCloseButton={contentMeta.showCloseButton}
      data-filters-part="header"
      className={cn(
        "border-b border-border pb-3 group-data-[swipe-axis=y]/drawer-popup:text-start",
        className,
      )}
      {...props}
    />
  )
}

export type SysthemeFiltersTitleProps = DialogPrimitive.Title.Props

export function SysthemeFiltersTitle({
  id: idProp,
  render,
  ref,
  className,
  style,
  ...props
}: SysthemeFiltersTitleProps) {
  const { surface, edge } = useResponsiveFiltersSelector(
    selectSurfaceEdge,
    areSurfaceEdgeSnapshotsEqual,
  )
  const internal = useSysthemeFiltersInternal()
  const { registerTitle } = internal
  const isBar = surface === "bar"
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({
    render,
    id: idProp,
    ref,
    ready: !isBar,
  })

  useIsomorphicLayoutEffect(() => {
    if (isBar) {
      return
    }
    return registerTitle(syncedId)
  }, [isBar, registerTitle, syncedId])

  if (isBar) {
    return null
  }

  const SheetTitle =
    surface === "sheet" && internal.sheetSurface !== undefined
      ? internal.sheetSurface.Title
      : null

  if (SheetTitle !== null) {
    const resolvedClassName = resolveEmptyStateClassName(className)
    const resolvedStyle = resolveEmptyStateStyle(style)
    return (
      <SheetTitle
        edge={edge}
        ref={mergedRef}
        id={fallbackId}
        render={render as OverlaySurfaceRenderProp | undefined}
        data-filters-part="title"
        {...props}
        {...(resolvedClassName !== undefined
          ? { className: resolvedClassName }
          : {})}
        {...(resolvedStyle !== undefined ? { style: resolvedStyle } : {})}
      />
    )
  }

  return (
    <DrawerSurfaceTitle
      edge={edge}
      ref={mergedRef}
      id={fallbackId}
      render={render}
      data-filters-part="title"
      className={className}
      style={style}
      {...props}
    />
  )
}

export type SysthemeFiltersDescriptionProps = DialogPrimitive.Description.Props

export function SysthemeFiltersDescription({
  className,
  style,
  render,
  ...props
}: SysthemeFiltersDescriptionProps) {
  const { surface, edge } = useResponsiveFiltersSelector(
    selectSurfaceEdge,
    areSurfaceEdgeSnapshotsEqual,
  )
  const internal = useSysthemeFiltersInternal()

  if (surface === "bar") {
    return null
  }

  const SheetDescription =
    surface === "sheet" && internal.sheetSurface !== undefined
      ? internal.sheetSurface.Description
      : null

  if (SheetDescription !== null) {
    const resolvedClassName = resolveEmptyStateClassName(className)
    const resolvedStyle = resolveEmptyStateStyle(style)
    return (
      <SheetDescription
        edge={edge}
        render={render as OverlaySurfaceRenderProp | undefined}
        data-filters-part="description"
        {...props}
        {...(resolvedClassName !== undefined
          ? { className: resolvedClassName }
          : {})}
        {...(resolvedStyle !== undefined ? { style: resolvedStyle } : {})}
      />
    )
  }

  return (
    <DrawerSurfaceDescription
      edge={edge}
      render={render}
      data-filters-part="description"
      className={className}
      style={style}
      {...props}
    />
  )
}

export type SysthemeFiltersCloseProps = DialogPrimitive.Close.Props

export function SysthemeFiltersClose({
  className,
  style,
  render,
  ...props
}: SysthemeFiltersCloseProps) {
  const { surface, edge } = useResponsiveFiltersSelector(
    selectSurfaceEdge,
    areSurfaceEdgeSnapshotsEqual,
  )
  const internal = useSysthemeFiltersInternal()

  if (surface === "bar") {
    return null
  }

  const SheetClose =
    surface === "sheet" && internal.sheetSurface !== undefined
      ? internal.sheetSurface.Close
      : null

  if (SheetClose !== null) {
    const resolvedClassName = resolveEmptyStateClassName(className)
    const resolvedStyle = resolveEmptyStateStyle(style)
    return (
      <SheetClose
        edge={edge}
        render={render as OverlaySurfaceRenderProp | undefined}
        data-filters-part="close"
        {...props}
        {...(resolvedClassName !== undefined
          ? { className: resolvedClassName }
          : {})}
        {...(resolvedStyle !== undefined ? { style: resolvedStyle } : {})}
      />
    )
  }

  return (
    <DrawerSurfaceClose
      edge={edge}
      render={render}
      data-filters-part="close"
      className={className}
      style={style}
      {...props}
    />
  )
}

export interface SysthemeFiltersListProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly className?: string | undefined
}

export function SysthemeFiltersList({
  className,
  ...props
}: SysthemeFiltersListProps) {
  const surface = useResponsiveFiltersSelector(selectSurface)

  if (surface === "bar") {
    return (
      <div
        data-slot="systheme-filters-list"
        data-surface="bar"
        className={cn("flex flex-wrap items-center gap-2", className)}
        {...props}
      />
    )
  }

  return (
    <ResponsivePickerScrollBody
      data-slot="systheme-filters-list"
      data-surface={surface}
      className={cn(
        "flex flex-col divide-y divide-border px-2 py-1",
        className,
      )}
      {...props}
    />
  )
}

export interface SysthemeFiltersItemProps<
  TFilters extends FilterRecord = FilterRecord,
  K extends Extract<keyof TFilters, string> = Extract<keyof TFilters, string>,
> {
  /** Filter slice key matching a property in the enclosing `SysthemeFilters` value record. */
  readonly name: K
  /** Display title rendered on the mobile hub row and nested sub-panel header. */
  readonly title: ReactNode
  /** Optional leading icon rendered on the mobile hub row. */
  readonly icon?: ReactNode | undefined
  /** Optional empty value applied when facet-local Clear runs. */
  readonly emptyValue?: TFilters[K] | undefined
  /** Optional active count override (defaults to `countFilterSlice(sliceValue)`). */
  readonly activeCount?: number | undefined
  /** Optional summary preview rendered below the title on mobile hub rows. */
  readonly summary?: ReactNode | ((value: TFilters[K]) => ReactNode) | undefined
  /** Focus target for touch-safe `initialFocus` when drilling into this facet. */
  readonly initialFocusTargetRef?: PickerInitialFocusTarget | undefined
  /** Optional distinct inline control rendered on `"bar"` (defaults to `children`). */
  readonly barContent?: ReactNode | undefined
  readonly className?: string | undefined
  readonly children: ReactNode
}

function AdaptedResponsiveFiltersItem<
  TFilters extends FilterRecord = FilterRecord,
  K extends Extract<keyof TFilters, string> = Extract<keyof TFilters, string>,
>({
  surface,
  edge,
  name,
  title,
  icon,
  emptyValue,
  activeCount: activeCountProp,
  summary,
  initialFocusTargetRef,
  className,
  children,
}: Omit<SysthemeFiltersItemProps<TFilters, K>, "barContent"> & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
}) {
  const { HubFacetShell } = useResponsiveFiltersMeta<TFilters>()
  const sliceOptions = useMemo(
    () => (emptyValue !== undefined ? { emptyValue } : undefined),
    [emptyValue],
  )
  const slice = useResponsiveFilterSlice<TFilters, K>(name, sliceOptions)
  const sliceValue = slice.state.value
  const resolvedCount =
    activeCountProp ?? (slice.state.isEmpty ? 0 : countFilterSlice(sliceValue))
  const resolvedSummary =
    typeof summary === "function" ? summary(sliceValue) : summary

  return (
    <ResponsiveFilterSliceItemProvider<TFilters[K], K>
      name={name}
      emptyValue={emptyValue}
    >
      <HubFacetShell
        name={name}
        title={title}
        icon={icon}
        activeCount={resolvedCount}
        summary={resolvedSummary}
        canClear={slice.state.canClear}
        onClear={slice.actions.clear}
        initialFocusTargetRef={initialFocusTargetRef}
      >
        <ResponsivePickerFrame
          surface={surface}
          edge={edge}
          data-slot="systheme-filters-item-frame"
        >
          <ResponsivePickerScrollBody
            data-slot="systheme-filters-item-body"
            className={cn("p-4", className)}
          >
            {children}
          </ResponsivePickerScrollBody>
        </ResponsivePickerFrame>
      </HubFacetShell>
    </ResponsiveFilterSliceItemProvider>
  )
}

export function SysthemeFiltersItem<
  TFilters extends FilterRecord = FilterRecord,
  K extends Extract<keyof TFilters, string> = Extract<keyof TFilters, string>,
>({
  name,
  title,
  icon,
  emptyValue,
  activeCount: activeCountProp,
  summary,
  initialFocusTargetRef,
  barContent,
  className,
  children,
}: SysthemeFiltersItemProps<TFilters, K>) {
  const { surface, edge } = useResponsiveFiltersSelector(
    selectSurfaceEdge,
    areSurfaceEdgeSnapshotsEqual,
  )

  if (surface === "bar") {
    return (
      <ResponsiveFilterSliceItemProvider<TFilters[K], K>
        name={name}
        emptyValue={emptyValue}
      >
        <div
          data-slot="systheme-filters-item"
          data-surface="bar"
          data-facet={name}
          className={cn("inline-flex items-center", className)}
        >
          {barContent ?? children}
        </div>
      </ResponsiveFilterSliceItemProvider>
    )
  }

  return (
    <AdaptedResponsiveFiltersItem<TFilters, K>
      surface={surface}
      edge={edge}
      name={name}
      title={title}
      icon={icon}
      emptyValue={emptyValue}
      activeCount={activeCountProp}
      summary={summary}
      initialFocusTargetRef={initialFocusTargetRef}
      className={className}
    >
      {children}
    </AdaptedResponsiveFiltersItem>
  )
}

export interface SysthemeFiltersSeparatorProps extends Omit<
  ComponentProps<typeof Separator>,
  "className"
> {
  readonly className?: string | undefined
}

export function SysthemeFiltersSeparator({
  orientation,
  className,
  ...props
}: SysthemeFiltersSeparatorProps) {
  const surface = useResponsiveFiltersSelector(selectSurface)
  const resolvedOrientation =
    orientation ?? (surface === "bar" ? "vertical" : "horizontal")

  return (
    <Separator
      orientation={resolvedOrientation}
      data-filters-part="separator"
      data-surface={surface}
      className={cn(
        surface === "bar" ? "mx-1 h-5 data-vertical:self-center" : "my-1",
        className,
      )}
      {...props}
    />
  )
}

export type SysthemeFiltersFooterProps = SelectionCommitFooterProps

export function SysthemeFiltersFooter({
  visibility = "staged",
  className,
  ...props
}: SysthemeFiltersFooterProps) {
  return (
    <SelectionCommitFooter
      data-slot="systheme-filters-footer"
      visibility={visibility}
      className={cn(
        "data-[surface=native]:border-t-0 data-[surface=native]:bg-transparent data-[surface=native]:p-0",
        className,
      )}
      {...props}
    />
  )
}

/** Props for `<SysthemeFiltersApply>`. */
export type SysthemeFiltersApplyProps = SelectionCommitActionButtonProps

export function SysthemeFiltersApply(props: SysthemeFiltersApplyProps) {
  return <SelectionCommitApply data-slot="systheme-filters-apply" {...props} />
}

/** Props for `<SysthemeFiltersClear>`. */
export type SysthemeFiltersClearProps = SelectionCommitActionButtonProps

export function SysthemeFiltersClear(props: SysthemeFiltersClearProps) {
  return <SelectionCommitClear data-slot="systheme-filters-clear" {...props} />
}

/** Props for `<SysthemeFiltersReset>`. */
export type SysthemeFiltersResetProps = SelectionCommitActionButtonProps

export function SysthemeFiltersReset(props: SysthemeFiltersResetProps) {
  return <SelectionCommitReset data-slot="systheme-filters-reset" {...props} />
}

/** Props for `<SysthemeFiltersCancel>`. */
export type SysthemeFiltersCancelProps = SelectionCommitActionButtonProps

export function SysthemeFiltersCancel(props: SysthemeFiltersCancelProps) {
  return (
    <SelectionCommitCancel data-slot="systheme-filters-cancel" {...props} />
  )
}
