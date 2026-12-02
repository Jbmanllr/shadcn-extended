"use client"

import {
  use,
  useCallback,
  useEffect,
  useRef,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react"
import { Combobox } from "@base-ui/react/combobox"
import { cn } from "cn"
import {
  CheckIcon,
  MinusIcon,
  RotateCcwIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  FacetedFilterViewportContext,
  useFacetedFilterInternal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
} from "@/components/ui/faceted-filter-core"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  isGroupedFacetItems,
  type FacetGroup,
  type FacetOption,
} from "@/lib/facet-items"

const SEARCH_ICON = <SearchIcon aria-hidden="true" />
const CLEAR_ICON = <XIcon aria-hidden="true" />
const MULTIPLE_CHECK_ICON = <CheckIcon aria-hidden="true" className="size-3" />
const MULTIPLE_MINUS_ICON = <MinusIcon aria-hidden="true" className="size-3" />
const SINGLE_CHECK_ICON = <CheckIcon aria-hidden="true" className="size-4" />
const RETRY_ICON = <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />

const TYPEAHEAD_RESET_MS = 500

type ButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]
type ComboboxItemClickCaptureEvent = Parameters<
  NonNullable<Combobox.Item.Props["onClickCapture"]>
>[0]
type ComboboxInputKeyDownEvent = Parameters<
  NonNullable<Combobox.Input.Props["onKeyDown"]>
>[0]
type ComboboxListKeyDownEvent = Parameters<
  NonNullable<Combobox.List.Props["onKeyDown"]>
>[0]

export interface FacetedFilterInputProps extends Omit<
  Combobox.Input.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly clearLabel?: string | undefined
  readonly ref?: Ref<HTMLInputElement> | undefined
}

/**
 * Optional Zone 1 pinned search input built on host `InputGroup` +
 * `<Combobox.Input>`. Preserves `data-slot="input-group-control"` on
 * `<InputGroupInput>`, stays enabled while `isLoading`, applies
 * `any-pointer-coarse:[&_input]:text-base` on the wrapper, and implements
 * 2-step `Escape` (clear non-empty query first, bubble on empty).
 */
export function FacetedFilterInput({
  placeholder = "Search...",
  clearLabel = "Clear search",
  disabled: disabledProp,
  onKeyDown,
  className,
  ref,
  ...props
}: FacetedFilterInputProps) {
  const { state, actions, meta } = useFacetedFilterInternal()
  const { registerInput } = actions
  const attachInputCallback = useCallback(
    (element: HTMLInputElement | null) => {
      meta.attachInput(element)
    },
    [meta],
  )
  const mergedInputRef = useMergedRefs(attachInputCallback, ref)

  useIsomorphicLayoutEffect(() => registerInput(), [registerInput])

  const resolvedDisabled = disabledProp ?? state.disabled

  const handleKeyDown = (event: ComboboxInputKeyDownEvent) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) {
      return
    }
    if (event.key === "Escape" && state.inputValue.length > 0) {
      event.preventDefault()
      event.stopPropagation()
      actions.clearQuery("escape", event.nativeEvent)
    }
  }

  const inputGroup = (
    <InputGroup data-base-ui-swipe-ignore="">
      <InputGroupAddon align="inline-start">{SEARCH_ICON}</InputGroupAddon>
      <Combobox.Input
        ref={mergedInputRef}
        disabled={resolvedDisabled}
        placeholder={placeholder}
        onKeyDown={handleKeyDown}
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
            disabled={resolvedDisabled}
            aria-label={clearLabel}
            onClick={(event) => {
              actions.clearQuery("clear-button", event.nativeEvent)
            }}
            className={cn(
              "relative any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-2.5",
              state.pickerSurface !== "native" &&
                "after:absolute after:-inset-2.5",
            )}
          >
            {CLEAR_ICON}
          </InputGroupButton>
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  )

  if (meta.adapter.renderInputWrapper !== undefined) {
    return meta.adapter.renderInputWrapper(inputGroup)
  }

  return (
    <div
      data-slot="faceted-filter-input-wrapper"
      className="shrink-0 border-b border-border p-2 any-pointer-coarse:[&_input]:text-base"
    >
      {inputGroup}
    </div>
  )
}

