"use client"

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
} from "react"

import {
  compileBarTable,
  getBarEdgeOffsetToken,
  resolveBarSafeArea,
  resolveBarVisualAxes,
  type BarKeyboardBehavior,
  type UntypedBarAxisConfigInput,
} from "@/lib/bar-axis-engine"
import {
  createBarRetractionLockController,
  type BarPositionMethod,
  type BarRetractionLockController,
} from "@/lib/bar-retraction-lock-context"
import {
  addCssOffsetValues,
  focusBarOnOpen,
  getScrollSignature,
  isElementInsideBar,
  isFocusInsideBar,
  resolveActiveBarScrollMode,
  resolveBarEffectiveRetract,
  resolveBarVisibilityState,
  resolveMinimizeScrollConfig,
  restoreFocusToTrigger,
  shouldLockFocusTarget,
  syncElementScrollPadding,
  syncElementScrollportHeight,
  type BarActions,
  type BarDisclosureSnapshot,
  type BarEditableFocusScope,
  type BarFocusOnOpen,
  type BarLayoutSnapshot,
  type BarNavStateSnapshot,
  type BarRuntimeConfigOptions,
  type BarScrollCssVarsOption,
  type BarScrollSnapshot,
} from "@/lib/bar-runtime-dom"
import {
  isEditableEventTarget as isShortcutEditableEventTarget,
  useCommandShortcut,
} from "@/lib/keyboard-shortcut-store"
import {
  attachNavbarHandleRoot,
  createNavbarOpenChangeEventDetails,
  syncNavbarHandleBridgeState,
  type BarOpenInteractionModality,
  type NavbarCloseOptions,
  type NavbarHandleRootBridge,
  type NavbarOpenChangeReason,
} from "@/lib/navbar-handle"
import {
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
} from "@/lib/react-utils"
import type { EdgeDirection } from "@/lib/responsive-config"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import { isDevEnvironment, warnDevOnce } from "@/lib/responsive-engine"
import { useCompiledBreakpointValue } from "@/hooks/use-responsive-surface"
import {
  isWindowScrollContainer,
  resolveScrollContainer,
  useScrollState,
  type ScrollContainerInput,
  type ScrollCssVarsConfig,
  type ScrollRetractConfig,
} from "@/hooks/use-scroll-state"
import {
  isVirtualKeyboardEditableTarget,
  useVirtualKeyboard,
} from "@/hooks/use-virtual-keyboard"

export type {
  BarActions,
  BarDisclosureSnapshot,
  BarFocusOnOpen,
  BarLayoutSnapshot,
  BarNavStateSnapshot,
  BarRuntimeConfigOptions,
  BarScrollCssVarsOption,
  BarScrollSnapshot,
}

export interface BarRuntimeHandlers {
  readonly onPointerDownCapture: () => void
  readonly onKeyDownCapture: () => void
  readonly onFocus: (event: FocusEvent<HTMLElement>) => void
  readonly onBlur: (event: FocusEvent<HTMLElement>) => void
}

export interface UseBarRuntimeOptions
  extends UntypedBarAxisConfigInput, BarRuntimeConfigOptions {
  readonly id?: string | undefined
  readonly parentOffsets?: Readonly<Record<EdgeDirection, string>> | undefined
}

