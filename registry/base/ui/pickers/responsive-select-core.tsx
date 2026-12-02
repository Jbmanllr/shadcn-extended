"use client"

import {
  Fragment,
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { mergeProps } from "@base-ui/react/merge-props"
import { Select as SelectPrimitive } from "@base-ui/react/select"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { CheckIcon, ChevronDownIcon } from "lucide-react"
import { Drawer, DrawerTrigger } from "@/components/ui/drawer"
import {
  ResponsiveOverlayProvider,
  isDevEnvironment,
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import type { PickerInitialFocusFn } from "@/components/ui/responsive-picker-frame"
import { Select, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  SelectionCommitProvider,
  areSetValuesEqual,
  areValuesEqual,
  useSelectionCommit,
  type SelectionCommitInput,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import { Sheet, SheetTrigger } from "@/components/ui/sheet"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

/**
 * Usage guardrails (ADR-0008):
 * - Use `ResponsiveSelect` for long lists (`>= 6` options) or rich rows
 *   (icon/avatar + subtitle/metadata) without search.
 * - Do NOT adapt short 2–4 option plain-text selects into a Drawer or Sheet —
 *   use `NativeSelect`, `ToggleGroup`, or unmodified stock `Select` instead.
 * - For searchable lists or collections exceeding ~30–50 items, use
 *   `ResponsiveCombobox` instead.
 */

export type ResponsiveSelectSurface = "select" | "drawer" | "sheet"

export const RESPONSIVE_SELECT_DEFAULT_MODAL: Readonly<
  Record<ResponsiveSelectSurface, OverlayModalMode>
> = Object.freeze({
  select: true,
  drawer: true,
  sheet: true,
})

const EMPTY_MULTI_VALUE: readonly never[] = Object.freeze([])
export const EMPTY_VALUE_SET: ReadonlySet<unknown> = new Set()
export const NOOP = () => {}
export const TYPEAHEAD_RESET_MS = 500
export const LISTBOX_PAGE_STEP = 10
export const FALLBACK_ADAPTED_LABEL = "Select an option"

const TRIGGER_CHEVRON_ICON = (
  <ChevronDownIcon
    aria-hidden="true"
    className="pointer-events-none text-muted-foreground"
  />
)

export const ITEM_CHECK_ICON = (
  <CheckIcon aria-hidden="true" className="pointer-events-none" />
)

export interface ResponsiveSelectOptionItem<Value = unknown> {
  readonly label: ReactNode
  readonly value: Value | null
}

export interface ResponsiveSelectOptionGroup<Value = unknown> {
  readonly value?: unknown
  readonly label?: ReactNode | undefined
  readonly items: readonly ResponsiveSelectOptionItem<Value>[]
}

export type ResponsiveSelectItems<Value = unknown> =
  | Readonly<Record<string, ReactNode>>
  | readonly ResponsiveSelectOptionItem<Value>[]
  | readonly ResponsiveSelectOptionGroup<Value>[]

function hasLabelProp(value: unknown): value is { readonly label: ReactNode } {
  return (
    typeof value === "object" &&
    value !== null &&
    "label" in value &&
    value.label != null
  )
}

function hasValueProp(value: unknown): value is { readonly value: unknown } {
  return typeof value === "object" && value !== null && "value" in value
}

function isOptionGroup<Value>(
  entry: unknown,
): entry is ResponsiveSelectOptionGroup<Value> {
  return (
    typeof entry === "object" &&
    entry !== null &&
    "items" in entry &&
    Array.isArray(entry.items)
  )
}

function isGroupedItems<Value>(
  items: readonly unknown[],
): items is readonly ResponsiveSelectOptionGroup<Value>[] {
  return items.length > 0 && isOptionGroup(items[0])
}

function flattenSelectItems<Value>(
  items:
    | readonly ResponsiveSelectOptionItem<Value>[]
    | readonly ResponsiveSelectOptionGroup<Value>[],
): readonly ResponsiveSelectOptionItem<Value>[] {
  if (isGroupedItems<Value>(items)) {
    const result: ResponsiveSelectOptionItem<Value>[] = []
    for (const group of items) {
      for (const item of group.items) {
        result.push(item)
      }
    }
    return result
  }
  return items
}

export function serializeSelectValue(value: unknown): string {
  if (value == null) {
    return ""
  }
  if (typeof value === "string") {
    return value
  }
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export function stringifySelectValue<Value = unknown>(
  item: Value,
  itemToStringValue?: ((itemValue: Value) => string) | undefined,
): string {
  if (itemToStringValue !== undefined && item != null) {
    return itemToStringValue(item) ?? ""
  }
  if (hasValueProp(item) && hasLabelProp(item)) {
    return serializeSelectValue(item.value)
  }
  return serializeSelectValue(item)
}

function stringifySelectLabel<Value = unknown>(
  item: Value,
  itemToStringLabel?: ((itemValue: Value) => string) | undefined,
): string {
  if (itemToStringLabel !== undefined && item != null) {
    return itemToStringLabel(item) ?? ""
  }
  if (hasLabelProp(item)) {
    return String(item.label)
  }
  if (hasValueProp(item)) {
    return String(item.value)
  }
  return serializeSelectValue(item)
}

function isPrimitiveValue(value: unknown): boolean {
  return (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  )
}

export function hasSelectValue<Value = unknown>(
  value: Value | readonly Value[] | null | undefined,
  multiple: boolean | undefined,
  itemToStringValue?: ((itemValue: Value) => string) | undefined,
): boolean {
  if (value == null) {
    return false
  }
  if (multiple && Array.isArray(value)) {
    return value.length > 0
  }
  return stringifySelectValue(value as Value, itemToStringValue) !== ""
}

export function hasNullSelectItemLabel(
  items: ResponsiveSelectItems | undefined,
  itemsIndex?: ReadonlyMap<unknown, ReactNode> | undefined,
): boolean {
  if (itemsIndex !== undefined) {
    return itemsIndex.has(null) || itemsIndex.has(undefined)
  }
  if (items == null) {
    return false
  }
  if (!Array.isArray(items)) {
    return (
      Object.hasOwn(items, "null") &&
      (items as Readonly<Record<string, ReactNode>>).null != null
    )
  }
  const flat = flattenSelectItems(items)
  for (const item of flat) {
    if (item != null && item.value == null && item.label != null) {
      return true
    }
  }
  return false
}

/**
 * Pre-indexes flat or grouped `items` into an `O(1)` lookup `Map<value, label>`.
 * Returns `undefined` when `items` is absent or a plain `Record` (which already
 * supports `O(1)` `Object.hasOwn` lookups).
 */
export function buildSelectItemsIndex(
  items: ResponsiveSelectItems | undefined,
): ReadonlyMap<unknown, ReactNode> | undefined {
  if (!Array.isArray(items)) {
    return undefined
  }
  const map = new Map<unknown, ReactNode>()
  const flat = flattenSelectItems(items)
  for (const item of flat) {
    if (item != null && item.label != null && !map.has(item.value)) {
      map.set(item.value, item.label)
    }
  }
  return map
}

export function shouldWarnMissingSelectLabelSource<Value = unknown>(options: {
  readonly value: Value | readonly Value[] | null | undefined
  readonly multiple?: boolean | undefined
  readonly items?: ResponsiveSelectItems | undefined
  readonly itemToStringLabel?: ((itemValue: Value) => string) | undefined
  readonly children?: ReactNode | ((value: unknown) => ReactNode) | undefined
}): boolean {
  if (
    options.children !== undefined ||
    options.items !== undefined ||
    options.itemToStringLabel !== undefined
  ) {
    return false
  }
  if (options.multiple && Array.isArray(options.value)) {
    return options.value.some(isPrimitiveValue)
  }
  return isPrimitiveValue(options.value)
}

export const MISSING_SELECT_LABEL_WARNING =
  "[shadcn-extended] ResponsiveSelectValue: Received a primitive value without `items`, `itemToStringLabel`, or `children`. Pass `items` (Record or `{ value, label }[]`), `itemToStringLabel`, or `children` so closed and SSR triggers render human-readable labels deterministically without DOM registration."

export interface ResolveSelectValueLabelOptions<Value = unknown> {
  readonly value: Value | readonly Value[] | null | undefined
  readonly multiple?: boolean | undefined
  readonly items?: ResponsiveSelectItems | undefined
  readonly itemsIndex?: ReadonlyMap<unknown, ReactNode> | undefined
  readonly itemToStringLabel?: ((itemValue: Value) => string) | undefined
  readonly itemToStringValue?: ((itemValue: Value) => string) | undefined
  readonly isItemEqualToValue?:
    ((itemValue: Value, value: Value) => boolean) | undefined
  readonly placeholder?: ReactNode | undefined
  readonly children?: ReactNode | ((value: unknown) => ReactNode) | undefined
  readonly warn?: boolean | undefined
}

function resolveSingleSelectLabel<Value>(
  itemValue: Value,
  items: ResponsiveSelectItems | undefined,
  itemsIndex: ReadonlyMap<unknown, ReactNode> | undefined,
  itemToStringLabel: ((v: Value) => string) | undefined,
  isItemEqualToValue: ((a: Value, b: Value) => boolean) | undefined,
): ReactNode {
  // Tier 4: itemToStringLabel
  if (itemToStringLabel !== undefined && itemValue != null) {
    return itemToStringLabel(itemValue)
  }

  // Tier 5: explicit object `value.label`
  if (hasLabelProp(itemValue)) {
    return itemValue.label
  }

  // Tier 6: items lookup (`Object.hasOwn` Record or `O(1)` Map-indexed array)
  if (items !== undefined && !Array.isArray(items)) {
    const key = String(itemValue)
    if (Object.hasOwn(items, key)) {
      const label = (items as Readonly<Record<string, ReactNode>>)[key]
      if (label != null) {
        return label
      }
    }
    return stringifySelectLabel(itemValue, itemToStringLabel)
  }

  const effectiveIndex = itemsIndex ?? buildSelectItemsIndex(items)
  if (effectiveIndex !== undefined) {
    if (effectiveIndex.has(itemValue)) {
      return effectiveIndex.get(itemValue)
    }
    if (hasValueProp(itemValue) && effectiveIndex.has(itemValue.value)) {
      return effectiveIndex.get(itemValue.value)
    }
    if (isItemEqualToValue !== undefined && Array.isArray(items)) {
      const flat = flattenSelectItems(items)
      for (const candidate of flat) {
        if (
          candidate != null &&
          candidate.label != null &&
          isItemEqualToValue(candidate.value as Value, itemValue)
        ) {
          return candidate.label
        }
      }
    }
  }

  // Tier 7: serialized value fallback
  return stringifySelectLabel(itemValue, itemToStringLabel)
}

/**
 * Stateless `O(1)` label resolver mirroring Base UI `Select.Value`'s exact
 * 7-tier precedence without DOM registration or `keepMounted`:
 * 1. `children` render function
 * 2. static `children`
 * 3. `placeholder` (unless `{ value: null }` / `"null"` exists in `items`)
 * 4. `itemToStringLabel`
 * 5. `value.label`
 * 6. `Map`-indexed `items` array or `Object.hasOwn` `Record` (joining `multiple` with `", "`)
 * 7. serialized value fallback
 */
export function resolveSelectValueLabel<Value = unknown>({
  value,
  multiple = false,
  items,
  itemsIndex,
  itemToStringLabel,
  itemToStringValue,
  isItemEqualToValue,
  placeholder,
  children,
  warn = true,
}: ResolveSelectValueLabelOptions<Value>): ReactNode {
  if (
    warn &&
    isDevEnvironment() &&
    shouldWarnMissingSelectLabelSource({
      value,
      multiple,
      items,
      itemToStringLabel,
      children,
    })
  ) {
    console.warn(MISSING_SELECT_LABEL_WARNING)
  }

  // Tier 1: children render function
  if (typeof children === "function") {
    return children(value)
  }

  // Tier 2: static children
  if (children != null) {
    return children
  }

  // Tier 3: placeholder unless items defines a null-valued option label
  const hasSelected = hasSelectValue(value, multiple, itemToStringValue)
  if (
    !hasSelected &&
    placeholder != null &&
    !hasNullSelectItemLabel(items, itemsIndex)
  ) {
    return placeholder
  }

  // Tiers 4–7 (multiple): resolve each item and join with ", "
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return ""
    }
    const effectiveIndex = itemsIndex ?? buildSelectItemsIndex(items)
    const resolved = value.map((entry) =>
      resolveSingleSelectLabel(
        entry as Value,
        items,
        effectiveIndex,
        itemToStringLabel,
        isItemEqualToValue,
      ),
    )
    if (resolved.every((entry) => typeof entry === "string")) {
      return resolved.join(", ")
    }
    const nodes: ReactNode[] = []
    for (let i = 0; i < resolved.length; i += 1) {
      if (i > 0) {
        nodes.push(", ")
      }
      nodes.push(<Fragment key={i}>{resolved[i]}</Fragment>)
    }
    return nodes
  }

  // Tiers 4–7 (single)
  return resolveSingleSelectLabel(
    value as Value,
    items,
    itemsIndex,
    itemToStringLabel,
    isItemEqualToValue,
  )
}

export function itemsMatch<Value>(
  a: Value,
  b: Value,
  isItemEqualToValue?:
    ((itemValue: Value, value: Value) => boolean) | undefined,
): boolean {
  if (isItemEqualToValue !== undefined) {
    if (a == null || b == null) {
      return Object.is(a, b)
    }
    return isItemEqualToValue(a, b)
  }
  return Object.is(a, b)
}

export type ResponsiveSelectChangeEventDetails =
  | SelectPrimitive.Root.OpenChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | ResponsiveOverlayChangeEventDetails

export interface ResponsiveSelectActions {
  readonly unmount: () => void
  readonly close: () => void
}

export type ResponsiveSelectDrawerProps = ResponsiveDrawerOptions

export type ResponsiveSelectSheetProps = ResponsiveSheetOptions

type SelectInputValue<
  Value,
  Multiple extends boolean | undefined,
> = Multiple extends true ? readonly Value[] : Value

type SelectOutputValue<
  Value,
  Multiple extends boolean | undefined,
> = Multiple extends true ? Value[] : Value | null

export interface ResponsiveSelectState<Value = unknown> {
  readonly surface: ResponsiveSelectSurface
  readonly edge: EdgeDirection | undefined
  readonly open: boolean
  readonly value: Value | readonly Value[] | null
  readonly committedValue: Value | readonly Value[] | null
  readonly mode: SelectionCommitMode
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly multiple: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
}

export interface ResponsiveSelectControllerActions<Value = unknown> {
  readonly selectOption: (itemValue: Value) => void
  readonly commit: () => boolean
  readonly clear: () => void
  readonly reset: () => void
  readonly cancel: () => void
  readonly close: () => boolean | void
}

export interface ResponsiveSelectMeta<Value = unknown> {
  readonly rootId: string | undefined
  readonly rootAriaInvalid: ComponentProps<"button">["aria-invalid"]
  readonly listboxId: string
  readonly items: ResponsiveSelectItems | undefined
  readonly itemsIndex: ReadonlyMap<unknown, ReactNode> | undefined
  readonly itemToStringLabel: ((itemValue: Value) => string) | undefined
  readonly itemToStringValue: ((itemValue: Value) => string) | undefined
  readonly isItemEqualToValue:
    ((itemValue: Value, value: Value) => boolean) | undefined
  readonly highlightItemOnHover: boolean
}

export interface ResponsiveSelectContextValue<Value = unknown> {
  readonly state: ResponsiveSelectState<Value>
  readonly actions: ResponsiveSelectControllerActions<Value>
  readonly meta: ResponsiveSelectMeta<Value>
}

const ResponsiveSelectContext =
  createContext<ResponsiveSelectContextValue | null>(null)

export function useResponsiveSelect<
  Value = unknown,
>(): ResponsiveSelectContextValue<Value> {
  const ctx = use(ResponsiveSelectContext)
  if (ctx === null) {
    throw new Error(
      "useResponsiveSelect must be used within a ResponsiveSelect.",
    )
  }
  return ctx as ResponsiveSelectContextValue<Value>
}

export interface ResponsiveSelectContentSlotsContextValue {
  readonly headerSlot: HTMLDivElement | null
  readonly footerSlot: HTMLDivElement | null
  readonly registerTitle: (id?: string) => () => void
}

export const ResponsiveSelectContentSlotsContext =
  createContext<ResponsiveSelectContentSlotsContextValue | null>(null)

interface ActiveOptionStore {
  readonly getActiveId: () => string | null
  readonly setActiveId: (id: string | null) => void
  readonly subscribe: (listener: () => void) => () => void
}

export function createActiveOptionStore(): ActiveOptionStore {
  let activeId: string | null = null
  const listeners = new Set<() => void>()

  return {
    getActiveId() {
      return activeId
    },
    setActiveId(nextId) {
      if (Object.is(activeId, nextId)) {
        return
      }
      activeId = nextId
      for (const listener of listeners) {
        listener()
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export interface AdaptedListboxContextValue {
  readonly activeOptionStore: ActiveOptionStore
  readonly ensureValidActiveOption: (invalidId: string) => void
  readonly selectOption: (itemValue: unknown) => void
  readonly isSelected: (itemValue: unknown) => boolean
  readonly highlightItemOnHover: boolean
}

export const AdaptedListboxContext =
  createContext<AdaptedListboxContextValue | null>(null)

export interface AdaptedGroupContextValue {
  readonly registerLabel: (id?: string) => () => void
}

export const AdaptedGroupContext =
  createContext<AdaptedGroupContextValue | null>(null)

export interface ResponsiveSelectProps<
  Value = string,
  Multiple extends boolean | undefined = false,
  TBreakpoint extends string = Breakpoint,
> {
  /**
   * Responsive Surface map or Breakpoint threshold (`"select" | "drawer" | "sheet"`).
   * Defaults to `"md"` (Drawer below `md`, Native Surface `"select"` at `md+`,
   * or inherited `ResponsiveProvider` default).
   */
  readonly responsive?:
    ResponsiveOverlayInput<"select", TBreakpoint> | undefined
  readonly value?: SelectInputValue<Value, Multiple> | null | undefined
  readonly defaultValue?: SelectInputValue<Value, Multiple> | null | undefined
  readonly onValueChange?:
    ((value: SelectOutputValue<Value, Multiple>) => void) | undefined
  readonly multiple?: Multiple | undefined
  readonly items?: ResponsiveSelectItems<Value> | undefined
  readonly itemToStringLabel?: ((itemValue: Value) => string) | undefined
  readonly itemToStringValue?: ((itemValue: Value) => string) | undefined
  readonly isItemEqualToValue?:
    ((itemValue: Value, value: Value) => boolean) | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveSelectChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<ResponsiveSelectActions | null> | undefined
  readonly modal?: ResponsiveModalProp<ResponsiveSelectSurface> | undefined
  readonly commitMode?: SelectionCommitInput | undefined
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly onCancel?:
    | ((
        draft: SelectOutputValue<Value, Multiple>,
        details?: SelectionCommitOpenChangeDetails,
      ) => void)
    | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly drawerProps?: ResponsiveSelectDrawerProps | undefined
  readonly sheetProps?: ResponsiveSelectSheetProps | undefined
  readonly id?: string | undefined
  readonly "aria-invalid"?: ComponentProps<"button">["aria-invalid"]
  readonly name?: string | undefined
  readonly form?: string | undefined
  readonly autoComplete?: string | undefined
  readonly inputRef?: Ref<HTMLInputElement> | undefined
  readonly required?: boolean | undefined
  readonly readOnly?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly highlightItemOnHover?: boolean | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Dual-engine single-root responsive select (ADR-0008):
 * - On `"select"` (Native Surface), delegates to unmodified host `Select`,
 *   scoping `align`, `side`, and `alignItemWithTrigger` to `"select"` and
 *   guarding against Base UI 1.9.0 `readonly-select-opens`.
 * - On `"drawer"` and `"sheet"`, delegates to host `Drawer` (with unconditional
 *   `VirtualKeyboardProvider`) or host `Sheet` (`max-h-dvh overflow-hidden`)
 *   housing `ResponsivePickerFrame` and a dedicated WAI-ARIA listbox — never
 *   mounting `@base-ui/react/select` inside Drawer or Sheet.
 *
 * Usage guardrails:
 * - Intended for long lists (`>= 6` options) or rich rows without search.
 * - Exclude 2–4 plain-text selects (`NativeSelect`, `ToggleGroup`, or stock `Select`).
 * - Route searchable or `> 30–50`-item lists to `ResponsiveCombobox`.
 */
export function ResponsiveSelect<
  Value = string,
  Multiple extends boolean | undefined = false,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  value: valueProp,
  defaultValue,
  onValueChange,
  multiple: multipleProp,
  items,
  itemToStringLabel,
  itemToStringValue,
  isItemEqualToValue,
  open: openProp,
  defaultOpen,
  onOpenChange: onOpenChangeProp,
  onOpenChangeComplete,
  actionsRef: actionsRefProp,
  modal: modalProp,
  commitMode,
  dismissPolicy = "discard",
  onCancel,
  onDirtyDismissAttempt,
  drawerProps,
  sheetProps,
  id,
  "aria-invalid": rootAriaInvalid,
  name,
  form,
  autoComplete,
  inputRef,
  required = false,
  readOnly = false,
  disabled = false,
  highlightItemOnHover = true,
  children,
}: ResponsiveSelectProps<Value, Multiple, TBreakpoint>) {
  const multiple = Boolean(multipleProp)
  const generatedListboxId = useId()
  const listboxId = `${id ?? generatedListboxId}-listbox`

  const isControlled = valueProp !== undefined
  const initialDefaultValue: Value | readonly Value[] | null = multiple
    ? ((defaultValue as readonly Value[] | undefined) ?? EMPTY_MULTI_VALUE)
    : ((defaultValue as Value | null | undefined) ?? null)
  const initialDefaultValueRef = useRef<Value | readonly Value[] | null>(
    initialDefaultValue,
  )

  const controlledValue: Value | readonly Value[] | null | undefined =
    isControlled
      ? multiple
        ? ((valueProp as readonly Value[] | null | undefined) ??
          EMPTY_MULTI_VALUE)
        : ((valueProp as Value | null | undefined) ?? null)
      : undefined

  const itemsIndex = useMemo(() => buildSelectItemsIndex(items), [items])

  const commitOpenChangeRef =
    useRef<
      (nextOpen: boolean, details: SelectionCommitOpenChangeDetails) => void
    >(NOOP)
  const requestCloseRef = useRef<() => void>(NOOP)

  const handleGuardedOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ResponsiveSelectChangeEventDetails) => {
      if (nextOpen && (disabled || readOnly)) {
        eventDetails.cancel()
        return
      }
      commitOpenChangeRef.current(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }
      onOpenChangeProp?.(nextOpen, eventDetails)
    },
    [disabled, onOpenChangeProp, readOnly],
  )

  const controller = useResponsiveOverlayController<
    ResponsiveSelectSurface,
    ResponsiveSelectChangeEventDetails,
    unknown,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "select",
    open: openProp,
    defaultOpen,
    onOpenChange: handleGuardedOpenChange,
    modal: modalProp,
    defaultModal: RESPONSIVE_SELECT_DEFAULT_MODAL,
    drawerSnapPoints: drawerProps,
    componentName: "ResponsiveSelect",
    actionsRef: actionsRefProp,
  })

  const surface = controller.resolved.surface
  const edge =
    "edge" in controller.resolved ? controller.resolved.edge : undefined
  const swipeDirection =
    "swipeDirection" in controller.resolved
      ? controller.resolved.swipeDirection
      : undefined

  const isEqual = useCallback(
    (
      a: Value | readonly Value[] | null,
      b: Value | readonly Value[] | null,
    ): boolean => {
      if (multiple) {
        const arrA = Array.isArray(a) ? (a as readonly Value[]) : []
        const arrB = Array.isArray(b) ? (b as readonly Value[]) : []
        return areSetValuesEqual(arrA, arrB, isItemEqualToValue)
      }
      if (isItemEqualToValue !== undefined) {
        if (a == null || b == null) {
          return Object.is(a, b)
        }
        return isItemEqualToValue(a as Value, b as Value)
      }
      return areValuesEqual(a, b)
    },
    [isItemEqualToValue, multiple],
  )

  const isValueEmpty = useCallback(
    (val: Value | readonly Value[] | null): boolean =>
      !hasSelectValue(val, multiple, itemToStringValue),
    [itemToStringValue, multiple],
  )

  const handleCommitValueChange = useCallback(
    (nextValue: Value | readonly Value[] | null) => {
      onValueChange?.(nextValue as SelectOutputValue<Value, Multiple>)
    },
    [onValueChange],
  )

  const handleCommitCancel = useCallback(
    (
      draft: Value | readonly Value[] | null,
      details?: SelectionCommitOpenChangeDetails,
    ) => {
      onCancel?.(draft as SelectOutputValue<Value, Multiple>, details)
    },
    [onCancel],
  )

  const handleRequestClose = useCallback(() => {
    requestCloseRef.current()
  }, [])

  const commit = useSelectionCommit<Value | readonly Value[] | null>({
    value: controlledValue,
    defaultValue: initialDefaultValue,
    isControlled,
    emptyValue: multiple ? EMPTY_MULTI_VALUE : null,
    onValueChange: handleCommitValueChange,
    surface,
    edge,
    commitMode,
    defaultCommitMode: multiple
      ? STAGED_ADAPTED_COMMIT_DEFAULTS
      : IMMEDIATE_COMMIT_DEFAULTS,
    dismissPolicy,
    isEqual,
    isEmpty: isValueEmpty,
    closeOnCommit: true,
    closeOnImmediateSelect: !multiple,
    requestClose: handleRequestClose,
    onCancel: onCancel !== undefined ? handleCommitCancel : undefined,
    onDirtyDismissAttempt,
  })

  const closeOverlay = controller.contextValue.actions.close

  useIsomorphicLayoutEffect(() => {
    commitOpenChangeRef.current = commit.handleOpenChange
    requestCloseRef.current = () => {
      closeOverlay()
    }
  }, [closeOverlay, commit.handleOpenChange])

  const selectOption = useCallback(
    (itemValue: Value) => {
      if (disabled || readOnly) {
        return
      }
      if (multiple) {
        commit.actions.select((prev) => {
          const current = Array.isArray(prev) ? (prev as readonly Value[]) : []
          const exists = current.some((entry) =>
            itemsMatch(entry, itemValue, isItemEqualToValue),
          )
          if (exists) {
            return current.filter(
              (entry) => !itemsMatch(entry, itemValue, isItemEqualToValue),
            )
          }
          return [...current, itemValue]
        })
        return
      }
      commit.actions.select(itemValue)
    },
    [commit.actions, disabled, isItemEqualToValue, multiple, readOnly],
  )

  // Passive native HTML <form> reset handling across all 3 Surfaces (also fixes
  // Base UI `uncontrolled-form-reset` by restoring initial defaultValue).
  const formProxyInputRef = useRef<HTMLInputElement | null>(null)
  const mergedProxyInputRef = useMergedRefs(formProxyInputRef, inputRef)

  const handleNativeFormReset = useEffectEvent(() => {
    commit.setCommittedValue(initialDefaultValueRef.current)
  })

  useEffect(() => {
    const proxyInput = formProxyInputRef.current
    const triggerEl = controller.contextValue.meta.triggerRef.current
    let targetForm: HTMLFormElement | null = proxyInput?.form ?? null
    if (targetForm === null && triggerEl !== null) {
      targetForm = triggerEl.closest("form")
    }
    if (targetForm === null && form !== undefined) {
      const byId = document.getElementById(form)
      if (byId instanceof HTMLFormElement) {
        targetForm = byId
      }
    }
    if (targetForm === null) {
      return
    }
    const handleReset = () => {
      handleNativeFormReset()
    }
    targetForm.addEventListener("reset", handleReset, { passive: true })
    return () => {
      targetForm.removeEventListener("reset", handleReset)
    }
  }, [controller.contextValue.meta.triggerRef, form, surface])

  const selectState = useMemo<ResponsiveSelectState<Value>>(
    () => ({
      surface,
      edge,
      open: controller.open,
      value: commit.state.value,
      committedValue: commit.state.committedValue,
      mode: commit.state.mode,
      isDirty: commit.state.isDirty,
      isEmpty: commit.state.isEmpty,
      multiple,
      disabled,
      readOnly,
      required,
    }),
    [
      commit.state.committedValue,
      commit.state.isDirty,
      commit.state.isEmpty,
      commit.state.mode,
      commit.state.value,
      controller.open,
      disabled,
      edge,
      multiple,
      readOnly,
      required,
      surface,
    ],
  )

  const selectActions = useMemo<ResponsiveSelectControllerActions<Value>>(
    () => ({
      selectOption,
      commit: commit.actions.commit,
      clear: commit.actions.clear,
      reset: commit.actions.reset,
      cancel: commit.actions.cancel,
      close: closeOverlay,
    }),
    [
      closeOverlay,
      commit.actions.cancel,
      commit.actions.clear,
      commit.actions.commit,
      commit.actions.reset,
      selectOption,
    ],
  )

  const selectMeta = useMemo<ResponsiveSelectMeta<Value>>(
    () => ({
      rootId: id,
      rootAriaInvalid,
      listboxId,
      items,
      itemsIndex,
      itemToStringLabel,
      itemToStringValue,
      isItemEqualToValue,
      highlightItemOnHover,
    }),
    [
      highlightItemOnHover,
      id,
      isItemEqualToValue,
      itemToStringLabel,
      itemToStringValue,
      items,
      itemsIndex,
      listboxId,
      rootAriaInvalid,
    ],
  )

  const selectContextValue = useMemo<ResponsiveSelectContextValue<Value>>(
    () => ({
      state: selectState,
      actions: selectActions,
      meta: selectMeta,
    }),
    [selectActions, selectMeta, selectState],
  )

  const handleAdaptedValidationFocus = () => {
    controller.contextValue.meta.triggerRef.current?.focus()
  }

  const proxyInputValue = useMemo(() => {
    if (!multiple) {
      return stringifySelectValue(
        commit.state.committedValue as Value,
        itemToStringValue,
      )
    }
    if (
      !Array.isArray(commit.state.committedValue) ||
      commit.state.committedValue.length === 0
    ) {
      return ""
    }
    const joined = (commit.state.committedValue as readonly Value[])
      .map((entry) => stringifySelectValue(entry, itemToStringValue))
      .join(",")
    return joined.length > 0 ? joined : "1"
  }, [commit.state.committedValue, itemToStringValue, multiple])

  const handleNativeValueChange = useCallback(
    (nextValue: unknown) => {
      if (disabled || readOnly) {
        return
      }
      commit.actions.select(nextValue as Value | readonly Value[] | null)
    },
    [commit.actions, disabled, readOnly],
  )

  const adaptedFormInputs =
    surface !== "select" ? (
      <>
        <input
          ref={mergedProxyInputRef}
          type="text"
          form={form}
          autoComplete={autoComplete}
          value={proxyInputValue}
          onChange={NOOP}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          tabIndex={-1}
          aria-hidden="true"
          onInvalid={handleAdaptedValidationFocus}
          onFocus={handleAdaptedValidationFocus}
          className="sr-only"
        />
        {name !== undefined && !multiple && (
          <input
            type="hidden"
            name={name}
            form={form}
            value={stringifySelectValue(
              commit.state.committedValue as Value,
              itemToStringValue,
            )}
            disabled={disabled}
          />
        )}
        {name !== undefined &&
          multiple &&
          Array.isArray(commit.state.committedValue) &&
          (commit.state.committedValue as readonly Value[]).map(
            (entry, idx) => {
              const serialized = stringifySelectValue(entry, itemToStringValue)
              return (
                <input
                  key={`${serialized}-${idx}`}
                  type="hidden"
                  name={name}
                  form={form}
                  value={serialized}
                  disabled={disabled}
                />
              )
            },
          )}
      </>
    ) : null

  let surfaceRoot: ReactNode
  if (surface === "select") {
    surfaceRoot = (
      <Select
        id={id}
        name={name}
        form={form}
        autoComplete={autoComplete}
        inputRef={inputRef}
        required={required}
        readOnly={readOnly}
        disabled={disabled}
        multiple={multiple}
        modal={toBooleanModal(controller.modal)}
        highlightItemOnHover={highlightItemOnHover}
        items={items as SelectPrimitive.Root.Props<Value, boolean>["items"]}
        itemToStringLabel={itemToStringLabel}
        itemToStringValue={itemToStringValue}
        isItemEqualToValue={isItemEqualToValue}
        value={commit.state.value as never}
        onValueChange={handleNativeValueChange}
        open={controller.open}
        onOpenChange={controller.onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={controller.actionsRef}
      >
        {children}
      </Select>
    )
  } else if (surface === "drawer") {
    surfaceRoot = (
      <Drawer
        open={controller.open}
        onOpenChange={controller.onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={controller.actionsRef}
        modal={controller.modal}
        swipeDirection={swipeDirection ?? "down"}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        disablePointerDismissal={drawerProps?.disablePointerDismissal}
        snapPoints={controller.snapPointsProps.snapPoints}
        snapPoint={controller.snapPointsProps.snapPoint}
        defaultSnapPoint={controller.snapPointsProps.defaultSnapPoint}
        onSnapPointChange={controller.snapPointsProps.onSnapPointChange}
        snapToSequentialPoints={
          controller.snapPointsProps.snapToSequentialPoints
        }
      >
        {children}
        {adaptedFormInputs}
      </Drawer>
    )
  } else {
    surfaceRoot = (
      <Sheet
        open={controller.open}
        onOpenChange={controller.onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={controller.actionsRef}
        modal={controller.modal}
        disablePointerDismissal={sheetProps?.disablePointerDismissal}
      >
        {children}
        {adaptedFormInputs}
      </Sheet>
    )
  }

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <SelectionCommitProvider value={commit.contextValue}>
        <ResponsiveSelectContext
          value={selectContextValue as ResponsiveSelectContextValue}
        >
          {surfaceRoot}
        </ResponsiveSelectContext>
      </SelectionCommitProvider>
    </ResponsiveOverlayProvider>
  )
}

export interface ResponsiveSelectTriggerProps extends Omit<
  ComponentProps<typeof SelectTrigger>,
  "className"
> {
  readonly className?: string | undefined
}

const ADAPTED_TRIGGER_CLASS =
  "flex w-fit items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent py-2 pr-2 pl-2.5 text-sm whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground data-[size=default]:h-8 data-[size=sm]:h-7 data-[size=sm]:rounded-md *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5 dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

/**
 * Trigger button for `ResponsiveSelect`.
 * Mirrors host `SelectTrigger` (`size`, `data-slot="select-trigger"`, `render`,
 * `nativeButton`) with `role="combobox"`, `aria-haspopup="listbox"`,
 * `aria-expanded`, and `aria-controls`, blocking open when `disabled || readOnly`
 * across all three Surfaces.
 */
export function ResponsiveSelectTrigger({
  className,
  size = "default",
  id: idProp,
  disabled: disabledProp = false,
  nativeButton = true,
  render,
  onClick,
  onMouseDown,
  onKeyDown,
  "aria-invalid": ariaInvalidProp,
  ref,
  children,
  ...props
}: ResponsiveSelectTriggerProps) {
  const overlay = useResponsiveOverlay<ResponsiveSelectSurface>()
  const select = useResponsiveSelect()
  const { setTriggerElement } = overlay.actions

  const isDisabled = select.state.disabled || disabledProp
  const isReadOnly = select.state.readOnly
  const isBlocked = isDisabled || isReadOnly
  const resolvedId = idProp ?? select.meta.rootId
  const resolvedAriaInvalid = ariaInvalidProp ?? select.meta.rootAriaInvalid
  const isInvalid =
    resolvedAriaInvalid === true || resolvedAriaInvalid === "true"

  const isCommittedEmpty = !hasSelectValue(
    select.state.committedValue,
    select.state.multiple,
    select.meta.itemToStringValue,
  )

  const handleSetTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setTriggerElement(node)
    },
    [setTriggerElement],
  )
  const mergedTriggerRef = useMergedRefs<HTMLButtonElement>(
    handleSetTriggerRef,
    ref,
  )

  if (select.state.surface === "select") {
    return (
      <SelectTrigger
        ref={mergedTriggerRef}
        id={resolvedId}
        size={size}
        disabled={isDisabled}
        nativeButton={nativeButton}
        render={render}
        aria-readonly={isReadOnly || undefined}
        aria-invalid={resolvedAriaInvalid}
        data-surface="select"
        data-readonly={isReadOnly ? "" : undefined}
        data-placeholder={isCommittedEmpty ? "" : undefined}
        onMouseDown={(event) => {
          onMouseDown?.(event)
          if (isBlocked) {
            event.preventDefault()
          }
        }}
        onClick={(event) => {
          onClick?.(event)
          if (isBlocked) {
            event.preventDefault()
          }
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event)
          if (
            isBlocked &&
            (event.key === "ArrowDown" ||
              event.key === "ArrowUp" ||
              event.key === "Enter" ||
              event.key === " ")
          ) {
            event.preventDefault()
          }
        }}
        className={cn(className)}
        {...props}
      >
        {children}
      </SelectTrigger>
    )
  }

  const handleAdaptedKeyDown: NonNullable<
    ResponsiveSelectTriggerProps["onKeyDown"]
  > = (event) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) {
      return
    }
    if (isBlocked) {
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault()
      }
      return
    }
    if (
      !select.state.open &&
      (event.key === "ArrowDown" || event.key === "ArrowUp")
    ) {
      event.preventDefault()
      overlay.actions.setOpen(true)
    }
  }

  const handleAdaptedClick: NonNullable<
    ResponsiveSelectTriggerProps["onClick"]
  > = (event) => {
    onClick?.(event)
    if (isBlocked) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  const handleAdaptedMouseDown: NonNullable<
    ResponsiveSelectTriggerProps["onMouseDown"]
  > = (event) => {
    onMouseDown?.(event)
    if (isBlocked) {
      event.preventDefault()
    }
  }

  const TriggerPrimitive =
    select.state.surface === "drawer" ? DrawerTrigger : SheetTrigger

  return (
    <TriggerPrimitive
      ref={mergedTriggerRef}
      id={resolvedId}
      disabled={isDisabled}
      nativeButton={nativeButton}
      render={render as ReactElement | undefined}
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={select.state.open}
      aria-controls={select.state.open ? select.meta.listboxId : undefined}
      aria-readonly={isReadOnly || undefined}
      aria-required={select.state.required || undefined}
      aria-disabled={isDisabled || undefined}
      aria-invalid={resolvedAriaInvalid}
      data-slot="select-trigger"
      data-size={size}
      data-surface={select.state.surface}
      data-edge={select.state.edge}
      data-placeholder={isCommittedEmpty ? "" : undefined}
      data-readonly={isReadOnly ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      onMouseDown={handleAdaptedMouseDown}
      onClick={handleAdaptedClick}
      onKeyDown={handleAdaptedKeyDown}
      className={cn(ADAPTED_TRIGGER_CLASS, className)}
      {...(props as Record<string, unknown>)}
    >
      {children}
      {TRIGGER_CHEVRON_ICON}
    </TriggerPrimitive>
  )
}

interface AdaptedSelectValueProps extends Omit<
  ComponentProps<"span">,
  "children" | "className"
> {
  readonly className?: string | undefined
  readonly render?: useRender.RenderProp | undefined
  readonly resolvedLabel: ReactNode
  readonly isCommittedEmpty: boolean
}

function AdaptedSelectValue({
  className,
  render,
  resolvedLabel,
  isCommittedEmpty,
  ...props
}: AdaptedSelectValueProps) {
  return useRender({
    defaultTagName: "span",
    render,
    props: mergeProps<"span">(
      {
        className: cn("flex flex-1 text-left", className),
        children: resolvedLabel,
      },
      props,
      {
        "data-slot": "select-value",
        "data-placeholder": isCommittedEmpty ? "" : undefined,
      } as ComponentProps<"span">,
    ),
  })
}

export interface ResponsiveSelectValueProps extends Omit<
  ComponentProps<"span">,
  "children" | "className"
> {
  readonly className?: string | undefined
  readonly placeholder?: ReactNode | undefined
  readonly children?: ReactNode | ((value: unknown) => ReactNode) | undefined
  readonly render?: useRender.RenderProp | undefined
}

/**
 * Stateless `O(1)` value readout mirroring Base UI's 7-tier `Select.Value`
 * precedence, always reading `committedValue` (never an uncommitted Staged
 * Draft) with zero DOM registration and zero `keepMounted`.
 */
export function ResponsiveSelectValue({
  className,
  placeholder,
  children,
  render,
  ...props
}: ResponsiveSelectValueProps) {
  const select = useResponsiveSelect()
  const warnedRef = useRef(false)

  const shouldWarn = shouldWarnMissingSelectLabelSource({
    value: select.state.committedValue,
    multiple: select.state.multiple,
    items: select.meta.items,
    itemToStringLabel: select.meta.itemToStringLabel,
    children,
  })

  useEffect(() => {
    if (!shouldWarn || warnedRef.current || !isDevEnvironment()) {
      return
    }
    warnedRef.current = true
    console.warn(MISSING_SELECT_LABEL_WARNING)
  }, [shouldWarn])

  const resolvedLabel = resolveSelectValueLabel({
    value: select.state.committedValue,
    multiple: select.state.multiple,
    items: select.meta.items,
    itemsIndex: select.meta.itemsIndex,
    itemToStringLabel: select.meta.itemToStringLabel,
    itemToStringValue: select.meta.itemToStringValue,
    isItemEqualToValue: select.meta.isItemEqualToValue,
    placeholder,
    children,
    warn: false,
  })

  const isCommittedEmpty = !hasSelectValue(
    select.state.committedValue,
    select.state.multiple,
    select.meta.itemToStringValue,
  )

  if (select.state.surface === "select") {
    return (
      <SelectValue
        data-placeholder={isCommittedEmpty ? "" : undefined}
        {...(render !== undefined
          ? { render: render as SelectPrimitive.Value.Props["render"] }
          : {})}
        className={cn(className)}
        {...props}
      >
        {resolvedLabel ?? ""}
      </SelectValue>
    )
  }

  return (
    <AdaptedSelectValue
      className={className}
      render={render}
      resolvedLabel={resolvedLabel}
      isCommittedEmpty={isCommittedEmpty}
      {...props}
    />
  )
}

export interface ResponsiveSelectContentProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly className?: string | undefined
  /** Native `"select"` Surface positioning only. */
  readonly side?: SelectPrimitive.Positioner.Props["side"] | undefined
  /** Native `"select"` Surface positioning only. */
  readonly sideOffset?:
    SelectPrimitive.Positioner.Props["sideOffset"] | undefined
  /** Native `"select"` Surface positioning only. */
  readonly align?: SelectPrimitive.Positioner.Props["align"] | undefined
  /** Native `"select"` Surface positioning only. */
  readonly alignOffset?:
    SelectPrimitive.Positioner.Props["alignOffset"] | undefined
  /** Native `"select"` Surface positioning only. */
  readonly alignItemWithTrigger?:
    SelectPrimitive.Positioner.Props["alignItemWithTrigger"] | undefined
  /** Sheet Surface only: show the close icon button (default `true`). */
  readonly showCloseButton?: boolean | undefined
  /** Adapted Drawer/Sheet initial focus override (defaults to `createTouchSafeInitialFocus`). */
  readonly initialFocus?:
    boolean | RefObject<HTMLElement | null> | PickerInitialFocusFn | undefined
  /** Focus return target override (defaults to trigger restoration). */
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
}

