"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react"

import { isEditableEventTarget } from "@/lib/dom-utils"
import {
  useCommandShortcut,
  type CommandShortcutOptions,
} from "@/lib/keyboard-shortcut-store"
import {
  createCancelableChangeDetails,
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
} from "@/lib/react-utils"
import { isDevEnvironment, NOOP, warnDevOnce } from "@/lib/runtime-primitives"

export type NavbarOpenChangeReason =
  | "trigger-press"
  | "close-press"
  | "escape-key"
  | "shortcut"
  | "imperative-action"
  | "none"

export type BarOpenInteractionModality = "keyboard" | "mouse" | "touch"

export interface NavbarOpenChangeEventDetails {
  readonly reason: NavbarOpenChangeReason
  readonly event: Event | undefined
  readonly trigger: HTMLElement | null | undefined
  cancel(): void
  readonly isCanceled: boolean
}

export interface NavbarCloseOptions {
  /** Opts into `triggerRef` focus restoration on imperative closes when focus was inside the bar. Defaults to `false`. */
  readonly restoreFocus?: boolean | undefined
}

export interface NavbarHandleSnapshot {
  readonly open: boolean
  readonly toggleable: boolean
  readonly barId: string | null
  readonly attached: boolean
}

export interface NavbarHandle {
  open(trigger?: HTMLElement | null): void
  close(options?: NavbarCloseOptions): void
  toggle(trigger?: HTMLElement | null): void
  reveal(): void
  expand(): void
  minimize(): void
  readonly isOpen: boolean
  subscribe(listener: () => void): () => void
  getSnapshot(): NavbarHandleSnapshot
  getServerSnapshot(): NavbarHandleSnapshot
}

export interface BarDisclosureControlBinding {
  readonly open: boolean
  readonly toggleable: boolean
  readonly barId: string | null
  readonly dispatchTriggerPress: (
    trigger: HTMLElement | null,
    event: Event,
    modality: BarOpenInteractionModality,
  ) => void
  readonly dispatchClosePress: (event: Event) => void
}

interface NavbarHandleBridgeState {
  readonly open: boolean
  readonly toggleable: boolean
  readonly barId: string
}

interface NavbarHandleRootBridge {
  readonly getState: () => NavbarHandleBridgeState
  readonly open: (trigger?: HTMLElement | null) => void
  readonly close: (options?: NavbarCloseOptions) => void
  readonly toggle: (trigger?: HTMLElement | null) => void
  readonly reveal: () => void
  readonly minimize: () => void
  readonly dispatchTriggerPress: (
    trigger: HTMLElement | null,
    event: Event,
    modality: BarOpenInteractionModality,
  ) => void
  readonly dispatchClosePress: (event: Event) => void
}

interface NavbarHandleInternalBridge {
  readonly attachRoot: (bridge: NavbarHandleRootBridge) => () => void
  readonly syncBridgeState: (
    bridge: NavbarHandleRootBridge,
    state: NavbarHandleBridgeState,
  ) => void
  readonly dispatchTriggerPress: (
    trigger: HTMLElement | null,
    event: Event,
    modality: BarOpenInteractionModality,
  ) => void
  readonly dispatchClosePress: (event: Event) => void
}

export type BarFocusOnOpen = "auto" | "first" | "container" | "none"

export interface BarDisclosureConfigOptions {
  /** Optional detached external store (`createNavbarHandle()`) for cross-bar triggers and imperative actions. */
  readonly handle?: NavbarHandle | undefined
  /** Controlled open state when `behavior="toggleable"`. */
  readonly open?: boolean | undefined
  /** Initial uncontrolled open state when `behavior="toggleable"`. Defaults to `false`. */
  readonly defaultOpen?: boolean | undefined
  /** Cancelable open-state change callback invoked before mutating uncontrolled state. */
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: NavbarOpenChangeEventDetails) => void)
    | undefined
  /** Callback invoked after an `open` transition finishes (or immediately under `prefers-reduced-motion: reduce`). */
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  /** Opt-in global toggle shortcut (`"mod+j"` or options) wired via `keyboard-shortcut-store`. Defaults to `undefined`. */
  readonly shortcut?: string | CommandShortcutOptions | false | undefined
  /** Dismisses an open `toggleable` bar on global `Escape` in LIFO order. Defaults to `true`. */
  readonly closeOnEscape?: boolean | undefined
  /** Initial focus policy on `open: false -> true` (`"auto"` keyboard-only default, `"first"`, `"container"`, `"none"`). */
  readonly focusOnOpen?: BarFocusOnOpen | undefined
}

