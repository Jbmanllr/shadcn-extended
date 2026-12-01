"use client"

import { createContext } from "react"

export type InputCapability = "fine" | "coarse"

export const ssrInputCapability: InputCapability = "fine"

export interface InputCapabilityContextValue {
  /** Optional deterministic client + SSR override set by `ResponsiveProvider`. */
  readonly inputCapability?: InputCapability
  /** Deterministic Input Capability used during SSR before client pointer evaluation. */
  readonly ssrInputCapability: InputCapability
}

export const defaultInputCapabilityContext: InputCapabilityContextValue =
  Object.freeze({
    ssrInputCapability,
  })

/**
 * Leaf React context shared by `ResponsiveProvider` (`use-responsive-surface`)
 * and `use-input-capability` so Hybrid Components can consume Input Capability
 * without pulling `responsive-engine`, `use-responsive-surface`, or `drawer`.
 */
export const InputCapabilityContext =
  createContext<InputCapabilityContextValue>(defaultInputCapabilityContext)
