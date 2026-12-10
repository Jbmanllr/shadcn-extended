"use client"

import {
  createContext,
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
  DrawerSurfaceRoot,
  DrawerSurfaceTrigger,
} from "@/components/ui/drawer-surface"
import {
  PickerCommittedFormProxy,
  PickerFieldBoundary,
  computeCommittedProxyValue,
  usePickerFormField,
  type PickerFieldContextValue,
} from "@/components/ui/picker-form-field"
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
  EMPTY_MULTI_VALUE,
  MISSING_SELECT_LABEL_WARNING,
  NOOP,
  RETURN_FALSE,
  ADAPTIVE_SELECT_DEFAULT_MODAL,
  buildSelectItemsIndex,
  createSelectChangeEventDetails,
  hasEmptyStringSelectItemLabel,
  hasNullSelectItemLabel,
  hasSelectValue,
  isNodeWithinContainer,
  itemsMatch,
  matchSelectAutofillValue,
  normalizeSelectValue,
  resolveDrawerSnapPointsProps,
  resolveSelectValueLabel,
  shouldWarnMissingSelectLabelSource,
  toBooleanModal,
  warnedSelectLabelKeys,
  type AdaptiveSelectItems,
  type AdaptiveSelectSurface,
} from "@/components/ui/adaptive-select-helpers"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayDrawerSwipeDirection,
  type AdaptiveOverlayRootProps,
  type UseAdaptiveOverlayResult,
} from "@/hooks/use-adaptive-overlay"
import {
  type OverlayDrawerOptions,
  type OverlaySheetOptions,
  type OverlaySheetSurfaceAdapter,
  type OverlaySheetSurfaceTriggerProps,
  type OverlaySurfacePrimitiveActions,
  type OverlaySurfaceRenderProp,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  createBlockedTriggerHandlers,
  isPickerOpenTriggerKey,
  isReadonlyArray,
  serializeCommittedPickerValues,
} from "@/lib/picker-value-utils"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import {
  warnDevOnce,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

export {
  buildSelectItemsIndex,
  itemsMatch,
  resolveSelectValueLabel,
  toSelectMapKey,
  type ResolveSelectValueLabelOptions,
  type AdaptiveSelectItems,
  type AdaptiveSelectOptionGroup,
  type AdaptiveSelectOptionItem,
  type AdaptiveSelectSurface,
} from "@/components/ui/adaptive-select-helpers"

/**
 * Usage guardrails (ADR-0008):
 * - Use `AdaptiveSelect` for long lists (`>= 6` options) or rich rows
 *   (icon/avatar + subtitle/metadata) without search.
 * - Do NOT adapt short 2–4 option plain-text selects into a Drawer or Sheet —
 *   use `NativeSelect`, `ToggleGroup`, or unmodified stock `Select` instead.
 * - For searchable lists or collections exceeding ~30–50 items, use
 *   `AdaptiveCombobox` instead.
 */

export type AdaptiveSelectChangeEventDetails =
  | SelectPrimitive.Root.OpenChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | AdaptiveOverlayChangeEventDetails

export type AdaptiveSelectActions = OverlaySurfacePrimitiveActions

export type AdaptiveSelectDrawerProps = OverlayDrawerOptions

export type AdaptiveSelectSheetProps = OverlaySheetOptions

type SelectInputValue<
  Value,
  Multiple extends boolean | undefined,
> = Multiple extends true ? readonly Value[] : Value

type SelectOutputValue<
  Value,
  Multiple extends boolean | undefined,
> = Multiple extends true ? Value[] : Value | null

export interface AdaptiveSelectState<Value = unknown> {
  readonly surface: AdaptiveSelectSurface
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

export interface AdaptiveSelectControllerActions<Value = unknown> {
  readonly selectOption: (itemValue: Value) => void
  readonly commit: () => boolean
  readonly clear: () => void
  readonly reset: () => void
  readonly discard: () => void
  readonly cancel: () => void
  readonly close: () => boolean | void
}

export interface AdaptiveSelectMeta<Value = unknown> {
  readonly rootId: string | undefined
  readonly rootAriaInvalid: ComponentProps<"button">["aria-invalid"]
  readonly fieldAriaLabelledBy: string | undefined
  readonly fieldAriaDescribedBy: string | undefined
  readonly fieldTouched: boolean
  readonly fieldDirty: boolean
  readonly fieldFocused: boolean
  readonly fieldValid: boolean | null
  readonly onFieldFocus: (() => void) | undefined
  readonly onFieldBlur:
    ((relatedTarget: EventTarget | null) => void) | undefined
  readonly onPopupFieldBlur:
    ((relatedTarget: EventTarget | null) => void) | undefined
  readonly registerPopupElement: (node: HTMLDivElement | null) => void
  readonly listboxId: string
  readonly items: AdaptiveSelectItems | undefined
  readonly itemsIndex: ReadonlyMap<unknown, ReactNode> | undefined
  readonly hasNullItemLabel: boolean
  readonly hasEmptyStringItemLabel: boolean
  readonly itemToStringLabel: ((itemValue: Value) => string) | undefined
  readonly itemToStringValue: ((itemValue: Value) => string) | undefined
  readonly isItemEqualToValue:
    ((itemValue: Value, value: Value) => boolean) | undefined
  readonly highlightItemOnHover: boolean
}

export interface AdaptiveSelectContextValue<Value = unknown> {
  readonly state: AdaptiveSelectState<Value>
  readonly actions: AdaptiveSelectControllerActions<Value>
  readonly meta: AdaptiveSelectMeta<Value>
}

export interface AdaptiveSelectStructureValue<Value = unknown> {
  readonly surface: AdaptiveSelectSurface
  readonly edge: EdgeDirection | undefined
  readonly multiple: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly meta: AdaptiveSelectMeta<Value>
}

export interface AdaptiveSelectOverlayContextValue {
  readonly modal: OverlayModalMode
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly triggerRef: RefObject<HTMLElement | null>
  readonly setOpen: (open: boolean) => void
  readonly getTriggerProps: UseAdaptiveOverlayResult<"select">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"select">["getContentProps"]
}

const SELECT_CONTEXT_ERROR =
  "useAdaptiveSelect must be used within an AdaptiveSelect."

const AdaptiveSelectContext = createContext<AdaptiveSelectContextValue | null>(
  null,
)

const AdaptiveSelectStructureContext =
  createContext<AdaptiveSelectStructureValue | null>(null)

const AdaptiveSelectOverlayContext =
  createContext<AdaptiveSelectOverlayContextValue | null>(null)

const AdaptiveSelectCommittedValueContext = createContext<unknown>(undefined)
const AdaptiveSelectOpenContext = createContext<boolean>(false)

export function useAdaptiveSelect<
  Value = unknown,
>(): AdaptiveSelectContextValue<Value> {
  const ctx = use(AdaptiveSelectContext)
  if (ctx === null) {
    throw new Error(SELECT_CONTEXT_ERROR)
  }
  return ctx as AdaptiveSelectContextValue<Value>
}

export function useAdaptiveSelectStructure<
  Value = unknown,
>(): AdaptiveSelectStructureValue<Value> {
  const ctx = use(AdaptiveSelectStructureContext)
  if (ctx === null) {
    throw new Error(SELECT_CONTEXT_ERROR)
  }
  return ctx as AdaptiveSelectStructureValue<Value>
}

export function useAdaptiveSelectOverlay(): AdaptiveSelectOverlayContextValue {
  const ctx = use(AdaptiveSelectOverlayContext)
  if (ctx === null) {
    throw new Error(SELECT_CONTEXT_ERROR)
  }
  return ctx
}

function useAdaptiveSelectCommittedValue(): unknown {
  return use(AdaptiveSelectCommittedValueContext)
}

function useAdaptiveSelectOpen(): boolean {
  return use(AdaptiveSelectOpenContext)
}

interface AdaptiveSelectBaseProps<
  Value = string,
  Multiple extends boolean | undefined = false,
> {
  readonly value?: SelectInputValue<Value, Multiple> | null | undefined
  readonly defaultValue?: SelectInputValue<Value, Multiple> | null | undefined
  readonly resetValue?: SelectInputValue<Value, Multiple> | null | undefined
  /**
   * Called with the committed selection value. Intentionally omits Base UI's
   * `Select.Root.ChangeEventDetails` second argument (ADR-0005 / ADR-0008),
   * because staged commits happen via `AdaptiveSelectApply` and adapted
   * Drawer/Sheet selections run on the dedicated WAI-ARIA listbox rather than
   * `Select.Root`.
   */
  readonly onValueChange?:
    ((value: SelectOutputValue<Value, Multiple>) => void) | undefined
  readonly multiple?: Multiple | undefined
  readonly items?: AdaptiveSelectItems<Value> | undefined
  readonly itemToStringLabel?: ((itemValue: Value) => string) | undefined
  readonly itemToStringValue?: ((itemValue: Value) => string) | undefined
  readonly isItemEqualToValue?:
    ((itemValue: Value, value: Value) => boolean) | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: AdaptiveSelectChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<AdaptiveSelectActions | null> | undefined
  readonly modal?: ResponsiveModalProp<AdaptiveSelectSurface> | undefined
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
  readonly drawerProps?: AdaptiveSelectDrawerProps | undefined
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

export type AdaptiveSelectProps<
  Value = string,
  Multiple extends boolean | undefined = false,
  TBreakpoint extends string = Breakpoint,
> = AdaptiveSelectBaseProps<Value, Multiple> &
  SheetSurfaceOptInProps<
    "select",
    OverlaySheetSurfaceAdapter,
    AdaptiveSelectSheetProps,
    TBreakpoint
  >

/**
 * Dual-engine single-root responsive select (ADR-0008 / ADR-0018):
 * - On `"select"` (Native Surface), delegates to unmodified host `Select`,
 *   scoping `align`, `side`, and `alignItemWithTrigger` to `"select"` and
 *   guarding against Base UI 1.9.0 `readonly-select-opens`.
 * - On `"drawer"`, delegates to isolated `DrawerSurfaceRoot` / `DrawerSurfaceContent`
 *   (unconditional `VirtualKeyboardProvider`, `0 B` stock `Sheet` by default).
 * - On opt-in `"sheet"` (when `sheetSurface={sheetSurface}` is passed),
 *   delegates to `sheetSurface` housing `ResponsivePickerFrame` and a dedicated
 *   WAI-ARIA listbox — never mounting `@base-ui/react/select` inside Drawer or Sheet.
 */
export function AdaptiveSelect<
  Value = string,
  Multiple extends boolean | undefined = false,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  sheetSurface,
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
  actionsRef: callerActionsRef,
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
}: AdaptiveSelectProps<Value, Multiple, TBreakpoint>) {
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

  const fieldDisabledRef = useRef(false)
  const { onOverlayOpenChange, bindCommitOpenChange } =
    useSelectionCommitOpenChangeBridge<AdaptiveSelectChangeEventDetails>({
      onOpenChange: onOpenChangeProp,
      preventOpen: disabled || readOnly,
    })

  const handleGuardedOverlayOpenChange = useCallback(
    (nextOpen: boolean, details: AdaptiveSelectChangeEventDetails) => {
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

  const overlay = useAdaptiveOverlay<"select", unknown, TBreakpoint>({
    responsive: responsive as
      ResponsiveOverlayInput<"select", TBreakpoint> | undefined,
    nativeSurface: "select",
    allowSheet: sheetSurface !== undefined,
    open: openProp,
    defaultOpen,
    onOpenChange: handleGuardedOverlayOpenChange,
    onOpenChangeComplete,
    modal: modalProp,
    defaultModal: ADAPTIVE_SELECT_DEFAULT_MODAL,
    componentName: "AdaptiveSelect",
  })

  useIsomorphicLayoutEffect(() => {
    if (callerActionsRef === undefined) {
      return
    }
    const actions = overlay.actionsRef.current
    callerActionsRef.current = actions
    return () => {
      if (callerActionsRef.current === actions) {
        callerActionsRef.current = null
      }
    }
  }, [callerActionsRef, overlay.actionsRef])

  const surface: AdaptiveSelectSurface = overlay.surface
  const edge: EdgeDirection | undefined = overlay.edge
  const swipeDirection: AdaptiveOverlayDrawerSwipeDirection =
    overlay.drawerSwipeDirection
  const overlayRootProps = overlay.getRootProps()
  const overlayContextValue = useMemo<AdaptiveSelectOverlayContextValue>(
    () => ({
      modal: overlay.modal,
      sheetSurface,
      triggerRef: overlay.triggerRef,
      setOpen: overlay.setOpen,
      getTriggerProps: overlay.getTriggerProps,
      getContentProps: overlay.getContentProps,
    }),
    [
      overlay.getContentProps,
      overlay.getTriggerProps,
      overlay.modal,
      overlay.setOpen,
      overlay.triggerRef,
      sheetSurface,
    ],
  )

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
      const cloned =
        multiple && isReadonlyArray(nextValue) ? [...nextValue] : nextValue
      onValueChange?.(cloned as SelectOutputValue<Value, Multiple>)
    },
    [multiple, onValueChange],
  )

  const handleCommitCancel = useCallback(
    (
      draft: Value | readonly Value[] | null,
      details?: SelectionCommitOpenChangeDetails,
    ) => {
      const cloned = multiple && isReadonlyArray(draft) ? [...draft] : draft
      onCancel?.(cloned as SelectOutputValue<Value, Multiple>, details)
    },
    [multiple, onCancel],
  )

  const overlayOnOpenChangeRef = useRef(overlayRootProps.onOpenChange)
  useIsomorphicLayoutEffect(() => {
    overlayOnOpenChangeRef.current = overlayRootProps.onOpenChange
  }, [overlayRootProps.onOpenChange])
  const closeOverlay = useCallback(() => {
    overlayOnOpenChangeRef.current(
      false,
      createSelectChangeEventDetails("imperative-action"),
    )
  }, [])

  const commit = useSelectionCommit<Value | readonly Value[] | null>({
    value: controlledValue,
    defaultValue: initialDefaultValue,
    resetValue: normalizedResetValue,
    isControlled,
    emptyValue: multiple ? EMPTY_MULTI_VALUE : null,
    onValueChange: handleCommitValueChange,
    open: overlay.open,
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
    requestClose: closeOverlay,
    onCancel: onCancel !== undefined ? handleCommitCancel : undefined,
    onDirtyDismissAttempt,
  })

  useIsomorphicLayoutEffect(() => {
    bindCommitOpenChange(commit.handleOpenChange)
  }, [bindCommitOpenChange, commit.handleOpenChange])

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
      if (!overlay.open && commit.state.mode === "staged") {
        eventDetails?.cancel?.()
        return
      }
      // On Native Surface, SelectItem's own item-press handler owns the single
      // authoritative close request; avoid emitting a duplicate imperative close.
      commit.actions.select(nextValue, { close: false })
    },
    [commit.actions, commit.state.mode, disabled, overlay.open, readOnly],
  )

  // When adapted OR staged on Native Surface, AdaptiveSelect owns committed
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
        <AdaptiveSelectSurfaceTree
          fieldContext={fieldContext}
          fieldDisabledRef={fieldDisabledRef}
          triggerRef={overlay.triggerRef}
          overlayOpen={overlay.open}
          overlayRootProps={overlayRootProps}
          overlayContextValue={overlayContextValue}
          closeOverlay={closeOverlay}
          sheetSurface={sheetSurface}
          commit={commit}
          isControlled={isControlled}
          surface={surface}
          edge={edge}
          swipeDirection={swipeDirection}
          ownsCommittedFormProxy={ownsCommittedFormProxy}
          serializedCommittedValues={serializedCommittedValues}
          proxyInputValue={proxyInputValue}
          selectOption={selectOption}
          handleCommitValueChange={handleCommitValueChange}
          isEqual={isEqual}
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
        >
          {children}
        </AdaptiveSelectSurfaceTree>
      )}
    </PickerFieldBoundary>
  )
}