export interface BarDisclosureSnapshot {
  readonly open: boolean
  readonly toggleable: boolean
}

export interface BarDisclosureRuntime {
  readonly barId: string
  readonly dispatchTriggerPress: (
    trigger: HTMLElement | null,
    event: Event,
    modality: BarOpenInteractionModality,
  ) => void
  readonly dispatchClosePress: (event: Event) => void
}

export interface BarDisclosureActions {
  readonly open: (trigger?: HTMLElement | null) => void
  readonly close: (options?: NavbarCloseOptions) => void
  readonly toggle: (trigger?: HTMLElement | null) => void
  readonly setOpen: (next: boolean) => void
}

interface BarDisclosureHost {
  readonly barElementRef: RefObject<HTMLElement | null>
  readonly isFocusInsideBar: () => boolean
  readonly setFocusWithin: (active: boolean) => void
  readonly isEscapeBlocked: () => boolean
  readonly onReveal: () => void
  readonly onMinimize: () => void
}

interface UseBarDisclosureOptions extends Omit<
  BarDisclosureConfigOptions,
  "onOpenChangeComplete"
> {
  readonly barId: string
  readonly toggleable: boolean
  readonly host: BarDisclosureHost
}

interface UseBarDisclosureReturn {
  readonly disclosure: BarDisclosureSnapshot
  readonly disclosureRuntime: BarDisclosureRuntime
  readonly actions: BarDisclosureActions
}

export interface BarOpenCompletionBridge {
  readonly trackContentMount: () => () => void
  readonly notifyHidingSettled: (settledHidden: boolean) => void
}

interface UseBarOpenCompletionOptions {
  readonly toggleable: boolean
  readonly open: boolean
  readonly hidden: boolean
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
}

interface RequestOpenChangeParams {
  readonly reason: NavbarOpenChangeReason
  readonly event?: Event | undefined
  readonly trigger?: HTMLElement | null | undefined
  readonly modality?: BarOpenInteractionModality | undefined
  readonly restoreFocusOverride?: boolean | undefined
}

const MAX_WARNED_TOGGLEABLE_ENTRIES = 64
const MAX_WARNED_HANDLE_COLLISIONS = 64

const warnedDualOpenProps = /* @__PURE__ */ new Set<string>()
const warnedDuplicateHandles = /* @__PURE__ */ new Set<string>()
const navbarHandleInternalBridges = /* @__PURE__ */ new WeakMap<
  NavbarHandle,
  NavbarHandleInternalBridge
>()
const UNATTACHED_HANDLE_SNAPSHOT: NavbarHandleSnapshot =
  /* @__PURE__ */ Object.freeze({
    open: false,
    toggleable: false,
    barId: null,
    attached: false,
  })
let nextHandleId = 0

function handleSnapshotsEqual(
  a: NavbarHandleSnapshot,
  b: NavbarHandleSnapshot,
): boolean {
  return (
    a.open === b.open &&
    a.toggleable === b.toggleable &&
    a.barId === b.barId &&
    a.attached === b.attached
  )
}

function createNavbarOpenChangeEventDetails(
  reason: NavbarOpenChangeReason,
  event?: Event,
  trigger?: HTMLElement | null,
): NavbarOpenChangeEventDetails {
  return createCancelableChangeDetails({ reason, event, trigger })
}

/**
 * Creates a lightweight external store (`~0` Base UI imports, zero `Payload`
 * generic) for cross-bar `<NavbarTrigger handle={...}>` / `<NavbarClose handle={...}>`
 * controls and imperative `<Navbar>` orchestration with zero scroll re-renders.
 */
