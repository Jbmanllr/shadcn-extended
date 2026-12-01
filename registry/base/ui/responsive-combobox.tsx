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
} from "@/components/ui/input-group"
import {
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
  ResponsiveOverlayProvider,
  isDevEnvironment,
  mergeRefs,
  useIsomorphicLayoutEffect,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type DrawerSnapPointsConfig,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
} from "@/components/ui/responsive-overlay"
import {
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

export type ResponsiveComboboxDrawerProps = Omit<
  ComponentProps<typeof Drawer>,
  | "open"
  | "defaultOpen"
  | "onOpenChange"
  | "onOpenChangeComplete"
  | "modal"
  | "swipeDirection"
  | "children"
>

export type ResponsiveComboboxSheetProps = Omit<
  ComponentProps<typeof Sheet>,
  | "open"
  | "defaultOpen"
  | "onOpenChange"
  | "onOpenChangeComplete"
  | "modal"
  | "children"
>

export const useComboboxFilter = Combobox.useFilter

export function useComboboxAnchor(): RefObject<HTMLDivElement | null> {
  return useRef<HTMLDivElement | null>(null)
}

interface ComboboxCollectionMeta {
  readonly resolveLabel: (
    value: unknown,
    isEqual?: (a: unknown, b: unknown) => boolean,
  ) => string | undefined
}

const COLLECTION_META = new WeakMap<object, ComboboxCollectionMeta>()

function isItemGroup(
  entry: unknown,
): entry is { readonly items: readonly unknown[] } {
  return (
    typeof entry === "object" &&
    entry !== null &&
    "items" in entry &&
    Array.isArray((entry as { readonly items?: unknown }).items)
  )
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

/**
 * Creates a `@base-ui/react/combobox` item collection while preserving O(1)
 * committed-value label resolution for closed adapted Drawer/Sheet triggers
 * and staged-mode `ResponsiveComboboxValue` readouts.
 */
export function createComboboxItems<Item, Value extends ComboboxPrimitiveValue>(
  data: CreateComboboxItemsData<Item>,
  options: CreateComboboxItemsOptions<Item, Value>,
): ComboboxItemCollection<Item, Value> {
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
  })

  return collection
}

function resolveSingleComboboxLabel(
  value: unknown,
  items: unknown,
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

  if (
    typeof value === "object" &&
    "label" in value &&
    (value as { readonly label?: unknown }).label != null
  ) {
    return String((value as { readonly label: unknown }).label)
  }

  if (Array.isArray(items)) {
    const flat = flattenComboboxItems(items)
    const eq = isItemEqualToValue ?? Object.is
    for (const entry of flat) {
      if (entry == null) {
        continue
      }
      if (typeof entry === "object" && "value" in entry) {
        const entryValue = (entry as { readonly value: unknown }).value
        const targetValue =
          typeof value === "object" && "value" in value
            ? (value as { readonly value: unknown }).value
            : value
        if (eq(entryValue, targetValue)) {
          if (
            "label" in entry &&
            (entry as { readonly label?: unknown }).label != null
          ) {
            return String((entry as { readonly label: unknown }).label)
          }
        }
      }
    }
  }

  if (typeof value === "object" && "value" in value) {
    return String((value as { readonly value: unknown }).value)
  }

  return String(value)
}

function resolveComboboxValueLabel(
  value: unknown,
  items: unknown,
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
          itemToStringLabel,
          isItemEqualToValue,
        ),
      )
      .join(", ")
  }

  return resolveSingleComboboxLabel(
    value,
    items,
    itemToStringLabel,
    isItemEqualToValue,
  )
}

