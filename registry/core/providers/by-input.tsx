"use client"

import type { ReactNode } from "react"

import { useInputCapability } from "@/hooks/use-input-capability"

export interface ByInputProps {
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
export function ByInput({ fine, coarse }: ByInputProps): ReactNode {
  const capability = useInputCapability()
  return (capability === "fine" ? fine : coarse) ?? null
}
