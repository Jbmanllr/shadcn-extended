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
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { mergeProps } from "@base-ui/react/merge-props"
import { Select as SelectPrimitive } from "@base-ui/react/select"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { CheckIcon, ChevronDownIcon } from "lucide-react"

import {
  Drawer,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
  ResponsiveOverlayProvider,
  isDevEnvironment,
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  useTitleRegistry,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  ResponsivePickerScrollBody,
  normalizePickerSurface,
  useTouchSafeInitialFocus,
  type PickerInitialFocusFn,
} from "@/components/ui/responsive-picker-frame"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitFooter,
  SelectionCommitProvider,
  SelectionCommitReset,
  areSetValuesEqual,
  areValuesEqual,
  useSelectionCommit,
  type SelectionCommitActionButtonProps,
  type SelectionCommitFooterProps,
  type SelectionCommitInput,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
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
const EMPTY_VALUE_SET: ReadonlySet<unknown> = new Set()
const NOOP = () => {}
const TYPEAHEAD_RESET_MS = 500
const LISTBOX_PAGE_STEP = 10
const FALLBACK_ADAPTED_LABEL = "Select an option"

const TRIGGER_CHEVRON_ICON = (
  <ChevronDownIcon
    aria-hidden="true"
    className="pointer-events-none text-muted-foreground"
  />
)

