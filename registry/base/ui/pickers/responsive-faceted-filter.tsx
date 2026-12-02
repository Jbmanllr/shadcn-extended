"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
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
  isDevEnvironment,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useTitleRegistry,
} from "@/components/ui/responsive-overlay"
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
  isFacetItemCollection,
  useOptionalResponsiveFilterSlice,
  useOptionalResponsiveFiltersMeta,
  useOptionalResponsiveFiltersSelector,
  type FacetItemCollection,
  type FacetOption,
  type HubFacetShellComponent,
  type ResponsiveFiltersState,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"

export { createFacetItems, type FacetItemCollection, type FacetOption }

export type ResponsiveFacetedFilterSelectionMode = "multiple" | "single"

export type ResponsiveFacetedFilterActions = ResponsivePopoverActions

type FacetValue = readonly string[] | string | null

const EMPTY_STRING_VALUES: readonly string[] = Object.freeze([])

const LOCKED_POPOVER_RESPONSIVE: ResponsiveOverlayInput<"popover"> =
  Object.freeze({ base: "popover" })

const PLUS_CIRCLE_ICON = (
  <PlusCircleIcon aria-hidden="true" data-icon="inline-start" />
)
const SEARCH_ICON = <SearchIcon aria-hidden="true" />
const CLEAR_SEARCH_ICON = <XIcon aria-hidden="true" />
const MULTIPLE_CHECK_ICON = <CheckIcon aria-hidden="true" className="size-3" />
const SINGLE_CHECK_ICON = <CheckIcon aria-hidden="true" className="size-4" />

interface FacetHubShellSnapshot {
  readonly surface: ResponsiveFiltersSurface
  readonly edge: EdgeDirection | undefined
  readonly isFacetActive: boolean
}

function areFacetHubShellSnapshotsEqual(
  a: FacetHubShellSnapshot,
  b: FacetHubShellSnapshot,
): boolean {
  return (
    a.surface === b.surface &&
    a.edge === b.edge &&
    a.isFacetActive === b.isFacetActive
  )
}

function toValuesArray(value: unknown): readonly string[] {
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === "string")
  }
  if (typeof value === "string" && value.length > 0) {
    return [value]
  }
  return EMPTY_STRING_VALUES
}

function areUnknownFacetValuesEqual(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return areSetValuesEqual(a, b)
  }
  return areValuesEqual(a, b)
}

