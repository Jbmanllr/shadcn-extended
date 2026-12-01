"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Combobox } from "@base-ui/react/combobox"
import { cn } from "cn"
import { CheckIcon, PlusCircleIcon, SearchIcon, XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  ResponsivePickerScrollBody,
  useTouchSafeInitialFocus,
  type PickerInitialFocusFn,
  type PickerSurfaceKind,
} from "@/components/ui/responsive-picker-frame"
import {
  ResponsivePopover,
  ResponsivePopoverClose,
  ResponsivePopoverContent,
  ResponsivePopoverDescription,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
  type ResponsivePopoverActions,
  type ResponsivePopoverChangeEventDetails,
  type ResponsivePopoverContentProps,
  type ResponsivePopoverDescriptionProps,
  type ResponsivePopoverDrawerProps,
  type ResponsivePopoverHeaderProps,
  type ResponsivePopoverProps,
  type ResponsivePopoverSheetProps,
  type ResponsivePopoverSurface,
  type ResponsivePopoverTitleProps,
} from "@/components/ui/responsive-popover"
import {
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitFooter,
  SelectionCommitProvider,
  SelectionCommitReset,
  areSetValuesEqual,
  areValuesEqual,
  normalizeCommitSurface,
  useSelectionCommit,
  type SelectionCommitActionButtonProps,
  type SelectionCommitContextValue,
  type SelectionCommitFooterProps,
  type SelectionCommitInput,
  type SelectionCommitOpenChangeDetails,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import { Separator } from "@/components/ui/separator"
import { useInputCapability } from "@/hooks/use-input-capability"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import type {
  EdgeDirection,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  createFacetItems,
  createFilterSliceAdapter,
  isFacetItemCollection,
  useOptionalResponsiveFilters,
  type FacetItemCollection,
  type FacetOption,
  type ResponsiveFiltersContextValue,
} from "@/lib/responsive-filters-context"

export { createFacetItems, type FacetItemCollection, type FacetOption }

declare const process: { readonly env: { readonly NODE_ENV?: string } }

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

function mergeRefs<T>(
  ...refs: ReadonlyArray<Ref<T> | undefined>
): (instance: T | null) => void {
  return (instance) => {
    for (const ref of refs) {
      if (typeof ref === "function") {
        ref(instance)
      } else if (ref != null) {
        ;(ref as RefObject<T | null>).current = instance
      }
    }
  }
}

export type ResponsiveFacetedFilterSelectionMode = "multiple" | "single"

type FacetValue = readonly string[] | string | null

const EMPTY_STRING_VALUES: readonly string[] = Object.freeze([])

const LOCKED_POPOVER_RESPONSIVE: ResponsiveOverlayInput<"popover"> =
  Object.freeze({ base: "popover" })

function toValuesArray(value: unknown): readonly string[] {
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === "string")
  }
  if (typeof value === "string" && value.length > 0) {
    return [value]
  }
  return EMPTY_STRING_VALUES
}

function areFacetValuesEqual(a: FacetValue, b: FacetValue): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return areSetValuesEqual(a, b)
  }
  return areValuesEqual(a, b)
}

function isFacetValueEmpty(value: FacetValue): boolean {
  if (Array.isArray(value)) {
    return value.length === 0
  }
  return value === null || value === ""
}

interface ResponsiveFacetedFilterContextValue {
  readonly state: {
    readonly name: string | undefined
    readonly title: ReactNode | undefined
    readonly icon: ReactNode | undefined
    readonly selectionMode: ResponsiveFacetedFilterSelectionMode
    readonly surface: ResponsivePopoverSurface
    readonly pickerSurface: PickerSurfaceKind
    readonly edge: EdgeDirection | undefined
    readonly isHubMode: boolean
    readonly isHubAdapted: boolean
    readonly isCoarse: boolean
    readonly virtualized: boolean
    readonly disabled: boolean
    readonly draftValues: readonly string[]
    readonly committedValues: readonly string[]
    readonly selectedSet: ReadonlySet<string>
    readonly inputValue: string
    readonly hasTitle: boolean
  }
  readonly actions: {
    readonly handleComboboxValueChange: (nextValues: string[]) => void
    readonly handleInputValueChange: (nextQuery: string) => void
    readonly clearQuery: () => void
    readonly registerTitle: (id: string) => () => void
  }
  readonly meta: {
    readonly collection: FacetItemCollection<FacetOption<string>, string> | null
    readonly comboboxItems:
      | ReturnType<typeof Combobox.createItems<FacetOption<string>, string>>
      | undefined
    readonly filter:
      null | ((item: FacetOption<string>, query: string) => boolean) | undefined
    readonly locale: Intl.LocalesArgument | undefined
    readonly inputRef: RefObject<HTMLInputElement | null>
    readonly listRef: RefObject<HTMLDivElement | null>
    readonly popupRef: RefObject<HTMLDivElement | null>
    readonly initialFocus: PickerInitialFocusFn
    readonly resolveInitialFocusTarget: () => HTMLElement | null
    readonly hub: ResponsiveFiltersContextValue | null
    readonly commitContext: SelectionCommitContextValue<FacetValue>
  }
}

