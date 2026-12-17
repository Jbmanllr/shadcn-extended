"use client"

import {
  cloneElement,
  createElement,
  isValidElement,
  useState,
  type Dispatch,
  type ReactElement,
  type ReactNode,
  type SetStateAction,
} from "react"
import { RetainedBranch, useIsomorphicLayoutEffect } from "@/lib/react-utils"

export interface OverlayBranchRenderOptions {
  readonly tier: string | null
  readonly branches: Readonly<Record<string, ReactNode>>
  readonly hostGeneration: number
  readonly active: boolean
  readonly withdrawing: boolean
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

function createBranchHost(setState: Dispatch<SetStateAction<BranchHostState>>) {
  let total = 0
  let destinations = 0
  let pending = 0
  let mounted = false
  let listener: (() => void) | null = null
  let resumeScheduled = false
  let hasSnapshot = false
  let frozenSnapshot: unknown = undefined

  function notify(): void {
    if (mounted) listener?.()
  }

  function scheduleNotify(): void {
    if (resumeScheduled) return
    resumeScheduled = true
    queueMicrotask(() => {
      resumeScheduled = false
      notify()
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
      if (prevTotal === 0 && total > 0) {
        notify()
      } else if (prevTotal > 0 && total === 0) {
        // Defer resume across React 19 StrictMode synchronous layout
        // cleanup/remount so Case 2 performs zero listener churn.
        scheduleNotify()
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

  const surfaceGate = {
    isSuspended: () => total > 0,
    subscribe(onChange: () => void): () => void {
      listener = onChange
      return () => {
        if (listener === onChange) {
          listener = null
        }
      }
    },
    read<T>(live: () => T): T {
      if (total > 0 && hasSnapshot) {
        return frozenSnapshot as T
      }
      const value = live()
      hasSnapshot = true
      frozenSnapshot = value
      return value
    },
    seed<T>(value: T): T {
      if (!hasSnapshot) {
        hasSnapshot = true
        frozenSnapshot = value
      }
      return value
    },
  }

  function setMounted(next: boolean): void {
    mounted = next
  }

  function resetSnapshot(): void {
    hasSnapshot = false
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
    surfaceGate,
    setMounted,
    resetSnapshot,
    canCommitSwap,
    hasExternalBranches: () => total > 0,
  }
}

export function useOverlayBranchHost(trackImplicit: boolean) {
  const [state, setState] = useState<BranchHostState>(INITIAL_BRANCH_HOST_STATE)
  const [host] = useState(() => createBranchHost(setState))

  useIsomorphicLayoutEffect(() => {
    host.setMounted(true)
    return () => host.setMounted(false)
  }, [host])

  useIsomorphicLayoutEffect(() => {
    if (!trackImplicit) {
      host.resetSnapshot()
    }
  }, [host, trackImplicit])

  return {
    renderBranch: host.renderBranch,
    surfaceGate: trackImplicit ? host.surfaceGate : undefined,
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