export interface BarRuntimeInternals {
  readonly tierUsesGlass: boolean
  readonly trackHeight: string
  readonly parentSameEdgeOffset: string | undefined
  readonly parentTopOffset: string | undefined
  readonly defaultBarId: string
  readonly barLockController: BarRetractionLockController
  readonly focusGuard: BarRuntimeHandlers
  readonly setNavbarElement: (element: HTMLElement | null) => void
  readonly registerAccessoryElement: (element: HTMLElement) => () => void
  readonly registerLandmarkMount: () => () => void
  readonly registerContentMount: () => () => void
  readonly notifyContentHidingSettled: (settledHidden: boolean) => void
  readonly registerBarId: (id: string) => () => void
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

export interface UseBarRuntimeReturn {
  readonly layout: BarLayoutSnapshot
  readonly disclosure: BarDisclosureSnapshot
  readonly disclosureRuntime: BarDisclosureRuntime
  readonly actions: BarActions
  readonly scroll: BarScrollSnapshot<string, string>
  readonly navState: BarNavStateSnapshot
  readonly runtime: BarRuntimeInternals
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

function resolveCustomScrollContainerElement(
  container: ScrollContainerInput,
): HTMLElement | null {
  const resolved = resolveScrollContainer(container)
  if (resolved === null || isWindowScrollContainer(resolved)) {
    return null
  }
  return resolved
}

function resolveEditableFocusScope(
  candidate: Element | null,
  navbarEl: HTMLElement | null,
  accessoryEls: ReadonlySet<HTMLElement>,
): BarEditableFocusScope {
  if (!isVirtualKeyboardEditableTarget(candidate) || candidate === null) {
    return "none"
  }
  return isElementInsideBar(candidate, navbarEl, accessoryEls)
    ? "internal"
    : "external"
}

/**
 * Unified headless navigation bar runtime consolidating breakpoint axis
 * compilation, 4-edge safe-area & offset merging, keyboard-aware focus guard,
 * bottom-edge virtual-keyboard tracking (sharing a single capture `focusin`
 * listener), toggleable disclosure (`onOpenChange` veto ordering,
 * `onOpenChangeComplete`, `createNavbarHandle()` LIFO bridge, shortcuts, LIFO
 * `Escape`, `focusOnOpen`, voluntary trigger restoration), scroll tracking,
 * transient manual-reveal state, and ref-counted active-edge `scrollPadding`.
 */
export function useBarRuntime({
  edge,
  preset,
  behavior,
  flow,
  chrome,
  fill,
  border,
  shadow,
  edgeOffset,
  density,
  itemDisplay,
  visibility,
  railMode,
  scrollBehavior,
  keyboardBehavior,
  landmark = "navigation",
  container,
  scrollThreshold,
  thresholds,
  landmarks,
  trackDirection,
  directionDeadband,
  retract,
  minimize,
  retractionLocked = false,
  range,
  scrollCssVars,
  onScrollProgress,
  safeArea: safeAreaProp,
  syncDocumentScrollPadding = true,
  handle,
  open: openProp,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  shortcut,
  closeOnEscape = true,
  focusOnOpen = "auto",
  id: idProp,
  parentOffsets,
}: UseBarRuntimeOptions): UseBarRuntimeReturn {
  const responsiveConfig = useResponsiveConfig()
  const reactId = useId()
  const [registeredBarId, setRegisteredBarId] = useState<string | null>(null)
  const explicitProviderId =
    idProp !== undefined && idProp.length > 0 ? idProp : undefined
  const defaultBarId = explicitProviderId ?? `navbar-${reactId}`
  const barId = registeredBarId ?? defaultBarId
  const registerBarId = useCallback((explicitId: string) => {
    setRegisteredBarId(explicitId)
    return () => {
      setRegisteredBarId((prev) => (prev === explicitId ? null : prev))
    }
  }, [])

  const compiledTable = useMemo(
    () =>
      compileBarTable(
        {
          edge,
          preset,
          behavior,
          flow,
          chrome,
          fill,
          border,
          shadow,
          edgeOffset,
          density,
          itemDisplay,
          visibility,
          railMode,
          scrollBehavior,
          keyboardBehavior,
        },
        responsiveConfig,
      ),
    [
      behavior,
      border,
      chrome,
      density,
      edge,
      edgeOffset,
      fill,
      flow,
      itemDisplay,
      keyboardBehavior,
      preset,
      railMode,
      responsiveConfig,
      scrollBehavior,
      shadow,
      visibility,
    ],
  )

  const tier = useCompiledBreakpointValue(compiledTable)
  const isWindowContainer = isWindowScrollContainer(container)
  const isCustomScrollContainer = !isWindowContainer
  const safeArea = useMemo(
    () => resolveBarSafeArea(safeAreaProp, isWindowContainer, parentOffsets),
    [isWindowContainer, parentOffsets, safeAreaProp],
  )

  const [baseLockController] = useState(() =>
    createBarRetractionLockController(),
  )
  const contextLocked = useSyncExternalStore(
    baseLockController.subscribe,
    baseLockController.getSnapshot,
    baseLockController.getServerSnapshot,
  )

  const navbarElementRef = useRef<HTMLElement | null>(null)
  const [accessoryElements] = useState(() => new Set<HTMLElement>())
  const accessoryElementsRef = useRef<Set<HTMLElement>>(accessoryElements)
  const registerAccessoryElement = useCallback(
    (element: HTMLElement) => {
      accessoryElements.add(element)
      return () => {
        accessoryElements.delete(element)
      }
    },
    [accessoryElements],
  )

  // Focus guard state & pointer-origin tracking (internal mutators stay private).
  const [hasFocusWithin, setHasFocusWithinState] = useState(false)
  const pointerOriginRef = useRef(false)
  const removePointerListenersRef = useRef<(() => void) | null>(null)

  const disarmPointerOrigin = useCallback(() => {
    pointerOriginRef.current = false
    if (removePointerListenersRef.current !== null) {
      removePointerListenersRef.current()
      removePointerListenersRef.current = null
    }
  }, [])

  useEffect(() => disarmPointerOrigin, [disarmPointerOrigin])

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

  const scrollportConfigRef = useRef({
    isCustomScrollContainer,
    container,
  })
  useIsomorphicLayoutEffect(() => {
    scrollportConfigRef.current = {
      isCustomScrollContainer,
      container,
    }
  }, [container, isCustomScrollContainer])

  const scrollportSyncRef = useRef<{
    navEl: HTMLElement | null
    containerEl: HTMLElement | null
    cleanup: (() => void) | null
    microtaskScheduled: boolean
    unmounted: boolean
  }>({
    navEl: null,
    containerEl: null,
    cleanup: null,
    microtaskScheduled: false,
    unmounted: false,
  })

  const reconcileScrollportSync = useCallback(() => {
    const navEl = navbarElementRef.current
    const { isCustomScrollContainer: isCustom, container: containerInput } =
      scrollportConfigRef.current
    const containerEl =
      isCustom && navEl !== null
        ? resolveCustomScrollContainerElement(containerInput)
        : null
    const current = scrollportSyncRef.current
    if (current.navEl === navEl && current.containerEl === containerEl) {
      return
    }
    if (current.cleanup !== null) {
      current.cleanup()
      current.cleanup = null
    }
    current.navEl = navEl
    current.containerEl = containerEl
    if (navEl === null || containerEl === null) {
      return
    }
    current.cleanup = syncElementScrollportHeight(navEl, containerEl)
  }, [])

  // Sync `--navbar-scrollport-height` on custom scroll containers (supports late ref attachment).
  useEffect(() => {
    reconcileScrollportSync()
  })

  useEffect(() => {
    const sync = scrollportSyncRef.current
    sync.unmounted = false
    return () => {
      sync.unmounted = true
      if (sync.cleanup !== null) {
        sync.cleanup()
        sync.cleanup = null
        sync.navEl = null
        sync.containerEl = null
      }
    }
  }, [])

  const setNavbarElement = useCallback(
    (element: HTMLElement | null) => {
      navbarElementRef.current = element
      const sync = scrollportSyncRef.current
      if (element !== sync.navEl && !sync.microtaskScheduled) {
        sync.microtaskScheduled = true
        queueMicrotask(() => {
          sync.microtaskScheduled = false
          if (!sync.unmounted && navbarElementRef.current !== sync.navEl) {
            reconcileScrollportSync()
          }
        })
      }
    },
    [reconcileScrollportSync],
  )

  const focusGuardHandlers = useMemo<BarRuntimeHandlers>(
    () => ({
      onPointerDownCapture: () => {
        pointerOriginRef.current = true
        if (
          typeof window !== "undefined" &&
          removePointerListenersRef.current === null
        ) {
          const handlePointerEnd = () => {
            queueMicrotask(disarmPointerOrigin)
          }
          window.addEventListener("keydown", disarmPointerOrigin, {
            capture: true,
            once: true,
          })
          window.addEventListener("pointerup", handlePointerEnd, {
            capture: true,
            once: true,
          })
          window.addEventListener("pointercancel", handlePointerEnd, {
            capture: true,
            once: true,
          })
          removePointerListenersRef.current = () => {
            window.removeEventListener("keydown", disarmPointerOrigin, true)
            window.removeEventListener("pointerup", handlePointerEnd, true)
            window.removeEventListener("pointercancel", handlePointerEnd, true)
          }
        }
      },
      onKeyDownCapture: disarmPointerOrigin,
      onFocus: (event: FocusEvent<HTMLElement>) => {
        const wasPointer = pointerOriginRef.current
        disarmPointerOrigin()
        setHasFocusWithin(shouldLockFocusTarget(event.target, wasPointer))
      },
      onBlur: (event: FocusEvent<HTMLElement>) => {
        const nextTarget = event.relatedTarget
        if (
          typeof Node === "undefined" ||
          !(nextTarget instanceof Node) ||
          !event.currentTarget.contains(nextTarget)
        ) {
          clearFocusWithin()
        }
      },
    }),
    [clearFocusWithin, disarmPointerOrigin, setHasFocusWithin],
  )

  // Bottom-edge virtual-keyboard tracking & editable-focus scope.
  const effectiveKeyboardBehavior: BarKeyboardBehavior =
    tier.edge === "bottom" ? tier.keyboardBehavior : "none"
  const [editableFocusScope, setEditableFocusScopeState] =
    useState<BarEditableFocusScope>("none")
  const setEditableFocusScope = useCallback((next: BarEditableFocusScope) => {
    setEditableFocusScopeState((prev) => (prev === next ? prev : next))
  }, [])

  const virtualKeyboard = useVirtualKeyboard({
    enabled: effectiveKeyboardBehavior !== "none",
    targetRef: navbarElementRef,
    cssVarName: "--navbar-keyboard-inset",
    writeCssVar:
      effectiveKeyboardBehavior === "lift" ||
      (effectiveKeyboardBehavior === "hide" &&
        editableFocusScope === "internal"),
    subscribeKeyboardOpen: effectiveKeyboardBehavior === "hide",
  })

  const trackEditableFocus =
    effectiveKeyboardBehavior === "hide" && virtualKeyboard.keyboardOpen

  // Clear stale editable focus scope immediately when leaving `hide` + open OSK
  // without coupling the reset to `hasFocusWithin` effect cleanups.
  if (!trackEditableFocus && editableFocusScope !== "none") {
    setEditableFocusScopeState("none")
  }
  const activeEditableFocusScope: BarEditableFocusScope = trackEditableFocus
    ? editableFocusScope
    : "none"
  const keyboardHidden =
    trackEditableFocus && activeEditableFocusScope === "external"

  // Single document capture `focusin` listener serving both focus-within
  // Retraction Lock and bottom-bar OSK editable-focus scope.
  useEffect(() => {
    if (typeof document === "undefined") {
      return
    }
    const containerEl = hasFocusWithin ? navbarElementRef.current : null
    const watchFocusWithin = containerEl !== null
    if (!watchFocusWithin && !trackEditableFocus) {
      return
    }

    let cancelled = false

    const syncFocusWithin = () => {
      if (cancelled || containerEl === null) {
        return
      }
      const active = document.activeElement
      if (active === null || !containerEl.contains(active)) {
        setHasFocusWithin(false)
      }
    }

    const syncEditableScope = (candidate: Element | null) => {
      if (cancelled || !trackEditableFocus) {
        return
      }
      const next = resolveEditableFocusScope(
        candidate,
        navbarElementRef.current,
        accessoryElementsRef.current,
      )
      setEditableFocusScope(next)
    }

    queueMicrotask(() => {
      if (watchFocusWithin) {
        syncFocusWithin()
      }
      if (trackEditableFocus) {
        syncEditableScope(document.activeElement)
      }
    })

    const handleFocusIn = (event: globalThis.FocusEvent) => {
      if (watchFocusWithin) {
        syncFocusWithin()
      }
      if (trackEditableFocus) {
        syncEditableScope(
          event.target instanceof Element
            ? event.target
            : document.activeElement,
        )
      }
    }
    document.addEventListener("focusin", handleFocusIn, true)

    const handleFocusOut = trackEditableFocus
      ? (event: globalThis.FocusEvent) => {
          if (event.relatedTarget instanceof Element) {
            syncEditableScope(event.relatedTarget)
            return
          }
          queueMicrotask(() => syncEditableScope(document.activeElement))
        }
      : null
    if (handleFocusOut !== null) {
      document.addEventListener("focusout", handleFocusOut, true)
    }

    const observer =
      watchFocusWithin && typeof MutationObserver === "function"
        ? new MutationObserver(() => {
            syncFocusWithin()
            if (trackEditableFocus) {
              syncEditableScope(document.activeElement)
            }
          })
        : null
    if (observer !== null && containerEl !== null) {
      observer.observe(containerEl, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["disabled", "inert"],
      })
    }

    return () => {
      cancelled = true
      document.removeEventListener("focusin", handleFocusIn, true)
      if (handleFocusOut !== null) {
        document.removeEventListener("focusout", handleFocusOut, true)
      }
      observer?.disconnect()
    }
  }, [
    hasFocusWithin,
    setEditableFocusScope,
    setHasFocusWithin,
    trackEditableFocus,
  ])