const ITEM_CHECK_ICON = (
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

function itemsMatch<Value>(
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

interface ResponsiveSelectContentSlotsContextValue {
  readonly headerSlot: HTMLDivElement | null
  readonly footerSlot: HTMLDivElement | null
  readonly registerTitle: (id?: string) => () => void
}

const ResponsiveSelectContentSlotsContext =
  createContext<ResponsiveSelectContentSlotsContextValue | null>(null)

interface ActiveOptionStore {
  readonly getActiveId: () => string | null
  readonly setActiveId: (id: string | null) => void
  readonly subscribe: (listener: () => void) => () => void
}

function createActiveOptionStore(): ActiveOptionStore {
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

interface AdaptedListboxContextValue {
  readonly activeOptionStore: ActiveOptionStore
  readonly ensureValidActiveOption: (invalidId: string) => void
  readonly selectOption: (itemValue: unknown) => void
  readonly isSelected: (itemValue: unknown) => boolean
  readonly highlightItemOnHover: boolean
}

const AdaptedListboxContext = createContext<AdaptedListboxContextValue | null>(
  null,
)

interface AdaptedGroupContextValue {
  readonly registerLabel: (id?: string) => () => void
}

const AdaptedGroupContext = createContext<AdaptedGroupContextValue | null>(null)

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

function getEnabledOptionElements(listbox: HTMLElement | null): HTMLElement[] {
  if (listbox === null) {
    return []
  }
  return Array.from(
    listbox.querySelectorAll<HTMLElement>(
      '[role="option"]:not([aria-disabled="true"])',
    ),
  )
}

function getOptionTypeaheadLabel(element: HTMLElement): string {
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

function AdaptedListbox({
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
export function ResponsiveSelectContent({
  className,
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  alignItemWithTrigger = true,
  showCloseButton = true,
  initialFocus: initialFocusProp,
  finalFocus: finalFocusProp,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  onKeyDown: onKeyDownProp,
  ref,
  children,
  ...props
}: ResponsiveSelectContentProps) {
  const overlay = useResponsiveOverlay<ResponsiveSelectSurface>()
  const select = useResponsiveSelect()

  const popupRef = useRef<HTMLDivElement | null>(null)
  const listboxRef = useRef<HTMLDivElement | null>(null)
  const typeaheadBufferRef = useRef("")
  const typeaheadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null)
  const [footerSlot, setFooterSlot] = useState<HTMLDivElement | null>(null)
  const [nativePopupElement, setNativePopupElement] =
    useState<HTMLDivElement | null>(null)
  const { titleId: activeTitleId, registerTitle } = useTitleRegistry()
  const activeOptionStore = useMemo(() => createActiveOptionStore(), [])

  const clearTypeahead = useCallback(() => {
    if (typeaheadTimerRef.current !== null) {
      clearTimeout(typeaheadTimerRef.current)
      typeaheadTimerRef.current = null
    }
    typeaheadBufferRef.current = ""
  }, [])

  const attachListboxRef = useCallback(
    (node: HTMLDivElement | null) => {
      listboxRef.current = node
      return () => {
        listboxRef.current = null
        clearTypeahead()
        activeOptionStore.setActiveId(null)
      }
    },
    [activeOptionStore, clearTypeahead],
  )

  useIsomorphicLayoutEffect(() => {
    if (!select.state.open) {
      clearTypeahead()
      activeOptionStore.setActiveId(null)
    }
  }, [activeOptionStore, clearTypeahead, select.state.open])

  const getInitialOptionElement = useCallback((): HTMLElement | null => {
    const options = getEnabledOptionElements(listboxRef.current)
    if (options.length === 0) {
      activeOptionStore.setActiveId(null)
      return null
    }
    const selected = options.find(
      (option) => option.getAttribute("aria-selected") === "true",
    )
    const target = selected ?? options[0] ?? null
    activeOptionStore.setActiveId(
      target !== null && target.id.length > 0 ? target.id : null,
    )
    return target
  }, [activeOptionStore])

  const ensureValidActiveOption = useCallback(
    (invalidId: string) => {
      if (activeOptionStore.getActiveId() !== invalidId) {
        return
      }
      const options = getEnabledOptionElements(listboxRef.current).filter(
        (option) => option.id !== invalidId,
      )
      if (options.length === 0) {
        activeOptionStore.setActiveId(null)
        return
      }
      const selected = options.find(
        (option) => option.getAttribute("aria-selected") === "true",
      )
      const fallback = selected ?? options[0]
      activeOptionStore.setActiveId(
        fallback !== undefined && fallback.id.length > 0 ? fallback.id : null,
      )
    },
    [activeOptionStore],
  )

  const touchSafeInitialFocus = useTouchSafeInitialFocus(
    getInitialOptionElement,
    popupRef,
  )

  const resolvedInitialFocus = initialFocusProp ?? touchSafeInitialFocus
  const resolvedFinalFocus = overlay.meta.resolveFinalFocus(finalFocusProp)

  const focusOption = useCallback(
    (option: HTMLElement | undefined) => {
      if (option === undefined) {
        return
      }
      if (option.id.length > 0) {
        activeOptionStore.setActiveId(option.id)
      }
      option.focus()
      if (typeof option.scrollIntoView === "function") {
        option.scrollIntoView({ block: "nearest" })
      }
    },
    [activeOptionStore],
  )

  const handleListboxFocus = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      if (event.target !== listboxRef.current) {
        return
      }
      const target = getInitialOptionElement()
      if (target !== null) {
        focusOption(target)
      }
    },
    [focusOption, getInitialOptionElement],
  )

  const handlePopupKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDownProp?.(event)
      if (event.defaultPrevented || event.target !== popupRef.current) {
        return
      }
      if (
        event.key !== "ArrowDown" &&
        event.key !== "ArrowUp" &&
        event.key !== "Home" &&
        event.key !== "End"
      ) {
        return
      }
      const options = getEnabledOptionElements(listboxRef.current)
      if (options.length === 0) {
        return
      }
      event.preventDefault()
      if (event.key === "ArrowUp" || event.key === "End") {
        focusOption(options[options.length - 1])
        return
      }
      if (event.key === "Home") {
        focusOption(options[0])
        return
      }
      const target = getInitialOptionElement() ?? options[0]
      focusOption(target)
    },
    [focusOption, getInitialOptionElement, onKeyDownProp],
  )

  const handleListboxKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const options = getEnabledOptionElements(listboxRef.current)
      if (options.length === 0) {
        return
      }

      const activeEl =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
      const currentIndex = activeEl !== null ? options.indexOf(activeEl) : -1

      if (event.key === "ArrowDown") {
        event.preventDefault()
        const nextIndex =
          currentIndex === -1
            ? 0
            : Math.min(currentIndex + 1, options.length - 1)
        focusOption(options[nextIndex])
        return
      }

      if (event.key === "ArrowUp") {
        event.preventDefault()
        const prevIndex =
          currentIndex === -1
            ? options.length - 1
            : Math.max(currentIndex - 1, 0)
        focusOption(options[prevIndex])
        return
      }

      if (event.key === "Home") {
        event.preventDefault()
        focusOption(options[0])
        return
      }

      if (event.key === "End") {
        event.preventDefault()
        focusOption(options[options.length - 1])
        return
      }

      if (event.key === "PageDown") {
        event.preventDefault()
        const base = currentIndex === -1 ? 0 : currentIndex
        focusOption(
          options[Math.min(base + LISTBOX_PAGE_STEP, options.length - 1)],
        )
        return
      }

      if (event.key === "PageUp") {
        event.preventDefault()
        const base = currentIndex === -1 ? 0 : currentIndex
        focusOption(options[Math.max(base - LISTBOX_PAGE_STEP, 0)])
        return
      }

      if (event.key === "Enter") {
        if (currentIndex !== -1) {
          event.preventDefault()
          options[currentIndex]?.click()
        }
        return
      }

      if (event.key === " ") {
        if (typeaheadBufferRef.current.length > 0) {
          const candidateQuery = `${typeaheadBufferRef.current} `
          const matchingOption = options.find((option) =>
            getOptionTypeaheadLabel(option).startsWith(candidateQuery),
          )
          if (matchingOption !== undefined) {
            event.preventDefault()
            typeaheadBufferRef.current = candidateQuery
            if (typeaheadTimerRef.current !== null) {
              clearTimeout(typeaheadTimerRef.current)
            }
            typeaheadTimerRef.current = setTimeout(() => {
              typeaheadBufferRef.current = ""
              typeaheadTimerRef.current = null
            }, TYPEAHEAD_RESET_MS)
            focusOption(matchingOption)
            return
          }
          clearTypeahead()
        }
        if (currentIndex !== -1) {
          event.preventDefault()
          options[currentIndex]?.click()
        }
        return
      }

      // 500ms typeahead on option `label` (or textContent fallback)
      if (
        event.key.length === 1 &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        event.preventDefault()
        const char = event.key.toLowerCase()
        const prevBuffer = typeaheadBufferRef.current
        const isRepeatedSingleChar =
          prevBuffer.length === 1 && prevBuffer === char
        const query = isRepeatedSingleChar ? char : prevBuffer + char
        typeaheadBufferRef.current = query

        if (typeaheadTimerRef.current !== null) {
          clearTimeout(typeaheadTimerRef.current)
        }
        typeaheadTimerRef.current = setTimeout(() => {
          typeaheadBufferRef.current = ""
          typeaheadTimerRef.current = null
        }, TYPEAHEAD_RESET_MS)

        const startIndex =
          isRepeatedSingleChar && currentIndex !== -1
            ? (currentIndex + 1) % options.length
            : currentIndex !== -1
              ? currentIndex
              : 0

        for (let offset = 0; offset < options.length; offset += 1) {
          const idx = (startIndex + offset) % options.length
          const candidate = options[idx]
          if (
            candidate !== undefined &&
            getOptionTypeaheadLabel(candidate).startsWith(query)
          ) {
            focusOption(candidate)
            return
          }
        }
      }
    },
    [clearTypeahead, focusOption],
  )

  const selectedValueSet = useMemo<ReadonlySet<unknown> | null>(() => {
    if (
      !select.state.multiple ||
      select.meta.isItemEqualToValue !== undefined
    ) {
      return null
    }
    return Array.isArray(select.state.value)
      ? new Set<unknown>(select.state.value)
      : EMPTY_VALUE_SET
  }, [
    select.meta.isItemEqualToValue,
    select.state.multiple,
    select.state.value,
  ])

  const isSelected = useCallback(
    (itemValue: unknown): boolean => {
      if (selectedValueSet !== null) {
        return selectedValueSet.has(itemValue)
      }
      const current = select.state.value
      if (select.state.multiple) {
        return (
          Array.isArray(current) &&
          current.some((entry) =>
            itemsMatch(entry, itemValue, select.meta.isItemEqualToValue),
          )
        )
      }
      return itemsMatch(current, itemValue, select.meta.isItemEqualToValue)
    },
    [
      select.meta.isItemEqualToValue,
      select.state.multiple,
      select.state.value,
      selectedValueSet,
    ],
  )

  const adaptedListboxContextValue = useMemo<AdaptedListboxContextValue>(
    () => ({
      activeOptionStore,
      ensureValidActiveOption,
      selectOption: select.actions.selectOption,
      isSelected,
      highlightItemOnHover: select.meta.highlightItemOnHover,
    }),
    [
      activeOptionStore,
      ensureValidActiveOption,
      isSelected,
      select.actions.selectOption,
      select.meta.highlightItemOnHover,
    ],
  )

  const slotsContextValue = useMemo<ResponsiveSelectContentSlotsContextValue>(
    () => ({
      headerSlot,
      footerSlot:
        select.state.surface === "select" ? nativePopupElement : footerSlot,
      registerTitle,
    }),
    [
      footerSlot,
      headerSlot,
      nativePopupElement,
      registerTitle,
      select.state.surface,
    ],
  )

  const handleNativePopupRef = useCallback((node: HTMLDivElement | null) => {
    popupRef.current = node
    setNativePopupElement(node)
  }, [])

  const mergedNativePopupRef = useMergedRefs<HTMLDivElement>(
    handleNativePopupRef,
    ref,
  )
  const mergedAdaptedPopupRef = useMergedRefs<HTMLDivElement>(popupRef, ref)

  if (select.state.surface === "select") {
    return (
      <ResponsiveSelectContentSlotsContext value={slotsContextValue}>
        <SelectContent
          ref={mergedNativePopupRef}
          side={side}
          sideOffset={sideOffset}
          align={align}
          alignOffset={alignOffset}
          alignItemWithTrigger={alignItemWithTrigger}
          finalFocus={resolvedFinalFocus}
          onKeyDown={onKeyDownProp}
          data-surface="select"
          data-mode={select.state.mode}
          className={cn(className)}
          {...props}
        >
          {children}
        </SelectContent>
      </ResponsiveSelectContentSlotsContext>
    )
  }

  const hasCustomName =
    ariaLabelProp !== undefined ||
    ariaLabelledByProp !== undefined ||
    activeTitleId !== null
  const fallbackAriaLabel = hasCustomName
    ? ariaLabelProp
    : FALLBACK_ADAPTED_LABEL
  const adaptedAriaProps = {
    ...(fallbackAriaLabel !== undefined
      ? { "aria-label": fallbackAriaLabel }
      : {}),
    ...(ariaLabelledByProp !== undefined
      ? { "aria-labelledby": ariaLabelledByProp }
      : {}),
  }
  const listboxAriaLabelledBy =
    ariaLabelledByProp ??
    (ariaLabelProp === undefined ? (activeTitleId ?? undefined) : undefined)
  const listboxAriaLabel =
    ariaLabelProp ??
    (listboxAriaLabelledBy === undefined ? FALLBACK_ADAPTED_LABEL : undefined)

  const pickerFrame = (
    <ResponsiveSelectContentSlotsContext value={slotsContextValue}>
      <AdaptedListboxContext value={adaptedListboxContextValue}>
        <ResponsivePickerFrame
          surface={normalizePickerSurface(select.state.surface)}
          edge={select.state.edge}
          data-select-frame=""
        >
          <ResponsivePickerHeader
            ref={setHeaderSlot}
            className="empty:hidden"
          />
          <ResponsivePickerScrollBody>
            <AdaptedListbox
              activeOptionStore={activeOptionStore}
              listboxRef={attachListboxRef}
              id={select.meta.listboxId}
              multiple={select.state.multiple}
              readOnly={select.state.readOnly}
              ariaLabel={listboxAriaLabel}
              ariaLabelledBy={listboxAriaLabelledBy}
              onFocus={handleListboxFocus}
              onKeyDown={handleListboxKeyDown}
            >
              {children}
            </AdaptedListbox>
          </ResponsivePickerScrollBody>
          <div ref={setFooterSlot} className="contents" />
        </ResponsivePickerFrame>
      </AdaptedListboxContext>
    </ResponsiveSelectContentSlotsContext>
  )

  if (select.state.surface === "drawer") {
    const edge: EdgeDirection = select.state.edge ?? "bottom"
    return (
      <ResponsiveDrawerContentShell
        ref={mergedAdaptedPopupRef}
        edge={edge}
        open={select.state.open}
        initialFocus={resolvedInitialFocus}
        finalFocus={resolvedFinalFocus}
        componentName="ResponsiveSelect"
        warnMissingAccessibleName={false}
        innerDataSlot="responsive-select-inner"
        innerClassName="data-[edge=bottom]:pb-0"
        onKeyDown={handlePopupKeyDown}
        {...adaptedAriaProps}
        data-select-content=""
        data-mode={select.state.mode}
        className={cn("gap-0 overflow-hidden p-0", className)}
        {...props}
      >
        {pickerFrame}
      </ResponsiveDrawerContentShell>
    )
  }

  const edge: EdgeDirection = select.state.edge ?? "right"
  return (
    <ResponsiveNonModalSheetContent
      ref={mergedAdaptedPopupRef}
      side={edge}
      modal={overlay.state.modal}
      showCloseButton={showCloseButton}
      open={select.state.open}
      initialFocus={resolvedInitialFocus}
      finalFocus={resolvedFinalFocus}
      componentName="ResponsiveSelect"
      warnMissingAccessibleName={false}
      onKeyDown={handlePopupKeyDown}
      {...adaptedAriaProps}
      data-select-content=""
      data-surface="sheet"
      data-edge={edge}
      data-mode={select.state.mode}
      className={cn("max-h-dvh gap-0 overflow-hidden p-0", className)}
      {...props}
    >
      {pickerFrame}
    </ResponsiveNonModalSheetContent>
  )
}

