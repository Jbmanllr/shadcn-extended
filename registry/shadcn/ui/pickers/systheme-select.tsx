"use client"

import {
  createContext,
  memo,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import { mergeProps } from "@base-ui/react/merge-props"
import type { Select as SelectPrimitive } from "@base-ui/react/select"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { CheckIcon } from "lucide-react"

import {
  DrawerSurfaceContent,
  DrawerSurfaceDescription,
  DrawerSurfaceHeader,
  DrawerSurfaceTitle,
  type DrawerSurfaceDescriptionProps,
  type DrawerSurfaceTitleProps,
} from "@/components/ui/drawer-surface"
import {
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  ResponsivePickerScrollBody,
  useTouchSafeInitialFocus,
  type PickerInitialFocusFn,
} from "@/components/ui/responsive-picker-frame"
import {
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
} from "@/components/ui/select"
import {
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitFooter,
  SelectionCommitReset,
  type SelectionCommitActionButtonProps,
  type SelectionCommitFooterProps,
} from "@/components/ui/selection-commit"
import { Separator } from "@/components/ui/separator"
import { isEditableEventTarget } from "@/lib/dom-utils"
import {
  resolveEmptyStateClassName,
  type OverlaySheetSurfaceDescriptionProps,
  type OverlaySheetSurfaceTitleProps,
  type OverlaySurfaceFinalFocus,
  type OverlaySurfaceRenderProp,
} from "@/lib/overlay-surface-contract"
import {
  DEFAULT_OPTION_SELECTOR,
  activatePreferredOption,
  createActiveOptionStore,
  createScrollIntoViewFocusStrategy,
  createTypeaheadMatcher,
  ensureValidActiveOption as ensureValidRovingActiveOption,
  getRovingItems,
  handlePopupEntryKeyDown,
  handleRovingKeyDown,
  type ActiveOptionStore,
} from "@/lib/picker-roving-navigation"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
  useTitleRegistry,
} from "@/lib/react-utils"
import {
  normalizeSurfaceKind,
  resolveSurfaceEdge,
  type EdgeDirection,
} from "@/lib/responsive-engine"
import {
  itemsMatch,
  toSelectMapKey,
  useSysthemeSelect,
  useSysthemeSelectOverlay,
  useSysthemeSelectStructure,
  type SysthemeSelectSurface,
} from "@/components/ui/systheme-select-core"

export {
  type SysthemeSelectOptionItem,
  type SysthemeSelectOptionGroup,
  type SysthemeSelectItems,
  type ResolveSelectValueLabelOptions,
  buildSelectItemsIndex,
  resolveSelectValueLabel,
  type SysthemeSelectSurface,
  type SysthemeSelectChangeEventDetails,
  type SysthemeSelectActions,
  type SysthemeSelectDrawerProps,
  type SysthemeSelectSheetProps,
  type SysthemeSelectState,
  type SysthemeSelectControllerActions,
  type SysthemeSelectMeta,
  type SysthemeSelectContextValue,
  useSysthemeSelect,
  type SysthemeSelectProps,
  SysthemeSelect,
  type SysthemeSelectTriggerState,
  type SysthemeSelectTriggerProps,
  SysthemeSelectTrigger,
  type SysthemeSelectValueProps,
  SysthemeSelectValue,
} from "@/components/ui/systheme-select-core"

const EMPTY_VALUE_SET: ReadonlySet<unknown> = new Set()
const NOOP = () => {}
const LISTBOX_PAGE_STEP = 10
const FALLBACK_ADAPTED_LABEL = "Select an option"

const SELECT_FOCUS_STRATEGY = createScrollIntoViewFocusStrategy<HTMLElement>({
  block: "nearest",
})

const ITEM_CHECK_ICON = (
  <CheckIcon aria-hidden="true" className="pointer-events-none" />
)

export type SysthemeSelectContentState = Pick<
  SelectPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export interface SysthemeSelectContentProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly className?: string | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeSelectContentState>
    | undefined
  readonly side?: SelectPrimitive.Positioner.Props["side"] | undefined
  readonly sideOffset?:
    SelectPrimitive.Positioner.Props["sideOffset"] | undefined
  readonly align?: SelectPrimitive.Positioner.Props["align"] | undefined
  readonly alignOffset?:
    SelectPrimitive.Positioner.Props["alignOffset"] | undefined
  readonly alignItemWithTrigger?:
    SelectPrimitive.Positioner.Props["alignItemWithTrigger"] | undefined
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?:
    boolean | RefObject<HTMLElement | null> | PickerInitialFocusFn | undefined
  readonly finalFocus?: OverlaySurfaceFinalFocus | undefined
}

interface SysthemeSelectContentSlotsContextValue {
  readonly headerSlot: HTMLDivElement | null
  readonly footerSlot: HTMLDivElement | null
  readonly showCloseButton: boolean
  readonly registerTitle: (id?: string) => () => void
}

const SysthemeSelectContentSlotsContext =
  createContext<SysthemeSelectContentSlotsContextValue | null>(null)

interface SelectSelectionStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly isSelected: (itemValue: unknown) => boolean
  readonly update: (
    value: unknown,
    multiple: boolean,
    isItemEqualToValue:
      ((itemValue: unknown, value: unknown) => boolean) | undefined,
  ) => void
}

function buildSelectionValueSet(
  value: unknown,
  multiple: boolean,
  isItemEqualToValue:
    ((itemValue: unknown, value: unknown) => boolean) | undefined,
): ReadonlySet<unknown> | null {
  if (!multiple || isItemEqualToValue !== undefined) {
    return null
  }
  return Array.isArray(value)
    ? new Set<unknown>(value.map(toSelectMapKey))
    : EMPTY_VALUE_SET
}

