import type { RefObject } from "react"

export type OverlaySurfaceFinalFocusInteractionType =
  "mouse" | "touch" | "pen" | "keyboard" | ""

export type OverlaySurfaceFinalFocus =
  | boolean
  | RefObject<HTMLElement | null>
  | ((
      closeType: OverlaySurfaceFinalFocusInteractionType,
    ) => boolean | HTMLElement | null | void)
  | undefined

export function isConnectedOverlayHTMLElement(
  target: unknown,
): target is HTMLElement {
  if (target === null || target === undefined || typeof target !== "object") {
    return false
  }
  if (!("isConnected" in target) || target.isConnected !== true) {
    return false
  }
  const ownerView =
    "ownerDocument" in target &&
    target.ownerDocument !== null &&
    typeof target.ownerDocument === "object"
      ? (target.ownerDocument as Document).defaultView
      : null
  if (
    ownerView?.HTMLElement !== undefined &&
    target instanceof ownerView.HTMLElement
  ) {
    return true
  }
  if (typeof HTMLElement !== "undefined") {
    return target instanceof HTMLElement
  }
  return "focus" in target && typeof target.focus === "function"
}

export function resolveOverlayFinalFocusTarget(
  userFinalFocus: OverlaySurfaceFinalFocus,
  fallbackElement: HTMLElement | null,
  interactionType: OverlaySurfaceFinalFocusInteractionType,
): HTMLElement | boolean {
  const connectedFallback = isConnectedOverlayHTMLElement(fallbackElement)
    ? fallbackElement
    : null
  if (userFinalFocus === false) {
    return false
  }
  if (userFinalFocus === true || userFinalFocus === undefined) {
    return connectedFallback ?? true
  }
  if (typeof userFinalFocus === "function") {
    const result = userFinalFocus(interactionType)
    if (result === false || result === undefined) {
      return false
    }
    if (result === true || result === null) {
      return connectedFallback ?? true
    }
    return isConnectedOverlayHTMLElement(result) ? result : false
  }
  return isConnectedOverlayHTMLElement(userFinalFocus.current)
    ? userFinalFocus.current
    : false
}

const focusAttributes = ["data-adaptive-focus", "name", "id"]
const scrollAttribute = "data-adaptive-scroll"

function textControl(
  node: HTMLElement,
): node is HTMLInputElement | HTMLTextAreaElement {
  return node.localName === "input" || node.localName === "textarea"
}

export function isEditableTrigger(node: HTMLElement) {
  return textControl(node) || node.isContentEditable
}

function captureSelection(node: HTMLElement) {
  if (
    !textControl(node) ||
    node.selectionStart === null ||
    node.selectionEnd === null
  )
    return null
  return [
    node.selectionStart,
    node.selectionEnd,
    node.selectionDirection ?? undefined,
  ] as const
}

function captureControl(node: HTMLElement) {
  const attribute = focusAttributes.find((key) => node.getAttribute(key))
  if (!attribute) return null
  return {
    attribute,
    key: node.getAttribute(attribute)!,
    selection: captureSelection(node),
  }
}

function regions(content: HTMLElement) {
  return content.querySelectorAll<HTMLElement>(`[${scrollAttribute}]`)
}

export function captureOverlayFocus(
  content: HTMLElement | null,
  previous: Element | null,
  trigger: HTMLElement | null,
) {
  if (!content) return null
  // A resize control outside a preview frame can take document focus
  // immediately before the media query changes.
  const doc = content.ownerDocument
  const active =
    !doc.hasFocus() && doc.activeElement === doc.body
      ? previous
      : doc.activeElement
  const control =
    isConnectedOverlayHTMLElement(active) &&
    (content.contains(active) ||
      (active === trigger && isEditableTrigger(active)))
      ? captureControl(active)
      : null
  const scroll = new Map<string, { top: number; left: number }>()
  for (const region of regions(content)) {
    scroll.set(region.getAttribute(scrollAttribute)!, {
      top: region.scrollTop,
      left: region.scrollLeft,
    })
  }
  return { control, scroll }
}

export function canReceiveFocus(node: unknown): node is HTMLElement {
  return (
    isConnectedOverlayHTMLElement(node) &&
    !node.matches?.(':disabled, [aria-disabled="true"]') &&
    !node.closest?.('[hidden], [inert], [aria-hidden="true"]') &&
    node.checkVisibility?.({ visibilityProperty: true }) !== false
  )
}

export function restoreOverlayFocus(
  content: HTMLElement,
  snapshot: NonNullable<ReturnType<typeof captureOverlayFocus>>,
  trigger: HTMLElement | null,
) {
  const { control, scroll } = snapshot
  for (const region of regions(content)) {
    const offset = scroll.get(region.getAttribute(scrollAttribute)!)
    if (!offset) continue
    // Native scroll bounds clamp the saved offsets to the new region.
    region.scrollTop = offset.top
    region.scrollLeft = offset.left
  }
  if (!control) return
  const { attribute, key, selection } = control
  const selector = `[${attribute}="${CSS.escape(key)}"]`
  const findTarget = () =>
    content.querySelector<HTMLElement>(selector) ??
    (trigger?.matches(selector) && isEditableTrigger(trigger) ? trigger : null)
  const target = findTarget()
  if (target) {
    focusControl(target, selection)
    return
  }
  // Collection items can mount in a layout update after the host ref attaches.
  // Let the host schedule its initial focus, then restore before paint unless
  // the user has already moved focus or closed the surface.
  const doc = content.ownerDocument
  const active = doc.activeElement
  doc.defaultView?.requestAnimationFrame(() => {
    if (content.isConnected && doc.activeElement === active)
      focusControl(findTarget(), selection)
  })
}

function focusControl(
  target: HTMLElement | null,
  selection: ReturnType<typeof captureSelection>,
) {
  if (!target || !canReceiveFocus(target)) return
  target.focus({ preventScroll: true })
  target.scrollIntoView({
    block: "nearest",
    inline: "nearest",
    behavior: "instant",
  })
  if (selection && textControl(target) && target.selectionStart !== null) {
    target.setSelectionRange(...selection)
  }
}