  const positionMethod: BarPositionMethod =
    tier.behavior === "static" ? "absolute" : "fixed"
  const insideNavigationLandmark = landmark === "navigation"

  const barLockController = useMemo<BarRetractionLockController>(
    () =>
      Object.freeze({
        ...baseLockController,
        positionMethod,
        popupSide: tier.popupSide,
        orientation: tier.orientation,
        insideNavigationLandmark,
      }),
    [
      baseLockController,
      insideNavigationLandmark,
      positionMethod,
      tier.orientation,
      tier.popupSide,
    ],
  )

  const effectiveLocked =
    Boolean(retractionLocked) || contextLocked || hasFocusWithin

  // Disclosure state computed before `useScrollState` so `effectiveRetract`
  // activates strictly while open.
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

  const toggleable = tier.behavior === "toggleable"
  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen ?? false,
  )
  const rawOpen = isControlled ? openProp : uncontrolledOpen
  const effectiveOpen = toggleable ? rawOpen : true

  const [revealState, setRevealState] = useState<{
    readonly prevOpen: boolean
    readonly active: boolean
    readonly signature: string
  }>(() => ({
    prevOpen: effectiveOpen,
    active: false,
    signature: "",
  }))
  const reopenedInRender = !revealState.prevOpen && effectiveOpen

