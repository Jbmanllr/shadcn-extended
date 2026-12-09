"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import type {
  HTMLAttributes,
  MouseEvent,
  ReactNode,
  Ref,
  RefObject,
} from "react"
import { cn } from "cn"
import { ChevronLeftIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DrawerClose, DrawerTitle } from "@/components/ui/drawer"
import {
  createOverlayChangeEventDetails,
  OVERLAY_CLOSE_CLEARANCE_CLASS,
  resolveFinalFocusTarget,
  ResponsiveAdaptedOverlayHeader,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import {
  scheduleDoubleAnimationFrame,
  useCachedStoreSelector,
  useIsomorphicLayoutEffect,
} from "@/lib/react-utils"
import type { EdgeDirection } from "@/lib/responsive-engine"
import { subscribeNoop } from "@/lib/runtime-primitives"

export interface DrilldownMutationOptions {
  readonly notify?: boolean | undefined
}

type RootSectionChangeHandler = (
  sectionId: string | null,
  eventDetails?: ResponsiveOverlayChangeEventDetails,
) => void

export interface DrilldownEntry {
  readonly id: string
  readonly title: string
  readonly onRequestClose?:
    | ((
        eventDetails: ResponsiveOverlayChangeEventDetails,
        context?: { readonly isReset?: boolean },
      ) => void)
    | undefined
  readonly onBeforeClose?:
    ((eventDetails: ResponsiveOverlayChangeEventDetails) => void) | undefined
  readonly onAfterClose?:
    ((eventDetails: ResponsiveOverlayChangeEventDetails) => void) | undefined
}

export interface DrilldownPushEntry extends DrilldownEntry {
  readonly triggerElement?: HTMLElement | null | undefined
}

export interface DrilldownSnapshot {
  readonly path: readonly DrilldownEntry[]
  readonly depth: number
  readonly activeId: string | null
  readonly activeEntry: DrilldownEntry | null
  readonly rootSectionId: string | null
  readonly slotElement: HTMLDivElement | null
}

export interface DrilldownActions {
  readonly push: (entry: DrilldownPushEntry) => void
  readonly pop: (eventDetails?: ResponsiveOverlayChangeEventDetails) => boolean
  readonly remove: (id: string, options?: DrilldownMutationOptions) => boolean
  readonly reset: (
    eventDetails?: ResponsiveOverlayChangeEventDetails,
    options?: DrilldownMutationOptions,
  ) => void
}

export interface DrilldownMeta {
  readonly setTriggerElement: (id: string, element: HTMLElement | null) => void
  readonly setBackButtonElement: (
    id: string,
    element: HTMLButtonElement | null,
  ) => void
  readonly flushPendingPopFocus: () => void
}

export interface DrilldownStore {
  readonly getSnapshot: () => DrilldownSnapshot
  readonly getServerSnapshot: () => DrilldownSnapshot
  readonly subscribe: (listener: () => void) => () => void
  readonly actions: DrilldownActions
  readonly meta: DrilldownMeta
}

export interface CreateDrilldownStoreOptions {
  readonly controlledSectionId?: string | null | undefined
  readonly initialSectionId?: string | null | undefined
  readonly onRootSectionChange?: RootSectionChangeHandler | undefined
}

interface DrilldownStoreSyncConfig {
  readonly controlledSectionId: string | null | undefined
  readonly onRootSectionChange?: RootSectionChangeHandler | undefined
}

interface DrilldownStoreInternals {
  readonly syncExternalConfig: (config: DrilldownStoreSyncConfig) => void
  readonly setOnRootSectionChange: (
    handler: RootSectionChangeHandler | undefined,
  ) => void
  readonly setInternalRootElement: (element: HTMLDivElement | null) => void
  readonly setInternalSlotElement: (element: HTMLDivElement | null) => void
  readonly setMounted: (nextMounted: boolean) => void
  readonly syncFocusOnCommit: () => void
  readonly syncRootHeading: () => void
  readonly projectSnapshot: (
    baseSnapshot: DrilldownSnapshot,
    projectedControlledId: string | null | undefined,
  ) => DrilldownSnapshot
  readonly getDetectedRootHeading: () => boolean | null
}

interface StoredEntryMetadata {
  readonly title: string
  readonly onRequestClose?: DrilldownEntry["onRequestClose"]
  readonly onBeforeClose?: DrilldownEntry["onBeforeClose"]
  readonly onAfterClose?: DrilldownEntry["onAfterClose"]
}

interface PendingControlledPop {
  readonly entry: DrilldownEntry
  readonly details: ResponsiveOverlayChangeEventDetails
  readonly focusTarget: HTMLElement | null
}

const MAX_ENTRY_METADATA = 64
const ROOT_HEADING_SELECTOR =
  'h1, h2, [role="heading"][aria-level="1"], [role="heading"][aria-level="2"]'
const EMPTY_DRILLDOWN_PATH: readonly DrilldownEntry[] =
  /*#__PURE__*/ Object.freeze([])

function detectRootHeadingOutsideSlot(
  rootElement: HTMLDivElement | null,
  slotElement: HTMLDivElement | null,
): boolean | null {
  if (rootElement === null) return null
  if (rootElement.querySelector(ROOT_HEADING_SELECTOR) !== null) {
    return true
  }
  const dialog = rootElement.closest(
    '[role="dialog"], [data-slot="sheet-content"]',
  )
  if (dialog !== null) {
    const headings = dialog.querySelectorAll(ROOT_HEADING_SELECTOR)
    for (const heading of headings) {
      if (slotElement === null || !slotElement.contains(heading)) {
        return true
      }
    }
  }
  return false
}
const EMPTY_DRILLDOWN_SNAPSHOT: DrilldownSnapshot = /*#__PURE__*/ Object.freeze(
  {
    path: EMPTY_DRILLDOWN_PATH,
    depth: 0,
    activeId: null,
    activeEntry: null,
    rootSectionId: null,
    slotElement: null,
  },
)
const storeInternals = /*#__PURE__*/ new WeakMap<
  DrilldownStore,
  DrilldownStoreInternals
>()

function getEmptySnapshot(): DrilldownSnapshot {
  return EMPTY_DRILLDOWN_SNAPSHOT
}

function buildSnapshot(
  path: readonly DrilldownEntry[],
  slotElement: HTMLDivElement | null,
): DrilldownSnapshot {
  if (path.length === 0 && slotElement === null) {
    return EMPTY_DRILLDOWN_SNAPSHOT
  }
  const depth = path.length
  const activeEntry = depth > 0 ? (path[depth - 1] ?? null) : null
  return Object.freeze({
    path,
    depth,
    activeId: activeEntry?.id ?? null,
    activeEntry,
    rootSectionId: depth > 0 ? (path[0]?.id ?? null) : null,
    slotElement,
  })
}

function notifyEntriesClosed(
  entries: readonly DrilldownEntry[],
  details: ResponsiveOverlayChangeEventDetails,
  isReset: boolean,
): void {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i]
    if (isReset && entry?.onRequestClose !== undefined) {
      entry.onRequestClose(details, { isReset: true })
    } else {
      entry?.onBeforeClose?.(details)
      entry?.onAfterClose?.(details)
    }
  }
}

