"use client"

import {
  createContext,
  use,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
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

import { DrawerHeader } from "@/components/ui/drawer"
import {
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  useTitleRegistry,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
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
import { SheetHeader } from "@/components/ui/sheet"
import {
  normalizeSurfaceKind,
  resolveSurfaceEdge,
  type EdgeDirection,
} from "@/lib/responsive-engine"
import {
  itemsMatch,
  useResponsiveSelect,
  useResponsiveSelectStructure,
  type ResponsiveSelectSurface,
} from "@/components/ui/responsive-select-core"

export {
  type ResponsiveSelectOptionItem,
  type ResponsiveSelectOptionGroup,
  type ResponsiveSelectItems,
  type ResolveSelectValueLabelOptions,
  resolveSelectValueLabel,
  type ResponsiveSelectSurface,
  type ResponsiveSelectChangeEventDetails,
  type ResponsiveSelectActions,
  type ResponsiveSelectDrawerProps,
  type ResponsiveSelectSheetProps,
  type ResponsiveSelectState,
  type ResponsiveSelectControllerActions,
  type ResponsiveSelectMeta,
  type ResponsiveSelectContextValue,
  type ResponsiveSelectProps,
  ResponsiveSelect,
  type ResponsiveSelectTriggerState,
  type ResponsiveSelectTriggerProps,
  ResponsiveSelectTrigger,
  type ResponsiveSelectValueProps,
  ResponsiveSelectValue,
} from "@/components/ui/responsive-select-core"

const EMPTY_VALUE_SET: ReadonlySet<unknown> = new Set()
const NOOP = () => {}
const TYPEAHEAD_RESET_MS = 500
const LISTBOX_PAGE_STEP = 10
const FALLBACK_ADAPTED_LABEL = "Select an option"

const ITEM_CHECK_ICON = (
  <CheckIcon aria-hidden="true" className="pointer-events-none" />
)

const TYPEAHEAD_COLLATOR = new Intl.Collator(undefined, {
  usage: "search",
  sensitivity: "base",
})

function startsWithCollator(label: string, query: string): boolean {
  const normalizedQuery = query.normalize("NFC")
  if (normalizedQuery.length === 0) {
    return true
  }
  const normalizedLabel = label.normalize("NFC")
  if (normalizedLabel.length < normalizedQuery.length) {
    return false
  }
  return (
    TYPEAHEAD_COLLATOR.compare(
      normalizedLabel.slice(0, normalizedQuery.length),
      normalizedQuery,
    ) === 0
  )
}

function isEditableTarget(target: EventTarget | null): boolean {
  let node: Element | null =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null
  while (node !== null) {
    const tagName = node.tagName
    if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
      return true
    }
    if (node instanceof HTMLElement && node.isContentEditable) {
      return true
    }
    const contentEditableAttr = node.getAttribute("contenteditable")
    if (
      contentEditableAttr === "" ||
      contentEditableAttr === "true" ||
      contentEditableAttr === "plaintext-only"
    ) {
      return true
    }
    node = node.parentElement
  }
  return false
}

export type ResponsiveSelectContentState = Pick<
  SelectPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export interface ResponsiveSelectContentProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly className?: string | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveSelectContentState>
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
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
}

interface ResponsiveSelectContentSlotsContextValue {
  readonly headerSlot: HTMLDivElement | null
  readonly footerSlot: HTMLDivElement | null
  readonly registerTitle: (id?: string) => () => void
}

const ResponsiveSelectContentSlotsContext =
  createContext<ResponsiveSelectContentSlotsContextValue | null>(null)

interface ActiveOptionStore {
  readonly getActiveId: () => string | null
  readonly setActiveId: (id: string | null) => void
  readonly subscribe: (listener: () => void) => () => void
}

