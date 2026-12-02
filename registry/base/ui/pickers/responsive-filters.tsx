"use client"

import {
  use,
  useCallback,
  useId,
  useMemo,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DrawerClose,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { ActionSheetDrilldownProvider } from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveDrawerContentShell,
  ResponsiveSheetContentShell,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  type ResponsiveOverlayFinalFocus,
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
import {
  SheetClose,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import type { EdgeDirection } from "@/lib/responsive-engine"
import {
  ResponsiveFilterSliceItemProvider,
  countActiveFilters,
  countFilterSlice,
  useResponsiveFilterSlice,
  useResponsiveFiltersActions,
  useResponsiveFiltersMeta,
  useResponsiveFiltersSelector,
  type CountActiveFiltersOptions,
  type FilterRecord,
  type ResponsiveFiltersState,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"
import {
  LIST_FILTER_ICON,
  ResponsiveFiltersTitlePresenceContext,
  type ResponsiveFiltersContentMetaValue,
  ResponsiveFiltersContentMetaContext,
  useResponsiveFiltersInternal,
} from "@/components/ui/responsive-filters-root"

export {
  areFilterRecordsEqual,
  countActiveFilters,
  countFilterSlice,
  createFacetItems,
  useResponsiveFilterSlice,
  useResponsiveFilters,
  type CountActiveFiltersOptions,
  type FilterRecord,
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

// ---------------------------------------------------------------------------
// ResponsiveFiltersTrigger & ResponsiveFiltersCount
// ---------------------------------------------------------------------------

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
      className={cn("rounded-sm font-normal tabular-nums", className)}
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
  "className"
> {
  /** Default button label when `children` is omitted. Defaults to `"Filters"`. */
  readonly label?: ReactNode | undefined
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

interface TriggerSnapshot {
  readonly surface: ResponsiveFiltersSurface
  readonly committedActiveCount: number
}

function areTriggerSnapshotsEqual(
  a: TriggerSnapshot,
  b: TriggerSnapshot,
): boolean {
  return (
    a.surface === b.surface && a.committedActiveCount === b.committedActiveCount
  )
}

function selectTriggerSnapshot(state: ResponsiveFiltersState): TriggerSnapshot {
  return {
    surface: state.surface,
    committedActiveCount: state.committedActiveCount,
  }
}

/**
 * Mobile hub trigger rendered on `"drawer"` and `"sheet"` Surfaces (returns
 * `null` on `"bar"` where facets render inline). Displays committed counts
 * (`scope="committed"`) until `Apply` and captures `triggerRef` for post-swap
 * `finalFocus` restoration.
 */
export function ResponsiveFiltersTrigger({
  variant = "outline",
  size = "lg",
  label = "Filters",
  className,
  children,
  ref,
  ...props
}: ResponsiveFiltersTriggerProps) {
  const { surface, committedActiveCount } = useResponsiveFiltersSelector(
    selectTriggerSnapshot,
    areTriggerSnapshotsEqual,
  )
  const overlayContext = useResponsiveOverlay<ResponsiveFiltersSurface>()
  const { setTriggerElement } = overlayContext.actions

  const attachTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setTriggerElement(node)
    },
    [setTriggerElement],
  )
  const mergedTriggerRef = useMergedRefs(attachTriggerRef, ref)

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

  const buttonElement = (
    <Button
      type="button"
      variant={variant}
      size={size}
      data-slot="responsive-filters-trigger"
      data-surface={surface}
      data-active={committedActiveCount > 0 ? "" : undefined}
      className={cn(
        "relative any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-y-1 any-pointer-coarse:after:inset-x-0",
        className,
      )}
      {...props}
    />
  )

  if (surface === "drawer") {
    return (
      <DrawerTrigger ref={mergedTriggerRef} render={buttonElement}>
        {content}
      </DrawerTrigger>
    )
  }

  return (
    <SheetTrigger ref={mergedTriggerRef} render={buttonElement}>
      {content}
    </SheetTrigger>
  )
}

// ---------------------------------------------------------------------------
// ResponsiveFiltersContent, Header, Title, Description, Close, List, Item
// ---------------------------------------------------------------------------

export interface ResponsiveFiltersContentProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: DialogPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
  readonly className?: string | undefined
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

/**
 * Adaptive container for `ResponsiveFilters`:
 * - On `"bar"`: renders facets inline as a toolbar region; when resized from a
 *   dirty mobile Drawer/Sheet, latches staged mode and renders
 *   `ResponsiveFiltersFooter` inline so edits are never lost or silently committed.
 * - On `"drawer"`: renders `ResponsiveDrawerContentShell` (unconditional
 *   `<Drawer.VirtualKeyboardProvider>`) + `ResponsivePickerFrame`.
 * - On `"sheet"`: renders `ResponsiveSheetContentShell` wrapping Tier 1
 *   `ActionSheetDrilldownProvider` (`controlledSectionId` / `onRootSectionChange`)
 *   for zero-backdrop-duplication, zero-`motion/react` drill-down.
 */
export function ResponsiveFiltersContent({
  showCloseButton = true,
  initialFocus,
  finalFocus,
  className,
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

  const contentMeta = useMemo<ResponsiveFiltersContentMetaValue>(
    () => ({ showCloseButton }),
    [showCloseButton],
  )

  const barAriaLabel =
    ariaLabelProp ?? (ariaLabelledByProp !== undefined ? undefined : "Filters")

  if (surface === "bar") {
    return (
      <ResponsiveFiltersContentMetaContext value={contentMeta}>
        <div
          ref={ref}
          role="group"
          {...(barAriaLabel !== undefined
            ? { "aria-label": barAriaLabel }
            : {})}
          {...(ariaLabelledByProp !== undefined
            ? { "aria-labelledby": ariaLabelledByProp }
            : {})}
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

  const adaptedFallbackAriaLabel =
    ariaLabelProp ??
    (ariaLabelledByProp !== undefined || hasTitle ? undefined : "Filters")
  const adaptedAriaProps = {
    ...(adaptedFallbackAriaLabel !== undefined
      ? { "aria-label": adaptedFallbackAriaLabel }
      : {}),
    ...(ariaLabelledByProp !== undefined
      ? { "aria-labelledby": ariaLabelledByProp }
      : {}),
  }

  if (surface === "drawer") {
    const edge: EdgeDirection = stateEdge ?? "bottom"
    return (
      <ResponsiveFiltersContentMetaContext value={contentMeta}>
        <ResponsiveDrawerContentShell
          ref={ref}
          edge={edge}
          open={open}
          initialFocus={initialFocus}
          finalFocus={finalFocus}
          componentName="ResponsiveFilters"
          warnMissingAccessibleName={false}
          innerDataSlot="responsive-filters-inner"
          innerClassName="data-[edge=bottom]:pb-0"
          {...adaptedAriaProps}
          data-filters-content=""
          data-mode={mode}
          className={cn("gap-0 overflow-hidden p-0", className)}
          {...props}
        >
          <ResponsivePickerFrame
            surface="drawer"
            edge={edge}
            data-slot="responsive-filters-frame"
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
        showCloseButton={showCloseButton}
        open={open}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        componentName="ResponsiveFilters"
        warnMissingAccessibleName={false}
        innerDataSlot="responsive-filters-inner"
        innerClassName="data-[edge=bottom]:pb-0"
        {...adaptedAriaProps}
        data-filters-content=""
        data-mode={mode}
        className={cn("gap-0 overflow-hidden p-0", className)}
        {...props}
      >
        <ActionSheetDrilldownProvider
          controlledSectionId={activeFacet}
          onRootSectionChange={internal.handleSheetRootSectionChange}
          controller={internal.drilldownController}
          className="min-h-0 flex-1"
        >
          <ResponsivePickerFrame
            surface="sheet"
            edge={edge}
            data-slot="responsive-filters-frame"
            className="[&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto"
          >
            {children}
          </ResponsivePickerFrame>
        </ActionSheetDrilldownProvider>
      </ResponsiveSheetContentShell>
    </ResponsiveFiltersContentMetaContext>
  )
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
  const surface = useResponsiveFiltersSelector(selectSurface)
  const contentMeta = use(ResponsiveFiltersContentMetaContext)

  if (surface === "bar") {
    return null
  }

  if (surface === "drawer") {
    return (
      <DrawerHeader
        data-filters-part="header"
        data-surface="drawer"
        className={cn(
          "border-b border-border pb-3 group-data-[swipe-axis=y]/drawer-popup:text-left",
          className,
        )}
        {...props}
      />
    )
  }

  return (
    <SheetHeader
      data-filters-part="header"
      data-surface="sheet"
      data-has-close={contentMeta.showCloseButton ? "" : undefined}
      className={cn("border-b border-border data-[has-close]:pe-12", className)}
      {...props}
    />
  )
}

export type ResponsiveFiltersTitleProps = DialogPrimitive.Title.Props

export function ResponsiveFiltersTitle({
  id: idProp,
  className,
  ...props
}: ResponsiveFiltersTitleProps) {
  const surface = useResponsiveFiltersSelector(selectSurface)
  const { registerTitle } = useResponsiveFiltersInternal()
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const isBar = surface === "bar"

  useIsomorphicLayoutEffect(() => {
    if (isBar) {
      return
    }
    return registerTitle(resolvedId)
  }, [isBar, registerTitle, resolvedId])

  if (isBar) {
    return null
  }

  if (surface === "drawer") {
    return (
      <DrawerTitle
        id={resolvedId}
        data-filters-part="title"
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetTitle
      id={resolvedId}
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
  const surface = useResponsiveFiltersSelector(selectSurface)

  if (surface === "bar") {
    return null
  }

  if (surface === "drawer") {
    return (
      <DrawerDescription
        data-filters-part="description"
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetDescription
      data-filters-part="description"
      className={className}
      {...props}
    />
  )
}

export type ResponsiveFiltersCloseProps = DialogPrimitive.Close.Props

export function ResponsiveFiltersClose(props: ResponsiveFiltersCloseProps) {
  const surface = useResponsiveFiltersSelector(selectSurface)

  if (surface === "bar") {
    return null
  }

  if (surface === "drawer") {
    return <DrawerClose data-filters-part="close" {...props} />
  }

  return <SheetClose data-filters-part="close" {...props} />
}

export interface ResponsiveFiltersListProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Container for facet children inside `ResponsiveFiltersContent`.
 * Renders inline flex wrap on `"bar"` and a Zone 2 `ResponsivePickerScrollBody`
 * facet list on `"drawer"` and `"sheet"`.
 */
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

interface ItemSurfaceSnapshot {
  readonly surface: ResponsiveFiltersSurface
  readonly edge: EdgeDirection | undefined
}

function areItemSurfaceSnapshotsEqual(
  a: ItemSurfaceSnapshot,
  b: ItemSurfaceSnapshot,
): boolean {
  return a.surface === b.surface && a.edge === b.edge
}

function selectItemSurfaceSnapshot(
  state: ResponsiveFiltersState,
): ItemSurfaceSnapshot {
  return {
    surface: state.surface,
    edge: state.edge,
  }
}

/**
 * Custom facet adapter (`<ResponsiveFiltersItem name title>`) enabling
 * arbitrary filter controls (date ranges, sliders, switches, numeric bounds)
 * paired with `useResponsiveFilterSlice()` (inheriting `name` and `emptyValue`
 * automatically via `ResponsiveFilterSliceItemProvider`) to share the hub's
 * atomic Staged Draft and surface-native mobile drill-down with O(1) slice
 * isolation.
 */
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
    selectItemSurfaceSnapshot,
    areItemSurfaceSnapshotsEqual,
  )
  const { clearFilter } = useResponsiveFiltersActions<TFilters>()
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

  const handleClear = useCallback(() => {
    clearFilter(name, emptyValue)
  }, [clearFilter, emptyValue, name])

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
        canClear={resolvedCount > 0}
        onClear={handleClear}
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
      className={cn(surface === "bar" ? "mx-1 h-5" : "my-1", className)}
      {...props}
    />
  )
}

// ---------------------------------------------------------------------------
// Atomic Hub Footer & Selection Commit Action Primitives
// ---------------------------------------------------------------------------

export type ResponsiveFiltersFooterProps = SelectionCommitFooterProps

/**
 * Atomic hub footer composing `SelectionCommitFooter`:
 * - Auto-hides on `"bar"` in `"immediate"` mode (`visibility="staged"` default).
 * - Renders inline inside the `"bar"` toolbar when latched to `"staged"` after
 *   a live resize from a dirty Drawer/Sheet (or when `commitMode="staged"`).
 * - Renders sticky Zone 3 footer on Drawer and Sheet with safe-area and
 *   `--drawer-keyboard-inset` clearance.
 */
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

export function ResponsiveFiltersApply(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitApply data-slot="responsive-filters-apply" {...props} />
  )
}

export function ResponsiveFiltersClear(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitClear data-slot="responsive-filters-clear" {...props} />
  )
}

export function ResponsiveFiltersReset(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitReset data-slot="responsive-filters-reset" {...props} />
  )
}

export function ResponsiveFiltersCancel(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitCancel data-slot="responsive-filters-cancel" {...props} />
  )
}
