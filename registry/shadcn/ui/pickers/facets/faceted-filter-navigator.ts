import type { RefObject } from "react"

import type { FacetedFilterVirtualScrollAlign } from "@/components/ui/shadcn-extended/faceted-filter-model"
import type { FacetHighlightDetails, FacetOption } from "@/lib/facet-items"
import { NOOP } from "@/lib/runtime-primitives"

const MAX_ACTIVE_INDEX_SYNC_FRAMES = 4
const DEFAULT_VIRTUAL_ITEM_HEIGHT = 32
const DEFAULT_VIRTUAL_PAGE_SIZE = 10
const TYPEAHEAD_RESET_MS = 500

interface FacetedFilterHighlightListenerMeta {
  readonly suppressAutoScroll?: boolean | undefined
}

interface FacetedFilterHighlightListener {
  (
    value: string | undefined,
    details: FacetHighlightDetails,
    meta?: FacetedFilterHighlightListenerMeta,
  ): void
}

interface FacetedFilterVirtualWindowSnapshot {
  readonly lastRenderedLeafIndex: number
  readonly leafCount: number
}

function findCyclicTypeaheadMatchIndex<T>(
  items: readonly T[],
  currentIndex: number,
  query: string,
  getLabel: (item: T) => string,
  startsWith: (label: string, query: string) => boolean,
): number {
  if (items.length === 0) {
    return -1
  }
  const startIndex =
    query.length === 1 && currentIndex >= 0
      ? (currentIndex + 1) % items.length
      : Math.max(0, currentIndex)

  for (let offset = 0; offset < items.length; offset += 1) {
    const candidateIndex = (startIndex + offset) % items.length
    const candidate = items[candidateIndex]
    if (candidate !== undefined && startsWith(getLabel(candidate), query)) {
      return candidateIndex
    }
  }
  return -1
}

function scrollElementWithinContainer(
  element: HTMLElement,
  container: HTMLElement,
  block: ScrollLogicalPosition = "nearest",
): void {
  const containerRect = container.getBoundingClientRect()
  const elementRect = element.getBoundingClientRect()
  const viewTop = containerRect.top + container.clientTop
  const viewBottom = viewTop + container.clientHeight

  if (block === "start") {
    container.scrollTop += elementRect.top - viewTop
    return
  }
  if (block === "end") {
    container.scrollTop += elementRect.bottom - viewBottom
    return
  }
  if (block === "center") {
    const elementCenter = elementRect.top + elementRect.height / 2
    const viewCenter = viewTop + container.clientHeight / 2
    container.scrollTop += elementCenter - viewCenter
    return
  }

  if (elementRect.top < viewTop) {
    container.scrollTop += elementRect.top - viewTop
  } else if (elementRect.bottom > viewBottom) {
    container.scrollTop += elementRect.bottom - viewBottom
  }
}

/**
 * Confines `scrollIntoView` calls on inline `<FacetedFilterItem>` options to the
 * filter's own scroll viewport so `@base-ui/react`'s initial selected-item sync
 * (and keyboard navigation inside bounded lists) never hijacks host `window.scrollY`.
 * Falls back to native ancestor scrolling only when focus is actively inside the
 * inline filter panel and the list viewport itself does not overflow.
 */
