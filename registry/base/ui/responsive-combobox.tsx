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
import {
  Combobox,
  type ComboboxItemCollection,
  type ComboboxPrimitiveValue,
  type CreateComboboxItemsOptions,
} from "@base-ui/react/combobox"
import { cn } from "cn"
import { CheckIcon, ChevronDownIcon, SearchIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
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
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
  PICKER_SCROLL_BODY_CLASS,
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  normalizePickerSurface,
  useTouchSafeInitialFocus,
  type PickerInitialFocusFn,
  type PickerSurfaceKind,
} from "@/components/ui/responsive-picker-frame"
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
  useSelectionCommitContext,
  type SelectionCommitActionButtonProps,
  type SelectionCommitFooterProps,
  type SelectionCommitInput,
  type SelectionCommitOpenChangeDetails,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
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

const CHEVRON_DOWN_ICON = (
  <ChevronDownIcon
    aria-hidden="true"
    className="pointer-events-none shrink-0 text-muted-foreground"
  />
)

const CHEVRON_DOWN_END_ICON = (
  <ChevronDownIcon
    aria-hidden="true"
    data-icon="inline-end"
    className="ml-auto shrink-0 text-muted-foreground"
  />
)

const SEARCH_ICON = <SearchIcon aria-hidden="true" />
const X_ICON = <XIcon aria-hidden="true" className="pointer-events-none" />
const CHECK_ICON = (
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
const ComboboxContentScopeContext = createContext<boolean>(false)

function useIsInsideComboboxContent(): boolean {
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

function useResponsiveComboboxContext(): ResponsiveComboboxContextValue {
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

function extractAdaptedTriggerProps(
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

function isOpenTriggerKey(key: string): boolean {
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

function AdaptedComboboxSearchHeader({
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
export function ResponsiveComboboxInput({
  className,
  children,
  disabled: disabledProp,
  showTrigger: showTriggerProp,
  showClear = false,
  triggerLabel = "Toggle options",
  clearLabel = "Clear selection",
  clearSearchLabel = "Clear search",
  placeholder,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  ref,
  ...props
}: ResponsiveComboboxInputProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const { state, actions, meta } = useResponsiveComboboxContext()
  const overlay = useResponsiveOverlay()
  const valueTextId = useId()
  const { registerInputElement, clearCommitted, clearSearchQuery } = actions
  const { setTriggerElement } = overlay.actions
  const resolvedId = isInsideContent ? id : (id ?? meta.rootId)
  const resolvedDisabled = disabledProp ?? state.disabled
  const isReadOnly = state.readOnly
  const isBlocked = resolvedDisabled || isReadOnly
  const showTrigger = showTriggerProp ?? !isInsideContent

  const attachInputRef = useCallback(
    (node: HTMLInputElement | null) =>
      registerInputElement(node, isInsideContent),
    [isInsideContent, registerInputElement],
  )
  const mergedInputRef = useMergedRefs(attachInputRef, ref)

  const attachAdaptedTriggerRef = useCallback(
    (node: HTMLElement | null) => {
      setTriggerElement(node)
    },
    [setTriggerElement],
  )

  if (state.surface === "combobox") {
    const showPatternBClear =
      isInsideContent && showClear && state.hasInputValue
    const showPatternAClear = !isInsideContent && showClear

    const nativeInputInner = (
      <>
        <Combobox.Input
          ref={mergedInputRef}
          disabled={resolvedDisabled}
          placeholder={placeholder}
          id={resolvedId}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={ariaDescribedBy}
          render={(inputProps) => (
            <InputGroupInput {...inputProps} id={resolvedId} />
          )}
          {...props}
        />
        {showPatternAClear || showPatternBClear || showTrigger ? (
          <InputGroupAddon align="inline-end">
            {showTrigger ? (
              <InputGroupButton
                size="icon-xs"
                variant="ghost"
                aria-label={triggerLabel}
                render={<Combobox.Trigger />}
                data-slot="input-group-button"
                className="group-has-data-[slot=combobox-clear]/input-group:hidden data-pressed:bg-transparent"
                disabled={resolvedDisabled}
              >
                {CHEVRON_DOWN_ICON}
              </InputGroupButton>
            ) : null}
            {showPatternAClear ? (
              <Combobox.Clear
                data-slot="combobox-clear"
                disabled={isBlocked}
                render={
                  <InputGroupButton
                    variant="ghost"
                    size="icon-xs"
                    aria-label={clearLabel}
                  />
                }
              >
                {X_ICON}
              </Combobox.Clear>
            ) : null}
            {showPatternBClear ? (
              <InputGroupButton
                variant="ghost"
                size="icon-xs"
                aria-label={clearSearchLabel}
                disabled={resolvedDisabled}
                onClick={clearSearchQuery}
              >
                {X_ICON}
              </InputGroupButton>
            ) : null}
          </InputGroupAddon>
        ) : null}
        {children}
      </>
    )

    if (isInsideContent) {
      return (
        <InputGroup
          className={cn(
            "m-1 mb-0 w-auto border-input/30 bg-input/30 shadow-none",
            className,
          )}
        >
          {nativeInputInner}
        </InputGroup>
      )
    }

    return (
      <Combobox.InputGroup
        render={<InputGroup className={cn("w-auto", className)} />}
      >
        {nativeInputInner}
      </Combobox.InputGroup>
    )
  }

  if (isInsideContent) {
    return (
      <AdaptedComboboxSearchHeader
        headerDataSlot="responsive-combobox-input-header"
        inputDataAttr="input"
        groupClassName={className}
        showClearButton={showClear}
        clearSearchLabel={clearSearchLabel}
        disabled={resolvedDisabled}
        placeholder={placeholder}
        id={resolvedId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        inputRef={mergedInputRef}
        {...props}
      >
        {children}
      </AdaptedComboboxSearchHeader>
    )
  }

  // Pattern A adapted page trigger on Drawer/Sheet: non-nested sibling Button + clear.
  const showAdaptedClear = showClear && !state.isCommittedEmpty
  const displayText = state.isCommittedEmpty
    ? (placeholder ?? "")
    : state.committedLabel

  const adaptedTriggerAriaLabel =
    ariaLabel !== undefined
      ? displayText.length > 0 &&
        !ariaLabel.toLowerCase().includes(displayText.toLowerCase())
        ? `${ariaLabel}: ${displayText}`
        : ariaLabel
      : undefined

  const shouldExposeSelectedValue =
    !state.isCommittedEmpty && displayText.length > 0

  const resolvedAriaLabelledBy =
    ariaLabelledBy !== undefined
      ? shouldExposeSelectedValue
        ? `${ariaLabelledBy} ${valueTextId}`
        : ariaLabelledBy
      : undefined

  const resolvedAriaDescribedBy =
    adaptedTriggerAriaLabel === undefined &&
    ariaLabelledBy === undefined &&
    resolvedId !== undefined &&
    shouldExposeSelectedValue
      ? ariaDescribedBy !== undefined
        ? `${valueTextId} ${ariaDescribedBy}`
        : valueTextId
      : ariaDescribedBy

  const forwardedProps = extractAdaptedTriggerProps(
    props as Readonly<Record<string, unknown>>,
  )
  const userOnClick =
    typeof forwardedProps.onClick === "function"
      ? (forwardedProps.onClick as ComponentProps<typeof Button>["onClick"])
      : undefined
  const userOnKeyDown =
    typeof forwardedProps.onKeyDown === "function"
      ? (forwardedProps.onKeyDown as ComponentProps<typeof Button>["onKeyDown"])
      : undefined
  delete forwardedProps.onClick
  delete forwardedProps.onKeyDown

  const adaptedTriggerButton = (
    <Button
      type="button"
      variant="ghost"
      id={resolvedId}
      disabled={resolvedDisabled}
      aria-readonly={isReadOnly || undefined}
      data-slot="input-group-control"
      data-readonly={isReadOnly ? "" : undefined}
      data-placeholder={state.isCommittedEmpty ? "" : undefined}
      {...(adaptedTriggerAriaLabel !== undefined
        ? { "aria-label": adaptedTriggerAriaLabel }
        : {})}
      {...(resolvedAriaLabelledBy !== undefined
        ? { "aria-labelledby": resolvedAriaLabelledBy }
        : {})}
      {...(resolvedAriaDescribedBy !== undefined
        ? { "aria-describedby": resolvedAriaDescribedBy }
        : {})}
      onClick={(event) => {
        userOnClick?.(event)
        if (isBlocked) {
          event.preventDefault()
        }
      }}
      onKeyDown={(event) => {
        userOnKeyDown?.(event)
        if (isBlocked && isOpenTriggerKey(event.key)) {
          event.preventDefault()
        }
      }}
      className="h-full min-w-0 flex-1 justify-start rounded-none border-0 px-2.5 font-normal shadow-none focus-visible:ring-0 aria-expanded:bg-transparent data-placeholder:text-muted-foreground"
      {...forwardedProps}
    >
      <span id={valueTextId} className="min-w-0 flex-1 truncate text-left">
        {displayText}
      </span>
      {showTrigger && !showAdaptedClear ? CHEVRON_DOWN_END_ICON : null}
    </Button>
  )

  return (
    <InputGroup
      data-slot="responsive-combobox-input-group"
      className={cn("w-auto", className)}
    >
      {state.surface === "drawer" ? (
        <DrawerTrigger
          ref={attachAdaptedTriggerRef}
          nativeButton
          disabled={resolvedDisabled}
          render={adaptedTriggerButton}
        />
      ) : (
        <SheetTrigger
          ref={attachAdaptedTriggerRef}
          nativeButton
          disabled={resolvedDisabled}
          render={adaptedTriggerButton}
        />
      )}
      {showAdaptedClear ? (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            data-slot="combobox-clear"
            variant="ghost"
            size="icon-xs"
            aria-label={clearLabel}
            disabled={isBlocked}
            onClick={clearCommitted}
            className="relative after:absolute after:-inset-2.5"
          >
            {X_ICON}
          </InputGroupButton>
        </InputGroupAddon>
      ) : null}
      {children}
    </InputGroup>
  )
}

export interface ResponsiveComboboxSearchProps extends Omit<
  Combobox.Input.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly clearLabel?: string | undefined
  readonly ref?: Ref<HTMLInputElement> | undefined
}

/**
 * Pattern A Zone 1 search input rendered inside `ResponsiveComboboxContent`:
 * - Returns `null` on `"combobox"` (where page `ResponsiveComboboxInput` or
 *   `ResponsiveComboboxChipsInput` owns the single `<Combobox.Input>`).
 * - Mounts the single `<Combobox.Input>` inside `ResponsivePickerHeader` on
 *   Drawer and Sheet.
 */
export function ResponsiveComboboxSearch({
  placeholder = "Search...",
  clearLabel = "Clear search",
  className,
  disabled: disabledProp,
  ref,
  ...props
}: ResponsiveComboboxSearchProps) {
  const { state, actions } = useResponsiveComboboxContext()
  const { registerInputElement } = actions

  const attachSearchRef = useCallback(
    (node: HTMLInputElement | null) => registerInputElement(node, true),
    [registerInputElement],
  )
  const mergedSearchRef = useMergedRefs(attachSearchRef, ref)

  if (state.surface === "combobox") {
    return null
  }

  return (
    <AdaptedComboboxSearchHeader
      headerDataSlot="responsive-combobox-search-header"
      inputDataAttr="search"
      inputClassName={className}
      showClearButton={true}
      clearSearchLabel={clearLabel}
      disabled={disabledProp ?? state.disabled}
      placeholder={placeholder}
      inputRef={mergedSearchRef}
      {...props}
    />
  )
}

export interface ResponsiveComboboxContentProps extends Omit<
  Combobox.Popup.Props,
  "className" | "initialFocus" | "finalFocus"
> {
  readonly side?: Combobox.Positioner.Props["side"]
  readonly align?: Combobox.Positioner.Props["align"]
  readonly sideOffset?: Combobox.Positioner.Props["sideOffset"]
  readonly alignOffset?: Combobox.Positioner.Props["alignOffset"]
  readonly anchor?: Combobox.Positioner.Props["anchor"]
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?:
    PickerInitialFocusFn | Combobox.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Adaptive overlay surface for `ResponsiveCombobox`:
 * - `"combobox"`: `@base-ui/react/combobox` `Portal` + `Positioner` + `Popup`.
 * - `"drawer"`: Tier 1 `ResponsiveDrawerContentShell` (unconditional
 *   `<Drawer.VirtualKeyboardProvider>` across all 4 Edge Directions) housing
 *   `ResponsivePickerFrame`.
 * - `"sheet"`: Tier 1 `ResponsiveNonModalSheetContent` (`max-h-dvh`) housing
 *   `ResponsivePickerFrame`.
 * - Emits a dev-only warning if opened on Drawer/Sheet with `initialFocusRef.current === null`.
 * - Applies fallback `aria-label="Combobox"` on adapted Surfaces, superseded by
 *   `ResponsiveComboboxTitle`, `aria-label`, or `aria-labelledby`.
 */
export function ResponsiveComboboxContent({
  side = "bottom",
  sideOffset = 6,
  align = "start",
  alignOffset = 0,
  anchor,
  showCloseButton = true,
  initialFocus: initialFocusProp,
  finalFocus: finalFocusProp,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  className,
  children,
  ref,
  ...props
}: ResponsiveComboboxContentProps) {
  const { state, actions, meta } = useResponsiveComboboxContext()
  const overlay = useResponsiveOverlay()
  const warnedMissingFocusRef = useRef(false)
  const mergedPopupRef = useMergedRefs(actions.registerPopupElement, ref)

  const isAdapted = state.surface !== "combobox"
  const checkHasInitialFocusTarget = meta.hasInitialFocusTarget

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !isAdapted ||
      !state.open ||
      warnedMissingFocusRef.current
    ) {
      return
    }
    const verify = () => {
      if (warnedMissingFocusRef.current) {
        return
      }
      if (!checkHasInitialFocusTarget()) {
        warnedMissingFocusRef.current = true
        console.warn(
          "[shadcn-extended] ResponsiveCombobox: Content opened on Drawer/Sheet with `initialFocusRef.current === null`. Render <ResponsiveComboboxSearch /> (Pattern A) or <ResponsiveComboboxInput /> (Pattern B) inside <ResponsiveComboboxContent> so focus and filtering work on adapted Surfaces.",
        )
      }
    }
    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(verify)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }
    verify()
    return undefined
  }, [checkHasInitialFocusTarget, isAdapted, state.open])

  if (state.surface === "drawer") {
    const edge: EdgeDirection = state.edge ?? "bottom"
    const resolvedAriaLabel =
      ariaLabelProp ??
      (ariaLabelledByProp === undefined && state.titleId === null
        ? "Combobox"
        : undefined)

    return (
      <ResponsiveDrawerContentShell
        ref={mergedPopupRef}
        edge={edge}
        data-combobox-content=""
        innerDataSlot="responsive-combobox-inner"
        innerClassName="data-[edge=bottom]:pb-0"
        initialFocus={
          (initialFocusProp ?? meta.initialFocus) as ComponentProps<
            typeof ResponsiveDrawerContentShell
          >["initialFocus"]
        }
        finalFocus={finalFocusProp}
        {...(resolvedAriaLabel !== undefined
          ? { "aria-label": resolvedAriaLabel }
          : {})}
        {...(ariaLabelledByProp !== undefined
          ? { "aria-labelledby": ariaLabelledByProp }
          : {})}
        componentName="ResponsiveCombobox"
        className={cn("gap-0 overflow-hidden p-0", className)}
        {...(props as Omit<
          ComponentProps<typeof ResponsiveDrawerContentShell>,
          "edge" | "className"
        >)}
      >
        <ResponsivePickerFrame surface="drawer" edge={edge}>
          <ComboboxContentScopeContext value={true}>
            {children}
          </ComboboxContentScopeContext>
        </ResponsivePickerFrame>
      </ResponsiveDrawerContentShell>
    )
  }

  if (state.surface === "sheet") {
    const edge: EdgeDirection = state.edge ?? "right"
    const resolvedAriaLabel =
      ariaLabelProp ??
      (ariaLabelledByProp === undefined && state.titleId === null
        ? "Combobox"
        : undefined)

    return (
      <ResponsiveNonModalSheetContent
        ref={mergedPopupRef}
        side={edge}
        modal={overlay.state.modal}
        showCloseButton={showCloseButton}
        data-combobox-content=""
        data-surface="sheet"
        data-edge={edge}
        initialFocus={
          (initialFocusProp ?? meta.initialFocus) as ComponentProps<
            typeof ResponsiveNonModalSheetContent
          >["initialFocus"]
        }
        finalFocus={finalFocusProp}
        {...(resolvedAriaLabel !== undefined
          ? { "aria-label": resolvedAriaLabel }
          : {})}
        {...(ariaLabelledByProp !== undefined
          ? { "aria-labelledby": ariaLabelledByProp }
          : {})}
        componentName="ResponsiveCombobox"
        className={cn("max-h-dvh gap-0 overflow-hidden p-0", className)}
        {...(props as Omit<
          ComponentProps<typeof ResponsiveNonModalSheetContent>,
          "className"
        >)}
      >
        <ResponsivePickerFrame surface="sheet" edge={edge}>
          <ComboboxContentScopeContext value={true}>
            {children}
          </ComboboxContentScopeContext>
        </ResponsivePickerFrame>
      </ResponsiveNonModalSheetContent>
    )
  }

  const nativeAriaLabelledBy =
    ariaLabelledByProp ??
    (ariaLabelProp === undefined && state.titleId !== null
      ? state.titleId
      : undefined)
  const nativeAriaLabel =
    ariaLabelProp ??
    (nativeAriaLabelledBy === undefined ? "Combobox" : undefined)

  return (
    <Combobox.Portal>
      <Combobox.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        className="isolate z-50"
      >
        <Combobox.Popup
          ref={mergedPopupRef}
          data-slot="combobox-content"
          data-combobox-content=""
          data-surface="combobox"
          data-chips={anchor ? "true" : "false"}
          initialFocus={
            initialFocusProp as Combobox.Popup.Props["initialFocus"]
          }
          finalFocus={overlay.meta.resolveFinalFocus(finalFocusProp)}
          {...(nativeAriaLabel !== undefined
            ? { "aria-label": nativeAriaLabel }
            : {})}
          {...(nativeAriaLabelledBy !== undefined
            ? { "aria-labelledby": nativeAriaLabelledBy }
            : {})}
          className={cn(
            "group/combobox-content relative flex max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) min-w-(--anchor-width) origin-(--transform-origin) flex-col overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            className,
          )}
          {...props}
        >
          <ComboboxContentScopeContext value={true}>
            {children}
          </ComboboxContentScopeContext>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  )
}

export type ResponsiveComboboxHeaderProps = ComponentProps<"div">

export function ResponsiveComboboxHeader({
  className,
  ...props
}: ResponsiveComboboxHeaderProps) {
  const { state } = useResponsiveComboboxContext()

  if (state.surface === "drawer") {
    return (
      <DrawerHeader
        data-slot="responsive-combobox-header"
        className={cn("shrink-0 pb-2", className)}
        {...props}
      />
    )
  }

  if (state.surface === "sheet") {
    return (
      <div className="shrink-0 pr-8">
        <SheetHeader
          data-slot="responsive-combobox-header"
          className={className}
          {...props}
        />
      </div>
    )
  }

  return (
    <div
      data-slot="responsive-combobox-header"
      className={cn(
        "flex shrink-0 flex-col gap-0.5 px-3 pt-2.5 pb-1",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveComboboxTitleProps extends ComponentProps<"h2"> {
  readonly className?: string | undefined
}

export function ResponsiveComboboxTitle({
  id: idProp,
  className,
  ...props
}: ResponsiveComboboxTitleProps) {
  const { state, actions } = useResponsiveComboboxContext()
  const { registerTitle } = actions
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId

  useIsomorphicLayoutEffect(
    () => registerTitle(resolvedId),
    [registerTitle, resolvedId],
  )

  if (state.surface === "drawer") {
    return (
      <DrawerTitle
        id={resolvedId}
        data-slot="responsive-combobox-title"
        className={className}
        {...props}
      />
    )
  }

  if (state.surface === "sheet") {
    return (
      <SheetTitle
        id={resolvedId}
        data-slot="responsive-combobox-title"
        className={className}
        {...props}
      />
    )
  }

  return (
    <h2
      id={resolvedId}
      data-slot="responsive-combobox-title"
      className={cn("text-sm font-medium text-foreground", className)}
      {...props}
    />
  )
}

export interface ResponsiveComboboxDescriptionProps extends ComponentProps<"p"> {
  readonly className?: string | undefined
}

export function ResponsiveComboboxDescription({
  className,
  ...props
}: ResponsiveComboboxDescriptionProps) {
  const { state } = useResponsiveComboboxContext()

  if (state.surface === "drawer") {
    return (
      <DrawerDescription
        data-slot="responsive-combobox-description"
        className={className}
        {...props}
      />
    )
  }

  if (state.surface === "sheet") {
    return (
      <SheetDescription
        data-slot="responsive-combobox-description"
        className={className}
        {...props}
      />
    )
  }

  return (
    <p
      data-slot="responsive-combobox-description"
      className={cn("text-xs text-muted-foreground", className)}
      {...props}
    />
  )
}

export interface ResponsiveComboboxListProps extends Omit<
  Combobox.List.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Zone 2 scrollable listbox container built on `<Combobox.List>`.
 * - Fills Zone 2 height cleanly on Drawer/Sheet with zero `--available-height`
 *   clipping and delegates scroll ownership via `data-responsive-overlay-body`.
 * - Forwards React 19 `ref` directly to the scrollable element for external
 *   virtualizers such as `@tanstack/react-virtual`.
 */
export function ResponsiveComboboxList({
  className,
  ref,
  ...props
}: ResponsiveComboboxListProps) {
  const { state } = useResponsiveComboboxContext()
  const isAdapted = state.surface !== "combobox"

  return (
    <Combobox.List
      ref={ref}
      data-slot="combobox-list"
      data-surface={state.surface}
      data-picker-zone={isAdapted ? "body" : undefined}
      data-responsive-overlay-body={isAdapted ? "" : undefined}
      className={cn(
        "min-h-0 flex-1 scroll-py-1 overflow-y-auto overscroll-contain p-1 data-empty:flex-none data-empty:p-0",
        state.surface === "combobox" && "max-h-72",
        isAdapted && PICKER_SCROLL_BODY_CLASS,
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveComboboxItemProps extends Omit<
  Combobox.Item.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Selectable option item built on `<Combobox.Item>`.
 * Enforces `min-h-11` touch rows on Drawer/Sheet and applies
 * `[content-visibility:auto]` only when `!virtualized`.
 */
export function ResponsiveComboboxItem({
  className,
  children,
  ref,
  ...props
}: ResponsiveComboboxItemProps) {
  const { state } = useResponsiveComboboxContext()

  return (
    <Combobox.Item
      ref={ref}
      data-slot="combobox-item"
      data-surface={state.pickerSurface}
      className={cn(
        "relative flex w-full cursor-default items-center gap-2 rounded-md py-1.5 pr-8 pl-2 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        "data-[surface=drawer]:min-h-11 data-[surface=drawer]:px-3 data-[surface=drawer]:pr-9 data-[surface=sheet]:min-h-11 data-[surface=sheet]:px-3 data-[surface=sheet]:pr-9",
        !state.virtualized &&
          "[content-visibility:auto] [contain-intrinsic-size:auto_2.75rem]",
        className,
      )}
      {...props}
    >
      {children}
      <Combobox.ItemIndicator
        render={
          <span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center" />
        }
      >
        {CHECK_ICON}
      </Combobox.ItemIndicator>
    </Combobox.Item>
  )
}

export interface ResponsiveComboboxGroupProps extends Omit<
  Combobox.Group.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveComboboxGroup({
  className,
  ...props
}: ResponsiveComboboxGroupProps) {
  return (
    <Combobox.Group
      data-slot="combobox-group"
      className={cn(className)}
      {...props}
    />
  )
}

export interface ResponsiveComboboxLabelProps extends Omit<
  Combobox.GroupLabel.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveComboboxLabel({
  className,
  ...props
}: ResponsiveComboboxLabelProps) {
  return (
    <Combobox.GroupLabel
      data-slot="combobox-label"
      className={cn(
        "px-2 py-1.5 text-xs font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveComboboxCollectionProps = Combobox.Collection.Props

export function ResponsiveComboboxCollection(
  props: ResponsiveComboboxCollectionProps,
) {
  return <Combobox.Collection data-slot="combobox-collection" {...props} />
}

export interface ResponsiveComboboxSeparatorProps extends Omit<
  Combobox.Separator.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveComboboxSeparator({
  className,
  ...props
}: ResponsiveComboboxSeparatorProps) {
  return (
    <Combobox.Separator
      data-slot="combobox-separator"
      className={cn("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  )
}

export interface ResponsiveComboboxEmptyProps extends Omit<
  Combobox.Empty.Props,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Inline-safe empty state built on `<Combobox.Empty>` (`role="status"`
 * `aria-live="polite"`). Uses `empty:p-0` instead of `hidden` so it stays
 * visible when zero items match inside Drawer and Sheet.
 */
export function ResponsiveComboboxEmpty({
  className,
  ...props
}: ResponsiveComboboxEmptyProps) {
  return (
    <Combobox.Empty
      data-slot="combobox-empty"
      className={cn(
        "w-full shrink-0 py-6 text-center text-sm text-muted-foreground empty:p-0",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveComboboxStatusProps extends Omit<
  Combobox.Status.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveComboboxStatus({
  className,
  ...props
}: ResponsiveComboboxStatusProps) {
  return (
    <Combobox.Status
      data-slot="combobox-status"
      className={cn(
        "shrink-0 px-3 py-2 text-center text-xs text-muted-foreground empty:p-0",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveComboboxChipsProps extends Omit<
  Combobox.Chips.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Multi-select chip container adapting across placement and Surface:
 * - Page `"combobox"` (Pattern A): wraps `<Combobox.InputGroup>` for automatic
 *   `Positioner` anchoring and mounts `<Combobox.Chips>`.
 * - Page Drawer/Sheet (Pattern A): renders non-nested chips + sibling trigger
 *   allowing closed chip removal without opening the overlay.
 * - Inside `ResponsiveComboboxContent` on Drawer/Sheet: renders a horizontal
 *   scroll rail with `data-base-ui-swipe-ignore="x"` preserving vertical Drawer
 *   swipe-to-dismiss.
 */
export function ResponsiveComboboxChips({
  className,
  ref,
  ...props
}: ResponsiveComboboxChipsProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const { state } = useResponsiveComboboxContext()

  if (isInsideContent && state.surface !== "combobox") {
    return (
      <Combobox.Chips
        ref={ref}
        data-slot="combobox-chips"
        data-scope="content"
        data-base-ui-swipe-ignore="x"
        className={cn(
          "flex shrink-0 flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-border px-3 py-2 text-sm empty:hidden",
          className,
        )}
        {...props}
      />
    )
  }

  const chips = (
    <Combobox.Chips
      ref={ref}
      data-slot="combobox-chips"
      data-scope={isInsideContent ? "content" : "page"}
      className={cn(
        "flex min-h-8 flex-wrap items-center gap-1 rounded-lg border border-input bg-transparent bg-clip-padding px-2.5 py-1 text-sm transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-3 has-aria-invalid:ring-destructive/20 has-data-[slot=combobox-chip]:px-1 dark:bg-input/30 dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40",
        className,
      )}
      {...props}
    />
  )

  if (state.surface === "combobox" && !isInsideContent) {
    return <Combobox.InputGroup className="w-full">{chips}</Combobox.InputGroup>
  }

  return chips
}

export interface ResponsiveComboboxChipProps extends Omit<
  Combobox.Chip.Props,
  "className"
> {
  readonly showRemove?: boolean | undefined
  readonly removeLabel?: string | undefined
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/**
 * Multi-select chip with `any-pointer-coarse:min-h-8` sizing and a sibling
 * `ChipRemove` button (`min-w-7 min-h-7`) supporting closed chip removal without
 * opening the Drawer/Sheet.
 */
export function ResponsiveComboboxChip({
  className,
  children,
  showRemove = true,
  removeLabel,
  ref,
  ...props
}: ResponsiveComboboxChipProps) {
  const { state } = useResponsiveComboboxContext()
  const isAdapted = state.surface !== "combobox"
  const resolvedRemoveLabel =
    removeLabel ??
    (typeof children === "string" && children.trim().length > 0
      ? `Remove ${children.trim()}`
      : "Remove")

  return (
    <Combobox.Chip
      ref={ref}
      data-slot="combobox-chip"
      className={cn(
        "flex min-h-6 w-fit shrink-0 items-center justify-center gap-1 rounded-sm bg-muted px-1.5 text-xs font-medium whitespace-nowrap text-foreground any-pointer-coarse:min-h-8 has-disabled:pointer-events-none has-disabled:cursor-not-allowed has-disabled:opacity-50 has-data-[slot=combobox-chip-remove]:pr-0.5",
        className,
      )}
      {...props}
    >
      {children}
      {showRemove ? (
        <Combobox.ChipRemove
          tabIndex={isAdapted ? 0 : undefined}
          aria-label={resolvedRemoveLabel}
          render={<Button variant="ghost" size="icon-xs" />}
          className={cn(
            "relative -ml-0.5 min-h-7 min-w-7 opacity-60 hover:opacity-100 any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-2",
            isAdapted && "after:absolute after:-inset-2",
          )}
          data-slot="combobox-chip-remove"
        >
          {X_ICON}
        </Combobox.ChipRemove>
      ) : null}
    </Combobox.Chip>
  )
}

export interface ResponsiveComboboxChipsInputProps extends Omit<
  Combobox.Input.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLInputElement> | undefined
}

/**
 * Pattern A multi-select chips input:
 * - On `"combobox"` (or inside `Content`): mounts `<Combobox.Input>`.
 * - On the page on Drawer/Sheet: omits `<Combobox.Input>` and renders a sibling
 *   `<DrawerTrigger>` / `<SheetTrigger>` wrapping stock `<Button>` (zero `nested-interactive`).
 */
export function ResponsiveComboboxChipsInput({
  className,
  placeholder,
  disabled: disabledProp,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ref,
  ...props
}: ResponsiveComboboxChipsInputProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const { state, actions, meta } = useResponsiveComboboxContext()
  const overlay = useResponsiveOverlay()
  const { registerInputElement } = actions
  const { setTriggerElement } = overlay.actions
  const resolvedId = isInsideContent ? id : (id ?? meta.rootId)
  const resolvedDisabled = disabledProp ?? state.disabled
  const isReadOnly = state.readOnly
  const isBlocked = resolvedDisabled || isReadOnly

  const attachChipsInputRef = useCallback(
    (node: HTMLInputElement | null) =>
      registerInputElement(node, isInsideContent),
    [isInsideContent, registerInputElement],
  )
  const mergedChipsInputRef = useMergedRefs(attachChipsInputRef, ref)

  const attachChipsTriggerRef = useCallback(
    (node: HTMLElement | null) => {
      setTriggerElement(node)
    },
    [setTriggerElement],
  )

  if (state.surface === "combobox" || isInsideContent) {
    return (
      <Combobox.Input
        ref={mergedChipsInputRef}
        data-slot="combobox-chip-input"
        placeholder={placeholder}
        disabled={resolvedDisabled}
        id={resolvedId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn(
          "min-w-16 flex-1 bg-transparent outline-none any-pointer-coarse:text-base",
          className,
        )}
        {...props}
      />
    )
  }

  const triggerText = placeholder ?? "Add..."
  const visibleLabel = state.isCommittedEmpty
    ? triggerText
    : (placeholder ?? "")
  const forwardedProps = extractAdaptedTriggerProps(
    props as Readonly<Record<string, unknown>>,
  )
  const userOnClick =
    typeof forwardedProps.onClick === "function"
      ? (forwardedProps.onClick as ComponentProps<typeof Button>["onClick"])
      : undefined
  const userOnKeyDown =
    typeof forwardedProps.onKeyDown === "function"
      ? (forwardedProps.onKeyDown as ComponentProps<typeof Button>["onKeyDown"])
      : undefined
  delete forwardedProps.onClick
  delete forwardedProps.onKeyDown

  const adaptedButton = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      id={resolvedId}
      disabled={resolvedDisabled}
      aria-readonly={isReadOnly || undefined}
      data-slot="combobox-chip-trigger"
      data-readonly={isReadOnly ? "" : undefined}
      {...(ariaLabel !== undefined
        ? { "aria-label": ariaLabel }
        : visibleLabel.length === 0 && ariaLabelledBy === undefined
          ? { "aria-label": triggerText }
          : {})}
      {...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {})}
      onClick={(event) => {
        userOnClick?.(event)
        if (isBlocked) {
          event.preventDefault()
        }
      }}
      onKeyDown={(event) => {
        userOnKeyDown?.(event)
        if (isBlocked && isOpenTriggerKey(event.key)) {
          event.preventDefault()
        }
      }}
      className={cn(
        "min-w-16 flex-1 justify-start border-0 px-1 font-normal shadow-none focus-visible:ring-0 aria-expanded:bg-transparent",
        className,
      )}
      {...forwardedProps}
    >
      <span className="truncate text-muted-foreground">{visibleLabel}</span>
    </Button>
  )

  if (state.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={attachChipsTriggerRef}
        nativeButton
        disabled={resolvedDisabled}
        render={adaptedButton}
      />
    )
  }

  return (
    <SheetTrigger
      ref={attachChipsTriggerRef}
      nativeButton
      disabled={resolvedDisabled}
      render={adaptedButton}
    />
  )
}

export type ResponsiveComboboxFooterProps = SelectionCommitFooterProps

export function ResponsiveComboboxFooter({
  className,
  ...props
}: ResponsiveComboboxFooterProps) {
  return (
    <SelectionCommitFooter
      data-slot="responsive-combobox-footer"
      className={className}
      {...props}
    />
  )
}

export function ResponsiveComboboxApply(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitApply data-slot="responsive-combobox-apply" {...props} />
  )
}

export function ResponsiveComboboxClear(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitClear data-slot="responsive-combobox-clear" {...props} />
  )
}

export function ResponsiveComboboxReset(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitReset data-slot="responsive-combobox-reset" {...props} />
  )
}

export function ResponsiveComboboxCancel(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitCancel data-slot="responsive-combobox-cancel" {...props} />
  )
}