function createSelectSelectionStore(
  initialValue: unknown,
  initialMultiple: boolean,
  initialIsItemEqualToValue:
    ((itemValue: unknown, value: unknown) => boolean) | undefined,
): SelectSelectionStore {
  let value = initialValue
  let multiple = initialMultiple
  let isItemEqualToValue = initialIsItemEqualToValue
  let valueSet = buildSelectionValueSet(
    initialValue,
    initialMultiple,
    initialIsItemEqualToValue,
  )
  const listeners = new Set<() => void>()

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    isSelected(itemValue) {
      if (valueSet !== null) {
        return valueSet.has(toSelectMapKey(itemValue))
      }
      if (multiple) {
        return (
          Array.isArray(value) &&
          value.some((entry) =>
            itemsMatch(itemValue, entry, isItemEqualToValue),
          )
        )
      }
      return itemsMatch(itemValue, value, isItemEqualToValue)
    },
    update(nextValue, nextMultiple, nextIsItemEqualToValue) {
      if (
        Object.is(value, nextValue) &&
        multiple === nextMultiple &&
        isItemEqualToValue === nextIsItemEqualToValue
      ) {
        return
      }
      value = nextValue
      multiple = nextMultiple
      isItemEqualToValue = nextIsItemEqualToValue
      valueSet = buildSelectionValueSet(
        nextValue,
        nextMultiple,
        nextIsItemEqualToValue,
      )
      for (const listener of listeners) {
        listener()
      }
    },
  }
}

interface AdaptedListboxContextValue {
  readonly activeOptionStore: ActiveOptionStore
  readonly selectionStore: SelectSelectionStore
  readonly ensureValidActiveOption: (invalidId: string) => void
  readonly selectOption: (itemValue: unknown) => void
  readonly highlightItemOnHover: boolean
}

const AdaptedListboxContext = createContext<AdaptedListboxContextValue | null>(
  null,
)

interface AdaptedGroupContextValue {
  readonly registerLabel: (id?: string) => () => void
}

const AdaptedGroupContext = createContext<AdaptedGroupContextValue | null>(null)

interface AdaptedListboxProps {
  readonly activeOptionStore: ActiveOptionStore
  readonly listboxRef: Ref<HTMLDivElement>
  readonly id: string
  readonly multiple: boolean
  readonly readOnly: boolean
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
  readonly onFocus: (event: FocusEvent<HTMLDivElement>) => void
  readonly onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
  readonly children: ReactNode
}

function AdaptedListbox({
  activeOptionStore,
  listboxRef,
  id,
  multiple,
  readOnly,
  ariaLabel,
  ariaLabelledBy,
  onFocus,
  onKeyDown,
  children,
}: AdaptedListboxProps) {
  const isListboxTabStop = useSyncExternalStore(
    activeOptionStore.subscribe,
    () => activeOptionStore.getActiveId() === null,
    () => true,
  )

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Ignore active IME composition, React synthetic events bubbling across
    // createPortal from SysthemeSelectHeader/Footer, or editable descendants.
    if (
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target) ||
      isEditableEventTarget(event.target)
    ) {
      return
    }
    onKeyDown(event)
  }

  return (
    <div
      ref={listboxRef}
      id={id}
      role="listbox"
      aria-multiselectable={multiple || undefined}
      aria-readonly={readOnly || undefined}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      tabIndex={isListboxTabStop ? 0 : -1}
      onFocus={onFocus}
      onKeyDown={handleKeyDown}
      data-slot="select-list"
      className="flex flex-col p-2 outline-none"
    >
      {children}
    </div>
  )
}

/**
 * 3-way overlay content container for `SysthemeSelect`:
 * - On `"select"` (Native Surface), delegates to unmodified host `SelectContent`
 *   with `align`, `side`, and `alignItemWithTrigger`.
 * - On `"drawer"` and opt-in `"sheet"`, mounts `DrawerSurfaceContent` or
 *   `sheetSurface.Content` housing `ResponsivePickerFrame` and a dedicated
 *   WAI-ARIA listbox (`role="listbox"` / `role="option"`).
 */