export function createDrilldownStore(
  options: CreateDrilldownStoreOptions = {},
): DrilldownStore {
  let isControlled = options.controlledSectionId !== undefined
  let controlledSectionId = options.controlledSectionId
  let onRootSectionChange = options.onRootSectionChange
  let internalRoot: HTMLDivElement | null = null
  let internalSlot: HTMLDivElement | null = null
  let detectedRootHeading: boolean | null = null
  let mounted = true
  let internalPath: readonly DrilldownEntry[] =
    !isControlled &&
    options.initialSectionId != null &&
    options.initialSectionId.length > 0
      ? Object.freeze([
          Object.freeze({
            id: options.initialSectionId,
            title: "",
          }),
        ])
      : EMPTY_DRILLDOWN_PATH

  const entryMeta = new Map<string, StoredEntryMetadata>()
  const triggerElements = new Map<string, HTMLElement>()
  const backButtons = new Map<string, HTMLButtonElement>()
  const listeners = new Set<() => void>()

  let pendingPopFocus: HTMLElement | null = null
  let pendingPushFocusId: string | null = null
  let pendingControlledPop: PendingControlledPop | null = null
  let cancelPendingControlledPop: (() => void) | null = null
  let configSyncGen = 0
  let cachedRootEntry: DrilldownEntry | null = null
  let cachedRootPath: readonly DrilldownEntry[] = EMPTY_DRILLDOWN_PATH
  let cachedProjectedPath: readonly DrilldownEntry[] | null = null
  let cachedProjectedSlot: HTMLDivElement | null = null
  let cachedProjectedSnapshot: DrilldownSnapshot | null = null

  function clearPendingControlledPop(): void {
    cancelPendingControlledPop?.()
    cancelPendingControlledPop = null
    pendingControlledPop = null
  }

  function clearProjectedSnapshotCache(): void {
    cachedProjectedPath = null
    cachedProjectedSlot = null
    cachedProjectedSnapshot = null
  }

  function refreshDetectedRootHeading(): void {
    detectedRootHeading = detectRootHeadingOutsideSlot(
      internalRoot,
      internalSlot,
    )
  }

  function recordEntryMetadata(entry: DrilldownEntry): void {
    const prev = entryMeta.get(entry.id)
    const title = entry.title.length > 0 ? entry.title : (prev?.title ?? "")
    if (prev !== undefined) {
      entryMeta.delete(entry.id)
    }
    entryMeta.set(entry.id, {
      title,
      onRequestClose: entry.onRequestClose,
      onBeforeClose: entry.onBeforeClose,
      onAfterClose: entry.onAfterClose,
    })
    if (entryMeta.size > MAX_ENTRY_METADATA) {
      const activeIds = new Set(snapshot.path.map((item) => item.id))
      if (controlledSectionId != null) {
        activeIds.add(controlledSectionId)
      }
      for (const key of entryMeta.keys()) {
        if (entryMeta.size <= MAX_ENTRY_METADATA) break
        if (!activeIds.has(key)) {
          entryMeta.delete(key)
        }
      }
    }
  }

  function computePathFor(
    controlled: boolean,
    sectionId: string | null | undefined,
  ): readonly DrilldownEntry[] {
    if (!controlled) return internalPath
    if (sectionId == null) return EMPTY_DRILLDOWN_PATH
    if (internalPath[0]?.id === sectionId) return internalPath
    const meta = entryMeta.get(sectionId)
    const title = meta?.title ?? ""
    const onRequestClose = meta?.onRequestClose
    const onBeforeClose = meta?.onBeforeClose
    const onAfterClose = meta?.onAfterClose
    if (
      cachedRootEntry?.id === sectionId &&
      cachedRootEntry.title === title &&
      cachedRootEntry.onRequestClose === onRequestClose &&
      cachedRootEntry.onBeforeClose === onBeforeClose &&
      cachedRootEntry.onAfterClose === onAfterClose
    ) {
      return cachedRootPath
    }
    cachedRootEntry = Object.freeze({
      id: sectionId,
      title,
      onRequestClose,
      onBeforeClose,
      onAfterClose,
    })
    cachedRootPath = Object.freeze([cachedRootEntry])
    return cachedRootPath
  }

  function computePath(): readonly DrilldownEntry[] {
    return computePathFor(isControlled, controlledSectionId)
  }

  const serverSnapshot = buildSnapshot(computePath(), internalSlot)
  let snapshot = serverSnapshot
  let prevCommittedPath: readonly DrilldownEntry[] = EMPTY_DRILLDOWN_PATH

  function notifyListeners(): void {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) listener()
    }
  }

  function commit(): void {
    const nextPath = computePath()
    if (
      Object.is(snapshot.path, nextPath) &&
      Object.is(snapshot.slotElement, internalSlot)
    ) {
      return
    }
    snapshot = buildSnapshot(nextPath, internalSlot)
    notifyListeners()
  }

  const flushPendingPopFocus = () => {
    const target = pendingPopFocus
    if (target === null) return
    if (!target.isConnected) {
      pendingPopFocus = null
      return
    }
    if (target.closest("[hidden]") !== null) return
    pendingPopFocus = null
    if (typeof document === "undefined" || document.activeElement !== target) {
      target.focus()
    }
  }

  const setTriggerElement = (id: string, element: HTMLElement | null) => {
    if (element === null) triggerElements.delete(id)
    else triggerElements.set(id, element)
  }

  const setBackButtonElement = (
    id: string,
    element: HTMLButtonElement | null,
  ) => {
    if (element === null) {
      backButtons.delete(id)
      return
    }
    backButtons.set(id, element)
    if (pendingPushFocusId === id && element.isConnected) {
      pendingPushFocusId = null
      element.focus()
    }
  }

  const push = (entry: DrilldownPushEntry) => {
    const currentPath = snapshot.path
    if (currentPath[currentPath.length - 1]?.id === entry.id) return
    pendingPopFocus = null
    clearPendingControlledPop()
    if (entry.triggerElement != null) {
      triggerElements.set(entry.id, entry.triggerElement)
    }
    const stored: DrilldownEntry = Object.freeze({
      id: entry.id,
      title: entry.title,
      onRequestClose: entry.onRequestClose,
      onBeforeClose: entry.onBeforeClose,
      onAfterClose: entry.onAfterClose,
    })
    recordEntryMetadata(stored)
    if (currentPath.length === 0) {
      refreshDetectedRootHeading()
      if (!isControlled) {
        internalPath = Object.freeze([stored])
        commit()
      }
      onRootSectionChange?.(entry.id)
      return
    }
    internalPath = Object.freeze([...currentPath, stored])
    commit()
  }

  const pop = (eventDetails?: ResponsiveOverlayChangeEventDetails): boolean => {
    const currentPath = snapshot.path
    if (currentPath.length === 0) return false
    const popped = currentPath[currentPath.length - 1]
    const details =
      eventDetails ?? createOverlayChangeEventDetails({ reason: "close-press" })
    if (popped?.onRequestClose !== undefined) {
      popped.onRequestClose(details)
      return !details.isCanceled
    }
    if (popped?.onBeforeClose !== undefined) {
      popped.onBeforeClose(details)
      if (details.isCanceled) {
        clearPendingControlledPop()
        return false
      }
      // Guard against re-entrant path resets triggered synchronously inside
      // `onBeforeClose` (for example `closeParentOnEsc` calling `closeAll()`).
      const postBeforePath = snapshot.path
      if (postBeforePath[postBeforePath.length - 1] !== popped) {
        popped.onAfterClose?.(details)
        return true
      }
    }
    if (currentPath.length === 1) {
      onRootSectionChange?.(null, details)
      if (details.isCanceled) {
        clearPendingControlledPop()
        return false
      }
      const focusTarget =
        popped !== undefined ? (triggerElements.get(popped.id) ?? null) : null
      if (isControlled) {
        clearPendingControlledPop()
        if (popped !== undefined) {
          const record: PendingControlledPop = {
            entry: popped,
            details,
            focusTarget,
          }
          const scheduledAtSyncGen = configSyncGen
          pendingControlledPop = record
          cancelPendingControlledPop = scheduleDoubleAnimationFrame(
            () => {
              if (pendingControlledPop === record) {
                clearPendingControlledPop()
              }
            },
            () => configSyncGen > scheduledAtSyncGen,
          )
        }
        return true
      }
      pendingPopFocus = focusTarget
      internalPath = EMPTY_DRILLDOWN_PATH
      commit()
      popped?.onAfterClose?.(details)
      return true
    }
    pendingPopFocus =
      popped !== undefined ? (triggerElements.get(popped.id) ?? null) : null
    internalPath = Object.freeze(currentPath.slice(0, -1))
    commit()
    popped?.onAfterClose?.(details)
    return true
  }

  const remove = (
    targetId: string,
    opts?: DrilldownMutationOptions,
  ): boolean => {
    if (!mounted) return false
    const currentPath = snapshot.path
    const index = currentPath.findIndex((entry) => entry.id === targetId)
    if (index === -1) return false
    const removed = currentPath[index]
    const removedEntries = currentPath.slice(index)
    clearPendingControlledPop()
    for (const entry of removedEntries) {
      entryMeta.delete(entry.id)
      if (cachedRootEntry?.id === entry.id) {
        cachedRootEntry = null
        cachedRootPath = EMPTY_DRILLDOWN_PATH
      }
    }
    pendingPopFocus =
      removed !== undefined ? (triggerElements.get(removed.id) ?? null) : null
    if (index === 0) {
      if (!isControlled) {
        internalPath = EMPTY_DRILLDOWN_PATH
        commit()
      }
    } else {
      internalPath = Object.freeze(currentPath.slice(0, index))
      commit()
    }
    if (opts?.notify ?? true) {
      const details = createOverlayChangeEventDetails({ reason: "none" })
      notifyEntriesClosed(removedEntries, details, false)
      if (index === 0) onRootSectionChange?.(null, details)
    }
    return true
  }

  const reset = (
    eventDetails?: ResponsiveOverlayChangeEventDetails,
    opts?: DrilldownMutationOptions,
  ) => {
    const currentPath = snapshot.path
    pendingPopFocus = null
    pendingPushFocusId = null
    clearPendingControlledPop()
    if (!isControlled || controlledSectionId == null) {
      entryMeta.clear()
      cachedRootEntry = null
      cachedRootPath = EMPTY_DRILLDOWN_PATH
    } else {
      for (const key of entryMeta.keys()) {
        if (key !== controlledSectionId) {
          entryMeta.delete(key)
        }
      }
    }
    if (internalPath.length > 0) {
      internalPath = EMPTY_DRILLDOWN_PATH
      commit()
    }
    if (!(opts?.notify ?? true)) return
    const details =
      eventDetails ?? createOverlayChangeEventDetails({ reason: "none" })
    notifyEntriesClosed(currentPath, details, true)
    if (!isControlled && currentPath.length > 0) {
      onRootSectionChange?.(null, details)
    }
  }

  const store: DrilldownStore = Object.freeze({
    getSnapshot: () => snapshot,
    getServerSnapshot: () => serverSnapshot,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    actions: Object.freeze({ push, pop, remove, reset }),
    meta: Object.freeze({
      setTriggerElement,
      setBackButtonElement,
      flushPendingPopFocus,
    }),
  })

  storeInternals.set(store, {
    syncExternalConfig(config) {
      configSyncGen += 1
      if ("onRootSectionChange" in config) {
        onRootSectionChange = config.onRootSectionChange
      }
      const nextIsControlled = config.controlledSectionId !== undefined
      const prevControlled = controlledSectionId
      let completedControlledPop: PendingControlledPop | null = null
      if (prevControlled !== config.controlledSectionId) {
        if (
          nextIsControlled &&
          config.controlledSectionId === null &&
          prevControlled != null &&
          pendingControlledPop !== null &&
          pendingControlledPop.entry.id === prevControlled
        ) {
          completedControlledPop = pendingControlledPop
          clearPendingControlledPop()
          pendingPopFocus =
            triggerElements.get(completedControlledPop.entry.id) ??
            completedControlledPop.focusTarget
        } else {
          clearPendingControlledPop()
        }
      }
      isControlled = nextIsControlled
      controlledSectionId = config.controlledSectionId
      if (
        nextIsControlled &&
        prevControlled !== config.controlledSectionId &&
        (config.controlledSectionId === null ||
          internalPath[0]?.id !== config.controlledSectionId)
      ) {
        internalPath = EMPTY_DRILLDOWN_PATH
      }
      if (nextIsControlled && config.controlledSectionId != null) {
        refreshDetectedRootHeading()
      }
      clearProjectedSnapshotCache()
      commit()
      if (completedControlledPop !== null) {
        completedControlledPop.entry.onAfterClose?.(
          completedControlledPop.details,
        )
      }
    },
    setOnRootSectionChange(handler) {
      onRootSectionChange = handler
    },
    setInternalRootElement(element) {
      if (Object.is(internalRoot, element)) return
      internalRoot = element
      refreshDetectedRootHeading()
    },
    setInternalSlotElement(element) {
      if (Object.is(internalSlot, element)) return
      internalSlot = element
      if (element === null) {
        clearProjectedSnapshotCache()
      } else {
        refreshDetectedRootHeading()
        if (
          pendingPushFocusId !== null &&
          snapshot.activeId === pendingPushFocusId
        ) {
          const backButton = backButtons.get(pendingPushFocusId)
          if (backButton?.isConnected) {
            pendingPushFocusId = null
            backButton.focus()
          }
        }
      }
      commit()
    },
    setMounted(nextMounted) {
      mounted = nextMounted
      if (!nextMounted) {
        backButtons.clear()
        triggerElements.clear()
        entryMeta.clear()
        cachedRootEntry = null
        cachedRootPath = EMPTY_DRILLDOWN_PATH
        clearProjectedSnapshotCache()
        internalRoot = null
        detectedRootHeading = null
        pendingPopFocus = null
        pendingPushFocusId = null
        clearPendingControlledPop()
      }
    },
    projectSnapshot(baseSnapshot, projectedControlledId) {
      const projectedIsControlled = projectedControlledId !== undefined
      if (
        projectedIsControlled === isControlled &&
        Object.is(projectedControlledId, controlledSectionId)
      ) {
        return baseSnapshot
      }
      const nextPath = computePathFor(
        projectedIsControlled,
        projectedControlledId,
      )
      if (Object.is(nextPath, baseSnapshot.path)) {
        return baseSnapshot
      }
      if (
        cachedProjectedSnapshot !== null &&
        Object.is(cachedProjectedPath, nextPath) &&
        Object.is(cachedProjectedSlot, baseSnapshot.slotElement)
      ) {
        return cachedProjectedSnapshot
      }
      cachedProjectedPath = nextPath
      cachedProjectedSlot = baseSnapshot.slotElement
      cachedProjectedSnapshot = buildSnapshot(
        nextPath,
        baseSnapshot.slotElement,
      )
      return cachedProjectedSnapshot
    },
    getDetectedRootHeading() {
      return detectedRootHeading
    },
    syncRootHeading() {
      const prevDetected = detectedRootHeading
      refreshDetectedRootHeading()
      if (detectedRootHeading !== prevDetected) {
        notifyListeners()
      }
    },
    syncFocusOnCommit() {
      const effectivePath = snapshot.path
      const prevPath = prevCommittedPath
      prevCommittedPath = effectivePath
      if (effectivePath.length < prevPath.length) {
        pendingPushFocusId = null
        const popped = prevPath[prevPath.length - 1]
        if (pendingPopFocus === null && popped !== undefined) {
          const activeEl =
            typeof document === "undefined" ? null : document.activeElement
          const focusWasInsideClosingPanel =
            activeEl === null ||
            activeEl === document.body ||
            (internalSlot !== null && internalSlot.contains(activeEl))
          const fallback = focusWasInsideClosingPanel
            ? (triggerElements.get(popped.id) ?? null)
            : null
          if (fallback !== null && activeEl !== fallback) {
            pendingPopFocus = fallback
          }
        }
        flushPendingPopFocus()
        return
      }
      const nextTop = effectivePath[effectivePath.length - 1]
      const prevTop = prevPath[prevPath.length - 1]
      if (
        nextTop !== undefined &&
        (effectivePath.length > prevPath.length || nextTop.id !== prevTop?.id)
      ) {
        pendingPopFocus = null
        pendingPushFocusId = nextTop.id
      }
      if (
        pendingPushFocusId !== null &&
        internalSlot !== null &&
        nextTop?.id === pendingPushFocusId
      ) {
        const backButton = backButtons.get(pendingPushFocusId)
        if (backButton?.isConnected) {
          pendingPushFocusId = null
          backButton.focus()
        }
      }
    },
  })

  return store
}

