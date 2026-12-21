"use client"

import {
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react"
import { cn } from "cn"
import { RotateCcwIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  FacetedFilterViewportContext,
  useFacetedFilterActions,
  useFacetedFilterFilteredCount,
  useFacetedFilterNavigator,
  useFacetedFilterQueryState,
  useFacetedFilterState,
} from "@/components/ui/shadcn-extended/faceted-filter-core"
import { Spinner } from "@/components/ui/spinner"
import { getActiveElement, isNodeInside } from "@/lib/dom-utils"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import { warnDevOnce } from "@/lib/runtime-primitives"

const RETRY_ICON = <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
const LOADING_MORE_ICON = (
  <Spinner
    aria-hidden="true"
    role={undefined}
    aria-label={undefined}
    data-icon="inline-start"
    className="motion-reduce:animate-none"
  />
)

const DEFAULT_LOAD_MORE_THRESHOLD = 5
const DEFAULT_INFINITE_ROOT_MARGIN = "120px 0px"

function extractFacetErrorAnnouncement(
  error: unknown,
  errorLabel: ReactNode | ((err: unknown) => ReactNode) | undefined,
): string {
  if (typeof errorLabel === "string" && errorLabel.length > 0) {
    return errorLabel
  }
  if (typeof errorLabel === "function") {
    const rendered = errorLabel(error)
    if (typeof rendered === "string" && rendered.length > 0) {
      return rendered
    }
  }
  if (error instanceof Error && error.message.length > 0) {
    return `Failed to load more options: ${error.message}`
  }
  return "Failed to load more options."
}

type ButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

export type FacetedFilterLoadMoreMode = "load-more" | "infinite"

export interface FacetedFilterLoadMoreProps extends Omit<
  ComponentProps<"div">,
  "className" | "children"
> {
  /** Pagination mode: explicit accessible `"load-more"` button (default) or opt-in `"infinite"` scroll. */
  readonly mode?: FacetedFilterLoadMoreMode | undefined
  /** Label shown on the button when idle. Defaults to `"Load more"`. */
  readonly label?: ReactNode | undefined
  /** Label shown while `isLoadingMore` is true. Defaults to `"Loading more…"`. */
  readonly loadingLabel?: ReactNode | undefined
  /** Error message shown when `loadMoreError` is present. */
  readonly errorLabel?: ReactNode | ((error: unknown) => ReactNode) | undefined
  /** Retry button label when `loadMoreError` is present. Defaults to `"Retry"`. */
  readonly retryLabel?: ReactNode | undefined
  /**
   * Remaining items from the end at which virtualized `mode="infinite"` (and
   * `loadOnKeyboardNearEnd`) triggers pagination. Defaults to `5`.
   */
  readonly threshold?: number | undefined
  /**
   * `IntersectionObserver` root margin for non-virtualized `mode="infinite"`.
   * Defaults to `"120px 0px"`.
   */
  readonly rootMargin?: string | undefined
  /**
   * In `mode="infinite"`, also preload when keyboard highlight approaches
   * within `threshold` items of the end of the loaded list. Defaults to `false`.
   */
  readonly loadOnKeyboardNearEnd?: boolean | undefined
  /** Custom idle button content (overrides `label`). */
  readonly children?: ReactNode | undefined
  readonly className?: string | undefined
}

interface LoadMoreLiveState {
  readonly hasMore: boolean
  readonly isLoading: boolean
  readonly isLoadingMore: boolean
  readonly hasLoadMoreError: boolean
  readonly disabled: boolean
  readonly inputValue: string
  readonly leafCount: number
}

interface PendingKeyboardTransfer {
  readonly prevLeafCount: number
  readonly prevInputValue: string
  sawLoading: boolean
}

interface AutoLoadLock {
  readonly count: number
  readonly query: string
}

function observeLoadMoreSentinel({
  navigator,
  sentinelRef,
  rootMargin,
  isIntersectingRef,
  onTrigger,
}: {
  readonly navigator: ReturnType<typeof useFacetedFilterNavigator>
  readonly sentinelRef: RefObject<HTMLDivElement | null>
  readonly rootMargin: string
  readonly isIntersectingRef: RefObject<boolean>
  readonly onTrigger: () => void
}): () => void {
  let observer: IntersectionObserver | null = null
  const setupObserver = () => {
    observer?.disconnect()
    observer = null
    isIntersectingRef.current = false
    const rootElement = navigator.getScrollElement()
    const sentinel = sentinelRef.current
    if (rootElement === null || sentinel === null) {
      return
    }
    observer = new IntersectionObserver(
      (entries) => {
        const latestEntry = entries[entries.length - 1]
        if (latestEntry !== undefined) {
          isIntersectingRef.current = latestEntry.isIntersecting
        }
        if (entries.some((entry) => entry.isIntersecting)) {
          onTrigger()
        }
      },
      {
        root: rootElement,
        rootMargin,
      },
    )
    observer.observe(sentinel)
  }

  setupObserver()
  const unsubscribe = navigator.subscribeScrollContainer(setupObserver)

  return () => {
    unsubscribe()
    observer?.disconnect()
    isIntersectingRef.current = false
  }
}

function useFacetedFilterInfiniteAutoLoad({
  effectiveMode,
  virtualized,
  hasMore,
  hasLoadMoreError,
  isLoading,
  isLoadingMore,
  disabled,
  inputValue,
  currentLeafCount,
  resolvedThreshold,
  rootMargin,
  loadOnKeyboardNearEnd,
  navigator,
  sentinelRef,
  liveStateRef,
  triggerAutoLoad,
}: {
  readonly effectiveMode: FacetedFilterLoadMoreMode
  readonly virtualized: boolean
  readonly hasMore: boolean
  readonly hasLoadMoreError: boolean
  readonly isLoading: boolean
  readonly isLoadingMore: boolean
  readonly disabled: boolean
  readonly inputValue: string
  readonly currentLeafCount: number
  readonly resolvedThreshold: number
  readonly rootMargin: string
  readonly loadOnKeyboardNearEnd: boolean
  readonly navigator: ReturnType<typeof useFacetedFilterNavigator>
  readonly sentinelRef: RefObject<HTMLDivElement | null>
  readonly liveStateRef: RefObject<LoadMoreLiveState>
  readonly triggerAutoLoad: (loadedCount: number) => void
}) {
  const isSentinelIntersectingRef = useRef(false)
  const infiniteActive =
    effectiveMode === "infinite" && hasMore && !hasLoadMoreError && !disabled
  const domSentinelActive =
    infiniteActive && !virtualized && typeof IntersectionObserver === "function"

  useEffect(() => {
    if (!domSentinelActive) {
      isSentinelIntersectingRef.current = false
      return
    }
    return observeLoadMoreSentinel({
      navigator,
      sentinelRef,
      rootMargin,
      isIntersectingRef: isSentinelIntersectingRef,
      onTrigger: () => triggerAutoLoad(liveStateRef.current.leafCount),
    })
  }, [
    domSentinelActive,
    liveStateRef,
    navigator,
    rootMargin,
    sentinelRef,
    triggerAutoLoad,
  ])

  const shouldRecheckSentinel =
    infiniteActive && !virtualized && !(isLoading || isLoadingMore)
  useEffect(() => {
    if (!shouldRecheckSentinel || !isSentinelIntersectingRef.current) {
      return
    }
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled && isSentinelIntersectingRef.current) {
        triggerAutoLoad(liveStateRef.current.leafCount)
      }
    })
    return () => {
      cancelled = true
    }
  }, [
    currentLeafCount,
    inputValue,
    liveStateRef,
    shouldRecheckSentinel,
    triggerAutoLoad,
  ])

  const virtualInfiniteActive = infiniteActive && virtualized
  useEffect(() => {
    if (!virtualInfiniteActive) {
      return
    }
    const evaluateSnapshot = (
      lastRenderedLeafIndex: number,
      leafCount: number,
    ) => {
      if (
        leafCount > 0 &&
        leafCount === liveStateRef.current.leafCount &&
        lastRenderedLeafIndex >= Math.max(0, leafCount - resolvedThreshold)
      ) {
        triggerAutoLoad(leafCount)
      }
    }

    const currentSnapshot = navigator.getLastVirtualWindow()
    if (currentSnapshot !== null) {
      evaluateSnapshot(
        currentSnapshot.lastRenderedLeafIndex,
        currentSnapshot.leafCount,
      )
    }

    return navigator.subscribeVirtualWindow((snapshot) => {
      evaluateSnapshot(snapshot.lastRenderedLeafIndex, snapshot.leafCount)
    })
  }, [
    currentLeafCount,
    isLoadingMore,
    liveStateRef,
    navigator,
    resolvedThreshold,
    triggerAutoLoad,
    virtualInfiniteActive,
  ])

  const keyboardInfiniteActive = infiniteActive && loadOnKeyboardNearEnd
  useEffect(() => {
    if (!keyboardInfiniteActive) {
      return
    }
    return navigator.subscribeHighlight((_value, details) => {
      if (details.reason !== "keyboard" || details.index < 0) {
        return
      }
      const count = liveStateRef.current.leafCount
      if (
        count > 0 &&
        details.index >= Math.max(0, count - resolvedThreshold)
      ) {
        triggerAutoLoad(count)
      }
    })
  }, [
    keyboardInfiniteActive,
    liveStateRef,
    navigator,
    resolvedThreshold,
    triggerAutoLoad,
  ])
}

