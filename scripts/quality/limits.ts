// Currently enforced executable limits consumed by unit/browser tests and checked
// for exact synchronization against docs/testing.md and protected ADR ceilings in
// scripts/quality/register.ts. Keep this module pure data (no Node imports, no
// Markdown parsing, zero runtime work).

export const overflowLimits = {
  OV1: 1,
  OV2: 1,
  OV3: 1,
  OV4: 0,
  OV5: 0,
  OV6: 0,
} as const

export const pageEdgeLimits = {
  PE1: 0,
  PE2: 0,
  PE3: 0,
  PE4: 0,
} as const

export const cornerMarkLimits = {
  CM1: 1,
  CM2: 0,
  CM3: 0,
  CM4: 0,
  CM5: 0,
  CM6: 0,
  CM7: 0,
  CM8: 656,
  CM9: 256,
  CM10: 96,
} as const

export const gridRenderLimits = {
  GR1: 1,
  GR2: 0,
  GR3: 0,
  GR4: 1,
  GR5: 0,
  GR6: 0,
  GR7: 0,
  GR8: 0,
  GR9: 0,
  GR10: 0,
  GR11: 0,
  GR12: 0,
  GR13: 0,
  GR14: 0,
  GR15: 0,
  GR16: 1,
  GR17: 1,
  GR18: 0,
} as const

export const gridIntersectionLimits = {
  GI1: 1,
  GI2: 0,
  GI3: 0,
  GI4: 1,
  GI5: 0,
  GI6: 0,
  GI7: 0,
  GI8: 0,
  GI9: 0,
  GI10: 0,
  GI11: 0,
  GI12: 0,
  GI13: 0,
  GI14: 0,
  GI15: 0,
  GI16: 0,
  GI17: 0,
  GI18: 0,
  GI19: 0,
} as const

export const cliLimits = {
  CLI1: 1,
  CLI2: 0,
  CLI3: 0,
  CLI4: 0,
  CLI5: 0,
} as const

export const enforcedLimits = {
  ...overflowLimits,
  ...pageEdgeLimits,
  ...cornerMarkLimits,
  ...gridRenderLimits,
  ...gridIntersectionLimits,
  ...cliLimits,
} as const

export type CounterId = keyof typeof enforcedLimits
