"use client"

import {
  cloneElement,
  createElement,
  isValidElement,
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type ReactElement,
  type ReactNode,
  type SetStateAction,
} from "react"
import {
  getMediaQuerySnapshot,
  subscribeMediaQuery,
} from "@/lib/media-query-store"
import { RetainedBranch, useIsomorphicLayoutEffect } from "@/lib/react-utils"
import {
  buildTransitionQueries,
  type CompiledBreakpointTable,
  type TransitionQuery,
} from "@/lib/responsive-engine"

export interface OverlayBranchRenderOptions {
  readonly tier: string | null
  readonly branches: Readonly<Record<string, ReactNode>>
  readonly hostGeneration: number
  readonly active: boolean
  readonly withdrawing: boolean
}

export interface OverlaySurfaceBreakpointConfig {
  readonly breakpoints: Readonly<Record<string, string>>
  readonly ssrBreakpoint: string
}

interface BranchProps extends OverlayBranchRenderOptions {
  readonly register: (hasDestination: boolean) => () => void
  readonly requestSwap: () => () => void
}

interface BranchHostState {
  readonly missing: boolean
  readonly pending: boolean
}

const INITIAL_BRANCH_HOST_STATE: BranchHostState = {
  missing: false,
  pending: false,
}

interface SurfaceSubscriber {
  readonly queries: readonly string[]
  readonly onStoreChange: () => void
}

function readCompiledSnapshot<TValue>(
  compiled: CompiledBreakpointTable<TValue, Readonly<Record<string, string>>>,
  transitionQueries: readonly TransitionQuery[],
): TValue {
  for (let i = transitionQueries.length - 1; i >= 0; i -= 1) {
    const entry = transitionQueries[i]
    if (entry !== undefined && getMediaQuerySnapshot(entry.query, false)) {
      const matched = Object.hasOwn(compiled.table, entry.tier)
        ? compiled.table[entry.tier]
        : undefined
      if (matched !== undefined) {
        return matched
      }
    }
  }
  return compiled.table.base
}

function readCompiledServerSnapshot<TValue>(
  compiled: CompiledBreakpointTable<TValue, Readonly<Record<string, string>>>,
  ssrBreakpoint: string,
): TValue {
  const matched = Object.hasOwn(compiled.table, ssrBreakpoint)
    ? compiled.table[ssrBreakpoint]
    : undefined
  return matched !== undefined ? matched : compiled.table.base
}

