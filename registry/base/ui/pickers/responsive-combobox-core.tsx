"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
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
import {
  PickerCommittedFormProxy,
  PickerFieldBoundary,
  computeCommittedProxyValue,
  usePickerFormField,
  type PickerFieldContextValue,
} from "@/components/ui/picker-form-field"
import {
  ResponsiveAdaptedOverlayRoot,
  ResponsiveOverlayProvider,
  createOverlayChangeEventDetails,
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useResponsiveOverlayController,
  useTitleRegistry,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayControllerResult,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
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
  useSelectionCommitOpenChangeBridge,
  type SelectionCommitInput,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type StagedDismissPolicy,
  type UseSelectionCommitResult,
} from "@/components/ui/selection-commit"
import { useInputCapability } from "@/hooks/use-input-capability"
import {
  flattenLabeledItems,
  hasLabelProp,
  hasValueProp,
  isReadonlyArray,
  serializeCommittedPickerValues,
} from "@/lib/picker-value-utils"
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

/**
 * Guards `<Combobox.Input>` against CJK IME composition interruptions
 * (`isComposing || keyCode === 229`) on navigation, deletion, submit, and
 * dismissal keys (preventing premature chip deletion on `Backspace` and overlay
 * dismissal on `Escape` while composing).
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
    if (event.key === "Escape") {
      onEscapeKeyDown?.(event)
    }
    userOnKeyDown?.(event)
  }
}

function isImeComposingEvent(event: unknown): boolean {
  if (typeof event !== "object" || event === null) {
    return false
  }
  const candidate = event as {
    readonly isComposing?: unknown
    readonly keyCode?: unknown
  }
  return candidate.isComposing === true || candidate.keyCode === 229
}

const NOOP = () => {}

interface UncontrolledInputEditState {
  readonly active: boolean
  readonly value: string
}

const INACTIVE_INPUT_EDIT: UncontrolledInputEditState = Object.freeze({
  active: false,
  value: "",
})

const EMPTY_ACTIVE_INPUT_EDIT: UncontrolledInputEditState = Object.freeze({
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

  return collection as ResponsiveComboboxItemCollection<Item, Value>
}

function buildComboboxItemsIndex(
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
    return isReadonlyArray(raw) ? raw : EMPTY_VALUES
  }
  return raw === undefined ? null : raw
}

function isComboboxValueEmpty(value: unknown, multiple: boolean): boolean {
  if (multiple) {
    return !isReadonlyArray(value) || value.length === 0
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
  readonly multiple: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly virtualized: boolean
}

interface ResponsiveComboboxCommittedValue {
  readonly committedValue: unknown
  readonly committedLabel: string
  readonly isCommittedEmpty: boolean
}

interface ResponsiveComboboxActions {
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

interface ResponsiveComboboxMeta {
  readonly rootId: string | undefined
  readonly fieldAriaInvalid: ComponentProps<"input">["aria-invalid"]
  readonly fieldAriaLabelledBy: string | undefined
  readonly fieldAriaDescribedBy: string | undefined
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
  readonly commitMode: SelectionCommitMode
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly virtualized: boolean
  readonly rootId: string | undefined
  readonly fieldAriaInvalid: ComponentProps<"button">["aria-invalid"]
  readonly fieldAriaLabelledBy: string | undefined
  readonly fieldAriaDescribedBy: string | undefined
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

const ResponsiveComboboxTitleIdContext = createContext<string | null>(null)

export function useResponsiveComboboxTitleId(): string | null {
  return use(ResponsiveComboboxTitleIdContext)
}

const ResponsiveComboboxHasInputContext = createContext<boolean>(false)

export function useResponsiveComboboxHasInput(): boolean {
  return use(ResponsiveComboboxHasInputContext)
}

const ResponsiveComboboxCommittedContext =
  createContext<ResponsiveComboboxCommittedValue | null>(null)

export function useResponsiveComboboxCommitted(): ResponsiveComboboxCommittedValue {
  const context = use(ResponsiveComboboxCommittedContext)
  if (context === null) {
    throw new Error(
      "ResponsiveCombobox sub-components must be used within <ResponsiveCombobox>.",
    )
  }
  return context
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
  Value = unknown,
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
  Value = unknown,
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
  name,
  form,
  autoComplete,
  inputRef: inputRefProp,
  required = false,
  inputValue: inputValueProp,
  defaultInputValue,
  onInputValueChange: onInputValueChangeProp,
  items,
  itemToStringLabel,
  itemToStringValue,
  isItemEqualToValue,
  highlightItemOnHover: highlightItemOnHoverProp,
  virtualized = false,
  disabled = false,
  readOnly = false,
  children,
  ...rootProps
}: ResponsiveComboboxProps<Value, Multiple, Item, TBreakpoint>) {
  const isMultiple = multiple === true
  const erasedItemToStringLabel = itemToStringLabel as
    ((value: unknown) => string) | undefined
  const erasedItemToStringValue = itemToStringValue as
    ((value: unknown) => string) | undefined
  const erasedIsItemEqualToValue = isItemEqualToValue as
    ((itemValue: unknown, value: unknown) => boolean) | undefined
  const inputCapability = useInputCapability()
  const isCoarse = inputCapability === "coarse"

  const emptyValue: unknown = isMultiple ? EMPTY_VALUES : null
  const isValueControlled = valueProp !== undefined
  const normalizedControlledValue = isValueControlled
    ? normalizeComboboxValue(valueProp, isMultiple)
    : undefined
  const normalizedDefaultValue =
    defaultValueProp !== undefined
      ? normalizeComboboxValue(defaultValueProp, isMultiple)
      : undefined
  const normalizedResetValue =
    resetValueProp !== undefined
      ? normalizeComboboxValue(resetValueProp, isMultiple)
      : undefined
  const initialDefaultValueRef = useRef<unknown>(
    normalizedDefaultValue ?? emptyValue,
  )
  const defaultInputValueRef = useRef(defaultInputValue)

  const itemsIndex = useMemo(() => buildComboboxItemsIndex(items), [items])
  const hasNullItemLabel = hasNullComboboxItemLabel(items, itemsIndex)

  const inputRef = useRef<HTMLInputElement | null>(null)
  const pageInputRef = useRef<HTMLInputElement | null>(null)
  const triggerNodeRef = useRef<HTMLElement | null>(null)
  const mountedInputsRef = useRef<Map<HTMLInputElement, boolean>>(new Map())
  const mountedPageTriggersRef = useRef<Set<HTMLElement>>(new Set())
  const popupRef = useRef<HTMLDivElement | null>(null)
  const latestChangeDetailsRef = useRef<
    Combobox.Root.ChangeEventDetails | undefined
  >(undefined)
  const fieldDisabledRef = useRef(false)
  const refreshFormTargetRef = useRef<() => void>(NOOP)

  const { titleId: activeTitleId, registerTitle } = useTitleRegistry()

  const isInputControlled = inputValueProp !== undefined
  const [uncontrolledEdit, setUncontrolledEdit] =
    useState<UncontrolledInputEditState>(() =>
      defaultInputValue !== undefined
        ? { active: true, value: String(defaultInputValue) }
        : INACTIVE_INPUT_EDIT,
    )

  const currentInputValueRef = useRef("")
  const surfaceRef = useRef<ResponsiveComboboxSurface>("combobox")
  const isInputInsideContentRef = useRef(false)
  const controllerOpenRef = useRef(Boolean(openProp ?? defaultOpen))
  const isOpenControlledRef = useRef(openProp !== undefined)
  const isInputControlledRef = useRef(isInputControlled)
  const uncontrolledEditActiveRef = useRef(uncontrolledEdit.active)

  const { onOverlayOpenChange, bindCommitOpenChange } =
    useSelectionCommitOpenChangeBridge<ResponsiveOverlayChangeEventDetails>({
      onOpenChange: onOpenChangeProp,
      preventOpen: disabled || readOnly,
      onAfterOpenChange: (nextOpen) => {
        if (!isOpenControlledRef.current) {
          controllerOpenRef.current = nextOpen
        }
        if (
          nextOpen &&
          !isInputControlledRef.current &&
          isInputInsideContentRef.current &&
          surfaceRef.current === "combobox" &&
          !isMultiple
        ) {
          currentInputValueRef.current = ""
          setUncontrolledEdit(EMPTY_ACTIVE_INPUT_EDIT)
        }
      },
    })

  const handleGuardedOverlayOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsiveOverlayChangeEventDetails) => {
      if (nextOpen && fieldDisabledRef.current) {
        details.cancel()
        return
      }
      if (
        !nextOpen &&
        details.reason === "escape-key" &&
        isImeComposingEvent(details.event)
      ) {
        details.cancel()
        return
      }
      onOverlayOpenChange(nextOpen, details)
    },
    [onOverlayOpenChange],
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
    onOpenChange: handleGuardedOverlayOpenChange,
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
      createSelectionEquality<unknown>(isMultiple, erasedIsItemEqualToValue),
    [erasedIsItemEqualToValue, isMultiple],
  )

  const isEmpty = useCallback(
    (candidate: unknown): boolean =>
      isComboboxValueEmpty(candidate, isMultiple),
    [isMultiple],
  )

  const notifyCommittedValueChange = useCallback(
    (next: unknown): boolean => {
      const normalized = normalizeComboboxValue(next, isMultiple)
      const cloned = isReadonlyArray(normalized) ? [...normalized] : normalized
      const details = latestChangeDetailsRef.current
      latestChangeDetailsRef.current = undefined
      onValueChangeProp?.(
        cloned as ComboboxOutputValue<Value, Multiple>,
        details,
      )
      const allowed = details?.isCanceled !== true
      if (
        allowed &&
        !isInputControlled &&
        surfaceRef.current === "combobox" &&
        !isMultiple &&
        !isInputInsideContentRef.current
      ) {
        setUncontrolledEdit(INACTIVE_INPUT_EDIT)
      }
      return allowed
    },
    [isInputControlled, isMultiple, onValueChangeProp],
  )

  const requestClose = controller.contextValue.actions.close

  const handleSelectionCancel = useCallback(
    (draft: unknown, details?: SelectionCommitOpenChangeDetails) => {
      latestChangeDetailsRef.current = undefined
      const cloned = isReadonlyArray(draft) ? [...draft] : draft
      onCancel?.(cloned as ComboboxOutputValue<Value, Multiple>, details)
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
    open: controller.open,
    isOpenControlled: openProp !== undefined,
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
        erasedItemToStringLabel,
        erasedIsItemEqualToValue,
        isMultiple,
      ),
    [
      committedValue,
      erasedIsItemEqualToValue,
      erasedItemToStringLabel,
      isMultiple,
      items,
      itemsIndex,
    ],
  )
  const isCommittedEmpty = isComboboxValueEmpty(committedValue, isMultiple)

  // Render-time edit-state resets on closed Surface swap or external closed value change (zero extra effects).
  const [prevSurface, setPrevSurface] =
    useState<ResponsiveComboboxSurface>(surface)
  if (prevSurface !== surface) {
    setPrevSurface(surface)
    if (uncontrolledEdit.active && !controller.open) {
      setUncontrolledEdit(INACTIVE_INPUT_EDIT)
    }
  }

  const [prevCommittedValue, setPrevCommittedValue] =
    useState<unknown>(committedValue)
  if (!isEqual(prevCommittedValue, committedValue)) {
    setPrevCommittedValue(committedValue)
    if (
      uncontrolledEdit.active &&
      !controller.open &&
      !isAdapted &&
      !isMultiple
    ) {
      setUncontrolledEdit(INACTIVE_INPUT_EDIT)
    }
  }

  const idleInputValue = !isAdapted && !isMultiple ? committedLabel : ""
  const effectiveInputValue = isInputControlled
    ? String(inputValueProp ?? "")
    : uncontrolledEdit.active
      ? uncontrolledEdit.value
      : idleInputValue
  const hasInputValue = effectiveInputValue.length > 0

  const ownsCommittedFormProxy =
    isAdapted || selectionCommit.state.mode === "staged"

  const serializedCommittedValues = useMemo<readonly string[]>(
    () =>
      serializeCommittedPickerValues(
        committedValue,
        isMultiple,
        erasedItemToStringValue,
      ),
    [committedValue, erasedItemToStringValue, isMultiple],
  )

  const proxyInputValue = computeCommittedProxyValue(
    serializedCommittedValues,
    isMultiple,
  )
  const { actions: selectionCommitActions, setCommittedValue } = selectionCommit

  useIsomorphicLayoutEffect(() => {
    bindCommitOpenChange(selectionCommit.handleOpenChange)
    currentInputValueRef.current = effectiveInputValue
    surfaceRef.current = surface
    controllerOpenRef.current = controller.open
    isOpenControlledRef.current = openProp !== undefined
    isInputControlledRef.current = isInputControlled
    uncontrolledEditActiveRef.current = uncontrolledEdit.active
  }, [
    bindCommitOpenChange,
    controller.open,
    effectiveInputValue,
    isInputControlled,
    openProp,
    selectionCommit.handleOpenChange,
    surface,
    uncontrolledEdit.active,
  ])

  const handleNativeFormReset = () => {
    latestChangeDetailsRef.current = undefined
    if (isValueControlled) {
      selectionCommitActions.discard()
    } else {
      setCommittedValue(initialDefaultValueRef.current)
    }
    const isPatternAPageSingle =
      surface === "combobox" && !isMultiple && !isInputInsideContentRef.current
    if (!isInputControlled) {
      const resetTargetValue = isValueControlled
        ? committedValue
        : initialDefaultValueRef.current
      const useDefaultInput =
        !isValueControlled &&
        defaultInputValueRef.current !== undefined &&
        isPatternAPageSingle
      const nextEdit = useDefaultInput
        ? { active: true, value: String(defaultInputValueRef.current) }
        : isInputInsideContentRef.current && controllerOpenRef.current
          ? EMPTY_ACTIVE_INPUT_EDIT
          : INACTIVE_INPUT_EDIT
      const nextInput = useDefaultInput
        ? String(defaultInputValueRef.current)
        : isPatternAPageSingle && resetTargetValue !== null
          ? resolveComboboxValueLabel(
              resetTargetValue,
              items,
              itemsIndex,
              erasedItemToStringLabel,
              erasedIsItemEqualToValue,
              false,
            )
          : ""
      currentInputValueRef.current = nextInput
      setUncontrolledEdit(nextEdit)
      if (inputRef.current !== null && inputRef.current.value !== nextInput) {
        inputRef.current.value = nextInput
      }
    } else if (
      inputRef.current !== null &&
      inputRef.current.value !== currentInputValueRef.current
    ) {
      inputRef.current.value = currentInputValueRef.current
    }
  }

  const getResetProxyValue = (): string => {
    if (isValueControlled) {
      return proxyInputValue
    }
    return computeCommittedProxyValue(
      serializeCommittedPickerValues(
        initialDefaultValueRef.current,
        isMultiple,
        erasedItemToStringValue,
      ),
      isMultiple,
    )
  }

  const initialFocus = useTouchSafeInitialFocus(inputRef, popupRef)

  const hasInitialFocusTarget = useCallback(() => inputRef.current !== null, [])

  const syncMountedInputScope = useCallback(() => {
    let hasPage = false
    let hasContent = false
    let lastPageInput: HTMLInputElement | null = null
    for (const [el, inside] of mountedInputsRef.current) {
      if (inside) {
        hasContent = true
      } else {
        hasPage = true
        lastPageInput = el
      }
    }
    pageInputRef.current = lastPageInput
    isInputInsideContentRef.current =
      !hasPage && (hasContent || mountedPageTriggersRef.current.size > 0)
    refreshFormTargetRef.current()
  }, [])

  const registerInputElement = useCallback(
    (
      node: HTMLInputElement | null,
      isInsideContentArg = false,
    ): (() => void) | undefined => {
      if (node === null) {
        return undefined
      }
      mountedInputsRef.current.set(node, isInsideContentArg)
      inputRef.current = node
      syncMountedInputScope()

      if (
        isInsideContentArg &&
        !isInputControlledRef.current &&
        surfaceRef.current === "combobox" &&
        !isMultiple &&
        currentInputValueRef.current.length > 0 &&
        !uncontrolledEditActiveRef.current
      ) {
        currentInputValueRef.current = ""
        setUncontrolledEdit(EMPTY_ACTIVE_INPUT_EDIT)
      }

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
          for (const candidate of mountedInputsRef.current.keys()) {
            fallback = candidate
          }
          inputRef.current = fallback
        }
        syncMountedInputScope()
      }
    },
    [isMultiple, syncMountedInputScope],
  )

  const registerTriggerElement = useCallback(
    (
      node: HTMLElement | null,
      isPageTriggerArg = false,
    ): (() => void) | undefined => {
      if (node === null) {
        return undefined
      }
      triggerNodeRef.current = node
      if (isPageTriggerArg) {
        mountedPageTriggersRef.current.add(node)
        syncMountedInputScope()
      } else {
        refreshFormTargetRef.current()
      }
      return () => {
        if (triggerNodeRef.current === node) {
          triggerNodeRef.current = null
        }
        if (isPageTriggerArg) {
          mountedPageTriggersRef.current.delete(node)
          syncMountedInputScope()
        } else {
          refreshFormTargetRef.current()
        }
      }
    },
    [syncMountedInputScope],
  )

  const registerPopupElement = useCallback((node: HTMLDivElement | null) => {
    popupRef.current = node
  }, [])

  const clearCommitted = useCallback(() => {
    if (disabled || fieldDisabledRef.current || readOnly) {
      return
    }
    const clearDetails = createOverlayChangeEventDetails({
      reason: "clear-press",
    }) as unknown as Combobox.Root.ChangeEventDetails
    latestChangeDetailsRef.current = clearDetails
    let allowed: boolean
    try {
      allowed = notifyCommittedValueChange(emptyValue)
    } finally {
      latestChangeDetailsRef.current = undefined
    }
    if (!allowed) {
      return
    }
    selectionCommitActions.discard()
    setCommittedValue(emptyValue)
    if (currentInputValueRef.current.length > 0) {
      const details = createOverlayChangeEventDetails({ reason: "input-clear" })
      onInputValueChangeProp?.("", details)
      if (!details.isCanceled && !isInputControlled) {
        currentInputValueRef.current = ""
        setUncontrolledEdit(INACTIVE_INPUT_EDIT)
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
    if (disabled || fieldDisabledRef.current) {
      return
    }
    const details = createOverlayChangeEventDetails({ reason: "input-clear" })
    onInputValueChangeProp?.("", details)
    if (!details.isCanceled && !isInputControlled) {
      currentInputValueRef.current = ""
      setUncontrolledEdit(EMPTY_ACTIVE_INPUT_EDIT)
    }
    inputRef.current?.focus()
  }, [disabled, isInputControlled, onInputValueChangeProp])

  const handleClosedMultiEscape = useCallback<
    NonNullable<Combobox.Input.Props["onKeyDown"]>
  >(
    (event) => {
      if (
        !isMultiple ||
        controllerOpenRef.current ||
        surfaceRef.current !== "combobox"
      ) {
        return
      }
      // Owner Decision A3: prevent Base UI's closed-input Escape handler from
      // calling setSelectedValue([]) and wiping committed chips.
      event.preventBaseUIHandler()
      if (disabled || fieldDisabledRef.current || readOnly) {
        return
      }
      const hasTypedText =
        event.currentTarget.value.length > 0 ||
        currentInputValueRef.current.length > 0
      if (!hasTypedText) {
        return
      }
      const details = createOverlayChangeEventDetails({
        reason: "escape-key",
        event: event.nativeEvent,
      })
      onInputValueChangeProp?.("", details)
      if (!details.isCanceled && !isInputControlled) {
        currentInputValueRef.current = ""
        setUncontrolledEdit(INACTIVE_INPUT_EDIT)
      }
      if (!details.isPropagationAllowed) {
        event.stopPropagation()
      }
    },
    [disabled, isInputControlled, isMultiple, onInputValueChangeProp, readOnly],
  )

  const handleComboboxValueChange = (
    next: unknown,
    eventDetails: Combobox.Root.ChangeEventDetails,
  ) => {
    if (disabled || fieldDisabledRef.current || readOnly) {
      return
    }
    latestChangeDetailsRef.current = eventDetails
    try {
      // Closed page interactions (e.g. closed ChipRemove or page showClear on
      // Drawer/Sheet) update the committed value immediately without opening
      // the overlay or stranding an invisible Staged Draft, honoring cancel().
      if (
        !controllerOpenRef.current &&
        (eventDetails.reason === "chip-remove-press" ||
          eventDetails.reason === "clear-press")
      ) {
        const normalized = normalizeComboboxValue(next, isMultiple)
        const allowed = notifyCommittedValueChange(normalized)
        if (!allowed) {
          return
        }
        setCommittedValue(normalized)
        if (!isInputControlled) {
          setUncontrolledEdit(INACTIVE_INPUT_EDIT)
        }
        return
      }
      selectionCommitActions.select(next)
    } finally {
      latestChangeDetailsRef.current = undefined
    }
  }

  const handleInputValueChange = (
    nextQuery: string,
    eventDetails: Combobox.Root.ChangeEventDetails,
  ) => {
    // On adapted Drawer/Sheet, defer automatic close-time input clears until
    // after exit completes (`handleOpenChangeComplete(false)`) so exit
    // animations don't flash unfiltered lists and ignored controlled closes
    // never wipe the active query.
    if (
      surfaceRef.current !== "combobox" &&
      eventDetails.reason === "input-clear" &&
      !eventDetails.isItemPress
    ) {
      return
    }
    onInputValueChangeProp?.(nextQuery, eventDetails)
    if (!eventDetails.isCanceled && !isInputControlled) {
      currentInputValueRef.current = nextQuery
      if (
        eventDetails.reason === "item-press" &&
        selectionCommit.state.mode === "immediate" &&
        !isMultiple
      ) {
        setUncontrolledEdit(
          isInputInsideContentRef.current
            ? EMPTY_ACTIVE_INPUT_EDIT
            : INACTIVE_INPUT_EDIT,
        )
        return
      }
      if (
        eventDetails.reason === "clear-press" ||
        eventDetails.reason === "input-clear"
      ) {
        setUncontrolledEdit(
          isInputInsideContentRef.current
            ? EMPTY_ACTIVE_INPUT_EDIT
            : INACTIVE_INPUT_EDIT,
        )
        return
      }
      if (
        !controllerOpenRef.current &&
        surfaceRef.current === "combobox" &&
        !isMultiple &&
        !isInputInsideContentRef.current &&
        nextQuery === committedLabel
      ) {
        setUncontrolledEdit(INACTIVE_INPUT_EDIT)
        return
      }
      setUncontrolledEdit({ active: true, value: nextQuery })
    }
  }

  const handleOpenChangeComplete = (nextOpen: boolean) => {
    if (!nextOpen && !controllerOpenRef.current) {
      if (
        surfaceRef.current !== "combobox" &&
        currentInputValueRef.current.length > 0
      ) {
        const details = createOverlayChangeEventDetails({
          reason: "input-clear",
        })
        onInputValueChangeProp?.("", details)
        if (!details.isCanceled && !isInputControlled) {
          currentInputValueRef.current = ""
          setUncontrolledEdit(INACTIVE_INPUT_EDIT)
        }
      } else if (!isInputControlled) {
        setUncontrolledEdit(INACTIVE_INPUT_EDIT)
      }
    }
    onOpenChangeCompleteProp?.(nextOpen)
  }

  const focusVisibleControl = () => {
    ;(
      pageInputRef.current ??
      triggerNodeRef.current ??
      controller.contextValue.meta.triggerRef.current
    )?.focus()
  }

  const handleProxyInvalid = () => {
    if (!controllerOpenRef.current) {
      focusVisibleControl()
    }
  }

  const comboboxModal = toBooleanModal(controller.modal)
  const resolvedHighlightItemOnHover = highlightItemOnHoverProp ?? !isCoarse

  return (
    <PickerFieldBoundary
      active={ownsCommittedFormProxy}
      id={rootId}
      name={name}
      disabled={disabled}
      value={proxyInputValue}
    >
      {(fieldContext) => (
        <ResponsiveComboboxSurfaceTree<Value, Multiple, Item>
          fieldContext={fieldContext}
          fieldDisabledRef={fieldDisabledRef}
          refreshFormTargetRef={refreshFormTargetRef}
          controller={controller}
          selectionCommit={selectionCommit}
          activeTitleId={activeTitleId}
          surface={surface}
          isAdapted={isAdapted}
          pickerSurface={pickerSurface}
          edge={edge}
          isMultiple={isMultiple}
          multiple={multiple}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          virtualized={virtualized}
          hasInputValue={hasInputValue}
          committedValue={committedValue}
          committedLabel={committedLabel}
          isCommittedEmpty={isCommittedEmpty}
          ownsCommittedFormProxy={ownsCommittedFormProxy}
          serializedCommittedValues={serializedCommittedValues}
          proxyInputValue={proxyInputValue}
          rootId={rootId}
          name={name}
          form={form}
          autoComplete={autoComplete}
          inputRefProp={inputRefProp}
          items={items}
          hasNullItemLabel={hasNullItemLabel}
          itemToStringLabel={itemToStringLabel}
          itemToStringValue={itemToStringValue}
          isItemEqualToValue={isItemEqualToValue}
          erasedItemToStringLabel={erasedItemToStringLabel}
          erasedIsItemEqualToValue={erasedIsItemEqualToValue}
          comboboxModal={comboboxModal}
          resolvedHighlightItemOnHover={resolvedHighlightItemOnHover}
          effectiveInputValue={effectiveInputValue}
          drawerProps={drawerProps}
          sheetProps={sheetProps}
          rootProps={rootProps}
          pageInputRef={pageInputRef}
          triggerNodeRef={triggerNodeRef}
          initialFocus={initialFocus}
          hasInitialFocusTarget={hasInitialFocusTarget}
          clearCommitted={clearCommitted}
          clearSearchQuery={clearSearchQuery}
          handleClosedMultiEscape={handleClosedMultiEscape}
          registerTitle={registerTitle}
          registerInputElement={registerInputElement}
          registerTriggerElement={registerTriggerElement}
          registerPopupElement={registerPopupElement}
          handleComboboxValueChange={handleComboboxValueChange}
          handleInputValueChange={handleInputValueChange}
          handleOpenChangeComplete={handleOpenChangeComplete}
          handleNativeFormReset={handleNativeFormReset}
          getResetProxyValue={getResetProxyValue}
          handleProxyInvalid={handleProxyInvalid}
          focusVisibleControl={focusVisibleControl}
        >
          {children}
        </ResponsiveComboboxSurfaceTree>
      )}
    </PickerFieldBoundary>
  )
}

interface ResponsiveComboboxSurfaceTreeProps<
  Value,
  Multiple extends boolean | undefined,
  Item,
> {
  readonly fieldContext: PickerFieldContextValue
  readonly fieldDisabledRef: RefObject<boolean>
  readonly refreshFormTargetRef: RefObject<() => void>
  readonly controller: ResponsiveOverlayControllerResult<
    ResponsiveComboboxSurface,
    ResponsiveOverlayChangeEventDetails,
    unknown
  >
  readonly selectionCommit: UseSelectionCommitResult<unknown>
  readonly activeTitleId: string | null
  readonly surface: ResponsiveComboboxSurface
  readonly isAdapted: boolean
  readonly pickerSurface: PickerSurfaceKind
  readonly edge: EdgeDirection | undefined
  readonly isMultiple: boolean
  readonly multiple: Multiple | undefined
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly virtualized: boolean
  readonly hasInputValue: boolean
  readonly committedValue: unknown
  readonly committedLabel: string
  readonly isCommittedEmpty: boolean
  readonly ownsCommittedFormProxy: boolean
  readonly serializedCommittedValues: readonly string[]
  readonly proxyInputValue: string
  readonly rootId: string | undefined
  readonly name: string | undefined
  readonly form: string | undefined
  readonly autoComplete: string | undefined
  readonly inputRefProp: Ref<HTMLInputElement> | undefined
  readonly items: Combobox.Root.Props<Value, Multiple, Item>["items"]
  readonly hasNullItemLabel: boolean
  readonly itemToStringLabel: Combobox.Root.Props<
    Value,
    Multiple,
    Item
  >["itemToStringLabel"]
  readonly itemToStringValue: Combobox.Root.Props<
    Value,
    Multiple,
    Item
  >["itemToStringValue"]
  readonly isItemEqualToValue: Combobox.Root.Props<
    Value,
    Multiple,
    Item
  >["isItemEqualToValue"]
  readonly erasedItemToStringLabel: ((value: unknown) => string) | undefined
  readonly erasedIsItemEqualToValue:
    ((itemValue: unknown, value: unknown) => boolean) | undefined
  readonly comboboxModal: boolean
  readonly resolvedHighlightItemOnHover: boolean
  readonly effectiveInputValue: string
  readonly drawerProps: ResponsiveComboboxDrawerProps | undefined
  readonly sheetProps: ResponsiveComboboxSheetProps | undefined
  readonly rootProps: Omit<
    ResponsiveComboboxProps<Value, Multiple, Item, string>,
    | "responsive"
    | "multiple"
    | "value"
    | "defaultValue"
    | "resetValue"
    | "onValueChange"
    | "commitMode"
    | "dismissPolicy"
    | "onCancel"
    | "onDirtyDismissAttempt"
    | "open"
    | "defaultOpen"
    | "onOpenChange"
    | "onOpenChangeComplete"
    | "modal"
    | "drawerProps"
    | "sheetProps"
    | "actionsRef"
    | "id"
    | "name"
    | "form"
    | "autoComplete"
    | "inputRef"
    | "required"
    | "inputValue"
    | "defaultInputValue"
    | "onInputValueChange"
    | "items"
    | "itemToStringLabel"
    | "itemToStringValue"
    | "isItemEqualToValue"
    | "highlightItemOnHover"
    | "virtualized"
    | "disabled"
    | "readOnly"
    | "children"
  >
  readonly pageInputRef: RefObject<HTMLInputElement | null>
  readonly triggerNodeRef: RefObject<HTMLElement | null>
  readonly initialFocus: PickerInitialFocusFn
  readonly hasInitialFocusTarget: () => boolean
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
  readonly handleComboboxValueChange: (
    next: unknown,
    eventDetails: Combobox.Root.ChangeEventDetails,
  ) => void
  readonly handleInputValueChange: (
    nextQuery: string,
    eventDetails: Combobox.Root.ChangeEventDetails,
  ) => void
  readonly handleOpenChangeComplete: (nextOpen: boolean) => void
  readonly handleNativeFormReset: () => void
  readonly getResetProxyValue: () => string
  readonly handleProxyInvalid: () => void
  readonly focusVisibleControl: () => void
  readonly children: ReactNode
}

function ResponsiveComboboxSurfaceTree<
  Value,
  Multiple extends boolean | undefined,
  Item,
>({
  fieldContext,
  fieldDisabledRef,
  refreshFormTargetRef,
  controller,
  selectionCommit,
  activeTitleId,
  surface,
  isAdapted,
  pickerSurface,
  edge,
  isMultiple,
  multiple,
  disabled,
  readOnly,
  required,
  virtualized,
  hasInputValue,
  committedValue,
  committedLabel,
  isCommittedEmpty,
  ownsCommittedFormProxy,
  serializedCommittedValues,
  proxyInputValue,
  rootId,
  name,
  form,
  autoComplete,
  inputRefProp,
  items,
  hasNullItemLabel,
  itemToStringLabel,
  itemToStringValue,
  isItemEqualToValue,
  erasedItemToStringLabel,
  erasedIsItemEqualToValue,
  comboboxModal,
  resolvedHighlightItemOnHover,
  effectiveInputValue,
  drawerProps,
  sheetProps,
  rootProps,
  pageInputRef,
  triggerNodeRef,
  initialFocus,
  hasInitialFocusTarget,
  clearCommitted,
  clearSearchQuery,
  handleClosedMultiEscape,
  registerTitle,
  registerInputElement,
  registerTriggerElement,
  registerPopupElement,
  handleComboboxValueChange,
  handleInputValueChange,
  handleOpenChangeComplete,
  handleNativeFormReset,
  getResetProxyValue,
  handleProxyInvalid,
  focusVisibleControl,
  children,
}: ResponsiveComboboxSurfaceTreeProps<Value, Multiple, Item>) {
  const effectiveDisabled = disabled || fieldContext.disabled
  const effectiveId = rootId ?? fieldContext.controlId

  const resolveFallbackElement = () =>
    pageInputRef.current ??
    triggerNodeRef.current ??
    controller.contextValue.meta.triggerRef.current

  const formField = usePickerFormField({
    form,
    onFormReset: handleNativeFormReset,
    getResetProxyValue,
    resolveFallbackElement,
  })

  useIsomorphicLayoutEffect(() => {
    fieldDisabledRef.current = fieldContext.disabled
    refreshFormTargetRef.current = formField.refreshFormTarget
  }, [
    fieldContext.disabled,
    fieldDisabledRef,
    formField.refreshFormTarget,
    refreshFormTargetRef,
  ])

  useEffect(() => {
    formField.refreshFormTarget()
  }, [form, formField, ownsCommittedFormProxy, surface])

  const comboboxState = useMemo<ResponsiveComboboxState>(
    () => ({
      surface,
      pickerSurface,
      edge,
      multiple: isMultiple,
      disabled: effectiveDisabled,
      readOnly,
      required,
      virtualized,
    }),
    [
      edge,
      effectiveDisabled,
      isMultiple,
      pickerSurface,
      readOnly,
      required,
      surface,
      virtualized,
    ],
  )

  const comboboxCommitted = useMemo<ResponsiveComboboxCommittedValue>(
    () => ({
      committedValue,
      committedLabel,
      isCommittedEmpty,
    }),
    [committedLabel, committedValue, isCommittedEmpty],
  )

  const comboboxActions = useMemo<ResponsiveComboboxActions>(
    () => ({
      clearCommitted,
      clearSearchQuery,
      handleClosedMultiEscape,
      registerTitle,
      registerInputElement,
      registerTriggerElement,
      registerPopupElement,
    }),
    [
      clearCommitted,
      clearSearchQuery,
      handleClosedMultiEscape,
      registerInputElement,
      registerPopupElement,
      registerTitle,
      registerTriggerElement,
    ],
  )

  const comboboxMeta = useMemo<ResponsiveComboboxMeta>(
    () => ({
      rootId: effectiveId,
      fieldAriaInvalid: fieldContext.ariaInvalid,
      fieldAriaLabelledBy: fieldContext.ariaLabelledBy,
      fieldAriaDescribedBy: fieldContext.ariaDescribedBy,
      form,
      ownsCommittedFormProxy,
      items,
      hasNullItemLabel,
      itemToStringLabel: erasedItemToStringLabel,
      isItemEqualToValue: erasedIsItemEqualToValue,
      initialFocus,
      hasInitialFocusTarget,
    }),
    [
      effectiveId,
      erasedIsItemEqualToValue,
      erasedItemToStringLabel,
      fieldContext.ariaDescribedBy,
      fieldContext.ariaInvalid,
      fieldContext.ariaLabelledBy,
      form,
      hasInitialFocusTarget,
      hasNullItemLabel,
      initialFocus,
      items,
      ownsCommittedFormProxy,
    ],
  )

  const comboboxStatic = useMemo<ResponsiveComboboxStaticValue>(
    () => ({
      surface,
      pickerSurface,
      edge,
      multiple: isMultiple,
      commitMode: selectionCommit.state.mode,
      disabled: effectiveDisabled,
      readOnly,
      required,
      virtualized,
      rootId: effectiveId,
      fieldAriaInvalid: fieldContext.ariaInvalid,
      fieldAriaLabelledBy: fieldContext.ariaLabelledBy,
      fieldAriaDescribedBy: fieldContext.ariaDescribedBy,
      registerTitle,
      registerInputElement,
      registerTriggerElement,
    }),
    [
      edge,
      effectiveDisabled,
      effectiveId,
      fieldContext.ariaDescribedBy,
      fieldContext.ariaInvalid,
      fieldContext.ariaLabelledBy,
      isMultiple,
      pickerSurface,
      readOnly,
      registerInputElement,
      registerTitle,
      registerTriggerElement,
      required,
      selectionCommit.state.mode,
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

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <SelectionCommitProvider value={selectionCommit.contextValue}>
        <ResponsiveComboboxStaticContext value={comboboxStatic}>
          <ResponsiveComboboxTitleIdContext value={activeTitleId}>
            <ResponsiveComboboxHasInputContext value={hasInputValue}>
              <ResponsiveComboboxCommittedContext value={comboboxCommitted}>
                <ResponsiveComboboxContext value={comboboxContextValue}>
                  <Combobox.Root<Value, Multiple, Item>
                    {...rootProps}
                    id={effectiveId}
                    name={ownsCommittedFormProxy ? undefined : name}
                    form={ownsCommittedFormProxy ? "" : form}
                    autoComplete={
                      ownsCommittedFormProxy ? undefined : autoComplete
                    }
                    inputRef={ownsCommittedFormProxy ? undefined : inputRefProp}
                    required={ownsCommittedFormProxy ? false : required}
                    inline={isAdapted}
                    multiple={multiple}
                    items={items}
                    itemToStringLabel={itemToStringLabel}
                    itemToStringValue={itemToStringValue}
                    isItemEqualToValue={isItemEqualToValue}
                    virtualized={virtualized}
                    disabled={effectiveDisabled}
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
                    onValueChange={handleComboboxValueChange}
                    inputValue={effectiveInputValue}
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
                  {ownsCommittedFormProxy ? (
                    <PickerCommittedFormProxy
                      controller={formField}
                      name={name}
                      form={form}
                      autoComplete={autoComplete}
                      multiple={isMultiple}
                      values={serializedCommittedValues}
                      validationValue={proxyInputValue}
                      disabled={effectiveDisabled}
                      readOnly={readOnly}
                      required={required}
                      inputRef={inputRefProp}
                      onInvalid={handleProxyInvalid}
                      onFocus={focusVisibleControl}
                    />
                  ) : null}
                </ResponsiveComboboxContext>
              </ResponsiveComboboxCommittedContext>
            </ResponsiveComboboxHasInputContext>
          </ResponsiveComboboxTitleIdContext>
        </ResponsiveComboboxStaticContext>
      </SelectionCommitProvider>
    </ResponsiveOverlayProvider>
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