export interface DrilldownEscapeDismissTarget<
  TDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
> {
  readonly getDepth: () => number
  readonly pop: (eventDetails?: ResponsiveOverlayChangeEventDetails) => boolean
  readonly onOpenChange?:
    ((open: boolean, details: TDetails) => void) | undefined
}

/**
 * Pure Sheet `onOpenChange` Escape / CloseWatcher interceptor (per ADR-0006).
 * Cancels dismissal when `depth > 0` to pop one drill-down level instead of
 * closing the enclosing Sheet. Never relies on React `stopPropagation()`.
 */
export function interceptDrilldownEscapeDismiss<
  TDetails extends ResponsiveOverlayChangeEventDetails,
>(
  nextOpen: boolean,
  details: TDetails,
  target: DrilldownEscapeDismissTarget<TDetails>,
): boolean {
  if (
    !nextOpen &&
    (details.reason === "escape-key" || details.reason === "close-watcher") &&
    target.getDepth() > 0
  ) {
    details.cancel()
    target.pop(
      createOverlayChangeEventDetails({
        reason:
          details.reason === "close-watcher" ? "close-watcher" : "escape-key",
        event: details.event,
        trigger: details.trigger,
      }),
    )
    return true
  }
  target.onOpenChange?.(nextOpen, details)
  return false
}

