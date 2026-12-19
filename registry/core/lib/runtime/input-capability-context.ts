"use client"

import { createContext } from "react"

import { responsiveConfig, type InputCapability } from "@/lib/responsive-config"

export type { InputCapability }

export interface InputCapabilityContextValue {
  /** Optional deterministic client + SSR override set by `ResponsiveProvider`. */
  readonly inputCapability?: InputCapability
  /** Deterministic Input Capability used during SSR before client pointer evaluation. */
  readonly ssrInputCapability: InputCapability
}

const defaultInputCapabilityContext: InputCapabilityContextValue =
  Object.freeze({
    ssrInputCapability: responsiveConfig.ssrInputCapability,
  })

/**
 * Leaf React context shared by `ResponsiveProvider` (`use-responsive-surface`)
 * and `use-input-capability` so Hybrid Components can consume Input Capability
 * without pulling `responsive-engine`, `use-responsive-surface`, or `drawer`.
 */
export const InputCapabilityContext =
  createContext<InputCapabilityContextValue>(defaultInputCapabilityContext)