function createBranchHost(
  setState: Dispatch<SetStateAction<BranchHostState>>,
  initialTrackImplicit: boolean,
) {
  let total = 0
  let destinations = 0
  let pending = 0
  let trackImplicit = initialTrackImplicit
  let mounted = false
  let hasLastSnapshot = false
  let lastSnapshot: unknown = undefined
  let readLive: (() => unknown) | null = null
  let subscriber: SurfaceSubscriber | null = null
  let activeQueryUnsubs: Array<() => void> = []
  let attachedQueriesKey: string | null = null
  let resumeScheduled = false

  function isImplicitSuspended(): boolean {
    return trackImplicit && total > 0
  }

  function detachMediaListeners(): void {
    if (activeQueryUnsubs.length === 0) {
      attachedQueriesKey = null
      return
    }
    const unsubs = activeQueryUnsubs
    activeQueryUnsubs = []
    attachedQueriesKey = null
    for (const unsubscribe of unsubs) {
      unsubscribe()
    }
  }

  function syncSubscription(): void {
    if (!mounted || subscriber === null || isImplicitSuspended()) {
      detachMediaListeners()
      return
    }
    const { queries, onStoreChange } = subscriber
    const nextKey = queries.join("\0")
    if (attachedQueriesKey !== nextKey) {
      detachMediaListeners()
      if (queries.length > 0) {
        activeQueryUnsubs = queries.map((query) =>
          subscribeMediaQuery(query, onStoreChange),
        )
      }
      attachedQueriesKey = nextKey
    }
    if (
      hasLastSnapshot &&
      readLive !== null &&
      !Object.is(readLive(), lastSnapshot)
    ) {
      onStoreChange()
    }
  }

  function scheduleResume(): void {
    if (resumeScheduled) return
    resumeScheduled = true
    queueMicrotask(() => {
      resumeScheduled = false
      syncSubscription()
    })
  }

  function syncState(): void {
    const nextMissing = total > 0 && destinations === 0
    const nextPending = pending > 0
    setState((prev) =>
      prev.missing === nextMissing && prev.pending === nextPending
        ? prev
        : {
            missing: nextMissing,
            pending: nextPending,
          },
    )
  }

  function register(hasDestination: boolean): () => void {
    const update = (delta: number) => {
      const prevTotal = total
      total += delta
      if (hasDestination) destinations += delta
      syncState()
      if (prevTotal === 0 && total > 0 && isImplicitSuspended()) {
        // Detach active implicit media listeners synchronously with zero renders.
        detachMediaListeners()
      } else if (prevTotal > 0 && total === 0 && trackImplicit) {
        // Defer re-attachment across React 19 StrictMode synchronous layout
        // cleanup/remount so StrictMode performs zero listener churn.
        scheduleResume()
      }
    }
    update(1)
    return () => update(-1)
  }

  function requestSwap(): () => void {
    // The branch requests a swap in its layout effect before the parent's
    // effect has observed a simultaneous controlled opening.
    pending += 1
    syncState()
    return () => {
      pending -= 1
      syncState()
    }
  }

  function setMounted(next: boolean): void {
    mounted = next
    if (!next) {
      detachMediaListeners()
    }
  }

  function commitSurface(
    value: unknown,
    nextTrackImplicit: boolean,
    nextReadLive: () => unknown,
    nextQueries: readonly string[],
  ): void {
    hasLastSnapshot = true
    lastSnapshot = value
    readLive = nextReadLive
    const wasSuspended = isImplicitSuspended()
    trackImplicit = nextTrackImplicit
    const nowSuspended = isImplicitSuspended()
    if (nowSuspended) {
      detachMediaListeners()
    } else if (
      wasSuspended &&
      subscriber !== null &&
      subscriber.queries === nextQueries
    ) {
      syncSubscription()
    }
  }

  function subscribeSurface(
    queries: readonly string[],
    onStoreChange: () => void,
  ): () => void {
    const nextSubscriber: SurfaceSubscriber = { queries, onStoreChange }
    subscriber = nextSubscriber
    syncSubscription()
    return () => {
      if (subscriber === nextSubscriber) {
        subscriber = null
      }
      detachMediaListeners()
    }
  }

  function readFrozenOrSeed<TValue>(
    suspend: boolean,
    read: () => TValue,
  ): TValue {
    if (suspend && hasLastSnapshot) {
      return lastSnapshot as TValue
    }
    const value = read()
    if (!hasLastSnapshot) {
      hasLastSnapshot = true
      lastSnapshot = value
    }
    return value
  }

  function seedServerSnapshot<TValue>(value: TValue): TValue {
    if (!hasLastSnapshot) {
      hasLastSnapshot = true
      lastSnapshot = value
    }
    return value
  }

  function canCommitSwap(
    surfaceDiffers: boolean,
    effectiveOpen: boolean,
  ): boolean {
    if (!surfaceDiffers && pending === 0) return false
    if (effectiveOpen && total > 0 && destinations === 0) return false
    return true
  }

  function renderBranch(options: OverlayBranchRenderOptions): ReactNode {
    return renderOverlayBranch({
      ...options,
      register,
      requestSwap,
    })
  }

  return {
    renderBranch,
    setMounted,
    commitSurface,
    subscribeSurface,
    readFrozenOrSeed,
    seedServerSnapshot,
    canCommitSwap,
    hasExternalBranches: () => total > 0,
  }
}