export interface DrilldownControllerBinding {
  readonly getDepth: () => number
  readonly pop: (eventDetails?: ResponsiveOverlayChangeEventDetails) => boolean
  readonly reset: (
    eventDetails?: ResponsiveOverlayChangeEventDetails,
    options?: DrilldownMutationOptions,
  ) => void
}

export interface DrilldownController extends DrilldownControllerBinding {
  readonly handleSheetOpenChange: <
    TDetails extends ResponsiveOverlayChangeEventDetails,
  >(
    nextOpen: boolean,
    details: TDetails,
    onOpenChange?: (open: boolean, details: TDetails) => void,
    options?: { readonly isOpenControlled?: boolean | undefined },
  ) => boolean
  readonly bind: (binding: DrilldownControllerBinding | null) => () => void
}

export const DrilldownControllerContext =
  /*#__PURE__*/ createContext<DrilldownController | null>(null)

function createDrilldownController(): DrilldownController {
  let binding: DrilldownControllerBinding | null = null
  const getDepth = () => binding?.getDepth() ?? 0
  const pop = (details?: ResponsiveOverlayChangeEventDetails) =>
    binding?.pop(details) ?? false
  const reset = (
    details?: ResponsiveOverlayChangeEventDetails,
    options?: DrilldownMutationOptions,
  ) => {
    binding?.reset(details, options)
  }
  return {
    getDepth,
    pop,
    reset,
    handleSheetOpenChange(nextOpen, details, onOpenChange, options) {
      const intercepted = interceptDrilldownEscapeDismiss(nextOpen, details, {
        getDepth,
        pop,
        onOpenChange,
      })
      if (
        !intercepted &&
        !nextOpen &&
        !details.isCanceled &&
        options?.isOpenControlled !== true
      ) {
        reset(
          createOverlayChangeEventDetails({
            reason: details.reason,
            event: details.event,
            trigger: details.trigger,
          }),
        )
      }
      return intercepted
    },
    bind(nextBinding) {
      binding = nextBinding
      return () => {
        if (binding === nextBinding) binding = null
      }
    },
  }
}

