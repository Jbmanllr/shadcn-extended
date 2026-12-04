"use client"

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import {
  focusNavbarOnOpen,
  isEditableFocusTarget,
  isFocusInsideBar,
  restoreFocusToTrigger,
  type BarFocusGuardElementRef,
  type BarFocusOnOpen,
  type UseBarFocusGuardReturn,
} from "@/hooks/use-bar-focus-guard"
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

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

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