export function SysthemeSelectContent({
  className,
  render,
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  alignItemWithTrigger: alignItemWithTriggerProp,
  showCloseButton = true,
  initialFocus: initialFocusProp,
  finalFocus: finalFocusProp,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  onKeyDown: onKeyDownProp,
  onBlur: onBlurProp,
  ref,
  children,
  ...props
}: SysthemeSelectContentProps) {
  const overlay = useSysthemeSelectOverlay()
  const select = useSysthemeSelect()
  const { getContentProps, triggerRef } = overlay

  const popupRef = useRef<HTMLDivElement | null>(null)
  const listboxRef = useRef<HTMLDivElement | null>(null)

  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null)
  const [footerSlot, setFooterSlot] = useState<HTMLDivElement | null>(null)
  const [nativePopupElement, setNativePopupElement] =
    useState<HTMLDivElement | null>(null)
  const { titleId: activeTitleId, registerTitle } = useTitleRegistry()
  const [activeOptionStore] = useState(() => createActiveOptionStore())
  const [typeaheadMatcher] = useState(() =>
    createTypeaheadMatcher({ mode: "text" }),
  )

  const attachListboxRef = useCallback(
    (node: HTMLDivElement | null) => {
      listboxRef.current = node
      return () => {
        listboxRef.current = null
        typeaheadMatcher.reset()
        activeOptionStore.setActiveId(null)
      }
    },
    [activeOptionStore, typeaheadMatcher],
  )

  useIsomorphicLayoutEffect(() => {
    if (!select.state.open) {
      typeaheadMatcher.reset()
      activeOptionStore.setActiveId(null)
    }
  }, [activeOptionStore, select.state.open, typeaheadMatcher])

  const getInitialOptionElement = useCallback(
    (): HTMLElement | null =>
      activatePreferredOption(
        activeOptionStore,
        getRovingItems<HTMLElement>(
          listboxRef.current,
          DEFAULT_OPTION_SELECTOR,
        ),
      ),
    [activeOptionStore],
  )

  const ensureValidActiveOption = useCallback(
    (invalidId: string) => {
      ensureValidRovingActiveOption<HTMLElement>(
        activeOptionStore,
        listboxRef.current,
        invalidId,
        {
          itemSelector: DEFAULT_OPTION_SELECTOR,
        },
      )
    },
    [activeOptionStore],
  )

  const touchSafeInitialFocus = useTouchSafeInitialFocus(
    getInitialOptionElement,
    popupRef,
  )

  const resolvedInitialFocus = initialFocusProp ?? touchSafeInitialFocus
  const overlayContentRef = useMemo(
    () => getContentProps().ref,
    [getContentProps],
  )
  const {
    ref: _overlayContentRef,
    finalFocus: resolvedFinalFocus,
    "data-adaptive-swapped": dataAdaptiveSwapped,
  } = getContentProps({ finalFocus: finalFocusProp })
  const getDismissTriggerElement = useCallback(
    () => triggerRef.current,
    [triggerRef],
  )

  const handleListboxFocus = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      if (event.target !== listboxRef.current) {
        return
      }
      const target = getInitialOptionElement()
      if (target !== null) {
        SELECT_FOCUS_STRATEGY(target, {
          container: listboxRef.current,
          index: 0,
          reason: "popup-entry",
        })
      }
    },
    [getInitialOptionElement],
  )

  const handlePopupKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDownProp?.(event)
      if (event.defaultPrevented || event.target !== popupRef.current) {
        return
      }
      handlePopupEntryKeyDown<HTMLElement>(event, {
        container: listboxRef.current,
        store: activeOptionStore,
        itemSelector: DEFAULT_OPTION_SELECTOR,
        focusItem: SELECT_FOCUS_STRATEGY,
      })
    },
    [activeOptionStore, onKeyDownProp],
  )

  const handleListboxKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      handleRovingKeyDown<HTMLElement>(event, {
        container: listboxRef.current,
        store: activeOptionStore,
        mode: "linear",
        itemSelector: DEFAULT_OPTION_SELECTOR,
        loop: false,
        pageStep: LISTBOX_PAGE_STEP,
        horizontalKeys: "ignore",
        typeahead: typeaheadMatcher,
        labelAttribute: "data-select-label",
        focusItem: SELECT_FOCUS_STRATEGY,
      })
    },
    [activeOptionStore, typeaheadMatcher],
  )

  const [selectionStore] = useState(() =>
    createSelectSelectionStore(
      select.state.value,
      select.state.multiple,
      select.meta.isItemEqualToValue,
    ),
  )

  useIsomorphicLayoutEffect(() => {
    selectionStore.update(
      select.state.value,
      select.state.multiple,
      select.meta.isItemEqualToValue,
    )
  }, [
    select.meta.isItemEqualToValue,
    select.state.multiple,
    select.state.value,
    selectionStore,
  ])

  const adaptedListboxContextValue = useMemo<AdaptedListboxContextValue>(
    () => ({
      activeOptionStore,
      selectionStore,
      ensureValidActiveOption,
      selectOption: select.actions.selectOption,
      highlightItemOnHover: select.meta.highlightItemOnHover,
    }),
    [
      activeOptionStore,
      ensureValidActiveOption,
      select.actions.selectOption,
      select.meta.highlightItemOnHover,
      selectionStore,
    ],
  )

  const slotsContextValue = useMemo<SysthemeSelectContentSlotsContextValue>(
    () => ({
      headerSlot,
      footerSlot:
        select.state.surface === "select" ? nativePopupElement : footerSlot,
      showCloseButton,
      registerTitle,
    }),
    [
      footerSlot,
      headerSlot,
      nativePopupElement,
      registerTitle,
      select.state.surface,
      showCloseButton,
    ],
  )

  const { registerPopupElement, onPopupFieldBlur } = select.meta

  const handleNativePopupRef = useCallback(
    (node: HTMLDivElement | null) => {
      popupRef.current = node
      registerPopupElement(node)
      setNativePopupElement(node)
    },
    [registerPopupElement],
  )

  const handleAdaptedPopupRef = useCallback(
    (node: HTMLDivElement | null) => {
      popupRef.current = node
      registerPopupElement(node)
    },
    [registerPopupElement],
  )

  const mergedNativePopupRef = useMergedRefs<HTMLDivElement>(
    overlayContentRef,
    handleNativePopupRef,
    ref,
  )
  const mergedAdaptedPopupRef = useMergedRefs<HTMLDivElement>(
    overlayContentRef,
    handleAdaptedPopupRef,
    ref,
  )

  const handlePopupBlur =
    onBlurProp !== undefined || onPopupFieldBlur !== undefined
      ? (event: FocusEvent<HTMLDivElement>) => {
          onBlurProp?.(event)
          onPopupFieldBlur?.(event.relatedTarget)
        }
      : undefined

  if (select.state.surface === "select") {
    const effectiveAlignItemWithTrigger =
      alignItemWithTriggerProp ?? select.state.mode !== "staged"
    return (
      <SysthemeSelectContentSlotsContext value={slotsContextValue}>
        <SelectContent
          ref={mergedNativePopupRef}
          render={render}
          side={side}
          sideOffset={sideOffset}
          align={align}
          alignOffset={alignOffset}
          alignItemWithTrigger={effectiveAlignItemWithTrigger}
          finalFocus={resolvedFinalFocus}
          aria-label={ariaLabelProp}
          aria-labelledby={ariaLabelledByProp}
          onKeyDown={onKeyDownProp}
          {...(handlePopupBlur !== undefined
            ? { onBlur: handlePopupBlur }
            : {})}
          data-surface="select"
          data-mode={select.state.mode}
          data-adaptive-swapped={dataAdaptiveSwapped}
          className={className}
          {...props}
        >
          {children}
        </SelectContent>
      </SysthemeSelectContentSlotsContext>
    )
  }

  const hasCustomName =
    ariaLabelProp !== undefined ||
    ariaLabelledByProp !== undefined ||
    activeTitleId !== null
  const fallbackAriaLabel = hasCustomName
    ? ariaLabelProp
    : FALLBACK_ADAPTED_LABEL
  const adaptedAriaProps = {
    ...(fallbackAriaLabel !== undefined
      ? { "aria-label": fallbackAriaLabel }
      : {}),
    ...(ariaLabelledByProp !== undefined
      ? { "aria-labelledby": ariaLabelledByProp }
      : {}),
  }
  const listboxAriaLabelledBy =
    ariaLabelledByProp ??
    (ariaLabelProp === undefined ? (activeTitleId ?? undefined) : undefined)
  const listboxAriaLabel =
    ariaLabelProp ??
    (listboxAriaLabelledBy === undefined ? FALLBACK_ADAPTED_LABEL : undefined)

  const pickerFrame = (
    <SysthemeSelectContentSlotsContext value={slotsContextValue}>
      <AdaptedListboxContext value={adaptedListboxContextValue}>
        <ResponsivePickerFrame
          surface={normalizeSurfaceKind(select.state.surface)}
          edge={select.state.edge}
          data-select-frame=""
        >
          <ResponsivePickerHeader
            ref={setHeaderSlot}
            className="empty:hidden"
          />
          <ResponsivePickerScrollBody>
            <AdaptedListbox
              activeOptionStore={activeOptionStore}
              listboxRef={attachListboxRef}
              id={select.meta.listboxId}
              multiple={select.state.multiple}
              readOnly={select.state.readOnly}
              ariaLabel={listboxAriaLabel}
              ariaLabelledBy={listboxAriaLabelledBy}
              onFocus={handleListboxFocus}
              onKeyDown={handleListboxKeyDown}
            >
              {children}
            </AdaptedListbox>
          </ResponsivePickerScrollBody>
          <div ref={setFooterSlot} className="contents" />
        </ResponsivePickerFrame>
      </AdaptedListboxContext>
    </SysthemeSelectContentSlotsContext>
  )

  if (select.state.surface === "sheet" && overlay.sheetSurface !== undefined) {
    const edge: EdgeDirection = select.state.edge ?? "right"
    const SheetContentPart = overlay.sheetSurface.Content
    return (
      <SheetContentPart
        ref={mergedAdaptedPopupRef}
        render={render as OverlaySurfaceRenderProp | undefined}
        edge={edge}
        modal={overlay.modal}
        showCloseButton={showCloseButton}
        open={select.state.open}
        initialFocus={resolvedInitialFocus as OverlaySurfaceFinalFocus}
        finalFocus={resolvedFinalFocus}
        getDismissTriggerElement={getDismissTriggerElement}
        componentName="SysthemeSelect"
        warnMissingAccessibleName={false}
        innerDataSlot="systheme-select-inner"
        onKeyDown={handlePopupKeyDown}
        {...(handlePopupBlur !== undefined ? { onBlur: handlePopupBlur } : {})}
        {...adaptedAriaProps}
        data-select-content=""
        data-mode={select.state.mode}
        data-adaptive-swapped={dataAdaptiveSwapped}
        className={cn("gap-0 overflow-hidden p-0", className)}
        {...props}
      >
        {pickerFrame}
      </SheetContentPart>
    )
  }

  const edge: EdgeDirection = select.state.edge ?? "bottom"
  return (
    <DrawerSurfaceContent
      ref={mergedAdaptedPopupRef}
      render={render}
      edge={edge}
      open={select.state.open}
      initialFocus={resolvedInitialFocus}
      finalFocus={resolvedFinalFocus}
      componentName="SysthemeSelect"
      warnMissingAccessibleName={false}
      innerDataSlot="systheme-select-inner"
      onKeyDown={handlePopupKeyDown}
      {...(handlePopupBlur !== undefined ? { onBlur: handlePopupBlur } : {})}
      {...adaptedAriaProps}
      data-select-content=""
      data-mode={select.state.mode}
      data-adaptive-swapped={dataAdaptiveSwapped}
      className={cn("gap-0 overflow-hidden p-0", className)}
      {...props}
    >
      {pickerFrame}
    </DrawerSurfaceContent>
  )
}