/**
 * Stable ref-backed controller connecting an enclosing `<Sheet onOpenChange>`
 * to a `<DrilldownProvider>` mounted inside `<SheetContent>`.
 */
export function useDrilldownController(): DrilldownController {
  const [controller] = useState(createDrilldownController)
  return controller
}

export interface DrilldownHostAdapter {
  readonly store: DrilldownStore
  readonly binding: DrilldownControllerBinding
  readonly setRootElement: (element: HTMLDivElement | null) => void
  readonly setSlotElement: (element: HTMLDivElement | null) => void
  readonly setMounted: (nextMounted: boolean) => void
  readonly syncFocusOnCommit: () => void
  readonly syncRootHeading: () => void
}

export type DrilldownHostAdapterFactory = () => DrilldownHostAdapter

export interface DrilldownHost {
  readonly ensureStore: (
    createAdapter: DrilldownHostAdapterFactory,
  ) => DrilldownStore
}

export const DrilldownHostContext =
  /*#__PURE__*/ createContext<DrilldownHost | null>(null)

/** Returns the enclosing passive `DrilldownHost` (or `null`) without subscribing. */
export function useOptionalDrilldownHost(): DrilldownHost | null {
  return use(DrilldownHostContext)
}

export function createDrilldownHostAdapter(): DrilldownHostAdapter {
  const store = createDrilldownStore()
  const internals = storeInternals.get(store)
  const binding: DrilldownControllerBinding = {
    getDepth: () => store.getSnapshot().depth,
    pop: store.actions.pop,
    reset: store.actions.reset,
  }
  return {
    store,
    binding,
    setRootElement(element) {
      internals?.setInternalRootElement(element)
    },
    setSlotElement(element) {
      internals?.setInternalSlotElement(element)
    },
    setMounted(nextMounted) {
      internals?.setMounted(nextMounted)
    },
    syncFocusOnCommit() {
      internals?.syncFocusOnCommit()
    },
    syncRootHeading() {
      internals?.syncRootHeading()
    },
  }
}

