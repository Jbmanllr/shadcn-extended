"use client"

import {
  createContext,
  use,
  useCallback,
  type ComponentProps,
  type RefObject,
} from "react"
import { cn } from "cn"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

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

const DEFAULT_FOCUSABLE_IN_PANEL_SELECTOR =
  '[tabindex="0"]:not([disabled]):not([aria-disabled="true"]), button:not([disabled]):not([aria-disabled="true"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href]'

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

/**
 * Returns a stable getter that resolves `initialFocus` strictly inside the
 * active visible `[role="tabpanel"]:not([hidden])` within `containerRef`.
 */
export function usePickerTabsInitialFocus(
  containerRef: RefObject<ParentNode | null>,
  selector?: string | undefined,
): () => HTMLElement | null {
  return useCallback(
    () => findPickerTabsInitialFocusTarget(containerRef.current, selector),
    [containerRef, selector],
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
        "w-full any-pointer-coarse:min-h-11",
        isAdapted && "h-auto min-h-11",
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
        "any-pointer-coarse:min-h-11",
        isAdapted && "min-h-11",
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
