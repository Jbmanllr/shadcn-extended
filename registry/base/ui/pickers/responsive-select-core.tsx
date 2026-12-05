"use client"

import {
  createContext,
  createElement,
  Fragment,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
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
import { mergeProps } from "@base-ui/react/merge-props"
import type { Select as SelectPrimitive } from "@base-ui/react/select"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"

import { DrawerTrigger } from "@/components/ui/drawer"
import {
  ResponsiveAdaptedOverlayRoot,
  ResponsiveOverlayProvider,
  isOpenTriggerKey,
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
  flattenLabeledItems,
  hasLabelProp,
  hasValueProp,
} from "@/components/ui/responsive-picker-frame"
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
} from "@/components/ui/selection-commit"
import { SheetTrigger } from "@/components/ui/sheet"
import {
  isDevEnvironment,
  warnDevOnce,
  type Breakpoint,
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

function isReadonlyArray(value: unknown): value is readonly unknown[] {
  return Array.isArray(value)
}

function normalizeSelectValue<Value>(
  raw: Value | readonly Value[] | null | undefined,
  multiple: boolean,
): Value | readonly Value[] | null {
  return raw ?? (multiple ? EMPTY_MULTI_VALUE : null)
}

function serializeSelectValue(value: unknown): string {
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

function stringifySelectValue<Value = unknown>(
  item: Value | null | undefined,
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
  return serializeSelectValue(item)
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
): boolean {
  if (value == null) {
    return false
  }
  if (multiple && isReadonlyArray(value)) {
    return value.length > 0
  }
  return stringifySelectValue(value as Value, itemToStringValue) !== ""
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
  isItemEqualToValue: ((a: Value, b: Value) => boolean) | undefined,
): ReactNode {
  if (itemToStringLabel !== undefined && itemValue != null) {
    return itemToStringLabel(itemValue)
  }

  if (hasLabelProp(itemValue)) {
    return itemValue.label
  }

  if (items !== undefined && !isReadonlyArray(items)) {
    const key = String(itemValue)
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

  const hasSelected = hasSelectValue(value, multiple, itemToStringValue)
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

const TRIGGER_CHEVRON_ICON = (
  <ChevronDownIcon
    aria-hidden="true"
    className="pointer-events-none text-muted-foreground"
  />
)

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
  readonly listboxId: string
  readonly items: ResponsiveSelectItems | undefined
  readonly itemsIndex: ReadonlyMap<unknown, ReactNode> | undefined
  readonly hasNullItemLabel: boolean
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

interface ResponsiveSelectCommittedSlice {
  readonly committedValue: unknown
  readonly open: boolean
}

const SELECT_CONTEXT_ERROR =
  "useResponsiveSelect must be used within a ResponsiveSelect."

const ResponsiveSelectContext =
  createContext<ResponsiveSelectContextValue | null>(null)

const ResponsiveSelectStructureContext =
  createContext<ResponsiveSelectStructureValue | null>(null)

const ResponsiveSelectCommittedContext =
  createContext<ResponsiveSelectCommittedSlice | null>(null)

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

function useResponsiveSelectCommitted(): ResponsiveSelectCommittedSlice {
  const ctx = use(ResponsiveSelectCommittedContext)
  if (ctx === null) {
    throw new Error(SELECT_CONTEXT_ERROR)
  }
  return ctx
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
  const hasNullItemLabel = useMemo(
    () => hasNullSelectItemLabel(items, itemsIndex),
    [items, itemsIndex],
  )

  const requestCloseRef = useRef<() => void>(NOOP)
  const { onOverlayOpenChange, bindCommitOpenChange } =
    useSelectionCommitOpenChangeBridge<ResponsiveSelectChangeEventDetails>({
      onOpenChange: onOpenChangeProp,
      preventOpen: disabled || readOnly,
    })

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
    onOpenChange: onOverlayOpenChange,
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
    requestCloseRef.current = () => {
      closeOverlay()
    }
  }, [bindCommitOpenChange, closeOverlay, commit.handleOpenChange])

  const selectOption = useCallback(
    (itemValue: Value) => {
      if (disabled || readOnly) {
        return
      }
      if (multiple) {
        commit.actions.select((prev) => {
          const current: readonly Value[] = isReadonlyArray(prev) ? prev : []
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

  // When adapted OR staged on Native Surface, ResponsiveSelect owns committed
  // HTML form serialization & validation proxies so uncommitted Staged Drafts
  // never leak into FormData / checkValidity() and <Field.Root name> never
  // produces duplicate inputs.
  const ownsCommittedFormProxy =
    surface !== "select" || commit.state.mode === "staged"

  // Passive native HTML <form> reset handling across all 3 Surfaces (also fixes
  // Base UI `uncontrolled-form-reset` by restoring initial defaultValue) with
  // strict HTML `form` attribute precedence (`form=""` dissociates).
  const formProxyInputRef = useRef<HTMLInputElement | null>(null)
  const mergedProxyInputRef = useMergedRefs(formProxyInputRef, inputRef)

  const handleNativeFormReset = useEffectEvent(() => {
    commit.setCommittedValue(initialDefaultValueRef.current)
  })

  const resolveAncestorTriggerForm = useEffectEvent(
    () =>
      controller.contextValue.meta.triggerRef.current?.closest("form") ?? null,
  )

  useEffect(() => {
    let targetForm: HTMLFormElement | null = null
    if (form !== undefined) {
      if (form.length > 0) {
        const byId = document.getElementById(form)
        if (byId instanceof HTMLFormElement) {
          targetForm = byId
        }
      }
    } else {
      targetForm =
        formProxyInputRef.current?.form ?? resolveAncestorTriggerForm()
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
  }, [form, ownsCommittedFormProxy, surface])

  const selectState = useMemo<ResponsiveSelectState<Value>>(
    () => ({
      surface,
      edge,
      open: controller.open,
      value: commit.state.value,
      committedValue: commit.state.committedValue,
      resetValue: commit.state.resetValue,
      mode: commit.state.mode,
      isDirty: commit.state.isDirty,
      isEmpty: commit.state.isEmpty,
      canClear: commit.state.canClear,
      canReset: commit.state.canReset,
      multiple,
      disabled,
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
      rootId: id,
      rootAriaInvalid,
      listboxId,
      items,
      itemsIndex,
      hasNullItemLabel,
      itemToStringLabel,
      itemToStringValue,
      isItemEqualToValue,
      highlightItemOnHover,
    }),
    [
      hasNullItemLabel,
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

  const selectStructure = useMemo<ResponsiveSelectStructureValue<Value>>(
    () => ({
      surface,
      edge,
      multiple,
      disabled,
      readOnly,
      required,
      meta: selectMeta,
    }),
    [disabled, edge, multiple, readOnly, required, selectMeta, surface],
  )

  const selectCommitted = useMemo<ResponsiveSelectCommittedSlice>(
    () => ({
      committedValue: commit.state.committedValue,
      open: controller.open,
    }),
    [commit.state.committedValue, controller.open],
  )

  const selectContextValue = useMemo<ResponsiveSelectContextValue<Value>>(
    () => ({
      state: selectState,
      actions: selectActions,
      meta: selectMeta,
    }),
    [selectActions, selectMeta, selectState],
  )

  const handleAdaptedValidationInvalid = () => {
    if (!controller.open) {
      controller.contextValue.meta.triggerRef.current?.focus()
    }
  }

  const handleAdaptedValidationFocus = () => {
    controller.contextValue.meta.triggerRef.current?.focus()
  }

  const proxyInputValue = useMemo(() => {
    const committed = commit.state.committedValue
    if (!multiple) {
      return stringifySelectValue(committed as Value, itemToStringValue)
    }
    if (!isReadonlyArray(committed) || committed.length === 0) {
      return ""
    }
    const joined = committed
      .map((entry) => stringifySelectValue(entry, itemToStringValue))
      .join(",")
    return joined.length > 0 ? joined : "1"
  }, [commit.state.committedValue, itemToStringValue, multiple])

  const handleNativeValueChange = useCallback(
    (nextValue: Value | readonly Value[] | null) => {
      if (disabled || readOnly) {
        return
      }
      commit.actions.select(nextValue)
    },
    [commit.actions, disabled, readOnly],
  )

  const committedFormInputs = ownsCommittedFormProxy ? (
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
        onInvalid={handleAdaptedValidationInvalid}
        onFocus={handleAdaptedValidationFocus}
        className="sr-only"
      />
      {name !== undefined && !multiple && (
        <input
          type="hidden"
          name={name}
          form={form}
          value={proxyInputValue}
          disabled={disabled}
        />
      )}
      {name !== undefined &&
        multiple &&
        isReadonlyArray(commit.state.committedValue) &&
        commit.state.committedValue.map((entry, idx) => {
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
        })}
    </>
  ) : null

  let surfaceRoot: ReactNode
  if (surface === "select") {
    surfaceRoot = (
      <Select<Value, boolean>
        id={id}
        name={ownsCommittedFormProxy ? undefined : name}
        form={ownsCommittedFormProxy ? "" : form}
        autoComplete={ownsCommittedFormProxy ? undefined : autoComplete}
        inputRef={ownsCommittedFormProxy ? undefined : inputRef}
        required={ownsCommittedFormProxy ? false : required}
        readOnly={readOnly}
        disabled={disabled}
        multiple={multiple}
        modal={toBooleanModal(controller.modal)}
        highlightItemOnHover={highlightItemOnHover}
        items={items as SelectPrimitive.Root.Props<Value, boolean>["items"]}
        itemToStringLabel={itemToStringLabel}
        itemToStringValue={itemToStringValue}
        isItemEqualToValue={isItemEqualToValue}
        value={commit.state.value}
        onValueChange={handleNativeValueChange}
        open={controller.open}
        onOpenChange={controller.onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={controller.actionsRef}
      >
        {children}
      </Select>
    )
  } else {
    surfaceRoot = (
      <ResponsiveAdaptedOverlayRoot
        surface={surface}
        open={controller.open}
        modal={controller.modal}
        swipeDirection={swipeDirection ?? "down"}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        drawerDisablePointerDismissal={drawerProps?.disablePointerDismissal}
        sheetDisablePointerDismissal={sheetProps?.disablePointerDismissal}
        onOpenChange={controller.onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={controller.actionsRef}
        snapPointsProps={controller.snapPointsProps}
      >
        {children}
      </ResponsiveAdaptedOverlayRoot>
    )
  }

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <SelectionCommitProvider value={commit.contextValue}>
        <ResponsiveSelectStructureContext
          value={selectStructure as ResponsiveSelectStructureValue}
        >
          <ResponsiveSelectCommittedContext value={selectCommitted}>
            <ResponsiveSelectContext
              value={selectContextValue as ResponsiveSelectContextValue}
            >
              {surfaceRoot}
              {committedFormInputs}
            </ResponsiveSelectContext>
          </ResponsiveSelectCommittedContext>
        </ResponsiveSelectStructureContext>
      </SelectionCommitProvider>
    </ResponsiveOverlayProvider>
  )
}

export type ResponsiveSelectTriggerState = Pick<
  SelectPrimitive.Trigger.State,
  "open" | "disabled"
>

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

const ADAPTED_TRIGGER_CLASS =
  "flex w-fit items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent py-2 pr-2 pl-2.5 text-sm whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground data-[size=default]:h-8 data-[size=sm]:h-7 data-[size=sm]:rounded-[min(var(--radius-md),10px)] *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5 dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

/**
 * Trigger button for `ResponsiveSelect`.
 * Mirrors host `SelectTrigger` (`size`, `data-slot="select-trigger"`, `render`,
 * `nativeButton`) with `role="combobox"`, `aria-haspopup="listbox"`,
 * `aria-expanded`, and `aria-controls`, blocking open when `disabled || readOnly`
 * across all three Surfaces.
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
  "aria-invalid": ariaInvalidProp,
  ref,
  children,
  ...props
}: ResponsiveSelectTriggerProps) {
  const overlay = useResponsiveOverlay<ResponsiveSelectSurface>()
  const structure = useResponsiveSelectStructure()
  const committed = useResponsiveSelectCommitted()
  const { setTriggerElement } = overlay.actions

  const isDisabled = structure.disabled || disabledProp
  const isReadOnly = structure.readOnly
  const isBlocked = isDisabled || isReadOnly
  const resolvedId = idProp ?? structure.meta.rootId
  const resolvedAriaInvalid = ariaInvalidProp ?? structure.meta.rootAriaInvalid
  const isInvalid =
    resolvedAriaInvalid === true || resolvedAriaInvalid === "true"

  const isCommittedEmpty = !hasSelectValue(
    committed.committedValue,
    structure.multiple,
    structure.meta.itemToStringValue,
  )
  const showPlaceholder =
    isCommittedEmpty && (structure.multiple || !structure.meta.hasNullItemLabel)

  const mergedTriggerRef = useMergedRefs<HTMLButtonElement>(
    setTriggerElement,
    ref,
  )

  if (structure.surface === "select") {
    return (
      <SelectTrigger
        ref={mergedTriggerRef}
        id={resolvedId}
        size={size}
        disabled={isDisabled}
        nativeButton={nativeButton}
        render={render}
        style={style}
        aria-readonly={isReadOnly || undefined}
        aria-required={structure.required || undefined}
        aria-invalid={resolvedAriaInvalid}
        data-surface="select"
        data-readonly={isReadOnly ? "" : undefined}
        data-required={structure.required ? "" : undefined}
        data-placeholder={showPlaceholder ? "" : undefined}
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
          if (isBlocked && isOpenTriggerKey(event.key)) {
            event.preventDefault()
          }
        }}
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
      if (isOpenTriggerKey(event.key)) {
        event.preventDefault()
      }
      return
    }
    if (
      !committed.open &&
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

  const adaptedTriggerProps = {
    ref: mergedTriggerRef,
    id: resolvedId,
    disabled: isDisabled,
    nativeButton,
    render,
    style,
    role: "combobox" as const,
    "aria-haspopup": "listbox" as const,
    "aria-expanded": committed.open,
    "aria-controls": committed.open ? structure.meta.listboxId : undefined,
    "aria-readonly": isReadOnly || undefined,
    "aria-required": structure.required || undefined,
    "aria-disabled": isDisabled || undefined,
    "aria-invalid": resolvedAriaInvalid,
    "data-slot": "select-trigger",
    "data-size": size,
    "data-surface": structure.surface,
    "data-edge": structure.edge,
    "data-placeholder": showPlaceholder ? "" : undefined,
    "data-readonly": isReadOnly ? "" : undefined,
    "data-required": structure.required ? "" : undefined,
    "data-invalid": isInvalid ? "" : undefined,
    onMouseDown: handleAdaptedMouseDown,
    onClick: handleAdaptedClick,
    onKeyDown: handleAdaptedKeyDown,
    className: cn(ADAPTED_TRIGGER_CLASS, className),
  }

  if (structure.surface === "drawer") {
    return (
      <DrawerTrigger {...adaptedTriggerProps} {...props}>
        {children}
        {TRIGGER_CHEVRON_ICON}
      </DrawerTrigger>
    )
  }

  return (
    <SheetTrigger {...adaptedTriggerProps} {...props}>
      {children}
      {TRIGGER_CHEVRON_ICON}
    </SheetTrigger>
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
    props: {
      ...mergeProps<"span">(
        {
          className: cn("flex flex-1 text-left", className),
          children: resolvedLabel,
        },
        props,
      ),
      "data-slot": "select-value",
      "data-placeholder": isCommittedEmpty ? "" : undefined,
    },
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
 * Stateless value readout mirroring Base UI's 7-tier `Select.Value` precedence,
 * always reading `committedValue` (never an uncommitted Staged Draft) with zero
 * DOM registration and zero `keepMounted`.
 */
export function ResponsiveSelectValue({
  className,
  placeholder,
  children,
  render,
  ...props
}: ResponsiveSelectValueProps) {
  const structure = useResponsiveSelectStructure()
  const committed = useResponsiveSelectCommitted()

  const shouldWarn = shouldWarnMissingSelectLabelSource({
    value: committed.committedValue,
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
    value: committed.committedValue,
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
    committed.committedValue,
    structure.multiple,
    structure.meta.itemToStringValue,
  )
  const showPlaceholder =
    isCommittedEmpty && (structure.multiple || !structure.meta.hasNullItemLabel)

  if (structure.surface === "select") {
    return (
      <SelectValue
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

  return (
    <AdaptedSelectValue
      className={className}
      render={render}
      resolvedLabel={resolvedLabel}
      isCommittedEmpty={showPlaceholder}
      {...props}
    />
  )
}