  const effectiveCssVars = useMemo<ScrollCssVarsConfig | undefined>(() => {
    if (!scrollCssVars) {
      return undefined
    }
    if (scrollCssVars === true) {
      return {
        element: navbarElementRef,
        prefix: "navbar-scroll",
      }
    }
    return {
      element: scrollCssVars.element ?? navbarElementRef,
      prefix: scrollCssVars.prefix ?? "navbar-scroll",
      writeY: scrollCssVars.writeY,
      writeProgress: scrollCssVars.writeProgress,
    }
  }, [scrollCssVars])

  const effectiveMinimizeConfig = useMemo<ScrollRetractConfig>(
    () => resolveMinimizeScrollConfig(minimize),
    [minimize],
  )

  const effectiveRetract = resolveBarEffectiveRetract({
    behavior: tier.behavior,
    scrollBehavior: tier.scrollBehavior,
    effectiveOpen,
    retract,
    minimizeConfig: effectiveMinimizeConfig,
  })
  const hasDynamicRetractionOrMinimize =
    resolveActiveBarScrollMode(
      tier.behavior,
      tier.scrollBehavior,
      effectiveOpen,
    ) !== "none" || tier.tierUsesDirection
  const effectiveTrackDirection =
    Boolean(trackDirection) ||
    tier.tierUsesDirection ||
    ((revealState.active || reopenedInRender) && hasDynamicRetractionOrMinimize)

