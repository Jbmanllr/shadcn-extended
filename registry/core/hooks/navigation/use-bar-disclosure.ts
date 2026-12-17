"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { isEditableEventTarget } from "@/lib/dom-utils"
import {
  isEditableEventTarget as isShortcutEditableEventTarget,
  useCommandShortcut,
  type CommandShortcutOptions,
} from "@/lib/keyboard-shortcut-store"
import {
  attachNavbarHandleRoot,
  createNavbarOpenChangeEventDetails,
  syncNavbarHandleBridgeState,
  type BarOpenInteractionModality,
  type NavbarCloseOptions,
  type NavbarHandle,
  type NavbarHandleRootBridge,
  type NavbarOpenChangeEventDetails,
  type NavbarOpenChangeReason,
} from "@/lib/navbar-handle"
import {
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
} from "@/lib/react-utils"
import { isDevEnvironment, warnDevOnce } from "@/lib/runtime-primitives"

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

export interface BarDisclosureHost {
  readonly getBarElement: () => HTMLElement | null
  readonly getAccessoryElements: () => ReadonlySet<HTMLElement>
  readonly hasFocusWithin: boolean
  readonly isEscapeBlocked: () => boolean
  readonly clearFocusWithin: () => void
  readonly markKeyboardFocusWithin: () => void
  readonly onReveal: () => void
  readonly onMinimize: () => void
  readonly onOpenReveal: () => void
}

export interface UseBarDisclosureOptions extends BarDisclosureConfigOptions {
  readonly barId: string
  readonly toggleable: boolean
  readonly host: BarDisclosureHost
}

export interface UseBarDisclosureReturn {
  readonly disclosure: BarDisclosureSnapshot
  readonly disclosureRuntime: BarDisclosureRuntime
  readonly actions: BarDisclosureActions
  readonly registerContentMount: () => () => void
  readonly notifyContentHidingSettled: (settledHidden: boolean) => void
  readonly reconcileOpenCompletion: (hiddenDidNotTransition: boolean) => void
}

interface RequestOpenChangeParams {
  readonly reason: NavbarOpenChangeReason
  readonly event?: Event | undefined
  readonly trigger?: HTMLElement | null | undefined
  readonly modality?: BarOpenInteractionModality | undefined
  readonly restoreFocusOverride?: boolean | undefined
}

const MAX_WARNED_TOGGLEABLE_ENTRIES = 64
const warnedDualOpenProps = new Set<string>()

const BAR_FOCUS_EDITABLE_ARIA_ROLES: ReadonlySet<string> = new Set([
  "textbox",
  "combobox",
  "searchbox",
])

const TABBABLE_CANDIDATE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ")

const FIELDSET_DISABLEABLE_TAGS: ReadonlySet<string> = new Set([
  "BUTTON",
  "FIELDSET",
  "INPUT",
  "OPTGROUP",
  "OPTION",
  "SELECT",
  "TEXTAREA",
])

function isEditableFocusTarget(element: HTMLElement): boolean {
  return isEditableEventTarget(element, {
    ariaRoles: BAR_FOCUS_EDITABLE_ARIA_ROLES,
    walkAncestors: false,
  })
}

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
    if (skipEditable && isEditableFocusTarget(candidate)) {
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

function isFocusInsideBar(
  navbarEl: HTMLElement | null,
  accessoryEls: ReadonlySet<HTMLElement>,
  hasFocusWithin: boolean,
): boolean {
  if (hasFocusWithin) {
    return true
  }
  if (typeof document === "undefined") {
    return false
  }
  const active = document.activeElement
  if (active === null) {
    return false
  }
  if (navbarEl !== null && navbarEl.contains(active)) {
    return true
  }
  for (const accEl of accessoryEls) {
    if (accEl.contains(active)) {
      return true
    }
  }
  return false
}

/**
 * Self-contained toggleable disclosure controller for navigation bars:
 * controlled/uncontrolled open state, cancelable `onOpenChange` veto ordering
 * (`CODING_STANDARDS.md` §1), `focusOnOpen` / voluntary trigger focus
 * restoration, detached `NavbarHandle` LIFO attachment and state sync, global
 * toggle shortcuts + LIFO `Escape` dismissal, and `onOpenChangeComplete`
 * settlement across animated content hides.
 */
export function useBarDisclosure({
  barId,
  toggleable,
  handle,
  open: openProp,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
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
    onOpenChangeComplete,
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
      onOpenChangeComplete,
      host,
    }
  }, [
    barId,
    effectiveOpen,
    focusOnOpen,
    host,
    isControlled,
    onOpenChange,
    onOpenChangeComplete,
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
  const pendingOpenCompleteRef = useRef<boolean | null>(null)
  const contentMountCountRef = useRef(0)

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

      const focusWasInside = !nextOpen
        ? isFocusInsideBar(
            current.host.getBarElement(),
            current.host.getAccessoryElements(),
            current.host.hasFocusWithin,
          )
        : false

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
        liveRef.current = { ...liveRef.current, rawOpen: nextOpen }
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
    return attachNavbarHandleRoot(handle, bridge)
  }, [bridge, handle])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    syncNavbarHandleBridgeState(handle, bridge, {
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
      if (event.defaultPrevented) {
        return
      }
      if (liveRef.current.host.isEscapeBlocked()) {
        return
      }
      if (isShortcutEditableEventTarget(event.target, "all")) {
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
      pendingOpenCompleteRef.current = null
      if (wasOpen && !effectiveOpen) {
        currentHost.clearFocusWithin()
      }
      return
    }

    pendingOpenCompleteRef.current = effectiveOpen

    if (!wasOpen && effectiveOpen) {
      currentHost.onOpenReveal()
      const openIntent = pendingOpenFocusRef.current
      pendingOpenFocusRef.current = null
      pendingCloseRestoreRef.current = false
      const modality: BarOpenInteractionModality =
        openIntent?.modality ?? "mouse"
      const barEl = currentHost.getBarElement()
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
        currentHost.markKeyboardFocusWithin()
      }
      return
    }

    if (wasOpen && !effectiveOpen) {
      const shouldRestore = pendingCloseRestoreRef.current
      pendingCloseRestoreRef.current = false
      pendingOpenFocusRef.current = null
      currentHost.clearFocusWithin()
      if (shouldRestore) {
        restoreFocusToTrigger(lastTriggerRef.current)
      }
    }
  }, [clearPendingIntentCleanup, effectiveOpen, toggleable])

  const notifyContentHidingSettled = useCallback((settledHidden: boolean) => {
    const expectedOpen = !settledHidden
    if (pendingOpenCompleteRef.current === expectedOpen) {
      pendingOpenCompleteRef.current = null
      liveRef.current.onOpenChangeComplete?.(expectedOpen)
    }
  }, [])

  const registerContentMount = useCallback(() => {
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
    }
  }, [])

  const reconcileOpenCompletion = useCallback(
    (hiddenDidNotTransition: boolean) => {
      const current = liveRef.current
      if (
        pendingOpenCompleteRef.current === current.effectiveOpen &&
        (contentMountCountRef.current === 0 || hiddenDidNotTransition)
      ) {
        pendingOpenCompleteRef.current = null
        current.onOpenChangeComplete?.(current.effectiveOpen)
      }
    },
    [],
  )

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
    registerContentMount,
    notifyContentHidingSettled,
    reconcileOpenCompletion,
  }
}