export function useOverlayBranchHost<TValue>(
  trackImplicit: boolean,
  compiled: CompiledBreakpointTable<TValue, Readonly<Record<string, string>>>,
  breakpointConfig: OverlaySurfaceBreakpointConfig,
) {
  const [state, setState] = useState<BranchHostState>(INITIAL_BRANCH_HOST_STATE)
  const [host] = useState(() => createBranchHost(setState, trackImplicit))

  const transitionQueries = useMemo(
    () =>
      buildTransitionQueries(
        compiled.transitions,
        breakpointConfig.breakpoints,
      ),
    [compiled.transitions, breakpointConfig.breakpoints],
  )
  const queries = useMemo(
    () => transitionQueries.map((entry) => entry.query),
    [transitionQueries],
  )

  const getLiveSnapshot = useCallback(
    (): TValue => readCompiledSnapshot(compiled, transitionQueries),
    [compiled, transitionQueries],
  )

  const subscribe = useCallback(
    (onStoreChange: () => void): (() => void) =>
      host.subscribeSurface(queries, onStoreChange),
    [host, queries],
  )

  const getSnapshot = useCallback(
    (): TValue =>
      host.readFrozenOrSeed(
        trackImplicit && host.hasExternalBranches(),
        getLiveSnapshot,
      ),
    [getLiveSnapshot, host, trackImplicit],
  )

  const getServerSnapshot = useCallback(
    (): TValue =>
      host.seedServerSnapshot(
        readCompiledServerSnapshot(compiled, breakpointConfig.ssrBreakpoint),
      ),
    [breakpointConfig.ssrBreakpoint, compiled, host],
  )

  useIsomorphicLayoutEffect(() => {
    host.setMounted(true)
    return () => host.setMounted(false)
  }, [host])

  const targetResolved = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  )

  useIsomorphicLayoutEffect(() => {
    host.commitSurface(targetResolved, trackImplicit, getLiveSnapshot, queries)
  }, [getLiveSnapshot, host, queries, targetResolved, trackImplicit])

  return {
    renderBranch: host.renderBranch,
    targetResolved,
    missingDestination: state.missing,
    hasPendingSwap: state.pending,
    hasExternalBranches: host.hasExternalBranches,
    canCommitSwap: host.canCommitSwap,
  }
}

interface InputBranches {
  readonly fine?: ReactNode
  readonly coarse?: ReactNode
  readonly overlay?: unknown
}

function isInputBranch(node: ReactNode): node is ReactElement<InputBranches> {
  return (
    isValidElement(node) &&
    typeof node.type === "function" &&
    "isInputBranch" in node.type &&
    node.type.isInputBranch === true
  )
}

// Resolve a nested ByInput before deciding whether a destination exists.
// The same ByInput reads the pointer once for the whole map, even while the
// departing tier is held. Neither standalone provider imports the other.
function renderOverlayBranch(props: BranchProps) {
  const { branches } = props
  const input = Object.values(branches).find(isInputBranch)
  if (!input) return createElement(OverlayBranch, props)

  return cloneElement(input, {
    overlay: undefined,
    fine: createElement(OverlayBranch, { ...props, pointer: "fine" }),
    coarse: createElement(OverlayBranch, { ...props, pointer: "coarse" }),
  })
}

type Destination = {
  tier: string | null
  pointer: "fine" | "coarse" | undefined
}

function resolve(
  branches: BranchProps["branches"],
  { tier, pointer }: Destination,
) {
  if (tier === null || !Object.hasOwn(branches, tier)) return null
  const branch = branches[tier]
  const target =
    pointer && isInputBranch(branch) ? branch.props[pointer] : branch
  return typeof target === "boolean" ? null : (target ?? null)
}

// The controller owns the holding phase. Standalone layout switches never
// mount this component or subscribe to overlay work.
function OverlayBranch({
  tier,
  branches,
  hostGeneration,
  active,
  withdrawing,
  register,
  requestSwap,
  pointer,
}: BranchProps & { pointer?: "fine" | "coarse" }): ReactNode {
  const target = resolve(branches, { tier, pointer })
  const [held, setHeld] = useState({
    tier,
    pointer,
    hostGeneration,
    node: target,
  })
  const available = target !== null
  useIsomorphicLayoutEffect(() => register(available), [available, register])

  const changed = held.tier !== tier || held.pointer !== pointer
  // A consumer can remove the active prop without crossing a breakpoint.
  // Retain its last element until the controller accepts the withdrawal.
  const live = resolve(branches, held)
  const current = live ?? held.node
  const canSwitch =
    !withdrawing &&
    (!active || target === current || held.hostGeneration !== hostGeneration)
  if (
    canSwitch &&
    (changed || held.hostGeneration !== hostGeneration || held.node !== target)
  ) {
    setHeld({ tier, pointer, hostGeneration, node: target })
  }
  const pending =
    active && target !== current && held.hostGeneration === hostGeneration
  useIsomorphicLayoutEffect(() => {
    if (pending) return requestSwap()
  }, [pending, requestSwap])
  return createElement(
    RetainedBranch,
    { value: !canSwitch && live === null },
    canSwitch ? target : current,
  )
}
