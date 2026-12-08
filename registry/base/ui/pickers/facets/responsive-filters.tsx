"use client"

import {
  use,
  useCallback,
  useMemo,
  type ComponentProps,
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
import { DrilldownProvider } from "@/components/ui/responsive-drilldown"
import {
  ResponsiveFiltersContentMetaContext,
  ResponsiveFiltersTitlePresenceContext,
  useResponsiveFiltersInternal,
  type ResponsiveFiltersContentMetaValue,
} from "@/components/ui/responsive-filters-root"
import {
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveDrawerContentShell,
  ResponsiveSheetContentShell,
  resolveOverlayShowCloseButton,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayActions,
  useSyncedRenderElementId,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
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
  type ResponsiveFiltersChangeEventDetails,
  type ResponsiveFiltersActions,
  type ResponsiveFiltersDrawerProps,
  type ResponsiveFiltersSheetProps,
  type ResponsiveFiltersProps,
  ResponsiveFilters,
} from "@/components/ui/responsive-filters-root"

export interface ResponsiveFiltersCountProps extends Omit<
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

export function ResponsiveFiltersCount({
  scope = "committed",
  mode,
  hideWhenZero = true,
  format,
  variant = "secondary",
  className,
  ...props
}: ResponsiveFiltersCountProps) {
  const selectCount = useCallback(
    (state: ResponsiveFiltersState): number => {
      if (mode !== undefined) {
        return countActiveFilters(
          scope === "draft" ? state.value : state.committedValue,
          { mode },
        )
      }
      return scope === "draft" ? state.activeCount : state.committedActiveCount
    },
    [mode, scope],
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

export interface ResponsiveFiltersTriggerProps extends Omit<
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

export function ResponsiveFiltersTrigger({
  variant = "outline",
  size = "lg",
  label = "Filters",
  render,
  nativeButton,
  disabled,
  className,
  children,
  ref,
  ...props
}: ResponsiveFiltersTriggerProps) {
  const { surface, edge, committedActiveCount } = useResponsiveFiltersSelector(
    selectTriggerSnapshot,
    areTriggerSnapshotsEqual,
  )
  const { actions: overlayActions } = useResponsiveOverlayActions()
  const { setTriggerElement } = overlayActions

  const mergedTriggerRef = useMergedRefs<HTMLButtonElement>(
    setTriggerElement,
    ref,
  )

  if (surface === "bar") {
    return null
  }

  const content = children ?? (
    <>
      {LIST_FILTER_ICON}
      <span>{label}</span>
      <ResponsiveFiltersCount scope="committed" />
    </>
  )

  const sharedDataAttrs = {
    "data-filters-part": "trigger",
    "data-active": committedActiveCount > 0 ? "" : undefined,
  } as const

  if (render !== undefined) {
    return (
      <ResponsiveAdaptedOverlayTrigger
        ref={mergedTriggerRef}
        surface={surface}
        edge={edge}
        render={render}
        nativeButton={nativeButton}
        disabled={disabled}
        {...sharedDataAttrs}
        className={className}
        {...props}
      >
        {content}
      </ResponsiveAdaptedOverlayTrigger>
    )
  }

  const buttonRenderElement = getFiltersTriggerButton(variant, size)

  return (
    <ResponsiveAdaptedOverlayTrigger
      ref={mergedTriggerRef}
      surface={surface}
      edge={edge}
      disabled={disabled}
      nativeButton={nativeButton}
      data-slot="responsive-filters-trigger"
      {...sharedDataAttrs}
      className={cn(FILTERS_TRIGGER_COARSE_CLASS, className)}
      render={buttonRenderElement}
      {...props}
    >
      {content}
    </ResponsiveAdaptedOverlayTrigger>
  )
}

export interface ResponsiveFiltersContentProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly showCloseButton?:
    ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly initialFocus?: DialogPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

interface ContentSnapshot {
  readonly surface: ResponsiveFiltersSurface
  readonly edge: EdgeDirection | undefined
  readonly open: boolean
  readonly mode: ResponsiveFiltersState["mode"]
  readonly activeFacet: string | null
}

function areContentSnapshotsEqual(
  a: ContentSnapshot,
  b: ContentSnapshot,
): boolean {
  return (
    a.surface === b.surface &&
    a.edge === b.edge &&
    a.open === b.open &&
    a.mode === b.mode &&
    a.activeFacet === b.activeFacet
  )
}

function selectContentSnapshot(state: ResponsiveFiltersState): ContentSnapshot {
  return {
    surface: state.surface,
    edge: state.edge,
    open: state.open,
    mode: state.mode,
    activeFacet: state.activeFacet,
  }
}

export function ResponsiveFiltersContent({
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
}: ResponsiveFiltersContentProps) {
  const {
    surface,
    edge: stateEdge,
    open,
    mode,
    activeFacet,
  } = useResponsiveFiltersSelector(
    selectContentSnapshot,
    areContentSnapshotsEqual,
  )
  const internal = useResponsiveFiltersInternal()
  const hasTitle = use(ResponsiveFiltersTitlePresenceContext)
  const overlayContext = useResponsiveOverlay<ResponsiveFiltersSurface>()

  const resolvedShowCloseButton =
    surface === "bar"
      ? false
      : resolveOverlayShowCloseButton(showCloseButton, surface)

  const contentMeta = useMemo<ResponsiveFiltersContentMetaValue>(
    () => ({ showCloseButton: resolvedShowCloseButton }),
    [resolvedShowCloseButton],
  )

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
      <ResponsiveFiltersContentMetaContext value={contentMeta}>
        <div
          ref={ref}
          role="group"
          {...contentAriaProps}
          data-slot="responsive-filters-content"
          data-filters-content=""
          data-surface="bar"
          data-mode={mode}
          className={cn("flex flex-wrap items-center gap-2", className)}
          {...props}
        >
          {children}
        </div>
      </ResponsiveFiltersContentMetaContext>
    )
  }

  if (surface === "drawer") {
    const edge: EdgeDirection = stateEdge ?? "bottom"
    return (
      <ResponsiveFiltersContentMetaContext value={contentMeta}>
        <ResponsiveDrawerContentShell
          ref={ref}
          edge={edge}
          showCloseButton={resolvedShowCloseButton}
          closeIcon={closeIcon}
          open={open}
          initialFocus={initialFocus}
          finalFocus={finalFocus}
          componentName="ResponsiveFilters"
          warnMissingAccessibleName={false}
          innerDataSlot="responsive-filters-inner"
          innerClassName={innerClassName}
          {...contentAriaProps}
          data-filters-content=""
          data-mode={mode}
          className={cn("gap-0 overflow-hidden p-0", className)}
          {...props}
        >
          <ResponsivePickerFrame
            surface="drawer"
            edge={edge}
            data-slot="responsive-filters-frame"
            // overflow-y-auto: fallback scroll when no ResponsiveFiltersList mounts; child sections supply px-2/p-4
            className="[&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto"
          >
            {children}
          </ResponsivePickerFrame>
        </ResponsiveDrawerContentShell>
      </ResponsiveFiltersContentMetaContext>
    )
  }

  const edge: EdgeDirection = stateEdge ?? "right"
  return (
    <ResponsiveFiltersContentMetaContext value={contentMeta}>
      <ResponsiveSheetContentShell
        ref={ref}
        edge={edge}
        modal={overlayContext.state.modal}
        showCloseButton={resolvedShowCloseButton}
        closeIcon={closeIcon}
        open={open}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        componentName="ResponsiveFilters"
        warnMissingAccessibleName={false}
        innerDataSlot="responsive-filters-inner"
        innerClassName={innerClassName}
        {...contentAriaProps}
        data-filters-content=""
        data-mode={mode}
        className={cn("gap-0 overflow-hidden p-0", className)}
        {...props}
      >
        <DrilldownProvider
          controlledSectionId={activeFacet}
          onRootSectionChange={internal.handleSheetRootSectionChange}
          controller={internal.drilldownController}
          className="min-h-0 flex-1"
        >
          <ResponsivePickerFrame
            surface="sheet"
            edge={edge}
            data-slot="responsive-filters-frame"
            // overflow-y-auto: fallback scroll when no ResponsiveFiltersList mounts; child sections supply px-2/p-4
            className="[&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto"
          >
            {children}
          </ResponsivePickerFrame>
        </DrilldownProvider>
      </ResponsiveSheetContentShell>
    </ResponsiveFiltersContentMetaContext>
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

export type ResponsiveFiltersHeaderProps = ComponentProps<"div">

export function ResponsiveFiltersHeader({
  className,
  ...props
}: ResponsiveFiltersHeaderProps) {
  const { surface, edge } = useResponsiveFiltersSelector(
    selectSurfaceEdge,
    areSurfaceEdgeSnapshotsEqual,
  )
  const contentMeta = use(ResponsiveFiltersContentMetaContext)

  if (surface === "bar") {
    return null
  }

  return (
    <ResponsiveAdaptedOverlayHeader
      surface={surface}
      edge={edge}
      clearCloseButton={contentMeta.showCloseButton}
      data-filters-part="header"
      className={cn(
        "border-b border-border",
        surface === "drawer" &&
          "pb-3 group-data-[swipe-axis=y]/drawer-popup:text-start",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveFiltersTitleProps = DialogPrimitive.Title.Props

export function ResponsiveFiltersTitle({
  id: idProp,
  render,
  ref,
  className,
  ...props
}: ResponsiveFiltersTitleProps) {
  const { surface, edge } = useResponsiveFiltersSelector(
    selectSurfaceEdge,
    areSurfaceEdgeSnapshotsEqual,
  )
  const { registerTitle } = useResponsiveFiltersInternal()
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

  return (
    <ResponsiveAdaptedOverlayTitle
      surface={surface}
      edge={edge}
      ref={mergedRef}
      id={fallbackId}
      render={render}
      data-filters-part="title"
      className={className}
      {...props}
    />
  )
}

export type ResponsiveFiltersDescriptionProps =
  DialogPrimitive.Description.Props

export function ResponsiveFiltersDescription({
  className,
  ...props
}: ResponsiveFiltersDescriptionProps) {
  const { surface, edge } = useResponsiveFiltersSelector(
    selectSurfaceEdge,
    areSurfaceEdgeSnapshotsEqual,
  )

  if (surface === "bar") {
    return null
  }

  return (
    <ResponsiveAdaptedOverlayDescription
      surface={surface}
      edge={edge}
      data-filters-part="description"
      className={className}
      {...props}
    />
  )
}

export type ResponsiveFiltersCloseProps = DialogPrimitive.Close.Props

export function ResponsiveFiltersClose(props: ResponsiveFiltersCloseProps) {
  const { surface, edge } = useResponsiveFiltersSelector(
    selectSurfaceEdge,
    areSurfaceEdgeSnapshotsEqual,
  )

  if (surface === "bar") {
    return null
  }

  return (
    <ResponsiveAdaptedOverlayClose
      surface={surface}
      edge={edge}
      data-filters-part="close"
      {...props}
    />
  )
}

export interface ResponsiveFiltersListProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveFiltersList({
  className,
  ...props
}: ResponsiveFiltersListProps) {
  const surface = useResponsiveFiltersSelector(selectSurface)

  if (surface === "bar") {
    return (
      <div
        data-slot="responsive-filters-list"
        data-surface="bar"
        className={cn("flex flex-wrap items-center gap-2", className)}
        {...props}
      />
    )
  }

  return (
    <ResponsivePickerScrollBody
      data-slot="responsive-filters-list"
      data-surface={surface}
      className={cn(
        "flex flex-col divide-y divide-border px-2 py-1",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveFiltersItemProps<
  TFilters extends FilterRecord = FilterRecord,
  K extends Extract<keyof TFilters, string> = Extract<keyof TFilters, string>,
> {
  /** Filter slice key matching a property in the enclosing `ResponsiveFilters` value record. */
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
}: Omit<ResponsiveFiltersItemProps<TFilters, K>, "barContent"> & {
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
  const resolvedCount = activeCountProp ?? countFilterSlice(sliceValue)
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
          data-slot="responsive-filters-item-frame"
        >
          <ResponsivePickerScrollBody
            data-slot="responsive-filters-item-body"
            className={cn("p-4", className)}
          >
            {children}
          </ResponsivePickerScrollBody>
        </ResponsivePickerFrame>
      </HubFacetShell>
    </ResponsiveFilterSliceItemProvider>
  )
}

export function ResponsiveFiltersItem<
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
}: ResponsiveFiltersItemProps<TFilters, K>) {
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
          data-slot="responsive-filters-item"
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

export interface ResponsiveFiltersSeparatorProps extends Omit<
  ComponentProps<typeof Separator>,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveFiltersSeparator({
  orientation,
  className,
  ...props
}: ResponsiveFiltersSeparatorProps) {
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

export type ResponsiveFiltersFooterProps = SelectionCommitFooterProps

export function ResponsiveFiltersFooter({
  visibility = "staged",
  className,
  ...props
}: ResponsiveFiltersFooterProps) {
  return (
    <SelectionCommitFooter
      data-slot="responsive-filters-footer"
      visibility={visibility}
      className={cn(
        "data-[surface=native]:border-t-0 data-[surface=native]:bg-transparent data-[surface=native]:p-0",
        className,
      )}
      {...props}
    />
  )
}

/** Props for `<ResponsiveFiltersApply>`. */
export type ResponsiveFiltersApplyProps = SelectionCommitActionButtonProps

export function ResponsiveFiltersApply(props: ResponsiveFiltersApplyProps) {
  return (
    <SelectionCommitApply data-slot="responsive-filters-apply" {...props} />
  )
}

/** Props for `<ResponsiveFiltersClear>`. */
export type ResponsiveFiltersClearProps = SelectionCommitActionButtonProps

export function ResponsiveFiltersClear(props: ResponsiveFiltersClearProps) {
  return (
    <SelectionCommitClear data-slot="responsive-filters-clear" {...props} />
  )
}

/** Props for `<ResponsiveFiltersReset>`. */
export type ResponsiveFiltersResetProps = SelectionCommitActionButtonProps

export function ResponsiveFiltersReset(props: ResponsiveFiltersResetProps) {
  return (
    <SelectionCommitReset data-slot="responsive-filters-reset" {...props} />
  )
}

/** Props for `<ResponsiveFiltersCancel>`. */
export type ResponsiveFiltersCancelProps = SelectionCommitActionButtonProps

export function ResponsiveFiltersCancel(props: ResponsiveFiltersCancelProps) {
  return (
    <SelectionCommitCancel data-slot="responsive-filters-cancel" {...props} />
  )
}