  const scrollSnapshot = useScrollState<string, string>({
    container,
    threshold: scrollThreshold,
    thresholds,
    landmarks,
    trackDirection: effectiveTrackDirection,
    directionDeadband,
    retract: effectiveRetract,
    locked: effectiveLocked,
    range,
    cssVars: effectiveCssVars,
    onProgress: onScrollProgress,
  })

  const scrollSignature = getScrollSignature(
    scrollSnapshot.scrolled,
    scrollSnapshot.direction,
    scrollSnapshot.activeLandmark,
    scrollSnapshot.passedLandmarks,
    scrollSnapshot.thresholds,
  )

  // Transient manual reveal override clears automatically on the next discrete
  // scroll, direction, threshold, or landmark transition and activates during
  // render on `open: false -> true` (avoiding synchronous nested-update commits).
  const openChangedInRender = revealState.prevOpen !== effectiveOpen
  const manualRevealActive = reopenedInRender
    ? true
    : revealState.active && revealState.signature !== scrollSignature
      ? false
      : revealState.active
  const nextRevealSignature =
    reopenedInRender ||
    (revealState.active && revealState.signature !== scrollSignature)
      ? scrollSignature
      : revealState.signature
  if (
    openChangedInRender ||
    manualRevealActive !== revealState.active ||
    nextRevealSignature !== revealState.signature
  ) {
    setRevealState({
      prevOpen: effectiveOpen,
      active: manualRevealActive,
      signature: nextRevealSignature,
    })
  }

