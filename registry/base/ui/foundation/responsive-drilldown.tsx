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
  useCachedStoreSelector,
  useIsomorphicLayoutEffect,
} from "@/lib/react-utils"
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
  readonly onRootSectionChange: RootSectionChangeHandler | undefined
}

interface DrilldownStoreInternals {
  readonly syncExternalConfig: (config: DrilldownStoreSyncConfig) => void
  readonly setInternalSlotElement: (element: HTMLDivElement | null) => void
  readonly setMounted: (nextMounted: boolean) => void
  readonly syncFocusOnCommit: () => void
}

const EMPTY_DRILLDOWN_PATH: readonly DrilldownEntry[] = Object.freeze([])
const EMPTY_DRILLDOWN_SNAPSHOT: DrilldownSnapshot = Object.freeze({
  path: EMPTY_DRILLDOWN_PATH,
  depth: 0,
  activeId: null,
  activeEntry: null,
  rootSectionId: null,
  slotElement: null,
})
const storeInternals = new WeakMap<DrilldownStore, DrilldownStoreInternals>()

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
  let internalSlot: HTMLDivElement | null = null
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

  const entryTitles = new Map<string, string>()
  const triggerElements = new Map<string, HTMLElement>()
  const backButtons = new Map<string, HTMLButtonElement>()
  const listeners = new Set<() => void>()

  let pendingPopFocus: HTMLElement | null = null
  let pendingPushFocusId: string | null = null
  let cachedRootEntry: DrilldownEntry | null = null
  let cachedRootPath: readonly DrilldownEntry[] = EMPTY_DRILLDOWN_PATH

  function computePath(): readonly DrilldownEntry[] {
    if (!isControlled) return internalPath
    if (controlledSectionId == null) return EMPTY_DRILLDOWN_PATH
    if (internalPath[0]?.id === controlledSectionId) return internalPath
    const title = entryTitles.get(controlledSectionId) ?? ""
    if (
      cachedRootEntry?.id === controlledSectionId &&
      cachedRootEntry.title === title
    ) {
      return cachedRootPath
    }
    cachedRootEntry = Object.freeze({
      id: controlledSectionId,
      title,
    })
    cachedRootPath = Object.freeze([cachedRootEntry])
    return cachedRootPath
  }

  const serverSnapshot = buildSnapshot(computePath(), internalSlot)
  let snapshot = serverSnapshot
  let prevCommittedPath: readonly DrilldownEntry[] = EMPTY_DRILLDOWN_PATH

  function commit(): void {
    const nextPath = computePath()
    if (
      Object.is(snapshot.path, nextPath) &&
      Object.is(snapshot.slotElement, internalSlot)
    ) {
      return
    }
    snapshot = buildSnapshot(nextPath, internalSlot)
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) listener()
    }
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
    if (entry.triggerElement != null) {
      triggerElements.set(entry.id, entry.triggerElement)
    }
    if (entry.title.length > 0) {
      entryTitles.set(entry.id, entry.title)
    }
    const stored: DrilldownEntry = Object.freeze({
      id: entry.id,
      title: entry.title,
      onRequestClose: entry.onRequestClose,
      onBeforeClose: entry.onBeforeClose,
      onAfterClose: entry.onAfterClose,
    })
    if (currentPath.length === 0) {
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
      if (details.isCanceled) return false
    }
    if (currentPath.length === 1) {
      onRootSectionChange?.(null, details)
      if (details.isCanceled) return false
      pendingPopFocus =
        popped !== undefined ? (triggerElements.get(popped.id) ?? null) : null
      if (!isControlled) {
        internalPath = EMPTY_DRILLDOWN_PATH
        commit()
      }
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
      onRootSectionChange = config.onRootSectionChange
      const nextIsControlled = config.controlledSectionId !== undefined
      const prevControlled = controlledSectionId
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
      commit()
    },
    setInternalSlotElement(element) {
      if (Object.is(internalSlot, element)) return
      internalSlot = element
      commit()
    },
    setMounted(nextMounted) {
      mounted = nextMounted
      if (!nextMounted) {
        backButtons.clear()
        triggerElements.clear()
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
          const fallback = triggerElements.get(popped.id) ?? null
          if (
            fallback !== null &&
            (typeof document === "undefined" ||
              document.activeElement !== fallback)
          ) {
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
  createContext<DrilldownController | null>(null)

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
  return useMemo(() => createDrilldownController(), [])
}

export const DrilldownStoreContext = createContext<DrilldownStore | null>(null)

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
  return useCachedStoreSelector(
    store === null ? subscribeNoop : store.subscribe,
    store === null ? getEmptySnapshot : store.getSnapshot,
    store === null ? getEmptySnapshot : store.getServerSnapshot,
    selector,
    isEqual,
  )
}

function DrilldownBuiltInShell({
  store,
  className,
  children,
}: {
  readonly store: DrilldownStore
  readonly className: string | undefined
  readonly children: ReactNode
}) {
  const { depth, path, slotElement } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  )
  const internals = storeInternals.get(store)
  useIsomorphicLayoutEffect(() => {
    internals?.syncFocusOnCommit()
  }, [internals, path, slotElement])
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
  readonly className?: string | undefined
  readonly children: ReactNode
}