const EMPTY_SELECT_GROUP_STATE: SelectPrimitive.Group.State = Object.freeze({})
const EMPTY_SELECT_LABEL_STATE: SelectPrimitive.GroupLabel.State =
  Object.freeze({})

export interface SysthemeSelectGroupProps extends Omit<
  ComponentProps<typeof SelectGroup>,
  "className"
> {
  readonly className?: string | undefined
}

function AdaptedSelectGroup({
  className,
  render,
  style,
  children,
  ...props
}: SysthemeSelectGroupProps) {
  const { titleIds: labelIds, registerTitle: registerLabel } =
    useTitleRegistry()

  const groupContextValue = useMemo<AdaptedGroupContextValue>(
    () => ({ registerLabel }),
    [registerLabel],
  )

  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_SELECT_GROUP_STATE) : style

  const groupElement = useRender({
    defaultTagName: "div",
    render: render as useRender.RenderProp | undefined,
    props: mergeProps<"div">(
      {
        role: "group",
        ...(labelIds.length > 0
          ? { "aria-labelledby": labelIds.join(" ") }
          : {}),
        className: cn("flex flex-col gap-0.5 py-1", className),
        ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
        children,
      },
      props as ComponentProps<"div">,
      {
        "data-slot": "select-group",
      } as ComponentProps<"div">,
    ),
  })

  return (
    <AdaptedGroupContext value={groupContextValue}>
      {groupElement}
    </AdaptedGroupContext>
  )
}