export function getEnabledOptionElements(
  listbox: HTMLElement | null,
): HTMLElement[] {
  if (listbox === null) {
    return []
  }
  return Array.from(
    listbox.querySelectorAll<HTMLElement>(
      '[role="option"]:not([aria-disabled="true"])',
    ),
  )
}

export function getOptionTypeaheadLabel(element: HTMLElement): string {
  const explicit = element.getAttribute("data-select-label")
  if (explicit !== null) {
    return explicit.trim().toLowerCase()
  }
  return (element.textContent ?? "").trim().toLowerCase()
}

interface AdaptedListboxProps {
  readonly activeOptionStore: ActiveOptionStore
  readonly listboxRef: Ref<HTMLDivElement>
  readonly id: string
  readonly multiple: boolean
  readonly readOnly: boolean
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
  readonly onFocus: (event: FocusEvent<HTMLDivElement>) => void
  readonly onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
  readonly children: ReactNode
}

export function AdaptedListbox({
  activeOptionStore,
  listboxRef,
  id,
  multiple,
  readOnly,
  ariaLabel,
  ariaLabelledBy,
  onFocus,
  onKeyDown,
  children,
}: AdaptedListboxProps) {
  const isListboxTabStop = useSyncExternalStore(
    activeOptionStore.subscribe,
    () => activeOptionStore.getActiveId() === null,
    () => true,
  )

  return (
    <div
      ref={listboxRef}
      id={id}
      role="listbox"
      aria-multiselectable={multiple || undefined}
      aria-readonly={readOnly || undefined}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      tabIndex={isListboxTabStop ? 0 : -1}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      data-slot="select-list"
      className="flex flex-col p-2 outline-none"
    >
      {children}
    </div>
  )
}

/**
 * 3-way overlay content container for `ResponsiveSelect`:
 * - On `"select"` (Native Surface), delegates to unmodified host `SelectContent`
 *   with `align`, `side`, and `alignItemWithTrigger`.
 * - On `"drawer"` and `"sheet"`, mounts `ResponsiveDrawerContentShell` or
 *   `ResponsiveNonModalSheetContent` housing `ResponsivePickerFrame` and a
 *   dedicated WAI-ARIA listbox (`role="listbox"` / `role="option"`).
 */