interface AdaptiveSelectSurfaceTreeProps<Value> {
  readonly fieldContext: PickerFieldContextValue
  readonly fieldDisabledRef: RefObject<boolean>
  readonly triggerRef: RefObject<HTMLElement | null>
  readonly overlayOpen: boolean
  readonly overlayRootProps: AdaptiveOverlayRootProps
  readonly overlayContextValue: AdaptiveSelectOverlayContextValue
  readonly closeOverlay: () => void
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly commit: UseSelectionCommitResult<Value | readonly Value[] | null>
  readonly isControlled: boolean
  readonly surface: AdaptiveSelectSurface
  readonly edge: EdgeDirection | undefined
  readonly swipeDirection: AdaptiveOverlayDrawerSwipeDirection
  readonly ownsCommittedFormProxy: boolean
  readonly serializedCommittedValues: readonly string[]
  readonly proxyInputValue: string
  readonly selectOption: (itemValue: Value) => void
  readonly handleCommitValueChange: (
    nextValue: Value | readonly Value[] | null,
  ) => void
  readonly isEqual: (
    a: Value | readonly Value[] | null,
    b: Value | readonly Value[] | null,
  ) => boolean
  readonly handleNativeValueChange: (
    nextValue: Value | readonly Value[] | null,
    eventDetails?: SelectPrimitive.Root.ChangeEventDetails,
  ) => void
  readonly handleNativeFormReset: () => void
  readonly getResetProxyValue: () => string
  readonly id: string | undefined
  readonly rootAriaInvalid: ComponentProps<"button">["aria-invalid"]
  readonly listboxId: string
  readonly items: AdaptiveSelectItems<Value> | undefined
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
  readonly drawerProps: AdaptiveSelectDrawerProps | undefined
  readonly sheetProps: AdaptiveSelectSheetProps | undefined
  readonly children: ReactNode
}