export interface FacetedFilterListProps extends Omit<
  Combobox.List.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

function dispatchSyntheticListKey(element: HTMLElement, key: string): void {
  element.dispatchEvent(
    new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
    }),
  )
}

function navigateListToIndex(
  listElement: HTMLElement,
  currentIndex: number,
  targetIndex: number,
  totalCount: number,
): void {
  if (
    targetIndex < 0 ||
    targetIndex >= totalCount ||
    targetIndex === currentIndex
  ) {
    return
  }

  const distFromStart = targetIndex
  const distFromEnd = totalCount - 1 - targetIndex
  const distFromCurrent =
    currentIndex >= 0
      ? Math.abs(targetIndex - currentIndex)
      : Number.POSITIVE_INFINITY

  if (distFromCurrent <= distFromStart && distFromCurrent <= distFromEnd) {
    const key = targetIndex > currentIndex ? "ArrowDown" : "ArrowUp"
    for (let step = 0; step < distFromCurrent; step += 1) {
      dispatchSyntheticListKey(listElement, key)
    }
    return
  }

  if (distFromStart <= distFromEnd) {
    dispatchSyntheticListKey(listElement, "Home")
    for (let step = 0; step < distFromStart; step += 1) {
      dispatchSyntheticListKey(listElement, "ArrowDown")
    }
    return
  }

  dispatchSyntheticListKey(listElement, "End")
  for (let step = 0; step < distFromEnd; step += 1) {
    dispatchSyntheticListKey(listElement, "ArrowUp")
  }
}

/**
 * Zone 2 listbox built on `<Combobox.List>`. Exposes `tabIndex={0}` when no
 * search input is mounted and provides Space toggle + 500 ms `Intl.Collator`
 * prefix typeahead for searchless facets.
 */