const ResponsiveFacetedFilterContext =
  createContext<ResponsiveFacetedFilterContextValue | null>(null)

function useResponsiveFacetedFilterContext(): ResponsiveFacetedFilterContextValue {
  const ctx = use(ResponsiveFacetedFilterContext)
  if (ctx === null) {
    throw new Error(
      "ResponsiveFacetedFilter sub-components must be used within <ResponsiveFacetedFilter>.",
    )
  }
  return ctx
}

export interface ResponsiveFacetedFilterBaseProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> {
  /** Filter slice key when nested inside `<ResponsiveFilters>`. */
  readonly name?: string | undefined
  /** Display title used on the default trigger button, accessible popup name, and mobile hub row. */
  readonly title?: ReactNode | undefined
  /** Optional icon rendered in the default trigger button and mobile hub row. */
  readonly icon?: ReactNode | undefined
  /** Pre-indexed `createFacetItems(...)` collection or raw array of facet options for O(1) trigger badge/label lookups and filtering. */
  readonly items?:
    readonly TItem[] | FacetItemCollection<TItem, string> | undefined
  /** Responsive Breakpoint → Surface map (`"popover" | "drawer" | "sheet"`). Ignored when nested inside `<ResponsiveFilters>` (locked to `"popover"` on `"bar"` and delegated to `HubFacetShell` on Drawer/Sheet). */
  readonly responsive?: ResponsiveOverlayInput<"popover"> | undefined
  /** Selection Commit policy (`"immediate" | "staged"` or per-Surface map). Defaults to `{ native: "immediate", drawer: "staged", sheet: "staged" }`. */
  readonly commitMode?: SelectionCommitInput | undefined
  /** Staged dismissal policy (`"discard" | "commit" | "prevent"`). Defaults to `"discard"`. */
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsivePopoverChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly modal?: ResponsivePopoverProps["modal"]
  readonly drawerProps?: ResponsivePopoverDrawerProps | undefined
  readonly sheetProps?: ResponsivePopoverSheetProps | undefined
  /** Custom filter predicate or `null` to disable client-side filtering for async search. */
  readonly filter?: null | ((item: TItem, query: string) => boolean) | undefined
  readonly inputValue?: string | undefined
  readonly defaultInputValue?: string | undefined
  readonly onInputValueChange?: ((value: string) => void) | undefined
  readonly locale?: Intl.LocalesArgument | undefined
  /** Disable `content-visibility: auto` on items when using an external virtualizer. */
  readonly virtualized?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly onCancel?:
    | ((draft: unknown, details?: SelectionCommitOpenChangeDetails) => void)
    | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly children?: ReactNode | undefined
}

export interface ResponsiveFacetedFilterMultipleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> extends ResponsiveFacetedFilterBaseProps<TItem> {
  readonly selectionMode?: "multiple" | undefined
  readonly value?: readonly string[] | undefined
  readonly defaultValue?: readonly string[] | undefined
  readonly onValueChange?: ((value: string[]) => void) | undefined
}

export interface ResponsiveFacetedFilterSingleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> extends ResponsiveFacetedFilterBaseProps<TItem> {
  readonly selectionMode: "single"
  readonly value?: string | null | undefined
  readonly defaultValue?: string | null | undefined
  readonly onValueChange?: ((value: string | null) => void) | undefined
}

export type ResponsiveFacetedFilterProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> =
  | ResponsiveFacetedFilterMultipleProps<TItem>
  | ResponsiveFacetedFilterSingleProps<TItem>

/**
 * State-agnostic dual-mode faceted filter:
 * - Standalone (`ResponsiveFiltersContext === null`): owns `useSelectionCommit`
 *   and composes `ResponsivePopover` (`"popover" | "drawer" | "sheet"`),
 *   defaulting to `"immediate"` on `"popover"` and `"staged"` on Drawer/Sheet.
 * - Inside `<ResponsiveFilters>`: binds a slice adapter into
 *   `SelectionCommitContext`, locking to `"popover"` on `"bar"` and delegating
 *   to `hub.meta.HubFacetShell` on Drawer/Sheet.
 */
export function ResponsiveFacetedFilter<
  TItem extends FacetOption<string> = FacetOption<string>,