function attachInlineScrollIntoViewGuard(
  node: HTMLElement,
  getScrollElement: () => HTMLElement | null,
): () => void {
  if (typeof node.scrollIntoView !== "function") {
    return NOOP
  }

  const hadOwn = Object.hasOwn(node, "scrollIntoView")
  const originalScrollIntoView = node.scrollIntoView

  const scopedScrollIntoView: Element["scrollIntoView"] = (arg) => {
    const block: ScrollLogicalPosition =
      typeof arg === "object" && arg !== null
        ? (arg.block ?? "start")
        : arg === false
          ? "end"
          : "start"
    const scrollContainer = getScrollElement()
    if (
      scrollContainer !== null &&
      scrollContainer.scrollHeight > scrollContainer.clientHeight
    ) {
      scrollElementWithinContainer(node, scrollContainer, block)
      return
    }
    const panel = node.closest('[data-slot="faceted-filter-inline"]')
    const root = node.getRootNode()
    const activeEl =
      typeof ShadowRoot !== "undefined" && root instanceof ShadowRoot
        ? root.activeElement
        : node.ownerDocument.activeElement
    if (panel !== null && activeEl !== null && panel.contains(activeEl)) {
      originalScrollIntoView.call(node, arg)
    }
  }

  node.scrollIntoView = scopedScrollIntoView
  return () => {
    if (node.scrollIntoView !== scopedScrollIntoView) {
      return
    }
    if (hadOwn) {
      node.scrollIntoView = originalScrollIntoView
    } else {
      Reflect.deleteProperty(node, "scrollIntoView")
    }
  }
}

function scheduleFacetSyncFrames(
  attemptSync: () => boolean,
  deferToNextFrame = false,
): () => void {
  if (!deferToNextFrame && attemptSync()) {
    return NOOP
  }

  if (typeof requestAnimationFrame !== "function") {
    attemptSync()
    return NOOP
  }

  let cancelled = false
  let frameId: number | null = null
  let remainingFrames = MAX_ACTIVE_INDEX_SYNC_FRAMES

  const tick = () => {
    frameId = null
    if (cancelled) {
      return
    }
    if (attemptSync()) {
      return
    }
    remainingFrames -= 1
    if (remainingFrames > 0) {
      frameId = requestAnimationFrame(tick)
    }
  }

  frameId = requestAnimationFrame(tick)

  return () => {
    cancelled = true
    if (frameId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(frameId)
      frameId = null
    }
  }
}

function resolveOptionElement(
  listEl: HTMLDivElement,
  targetIndex: number,
  disablePositionalFallback: boolean,
): {
  readonly element: HTMLElement | null
  readonly isIndexedOrVirtual: boolean
} {
  const indexedOption = listEl.querySelector<HTMLElement>(
    `[role="option"][data-faceted-filter-index="${targetIndex}"]`,
  )
  const isIndexedOrVirtual =
    disablePositionalFallback ||
    listEl.querySelector('[role="option"][data-faceted-filter-index]') !== null
  const element =
    indexedOption ??
    (isIndexedOrVirtual
      ? null
      : (listEl.querySelectorAll<HTMLElement>('[role="option"]')[targetIndex] ??
        null))
  return { element, isIndexedOrVirtual }
}

interface FacetedFilterVirtualAdapter {
  readonly getLeafItems: () => readonly FacetOption<string>[]
  readonly getLeafCount: () => number
  readonly getInputValue: () => string
  readonly getPageSize: () => number | undefined
  readonly getEstimateItemHeight: () => number | undefined
  readonly scrollToIndex: (
    leafIndex: number,
    align?: FacetedFilterVirtualScrollAlign,
  ) => void
}

interface FacetedFilterJumpOptions {
  readonly align?: FacetedFilterVirtualScrollAlign | undefined
  readonly exactIndex?: boolean | undefined
  readonly deferToNextFrame?: boolean | undefined
  readonly retryScroll?: boolean | undefined
}