function isFocusEligibleForLoadMoreTransfer(
  navigator: ReturnType<typeof useFacetedFilterNavigator>,
  retryButton: HTMLButtonElement | null,
): boolean {
  const scrollEl = navigator.getScrollElement()
  const initialTarget = navigator.getInitialFocusTarget()
  const anchor = retryButton ?? scrollEl ?? initialTarget
  const activeEl =
    getActiveElement(anchor) ?? anchor?.ownerDocument?.activeElement ?? null
  if (activeEl === null) {
    return true
  }
  const doc = activeEl.ownerDocument
  if (activeEl === doc?.body || activeEl === doc?.documentElement) {
    return true
  }
  const filterRoot =
    anchor?.closest(
      '[data-faceted-filter-part="content"], [data-slot="faceted-filter-inline"]',
    ) ?? null
  if (filterRoot !== null) {
    return isNodeInside(filterRoot, activeEl)
  }
  return (
    isNodeInside(scrollEl, activeEl) ||
    isNodeInside(initialTarget, activeEl) ||
    isNodeInside(retryButton, activeEl)
  )
}

function useFacetedFilterLoadMoreTransfer({
  currentLeafCount,
  inputValue,
  isLoadingMore,
  hasMore,
  hasLoadMoreError,
  disabled,
  virtualized,
  navigator,
  retryButtonRef,
  autoLoadLockRef,
  loadMore,
  retryLoadMore,
}: {
  readonly currentLeafCount: number
  readonly inputValue: string
  readonly isLoadingMore: boolean
  readonly hasMore: boolean
  readonly hasLoadMoreError: boolean
  readonly disabled: boolean
  readonly virtualized: boolean
  readonly navigator: ReturnType<typeof useFacetedFilterNavigator>
  readonly retryButtonRef: RefObject<HTMLButtonElement | null>
  readonly autoLoadLockRef: RefObject<AutoLoadLock | null>
  readonly loadMore: () => void
  readonly retryLoadMore: () => void
}) {
  const activationModalityRef = useRef<"keyboard" | "pointer" | null>(null)
  const pendingKeyboardTransferRef = useRef<PendingKeyboardTransfer | null>(
    null,
  )
  const activeJumpCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    return () => {
      activeJumpCleanupRef.current?.()
      activeJumpCleanupRef.current = null
    }
  }, [])

  useEffect(() => {
    const pending = pendingKeyboardTransferRef.current
    if (pending === null) {
      return
    }

    if (inputValue !== pending.prevInputValue) {
      pendingKeyboardTransferRef.current = null
      return
    }

    if (isLoadingMore) {
      pending.sawLoading = true
      return
    }

    const hasNewItems = currentLeafCount > pending.prevLeafCount
    if (!hasLoadMoreError && !hasNewItems && !pending.sawLoading && hasMore) {
      return
    }

    pendingKeyboardTransferRef.current = null
    if (
      !isFocusEligibleForLoadMoreTransfer(navigator, retryButtonRef.current)
    ) {
      return
    }

    if (hasLoadMoreError) {
      const retryBtn = retryButtonRef.current
      if (retryBtn !== null && retryBtn.isConnected) {
        retryBtn.focus()
      } else {
        navigator.focusFallbackTarget()
      }
      return
    }

    if (hasNewItems) {
      const firstNewIndex = pending.prevLeafCount
      navigator.focusFallbackTarget()
      activeJumpCleanupRef.current = navigator.jumpToLeafIndex(firstNewIndex, {
        align: "start",
        exactIndex: virtualized,
        deferToNextFrame: true,
        retryScroll: true,
      })
      return
    }

    navigator.focusFallbackTarget()
  }, [
    currentLeafCount,
    hasLoadMoreError,
    hasMore,
    inputValue,
    isLoadingMore,
    navigator,
    retryButtonRef,
    virtualized,
  ])

  const handleLoadMorePointerDown = () => {
    activationModalityRef.current = "pointer"
  }

  const handleLoadMoreKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ) => {
    if (event.key === "Enter" || event.key === " ") {
      activationModalityRef.current = "keyboard"
    }
  }

  const triggerLoadMoreAction = (
    event: ButtonClickEvent,
    invoke: () => void,
  ) => {
    if (disabled || isLoadingMore) {
      return
    }
    const modality = activationModalityRef.current
    activationModalityRef.current = null
    const isKeyboardActivation =
      modality === "keyboard" || (modality !== "pointer" && event.detail === 0)

    autoLoadLockRef.current = {
      count: currentLeafCount,
      query: inputValue,
    }
    pendingKeyboardTransferRef.current = isKeyboardActivation
      ? {
          prevLeafCount: currentLeafCount,
          prevInputValue: inputValue,
          sawLoading: isLoadingMore,
        }
      : null
    invoke()
  }

  return {
    handleLoadMorePointerDown,
    handleLoadMoreKeyDown,
    handleLoadMoreClick: (event: ButtonClickEvent) => {
      triggerLoadMoreAction(event, loadMore)
    },
    handleRetryClick: (event: ButtonClickEvent) => {
      triggerLoadMoreAction(event, retryLoadMore)
    },
  }
}

