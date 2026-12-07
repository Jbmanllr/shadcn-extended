"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  type ComponentProps,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
} from "react"
import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { Combobox } from "@base-ui/react/combobox"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import {
  CheckIcon,
  MinusIcon,
  RotateCcwIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  FacetedFilterViewportContext,
  useFacetedFilterActions,
  useFacetedFilterBridge,
  useFacetedFilterFilteredCount,
  useFacetedFilterMeta,
  useFacetedFilterQueryState,
  useFacetedFilterState,
  type FacetedFilterRenderAdapter,
} from "@/components/ui/faceted-filter-core"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import {
  attachInlineScrollIntoViewGuard,
  computeFacetAriaSetSize,
  extractFacetErrorAnnouncement,
  extractFacetLeafItems,
  findCyclicTypeaheadMatchIndex,
  isDevEnvironment,
  resolveFacetContentAriaProps,
  resolveFacetItemLock,
  scheduleFacetSyncFrames,
} from "@/lib/faceted-filter-helpers"
import type { FacetGroup, FacetOption } from "@/lib/facet-items"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"

const SEARCH_ICON = <SearchIcon aria-hidden="true" />
const CLEAR_ICON = <XIcon aria-hidden="true" />
const MULTIPLE_CHECK_ICON = <CheckIcon aria-hidden="true" className="size-3" />
const MULTIPLE_MINUS_ICON = <MinusIcon aria-hidden="true" className="size-3" />
const SINGLE_CHECK_ICON = <CheckIcon aria-hidden="true" className="size-4" />
const RETRY_ICON = <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
const LOADING_MORE_ICON = (
  <Spinner
    aria-hidden="true"
    role={undefined}
    aria-label={undefined}
    data-icon="inline-start"
    className="motion-reduce:animate-none"
  />
)

const TYPEAHEAD_RESET_MS = 500
const DEFAULT_LOAD_MORE_THRESHOLD = 5
const DEFAULT_INFINITE_ROOT_MARGIN = "120px 0px"

type ButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]
type ComboboxItemClickCaptureEvent = Parameters<
  NonNullable<Combobox.Item.Props["onClickCapture"]>
>[0]
type ComboboxItemMouseMoveEvent = Parameters<
  NonNullable<Combobox.Item.Props["onMouseMove"]>
>[0]
type ComboboxItemPointerLeaveEvent = Parameters<
  NonNullable<Combobox.Item.Props["onPointerLeave"]>
>[0]
type ComboboxInputKeyDownEvent = Parameters<
  NonNullable<Combobox.Input.Props["onKeyDown"]>
>[0]
type ComboboxListKeyDownEvent = Parameters<
  NonNullable<Combobox.List.Props["onKeyDown"]>