>(props: ResponsiveFacetedFilterProps<TItem>) {
  const {
    name,
    title,
    icon,
    items,
    responsive,
    commitMode,
    dismissPolicy = "discard",
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    onOpenChangeComplete,
    modal,
    drawerProps,
    sheetProps,
    filter: filterProp,
    inputValue: inputValueProp,
    defaultInputValue = "",
    onInputValueChange,
    locale,
    virtualized = false,
    disabled = false,
    onCancel,
    onDirtyDismissAttempt,
    children,
  } = props

  const selectionMode: ResponsiveFacetedFilterSelectionMode =
    props.selectionMode ?? "multiple"

  const hub = useOptionalResponsiveFilters()
  const isHubMode = hub !== null
  const isHubAdapted =
    hub !== null &&
    (hub.state.surface === "drawer" || hub.state.surface === "sheet")

  const warnedHubConflictRef = useRef(false)
  const warnedMissingNameRef = useRef(false)

  useEffect(() => {
    if (!isDevEnvironment() || hub === null) {
      return
    }
    const hasPerFacetState =
      props.value !== undefined || props.onValueChange !== undefined
    if (hasPerFacetState && !warnedHubConflictRef.current) {
      warnedHubConflictRef.current = true
      const facetLabel = name ?? (typeof title === "string" ? title : "unnamed")
      if (!hub.meta.hasHubState) {
        console.warn(
          `[shadcn-extended] ResponsiveFacetedFilter: \`value\`/\`onValueChange\` was supplied on facet "${facetLabel}" inside a ResponsiveFilters hub without hub-level state. Lift filter state to <ResponsiveFilters value={...} onValueChange={...}> instead; per-facet state props are ignored inside a hub.`,
        )
      } else {
        console.warn(
          `[shadcn-extended] ResponsiveFacetedFilter: \`value\`/\`onValueChange\` was supplied on facet "${facetLabel}" inside a ResponsiveFilters hub. Per-facet state props are ignored because the enclosing hub owns filter state.`,
        )
      }
    }
    if (name === undefined && !warnedMissingNameRef.current) {
      warnedMissingNameRef.current = true
      console.warn(
        "[shadcn-extended] ResponsiveFacetedFilter: Missing `name` prop while nested inside a ResponsiveFilters hub. Pass `name` matching a key of the hub filter record to bind slice state.",
      )
    }
  }, [hub, name, props.onValueChange, props.value, title])

  const effectiveResponsive: ResponsiveOverlayInput<"popover"> | undefined =
    hub !== null && hub.state.surface === "bar"
      ? LOCKED_POPOVER_RESPONSIVE
      : responsive

  const resolvedSurface = useResponsiveSurface(effectiveResponsive, "popover")
  const inputCapability = useInputCapability()
  const isCoarse = inputCapability === "coarse"

  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const isOpen = isOpenControlled ? openProp : uncontrolledOpen

  const isInputControlled = inputValueProp !== undefined
  const [uncontrolledInputValue, setUncontrolledInputValue] =
    useState(defaultInputValue)
  const inputValue = isInputControlled ? inputValueProp : uncontrolledInputValue

  const popoverActionsRef = useRef<ResponsivePopoverActions | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const popupRef = useRef<HTMLDivElement | null>(null)

  const resolveInitialFocusTarget = useCallback(
    () => inputRef.current ?? listRef.current,
    [],
  )
  const initialFocus = useTouchSafeInitialFocus(
    resolveInitialFocusTarget,
    popupRef,
  )

  const emptyValue: FacetValue =
    selectionMode === "multiple" ? EMPTY_STRING_VALUES : null

  const resetUncontrolledQuery = useCallback(() => {
    if (!isInputControlled) {
      setUncontrolledInputValue("")
    }
  }, [isInputControlled])

  const requestClose = useCallback(() => {
    resetUncontrolledQuery()
    if (!isOpenControlled) {
      setUncontrolledOpen(false)
      return
    }
    popoverActionsRef.current?.close()
  }, [isOpenControlled, resetUncontrolledQuery])

  const valueProp = props.value
  const defaultValueProp = props.defaultValue
  const onValueChangeProp = props.onValueChange

  const handleStandaloneValueChange = useCallback(
    (next: FacetValue) => {
      if (selectionMode === "single") {
        const normalized =
          typeof next === "string" && next.length > 0 ? next : null
        ;(onValueChangeProp as ((value: string | null) => void) | undefined)?.(
          normalized,
        )
      } else {
        const normalized = Array.isArray(next) ? [...next] : []
        ;(onValueChangeProp as ((value: string[]) => void) | undefined)?.(
          normalized,
        )
      }
    },
    [onValueChangeProp, selectionMode],
  )

  const standaloneCommit = useSelectionCommit<FacetValue>({
    value: valueProp,
    defaultValue: defaultValueProp,
    isControlled: valueProp !== undefined,
    emptyValue,
    onValueChange: handleStandaloneValueChange,
    surface: resolvedSurface.surface,
    edge: "edge" in resolvedSurface ? resolvedSurface.edge : undefined,
    commitMode,
    defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
    dismissPolicy,
    isEqual: areFacetValuesEqual,
    isEmpty: isFacetValueEmpty,
    closeOnCommit: true,
    closeOnImmediateSelect: selectionMode === "single",
    requestClose,
    onCancel,
    onDirtyDismissAttempt,
    initialFocusRef: inputRef,
    popupRef,
  })

  const hubSliceCommit =
    useMemo<SelectionCommitContextValue<FacetValue> | null>(() => {
      if (hub === null || name === undefined) {
        return null
      }
      return createFilterSliceAdapter(hub, name, {
        emptyValue,
        isEqual: (a, b) =>
          areFacetValuesEqual(a as FacetValue, b as FacetValue),
        isEmpty: (val) => isFacetValueEmpty(val as FacetValue),
        activeSurface:
          hub.state.surface === "bar"
            ? "native"
            : normalizeCommitSurface(hub.state.surface),
      }) as SelectionCommitContextValue<FacetValue>
    }, [emptyValue, hub, name])

  const commitContext = hubSliceCommit ?? standaloneCommit.contextValue

  const draftValues = useMemo(
    () => toValuesArray(commitContext.state.value),
    [commitContext.state.value],
  )
  const committedValues = useMemo(
    () => toValuesArray(commitContext.state.committedValue),
    [commitContext.state.committedValue],
  )
  const selectedSet = useMemo(() => new Set(draftValues), [draftValues])

  const collection = useMemo<FacetItemCollection<
    FacetOption<string>,
    string
  > | null>(() => {
    if (items === undefined) {
      return null
    }
    if (isFacetItemCollection(items)) {
      return items as unknown as FacetItemCollection<
        FacetOption<string>,
        string
      >
    }
    return createFacetItems(items as readonly FacetOption<string>[])
  }, [items])

  const comboboxItems = useMemo(() => {
    if (collection === null) {
      return undefined
    }
    return Combobox.createItems(collection.items, {
      getValue: (item) => item.value,
      getLabel: (item) => item.label,
    })
  }, [collection])

  const handleComboboxValueChange = useCallback(
    (nextValues: string[]) => {
      if (disabled) {
        return
      }
      if (selectionMode === "single") {
        const latest =
          nextValues.length === 0
            ? null
            : (nextValues[nextValues.length - 1] ?? null)
        commitContext.actions.select(latest)
        if (
          hub !== null &&
          hub.state.surface === "bar" &&
          commitContext.state.mode === "immediate"
        ) {
          requestClose()
        }
        return
      }
      commitContext.actions.select(nextValues)
    },
    [
      commitContext.actions,
      commitContext.state.mode,
      disabled,
      hub,
      requestClose,
      selectionMode,
    ],
  )

  const handleInputValueChange = useCallback(
    (nextQuery: string) => {
      if (!isInputControlled) {
        setUncontrolledInputValue(nextQuery)
      }
      onInputValueChange?.(nextQuery)
    },
    [isInputControlled, onInputValueChange],
  )

  const clearQuery = useCallback(() => {
    handleInputValueChange("")
    inputRef.current?.focus()
  }, [handleInputValueChange])

  const [titleIds, setTitleIds] = useState<readonly string[]>(() => [])

  const registerTitle = useCallback((id: string) => {
    setTitleIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
    return () => {
      setTitleIds((prev) => prev.filter((entry) => entry !== id))
    }
  }, [])

  const hasTitle = titleIds.length > 0

  const handlePopoverOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsivePopoverChangeEventDetails) => {
      if (hub === null) {
        standaloneCommit.handleOpenChange(nextOpen, details)
      }
      onOpenChange?.(nextOpen, details)
      if (details.isCanceled) {
        return
      }
      if (!isOpenControlled) {
        setUncontrolledOpen(nextOpen)
      }
      if (!nextOpen) {
        resetUncontrolledQuery()
      }
    },
    [
      hub,
      isOpenControlled,
      onOpenChange,
      resetUncontrolledQuery,
      standaloneCommit,
    ],
  )

  const pickerSurface: PickerSurfaceKind = isHubAdapted
    ? normalizeCommitSurface(hub.state.surface)
    : normalizeCommitSurface(resolvedSurface.surface)

  const edge: EdgeDirection | undefined = isHubAdapted
    ? hub.state.edge
    : "edge" in resolvedSurface
      ? resolvedSurface.edge
      : undefined

  const facetContextValue = useMemo<ResponsiveFacetedFilterContextValue>(
    () => ({
      state: {
        name,
        title,
        icon,
        selectionMode,
        surface: resolvedSurface.surface,
        pickerSurface,
        edge,
        isHubMode,
        isHubAdapted,
        isCoarse,
        virtualized,
        disabled,
        draftValues,
        committedValues,
        selectedSet,
        inputValue,
        hasTitle,
      },
      actions: {
        handleComboboxValueChange,
        handleInputValueChange,
        clearQuery,
        registerTitle,
      },
      meta: {
        collection,
        comboboxItems,
        filter: filterProp as
          | null
          | ((item: FacetOption<string>, query: string) => boolean)
          | undefined,
        locale,
        inputRef,
        listRef,
        popupRef,
        initialFocus,
        resolveInitialFocusTarget,
        hub,
        commitContext,
      },
    }),
    [
      clearQuery,
      collection,
      comboboxItems,
      commitContext,
      committedValues,
      disabled,
      draftValues,
      edge,
      filterProp,
      handleComboboxValueChange,
      handleInputValueChange,
      hasTitle,
      hub,
      icon,
      initialFocus,
      inputValue,
      isCoarse,
      isHubAdapted,
      isHubMode,
      locale,
      name,
      pickerSurface,
      registerTitle,
      resolveInitialFocusTarget,
      resolvedSurface.surface,
      selectedSet,
      selectionMode,
      title,
      virtualized,
    ],
  )

  if (isHubAdapted) {
    return (
      <SelectionCommitProvider value={commitContext}>
        <ResponsiveFacetedFilterContext value={facetContextValue}>
          {children}
        </ResponsiveFacetedFilterContext>
      </SelectionCommitProvider>
    )
  }

  return (
    <SelectionCommitProvider value={commitContext}>
      <ResponsiveFacetedFilterContext value={facetContextValue}>
        <ResponsivePopover
          responsive={effectiveResponsive}
          open={isOpen}
          onOpenChange={handlePopoverOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={popoverActionsRef}
          modal={modal}
          drawerProps={drawerProps}
          sheetProps={sheetProps}
        >
          {children}
        </ResponsivePopover>
      </ResponsiveFacetedFilterContext>
    </SelectionCommitProvider>
  )
}

