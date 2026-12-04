"use client"

import { createContext, use } from "react"

import {
  responsiveConfig,
  type ResponsiveConfig,
} from "@/lib/responsive-config"

export type AnyResponsiveConfig = ResponsiveConfig<
  Readonly<Record<string, string>>
>

/**
 * React context holding the active responsive configuration.
 * Defaults directly to `responsiveConfig` so zero root Provider is required.
 */
export const ResponsiveConfigContext =
  createContext<AnyResponsiveConfig>(responsiveConfig)

export function useResponsiveConfig(): AnyResponsiveConfig {
  return use(ResponsiveConfigContext)
}