>[0]
type ComboboxListPointerMoveEvent = Parameters<
  NonNullable<Combobox.List.Props["onPointerMove"]>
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
  render,
  className,
  ref,
  ...props
}: FacetedFilterInputProps) {
  const state = useFacetedFilterState()
  const queryState = useFacetedFilterQueryState()
  const actions = useFacetedFilterActions()
  const meta = useFacetedFilterMeta()
  const { registerInput } = actions
  const { attachInput } = meta
  const mergedInputRef = useMergedRefs(attachInput, ref)

  useIsomorphicLayoutEffect(() => registerInput(), [registerInput])

  const resolvedDisabled = Boolean(disabledProp) || state.disabled

  const handleKeyDown = (event: ComboboxInputKeyDownEvent) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) {
      return
    }
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return
    }
    if (event.key === "Escape" && queryState.inputValue.length > 0) {
      event.preventDefault()
      event.stopPropagation()
      actions.clearQuery("escape", event.nativeEvent)
      return
    }
    if (meta.runVirtualKeyDown(event.nativeEvent, "input")) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  const inputGroup = (
    <InputGroup data-base-ui-swipe-ignore="">
      <InputGroupAddon align="inline-start">{SEARCH_ICON}</InputGroupAddon>
      <Combobox.Input
        {...props}
        ref={mergedInputRef}
        disabled={resolvedDisabled}
        placeholder={placeholder}
        onKeyDown={handleKeyDown}
        data-faceted-filter-part="input"
        className={className}
        render={render ?? <InputGroupInput />}
      />
      {queryState.inputValue.length > 0 ? (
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
  onPointerMove,
  children,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: FacetedFilterListProps) {
  const state = useFacetedFilterState()
  const meta = useFacetedFilterMeta()
  const isInsideViewport = use(FacetedFilterViewportContext)
  const { attachList, attachScrollContainer } = meta
  const mergedListRef = useMergedRefs(attachList, ref)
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

  const listAriaProps = resolveFacetContentAriaProps({
    ariaLabel: ariaLabelProp,
    ariaLabelledBy: ariaLabelledByProp,
    hasTitle: false,
    title: state.title,
    name:
      state.name !== undefined && state.name.length > 0
        ? state.name
        : undefined,
  })

  const handleKeyDown = (event: ComboboxListKeyDownEvent) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || state.disabled) {
      return
    }

    if (event.target !== event.currentTarget) {
      return
    }

    if (meta.runVirtualKeyDown(event.nativeEvent, "list")) {
      event.preventDefault()
      event.stopPropagation()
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
      const matchIndex = findCyclicTypeaheadMatchIndex(
        options,
        currentIndex,
        nextBuffer,
        (candidate) =>
          candidate.getAttribute("data-label") ??
          candidate.textContent?.trim() ??
          "",
        (label, query) => collatorFilter.startsWith(label, query),
      )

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

  const handlePointerMove = (event: ComboboxListPointerMoveEvent) => {
    onPointerMove?.(event)
    if (state.isCoarse) {
      event.preventBaseUIHandler()
    }
  }

  const listElement = (
    <Combobox.List
      ref={mergedListRef}
      data-slot="faceted-filter-list"
      tabIndex={tabIndex ?? (state.hasInput ? -1 : 0)}
      {...listAriaProps}
      aria-multiselectable={
        state.selectionMode === "multiple" ? "true" : undefined
      }
      onKeyDown={handleKeyDown}
      onPointerMove={handlePointerMove}
      className={cn(
        "flex flex-col gap-0.5 outline-none data-empty:hidden",
        state.pickerSurface === "drawer" ? "p-2" : "p-1",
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

  return renderFacetedFilterScrollContainer({
    adapter: meta.adapter,
    scrollRef: attachScrollContainer,
    children: listElement,
  })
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

function FacetedFilterItemBase({
  value,
  icon,
  count,
  disabled: disabledProp,
  index,
  "aria-setsize": ariaSetSizeProp,
  "aria-posinset": ariaPosInSetProp,
  onClickCapture,
  onMouseMove,
  onPointerLeave,
  className,
  children,
  ref,
  ...props
}: FacetedFilterItemProps) {
  const state = useFacetedFilterState()
  const actions = useFacetedFilterActions()
  const bridge = useFacetedFilterBridge()
  const { getScrollElement } = bridge

  const inlineScrollGuardRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (!state.isInline || node === null) {
        return
      }
      return attachInlineScrollIntoViewGuard(node, getScrollElement)
    },
    [getScrollElement, state.isInline],
  )
  const mergedItemRef = useMergedRefs(
    ref,
    state.isInline ? inlineScrollGuardRef : undefined,
  )

  const isSelected = state.draftValueSet.has(value)
  const selectionLock = resolveFacetItemLock({
    selectionMode: state.selectionMode,
    minSelection: state.minSelection,
    maxSelection: state.maxSelection,
    isExactCountMultiple: state.isExactCountMultiple,
    selectedCount: state.draftValues.length,
    isSelected,
  })
  const isSingleMinLock =
    selectionLock === "min" && state.selectionMode === "single"
  const isBoundDisabled = selectionLock !== undefined && !isSingleMinLock
  const resolvedDisabled = Boolean(disabledProp) || isBoundDisabled
  const resolvedAriaPosInSet = ariaPosInSetProp
  const resolvedAriaSetSize = ariaSetSizeProp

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

  const handleMouseMove = (event: ComboboxItemMouseMoveEvent) => {
    onMouseMove?.(event)
    if (state.isCoarse && !bridge.isProgrammaticHighlightSync()) {
      event.preventBaseUIHandler()
    }
  }

  const handlePointerLeave = (event: ComboboxItemPointerLeaveEvent) => {
    onPointerLeave?.(event)
    if (state.isCoarse && !bridge.isProgrammaticHighlightSync()) {
      event.preventBaseUIHandler()
    }
  }

  const singleMinAriaProps = isSingleMinLock
    ? ({ "aria-disabled": "true" } as const)
    : undefined

  return (
    <Combobox.Item
      ref={mergedItemRef}
      value={value}
      index={index}
      disabled={resolvedDisabled}
      {...singleMinAriaProps}
      aria-setsize={resolvedAriaSetSize}
      aria-posinset={resolvedAriaPosInSet}
      data-slot="faceted-filter-item"
      data-surface={state.pickerSurface}
      data-selection-locked={selectionLock}
      data-faceted-filter-index={index}
      data-label={typeof children === "string" ? children : undefined}
      onClickCapture={handleClickCapture}
      onMouseMove={handleMouseMove}
      onPointerLeave={handlePointerLeave}
      className={cn(
        "group/facet-item relative flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none transition-colors",
        "data-highlighted:bg-accent data-highlighted:text-accent-foreground",
        selectionLock === undefined && "data-disabled:pointer-events-none",
        selectionLock !== undefined && "cursor-not-allowed",
        "data-disabled:opacity-50 data-disabled:data-highlighted:opacity-80",
        "any-pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11 data-[surface=drawer]:px-3 data-[surface=sheet]:min-h-11 data-[surface=sheet]:px-3",
        !state.virtualized &&
          "[content-visibility:auto] [contain-intrinsic-size:auto_2.75rem]",
        className,
      )}
      {...props}
    >
      {state.selectionMode === "multiple" ? (
        <span
          aria-hidden="true"
          className="flex size-4 shrink-0 items-center justify-center rounded-sm border border-input bg-transparent text-primary-foreground transition-colors group-aria-selected/facet-item:border-primary group-aria-selected/facet-item:bg-primary"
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
        <span className="ms-auto font-mono text-xs text-muted-foreground tabular-nums group-data-highlighted/facet-item:text-accent-foreground">
          {count}
        </span>
      ) : null}
    </Combobox.Item>
  )
}

function FacetedFilterIndexedItem(
  props: FacetedFilterItemProps & { readonly index: number },
) {
  const state = useFacetedFilterState()
  const queryState = useFacetedFilterQueryState()
  const filteredLeafCount = useFacetedFilterFilteredCount()
  const shouldEmitSetPosition = state.virtualized || queryState.hasMore
  const resolvedAriaPosInSet =
    props["aria-posinset"] ??
    (shouldEmitSetPosition ? props.index + 1 : undefined)
  const resolvedAriaSetSize =
    props["aria-setsize"] ??
    (shouldEmitSetPosition
      ? computeFacetAriaSetSize({
          virtualized: state.virtualized,
          hasMore: queryState.hasMore,
          leafCount: filteredLeafCount ?? queryState.displayedLeafCount,
          totalCount: queryState.totalCount,
          pinnedOutOfWindowCount: queryState.pinnedOutOfWindowCount,
        })
      : undefined)

  return (
    <FacetedFilterItemBase
      {...props}
      aria-posinset={resolvedAriaPosInSet}
      aria-setsize={resolvedAriaSetSize}
    />
  )
}

export function FacetedFilterItem(props: FacetedFilterItemProps) {
  if (props.index !== undefined) {
    return <FacetedFilterIndexedItem {...props} index={props.index} />
  }
  return <FacetedFilterItemBase {...props} />
}

const EMPTY_GROUP_LABEL_RENDER_STATE: Record<string, never> = Object.freeze({})

function renderFacetedFilterScrollContainer({
  adapter,
  scrollRef,
  className,
  children,
  restProps,
}: {
  readonly adapter: FacetedFilterRenderAdapter
  readonly scrollRef: Ref<HTMLDivElement>
  readonly className?: string | undefined
  readonly children: ReactNode
  readonly restProps?: Omit<
    ComponentProps<"div">,
    "className" | "children" | "ref"
  >
}): ReactNode {
  if (adapter.renderScrollWrapper !== undefined) {
    return adapter.renderScrollWrapper({
      ...restProps,
      scrollRef,
      className: cn(
        "has-[[data-slot=faceted-filter-list][data-empty]]:flex-none",
        className,
      ),
      children,
    })
  }

  return (
    <div
      ref={scrollRef}
      data-slot="faceted-filter-viewport"
      // overflow-y-auto: inner FacetedFilterList supplies p-1 horizontal clearance
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain has-[[data-slot=faceted-filter-list][data-empty]]:flex-none",
        className,
      )}
      {...restProps}
    >
      {children}
    </div>
  )
}

const FacetedFilterGroupContext = createContext<boolean>(false)

export interface FacetedFilterGroupProps extends Omit<
  Combobox.Group.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function FacetedFilterGroup({
  className,
  children,
  ...props
}: FacetedFilterGroupProps) {
  return (
    <FacetedFilterGroupContext value={true}>
      <Combobox.Group
        data-slot="faceted-filter-group"
        className={cn("flex flex-col gap-0.5 py-1", className)}
        {...props}
      >
        {children}
      </Combobox.Group>
    </FacetedFilterGroupContext>
  )
}

export interface FacetedFilterGroupLabelProps extends Omit<
  Combobox.GroupLabel.Props,
  "className"
> {
  readonly className?: string | undefined
}

function FacetedFilterVirtualizedGroupLabel({
  className,
  render,
  style,
  ...restProps
}: FacetedFilterGroupLabelProps) {
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_GROUP_LABEL_RENDER_STATE) : style
  return useRender({
    defaultTagName: "div",
    render,
    state: EMPTY_GROUP_LABEL_RENDER_STATE,
    props: {
      "data-slot": "faceted-filter-group-label",
      ...mergeProps<"div">(
        {
          role: "presentation",
          className: cn(
            "px-2 py-1 text-xs font-medium text-muted-foreground",
            className,
          ),
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
        },
        restProps,
      ),
    },
  })
}

export function FacetedFilterGroupLabel({
  className,
  ...props
}: FacetedFilterGroupLabelProps) {
  const state = useFacetedFilterState()
  const isInsideGroup = use(FacetedFilterGroupContext)

  if (!isInsideGroup && state.virtualized) {
    return (
      <FacetedFilterVirtualizedGroupLabel className={className} {...props} />
    )
  }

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
  const queryState = useFacetedFilterQueryState()

  const shouldRenderContent = !queryState.isLoading && !queryState.hasError
  const resolvedChildren = shouldRenderContent
    ? typeof children === "function"
      ? children({
          inputValue: queryState.inputValue,
          isEmptyQuery: queryState.inputValue.trim().length === 0,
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
  const queryState = useFacetedFilterQueryState()
  const shouldShow = queryState.isLoadingControlled
    ? queryState.isLoading
    : true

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
  const queryState = useFacetedFilterQueryState()

  const content = queryState.hasError
    ? typeof children === "function"
      ? children(queryState.error)
      : (children ?? "Unable to load options.")
    : null

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-slot="faceted-filter-error"
      className={cn("shrink-0 p-2 empty:p-0", className)}
      {...props}
    >
      {content !== null ? (
        <Alert
          variant="destructive"
          role="presentation"
          className="*:data-[slot=alert-description]:text-destructive"
        >
          <AlertDescription className="flex flex-col items-center gap-2 text-center text-destructive">
            {content}
          </AlertDescription>
        </Alert>
      ) : null}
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
  const state = useFacetedFilterState()
  const queryState = useFacetedFilterQueryState()
  const actions = useFacetedFilterActions()
  const resolvedDisabled =
    Boolean(disabledProp) || state.disabled || queryState.isLoading

  const handleClick = (event: ButtonClickEvent) => {
    onClick?.(event)
    if (event.defaultPrevented || resolvedDisabled) {
      return
    }
    actions.retry()
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={resolvedDisabled}
      data-slot="faceted-filter-retry"
      onClick={handleClick}
      className={cn(
        "any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11 any-pointer-coarse:px-3",
        state.pickerSurface !== "native" && "min-h-11 min-w-11 px-3",
        className,
      )}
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
  CheckboxPrimitive.Root.Props,
  | "className"
  | "checked"
  | "defaultChecked"
  | "indeterminate"
  | "onCheckedChange"
  | "children"
  | "name"
  | "form"
  | "required"
> {
  readonly selectAllLabel?: ReactNode | undefined
  readonly deselectAllLabel?: ReactNode | undefined
  readonly className?: string | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Tri-state checkbox bulk-selection control rendered OUTSIDE `role="listbox"`
 * using stock `<Label>` wrapping `@base-ui/react/checkbox` (`Checkbox.Root` +
 * `Checkbox.Indicator`) for true Space-only WAI-ARIA checkbox semantics and
 * tri-state indeterminate indicator support. Operates strictly on filtered
 * non-disabled items while preserving out-of-filter selections, disables when
 * bounds would be violated, returns `null` in `single` mode or incomplete
 * paginated lists, and never intercepts `Cmd/Ctrl+A`.
 */
export function FacetedFilterSelectAll({
  selectAllLabel = "Select all",
  deselectAllLabel = "Deselect all",
  disabled: disabledProp,
  className,
  children,
  ...props
}: FacetedFilterSelectAllProps) {
  const state = useFacetedFilterState()
  const queryState = useFacetedFilterQueryState()
  const actions = useFacetedFilterActions()
  const rawFiltered = Combobox.useFilteredItems<
    FacetOption<string> | FacetGroup<FacetOption<string>>
  >()

  if (state.selectionMode === "single" || queryState.isIncomplete) {
    return null
  }

  const filteredLeafItems = extractFacetLeafItems(undefined, rawFiltered)
  const selectableValues: string[] = []
  for (const item of filteredLeafItems) {
    if (!item.disabled) {
      selectableValues.push(item.value)
    }
  }

  const selectableSet = new Set(selectableValues)
  let selectedInFilterCount = 0
  for (const val of selectableValues) {
    if (state.draftValueSet.has(val)) {
      selectedInFilterCount += 1
    }
  }

  const allSelected =
    selectableValues.length > 0 &&
    selectedInFilterCount === selectableValues.length
  const someSelected = selectedInFilterCount > 0 && !allSelected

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

  const handleCheckedChange = () => {
    if (resolvedDisabled) {
      return
    }
    actions.selectValues(targetValues)
  }

  return (
    <div
      data-slot="faceted-filter-select-all-wrapper"
      className="shrink-0 border-b border-border p-1"
    >
      <Label
        data-slot="faceted-filter-select-all-label"
        data-disabled={resolvedDisabled ? "" : undefined}
        className={cn(
          "flex w-full cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium transition-colors select-none hover:bg-accent hover:text-accent-foreground has-focus-visible:bg-accent any-pointer-coarse:min-h-11",
          resolvedDisabled && "pointer-events-none opacity-50",
          state.pickerSurface !== "native" && "min-h-11 px-3",
          className,
        )}
      >
        <CheckboxPrimitive.Root
          {...props}
          checked={allSelected}
          indeterminate={someSelected}
          disabled={resolvedDisabled}
          name={undefined}
          form=""
          required={false}
          onCheckedChange={handleCheckedChange}
          data-slot="faceted-filter-select-all"
          className="peer relative flex size-4 shrink-0 items-center justify-center rounded-sm border border-input transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground"
        >
          <CheckboxPrimitive.Indicator className="grid place-content-center text-current transition-none">
            {someSelected ? MULTIPLE_MINUS_ICON : MULTIPLE_CHECK_ICON}
          </CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
        <span className="min-w-0 flex-1 truncate">
          {children ?? (allSelected ? deselectAllLabel : selectAllLabel)}
        </span>
      </Label>
    </div>
  )
}

interface FacetedFilterFooterActionButtonProps extends Omit<
  ComponentProps<typeof Button>,
  "className"
> {
  readonly dataSlot: "faceted-filter-clear" | "faceted-filter-reset"
  readonly canAct: boolean
  readonly onAction: () => void
  readonly className?: string | undefined
}

function FacetedFilterFooterActionButton({
  dataSlot,
  canAct,
  onAction,
  variant = "ghost",
  size = "sm",
  disabled: disabledProp,
  onClick,
  className,
  children,
  ...props
}: FacetedFilterFooterActionButtonProps) {
  const state = useFacetedFilterState()
  const meta = useFacetedFilterMeta()
  const resolvedDisabled = Boolean(disabledProp) || state.disabled || !canAct

  const handleClick = (event: ButtonClickEvent) => {
    onClick?.(event)
    if (event.defaultPrevented || resolvedDisabled) {
      return
    }
    const wasFocused = document.activeElement === event.currentTarget
    onAction()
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
      data-slot={dataSlot}
      data-surface={state.pickerSurface}
      onClick={handleClick}
      className={cn(
        "flex-1 justify-center any-pointer-coarse:min-h-11 any-pointer-coarse:px-4 data-[surface=drawer]:min-h-11 data-[surface=drawer]:px-4 data-[surface=sheet]:min-h-11 data-[surface=sheet]:px-4",
        className,
      )}
      {...props}
    >
      {children}
    </Button>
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
  children = "Clear",
  ...props
}: FacetedFilterClearProps) {
  const state = useFacetedFilterState()
  const actions = useFacetedFilterActions()
  return (
    <FacetedFilterFooterActionButton
      dataSlot="faceted-filter-clear"
      canAct={state.canClear}
      onAction={actions.clear}
      {...props}
    >
      {children}
    </FacetedFilterFooterActionButton>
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
  children = "Reset",
  ...props
}: FacetedFilterResetProps) {
  const state = useFacetedFilterState()
  const actions = useFacetedFilterActions()
  return (
    <FacetedFilterFooterActionButton
      dataSlot="faceted-filter-reset"
      canAct={state.canReset}
      onAction={actions.reset}
      {...props}
    >
      {children}
    </FacetedFilterFooterActionButton>
  )
}

export interface FacetedFilterFooterProps extends ComponentProps<"div"> {
  readonly className?: string | undefined
}

function FacetedFilterFooterShell({
  className,
  children,
  ...props
}: FacetedFilterFooterProps) {
  const meta = useFacetedFilterMeta()
  const footerClassName = cn(
    "flex shrink-0 items-center justify-end gap-1 border-t border-border p-1",
    className,
  )

  if (meta.adapter.renderFooterWrapper !== undefined) {
    return meta.adapter.renderFooterWrapper({
      ...props,
      className: footerClassName,
      children,
    })
  }

  return (
    <div
      data-slot="faceted-filter-footer"
      className={footerClassName}
      {...props}
    >
      {children}
    </div>
  )
}

function FacetedFilterDefaultFooter({
  className,
  ...props
}: Omit<FacetedFilterFooterProps, "children">) {
  const state = useFacetedFilterState()
  if (state.minSelection > 0 && !state.isResetTargetValid) {
    return null
  }
  return (
    <FacetedFilterFooterShell className={className} {...props}>
      {state.minSelection > 0 ? <FacetedFilterReset /> : <FacetedFilterClear />}
    </FacetedFilterFooterShell>
  )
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
  if (children === undefined) {
    return <FacetedFilterDefaultFooter className={className} {...props} />
  }
  return (
    <FacetedFilterFooterShell className={className} {...props}>
      {children}
    </FacetedFilterFooterShell>
  )
}

export interface FacetedFilterViewportProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Single Zone 2 scroll container wrapping `<FacetedFilterList>` and optional
 * sibling `<FacetedFilterLoadMore>` outside `role="listbox"`. Sets a
 * synchronous context flag so `<FacetedFilterList>` does not create a nested
 * scroll container, and delegates to `adapter.renderScrollWrapper` in
 * responsive surfaces (`ResponsivePickerScrollBody`).
 */
export function FacetedFilterViewport({
  className,
  children,
  ref,
  ...props
}: FacetedFilterViewportProps) {
  const meta = useFacetedFilterMeta()
  const { attachScrollContainer } = meta
  const mergedScrollRef = useMergedRefs(attachScrollContainer, ref)

  return (
    <FacetedFilterViewportContext value={true}>
      {renderFacetedFilterScrollContainer({
        adapter: meta.adapter,
        scrollRef: mergedScrollRef,
        className,
        children,
        restProps: props,
      })}
    </FacetedFilterViewportContext>
  )
}

export type FacetedFilterLoadMoreMode = "load-more" | "infinite"

export interface FacetedFilterLoadMoreProps extends Omit<
  ComponentProps<"div">,
  "className" | "children"
> {
  /** Pagination mode: explicit accessible `"load-more"` button (default) or opt-in `"infinite"` scroll. */
  readonly mode?: FacetedFilterLoadMoreMode | undefined
  /** Label shown on the button when idle. Defaults to `"Load more"`. */
  readonly label?: ReactNode | undefined
  /** Label shown while `isLoadingMore` is true. Defaults to `"Loading more..."`. */
  readonly loadingLabel?: ReactNode | undefined
  /** Error message shown when `loadMoreError` is present. */
  readonly errorLabel?: ReactNode | ((error: unknown) => ReactNode) | undefined
  /** Retry button label when `loadMoreError` is present. Defaults to `"Retry"`. */
  readonly retryLabel?: ReactNode | undefined
  /**
   * Remaining items from the end at which virtualized `mode="infinite"` (and
   * `loadOnKeyboardNearEnd`) triggers pagination. Defaults to `5`.
   */
  readonly threshold?: number | undefined
  /**
   * `IntersectionObserver` root margin for non-virtualized `mode="infinite"`.
   * Defaults to `"120px 0px"`.
   */
  readonly rootMargin?: string | undefined
  /**
   * In `mode="infinite"`, also preload when keyboard highlight approaches
   * within `threshold` items of the end of the loaded list. Defaults to `false`.
   */
  readonly loadOnKeyboardNearEnd?: boolean | undefined
  /** Custom idle button content (overrides `label`). */
  readonly children?: ReactNode | undefined
  readonly className?: string | undefined
}

/**
 * State-agnostic pagination control rendered strictly OUTSIDE `role="listbox"`
 * inside `<FacetedFilterViewport>`. Supports accessible `"load-more"` (default,
 * with `>= 44px` touch target and keyboard focus transfer to `firstNewIndex`)
 * and opt-in `"infinite"` (scroll sentinel or virtual threshold with
 * `(loadedCount, inputValue)` anti-loop protection and non-destructive `Retry`).
 */
export function FacetedFilterLoadMore({
  mode = "load-more",
  label = "Load more",
  loadingLabel = "Loading more...",
  errorLabel = "Failed to load more options.",
  retryLabel = "Retry",
  threshold = DEFAULT_LOAD_MORE_THRESHOLD,
  rootMargin = DEFAULT_INFINITE_ROOT_MARGIN,
  loadOnKeyboardNearEnd = false,
  children,
  className,
  ...props
}: FacetedFilterLoadMoreProps) {
  const state = useFacetedFilterState()
  const queryState = useFacetedFilterQueryState()
  const actions = useFacetedFilterActions()
  const bridge = useFacetedFilterBridge()
  const { loadMore, registerHighlightListener } = actions
  const isInsideViewport = use(FacetedFilterViewportContext)
  const filteredLeafCount = useFacetedFilterFilteredCount()
  const currentLeafCount = filteredLeafCount ?? queryState.displayedLeafCount

  const resolvedThreshold =
    Number.isFinite(threshold) && threshold > 0
      ? Math.floor(threshold)
      : DEFAULT_LOAD_MORE_THRESHOLD

  const isMissingViewport = mode === "infinite" && !isInsideViewport
  const effectiveMode: FacetedFilterLoadMoreMode = isMissingViewport
    ? "load-more"
    : mode

  const warnedMissingViewportRef = useRef(false)
  useEffect(() => {
    if (
      !isMissingViewport ||
      warnedMissingViewportRef.current ||
      !isDevEnvironment()
    ) {
      return
    }
    warnedMissingViewportRef.current = true
    console.warn(
      '[shadcn-extended] FacetedFilterLoadMore: mode="infinite" requires wrapping <FacetedFilterList> and <FacetedFilterLoadMore> inside <FacetedFilterViewport>. Falling back to button mode.',
    )
  }, [isMissingViewport])

  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const retryButtonRef = useRef<HTMLButtonElement | null>(null)
  const activationModalityRef = useRef<"keyboard" | "pointer" | null>(null)
  const pendingKeyboardTransferRef = useRef<{
    readonly prevLeafCount: number
    readonly prevInputValue: string
    sawLoading: boolean
  } | null>(null)
  const autoLoadLockRef = useRef<{
    readonly count: number
    readonly query: string
  } | null>(null)
  const activeSyncCleanupRef = useRef<(() => void) | null>(null)

  const liveStateRef = useRef({
    hasMore: queryState.hasMore,
    isLoading: queryState.isLoading,
    isLoadingMore: queryState.isLoadingMore,
    hasLoadMoreError: queryState.hasLoadMoreError,
    disabled: state.disabled,
    inputValue: queryState.inputValue,
    leafCount: currentLeafCount,
  })
  useIsomorphicLayoutEffect(() => {
    liveStateRef.current = {
      hasMore: queryState.hasMore,
      isLoading: queryState.isLoading,
      isLoadingMore: queryState.isLoadingMore,
      hasLoadMoreError: queryState.hasLoadMoreError,
      disabled: state.disabled,
      inputValue: queryState.inputValue,
      leafCount: currentLeafCount,
    }
  }, [
    currentLeafCount,
    queryState.hasLoadMoreError,
    queryState.hasMore,
    queryState.inputValue,
    queryState.isLoading,
    queryState.isLoadingMore,
    state.disabled,
  ])

  useEffect(() => {
    return () => {
      activeSyncCleanupRef.current?.()
      activeSyncCleanupRef.current = null
    }
  }, [])

  const prevLoadMoreErrorRef = useRef<unknown>(undefined)
  const announceLoadMoreError = useEffectEvent((error: unknown) => {
    actions.announce(extractFacetErrorAnnouncement(error, errorLabel))
  })
  useEffect(() => {
    if (
      queryState.hasLoadMoreError &&
      queryState.loadMoreError !== prevLoadMoreErrorRef.current
    ) {
      announceLoadMoreError(queryState.loadMoreError)
    }
    prevLoadMoreErrorRef.current = queryState.hasLoadMoreError
      ? queryState.loadMoreError
      : undefined
  }, [queryState.hasLoadMoreError, queryState.loadMoreError])

  useEffect(() => {
    const pending = pendingKeyboardTransferRef.current
    if (pending === null) {
      return
    }

    if (queryState.inputValue !== pending.prevInputValue) {
      pendingKeyboardTransferRef.current = null
      return
    }

    if (queryState.isLoadingMore) {
      pending.sawLoading = true
      return
    }

    if (queryState.hasLoadMoreError) {
      pendingKeyboardTransferRef.current = null
      const retryBtn = retryButtonRef.current
      if (retryBtn !== null && retryBtn.isConnected) {
        retryBtn.focus()
      } else {
        bridge.focusFallbackTarget()
      }
      return
    }

    if (currentLeafCount > pending.prevLeafCount) {
      const firstNewIndex = pending.prevLeafCount
      pendingKeyboardTransferRef.current = null

      const focusHost = state.hasInput
        ? (bridge.getInputElement() ?? bridge.getListElement())
        : (bridge.getListElement() ?? bridge.getInputElement())
      if (focusHost !== null && focusHost.isConnected) {
        focusHost.focus()
      }

      bridge.scrollToLeafIndex(firstNewIndex, "start")
      activeSyncCleanupRef.current?.()
      activeSyncCleanupRef.current = scheduleFacetSyncFrames(() => {
        const synced = bridge.syncActiveIndex(firstNewIndex, {
          reason: "keyboard",
          suppressAutoScroll: true,
        })
        if (!synced) {
          bridge.scrollToLeafIndex(firstNewIndex, "start")
        }
        return synced
      }, true)
      return
    }

    if (pending.sawLoading || !queryState.hasMore) {
      pendingKeyboardTransferRef.current = null
      const listEl = bridge.getListElement()
      const inputEl = bridge.getInputElement()
      const fallbackTarget =
        listEl !== null &&
        listEl.isConnected &&
        !listEl.hasAttribute("data-empty")
          ? listEl
          : inputEl
      if (fallbackTarget !== null && fallbackTarget.isConnected) {
        fallbackTarget.focus()
      }
    }
  }, [
    bridge,
    currentLeafCount,
    queryState.hasLoadMoreError,
    queryState.hasMore,
    queryState.inputValue,
    queryState.isLoadingMore,
    state.hasInput,
  ])

  const triggerAutoLoad = useCallback(
    (loadedCount: number) => {
      const live = liveStateRef.current
      if (
        live.disabled ||
        !live.hasMore ||
        live.isLoading ||
        live.isLoadingMore ||
        live.hasLoadMoreError
      ) {
        return
      }
      const lock = autoLoadLockRef.current
      if (
        lock !== null &&
        lock.count === loadedCount &&
        lock.query === live.inputValue
      ) {
        return
      }
      autoLoadLockRef.current = {
        count: loadedCount,
        query: live.inputValue,
      }
      loadMore()
    },
    [loadMore],
  )

  useEffect(() => {
    if (
      effectiveMode !== "infinite" ||
      state.virtualized ||
      !queryState.hasMore ||
      queryState.hasLoadMoreError ||
      state.disabled
    ) {
      return
    }
    const rootElement = queryState.scrollContainerElement
    const sentinel = sentinelRef.current
    if (
      rootElement === null ||
      sentinel === null ||
      typeof IntersectionObserver !== "function"
    ) {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          triggerAutoLoad(liveStateRef.current.leafCount)
        }
      },
      {
        root: rootElement,
        rootMargin,
      },
    )
    observer.observe(sentinel)

    return () => {
      observer.disconnect()
    }
  }, [
    effectiveMode,
    queryState.hasLoadMoreError,
    queryState.hasMore,
    queryState.scrollContainerElement,
    rootMargin,
    state.disabled,
    state.virtualized,
    triggerAutoLoad,
  ])

  useEffect(() => {
    if (
      effectiveMode !== "infinite" ||
      !state.virtualized ||
      !queryState.hasMore ||
      queryState.hasLoadMoreError ||
      state.disabled
    ) {
      return
    }

    const evaluateSnapshot = (
      lastRenderedLeafIndex: number,
      leafCount: number,
    ) => {
      if (
        leafCount > 0 &&
        leafCount === liveStateRef.current.leafCount &&
        lastRenderedLeafIndex >= Math.max(0, leafCount - resolvedThreshold)
      ) {
        triggerAutoLoad(leafCount)
      }
    }

    const currentSnapshot = bridge.getLastVirtualWindow()
    if (currentSnapshot !== null) {
      evaluateSnapshot(
        currentSnapshot.lastRenderedLeafIndex,
        currentSnapshot.leafCount,
      )
    }

    return bridge.registerVirtualWindowListener((snapshot) => {
      evaluateSnapshot(snapshot.lastRenderedLeafIndex, snapshot.leafCount)
    })
  }, [
    bridge,
    currentLeafCount,
    effectiveMode,
    queryState.hasLoadMoreError,
    queryState.hasMore,
    queryState.isLoadingMore,
    resolvedThreshold,
    state.disabled,
    state.virtualized,
    triggerAutoLoad,
  ])

  useEffect(() => {
    if (
      effectiveMode !== "infinite" ||
      !loadOnKeyboardNearEnd ||
      !queryState.hasMore ||
      queryState.hasLoadMoreError ||
      state.disabled
    ) {
      return
    }

    return registerHighlightListener((_value, details) => {
      if (details.reason !== "keyboard" || details.index < 0) {
        return
      }
      const count = liveStateRef.current.leafCount
      if (
        count > 0 &&
        details.index >= Math.max(0, count - resolvedThreshold)
      ) {
        triggerAutoLoad(count)
      }
    })
  }, [
    effectiveMode,
    loadOnKeyboardNearEnd,
    queryState.hasLoadMoreError,
    queryState.hasMore,
    registerHighlightListener,
    resolvedThreshold,
    state.disabled,
    triggerAutoLoad,
  ])

  const shouldRender =
    queryState.hasMore ||
    queryState.isLoadingMore ||
    queryState.hasLoadMoreError
  if (!shouldRender) {
    return null
  }

  const handleLoadMorePointerDown = () => {
    activationModalityRef.current = "pointer"
  }

  const handleLoadMoreKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ) => {
    if (event.key === "Enter" || event.key === " ") {
      activationModalityRef.current = "keyboard"
    }
  }

  const triggerLoadMoreAction = (
    event: ButtonClickEvent,
    invoke: () => void,
  ) => {
    if (state.disabled || queryState.isLoadingMore) {
      return
    }
    const modality = activationModalityRef.current
    activationModalityRef.current = null
    const isKeyboardActivation =
      modality === "keyboard" || (modality !== "pointer" && event.detail === 0)

    autoLoadLockRef.current = {
      count: currentLeafCount,
      query: queryState.inputValue,
    }
    if (isKeyboardActivation) {
      pendingKeyboardTransferRef.current = {
        prevLeafCount: currentLeafCount,
        prevInputValue: queryState.inputValue,
        sawLoading: queryState.isLoadingMore,
      }
    } else {
      pendingKeyboardTransferRef.current = null
    }
    invoke()
  }

  const handleLoadMoreClick = (event: ButtonClickEvent) => {
    triggerLoadMoreAction(event, actions.loadMore)
  }

  const handleRetryClick = (event: ButtonClickEvent) => {
    triggerLoadMoreAction(event, actions.retryLoadMore)
  }

  if (queryState.hasLoadMoreError) {
    const resolvedErrorContent =
      typeof errorLabel === "function"
        ? errorLabel(queryState.loadMoreError)
        : errorLabel

    return (
      <div
        data-slot="faceted-filter-load-more"
        data-mode={effectiveMode}
        data-status="error"
        data-error=""
        className={cn(
          "flex shrink-0 flex-col items-center gap-2 border-t border-border px-3 py-2 text-center",
          className,
        )}
        {...props}
      >
        <p
          data-slot="faceted-filter-load-more-error"
          className="text-xs text-destructive"
        >
          {resolvedErrorContent}
        </p>
        <Button
          ref={retryButtonRef}
          type="button"
          variant="outline"
          size="xs"
          disabled={state.disabled || queryState.isLoadingMore}
          aria-busy={queryState.isLoadingMore ? "true" : undefined}
          data-slot="faceted-filter-load-more-retry"
          onPointerDown={handleLoadMorePointerDown}
          onKeyDown={handleLoadMoreKeyDown}
          onClick={handleRetryClick}
          className={cn(
            "any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11 any-pointer-coarse:px-3",
            state.pickerSurface !== "native" && "min-h-11 min-w-11 px-3",
          )}
        >
          {RETRY_ICON}
          <span>{retryLabel}</span>
        </Button>
      </div>
    )
  }

  return (
    <div
      data-slot="faceted-filter-load-more"
      data-mode={effectiveMode}
      data-status={queryState.isLoadingMore ? "loading" : "idle"}
      data-loading={queryState.isLoadingMore ? "" : undefined}
      className={cn("shrink-0 border-t border-border p-1", className)}
      {...props}
    >
      {effectiveMode === "infinite" && !state.virtualized ? (
        <div
          ref={sentinelRef}
          aria-hidden="true"
          data-slot="faceted-filter-load-more-sentinel"
          className="h-px w-full"
        />
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={state.disabled || queryState.isLoadingMore}
        aria-busy={queryState.isLoadingMore ? "true" : undefined}
        data-slot="faceted-filter-load-more-button"
        onPointerDown={handleLoadMorePointerDown}
        onKeyDown={handleLoadMoreKeyDown}
        onClick={handleLoadMoreClick}
        className={cn(
          "w-full justify-center any-pointer-coarse:min-h-11",
          state.pickerSurface !== "native" && "min-h-11",
        )}
      >
        {queryState.isLoadingMore ? (
          <>
            {LOADING_MORE_ICON}
            <span>{loadingLabel}</span>
          </>
        ) : (
          (children ?? label)
        )}
      </Button>
    </div>
  )
}
