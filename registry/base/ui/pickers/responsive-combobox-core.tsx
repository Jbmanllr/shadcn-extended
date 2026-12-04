"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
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
import { ChevronDownIcon, SearchIcon, XIcon } from "lucide-react"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveOverlayProvider,
  createOverlayChangeEventDetails,
  isOpenTriggerKey,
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
  flattenLabeledItems,
  hasLabelProp,
  hasValueProp,
  useTouchSafeInitialFocus,
  type PickerInitialFocusFn,
  type PickerSurfaceKind,
} from "@/components/ui/responsive-picker-frame"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  SelectionCommitProvider,
  createSelectionEquality,
  useSelectionCommit,
  useSelectionCommitContext,
  useSelectionCommitOpenChangeBridge,
  type SelectionCommitInput,
  type SelectionCommitOpenChangeDetails,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import { useInputCapability } from "@/hooks/use-input-capability"
import {
  normalizeSurfaceKind,
  warnDevOnce,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResponsiveInput,
  type ResponsiveModalProp,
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

const SEARCH_ICON = <SearchIcon aria-hidden="true" />
export const X_ICON = (
  <XIcon aria-hidden="true" className="pointer-events-none" />
)

export function createBlockedTriggerHandlers<
  TClickEvent extends { preventDefault: () => void },
  TKeyDownEvent extends { key: string; preventDefault: () => void },
>(
  isBlocked: boolean,
  onClick?: ((event: TClickEvent) => void) | undefined,
  onKeyDown?: ((event: TKeyDownEvent) => void) | undefined,
) {
  return {
    onClick: (event: TClickEvent) => {
      onClick?.(event)
      if (isBlocked) {
        event.preventDefault()
      }
    },
    onKeyDown: (event: TKeyDownEvent) => {
      onKeyDown?.(event)
      if (isBlocked && isOpenTriggerKey(event.key)) {
        event.preventDefault()
      }
    },
  }
}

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
        for (const item of flattenLabeledItems(data)) {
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
  for (const entry of flattenLabeledItems(items)) {
    if (hasValueProp(entry) && entry.value == null && hasLabelProp(entry)) {
      return true
    }
  }
  return false
}

const EMPTY_VALUES: readonly never[] = Object.freeze([])
const warnedComboboxKeys = new Set<string>()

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

interface ResponsiveComboboxStaticValue {
  readonly surface: ResponsiveComboboxSurface
  readonly pickerSurface: PickerSurfaceKind
  readonly edge: EdgeDirection | undefined
  readonly multiple: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly virtualized: boolean
  readonly rootId: string | undefined
  readonly registerTitle: (id?: string) => () => void
  readonly registerInputElement: (
    node: HTMLInputElement | null,
  ) => (() => void) | undefined
}

const ResponsiveComboboxStaticContext =
  createContext<ResponsiveComboboxStaticValue | null>(null)

export function useResponsiveComboboxStatic(): ResponsiveComboboxStaticValue {
  const context = use(ResponsiveComboboxStaticContext)
  if (context === null) {
    throw new Error(
      "ResponsiveCombobox sub-components must be used within <ResponsiveCombobox>.",
    )
  }
  return context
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
  readonly responsive?:
    ResponsiveInput<ResponsiveComboboxSurface, TBreakpoint> | undefined
  readonly value?: ComboboxInputValue<Value, Multiple> | undefined
  readonly defaultValue?: ComboboxInputValue<Value, Multiple> | undefined
  readonly resetValue?: ComboboxInputValue<Value, Multiple> | undefined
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
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveOverlayChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  /** Per-Surface modal configuration. Defaults to `{ combobox: false, drawer: true, sheet: true }`. */
  readonly modal?: ResponsiveModalProp<ResponsiveComboboxSurface> | undefined
  readonly drawerProps?: ResponsiveComboboxDrawerProps | undefined
  readonly sheetProps?: ResponsiveComboboxSheetProps | undefined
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
  resetValue: resetValueProp,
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
  form,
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
  const normalizedControlledValue = isValueControlled
    ? normalizeComboboxValue(valueProp, isMultiple)
    : undefined
  const normalizedDefaultValue = useMemo(
    () =>
      defaultValueProp !== undefined
        ? normalizeComboboxValue(defaultValueProp, isMultiple)
        : undefined,
    [defaultValueProp, isMultiple],
  )
  const normalizedResetValue = useMemo(
    () =>
      resetValueProp !== undefined
        ? normalizeComboboxValue(resetValueProp, isMultiple)
        : undefined,
    [isMultiple, resetValueProp],
  )
  const initialDefaultValueRef = useRef<unknown>(
    normalizedDefaultValue ?? emptyValue,
  )
  const defaultInputValueRef = useRef(defaultInputValue)

  const itemsIndex = useMemo(() => buildComboboxItemsIndex(items), [items])
  const hasNullItemLabel = useMemo(
    () => hasNullComboboxItemLabel(items, itemsIndex),
    [items, itemsIndex],
  )

  const inputRef = useRef<HTMLInputElement | null>(null)
  const mountedInputsRef = useRef<Set<HTMLInputElement>>(new Set())
  const popupRef = useRef<HTMLDivElement | null>(null)
  const latestChangeDetailsRef = useRef<
    Combobox.Root.ChangeEventDetails | undefined
  >(undefined)

  const { titleId: activeTitleId, registerTitle } = useTitleRegistry()

  const isInputControlled = inputValueProp !== undefined
  const [uncontrolledInputValue, setUncontrolledInputValue] = useState<string>(
    () => {
      if (defaultInputValue !== undefined) {
        return String(defaultInputValue)
      }
      const initialCommittedValue = isValueControlled
        ? normalizedControlledValue
        : (normalizedDefaultValue ?? emptyValue)
      if (!isMultiple && initialCommittedValue !== null) {
        return resolveComboboxValueLabel(
          initialCommittedValue,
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

  const currentInputValueRef = useRef(currentInputValue)
  const committedLabelRef = useRef("")
  const surfaceRef = useRef<ResponsiveComboboxSurface>("combobox")
  const controllerOpenRef = useRef(false)

  const { onOverlayOpenChange, bindCommitOpenChange } =
    useSelectionCommitOpenChangeBridge<ResponsiveOverlayChangeEventDetails>({
      onOpenChange: onOpenChangeProp,
      preventOpen: disabled || readOnly,
      onAfterOpenChange: (nextOpen) => {
        const wasOpen = controllerOpenRef.current
        controllerOpenRef.current = nextOpen
        if (
          nextOpen &&
          !wasOpen &&
          surfaceRef.current !== "combobox" &&
          !isInputControlled &&
          currentInputValueRef.current.length > 0 &&
          currentInputValueRef.current === committedLabelRef.current
        ) {
          currentInputValueRef.current = ""
          setUncontrolledInputValue("")
        }
      },
    })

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
    onOpenChange: onOverlayOpenChange,
    modal,
    defaultModal: DEFAULT_COMBOBOX_MODAL,
    drawerSnapPoints: drawerProps,
    componentName: "ResponsiveCombobox",
    actionsRef: actionsRefProp,
  })

  const surface: ResponsiveComboboxSurface = controller.resolved.surface
  const isAdapted = surface !== "combobox"
  const pickerSurface = normalizeSurfaceKind(surface)
  const edge: EdgeDirection | undefined =
    "edge" in controller.resolved ? controller.resolved.edge : undefined

  const isEqual = useMemo(
    () =>
      createSelectionEquality<unknown>(
        isMultiple,
        isItemEqualToValue as ((x: unknown, y: unknown) => boolean) | undefined,
      ),
    [isItemEqualToValue, isMultiple],
  )

  const isEmpty = useCallback(
    (candidate: unknown): boolean =>
      isComboboxValueEmpty(candidate, isMultiple),
    [isMultiple],
  )

  const notifyCommittedValueChange = useCallback(
    (next: unknown) => {
      const normalized = normalizeComboboxValue(next, isMultiple)
      const details = latestChangeDetailsRef.current
      latestChangeDetailsRef.current = undefined
      onValueChangeProp?.(
        normalized as ComboboxOutputValue<Value, Multiple>,
        details,
      )
    },
    [isMultiple, onValueChangeProp],
  )

  const requestClose = controller.contextValue.actions.close

  const handleSelectionCancel = useCallback(
    (draft: unknown, details?: SelectionCommitOpenChangeDetails) => {
      latestChangeDetailsRef.current = undefined
      onCancel?.(draft as ComboboxOutputValue<Value, Multiple>, details)
    },
    [onCancel],
  )

  const selectionCommit = useSelectionCommit<unknown>({
    value: normalizedControlledValue,
    defaultValue: normalizedDefaultValue,
    resetValue: normalizedResetValue,
    isControlled: isValueControlled,
    emptyValue,
    onValueChange: notifyCommittedValueChange,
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
  })

  const committedValue = selectionCommit.state.committedValue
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

  useIsomorphicLayoutEffect(() => {
    bindCommitOpenChange(selectionCommit.handleOpenChange)
    currentInputValueRef.current = currentInputValue
    committedLabelRef.current = committedLabel
    surfaceRef.current = surface
    controllerOpenRef.current = controller.open
  }, [
    bindCommitOpenChange,
    committedLabel,
    controller.open,
    currentInputValue,
    selectionCommit.handleOpenChange,
    surface,
  ])

  // Passive native HTML <form> reset handling across all 3 Surfaces.
  const handleNativeFormReset = useEffectEvent(() => {
    latestChangeDetailsRef.current = undefined
    if (isValueControlled) {
      selectionCommit.actions.discard()
    } else {
      selectionCommit.setCommittedValue(initialDefaultValueRef.current)
    }
    if (!isInputControlled) {
      const resetTargetValue = isValueControlled
        ? committedValue
        : initialDefaultValueRef.current
      const nextInput =
        !isValueControlled && defaultInputValueRef.current !== undefined
          ? String(defaultInputValueRef.current)
          : surfaceRef.current === "combobox" &&
              !isMultiple &&
              resetTargetValue !== null
            ? resolveComboboxValueLabel(
                resetTargetValue,
                items,
                itemsIndex,
                itemToStringLabel as ((value: unknown) => string) | undefined,
                isItemEqualToValue as
                  ((itemValue: unknown, value: unknown) => boolean) | undefined,
                false,
              )
            : ""
      currentInputValueRef.current = nextInput
      setUncontrolledInputValue(nextInput)
      if (inputRef.current !== null && inputRef.current.value !== nextInput) {
        inputRef.current.value = nextInput
      }
    } else if (
      inputRef.current !== null &&
      inputRef.current.value !== currentInputValueRef.current
    ) {
      inputRef.current.value = currentInputValueRef.current
    }
  })

  useEffect(() => {
    let targetForm: HTMLFormElement | null = null
    if (form !== undefined) {
      const byId = document.getElementById(form)
      if (byId instanceof HTMLFormElement) {
        targetForm = byId
      }
    } else {
      const inputEl = inputRef.current
      const triggerEl = controller.contextValue.meta.triggerRef.current
      targetForm = inputEl?.form ?? triggerEl?.closest("form") ?? null
    }
    if (targetForm === null) {
      return
    }
    let active = true
    const pendingTimers = new Set<ReturnType<typeof setTimeout>>()
    const handleReset = (event: Event) => {
      const timerId = setTimeout(() => {
        pendingTimers.delete(timerId)
        if (!active || event.defaultPrevented) {
          return
        }
        handleNativeFormReset()
      }, 0)
      pendingTimers.add(timerId)
    }
    targetForm.addEventListener("reset", handleReset, { passive: true })
    return () => {
      active = false
      for (const timerId of pendingTimers) {
        clearTimeout(timerId)
      }
      pendingTimers.clear()
      targetForm.removeEventListener("reset", handleReset)
    }
  }, [controller.contextValue.meta.triggerRef, form, surface])

  const initialFocus = useTouchSafeInitialFocus(inputRef, popupRef)

  const hasInitialFocusTarget = useCallback(() => inputRef.current !== null, [])

  const registerInputElement = useCallback(
    (node: HTMLInputElement | null): (() => void) | undefined => {
      if (node === null) {
        return undefined
      }
      mountedInputsRef.current.add(node)
      inputRef.current = node

      if (mountedInputsRef.current.size > 1) {
        warnDevOnce(
          warnedComboboxKeys,
          "duplicate-input",
          "[shadcn-extended] ResponsiveCombobox: Multiple <Combobox.Input> elements are mounted simultaneously. Keep only one active input (for example, avoid mounting <ResponsiveComboboxChipsInput /> inside <ResponsiveComboboxContent> alongside <ResponsiveComboboxSearch />).",
        )
      }

      return () => {
        mountedInputsRef.current.delete(node)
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

  const { actions: selectionCommitActions, setCommittedValue } = selectionCommit

  const clearCommitted = useCallback(() => {
    if (disabled || readOnly) {
      return
    }
    latestChangeDetailsRef.current = undefined
    selectionCommitActions.discard()
    setCommittedValue(emptyValue)
    notifyCommittedValueChange(emptyValue)
    if (currentInputValueRef.current.length > 0) {
      const details = createOverlayChangeEventDetails({ reason: "input-clear" })
      onInputValueChangeProp?.("", details)
      if (!details.isCanceled && !isInputControlled) {
        currentInputValueRef.current = ""
        setUncontrolledInputValue("")
      }
    }
  }, [
    disabled,
    emptyValue,
    isInputControlled,
    notifyCommittedValueChange,
    onInputValueChangeProp,
    readOnly,
    selectionCommitActions,
    setCommittedValue,
  ])

  const clearSearchQuery = useCallback(() => {
    if (disabled) {
      return
    }
    const details = createOverlayChangeEventDetails({ reason: "input-clear" })
    onInputValueChangeProp?.("", details)
    if (!details.isCanceled && !isInputControlled) {
      currentInputValueRef.current = ""
      setUncontrolledInputValue("")
    }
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
        const normalized = normalizeComboboxValue(next, isMultiple)
        setCommittedValue(normalized)
        notifyCommittedValueChange(normalized)
        return
      }
      selectionCommitActions.select(next)
    },
    [
      disabled,
      isMultiple,
      notifyCommittedValueChange,
      readOnly,
      selectionCommitActions,
      setCommittedValue,
    ],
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
      onInputValueChangeProp?.(nextQuery, eventDetails)
      if (!eventDetails.isCanceled && !isInputControlled) {
        currentInputValueRef.current = nextQuery
        setUncontrolledInputValue(nextQuery)
      }
    },
    [isInputControlled, onInputValueChangeProp],
  )

  const handleOpenChangeComplete = useCallback(
    (nextOpen: boolean) => {
      if (
        !nextOpen &&
        !controllerOpenRef.current &&
        surfaceRef.current !== "combobox" &&
        currentInputValueRef.current.length > 0
      ) {
        const details = createOverlayChangeEventDetails({
          reason: "input-clear",
        })
        onInputValueChangeProp?.("", details)
        if (!details.isCanceled && !isInputControlled) {
          currentInputValueRef.current = ""
          setUncontrolledInputValue("")
        }
      }
      onOpenChangeCompleteProp?.(nextOpen)
    },
    [isInputControlled, onInputValueChangeProp, onOpenChangeCompleteProp],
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

  const comboboxStatic = useMemo<ResponsiveComboboxStaticValue>(
    () => ({
      surface,
      pickerSurface,
      edge,
      multiple: isMultiple,
      disabled,
      readOnly,
      virtualized,
      rootId,
      registerTitle,
      registerInputElement,
    }),
    [
      disabled,
      edge,
      isMultiple,
      pickerSurface,
      readOnly,
      registerInputElement,
      registerTitle,
      rootId,
      surface,
      virtualized,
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
        <ResponsiveComboboxStaticContext value={comboboxStatic}>
          <ResponsiveComboboxContext value={comboboxContextValue}>
            <Combobox.Root<Value, Multiple, Item>
              {...(rootProps as Combobox.Root.Props<Value, Multiple, Item>)}
              id={rootId}
              form={form}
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
              {surface === "combobox" ? (
                children
              ) : (
                <ResponsiveAdaptedOverlayRoot
                  surface={surface}
                  open={controller.open}
                  modal={controller.modal}
                  swipeDirection={
                    "swipeDirection" in controller.resolved
                      ? controller.resolved.swipeDirection
                      : "down"
                  }
                  showSwipeHandle={drawerProps?.showSwipeHandle}
                  drawerDisablePointerDismissal={
                    drawerProps?.disablePointerDismissal
                  }
                  sheetDisablePointerDismissal={
                    sheetProps?.disablePointerDismissal
                  }
                  onOpenChange={controller.onOpenChange}
                  onOpenChangeComplete={handleOpenChangeComplete}
                  actionsRef={controller.actionsRef}
                  snapPointsProps={controller.snapPointsProps}
                >
                  {children}
                </ResponsiveAdaptedOverlayRoot>
              )}
            </Combobox.Root>
          </ResponsiveComboboxContext>
        </ResponsiveComboboxStaticContext>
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

export interface ResponsiveComboboxTriggerProps extends Omit<
  Combobox.Trigger.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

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
  const staticState = useResponsiveComboboxStatic()
  const overlay = useResponsiveOverlay()
  const { setTriggerElement } = overlay.actions
  const resolvedId = idProp ?? staticState.rootId
  const resolvedDisabled = disabledProp ?? staticState.disabled
  const isReadOnly = staticState.readOnly
  const isBlocked = resolvedDisabled || isReadOnly

  const mergedRef = useMergedRefs<HTMLButtonElement>(setTriggerElement, ref)
  const blockedHandlers = createBlockedTriggerHandlers(
    isBlocked,
    onClick,
    onKeyDown,
  )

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

  if (staticState.surface !== "combobox") {
    return (
      <ResponsiveAdaptedOverlayTrigger
        surface={staticState.surface}
        edge={staticState.edge}
        ref={mergedRef}
        id={resolvedId}
        data-slot="combobox-trigger"
        disabled={resolvedDisabled}
        data-readonly={isReadOnly ? "" : undefined}
        onClick={blockedHandlers.onClick}
        onKeyDown={blockedHandlers.onKeyDown}
        className={sharedClassName}
        {...(props as Omit<
          ComponentProps<typeof ResponsiveAdaptedOverlayTrigger>,
          | "surface"
          | "edge"
          | "ref"
          | "id"
          | "disabled"
          | "onClick"
          | "onKeyDown"
          | "className"
        >)}
      >
        {triggerContent}
      </ResponsiveAdaptedOverlayTrigger>
    )
  }

  return (
    <Combobox.Trigger
      ref={mergedRef}
      id={resolvedId}
      data-slot="combobox-trigger"
      disabled={resolvedDisabled}
      data-readonly={isReadOnly ? "" : undefined}
      onClick={blockedHandlers.onClick}
      onKeyDown={blockedHandlers.onKeyDown}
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
