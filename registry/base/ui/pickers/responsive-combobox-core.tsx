"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import {
  Combobox,
  type ComboboxItemCollection,
  type ComboboxPrimitiveValue,
  type CreateComboboxItemsOptions,
} from "@base-ui/react/combobox"
import { cn } from "cn"
import { CheckIcon, ChevronDownIcon, SearchIcon, XIcon } from "lucide-react"
import { Drawer, DrawerTrigger } from "@/components/ui/drawer"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  ResponsiveOverlayProvider,
  createOverlayChangeEventDetails,
  isDevEnvironment,
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  useTitleRegistry,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
  ResponsivePickerHeader,
  normalizePickerSurface,
  useTouchSafeInitialFocus,
  type PickerInitialFocusFn,
  type PickerSurfaceKind,
} from "@/components/ui/responsive-picker-frame"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  SelectionCommitProvider,
  areSetValuesEqual,
  areValuesEqual,
  useSelectionCommit,
  useSelectionCommitContext,
  type SelectionCommitInput,
  type SelectionCommitOpenChangeDetails,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import { Sheet, SheetTrigger } from "@/components/ui/sheet"
import { useInputCapability } from "@/hooks/use-input-capability"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveInput,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"

export type ResponsiveComboboxSurface = "combobox" | "drawer" | "sheet"

export type ResponsiveComboboxDrawerProps = ResponsiveDrawerOptions

export type ResponsiveComboboxSheetProps = ResponsiveSheetOptions

export const useComboboxFilter = Combobox.useFilter

export function useComboboxAnchor(): RefObject<HTMLDivElement | null> {
  return useRef<HTMLDivElement | null>(null)
}

export const CHEVRON_DOWN_ICON = (
  <ChevronDownIcon
    aria-hidden="true"
    className="pointer-events-none shrink-0 text-muted-foreground"
  />
)

export const CHEVRON_DOWN_END_ICON = (
  <ChevronDownIcon
    aria-hidden="true"
    data-icon="inline-end"
    className="ml-auto shrink-0 text-muted-foreground"
  />
)

const SEARCH_ICON = <SearchIcon aria-hidden="true" />
export const X_ICON = (
  <XIcon aria-hidden="true" className="pointer-events-none" />
)
export const CHECK_ICON = (
  <CheckIcon aria-hidden="true" className="pointer-events-none" />
)

interface ComboboxCollectionMeta {
  readonly resolveLabel: (
    value: unknown,
    isEqual?: (a: unknown, b: unknown) => boolean,
  ) => string | undefined
  readonly hasNullLabel: () => boolean
}

const COLLECTION_META = new WeakMap<object, ComboboxCollectionMeta>()

function isItemGroup(
  entry: unknown,
): entry is { readonly items: readonly unknown[] } {
  return (
    typeof entry === "object" &&
    entry !== null &&
    "items" in entry &&
    Array.isArray(entry.items)
  )
}

