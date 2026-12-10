"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Combobox } from "@base-ui/react/combobox"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { DrawerSurfaceRoot } from "@/components/ui/drawer-surface"
import {
  PickerCommittedFormProxy,
  PickerFieldBoundary,
  computeCommittedProxyValue,
  usePickerFormField,
  type PickerFieldContextValue,
} from "@/components/ui/picker-form-field"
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
  type SelectionCommitOpenChangeDetails,
  type StagedDismissPolicy,
  type UseSelectionCommitResult,
} from "@/components/ui/selection-commit"
import {
  DEFAULT_COMBOBOX_MODAL,
  EMPTY_ACTIVE_INPUT_EDIT,
  EMPTY_VALUES,
  INACTIVE_INPUT_EDIT,
  NOOP,
  RETURN_FALSE,
  AdaptiveComboboxCommittedContext,
  AdaptiveComboboxContext,
  AdaptiveComboboxHasInputContext,
  AdaptiveComboboxOpenContext,
  AdaptiveComboboxOverlayContext,
  AdaptiveComboboxStaticContext,
  AdaptiveComboboxTitleIdContext,
  buildComboboxItemsIndex,
  createComboboxChangeEventDetails,
  hasNullComboboxItemLabel,
  isComboboxNodeContained,
  isComboboxValueEmpty,
  isImeComposingEvent,
  matchComboboxAutofillValue,
  normalizeComboboxValue,
  resolveComboboxDrawerSnapPointsProps,
  resolveComboboxValueLabel,
  toBooleanModal,
  warnedComboboxKeys,
  type PolymorphicComboboxInputProps,
  type AdaptiveComboboxActions,
  type AdaptiveComboboxCommittedValue,
  type AdaptiveComboboxContextValue,
  type AdaptiveComboboxDrawerProps,
  type AdaptiveComboboxMeta,
  type AdaptiveComboboxOverlayContextValue,
  type AdaptiveComboboxSheetProps,
  type AdaptiveComboboxState,
  type AdaptiveComboboxStaticValue,
  type AdaptiveComboboxSurface,
  type UncontrolledInputEditState,
} from "@/components/ui/adaptive-combobox-helpers"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayDrawerSwipeDirection,
  type AdaptiveOverlayRootProps,
} from "@/hooks/use-adaptive-overlay"
import { useInputCapability } from "@/hooks/use-input-capability"
import {
  type OverlaySheetSurfaceAdapter,
  type OverlaySurfacePrimitiveActions,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  isReadonlyArray,
  serializeCommittedPickerValues,
} from "@/lib/picker-value-utils"
import {
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
  useTitleRegistry,
} from "@/lib/react-utils"
import {
  normalizeSurfaceKind,
  warnDevOnce,
  type Breakpoint,
  type EdgeDirection,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

export {
  ComboboxContentScopeContext,
  createComboboxItems,
  guardComboboxImeKeyDown,
  useComboboxAnchor,
  useComboboxFilter,
  useIsInsideComboboxContent,
  useAdaptiveComboboxCommitted,
  useAdaptiveComboboxContext,
  useAdaptiveComboboxHasInput,
  useAdaptiveComboboxOpen,
  useAdaptiveComboboxOverlay,
  useAdaptiveComboboxStatic,
  useAdaptiveComboboxTitleId,
  type AdaptiveComboboxDrawerProps,
  type AdaptiveComboboxItemCollection,
  type AdaptiveComboboxSheetProps,
  type AdaptiveComboboxSurface,
} from "@/components/ui/adaptive-combobox-helpers"

type ComboboxOutputValue<
  Value,
  Multiple extends boolean | undefined,
> = Multiple extends true ? Value[] : Value | null

type ComboboxInputValue<
  Value,
  Multiple extends boolean | undefined,
> = Multiple extends true ? readonly Value[] : Value | null

type AdaptiveComboboxBaseProps<
  Value = unknown,
  Multiple extends boolean | undefined = false,
  Item = Value,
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
    | ((open: boolean, eventDetails: AdaptiveOverlayChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  /** Per-Surface modal configuration. Defaults to `{ combobox: false, drawer: true, sheet: true }`. */
  readonly modal?: ResponsiveModalProp<AdaptiveComboboxSurface> | undefined
  readonly drawerProps?: AdaptiveComboboxDrawerProps | undefined
  readonly actionsRef?:
    RefObject<OverlaySurfacePrimitiveActions | null> | undefined
}

export type AdaptiveComboboxProps<
  Value = unknown,
  Multiple extends boolean | undefined = false,
  Item = Value,
  TBreakpoint extends string = Breakpoint,
> = AdaptiveComboboxBaseProps<Value, Multiple, Item> &
  SheetSurfaceOptInProps<
    "combobox",
    OverlaySheetSurfaceAdapter,
    AdaptiveComboboxSheetProps,
    TBreakpoint
  >

/**
 * Adaptive Combobox unifying single and `multiple` selection on one generic
 * `<Combobox.Root inline={surface !== "combobox"}>` across `"combobox"`,
 * `"drawer"` (`0 B` stock `Sheet` default), and opt-in `"sheet"` (`sheetSurface`):
 * - Supports Pattern A (page `AdaptiveComboboxInput` or `AdaptiveComboboxChips`
 *   + `ChipsInput` paired with `AdaptiveComboboxSearch` inside `Content`) and
 *   Pattern B (page `AdaptiveComboboxTrigger` paired with `AdaptiveComboboxInput`
 *   inside `Content`) while preserving Base UI's single `<Combobox.Input>` invariant.
 * - Syncs with `useAdaptiveOverlay()` (including isolated `DrawerSurfaceContent`
 *   unconditional `VirtualKeyboardProvider` across all four Edge Directions) and
 *   Tier 2 `useSelectionCommit` (`"immediate"` default for single, staged
 *   Drawer/Sheet default for `multiple`).
 */
export function AdaptiveCombobox<
  Value = unknown,
  Multiple extends boolean | undefined = false,
  Item = Value,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  sheetSurface,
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
  actionsRef: callerActionsRef,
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
  filteredItems,
  itemToStringLabel,
  itemToStringValue,
  isItemEqualToValue,
  highlightItemOnHover: highlightItemOnHoverProp,
  virtualized = false,
  disabled = false,
  readOnly = false,
  children,
  ...rootProps
}: AdaptiveComboboxProps<Value, Multiple, Item, TBreakpoint>) {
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
  const filteredItemsIndex = useMemo(
    () => buildComboboxItemsIndex(filteredItems),
    [filteredItems],
  )
  const hasNullItemLabel = hasNullComboboxItemLabel(
    items,
    itemsIndex,
    filteredItems,
    filteredItemsIndex,
  )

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

  const hasPageInputRef = useRef(false)
  const hasPageInputListenersRef = useRef<Set<() => void> | null>(null)
  const subscribeHasPageInput = useCallback((listener: () => void) => {
    let listeners = hasPageInputListenersRef.current
    if (listeners === null) {
      listeners = new Set()
      hasPageInputListenersRef.current = listeners
    }
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])
  const getHasPageInput = useCallback(() => hasPageInputRef.current, [])
  const currentInputValueRef = useRef("")
  const surfaceRef = useRef<AdaptiveComboboxSurface>("combobox")
  const isInputInsideContentRef = useRef(false)
  const controllerOpenRef = useRef(Boolean(openProp ?? defaultOpen))
  const isOpenControlledRef = useRef(openProp !== undefined)
  const isInputControlledRef = useRef(isInputControlled)
  const uncontrolledEditActiveRef = useRef(uncontrolledEdit.active)
  const pendingControlledCloseInputClearRef = useRef(false)
  const cancelPendingCloseClearRef = useRef<(() => void) | null>(null)

  const { onOverlayOpenChange, bindCommitOpenChange } =
    useSelectionCommitOpenChangeBridge<AdaptiveOverlayChangeEventDetails>({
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
    (nextOpen: boolean, details: AdaptiveOverlayChangeEventDetails) => {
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

  const handleOpenChangeComplete = (nextOpen: boolean) => {
    if (!nextOpen && !controllerOpenRef.current) {
      if (
        surfaceRef.current !== "combobox" &&
        currentInputValueRef.current.length > 0
      ) {
        const details = createComboboxChangeEventDetails({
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

  const overlay = useAdaptiveOverlay<"combobox", unknown, TBreakpoint>({
    responsive: responsive as
      ResponsiveOverlayInput<"combobox", TBreakpoint> | undefined,
    nativeSurface: "combobox",
    allowSheet: sheetSurface !== undefined,
    open: openProp,
    defaultOpen,
    onOpenChange: handleGuardedOverlayOpenChange,
    onOpenChangeComplete: handleOpenChangeComplete,
    modal,
    defaultModal: DEFAULT_COMBOBOX_MODAL,
    componentName: "AdaptiveCombobox",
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

  const surface: AdaptiveComboboxSurface = overlay.surface
  const isAdapted = surface !== "combobox"
  const pickerSurface = normalizeSurfaceKind(surface)
  const edge: EdgeDirection | undefined = overlay.edge
  const swipeDirection: AdaptiveOverlayDrawerSwipeDirection =
    overlay.drawerSwipeDirection
  const overlayRootProps = overlay.getRootProps()
  const overlayContextValue = useMemo<AdaptiveComboboxOverlayContextValue>(
    () => ({
      modal: overlay.modal,
      sheetSurface,
      triggerRef: overlay.triggerRef,
      getTriggerProps: overlay.getTriggerProps,
      getContentProps: overlay.getContentProps,
    }),
    [
      overlay.getContentProps,
      overlay.getTriggerProps,
      overlay.modal,
      overlay.triggerRef,
      sheetSurface,
    ],
  )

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
      const cloned =
        isMultiple && isReadonlyArray(normalized) ? [...normalized] : normalized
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

  const overlayOnOpenChangeRef = useRef(overlayRootProps.onOpenChange)
  useIsomorphicLayoutEffect(() => {
    overlayOnOpenChangeRef.current = overlayRootProps.onOpenChange
  }, [overlayRootProps.onOpenChange])
  const requestClose = useCallback(() => {
    overlayOnOpenChangeRef.current(
      false,
      createComboboxChangeEventDetails({ reason: "imperative-action" }),
    )
  }, [])

  const handleSelectionCancel = useCallback(
    (draft: unknown, details?: SelectionCommitOpenChangeDetails) => {
      latestChangeDetailsRef.current = undefined
      const cloned = isMultiple && isReadonlyArray(draft) ? [...draft] : draft
      onCancel?.(cloned as ComboboxOutputValue<Value, Multiple>, details)
    },
    [isMultiple, onCancel],
  )

  const selectionCommit = useSelectionCommit<unknown>({
    value: normalizedControlledValue,
    defaultValue: normalizedDefaultValue,
    resetValue: normalizedResetValue,
    isControlled: isValueControlled,
    emptyValue,
    onValueChange: notifyCommittedValueChange,
    open: overlay.open,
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
  const committedValueRef = useRef(committedValue)
  const selectionCommitModeRef = useRef(selectionCommit.state.mode)
  const committedLabel = useMemo(
    () =>
      resolveComboboxValueLabel(
        committedValue,
        items,
        itemsIndex,
        erasedItemToStringLabel,
        erasedIsItemEqualToValue,
        isMultiple,
        filteredItems,
        filteredItemsIndex,
      ),
    [
      committedValue,
      erasedIsItemEqualToValue,
      erasedItemToStringLabel,
      filteredItems,
      filteredItemsIndex,
      isMultiple,
      items,
      itemsIndex,
    ],
  )
  const isCommittedEmpty = isComboboxValueEmpty(committedValue, isMultiple)

  // Render-time edit-state resets on closed Surface swap or external closed value change (zero extra effects).
  const [prevSurface, setPrevSurface] =
    useState<AdaptiveComboboxSurface>(surface)
  if (prevSurface !== surface) {
    setPrevSurface(surface)
    if (uncontrolledEdit.active && !overlay.open) {
      setUncontrolledEdit(INACTIVE_INPUT_EDIT)
    }
  }

  const [prevCommittedValue, setPrevCommittedValue] =
    useState<unknown>(committedValue)
  if (!isEqual(prevCommittedValue, committedValue)) {
    setPrevCommittedValue(committedValue)
    if (uncontrolledEdit.active && !overlay.open && !isAdapted && !isMultiple) {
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

  const prevControllerOpenRef = useRef(overlay.open)
  const onInputValueChangePropRef = useRef(onInputValueChangeProp)

  useEffect(() => {
    return () => {
      cancelPendingCloseClearRef.current?.()
      cancelPendingCloseClearRef.current = null
    }
  }, [])

  useIsomorphicLayoutEffect(() => {
    bindCommitOpenChange(selectionCommit.handleOpenChange)
    currentInputValueRef.current = effectiveInputValue
    surfaceRef.current = surface
    const wasOpen = prevControllerOpenRef.current
    prevControllerOpenRef.current = overlay.open
    controllerOpenRef.current = overlay.open
    isOpenControlledRef.current = openProp !== undefined
    isInputControlledRef.current = isInputControlled
    uncontrolledEditActiveRef.current = uncontrolledEdit.active
    selectionCommitModeRef.current = selectionCommit.state.mode
    onInputValueChangePropRef.current = onInputValueChangeProp

    if (
      wasOpen &&
      !overlay.open &&
      pendingControlledCloseInputClearRef.current
    ) {
      pendingControlledCloseInputClearRef.current = false
      cancelPendingCloseClearRef.current?.()
      cancelPendingCloseClearRef.current = null
      if (currentInputValueRef.current.length > 0) {
        const details = createComboboxChangeEventDetails({
          reason: "input-clear",
        })
        onInputValueChangePropRef.current?.("", details)
        if (!details.isCanceled && !isInputControlled) {
          currentInputValueRef.current = ""
          setUncontrolledEdit(INACTIVE_INPUT_EDIT)
        }
      } else if (!isInputControlled) {
        setUncontrolledEdit(INACTIVE_INPUT_EDIT)
      }
    }
  }, [
    bindCommitOpenChange,
    effectiveInputValue,
    isInputControlled,
    onInputValueChangeProp,
    openProp,
    overlay.open,
    selectionCommit.handleOpenChange,
    selectionCommit.state.mode,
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
        : isPatternAPageSingle &&
            (resetTargetValue !== null || hasNullItemLabel)
          ? resolveComboboxValueLabel(
              resetTargetValue,
              items,
              itemsIndex,
              erasedItemToStringLabel,
              erasedIsItemEqualToValue,
              false,
              filteredItems,
              filteredItemsIndex,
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
    if (hasPageInputRef.current !== hasPage) {
      hasPageInputRef.current = hasPage
      const listeners = hasPageInputListenersRef.current
      if (listeners !== null) {
        for (const listener of listeners) {
          listener()
        }
      }
    }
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
          "[systheme] AdaptiveCombobox: Multiple <Combobox.Input> elements are mounted simultaneously. Keep only one active input (for example, avoid mounting <AdaptiveComboboxChipsInput /> inside <AdaptiveComboboxContent> alongside <AdaptiveComboboxSearch />).",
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
    const clearDetails = createComboboxChangeEventDetails({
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
      const details = createComboboxChangeEventDetails({
        reason: "input-clear",
      })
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
    if (disabled || fieldDisabledRef.current || readOnly) {
      return
    }
    const details = createComboboxChangeEventDetails({ reason: "input-clear" })
    onInputValueChangeProp?.("", details)
    if (!details.isCanceled && !isInputControlled) {
      currentInputValueRef.current = ""
      setUncontrolledEdit(EMPTY_ACTIVE_INPUT_EDIT)
    }
    inputRef.current?.focus()
  }, [disabled, isInputControlled, onInputValueChangeProp, readOnly])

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
      // Owner Decision A3: always prevent Base UI's closed-input Escape handler
      // from calling setSelectedValue([]) and wiping committed chips.
      const consumerPreventedBaseUi = event.baseUIHandlerPrevented === true
      event.preventBaseUIHandler()
      if (
        event.defaultPrevented ||
        consumerPreventedBaseUi ||
        disabled ||
        fieldDisabledRef.current ||
        readOnly
      ) {
        return
      }
      const hasTypedText =
        event.currentTarget.value.length > 0 ||
        currentInputValueRef.current.length > 0
      if (!hasTypedText) {
        return
      }
      const details = createComboboxChangeEventDetails({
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
      if (!controllerOpenRef.current) {
        // Guard closed single-trigger typeahead in staged mode (matching
        // AdaptiveSelect) so typing on a closed trigger never strands an
        // invisible dirty Staged Draft.
        if (
          !isMultiple &&
          selectionCommitModeRef.current === "staged" &&
          eventDetails.reason === "none"
        ) {
          eventDetails.cancel()
          return
        }
        // Closed page interactions (ChipRemove, page Clear, closed multiple
        // chip keyboard Delete/Backspace, closed Pattern A single input clear)
        // commit immediately without opening or stranding a hidden Staged Draft.
        const isClosedImmediateMutation =
          eventDetails.reason === "chip-remove-press" ||
          eventDetails.reason === "clear-press" ||
          (isMultiple && eventDetails.reason === "none") ||
          (!isMultiple &&
            (eventDetails.reason === "input-clear" ||
              (eventDetails.reason === "escape-key" &&
                !isInputInsideContentRef.current)))
        if (isClosedImmediateMutation) {
          const normalized = normalizeComboboxValue(next, isMultiple)
          const allowed = notifyCommittedValueChange(normalized)
          if (!allowed) {
            return
          }
          selectionCommitActions.discard()
          setCommittedValue(normalized)
          if (!isInputControlled) {
            setUncontrolledEdit(INACTIVE_INPUT_EDIT)
          }
          return
        }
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
    // Defer automatic close-time input clears on adapted Drawer/Sheet and on
    // controlled open native multiple Combobox until an actual close transition
    // completes, so exit animations never flash unfiltered lists and declined
    // controlled dismissals never wipe the active search query (CODING_STANDARDS §8).
    if (eventDetails.reason === "input-clear" && !eventDetails.isItemPress) {
      if (surfaceRef.current !== "combobox") {
        return
      }
      if (
        isOpenControlledRef.current &&
        isMultiple &&
        controllerOpenRef.current
      ) {
        pendingControlledCloseInputClearRef.current = true
        cancelPendingCloseClearRef.current?.()
        cancelPendingCloseClearRef.current = scheduleDoubleAnimationFrame(
          () => {
            if (controllerOpenRef.current) {
              pendingControlledCloseInputClearRef.current = false
            }
            cancelPendingCloseClearRef.current = null
          },
        )
        return
      }
    }
    if (eventDetails.reason === "input-change") {
      pendingControlledCloseInputClearRef.current = false
      cancelPendingCloseClearRef.current?.()
      cancelPendingCloseClearRef.current = null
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

  const focusVisibleControl = () => {
    ;(
      pageInputRef.current ??
      triggerNodeRef.current ??
      overlay.triggerRef.current
    )?.focus()
  }

  const handleProxyInvalid = () => {
    if (!controllerOpenRef.current) {
      focusVisibleControl()
    }
  }

  useIsomorphicLayoutEffect(() => {
    committedValueRef.current = committedValue
  }, [committedValue])

  const handleProxyAutofill = useCallback(
    (nextText: string, event: ChangeEvent<HTMLInputElement>) => {
      if (disabled || fieldDisabledRef.current || readOnly || isMultiple) {
        return
      }
      const match = matchComboboxAutofillValue(
        nextText,
        items,
        filteredItems,
        itemsIndex,
        filteredItemsIndex,
        committedValueRef.current,
        erasedItemToStringValue,
        erasedItemToStringLabel,
      )
      if (!match.matched) {
        return
      }
      if (isEqual(match.value, committedValueRef.current)) {
        return
      }
      const details = createComboboxChangeEventDetails({
        reason: "none",
        event: event.nativeEvent,
      }) as unknown as Combobox.Root.ChangeEventDetails
      latestChangeDetailsRef.current = details
      let allowed: boolean
      try {
        allowed = notifyCommittedValueChange(match.value)
      } finally {
        latestChangeDetailsRef.current = undefined
      }
      if (!allowed) {
        return
      }
      selectionCommitActions.discard()
      if (!isValueControlled) {
        committedValueRef.current = match.value
      }
      setCommittedValue(match.value)
      if (!isInputControlled) {
        setUncontrolledEdit(INACTIVE_INPUT_EDIT)
      }
    },
    [
      disabled,
      erasedItemToStringLabel,
      erasedItemToStringValue,
      filteredItems,
      filteredItemsIndex,
      isEqual,
      isInputControlled,
      isMultiple,
      isValueControlled,
      items,
      itemsIndex,
      notifyCommittedValueChange,
      readOnly,
      selectionCommitActions,
      setCommittedValue,
    ],
  )

  const comboboxModal = toBooleanModal(overlay.modal)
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
        <AdaptiveComboboxSurfaceTree<Value, Multiple, Item>
          fieldContext={fieldContext}
          fieldDisabledRef={fieldDisabledRef}
          refreshFormTargetRef={refreshFormTargetRef}
          overlayOpen={overlay.open}
          overlayTriggerRef={overlay.triggerRef}
          overlayRootProps={overlayRootProps}
          overlayContextValue={overlayContextValue}
          sheetSurface={sheetSurface}
          swipeDirection={swipeDirection}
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
          subscribeHasPageInput={subscribeHasPageInput}
          getHasPageInput={getHasPageInput}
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
          filteredItems={filteredItems}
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
          handleProxyAutofill={handleProxyAutofill}
          popupRef={popupRef}
          handleInputValueChange={handleInputValueChange}
          handleNativeFormReset={handleNativeFormReset}
          getResetProxyValue={getResetProxyValue}
          handleProxyInvalid={handleProxyInvalid}
          focusVisibleControl={focusVisibleControl}
        >
          {children}
        </AdaptiveComboboxSurfaceTree>
      )}
    </PickerFieldBoundary>
  )
}

interface AdaptiveComboboxSurfaceTreeProps<
  Value,
  Multiple extends boolean | undefined,
  Item,
> {
  readonly fieldContext: PickerFieldContextValue
  readonly fieldDisabledRef: RefObject<boolean>
  readonly refreshFormTargetRef: RefObject<() => void>
  readonly overlayOpen: boolean
  readonly overlayTriggerRef: RefObject<HTMLElement | null>
  readonly overlayRootProps: AdaptiveOverlayRootProps
  readonly overlayContextValue: AdaptiveComboboxOverlayContextValue
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly swipeDirection: AdaptiveOverlayDrawerSwipeDirection
  readonly selectionCommit: UseSelectionCommitResult<unknown>
  readonly activeTitleId: string | null
  readonly surface: AdaptiveComboboxSurface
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
  readonly subscribeHasPageInput: (listener: () => void) => () => void
  readonly getHasPageInput: () => boolean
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
  readonly filteredItems: Combobox.Root.Props<
    Value,
    Multiple,
    Item
  >["filteredItems"]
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
  readonly drawerProps: AdaptiveComboboxDrawerProps | undefined
  readonly sheetProps: AdaptiveComboboxSheetProps | undefined
  readonly rootProps: Omit<
    AdaptiveComboboxBaseProps<Value, Multiple, Item>,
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
    | "filteredItems"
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
  readonly handleProxyAutofill: (
    nextText: string,
    event: ChangeEvent<HTMLInputElement>,
  ) => void
  readonly popupRef: RefObject<HTMLDivElement | null>
  readonly handleInputValueChange: (
    nextQuery: string,
    eventDetails: Combobox.Root.ChangeEventDetails,
  ) => void
  readonly handleNativeFormReset: () => void
  readonly getResetProxyValue: () => string
  readonly handleProxyInvalid: () => void
  readonly focusVisibleControl: () => void
  readonly children: ReactNode
}

function AdaptiveComboboxSurfaceTree<
  Value,
  Multiple extends boolean | undefined,
  Item,
>({
  fieldContext,
  fieldDisabledRef,
  refreshFormTargetRef,
  overlayOpen,
  overlayTriggerRef,
  overlayRootProps,
  overlayContextValue,
  sheetSurface,
  swipeDirection,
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
  subscribeHasPageInput,
  getHasPageInput,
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
  filteredItems,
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
  handleProxyAutofill,
  popupRef,
  handleInputValueChange,
  handleNativeFormReset,
  getResetProxyValue,
  handleProxyInvalid,
  focusVisibleControl,
  children,
}: AdaptiveComboboxSurfaceTreeProps<Value, Multiple, Item>) {
  const effectiveDisabled = disabled || fieldContext.disabled
  const isSelectionLocked = effectiveDisabled || readOnly
  const effectiveId = rootId ?? fieldContext.controlId
  const fieldBridgeOnFocus = fieldContext.onFocus
  const fieldBridgeOnBlur = fieldContext.onBlur

  const onFieldBlur = useMemo(
    () =>
      fieldBridgeOnBlur !== undefined
        ? (relatedTarget: EventTarget | null) => {
            if (isComboboxNodeContained(popupRef.current, relatedTarget)) {
              return
            }
            fieldBridgeOnBlur()
          }
        : undefined,
    [fieldBridgeOnBlur, popupRef],
  )

  const onPopupFieldBlur = useMemo(
    () =>
      fieldBridgeOnBlur !== undefined
        ? (relatedTarget: EventTarget | null) => {
            if (
              isComboboxNodeContained(popupRef.current, relatedTarget) ||
              isComboboxNodeContained(pageInputRef.current, relatedTarget) ||
              isComboboxNodeContained(triggerNodeRef.current, relatedTarget)
            ) {
              return
            }
            fieldBridgeOnBlur()
          }
        : undefined,
    [fieldBridgeOnBlur, pageInputRef, popupRef, triggerNodeRef],
  )

  const guardedProxyAutofill = useCallback(
    (nextText: string, event: ChangeEvent<HTMLInputElement>) => {
      if (isSelectionLocked || isMultiple) {
        return
      }
      handleProxyAutofill(nextText, event)
    },
    [handleProxyAutofill, isMultiple, isSelectionLocked],
  )

  const guardedCommitContextValue = useMemo(() => {
    if (!isSelectionLocked) {
      return selectionCommit.contextValue
    }
    return {
      ...selectionCommit.contextValue,
      state: {
        ...selectionCommit.contextValue.state,
        canCommit: false,
        canClear: false,
        canReset: false,
      },
      actions: {
        ...selectionCommit.contextValue.actions,
        select: NOOP,
        commit: RETURN_FALSE,
        clear: NOOP,
        reset: NOOP,
      },
    }
  }, [isSelectionLocked, selectionCommit.contextValue])

  const resolveFallbackElement = () =>
    pageInputRef.current ?? triggerNodeRef.current ?? overlayTriggerRef.current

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

  const comboboxState = useMemo<AdaptiveComboboxState>(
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

  const comboboxCommitted = useMemo<AdaptiveComboboxCommittedValue>(
    () => ({
      committedValue,
      committedLabel,
      isCommittedEmpty,
    }),
    [committedLabel, committedValue, isCommittedEmpty],
  )

  const comboboxActions = useMemo<AdaptiveComboboxActions>(
    () => ({
      clearCommitted: isSelectionLocked ? NOOP : clearCommitted,
      clearSearchQuery: isSelectionLocked ? NOOP : clearSearchQuery,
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
      isSelectionLocked,
      registerInputElement,
      registerPopupElement,
      registerTitle,
      registerTriggerElement,
    ],
  )

  const comboboxMeta = useMemo<AdaptiveComboboxMeta>(
    () => ({
      rootId: effectiveId,
      fieldAriaInvalid: fieldContext.ariaInvalid,
      fieldAriaLabelledBy: fieldContext.ariaLabelledBy,
      fieldAriaDescribedBy: fieldContext.ariaDescribedBy,
      onFieldFocus: fieldBridgeOnFocus,
      onFieldBlur,
      onPopupFieldBlur,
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
      fieldBridgeOnFocus,
      form,
      hasInitialFocusTarget,
      hasNullItemLabel,
      initialFocus,
      items,
      onFieldBlur,
      onPopupFieldBlur,
      ownsCommittedFormProxy,
    ],
  )

  const comboboxStatic = useMemo<AdaptiveComboboxStaticValue>(
    () => ({
      surface,
      pickerSurface,
      edge,
      multiple: isMultiple,
      commitMode: selectionCommit.state.mode,
      subscribeHasPageInput,
      getHasPageInput,
      disabled: effectiveDisabled,
      readOnly,
      required,
      virtualized,
      rootId: effectiveId,
      fieldAriaInvalid: fieldContext.ariaInvalid,
      fieldAriaLabelledBy: fieldContext.ariaLabelledBy,
      fieldAriaDescribedBy: fieldContext.ariaDescribedBy,
      onFieldFocus: fieldBridgeOnFocus,
      onFieldBlur,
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
      fieldBridgeOnFocus,
      getHasPageInput,
      isMultiple,
      onFieldBlur,
      pickerSurface,
      readOnly,
      registerInputElement,
      registerTitle,
      registerTriggerElement,
      required,
      selectionCommit.state.mode,
      subscribeHasPageInput,
      surface,
      virtualized,
    ],
  )

  const comboboxContextValue = useMemo<AdaptiveComboboxContextValue>(
    () => ({
      state: comboboxState,
      actions: comboboxActions,
      meta: comboboxMeta,
    }),
    [comboboxActions, comboboxMeta, comboboxState],
  )

  let adaptedOverlayRoot: ReactNode = children
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetRoot = sheetSurface.Root
    adaptedOverlayRoot = (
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
  } else if (surface !== "combobox") {
    const snapPointsProps = resolveComboboxDrawerSnapPointsProps(
      drawerProps,
      surface,
      edge,
    )
    adaptedOverlayRoot = (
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
    <AdaptiveComboboxOverlayContext value={overlayContextValue}>
      <AdaptiveComboboxOpenContext value={overlayOpen}>
        <SelectionCommitProvider value={guardedCommitContextValue}>
          <AdaptiveComboboxStaticContext value={comboboxStatic}>
            <AdaptiveComboboxTitleIdContext value={activeTitleId}>
              <AdaptiveComboboxHasInputContext value={hasInputValue}>
                <AdaptiveComboboxCommittedContext value={comboboxCommitted}>
                  <AdaptiveComboboxContext value={comboboxContextValue}>
                    <Combobox.Root<Value, Multiple, Item>
                      {...rootProps}
                      id={effectiveId}
                      name={ownsCommittedFormProxy ? undefined : name}
                      form={ownsCommittedFormProxy ? "" : form}
                      autoComplete={
                        ownsCommittedFormProxy ? undefined : autoComplete
                      }
                      inputRef={
                        ownsCommittedFormProxy ? undefined : inputRefProp
                      }
                      required={ownsCommittedFormProxy ? false : required}
                      inline={isAdapted}
                      multiple={multiple}
                      items={items}
                      filteredItems={filteredItems}
                      itemToStringLabel={itemToStringLabel}
                      itemToStringValue={itemToStringValue}
                      isItemEqualToValue={isItemEqualToValue}
                      virtualized={virtualized}
                      disabled={effectiveDisabled}
                      readOnly={readOnly}
                      modal={comboboxModal}
                      highlightItemOnHover={resolvedHighlightItemOnHover}
                      open={overlayRootProps.open}
                      onOpenChange={
                        overlayRootProps.onOpenChange as Combobox.Root.Props<
                          Value,
                          Multiple,
                          Item
                        >["onOpenChange"]
                      }
                      onOpenChangeComplete={
                        isAdapted
                          ? undefined
                          : overlayRootProps.onOpenChangeComplete
                      }
                      actionsRef={
                        isAdapted ? undefined : overlayRootProps.actionsRef
                      }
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
                      {adaptedOverlayRoot}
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
                        onAutofill={guardedProxyAutofill}
                      />
                    ) : null}
                  </AdaptiveComboboxContext>
                </AdaptiveComboboxCommittedContext>
              </AdaptiveComboboxHasInputContext>
            </AdaptiveComboboxTitleIdContext>
          </AdaptiveComboboxStaticContext>
        </SelectionCommitProvider>
      </AdaptiveComboboxOpenContext>
    </AdaptiveComboboxOverlayContext>
  )
}

export interface AdaptiveComboboxInputProps extends PolymorphicComboboxInputProps {
  readonly className?: string | undefined
  readonly showTrigger?: boolean | undefined
  readonly showClear?: boolean | undefined
  readonly triggerLabel?: string | undefined
  readonly clearLabel?: string | undefined
  readonly clearSearchLabel?: string | undefined
  readonly children?: ReactNode | undefined
  readonly ref?: Ref<HTMLInputElement> | undefined
}
