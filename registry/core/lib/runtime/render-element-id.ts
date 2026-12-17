"use client"

import {
  cloneElement,
  isValidElement,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react"

import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"

/**
 * Extracts a non-empty static `id` prop from an element-form Base UI `render`
 * prop, or returns `undefined` for function-form / absent `render` values.
 */
export function getRenderElementId(render: unknown): string | undefined {
  if (
    isValidElement<{ readonly id?: unknown }>(render) &&
    typeof render.props.id === "string" &&
    render.props.id.length > 0
  ) {
    return render.props.id
  }
  return undefined
}

export interface UseSyncedRenderElementIdOptions<
  TElement extends HTMLElement = HTMLElement,
  TRender = unknown,
> {
  readonly render?: TRender
  readonly id?: string | undefined
  readonly fallbackId?: string | undefined
  readonly ref?: Ref<TElement> | undefined
  /**
   * Optional readiness flag for Pass-2 slot-portal consumers whose DOM element
   * mounts after the portal target attaches. Defaults to `true`.
   */
  readonly ready?: boolean | undefined
}

export interface SyncedRenderElementIdResult<
  TElement extends HTMLElement = HTMLElement,
  TRender = unknown,
> {
  /**
   * Static fallback ID to pass into the rendered element's `id` prop. Never
   * reflects the mounted DOM `id` derived from a custom `render` override so
   * changing or removing `render` cannot create a sticky feedback loop.
   */
  readonly fallbackId: string
  /**
   * Effective mounted DOM `id` for `aria-labelledby`, `aria-describedby`, or
   * `aria-controls` consumers (tracks custom `render` DOM `id` overrides once
   * mounted, falling back immediately to `fallbackId` when `render` changes or
   * is removed).
   */
  readonly syncedId: string
  /**
   * Base UI `render` prop wrapped so element-form and function-form custom
   * renderers keep receiving `fallbackId` whenever a mounted DOM `id` override
   * diverges (`syncedId !== fallbackId`), preventing sticky `id` feedback loops
   * (`Coding Standards` §4).
   */
  readonly effectiveRender: TRender
  /** Merged ref combining internal DOM measurement with the caller's `ref`. */
  readonly ref: (node: TElement | null) => () => void
}

function noopCleanup(): void {}

/**
 * Observes `id` attribute mutations on `element` via a lightweight
 * `MutationObserver` (preferring the element's own `ownerDocument.defaultView`
 * constructor for same-origin iframe parity) and returns an idempotent
 * disconnect cleanup.
 */
function observeElementIdAttribute(
  element: Element | null,
  onIdChange: (nextId: string) => void,
): () => void {
  if (element === null) {
    return noopCleanup
  }
  const ObserverCtor =
    element.ownerDocument?.defaultView?.MutationObserver ??
    (typeof MutationObserver === "function" ? MutationObserver : undefined)
  if (ObserverCtor === undefined) {
    return noopCleanup
  }
  let disconnected = false
  let observer: MutationObserver
  try {
    observer = new ObserverCtor(() => {
      if (!disconnected) {
        onIdChange(element.id)
      }
    })
    observer.observe(element, {
      attributes: true,
      attributeFilter: ["id"],
    })
  } catch {
    return noopCleanup
  }
  return () => {
    if (disconnected) {
      return
    }
    disconnected = true
    observer.disconnect()
  }
}

/**
 * Synchronizes a custom `render` element's mounted DOM `id` (both element-form
 * and function-form, including post-mount DOM `id` mutations or node swaps
 * driven by internal custom-component state) without feeding the derived DOM
 * `id` back into the rendered element's `id` prop (`Coding Standards` §4).
 */
export function useSyncedRenderElementId<
  TElement extends HTMLElement = HTMLElement,
  TRender = unknown,
>({
  render,
  id: idProp,
  fallbackId: fallbackIdProp,
  ref,
  ready = true,
}: UseSyncedRenderElementIdOptions<
  TElement,
  TRender
> = {}): SyncedRenderElementIdResult<TElement, TRender> {
  const generatedId = useId()
  const fallbackId =
    getRenderElementId(render) ?? idProp ?? fallbackIdProp ?? generatedId
  const elementRef = useRef<TElement | null>(null)
  const observedElementRef = useRef<TElement | null>(null)
  const disconnectObserverRef = useRef<(() => void) | null>(null)
  const layoutMountedRef = useRef(false)
  const renderKind: "none" | "function" | "element" =
    render === undefined
      ? "none"
      : typeof render === "function"
        ? "function"
        : "element"
  const renderElementType = isValidElement(render) ? render.type : null
  const syncConfigRef = useRef<{
    readonly fallbackId: string
    readonly ready: boolean
    readonly renderElementType: unknown
    readonly renderKind: "none" | "function" | "element"
  }>({
    fallbackId,
    ready,
    renderElementType,
    renderKind,
  })
  const [mountedIdState, setMountedIdState] = useState<{
    readonly renderKind: "function" | "element"
    readonly renderElementType: unknown
    readonly fallbackId: string
    readonly id: string
  } | null>(null)

  const activeMountedId =
    renderKind !== "none" &&
    ready &&
    mountedIdState !== null &&
    mountedIdState.renderKind === renderKind &&
    mountedIdState.renderElementType === renderElementType &&
    mountedIdState.fallbackId === fallbackId
      ? mountedIdState.id
      : null

  const disconnectObserver = useCallback(() => {
    disconnectObserverRef.current?.()
    disconnectObserverRef.current = null
    observedElementRef.current = null
  }, [])

  const syncMountedId = useCallback((domId: string | undefined) => {
    const config = syncConfigRef.current
    if (!config.ready || config.renderKind === "none") {
      setMountedIdState((prev) => (prev === null ? prev : null))
      return
    }
    const activeRenderKind = config.renderKind
    const nextMountedId =
      domId !== undefined && domId.length > 0 && domId !== config.fallbackId
        ? domId
        : null
    setMountedIdState((prev) => {
      if (nextMountedId === null) {
        return prev === null ? prev : null
      }
      if (
        prev !== null &&
        prev.renderKind === activeRenderKind &&
        prev.renderElementType === config.renderElementType &&
        prev.fallbackId === config.fallbackId &&
        prev.id === nextMountedId
      ) {
        return prev
      }
      return {
        renderKind: activeRenderKind,
        renderElementType: config.renderElementType,
        fallbackId: config.fallbackId,
        id: nextMountedId,
      }
    })
  }, [])

  const syncObserverAndId = useCallback(() => {
    const config = syncConfigRef.current
    const element = elementRef.current
    if (!config.ready || config.renderKind === "none" || element === null) {
      disconnectObserver()
      setMountedIdState((prev) => (prev === null ? prev : null))
      return
    }
    if (observedElementRef.current !== element) {
      disconnectObserver()
      observedElementRef.current = element
      disconnectObserverRef.current = observeElementIdAttribute(
        element,
        (nextId) => {
          syncMountedId(nextId)
        },
      )
    }
    syncMountedId(element.id)
  }, [disconnectObserver, syncMountedId])

  const attachElementRef = useCallback(
    (node: TElement | null) => {
      elementRef.current = node
      if (layoutMountedRef.current) {
        syncObserverAndId()
      }
      return () => {
        if (elementRef.current === node) {
          elementRef.current = null
        }
        if (layoutMountedRef.current) {
          syncObserverAndId()
        }
      }
    },
    [syncObserverAndId],
  )

  const mergedRef = useMergedRefs<TElement>(attachElementRef, ref)

  useIsomorphicLayoutEffect(() => {
    layoutMountedRef.current = true
    return () => {
      layoutMountedRef.current = false
      disconnectObserver()
    }
  }, [disconnectObserver])

  useIsomorphicLayoutEffect(() => {
    syncConfigRef.current = {
      fallbackId,
      ready,
      renderElementType,
      renderKind,
    }
    syncObserverAndId()
  }, [
    fallbackId,
    ready,
    render,
    renderElementType,
    renderKind,
    syncObserverAndId,
  ])

  const syncedId = activeMountedId ?? fallbackId

  const effectiveRender = useMemo<TRender>(() => {
    if (syncedId === fallbackId) {
      return render as TRender
    }
    if (typeof render === "function") {
      return ((renderProps: Record<string, unknown>, state: unknown) =>
        (render as (p: Record<string, unknown>, s: unknown) => ReactNode)(
          { ...renderProps, id: fallbackId },
          state,
        )) as TRender
    }
    if (isValidElement(render)) {
      return cloneElement(
        render as ReactElement<{ readonly id?: string | undefined }>,
        { id: fallbackId },
      ) as TRender
    }
    return render as TRender
  }, [fallbackId, render, syncedId])

  return {
    fallbackId,
    syncedId,
    effectiveRender,
    ref: mergedRef,
  }
}