function hasLabelProp(value: unknown): value is { readonly label: unknown } {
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

function flattenComboboxItems(data: readonly unknown[]): readonly unknown[] {
  if (data.length === 0 || !isItemGroup(data[0])) {
    return data
  }
  const flattened: unknown[] = []
  for (const group of data) {
    if (isItemGroup(group)) {
      for (const item of group.items) {
        flattened.push(item)
      }
    }
  }
  return flattened
}

type CreateComboboxItemsData<Item> = Parameters<
  typeof Combobox.createItems<Item, ComboboxPrimitiveValue>
>[0]

export type ResponsiveComboboxItemCollection<
  Item,
  Value extends ComboboxPrimitiveValue,
> = ComboboxItemCollection<Item, Value> & {
  /** O(1) label lookup by derived value, falling back to `String(value)`. */
  readonly getLabel: (value: Value) => string
}

/**
 * Creates a `@base-ui/react/combobox` item collection while preserving O(1)
 * committed-value label resolution for closed adapted Drawer/Sheet triggers,
 * staged-mode `ResponsiveComboboxValue` readouts, and consumer `.getLabel(value)`
 * lookups (matching `createFacetItems`).
 */
export function createComboboxItems<Item, Value extends ComboboxPrimitiveValue>(
  data: CreateComboboxItemsData<Item>,
  options: CreateComboboxItemsOptions<Item, Value>,
): ResponsiveComboboxItemCollection<Item, Value> {
  const collection = Combobox.createItems(
    data as Parameters<typeof Combobox.createItems<Item, Value>>[0],
    options,
  )

  let labelMap: Map<unknown, string> | null = null
  const ensureLabelMap = () => {
    if (labelMap === null) {
      const map = new Map<unknown, string>()
      if (Array.isArray(data)) {
        for (const item of flattenComboboxItems(data)) {
          if (item == null) {
            continue
          }
          const derivedValue = options.getValue(item as Item)
          if (!map.has(derivedValue)) {
            map.set(derivedValue, options.getLabel(item as Item))
          }
        }
      }
      labelMap = map
    }
    return labelMap
  }

  COLLECTION_META.set(collection as unknown as object, {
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

  return collection as ResponsiveComboboxItemCollection<Item, Value>
}

function buildComboboxItemsIndex(
  items: unknown,
): ReadonlyMap<unknown, string> | undefined {
  if (!Array.isArray(items)) {
    return undefined
  }
  const map = new Map<unknown, string>()
  for (const entry of flattenComboboxItems(items)) {
    if (entry == null) {
      continue
    }
    if (hasValueProp(entry) && hasLabelProp(entry) && !map.has(entry.value)) {
      map.set(entry.value, String(entry.label))
    }
  }
  return map
}

function resolveSingleComboboxLabel(
  value: unknown,
  items: unknown,
  itemsIndex: ReadonlyMap<unknown, string> | undefined,
  itemToStringLabel?: ((value: unknown) => string) | undefined,
  isItemEqualToValue?:
    ((itemValue: unknown, value: unknown) => boolean) | undefined,
): string {
  if (value == null) {
    return ""
  }

  if (typeof items === "object" && items !== null) {
    const meta = COLLECTION_META.get(items)
    if (meta !== undefined) {
      const resolved = meta.resolveLabel(value, isItemEqualToValue)
      if (resolved !== undefined) {
        return resolved
      }
    }
  }

  if (itemToStringLabel !== undefined) {
    return itemToStringLabel(value) ?? ""
  }

  if (hasLabelProp(value)) {
    return String(value.label)
  }

  const targetValue = hasValueProp(value) ? value.value : value

  if (itemsIndex !== undefined) {
    const direct = itemsIndex.get(targetValue)
    if (direct !== undefined) {
      return direct
    }
    if (isItemEqualToValue !== undefined) {
      for (const [entryValue, label] of itemsIndex) {
        if (isItemEqualToValue(entryValue, targetValue)) {
          return label
        }
      }
    }
  }

  if (hasValueProp(value)) {
    return String(value.value)
  }

  return String(value)
}

function resolveComboboxValueLabel(
  value: unknown,
  items: unknown,
  itemsIndex: ReadonlyMap<unknown, string> | undefined,
  itemToStringLabel?: ((value: unknown) => string) | undefined,
  isItemEqualToValue?:
    ((itemValue: unknown, value: unknown) => boolean) | undefined,
  multiple = false,
): string {
  if (multiple) {
    if (!Array.isArray(value) || value.length === 0) {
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
  )
}

function hasNullComboboxItemLabel(
  items: unknown,
  itemsIndex?: ReadonlyMap<unknown, string> | undefined,
): boolean {
  if (itemsIndex !== undefined) {
    return itemsIndex.has(null) || itemsIndex.has(undefined)
  }
  if (typeof items === "object" && items !== null) {
    const meta = COLLECTION_META.get(items)
    if (meta !== undefined) {
      return meta.hasNullLabel()
    }
  }
  if (!Array.isArray(items)) {
    return false
  }
  for (const entry of flattenComboboxItems(items)) {
    if (hasValueProp(entry) && entry.value == null && hasLabelProp(entry)) {
      return true
    }
  }
  return false
}

const EMPTY_VALUES: readonly never[] = Object.freeze([])

const DEFAULT_COMBOBOX_MODAL: Readonly<
  Record<ResponsiveComboboxSurface, OverlayModalMode>
> = Object.freeze({
  combobox: false,
  drawer: true,
  sheet: true,
})

function normalizeComboboxValue(raw: unknown, multiple: boolean): unknown {
  if (multiple) {
    return Array.isArray(raw) ? raw : EMPTY_VALUES
  }
  return raw === undefined ? null : raw
}

function isComboboxValueEmpty(value: unknown, multiple: boolean): boolean {
  if (multiple) {
    return !Array.isArray(value) || value.length === 0
  }
  return value === null || value === undefined
}

/**
 * Lightweight scope context distinguishing page placement (`false`) from
 * inside `ResponsiveComboboxContent` (`true`) with zero `useEffect` and zero
 * `Children` introspection.
 */
export const ComboboxContentScopeContext = createContext<boolean>(false)

export function useIsInsideComboboxContent(): boolean {
  return use(ComboboxContentScopeContext)
}

interface ResponsiveComboboxState {
  readonly surface: ResponsiveComboboxSurface
  readonly pickerSurface: PickerSurfaceKind
  readonly edge: EdgeDirection | undefined
  readonly open: boolean
  readonly multiple: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly virtualized: boolean
  readonly hasInputValue: boolean
  readonly committedValue: unknown
  readonly committedLabel: string
  readonly isCommittedEmpty: boolean
  readonly titleId: string | null
}

interface ResponsiveComboboxActions {
  readonly clearCommitted: () => void
  readonly clearSearchQuery: () => void
  readonly registerTitle: (id?: string) => () => void
  readonly registerInputElement: (
    node: HTMLInputElement | null,
    isInsideContent: boolean,
  ) => (() => void) | undefined
  readonly registerPopupElement: (node: HTMLDivElement | null) => void
}

interface ResponsiveComboboxMeta {
  readonly rootId: string | undefined
  readonly items: unknown
  readonly hasNullItemLabel: boolean
  readonly itemToStringLabel: ((value: unknown) => string) | undefined
  readonly isItemEqualToValue:
    ((itemValue: unknown, value: unknown) => boolean) | undefined
  readonly initialFocus: PickerInitialFocusFn
  readonly hasInitialFocusTarget: () => boolean
}

interface ResponsiveComboboxContextValue {
  readonly state: ResponsiveComboboxState
  readonly actions: ResponsiveComboboxActions
  readonly meta: ResponsiveComboboxMeta
}

const ResponsiveComboboxContext =
  createContext<ResponsiveComboboxContextValue | null>(null)

export function useResponsiveComboboxContext(): ResponsiveComboboxContextValue {
  const context = use(ResponsiveComboboxContext)
  if (context === null) {
    throw new Error(
      "ResponsiveCombobox sub-components must be used within <ResponsiveCombobox>.",
    )
  }
  return context
}

type ComboboxOutputValue<
  Value,
  Multiple extends boolean | undefined,
> = Multiple extends true ? Value[] : Value | null

type ComboboxInputValue<
  Value,
  Multiple extends boolean | undefined,
> = Multiple extends true ? readonly Value[] : Value | null

export type ResponsiveComboboxProps<
  Value,
  Multiple extends boolean | undefined = false,
  Item = Value,
  TBreakpoint extends string = Breakpoint,
> = Omit<
  Combobox.Root.Props<Value, Multiple, Item>,
  | "inline"
  | "value"
  | "defaultValue"
  | "onValueChange"
  | "open"
  | "defaultOpen"
  | "onOpenChange"
  | "onOpenChangeComplete"
  | "modal"
  | "actionsRef"
> & {
  /** Responsive Breakpoint → Surface map (`"combobox" | "drawer" | "sheet"`). */
  readonly responsive?:
    ResponsiveInput<ResponsiveComboboxSurface, TBreakpoint> | undefined
  /** Controlled selected value (`Value | null` single, `readonly Value[]` multiple). */
  readonly value?: ComboboxInputValue<Value, Multiple> | undefined
  /** Initial uncontrolled selected value. */
  readonly defaultValue?: ComboboxInputValue<Value, Multiple> | undefined
  /** Fired on immediate selection or when a Staged Draft is applied. */
  readonly onValueChange?:
    | ((
        value: ComboboxOutputValue<Value, Multiple>,
        eventDetails?: Combobox.Root.ChangeEventDetails,
      ) => void)
    | undefined
  /** Selection Commit policy (`"immediate" | "staged"` or per-Surface map). Defaults to `"immediate"` for single-select and `{ native: "immediate", drawer: "staged", sheet: "staged" }` for `multiple`. */
  readonly commitMode?: SelectionCommitInput | undefined
  /** Staged dismissal policy (`"discard" | "commit" | "prevent"`). Defaults to `"discard"`. */
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  /** Fired when a dirty Staged Draft is discarded on cancel or dismissal. */
  readonly onCancel?:
    | ((
        draft: ComboboxOutputValue<Value, Multiple>,
        details?: SelectionCommitOpenChangeDetails,
      ) => void)
    | undefined
  /** Fired when `dismissPolicy="prevent"` blocks an unintended dismissal of a dirty Staged Draft. */
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  /** Controlled open state. */
  readonly open?: boolean | undefined
  /** Initial uncontrolled open state. */
  readonly defaultOpen?: boolean | undefined
  /** Fired when the overlay opens or closes across any Surface. */
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveOverlayChangeEventDetails,
      ) => void)
    | undefined
  /** Fired after open or close animations finish. */
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  /** Per-Surface modal configuration. Defaults to `{ combobox: false, drawer: true, sheet: true }`. */
  readonly modal?: ResponsiveModalProp<ResponsiveComboboxSurface> | undefined
  /** Pass-through props for the host `Drawer` root when adapted to `"drawer"`. */
  readonly drawerProps?: ResponsiveComboboxDrawerProps | undefined
  /** Pass-through props for the host `Sheet` root when adapted to `"sheet"`. */
  readonly sheetProps?: ResponsiveComboboxSheetProps | undefined
  /** Imperative close/unmount handle. */
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
}

/**
 * Responsive Combobox unifying single and `multiple` selection on one generic
 * `<Combobox.Root inline={surface !== "combobox"}>` across `"combobox"`,
 * `"drawer"`, and `"sheet"`:
 * - Supports Pattern A (page `ResponsiveComboboxInput` or `ResponsiveComboboxChips`
 *   + `ChipsInput` paired with `ResponsiveComboboxSearch` inside `Content`) and
 *   Pattern B (page `ResponsiveComboboxTrigger` paired with `ResponsiveComboboxInput`
 *   inside `Content`) while preserving Base UI's single `<Combobox.Input>` invariant.
 * - Syncs with Tier 1 `ResponsiveOverlayContext` (including unconditional Drawer
 *   `VirtualKeyboardProvider` across all four Edge Directions) and Tier 2
 *   `useSelectionCommit` (`"immediate"` default for single, staged Drawer/Sheet
 *   default for `multiple`).
 */
export function ResponsiveCombobox<
  Value,
  Multiple extends boolean | undefined = false,
  Item = Value,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  multiple,
  value: valueProp,
  defaultValue: defaultValueProp,
  onValueChange: onValueChangeProp,
  commitMode,
  dismissPolicy = "discard",
  onCancel,
  onDirtyDismissAttempt,
  open: openProp,
  defaultOpen = false,
  onOpenChange: onOpenChangeProp,
  onOpenChangeComplete: onOpenChangeCompleteProp,
  modal,
  drawerProps,
  sheetProps,
  actionsRef: actionsRefProp,
  id: rootId,
  inputValue: inputValueProp,
  defaultInputValue,
  onInputValueChange: onInputValueChangeProp,
  items,
  itemToStringLabel,
  isItemEqualToValue,
  highlightItemOnHover: highlightItemOnHoverProp,
  virtualized = false,
  disabled = false,
  readOnly = false,
  children,
  ...rootProps
}: ResponsiveComboboxProps<Value, Multiple, Item, TBreakpoint>) {
  const isMultiple = multiple === true
  const inputCapability = useInputCapability()
  const isCoarse = inputCapability === "coarse"

  const emptyValue: unknown = isMultiple ? EMPTY_VALUES : null
  const isValueControlled = valueProp !== undefined
  const [uncontrolledCommitted, setUncontrolledCommitted] = useState<unknown>(
    () => normalizeComboboxValue(defaultValueProp, isMultiple),
  )
  const committedValue = isValueControlled
    ? normalizeComboboxValue(valueProp, isMultiple)
    : uncontrolledCommitted

  const itemsIndex = useMemo(() => buildComboboxItemsIndex(items), [items])
  const hasNullItemLabel = useMemo(
    () => hasNullComboboxItemLabel(items, itemsIndex),
    [items, itemsIndex],
  )
  const committedLabel = useMemo(
    () =>
      resolveComboboxValueLabel(
        committedValue,
        items,
        itemsIndex,
        itemToStringLabel as ((value: unknown) => string) | undefined,
        isItemEqualToValue as
          ((itemValue: unknown, value: unknown) => boolean) | undefined,
        isMultiple,
      ),
    [
      committedValue,
      isItemEqualToValue,
      isMultiple,
      itemToStringLabel,
      items,
      itemsIndex,
    ],
  )
  const isCommittedEmpty = isComboboxValueEmpty(committedValue, isMultiple)

  const inputRef = useRef<HTMLInputElement | null>(null)
  const mountedInputsRef = useRef<Set<HTMLInputElement>>(new Set())
  const contentInputsRef = useRef<Set<HTMLInputElement>>(new Set())
  const warnedDuplicateInputRef = useRef(false)
  const popupRef = useRef<HTMLDivElement | null>(null)
  const hasContentInputRef = useRef(false)
  const latestChangeDetailsRef = useRef<
    Combobox.Root.ChangeEventDetails | undefined
  >(undefined)
  const selectionOpenChangeRef = useRef<
    | ((nextOpen: boolean, details: SelectionCommitOpenChangeDetails) => void)
    | null
  >(null)

  const { titleId: activeTitleId, registerTitle } = useTitleRegistry()

  const isInputControlled = inputValueProp !== undefined
  const [uncontrolledInputValue, setUncontrolledInputValue] = useState<string>(
    () => {
      if (defaultInputValue !== undefined) {
        return String(defaultInputValue)
      }
      if (!isMultiple && committedValue !== null) {
        return resolveComboboxValueLabel(
          committedValue,
          items,
          itemsIndex,
          itemToStringLabel as ((value: unknown) => string) | undefined,
          isItemEqualToValue as
            ((itemValue: unknown, value: unknown) => boolean) | undefined,
          false,
        )
      }
      return ""
    },
  )
  const currentInputValue = isInputControlled
    ? String(inputValueProp ?? "")
    : uncontrolledInputValue
  const hasInputValue = currentInputValue.length > 0

  const uncontrolledInputValueRef = useRef(uncontrolledInputValue)
  const committedLabelRef = useRef(committedLabel)
  const surfaceRef = useRef<ResponsiveComboboxSurface>("combobox")
  const controllerOpenRef = useRef(false)

  const handleRootOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsiveOverlayChangeEventDetails) => {
      if (nextOpen && (disabled || readOnly)) {
        details.cancel()
        return
      }
      selectionOpenChangeRef.current?.(nextOpen, details)
      if (details.isCanceled) {
        return
      }
      onOpenChangeProp?.(nextOpen, details)
      if (details.isCanceled) {
        return
      }
      const wasOpen = controllerOpenRef.current
      controllerOpenRef.current = nextOpen
      if (
        nextOpen &&
        !wasOpen &&
        surfaceRef.current !== "combobox" &&
        !isInputControlled &&
        uncontrolledInputValueRef.current.length > 0 &&
        uncontrolledInputValueRef.current === committedLabelRef.current
      ) {
        setUncontrolledInputValue("")
      }
    },
    [disabled, isInputControlled, onOpenChangeProp, readOnly],
  )

  const controller = useResponsiveOverlayController<
    ResponsiveComboboxSurface,
    ResponsiveOverlayChangeEventDetails,
    unknown,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "combobox",
    open: openProp,
    defaultOpen,
    onOpenChange: handleRootOpenChange,
    modal,
    defaultModal: DEFAULT_COMBOBOX_MODAL,
    drawerSnapPoints: drawerProps,
    componentName: "ResponsiveCombobox",
    actionsRef: actionsRefProp,
  })

  const surface: ResponsiveComboboxSurface = controller.resolved.surface
  const isAdapted = surface !== "combobox"
  const pickerSurface = normalizePickerSurface(surface)
  const edge: EdgeDirection | undefined =
    "edge" in controller.resolved ? controller.resolved.edge : undefined

  const isEqual = useCallback(
    (a: unknown, b: unknown): boolean => {
      if (isMultiple) {
        const listA = Array.isArray(a) ? a : EMPTY_VALUES
        const listB = Array.isArray(b) ? b : EMPTY_VALUES
        return areSetValuesEqual(
          listA,
          listB,
          isItemEqualToValue as
            ((x: unknown, y: unknown) => boolean) | undefined,
        )
      }
      if (Object.is(a, b)) {
        return true
      }
      if (a == null || b == null) {
        return false
      }
      if (isItemEqualToValue !== undefined) {
        return (isItemEqualToValue as (x: unknown, y: unknown) => boolean)(a, b)
      }
      return areValuesEqual(a, b)
    },
    [isItemEqualToValue, isMultiple],
  )

  const isEmpty = useCallback(
    (candidate: unknown): boolean =>
      isComboboxValueEmpty(candidate, isMultiple),
    [isMultiple],
  )

  const commitCommittedValue = useCallback(
    (next: unknown) => {
      const normalized = normalizeComboboxValue(next, isMultiple)
      if (!isValueControlled) {
        setUncontrolledCommitted(normalized)
      }
      const details = latestChangeDetailsRef.current
      latestChangeDetailsRef.current = undefined
      onValueChangeProp?.(
        normalized as ComboboxOutputValue<Value, Multiple>,
        details,
      )
    },
    [isMultiple, isValueControlled, onValueChangeProp],
  )

  const closeOverlay = controller.contextValue.actions.close
  const requestClose = useCallback(() => {
    closeOverlay()
  }, [closeOverlay])

  const handleSelectionCancel = useCallback(
    (draft: unknown, details?: SelectionCommitOpenChangeDetails) => {
      onCancel?.(draft as ComboboxOutputValue<Value, Multiple>, details)
    },
    [onCancel],
  )

  const selectionCommit = useSelectionCommit<unknown>({
    value: committedValue,
    isControlled: true,
    emptyValue,
    onValueChange: commitCommittedValue,
    surface,
    edge,
    commitMode,
    defaultCommitMode: isMultiple
      ? STAGED_ADAPTED_COMMIT_DEFAULTS
      : IMMEDIATE_COMMIT_DEFAULTS,
    dismissPolicy,
    isEqual,
    isEmpty,
    closeOnCommit: true,
    closeOnImmediateSelect: false,
    requestClose,
    onCancel: handleSelectionCancel,
    onDirtyDismissAttempt,
    initialFocusRef: inputRef,
    popupRef,
  })

  useIsomorphicLayoutEffect(() => {
    selectionOpenChangeRef.current = selectionCommit.handleOpenChange
    uncontrolledInputValueRef.current = uncontrolledInputValue
    committedLabelRef.current = committedLabel
    surfaceRef.current = surface
    controllerOpenRef.current = controller.open
  }, [
    committedLabel,
    controller.open,
    selectionCommit.handleOpenChange,
    surface,
    uncontrolledInputValue,
  ])

  const initialFocus = useTouchSafeInitialFocus(inputRef, popupRef)

  const hasInitialFocusTarget = useCallback(() => inputRef.current !== null, [])

  const registerInputElement = useCallback(
    (
      node: HTMLInputElement | null,
      isInsideContent: boolean,
    ): (() => void) | undefined => {
      if (node === null) {
        return undefined
      }
      mountedInputsRef.current.add(node)
      if (isInsideContent) {
        contentInputsRef.current.add(node)
      }
      hasContentInputRef.current = contentInputsRef.current.size > 0
      inputRef.current = node

      if (
        isDevEnvironment() &&
        mountedInputsRef.current.size > 1 &&
        !warnedDuplicateInputRef.current
      ) {
        warnedDuplicateInputRef.current = true
        console.warn(
          "[shadcn-extended] ResponsiveCombobox: Multiple <Combobox.Input> elements are mounted simultaneously. Keep only one active input (for example, avoid mounting <ResponsiveComboboxChipsInput /> inside <ResponsiveComboboxContent> alongside <ResponsiveComboboxSearch />).",
        )
      }

      return () => {
        mountedInputsRef.current.delete(node)
        contentInputsRef.current.delete(node)
        hasContentInputRef.current = contentInputsRef.current.size > 0
        if (inputRef.current === node) {
          let fallback: HTMLInputElement | null = null
          for (const candidate of mountedInputsRef.current) {
            fallback = candidate
          }
          inputRef.current = fallback
        }
      }
    },
    [],
  )

  const registerPopupElement = useCallback((node: HTMLDivElement | null) => {
    popupRef.current = node
  }, [])

  const clearCommitted = useCallback(() => {
    if (disabled || readOnly) {
      return
    }
    commitCommittedValue(emptyValue)
    if (!isInputControlled) {
      setUncontrolledInputValue("")
    }
  }, [commitCommittedValue, disabled, emptyValue, isInputControlled, readOnly])

  const clearSearchQuery = useCallback(() => {
    if (disabled) {
      return
    }
    if (!isInputControlled) {
      setUncontrolledInputValue("")
    }
    onInputValueChangeProp?.(
      "",
      createOverlayChangeEventDetails({ reason: "input-clear" }),
    )
    inputRef.current?.focus()
  }, [disabled, isInputControlled, onInputValueChangeProp])

  const handleComboboxValueChange = useCallback(
    (
      next: ComboboxOutputValue<Value, Multiple>,
      eventDetails: Combobox.Root.ChangeEventDetails,
    ) => {
      if (disabled || readOnly) {
        return
      }
      latestChangeDetailsRef.current = eventDetails
      // Closed page interactions (e.g. closed ChipRemove or page showClear on
      // Drawer/Sheet) update the committed value immediately without opening
      // the overlay or stranding an invisible Staged Draft.
      if (
        !controllerOpenRef.current &&
        (eventDetails.reason === "chip-remove-press" ||
          eventDetails.reason === "clear-press")
      ) {
        commitCommittedValue(next)
        return
      }
      selectionCommit.actions.select(next)
    },
    [commitCommittedValue, disabled, readOnly, selectionCommit.actions],
  )

  const handleInputValueChange = useCallback(
    (nextQuery: string, eventDetails: Combobox.Root.ChangeEventDetails) => {
      // On adapted Drawer/Sheet, defer automatic close-time input clears until
      // after the exit animation finishes (`onOpenChangeComplete(false)`).
      if (
        surfaceRef.current !== "combobox" &&
        !controllerOpenRef.current &&
        eventDetails.reason === "input-clear" &&
        !eventDetails.isItemPress
      ) {
        return
      }
      if (!isInputControlled) {
        setUncontrolledInputValue(nextQuery)
      }
      onInputValueChangeProp?.(nextQuery, eventDetails)
    },
    [isInputControlled, onInputValueChangeProp],
  )

  const handleOpenChangeComplete = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen && !controllerOpenRef.current && !isInputControlled) {
        if (
          isMultiple ||
          surfaceRef.current !== "combobox" ||
          hasContentInputRef.current
        ) {
          setUncontrolledInputValue("")
        } else {
          setUncontrolledInputValue(committedLabelRef.current)
        }
      }
      onOpenChangeCompleteProp?.(nextOpen)
    },
    [isInputControlled, isMultiple, onOpenChangeCompleteProp],
  )

  const comboboxState = useMemo<ResponsiveComboboxState>(
    () => ({
      surface,
      pickerSurface,
      edge,
      open: controller.open,
      multiple: isMultiple,
      disabled,
      readOnly,
      virtualized,
      hasInputValue,
      committedValue,
      committedLabel,
      isCommittedEmpty,
      titleId: activeTitleId,
    }),
    [
      activeTitleId,
      committedLabel,
      committedValue,
      controller.open,
      disabled,
      edge,
      hasInputValue,
      isCommittedEmpty,
      isMultiple,
      pickerSurface,
      readOnly,
      surface,
      virtualized,
    ],
  )

  const comboboxActions = useMemo<ResponsiveComboboxActions>(
    () => ({
      clearCommitted,
      clearSearchQuery,
      registerTitle,
      registerInputElement,
      registerPopupElement,
    }),
    [
      clearCommitted,
      clearSearchQuery,
      registerInputElement,
      registerPopupElement,
      registerTitle,
    ],
  )

  const comboboxMeta = useMemo<ResponsiveComboboxMeta>(
    () => ({
      rootId,
      items,
      hasNullItemLabel,
      itemToStringLabel: itemToStringLabel as
        ((value: unknown) => string) | undefined,
      isItemEqualToValue: isItemEqualToValue as
        ((itemValue: unknown, value: unknown) => boolean) | undefined,
      initialFocus,
      hasInitialFocusTarget,
    }),
    [
      hasInitialFocusTarget,
      hasNullItemLabel,
      initialFocus,
      isItemEqualToValue,
      itemToStringLabel,
      items,
      rootId,
    ],
  )

  const comboboxContextValue = useMemo<ResponsiveComboboxContextValue>(
    () => ({
      state: comboboxState,
      actions: comboboxActions,
      meta: comboboxMeta,
    }),
    [comboboxActions, comboboxMeta, comboboxState],
  )

  const comboboxModal = toBooleanModal(controller.modal)
  const resolvedHighlightItemOnHover = highlightItemOnHoverProp ?? !isCoarse

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <SelectionCommitProvider value={selectionCommit.contextValue}>
        <ResponsiveComboboxContext value={comboboxContextValue}>
          <Combobox.Root<Value, Multiple, Item>
            {...(rootProps as Combobox.Root.Props<Value, Multiple, Item>)}
            id={rootId}
            inline={isAdapted}
            multiple={multiple}
            items={items}
            itemToStringLabel={itemToStringLabel}
            isItemEqualToValue={isItemEqualToValue}
            virtualized={virtualized}
            disabled={disabled}
            readOnly={readOnly}
            modal={comboboxModal}
            highlightItemOnHover={resolvedHighlightItemOnHover}
            open={controller.open}
            onOpenChange={controller.onOpenChange}
            onOpenChangeComplete={
              isAdapted ? undefined : handleOpenChangeComplete
            }
            actionsRef={isAdapted ? undefined : controller.actionsRef}
            value={
              selectionCommit.state.value as Combobox.Root.Props<
                Value,
                Multiple,
                Item
              >["value"]
            }
            onValueChange={
              handleComboboxValueChange as Combobox.Root.Props<
                Value,
                Multiple,
                Item
              >["onValueChange"]
            }
            inputValue={currentInputValue}
            onInputValueChange={handleInputValueChange}
          >
            {surface === "drawer" ? (
              <Drawer
                open={controller.open}
                onOpenChange={controller.onOpenChange}
                onOpenChangeComplete={handleOpenChangeComplete}
                actionsRef={controller.actionsRef}
                modal={controller.modal}
                swipeDirection={
                  "swipeDirection" in controller.resolved
                    ? controller.resolved.swipeDirection
                    : "down"
                }
                showSwipeHandle={drawerProps?.showSwipeHandle}
                disablePointerDismissal={drawerProps?.disablePointerDismissal}
                {...controller.snapPointsProps}
              >
                {children}
              </Drawer>
            ) : surface === "sheet" ? (
              <Sheet
                open={controller.open}
                onOpenChange={controller.onOpenChange}
                onOpenChangeComplete={handleOpenChangeComplete}
                actionsRef={controller.actionsRef}
                modal={controller.modal}
                disablePointerDismissal={sheetProps?.disablePointerDismissal}
              >
                {children}
              </Sheet>
            ) : (
              children
            )}
          </Combobox.Root>
        </ResponsiveComboboxContext>
      </SelectionCommitProvider>
    </ResponsiveOverlayProvider>
  )
}

