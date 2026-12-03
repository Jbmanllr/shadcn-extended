"use client"

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
} from "react"

import type { BarKeyboardBehavior } from "@/lib/bar-axis-engine"
import {
  useCommandShortcut,
  type CommandShortcutOptions,
} from "@/lib/keyboard-shortcut-store"
import {
  createNavbarOpenChangeEventDetails,
  type BarOpenInteractionModality,
  type NavbarCloseOptions,
  type NavbarHandle,
  type NavbarHandleRootBridge,
  type NavbarOpenChangeEventDetails,
  type NavbarOpenChangeReason,
} from "@/lib/navbar-handle"
import { isDevEnvironment, warnDevOnce } from "@/lib/responsive-engine"
import {
  isVirtualKeyboardEditableTarget,
  useVirtualKeyboard,
} from "@/hooks/use-virtual-keyboard"

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

export type BarFocusOnOpen = "auto" | "first" | "container" | "none"

export interface BarFocusGuardElementRef {
  readonly current: HTMLElement | null
}

export interface UseBarFocusGuardReturn {
  readonly hasFocusWithin: boolean
  readonly onPointerDownCapture: () => void
  readonly onKeyDownCapture: () => void
  readonly onFocus: (event: FocusEvent<HTMLElement>) => void
  readonly onBlur: (event: FocusEvent<HTMLElement>) => void
  readonly clearFocusWithin: () => void
  readonly markKeyboardFocusWithin: () => void
}

function isEditableFocusTarget(element: HTMLElement): boolean {
  const tagName = element.tagName
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true
  }
  if (element.isContentEditable) {
    return true
  }
  const role = element.getAttribute("role")
  return role === "textbox" || role === "combobox" || role === "searchbox"
}

function shouldLockFocusTarget(
  target: EventTarget | null,
  pointerOrigin: boolean,
): boolean {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) {
    return !pointerOrigin
  }
  if (isEditableFocusTarget(target)) {
    return true
  }
  if (pointerOrigin) {
    return false
  }
  try {
    return target.matches(":focus-visible")
  } catch {
    return true
  }
}

const TABBABLE_CANDIDATE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ")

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

/**
 * Finds the first visible, non-inert tabbable descendant inside `container`.
 * When `skipEditable` is `true` (touch tap with `focusOnOpen="first"`), skips
 * editable controls so mobile browsers do not unexpectedly open the OSK.
 */
export function findFirstTabbableInBar(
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
    if (candidate.getAttribute("aria-disabled") === "true") {
      continue
    }
    if (skipEditable && isEditableFocusTarget(candidate)) {
      continue
    }
    if (!isElementRenderedVisible(candidate, container)) {
      continue
    }
    return candidate
  }
  return null
}

/**
 * Moves focus into `container` on `open: false -> true` according to
 * `focusOnOpen` (`"auto"`, `"first"`, `"container"`, `"none"`) and the open
 * interaction modality (`"keyboard"`, `"mouse"`, `"touch"`), always passing
 * `{ preventScroll: true }`.
 */
export function focusNavbarOnOpen(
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
    container.focus({ preventScroll: true })
    return container
  }

  // "auto" (keyboard) or "first"
  const target =
    findFirstTabbableInBar(container, {
      skipEditable: modality === "touch",
    }) ?? container
  target.focus({ preventScroll: true })
  return target
}

/**
 * Restores focus to a connected, enabled, visible `trigger` element with
 * `{ preventScroll: true }`.
 */
export function restoreFocusToTrigger(
  trigger: HTMLElement | null | undefined,
): boolean {
  if (trigger === null || trigger === undefined || !trigger.isConnected) {
    return false
  }
  if ("disabled" in trigger && trigger.disabled === true) {
    return false
  }
  if (trigger.getAttribute("aria-disabled") === "true") {
    return false
  }
  if (!isElementRenderedVisible(trigger, null)) {
    return false
  }
  trigger.focus({ preventScroll: true })
  return true
}