export interface ResponsiveSelectGroupProps extends Omit<
  ComponentProps<typeof SelectGroup>,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveSelectGroup({
  className,
  children,
  ...props
}: ResponsiveSelectGroupProps) {
  const select = useResponsiveSelect()
  const { titleIds: labelIds, registerTitle: registerLabel } =
    useTitleRegistry()

  const groupContextValue = useMemo<AdaptedGroupContextValue>(
    () => ({ registerLabel }),
    [registerLabel],
  )

  if (select.state.surface === "select") {
    return (
      <SelectGroup className={cn(className)} {...props}>
        {children}
      </SelectGroup>
    )
  }

  return (
    <AdaptedGroupContext value={groupContextValue}>
      <div
        role="group"
        aria-labelledby={labelIds.length > 0 ? labelIds.join(" ") : undefined}
        data-slot="select-group"
        className={cn("flex flex-col gap-0.5 py-1", className)}
        {...(props as ComponentProps<"div">)}
      >
        {children}
      </div>
    </AdaptedGroupContext>
  )
}

export interface ResponsiveSelectLabelProps extends Omit<
  ComponentProps<typeof SelectLabel>,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveSelectLabel({
  id: idProp,
  className,
  ...props
}: ResponsiveSelectLabelProps) {
  const select = useResponsiveSelect()
  const group = use(AdaptedGroupContext)
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const registerLabel = group?.registerLabel

  useIsomorphicLayoutEffect(() => {
    if (select.state.surface === "select" || registerLabel === undefined) {
      return
    }
    return registerLabel(resolvedId)
  }, [registerLabel, resolvedId, select.state.surface])

  if (select.state.surface === "select") {
    return <SelectLabel id={idProp} className={cn(className)} {...props} />
  }

  return (
    <div
      id={resolvedId}
      role="presentation"
      data-slot="select-label"
      className={cn(
        "px-3 py-1.5 text-xs font-medium text-muted-foreground",
        className,
      )}
      {...(props as ComponentProps<"div">)}
    />
  )
}

