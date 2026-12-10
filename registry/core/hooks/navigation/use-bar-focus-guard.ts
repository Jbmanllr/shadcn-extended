"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
} from "react"

import { isEditableEventTarget } from "@/lib/dom-utils"
import type { BarOpenInteractionModality } from "@/lib/navbar-handle"

export type BarFocusOnOpen = "auto" | "first" | "container" | "none"

export interface BarFocusGuardElementRef {
  readonly current: HTMLElement | null
}

export interface BarFocusGuardHandlers {
  readonly onPointerDownCapture: () => void
  readonly onKeyDownCapture: () => void
  readonly onFocus: (event: FocusEvent<HTMLElement>) => void
  readonly onBlur: (event: FocusEvent<HTMLElement>) => void
  readonly clearFocusWithin: () => void
  readonly markKeyboardFocusWithin: () => void
}

interface UseBarFocusGuardReturn {
  readonly hasFocusWithin: boolean
  readonly handlers: BarFocusGuardHandlers
}

const BAR_FOCUS_EDITABLE_ARIA_ROLES: ReadonlySet<string> = new Set([
  "textbox",
  "combobox",
  "searchbox",
])

function isEditableFocusTarget(element: HTMLElement): boolean {
  return isEditableEventTarget(element, {
    ariaRoles: BAR_FOCUS_EDITABLE_ARIA_ROLES,
    walkAncestors: false,
  })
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

const FIELDSET_DISABLEABLE_TAGS: ReadonlySet<string> = new Set([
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
      // Fall back to explicit ancestor <fieldset disabled> walk.
    }
  }
  return isDisabledByAncestorFieldset(element)
}

function tryFocusElement(element: HTMLElement): boolean {
  element.focus({ preventScroll: true })
  const doc = element.ownerDocument
  if (doc == null || !("activeElement" in doc)) {
    return true
  }
  const root =
    typeof element.getRootNode === "function" ? element.getRootNode() : null
  const activeRoot =
    root !== null && typeof root === "object" && "activeElement" in root
      ? (root as Document | ShadowRoot)
      : doc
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

/**
 * Finds and focuses the first visible, enabled, non-inert tabbable descendant
 * inside `container` whose `.focus()` call actually lands `activeElement`.
 * When `skipEditable` is `true` (touch tap with `focusOnOpen="first"`), skips
 * editable controls so mobile browsers do not unexpectedly open the OSK.
 */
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
    return tryFocusElement(container) ? container : null
  }

  // "auto" (keyboard) or "first"
  const focusedCandidate = focusFirstTabbableInBar(container, {
    skipEditable: modality === "touch",
  })
  if (focusedCandidate !== null) {
    return focusedCandidate
  }
  return tryFocusElement(container) ? container : null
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

export function isElementInsideBar(
  element: Node | null,
  navbarEl: HTMLElement | null,
  accessoryEls: ReadonlySet<HTMLElement>,
): boolean {
  if (element === null) {
    return false
  }
  if (navbarEl !== null && navbarEl.contains(element)) {
    return true
  }
  for (const accEl of accessoryEls) {
    if (accEl.contains(element)) {
      return true
    }
  }
  return false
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
  return isElementInsideBar(document.activeElement, navbarEl, accessoryEls)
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
      const resetPointerOrigin = () => {
        pointerOriginRef.current = false
        if (disarmKeydownResetRef.current !== null) {
          disarmKeydownResetRef.current()
          disarmKeydownResetRef.current = null
        }
      }
      const handlePointerEnd = () => {
        queueMicrotask(resetPointerOrigin)
      }
      window.addEventListener("keydown", resetPointerOrigin, {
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
      disarmKeydownResetRef.current = () => {
        window.removeEventListener("keydown", resetPointerOrigin, true)
        window.removeEventListener("pointerup", handlePointerEnd, true)
        window.removeEventListener("pointercancel", handlePointerEnd, true)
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

  const handlers = useMemo<BarFocusGuardHandlers>(
    () => ({
      onPointerDownCapture,
      onKeyDownCapture,
      onFocus,
      onBlur,
      clearFocusWithin,
      markKeyboardFocusWithin,
    }),
    [
      clearFocusWithin,
      markKeyboardFocusWithin,
      onBlur,
      onFocus,
      onKeyDownCapture,
      onPointerDownCapture,
    ],
  )

  return { hasFocusWithin, handlers }
}