export function createNavbarHandle(): NavbarHandle {
  nextHandleId += 1
  const handleWarnKey = `navbar-handle:${nextHandleId}`

  let snapshot: NavbarHandleSnapshot = UNATTACHED_HANDLE_SNAPSHOT
  const listeners = new Set<() => void>()
  const attachedRoots: NavbarHandleRootBridge[] = []

  function commit(next: NavbarHandleSnapshot): void {
    const frozen = Object.freeze(next)
    if (handleSnapshotsEqual(snapshot, frozen)) {
      return
    }
    snapshot = frozen
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }

  function getActiveBridge(): NavbarHandleRootBridge | undefined {
    return attachedRoots[attachedRoots.length - 1]
  }

  function syncFromActiveBridge(): void {
    const active = getActiveBridge()
    if (active === undefined) {
      commit(UNATTACHED_HANDLE_SNAPSHOT)
      return
    }
    const state = active.getState()
    commit({
      open: state.open,
      toggleable: state.toggleable,
      barId: state.barId,
      attached: true,
    })
  }

  const handle: NavbarHandle = {
    open(trigger?: HTMLElement | null): void {
      getActiveBridge()?.open(trigger)
    },

    close(options?: NavbarCloseOptions): void {
      getActiveBridge()?.close(options)
    },

    toggle(trigger?: HTMLElement | null): void {
      getActiveBridge()?.toggle(trigger)
    },

    reveal(): void {
      getActiveBridge()?.reveal()
    },

    expand(): void {
      getActiveBridge()?.reveal()
    },

    minimize(): void {
      getActiveBridge()?.minimize()
    },

    get isOpen(): boolean {
      return snapshot.open
    },

    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    getSnapshot(): NavbarHandleSnapshot {
      return snapshot
    },

    getServerSnapshot(): NavbarHandleSnapshot {
      return UNATTACHED_HANDLE_SNAPSHOT
    },
  }

  navbarHandleInternalBridges.set(handle, {
    attachRoot(bridge: NavbarHandleRootBridge): () => void {
      if (attachedRoots.length > 0 && !attachedRoots.includes(bridge)) {
        warnDevOnce(
          warnedDuplicateHandles,
          handleWarnKey,
          "[shadcn-extended] Multiple <NavbarProvider> / <Navbar> instances attached to the same `NavbarHandle`. Only the most recently mounted bar (LIFO) will respond; create a separate `createNavbarHandle()` per bar.",
          MAX_WARNED_HANDLE_COLLISIONS,
        )
      }
      attachedRoots.push(bridge)
      syncFromActiveBridge()

      let detached = false
      return () => {
        if (detached) {
          return
        }
        detached = true
        const idx = attachedRoots.lastIndexOf(bridge)
        if (idx !== -1) {
          attachedRoots.splice(idx, 1)
          syncFromActiveBridge()
        }
      }
    },

    syncBridgeState(
      bridge: NavbarHandleRootBridge,
      state: NavbarHandleBridgeState,
    ): void {
      if (getActiveBridge() !== bridge) {
        return
      }
      commit({
        open: state.open,
        toggleable: state.toggleable,
        barId: state.barId,
        attached: true,
      })
    },

    dispatchTriggerPress(
      trigger: HTMLElement | null,
      event: Event,
      modality: BarOpenInteractionModality,
    ): void {
      const active = getActiveBridge()
      if (active === undefined || !snapshot.toggleable) {
        return
      }
      active.dispatchTriggerPress(trigger, event, modality)
    },

    dispatchClosePress(event: Event): void {
      const active = getActiveBridge()
      if (active === undefined || !snapshot.toggleable) {
        return
      }
      active.dispatchClosePress(event)
    },
  })

  return handle
}

/**
 * Subscribes a detached disclosure control (`NavbarTrigger` / `NavbarClose`)
 * to a `NavbarHandle` via `useSyncExternalStore` with zero ambient context
 * subscriptions and zero scroll re-renders, returning the shared
 * `BarDisclosureControlBinding` shape.
 */
export function useNavbarHandleDisclosure(
  handle: NavbarHandle,
): BarDisclosureControlBinding {
  const snapshot = useSyncExternalStore(
    handle.subscribe,
    handle.getSnapshot,
    handle.getServerSnapshot,
  )

  const dispatchTriggerPress = useCallback(
    (
      trigger: HTMLElement | null,
      event: Event,
      modality: BarOpenInteractionModality,
    ) => {
      navbarHandleInternalBridges
        .get(handle)
        ?.dispatchTriggerPress(trigger, event, modality)
    },
    [handle],
  )

  const dispatchClosePress = useCallback(
    (event: Event) => {
      navbarHandleInternalBridges.get(handle)?.dispatchClosePress(event)
    },
    [handle],
  )

  return useMemo<BarDisclosureControlBinding>(
    () => ({
      open: snapshot.open,
      toggleable: snapshot.toggleable,
      barId: snapshot.barId,
      dispatchTriggerPress,
      dispatchClosePress,
    }),
    [
      dispatchClosePress,
      dispatchTriggerPress,
      snapshot.barId,
      snapshot.open,
      snapshot.toggleable,
    ],
  )
}

