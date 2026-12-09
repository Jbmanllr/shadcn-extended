"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  type ComponentProps,
  type PointerEvent,
} from "react"
import { cn } from "cn"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
} from "@/lib/react-utils"

export type PickerTabInteractionType =
  "" | "mouse" | "touch" | "pen" | "keyboard"

export interface PickerTabAutoAdvanceInfo {
  readonly interaction: PickerTabInteractionType
  readonly isCoarse: boolean
}

export interface UseTabAutoAdvanceFocusOptions<TTab extends string> {
  readonly activeTab: TTab
  readonly enabled?: boolean | undefined
  readonly inputCapability?: "fine" | "coarse" | undefined
  readonly getDepartingPanel: (
    currentTab: TTab,
  ) => HTMLElement | null | undefined
  readonly getEvacuationTarget: (
    nextTab: TTab,
    currentTab: TTab,
    info: PickerTabAutoAdvanceInfo,
  ) => HTMLElement | null | undefined
  readonly getArrivalTarget: (
    arrivedTab: TTab,
    info: PickerTabAutoAdvanceInfo,
  ) => HTMLElement | null | undefined
  readonly onSwitchTab: (nextTab: TTab) => void
}

/**
 * Coordinates focus evacuation out of a departing `keepMounted` tab panel
 * *before* declarative `inert` engages, then restores focus into the arrived
 * panel on the next layout commit while avoiding coarse-pointer OSK triggers.
 * Clears pending state after two animation frames (supporting React 19
 * `startTransition` controlled tab acceptance while expiring declined switches).
 */
export function useTabAutoAdvanceFocus<TTab extends string>({
  activeTab,
  enabled = true,
  inputCapability,
  getDepartingPanel,
  getEvacuationTarget,
  getArrivalTarget,
  onSwitchTab,
}: UseTabAutoAdvanceFocusOptions<TTab>) {
  const activeTabRef = useRef(activeTab)
  const lastInteractionRef = useRef<PickerTabInteractionType>("")
  const pendingRef = useRef<
    (PickerTabAutoAdvanceInfo & { readonly targetTab: TTab }) | null
  >(null)
  const cancelExpiryRef = useRef<(() => void) | null>(null)
  const tokenRef = useRef(0)
  const callbacksRef = useRef({
    getDepartingPanel,
    getEvacuationTarget,
    getArrivalTarget,
    onSwitchTab,
  })

  useIsomorphicLayoutEffect(() => {
    activeTabRef.current = activeTab
  }, [activeTab])

  useIsomorphicLayoutEffect(() => {
    callbacksRef.current = {
      getDepartingPanel,
      getEvacuationTarget,
      getArrivalTarget,
      onSwitchTab,
    }
  })

  const clearPending = useCallback(() => {
    tokenRef.current += 1
    pendingRef.current = null
    cancelExpiryRef.current?.()
    cancelExpiryRef.current = null
  }, [])

  useEffect(() => clearPending, [clearPending])

  const scheduleAdvance = useCallback(
    (nextTab: TTab) => {
      clearPending()
      const currentTab = activeTabRef.current
      const last = lastInteractionRef.current
      const interaction: PickerTabInteractionType =
        inputCapability === "coarse" ? "touch" : last
      const isCoarse =
        inputCapability === "coarse" ||
        (inputCapability !== "fine" &&
          (last === "touch" ||
            (last === "" &&
              typeof navigator !== "undefined" &&
              navigator.maxTouchPoints > 0)))
      const info: PickerTabAutoAdvanceInfo = { interaction, isCoarse }

      const departingPanel = callbacksRef.current.getDepartingPanel(currentTab)
      const activeEl =
        typeof document !== "undefined" ? document.activeElement : null
      if (
        departingPanel != null &&
        typeof Node !== "undefined" &&
        activeEl instanceof Node &&
        departingPanel.contains(activeEl)
      ) {
        callbacksRef.current
          .getEvacuationTarget(nextTab, currentTab, info)
          ?.focus({ preventScroll: true })
      }

      const token = tokenRef.current + 1
      tokenRef.current = token
      pendingRef.current = { targetTab: nextTab, ...info }
      callbacksRef.current.onSwitchTab(nextTab)
      if (tokenRef.current === token) {
        cancelExpiryRef.current = scheduleDoubleAnimationFrame(() => {
          if (tokenRef.current === token) {
            pendingRef.current = null
            cancelExpiryRef.current = null
          }
        })
      }
    },
    [clearPending, inputCapability],
  )

  useIsomorphicLayoutEffect(() => {
    if (!enabled) {
      clearPending()
      return
    }
    const pending = pendingRef.current
    if (pending === null || pending.targetTab !== activeTab) {
      return
    }
    clearPending()
    callbacksRef.current
      .getArrivalTarget(activeTab, {
        interaction: pending.interaction,
        isCoarse: pending.isCoarse,
      })
      ?.focus({ preventScroll: true })
  }, [activeTab, clearPending, enabled])

  const onPointerDownCapture = useCallback((event: PointerEvent<Element>) => {
    lastInteractionRef.current =
      event.pointerType === "touch"
        ? "touch"
        : event.pointerType === "pen"
          ? "pen"
          : "mouse"
  }, [])

  const onKeyDownCapture = useCallback(() => {
    lastInteractionRef.current = "keyboard"
  }, [])

  return {
    scheduleAdvance,
    clearPending,
    onPointerDownCapture,
    onKeyDownCapture,
  }
}