export function SysthemeSelectGroup({
  className,
  render,
  style,
  children,
  ...props
}: SysthemeSelectGroupProps) {
  const structure = useSysthemeSelectStructure()

  if (structure.surface === "select") {
    return (
      <SelectGroup
        className={className}
        render={render}
        style={style}
        {...props}
      >
        {children}
      </SelectGroup>
    )
  }

  return (
    <AdaptedSelectGroup
      className={className}
      render={render}
      style={style}
      {...props}
    >
      {children}
    </AdaptedSelectGroup>
  )
}

export interface SysthemeSelectLabelProps extends Omit<
  ComponentProps<typeof SelectLabel>,
  "className"
> {
  readonly className?: string | undefined
}

function AdaptedSelectLabel({
  id: idProp,
  className,
  render,
  style,
  ref,
  ...props
}: SysthemeSelectLabelProps) {
  const group = use(AdaptedGroupContext)
  const registerLabel = group?.registerLabel
  const {
    fallbackId,
    syncedId,
    ref: syncedLabelRef,
  } = useSyncedRenderElementId<HTMLDivElement>({
    render,
    id: idProp,
    ref,
  })

  useIsomorphicLayoutEffect(() => {
    if (registerLabel === undefined) {
      return
    }
    return registerLabel(syncedId)
  }, [registerLabel, syncedId])

  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_SELECT_LABEL_STATE) : style

  return useRender({
    defaultTagName: "div",
    ref: syncedLabelRef,
    render: render as useRender.RenderProp | undefined,
    props: mergeProps<"div">(
      {
        id: fallbackId,
        role: "presentation",
        className: cn(
          "px-3 py-1.5 text-xs font-medium text-muted-foreground",
          className,
        ),
        ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
      },
      props as ComponentProps<"div">,
      {
        "data-slot": "select-label",
      } as ComponentProps<"div">,
    ),
  })
}

export function SysthemeSelectLabel({
  id: idProp,
  className,
  render,
  style,
  ref,
  ...props
}: SysthemeSelectLabelProps) {
  const structure = useSysthemeSelectStructure()

  if (structure.surface === "select") {
    return (
      <SelectLabel
        ref={ref}
        id={idProp}
        render={render}
        style={style}
        className={className}
        {...props}
      />
    )
  }

  return (
    <AdaptedSelectLabel
      ref={ref}
      id={idProp}
      render={render}
      style={style}
      className={className}
      {...props}
    />
  )
}

interface AdaptedSelectItemRenderState extends Record<string, unknown> {
  readonly selected: boolean
  readonly highlighted: boolean
  readonly disabled: boolean
}

const ADAPTED_SELECT_ITEM_STATE_MAPPING = {
  selected: () => null,
  highlighted: () => null,
  disabled: () => null,
} as const

interface AdaptedSelectItemProps<Value = unknown> extends Omit<
  ComponentProps<"div">,
  "className" | "style"
> {
  readonly value: Value
  readonly label?: string | undefined
  readonly disabled: boolean
  readonly surface: SysthemeSelectSurface
  readonly readOnly: boolean
  readonly highlightItemOnHover: boolean
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: AdaptedSelectItemRenderState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    useRender.RenderProp<AdaptedSelectItemRenderState> | undefined
}