const TABBABLE_CANDIDATE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const FIELDSET_DISABLEABLE_TAGS: ReadonlySet<string> = /* @__PURE__ */ new Set([
  "BUTTON",
  "FIELDSET",
  "INPUT",
  "OPTGROUP",
  "OPTION",
  "SELECT",
  "TEXTAREA",
])

function isDisabledByAncestorFieldset(element: HTMLElement): boolean {
  if (typeof element.tagName !== "string") {
    return false
  }
  if (!FIELDSET_DISABLEABLE_TAGS.has(element.tagName.toUpperCase())) {
    return false
  }
  let child: HTMLElement = element
  let parent: HTMLElement | null = element.parentElement ?? null
  while (parent !== null) {
    if (
      typeof parent.tagName === "string" &&
      parent.tagName.toUpperCase() === "FIELDSET" &&
      typeof parent.hasAttribute === "function" &&
      parent.hasAttribute("disabled")
    ) {
      let firstLegend: Element | null = null
      const children = parent.children
      if (children !== undefined) {
        for (let i = 0; i < children.length; i += 1) {
          const entry = children[i]
          if (
            entry !== undefined &&
            typeof entry.tagName === "string" &&
            entry.tagName.toUpperCase() === "LEGEND"
          ) {
            firstLegend = entry
            break
          }
        }
      }
      if (firstLegend === null || firstLegend !== child) {
        return true
      }
    }
    child = parent
    parent = parent.parentElement ?? null
  }
  return false
}

function isNativelyDisabled(element: HTMLElement): boolean {
  if ("disabled" in element && element.disabled === true) {
    return true
  }
  if (typeof element.matches === "function") {
    try {
      return element.matches(":disabled")
    } catch {
      // Non-browser DOM shims can reject pseudo-class selectors.
      return isDisabledByAncestorFieldset(element)
    }
  }
  return isDisabledByAncestorFieldset(element)
}

function hasActiveElement(
  value: unknown,
): value is { readonly activeElement: Element | null } {
  return typeof value === "object" && value !== null && "activeElement" in value
}

function tryFocusElement(element: HTMLElement): boolean {
  element.focus({ preventScroll: true })
  const doc = element.ownerDocument
  if (doc == null || !("activeElement" in doc)) {
    return true
  }
  const root =
    typeof element.getRootNode === "function" ? element.getRootNode() : null
  const activeRoot = hasActiveElement(root) ? root : doc
  return activeRoot.activeElement === element
}

function isElementRenderedVisible(
  element: HTMLElement,
  boundary: HTMLElement | null,
): boolean {
  if (
    element.closest("[inert], [hidden]") !== null ||
    element.closest('[aria-hidden="true"]') !== null
  ) {
    return false
  }
  if (
    typeof window === "undefined" ||
    typeof window.getComputedStyle !== "function"
  ) {
    return true
  }
  let current: HTMLElement | null = element
  while (current !== null) {
    const style = window.getComputedStyle(current)
    if (style.display === "none" || style.visibility === "hidden") {
      return false
    }
    if (current === boundary) {
      break
    }
    current = current.parentElement
  }
  return true
}

function focusFirstTabbableInBar(
  container: HTMLElement,
  options?: { readonly skipEditable?: boolean | undefined },
): HTMLElement | null {
  const skipEditable = options?.skipEditable ?? false
  const candidates = container.querySelectorAll<HTMLElement>(
    TABBABLE_CANDIDATE_SELECTOR,
  )
  for (const candidate of candidates) {
    if (candidate.tabIndex < 0) {
      continue
    }
    if (isNativelyDisabled(candidate)) {
      continue
    }
    if (candidate.getAttribute("aria-disabled") === "true") {
      continue
    }
    if (
      skipEditable &&
      isEditableEventTarget(candidate, { walkAncestors: false })
    ) {
      continue
    }
    if (!isElementRenderedVisible(candidate, container)) {
      continue
    }
    if (tryFocusElement(candidate)) {
      return candidate
    }
  }
  return null
}