interface DrilldownControlledSectionContextValue {
  readonly store: DrilldownStore
  readonly value: string | null | undefined
}

interface DrilldownRootHeadingContextValue {
  readonly store: DrilldownStore
  readonly value: boolean | null
}

export const DrilldownStoreContext =
  /*#__PURE__*/ createContext<DrilldownStore | null>(null)
const DrilldownControlledSectionContext =
  /*#__PURE__*/ createContext<DrilldownControlledSectionContextValue | null>(
    null,
  )
const DrilldownRootHeadingContext =
  /*#__PURE__*/ createContext<DrilldownRootHeadingContextValue | null>(null)

/** Returns the stable `DrilldownStore` (or `null`) without subscribing to changes. */
export function useOptionalDrilldownStore(): DrilldownStore | null {
  return use(DrilldownStoreContext)
}

/** Subscribes to a selected slice of `DrilldownStore` via `useCachedStoreSelector`. */
export function useDrilldownSelector<TSelected>(
  selector: (snapshot: DrilldownSnapshot) => TSelected,
  isEqual: (a: TSelected, b: TSelected) => boolean = Object.is,
): TSelected {
  const store = use(DrilldownStoreContext)
  const controlledSectionRecord = use(DrilldownControlledSectionContext)
  const internals = store !== null ? storeInternals.get(store) : undefined
  const hasMatchingControlledSection =
    store !== null &&
    controlledSectionRecord !== null &&
    controlledSectionRecord.store === store
  const projectedControlledSectionId = hasMatchingControlledSection
    ? controlledSectionRecord.value
    : undefined
  const getProjectedSnapshot = useCallback(() => {
    if (store === null) return EMPTY_DRILLDOWN_SNAPSHOT
    const base = store.getSnapshot()
    if (internals === undefined || !hasMatchingControlledSection) {
      return base
    }
    return internals.projectSnapshot(base, projectedControlledSectionId)
  }, [
    hasMatchingControlledSection,
    internals,
    projectedControlledSectionId,
    store,
  ])
  return useCachedStoreSelector(
    store === null ? subscribeNoop : store.subscribe,
    getProjectedSnapshot,
    store === null ? getEmptySnapshot : store.getServerSnapshot,
    selector,
    isEqual,
  )
}

interface DrilldownShellSlice {
  readonly depth: number
  readonly path: readonly DrilldownEntry[]
}

function selectShellSlice(snapshot: DrilldownSnapshot): DrilldownShellSlice {
  return {
    depth: snapshot.depth,
    path: snapshot.path,
  }
}

function areShellSlicesEqual(
  a: DrilldownShellSlice,
  b: DrilldownShellSlice,
): boolean {
  return a.depth === b.depth && Object.is(a.path, b.path)
}