function FacetedFilterLoadMoreErrorView({
  effectiveMode,
  errorLabel,
  loadMoreError,
  retryLabel,
  retryButtonRef,
  disabled,
  isLoadingMore,
  onButtonPointerDown,
  onButtonKeyDown,
  onRetryClick,
  className,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  readonly effectiveMode: FacetedFilterLoadMoreMode
  readonly errorLabel: ReactNode | ((error: unknown) => ReactNode)
  readonly loadMoreError: unknown
  readonly retryLabel: ReactNode
  readonly retryButtonRef: RefObject<HTMLButtonElement | null>
  readonly disabled: boolean
  readonly isLoadingMore: boolean
  readonly onButtonPointerDown: () => void
  readonly onButtonKeyDown: (
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ) => void
  readonly onRetryClick: (event: ButtonClickEvent) => void
}) {
  const resolvedErrorContent =
    typeof errorLabel === "function" ? errorLabel(loadMoreError) : errorLabel

  return (
    <div
      data-slot="faceted-filter-load-more"
      data-mode={effectiveMode}
      data-status="error"
      data-error=""
      className={cn(
        "flex shrink-0 flex-col items-center gap-2 border-t border-border px-3 py-2 text-center",
        className,
      )}
      {...props}
    >
      <p
        data-slot="faceted-filter-load-more-error"
        className="text-xs text-destructive"
      >
        {resolvedErrorContent}
      </p>
      <Button
        ref={retryButtonRef}
        type="button"
        variant="outline"
        size="xs"
        disabled={disabled || isLoadingMore}
        aria-busy={isLoadingMore ? "true" : undefined}
        data-slot="faceted-filter-load-more-retry"
        onPointerDown={onButtonPointerDown}
        onKeyDown={onButtonKeyDown}
        onClick={onRetryClick}
        className="any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11 any-pointer-coarse:px-3"
      >
        {RETRY_ICON}
        <span>{retryLabel}</span>
      </Button>
    </div>
  )
}