function focusBarOnOpen(
  container: HTMLElement | null,
  focusOnOpen: BarFocusOnOpen,
  modality: BarOpenInteractionModality,
): HTMLElement | null {
  if (container === null || focusOnOpen === "none") {
    return null
  }
  if (focusOnOpen === "auto" && modality !== "keyboard") {
    return null
  }
  if (focusOnOpen === "container") {
    if (modality === "touch") {
      return null
    }
    return tryFocusElement(container) ? container : null
  }

  const focusedCandidate = focusFirstTabbableInBar(container, {
    skipEditable: modality === "touch",
  })
  if (focusedCandidate !== null) {
    return focusedCandidate
  }
  return tryFocusElement(container) ? container : null
}

function restoreFocusToTrigger(
  trigger: HTMLElement | null | undefined,
): boolean {
  if (trigger === null || trigger === undefined || !trigger.isConnected) {
    return false
  }
  if (isNativelyDisabled(trigger)) {
    return false
  }
  if (trigger.getAttribute("aria-disabled") === "true") {
    return false
  }
  if (!isElementRenderedVisible(trigger, null)) {
    return false
  }
  return tryFocusElement(trigger)
}

export function useBarDisclosure({
  barId,
  toggleable,
  handle,
  open: openProp,
  defaultOpen,
  onOpenChange,
  shortcut,
  closeOnEscape = true,
  focusOnOpen = "auto",
  host,
}: UseBarDisclosureOptions): UseBarDisclosureReturn {
  const hasDualOpenProps = openProp !== undefined && defaultOpen !== undefined
  useEffect(() => {
    if (!isDevEnvironment() || !hasDualOpenProps) {
      return
    }
    warnDevOnce(
      warnedDualOpenProps,
      "navbar:open+defaultOpen",
      "[shadcn-extended] <Navbar> received both `open` and `defaultOpen`. Pass `open` for controlled state or `defaultOpen` for uncontrolled state, not both.",
      MAX_WARNED_TOGGLEABLE_ENTRIES,
    )
  }, [hasDualOpenProps])

  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen ?? false,
  )
  const rawOpen = isControlled ? openProp : uncontrolledOpen
  const effectiveOpen = toggleable ? rawOpen : true

  const liveRef = useRef({
    barId,
    toggleable,
    isControlled,
    rawOpen,
    effectiveOpen,
    focusOnOpen,
    onOpenChange,
    host,
  })
  useIsomorphicLayoutEffect(() => {
    liveRef.current = {
      barId,
      toggleable,
      isControlled,
      rawOpen,
      effectiveOpen,
      focusOnOpen,
      onOpenChange,
      host,
    }
  }, [
    barId,
    effectiveOpen,
    focusOnOpen,
    host,
    isControlled,
    onOpenChange,
    rawOpen,
    toggleable,
  ])

  const lastTriggerRef = useRef<HTMLElement | null>(null)
  const pendingOpenFocusRef = useRef<{
    readonly modality: BarOpenInteractionModality
    readonly previousTrigger: HTMLElement | null
  } | null>(null)
  const pendingCloseRestoreRef = useRef(false)
  const pendingIntentVersionRef = useRef(0)
  const cancelPendingIntentCleanupRef = useRef<(() => void) | null>(null)

  const clearPendingIntentCleanup = useCallback(() => {
    cancelPendingIntentCleanupRef.current?.()
    cancelPendingIntentCleanupRef.current = null
  }, [])

  const requestOpenChange = useCallback(
    (nextOpen: boolean, params: RequestOpenChangeParams): boolean => {
      const current = liveRef.current
      if (!current.toggleable || nextOpen === current.rawOpen) {
        return false
      }

      const focusWasInside = !nextOpen ? current.host.isFocusInsideBar() : false

      const priorIntentVersion = pendingIntentVersionRef.current
      const priorLastTrigger = lastTriggerRef.current
      const priorPendingOpenFocus = pendingOpenFocusRef.current
      const priorPendingCloseRestore = pendingCloseRestoreRef.current

      const intentVersion = priorIntentVersion + 1
      pendingIntentVersionRef.current = intentVersion

      if (nextOpen) {
        const previousTrigger =
          priorPendingOpenFocus !== null
            ? priorPendingOpenFocus.previousTrigger
            : priorLastTrigger
        if (params.reason === "trigger-press" || params.trigger !== undefined) {
          lastTriggerRef.current = params.trigger ?? null
        } else if (params.reason === "imperative-action") {
          lastTriggerRef.current = null
        } else if (
          params.reason === "shortcut" &&
          typeof document !== "undefined" &&
          document.activeElement instanceof HTMLElement &&
          document.activeElement.getAttribute("data-slot") === "navbar-trigger"
        ) {
          lastTriggerRef.current = document.activeElement
        }
        pendingOpenFocusRef.current = {
          modality: params.modality ?? "mouse",
          previousTrigger,
        }
        pendingCloseRestoreRef.current = false
      } else {
        const isVoluntaryClose =
          params.reason === "close-press" ||
          params.reason === "escape-key" ||
          params.reason === "shortcut"
        const wantsRestore =
          params.restoreFocusOverride !== undefined
            ? params.restoreFocusOverride
            : isVoluntaryClose
        pendingCloseRestoreRef.current = wantsRestore && focusWasInside
        pendingOpenFocusRef.current = null
      }

      const details = createNavbarOpenChangeEventDetails(
        params.reason,
        params.event,
        params.trigger,
      )
      let callbackCompleted = false
      try {
        current.onOpenChange?.(nextOpen, details)
        callbackCompleted = true
      } finally {
        if (
          (!callbackCompleted || details.isCanceled) &&
          pendingIntentVersionRef.current === intentVersion
        ) {
          pendingIntentVersionRef.current = priorIntentVersion
          lastTriggerRef.current = priorLastTrigger
          pendingOpenFocusRef.current = priorPendingOpenFocus
          pendingCloseRestoreRef.current = priorPendingCloseRestore
        }
      }
      if (details.isCanceled) {
        return false
      }

      if (current.isControlled) {
        if (pendingIntentVersionRef.current === intentVersion) {
          clearPendingIntentCleanup()
          cancelPendingIntentCleanupRef.current = scheduleDoubleAnimationFrame(
            () => {
              cancelPendingIntentCleanupRef.current = null
              if (pendingIntentVersionRef.current !== intentVersion) {
                return
              }
              if (pendingOpenFocusRef.current !== null) {
                lastTriggerRef.current =
                  pendingOpenFocusRef.current.previousTrigger
              }
              pendingOpenFocusRef.current = null
              pendingCloseRestoreRef.current = false
            },
          )
        }
      } else {
        clearPendingIntentCleanup()
        liveRef.current = {
          ...liveRef.current,
          rawOpen: nextOpen,
          effectiveOpen: nextOpen,
        }
        setUncontrolledOpen(nextOpen)
      }
      return true
    },
    [clearPendingIntentCleanup],
  )

  const dispatchTriggerPress = useCallback(
    (
      trigger: HTMLElement | null,
      event: Event,
      modality: BarOpenInteractionModality,
    ) => {
      const next = !liveRef.current.rawOpen
      requestOpenChange(next, {
        reason: "trigger-press",
        event,
        trigger,
        modality,
      })
    },
    [requestOpenChange],
  )

  const dispatchClosePress = useCallback(
    (event: Event) => {
      requestOpenChange(false, {
        reason: "close-press",
        event,
      })
    },
    [requestOpenChange],
  )

  const actions = useMemo<BarDisclosureActions>(
    () => ({
      open: (trigger?: HTMLElement | null) => {
        requestOpenChange(true, {
          reason: "imperative-action",
          trigger,
          modality: "mouse",
        })
      },
      close: (options?: NavbarCloseOptions) => {
        requestOpenChange(false, {
          reason: "imperative-action",
          restoreFocusOverride: options?.restoreFocus ?? false,
        })
      },
      toggle: (trigger?: HTMLElement | null) => {
        const next = !liveRef.current.rawOpen
        requestOpenChange(next, {
          reason: "imperative-action",
          trigger,
          modality: "mouse",
          restoreFocusOverride: next ? undefined : false,
        })
      },
      setOpen: (next: boolean) => {
        requestOpenChange(next, {
          reason: "imperative-action",
          modality: "mouse",
          restoreFocusOverride: next ? undefined : false,
        })
      },
    }),
    [requestOpenChange],
  )

  const bridgeReveal = useCallback(() => {
    liveRef.current.host.onReveal()
  }, [])

  const bridgeMinimize = useCallback(() => {
    liveRef.current.host.onMinimize()
  }, [])

  const bridge = useMemo<NavbarHandleRootBridge>(
    () => ({
      getState: () => ({
        open: liveRef.current.effectiveOpen,
        toggleable: liveRef.current.toggleable,
        barId: liveRef.current.barId,
      }),
      open: actions.open,
      close: actions.close,
      toggle: actions.toggle,
      reveal: bridgeReveal,
      minimize: bridgeMinimize,
      dispatchTriggerPress,
      dispatchClosePress,
    }),
    [
      actions,
      bridgeMinimize,
      bridgeReveal,
      dispatchClosePress,
      dispatchTriggerPress,
    ],
  )

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    return navbarHandleInternalBridges.get(handle)?.attachRoot(bridge) ?? NOOP
  }, [bridge, handle])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    navbarHandleInternalBridges.get(handle)?.syncBridgeState(bridge, {
      open: effectiveOpen,
      toggleable,
      barId,
    })
  }, [barId, bridge, effectiveOpen, handle, toggleable])

  useCommandShortcut(
    shortcut,
    (event) => {
      const next = !liveRef.current.rawOpen
      requestOpenChange(next, {
        reason: "shortcut",
        event,
        modality: "keyboard",
      })
    },
    { enabled: toggleable },
  )

  // Global LIFO Escape dismissal (WCAG 2.2 SC 2.4.11 Note 2)
  useCommandShortcut(
    "escape",
    (event) => {
      if (liveRef.current.host.isEscapeBlocked()) {
        return
      }
      const didClose = requestOpenChange(false, {
        reason: "escape-key",
        event,
      })
      if (didClose) {
        event.preventDefault()
      }
    },
    {
      enabled: toggleable && effectiveOpen && closeOnEscape,
      preventDefault: false,
      ignoreEditable: "all",
    },
  )

  useEffect(() => {
    return () => {
      pendingIntentVersionRef.current += 1
      clearPendingIntentCleanup()
    }
  }, [clearPendingIntentCleanup])

  const hasMountedOpenEffectRef = useRef(false)
  const prevCommittedOpenRef = useRef(effectiveOpen)
  const prevCommittedToggleableRef = useRef(toggleable)

  useIsomorphicLayoutEffect(() => {
    if (!hasMountedOpenEffectRef.current) {
      hasMountedOpenEffectRef.current = true
      prevCommittedOpenRef.current = effectiveOpen
      prevCommittedToggleableRef.current = toggleable
      return
    }
    const wasToggleable = prevCommittedToggleableRef.current
    prevCommittedToggleableRef.current = toggleable
    if (prevCommittedOpenRef.current === effectiveOpen) {
      return
    }
    const wasOpen = prevCommittedOpenRef.current
    prevCommittedOpenRef.current = effectiveOpen
    pendingIntentVersionRef.current += 1
    clearPendingIntentCleanup()

    const currentHost = liveRef.current.host
    if (!toggleable || !wasToggleable) {
      pendingOpenFocusRef.current = null
      pendingCloseRestoreRef.current = false
      if (wasOpen && !effectiveOpen) {
        currentHost.setFocusWithin(false)
      }
      return
    }

    if (!wasOpen && effectiveOpen) {
      const openIntent = pendingOpenFocusRef.current
      pendingOpenFocusRef.current = null
      pendingCloseRestoreRef.current = false
      const modality: BarOpenInteractionModality =
        openIntent?.modality ?? "mouse"
      const barEl = currentHost.barElementRef.current
      const focused = focusBarOnOpen(
        barEl,
        liveRef.current.focusOnOpen,
        modality,
      )
      if (
        modality === "keyboard" &&
        focused !== null &&
        barEl?.contains(focused)
      ) {
        currentHost.setFocusWithin(true)
      }
      return
    }

    if (wasOpen && !effectiveOpen) {
      const shouldRestore = pendingCloseRestoreRef.current
      pendingCloseRestoreRef.current = false
      pendingOpenFocusRef.current = null
      currentHost.setFocusWithin(false)
      if (shouldRestore) {
        restoreFocusToTrigger(lastTriggerRef.current)
      }
    }
  }, [clearPendingIntentCleanup, effectiveOpen, toggleable])

  const disclosure = useMemo<BarDisclosureSnapshot>(
    () => Object.freeze({ open: effectiveOpen, toggleable }),
    [effectiveOpen, toggleable],
  )

  const disclosureRuntime = useMemo<BarDisclosureRuntime>(
    () => ({
      barId,
      dispatchTriggerPress,
      dispatchClosePress,
    }),
    [barId, dispatchClosePress, dispatchTriggerPress],
  )

  return {
    disclosure,
    disclosureRuntime,
    actions,
  }
}