function DrilldownBuiltInShell({
  store,
  controlledSectionId,
  className,
  children,
}: {
  readonly store: DrilldownStore
  readonly controlledSectionId: string | null | undefined
  readonly className: string | undefined
  readonly children: ReactNode
}) {
  const { depth, path } = useDrilldownSelector(
    selectShellSlice,
    areShellSlicesEqual,
  )
  const internals = storeInternals.get(store)
  useIsomorphicLayoutEffect(() => {
    internals?.syncExternalConfig({ controlledSectionId })
  }, [controlledSectionId, internals])
  useIsomorphicLayoutEffect(() => {
    internals?.syncFocusOnCommit()
  }, [internals, path])
  useIsomorphicLayoutEffect(() => {
    if (depth > 0) {
      internals?.syncRootHeading()
    }
  }, [children, depth, internals])
  const attachRoot = useCallback(
    (node: HTMLDivElement | null) => {
      internals?.setInternalRootElement(node)
    },
    [internals],
  )
  const attachSlot = useCallback(
    (node: HTMLDivElement | null) => {
      internals?.setInternalSlotElement(node)
    },
    [internals],
  )
  return (
    <div
      data-slot="drilldown"
      data-depth={depth}
      className={cn("relative flex min-h-0 flex-1 flex-col", className)}
    >
      <div
        ref={attachRoot}
        data-slot="drilldown-root"
        hidden={depth > 0}
        className="flex min-h-0 flex-1 flex-col"
      >
        {children}
      </div>
      <div
        ref={attachSlot}
        data-slot="drilldown-slot"
        hidden={depth === 0}
        className="flex min-h-0 flex-1 flex-col"
      />
    </div>
  )
}

export interface DrilldownProviderProps {
  readonly controller?: DrilldownController | undefined
  readonly controlledSectionId?: string | null | undefined
  readonly initialSectionId?: string | null | undefined
  readonly onRootSectionChange?: RootSectionChangeHandler | undefined
  readonly hasRootHeading?: boolean | undefined
  readonly className?: string | undefined
  readonly children: ReactNode
}

export function DrilldownProvider({
  controller: controllerProp,
  controlledSectionId,
  initialSectionId,
  onRootSectionChange,
  hasRootHeading,
  className,
  children,
}: DrilldownProviderProps) {
  const bridgedController = use(DrilldownControllerContext)
  const resolvedController = controllerProp ?? bridgedController
  const [store] = useState<DrilldownStore>(() =>
    createDrilldownStore({
      controlledSectionId,
      initialSectionId,
      onRootSectionChange,
    }),
  )

  useIsomorphicLayoutEffect(() => {
    storeInternals.get(store)?.setOnRootSectionChange(onRootSectionChange)
  }, [onRootSectionChange, store])

  useIsomorphicLayoutEffect(() => {
    const internals = storeInternals.get(store)
    internals?.setMounted(true)
    return () => {
      internals?.setMounted(false)
    }
  }, [store])

  useIsomorphicLayoutEffect(() => {
    if (resolvedController === null) return
    return resolvedController.bind({
      getDepth: () => store.getSnapshot().depth,
      pop: store.actions.pop,
      reset: store.actions.reset,
    })
  }, [resolvedController, store])

  const normalizedHasRootHeading = hasRootHeading ?? null
  const controlledSectionValue =
    useMemo<DrilldownControlledSectionContextValue>(
      () => ({
        store,
        value: controlledSectionId,
      }),
      [controlledSectionId, store],
    )
  const rootHeadingValue = useMemo<DrilldownRootHeadingContextValue>(
    () => ({
      store,
      value: normalizedHasRootHeading,
    }),
    [normalizedHasRootHeading, store],
  )

  return (
    <DrilldownHostContext value={null}>
      <DrilldownStoreContext value={store}>
        <DrilldownControlledSectionContext value={controlledSectionValue}>
          <DrilldownRootHeadingContext value={rootHeadingValue}>
            <DrilldownBuiltInShell
              store={store}
              controlledSectionId={controlledSectionId}
              className={className}
            >
              {children}
            </DrilldownBuiltInShell>
          </DrilldownRootHeadingContext>
        </DrilldownControlledSectionContext>
      </DrilldownStoreContext>
    </DrilldownHostContext>
  )
}

export interface UseNestedDrawerFinalFocusOptions {
  readonly parentOpen: boolean
  readonly getTriggerElement: () => HTMLElement | null
  readonly closingAllRef?: RefObject<boolean> | undefined
  readonly userFinalFocus?: ResponsiveOverlayFinalFocus | undefined
}

/**
 * Nested Drawer `finalFocus` resolver: suppresses focus (`false`) when closing
 * the entire overlay stack or parent is closed; otherwise restores focus to the
 * connected nested trigger.
 */
export function useNestedDrawerFinalFocus({
  parentOpen,
  getTriggerElement,
  closingAllRef,
  userFinalFocus,
}: UseNestedDrawerFinalFocusOptions): ResponsiveOverlayFinalFocus {
  const parentOpenRef = useRef(parentOpen)
  const getTriggerElementRef = useRef(getTriggerElement)
  const closingAllHolderRef = useRef(closingAllRef)

  useIsomorphicLayoutEffect(() => {
    parentOpenRef.current = parentOpen
    getTriggerElementRef.current = getTriggerElement
    closingAllHolderRef.current = closingAllRef
  }, [closingAllRef, getTriggerElement, parentOpen])

  const defaultFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >((interactionType) => {
    if (closingAllHolderRef.current?.current || !parentOpenRef.current) {
      return false
    }
    return resolveFinalFocusTarget(
      true,
      getTriggerElementRef.current(),
      interactionType,
    )
  }, [])

  return userFinalFocus !== undefined ? userFinalFocus : defaultFinalFocus
}

const SUB_BACK_BUTTON_CLASS =
  "relative shrink-0 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

function getNullDetectedRootHeading(): boolean | null {
  return null
}

const DEFAULT_FALLBACK_SUBMENU_TITLE = "Submenu"