function AdaptedSelectItem<Value = unknown>({
  id: idProp,
  ref,
  value,
  label,
  disabled: isItemDisabled,
  surface,
  readOnly,
  highlightItemOnHover,
  className,
  style,
  onClick,
  onFocus,
  render,
  children,
  ...props
}: AdaptedSelectItemProps<Value>) {
  const listbox = use(AdaptedListboxContext)
  const {
    fallbackId,
    syncedId,
    ref: syncedItemRef,
  } = useSyncedRenderElementId<HTMLDivElement>({
    render,
    id: idProp,
    ref,
  })
  const optionId = syncedId

  const activeOptionStore = listbox?.activeOptionStore
  const selectionStore = listbox?.selectionStore
  const ensureValidActiveOption = listbox?.ensureValidActiveOption

  const subscribeSelection = useCallback(
    (listener: () => void) =>
      selectionStore ? selectionStore.subscribe(listener) : NOOP,
    [selectionStore],
  )
  const getIsSelectedSnapshot = useCallback(
    () => (selectionStore ? selectionStore.isSelected(value) : false),
    [selectionStore, value],
  )
  const isSelected = useSyncExternalStore(
    subscribeSelection,
    getIsSelectedSnapshot,
    getIsSelectedSnapshot,
  )

  const subscribeActive = useCallback(
    (listener: () => void) =>
      activeOptionStore ? activeOptionStore.subscribe(listener) : NOOP,
    [activeOptionStore],
  )
  const getIsActiveSnapshot = useCallback(
    () =>
      activeOptionStore ? activeOptionStore.getActiveId() === optionId : false,
    [activeOptionStore, optionId],
  )
  const isActive = useSyncExternalStore(
    subscribeActive,
    getIsActiveSnapshot,
    () => false,
  )

  useIsomorphicLayoutEffect(() => {
    if (isActive && isItemDisabled) {
      ensureValidActiveOption?.(optionId)
    }
  }, [ensureValidActiveOption, isActive, isItemDisabled, optionId])

  useIsomorphicLayoutEffect(
    () => () => {
      ensureValidActiveOption?.(optionId)
    },
    [ensureValidActiveOption, optionId],
  )

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    onClick?.(event)
    if (event.defaultPrevented || isItemDisabled || readOnly) {
      return
    }
    activeOptionStore?.setActiveId(optionId)
    listbox?.selectOption(value)
  }

  const handleFocus = (event: FocusEvent<HTMLDivElement>) => {
    onFocus?.(event)
    if (!isItemDisabled) {
      activeOptionStore?.setActiveId(optionId)
    }
  }

  const optionContent = (
    <>
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
      {isSelected && (
        <span
          aria-hidden="true"
          data-slot="select-item-indicator"
          className="pointer-events-none absolute end-3 flex size-4 items-center justify-center text-foreground"
        >
          {ITEM_CHECK_ICON}
        </span>
      )}
    </>
  )

  const itemRenderState: AdaptedSelectItemRenderState = {
    selected: isSelected,
    highlighted: isActive,
    disabled: isItemDisabled,
  }
  const resolvedStyle =
    typeof style === "function" ? style(itemRenderState) : style

  return useRender<AdaptedSelectItemRenderState, HTMLDivElement>({
    defaultTagName: "div",
    ref: syncedItemRef,
    render,
    state: itemRenderState,
    stateAttributesMapping: ADAPTED_SELECT_ITEM_STATE_MAPPING,
    props: mergeProps<"div">(
      {
        id: fallbackId,
        role: "option",
        "aria-selected": Boolean(isSelected),
        ...(isItemDisabled ? { "aria-disabled": true } : {}),
        tabIndex: isActive && !isItemDisabled ? 0 : -1,
        onClick: handleClick,
        onFocus: handleFocus,
        className: cn(
          "relative flex min-h-12 w-full cursor-default items-center gap-2 rounded-md py-2 ps-3 pe-9 text-sm outline-hidden select-none [contain-intrinsic-size:auto_3rem] [content-visibility:auto] focus-visible:bg-accent focus-visible:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
          highlightItemOnHover && "hover:bg-accent/60",
          className,
        ),
        ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
        children: optionContent,
      },
      props,
      {
        "data-slot": "select-item",
        "data-surface": surface,
        "data-select-label": label,
        "data-selected": isSelected ? "" : undefined,
        "data-highlighted": isActive ? "" : undefined,
        "data-disabled": isItemDisabled ? "" : undefined,
      } as ComponentProps<"div">,
    ),
  })
}

const MemoizedAdaptedSelectItem = memo(
  AdaptedSelectItem,
) as typeof AdaptedSelectItem

export interface SysthemeSelectItemProps<Value = unknown> extends Omit<
  ComponentProps<typeof SelectItem>,
  "className" | "value"
> {
  readonly id?: string | undefined
  readonly value: Value
  readonly className?: string | undefined
}

/**
 * Option row for `SysthemeSelect`.
 * - On `"select"`, delegates to unmodified host `SelectItem` (omitting
 *   `content-visibility: auto` so `alignItemWithTrigger` stays intact).
 * - On `"drawer"` and `"sheet"`, renders a WAI-ARIA `role="option"` row with
 *   `min-h-12` (`48px`), roving `tabIndex`, and `[content-visibility:auto]
 *   [contain-intrinsic-size:auto_3rem]`.
 */
export function SysthemeSelectItem<Value = unknown>({
  id,
  ref,
  value,
  label,
  disabled: disabledProp = false,
  nativeButton,
  className,
  style,
  onClick,
  onFocus,
  render,
  children,
  ...props
}: SysthemeSelectItemProps<Value>) {
  const structure = useSysthemeSelectStructure()

  if (structure.surface === "select") {
    return (
      <SelectItem
        ref={ref}
        value={value}
        label={label}
        disabled={disabledProp}
        nativeButton={nativeButton}
        render={render}
        style={style}
        onClick={onClick}
        onFocus={onFocus}
        className={className}
        {...(id !== undefined ? ({ id } as Record<string, unknown>) : {})}
        {...props}
      >
        {children}
      </SelectItem>
    )
  }

  return (
    <MemoizedAdaptedSelectItem
      id={id}
      ref={ref as Ref<HTMLDivElement> | undefined}
      value={value}
      label={label}
      disabled={structure.disabled || disabledProp}
      surface={structure.surface}
      readOnly={structure.readOnly}
      highlightItemOnHover={structure.meta.highlightItemOnHover}
      className={className}
      style={style as AdaptedSelectItemProps<Value>["style"]}
      onClick={onClick as ComponentProps<"div">["onClick"]}
      onFocus={onFocus as ComponentProps<"div">["onFocus"]}
      render={
        render as useRender.RenderProp<AdaptedSelectItemRenderState> | undefined
      }
      {...(props as Omit<ComponentProps<"div">, "style">)}
    >
      {children}
    </MemoizedAdaptedSelectItem>
  )
}

export interface SysthemeSelectSeparatorProps extends Omit<
  ComponentProps<typeof SelectSeparator>,
  "className"