/**
 * Reconciles `onOpenChangeComplete` directly against resolved `(toggleable,
 * open, hidden)` state: waits for `<NavbarContent>` hiding transitions when
 * mounted and transitioning, and flushes immediately when contentless or when
 * `hidden` did not transition (e.g., already hidden by OSK or retraction).
 */
export function useBarOpenCompletion({
  toggleable,
  open,
  hidden,
  onOpenChangeComplete,
}: UseBarOpenCompletionOptions): BarOpenCompletionBridge {
  const onCompleteRef = useRef(onOpenChangeComplete)
  useIsomorphicLayoutEffect(() => {
    onCompleteRef.current = onOpenChangeComplete
  }, [onOpenChangeComplete])

  const isMountedRef = useRef(true)
  useIsomorphicLayoutEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const pendingOpenRef = useRef<boolean | null>(null)
  const pendingVersionRef = useRef(0)
  const contentMountCountRef = useRef(0)
  const prevToggleableRef = useRef(toggleable)
  const prevOpenRef = useRef(open)
  const latestHiddenRef = useRef(hidden)
  const prevHiddenRef = useRef(hidden)

  useIsomorphicLayoutEffect(() => {
    latestHiddenRef.current = hidden
  }, [hidden])

  useIsomorphicLayoutEffect(() => {
    const wasToggleable = prevToggleableRef.current
    const wasOpen = prevOpenRef.current
    prevToggleableRef.current = toggleable
    prevOpenRef.current = open

    if (wasOpen === open) {
      return
    }
    pendingVersionRef.current += 1
    if (!toggleable || !wasToggleable) {
      pendingOpenRef.current = null
      return
    }
    pendingOpenRef.current = open
  }, [open, toggleable])

  useEffect(() => {
    const hiddenDidNotTransition = prevHiddenRef.current === hidden
    prevHiddenRef.current = hidden

    if (
      pendingOpenRef.current === open &&
      (contentMountCountRef.current === 0 || hiddenDidNotTransition)
    ) {
      pendingVersionRef.current += 1
      pendingOpenRef.current = null
      onCompleteRef.current?.(open)
    }
  }, [hidden, open])

  return useMemo<BarOpenCompletionBridge>(
    () => ({
      trackContentMount: () => {
        contentMountCountRef.current += 1
        let released = false
        return () => {
          if (released) {
            return
          }
          released = true
          contentMountCountRef.current = Math.max(
            0,
            contentMountCountRef.current - 1,
          )
          if (
            contentMountCountRef.current === 0 &&
            pendingOpenRef.current !== null
          ) {
            const expectedVersion = pendingVersionRef.current
            queueMicrotask(() => {
              if (
                !isMountedRef.current ||
                pendingVersionRef.current !== expectedVersion
              ) {
                return
              }
              const pending = pendingOpenRef.current
              if (pending !== null) {
                pendingVersionRef.current += 1
                pendingOpenRef.current = null
                onCompleteRef.current?.(pending)
              }
            })
          }
        }
      },
      notifyHidingSettled: (settledHidden: boolean) => {
        const pending = pendingOpenRef.current
        if (
          pending !== null &&
          pending === prevOpenRef.current &&
          settledHidden === latestHiddenRef.current
        ) {
          pendingVersionRef.current += 1
          pendingOpenRef.current = null
          onCompleteRef.current?.(pending)
        }
      },
    }),
    [],
  )
}

/**
 * Binds a `<NavbarContent>` surface to its runtime `BarOpenCompletionBridge`,
 * tracking mounted content presence and returning its hiding settlement handler.
 */
export function useBarContentCompletion(
  bridge: BarOpenCompletionBridge,
): (settledHidden: boolean) => void {
  useIsomorphicLayoutEffect(() => bridge.trackContentMount(), [bridge])
  return bridge.notifyHidingSettled
}