export function isFocusInsideBar(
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
 * Keyboard-aware `hasFocusWithin` Retraction Lock guard for navigation bars.
 *
 * - Engages strictly for keyboard (`:focus-visible`) or editable focus so
 *   pointer clicks/taps on links do not leave a stale lock that blocks
 *   subsequent scroll retraction or minimization.
 * - Lazily attaches `document` capture `focusin`, `queueMicrotask`, and
 *   `MutationObserver` (`childList`, `subtree`, `disabled`, `inert`) strictly
 *   while `hasFocusWithin === true`.
 */
export function useBarFocusGuard(
  containerRef: BarFocusGuardElementRef,
): UseBarFocusGuardReturn {
  const [hasFocusWithin, setHasFocusWithinState] = useState(false)
  const pointerOriginRef = useRef(false)
  const disarmKeydownResetRef = useRef<(() => void) | null>(null)

  const disarmPointerOrigin = useCallback(() => {
    pointerOriginRef.current = false
    if (disarmKeydownResetRef.current !== null) {
      disarmKeydownResetRef.current()
      disarmKeydownResetRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      disarmPointerOrigin()
    }
  }, [disarmPointerOrigin])

  const setHasFocusWithin = useCallback((active: boolean) => {
    setHasFocusWithinState((prev) => (prev === active ? prev : active))
  }, [])

  const clearFocusWithin = useCallback(() => {
    disarmPointerOrigin()
    setHasFocusWithin(false)
  }, [disarmPointerOrigin, setHasFocusWithin])

  const markKeyboardFocusWithin = useCallback(() => {
    disarmPointerOrigin()
    setHasFocusWithin(true)
  }, [disarmPointerOrigin, setHasFocusWithin])

  const onPointerDownCapture = useCallback(() => {
    pointerOriginRef.current = true
    if (
      typeof window !== "undefined" &&
      disarmKeydownResetRef.current === null
    ) {
      const handleWindowKeyDown = () => {
        pointerOriginRef.current = false
        disarmKeydownResetRef.current = null
      }
      window.addEventListener("keydown", handleWindowKeyDown, {
        capture: true,
        once: true,
      })
      disarmKeydownResetRef.current = () => {
        window.removeEventListener("keydown", handleWindowKeyDown, true)
      }
    }
  }, [])

  const onKeyDownCapture = useCallback(() => {
    disarmPointerOrigin()
  }, [disarmPointerOrigin])

  const onFocus = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      const wasPointer = pointerOriginRef.current
      disarmPointerOrigin()
      const shouldLock = shouldLockFocusTarget(event.target, wasPointer)
      setHasFocusWithin(shouldLock)
    },
    [disarmPointerOrigin, setHasFocusWithin],
  )

  const onBlur = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      const nextTarget = event.relatedTarget
      if (
        typeof Node === "undefined" ||
        !(nextTarget instanceof Node) ||
        !event.currentTarget.contains(nextTarget)
      ) {
        disarmPointerOrigin()
        setHasFocusWithin(false)
      }
    },
    [disarmPointerOrigin, setHasFocusWithin],
  )

  useEffect(() => {
    if (!hasFocusWithin || typeof document === "undefined") {
      return
    }
    const containerEl = containerRef.current
    if (containerEl === null) {
      return
    }
    let cancelled = false
    const syncFocusWithin = () => {
      if (cancelled) {
        return
      }
      const active = document.activeElement
      if (active === null || !containerEl.contains(active)) {
        setHasFocusWithin(false)
      }
    }
    queueMicrotask(syncFocusWithin)
    document.addEventListener("focusin", syncFocusWithin, true)
    const observer =
      typeof MutationObserver === "function"
        ? new MutationObserver(syncFocusWithin)
        : null
    observer?.observe(containerEl, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "inert"],
    })
    return () => {
      cancelled = true
      document.removeEventListener("focusin", syncFocusWithin, true)
      observer?.disconnect()
    }
  }, [containerRef, hasFocusWithin, setHasFocusWithin])

  return useMemo<UseBarFocusGuardReturn>(
    () => ({
      hasFocusWithin,
      onPointerDownCapture,
      onKeyDownCapture,
      onFocus,
      onBlur,
      clearFocusWithin,
      markKeyboardFocusWithin,
    }),
    [
      clearFocusWithin,
      hasFocusWithin,
      markKeyboardFocusWithin,
      onBlur,
      onFocus,
      onKeyDownCapture,
      onPointerDownCapture,
    ],
  )
}

const MAX_WARNED_TOGGLEABLE_ENTRIES = 64
const warnedDualOpenProps = new Set<string>()