  // Single unified live-state ref synchronized once after `useScrollState`
  // (eliminates circular `latestScrollRef` back-fills and keeps actions stable).
  const liveRef = useRef({
    barId,
    toggleable,
    isControlled,
    rawOpen,
    effectiveOpen,
    focusOnOpen,
    hasFocusWithin,
    onOpenChange,
    onOpenChangeComplete,
    scrollReveal: scrollSnapshot.reveal,
    scrollRetract: scrollSnapshot.retract,
    scrollSignature,
  })
  useIsomorphicLayoutEffect(() => {
    liveRef.current = {
      barId,
      toggleable,
      isControlled,
      rawOpen,
      effectiveOpen,
      focusOnOpen,
      hasFocusWithin,
      onOpenChange,
      onOpenChangeComplete,
      scrollReveal: scrollSnapshot.reveal,
      scrollRetract: scrollSnapshot.retract,
      scrollSignature,
    }
  }, [
    barId,
    effectiveOpen,
    focusOnOpen,
    hasFocusWithin,
    isControlled,
    onOpenChange,
    onOpenChangeComplete,
    rawOpen,
    scrollSignature,
    scrollSnapshot.retract,
    scrollSnapshot.reveal,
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
  const landmarkMountCountRef = useRef(0)
  const contentMountCountRef = useRef(0)

  const clearPendingIntentCleanup = useCallback(() => {
    cancelPendingIntentCleanupRef.current?.()
    cancelPendingIntentCleanupRef.current = null
  }, [])

  const revealAction = useCallback(() => {
    const current = liveRef.current
    current.scrollReveal()
    setRevealState((prev) =>
      prev.active && prev.signature === current.scrollSignature
        ? prev
        : { ...prev, active: true, signature: current.scrollSignature },
    )
  }, [])

  const retractAction = useCallback(() => {
    const current = liveRef.current
    setRevealState((prev) =>
      !prev.active && prev.signature === current.scrollSignature
        ? prev
        : { ...prev, active: false, signature: current.scrollSignature },
    )
    current.scrollRetract()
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

  const actions = useMemo<BarActions>(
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
      reveal: revealAction,
      retract: retractAction,
      expand: revealAction,
      minimize: retractAction,
    }),
    [requestOpenChange, retractAction, revealAction],
  )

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
      reveal: revealAction,
      minimize: retractAction,
      dispatchTriggerPress,
      dispatchClosePress,
    }),
    [
      actions,
      dispatchClosePress,
      dispatchTriggerPress,
      retractAction,
      revealAction,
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
      if (Boolean(retractionLocked) || baseLockController.isLocked()) {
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

    if (!toggleable || !wasToggleable) {
      pendingOpenFocusRef.current = null
      pendingCloseRestoreRef.current = false
      pendingOpenCompleteRef.current = null
      if (wasOpen && !effectiveOpen) {
        clearFocusWithin()
      }
      return
    }

    pendingOpenCompleteRef.current = effectiveOpen

    if (!wasOpen && effectiveOpen) {
      liveRef.current.scrollReveal()
      const openIntent = pendingOpenFocusRef.current
      pendingOpenFocusRef.current = null
      pendingCloseRestoreRef.current = false
      const modality: BarOpenInteractionModality =
        openIntent?.modality ?? "mouse"
      const focused = focusBarOnOpen(
        navbarElementRef.current,
        liveRef.current.focusOnOpen,
        modality,
      )
      if (
        modality === "keyboard" &&
        focused !== null &&
        navbarElementRef.current?.contains(focused)
      ) {
        markKeyboardFocusWithin()
      }
      return
    }

    if (wasOpen && !effectiveOpen) {
      const shouldRestore = pendingCloseRestoreRef.current
      pendingCloseRestoreRef.current = false
      pendingOpenFocusRef.current = null
      clearFocusWithin()
      if (shouldRestore) {
        restoreFocusToTrigger(lastTriggerRef.current)
      }
    }
  }, [
    clearFocusWithin,
    clearPendingIntentCleanup,
    effectiveOpen,
    markKeyboardFocusWithin,
    toggleable,
  ])