export interface ResponsiveFacetedFilterTriggerProps extends Omit<
  ComponentProps<typeof Button>,
  "className"
> {
  /** Maximum individual value badges rendered before collapsing into a count badge. Defaults to `2`. */
  readonly maxBadges?: number | undefined
  /** i18n-safe formatter for the collapsed count badge when `committedValues.length > maxBadges`. */
  readonly formatCount?: ((count: number) => ReactNode) | undefined
  readonly className?: string | undefined
}

/**
 * Trigger button for `ResponsiveFacetedFilter`.
 * - Reads `committedValue` (never uncommitted Staged Draft values) so page
 *   badges stay stable until `Apply`.
 * - Uses O(1) `Map` label lookups via `createFacetItems`.
 * - Returns `null` when nested inside a `<ResponsiveFilters>` mobile hub
 *   (`"drawer"` or `"sheet"`) where `HubFacetShell` renders the facet row.
 */
export function ResponsiveFacetedFilterTrigger({
  variant = "outline",
  size = "sm",
  maxBadges = 2,
  formatCount,
  disabled: disabledProp,
  className,
  children,
  ...props
}: ResponsiveFacetedFilterTriggerProps) {
  const { state, meta } = useResponsiveFacetedFilterContext()

  if (state.isHubAdapted) {
    return null
  }

  const committed = state.committedValues
  const count = committed.length
  const resolvedDisabled = disabledProp ?? state.disabled

  return (
    <ResponsivePopoverTrigger
      disabled={resolvedDisabled}
      render={
        <Button
          data-slot="responsive-faceted-filter-trigger"
          data-active={count > 0 ? "" : undefined}
          variant={variant}
          size={size}
          disabled={resolvedDisabled}
          className={cn("border-dashed", className)}
          {...props}
        />
      }
    >
      {children ?? (
        <>
          {state.icon ?? <PlusCircleIcon className="size-3.5" />}
          <span>{state.title ?? state.name ?? "Filter"}</span>
          {count > 0 ? (
            <>
              <Separator orientation="vertical" className="mx-1 h-4" />
              <Badge
                variant="secondary"
                data-slot="responsive-faceted-filter-count-mobile"
                className="rounded-sm font-normal lg:hidden"
              >
                {count}
              </Badge>
              <span
                data-slot="responsive-faceted-filter-badges"
                className="hidden items-center gap-1 lg:inline-flex"
              >
                {count > maxBadges ? (
                  <Badge variant="secondary" className="rounded-sm font-normal">
                    {formatCount ? formatCount(count) : `${count} selected`}
                  </Badge>
                ) : (
                  committed.map((val) => (
                    <Badge
                      key={val}
                      variant="secondary"
                      className="rounded-sm font-normal"
                    >
                      {meta.collection ? meta.collection.getLabel(val) : val}
                    </Badge>
                  ))
                )}
              </span>
            </>
          ) : null}
        </>
      )}
    </ResponsivePopoverTrigger>
  )
}