export type PickerTabsSurface = "native" | "drawer" | "sheet"

function normalizePickerTabsSurface(
  surface: string | undefined,
): PickerTabsSurface {
  if (surface === "drawer" || surface === "sheet") {
    return surface
  }
  return "native"
}

export const PICKER_ACTIVE_TABPANEL_SELECTOR = '[role="tabpanel"]:not([hidden])'

export const FOCUSABLE_EXCLUSION_GUARD =
  ':not([disabled]):not([aria-disabled="true"]):not([hidden]):not([inert]):not([aria-hidden="true"])'

const DEFAULT_FOCUSABLE_IN_PANEL_SELECTOR = [
  `[tabindex="0"]${FOCUSABLE_EXCLUSION_GUARD}`,
  `button:not([tabindex="-1"])${FOCUSABLE_EXCLUSION_GUARD}`,
  `input:not([type="hidden"]):not([tabindex="-1"])${FOCUSABLE_EXCLUSION_GUARD}`,
  `select:not([tabindex="-1"])${FOCUSABLE_EXCLUSION_GUARD}`,
  `textarea:not([tabindex="-1"])${FOCUSABLE_EXCLUSION_GUARD}`,
  `[href]:not([tabindex="-1"])${FOCUSABLE_EXCLUSION_GUARD}`,
].join(", ")

/**
 * Returns the currently visible `[role="tabpanel"]:not([hidden])` inside `container`.
 */
export function queryActivePickerTabPanel(
  container: ParentNode | null | undefined,
): HTMLElement | null {
  if (container === null || container === undefined) {
    return null
  }
  return (
    container.querySelector<HTMLElement>(
      '[role="tabpanel"]:not([hidden]):not([data-hidden]):not([inert])',
    ) ?? container.querySelector<HTMLElement>(PICKER_ACTIVE_TABPANEL_SELECTOR)
  )
}

/**
 * Bounds initial focus lookup strictly to the active visible tab panel
 * (`[role="tabpanel"]:not([hidden])`) so `keepMounted` hidden panels never
 * steal focus.
 */
export function findPickerTabsInitialFocusTarget(
  container: ParentNode | null | undefined,
  selector?: string | undefined,
): HTMLElement | null {
  const activePanel = queryActivePickerTabPanel(container)
  if (activePanel === null) {
    return null
  }
  if (selector !== undefined) {
    return activePanel.querySelector<HTMLElement>(selector)
  }
  return (
    activePanel.querySelector<HTMLElement>(
      DEFAULT_FOCUSABLE_IN_PANEL_SELECTOR,
    ) ?? activePanel
  )
}

const PickerTabsSurfaceContext = createContext<PickerTabsSurface>("native")

export interface PickerTabsProps extends Omit<
  ComponentProps<typeof Tabs>,
  "className"
> {
  readonly surface?: string | undefined
  readonly className?: string | undefined
}

export function PickerTabs({ surface, className, ...props }: PickerTabsProps) {
  const resolvedSurface = normalizePickerTabsSurface(surface)
  const isAdapted = resolvedSurface !== "native"

  return (
    <PickerTabsSurfaceContext value={resolvedSurface}>
      <Tabs
        data-surface={resolvedSurface}
        className={cn(
          "w-full",
          isAdapted && "flex min-h-0 flex-1 flex-col",
          className,
        )}
        {...props}
      />
    </PickerTabsSurfaceContext>
  )
}

export interface PickerTabsListProps extends Omit<
  ComponentProps<typeof TabsList>,
  "className"
> {
  readonly className?: string | undefined
}

export function PickerTabsList({ className, ...props }: PickerTabsListProps) {
  const surface = use(PickerTabsSurfaceContext)
  const isAdapted = surface !== "native"

  return (
    <TabsList
      data-surface={surface}
      className={cn(
        "w-full any-pointer-coarse:h-auto any-pointer-coarse:min-h-11 any-pointer-coarse:group-data-horizontal/tabs:h-auto",
        isAdapted && "h-auto min-h-11 group-data-horizontal/tabs:h-auto",
        className,
      )}
      {...props}
    />
  )
}

export interface PickerTabsTriggerProps extends Omit<
  ComponentProps<typeof TabsTrigger>,
  "className"
> {
  readonly className?: string | undefined
}

export function PickerTabsTrigger({
  className,
  ...props
}: PickerTabsTriggerProps) {
  const surface = use(PickerTabsSurfaceContext)
  const isAdapted = surface !== "native"

  return (
    <TabsTrigger
      data-surface={surface}
      className={cn(
        "any-pointer-coarse:h-auto any-pointer-coarse:min-h-11 any-pointer-coarse:self-stretch",
        isAdapted && "h-auto min-h-11 self-stretch",
        className,
      )}
      {...props}
    />
  )
}

export interface PickerTabsPanelProps extends Omit<
  ComponentProps<typeof TabsContent>,
  "className"
> {
  readonly className?: string | undefined
}

export function PickerTabsPanel({
  keepMounted = true,
  className,
  ...props
}: PickerTabsPanelProps) {
  const surface = use(PickerTabsSurfaceContext)
  const isAdapted = surface !== "native"

  return (
    <TabsContent
      data-surface={surface}
      keepMounted={keepMounted}
      className={cn(isAdapted && "flex min-h-0 flex-1 flex-col", className)}
      {...props}
    />
  )
}