function createActiveOptionStore(): ActiveOptionStore {
  let activeId: string | null = null
  const listeners = new Set<() => void>()

  return {
    getActiveId() {
      return activeId
    },
    setActiveId(nextId) {
      if (Object.is(activeId, nextId)) {
        return
      }
      activeId = nextId
      for (const listener of listeners) {
        listener()
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

interface AdaptedListboxContextValue {
  readonly activeOptionStore: ActiveOptionStore
  readonly ensureValidActiveOption: (invalidId: string) => void
  readonly selectOption: (itemValue: unknown) => void
  readonly isSelected: (itemValue: unknown) => boolean
  readonly highlightItemOnHover: boolean
}

const AdaptedListboxContext = createContext<AdaptedListboxContextValue | null>(
  null,
)

interface AdaptedGroupContextValue {
  readonly registerLabel: (id?: string) => () => void
}

const AdaptedGroupContext = createContext<AdaptedGroupContextValue | null>(null)

function getEnabledOptionElements(listbox: HTMLElement | null): HTMLElement[] {
  if (listbox === null) {
    return []
  }
  return Array.from(
    listbox.querySelectorAll<HTMLElement>(
      '[role="option"]:not([aria-disabled="true"])',
    ),
  )
}

function getOptionTypeaheadLabel(element: HTMLElement): string {
  const explicit = element.getAttribute("data-select-label")
  if (explicit !== null) {
    return explicit.trim()
  }
  return (element.textContent ?? "").trim()
}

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
    // Ignore React synthetic events bubbling across createPortal from
    // ResponsiveSelectHeader/Footer or originating inside editable descendants.
    if (
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target) ||
      isEditableTarget(event.target)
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
 * 3-way overlay content container for `ResponsiveSelect`:
 * - On `"select"` (Native Surface), delegates to unmodified host `SelectContent`
 *   with `align`, `side`, and `alignItemWithTrigger`.
 * - On `"drawer"` and `"sheet"`, mounts `ResponsiveDrawerContentShell` or
 *   `ResponsiveNonModalSheetContent` housing `ResponsivePickerFrame` and a
 *   dedicated WAI-ARIA listbox (`role="listbox"` / `role="option"`).
 */
export function ResponsiveSelectContent({
  className,
  render,
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  alignItemWithTrigger = true,
  showCloseButton = true,
  initialFocus: initialFocusProp,
  finalFocus: finalFocusProp,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  onKeyDown: onKeyDownProp,
  ref,
  children,
  ...props
}: ResponsiveSelectContentProps) {
  const overlay = useResponsiveOverlay<ResponsiveSelectSurface>()
  const select = useResponsiveSelect()

  const popupRef = useRef<HTMLDivElement | null>(null)
  const listboxRef = useRef<HTMLDivElement | null>(null)
  const typeaheadBufferRef = useRef("")
  const typeaheadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null)
  const [footerSlot, setFooterSlot] = useState<HTMLDivElement | null>(null)
  const [nativePopupElement, setNativePopupElement] =
    useState<HTMLDivElement | null>(null)
  const { titleId: activeTitleId, registerTitle } = useTitleRegistry()
  const [activeOptionStore] = useState(createActiveOptionStore)

  const clearTypeahead = useCallback(() => {
    if (typeaheadTimerRef.current !== null) {
      clearTimeout(typeaheadTimerRef.current)
      typeaheadTimerRef.current = null
    }
    typeaheadBufferRef.current = ""
  }, [])

  const attachListboxRef = useCallback(
    (node: HTMLDivElement | null) => {
      listboxRef.current = node
      return () => {
        listboxRef.current = null
        clearTypeahead()
        activeOptionStore.setActiveId(null)
      }
    },
    [activeOptionStore, clearTypeahead],
  )

  useIsomorphicLayoutEffect(() => {
    if (!select.state.open) {
      clearTypeahead()
      activeOptionStore.setActiveId(null)
    }
  }, [activeOptionStore, clearTypeahead, select.state.open])

  const activatePreferredOption = useCallback(
    (options: readonly HTMLElement[]): HTMLElement | null => {
      if (options.length === 0) {
        activeOptionStore.setActiveId(null)
        return null
      }
      const target =
        options.find(
          (option) => option.getAttribute("aria-selected") === "true",
        ) ??
        options[0] ??
        null
      activeOptionStore.setActiveId(
        target !== null && target.id.length > 0 ? target.id : null,
      )
      return target
    },
    [activeOptionStore],
  )

  const getInitialOptionElement = useCallback(
    (): HTMLElement | null =>
      activatePreferredOption(getEnabledOptionElements(listboxRef.current)),
    [activatePreferredOption],
  )

  const ensureValidActiveOption = useCallback(
    (invalidId: string) => {
      if (activeOptionStore.getActiveId() !== invalidId) {
        return
      }
      const options = getEnabledOptionElements(listboxRef.current).filter(
        (option) => option.id !== invalidId,
      )
      activatePreferredOption(options)
    },
    [activatePreferredOption, activeOptionStore],
  )

  const touchSafeInitialFocus = useTouchSafeInitialFocus(
    getInitialOptionElement,
    popupRef,
  )

  const resolvedInitialFocus = initialFocusProp ?? touchSafeInitialFocus
  const resolvedFinalFocus = overlay.meta.resolveFinalFocus(finalFocusProp)

  const focusOption = useCallback(
    (option: HTMLElement | undefined) => {
      if (option === undefined) {
        return
      }
      if (option.id.length > 0) {
        activeOptionStore.setActiveId(option.id)
      }
      option.focus()
      if (typeof option.scrollIntoView === "function") {
        option.scrollIntoView({ block: "nearest" })
      }
    },
    [activeOptionStore],
  )

  const handleListboxFocus = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      if (event.target !== listboxRef.current) {
        return
      }
      const target = getInitialOptionElement()
      if (target !== null) {
        focusOption(target)
      }
    },
    [focusOption, getInitialOptionElement],
  )

  const handlePopupKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDownProp?.(event)
      if (event.defaultPrevented || event.target !== popupRef.current) {
        return
      }
      if (
        event.key !== "ArrowDown" &&
        event.key !== "ArrowUp" &&
        event.key !== "Home" &&
        event.key !== "End"
      ) {
        return
      }
      const options = getEnabledOptionElements(listboxRef.current)
      if (options.length === 0) {
        return
      }
      event.preventDefault()
      if (event.key === "ArrowUp" || event.key === "End") {
        focusOption(options[options.length - 1])
        return
      }
      if (event.key === "Home") {
        focusOption(options[0])
        return
      }
      const target = getInitialOptionElement() ?? options[0]
      focusOption(target)
    },
    [focusOption, getInitialOptionElement, onKeyDownProp],
  )

  const handleListboxKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const options = getEnabledOptionElements(listboxRef.current)
      if (options.length === 0) {
        return
      }

      const activeEl =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
      const currentIndex = activeEl !== null ? options.indexOf(activeEl) : -1

      if (event.key === "ArrowDown") {
        event.preventDefault()
        const nextIndex =
          currentIndex === -1
            ? 0
            : Math.min(currentIndex + 1, options.length - 1)
        focusOption(options[nextIndex])
        return
      }

      if (event.key === "ArrowUp") {
        event.preventDefault()
        const prevIndex =
          currentIndex === -1
            ? options.length - 1
            : Math.max(currentIndex - 1, 0)
        focusOption(options[prevIndex])
        return
      }

      if (event.key === "Home") {
        event.preventDefault()
        focusOption(options[0])
        return
      }

      if (event.key === "End") {
        event.preventDefault()
        focusOption(options[options.length - 1])
        return
      }

      if (event.key === "PageDown") {
        event.preventDefault()
        const base = currentIndex === -1 ? 0 : currentIndex
        focusOption(
          options[Math.min(base + LISTBOX_PAGE_STEP, options.length - 1)],
        )
        return
      }

      if (event.key === "PageUp") {
        event.preventDefault()
        const base = currentIndex === -1 ? 0 : currentIndex
        focusOption(options[Math.max(base - LISTBOX_PAGE_STEP, 0)])
        return
      }

      if (event.key === "Enter") {
        if (currentIndex !== -1) {
          event.preventDefault()
          options[currentIndex]?.click()
        }
        return
      }

      if (event.key === " ") {
        if (typeaheadBufferRef.current.length > 0) {
          const candidateQuery = `${typeaheadBufferRef.current} `
          const matchingOption = options.find((option) =>
            startsWithCollator(getOptionTypeaheadLabel(option), candidateQuery),
          )
          if (matchingOption !== undefined) {
            event.preventDefault()
            typeaheadBufferRef.current = candidateQuery
            if (typeaheadTimerRef.current !== null) {
              clearTimeout(typeaheadTimerRef.current)
            }
            typeaheadTimerRef.current = setTimeout(
              clearTypeahead,
              TYPEAHEAD_RESET_MS,
            )
            focusOption(matchingOption)
            return
          }
          clearTypeahead()
        }
        if (currentIndex !== -1) {
          event.preventDefault()
          options[currentIndex]?.click()
        }
        return
      }

      if (
        event.key.length === 1 &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        event.preventDefault()
        const char = event.key
        const prevBuffer = typeaheadBufferRef.current
        const isRepeatedSingleChar =
          prevBuffer.length === 1 &&
          TYPEAHEAD_COLLATOR.compare(prevBuffer, char) === 0
        const query = isRepeatedSingleChar ? char : prevBuffer + char
        typeaheadBufferRef.current = query

        if (typeaheadTimerRef.current !== null) {
          clearTimeout(typeaheadTimerRef.current)
        }
        typeaheadTimerRef.current = setTimeout(
          clearTypeahead,
          TYPEAHEAD_RESET_MS,
        )

        let startIndex = 0
        if (currentIndex !== -1) {
          startIndex = isRepeatedSingleChar
            ? (currentIndex + 1) % options.length
            : currentIndex
        }

        for (let offset = 0; offset < options.length; offset += 1) {
          const idx = (startIndex + offset) % options.length
          const candidate = options[idx]
          if (
            candidate !== undefined &&
            startsWithCollator(getOptionTypeaheadLabel(candidate), query)
          ) {
            focusOption(candidate)
            return
          }
        }
      }
    },
    [clearTypeahead, focusOption],
  )

  const selectedValueSet = useMemo<ReadonlySet<unknown> | null>(() => {
    if (
      !select.state.multiple ||
      select.meta.isItemEqualToValue !== undefined
    ) {
      return null
    }
    return Array.isArray(select.state.value)
      ? new Set<unknown>(select.state.value)
      : EMPTY_VALUE_SET
  }, [
    select.meta.isItemEqualToValue,
    select.state.multiple,
    select.state.value,
  ])

  const isSelected = useCallback(
    (itemValue: unknown): boolean => {
      if (selectedValueSet !== null) {
        return selectedValueSet.has(itemValue)
      }
      const current = select.state.value
      if (select.state.multiple) {
        return (
          Array.isArray(current) &&
          current.some((entry) =>
            itemsMatch(entry, itemValue, select.meta.isItemEqualToValue),
          )
        )
      }
      return itemsMatch(current, itemValue, select.meta.isItemEqualToValue)
    },
    [
      select.meta.isItemEqualToValue,
      select.state.multiple,
      select.state.value,
      selectedValueSet,
    ],
  )

  const adaptedListboxContextValue = useMemo<AdaptedListboxContextValue>(
    () => ({
      activeOptionStore,
      ensureValidActiveOption,
      selectOption: select.actions.selectOption,
      isSelected,
      highlightItemOnHover: select.meta.highlightItemOnHover,
    }),
    [
      activeOptionStore,
      ensureValidActiveOption,
      isSelected,
      select.actions.selectOption,
      select.meta.highlightItemOnHover,
    ],
  )

  const slotsContextValue = useMemo<ResponsiveSelectContentSlotsContextValue>(
    () => ({
      headerSlot,
      footerSlot:
        select.state.surface === "select" ? nativePopupElement : footerSlot,
      registerTitle,
    }),
    [
      footerSlot,
      headerSlot,
      nativePopupElement,
      registerTitle,
      select.state.surface,
    ],
  )

  const handleNativePopupRef = useCallback((node: HTMLDivElement | null) => {
    popupRef.current = node
    setNativePopupElement(node)
  }, [])

  const mergedNativePopupRef = useMergedRefs<HTMLDivElement>(
    handleNativePopupRef,
    ref,
  )
  const mergedAdaptedPopupRef = useMergedRefs<HTMLDivElement>(popupRef, ref)

  if (select.state.surface === "select") {
    return (
      <ResponsiveSelectContentSlotsContext value={slotsContextValue}>
        <SelectContent
          ref={mergedNativePopupRef}
          render={render}
          side={side}
          sideOffset={sideOffset}
          align={align}
          alignOffset={alignOffset}
          alignItemWithTrigger={alignItemWithTrigger}
          finalFocus={resolvedFinalFocus}
          onKeyDown={onKeyDownProp}
          data-surface="select"
          data-mode={select.state.mode}
          className={className}
          {...props}
        >
          {children}
        </SelectContent>
      </ResponsiveSelectContentSlotsContext>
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
    <ResponsiveSelectContentSlotsContext value={slotsContextValue}>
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
    </ResponsiveSelectContentSlotsContext>
  )

  if (select.state.surface === "drawer") {
    const edge: EdgeDirection = select.state.edge ?? "bottom"
    return (
      <ResponsiveDrawerContentShell
        ref={mergedAdaptedPopupRef}
        render={render}
        edge={edge}
        open={select.state.open}
        initialFocus={resolvedInitialFocus}
        finalFocus={resolvedFinalFocus}
        componentName="ResponsiveSelect"
        warnMissingAccessibleName={false}
        innerDataSlot="responsive-select-inner"
        onKeyDown={handlePopupKeyDown}
        {...adaptedAriaProps}
        data-select-content=""
        data-mode={select.state.mode}
        className={cn("gap-0 overflow-hidden p-0", className)}
        {...props}
      >
        {pickerFrame}
      </ResponsiveDrawerContentShell>
    )
  }

  const edge: EdgeDirection = select.state.edge ?? "right"
  return (
    <ResponsiveNonModalSheetContent
      ref={mergedAdaptedPopupRef}
      render={render}
      side={edge}
      modal={overlay.state.modal}
      showCloseButton={showCloseButton}
      open={select.state.open}
      initialFocus={resolvedInitialFocus}
      finalFocus={resolvedFinalFocus}
      componentName="ResponsiveSelect"
      warnMissingAccessibleName={false}
      onKeyDown={handlePopupKeyDown}
      {...adaptedAriaProps}
      data-select-content=""
      data-surface="sheet"
      data-edge={edge}
      data-mode={select.state.mode}
      className={cn("max-h-dvh gap-0 overflow-hidden p-0", className)}
      {...props}
    >
      {pickerFrame}
    </ResponsiveNonModalSheetContent>
  )
}

