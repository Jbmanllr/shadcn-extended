"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"

import {
  createInitialScrollSnapshot,
  createScrollStateController,
  isWindowScrollContainer,
  readScrollMetrics,
  resolveScrollContainer,
  subscribeScrollProgress,
  type ResolvedScrollContainer,
  type ScrollContainerInput,
  type ScrollCssVarsConfig,
  type ScrollDirection,
  type ScrollElementRef,
  type ScrollLandmarkConfig,
  type ScrollLandmarkElementInput,
  type ScrollLandmarkInput,
  type ScrollLandmarkPhase,
  type ScrollMetrics,
  type ScrollPrimaryThresholdOption,
  type ScrollProgressSubscriptionOptions,
  type ScrollRange,
  type ScrollRetractConfig,
  type ScrollRetractOption,
  type ScrollStateSnapshot,
  type ScrollThresholdConfig,
  type ScrollThresholdHysteresis,
  type UseScrollStateOptions,
} from "@/lib/scroll-state-store"

export {
  isWindowScrollContainer,
  readScrollMetrics,
  resolveScrollContainer,
  subscribeScrollProgress,
}

export type {
  ResolvedScrollContainer,
  ScrollContainerInput,
  ScrollCssVarsConfig,
  ScrollDirection,
  ScrollElementRef,
  ScrollLandmarkConfig,
  ScrollLandmarkElementInput,
  ScrollLandmarkInput,
  ScrollLandmarkPhase,
  ScrollMetrics,
  ScrollPrimaryThresholdOption,
  ScrollProgressSubscriptionOptions,
  ScrollRange,
  ScrollRetractConfig,
  ScrollRetractOption,
  ScrollStateSnapshot,
  ScrollThresholdConfig,
  ScrollThresholdHysteresis,
  UseScrollStateOptions,
}

/**
 * Observes discrete scroll thresholds, directional retraction, named
 * Scroll Landmarks, and opt-in continuous progress (`cssVars` / `onProgress`)
 * via a shared ref-counted external store and pooled `IntersectionObserver`s.
 *
 * Re-renders React strictly on discrete state transitions (zero re-renders
 * per scroll pixel), uses a pure `IntersectionObserver` fast-path with zero
 * scroll listeners when only `landmarks` are active, and returns a deterministic
 * frozen top-of-page snapshot during SSR.
 */
export function useScrollState<
  TThresholds extends string = string,
  TLandmarks extends string = string,
>(
  options?: UseScrollStateOptions<TThresholds, TLandmarks>,
): ScrollStateSnapshot<TThresholds, TLandmarks> {
  const thresholdKeySignature =
    options?.thresholds !== undefined
      ? Object.keys(options.thresholds).join("\0")
      : ""
  const landmarkKeySignature =
    options?.landmarks !== undefined
      ? Object.keys(options.landmarks).join("\0")
      : ""

  const serverSnapshot = useMemo(() => {
    const tKeys = (
      thresholdKeySignature.length > 0 ? thresholdKeySignature.split("\0") : []
    ) as TThresholds[]
    const lKeys = (
      landmarkKeySignature.length > 0 ? landmarkKeySignature.split("\0") : []
    ) as TLandmarks[]
    return createInitialScrollSnapshot<TThresholds, TLandmarks>(tKeys, lKeys)
  }, [thresholdKeySignature, landmarkKeySignature])

  const [controller] = useState(() =>
    createScrollStateController<TThresholds, TLandmarks>(serverSnapshot),
  )

  const hasOnProgress = typeof options?.onProgress === "function"
  const onProgressRef = useRef<((metrics: ScrollMetrics) => void) | undefined>(
    options?.onProgress,
  )
  const dispatchProgress = useCallback((metrics: ScrollMetrics) => {
    onProgressRef.current?.(metrics)
  }, [])

  useEffect(() => {
    onProgressRef.current = options?.onProgress
    controller.sync({
      container: options?.container,
      enabled: options?.enabled,
      threshold: options?.threshold,
      thresholds: options?.thresholds,
      landmarks: options?.landmarks,
      trackDirection: options?.trackDirection,
      directionDeadband: options?.directionDeadband,
      retract: options?.retract,
      locked: options?.locked,
      range: options?.range,
      cssVars: options?.cssVars,
      onProgress: hasOnProgress ? dispatchProgress : undefined,
    })
  })

  useEffect(() => {
    return () => {
      controller.dispose()
    }
  }, [controller])

  const getServerSnapshot = useCallback(() => serverSnapshot, [serverSnapshot])

  return useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    getServerSnapshot,
  )
}