  const notifyContentHidingSettled = useCallback((settledHidden: boolean) => {
    const expectedOpen = !settledHidden
    if (pendingOpenCompleteRef.current === expectedOpen) {
      pendingOpenCompleteRef.current = null
      liveRef.current.onOpenChangeComplete?.(expectedOpen)
    }
  }, [])

  const registerLandmarkMount = useCallback(() => {
    landmarkMountCountRef.current += 1
    reconcileScrollportSync()
    let released = false
    return () => {
      if (released) {
        return
      }
      released = true
      landmarkMountCountRef.current = Math.max(
        0,
        landmarkMountCountRef.current - 1,
      )
      if (landmarkMountCountRef.current === 0) {
        clearFocusWithin()
      }
      reconcileScrollportSync()
    }
  }, [clearFocusWithin, reconcileScrollportSync])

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

  const visualAxes = useMemo(
    () =>
      resolveBarVisualAxes(tier, {
        scrolled: scrollSnapshot.scrolled,
        direction: scrollSnapshot.direction,
        thresholds: scrollSnapshot.thresholds,
        passedLandmarks: scrollSnapshot.passedLandmarks,
      }),
    [
      tier,
      scrollSnapshot.scrolled,
      scrollSnapshot.direction,
      scrollSnapshot.thresholds,
      scrollSnapshot.passedLandmarks,
    ],
  )

  const {
    retracted,
    hidden: effectivelyHidden,
    minimized,
  } = resolveBarVisibilityState({
    edge: tier.edge,
    behavior: tier.behavior,
    scrollBehavior: tier.scrollBehavior,
    effectiveOpen,
    visibility: visualAxes.visibility,
    scrollRetracted: scrollSnapshot.retracted,
    manualRevealActive,
    effectiveLocked,
    keyboardHidden,
  })

  // Flush `onOpenChangeComplete` when no `<NavbarContent>` is mounted or when
  // `effectivelyHidden` did not transition (e.g., hidden by OSK or retraction).
  const prevEffectivelyHiddenRef = useRef(effectivelyHidden)
  useEffect(() => {
    const hiddenDidNotTransition =
      prevEffectivelyHiddenRef.current === effectivelyHidden
    prevEffectivelyHiddenRef.current = effectivelyHidden
    if (
      pendingOpenCompleteRef.current === effectiveOpen &&
      (contentMountCountRef.current === 0 || hiddenDidNotTransition)
    ) {
      pendingOpenCompleteRef.current = null
      liveRef.current.onOpenChangeComplete?.(effectiveOpen)
    }
  }, [effectiveOpen, effectivelyHidden])

  const ownEdgeOffset = getBarEdgeOffsetToken({
    edge: tier.edge,
    behavior: tier.behavior,
    open: effectiveOpen,
    trackDensity: tier.trackDensity,
    railMode: tier.railMode,
    maxScrollEdgeOffset: tier.maxScrollEdgeOffset,
    safeArea: safeArea[tier.edge],
  })

  const scrollPaddingSyncRef = useRef<{
    element: HTMLElement | null
    edge: EdgeDirection
    offset: string
    cleanup: (() => void) | null
  }>({
    element: null,
    edge: tier.edge,
    offset: "0px",
    cleanup: null,
  })

  // Sync active-edge scroll-padding (handles late `container={ref}` attachment cleanly).
  useEffect(() => {
    const targetEl =
      ownEdgeOffset === "0px"
        ? null
        : isWindowContainer
          ? syncDocumentScrollPadding && typeof document !== "undefined"
            ? document.documentElement
            : null
          : (() => {
              const el = resolveCustomScrollContainerElement(container)
              return el !== null &&
                el.getAttribute("data-slot") !== "navbar-inset"
                ? el
                : null
            })()

    const current = scrollPaddingSyncRef.current
    if (
      current.element === targetEl &&
      current.edge === tier.edge &&
      current.offset === ownEdgeOffset
    ) {
      return
    }
    if (current.cleanup !== null) {
      current.cleanup()
      current.cleanup = null
    }
    current.element = targetEl
    current.edge = tier.edge
    current.offset = ownEdgeOffset
    if (targetEl !== null) {
      current.cleanup = syncElementScrollPadding(
        targetEl,
        tier.edge,
        ownEdgeOffset,
      )
    }
  })