export type ResponsiveComboboxValueProps = Combobox.Value.Props

/**
 * Displays the current combobox value.
 * - On the page (`!isInsideContent`) in `"staged"` mode, reads `committedValue`
 *   so background triggers and chips never flicker while editing a Staged Draft.
 * - Inside `ResponsiveComboboxContent` or in `"immediate"` mode, reads the live
 *   `Combobox.Root` value.
 */
export function ResponsiveComboboxValue({
  children,
  placeholder,
}: ResponsiveComboboxValueProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const { state, meta } = useResponsiveComboboxContext()
  const { state: commitState } = useSelectionCommitContext()

  if (!isInsideContent && commitState.mode === "staged") {
    if (typeof children === "function") {
      return <>{children(commitState.committedValue)}</>
    }
    if (children != null) {
      return <>{children}</>
    }
    if (
      state.isCommittedEmpty &&
      placeholder != null &&
      !meta.hasNullItemLabel
    ) {
      return <>{placeholder}</>
    }
    return <>{state.committedLabel}</>
  }

  return <Combobox.Value placeholder={placeholder}>{children}</Combobox.Value>
}

const INPUT_ONLY_PROP_KEYS = new Set<string>([
  "accept",
  "alt",
  "autoCapitalize",
  "autoComplete",
  "autoCorrect",
  "capture",
  "checked",
  "defaultChecked",
  "defaultValue",
  "enterKeyHint",
  "formAction",
  "formEncType",
  "formMethod",
  "formNoValidate",
  "formTarget",
  "height",
  "inputMode",
  "list",
  "max",
  "maxLength",
  "min",
  "minLength",
  "multiple",
  "name",
  "onChange",
  "onInput",
  "onInvalid",
  "onSelect",
  "pattern",
  "placeholder",
  "readOnly",
  "render",
  "required",
  "size",
  "spellCheck",
  "src",
  "step",
  "type",
  "value",
  "width",
])

