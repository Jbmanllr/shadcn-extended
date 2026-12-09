"use client"

import {
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  type ComponentProps,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react"
import { cn } from "cn"
import { RotateCcwIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  FacetedFilterViewportContext,
  useFacetedFilterActions,
  useFacetedFilterBridge,
  useFacetedFilterFilteredCount,
  useFacetedFilterMeta,
  useFacetedFilterQueryState,
  useFacetedFilterState,
} from "@/components/ui/faceted-filter-context"
import { Spinner } from "@/components/ui/spinner"
import {
  extractFacetErrorAnnouncement,
  isDevEnvironment,
  scheduleFacetSyncFrames,
} from "@/lib/faceted-filter-helpers"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"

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
  const meta = useFacetedFilterMeta()
  const bridge = useFacetedFilterBridge()
  const { loadMore, registerHighlightListener } = actions
  const isInsideViewport = use(FacetedFilterViewportContext)
  const filteredLeafCount = useFacetedFilterFilteredCount()
  const currentLeafCount = filteredLeafCount ?? queryState.displayedLeafCount

  const resolvedThreshold =
    Number.isFinite(threshold) && threshold > 0
      ? Math.floor(threshold)
      : DEFAULT_LOAD_MORE_THRESHOLD

  const isMissingViewport = mode === "infinite" && !isInsideViewport
  const effectiveMode: FacetedFilterLoadMoreMode = isMissingViewport
    ? "load-more"
    : mode

  const warnedMissingViewportRef = useRef(false)
  useEffect(() => {
    if (
      !isMissingViewport ||
      warnedMissingViewportRef.current ||
      !isDevEnvironment()
    ) {
      return
    }
    warnedMissingViewportRef.current = true
    console.warn(
      '[systheme] FacetedFilterLoadMore: mode="infinite" requires wrapping <FacetedFilterList> and <FacetedFilterLoadMore> inside <FacetedFilterViewport>. Falling back to button mode.',
    )
  }, [isMissingViewport])

  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const isSentinelIntersectingRef = useRef(false)
  const retryButtonRef = useRef<HTMLButtonElement | null>(null)
  const activationModalityRef = useRef<"keyboard" | "pointer" | null>(null)
  const pendingKeyboardTransferRef = useRef<{
    readonly prevLeafCount: number
    readonly prevInputValue: string
    sawLoading: boolean
  } | null>(null)
  const autoLoadLockRef = useRef<{
    readonly count: number
    readonly query: string
  } | null>(null)
  const activeSyncCleanupRef = useRef<(() => void) | null>(null)

  const liveStateRef = useRef({
    hasMore: queryState.hasMore,
    isLoading: queryState.isLoading,
    isLoadingMore: queryState.isLoadingMore,
    hasLoadMoreError: queryState.hasLoadMoreError,
    disabled: state.disabled,
    inputValue: queryState.inputValue,
    leafCount: currentLeafCount,
  })
  useIsomorphicLayoutEffect(() => {
    liveStateRef.current = {
      hasMore: queryState.hasMore,
      isLoading: queryState.isLoading,
      isLoadingMore: queryState.isLoadingMore,
      hasLoadMoreError: queryState.hasLoadMoreError,
      disabled: state.disabled,
      inputValue: queryState.inputValue,
      leafCount: currentLeafCount,
    }
  }, [
    currentLeafCount,
    queryState.hasLoadMoreError,
    queryState.hasMore,
    queryState.inputValue,
    queryState.isLoading,
    queryState.isLoadingMore,
    state.disabled,
  ])

  useEffect(() => {
    return () => {
      activeSyncCleanupRef.current?.()
      activeSyncCleanupRef.current = null
    }
  }, [])

  const prevLoadMoreErrorRef = useRef<unknown>(undefined)
  const announceLoadMoreError = useEffectEvent((error: unknown) => {
    actions.announce(extractFacetErrorAnnouncement(error, errorLabel))
  })
  useEffect(() => {
    if (
      queryState.hasLoadMoreError &&
      queryState.loadMoreError !== prevLoadMoreErrorRef.current
    ) {
      announceLoadMoreError(queryState.loadMoreError)
    }
    prevLoadMoreErrorRef.current = queryState.hasLoadMoreError
      ? queryState.loadMoreError
      : undefined
  }, [queryState.hasLoadMoreError, queryState.loadMoreError])

  useEffect(() => {
    const pending = pendingKeyboardTransferRef.current
    if (pending === null) {
      return
    }

    if (queryState.inputValue !== pending.prevInputValue) {
      pendingKeyboardTransferRef.current = null
      return
    }

    if (queryState.isLoadingMore) {
      pending.sawLoading = true
      return
    }

    if (queryState.hasLoadMoreError) {
      pendingKeyboardTransferRef.current = null
      const retryBtn = retryButtonRef.current
      if (retryBtn !== null && retryBtn.isConnected) {
        retryBtn.focus()
      } else {
        bridge.focusFallbackTarget()
      }
      return
    }

    if (currentLeafCount > pending.prevLeafCount) {
      const firstNewIndex = pending.prevLeafCount
      pendingKeyboardTransferRef.current = null

      const focusHost = meta.inputSlotStore.getHasRegistered()
        ? (bridge.getInputElement() ?? bridge.getListElement())
        : (bridge.getListElement() ?? bridge.getInputElement())
      if (focusHost !== null && focusHost.isConnected) {
        focusHost.focus()
      }

      bridge.scrollToLeafIndex(firstNewIndex, "start")
      activeSyncCleanupRef.current?.()
      activeSyncCleanupRef.current = scheduleFacetSyncFrames(() => {
        const synced = bridge.syncActiveIndex(firstNewIndex, {
          reason: "keyboard",
          suppressAutoScroll: true,
          exactIndex: state.virtualized,
        })
        if (!synced) {
          bridge.scrollToLeafIndex(firstNewIndex, "start")
        }
        return synced
      }, true)
      return
    }

    if (pending.sawLoading || !queryState.hasMore) {
      pendingKeyboardTransferRef.current = null
      const inputEl = bridge.getInputElement()
      const listEl = bridge.getListElement()
      const hasConnectedNonEmptyList =
        listEl !== null &&
        listEl.isConnected &&
        !listEl.hasAttribute("data-empty")
      const fallbackTarget = meta.inputSlotStore.getHasRegistered()
        ? inputEl !== null && inputEl.isConnected
          ? inputEl
          : hasConnectedNonEmptyList
            ? listEl
            : null
        : hasConnectedNonEmptyList
          ? listEl
          : inputEl
      if (fallbackTarget !== null && fallbackTarget.isConnected) {
        fallbackTarget.focus()
      }
    }
  }, [
    bridge,
    currentLeafCount,
    meta.inputSlotStore,
    queryState.hasLoadMoreError,
    queryState.hasMore,
    queryState.inputValue,
    queryState.isLoadingMore,
    state.virtualized,
  ])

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

  useEffect(() => {
    if (
      effectiveMode !== "infinite" ||
      state.virtualized ||
      !queryState.hasMore ||
      queryState.hasLoadMoreError ||
      state.disabled ||
      typeof IntersectionObserver !== "function"
    ) {
      isSentinelIntersectingRef.current = false
      return
    }
    let observer: IntersectionObserver | null = null
    const setupObserver = () => {
      observer?.disconnect()
      observer = null
      isSentinelIntersectingRef.current = false
      const rootElement = bridge.getScrollElement()
      const sentinel = sentinelRef.current
      if (rootElement === null || sentinel === null) {
        return
      }
      observer = new IntersectionObserver(
        (entries) => {
          const latestEntry = entries[entries.length - 1]
          if (latestEntry !== undefined) {
            isSentinelIntersectingRef.current = latestEntry.isIntersecting
          }
          if (entries.some((entry) => entry.isIntersecting)) {
            triggerAutoLoad(liveStateRef.current.leafCount)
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
    const unsubscribe = bridge.subscribeScrollContainer(setupObserver)

    return () => {
      unsubscribe()
      observer?.disconnect()
      isSentinelIntersectingRef.current = false
    }
  }, [
    bridge,
    effectiveMode,
    queryState.hasLoadMoreError,
    queryState.hasMore,
    rootMargin,
    state.disabled,
    state.virtualized,
    triggerAutoLoad,
  ])

  useEffect(() => {
    if (
      effectiveMode !== "infinite" ||
      state.virtualized ||
      state.disabled ||
      !queryState.hasMore ||
      queryState.hasLoadMoreError ||
      queryState.isLoading ||
      queryState.isLoadingMore ||
      !isSentinelIntersectingRef.current
    ) {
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
    effectiveMode,
    queryState.hasLoadMoreError,
    queryState.hasMore,
    queryState.inputValue,
    queryState.isLoading,
    queryState.isLoadingMore,
    state.disabled,
    state.virtualized,
    triggerAutoLoad,
  ])

  useEffect(() => {
    if (
      effectiveMode !== "infinite" ||
      !state.virtualized ||
      !queryState.hasMore ||
      queryState.hasLoadMoreError ||
      state.disabled
    ) {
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

    const currentSnapshot = bridge.getLastVirtualWindow()
    if (currentSnapshot !== null) {
      evaluateSnapshot(
        currentSnapshot.lastRenderedLeafIndex,
        currentSnapshot.leafCount,
      )
    }

    return bridge.registerVirtualWindowListener((snapshot) => {
      evaluateSnapshot(snapshot.lastRenderedLeafIndex, snapshot.leafCount)
    })
  }, [
    bridge,
    currentLeafCount,
    effectiveMode,
    queryState.hasLoadMoreError,
    queryState.hasMore,
    queryState.isLoadingMore,
    resolvedThreshold,
    state.disabled,
    state.virtualized,
    triggerAutoLoad,
  ])

  useEffect(() => {
    if (
      effectiveMode !== "infinite" ||
      !loadOnKeyboardNearEnd ||
      !queryState.hasMore ||
      queryState.hasLoadMoreError ||
      state.disabled
    ) {
      return
    }

    return registerHighlightListener((_value, details) => {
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
    effectiveMode,
    loadOnKeyboardNearEnd,
    queryState.hasLoadMoreError,
    queryState.hasMore,
    registerHighlightListener,
    resolvedThreshold,
    state.disabled,
    triggerAutoLoad,
  ])

  const shouldRender =
    queryState.hasMore ||
    queryState.isLoadingMore ||
    queryState.hasLoadMoreError
  if (!shouldRender) {
    return null
  }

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
    if (state.disabled || queryState.isLoadingMore) {
      return
    }
    const modality = activationModalityRef.current
    activationModalityRef.current = null
    const isKeyboardActivation =
      modality === "keyboard" || (modality !== "pointer" && event.detail === 0)

    autoLoadLockRef.current = {
      count: currentLeafCount,
      query: queryState.inputValue,
    }
    if (isKeyboardActivation) {
      pendingKeyboardTransferRef.current = {
        prevLeafCount: currentLeafCount,
        prevInputValue: queryState.inputValue,
        sawLoading: queryState.isLoadingMore,
      }
    } else {
      pendingKeyboardTransferRef.current = null
    }
    invoke()
  }

  const handleLoadMoreClick = (event: ButtonClickEvent) => {
    triggerLoadMoreAction(event, actions.loadMore)
  }

  const handleRetryClick = (event: ButtonClickEvent) => {
    triggerLoadMoreAction(event, actions.retryLoadMore)
  }

  if (queryState.hasLoadMoreError) {
    const resolvedErrorContent =
      typeof errorLabel === "function"
        ? errorLabel(queryState.loadMoreError)
        : errorLabel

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
          disabled={state.disabled || queryState.isLoadingMore}
          aria-busy={queryState.isLoadingMore ? "true" : undefined}
          data-slot="faceted-filter-load-more-retry"
          onPointerDown={handleLoadMorePointerDown}
          onKeyDown={handleLoadMoreKeyDown}
          onClick={handleRetryClick}
          className={cn(
            "any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11 any-pointer-coarse:px-3",
            state.pickerSurface !== "native" && "min-h-11 min-w-11 px-3",
          )}
        >
          {RETRY_ICON}
          <span>{retryLabel}</span>
        </Button>
      </div>
    )
  }

  return (
    <div
      data-slot="faceted-filter-load-more"
      data-mode={effectiveMode}
      data-status={queryState.isLoadingMore ? "loading" : "idle"}
      data-loading={queryState.isLoadingMore ? "" : undefined}
      className={cn("shrink-0 border-t border-border p-1", className)}
      {...props}
    >
      {effectiveMode === "infinite" && !state.virtualized ? (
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
        disabled={state.disabled || queryState.isLoadingMore}
        aria-busy={queryState.isLoadingMore ? "true" : undefined}
        data-slot="faceted-filter-load-more-button"
        onPointerDown={handleLoadMorePointerDown}
        onKeyDown={handleLoadMoreKeyDown}
        onClick={handleLoadMoreClick}
        className={cn(
          "w-full justify-center any-pointer-coarse:min-h-11",
          state.pickerSurface !== "native" && "min-h-11",
        )}
      >
        {queryState.isLoadingMore ? (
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
