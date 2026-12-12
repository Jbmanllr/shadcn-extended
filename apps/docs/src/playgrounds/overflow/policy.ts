import {
  BUILDER_BREAKPOINTS,
  type AdaptiveBuilderConfig,
} from "../adaptive-builder/adaptive-builder-catalog"

export function overflowPolicy({ tiers }: AdaptiveBuilderConfig) {
  const responsive: Record<string, "drawer" | "dropdown"> = {}
  let adaptive = false
  for (const bp of BUILDER_BREAKPOINTS) {
    const id = tiers[bp].container?.id
    if (!id) continue
    responsive[bp] = id === "drawer" ? "drawer" : "dropdown"
    if (id === "drawer") adaptive = true
  }
  return {
    responsive,
    adaptive,
    navigation: tiers.base.content.id === "nav-list",
  }
}

export const maxListWidth = 560
export function minListWidth(content: string) {
  return content === "nav-list" ? 64 : 128
}