export interface ResponsiveSelectGroupProps extends Omit<
  ComponentProps<typeof SelectGroup>,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveSelectGroup({
  className,
  children,
  ...props
}: ResponsiveSelectGroupProps) {
  const structure = useResponsiveSelectStructure()
  const { titleIds: labelIds, registerTitle: registerLabel } =
    useTitleRegistry()

  const groupContextValue = useMemo<AdaptedGroupContextValue>(
    () => ({ registerLabel }),
    [registerLabel],
  )

  if (structure.surface === "select") {
    return (
      <SelectGroup className={className} {...props}>
        {children}
      </SelectGroup>
    )
  }

  return (
    <AdaptedGroupContext value={groupContextValue}>
      <div
        role="group"
        aria-labelledby={labelIds.length > 0 ? labelIds.join(" ") : undefined}
        data-slot="select-group"
        className={cn("flex flex-col gap-0.5 py-1", className)}
        {...(props as ComponentProps<"div">)}
      >
        {children}
      </div>
    </AdaptedGroupContext>
  )
}

export interface ResponsiveSelectLabelProps extends Omit<
  ComponentProps<typeof SelectLabel>,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveSelectLabel({
  id: idProp,
  className,
  ...props
}: ResponsiveSelectLabelProps) {
  const structure = useResponsiveSelectStructure()
  const group = use(AdaptedGroupContext)
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const registerLabel = group?.registerLabel

  useIsomorphicLayoutEffect(() => {
    if (structure.surface === "select" || registerLabel === undefined) {
      return
    }
    return registerLabel(resolvedId)
  }, [registerLabel, resolvedId, structure.surface])

  if (structure.surface === "select") {
    return <SelectLabel id={idProp} className={className} {...props} />
  }

  return (
    <div
      id={resolvedId}
      role="presentation"
      data-slot="select-label"
      className={cn(
        "px-3 py-1.5 text-xs font-medium text-muted-foreground",
        className,
      )}
      {...(props as ComponentProps<"div">)}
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
  "className"
> {
  readonly value: Value
  readonly label?: string | undefined
  readonly disabled: boolean
  readonly surface: ResponsiveSelectSurface
  readonly readOnly: boolean
  readonly highlightItemOnHover: boolean
  readonly className?: string | undefined
  readonly render?:
    useRender.RenderProp<AdaptedSelectItemRenderState> | undefined
}

function AdaptedSelectItem<Value = unknown>({
  value,
  label,
  disabled: isItemDisabled,
  surface,
  readOnly,
  highlightItemOnHover,
  className,
  onClick,
  onFocus,
  render,
  children,
  ...props
}: AdaptedSelectItemProps<Value>) {
  const listbox = use(AdaptedListboxContext)
  const optionId = useId()
  const isSelected = listbox?.isSelected(value) ?? false

  const activeOptionStore = listbox?.activeOptionStore
  const ensureValidActiveOption = listbox?.ensureValidActiveOption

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

  const isActiveRef = useRef(isActive)
  useIsomorphicLayoutEffect(() => {
    isActiveRef.current = isActive
    if (isActive && isItemDisabled) {
      ensureValidActiveOption?.(optionId)
    }
  }, [ensureValidActiveOption, isActive, isItemDisabled, optionId])

  useIsomorphicLayoutEffect(
    () => () => {
      if (isActiveRef.current) {
        ensureValidActiveOption?.(optionId)
      }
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
          className="pointer-events-none absolute right-3 flex size-4 items-center justify-center text-foreground"
        >
          {ITEM_CHECK_ICON}
        </span>
      )}
    </>
  )

  return useRender<AdaptedSelectItemRenderState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    state: {
      selected: isSelected,
      highlighted: isActive,
      disabled: isItemDisabled,
    },
    stateAttributesMapping: ADAPTED_SELECT_ITEM_STATE_MAPPING,
    props: mergeProps<"div">(
      {
        id: optionId,
        role: "option",
        "aria-selected": isSelected,
        "aria-disabled": isItemDisabled || undefined,
        tabIndex: isActive && !isItemDisabled ? 0 : -1,
        onClick: handleClick,
        onFocus: handleFocus,
        className: cn(
          "relative flex min-h-12 w-full cursor-default items-center gap-2 rounded-md py-2 pr-9 pl-3 text-sm outline-hidden select-none [contain-intrinsic-size:auto_3rem] [content-visibility:auto] focus-visible:bg-accent focus-visible:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
          highlightItemOnHover && "hover:bg-accent/60",
          className,
        ),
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

export interface ResponsiveSelectItemProps<Value = unknown> extends Omit<
  ComponentProps<typeof SelectItem>,
  "className" | "value"
> {
  readonly value: Value
  readonly className?: string | undefined
}

/**
 * Option row for `ResponsiveSelect`.
 * - On `"select"`, delegates to unmodified host `SelectItem` (omitting
 *   `content-visibility: auto` so `alignItemWithTrigger` stays intact).
 * - On `"drawer"` and `"sheet"`, renders a WAI-ARIA `role="option"` row with
 *   `min-h-12` (`48px`), roving `tabIndex`, and `[content-visibility:auto]
 *   [contain-intrinsic-size:auto_3rem]`.
 */
export function ResponsiveSelectItem<Value = unknown>({
  value,
  label,
  disabled: disabledProp = false,
  className,
  onClick,
  onFocus,
  render,
  children,
  ...props
}: ResponsiveSelectItemProps<Value>) {
  const structure = useResponsiveSelectStructure()

  if (structure.surface === "select") {
    return (
      <SelectItem
        value={value}
        label={label}
        disabled={disabledProp}
        render={render}
        onClick={onClick}
        onFocus={onFocus}
        className={className}
        {...props}
      >
        {children}
      </SelectItem>
    )
  }

  return (
    <AdaptedSelectItem
      value={value}
      label={label}
      disabled={structure.disabled || disabledProp}
      surface={structure.surface}
      readOnly={structure.readOnly}
      highlightItemOnHover={structure.meta.highlightItemOnHover}
      className={className}
      onClick={onClick as ComponentProps<"div">["onClick"]}
      onFocus={onFocus as ComponentProps<"div">["onFocus"]}
      render={
        render as useRender.RenderProp<AdaptedSelectItemRenderState> | undefined
      }
      {...(props as ComponentProps<"div">)}
    >
      {children}
    </AdaptedSelectItem>
  )
}

export interface ResponsiveSelectSeparatorProps extends Omit<
  ComponentProps<typeof SelectSeparator>,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveSelectSeparator({
  className,
  ...props
}: ResponsiveSelectSeparatorProps) {
  const structure = useResponsiveSelectStructure()

  if (structure.surface === "select") {
    return <SelectSeparator className={className} {...props} />
  }

  return (
    <Separator
      data-slot="select-separator"
      className={cn(
        "pointer-events-none -mx-1 my-1 data-horizontal:w-auto",
        className,
      )}
      {...(props as ComponentProps<typeof Separator>)}
    />
  )
}

export type ResponsiveSelectScrollUpButtonProps = Omit<
  ComponentProps<typeof SelectScrollUpButton>,
  "className"
> & {
  readonly className?: string | undefined
}

export function ResponsiveSelectScrollUpButton({
  className,
  ...props
}: ResponsiveSelectScrollUpButtonProps) {
  const structure = useResponsiveSelectStructure()
  if (structure.surface !== "select") {
    return null
  }
  return <SelectScrollUpButton className={className} {...props} />
}

export type ResponsiveSelectScrollDownButtonProps = Omit<
  ComponentProps<typeof SelectScrollDownButton>,
  "className"
> & {
  readonly className?: string | undefined
}

export function ResponsiveSelectScrollDownButton({
  className,
  ...props
}: ResponsiveSelectScrollDownButtonProps) {
  const structure = useResponsiveSelectStructure()
  if (structure.surface !== "select") {
    return null
  }
  return <SelectScrollDownButton className={className} {...props} />
}

export type ResponsiveSelectHeaderProps = ComponentProps<"div">

export function ResponsiveSelectHeader({
  className,
  ...props
}: ResponsiveSelectHeaderProps) {
  const structure = useResponsiveSelectStructure()
  const slots = use(ResponsiveSelectContentSlotsContext)

  if (structure.surface === "select" || slots?.headerSlot == null) {
    return null
  }

  const header =
    structure.surface === "drawer" ? (
      <DrawerHeader
        data-surface="drawer"
        data-edge={structure.edge ?? "bottom"}
        className={cn("pb-2", className)}
        {...props}
      />
    ) : (
      <div className="shrink-0 pr-8">
        <SheetHeader
          data-surface="sheet"
          data-edge={structure.edge ?? "right"}
          className={className}
          {...props}
        />
      </div>
    )

  return createPortal(header, slots.headerSlot)
}

export interface ResponsiveSelectTitleProps extends Omit<
  ComponentProps<typeof ResponsiveAdaptedOverlayTitle>,
  "className" | "surface" | "edge"
> {
  readonly className?: string | undefined
}

export function ResponsiveSelectTitle({
  id: idProp,
  className,
  ...props
}: ResponsiveSelectTitleProps) {
  const structure = useResponsiveSelectStructure()
  const slots = use(ResponsiveSelectContentSlotsContext)
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const registerTitle = slots?.registerTitle

  useIsomorphicLayoutEffect(() => {
    if (structure.surface === "select" || registerTitle === undefined) {
      return
    }
    return registerTitle(resolvedId)
  }, [registerTitle, resolvedId, structure.surface])

  if (structure.surface === "select") {
    return null
  }

  return (
    <ResponsiveAdaptedOverlayTitle
      surface={structure.surface}
      edge={resolveSurfaceEdge(structure.surface, structure.edge)}
      id={resolvedId}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveSelectDescriptionProps extends Omit<
  ComponentProps<typeof ResponsiveAdaptedOverlayDescription>,
  "className" | "surface" | "edge"
> {
  readonly className?: string | undefined
}

export function ResponsiveSelectDescription({
  className,
  ...props
}: ResponsiveSelectDescriptionProps) {
  const structure = useResponsiveSelectStructure()

  if (structure.surface === "select") {
    return null
  }

  return (
    <ResponsiveAdaptedOverlayDescription
      surface={structure.surface}
      edge={resolveSurfaceEdge(structure.surface, structure.edge)}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveSelectItemMediaProps = ComponentProps<"span">

export function ResponsiveSelectItemMedia({
  className,
  ...props
}: ResponsiveSelectItemMediaProps) {
  return (
    <span
      data-slot="select-item-media"
      className={cn("flex shrink-0 items-center justify-center", className)}
      {...props}
    />
  )
}

export type ResponsiveSelectItemContentProps = ComponentProps<"span">

export function ResponsiveSelectItemContent({
  className,
  ...props
}: ResponsiveSelectItemContentProps) {
  return (
    <span
      data-slot="select-item-content"
      className={cn(
        "flex min-w-0 flex-1 flex-col gap-0.5 text-left whitespace-normal",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveSelectItemTitleProps = ComponentProps<"span">

export function ResponsiveSelectItemTitle({
  className,
  ...props
}: ResponsiveSelectItemTitleProps) {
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

export type ResponsiveSelectItemDescriptionProps = ComponentProps<"span">

export function ResponsiveSelectItemDescription({
  className,
  ...props
}: ResponsiveSelectItemDescriptionProps) {
  return (
    <span
      data-slot="select-item-description"
      className={cn("text-xs leading-snug text-muted-foreground", className)}
      {...props}
    />
  )
}

export type ResponsiveSelectFooterProps = SelectionCommitFooterProps

export function ResponsiveSelectFooter({
  className,
  ...props
}: ResponsiveSelectFooterProps) {
  const structure = useResponsiveSelectStructure()
  const slots = use(ResponsiveSelectContentSlotsContext)

  if (slots?.footerSlot == null) {
    return null
  }

  return createPortal(
    <SelectionCommitFooter
      className={cn(
        structure.surface === "select" && "sticky bottom-0",
        className,
      )}
      {...props}
    />,
    slots.footerSlot,
  )
}

export type ResponsiveSelectApplyProps = SelectionCommitActionButtonProps
export const ResponsiveSelectApply = SelectionCommitApply

export type ResponsiveSelectClearProps = SelectionCommitActionButtonProps
export const ResponsiveSelectClear = SelectionCommitClear

export type ResponsiveSelectResetProps = SelectionCommitActionButtonProps
export const ResponsiveSelectReset = SelectionCommitReset

export type ResponsiveSelectCancelProps = SelectionCommitActionButtonProps
export const ResponsiveSelectCancel = SelectionCommitCancel