export interface FacetedFilterNavigator {
  readonly scrollContainerRef: RefObject<HTMLDivElement | null>
  readonly attachInput: (element: HTMLInputElement | null) => void
  readonly attachList: (element: HTMLDivElement | null) => void
  readonly attachScrollContainer: (element: HTMLDivElement | null) => void
  readonly subscribeScrollContainer: (listener: () => void) => () => void
  readonly getScrollElement: () => HTMLDivElement | null
  readonly resetScrollTop: () => void
  readonly guardInlineItemScroll: (node: HTMLElement) => () => void
  readonly getInitialFocusTarget: () => HTMLElement | null
  readonly focusInput: () => void
  readonly focusFallbackTarget: () => void
  readonly isProgrammaticHighlightSync: () => boolean
  readonly setOnItemHighlighted: (
    handler:
      | ((value: string | undefined, details: FacetHighlightDetails) => void)
      | undefined,
  ) => void
  readonly emitHighlight: (
    value: string | undefined,
    details: FacetHighlightDetails,
  ) => void
  readonly subscribeHighlight: (
    listener: FacetedFilterHighlightListener,
  ) => () => void
  readonly jumpToLeafIndex: (
    targetIndex: number,
    options?: FacetedFilterJumpOptions,
  ) => () => void
  readonly handleKeyDown: (
    event: KeyboardEvent,
    source: "input" | "list",
  ) => boolean
  readonly isTypeaheadActive: () => boolean
  readonly handleTypeaheadKey: (
    key: string,
    startsWith: (label: string, prefix: string) => boolean,
  ) => boolean
  readonly attachVirtualAdapter: (
    adapter: FacetedFilterVirtualAdapter,
  ) => () => void
  readonly notifyVirtualWindow: (
    lastRenderedLeafIndex: number,
    leafCount: number,
  ) => void
  readonly subscribeVirtualWindow: (
    listener: (snapshot: FacetedFilterVirtualWindowSnapshot) => void,
  ) => () => void
  readonly getLastVirtualWindow: () => FacetedFilterVirtualWindowSnapshot | null
  readonly cancelPendingJump: () => void
  readonly dispose: () => void
}

interface CreateFacetedFilterNavigatorOptions {
  readonly hasRegisteredInput: () => boolean
}