interface AdaptedSelectItemProps<Value = unknown> extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly value: Value
  readonly label?: string | undefined
  readonly disabled: boolean
  readonly surface: ResponsiveSelectSurface
  readonly readOnly: boolean
  readonly highlightItemOnHover: boolean
  readonly className?: string | undefined
  readonly render?: useRender.RenderProp | undefined
}

function AdaptedSelectItem<Value = unknown>({
  value,
  label,
  disabled: isItemDisabled,
  surface,
  readOnly,
  highlightItemOnHover,
  className,
  onClick,
  onFocus,
  render,
  children,
  ...props
}: AdaptedSelectItemProps<Value>) {
  const listbox = use(AdaptedListboxContext)
  const optionId = useId()
  const isSelected = listbox?.isSelected(value) ?? false

  const activeOptionStore = listbox?.activeOptionStore
  const ensureValidActiveOption = listbox?.ensureValidActiveOption

  const subscribeActive = useCallback(
    (listener: () => void) =>
      activeOptionStore ? activeOptionStore.subscribe(listener) : NOOP,
    [activeOptionStore],
  )
  const getIsActiveSnapshot = useCallback(
    () =>
      activeOptionStore ? activeOptionStore.getActiveId() === optionId : false,
    [activeOptionStore, optionId],
  )
  const isActive = useSyncExternalStore(
    subscribeActive,
    getIsActiveSnapshot,
    () => false,
  )

  useIsomorphicLayoutEffect(() => {
    if (isActive && isItemDisabled) {
      ensureValidActiveOption?.(optionId)
    }
  }, [ensureValidActiveOption, isActive, isItemDisabled, optionId])

  useIsomorphicLayoutEffect(() => {
    if (!isActive) {
      return
    }
    return () => {
      ensureValidActiveOption?.(optionId)
    }
  }, [ensureValidActiveOption, isActive, optionId])

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    onClick?.(event)
    if (event.defaultPrevented || isItemDisabled || readOnly) {
      return
    }
    activeOptionStore?.setActiveId(optionId)
    listbox?.selectOption(value)
  }

  const handleFocus = (event: FocusEvent<HTMLDivElement>) => {
    onFocus?.(event)
    if (!isItemDisabled) {
      activeOptionStore?.setActiveId(optionId)
    }
  }

  const optionContent = (
    <>
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
      {isSelected && (
        <span
          aria-hidden="true"
          data-slot="select-item-indicator"
          className="pointer-events-none absolute right-3 flex size-4 items-center justify-center text-foreground"
        >
          {ITEM_CHECK_ICON}
        </span>
      )}
    </>
  )

  return useRender({
    defaultTagName: "div",
    render,
    props: mergeProps<"div">(
      {
        id: optionId,
        role: "option",
        "aria-selected": isSelected,
        "aria-disabled": isItemDisabled || undefined,
        tabIndex: isActive && !isItemDisabled ? 0 : -1,
        onClick: handleClick,
        onFocus: handleFocus,
        className: cn(
          "relative flex min-h-12 w-full cursor-default items-center gap-2 rounded-md py-2 pr-9 pl-3 text-sm outline-hidden select-none [contain-intrinsic-size:auto_3rem] [content-visibility:auto] focus-visible:bg-accent focus-visible:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
          highlightItemOnHover && "hover:bg-accent/60",
          className,
        ),
        children: optionContent,
      },
      props,
      {
        "data-slot": "select-item",
        "data-surface": surface,
        "data-select-label": label,
        "data-selected": isSelected ? "" : undefined,
        "data-highlighted": isActive ? "" : undefined,
        "data-disabled": isItemDisabled ? "" : undefined,
      } as ComponentProps<"div">,
    ),
  })
}