export function extractAdaptedTriggerProps(
  source: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(source)) {
    if (!INPUT_ONLY_PROP_KEYS.has(key) && value !== undefined) {
      result[key] = value
    }
  }
  return result
}

export function isOpenTriggerKey(key: string): boolean {
  return (
    key === "ArrowDown" || key === "ArrowUp" || key === "Enter" || key === " "
  )
}

export interface ResponsiveComboboxTriggerProps extends Omit<
  Combobox.Trigger.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

/**
 * Pattern B button trigger opening the combobox across `"combobox"`, `"drawer"`,
 * and `"sheet"`, preserving focus restoration across live Breakpoint swaps.
 */
export function ResponsiveComboboxTrigger({
  className,
  children,
  id: idProp,
  disabled: disabledProp,
  onClick,
  onKeyDown,
  ref,
  ...props
}: ResponsiveComboboxTriggerProps) {
  const { state, meta } = useResponsiveComboboxContext()
  const overlay = useResponsiveOverlay()
  const { setTriggerElement } = overlay.actions
  const resolvedId = idProp ?? meta.rootId
  const resolvedDisabled = disabledProp ?? state.disabled
  const isReadOnly = state.readOnly
  const isBlocked = resolvedDisabled || isReadOnly

  const attachTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setTriggerElement(node)
    },
    [setTriggerElement],
  )
  const mergedRef = useMergedRefs(attachTriggerRef, ref)

  const handleTriggerClick: NonNullable<
    ResponsiveComboboxTriggerProps["onClick"]
  > = (event) => {
    onClick?.(event)
    if (isBlocked) {
      event.preventDefault()
    }
  }

  const handleTriggerKeyDown: NonNullable<
    ResponsiveComboboxTriggerProps["onKeyDown"]
  > = (event) => {
    onKeyDown?.(event)
    if (isBlocked && isOpenTriggerKey(event.key)) {
      event.preventDefault()
    }
  }

  const sharedClassName = cn(
    "inline-flex items-center justify-between gap-2",
    className,
  )
  const triggerContent = (
    <>
      {children}
      {CHEVRON_DOWN_ICON}
    </>
  )

  if (state.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergedRef}
        id={resolvedId}
        data-slot="combobox-trigger"
        disabled={resolvedDisabled}
        aria-readonly={isReadOnly || undefined}
        data-readonly={isReadOnly ? "" : undefined}
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
        className={sharedClassName}
        {...(props as ComponentProps<typeof DrawerTrigger>)}
      >
        {triggerContent}
      </DrawerTrigger>
    )
  }

  if (state.surface === "sheet") {
    return (
      <SheetTrigger
        ref={mergedRef}
        id={resolvedId}
        data-slot="combobox-trigger"
        disabled={resolvedDisabled}
        aria-readonly={isReadOnly || undefined}
        data-readonly={isReadOnly ? "" : undefined}
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
        className={sharedClassName}
        {...(props as ComponentProps<typeof SheetTrigger>)}
      >
        {triggerContent}
      </SheetTrigger>
    )
  }

  return (
    <Combobox.Trigger
      ref={mergedRef}
      id={resolvedId}
      data-slot="combobox-trigger"
      disabled={resolvedDisabled}
      aria-readonly={isReadOnly || undefined}
      data-readonly={isReadOnly ? "" : undefined}
      onClick={handleTriggerClick}
      onKeyDown={handleTriggerKeyDown}
      className={sharedClassName}
      {...props}
    >
      {triggerContent}
    </Combobox.Trigger>
  )
}

