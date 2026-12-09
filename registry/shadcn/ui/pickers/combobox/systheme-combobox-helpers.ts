"use client"

import {
  createContext,
  use,
  useRef,
  type ComponentProps,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react"
import {
  Combobox,
  type ComboboxItemCollection,
  type ComboboxPrimitiveValue,
  type CreateComboboxItemsOptions,
} from "@base-ui/react/combobox"
import type {
  PickerInitialFocusFn,
  PickerSurfaceKind,
} from "@/components/ui/responsive-picker-frame"
import type { SelectionCommitMode } from "@/components/ui/selection-commit"
import type { UseAdaptiveOverlayResult } from "@/hooks/use-adaptive-overlay"
import {
  isVerticalEdge,
  type OverlayDrawerOptions,
  type OverlayDrawerSnapPointsConfig,
  type OverlaySheetOptions,
  type OverlaySheetSurfaceAdapter,
  type OverlaySurfaceChangeEventDetails,
} from "@/lib/overlay-surface-contract"
import {
  flattenLabeledItems,
  hasLabelProp,
  hasValueProp,
  isReadonlyArray,
  serializeCommittedPickerValues,
} from "@/lib/picker-value-utils"
import type { EdgeDirection, OverlayModalMode } from "@/lib/responsive-engine"

export type SysthemeComboboxSurface = "combobox" | "drawer" | "sheet"

export type SysthemeComboboxDrawerProps = OverlayDrawerOptions

export type SysthemeComboboxSheetProps = OverlaySheetOptions

export function toBooleanModal(mode: OverlayModalMode): boolean {
  return mode !== false
}

const EMPTY_DRAWER_SNAP_POINTS: OverlayDrawerSnapPointsConfig = Object.freeze(
  {},
)

export function resolveComboboxDrawerSnapPointsProps(
  drawerProps: OverlayDrawerOptions | undefined,
  surface: SysthemeComboboxSurface,
  edge: EdgeDirection | undefined,
): OverlayDrawerSnapPointsConfig {
  if (
    surface !== "drawer" ||
    drawerProps?.snapPoints == null ||
    drawerProps.snapPoints.length === 0 ||
    !isVerticalEdge(edge ?? "bottom")
  ) {
    return EMPTY_DRAWER_SNAP_POINTS
  }
  return {
    snapPoints: drawerProps.snapPoints,
    snapPoint: drawerProps.snapPoint,
    defaultSnapPoint: drawerProps.defaultSnapPoint,
    onSnapPointChange: drawerProps.onSnapPointChange,
    snapToSequentialPoints: drawerProps.snapToSequentialPoints,
  }
}

export interface ComboboxSyntheticChangeEventDetails<
  TReason extends string = string,
  TEvent extends Event = Event,
> extends OverlaySurfaceChangeEventDetails {
  readonly reason: TReason
  readonly event: TEvent
  readonly preventUnmountOnClose: () => void
  readonly trigger: Element | undefined
}

export function createComboboxChangeEventDetails<
  TReason extends string = "none",
  TEvent extends Event = Event,
>(options?: {
  readonly reason?: TReason | undefined
  readonly event?: TEvent | undefined
  readonly trigger?: Element | undefined
}): ComboboxSyntheticChangeEventDetails<TReason, TEvent>
export function createComboboxChangeEventDetails(options?: {
  readonly reason?: string | undefined
  readonly event?: Event | undefined
  readonly trigger?: Element | undefined
}): ComboboxSyntheticChangeEventDetails<string, Event> {
  let canceled = false
  let propagationAllowed = false
  const reason = options?.reason ?? "none"
  const event = options?.event ?? new Event("close")
  const trigger = options?.trigger
  return {
    reason,
    event,
    trigger,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose() {},
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

export const useComboboxFilter = Combobox.useFilter

export function useComboboxAnchor(): RefObject<HTMLDivElement | null> {
  return useRef<HTMLDivElement | null>(null)
}

const IME_GUARDED_KEYS = new Set<string>([
  "Enter",
  "Escape",
  "Backspace",
  "ArrowDown",
  "ArrowUp",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
])

export type ComboboxPolymorphicControlElement =
  HTMLInputElement | HTMLButtonElement

export type ComboboxPolymorphicKeyDownEvent =
  ReactKeyboardEvent<ComboboxPolymorphicControlElement> & {
    preventBaseUIHandler?: (() => void) | undefined
    readonly baseUIHandlerPrevented?: boolean | undefined
  }

export type PolymorphicComboboxInputProps = Omit<
  Combobox.Input.Props,
  | "className"
  | "onClick"
  | "onKeyDown"
  | "onKeyUp"
  | "onFocus"
  | "onBlur"
  | "onPointerDown"
  | "onMouseDown"
> & {
  readonly onClick?:
    | ((event: ReactMouseEvent<ComboboxPolymorphicControlElement>) => void)
    | undefined
  readonly onKeyDown?:
    ((event: ComboboxPolymorphicKeyDownEvent) => void) | undefined
  readonly onKeyUp?:
    | ((event: ReactKeyboardEvent<ComboboxPolymorphicControlElement>) => void)
    | undefined
  readonly onFocus?:
    | ((event: ReactFocusEvent<ComboboxPolymorphicControlElement>) => void)
    | undefined
  readonly onBlur?:
    | ((event: ReactFocusEvent<ComboboxPolymorphicControlElement>) => void)
    | undefined
  readonly onPointerDown?:
    | ((event: ReactPointerEvent<ComboboxPolymorphicControlElement>) => void)
    | undefined
  readonly onMouseDown?:
    | ((event: ReactMouseEvent<ComboboxPolymorphicControlElement>) => void)
    | undefined
}

/**
 * Guards `<Combobox.Input>` against CJK IME composition interruptions
 * (`isComposing || keyCode === 229`) on navigation, deletion, submit, and
 * dismissal keys (preventing premature chip deletion on `Backspace` and overlay
 * dismissal on `Escape` while composing).
 *
 * For non-composing events, invokes `userOnKeyDown` before `onEscapeKeyDown`
 * so consumers can claim `Escape` via `event.preventDefault()` or
 * `event.preventBaseUIHandler()` before built-in query clearing runs.
 */
export function guardComboboxImeKeyDown(
  userOnKeyDown?: Combobox.Input.Props["onKeyDown"],
  onEscapeKeyDown?: Combobox.Input.Props["onKeyDown"],
): Combobox.Input.Props["onKeyDown"] {
  return (event) => {
    if (
      (event.nativeEvent.isComposing || event.keyCode === 229) &&
      IME_GUARDED_KEYS.has(event.key)
    ) {
      event.preventBaseUIHandler()
      if (event.key === "Escape") {
        event.stopPropagation()
      }
      userOnKeyDown?.(event)
      return
    }
    userOnKeyDown?.(event)
    if (event.key === "Escape") {
      onEscapeKeyDown?.(event)
    }
  }
}

export function isImeComposingEvent(event: unknown): boolean {
  if (typeof event !== "object" || event === null) {
    return false
  }
  const candidate = event as {
    readonly isComposing?: unknown
    readonly keyCode?: unknown
  }
  return candidate.isComposing === true || candidate.keyCode === 229
}

export const NOOP = () => {}
export const RETURN_FALSE = () => false

export interface UncontrolledInputEditState {
  readonly active: boolean
  readonly value: string
}

export const INACTIVE_INPUT_EDIT: UncontrolledInputEditState = Object.freeze({
  active: false,
  value: "",
})

export const EMPTY_ACTIVE_INPUT_EDIT: UncontrolledInputEditState =
  Object.freeze({
    active: true,
    value: "",
  })

interface ComboboxCollectionMeta {
  readonly resolveLabel: (
    value: unknown,
    isEqual?: (a: unknown, b: unknown) => boolean,
  ) => string | undefined
  readonly hasNullLabel: () => boolean
}

const COLLECTION_META = new WeakMap<object, ComboboxCollectionMeta>()

type CreateComboboxItemsData<Item> = Parameters<
  typeof Combobox.createItems<Item, ComboboxPrimitiveValue>
>[0]

export type SysthemeComboboxItemCollection<
  Item,
  Value extends ComboboxPrimitiveValue,
> = ComboboxItemCollection<Item, Value> & {
  /** O(1) label lookup by derived value, falling back to `String(value)`. */
  readonly getLabel: (value: Value) => string
}

/**
 * Creates a `@base-ui/react/combobox` item collection while preserving O(1)
 * committed-value label resolution for closed adapted Drawer/Sheet triggers,
 * staged-mode `SysthemeComboboxValue` readouts, and consumer `.getLabel(value)`
 * lookups (matching `createFacetItems`).
 */
export function createComboboxItems<Item, Value extends ComboboxPrimitiveValue>(
  data: CreateComboboxItemsData<Item>,
  options: CreateComboboxItemsOptions<Item, Value>,
): SysthemeComboboxItemCollection<Item, Value> {
  const collection = Combobox.createItems(data, options)

  let labelMap: Map<unknown, string> | null = null
  const ensureLabelMap = () => {
    if (labelMap === null) {
      const map = new Map<unknown, string>()
      if (isReadonlyArray(data)) {
        for (const item of flattenLabeledItems(data)) {
          if (item == null) {
            continue
          }
          const derivedValue = options.getValue(item)
          if (!map.has(derivedValue)) {
            map.set(derivedValue, options.getLabel(item))
          }
        }
      }
      labelMap = map
    }
    return labelMap
  }

  COLLECTION_META.set(collection, {
    resolveLabel(value, isEqual) {
      const map = ensureLabelMap()
      const direct = map.get(value)
      if (direct !== undefined) {
        return direct
      }
      if (isEqual !== undefined) {
        for (const [derivedValue, label] of map) {
          if (isEqual(derivedValue, value)) {
            return label
          }
        }
      }
      return undefined
    },
    hasNullLabel() {
      const map = ensureLabelMap()
      return map.has(null) || map.has(undefined)
    },
  })

  Object.defineProperty(collection, "getLabel", {
    value(value: Value): string {
      const resolved = ensureLabelMap().get(value)
      if (resolved !== undefined) {
        return resolved
      }
      return value == null ? "" : String(value)
    },
    enumerable: false,
    configurable: true,
  })

  return collection as SysthemeComboboxItemCollection<Item, Value>
}

export function buildComboboxItemsIndex(
  items: unknown,
): ReadonlyMap<unknown, string> | undefined {
  if (!isReadonlyArray(items)) {
    return undefined
  }
  const map = new Map<unknown, string>()
  for (const entry of flattenLabeledItems(items)) {
    if (entry == null) {
      continue
    }
    if (hasValueProp(entry) && hasLabelProp(entry) && !map.has(entry.value)) {
      map.set(entry.value, String(entry.label))
    }
  }
  return map
}

interface ComboboxItemCollectionLike {
  readonly data?: unknown
  readonly value: (item: unknown) => unknown
  readonly hasValue: (
    itemValue: unknown,
    isEqual?: (a: unknown, b: unknown) => boolean,
  ) => boolean
  readonly itemLabel: (item: unknown) => string
  readonly label: (
    itemValue: unknown,
    isEqual?: (a: unknown, b: unknown) => boolean,
    fallback?: (value: unknown) => string,
  ) => string
}

export function isComboboxItemCollectionLike(
  items: unknown,
): items is ComboboxItemCollectionLike {
  if (typeof items !== "object" || items === null || isReadonlyArray(items)) {
    return false
  }
  const candidate = items as Partial<ComboboxItemCollectionLike>
  return (
    typeof candidate.value === "function" &&
    typeof candidate.hasValue === "function" &&
    typeof candidate.itemLabel === "function" &&
    typeof candidate.label === "function"
  )
}

function resolveCollectionExternalWindowLabel(
  collection: ComboboxItemCollectionLike,
  value: unknown,
  filteredItems: unknown,
  isItemEqualToValue?:
    ((itemValue: unknown, value: unknown) => boolean) | undefined,
): string | undefined {
  if (!isReadonlyArray(filteredItems)) {
    return undefined
  }
  for (const item of flattenLabeledItems(filteredItems)) {
    if (item == null) {
      continue
    }
    const derivedValue = collection.value(item)
    const matched =
      isItemEqualToValue !== undefined
        ? isItemEqualToValue(derivedValue, value)
        : Object.is(derivedValue, value)
    if (matched) {
      return collection.itemLabel(item)
    }
  }
  return undefined
}

function lookupLabelInItemsIndex(
  index: ReadonlyMap<unknown, string> | undefined,
  targetValue: unknown,
  isItemEqualToValue?:
    ((itemValue: unknown, value: unknown) => boolean) | undefined,
): string | undefined {
  if (index === undefined) {
    return undefined
  }
  const direct = index.get(targetValue)
  if (direct !== undefined) {
    return direct
  }
  if (isItemEqualToValue !== undefined) {
    for (const [entryValue, label] of index) {
      if (isItemEqualToValue(entryValue, targetValue)) {
        return label
      }
    }
  }
  return undefined
}

export function resolveSingleComboboxLabel(
  value: unknown,
  items: unknown,
  itemsIndex: ReadonlyMap<unknown, string> | undefined,
  itemToStringLabel?: ((value: unknown) => string) | undefined,
  isItemEqualToValue?:
    ((itemValue: unknown, value: unknown) => boolean) | undefined,
  filteredItems?: unknown,
  filteredItemsIndex?: ReadonlyMap<unknown, string> | undefined,
): string {
  if (typeof items === "object" && items !== null) {
    const meta = COLLECTION_META.get(items)
    if (meta !== undefined) {
      const resolved = meta.resolveLabel(value, isItemEqualToValue)
      if (resolved !== undefined) {
        return resolved
      }
      if (isComboboxItemCollectionLike(items)) {
        const externalLabel = resolveCollectionExternalWindowLabel(
          items,
          value,
          filteredItems,
          isItemEqualToValue,
        )
        if (externalLabel !== undefined) {
          return externalLabel
        }
      }
    } else if (isComboboxItemCollectionLike(items)) {
      const effectiveIsEqual = isItemEqualToValue ?? Object.is
      if (items.hasValue(value, effectiveIsEqual)) {
        return items.label(value, effectiveIsEqual)
      }
      const externalLabel = resolveCollectionExternalWindowLabel(
        items,
        value,
        filteredItems,
        isItemEqualToValue,
      )
      if (externalLabel !== undefined) {
        return externalLabel
      }
    }
  }

  if (value == null) {
    const nullLabel =
      lookupLabelInItemsIndex(itemsIndex, value, isItemEqualToValue) ??
      lookupLabelInItemsIndex(filteredItemsIndex, value, isItemEqualToValue)
    return nullLabel ?? ""
  }

  if (itemToStringLabel !== undefined) {
    return itemToStringLabel(value) ?? ""
  }

  if (hasLabelProp(value)) {
    return String(value.label)
  }

  const targetValue = hasValueProp(value) ? value.value : value

  const indexedLabel =
    lookupLabelInItemsIndex(itemsIndex, targetValue, isItemEqualToValue) ??
    lookupLabelInItemsIndex(filteredItemsIndex, targetValue, isItemEqualToValue)
  if (indexedLabel !== undefined) {
    return indexedLabel
  }

  if (hasValueProp(value)) {
    return String(value.value)
  }

  return String(value)
}

export function resolveComboboxValueLabel(
  value: unknown,
  items: unknown,
  itemsIndex: ReadonlyMap<unknown, string> | undefined,
  itemToStringLabel?: ((value: unknown) => string) | undefined,
  isItemEqualToValue?:
    ((itemValue: unknown, value: unknown) => boolean) | undefined,
  multiple = false,
  filteredItems?: unknown,
  filteredItemsIndex?: ReadonlyMap<unknown, string> | undefined,
): string {
  if (multiple) {
    if (!isReadonlyArray(value) || value.length === 0) {
      return ""
    }
    return value
      .map((entry) =>
        resolveSingleComboboxLabel(
          entry,
          items,
          itemsIndex,
          itemToStringLabel,
          isItemEqualToValue,
          filteredItems,
          filteredItemsIndex,
        ),
      )
      .join(", ")
  }

  return resolveSingleComboboxLabel(
    value,
    items,
    itemsIndex,
    itemToStringLabel,
    isItemEqualToValue,
    filteredItems,
    filteredItemsIndex,
  )
}

function hasNullEntryInArray(items: unknown): boolean {
  if (!isReadonlyArray(items)) {
    return false
  }
  for (const entry of flattenLabeledItems(items)) {
    if (hasValueProp(entry) && entry.value == null && hasLabelProp(entry)) {
      return true
    }
  }
  return false
}

export function hasNullComboboxItemLabel(
  items: unknown,
  itemsIndex?: ReadonlyMap<unknown, string> | undefined,
  filteredItems?: unknown,
  filteredItemsIndex?: ReadonlyMap<unknown, string> | undefined,
): boolean {
  if (
    (itemsIndex !== undefined &&
      (itemsIndex.has(null) || itemsIndex.has(undefined))) ||
    (filteredItemsIndex !== undefined &&
      (filteredItemsIndex.has(null) || filteredItemsIndex.has(undefined)))
  ) {
    return true
  }
  if (typeof items === "object" && items !== null) {
    const meta = COLLECTION_META.get(items)
    if (meta !== undefined && meta.hasNullLabel()) {
      return true
    }
    if (isComboboxItemCollectionLike(items)) {
      if (
        items.hasValue(null, Object.is) ||
        items.hasValue(undefined, Object.is)
      ) {
        return true
      }
      if (isReadonlyArray(filteredItems)) {
        for (const item of flattenLabeledItems(filteredItems)) {
          if (item != null && items.value(item) == null) {
            return true
          }
        }
      }
      return false
    }
  }
  return hasNullEntryInArray(items) || hasNullEntryInArray(filteredItems)
}

export type ComboboxAutofillMatchResult =
  | { readonly matched: true; readonly value: unknown }
  | { readonly matched: false }

export function matchComboboxAutofillValue(
  nextText: string,
  items: unknown,
  filteredItems: unknown,
  itemsIndex: ReadonlyMap<unknown, string> | undefined,
  filteredItemsIndex: ReadonlyMap<unknown, string> | undefined,
  committedValue: unknown,
  itemToStringValue?: ((value: unknown) => string) | undefined,
  itemToStringLabel?: ((value: unknown) => string) | undefined,
): ComboboxAutofillMatchResult {
  const needle = nextText.toLowerCase()
  const prefersObjectValue =
    typeof committedValue === "object" && committedValue !== null

  if (isComboboxItemCollectionLike(items)) {
    const scanCollectionArray = (
      source: unknown,
    ): ComboboxAutofillMatchResult => {
      if (!isReadonlyArray(source)) {
        return { matched: false }
      }
      for (const entry of flattenLabeledItems(source)) {
        if (entry == null) {
          continue
        }
        const candidateValue = items.value(entry)
        if (candidateValue == null) {
          continue
        }
        const serialized =
          serializeCommittedPickerValues(
            candidateValue,
            false,
            itemToStringValue,
          )[0] ?? ""
        const label = items.itemLabel(entry)
        if (
          serialized.toLowerCase() === needle ||
          label.toLowerCase() === needle
        ) {
          return { matched: true, value: candidateValue }
        }
      }
      return { matched: false }
    }
    const fromData = scanCollectionArray(items.data)
    if (fromData.matched) {
      return fromData
    }
    return scanCollectionArray(filteredItems)
  }

  const scanPlainArray = (source: unknown): ComboboxAutofillMatchResult => {
    if (!isReadonlyArray(source)) {
      return { matched: false }
    }
    for (const entry of flattenLabeledItems(source)) {
      if (entry == null) {
        continue
      }
      const candidateValue =
        !prefersObjectValue &&
        itemToStringValue === undefined &&
        hasValueProp(entry) &&
        hasLabelProp(entry) &&
        typeof entry.value !== "object"
          ? entry.value
          : entry
      if (candidateValue == null) {
        continue
      }
      const serialized =
        serializeCommittedPickerValues(
          candidateValue,
          false,
          itemToStringValue,
        )[0] ?? ""
      const label = resolveSingleComboboxLabel(
        entry,
        items,
        itemsIndex,
        itemToStringLabel,
        undefined,
        filteredItems,
        filteredItemsIndex,
      )
      if (
        serialized.toLowerCase() === needle ||
        label.toLowerCase() === needle
      ) {
        return { matched: true, value: candidateValue }
      }
    }
    return { matched: false }
  }

  const fromItems = scanPlainArray(items)
  if (fromItems.matched) {
    return fromItems
  }
  return scanPlainArray(filteredItems)
}

export function isComboboxNodeContained(
  container: HTMLElement | null,
  target: EventTarget | null,
): boolean {
  if (container === null || target === null || typeof target !== "object") {
    return false
  }
  if (typeof Node !== "undefined" && !(target instanceof Node)) {
    return false
  }
  return container.contains(target as Node)
}

export const EMPTY_VALUES: readonly never[] = Object.freeze([])
export const warnedComboboxKeys = new Set<string>()

export const DEFAULT_COMBOBOX_MODAL: Readonly<
  Record<SysthemeComboboxSurface, OverlayModalMode>
> = Object.freeze({
  combobox: false,
  drawer: true,
  sheet: true,
})

export function normalizeComboboxValue(
  raw: unknown,
  multiple: boolean,
): unknown {
  if (multiple) {
    return isReadonlyArray(raw) ? raw : EMPTY_VALUES
  }
  return raw === undefined ? null : raw
}

export function isComboboxValueEmpty(
  value: unknown,
  multiple: boolean,
): boolean {
  if (multiple) {
    return !isReadonlyArray(value) || value.length === 0
  }
  return value === null || value === undefined
}

/**
 * Lightweight scope context distinguishing page placement (`false`) from
 * inside `SysthemeComboboxContent` (`true`) with zero `useEffect` and zero
 * `Children` introspection.
 */
export const ComboboxContentScopeContext = createContext<boolean>(false)

export function useIsInsideComboboxContent(): boolean {
  return use(ComboboxContentScopeContext)
}

export interface SysthemeComboboxState {
  readonly surface: SysthemeComboboxSurface
  readonly pickerSurface: PickerSurfaceKind
  readonly edge: EdgeDirection | undefined
  readonly multiple: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly virtualized: boolean
}

export interface SysthemeComboboxCommittedValue {
  readonly committedValue: unknown
  readonly committedLabel: string
  readonly isCommittedEmpty: boolean
}

export interface SysthemeComboboxActions {
  readonly clearCommitted: () => void
  readonly clearSearchQuery: () => void
  readonly handleClosedMultiEscape: NonNullable<
    Combobox.Input.Props["onKeyDown"]
  >
  readonly registerTitle: (id?: string) => () => void
  readonly registerInputElement: (
    node: HTMLInputElement | null,
    isInsideContent?: boolean,
  ) => (() => void) | undefined
  readonly registerTriggerElement: (
    node: HTMLElement | null,
    isPageTrigger?: boolean,
  ) => (() => void) | undefined
  readonly registerPopupElement: (node: HTMLDivElement | null) => void
}

export interface SysthemeComboboxMeta {
  readonly rootId: string | undefined
  readonly fieldAriaInvalid: ComponentProps<"input">["aria-invalid"]
  readonly fieldAriaLabelledBy: string | undefined
  readonly fieldAriaDescribedBy: string | undefined
  readonly onFieldFocus: (() => void) | undefined
  readonly onFieldBlur:
    ((relatedTarget: EventTarget | null) => void) | undefined
  readonly onPopupFieldBlur:
    ((relatedTarget: EventTarget | null) => void) | undefined
  readonly form: string | undefined
  readonly ownsCommittedFormProxy: boolean
  readonly items: unknown
  readonly hasNullItemLabel: boolean
  readonly itemToStringLabel: ((value: unknown) => string) | undefined
  readonly isItemEqualToValue:
    ((itemValue: unknown, value: unknown) => boolean) | undefined
  readonly initialFocus: PickerInitialFocusFn
  readonly hasInitialFocusTarget: () => boolean
}

export interface SysthemeComboboxContextValue {
  readonly state: SysthemeComboboxState
  readonly actions: SysthemeComboboxActions
  readonly meta: SysthemeComboboxMeta
}

export interface SysthemeComboboxStaticValue {
  readonly surface: SysthemeComboboxSurface
  readonly pickerSurface: PickerSurfaceKind
  readonly edge: EdgeDirection | undefined
  readonly multiple: boolean
  readonly commitMode: SelectionCommitMode
  readonly subscribeHasPageInput: (listener: () => void) => () => void
  readonly getHasPageInput: () => boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly virtualized: boolean
  readonly rootId: string | undefined
  readonly fieldAriaInvalid: ComponentProps<"button">["aria-invalid"]
  readonly fieldAriaLabelledBy: string | undefined
  readonly fieldAriaDescribedBy: string | undefined
  readonly onFieldFocus: (() => void) | undefined
  readonly onFieldBlur:
    ((relatedTarget: EventTarget | null) => void) | undefined
  readonly registerTitle: (id?: string) => () => void
  readonly registerInputElement: (
    node: HTMLInputElement | null,
    isInsideContent?: boolean,
  ) => (() => void) | undefined
  readonly registerTriggerElement: (
    node: HTMLElement | null,
    isPageTrigger?: boolean,
  ) => (() => void) | undefined
}

export const SysthemeComboboxTitleIdContext = createContext<string | null>(null)

export function useSysthemeComboboxTitleId(): string | null {
  return use(SysthemeComboboxTitleIdContext)
}

export const SysthemeComboboxHasInputContext = createContext<boolean>(false)

export function useSysthemeComboboxHasInput(): boolean {
  return use(SysthemeComboboxHasInputContext)
}

export const SysthemeComboboxCommittedContext =
  createContext<SysthemeComboboxCommittedValue | null>(null)

export function useSysthemeComboboxCommitted(): SysthemeComboboxCommittedValue {
  const context = use(SysthemeComboboxCommittedContext)
  if (context === null) {
    throw new Error(
      "SysthemeCombobox sub-components must be used within <SysthemeCombobox>.",
    )
  }
  return context
}

export const SysthemeComboboxStaticContext =
  createContext<SysthemeComboboxStaticValue | null>(null)

export function useSysthemeComboboxStatic(): SysthemeComboboxStaticValue {
  const context = use(SysthemeComboboxStaticContext)
  if (context === null) {
    throw new Error(
      "SysthemeCombobox sub-components must be used within <SysthemeCombobox>.",
    )
  }
  return context
}

export const SysthemeComboboxContext =
  createContext<SysthemeComboboxContextValue | null>(null)

export function useSysthemeComboboxContext(): SysthemeComboboxContextValue {
  const context = use(SysthemeComboboxContext)
  if (context === null) {
    throw new Error(
      "SysthemeCombobox sub-components must be used within <SysthemeCombobox>.",
    )
  }
  return context
}

export interface SysthemeComboboxOverlayContextValue {
  readonly modal: OverlayModalMode
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly triggerRef: RefObject<HTMLElement | null>
  readonly getTriggerProps: UseAdaptiveOverlayResult<"combobox">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"combobox">["getContentProps"]
}

export const SysthemeComboboxOverlayContext =
  createContext<SysthemeComboboxOverlayContextValue | null>(null)

export function useSysthemeComboboxOverlay(): SysthemeComboboxOverlayContextValue {
  const context = use(SysthemeComboboxOverlayContext)
  if (context === null) {
    throw new Error(
      "SysthemeCombobox sub-components must be used within <SysthemeCombobox>.",
    )
  }
  return context
}

export const SysthemeComboboxOpenContext = createContext<boolean>(false)

export function useSysthemeComboboxOpen(): boolean {
  return use(SysthemeComboboxOpenContext)
}