export interface DrilldownSubHeaderProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  "title"
> {
  readonly surface: "drawer" | "sheet"
  readonly edge?: EdgeDirection | undefined
  readonly title?: ReactNode | undefined
  readonly titleId?: string | undefined
  readonly titleClassName?: string | undefined
  readonly fallbackTitle?: string | undefined
  readonly headingLevel?: 2 | 3 | undefined
  readonly backLabel?: string | undefined
  readonly backIcon?: ReactNode | undefined
  readonly onBack?: ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly backButtonRef?: Ref<HTMLButtonElement> | undefined
  readonly trailingActions?: ReactNode | undefined
  readonly clearSheetCloseButton?: boolean | undefined
}

/**
 * Unified drill-down Back header composing stock `<Button variant="ghost" size="lg">`
 * (`<DrawerHeader>` + `<DrawerClose>` + `<DrawerTitle>` on Drawer; non-landmark
 * `<div>` + `<h2>`/`<h3>` on Sheet so portaled sheets never emit a nested `banner`
 * landmark or skip heading levels) with a >= 44px touch hit target and RTL-safe Back icon.
 */
export function DrilldownSubHeader({
  surface,
  edge,
  title,
  titleId,
  titleClassName,
  fallbackTitle = DEFAULT_FALLBACK_SUBMENU_TITLE,
  headingLevel,
  backLabel = "Back",
  backIcon,
  onBack,
  backButtonRef,
  trailingActions,
  clearSheetCloseButton = surface === "sheet",
  className,
  ...props
}: DrilldownSubHeaderProps) {
  const store = use(DrilldownStoreContext)
  const rootHeadingRecord = use(DrilldownRootHeadingContext)
  const providerHasRootHeading =
    store !== null &&
    rootHeadingRecord !== null &&
    rootHeadingRecord.store === store
      ? rootHeadingRecord.value
      : null
  const internals = store !== null ? storeInternals.get(store) : undefined
  const getDetectedRootHeading = useCallback(
    () => internals?.getDetectedRootHeading() ?? null,
    [internals],
  )
  const detectedRootHeading = useSyncExternalStore(
    store === null ? subscribeNoop : store.subscribe,
    getDetectedRootHeading,
    getNullDetectedRootHeading,
  )

  const resolvedBackIcon =
    backIcon === undefined ? (
      <ChevronLeftIcon
        aria-hidden="true"
        data-icon="inline-start"
        className="rtl:rotate-180"
      />
    ) : backIcon === null || backIcon === false ? null : (
      <span aria-hidden="true" className="contents">
        {backIcon}
      </span>
    )
  const backContent = (
    <>
      {resolvedBackIcon}
      <span>{backLabel}</span>
    </>
  )
  const hasVisibleTitle =
    title !== undefined &&
    title !== null &&
    (typeof title !== "string" || title.trim().length > 0)
  const resolvedFallbackTitle =
    fallbackTitle.trim().length > 0
      ? fallbackTitle
      : DEFAULT_FALLBACK_SUBMENU_TITLE
  const titleContent = hasVisibleTitle ? (
    title
  ) : (
    <span className="sr-only">{resolvedFallbackTitle}</span>
  )

  if (surface === "drawer") {
    return (
      <ResponsiveAdaptedOverlayHeader
        surface="drawer"
        edge={edge}
        clearCloseButton={clearSheetCloseButton}
        data-drilldown-part="sub-header"
        className={cn(
          "flex-row items-center gap-1 border-b ps-2 py-1 text-start group-data-[swipe-axis=y]/drawer-popup:text-start md:gap-1 md:text-start",
          !clearSheetCloseButton && "pe-2",
          className,
        )}
        {...props}
      >
        <DrawerClose
          data-drilldown-part="sub-back"
          aria-label={backLabel}
          onClick={onBack}
          render={
            <Button
              ref={backButtonRef}
              type="button"
              variant="ghost"
              size="lg"
              className={SUB_BACK_BUTTON_CLASS}
            />
          }
        >
          {backContent}
        </DrawerClose>
        <DrawerTitle
          id={titleId}
          data-drilldown-part="sub-title"
          className={cn("min-w-0 flex-1 truncate pe-2", titleClassName)}
        >
          {titleContent}
        </DrawerTitle>
        {trailingActions}
      </ResponsiveAdaptedOverlayHeader>
    )
  }

  const effectiveHasRootHeading = providerHasRootHeading ?? detectedRootHeading
  const resolvedHeadingLevel: 2 | 3 =
    headingLevel ?? (effectiveHasRootHeading === false ? 2 : 3)
  const HeadingTag = resolvedHeadingLevel === 2 ? "h2" : "h3"

  return (
    <div
      data-slot="drilldown-sub-header"
      data-drilldown-part="sub-header"
      className={cn(
        "flex shrink-0 items-center gap-2 border-b px-3 py-2",
        clearSheetCloseButton && OVERLAY_CLOSE_CLEARANCE_CLASS,
        className,
      )}
      {...props}
    >
      <Button
        ref={backButtonRef}
        type="button"
        variant="ghost"
        size="lg"
        data-drilldown-part="sub-back"
        aria-label={backLabel}
        onClick={onBack}
        className={SUB_BACK_BUTTON_CLASS}
      >
        {backContent}
      </Button>
      <HeadingTag
        id={titleId}
        data-slot="drilldown-sub-title"
        data-drilldown-part="sub-title"
        className={cn(
          "min-w-0 flex-1 truncate font-heading text-base font-medium text-foreground",
          titleClassName,
        )}
      >
        {titleContent}
      </HeadingTag>
      {trailingActions}
    </div>
  )
}