function isUnknownFacetValueEmpty(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.length === 0
  }
  return value === null || value === undefined || value === ""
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
    readonly inputValue: string
    readonly hasTitle: boolean
    readonly hasInput: boolean
  }
  readonly actions: {
    readonly handleComboboxValueChange: (nextValues: string[]) => void
    readonly handleInputValueChange: (nextQuery: string) => void
    readonly clearQuery: () => void
    readonly registerTitle: (id?: string) => () => void
    readonly registerInput: () => () => void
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
    readonly HubFacetShell: HubFacetShellComponent | null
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
  readonly actionsRef?:
    RefObject<ResponsiveFacetedFilterActions | null> | undefined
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
 * - Inside `<ResponsiveFilters>`: subscribes to its own slice via
 *   `useOptionalResponsiveFilterSlice` / `useOptionalResponsiveFiltersSelector`
 *   (zero O(N) sibling re-renders), locks `responsive` to `"popover"` (zero
 *   `matchMedia` listeners), and delegates to `HubFacetShell` on Drawer/Sheet.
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
    actionsRef,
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

  const selectHubShellSnapshot = useCallback(
    (state: ResponsiveFiltersState): FacetHubShellSnapshot => ({
      surface: state.surface,
      edge: state.edge,
      isFacetActive:
        (state.surface === "drawer" || state.surface === "sheet") &&
        state.open &&
        name !== undefined &&
        state.activeFacet === name,
    }),
    [name],
  )

  const hubSnapshot = useOptionalResponsiveFiltersSelector(
    selectHubShellSnapshot,
    areFacetHubShellSnapshotsEqual,
  )
  const hubMeta = useOptionalResponsiveFiltersMeta()

  const isHubMode = hubSnapshot !== null
  const hubSurface = hubSnapshot?.surface ?? null
  const isHubAdapted = hubSurface === "drawer" || hubSurface === "sheet"
  const isHubFacetActive = hubSnapshot?.isFacetActive ?? false
  const hubEdge = hubSnapshot?.edge
  const HubFacetShell: HubFacetShellComponent | null = isHubAdapted
    ? (hubMeta?.HubFacetShell ?? null)
    : null

  const warnedHubConflictRef = useRef(false)
  const warnedMissingNameRef = useRef(false)

  const hasPerFacetState =
    props.value !== undefined ||
    props.defaultValue !== undefined ||
    props.onValueChange !== undefined
  const hasHubState = hubMeta?.hasHubState ?? false
  const facetTitleString = typeof title === "string" ? title : undefined

  useEffect(() => {
    if (!isDevEnvironment() || !isHubMode) {
      return
    }
    if (hasPerFacetState && !warnedHubConflictRef.current) {
      warnedHubConflictRef.current = true
      const facetLabel = name ?? facetTitleString ?? "unnamed"
      if (!hasHubState) {
        console.warn(
          `[shadcn-extended] ResponsiveFacetedFilter: \`value\`/\`defaultValue\`/\`onValueChange\` was supplied on facet "${facetLabel}" inside a ResponsiveFilters hub without hub-level state. Lift filter state to <ResponsiveFilters value={...} onValueChange={...}> instead; per-facet state props are ignored inside a hub.`,
        )
      } else {
        console.warn(
          `[shadcn-extended] ResponsiveFacetedFilter: \`value\`/\`defaultValue\`/\`onValueChange\` was supplied on facet "${facetLabel}" inside a ResponsiveFilters hub. Per-facet state props are ignored because the enclosing hub owns filter state.`,
        )
      }
    }
    if (name === undefined && !warnedMissingNameRef.current) {
      warnedMissingNameRef.current = true
      console.warn(
        "[shadcn-extended] ResponsiveFacetedFilter: Missing `name` prop while nested inside a ResponsiveFilters hub. Pass `name` matching a key of the hub filter record to bind slice state.",
      )
    }
  }, [facetTitleString, hasHubState, hasPerFacetState, isHubMode, name])

  const effectiveResponsive: ResponsiveOverlayInput<"popover"> | undefined =
    isHubMode ? LOCKED_POPOVER_RESPONSIVE : responsive

  const resolvedSurface = useResponsiveSurface(effectiveResponsive, "popover")
  const inputCapability = useInputCapability()
  const isCoarse = inputCapability === "coarse"

  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const isOpen = isOpenControlled ? openProp : uncontrolledOpen

  const isInputControlled = inputValueProp !== undefined
  const [uncontrolledInputValue, setUncontrolledInputValue] =
    useState(defaultInputValue)

  // Reset uncontrolled search query synchronously when the mobile hub facet
  // transitions out of active (`activeFacet !== name` or hub closes) so stale
  // queries never persist across reopen.
  const [prevHubFacetActive, setPrevHubFacetActive] =
    useState<boolean>(isHubFacetActive)
  if (prevHubFacetActive !== isHubFacetActive) {
    setPrevHubFacetActive(isHubFacetActive)
    if (
      prevHubFacetActive &&
      !isHubFacetActive &&
      !isInputControlled &&
      uncontrolledInputValue !== ""
    ) {
      setUncontrolledInputValue("")
    }
  }

  const inputValue = isInputControlled ? inputValueProp : uncontrolledInputValue

  const internalPopoverActionsRef = useRef<ResponsivePopoverActions | null>(
    null,
  )
  const effectivePopoverActionsRef = actionsRef ?? internalPopoverActionsRef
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
    }
    effectivePopoverActionsRef.current?.close()
  }, [effectivePopoverActionsRef, isOpenControlled, resetUncontrolledQuery])

  const valueProp = props.value
  const defaultValueProp = props.defaultValue
  const singleOnValueChange =
    props.selectionMode === "single" ? props.onValueChange : undefined
  const multipleOnValueChange =
    props.selectionMode === "single" ? undefined : props.onValueChange

  const handleStandaloneValueChange = useCallback(
    (next: FacetValue) => {
      if (selectionMode === "single") {
        const normalized =
          typeof next === "string" && next.length > 0 ? next : null
        singleOnValueChange?.(normalized)
      } else {
        const normalized = Array.isArray(next) ? [...next] : []
        multipleOnValueChange?.(normalized)
      }
    },
    [multipleOnValueChange, selectionMode, singleOnValueChange],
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
    isEqual: areUnknownFacetValuesEqual,
    isEmpty: isUnknownFacetValueEmpty,
    closeOnCommit: true,
    closeOnImmediateSelect: selectionMode === "single",
    requestClose,
    onCancel,
    onDirtyDismissAttempt,
    initialFocusRef: inputRef,
    popupRef,
  })

  const hubActiveSurface =
    hubSurface === null
      ? undefined
      : hubSurface === "bar"
        ? ("native" as const)
        : normalizeCommitSurface(hubSurface)

  const hubSliceOptions = useMemo(
    () => ({
      emptyValue,
      isEqual: areUnknownFacetValuesEqual,
      isEmpty: isUnknownFacetValueEmpty,
      activeSurface: hubActiveSurface,
    }),
    [emptyValue, hubActiveSurface],
  )

  const hubSliceCommit = useOptionalResponsiveFilterSlice<
    Record<string, FacetValue>,
    string
  >(name, hubSliceOptions)

  const commitContext = hubSliceCommit ?? standaloneCommit.contextValue

  const draftValues = useMemo(
    () => toValuesArray(commitContext.state.value),
    [commitContext.state.value],
  )
  const committedValues = useMemo(
    () => toValuesArray(commitContext.state.committedValue),
    [commitContext.state.committedValue],
  )

  const typedCollection = useMemo<FacetItemCollection<
    TItem,
    string
  > | null>(() => {
    if (items === undefined) {
      return null
    }
    if (isFacetItemCollection<TItem, string>(items)) {
      return items
    }
    return createFacetItems<TItem, string>(items)
  }, [items])

  const collection: FacetItemCollection<FacetOption<string>, string> | null =
    typedCollection

  const comboboxItems = useMemo(() => {
    if (collection === null) {
      return undefined
    }
    return Combobox.createItems(collection.items, {
      getValue: (item) => item.value,
      getLabel: (item) => item.label,
    })
  }, [collection])

  const normalizedFilter = useMemo<
    null | ((item: FacetOption<string>, query: string) => boolean) | undefined
  >(() => {
    if (filterProp === null || filterProp === undefined) {
      return filterProp
    }
    return (item, query) => {
      const typedItem = typedCollection?.getItem(item.value)
      if (typedItem === undefined) {
        return false
      }
      return filterProp(typedItem, query)
    }
  }, [filterProp, typedCollection])

  const selectCommitValue = commitContext.actions.select
  const commitModeState = commitContext.state.mode
  const isHubBar = hubSurface === "bar"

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
        selectCommitValue(latest)
        if (isHubBar && commitModeState === "immediate") {
          requestClose()
        }
        return
      }
      selectCommitValue(nextValues)
    },
    [
      commitModeState,
      disabled,
      isHubBar,
      requestClose,
      selectCommitValue,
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

  const { hasMountedTitle: hasTitle, registerTitle } = useTitleRegistry()

  const [mountedInputCount, setMountedInputCount] = useState(0)
  const registerInput = useCallback(() => {
    setMountedInputCount((count) => count + 1)
    return () => {
      setMountedInputCount((count) => Math.max(0, count - 1))
    }
  }, [])
  const hasInput = mountedInputCount > 0

  const { handleOpenChange: handleStandaloneOpenChange } = standaloneCommit

  const handlePopoverOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsivePopoverChangeEventDetails) => {
      if (!isHubMode) {
        handleStandaloneOpenChange(nextOpen, details)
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
      handleStandaloneOpenChange,
      isHubMode,
      isOpenControlled,
      onOpenChange,
      resetUncontrolledQuery,
    ],
  )

  const pickerSurface: PickerSurfaceKind = isHubAdapted
    ? normalizeCommitSurface(hubSurface)
    : normalizeCommitSurface(resolvedSurface.surface)

  const edge: EdgeDirection | undefined = isHubAdapted
    ? hubEdge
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
        inputValue,
        hasTitle,
        hasInput,
      },
      actions: {
        handleComboboxValueChange,
        handleInputValueChange,
        clearQuery,
        registerTitle,
        registerInput,
      },
      meta: {
        collection,
        comboboxItems,
        filter: normalizedFilter,
        locale,
        inputRef,
        listRef,
        popupRef,
        initialFocus,
        resolveInitialFocusTarget,
        HubFacetShell,
        commitContext,
      },
    }),
    [
      HubFacetShell,
      clearQuery,
      collection,
      comboboxItems,
      commitContext,
      committedValues,
      disabled,
      draftValues,
      edge,
      handleComboboxValueChange,
      handleInputValueChange,
      hasInput,
      hasTitle,
      icon,
      initialFocus,
      inputValue,
      isCoarse,
      isHubAdapted,
      isHubMode,
      locale,
      name,
      normalizedFilter,
      pickerSurface,
      registerInput,
      registerTitle,
      resolveInitialFocusTarget,
      resolvedSurface.surface,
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
          actionsRef={effectivePopoverActionsRef}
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
 * - Preserves stock `Button` and `Badge` `data-slot` attributes and expands
 *   touch hit area to >= 44px on coarse pointers.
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
          data-faceted-filter-part="trigger"
          data-active={count > 0 ? "" : undefined}
          variant={variant}
          size={size}
          disabled={resolvedDisabled}
          className={cn(
            "relative border-dashed any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-y-2 any-pointer-coarse:after:inset-x-0",
            className,
          )}
          {...props}
        />
      }
    >
      {children ?? (
        <>
          {state.icon ?? PLUS_CIRCLE_ICON}
          <span>{state.title ?? state.name ?? "Filter"}</span>
          {count > 0 ? (
            <>
              <Separator orientation="vertical" className="mx-1 h-4" />
              <Badge
                variant="secondary"
                data-faceted-filter-part="count-mobile"
                className="rounded-sm font-normal tabular-nums lg:hidden"
              >
                {count}
                <span className="sr-only"> selected</span>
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
  "initialFocus" | "finalFocus" | "showCloseButton"
> {
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: ResponsivePopoverContentProps["initialFocus"]
  readonly finalFocus?: ResponsivePopoverContentProps["finalFocus"]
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
 *   `initialFocus` (falling back to `listRef` / `popupRef` when searchless),
 *   `finalFocus`, and `showCloseButton`.
 * - Hub `"drawer"` / `"sheet"`: delegates directly to `HubFacetShell`.
 */
export function ResponsiveFacetedFilterContent({
  align = "start",
  side = "bottom",
  sideOffset = 4,
  showCloseButton = true,
  initialFocus: initialFocusProp,
  finalFocus,
  className,
  ref,
  children,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: ResponsiveFacetedFilterContentProps) {
  const { state, meta } = useResponsiveFacetedFilterContext()
  const mergedPopupRef = useMergedRefs(meta.popupRef, ref)

  if (state.isHubAdapted && meta.HubFacetShell !== null) {
    const HubFacetShell = meta.HubFacetShell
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
      ref={mergedPopupRef}
      align={align}
      side={side}
      sideOffset={sideOffset}
      showCloseButton={showCloseButton}
      initialFocus={initialFocusProp ?? meta.initialFocus}
      finalFocus={finalFocus}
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
      data-faceted-filter-part="header"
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
  const { registerTitle } = actions
  const { isHubAdapted } = state
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId

  useIsomorphicLayoutEffect(() => {
    if (isHubAdapted) {
      return
    }
    return registerTitle(resolvedId)
  }, [isHubAdapted, registerTitle, resolvedId])

  if (isHubAdapted) {
    return null
  }
  return (
    <ResponsivePopoverTitle
      id={resolvedId}
      data-faceted-filter-part="title"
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
      data-faceted-filter-part="description"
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
 * Preserves stock `data-slot="input-group-control"` on `<InputGroupInput>` so
 * `InputGroup` keyboard focus rings remain intact, and registers itself so
 * `ResponsiveFacetedFilterList` knows whether to expose `tabIndex={0}` for
 * searchless keyboard navigation.
 */
export function ResponsiveFacetedFilterInput({
  placeholder = "Search...",
  clearLabel = "Clear search",
  className,
  ref,
  ...props
}: ResponsiveFacetedFilterInputProps) {
  const { state, actions, meta } = useResponsiveFacetedFilterContext()
  const { registerInput } = actions
  const mergedInputRef = useMergedRefs(meta.inputRef, ref)

  useIsomorphicLayoutEffect(() => registerInput(), [registerInput])

  return (
    <ResponsivePickerHeader
      data-slot="responsive-faceted-filter-input-wrapper"
      className="border-b border-border p-2"
    >
      <InputGroup data-base-ui-swipe-ignore="">
        <InputGroupAddon align="inline-start">{SEARCH_ICON}</InputGroupAddon>
        <Combobox.Input
          ref={mergedInputRef}
          placeholder={placeholder}
          render={
            <InputGroupInput
              data-faceted-filter-part="input"
              className={className}
            />
          }
          {...props}
        />
        {state.inputValue.length > 0 ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              disabled={state.disabled}
              aria-label={clearLabel}
              onClick={actions.clearQuery}
              className={cn(
                "relative pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5",
                state.pickerSurface !== "native" &&
                  "after:absolute after:-inset-2.5",
              )}
            >
              {CLEAR_SEARCH_ICON}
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
 * `<Combobox.List>`. Registers `listRef` for searchless `initialFocus` fallback,
 * sets `tabIndex={0}` when no search input is mounted so searchless facets are
 * reachable via Tab/Shift+Tab, and preserves keyboard navigation.
 */
export function ResponsiveFacetedFilterList({
  className,
  ref,
  tabIndex,
  onKeyDown,
  children,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: ResponsiveFacetedFilterListProps) {
  const { state, meta } = useResponsiveFacetedFilterContext()
  const mergedListRef = useMergedRefs(meta.listRef, ref)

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
        ref={mergedListRef}
        data-slot="responsive-faceted-filter-list"
        tabIndex={tabIndex ?? (state.hasInput ? -1 : 0)}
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

  return (
    <Combobox.Item
      ref={ref}
      value={value}
      data-slot="responsive-faceted-filter-item"
      data-surface={state.pickerSurface}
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
          <Combobox.ItemIndicator>{MULTIPLE_CHECK_ICON}</Combobox.ItemIndicator>
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="flex size-4 shrink-0 items-center justify-center text-primary"
        >
          <Combobox.ItemIndicator>{SINGLE_CHECK_ICON}</Combobox.ItemIndicator>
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
      data-faceted-filter-part="separator"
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