function AdaptiveSelectSurfaceTree<Value>({
  fieldContext,
  fieldDisabledRef,
  triggerRef,
  overlayOpen,
  overlayRootProps,
  overlayContextValue,
  closeOverlay,
  sheetSurface,
  commit,
  isControlled,
  surface,
  edge,
  swipeDirection,
  ownsCommittedFormProxy,
  serializedCommittedValues,
  proxyInputValue,
  selectOption,
  handleCommitValueChange,
  isEqual,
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
  children,
}: AdaptiveSelectSurfaceTreeProps<Value>) {
  const effectiveDisabled = disabled || fieldContext.disabled
  const isSelectionLocked = effectiveDisabled || readOnly
  const effectiveId = id ?? fieldContext.controlId
  const effectiveAriaInvalid = rootAriaInvalid ?? fieldContext.ariaInvalid
  const fieldTouched = fieldContext.touched
  const fieldDirty = fieldContext.dirty
  const fieldFocused = fieldContext.focused
  const fieldValid = fieldContext.valid
  const fieldBridgeOnFocus = fieldContext.onFocus
  const fieldBridgeOnBlur = fieldContext.onBlur
  const popupElementRef = useRef<HTMLDivElement | null>(null)

  const registerPopupElement = useCallback((node: HTMLDivElement | null) => {
    popupElementRef.current = node
  }, [])

  const onFieldBlur = useMemo(
    () =>
      fieldBridgeOnBlur !== undefined
        ? (relatedTarget: EventTarget | null) => {
            if (isNodeWithinContainer(popupElementRef.current, relatedTarget)) {
              return
            }
            fieldBridgeOnBlur()
          }
        : undefined,
    [fieldBridgeOnBlur],
  )

  const onPopupFieldBlur = useMemo(
    () =>
      fieldBridgeOnBlur !== undefined
        ? (relatedTarget: EventTarget | null) => {
            if (
              isNodeWithinContainer(popupElementRef.current, relatedTarget) ||
              isNodeWithinContainer(triggerRef.current, relatedTarget)
            ) {
              return
            }
            fieldBridgeOnBlur()
          }
        : undefined,
    [fieldBridgeOnBlur, triggerRef],
  )

  const { actions: rawCommitActions, setCommittedValue } = commit
  const committedValueRef = useRef(commit.state.committedValue)
  useIsomorphicLayoutEffect(() => {
    committedValueRef.current = commit.state.committedValue
  }, [commit.state.committedValue])

  const handleProxyAutofill = useCallback(
    (nextText: string) => {
      if (effectiveDisabled || readOnly || multiple) {
        return
      }
      const matched = matchSelectAutofillValue(
        nextText,
        items,
        itemToStringValue,
        itemToStringLabel,
      )
      if (matched === undefined || matched === null) {
        return
      }
      if (!isEqual(matched, committedValueRef.current)) {
        rawCommitActions.discard()
        handleCommitValueChange(matched)
        if (!isControlled) {
          committedValueRef.current = matched
          setCommittedValue(matched)
        }
      }
    },
    [
      effectiveDisabled,
      handleCommitValueChange,
      isControlled,
      isEqual,
      itemToStringLabel,
      itemToStringValue,
      items,
      multiple,
      rawCommitActions,
      readOnly,
      setCommittedValue,
    ],
  )

  const guardedCommitContextValue = useMemo(() => {
    if (!isSelectionLocked) {
      return commit.contextValue
    }
    return {
      ...commit.contextValue,
      state: {
        ...commit.contextValue.state,
        canCommit: false,
        canClear: false,
        canReset: false,
      },
      actions: {
        ...commit.contextValue.actions,
        select: NOOP,
        commit: RETURN_FALSE,
        clear: NOOP,
        reset: NOOP,
      },
    }
  }, [commit.contextValue, isSelectionLocked])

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

  const selectState = useMemo<AdaptiveSelectState<Value>>(
    () => ({
      surface,
      edge,
      open: overlayOpen,
      value: guardedCommitContextValue.state.value,
      committedValue: guardedCommitContextValue.state.committedValue,
      resetValue: guardedCommitContextValue.state.resetValue,
      mode: guardedCommitContextValue.state.mode,
      isDirty: guardedCommitContextValue.state.isDirty,
      isEmpty: guardedCommitContextValue.state.isEmpty,
      canClear: guardedCommitContextValue.state.canClear,
      canReset: guardedCommitContextValue.state.canReset,
      multiple,
      disabled: effectiveDisabled,
      readOnly,
      required,
    }),
    [
      edge,
      effectiveDisabled,
      guardedCommitContextValue.state.canClear,
      guardedCommitContextValue.state.canReset,
      guardedCommitContextValue.state.committedValue,
      guardedCommitContextValue.state.isDirty,
      guardedCommitContextValue.state.isEmpty,
      guardedCommitContextValue.state.mode,
      guardedCommitContextValue.state.resetValue,
      guardedCommitContextValue.state.value,
      multiple,
      overlayOpen,
      readOnly,
      required,
      surface,
    ],
  )

  const selectActions = useMemo<AdaptiveSelectControllerActions<Value>>(
    () => ({
      selectOption,
      commit: guardedCommitContextValue.actions.commit,
      clear: guardedCommitContextValue.actions.clear,
      reset: guardedCommitContextValue.actions.reset,
      discard: guardedCommitContextValue.actions.discard,
      cancel: guardedCommitContextValue.actions.cancel,
      close: closeOverlay,
    }),
    [
      closeOverlay,
      guardedCommitContextValue.actions.cancel,
      guardedCommitContextValue.actions.clear,
      guardedCommitContextValue.actions.commit,
      guardedCommitContextValue.actions.discard,
      guardedCommitContextValue.actions.reset,
      selectOption,
    ],
  )

  const selectMeta = useMemo<AdaptiveSelectMeta<Value>>(
    () => ({
      rootId: effectiveId,
      rootAriaInvalid: effectiveAriaInvalid,
      fieldAriaLabelledBy: fieldContext.ariaLabelledBy,
      fieldAriaDescribedBy: fieldContext.ariaDescribedBy,
      fieldTouched,
      fieldDirty,
      fieldFocused,
      fieldValid,
      onFieldFocus: fieldBridgeOnFocus,
      onFieldBlur,
      onPopupFieldBlur,
      registerPopupElement,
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
      fieldBridgeOnFocus,
      fieldContext.ariaDescribedBy,
      fieldContext.ariaLabelledBy,
      fieldDirty,
      fieldFocused,
      fieldTouched,
      fieldValid,
      hasEmptyStringItemLabel,
      hasNullItemLabel,
      highlightItemOnHover,
      isItemEqualToValue,
      itemToStringLabel,
      itemToStringValue,
      items,
      itemsIndex,
      listboxId,
      onFieldBlur,
      onPopupFieldBlur,
      registerPopupElement,
    ],
  )

  const selectStructure = useMemo<AdaptiveSelectStructureValue<Value>>(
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

  const selectContextValue = useMemo<AdaptiveSelectContextValue<Value>>(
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
        modal={toBooleanModal(overlayContextValue.modal)}
        highlightItemOnHover={highlightItemOnHover}
        items={items as SelectPrimitive.Root.Props<Value, boolean>["items"]}
        itemToStringLabel={itemToStringLabel}
        itemToStringValue={itemToStringValue}
        isItemEqualToValue={isItemEqualToValue}
        value={commit.state.value}
        onValueChange={handleNativeValueChange}
        open={overlayRootProps.open}
        onOpenChange={
          overlayRootProps.onOpenChange as SelectPrimitive.Root.Props<
            Value,
            boolean
          >["onOpenChange"]
        }
        onOpenChangeComplete={overlayRootProps.onOpenChangeComplete}
        actionsRef={overlayRootProps.actionsRef}
      >
        {children}
      </Select>
    )
  } else if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetRoot = sheetSurface.Root
    surfaceRoot = (
      <SheetRoot
        open={overlayRootProps.open}
        modal={overlayContextValue.modal}
        disablePointerDismissal={sheetProps?.disablePointerDismissal}
        onOpenChange={overlayRootProps.onOpenChange}
        onOpenChangeComplete={overlayRootProps.onOpenChangeComplete}
        actionsRef={overlayRootProps.actionsRef}
      >
        {children}
      </SheetRoot>
    )
  } else {
    const snapPointsProps = resolveDrawerSnapPointsProps(
      drawerProps,
      surface,
      edge,
    )
    surfaceRoot = (
      <DrawerSurfaceRoot
        open={overlayRootProps.open}
        edge={edge}
        modal={overlayContextValue.modal}
        swipeDirection={swipeDirection}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        disablePointerDismissal={drawerProps?.disablePointerDismissal}
        onOpenChange={
          overlayRootProps.onOpenChange as DrawerPrimitive.Root.Props["onOpenChange"]
        }
        onOpenChangeComplete={overlayRootProps.onOpenChangeComplete}
        actionsRef={overlayRootProps.actionsRef}
        snapPoints={snapPointsProps.snapPoints}
        snapPoint={snapPointsProps.snapPoint}
        defaultSnapPoint={snapPointsProps.defaultSnapPoint}
        onSnapPointChange={
          snapPointsProps.onSnapPointChange as DrawerPrimitive.Root.Props["onSnapPointChange"]
        }
        snapToSequentialPoints={snapPointsProps.snapToSequentialPoints}
      >
        {children}
      </DrawerSurfaceRoot>
    )
  }

  return (
    <AdaptiveSelectOverlayContext value={overlayContextValue}>
      <SelectionCommitProvider value={guardedCommitContextValue}>
        <AdaptiveSelectStructureContext
          value={selectStructure as AdaptiveSelectStructureValue}
        >
          <AdaptiveSelectOpenContext value={overlayOpen}>
            <AdaptiveSelectCommittedValueContext
              value={commit.state.committedValue}
            >
              <AdaptiveSelectContext
                value={selectContextValue as AdaptiveSelectContextValue}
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
                    onAutofill={handleProxyAutofill}
                  />
                ) : null}
              </AdaptiveSelectContext>
            </AdaptiveSelectCommittedValueContext>
          </AdaptiveSelectOpenContext>
        </AdaptiveSelectStructureContext>
      </SelectionCommitProvider>
    </AdaptiveSelectOverlayContext>
  )
}