function isEscapeEditableEventTarget(target: EventTarget | null): boolean {
  if (typeof Element === "undefined" || !(target instanceof Element)) {
    return false
  }
  if (target instanceof HTMLElement && isEditableFocusTarget(target)) {
    return true
  }
  return (
    target.closest(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="searchbox"]',
    ) !== null
  )
}

export interface UseNavbarToggleableControllerOptions {
  readonly barId: string
  readonly toggleable: boolean
  readonly open: boolean | undefined
  readonly defaultOpen: boolean | undefined
  readonly onOpenChange:
    | ((open: boolean, eventDetails: NavbarOpenChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete: ((open: boolean) => void) | undefined
  readonly handle: NavbarHandle | undefined
  readonly shortcut: string | CommandShortcutOptions | false | undefined
  readonly closeOnEscape: boolean
  readonly focusOnOpen: BarFocusOnOpen
  readonly retractionLocked: boolean
  readonly isChildOverlayLocked: () => boolean
  readonly focusGuard: UseBarFocusGuardReturn
  readonly navbarElementRef: BarFocusGuardElementRef
  readonly accessoryElementsRef: { readonly current: ReadonlySet<HTMLElement> }
  readonly revealAction: () => void
  readonly retractAction: () => void
}

export interface UseNavbarToggleableControllerReturn {
  readonly effectiveOpen: boolean
  readonly reopenedInRender: boolean
  readonly openAction: (trigger?: HTMLElement | null) => void
  readonly closeAction: (options?: NavbarCloseOptions) => void
  readonly toggleAction: (trigger?: HTMLElement | null) => void
  readonly setOpenAction: (next: boolean) => void
  readonly dispatchTriggerPress: (
    trigger: HTMLElement | null,
    event: Event,
    modality: BarOpenInteractionModality,
  ) => void
  readonly dispatchClosePress: (event: Event) => void
  readonly registerContentMount: () => () => void
  readonly notifyContentHidingSettled: (settledHidden: boolean) => void
  readonly flushOpenCompleteIfUnchanged: (
    effectiveOpen: boolean,
    hiddenDidNotTransition: boolean,
  ) => void
}

interface RequestOpenChangeParams {
  readonly reason: NavbarOpenChangeReason
  readonly event?: Event | undefined
  readonly trigger?: HTMLElement | null | undefined
  readonly modality?: BarOpenInteractionModality | undefined
  readonly restoreFocusOverride?: boolean | undefined
}

/**
 * Encapsulates `Navbar` `behavior="toggleable"` disclosure state, cancelable
 * `onOpenChange` ordering (`CODING_STANDARDS.md` §1), `onOpenChangeComplete`,
 * `createNavbarHandle()` LIFO root bridge, opt-in `shortcut`, global LIFO
 * `closeOnEscape`, `focusOnOpen`, and voluntary `triggerRef` restoration.
 */
export function useNavbarToggleableController({
  barId,
  toggleable,
  open: openProp,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  handle,
  shortcut,
  closeOnEscape,
  focusOnOpen,
  retractionLocked,
  isChildOverlayLocked,
  focusGuard,
  navbarElementRef,
  accessoryElementsRef,
  revealAction,
  retractAction,
}: UseNavbarToggleableControllerOptions): UseNavbarToggleableControllerReturn {
  if (
    isDevEnvironment() &&
    openProp !== undefined &&
    defaultOpen !== undefined
  ) {
    warnDevOnce(
      warnedDualOpenProps,
      "navbar:open+defaultOpen",
      "[shadcn-extended] <Navbar> received both `open` and `defaultOpen`. Pass `open` for controlled state or `defaultOpen` for uncontrolled state, not both.",
      MAX_WARNED_TOGGLEABLE_ENTRIES,
    )
  }

  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen ?? false,
  )
  const rawOpen = isControlled ? openProp : uncontrolledOpen
  const effectiveOpen = toggleable ? rawOpen : true

  const [prevEffectiveOpenState, setPrevEffectiveOpenState] =
    useState<boolean>(effectiveOpen)
  let reopenedInRender = false
  if (effectiveOpen !== prevEffectiveOpenState) {
    reopenedInRender = !prevEffectiveOpenState && effectiveOpen
    setPrevEffectiveOpenState(effectiveOpen)
  }

  const liveRef = useRef({
    barId,
    toggleable,
    isControlled,
    rawOpen,
    effectiveOpen,
    focusOnOpen,
    hasFocusWithin: focusGuard.hasFocusWithin,
    onOpenChange,
    onOpenChangeComplete,
  })
  useIsomorphicLayoutEffect(() => {
    liveRef.current = {
      barId,
      toggleable,
      isControlled,
      rawOpen,
      effectiveOpen,
      focusOnOpen,
      hasFocusWithin: focusGuard.hasFocusWithin,
      onOpenChange,
      onOpenChangeComplete,
    }
  }, [
    barId,
    effectiveOpen,
    focusGuard.hasFocusWithin,
    focusOnOpen,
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
  const pendingIntentTokenRef = useRef(0)
  const pendingIntentCleanupTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null)
  const pendingOpenCompleteRef = useRef<boolean | null>(null)
  const contentMountCountRef = useRef(0)

  const clearPendingIntentCleanupTimer = useCallback(() => {
    if (pendingIntentCleanupTimerRef.current !== null) {
      clearTimeout(pendingIntentCleanupTimerRef.current)
      pendingIntentCleanupTimerRef.current = null
    }
  }, [])

  const requestOpenChange = useCallback(
    (nextOpen: boolean, params: RequestOpenChangeParams): boolean => {
      const current = liveRef.current
      if (!current.toggleable || nextOpen === current.rawOpen) {
        return false
      }

      const focusWasInside = !nextOpen
        ? isFocusInsideBar(
            navbarElementRef.current,
            accessoryElementsRef.current,
            current.hasFocusWithin,
          )
        : false

      const details = createNavbarOpenChangeEventDetails(
        params.reason,
        params.event,
        params.trigger,
      )
      current.onOpenChange?.(nextOpen, details)
      if (details.isCanceled) {
        return false
      }

      pendingIntentTokenRef.current += 1
      const intentToken = pendingIntentTokenRef.current
      clearPendingIntentCleanupTimer()

      if (nextOpen) {
        const previousTrigger =
          pendingOpenFocusRef.current !== null
            ? pendingOpenFocusRef.current.previousTrigger
            : lastTriggerRef.current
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

      if (current.isControlled) {
        pendingIntentCleanupTimerRef.current = setTimeout(() => {
          pendingIntentCleanupTimerRef.current = null
          if (pendingIntentTokenRef.current !== intentToken) {
            return
          }
          if (pendingOpenFocusRef.current !== null) {
            lastTriggerRef.current = pendingOpenFocusRef.current.previousTrigger
          }
          pendingOpenFocusRef.current = null
          pendingCloseRestoreRef.current = false
        }, 0)
      } else {
        liveRef.current = { ...current, rawOpen: nextOpen }
        setUncontrolledOpen(nextOpen)
      }
      return true
    },
    [accessoryElementsRef, clearPendingIntentCleanupTimer, navbarElementRef],
  )

  const openAction = useCallback(
    (trigger?: HTMLElement | null) => {
      requestOpenChange(true, {
        reason: "imperative-action",
        trigger,
        modality: "mouse",
      })
    },
    [requestOpenChange],
  )

  const closeAction = useCallback(
    (options?: NavbarCloseOptions) => {
      requestOpenChange(false, {
        reason: "imperative-action",
        restoreFocusOverride: options?.restoreFocus ?? false,
      })
    },
    [requestOpenChange],
  )

  const toggleAction = useCallback(
    (trigger?: HTMLElement | null) => {
      if (liveRef.current.rawOpen) {
        requestOpenChange(false, {
          reason: "imperative-action",
          restoreFocusOverride: false,
        })
      } else {
        requestOpenChange(true, {
          reason: "imperative-action",
          trigger,
          modality: "mouse",
        })
      }
    },
    [requestOpenChange],
  )

  const setOpenAction = useCallback(
    (next: boolean) => {
      requestOpenChange(next, {
        reason: "imperative-action",
        modality: "mouse",
        restoreFocusOverride: next ? undefined : false,
      })
    },
    [requestOpenChange],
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

  const bridge = useMemo<NavbarHandleRootBridge>(
    () => ({
      getState: () => ({
        open: liveRef.current.effectiveOpen,
        toggleable: liveRef.current.toggleable,
        barId: liveRef.current.barId,
      }),
      open: (
        trigger,
        reason = "imperative-action",
        event,
        modality = "mouse",
      ) => {
        requestOpenChange(true, { reason, event, trigger, modality })
      },
      close: (options, reason = "imperative-action", event) => {
        requestOpenChange(false, {
          reason,
          event,
          restoreFocusOverride:
            reason === "imperative-action"
              ? (options?.restoreFocus ?? false)
              : options?.restoreFocus,
        })
      },
      toggle: (
        trigger,
        reason = "imperative-action",
        event,
        modality = "mouse",
      ) => {
        const next = !liveRef.current.rawOpen
        requestOpenChange(next, {
          reason,
          event,
          trigger,
          modality,
          restoreFocusOverride:
            !next && reason === "imperative-action" ? false : undefined,
        })
      },
      reveal: revealAction,
      expand: revealAction,
      minimize: retractAction,
    }),
    [requestOpenChange, retractAction, revealAction],
  )

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    return handle.attachRoot(bridge)
  }, [bridge, handle])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    handle.syncBridgeState(bridge, {
      open: effectiveOpen,
      toggleable,
      barId,
    })
  }, [barId, bridge, effectiveOpen, handle, toggleable])