export interface ResponsiveSelectItemProps<Value = unknown> extends Omit<
  ComponentProps<typeof SelectItem>,
  "className" | "value"
> {
  readonly value: Value
  readonly className?: string | undefined
}

/**
 * Option row for `ResponsiveSelect`.
 * - On `"select"`, delegates to unmodified host `SelectItem` (omitting
 *   `content-visibility: auto` so `alignItemWithTrigger` stays intact).
 * - On `"drawer"` and `"sheet"`, renders a WAI-ARIA `role="option"` row with
 *   `min-h-12` (`48px`), roving `tabIndex`, and `[content-visibility:auto]
 *   [contain-intrinsic-size:auto_3rem]`.
 */
export function ResponsiveSelectItem<Value = unknown>({
  value,
  label,
  disabled: disabledProp = false,
  className,
  onClick,
  onFocus,
  render,
  children,
  ...props
}: ResponsiveSelectItemProps<Value>) {
  const select = useResponsiveSelect()

  if (select.state.surface === "select") {
    return (
      <SelectItem
        value={value}
        label={label}
        disabled={disabledProp}
        render={render}
        onClick={onClick}
        onFocus={onFocus}
        className={cn(className)}
        {...props}
      >
        {children}
      </SelectItem>
    )
  }

  return (
    <AdaptedSelectItem
      value={value}
      label={label}
      disabled={select.state.disabled || disabledProp}
      surface={select.state.surface}
      readOnly={select.state.readOnly}
      highlightItemOnHover={select.meta.highlightItemOnHover}
      className={className}
      onClick={onClick as ComponentProps<"div">["onClick"]}
      onFocus={onFocus as ComponentProps<"div">["onFocus"]}
      render={render as useRender.RenderProp | undefined}
      {...(props as ComponentProps<"div">)}
    >
      {children}
    </AdaptedSelectItem>
  )
}

