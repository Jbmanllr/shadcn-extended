"use client"

import {
  cloneElement,
  createElement,
  isValidElement,
  useState,
  type ReactElement,
  type ReactNode,
} from "react"
import { RetainedBranch, useIsomorphicLayoutEffect } from "@/lib/react-utils"

interface BranchProps {
  tier: string | null
  branches: Readonly<Record<string, ReactNode>>
  hostGeneration: number
  active: boolean
  withdrawing: boolean
  register: (hasDestination: boolean) => () => void
  requestSwap: () => () => void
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
    "isInputBranch" in node.type
  )
}

// Resolve a nested ByInput before deciding whether a destination exists.
// The same ByInput reads the pointer once for the whole map, even while the
// departing tier is held. Neither standalone provider imports the other.
export function renderOverlayBranch(props: BranchProps) {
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