  // Opt-in shortcut toggling via shared `keyboard-shortcut-store`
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
      if (retractionLocked || isChildOverlayLocked()) {
        return
      }
      if (isEscapeEditableEventTarget(event.target)) {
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

  // Clean up any scheduled controlled pending-intent timer on unmount
  useEffect(() => {
    return () => {
      clearPendingIntentCleanupTimer()
    }
  }, [clearPendingIntentCleanupTimer])

  const hasMountedOpenEffectRef = useRef(false)
  const prevCommittedOpenRef = useRef(effectiveOpen)

  useIsomorphicLayoutEffect(() => {
    if (!hasMountedOpenEffectRef.current) {
      hasMountedOpenEffectRef.current = true
      prevCommittedOpenRef.current = effectiveOpen
      return
    }
    if (prevCommittedOpenRef.current === effectiveOpen) {
      return
    }
    const wasOpen = prevCommittedOpenRef.current
    prevCommittedOpenRef.current = effectiveOpen
    pendingIntentTokenRef.current += 1
    clearPendingIntentCleanupTimer()

    if (!toggleable) {
      pendingOpenFocusRef.current = null
      pendingCloseRestoreRef.current = false
      pendingOpenCompleteRef.current = null
      return
    }

    pendingOpenCompleteRef.current = effectiveOpen

    if (!wasOpen && effectiveOpen) {
      revealAction()
      const openIntent = pendingOpenFocusRef.current
      pendingOpenFocusRef.current = null
      pendingCloseRestoreRef.current = false
      const modality: BarOpenInteractionModality =
        openIntent?.modality ?? "mouse"
      const focused = focusNavbarOnOpen(
        navbarElementRef.current,
        liveRef.current.focusOnOpen,
        modality,
      )
      if (
        modality === "keyboard" &&
        focused !== null &&
        navbarElementRef.current?.contains(focused)
      ) {
        focusGuard.markKeyboardFocusWithin()
      }
      return
    }

    if (wasOpen && !effectiveOpen) {
      const shouldRestore = pendingCloseRestoreRef.current
      pendingCloseRestoreRef.current = false
      pendingOpenFocusRef.current = null
      focusGuard.clearFocusWithin()
      if (shouldRestore) {
        restoreFocusToTrigger(lastTriggerRef.current)
      }
    }
  }, [
    clearPendingIntentCleanupTimer,
    effectiveOpen,
    focusGuard,
    navbarElementRef,
    revealAction,
    toggleable,
  ])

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

  const flushOpenCompleteIfUnchanged = useCallback(
    (currentEffectiveOpen: boolean, hiddenDidNotTransition: boolean) => {
      if (
        pendingOpenCompleteRef.current === currentEffectiveOpen &&
        (contentMountCountRef.current === 0 || hiddenDidNotTransition)
      ) {
        pendingOpenCompleteRef.current = null
        liveRef.current.onOpenChangeComplete?.(currentEffectiveOpen)
      }
    },
    [],
  )

  return {
    effectiveOpen,
    reopenedInRender,
    openAction,
    closeAction,
    toggleAction,
    setOpenAction,
    dispatchTriggerPress,
    dispatchClosePress,
    registerContentMount,
    notifyContentHidingSettled,
    flushOpenCompleteIfUnchanged,
  }
}

export function useNavbarOpenCompleteFallback(
  effectiveOpen: boolean,
  effectivelyHidden: boolean,
  flushOpenCompleteIfUnchanged: (
    effectiveOpen: boolean,
    hiddenDidNotTransition: boolean,
  ) => void,
): void {
  const prevEffectivelyHiddenRef = useRef(effectivelyHidden)
  useEffect(() => {
    const hiddenDidNotTransition =
      prevEffectivelyHiddenRef.current === effectivelyHidden
    prevEffectivelyHiddenRef.current = effectivelyHidden
    flushOpenCompleteIfUnchanged(effectiveOpen, hiddenDidNotTransition)
  }, [effectiveOpen, effectivelyHidden, flushOpenCompleteIfUnchanged])
}

type EditableFocusScope = "none" | "internal" | "external"

function resolveEditableFocusScope(
  candidate: Element | null,
  navbarEl: HTMLElement | null,
  accessoryEls: ReadonlySet<HTMLElement>,
): EditableFocusScope {
  if (!isVirtualKeyboardEditableTarget(candidate) || candidate === null) {
    return "none"
  }
  if (navbarEl !== null && navbarEl.contains(candidate)) {
    return "internal"
  }
  for (const accEl of accessoryEls) {
    if (accEl.contains(candidate)) {
      return "internal"
    }
  }
  return "external"
}

export interface UseBarKeyboardBehaviorOptions {
  readonly keyboardBehavior: BarKeyboardBehavior
  readonly navbarElementRef: BarFocusGuardElementRef
  readonly accessoryElementsRef: { readonly current: ReadonlySet<HTMLElement> }
}

/**
 * Coordinates `useVirtualKeyboard` with editable-focus scope on bottom bars:
 * - `"none"`: zero `visualViewport` listeners.
 * - `"lift"`: passive zero-re-render `--navbar-keyboard-inset` + `data-keyboard-open`.
 * - `"hide"`: hides only when an external editable control is focused while the
 *   OSK is open; focusing an internal input inside `Navbar` or `NavbarAccessory`
 *   keeps the bar visible and temporarily tracks passively in `"lift"` mode.
 */
export function useBarKeyboardBehavior({
  keyboardBehavior,
  navbarElementRef,
  accessoryElementsRef,
}: UseBarKeyboardBehaviorOptions): boolean {
  const [editableFocusScope, setEditableFocusScope] =
    useState<EditableFocusScope>("none")

  useEffect(() => {
    if (keyboardBehavior !== "hide" || typeof document === "undefined") {
      return
    }
    let cancelled = false
    const syncScope = (candidate: Element | null) => {
      if (cancelled) {
        return
      }
      const next = resolveEditableFocusScope(
        candidate,
        navbarElementRef.current,
        accessoryElementsRef.current,
      )
      setEditableFocusScope((prev) => (prev === next ? prev : next))
    }
    queueMicrotask(() => syncScope(document.activeElement))
    const handleFocusIn = (event: globalThis.FocusEvent) => {
      syncScope(
        event.target instanceof Element ? event.target : document.activeElement,
      )
    }
    const handleFocusOut = (event: globalThis.FocusEvent) => {
      if (event.relatedTarget instanceof Element) {
        syncScope(event.relatedTarget)
        return
      }
      queueMicrotask(() => syncScope(document.activeElement))
    }
    document.addEventListener("focusin", handleFocusIn, true)
    document.addEventListener("focusout", handleFocusOut, true)
    return () => {
      cancelled = true
      document.removeEventListener("focusin", handleFocusIn, true)
      document.removeEventListener("focusout", handleFocusOut, true)
    }
  }, [accessoryElementsRef, keyboardBehavior, navbarElementRef])

  const activeFocusScope: EditableFocusScope =
    keyboardBehavior === "hide" ? editableFocusScope : "none"
  const virtualKeyboard = useVirtualKeyboard({
    enabled: keyboardBehavior !== "none",
    targetRef: navbarElementRef,
    cssVarName: "--navbar-keyboard-inset",
    writeCssVar:
      keyboardBehavior === "lift" ||
      (keyboardBehavior === "hide" && activeFocusScope === "internal"),
    subscribeKeyboardOpen: keyboardBehavior === "hide",
  })

  return (
    keyboardBehavior === "hide" &&
    virtualKeyboard.keyboardOpen &&
    activeFocusScope === "external"
  )
}