function FacetedFilterLoadMoreButtonView({
  effectiveMode,
  virtualized,
  disabled,
  isLoadingMore,
  loadingLabel,
  label,
  sentinelRef,
  onButtonPointerDown,
  onButtonKeyDown,
  onLoadMoreClick,
  children,
  className,
  ...props
}: ComponentProps<"div"> & {
  readonly effectiveMode: FacetedFilterLoadMoreMode
  readonly virtualized: boolean
  readonly disabled: boolean
  readonly isLoadingMore: boolean
  readonly loadingLabel: ReactNode
  readonly label: ReactNode
  readonly sentinelRef: RefObject<HTMLDivElement | null>
  readonly onButtonPointerDown: () => void
  readonly onButtonKeyDown: (
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ) => void
  readonly onLoadMoreClick: (event: ButtonClickEvent) => void
}) {
  return (
    <div
      data-slot="faceted-filter-load-more"
      data-mode={effectiveMode}
      data-status={isLoadingMore ? "loading" : "idle"}
      data-loading={isLoadingMore ? "" : undefined}
      className={cn("shrink-0 border-t border-border p-1", className)}
      {...props}
    >
      {effectiveMode === "infinite" && !virtualized ? (
        <div
          ref={sentinelRef}
          aria-hidden="true"
          data-slot="faceted-filter-load-more-sentinel"
          className="h-px w-full"
        />
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled || isLoadingMore}
        aria-busy={isLoadingMore ? "true" : undefined}
        data-slot="faceted-filter-load-more-button"
        onPointerDown={onButtonPointerDown}
        onKeyDown={onButtonKeyDown}
        onClick={onLoadMoreClick}
        className="w-full justify-center any-pointer-coarse:min-h-11"
      >
        {isLoadingMore ? (
          <>
            {LOADING_MORE_ICON}
            <span>{loadingLabel}</span>
          </>
        ) : (
          (children ?? label)
        )}
      </Button>
    </div>
  )
}

function useLoadMoreErrorAnnouncement({
  hasLoadMoreError,
  loadMoreError,
  errorLabel,
  announce,
}: {
  readonly hasLoadMoreError: boolean
  readonly loadMoreError: unknown
  readonly errorLabel: ReactNode | ((error: unknown) => ReactNode)
  readonly announce: (text: string) => void
}) {
  const prevLoadMoreErrorRef = useRef<unknown>(undefined)
  const announceLoadMoreError = useEffectEvent((error: unknown) => {
    announce(extractFacetErrorAnnouncement(error, errorLabel))
  })
  useEffect(() => {
    if (hasLoadMoreError && loadMoreError !== prevLoadMoreErrorRef.current) {
      announceLoadMoreError(loadMoreError)
    }
    prevLoadMoreErrorRef.current = hasLoadMoreError ? loadMoreError : undefined
  }, [hasLoadMoreError, loadMoreError])
}

/**
 * State-agnostic pagination control rendered strictly OUTSIDE `role="listbox"`
 * inside `<FacetedFilterViewport>`. Supports accessible `"load-more"` (default,
 * with `>= 44px` touch target and keyboard focus transfer to `firstNewIndex`)
 * and opt-in `"infinite"` (scroll sentinel or virtual threshold with
 * `(loadedCount, inputValue)` anti-loop protection and non-destructive `Retry`).
 */
export function FacetedFilterLoadMore({
  mode = "load-more",
  label = "Load more",
  loadingLabel = "Loading more…",
  errorLabel = "Failed to load more options.",
  retryLabel = "Retry",
  threshold = DEFAULT_LOAD_MORE_THRESHOLD,
  rootMargin = DEFAULT_INFINITE_ROOT_MARGIN,
  loadOnKeyboardNearEnd = false,
  children,
  className,
  ...props
}: FacetedFilterLoadMoreProps) {
  const state = useFacetedFilterState()
  const queryState = useFacetedFilterQueryState()
  const actions = useFacetedFilterActions()
  const navigator = useFacetedFilterNavigator()
  const { loadMore } = actions
  const isInsideViewport = use(FacetedFilterViewportContext)
  const filteredLeafCount = useFacetedFilterFilteredCount()
  const currentLeafCount = filteredLeafCount ?? queryState.displayedLeafCount
  const resolvedThreshold =
    Number.isFinite(threshold) && threshold > 0
      ? Math.max(1, Math.floor(threshold))
      : DEFAULT_LOAD_MORE_THRESHOLD
  const isMissingViewport = mode === "infinite" && !isInsideViewport
  const effectiveMode: FacetedFilterLoadMoreMode = isMissingViewport
    ? "load-more"
    : mode

  const [warnedKeys] = useState(() => new Set<string>())
  useEffect(() => {
    if (isMissingViewport) {
      warnDevOnce(
        warnedKeys,
        "missing-viewport",
        '[shadcn-extended] FacetedFilterLoadMore: mode="infinite" requires wrapping <FacetedFilterList> and <FacetedFilterLoadMore> inside <FacetedFilterViewport>. Falling back to button mode.',
      )
    }
  }, [isMissingViewport, warnedKeys])

  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const retryButtonRef = useRef<HTMLButtonElement | null>(null)
  const autoLoadLockRef = useRef<AutoLoadLock | null>(null)

  const liveState = useMemo<LoadMoreLiveState>(
    () => ({
      hasMore: queryState.hasMore,
      isLoading: queryState.isLoading,
      isLoadingMore: queryState.isLoadingMore,
      hasLoadMoreError: queryState.hasLoadMoreError,
      disabled: state.disabled,
      inputValue: queryState.inputValue,
      leafCount: currentLeafCount,
    }),
    [
      currentLeafCount,
      queryState.hasLoadMoreError,
      queryState.hasMore,
      queryState.inputValue,
      queryState.isLoading,
      queryState.isLoadingMore,
      state.disabled,
    ],
  )
  const liveStateRef = useRef(liveState)
  useIsomorphicLayoutEffect(() => {
    liveStateRef.current = liveState
  }, [liveState])

  useLoadMoreErrorAnnouncement({
    hasLoadMoreError: queryState.hasLoadMoreError,
    loadMoreError: queryState.loadMoreError,
    errorLabel,
    announce: actions.announce,
  })

  const triggerAutoLoad = useCallback(
    (loadedCount: number) => {
      const live = liveStateRef.current
      if (
        live.disabled ||
        !live.hasMore ||
        live.isLoading ||
        live.isLoadingMore ||
        live.hasLoadMoreError
      ) {
        return
      }
      const lock = autoLoadLockRef.current
      if (
        lock !== null &&
        lock.count === loadedCount &&
        lock.query === live.inputValue
      ) {
        return
      }
      autoLoadLockRef.current = {
        count: loadedCount,
        query: live.inputValue,
      }
      loadMore()
    },
    [loadMore],
  )

  useFacetedFilterInfiniteAutoLoad({
    effectiveMode,
    virtualized: state.virtualized,
    hasMore: queryState.hasMore,
    hasLoadMoreError: queryState.hasLoadMoreError,
    isLoading: queryState.isLoading,
    isLoadingMore: queryState.isLoadingMore,
    disabled: state.disabled,
    inputValue: queryState.inputValue,
    currentLeafCount,
    resolvedThreshold,
    rootMargin,
    loadOnKeyboardNearEnd,
    navigator,
    sentinelRef,
    liveStateRef,
    triggerAutoLoad,
  })

  const {
    handleLoadMorePointerDown,
    handleLoadMoreKeyDown,
    handleLoadMoreClick,
    handleRetryClick,
  } = useFacetedFilterLoadMoreTransfer({
    currentLeafCount,
    inputValue: queryState.inputValue,
    isLoadingMore: queryState.isLoadingMore,
    hasMore: queryState.hasMore,
    hasLoadMoreError: queryState.hasLoadMoreError,
    disabled: state.disabled,
    virtualized: state.virtualized,
    navigator,
    retryButtonRef,
    autoLoadLockRef,
    loadMore: actions.loadMore,
    retryLoadMore: actions.retryLoadMore,
  })

  if (
    !queryState.hasMore &&
    !queryState.isLoadingMore &&
    !queryState.hasLoadMoreError
  ) {
    return null
  }

  if (queryState.hasLoadMoreError) {
    return (
      <FacetedFilterLoadMoreErrorView
        effectiveMode={effectiveMode}
        errorLabel={errorLabel}
        loadMoreError={queryState.loadMoreError}
        retryLabel={retryLabel}
        retryButtonRef={retryButtonRef}
        disabled={state.disabled}
        isLoadingMore={queryState.isLoadingMore}
        onButtonPointerDown={handleLoadMorePointerDown}
        onButtonKeyDown={handleLoadMoreKeyDown}
        onRetryClick={handleRetryClick}
        className={className}
        {...props}
      />
    )
  }

  return (
    <FacetedFilterLoadMoreButtonView
      effectiveMode={effectiveMode}
      virtualized={state.virtualized}
      disabled={state.disabled}
      isLoadingMore={queryState.isLoadingMore}
      loadingLabel={loadingLabel}
      label={label}
      sentinelRef={sentinelRef}
      onButtonPointerDown={handleLoadMorePointerDown}
      onButtonKeyDown={handleLoadMoreKeyDown}
      onLoadMoreClick={handleLoadMoreClick}
      className={className}
      {...props}
    >
      {children}
    </FacetedFilterLoadMoreButtonView>
  )
}