  useEffect(() => {
    const sync = scrollPaddingSyncRef.current
    return () => {
      if (sync.cleanup !== null) {
        sync.cleanup()
        sync.cleanup = null
        sync.element = null
      }
    }
  }, [])

  const mergedOffsets = useMemo<Readonly<Record<EdgeDirection, string>>>(() => {
    const base: Record<EdgeDirection, string> = {
      top: parentOffsets?.top ?? "0px",
      bottom: parentOffsets?.bottom ?? "0px",
      left: parentOffsets?.left ?? "0px",
      right: parentOffsets?.right ?? "0px",
    }
    base[tier.edge] = addCssOffsetValues(base[tier.edge], ownEdgeOffset)
    return Object.freeze(base)
  }, [parentOffsets, tier.edge, ownEdgeOffset])

  const parentSameEdgeOffset =
    parentOffsets !== undefined && parentOffsets[tier.edge] !== "0px"
      ? parentOffsets[tier.edge]
      : undefined

  const parentTopOffset =
    parentOffsets !== undefined && parentOffsets.top !== "0px"
      ? parentOffsets.top
      : undefined

  const layout = useMemo<BarLayoutSnapshot>(
    () =>
      Object.freeze({
        edge: tier.edge,
        orientation: tier.orientation,
        popupSide: tier.popupSide,
        behavior: tier.behavior,
        flow: tier.flow,
        keyboardBehavior: tier.keyboardBehavior,
        landmark,
        railMode: tier.railMode,
        isCustomScrollContainer,
        safeArea,
        barId,
        offsets: mergedOffsets,
      }),
    [
      barId,
      isCustomScrollContainer,
      landmark,
      mergedOffsets,
      safeArea,
      tier.behavior,
      tier.edge,
      tier.flow,
      tier.keyboardBehavior,
      tier.orientation,
      tier.popupSide,
      tier.railMode,
    ],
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

  const scroll = useMemo<BarScrollSnapshot<string, string>>(
    () =>
      Object.freeze({
        preset: tier.preset,
        scrolled: scrollSnapshot.scrolled,
        retracted,
        minimized,
        hidden: effectivelyHidden,
        locked: effectiveLocked,
        direction: scrollSnapshot.direction,
        thresholds: scrollSnapshot.thresholds,
        landmarks: scrollSnapshot.landmarks,
        passedLandmarks: scrollSnapshot.passedLandmarks,
        activeLandmark: scrollSnapshot.activeLandmark,
        chrome: visualAxes.chrome,
        fill: visualAxes.fill,
        border: visualAxes.border,
        shadow: visualAxes.shadow,
        edgeOffset: visualAxes.edgeOffset,
        density: visualAxes.density,
        itemDisplay: visualAxes.itemDisplay,
        visibility: visualAxes.visibility,
      }),
    [
      effectiveLocked,
      effectivelyHidden,
      minimized,
      retracted,
      scrollSnapshot,
      tier.preset,
      visualAxes,
    ],
  )

  const navState = useMemo<BarNavStateSnapshot>(
    () =>
      Object.freeze({
        minimized,
        itemDisplay: visualAxes.itemDisplay,
      }),
    [minimized, visualAxes.itemDisplay],
  )

  const runtime = useMemo<BarRuntimeInternals>(
    () => ({
      tierUsesGlass: tier.tierUsesGlass,
      trackHeight: tier.trackHeight,
      parentSameEdgeOffset,
      parentTopOffset,
      defaultBarId,
      barLockController,
      focusGuard: focusGuardHandlers,
      setNavbarElement,
      registerAccessoryElement,
      registerLandmarkMount,
      registerContentMount,
      notifyContentHidingSettled,
      registerBarId,
    }),
    [
      barLockController,
      defaultBarId,
      focusGuardHandlers,
      notifyContentHidingSettled,
      parentSameEdgeOffset,
      parentTopOffset,
      registerAccessoryElement,
      registerBarId,
      registerContentMount,
      registerLandmarkMount,
      setNavbarElement,
      tier.tierUsesGlass,
      tier.trackHeight,
    ],
  )

  return {
    layout,
    disclosure,
    disclosureRuntime,
    actions,
    scroll,
    navState,
    runtime,
  }
}