export interface ResponsiveSelectSeparatorProps extends Omit<
  ComponentProps<typeof SelectSeparator>,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveSelectSeparator({
  className,
  ...props
}: ResponsiveSelectSeparatorProps) {
  const select = useResponsiveSelect()

  if (select.state.surface === "select") {
    return <SelectSeparator className={cn(className)} {...props} />
  }

  return (
    <Separator
      data-slot="select-separator"
      className={cn(
        "pointer-events-none -mx-1 my-1 data-horizontal:w-auto",
        className,
      )}
      {...(props as ComponentProps<typeof Separator>)}
    />
  )
}

export type ResponsiveSelectScrollUpButtonProps = Omit<
  ComponentProps<typeof SelectScrollUpButton>,
  "className"
> & {
  readonly className?: string | undefined
}

export function ResponsiveSelectScrollUpButton({
  className,
  ...props
}: ResponsiveSelectScrollUpButtonProps) {
  const select = useResponsiveSelect()
  if (select.state.surface !== "select") {
    return null
  }
  return <SelectScrollUpButton className={cn(className)} {...props} />
}

export type ResponsiveSelectScrollDownButtonProps = Omit<
  ComponentProps<typeof SelectScrollDownButton>,
  "className"
> & {
  readonly className?: string | undefined
}