export type AdaptiveSelectTriggerState = SelectPrimitive.Trigger.State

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
  render: AdaptiveSelectTriggerProps["render"],
  size: "sm" | "default",
  nativeButton: boolean,
  triggerState: AdaptiveSelectTriggerState,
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

export interface AdaptiveSelectTriggerProps extends Omit<
  ComponentProps<typeof SelectTrigger>,
  "className" | "render" | "style"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: AdaptiveSelectTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveSelectTriggerState>
    | undefined
}

/**
 * Trigger button for `AdaptiveSelect`.
 * - On `"select"` (Native Surface), delegates to unmodified host `SelectTrigger`.
 * - On `"drawer"` and `"sheet"`, composes unmodified stock `Button`
 *   (`variant="outline"`, matching `size`) via `ResponsiveAdaptedOverlayTrigger`
 *   plus a hoisted chevron icon (zero inert `<Select>` shell, zero `dark:` or
 *   `base-nova` class forks), exposing `role="combobox"`, `aria-haspopup="listbox"`,
 *   `aria-expanded`, `aria-controls`, and Base UI `SelectTriggerState` parity.
 */
export function AdaptiveSelectTrigger({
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
}: AdaptiveSelectTriggerProps) {
  const overlay = useAdaptiveSelectOverlay()
  const structure = useAdaptiveSelectStructure()
  const committedValue = useAdaptiveSelectCommittedValue()
  const isOpen = useAdaptiveSelectOpen()
  const { getTriggerProps } = overlay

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

  const overlayTriggerProps = useMemo(
    () => getTriggerProps(),
    [getTriggerProps],
  )
  const mergedTriggerRef = useMergedRefs<HTMLButtonElement>(
    overlayTriggerProps.ref,
    ref,
  )

  const handleTriggerFocus: AdaptiveSelectTriggerProps["onFocus"] =
    onFocus !== undefined || structure.meta.onFieldFocus !== undefined
      ? (event) => {
          onFocus?.(event)
          structure.meta.onFieldFocus?.()
        }
      : undefined

  const handleTriggerBlur: AdaptiveSelectTriggerProps["onBlur"] =
    onBlur !== undefined || structure.meta.onFieldBlur !== undefined
      ? (event) => {
          onBlur?.(event)
          structure.meta.onFieldBlur?.(event.relatedTarget)
        }
      : undefined

  if (structure.surface === "select") {
    const blockedHandlers = createBlockedTriggerHandlers(
      isBlocked,
      onClick,
      onKeyDown,
    )
    return (
      <SelectTrigger
        ref={mergedTriggerRef}
        {...(resolvedId !== undefined ? { id: resolvedId } : {})}
        size={size}
        disabled={isDisabled}
        nativeButton={nativeButton}
        render={render}
        style={style}
        {...(resolvedAriaLabelledBy !== undefined
          ? { "aria-labelledby": resolvedAriaLabelledBy }
          : {})}
        {...(resolvedAriaDescribedBy !== undefined
          ? { "aria-describedby": resolvedAriaDescribedBy }
          : {})}
        {...(isReadOnly ? { "aria-readonly": true } : {})}
        {...(structure.required ? { "aria-required": true } : {})}
        {...(resolvedAriaInvalid !== undefined
          ? { "aria-invalid": resolvedAriaInvalid }
          : {})}
        data-surface="select"
        data-readonly={isReadOnly ? "" : undefined}
        data-required={structure.required ? "" : undefined}
        data-invalid={isInvalid ? "" : undefined}
        data-placeholder={showPlaceholder ? "" : undefined}
        {...(handleTriggerFocus !== undefined
          ? { onFocus: handleTriggerFocus }
          : {})}
        {...(handleTriggerBlur !== undefined
          ? { onBlur: handleTriggerBlur }
          : {})}
        onMouseDown={(event) => {
          onMouseDown?.(event)
          if (isBlocked) {
            event.preventDefault()
          }
        }}
        onClick={(event) => {
          blockedHandlers.onClick(event)
          if (!event.defaultPrevented) {
            overlayTriggerProps.onClick(event)
          }
        }}
        onKeyDown={blockedHandlers.onKeyDown}
        className={className}
        {...props}
      >
        {children}
      </SelectTrigger>
    )
  }

  const handleAdaptedKeyDown: NonNullable<
    AdaptiveSelectTriggerProps["onKeyDown"]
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
      overlay.setOpen(true)
    }
  }

  const handleAdaptedClick: NonNullable<
    AdaptiveSelectTriggerProps["onClick"]
  > = (event) => {
    onClick?.(event)
    if (isBlocked) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (!event.defaultPrevented) {
      overlayTriggerProps.onClick(event)
    }
  }

  const handleAdaptedMouseDown: NonNullable<
    AdaptiveSelectTriggerProps["onMouseDown"]
  > = (event) => {
    onMouseDown?.(event)
    if (isBlocked) {
      event.preventDefault()
    }
  }

  const triggerState: AdaptiveSelectTriggerState = {
    open: isOpen,
    disabled: isDisabled,
    readOnly: isReadOnly,
    popupSide: null,
    value: committedValue,
    placeholder: showPlaceholder,
    valid: isInvalid ? false : structure.meta.fieldValid,
    touched: structure.meta.fieldTouched,
    dirty: structure.meta.fieldDirty,
    filled: !isCommittedEmpty,
    focused: structure.meta.fieldFocused,
  }
  const resolvedStyle =
    typeof style === "function" ? style(triggerState) : style
  const resolvedRender = resolveAdaptedTriggerRender(
    render,
    size,
    nativeButton,
    triggerState,
  )

  const sharedAdaptedProps = {
    edge: structure.edge,
    ref: mergedTriggerRef,
    id: resolvedId,
    disabled: isDisabled,
    nativeButton,
    ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
    role: "combobox" as const,
    "aria-haspopup": "listbox" as const,
    "aria-expanded": isOpen,
    "aria-controls": isOpen ? structure.meta.listboxId : undefined,
    "aria-labelledby": resolvedAriaLabelledBy,
    "aria-describedby": resolvedAriaDescribedBy,
    "aria-readonly": isReadOnly || undefined,
    "aria-required": structure.required || undefined,
    "aria-disabled": isDisabled || undefined,
    "aria-invalid": resolvedAriaInvalid,
    "data-slot": "select-trigger",
    "data-size": size,
    "data-placeholder": showPlaceholder ? "" : undefined,
    "data-readonly": isReadOnly ? "" : undefined,
    "data-required": structure.required ? "" : undefined,
    "data-invalid": isInvalid ? "" : undefined,
    onMouseDown: handleAdaptedMouseDown,
    onClick: handleAdaptedClick,
    onKeyDown: handleAdaptedKeyDown,
    onFocus: handleTriggerFocus,
    onBlur: handleTriggerBlur,
    className: cn(ADAPTED_TRIGGER_CLASS, className),
  }

  if (structure.surface === "sheet" && overlay.sheetSurface !== undefined) {
    const SheetTriggerPart = overlay.sheetSurface.Trigger
    return (
      <SheetTriggerPart
        {...(props as Omit<
          OverlaySheetSurfaceTriggerProps,
          keyof typeof sharedAdaptedProps | "render"
        >)}
        {...sharedAdaptedProps}
        render={resolvedRender as OverlaySurfaceRenderProp | undefined}
      >
        {children}
        {ADAPTED_TRIGGER_CHEVRON}
      </SheetTriggerPart>
    )
  }

  return (
    <DrawerSurfaceTrigger
      {...sharedAdaptedProps}
      render={resolvedRender}
      {...props}
    >
      {children}
      {ADAPTED_TRIGGER_CHEVRON}
    </DrawerSurfaceTrigger>
  )
}

export interface AdaptiveSelectValueProps extends Omit<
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
export function AdaptiveSelectValue({
  className,
  placeholder,
  children,
  render,
  ref,
  ...props
}: AdaptiveSelectValueProps) {
  const structure = useAdaptiveSelectStructure()
  const committedValue = useAdaptiveSelectCommittedValue()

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