> {
  readonly className?: string | undefined
}

export function SysthemeSelectSeparator({
  className,
  ...props
}: SysthemeSelectSeparatorProps) {
  const structure = useSysthemeSelectStructure()

  if (structure.surface === "select") {
    return <SelectSeparator className={className} {...props} />
  }

  return (
    <Separator
      role="presentation"
      aria-hidden="true"
      data-slot="select-separator"
      className={cn(
        "pointer-events-none -mx-1 my-1 data-horizontal:w-auto",
        className,
      )}
      {...(props as ComponentProps<typeof Separator>)}
    />
  )
}

export type SysthemeSelectScrollUpButtonProps = Omit<
  ComponentProps<typeof SelectScrollUpButton>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeSelectScrollUpButton({
  className,
  ...props
}: SysthemeSelectScrollUpButtonProps) {
  const structure = useSysthemeSelectStructure()
  if (structure.surface !== "select") {
    return null
  }
  return <SelectScrollUpButton className={className} {...props} />
}

export type SysthemeSelectScrollDownButtonProps = Omit<
  ComponentProps<typeof SelectScrollDownButton>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeSelectScrollDownButton({
  className,
  ...props
}: SysthemeSelectScrollDownButtonProps) {
  const structure = useSysthemeSelectStructure()
  if (structure.surface !== "select") {
    return null
  }
  return <SelectScrollDownButton className={className} {...props} />
}

export type SysthemeSelectHeaderProps = ComponentProps<"div">

export function SysthemeSelectHeader({
  className,
  children,
  ...props
}: SysthemeSelectHeaderProps) {
  const structure = useSysthemeSelectStructure()
  const overlay = useSysthemeSelectOverlay()
  const slots = use(SysthemeSelectContentSlotsContext)

  if (structure.surface === "select" || slots?.headerSlot == null) {
    return null
  }

  let header: ReactNode
  if (structure.surface === "sheet" && overlay.sheetSurface !== undefined) {
    const SheetHeaderPart = overlay.sheetSurface.Header
    header = (
      <SheetHeaderPart edge={structure.edge} className={className} {...props}>
        <div
          className={cn("flex flex-col gap-1", slots.showCloseButton && "pe-8")}
        >
          {children}
        </div>
      </SheetHeaderPart>
    )
  } else {
    header = (
      <DrawerSurfaceHeader
        edge={structure.edge}
        className={className}
        {...props}
      >
        {children}
      </DrawerSurfaceHeader>
    )
  }

  return createPortal(header, slots.headerSlot)
}

export interface SysthemeSelectTitleProps extends Omit<
  DrawerSurfaceTitleProps,
  "className" | "edge"
> {
  readonly className?: DrawerSurfaceTitleProps["className"] | undefined
}