interface AdaptedComboboxSearchHeaderProps extends Omit<
  Combobox.Input.Props,
  "className"
> {
  readonly headerDataSlot: string
  readonly inputDataAttr: "input" | "search"
  readonly groupClassName?: string | undefined
  readonly inputClassName?: string | undefined
  readonly showClearButton: boolean
  readonly clearSearchLabel: string
  readonly children?: ReactNode | undefined
  readonly inputRef: Ref<HTMLInputElement>
}

export function AdaptedComboboxSearchHeader({
  headerDataSlot,
  inputDataAttr,
  groupClassName,
  inputClassName,
  showClearButton,
  clearSearchLabel,
  disabled,
  placeholder,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  children,
  inputRef,
  ...props
}: AdaptedComboboxSearchHeaderProps) {
  const { state, actions } = useResponsiveComboboxContext()

  return (
    <ResponsivePickerHeader
      data-slot={headerDataSlot}
      className="border-b border-border p-2"
    >
      <InputGroup
        data-base-ui-swipe-ignore=""
        className={cn("min-h-11", groupClassName)}
      >
        <InputGroupAddon align="inline-start">{SEARCH_ICON}</InputGroupAddon>
        <Combobox.Input
          ref={inputRef}
          {...(inputDataAttr === "search"
            ? { "data-combobox-search": "" }
            : { "data-combobox-input": "" })}
          disabled={disabled}
          placeholder={placeholder}
          id={id}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          render={(inputProps) => (
            <InputGroupInput
              {...inputProps}
              id={id}
              className={cn(
                "any-pointer-coarse:text-base",
                inputProps.className,
                inputClassName,
              )}
            />
          )}
          {...props}
        />
        {showClearButton && state.hasInputValue ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              variant="ghost"
              size="icon-sm"
              aria-label={clearSearchLabel}
              disabled={disabled}
              onClick={actions.clearSearchQuery}
              className="relative after:absolute after:-inset-1.5"
            >
              {X_ICON}
            </InputGroupButton>
          </InputGroupAddon>
        ) : null}
        {children}
      </InputGroup>
    </ResponsivePickerHeader>
  )
}

export interface ResponsiveComboboxInputProps extends Omit<
  Combobox.Input.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly showTrigger?: boolean | undefined
  readonly showClear?: boolean | undefined
  readonly triggerLabel?: string | undefined
  readonly clearLabel?: string | undefined
  readonly clearSearchLabel?: string | undefined
  readonly children?: ReactNode | undefined
  readonly ref?: Ref<HTMLInputElement> | undefined
}

/**
 * Dual-scope combobox input preserving Base UI's single `<Combobox.Input>` invariant:
 * - Inside `ResponsiveComboboxContent` (Pattern B): mounts `<Combobox.Input>` across
 *   all 3 Surfaces (wrapped in `ResponsivePickerHeader` on Drawer/Sheet).
 * - On the page (`!isInsideContent`) on `"combobox"` (Pattern A): wraps
 *   `<Combobox.InputGroup>` + `<Combobox.Input>` with optional trigger/clear addons.
 * - On the page (`!isInsideContent`) on Drawer/Sheet (Pattern A): omits `<Combobox.Input>`
 *   and renders a non-nested `InputGroup` with a stock `<Button>` trigger and a sibling
 *   clear `<InputGroupButton>` (zero `nested-interactive`).
 */