export function DrilldownProvider({
  controller: controllerProp,
  controlledSectionId,
  initialSectionId,
  onRootSectionChange,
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
    const internals = storeInternals.get(store)
    internals?.setMounted(true)
    return () => {
      internals?.setMounted(false)
    }
  }, [store])

  useIsomorphicLayoutEffect(() => {
    storeInternals.get(store)?.syncExternalConfig({
      controlledSectionId,
      onRootSectionChange,
    })
  }, [controlledSectionId, onRootSectionChange, store])

  useIsomorphicLayoutEffect(() => {
    if (resolvedController === null) return
    return resolvedController.bind({
      getDepth: () => store.getSnapshot().depth,
      pop: store.actions.pop,
      reset: store.actions.reset,
    })
  }, [resolvedController, store])

  return (
    <DrilldownStoreContext value={store}>
      <DrilldownBuiltInShell store={store} className={className}>
        {children}
      </DrilldownBuiltInShell>
    </DrilldownStoreContext>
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

const DEFAULT_BACK_ICON = (
  <ChevronLeftIcon
    aria-hidden="true"
    data-icon="inline-start"
    className="rtl:rotate-180"
  />
)

const SUB_BACK_BUTTON_CLASS =
  "relative shrink-0 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

export interface DrilldownSubHeaderProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  "title"
> {
  readonly surface: "drawer" | "sheet"
  readonly title?: ReactNode | undefined
  readonly titleId?: string | undefined
  readonly titleClassName?: string | undefined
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
 * `<div>` + `<h3>` on Sheet so portaled sheets never emit a nested `banner`
 * landmark) with a >= 44px touch hit target and RTL-safe Back icon.
 */
export function DrilldownSubHeader({
  surface,
  title,
  titleId,
  titleClassName,
  backLabel = "Back",
  backIcon,
  onBack,
  backButtonRef,
  trailingActions,
  clearSheetCloseButton = surface === "sheet",
  className,
  ...props
}: DrilldownSubHeaderProps) {
  const backContent = (
    <>
      {backIcon !== undefined ? backIcon : DEFAULT_BACK_ICON}
      <span>{backLabel}</span>
    </>
  )
  const titleContent = title ?? <span className="sr-only">{backLabel}</span>

  if (surface === "drawer") {
    return (
      <ResponsiveAdaptedOverlayHeader
        surface="drawer"
        edge={undefined}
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

  return (
    <div
      data-slot="drilldown-sub-header"
      data-drilldown-part="sub-header"
      className={cn(
        "flex shrink-0 items-center gap-1 border-b px-2 py-2",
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
      <h3
        id={titleId}
        data-slot="drilldown-sub-title"
        data-drilldown-part="sub-title"
        className={cn(
          "min-w-0 flex-1 truncate font-heading text-base font-medium text-foreground",
          titleClassName,
        )}
      >
        {titleContent}
      </h3>
      {trailingActions}
    </div>
  )
}