export function FacetedFilterList({
  className,
  ref,
  tabIndex,
  onKeyDown,
  children,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: FacetedFilterListProps) {
  const { state, meta } = useFacetedFilterInternal()
  const isInsideViewport = use(FacetedFilterViewportContext)
  const attachListCallback = useCallback(
    (element: HTMLDivElement | null) => {
      meta.attachList(element)
    },
    [meta],
  )
  const attachScrollCallback = useCallback(
    (element: HTMLDivElement | null) => {
      meta.attachScrollContainer(element)
    },
    [meta],
  )
  const mergedListRef = useMergedRefs(attachListCallback, ref)
  const collatorFilter = Combobox.useFilter({ locale: meta.locale })

  const typeaheadBufferRef = useRef("")
  const typeaheadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (typeaheadTimerRef.current !== null) {
        clearTimeout(typeaheadTimerRef.current)
      }
    }
  }, [])

  let fallbackAriaLabel: string | undefined = ariaLabelProp
  if (fallbackAriaLabel === undefined && ariaLabelledByProp === undefined) {
    if (typeof state.title === "string" && state.title.length > 0) {
      fallbackAriaLabel = state.title
    } else if (state.name !== undefined && state.name.length > 0) {
      fallbackAriaLabel = state.name
    } else {
      fallbackAriaLabel = "Filter options"
    }
  }

  const handleKeyDown = (event: ComboboxListKeyDownEvent) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || state.disabled) {
      return
    }

    if (event.target !== event.currentTarget) {
      return
    }

    if (event.key === " " && typeaheadBufferRef.current.length === 0) {
      const highlighted = event.currentTarget.querySelector<HTMLElement>(
        '[role="option"][data-highlighted]',
      )
      if (highlighted !== null) {
        event.preventDefault()
        highlighted.click()
      }
      return
    }

    if (
      !state.hasInput &&
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      const nextBuffer = typeaheadBufferRef.current + event.key
      typeaheadBufferRef.current = nextBuffer

      if (typeaheadTimerRef.current !== null) {
        clearTimeout(typeaheadTimerRef.current)
      }
      typeaheadTimerRef.current = setTimeout(() => {
        typeaheadBufferRef.current = ""
        typeaheadTimerRef.current = null
      }, TYPEAHEAD_RESET_MS)

      event.preventDefault()

      if (meta.runSearchlessTypeahead(nextBuffer, event.nativeEvent)) {
        return
      }

      const options = Array.from(
        event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'),
      )
      if (options.length === 0) {
        return
      }

      const currentIndex = options.findIndex((el) =>
        el.hasAttribute("data-highlighted"),
      )
      const startIndex =
        nextBuffer.length === 1 && currentIndex >= 0
          ? (currentIndex + 1) % options.length
          : Math.max(0, currentIndex)

      let matchIndex = -1
      for (let offset = 0; offset < options.length; offset += 1) {
        const candidateIndex = (startIndex + offset) % options.length
        const candidate = options[candidateIndex]
        const labelText =
          candidate?.getAttribute("data-label") ??
          candidate?.textContent?.trim() ??
          ""
        if (collatorFilter.startsWith(labelText, nextBuffer)) {
          matchIndex = candidateIndex
          break
        }
      }

      if (matchIndex !== -1) {
        navigateListToIndex(
          event.currentTarget,
          currentIndex,
          matchIndex,
          options.length,
        )
      }
    }
  }

  const listElement = (
    <Combobox.List
      ref={mergedListRef}
      data-slot="faceted-filter-list"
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
  )

  if (isInsideViewport) {
    return listElement
  }

  if (meta.adapter.renderScrollWrapper !== undefined) {
    return meta.adapter.renderScrollWrapper({
      scrollRef: attachScrollCallback,
      className: "has-[[data-slot=faceted-filter-list][data-empty]]:flex-none",
      children: listElement,
    })
  }

  return (
    <div
      ref={attachScrollCallback}
      data-slot="faceted-filter-viewport"
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain has-[[data-slot=faceted-filter-list][data-empty]]:flex-none"
    >
      {listElement}
    </div>
  )
}

export interface FacetedFilterItemProps extends Omit<
  Combobox.Item.Props,
  "className" | "value"