export function ResponsiveSelectScrollDownButton({
  className,
  ...props
}: ResponsiveSelectScrollDownButtonProps) {
  const select = useResponsiveSelect()
  if (select.state.surface !== "select") {
    return null
  }
  return <SelectScrollDownButton className={cn(className)} {...props} />
}

export type ResponsiveSelectHeaderProps = ComponentProps<"div">

export function ResponsiveSelectHeader({
  className,
  ...props
}: ResponsiveSelectHeaderProps) {
  const select = useResponsiveSelect()
  const slots = use(ResponsiveSelectContentSlotsContext)

  if (select.state.surface === "select" || slots?.headerSlot == null) {
    return null
  }

  const header =
    select.state.surface === "drawer" ? (
      <DrawerHeader
        data-surface="drawer"
        data-edge={select.state.edge ?? "bottom"}
        className={cn("pb-2", className)}
        {...props}
      />
    ) : (
      <div className="shrink-0 pr-8">
        <SheetHeader
          data-surface="sheet"
          data-edge={select.state.edge ?? "right"}
          className={className}
          {...props}
        />
      </div>
    )

  return createPortal(header, slots.headerSlot)
}

export interface ResponsiveSelectTitleProps extends Omit<
  ComponentProps<typeof DrawerTitle>,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveSelectTitle({
  id: idProp,
  className,
  ...props
}: ResponsiveSelectTitleProps) {
  const select = useResponsiveSelect()
  const slots = use(ResponsiveSelectContentSlotsContext)
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const registerTitle = slots?.registerTitle

  useIsomorphicLayoutEffect(() => {
    if (select.state.surface === "select" || registerTitle === undefined) {
      return
    }
    return registerTitle(resolvedId)
  }, [registerTitle, resolvedId, select.state.surface])

  if (select.state.surface === "select") {
    return null
  }

  if (select.state.surface === "drawer") {
    return (
      <DrawerTitle
        id={resolvedId}
        data-surface="drawer"
        data-edge={select.state.edge ?? "bottom"}
        className={cn(className)}
        {...props}
      />
    )
  }

  return (
    <SheetTitle
      id={resolvedId}
      data-surface="sheet"
      data-edge={select.state.edge ?? "right"}
      className={cn(className)}
      {...props}
    />
  )
}