export function SysthemeSelectTitle({
  id: idProp,
  className,
  render,
  ref,
  ...props
}: SysthemeSelectTitleProps) {
  const structure = useSysthemeSelectStructure()
  const overlay = useSysthemeSelectOverlay()
  const slots = use(SysthemeSelectContentSlotsContext)
  const registerTitle = slots?.registerTitle
  const isAdapted = structure.surface !== "select"
  const {
    fallbackId,
    syncedId,
    ref: syncedTitleRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({
    render,
    id: idProp,
    ref,
    ready: isAdapted,
  })

  useIsomorphicLayoutEffect(() => {
    if (!isAdapted || registerTitle === undefined) {
      return
    }
    return registerTitle(syncedId)
  }, [isAdapted, registerTitle, syncedId])

  if (!isAdapted) {
    return null
  }

  if (structure.surface === "sheet" && overlay.sheetSurface !== undefined) {
    const SheetTitlePart = overlay.sheetSurface.Title
    return (
      <SheetTitlePart
        ref={syncedTitleRef}
        edge={resolveSurfaceEdge("sheet", structure.edge)}
        id={fallbackId}
        render={render as OverlaySurfaceRenderProp | undefined}
        className={resolveEmptyStateClassName(className)}
        {...(props as Omit<
          OverlaySheetSurfaceTitleProps,
          "ref" | "edge" | "id" | "render" | "className"
        >)}
      />
    )
  }

  return (
    <DrawerSurfaceTitle
      ref={syncedTitleRef}
      edge={resolveSurfaceEdge("drawer", structure.edge)}
      id={fallbackId}
      render={render}
      className={className}
      {...props}
    />
  )
}

export interface SysthemeSelectDescriptionProps extends Omit<
  DrawerSurfaceDescriptionProps,
  "className" | "edge"
> {
  readonly className?: DrawerSurfaceDescriptionProps["className"] | undefined
}

export function SysthemeSelectDescription({
  className,
  render,
  ...props
}: SysthemeSelectDescriptionProps) {
  const structure = useSysthemeSelectStructure()
  const overlay = useSysthemeSelectOverlay()

  if (structure.surface === "select") {
    return null
  }

  if (structure.surface === "sheet" && overlay.sheetSurface !== undefined) {
    const SheetDescriptionPart = overlay.sheetSurface.Description
    return (
      <SheetDescriptionPart
        edge={resolveSurfaceEdge("sheet", structure.edge)}
        render={render as OverlaySurfaceRenderProp | undefined}
        className={resolveEmptyStateClassName(className)}
        {...(props as Omit<
          OverlaySheetSurfaceDescriptionProps,
          "edge" | "render" | "className"
        >)}
      />
    )
  }

  return (
    <DrawerSurfaceDescription
      edge={resolveSurfaceEdge("drawer", structure.edge)}
      render={render}
      className={className}
      {...props}
    />
  )
}

export type SysthemeSelectItemMediaProps = ComponentProps<"span">

export function SysthemeSelectItemMedia({
  className,
  ...props
}: SysthemeSelectItemMediaProps) {
  return (
    <span
      data-slot="select-item-media"
      className={cn("flex shrink-0 items-center justify-center", className)}
      {...props}
    />
  )
}

export type SysthemeSelectItemContentProps = ComponentProps<"span">

export function SysthemeSelectItemContent({
  className,
  ...props
}: SysthemeSelectItemContentProps) {
  return (
    <span
      data-slot="select-item-content"
      className={cn(
        "flex min-w-0 flex-1 flex-col gap-0.5 text-start whitespace-normal",
        className,
      )}
      {...props}
    />
  )
}

export type SysthemeSelectItemTitleProps = ComponentProps<"span">

export function SysthemeSelectItemTitle({
  className,
  ...props
}: SysthemeSelectItemTitleProps) {
  return (
    <span
      data-slot="select-item-title"
      className={cn(
        "text-sm leading-snug font-medium text-foreground",
        className,
      )}
      {...props}
    />
  )
}

export type SysthemeSelectItemDescriptionProps = ComponentProps<"span">

export function SysthemeSelectItemDescription({
  className,
  ...props
}: SysthemeSelectItemDescriptionProps) {
  return (
    <span
      data-slot="select-item-description"
      className={cn("text-xs leading-snug text-muted-foreground", className)}
      {...props}
    />
  )
}

const TABBABLE_FOOTER_SELECTOR =
  'button:not([disabled]):not([tabindex="-1"]), [href]:not([tabindex="-1"]), input:not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])'

const FOOTER_ISOLATED_NAV_KEYS = new Set([
  "Tab",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
])

function focusPreferredNativeOption(popup: HTMLElement | null): boolean {
  if (popup === null) {
    return false
  }
  const target =
    popup.querySelector<HTMLElement>(
      '[role="option"][tabindex="0"]:not([aria-disabled="true"]):not([data-disabled])',
    ) ??
    popup.querySelector<HTMLElement>(
      '[role="option"][aria-selected="true"]:not([aria-disabled="true"]):not([data-disabled])',
    ) ??
    popup.querySelector<HTMLElement>(
      '[role="option"]:not([aria-disabled="true"]):not([data-disabled])',
    )
  if (target === null) {
    return false
  }
  target.focus()
  return true
}

export type SysthemeSelectFooterProps = SelectionCommitFooterProps

export function SysthemeSelectFooter({
  className,
  onKeyDown,
  ...props
}: SysthemeSelectFooterProps) {
  const structure = useSysthemeSelectStructure()
  const slots = use(SysthemeSelectContentSlotsContext)

  if (slots?.footerSlot == null) {
    return null
  }

  const isNativeSelect = structure.surface === "select"
  const nativePopup = isNativeSelect ? slots.footerSlot : null

  const handleFooterKeyDown = isNativeSelect
    ? (event: KeyboardEvent<HTMLDivElement>) => {
        onKeyDown?.(event)
        if (event.defaultPrevented || event.key === "Escape") {
          return
        }
        const isPrintableKey =
          event.key.length === 1 &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey
        if (FOOTER_ISOLATED_NAV_KEYS.has(event.key) || isPrintableKey) {
          // Prevent Base UI SelectPopup's useListNavigation / useTypeahead
          // from intercepting Shift+Tab (closing popup via focus-out) or
          // arrow/typeahead keys while focus is inside the staged footer.
          event.stopPropagation()
        }
        if (event.key === "Tab" && event.shiftKey) {
          const tabbables = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              TABBABLE_FOOTER_SELECTOR,
            ),
          )
          const firstTabbable = tabbables[0] ?? null
          if (
            firstTabbable === null ||
            event.target === firstTabbable ||
            event.target === event.currentTarget
          ) {
            if (focusPreferredNativeOption(nativePopup)) {
              event.preventDefault()
            }
          }
        }
      }
    : onKeyDown

  return createPortal(
    <SelectionCommitFooter
      onKeyDown={handleFooterKeyDown}
      className={cn(
        isNativeSelect && "sticky bottom-0 z-10 bg-popover",
        className,
      )}
      {...props}
    />,
    slots.footerSlot,
  )
}

export type SysthemeSelectApplyProps = SelectionCommitActionButtonProps
export function SysthemeSelectApply({
  disabled,
  ...props
}: SysthemeSelectApplyProps) {
  const structure = useSysthemeSelectStructure()
  const isLocked = structure.disabled || structure.readOnly
  return (
    <SelectionCommitApply disabled={isLocked ? true : disabled} {...props} />
  )
}

export type SysthemeSelectClearProps = SelectionCommitActionButtonProps
export function SysthemeSelectClear({
  disabled,
  ...props
}: SysthemeSelectClearProps) {
  const structure = useSysthemeSelectStructure()
  const isLocked = structure.disabled || structure.readOnly
  return (
    <SelectionCommitClear disabled={isLocked ? true : disabled} {...props} />
  )
}

export type SysthemeSelectResetProps = SelectionCommitActionButtonProps
export function SysthemeSelectReset({
  disabled,
  ...props
}: SysthemeSelectResetProps) {
  const structure = useSysthemeSelectStructure()
  const isLocked = structure.disabled || structure.readOnly
  return (
    <SelectionCommitReset disabled={isLocked ? true : disabled} {...props} />
  )
}

export type SysthemeSelectCancelProps = SelectionCommitActionButtonProps
export const SysthemeSelectCancel = SelectionCommitCancel
