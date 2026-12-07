"use client"

import {
  createContext,
  createElement,
  Fragment,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { Select as SelectPrimitive } from "@base-ui/react/select"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  PickerCommittedFormProxy,
  PickerFieldBoundary,
  computeCommittedProxyValue,
  usePickerFormField,
  type PickerFieldContextValue,
} from "@/components/ui/picker-form-field"
import {
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveOverlayProvider,
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayControllerResult,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import { Select, SelectTrigger, SelectValue } from "@/components/ui/select"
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
import {
  createBlockedTriggerHandlers,
  flattenLabeledItems,
  hasLabelProp,
  hasValueProp,
  isPickerOpenTriggerKey,
  isReadonlyArray,
  serializeCommittedPickerValues,
  serializePickerValue,
  stringifyPickerValue,
} from "@/lib/picker-value-utils"
import {
  isDevEnvironment,
  warnDevOnce,
  type Breakpoint,
  type DrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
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

const RESPONSIVE_SELECT_DEFAULT_MODAL: Readonly<
  Record<ResponsiveSelectSurface, OverlayModalMode>
> = Object.freeze({
  select: true,
  drawer: true,
  sheet: true,
})

const EMPTY_MULTI_VALUE: readonly never[] = Object.freeze([])
const NOOP = () => {}
const warnedSelectLabelKeys = new Set<string>()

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

const MISSING_SELECT_LABEL_WARNING =
  "[shadcn-extended] ResponsiveSelectValue: Received a primitive value without `items`, `itemToStringLabel`, or `children`. Pass `items` (Record or `{ value, label }[]`), `itemToStringLabel`, or `children` so closed and SSR triggers render human-readable labels deterministically without DOM registration."

function normalizeSelectValue<Value>(
  raw: Value | readonly Value[] | null | undefined,
  multiple: boolean,
): Value | readonly Value[] | null {
  return raw ?? (multiple ? EMPTY_MULTI_VALUE : null)
}

function stringifySelectLabel<Value = unknown>(
  item: Value | null | undefined,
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
  return serializePickerValue(item)
}

function isPrimitiveValue(value: unknown): boolean {
  return (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  )
}

function hasSelectValue<Value = unknown>(
  value: Value | readonly Value[] | null | undefined,
  multiple: boolean | undefined,
  itemToStringValue?: ((itemValue: Value) => string) | undefined,
  hasEmptyStringItemLabel?: boolean | undefined,
): boolean {
  if (value == null) {
    return false
  }
  if (multiple && isReadonlyArray(value)) {
    return value.length > 0
  }
  if (stringifyPickerValue(value as Value, itemToStringValue) !== "") {
    return true
  }
  return hasEmptyStringItemLabel === true
}

function hasEmptyStringSelectItemLabel(
  items: ResponsiveSelectItems | undefined,
  itemsIndex?: ReadonlyMap<unknown, ReactNode> | undefined,
): boolean {
  if (itemsIndex !== undefined) {
    return itemsIndex.has("")
  }
  if (items == null) {
    return false
  }
  if (!isReadonlyArray(items)) {
    return Object.hasOwn(items, "") && items[""] != null
  }
  const flat = flattenLabeledItems(items)
  for (const item of flat) {
    if (item != null && item.value === "" && item.label != null) {
      return true
    }
  }
  return false
}

function hasNullSelectItemLabel(
  items: ResponsiveSelectItems | undefined,
  itemsIndex?: ReadonlyMap<unknown, ReactNode> | undefined,
): boolean {
  if (itemsIndex !== undefined) {
    return itemsIndex.has(null) || itemsIndex.has(undefined)
  }
  if (items == null) {
    return false
  }
  if (!isReadonlyArray(items)) {
    return Object.hasOwn(items, "null") && items.null != null
  }
  const flat = flattenLabeledItems(items)
  for (const item of flat) {
    if (item != null && item.value == null && item.label != null) {
      return true
    }
  }
  return false
}

/**
 * Pre-indexes flat or grouped `items` in `O(N)` into a `Map<value, label>` for
 * `O(1)` single-value lookups (`O(K)` for `K` selected values in `multiple`
 * mode). Returns `undefined` when `items` is absent or a plain `Record` (which
 * already supports `O(1)` `Object.hasOwn` lookups).
 */
export function buildSelectItemsIndex(
  items: ResponsiveSelectItems | undefined,
): ReadonlyMap<unknown, ReactNode> | undefined {
  if (!isReadonlyArray(items)) {
    return undefined
  }
  const map = new Map<unknown, ReactNode>()
  const flat = flattenLabeledItems(items)
  for (const item of flat) {
    if (item != null && item.label != null && !map.has(item.value)) {
      map.set(item.value, item.label)
    }
  }
  return map
}

function shouldWarnMissingSelectLabelSource<Value = unknown>(options: {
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
  if (options.multiple && isReadonlyArray(options.value)) {
    return options.value.some(isPrimitiveValue)
  }
  return isPrimitiveValue(options.value)
}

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
  itemValue: Value | null | undefined,
  items: ResponsiveSelectItems | undefined,
  itemsIndex: ReadonlyMap<unknown, ReactNode> | undefined,
  itemToStringLabel: ((v: Value) => string) | undefined,
  itemToStringValue: ((v: Value) => string) | undefined,
  isItemEqualToValue: ((a: Value, b: Value) => boolean) | undefined,
): ReactNode {
  if (itemToStringLabel !== undefined && itemValue != null) {
    return itemToStringLabel(itemValue)
  }

  if (hasLabelProp(itemValue)) {
    return itemValue.label
  }

  if (items !== undefined && !isReadonlyArray(items)) {
    const key =
      itemValue == null
        ? String(itemValue)
        : itemToStringValue !== undefined
          ? itemToStringValue(itemValue)
          : hasValueProp(itemValue)
            ? String(itemValue.value)
            : String(itemValue)
    if (Object.hasOwn(items, key)) {
      const label = items[key]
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
    if (
      isItemEqualToValue !== undefined &&
      itemValue != null &&
      isReadonlyArray(items)
    ) {
      const flat = flattenLabeledItems(items)
      for (const candidate of flat) {
        if (
          candidate != null &&
          candidate.label != null &&
          candidate.value != null &&
          isItemEqualToValue(candidate.value as Value, itemValue)
        ) {
          return candidate.label
        }
      }
    }
  }

  return stringifySelectLabel(itemValue, itemToStringLabel)
}

/**
 * Stateless label resolver mirroring Base UI `Select.Value`'s exact 7-tier
 * precedence without DOM registration or `keepMounted`:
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

  if (typeof children === "function") {
    return children(value)
  }

  if (children != null) {
    return children
  }

  const hasSelected = hasSelectValue(
    value,
    multiple,
    itemToStringValue,
    hasEmptyStringSelectItemLabel(items, itemsIndex),
  )
  if (
    !hasSelected &&
    placeholder != null &&
    (multiple || !hasNullSelectItemLabel(items, itemsIndex))
  ) {
    return placeholder
  }

  if (isReadonlyArray(value)) {
    if (value.length === 0) {
      return ""
    }
    const effectiveIndex = itemsIndex ?? buildSelectItemsIndex(items)
    const resolved = value.map((entry) =>
      resolveSingleSelectLabel(
        entry,
        items,
        effectiveIndex,
        itemToStringLabel,
        itemToStringValue,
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
      nodes.push(createElement(Fragment, { key: i }, resolved[i]))
    }
    return nodes
  }

  return resolveSingleSelectLabel(
    value,
    items,
    itemsIndex,
    itemToStringLabel,
    itemToStringValue,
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
  readonly resetValue: Value | readonly Value[] | null
  readonly mode: SelectionCommitMode
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly canClear: boolean
  readonly canReset: boolean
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
  readonly discard: () => void
  readonly cancel: () => void
  readonly close: () => boolean | void
}

export interface ResponsiveSelectMeta<Value = unknown> {
  readonly rootId: string | undefined
  readonly rootAriaInvalid: ComponentProps<"button">["aria-invalid"]
  readonly fieldAriaLabelledBy: string | undefined
  readonly fieldAriaDescribedBy: string | undefined
  readonly listboxId: string
  readonly items: ResponsiveSelectItems | undefined
  readonly itemsIndex: ReadonlyMap<unknown, ReactNode> | undefined
  readonly hasNullItemLabel: boolean
  readonly hasEmptyStringItemLabel: boolean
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

export interface ResponsiveSelectStructureValue<Value = unknown> {
  readonly surface: ResponsiveSelectSurface
  readonly edge: EdgeDirection | undefined
  readonly multiple: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly meta: ResponsiveSelectMeta<Value>
}

const SELECT_CONTEXT_ERROR =
  "useResponsiveSelect must be used within a ResponsiveSelect."

const ResponsiveSelectContext =
  createContext<ResponsiveSelectContextValue | null>(null)

const ResponsiveSelectStructureContext =
  createContext<ResponsiveSelectStructureValue | null>(null)

const ResponsiveSelectCommittedValueContext = createContext<unknown>(undefined)
const ResponsiveSelectOpenContext = createContext<boolean>(false)

export function useResponsiveSelect<
  Value = unknown,
>(): ResponsiveSelectContextValue<Value> {
  const ctx = use(ResponsiveSelectContext)
  if (ctx === null) {
    throw new Error(SELECT_CONTEXT_ERROR)
  }
  return ctx as ResponsiveSelectContextValue<Value>
}

export function useResponsiveSelectStructure<
  Value = unknown,
>(): ResponsiveSelectStructureValue<Value> {
  const ctx = use(ResponsiveSelectStructureContext)
  if (ctx === null) {
    throw new Error(SELECT_CONTEXT_ERROR)
  }
  return ctx as ResponsiveSelectStructureValue<Value>
}

function useResponsiveSelectCommittedValue(): unknown {
  return use(ResponsiveSelectCommittedValueContext)
}

function useResponsiveSelectOpen(): boolean {
  return use(ResponsiveSelectOpenContext)
}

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
  readonly resetValue?: SelectInputValue<Value, Multiple> | null | undefined
  /**
   * Called with the committed selection value. Intentionally omits Base UI's
   * `Select.Root.ChangeEventDetails` second argument (ADR-0005 / ADR-0008),
   * because staged commits happen via `ResponsiveSelectApply` and adapted
   * Drawer/Sheet selections run on the dedicated WAI-ARIA listbox rather than
   * `Select.Root`.
   */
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
 */
export function ResponsiveSelect<
  Value = string,
  Multiple extends boolean | undefined = false,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  value: valueProp,
  defaultValue,
  resetValue: resetValueProp,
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
  const initialDefaultValue = normalizeSelectValue<Value>(
    defaultValue,
    multiple,
  )
  const initialDefaultValueRef = useRef<Value | readonly Value[] | null>(
    initialDefaultValue,
  )
  const controlledValue = isControlled
    ? normalizeSelectValue<Value>(valueProp, multiple)
    : undefined
  const normalizedResetValue =
    resetValueProp !== undefined
      ? normalizeSelectValue<Value>(resetValueProp, multiple)
      : undefined

  const itemsIndex = useMemo(() => buildSelectItemsIndex(items), [items])
  const hasNullItemLabel = hasNullSelectItemLabel(items, itemsIndex)
  const hasEmptyStringItemLabel = hasEmptyStringSelectItemLabel(
    items,
    itemsIndex,
  )

  const requestCloseRef = useRef<() => void>(NOOP)
  const fieldDisabledRef = useRef(false)
  const { onOverlayOpenChange, bindCommitOpenChange } =
    useSelectionCommitOpenChangeBridge<ResponsiveSelectChangeEventDetails>({
      onOpenChange: onOpenChangeProp,
      preventOpen: disabled || readOnly,
    })

  const handleGuardedOverlayOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsiveSelectChangeEventDetails) => {
      if (nextOpen && fieldDisabledRef.current) {
        details.cancel()
        return
      }
      if (!nextOpen && details.reason === "escape-key") {
        const rawEvent = (details as { readonly event?: unknown }).event
        if (
          rawEvent !== null &&
          typeof rawEvent === "object" &&
          (("isComposing" in rawEvent && rawEvent.isComposing === true) ||
            ("keyCode" in rawEvent && rawEvent.keyCode === 229))
        ) {
          details.cancel()
          return
        }
      }
      onOverlayOpenChange(nextOpen, details)
    },
    [onOverlayOpenChange],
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
    onOpenChange: handleGuardedOverlayOpenChange,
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

  const isEqual = useMemo(
    () =>
      createSelectionEquality<Value | readonly Value[] | null>(
        multiple,
        isItemEqualToValue as ((x: unknown, y: unknown) => boolean) | undefined,
      ),
    [isItemEqualToValue, multiple],
  )

  const isValueEmpty = useCallback(
    (val: Value | readonly Value[] | null): boolean =>
      !hasSelectValue(
        val,
        multiple,
        itemToStringValue,
        hasEmptyStringItemLabel,
      ),
    [hasEmptyStringItemLabel, itemToStringValue, multiple],
  )

  const handleCommitValueChange = useCallback(
    (nextValue: Value | readonly Value[] | null) => {
      const cloned = isReadonlyArray(nextValue) ? [...nextValue] : nextValue
      onValueChange?.(cloned as SelectOutputValue<Value, Multiple>)
    },
    [onValueChange],
  )

  const handleCommitCancel = useCallback(
    (
      draft: Value | readonly Value[] | null,
      details?: SelectionCommitOpenChangeDetails,
    ) => {
      const cloned = isReadonlyArray(draft) ? [...draft] : draft
      onCancel?.(cloned as SelectOutputValue<Value, Multiple>, details)
    },
    [onCancel],
  )

  const handleRequestClose = useCallback(() => {
    requestCloseRef.current()
  }, [])

  const commit = useSelectionCommit<Value | readonly Value[] | null>({
    value: controlledValue,
    defaultValue: initialDefaultValue,
    resetValue: normalizedResetValue,
    isControlled,
    emptyValue: multiple ? EMPTY_MULTI_VALUE : null,
    onValueChange: handleCommitValueChange,
    open: controller.open,
    isOpenControlled: openProp !== undefined,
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
    bindCommitOpenChange(commit.handleOpenChange)
    requestCloseRef.current = closeOverlay
  }, [bindCommitOpenChange, closeOverlay, commit.handleOpenChange])

  const selectOption = useCallback(
    (itemValue: Value) => {
      if (disabled || fieldDisabledRef.current || readOnly) {
        return
      }
      if (multiple) {
        commit.actions.select((prev) => {
          const current: readonly Value[] = isReadonlyArray(prev) ? prev : []
          const exists = current.some((entry) =>
            itemsMatch(itemValue, entry, isItemEqualToValue),
          )
          if (exists) {
            return current.filter(
              (entry) => !itemsMatch(itemValue, entry, isItemEqualToValue),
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

  const handleNativeValueChange = useCallback(
    (
      nextValue: Value | readonly Value[] | null,
      eventDetails?: SelectPrimitive.Root.ChangeEventDetails,
    ) => {
      if (disabled || fieldDisabledRef.current || readOnly) {
        eventDetails?.cancel?.()
        return
      }
      // Guard Base UI closed-trigger typeahead on staged Native Surface so
      // typing on the closed trigger never mutates an invisible Staged Draft.
      if (!controller.open && commit.state.mode === "staged") {
        eventDetails?.cancel?.()
        return
      }
      commit.actions.select(nextValue)
    },
    [commit.actions, commit.state.mode, controller.open, disabled, readOnly],
  )

  // When adapted OR staged on Native Surface, ResponsiveSelect owns committed
  // HTML form serialization & validation proxies so uncommitted Staged Drafts
  // never leak into FormData / checkValidity() and <Field.Root name> never
  // produces duplicate inputs.
  const ownsCommittedFormProxy =
    surface !== "select" || commit.state.mode === "staged"

  const serializedCommittedValues = useMemo<readonly string[]>(
    () =>
      serializeCommittedPickerValues(
        commit.state.committedValue,
        multiple,
        itemToStringValue,
      ),
    [commit.state.committedValue, itemToStringValue, multiple],
  )

  const proxyInputValue = computeCommittedProxyValue(
    serializedCommittedValues,
    multiple,
  )

  const { setCommittedValue, actions: commitActions } = commit
  const handleNativeFormReset = useCallback(() => {
    if (isControlled) {
      commitActions.discard()
      return
    }
    setCommittedValue(initialDefaultValueRef.current)
  }, [commitActions, isControlled, setCommittedValue])

  const getResetProxyValue = useCallback((): string => {
    if (isControlled) {
      return proxyInputValue
    }
    return computeCommittedProxyValue(
      serializeCommittedPickerValues(
        initialDefaultValueRef.current,
        multiple,
        itemToStringValue,
      ),
      multiple,
    )
  }, [isControlled, itemToStringValue, multiple, proxyInputValue])

  return (
    <PickerFieldBoundary
      active={ownsCommittedFormProxy}
      id={id}
      name={name}
      disabled={disabled}
      value={proxyInputValue}
    >
      {(fieldContext) => (
        <ResponsiveSelectSurfaceTree
          fieldContext={fieldContext}
          fieldDisabledRef={fieldDisabledRef}
          triggerRef={controller.contextValue.meta.triggerRef}
          overlayOpen={controller.open}
          overlayModal={controller.modal}
          overlayOnOpenChange={controller.onOpenChange}
          overlayActionsRef={controller.actionsRef}
          overlaySnapPointsProps={controller.snapPointsProps}
          overlayContextValue={controller.contextValue}
          commit={commit}
          isControlled={isControlled}
          surface={surface}
          edge={edge}
          swipeDirection={swipeDirection}
          ownsCommittedFormProxy={ownsCommittedFormProxy}
          serializedCommittedValues={serializedCommittedValues}
          proxyInputValue={proxyInputValue}
          selectOption={selectOption}
          handleNativeValueChange={handleNativeValueChange}
          handleNativeFormReset={handleNativeFormReset}
          getResetProxyValue={getResetProxyValue}
          id={id}
          rootAriaInvalid={rootAriaInvalid}
          listboxId={listboxId}
          items={items}
          itemsIndex={itemsIndex}
          hasNullItemLabel={hasNullItemLabel}
          hasEmptyStringItemLabel={hasEmptyStringItemLabel}
          itemToStringLabel={itemToStringLabel}
          itemToStringValue={itemToStringValue}
          isItemEqualToValue={isItemEqualToValue}
          highlightItemOnHover={highlightItemOnHover}
          multiple={multiple}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          name={name}
          form={form}
          autoComplete={autoComplete}
          inputRef={inputRef}
          drawerProps={drawerProps}
          sheetProps={sheetProps}
          onOpenChangeComplete={onOpenChangeComplete}
        >
          {children}
        </ResponsiveSelectSurfaceTree>
      )}
    </PickerFieldBoundary>
  )
}

interface ResponsiveSelectSurfaceTreeProps<Value> {
  readonly fieldContext: PickerFieldContextValue
  readonly fieldDisabledRef: RefObject<boolean>
  readonly triggerRef: RefObject<HTMLElement | null>
  readonly overlayOpen: boolean
  readonly overlayModal: OverlayModalMode
  readonly overlayOnOpenChange: ResponsiveOverlayControllerResult<
    ResponsiveSelectSurface,
    ResponsiveSelectChangeEventDetails,
    unknown
  >["onOpenChange"]
  readonly overlayActionsRef: ResponsiveOverlayControllerResult<
    ResponsiveSelectSurface,
    ResponsiveSelectChangeEventDetails,
    unknown
  >["actionsRef"]
  readonly overlaySnapPointsProps: ResponsiveOverlayControllerResult<
    ResponsiveSelectSurface,
    ResponsiveSelectChangeEventDetails,
    unknown
  >["snapPointsProps"]
  readonly overlayContextValue: ResponsiveOverlayControllerResult<
    ResponsiveSelectSurface,
    ResponsiveSelectChangeEventDetails,
    unknown
  >["contextValue"]
  readonly commit: UseSelectionCommitResult<Value | readonly Value[] | null>
  readonly isControlled: boolean
  readonly surface: ResponsiveSelectSurface
  readonly edge: EdgeDirection | undefined
  readonly swipeDirection: DrawerSwipeDirection | undefined
  readonly ownsCommittedFormProxy: boolean
  readonly serializedCommittedValues: readonly string[]
  readonly proxyInputValue: string
  readonly selectOption: (itemValue: Value) => void
  readonly handleNativeValueChange: (
    nextValue: Value | readonly Value[] | null,
    eventDetails?: SelectPrimitive.Root.ChangeEventDetails,
  ) => void
  readonly handleNativeFormReset: () => void
  readonly getResetProxyValue: () => string
  readonly id: string | undefined
  readonly rootAriaInvalid: ComponentProps<"button">["aria-invalid"]
  readonly listboxId: string
  readonly items: ResponsiveSelectItems<Value> | undefined
  readonly itemsIndex: ReadonlyMap<unknown, ReactNode> | undefined
  readonly hasNullItemLabel: boolean
  readonly hasEmptyStringItemLabel: boolean
  readonly itemToStringLabel: ((itemValue: Value) => string) | undefined
  readonly itemToStringValue: ((itemValue: Value) => string) | undefined
  readonly isItemEqualToValue:
    ((itemValue: Value, value: Value) => boolean) | undefined
  readonly highlightItemOnHover: boolean
  readonly multiple: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly name: string | undefined
  readonly form: string | undefined
  readonly autoComplete: string | undefined
  readonly inputRef: Ref<HTMLInputElement> | undefined
  readonly drawerProps: ResponsiveSelectDrawerProps | undefined
  readonly sheetProps: ResponsiveSelectSheetProps | undefined
  readonly onOpenChangeComplete: ((open: boolean) => void) | undefined
  readonly children: ReactNode
}

function ResponsiveSelectSurfaceTree<Value>({
  fieldContext,
  fieldDisabledRef,
  triggerRef,
  overlayOpen,
  overlayModal,
  overlayOnOpenChange,
  overlayActionsRef,
  overlaySnapPointsProps,
  overlayContextValue,
  commit,
  isControlled,
  surface,
  edge,
  swipeDirection,
  ownsCommittedFormProxy,
  serializedCommittedValues,
  proxyInputValue,
  selectOption,
  handleNativeValueChange,
  handleNativeFormReset,
  getResetProxyValue,
  id,
  rootAriaInvalid,
  listboxId,
  items,
  itemsIndex,
  hasNullItemLabel,
  hasEmptyStringItemLabel,
  itemToStringLabel,
  itemToStringValue,
  isItemEqualToValue,
  highlightItemOnHover,
  multiple,
  disabled,
  readOnly,
  required,
  name,
  form,
  autoComplete,
  inputRef,
  drawerProps,
  sheetProps,
  onOpenChangeComplete,
  children,
}: ResponsiveSelectSurfaceTreeProps<Value>) {
  const effectiveDisabled = disabled || fieldContext.disabled
  const effectiveId = id ?? fieldContext.controlId
  const effectiveAriaInvalid = rootAriaInvalid ?? fieldContext.ariaInvalid
  const closeOverlay = overlayContextValue.actions.close

  useIsomorphicLayoutEffect(() => {
    fieldDisabledRef.current = fieldContext.disabled
  }, [fieldContext.disabled, fieldDisabledRef])

  const resolveFallbackElement = useCallback(
    () => triggerRef.current,
    [triggerRef],
  )

  const formField = usePickerFormField({
    form,
    isControlled,
    onFormReset: handleNativeFormReset,
    getResetProxyValue,
    resolveFallbackElement,
  })

  useEffect(() => {
    formField.refreshFormTarget()
  }, [form, formField, ownsCommittedFormProxy, surface])

  const selectState = useMemo<ResponsiveSelectState<Value>>(
    () => ({
      surface,
      edge,
      open: overlayOpen,
      value: commit.state.value,
      committedValue: commit.state.committedValue,
      resetValue: commit.state.resetValue,
      mode: commit.state.mode,
      isDirty: commit.state.isDirty,
      isEmpty: commit.state.isEmpty,
      canClear: commit.state.canClear,
      canReset: commit.state.canReset,
      multiple,
      disabled: effectiveDisabled,
      readOnly,
      required,
    }),
    [
      commit.state.canClear,
      commit.state.canReset,
      commit.state.committedValue,
      commit.state.isDirty,
      commit.state.isEmpty,
      commit.state.mode,
      commit.state.resetValue,
      commit.state.value,
      edge,
      effectiveDisabled,
      multiple,
      overlayOpen,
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
      discard: commit.actions.discard,
      cancel: commit.actions.cancel,
      close: closeOverlay,
    }),
    [
      closeOverlay,
      commit.actions.cancel,
      commit.actions.clear,
      commit.actions.commit,
      commit.actions.discard,
      commit.actions.reset,
      selectOption,
    ],
  )

  const selectMeta = useMemo<ResponsiveSelectMeta<Value>>(
    () => ({
      rootId: effectiveId,
      rootAriaInvalid: effectiveAriaInvalid,
      fieldAriaLabelledBy: fieldContext.ariaLabelledBy,
      fieldAriaDescribedBy: fieldContext.ariaDescribedBy,
      listboxId,
      items,
      itemsIndex,
      hasNullItemLabel,
      hasEmptyStringItemLabel,
      itemToStringLabel,
      itemToStringValue,
      isItemEqualToValue,
      highlightItemOnHover,
    }),
    [
      effectiveAriaInvalid,
      effectiveId,
      fieldContext.ariaDescribedBy,
      fieldContext.ariaLabelledBy,
      hasEmptyStringItemLabel,
      hasNullItemLabel,
      highlightItemOnHover,
      isItemEqualToValue,
      itemToStringLabel,
      itemToStringValue,
      items,
      itemsIndex,
      listboxId,
    ],
  )

  const selectStructure = useMemo<ResponsiveSelectStructureValue<Value>>(
    () => ({
      surface,
      edge,
      multiple,
      disabled: effectiveDisabled,
      readOnly,
      required,
      meta: selectMeta,
    }),
    [
      edge,
      effectiveDisabled,
      multiple,
      readOnly,
      required,
      selectMeta,
      surface,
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

  const handleProxyInvalid = () => {
    if (!overlayOpen) {
      triggerRef.current?.focus()
    }
  }

  const handleProxyFocus = () => {
    triggerRef.current?.focus()
  }

  let surfaceRoot: ReactNode
  if (surface === "select") {
    surfaceRoot = (
      <Select<Value, boolean>
        id={effectiveId}
        name={ownsCommittedFormProxy ? undefined : name}
        form={ownsCommittedFormProxy ? "" : form}
        autoComplete={ownsCommittedFormProxy ? undefined : autoComplete}
        inputRef={ownsCommittedFormProxy ? undefined : inputRef}
        required={ownsCommittedFormProxy ? false : required}
        readOnly={readOnly}
        disabled={effectiveDisabled}
        multiple={multiple}
        modal={toBooleanModal(overlayModal)}
        highlightItemOnHover={highlightItemOnHover}
        items={items as SelectPrimitive.Root.Props<Value, boolean>["items"]}
        itemToStringLabel={itemToStringLabel}
        itemToStringValue={itemToStringValue}
        isItemEqualToValue={isItemEqualToValue}
        value={commit.state.value}
        onValueChange={handleNativeValueChange}
        open={overlayOpen}
        onOpenChange={overlayOnOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={overlayActionsRef}
      >
        {children}
      </Select>
    )
  } else {
    surfaceRoot = (
      <ResponsiveAdaptedOverlayRoot
        surface={surface}
        open={overlayOpen}
        modal={overlayModal}
        swipeDirection={swipeDirection ?? "down"}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        drawerDisablePointerDismissal={drawerProps?.disablePointerDismissal}
        sheetDisablePointerDismissal={sheetProps?.disablePointerDismissal}
        onOpenChange={overlayOnOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={overlayActionsRef}
        snapPointsProps={overlaySnapPointsProps}
      >
        {children}
      </ResponsiveAdaptedOverlayRoot>
    )
  }

  return (
    <ResponsiveOverlayProvider value={overlayContextValue}>
      <SelectionCommitProvider value={commit.contextValue}>
        <ResponsiveSelectStructureContext
          value={selectStructure as ResponsiveSelectStructureValue}
        >
          <ResponsiveSelectOpenContext value={overlayOpen}>
            <ResponsiveSelectCommittedValueContext
              value={commit.state.committedValue}
            >
              <ResponsiveSelectContext
                value={selectContextValue as ResponsiveSelectContextValue}
              >
                {surfaceRoot}
                {ownsCommittedFormProxy ? (
                  <PickerCommittedFormProxy
                    controller={formField}
                    name={name}
                    form={form}
                    autoComplete={autoComplete}
                    multiple={multiple}
                    values={serializedCommittedValues}
                    validationValue={proxyInputValue}
                    disabled={effectiveDisabled}
                    readOnly={readOnly}
                    required={required}
                    inputRef={inputRef}
                    onInvalid={handleProxyInvalid}
                    onFocus={handleProxyFocus}
                  />
                ) : null}
              </ResponsiveSelectContext>
            </ResponsiveSelectCommittedValueContext>
          </ResponsiveSelectOpenContext>
        </ResponsiveSelectStructureContext>
      </SelectionCommitProvider>
    </ResponsiveOverlayProvider>
  )
}

export type ResponsiveSelectTriggerState = SelectPrimitive.Trigger.State

const ADAPTED_TRIGGER_BUTTON_DEFAULT = (
  <Button variant="outline" size="default" />
)
const ADAPTED_TRIGGER_BUTTON_SM = <Button variant="outline" size="sm" />
const ADAPTED_TRIGGER_CHEVRON = (
  <ChevronDownIcon
    aria-hidden="true"
    className="pointer-events-none size-4 text-muted-foreground"
  />
)
const ADAPTED_TRIGGER_CLASS =
  "flex w-fit justify-between gap-1.5 py-2 ps-2.5 pe-2 text-sm font-normal data-placeholder:text-muted-foreground *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5"

function resolveAdaptedTriggerRender(
  render: ResponsiveSelectTriggerProps["render"],
  size: "sm" | "default",
  nativeButton: boolean,
  triggerState: ResponsiveSelectTriggerState,
): DrawerPrimitive.Trigger.Props["render"] {
  if (render === undefined) {
    return size === "sm"
      ? ADAPTED_TRIGGER_BUTTON_SM
      : ADAPTED_TRIGGER_BUTTON_DEFAULT
  }
  const innerRender: ComponentProps<typeof Button>["render"] =
    typeof render === "function"
      ? (htmlProps) => render(htmlProps, triggerState)
      : render
  return (
    <Button
      variant="outline"
      size={size}
      nativeButton={nativeButton}
      render={innerRender}
    />
  )
}

export interface ResponsiveSelectTriggerProps extends Omit<
  ComponentProps<typeof SelectTrigger>,
  "className" | "render" | "style"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveSelectTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveSelectTriggerState>
    | undefined
}

/**
 * Trigger button for `ResponsiveSelect`.
 * - On `"select"` (Native Surface), delegates to unmodified host `SelectTrigger`.
 * - On `"drawer"` and `"sheet"`, composes unmodified stock `Button`
 *   (`variant="outline"`, matching `size`) via `ResponsiveAdaptedOverlayTrigger`
 *   plus a hoisted chevron icon (zero inert `<Select>` shell, zero `dark:` or
 *   `base-nova` class forks), exposing `role="combobox"`, `aria-haspopup="listbox"`,
 *   `aria-expanded`, `aria-controls`, and Base UI `SelectTriggerState` parity.
 */
export function ResponsiveSelectTrigger({
  className,
  style,
  size = "default",
  id: idProp,
  disabled: disabledProp = false,
  nativeButton = true,
  render,
  onClick,
  onMouseDown,
  onKeyDown,
  onFocus,
  onBlur,
  "aria-invalid": ariaInvalidProp,
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  ref,
  children,
  ...props
}: ResponsiveSelectTriggerProps) {
  const overlay = useResponsiveOverlay<ResponsiveSelectSurface>()
  const structure = useResponsiveSelectStructure()
  const committedValue = useResponsiveSelectCommittedValue()
  const isOpen = useResponsiveSelectOpen()
  const { setTriggerElement } = overlay.actions

  const isDisabled = structure.disabled || disabledProp
  const isReadOnly = structure.readOnly
  const isBlocked = isDisabled || isReadOnly
  const resolvedId = idProp ?? structure.meta.rootId
  const resolvedAriaInvalid = ariaInvalidProp ?? structure.meta.rootAriaInvalid
  const resolvedAriaLabelledBy =
    ariaLabelledByProp ?? structure.meta.fieldAriaLabelledBy
  const resolvedAriaDescribedBy =
    ariaDescribedByProp ?? structure.meta.fieldAriaDescribedBy
  const isInvalid =
    resolvedAriaInvalid === true || resolvedAriaInvalid === "true"

  const isCommittedEmpty = !hasSelectValue(
    committedValue,
    structure.multiple,
    structure.meta.itemToStringValue,
    structure.meta.hasEmptyStringItemLabel,
  )
  const showPlaceholder =
    isCommittedEmpty && (structure.multiple || !structure.meta.hasNullItemLabel)

  const mergedTriggerRef = useMergedRefs<HTMLButtonElement>(
    setTriggerElement,
    ref,
  )

  if (structure.surface === "select") {
    const blockedHandlers = createBlockedTriggerHandlers(
      isBlocked,
      onClick,
      onKeyDown,
    )
    return (
      <SelectTrigger
        ref={mergedTriggerRef}
        id={resolvedId}
        size={size}
        disabled={isDisabled}
        nativeButton={nativeButton}
        render={render}
        style={style}
        aria-labelledby={resolvedAriaLabelledBy}
        aria-describedby={resolvedAriaDescribedBy}
        aria-readonly={isReadOnly || undefined}
        aria-required={structure.required || undefined}
        aria-invalid={resolvedAriaInvalid}
        data-surface="select"
        data-readonly={isReadOnly ? "" : undefined}
        data-required={structure.required ? "" : undefined}
        data-invalid={isInvalid ? "" : undefined}
        data-placeholder={showPlaceholder ? "" : undefined}
        onFocus={onFocus}
        onBlur={onBlur}
        onMouseDown={(event) => {
          onMouseDown?.(event)
          if (isBlocked) {
            event.preventDefault()
          }
        }}
        onClick={blockedHandlers.onClick}
        onKeyDown={blockedHandlers.onKeyDown}
        className={className}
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
      if (isPickerOpenTriggerKey(event.key)) {
        event.preventDefault()
      }
      return
    }
    if (!isOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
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

  const adaptedSurface = structure.surface
  const triggerState: ResponsiveSelectTriggerState = {
    open: isOpen,
    disabled: isDisabled,
    readOnly: isReadOnly,
    popupSide: null,
    value: committedValue,
    placeholder: showPlaceholder,
    valid: isInvalid ? false : null,
    touched: false,
    dirty: false,
    filled: !isCommittedEmpty,
    focused: false,
  }
  const resolvedStyle =
    typeof style === "function" ? style(triggerState) : style
  const resolvedRender = resolveAdaptedTriggerRender(
    render,
    size,
    nativeButton,
    triggerState,
  )

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={adaptedSurface}
      edge={structure.edge}
      ref={mergedTriggerRef}
      id={resolvedId}
      disabled={isDisabled}
      nativeButton={nativeButton}
      render={resolvedRender}
      {...(resolvedStyle !== undefined ? { style: resolvedStyle } : {})}
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={isOpen}
      aria-controls={isOpen ? structure.meta.listboxId : undefined}
      aria-labelledby={resolvedAriaLabelledBy}
      aria-describedby={resolvedAriaDescribedBy}
      aria-readonly={isReadOnly || undefined}
      aria-required={structure.required || undefined}
      aria-disabled={isDisabled || undefined}
      aria-invalid={resolvedAriaInvalid}
      data-slot="select-trigger"
      data-size={size}
      data-placeholder={showPlaceholder ? "" : undefined}
      data-readonly={isReadOnly ? "" : undefined}
      data-required={structure.required ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      onMouseDown={handleAdaptedMouseDown}
      onClick={handleAdaptedClick}
      onKeyDown={handleAdaptedKeyDown}
      onFocus={onFocus}
      onBlur={onBlur}
      className={cn(ADAPTED_TRIGGER_CLASS, className)}
      {...props}
    >
      {children}
      {ADAPTED_TRIGGER_CHEVRON}
    </ResponsiveAdaptedOverlayTrigger>
  )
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
 * Stateless value readout mirroring Base UI's 7-tier `Select.Value` precedence,
 * delegating to unmodified host `SelectValue` on the Native Surface and using a
 * lightweight `useRender` span on adapted Drawer/Sheet Surfaces, always reading
 * `committedValue` (never an uncommitted Staged Draft) with zero DOM
 * registration and zero `keepMounted`.
 */
export function ResponsiveSelectValue({
  className,
  placeholder,
  children,
  render,
  ref,
  ...props
}: ResponsiveSelectValueProps) {
  const structure = useResponsiveSelectStructure()
  const committedValue = useResponsiveSelectCommittedValue()

  const shouldWarn = shouldWarnMissingSelectLabelSource({
    value: committedValue,
    multiple: structure.multiple,
    items: structure.meta.items,
    itemToStringLabel: structure.meta.itemToStringLabel,
    children,
  })

  useEffect(() => {
    if (!shouldWarn) {
      return
    }
    warnDevOnce(
      warnedSelectLabelKeys,
      "missing-select-label-source",
      MISSING_SELECT_LABEL_WARNING,
    )
  }, [shouldWarn])

  const resolvedLabel = resolveSelectValueLabel({
    value: committedValue,
    multiple: structure.multiple,
    items: structure.meta.items,
    itemsIndex: structure.meta.itemsIndex,
    itemToStringLabel: structure.meta.itemToStringLabel,
    itemToStringValue: structure.meta.itemToStringValue,
    isItemEqualToValue: structure.meta.isItemEqualToValue,
    placeholder,
    children,
    warn: false,
  })

  const isCommittedEmpty = !hasSelectValue(
    committedValue,
    structure.multiple,
    structure.meta.itemToStringValue,
    structure.meta.hasEmptyStringItemLabel,
  )
  const showPlaceholder =
    isCommittedEmpty && (structure.multiple || !structure.meta.hasNullItemLabel)
  const useHostSelectValue = structure.surface === "select"

  const fallbackElement = useRender({
    defaultTagName: "span",
    enabled: !useHostSelectValue,
    render,
    ref,
    props: {
      "data-slot": "select-value",
      "data-placeholder": showPlaceholder ? "" : undefined,
      className: cn("flex flex-1 text-start", className),
      ...props,
      children: resolvedLabel ?? "",
    },
  })

  if (!useHostSelectValue) {
    return fallbackElement
  }

  return (
    <SelectValue
      ref={ref}
      data-placeholder={showPlaceholder ? "" : undefined}
      {...(render !== undefined
        ? { render: render as SelectPrimitive.Value.Props["render"] }
        : {})}
      className={className}
      {...props}
    >
      {resolvedLabel ?? ""}
    </SelectValue>
  )
}