> {
  readonly value: string
  readonly icon?: ReactNode | undefined
  readonly count?: number | ReactNode | undefined
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

export function FacetedFilterItem({
  value,
  icon,
  count,
  disabled: disabledProp,
  index,
  "aria-setsize": ariaSetSizeProp,
  "aria-posinset": ariaPosInSetProp,
  onClickCapture,
  className,
  children,
  ref,
  ...props
}: FacetedFilterItemProps) {
  const { state, actions } = useFacetedFilterInternal()

  const isSelected = state.draftValues.includes(value)
  const selectionLock = actions.getItemLock(value, isSelected)
  const isSingleMinLock =
    selectionLock === "min" && state.selectionMode === "single"
  const isBoundDisabled = selectionLock !== undefined && !isSingleMinLock
  const resolvedDisabled = Boolean(disabledProp) || isBoundDisabled

  const shouldEmitSetPosition =
    index !== undefined && (state.virtualized || state.hasMore)
  const resolvedAriaPosInSet =
    ariaPosInSetProp ?? (shouldEmitSetPosition ? index + 1 : undefined)
  const resolvedAriaSetSize =
    ariaSetSizeProp ??
    (shouldEmitSetPosition
      ? state.totalCount !== undefined
        ? Math.max(
            state.displayedLeafCount,
            state.totalCount + state.pinnedOutOfWindowCount,
          )
        : state.hasMore
          ? -1
          : state.displayedLeafCount
      : undefined)

  const handleClickCapture = (event: ComboboxItemClickCaptureEvent) => {
    onClickCapture?.(event)
    if (
      isBoundDisabled &&
      !disabledProp &&
      !state.disabled &&
      selectionLock !== undefined
    ) {
      actions.notifySelectionLimit(
        selectionLock === "max" ? "max-blocked" : "min-blocked",
        value,
      )
    }
  }

  const singleMinAriaProps = isSingleMinLock
    ? ({ "aria-disabled": "true" } as const)
    : undefined

  return (
    <Combobox.Item
      ref={ref}
      value={value}
      index={index}
      disabled={resolvedDisabled}
      {...singleMinAriaProps}
      aria-setsize={resolvedAriaSetSize}
      aria-posinset={resolvedAriaPosInSet}
      data-slot="faceted-filter-item"
      data-surface={state.pickerSurface}
      data-selection-locked={selectionLock}
      data-label={typeof children === "string" ? children : undefined}
      onClickCapture={handleClickCapture}
      className={cn(
        "group/facet-item relative flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none transition-colors",
        "data-highlighted:bg-accent data-highlighted:text-accent-foreground",
        selectionLock === undefined && "data-disabled:pointer-events-none",
        selectionLock !== undefined && "cursor-not-allowed",
        "data-disabled:opacity-50 data-disabled:data-highlighted:opacity-80",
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
          className="flex size-4 shrink-0 items-center justify-center rounded-sm border border-primary bg-transparent text-primary-foreground transition-colors group-aria-selected/facet-item:bg-primary"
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
          className="flex size-4 shrink-0 items-center justify-center text-muted-foreground group-data-highlighted/facet-item:text-accent-foreground"
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {count != null ? (
        <span className="ml-auto font-mono text-xs text-muted-foreground tabular-nums group-data-highlighted/facet-item:text-accent-foreground">
          {count}
        </span>
      ) : null}
    </Combobox.Item>
  )
}

export interface FacetedFilterGroupProps extends Omit<
  Combobox.Group.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function FacetedFilterGroup({
  className,
  ...props
}: FacetedFilterGroupProps) {
  return (
    <Combobox.Group
      data-slot="faceted-filter-group"
      className={cn("flex flex-col gap-0.5 py-1", className)}
      {...props}
    />
  )
}

export interface FacetedFilterGroupLabelProps extends Omit<
  Combobox.GroupLabel.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function FacetedFilterGroupLabel({
  className,
  ...props
}: FacetedFilterGroupLabelProps) {
  return (
    <Combobox.GroupLabel
      data-slot="faceted-filter-group-label"
      className={cn(
        "px-2 py-1 text-xs font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}

export type FacetedFilterCollectionProps = Combobox.Collection.Props

export function FacetedFilterCollection(props: FacetedFilterCollectionProps) {
  return <Combobox.Collection {...props} />
}

export interface FacetedFilterSeparatorProps extends Omit<
  Combobox.Separator.Props,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Wraps `<Combobox.Separator>` (`role="presentation"`) so visual dividers
 * inside `role="listbox"` remain 100% `axe-core` `aria-required-children` clean.
 */
export function FacetedFilterSeparator({
  className,
  ...props
}: FacetedFilterSeparatorProps) {
  return (
    <Combobox.Separator
      data-slot="faceted-filter-separator"
      className={cn("my-1 h-px bg-border", className)}
      {...props}
    />
  )
}

export interface FacetedFilterEmptyContext {
  readonly inputValue: string
  readonly isEmptyQuery: boolean
}

export interface FacetedFilterEmptyProps extends Omit<
  Combobox.Empty.Props,
  "className" | "children"
> {
  readonly className?: string | undefined
  readonly children?:
    ReactNode | ((ctx: FacetedFilterEmptyContext) => ReactNode) | undefined
}

/**
 * Permanently mounted empty state rendered OUTSIDE `role="listbox"`.
 * Automatically suppresses empty output while `isLoading || hasError`.
 */
export function FacetedFilterEmpty({
  className,
  children,
  ...props
}: FacetedFilterEmptyProps) {
  const { state } = useFacetedFilterInternal()

  const shouldRenderContent = !state.isLoading && !state.hasError
  const resolvedChildren = shouldRenderContent
    ? typeof children === "function"
      ? children({
          inputValue: state.inputValue,
          isEmptyQuery: state.inputValue.trim().length === 0,
        })
      : children
    : null

  return (
    <Combobox.Empty
      data-slot="faceted-filter-empty"
      className={cn(
        "shrink-0 py-6 text-center text-sm text-muted-foreground empty:p-0",
        className,
      )}
      {...props}
    >
      {resolvedChildren}
    </Combobox.Empty>
  )
}

export interface FacetedFilterLoadingProps extends Omit<
  Combobox.Status.Props,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Permanently mounted loading indicator rendered OUTSIDE `role="listbox"`.
 * When `isLoading` is controlled on the root, displays only while loading.
 */
export function FacetedFilterLoading({
  className,
  children = "Loading...",
  ...props
}: FacetedFilterLoadingProps) {
  const { state } = useFacetedFilterInternal()
  const shouldShow = state.isLoadingControlled ? state.isLoading : true

  return (
    <Combobox.Status
      data-slot="faceted-filter-loading"
      className={cn(
        "shrink-0 px-3 py-2 text-center text-xs text-muted-foreground empty:p-0",
        className,
      )}
      {...props}
    >
      {shouldShow ? children : null}
    </Combobox.Status>
  )
}

export interface FacetedFilterStatusProps extends Omit<
  Combobox.Status.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function FacetedFilterStatus({
  className,
  ...props
}: FacetedFilterStatusProps) {
  return (
    <Combobox.Status
      data-slot="faceted-filter-status"
      className={cn(
        "shrink-0 px-3 py-1.5 text-center text-xs text-muted-foreground empty:p-0",
        className,
      )}
      {...props}
    />
  )
}

export interface FacetedFilterErrorProps extends Omit<
  ComponentProps<"div">,
  "className" | "children"
> {
  readonly className?: string | undefined
  readonly children?: ReactNode | ((error: unknown) => ReactNode) | undefined
}

/**
 * Permanently mounted non-destructive error region rendered OUTSIDE
 * `role="listbox"`. Displays children only when `state.hasError` is true.
 */
export function FacetedFilterError({
  className,
  children,
  ...props
}: FacetedFilterErrorProps) {
  const { state } = useFacetedFilterInternal()

  const content = state.hasError
    ? typeof children === "function"
      ? children(state.error)
      : (children ?? "Unable to load options.")
    : null

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-slot="faceted-filter-error"
      className={cn(
        "flex shrink-0 flex-col items-center gap-2 px-3 py-3 text-center text-xs text-destructive empty:p-0",
        className,
      )}
      {...props}
    >
      {content}
    </div>
  )
}

export interface FacetedFilterRetryProps extends Omit<
  ComponentProps<typeof Button>,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Keyboard-reachable retry button rendered inside `<FacetedFilterError>`
 * outside `role="listbox"`. Invokes `onRetry` from the root.
 */
export function FacetedFilterRetry({
  variant = "outline",
  size = "xs",
  onClick,
  disabled: disabledProp,
  className,
  children,
  ...props
}: FacetedFilterRetryProps) {
  const { state, actions } = useFacetedFilterInternal()

  const handleClick = (event: ButtonClickEvent) => {
    onClick?.(event)
    if (event.defaultPrevented) {
      return
    }
    actions.retry()
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={disabledProp ?? (state.disabled || state.isLoading)}
      data-slot="faceted-filter-retry"
      onClick={handleClick}
      className={className}
      {...props}
    >
      {children ?? (
        <>
          {RETRY_ICON}
          <span>Retry</span>
        </>
      )}
    </Button>
  )
}

export interface FacetedFilterSelectAllProps extends Omit<
  ComponentProps<"button">,
  "className" | "role" | "aria-checked" | "type"
> {
  readonly selectAllLabel?: ReactNode | undefined
  readonly deselectAllLabel?: ReactNode | undefined
  readonly className?: string | undefined
}

function flattenFilteredOptions(
  filtered: readonly (FacetOption<string> | FacetGroup<FacetOption<string>>)[],
): readonly FacetOption<string>[] {
  if (filtered.length === 0) {
    return []
  }
  if (
    isGroupedFacetItems(filtered as readonly FacetGroup<FacetOption<string>>[])
  ) {
    const flat: FacetOption<string>[] = []
    for (const group of filtered as readonly FacetGroup<
      FacetOption<string>
    >[]) {
      for (const item of group.items) {
        flat.push(item)
      }
    }
    return flat
  }
  return filtered as readonly FacetOption<string>[]
}

/**
 * Tri-state `role="checkbox"` bulk-selection control rendered OUTSIDE
 * `role="listbox"`. Operates strictly on filtered non-disabled items while
 * preserving out-of-filter selections, disables when bounds would be violated,
 * returns `null` in `single` mode or incomplete paginated lists, and never
 * intercepts `Cmd/Ctrl+A`.
 */
export function FacetedFilterSelectAll({
  selectAllLabel = "Select all",
  deselectAllLabel = "Deselect all",
  disabled: disabledProp,
  onClick,
  className,
  children,
  ...props
}: FacetedFilterSelectAllProps) {
  const { state, actions } = useFacetedFilterInternal()
  const rawFiltered = Combobox.useFilteredItems<
    FacetOption<string> | FacetGroup<FacetOption<string>>
  >()

  if (state.selectionMode === "single" || state.isIncomplete) {
    return null
  }

  const filteredLeafItems = flattenFilteredOptions(rawFiltered)
  const selectableValues: string[] = []
  for (const item of filteredLeafItems) {
    if (!item.disabled) {
      selectableValues.push(item.value)
    }
  }

  const selectableSet = new Set(selectableValues)
  const selectedSet = new Set(state.draftValues)
  let selectedInFilterCount = 0
  for (const val of selectableValues) {
    if (selectedSet.has(val)) {
      selectedInFilterCount += 1
    }
  }

  const allSelected =
    selectableValues.length > 0 &&
    selectedInFilterCount === selectableValues.length
  const someSelected = selectedInFilterCount > 0 && !allSelected
  const ariaChecked: "true" | "false" | "mixed" = allSelected
    ? "true"
    : someSelected
      ? "mixed"
      : "false"

  const preservedValues = state.draftValues.filter(
    (val) => !selectableSet.has(val),
  )
  const targetValues = allSelected
    ? preservedValues
    : [...preservedValues, ...selectableValues]

  const wouldViolateMax =
    !allSelected &&
    state.maxSelection !== undefined &&
    targetValues.length > state.maxSelection
  const wouldViolateMin =
    allSelected &&
    !state.isExactCountMultiple &&
    state.minSelection > 0 &&
    targetValues.length < state.minSelection

  const resolvedDisabled =
    Boolean(disabledProp) ||
    state.disabled ||
    selectableValues.length === 0 ||
    wouldViolateMax ||
    wouldViolateMin

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event)
    if (event.defaultPrevented || resolvedDisabled) {
      return
    }
    actions.selectValues(targetValues)
  }

  return (
    <div
      data-slot="faceted-filter-select-all-wrapper"
      className="shrink-0 border-b border-border p-1"
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={ariaChecked}
        disabled={resolvedDisabled}
        data-slot="faceted-filter-select-all"
        data-state={ariaChecked}
        onClick={handleClick}
        className={cn(
          "flex w-full cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-medium outline-none select-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground disabled:pointer-events-none disabled:opacity-50",
          state.pickerSurface !== "native" && "min-h-11 px-3",
          className,
        )}
        {...props}
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex size-4 shrink-0 items-center justify-center rounded-sm border border-primary transition-colors",
            ariaChecked !== "false"
              ? "bg-primary text-primary-foreground"
              : "bg-transparent text-primary-foreground",
          )}
        >
          {ariaChecked === "true"
            ? MULTIPLE_CHECK_ICON
            : ariaChecked === "mixed"
              ? MULTIPLE_MINUS_ICON
              : null}
        </span>
        <span className="min-w-0 flex-1 truncate">
          {children ?? (allSelected ? deselectAllLabel : selectAllLabel)}
        </span>
      </button>
    </div>
  )
}

export interface FacetedFilterClearProps extends Omit<
  ComponentProps<typeof Button>,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Empties selection without closing the overlay. Moves focus synchronously to
 * `inputRef ?? listRef` when activating disables the focused button.
 */
export function FacetedFilterClear({
  variant = "ghost",
  size = "sm",
  disabled: disabledProp,
  onClick,
  className,
  children = "Clear",
  ...props
}: FacetedFilterClearProps) {
  const { state, actions, meta } = useFacetedFilterInternal()
  const resolvedDisabled = disabledProp ?? (state.disabled || !state.canClear)

  const handleClick = (event: ButtonClickEvent) => {
    onClick?.(event)
    if (event.defaultPrevented || resolvedDisabled) {
      return
    }
    const wasFocused = document.activeElement === event.currentTarget
    actions.clear()
    if (wasFocused) {
      meta.focusFallbackTarget()
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={resolvedDisabled}
      data-slot="faceted-filter-clear"
      onClick={handleClick}
      className={cn("flex-1 justify-center", className)}
      {...props}
    >
      {children}
    </Button>
  )
}

export interface FacetedFilterResetProps extends Omit<
  ComponentProps<typeof Button>,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Restores selection to `resetValue ?? defaultValue ?? emptyValue` without
 * closing the overlay. Moves focus synchronously to `inputRef ?? listRef` when
 * activating disables the focused button.
 */
export function FacetedFilterReset({
  variant = "ghost",
  size = "sm",
  disabled: disabledProp,
  onClick,
  className,
  children = "Reset",
  ...props
}: FacetedFilterResetProps) {
  const { state, actions, meta } = useFacetedFilterInternal()
  const resolvedDisabled = disabledProp ?? (state.disabled || !state.canReset)

  const handleClick = (event: ButtonClickEvent) => {
    onClick?.(event)
    if (event.defaultPrevented || resolvedDisabled) {
      return
    }
    const wasFocused = document.activeElement === event.currentTarget
    actions.reset()
    if (wasFocused) {
      meta.focusFallbackTarget()
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={resolvedDisabled}
      data-slot="faceted-filter-reset"
      onClick={handleClick}
      className={cn("flex-1 justify-center", className)}
      {...props}
    >
      {children}
    </Button>
  )
}

export interface FacetedFilterFooterProps extends ComponentProps<"div"> {
  readonly className?: string | undefined
}

/**
 * Sober default footer rendered OUTSIDE `role="listbox"`. When `children` are
 * omitted, renders `<FacetedFilterReset />` when `minSelection > 0` (and the
 * reset target is valid) or `<FacetedFilterClear />` when `minSelection === 0`.
 */
export function FacetedFilterFooter({
  className,
  children,
  ...props
}: FacetedFilterFooterProps) {
  const { state } = useFacetedFilterInternal()

  let defaultFooterContent: ReactNode = null
  if (children === undefined) {
    if (state.minSelection > 0) {
      if (!state.isResetTargetValid) {
        return null
      }
      defaultFooterContent = <FacetedFilterReset />
    } else {
      defaultFooterContent = <FacetedFilterClear />
    }
  }

  return (
    <div
      data-slot="faceted-filter-footer"
      className={cn(
        "flex shrink-0 items-center justify-end gap-1 border-t border-border p-1",
        className,
      )}
      {...props}
    >
      {children ?? defaultFooterContent}
    </div>
  )
}