function hasNullComboboxItemLabel(items: unknown): boolean {
  if (!Array.isArray(items)) {
    return false
  }
  for (const entry of flattenComboboxItems(items)) {
    if (
      typeof entry === "object" &&
      entry !== null &&
      "value" in entry &&
      (entry as { readonly value?: unknown }).value == null &&
      "label" in entry &&
      (entry as { readonly label?: unknown }).label != null
    ) {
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

interface ResponsiveComboboxContextValue {
  readonly state: {
    readonly surface: ResponsiveComboboxSurface
    readonly pickerSurface: PickerSurfaceKind
    readonly edge: EdgeDirection | undefined
    readonly open: boolean
    readonly multiple: boolean
    readonly disabled: boolean
    readonly readOnly: boolean
    readonly virtualized: boolean
    readonly inputValue: string
    readonly committedValue: unknown
    readonly committedLabel: string
    readonly isCommittedEmpty: boolean
    readonly titleId: string | null
  }
  readonly actions: {
    readonly clearCommitted: () => void
    readonly clearSearchQuery: () => void
    readonly registerTitle: (id: string) => () => void
    readonly registerInputElement: (
      node: HTMLInputElement | null,
      isInsideContent: boolean,
    ) => void
    readonly registerPopupElement: (node: HTMLDivElement | null) => void
  }
  readonly meta: {
    readonly items: unknown
    readonly itemToStringLabel: ((value: unknown) => string) | undefined
    readonly isItemEqualToValue:
      ((itemValue: unknown, value: unknown) => boolean) | undefined
    readonly initialFocus: PickerInitialFocusFn
    readonly hasInitialFocusTarget: () => boolean
  }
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

  const committedLabel = resolveComboboxValueLabel(
    committedValue,
    items,
    itemToStringLabel as ((value: unknown) => string) | undefined,
    isItemEqualToValue as
      ((itemValue: unknown, value: unknown) => boolean) | undefined,
    isMultiple,
  )
  const isCommittedEmpty = isComboboxValueEmpty(committedValue, isMultiple)

  const inputRef = useRef<HTMLInputElement | null>(null)
  const popupRef = useRef<HTMLDivElement | null>(null)
  const hasContentInputRef = useRef(false)
  const latestChangeDetailsRef = useRef<
    Combobox.Root.ChangeEventDetails | undefined
  >(undefined)
  const selectionOpenChangeRef = useRef<
    | ((nextOpen: boolean, details: SelectionCommitOpenChangeDetails) => void)
    | null
  >(null)

  const [titleIds, setTitleIds] = useState<readonly string[]>([])
  const activeTitleId = titleIds[titleIds.length - 1] ?? null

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

  const uncontrolledInputValueRef = useRef(uncontrolledInputValue)
  const committedLabelRef = useRef(committedLabel)
  const surfaceRef = useRef<ResponsiveComboboxSurface>("combobox")
  const controllerOpenRef = useRef(false)

  const drawerSnapPoints: DrawerSnapPointsConfig | undefined =
    drawerProps !== undefined
      ? {
          snapPoints: drawerProps.snapPoints,
          snapPoint: drawerProps.snapPoint,
          defaultSnapPoint: drawerProps.defaultSnapPoint,
          onSnapPointChange: drawerProps.onSnapPointChange,
          snapToSequentialPoints: drawerProps.snapToSequentialPoints,
        }
      : undefined

  const handleRootOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsiveOverlayChangeEventDetails) => {
      selectionOpenChangeRef.current?.(nextOpen, details)
      onOpenChangeProp?.(nextOpen, details)
      if (details.isCanceled) {
        return
      }
      if (
        nextOpen &&
        !controllerOpenRef.current &&
        surfaceRef.current !== "combobox" &&
        !isInputControlled &&
        uncontrolledInputValueRef.current.length > 0 &&
        uncontrolledInputValueRef.current === committedLabelRef.current
      ) {
        setUncontrolledInputValue("")
      }
    },
    [isInputControlled, onOpenChangeProp],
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
    drawerSnapPoints,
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

  const requestClose = useCallback(() => {
    controller.contextValue.actions.close()
  }, [controller.contextValue.actions])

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
    (node: HTMLInputElement | null, isInsideContent: boolean) => {
      inputRef.current = node
      if (node !== null) {
        hasContentInputRef.current = isInsideContent
      } else if (isInsideContent) {
        hasContentInputRef.current = false
      }
    },
    [],
  )

  const registerPopupElement = useCallback((node: HTMLDivElement | null) => {
    popupRef.current = node
  }, [])

  const registerTitle = useCallback((id: string) => {
    setTitleIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
    return () => {
      setTitleIds((prev) => prev.filter((entry) => entry !== id))
    }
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
    if (!isInputControlled) {
      setUncontrolledInputValue("")
    }
    inputRef.current?.focus()
  }, [isInputControlled])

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

  const handleComboboxOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: Combobox.Root.OpenChangeEventDetails) => {
      controller.onOpenChange(nextOpen, eventDetails)
    },
    [controller],
  )

  const handleAdaptedOverlayOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ResponsiveOverlayChangeEventDetails) => {
      controller.onOpenChange(nextOpen, eventDetails)
    },
    [controller],
  )

  const comboboxContextValue = useMemo<ResponsiveComboboxContextValue>(
    () => ({
      state: {
        surface,
        pickerSurface,
        edge,
        open: controller.open,
        multiple: isMultiple,
        disabled,
        readOnly,
        virtualized,
        inputValue: currentInputValue,
        committedValue,
        committedLabel,
        isCommittedEmpty,
        titleId: activeTitleId,
      },
      actions: {
        clearCommitted,
        clearSearchQuery,
        registerTitle,
        registerInputElement,
        registerPopupElement,
      },
      meta: {
        items,
        itemToStringLabel: itemToStringLabel as
          ((value: unknown) => string) | undefined,
        isItemEqualToValue: isItemEqualToValue as
          ((itemValue: unknown, value: unknown) => boolean) | undefined,
        initialFocus,
        hasInitialFocusTarget,
      },
    }),
    [
      clearCommitted,
      clearSearchQuery,
      committedLabel,
      committedValue,
      controller.open,
      currentInputValue,
      disabled,
      edge,
      hasInitialFocusTarget,
      initialFocus,
      isCommittedEmpty,
      isItemEqualToValue,
      isMultiple,
      itemToStringLabel,
      items,
      pickerSurface,
      readOnly,
      registerInputElement,
      registerPopupElement,
      registerTitle,
      surface,
      activeTitleId,
      virtualized,
    ],
  )

  const comboboxModal = controller.modal === false ? false : true
  const resolvedHighlightItemOnHover = highlightItemOnHoverProp ?? !isCoarse

  const drawerRootProps = drawerProps
    ? (({
        snapPoints: _snapPoints,
        snapPoint: _snapPoint,
        defaultSnapPoint: _defaultSnapPoint,
        onSnapPointChange: _onSnapPointChange,
        snapToSequentialPoints: _snapToSequentialPoints,
        ...rest
      }) => rest)(drawerProps)
    : undefined

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <SelectionCommitProvider value={selectionCommit.contextValue}>
        <ResponsiveComboboxContext value={comboboxContextValue}>
          <Combobox.Root<Value, Multiple, Item>
            {...(rootProps as Combobox.Root.Props<Value, Multiple, Item>)}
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
            onOpenChange={handleComboboxOpenChange}
            onOpenChangeComplete={
              isAdapted ? undefined : handleOpenChangeComplete
            }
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
                {...drawerRootProps}
                open={controller.open}
                onOpenChange={handleAdaptedOverlayOpenChange}
                onOpenChangeComplete={handleOpenChangeComplete}
                modal={controller.modal}
                swipeDirection={
                  "swipeDirection" in controller.resolved
                    ? controller.resolved.swipeDirection
                    : "down"
                }
                {...controller.snapPointsProps}
              >
                {children}
              </Drawer>
            ) : surface === "sheet" ? (
              <Sheet
                {...sheetProps}
                open={controller.open}
                onOpenChange={handleAdaptedOverlayOpenChange}
                onOpenChangeComplete={handleOpenChangeComplete}
                modal={controller.modal}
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
      !hasNullComboboxItemLabel(meta.items)
    ) {
      return <>{placeholder}</>
    }
    return <>{state.committedLabel}</>
  }

  return <Combobox.Value placeholder={placeholder}>{children}</Combobox.Value>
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
  disabled: disabledProp,
  ref,
  ...props
}: ResponsiveComboboxTriggerProps) {
  const { state } = useResponsiveComboboxContext()
  const overlay = useResponsiveOverlay()
  const resolvedDisabled = disabledProp ?? state.disabled
  const attachTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      overlay.actions.setTriggerElement(node)
    },
    [overlay.actions],
  )

  if (state.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergeRefs(attachTriggerRef, ref)}
        data-slot="combobox-trigger"
        disabled={resolvedDisabled}
        className={cn(
          "inline-flex items-center justify-between gap-2 [&_svg:not([class*='size-'])]:size-4",
          className,
        )}
        {...(props as ComponentProps<typeof DrawerTrigger>)}
      >
        {children}
        <ChevronDownIcon
          aria-hidden="true"
          className="pointer-events-none size-4 shrink-0 text-muted-foreground"
        />
      </DrawerTrigger>
    )
  }

  if (state.surface === "sheet") {
    return (
      <SheetTrigger
        ref={mergeRefs(attachTriggerRef, ref)}
        data-slot="combobox-trigger"
        disabled={resolvedDisabled}
        className={cn(
          "inline-flex items-center justify-between gap-2 [&_svg:not([class*='size-'])]:size-4",
          className,
        )}
        {...(props as ComponentProps<typeof SheetTrigger>)}
      >
        {children}
        <ChevronDownIcon
          aria-hidden="true"
          className="pointer-events-none size-4 shrink-0 text-muted-foreground"
        />
      </SheetTrigger>
    )
  }

  return (
    <Combobox.Trigger
      ref={mergeRefs(attachTriggerRef, ref)}
      data-slot="combobox-trigger"
      disabled={resolvedDisabled}
      className={cn(
        "inline-flex items-center justify-between gap-2 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none size-4 shrink-0 text-muted-foreground"
      />
    </Combobox.Trigger>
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
 *   and renders a non-nested `InputGroup` with a trigger `<button>` and a sibling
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
  placeholder,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ref,
  ...props
}: ResponsiveComboboxInputProps) {
  const isInsideContent = useIsInsideComboboxContent()
  const { state, actions } = useResponsiveComboboxContext()
  const overlay = useResponsiveOverlay()
  const resolvedDisabled = disabledProp ?? state.disabled
  const showTrigger = showTriggerProp ?? !isInsideContent

  const attachInputRef = useCallback(
    (node: HTMLInputElement | null) => {
      actions.registerInputElement(node, isInsideContent)
    },
    [actions, isInsideContent],
  )

  const attachAdaptedTriggerRef = useCallback(
    (node: HTMLElement | null) => {
      overlay.actions.setTriggerElement(node)
    },
    [overlay.actions],
  )

  if (isInsideContent) {
    if (state.surface === "combobox") {
      return (
        <InputGroup className={cn("w-auto", className)}>
          <Combobox.Input
            ref={mergeRefs(attachInputRef, ref)}
            data-slot="input-group-control"
            disabled={resolvedDisabled}
            placeholder={placeholder}
            id={id}
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            className="h-8 w-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-2.5 py-1 text-sm outline-none placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50"
            {...props}
          />
          {showClear || showTrigger ? (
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
                  <ChevronDownIcon aria-hidden="true" />
                </InputGroupButton>
              ) : null}
              {showClear ? (
                <Combobox.Clear
                  data-slot="combobox-clear"
                  disabled={resolvedDisabled}
                  render={
                    <InputGroupButton
                      variant="ghost"
                      size="icon-xs"
                      aria-label={clearLabel}
                    />
                  }
                >
                  <XIcon aria-hidden="true" />
                </Combobox.Clear>
              ) : null}
            </InputGroupAddon>
          ) : null}
          {children}
        </InputGroup>
      )
    }

    return (
      <ResponsivePickerHeader
        data-slot="responsive-combobox-input-header"
        className="border-b border-border p-2"
      >
        <InputGroup data-base-ui-swipe-ignore="" className={className}>
          <InputGroupAddon align="inline-start">
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          <Combobox.Input
            ref={mergeRefs(attachInputRef, ref)}
            data-slot="input-group-control"
            data-combobox-input=""
            disabled={resolvedDisabled}
            placeholder={placeholder}
            id={id}
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            className="h-8 w-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-2.5 py-1 text-sm outline-none placeholder:text-muted-foreground any-pointer-coarse:text-base disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50"
            {...props}
          />
          {showClear && state.inputValue.length > 0 ? (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                variant="ghost"
                size="icon-xs"
                aria-label={clearLabel}
                disabled={resolvedDisabled}
                onClick={actions.clearSearchQuery}
              >
                <XIcon aria-hidden="true" />
              </InputGroupButton>
            </InputGroupAddon>
          ) : null}
          {children}
        </InputGroup>
      </ResponsivePickerHeader>
    )
  }

  if (state.surface === "combobox") {
    return (
      <Combobox.InputGroup
        render={<InputGroup className={cn("w-auto", className)} />}
      >
        <Combobox.Input
          ref={mergeRefs(attachInputRef, ref)}
          data-slot="input-group-control"
          disabled={resolvedDisabled}
          placeholder={placeholder}
          id={id}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          className="h-8 w-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-2.5 py-1 text-sm outline-none placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50"
          {...props}
        />
        {showTrigger || showClear ? (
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
                <ChevronDownIcon aria-hidden="true" />
              </InputGroupButton>
            ) : null}
            {showClear ? (
              <Combobox.Clear
                data-slot="combobox-clear"
                disabled={resolvedDisabled}
                render={
                  <InputGroupButton
                    variant="ghost"
                    size="icon-xs"
                    aria-label={clearLabel}
                  />
                }
              >
                <XIcon aria-hidden="true" />
              </Combobox.Clear>
            ) : null}
          </InputGroupAddon>
        ) : null}
        {children}
      </Combobox.InputGroup>
    )
  }

  // Pattern A adapted page trigger on Drawer/Sheet: non-nested sibling button + clear.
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

  const adaptedTriggerButton = (
    <button
      type="button"
      id={id}
      disabled={resolvedDisabled}
      data-slot="input-group-control"
      data-placeholder={state.isCommittedEmpty ? "" : undefined}
      {...(adaptedTriggerAriaLabel !== undefined
        ? { "aria-label": adaptedTriggerAriaLabel }
        : {})}
      {...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {})}
      className="flex h-full min-w-0 flex-1 items-center gap-2 truncate bg-transparent px-2.5 text-left text-sm outline-none disabled:cursor-not-allowed data-placeholder:text-muted-foreground"
    >
      <span className="min-w-0 flex-1 truncate">{displayText}</span>
      {showTrigger && !showAdaptedClear ? (
        <ChevronDownIcon
          aria-hidden="true"
          className="ml-auto size-4 shrink-0 text-muted-foreground"
        />
      ) : null}
    </button>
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
            disabled={resolvedDisabled}
            onClick={actions.clearCommitted}
          >
            <XIcon aria-hidden="true" />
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

  const attachSearchRef = useCallback(
    (node: HTMLInputElement | null) => {
      actions.registerInputElement(node, true)
    },
    [actions],
  )

  if (state.surface === "combobox") {
    return null
  }

  const resolvedDisabled = disabledProp ?? state.disabled

  return (
    <ResponsivePickerHeader
      data-slot="responsive-combobox-search-header"
      className="border-b border-border p-2"
    >
      <InputGroup data-base-ui-swipe-ignore="">
        <InputGroupAddon align="inline-start">
          <SearchIcon aria-hidden="true" />
        </InputGroupAddon>
        <Combobox.Input
          ref={mergeRefs(attachSearchRef, ref)}
          data-slot="input-group-control"
          data-combobox-search=""
          disabled={resolvedDisabled}
          placeholder={placeholder}
          className={cn(
            "h-8 w-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-2.5 py-1 text-sm outline-none placeholder:text-muted-foreground any-pointer-coarse:text-base disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
          {...props}
        />
        {state.inputValue.length > 0 ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              variant="ghost"
              size="icon-xs"
              aria-label={clearLabel}
              disabled={resolvedDisabled}
              onClick={actions.clearSearchQuery}
            >
              <XIcon aria-hidden="true" />
            </InputGroupButton>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
    </ResponsivePickerHeader>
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
        ref={mergeRefs(actions.registerPopupElement, ref)}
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
        ref={mergeRefs(actions.registerPopupElement, ref)}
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
          ref={mergeRefs(actions.registerPopupElement, ref)}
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
            "group/combobox-content relative flex max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) min-w-(--anchor-width) origin-(--transform-origin) flex-col overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 *:data-[slot=input-group]:m-1 *:data-[slot=input-group]:mb-0 *:data-[slot=input-group]:h-8 *:data-[slot=input-group]:border-input/30 *:data-[slot=input-group]:bg-input/30 *:data-[slot=input-group]:shadow-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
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
      <SheetHeader
        data-slot="responsive-combobox-header"
        className={cn("shrink-0 pb-2", className)}
        {...props}
      />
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
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId

  useIsomorphicLayoutEffect(
    () => actions.registerTitle(resolvedId),
    [actions, resolvedId],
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
        isAdapted &&
          "touch-auto group-data-[surface=drawer]/picker-frame:group-data-[edge=bottom]/picker-frame:group-[:not(:has([data-picker-zone=footer]))]/picker-frame:pb-[max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))] group-data-[surface=sheet]/picker-frame:group-[:not(:has([data-picker-zone=footer]))]/picker-frame:pb-[env(safe-area-inset-bottom,0px)]",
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
        <CheckIcon aria-hidden="true" className="pointer-events-none" />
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

  if (state.surface === "combobox" && !isInsideContent) {
    return (
      <Combobox.InputGroup className="w-full">
        <Combobox.Chips
          ref={ref}
          data-slot="combobox-chips"
          data-scope="page"
          className={cn(
            "flex min-h-8 flex-wrap items-center gap-1 rounded-lg border border-input bg-transparent bg-clip-padding px-2.5 py-1 text-sm transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-3 has-aria-invalid:ring-destructive/20 has-data-[slot=combobox-chip]:px-1 dark:bg-input/30 dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40",
            className,
          )}
          {...props}
        />
      </Combobox.InputGroup>
    )
  }

  return (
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
  removeLabel = "Remove",
  ref,
  ...props
}: ResponsiveComboboxChipProps) {
  const { state } = useResponsiveComboboxContext()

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
          tabIndex={state.surface === "combobox" ? undefined : 0}
          aria-label={removeLabel}
          render={<Button variant="ghost" size="icon-xs" />}
          className="-ml-0.5 min-h-7 min-w-7 opacity-60 hover:opacity-100"
          data-slot="combobox-chip-remove"
        >
          <XIcon aria-hidden="true" className="pointer-events-none" />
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
 *   `<DrawerTrigger>` / `<SheetTrigger>` `<button>` (zero `nested-interactive`).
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
  const { state, actions } = useResponsiveComboboxContext()
  const overlay = useResponsiveOverlay()
  const resolvedDisabled = disabledProp ?? state.disabled

  const attachChipsInputRef = useCallback(
    (node: HTMLInputElement | null) => {
      actions.registerInputElement(node, isInsideContent)
    },
    [actions, isInsideContent],
  )

  const attachChipsTriggerRef = useCallback(
    (node: HTMLElement | null) => {
      overlay.actions.setTriggerElement(node)
    },
    [overlay.actions],
  )

  if (state.surface === "combobox" || isInsideContent) {
    return (
      <Combobox.Input
        ref={mergeRefs(attachChipsInputRef, ref)}
        data-slot="combobox-chip-input"
        placeholder={placeholder}
        disabled={resolvedDisabled}
        id={id}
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
  const adaptedButton = (
    <button
      type="button"
      id={id}
      disabled={resolvedDisabled}
      data-slot="combobox-chip-trigger"
      {...(ariaLabel !== undefined
        ? { "aria-label": ariaLabel }
        : visibleLabel.length === 0 && ariaLabelledBy === undefined
          ? { "aria-label": triggerText }
          : {})}
      {...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {})}
      className={cn(
        "min-h-7 min-w-16 flex-1 truncate bg-transparent px-1 text-left text-sm text-muted-foreground outline-none disabled:cursor-not-allowed",
        className,
      )}
    >
      {visibleLabel}
    </button>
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