export interface ResponsiveFacetedFilterContentProps extends Omit<
  ResponsivePopoverContentProps,
  "initialFocus"
> {
  readonly initialFocus?: ResponsivePopoverContentProps["initialFocus"]
}

function FacetedFilterComboboxBody({
  children,
}: {
  readonly children: ReactNode
}) {
  const { state, actions, meta } = useResponsiveFacetedFilterContext()
  const collatorFilter = Combobox.useFilter({ locale: meta.locale })

  const resolvedFilter = useMemo(() => {
    if (meta.filter === null) {
      return null
    }
    if (typeof meta.filter === "function") {
      const customFilter = meta.filter
      return (item: FacetOption<string>, query: string) =>
        customFilter(item, query)
    }
    return (item: FacetOption<string>, query: string) => {
      if (!query) {
        return true
      }
      if (collatorFilter.contains(item.label, query)) {
        return true
      }
      if (item.keywords) {
        for (const keyword of item.keywords) {
          if (collatorFilter.contains(keyword, query)) {
            return true
          }
        }
      }
      return false
    }
  }, [collatorFilter, meta.filter])

  return (
    <ResponsivePickerFrame
      surface={state.pickerSurface}
      edge={state.edge}
      data-slot="responsive-faceted-filter-frame"
      className={cn(state.pickerSurface === "native" ? "max-h-80" : undefined)}
    >
      <Combobox.Root<string, true, FacetOption<string>>
        multiple
        inline
        open
        autoHighlight
        highlightItemOnHover={!state.isCoarse}
        disabled={state.disabled}
        items={meta.comboboxItems}
        value={state.draftValues}
        onValueChange={(next) => {
          actions.handleComboboxValueChange(next)
        }}
        inputValue={state.inputValue}
        onInputValueChange={(nextQuery, eventDetails) => {
          if (
            eventDetails.reason === "input-clear" &&
            eventDetails.isItemPress
          ) {
            return
          }
          actions.handleInputValueChange(nextQuery)
        }}
        filter={resolvedFilter}
        locale={meta.locale}
        virtualized={state.virtualized}
      >
        {children}
      </Combobox.Root>
    </ResponsivePickerFrame>
  )
}