export function createFacetedFilterNavigator({
  hasRegisteredInput,
}: CreateFacetedFilterNavigatorOptions): FacetedFilterNavigator {
  let inputEl: HTMLInputElement | null = null
  let listEl: HTMLDivElement | null = null
  let onItemHighlighted:
    | ((value: string | undefined, details: FacetHighlightDetails) => void)
    | undefined
  const scrollContainerRef: { current: HTMLDivElement | null } = {
    current: null,
  }
  const scrollContainerListeners = new Set<() => void>()
  const highlightListeners = new Set<FacetedFilterHighlightListener>()
  const virtualWindowListeners = new Set<
    (snapshot: FacetedFilterVirtualWindowSnapshot) => void
  >()

  let activeIndex = -1
  let programmaticHighlight: {
    readonly reason: "keyboard"
    readonly suppressAutoScroll: boolean
  } | null = null
  let virtualAdapter: FacetedFilterVirtualAdapter | null = null
  let virtualAdapterGeneration = 0
  let lastVirtualWindow: FacetedFilterVirtualWindowSnapshot | null = null
  let cancelActiveJump: (() => void) | null = null
  let typeaheadBuffer = ""
  let typeaheadTimer: ReturnType<typeof setTimeout> | null = null

  function cancelPendingJump(): void {
    cancelActiveJump?.()
    cancelActiveJump = null
  }

  function clearTypeahead(): void {
    typeaheadBuffer = ""
    if (typeaheadTimer !== null) {
      clearTimeout(typeaheadTimer)
      typeaheadTimer = null
    }
  }

  function dispose(): void {
    cancelPendingJump()
    clearTypeahead()
  }

  function getScrollElement(): HTMLDivElement | null {
    return scrollContainerRef.current
  }

  function scrollOptionElement(
    optionEl: HTMLElement,
    align: FacetedFilterVirtualScrollAlign,
  ): boolean {
    const block: ScrollLogicalPosition =
      align === "start" ? "start" : align === "end" ? "end" : "nearest"
    const scrollContainer = scrollContainerRef.current
    if (
      scrollContainer !== null &&
      scrollContainer.scrollHeight > scrollContainer.clientHeight
    ) {
      scrollElementWithinContainer(optionEl, scrollContainer, block)
      return true
    }
    if (typeof optionEl.scrollIntoView === "function") {
      optionEl.scrollIntoView({ block })
      return true
    }
    return false
  }

  function scrollToLeafIndex(
    leafIndex: number,
    align: FacetedFilterVirtualScrollAlign = "auto",
  ): boolean {
    if (leafIndex < 0) {
      return false
    }
    if (virtualAdapter !== null) {
      virtualAdapter.scrollToIndex(leafIndex, align)
      return true
    }
    if (listEl === null) {
      return false
    }
    const { element } = resolveOptionElement(listEl, leafIndex, false)
    if (element !== null) {
      return scrollOptionElement(element, align)
    }
    return false
  }

  function syncActiveIndex(
    targetIndex: number,
    options?: {
      readonly suppressAutoScroll?: boolean | undefined
      readonly exactIndex?: boolean | undefined
    },
  ): boolean {
    if (listEl === null || targetIndex < 0) {
      return false
    }
    const exactIndex = options?.exactIndex === true
    const { element: optionEl, isIndexedOrVirtual } = resolveOptionElement(
      listEl,
      targetIndex,
      exactIndex || virtualAdapter !== null,
    )
    if (optionEl === null || !optionEl.isConnected) {
      return false
    }

    const suppressAutoScroll = options?.suppressAutoScroll ?? true
    const keyHost = inputEl ?? listEl
    keyHost.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Shift",
        bubbles: true,
        cancelable: true,
      }),
    )
    programmaticHighlight = {
      reason: "keyboard",
      suppressAutoScroll,
    }
    try {
      optionEl.dispatchEvent(
        new MouseEvent("mousemove", {
          bubbles: true,
          cancelable: true,
          movementX: 1,
          movementY: 0,
        }),
      )
    } finally {
      programmaticHighlight = null
    }

    const optionIndexAttr = optionEl.getAttribute("data-faceted-filter-index")
    const matchesTargetIndex =
      optionIndexAttr === null
        ? !isIndexedOrVirtual
        : optionIndexAttr === String(targetIndex)
    if (exactIndex) {
      return (
        matchesTargetIndex &&
        (activeIndex === targetIndex ||
          (activeIndex < 0 && optionEl.hasAttribute("data-highlighted")))
      )
    }
    return (
      activeIndex === targetIndex ||
      (matchesTargetIndex &&
        optionEl.hasAttribute("data-highlighted") &&
        (activeIndex < 0 || activeIndex === targetIndex))
    )
  }

  function jumpToLeafIndex(
    targetIndex: number,
    options?: FacetedFilterJumpOptions,
  ): () => void {
    if (targetIndex < 0) {
      return NOOP
    }
    if (
      virtualAdapter !== null &&
      targetIndex >= virtualAdapter.getLeafCount()
    ) {
      return NOOP
    }

    const align = options?.align ?? "auto"
    const exactIndex = options?.exactIndex ?? virtualAdapter !== null
    const deferToNextFrame = options?.deferToNextFrame ?? false
    const retryScroll = options?.retryScroll ?? false

    scrollToLeafIndex(targetIndex, align)
    cancelPendingJump()

    const cleanup = scheduleFacetSyncFrames(() => {
      const synced = syncActiveIndex(targetIndex, { exactIndex })
      if (!synced && retryScroll) {
        scrollToLeafIndex(targetIndex, align)
      }
      return synced
    }, deferToNextFrame)

    cancelActiveJump = cleanup
    return () => {
      if (cancelActiveJump === cleanup) {
        cancelActiveJump = null
      }
      cleanup()
    }
  }

  return {
    scrollContainerRef,
    attachInput(element) {
      inputEl = element
    },
    attachList(element) {
      listEl = element
      if (element === null) {
        cancelPendingJump()
        clearTypeahead()
      }
    },
    attachScrollContainer(element) {
      if (scrollContainerRef.current === element) {
        return
      }
      scrollContainerRef.current = element
      for (const listener of scrollContainerListeners) {
        listener()
      }
    },
    subscribeScrollContainer(listener) {
      scrollContainerListeners.add(listener)
      return () => {
        scrollContainerListeners.delete(listener)
      }
    },
    getScrollElement,
    resetScrollTop() {
      const scrollEl = scrollContainerRef.current
      if (scrollEl !== null && scrollEl.scrollTop !== 0) {
        scrollEl.scrollTop = 0
      }
    },
    guardInlineItemScroll(node) {
      return attachInlineScrollIntoViewGuard(node, getScrollElement)
    },
    getInitialFocusTarget() {
      return inputEl ?? listEl
    },
    focusInput() {
      if (inputEl !== null && inputEl.isConnected) {
        inputEl.focus()
      }
    },
    focusFallbackTarget() {
      const connectedInput =
        inputEl !== null && inputEl.isConnected ? inputEl : null
      const nonEmptyList =
        listEl !== null &&
        listEl.isConnected &&
        !listEl.hasAttribute("data-empty")
          ? listEl
          : null
      const target = hasRegisteredInput()
        ? (connectedInput ?? nonEmptyList)
        : (nonEmptyList ?? connectedInput)
      target?.focus()
    },
    isProgrammaticHighlightSync() {
      return programmaticHighlight !== null
    },
    setOnItemHighlighted(handler) {
      onItemHighlighted = handler
    },
    emitHighlight(value, details) {
      activeIndex = details.index
      const override = programmaticHighlight
      const effectiveDetails: FacetHighlightDetails =
        override !== null
          ? {
              reason: override.reason,
              index: details.index,
              event: details.event,
            }
          : details
      const listenerMeta: FacetedFilterHighlightListenerMeta | undefined =
        override !== null
          ? { suppressAutoScroll: override.suppressAutoScroll }
          : undefined
      onItemHighlighted?.(value, effectiveDetails)
      for (const listener of highlightListeners) {
        listener(value, effectiveDetails, listenerMeta)
      }

      const activeAdapter = virtualAdapter
      if (
        activeAdapter !== null &&
        effectiveDetails.reason !== "pointer" &&
        effectiveDetails.index >= 0 &&
        listenerMeta?.suppressAutoScroll !== true
      ) {
        const targetIndex = effectiveDetails.index
        const capturedGeneration = virtualAdapterGeneration
        queueMicrotask(() => {
          if (
            virtualAdapter !== activeAdapter ||
            virtualAdapterGeneration !== capturedGeneration ||
            targetIndex < 0 ||
            targetIndex >= activeAdapter.getLeafCount()
          ) {
            return
          }
          activeAdapter.scrollToIndex(targetIndex, "auto")
        })
      }
    },
    subscribeHighlight(listener) {
      highlightListeners.add(listener)
      return () => {
        highlightListeners.delete(listener)
      }
    },
    jumpToLeafIndex,
    handleKeyDown(event, source) {
      const adapter = virtualAdapter
      if (adapter === null || event.ctrlKey || event.metaKey || event.altKey) {
        return false
      }
      const total = adapter.getLeafCount()
      if (total <= 0) {
        return false
      }

      if (event.key === "PageDown" || event.key === "PageUp") {
        const configuredPageSize = adapter.getPageSize()
        let step = DEFAULT_VIRTUAL_PAGE_SIZE
        if (configuredPageSize !== undefined && configuredPageSize > 0) {
          step = Math.floor(configuredPageSize)
        } else {
          const viewportHeight = scrollContainerRef.current?.clientHeight ?? 0
          const configuredHeight = adapter.getEstimateItemHeight()
          const itemHeight =
            configuredHeight !== undefined &&
            Number.isFinite(configuredHeight) &&
            configuredHeight > 0
              ? configuredHeight
              : DEFAULT_VIRTUAL_ITEM_HEIGHT
          if (viewportHeight > 0) {
            step = Math.max(1, Math.floor(viewportHeight / itemHeight))
          }
        }

        const targetIndex =
          event.key === "PageDown"
            ? activeIndex < 0
              ? Math.min(step, total - 1)
              : Math.min(total - 1, activeIndex + step)
            : activeIndex < 0
              ? 0
              : Math.max(0, activeIndex - step)

        jumpToLeafIndex(targetIndex, {
          align: event.key === "PageDown" ? "end" : "start",
          exactIndex: true,
        })
        return true
      }

      if (
        (source === "list" ||
          (source === "input" && adapter.getInputValue().length === 0)) &&
        (event.key === "Home" || event.key === "End")
      ) {
        const targetIndex = event.key === "Home" ? 0 : total - 1
        jumpToLeafIndex(targetIndex, {
          align: event.key === "Home" ? "start" : "end",
          exactIndex: true,
        })
        return true
      }

      return false
    },
    isTypeaheadActive() {
      return typeaheadBuffer.length > 0
    },
    handleTypeaheadKey(key, startsWith) {
      if (
        hasRegisteredInput() ||
        key.length !== 1 ||
        (key === " " && typeaheadBuffer.length === 0)
      ) {
        return false
      }

      const adapter = virtualAdapter
      if (adapter === null && listEl === null) {
        return false
      }

      const nextBuffer = typeaheadBuffer + key
      typeaheadBuffer = nextBuffer
      if (typeaheadTimer !== null) {
        clearTimeout(typeaheadTimer)
      }
      typeaheadTimer = setTimeout(() => {
        typeaheadBuffer = ""
        typeaheadTimer = null
      }, TYPEAHEAD_RESET_MS)

      if (adapter !== null) {
        const items = adapter.getLeafItems()
        if (items.length === 0) {
          return true
        }
        const matchIndex = findCyclicTypeaheadMatchIndex(
          items,
          activeIndex,
          nextBuffer,
          (candidate) => candidate.label,
          startsWith,
        )
        if (matchIndex !== -1) {
          jumpToLeafIndex(matchIndex, {
            align: "auto",
            exactIndex: true,
          })
        }
        return true
      }

      if (listEl === null) {
        return true
      }
      const options = Array.from(
        listEl.querySelectorAll<HTMLElement>('[role="option"]'),
      )
      if (options.length === 0) {
        return true
      }

      const currentIndex = options.findIndex((el) =>
        el.hasAttribute("data-highlighted"),
      )
      const matchIndex = findCyclicTypeaheadMatchIndex(
        options,
        currentIndex,
        nextBuffer,
        (candidate) =>
          candidate.getAttribute("data-label") ??
          candidate.textContent?.trim() ??
          "",
        startsWith,
      )
      if (matchIndex === -1) {
        return true
      }

      const matchedOption = options[matchIndex]
      const indexAttr = matchedOption?.getAttribute("data-faceted-filter-index")
      const targetIndex =
        indexAttr !== null && indexAttr !== undefined && /^\d+$/.test(indexAttr)
          ? Number(indexAttr)
          : matchIndex
      syncActiveIndex(targetIndex, {
        suppressAutoScroll: false,
      })
      if (matchedOption !== undefined) {
        scrollOptionElement(matchedOption, "auto")
      }
      return true
    },
    attachVirtualAdapter(adapter) {
      clearTypeahead()
      virtualAdapterGeneration += 1
      virtualAdapter = adapter
      return () => {
        if (virtualAdapter === adapter) {
          cancelPendingJump()
          clearTypeahead()
          virtualAdapter = null
          virtualAdapterGeneration += 1
        }
      }
    },
    notifyVirtualWindow(lastRenderedLeafIndex, leafCount) {
      const snapshot: FacetedFilterVirtualWindowSnapshot = {
        lastRenderedLeafIndex,
        leafCount,
      }
      lastVirtualWindow = snapshot
      for (const listener of virtualWindowListeners) {
        listener(snapshot)
      }
    },
    subscribeVirtualWindow(listener) {
      virtualWindowListeners.add(listener)
      return () => {
        virtualWindowListeners.delete(listener)
      }
    },
    getLastVirtualWindow() {
      return lastVirtualWindow
    },
    cancelPendingJump,
    dispose,
  }
}
