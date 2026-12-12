"use client"

import type { ReactNode } from "react"

import { useInputCapability } from "@/hooks/use-input-capability"

export interface ByInputProps {
  /** Share the accepted opening with the current overlay, including a surrounding Adaptive. */
  readonly overlay?: {
    readonly renderBranch: (
      tier: string | null,
      branches: Readonly<Record<string, ReactNode>>,
    ) => ReactNode
  }
  /** Content rendered when the primary pointing device is a hover-capable fine pointer (`"fine"`). */
  readonly fine?: ReactNode
  /** Content rendered when the primary pointing device is a coarse touch pointer (`"coarse"`). */
  readonly coarse?: ReactNode
  /** Disallowed: pass `fine` and `coarse` props instead of `children`. */
  readonly children?: never
}

/**
 * Stateless Input Capability branch switcher (`fine` vs `coarse`) with zero
 * Breakpoint or responsive-engine dependencies and zero wrapper DOM elements.
 *
 * Composes orthogonally inside `<Adaptive>` branches for two-axis adaptation.
 */
export function ByInput({ fine, coarse, overlay }: ByInputProps): ReactNode {
  const capability = useInputCapability()
  if (overlay) return overlay.renderBranch(capability, { fine, coarse })
  return (capability === "fine" ? fine : coarse) ?? null
}

// Allows the overlay controller to resolve nested input destinations before withdrawal.
ByInput.isInputBranch = true