export interface ResponsiveSelectDescriptionProps extends Omit<
  ComponentProps<typeof DrawerDescription>,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveSelectDescription({
  className,
  ...props
}: ResponsiveSelectDescriptionProps) {
  const select = useResponsiveSelect()

  if (select.state.surface === "select") {
    return null
  }

  if (select.state.surface === "drawer") {
    return (
      <DrawerDescription
        data-surface="drawer"
        data-edge={select.state.edge ?? "bottom"}
        className={cn(className)}
        {...props}
      />
    )
  }

  return (
    <SheetDescription
      data-surface="sheet"
      data-edge={select.state.edge ?? "right"}
      className={cn(className)}
      {...props}
    />
  )
}

export type ResponsiveSelectItemMediaProps = ComponentProps<"span">

/** Leading icon, avatar, or badge container inside `ResponsiveSelectItem`. */
export function ResponsiveSelectItemMedia({
  className,
  ...props
}: ResponsiveSelectItemMediaProps) {
  return (
    <span
      data-slot="select-item-media"
      className={cn("flex shrink-0 items-center justify-center", className)}
      {...props}
    />
  )
}

export type ResponsiveSelectItemContentProps = ComponentProps<"span">

/** Multi-line text container (`whitespace-normal`) for rich `ResponsiveSelectItem` rows. */
export function ResponsiveSelectItemContent({
  className,
  ...props
}: ResponsiveSelectItemContentProps) {
  return (
    <span
      data-slot="select-item-content"
      className={cn(
        "flex min-w-0 flex-1 flex-col gap-0.5 text-left whitespace-normal",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveSelectItemTitleProps = ComponentProps<"span">

/** Primary title line inside `ResponsiveSelectItemContent`. */
export function ResponsiveSelectItemTitle({
  className,
  ...props
}: ResponsiveSelectItemTitleProps) {
  return (
    <span
      data-slot="select-item-title"
      className={cn(
        "text-sm leading-snug font-medium text-foreground",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveSelectItemDescriptionProps = ComponentProps<"span">

/** Secondary description line inside `ResponsiveSelectItemContent`. */
export function ResponsiveSelectItemDescription({
  className,
  ...props
}: ResponsiveSelectItemDescriptionProps) {
  return (
    <span
      data-slot="select-item-description"
      className={cn("text-xs leading-snug text-muted-foreground", className)}
      {...props}
    />
  )
}

export type ResponsiveSelectFooterProps = SelectionCommitFooterProps

export function ResponsiveSelectFooter({
  className,
  ...props
}: ResponsiveSelectFooterProps) {
  const select = useResponsiveSelect()
  const slots = use(ResponsiveSelectContentSlotsContext)

  if (slots?.footerSlot == null) {
    return null
  }

  return createPortal(
    <SelectionCommitFooter
      className={cn(
        select.state.surface === "select" && "sticky bottom-0",
        className,
      )}
      {...props}
    />,
    slots.footerSlot,
  )
}

export type ResponsiveSelectApplyProps = SelectionCommitActionButtonProps

export function ResponsiveSelectApply(props: ResponsiveSelectApplyProps) {
  return <SelectionCommitApply {...props} />
}

export type ResponsiveSelectClearProps = SelectionCommitActionButtonProps

export function ResponsiveSelectClear(props: ResponsiveSelectClearProps) {
  return <SelectionCommitClear {...props} />
}

export type ResponsiveSelectResetProps = SelectionCommitActionButtonProps

export function ResponsiveSelectReset(props: ResponsiveSelectResetProps) {
  return <SelectionCommitReset {...props} />
}

export type ResponsiveSelectCancelProps = SelectionCommitActionButtonProps

export function ResponsiveSelectCancel(props: ResponsiveSelectCancelProps) {
  return <SelectionCommitCancel {...props} />
}