/**
 * Adaptive content container for `ResponsiveFacetedFilter`.
 * - Standalone or Hub `"bar"`: wraps `ResponsivePopoverContent` +
 *   `ResponsivePickerFrame` + inline `@base-ui/react/combobox` with touch-safe
 *   `initialFocus` (falling back to `listRef` / `popupRef` when searchless).
 * - Hub `"drawer"` / `"sheet"`: delegates directly to `hub.meta.HubFacetShell`.
 */
export function ResponsiveFacetedFilterContent({
  align = "start",
  side = "bottom",
  sideOffset = 4,
  showCloseButton = true,
  initialFocus: initialFocusProp,
  className,
  ref,
  children,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: ResponsiveFacetedFilterContentProps) {
  const { state, meta } = useResponsiveFacetedFilterContext()

  if (state.isHubAdapted && meta.hub !== null) {
    const HubFacetShell = meta.hub.meta.HubFacetShell
    const activeCount = state.draftValues.length
    const summary =
      activeCount > 0 && activeCount <= 2
        ? state.draftValues
            .map((val) =>
              meta.collection ? meta.collection.getLabel(val) : val,
            )
            .join(", ")
        : undefined

    return (
      <HubFacetShell
        name={state.name ?? ""}
        title={state.title ?? state.name ?? "Filter"}
        icon={state.icon}
        activeCount={activeCount}
        summary={summary}
        canClear={!meta.commitContext.state.isEmpty}
        onClear={meta.commitContext.actions.clear}
        initialFocusTargetRef={meta.resolveInitialFocusTarget}
      >
        <FacetedFilterComboboxBody>{children}</FacetedFilterComboboxBody>
      </HubFacetShell>
    )
  }

  const fallbackAriaLabel =
    ariaLabelProp ??
    (ariaLabelledByProp !== undefined || state.hasTitle
      ? undefined
      : typeof state.title === "string"
        ? state.title
        : (state.name ?? "Filter options"))
  const contentAriaProps = {
    ...(fallbackAriaLabel !== undefined
      ? { "aria-label": fallbackAriaLabel }
      : {}),
    ...(ariaLabelledByProp !== undefined
      ? { "aria-labelledby": ariaLabelledByProp }
      : {}),
  }

  return (
    <ResponsivePopoverContent
      ref={mergeRefs(meta.popupRef, ref)}
      align={align}
      side={side}
      sideOffset={sideOffset}
      showCloseButton={showCloseButton}
      initialFocus={initialFocusProp ?? meta.initialFocus}
      {...contentAriaProps}
      data-slot="responsive-faceted-filter-content"
      className={cn(
        "gap-0 overflow-hidden p-0 data-[surface=popover]:w-64",
        className,
      )}
      {...props}
    >
      <FacetedFilterComboboxBody>{children}</FacetedFilterComboboxBody>
    </ResponsivePopoverContent>
  )
}

export function ResponsiveFacetedFilterHeader({
  className,
  ...props
}: ResponsivePopoverHeaderProps) {
  const { state } = useResponsiveFacetedFilterContext()
  if (state.isHubAdapted) {
    return null
  }
  return (
    <ResponsivePopoverHeader
      data-slot="responsive-faceted-filter-header"
      className={cn("shrink-0 px-3 pt-3 pb-1", className)}
      {...props}
    />
  )
}

export function ResponsiveFacetedFilterTitle({
  id: idProp,
  className,
  ...props
}: ResponsivePopoverTitleProps) {
  const { state, actions } = useResponsiveFacetedFilterContext()
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId

  useIsomorphicLayoutEffect(() => {
    if (state.isHubAdapted) {
      return
    }
    return actions.registerTitle(resolvedId)
  }, [actions, resolvedId, state.isHubAdapted])

  if (state.isHubAdapted) {
    return null
  }
  return (
    <ResponsivePopoverTitle
      id={resolvedId}
      data-slot="responsive-faceted-filter-title"
      className={className}
      {...props}
    />
  )
}

export function ResponsiveFacetedFilterDescription({
  className,
  ...props
}: ResponsivePopoverDescriptionProps) {
  const { state } = useResponsiveFacetedFilterContext()
  if (state.isHubAdapted) {
    return null
  }
  return (
    <ResponsivePopoverDescription
      data-slot="responsive-faceted-filter-description"
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveFacetedFilterInputProps extends Omit<
  Combobox.Input.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly clearLabel?: string | undefined
  readonly ref?: Ref<HTMLInputElement> | undefined
}

/**
 * Optional Zone 1 pinned search input built on `InputGroup` + `<Combobox.Input>`.
 * Cleanly omitted on 3–5 option searchless facets, in which case
 * `useTouchSafeInitialFocus` automatically falls back to `listRef` / `popupRef`.
 */
export function ResponsiveFacetedFilterInput({
  placeholder = "Search...",
  clearLabel = "Clear search",
  className,
  ref,
  ...props
}: ResponsiveFacetedFilterInputProps) {
  const { state, actions, meta } = useResponsiveFacetedFilterContext()

  return (
    <ResponsivePickerHeader
      data-slot="responsive-faceted-filter-input-wrapper"
      className="border-b border-border p-2"
    >
      <InputGroup data-base-ui-swipe-ignore="">
        <InputGroupAddon align="inline-start">
          <SearchIcon />
        </InputGroupAddon>
        <Combobox.Input
          ref={mergeRefs(meta.inputRef, ref)}
          placeholder={placeholder}
          render={
            <InputGroupInput
              data-slot="responsive-faceted-filter-input"
              className={cn("any-pointer-coarse:text-base", className)}
            />
          }
          {...props}
        />
        {state.inputValue.length > 0 ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              aria-label={clearLabel}
              onClick={actions.clearQuery}
            >
              <XIcon />
            </InputGroupButton>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
    </ResponsivePickerHeader>
  )
}

export interface ResponsiveFacetedFilterListProps extends Omit<
  Combobox.List.Props,
  "className" | "children"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly children?:
    ReactNode | ((item: FacetOption<string>, index: number) => ReactNode)
}

type ComboboxListKeyDownEvent = Parameters<
  NonNullable<Combobox.List.Props["onKeyDown"]>
>[0]

/**
 * Zone 2 scrollable listbox container built on `ResponsivePickerScrollBody` +
 * `<Combobox.List>`. Registers `listRef` for searchless `initialFocus` fallback
 * and preserves keyboard navigation (`ArrowDown`/`ArrowUp`/`Home`/`End`/`Enter`/`Space`).
 */
export function ResponsiveFacetedFilterList({
  className,
  ref,
  onKeyDown,
  children,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: ResponsiveFacetedFilterListProps) {
  const { state, meta } = useResponsiveFacetedFilterContext()

  const fallbackAriaLabel =
    ariaLabelProp ??
    (ariaLabelledByProp !== undefined
      ? undefined
      : typeof state.title === "string" && state.title.length > 0
        ? state.title
        : state.name !== undefined && state.name.length > 0
          ? state.name
          : "Filter options")

  const handleKeyDown = (event: ComboboxListKeyDownEvent) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || state.disabled) {
      return
    }
    // Support Space selection when the listbox itself holds focus (searchless facets).
    if (event.key === " " && event.target === event.currentTarget) {
      const highlighted = event.currentTarget.querySelector<HTMLElement>(
        '[role="option"][data-highlighted]',
      )
      if (highlighted) {
        event.preventDefault()
        highlighted.click()
      }
    }
  }

  return (
    <ResponsivePickerScrollBody
      data-slot="responsive-faceted-filter-scroll-body"
      className="has-[[data-slot=responsive-faceted-filter-list][data-empty]]:flex-none"
    >
      <Combobox.List
        ref={mergeRefs(meta.listRef, ref)}
        data-slot="responsive-faceted-filter-list"
        aria-label={fallbackAriaLabel}
        aria-labelledby={ariaLabelledByProp}
        aria-multiselectable={
          state.selectionMode === "multiple" ? "true" : undefined
        }
        onKeyDown={handleKeyDown}
        className={cn(
          "flex flex-col gap-0.5 p-1 outline-none data-empty:hidden",
          className,
        )}
        {...props}
      >
        {children}
      </Combobox.List>
    </ResponsivePickerScrollBody>
  )
}

export interface ResponsiveFacetedFilterItemProps extends Omit<
  Combobox.Item.Props,
  "className" | "value"
> {
  readonly value: string
  readonly icon?: ReactNode | undefined
  readonly count?: number | ReactNode | undefined
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Individual selectable facet option built on `<Combobox.Item>`.
 * Applies conditional `content-visibility: auto` when `!virtualized` and
 * enforces `>= 44px` (`min-h-11`) touch targets on Drawer and Sheet.
 */
export function ResponsiveFacetedFilterItem({
  value,
  icon,
  count,
  className,
  children,
  ref,
  ...props
}: ResponsiveFacetedFilterItemProps) {
  const { state } = useResponsiveFacetedFilterContext()
  const isSelected = state.selectedSet.has(value)

  return (
    <Combobox.Item
      ref={ref}
      value={value}
      data-slot="responsive-faceted-filter-item"
      data-surface={state.pickerSurface}
      data-selected-value={isSelected ? "" : undefined}
      className={cn(
        "group/facet-item relative flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none transition-colors",
        "data-highlighted:bg-accent data-highlighted:text-accent-foreground",
        "data-disabled:pointer-events-none data-disabled:opacity-50",
        "data-[surface=drawer]:min-h-11 data-[surface=drawer]:px-3 data-[surface=sheet]:min-h-11 data-[surface=sheet]:px-3",
        !state.virtualized &&
          "[content-visibility:auto] [contain-intrinsic-size:auto_2.75rem]",
        className,
      )}
      {...props}
    >
      {state.selectionMode === "multiple" ? (
        <span
          aria-hidden="true"
          className="flex size-4 shrink-0 items-center justify-center rounded-sm border border-primary text-primary-foreground transition-colors group-data-selected/facet-item:bg-primary group-not-data-selected/facet-item:bg-transparent"
        >
          <Combobox.ItemIndicator>
            <CheckIcon className="size-3" />
          </Combobox.ItemIndicator>
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="flex size-4 shrink-0 items-center justify-center text-primary"
        >
          <Combobox.ItemIndicator>
            <CheckIcon className="size-4" />
          </Combobox.ItemIndicator>
        </span>
      )}
      {icon ? (
        <span
          aria-hidden="true"
          className="flex size-4 shrink-0 items-center justify-center text-muted-foreground"
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {count !== undefined ? (
        <span className="ml-auto font-mono text-xs text-muted-foreground tabular-nums">
          {count}
        </span>
      ) : null}
    </Combobox.Item>
  )
}

export interface ResponsiveFacetedFilterGroupProps extends Omit<
  Combobox.Group.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveFacetedFilterGroup({
  className,
  ...props
}: ResponsiveFacetedFilterGroupProps) {
  return (
    <Combobox.Group
      data-slot="responsive-faceted-filter-group"
      className={cn("flex flex-col gap-0.5 py-1", className)}
      {...props}
    />
  )
}

export interface ResponsiveFacetedFilterGroupLabelProps extends Omit<
  Combobox.GroupLabel.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveFacetedFilterGroupLabel({
  className,
  ...props
}: ResponsiveFacetedFilterGroupLabelProps) {
  return (
    <Combobox.GroupLabel
      data-slot="responsive-faceted-filter-group-label"
      className={cn(
        "px-2 py-1 text-xs font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveFacetedFilterSeparatorProps extends Omit<
  ComponentProps<typeof Separator>,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveFacetedFilterSeparator({
  className,
  ...props
}: ResponsiveFacetedFilterSeparatorProps) {
  return (
    <Separator
      data-slot="responsive-faceted-filter-separator"
      className={cn("my-1", className)}
      {...props}
    />
  )
}

export interface ResponsiveFacetedFilterEmptyProps extends Omit<
  Combobox.Empty.Props,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Inline empty state rendered OUTSIDE `role="listbox"` (`Combobox.Empty`
 * live region). Uses `empty:p-0` instead of `hidden` so it renders cleanly in
 * `inline` mode without violating `axe-core` `aria-required-children`.
 */
export function ResponsiveFacetedFilterEmpty({
  className,
  ...props
}: ResponsiveFacetedFilterEmptyProps) {
  return (
    <Combobox.Empty
      data-slot="responsive-faceted-filter-empty"
      className={cn(
        "shrink-0 py-6 text-center text-sm text-muted-foreground empty:p-0",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveFacetedFilterLoadingProps extends Omit<
  Combobox.Status.Props,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Inline loading status built on `<Combobox.Status>`, rendered OUTSIDE
 * `role="listbox"`.
 */
export function ResponsiveFacetedFilterLoading({
  className,
  children = "Loading...",
  ...props
}: ResponsiveFacetedFilterLoadingProps) {
  return (
    <Combobox.Status
      data-slot="responsive-faceted-filter-loading"
      className={cn(
        "shrink-0 px-3 py-2 text-center text-xs text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </Combobox.Status>
  )
}

export interface ResponsiveFacetedFilterStatusProps extends Omit<
  Combobox.Status.Props,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Inline live status announcement built on `<Combobox.Status>`, rendered
 * OUTSIDE `role="listbox"`.
 */
export function ResponsiveFacetedFilterStatus({
  className,
  ...props
}: ResponsiveFacetedFilterStatusProps) {
  return (
    <Combobox.Status
      data-slot="responsive-faceted-filter-status"
      className={cn(
        "shrink-0 px-3 py-1.5 text-center text-xs text-muted-foreground empty:p-0",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveFacetedFilterFooterProps = SelectionCommitFooterProps

/**
 * Sticky Zone 3 footer composing `SelectionCommitFooter`.
 * - Auto-hides in `"immediate"` mode when `visibility="staged"` (default).
 * - Inside a `<ResponsiveFilters>` hub, defers atomic commit to the hub's own
 *   `ResponsiveFiltersFooter` unless `visibility="always"` is explicitly set.
 */
export function ResponsiveFacetedFilterFooter({
  visibility = "staged",
  className,
  ...props
}: ResponsiveFacetedFilterFooterProps) {
  const { state } = useResponsiveFacetedFilterContext()
  if (state.isHubMode && visibility === "staged") {
    return null
  }
  return (
    <SelectionCommitFooter
      data-slot="responsive-faceted-filter-footer"
      visibility={visibility}
      className={className}
      {...props}
    />
  )
}

export function ResponsiveFacetedFilterApply(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitApply
      data-slot="responsive-faceted-filter-apply"
      {...props}
    />
  )
}

export function ResponsiveFacetedFilterClear(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitClear
      data-slot="responsive-faceted-filter-clear"
      {...props}
    />
  )
}

export function ResponsiveFacetedFilterReset(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitReset
      data-slot="responsive-faceted-filter-reset"
      {...props}
    />
  )
}

export function ResponsiveFacetedFilterCancel(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitCancel
      data-slot="responsive-faceted-filter-cancel"
      {...props}
    />
  )
}

export const ResponsiveFacetedFilterClose = ResponsivePopoverClose
