import { responsiveBreakpoints, type Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/responsive-engine"

import {
  formatRegistryTarget,
  type CliCommandOptions,
} from "../../lib/cli-command"
import {
  BUILDER_BREAKPOINTS,
  BUILDER_CONTAINER_BY_ID,
  BUILDER_CONTAINER_CATALOG,
  BUILDER_CONTENT_BY_ID,
  BUILDER_EMPTY_OVERRIDE_TIERS,
  BUILDER_OVERRIDE_BREAKPOINTS,
  DEFAULT_BREADCRUMB_MAX_ITEMS,
  type AdaptiveBuilderConfig,
  type AdaptiveBuilderPreset,
  type BuilderBaseTierSlot,
  type BuilderContainerAssignment,
  type BuilderContainerCompatibility,
  type BuilderContainerId,
  type BuilderContainerMeta,
  type BuilderContentAssignment,
  type BuilderContentId,
  type BuilderOverrideBreakpoint,
  type BuilderOverrideTierSlot,
  type BuilderPresetCategory,
  type BuilderReconcileResult,
  type EffectiveBuilderPair,
  type GroupedBuilderContainers,
  type ResolvedBuilderTier,
} from "./adaptive-builder-catalog"

export * from "./adaptive-builder-catalog"

function capitalizeWord(value: string): string {
  return value.length === 0
    ? value
    : `${value[0]!.toUpperCase()}${value.slice(1)}`
}

export function isNativeMenuContainer(
  containerId: BuilderContainerId,
): boolean {
  return (
    containerId === "dropdown-menu" ||
    containerId === "context-menu" ||
    containerId === "menubar"
  )
}

function isNativeStagedTemporalContent(contentId: BuilderContentId): boolean {
  return (
    contentId === "time-picker" ||
    contentId === "time-range-picker" ||
    contentId === "date-time-picker"
  )
}

export function containerSupportsFooterClose(
  containerId: BuilderContainerId,
  contentId: BuilderContentId,
): boolean {
  return (
    BUILDER_CONTAINER_BY_ID[containerId].supportsFooterClose &&
    !(
      containerId === "popover" &&
      BUILDER_CONTENT_BY_ID[contentId].supportsNativePopup
    )
  )
}

export function pairSupportsStaged(
  containerId: BuilderContainerId,
  contentId: BuilderContentId,
): boolean {
  return (
    BUILDER_CONTAINER_BY_ID[containerId].supportsStaged &&
    BUILDER_CONTENT_BY_ID[contentId].supportsStaged
  )
}

export function getDefaultBreadcrumbMaxItems(
  bp: Breakpoint,
  containerId?: BuilderContainerId,
): number {
  return containerId === "inline" ? Infinity : DEFAULT_BREADCRUMB_MAX_ITEMS[bp]
}

export function createDefaultContainer(
  id: BuilderContainerId,
  contentId?: BuilderContentId,
): BuilderContainerAssignment {
  const meta = BUILDER_CONTAINER_BY_ID[id]
  const includeFooterClose =
    contentId === undefined
      ? meta.supportsFooterClose
      : containerSupportsFooterClose(id, contentId)
  return {
    id,
    ...(meta.supportsEdge && meta.defaultEdge !== undefined
      ? { edge: meta.defaultEdge }
      : {}),
    ...(meta.supportsAlign ? { align: "start" as const } : {}),
    ...(meta.supportsSwipeHandle ? { showSwipeHandle: true } : {}),
    ...(meta.supportsCloseButton
      ? { showCloseButton: meta.defaultShowCloseButton ?? true }
      : {}),
    ...(includeFooterClose ? { showFooterClose: true } : {}),
    ...(meta.supportsActionBarLayout
      ? {
          actionBarPosition: "bottom" as const,
          actionBarAnchor: "center" as const,
        }
      : {}),
  }
}

export function createDefaultContent(
  id: BuilderContentId,
  _bp?: Breakpoint,
): BuilderContentAssignment {
  const meta = BUILDER_CONTENT_BY_ID[id]
  return {
    id,
    ...(meta.supportsTabsOrientation
      ? { orientation: "horizontal" as const }
      : {}),
    ...(meta.supportsMenuSubMode ? { menuSubMode: "drilldown" as const } : {}),
    ...(meta.supportsNavMode ? { navMode: "drilldown" as const } : {}),
    ...(meta.supportsScrollProgressEdge
      ? { scrollProgressEdge: "top" as const }
      : {}),
  }
}

export function isPairCompatible(
  containerId: BuilderContainerId,
  contentId: BuilderContentId,
): boolean {
  return BUILDER_CONTENT_BY_ID[contentId].compatibleContainers.includes(
    containerId,
  )
}

export function getContainerCompatibility(
  containerId: BuilderContainerId,
  contentId: BuilderContentId,
): BuilderContainerCompatibility {
  const meta = BUILDER_CONTENT_BY_ID[contentId]
  if (meta.recommendedContainers.includes(containerId)) return "recommended"
  if (meta.compatibleContainers.includes(containerId)) return "compatible"
  return "switches-content"
}

export function getGroupedContainersForContent(
  contentId: BuilderContentId,
): GroupedBuilderContainers {
  const recommended = BUILDER_CONTENT_BY_ID[
    contentId
  ].recommendedContainers.map((id) => BUILDER_CONTAINER_BY_ID[id])
  const compatible: BuilderContainerMeta[] = []
  const switchesContent: BuilderContainerMeta[] = []
  for (const containerMeta of BUILDER_CONTAINER_CATALOG) {
    const compat = getContainerCompatibility(containerMeta.id, contentId)
    if (compat === "compatible") compatible.push(containerMeta)
    else if (compat === "switches-content") switchesContent.push(containerMeta)
  }
  return { recommended, compatible, switchesContent }
}

export function containerHasSettings(
  containerId: BuilderContainerId,
  contentId: BuilderContentId,
): boolean {
  const meta = BUILDER_CONTAINER_BY_ID[containerId]
  return (
    meta.supportsEdge ||
    meta.supportsAlign ||
    meta.supportsSwipeHandle ||
    meta.supportsCloseButton ||
    containerSupportsFooterClose(containerId, contentId) ||
    meta.supportsActionBarLayout ||
    pairSupportsStaged(containerId, contentId)
  )
}

export function contentHasSettings(
  contentId: BuilderContentId,
  containerId: BuilderContainerId,
): boolean {
  if (containerId === "none") return false
  const meta = BUILDER_CONTENT_BY_ID[contentId]
  if (
    meta.supportsTabsOrientation ||
    meta.supportsScrollProgressEdge ||
    meta.supportsBreadcrumbMaxItems
  ) {
    return true
  }
  if (meta.supportsMenuSubMode) return !isNativeMenuContainer(containerId)
  if (meta.supportsNavMode) return containerId !== "navigation-menu"
  return false
}

export function isContainerCustomized(
  assignment: BuilderContainerAssignment,
  contentId: BuilderContentId,
): boolean {
  const meta = BUILDER_CONTAINER_BY_ID[assignment.id]
  return (
    (meta.supportsEdge &&
      assignment.edge !== undefined &&
      assignment.edge !== meta.defaultEdge) ||
    (meta.supportsAlign &&
      assignment.align !== undefined &&
      assignment.align !== "start") ||
    (meta.supportsSwipeHandle &&
      assignment.showSwipeHandle !== undefined &&
      assignment.showSwipeHandle !== true) ||
    (meta.supportsCloseButton &&
      assignment.showCloseButton !== undefined &&
      assignment.showCloseButton !== (meta.defaultShowCloseButton ?? true)) ||
    (containerSupportsFooterClose(assignment.id, contentId) &&
      assignment.showFooterClose !== undefined &&
      assignment.showFooterClose !== true) ||
    (meta.supportsActionBarLayout &&
      ((assignment.actionBarPosition !== undefined &&
        assignment.actionBarPosition !== "bottom") ||
        (assignment.actionBarAnchor !== undefined &&
          assignment.actionBarAnchor !== "center"))) ||
    (pairSupportsStaged(assignment.id, contentId) && Boolean(assignment.staged))
  )
}

export function isContentCustomized(
  assignment: BuilderContentAssignment,
  bp: Breakpoint,
  containerId?: BuilderContainerId,
): boolean {
  const meta = BUILDER_CONTENT_BY_ID[assignment.id]
  return (
    (meta.supportsTabsOrientation &&
      assignment.orientation !== undefined &&
      assignment.orientation !== "horizontal") ||
    (meta.supportsMenuSubMode &&
      assignment.menuSubMode !== undefined &&
      assignment.menuSubMode !== "drilldown") ||
    (meta.supportsNavMode &&
      assignment.navMode !== undefined &&
      assignment.navMode !== "drilldown") ||
    (meta.supportsScrollProgressEdge &&
      assignment.scrollProgressEdge !== undefined &&
      assignment.scrollProgressEdge !== "top") ||
    (meta.supportsBreadcrumbMaxItems &&
      assignment.breadcrumbMaxItems !== undefined &&
      assignment.breadcrumbMaxItems !==
        getDefaultBreadcrumbMaxItems(bp, containerId))
  )
}

export function summarizeContainerSettings(
  assignment: BuilderContainerAssignment,
  contentId: BuilderContentId,
): string {
  const meta = BUILDER_CONTAINER_BY_ID[assignment.id]
  const parts: string[] = []
  if (meta.supportsEdge) {
    parts.push(capitalizeWord(assignment.edge ?? meta.defaultEdge ?? "bottom"))
  }
  if (meta.supportsAlign)
    parts.push(capitalizeWord(assignment.align ?? "start"))
  if (meta.supportsActionBarLayout) {
    parts.push(capitalizeWord(assignment.actionBarPosition ?? "bottom"))
    parts.push(capitalizeWord(assignment.actionBarAnchor ?? "center"))
  }
  if (meta.supportsSwipeHandle && (assignment.showSwipeHandle ?? true)) {
    parts.push("Handle")
  }
  if (
    meta.supportsCloseButton &&
    (assignment.showCloseButton ?? meta.defaultShowCloseButton ?? true)
  ) {
    parts.push("Corner ×")
  }
  if (
    containerSupportsFooterClose(assignment.id, contentId) &&
    (assignment.showFooterClose ?? true)
  ) {
    parts.push("Footer close")
  }
  if (pairSupportsStaged(assignment.id, contentId)) {
    parts.push(assignment.staged ? "Staged draft" : "Immediate")
  }
  return parts.join(" · ")
}

export function summarizeContentSettings(
  assignment: BuilderContentAssignment,
): string {
  const meta = BUILDER_CONTENT_BY_ID[assignment.id]
  if (meta.supportsTabsOrientation) {
    return (assignment.orientation ?? "horizontal") === "vertical"
      ? "Vertical"
      : "Horizontal"
  }
  if (meta.supportsMenuSubMode) {
    return (assignment.menuSubMode ?? "drilldown") === "nested-drawer"
      ? "Nested Drawer"
      : "Drilldown"
  }
  if (meta.supportsNavMode) {
    const mode = assignment.navMode ?? "drilldown"
    return mode === "accordion"
      ? "Accordion"
      : mode === "nested-drawer"
        ? "Nested Drawer"
        : "Drilldown"
  }
  if (meta.supportsScrollProgressEdge) {
    return capitalizeWord(assignment.scrollProgressEdge ?? "top")
  }
  if (meta.supportsBreadcrumbMaxItems) {
    if (assignment.breadcrumbMaxItems === undefined) {
      return "Auto (2 → 3 → 4 → All)"
    }
    return Number.isFinite(assignment.breadcrumbMaxItems)
      ? `Max: ${assignment.breadcrumbMaxItems} items`
      : "Max: All"
  }
  return ""
}

function buildEffectivePair(
  container: BuilderContainerAssignment,
  content: BuilderContentAssignment,
): EffectiveBuilderPair | null {
  if (container.id === "none") return null
  return {
    container,
    content,
    staged:
      pairSupportsStaged(container.id, content.id) && Boolean(container.staged),
    usesNativePopup:
      container.id === "popover" &&
      BUILDER_CONTENT_BY_ID[content.id].supportsNativePopup,
  }
}

function effectivePairSignature(pair: EffectiveBuilderPair | null): string {
  if (pair === null) return "none"
  const { container: c, content: k, staged, usesNativePopup } = pair
  const cMeta = BUILDER_CONTAINER_BY_ID[c.id]
  const kMeta = BUILDER_CONTENT_BY_ID[k.id]
  return [
    c.id,
    cMeta.supportsEdge ? (c.edge ?? cMeta.defaultEdge ?? "") : "",
    cMeta.supportsAlign ? (c.align ?? "start") : "",
    cMeta.supportsSwipeHandle ? String(c.showSwipeHandle ?? true) : "",
    cMeta.supportsCloseButton
      ? String(c.showCloseButton ?? cMeta.defaultShowCloseButton ?? true)
      : "",
    containerSupportsFooterClose(c.id, k.id)
      ? String(c.showFooterClose ?? true)
      : "",
    cMeta.supportsActionBarLayout ? (c.actionBarPosition ?? "bottom") : "",
    cMeta.supportsActionBarLayout ? (c.actionBarAnchor ?? "center") : "",
    String(staged),
    String(usesNativePopup),
    k.id,
    kMeta.supportsTabsOrientation ? (k.orientation ?? "horizontal") : "",
    kMeta.supportsMenuSubMode && !isNativeMenuContainer(c.id)
      ? (k.menuSubMode ?? "drilldown")
      : "",
    kMeta.supportsNavMode && c.id !== "navigation-menu"
      ? (k.navMode ?? "drilldown")
      : "",
    kMeta.supportsScrollProgressEdge ? (k.scrollProgressEdge ?? "top") : "",
  ].join("|")
}

export function resolveBuilderCascade(
  config: AdaptiveBuilderConfig,
): Readonly<Record<Breakpoint, ResolvedBuilderTier>> {
  let activeContainer = config.tiers.base.container
  let activeContainerSource: Breakpoint = "base"
  let activeContent = config.tiers.base.content
  let activeContentSource: Breakpoint = "base"
  let prevSignature: string | null = null

  const step = (bp: Breakpoint): ResolvedBuilderTier => {
    const slot = config.tiers[bp]
    const explicitContainer = slot.container ?? null
    const explicitContent = slot.content ?? null
    if (explicitContainer !== null) {
      activeContainer = explicitContainer
      activeContainerSource = bp
    }
    if (explicitContent !== null) {
      activeContent = explicitContent
      activeContentSource = bp
    }
    const effectivePair = buildEffectivePair(activeContainer, activeContent)
    const signature = effectivePairSignature(effectivePair)
    const isTransition = bp === "base" || signature !== prevSignature
    prevSignature = signature
    return {
      breakpoint: bp,
      container: {
        value: activeContainer,
        sourceBreakpoint: activeContainerSource,
        isExplicit: explicitContainer !== null,
      },
      content: {
        value: activeContent,
        sourceBreakpoint: activeContentSource,
        isExplicit: explicitContent !== null,
      },
      hasExplicitChange: explicitContainer !== null || explicitContent !== null,
      isTransition,
      effectivePair,
    }
  }

  return Object.freeze({
    base: step("base"),
    sm: step("sm"),
    md: step("md"),
    lg: step("lg"),
    xl: step("xl"),
    "2xl": step("2xl"),
  })
}

type MutableTiers = {
  base: BuilderBaseTierSlot
} & Record<BuilderOverrideBreakpoint, BuilderOverrideTierSlot>

interface TierAdjustment {
  readonly bp: Breakpoint
  readonly containerId: BuilderContainerId
  readonly contentId: BuilderContentId
}

function cloneTiers(config: AdaptiveBuilderConfig): MutableTiers {
  return {
    base: { ...config.tiers.base },
    sm: { ...config.tiers.sm },
    md: { ...config.tiers.md },
    lg: { ...config.tiers.lg },
    xl: { ...config.tiers.xl },
    "2xl": { ...config.tiers["2xl"] },
  }
}

function patchTier(
  tiers: MutableTiers,
  bp: Breakpoint,
  patch: BuilderOverrideTierSlot,
): void {
  if (bp === "base") {
    tiers.base = {
      container: patch.container ?? tiers.base.container,
      content: patch.content ?? tiers.base.content,
    }
    return
  }
  tiers[bp] = { ...tiers[bp], ...patch }
}

function pickCompatibleContainer(
  contentId: BuilderContentId,
  bp: Breakpoint,
): BuilderContainerId {
  const meta = BUILDER_CONTENT_BY_ID[contentId]
  return bp === "base"
    ? meta.recommendedContainers[0]
    : meta.defaultDesktopContainer
}

function formatContainerAdjustments(
  adjustments: readonly TierAdjustment[],
  verb: "Adjusted" | "Pinned",
): string | null {
  if (adjustments.length === 0) return null
  const first = adjustments[0]!
  if (adjustments.length === 1) {
    return `${verb} ${first.bp} Container to ${BUILDER_CONTAINER_BY_ID[first.containerId].shortLabel} for ${BUILDER_CONTENT_BY_ID[first.contentId].shortLabel}`
  }
  if (
    adjustments.every(
      (item) =>
        item.containerId === first.containerId &&
        item.contentId === first.contentId,
    )
  ) {
    const bps = adjustments.map((item) => item.bp).join(", ")
    return `${verb} ${bps} Containers to ${BUILDER_CONTAINER_BY_ID[first.containerId].shortLabel} for ${BUILDER_CONTENT_BY_ID[first.contentId].shortLabel}`
  }
  const details = adjustments
    .map(
      (item) =>
        `${item.bp} → ${BUILDER_CONTAINER_BY_ID[item.containerId].shortLabel}`,
    )
    .join(", ")
  return `${verb} Containers (${details})`
}

function repairIncompatibleTiers(
  config: AdaptiveBuilderConfig,
  tiers: MutableTiers,
  startIndex = 0,
): {
  readonly config: AdaptiveBuilderConfig
  readonly adjustments: readonly TierAdjustment[]
} {
  const adjustments: TierAdjustment[] = []
  let current: AdaptiveBuilderConfig = { ...config, tiers }
  for (let i = startIndex; i < BUILDER_BREAKPOINTS.length; i += 1) {
    const bp = BUILDER_BREAKPOINTS[i]!
    const tier = resolveBuilderCascade(current)[bp]
    if (!isPairCompatible(tier.container.value.id, tier.content.value.id)) {
      const replacementId = pickCompatibleContainer(tier.content.value.id, bp)
      patchTier(tiers, bp, {
        container: createDefaultContainer(replacementId, tier.content.value.id),
      })
      adjustments.push({
        bp,
        containerId: replacementId,
        contentId: tier.content.value.id,
      })
      current = { ...config, tiers }
    }
  }
  return { config: current, adjustments }
}

export function reconcileContainerEdit(
  config: AdaptiveBuilderConfig,
  bp: Breakpoint,
  nextContainerId: BuilderContainerId | null,
): BuilderReconcileResult {
  if (bp === "base" && nextContainerId === null) {
    return { config, notice: null }
  }

  const prevResolved = resolveBuilderCascade(config)
  const tiers = cloneTiers(config)
  const bpIndex = BUILDER_BREAKPOINTS.indexOf(bp)
  const notices: string[] = []

  if (nextContainerId === null) {
    patchTier(tiers, bp, { container: null })
    const cleared = resolveBuilderCascade({ ...config, tiers })[bp]
    if (
      !isPairCompatible(cleared.container.value.id, cleared.content.value.id)
    ) {
      patchTier(tiers, bp, { content: null })
      const inherited = resolveBuilderCascade({ ...config, tiers })[bp].content
        .value
      notices.push(
        `Reset ${bp} Content to inherit ${BUILDER_CONTENT_BY_ID[inherited.id].shortLabel} for ${BUILDER_CONTAINER_BY_ID[cleared.container.value.id].shortLabel}`,
      )
    }
    const { config: repaired, adjustments } = repairIncompatibleTiers(
      config,
      tiers,
      bpIndex,
    )
    const pinNotice = formatContainerAdjustments(adjustments, "Pinned")
    if (pinNotice !== null) notices.push(pinNotice)
    return {
      config: repaired,
      notice: notices.length > 0 ? notices.join(" · ") : null,
    }
  }

  const currentTier = prevResolved[bp]
  let resolvedContentId = currentTier.content.value.id
  if (!isPairCompatible(nextContainerId, resolvedContentId)) {
    const targetContentId =
      BUILDER_CONTAINER_BY_ID[nextContainerId].canonicalContent
    const hasOverrideContent = BUILDER_OVERRIDE_BREAKPOINTS.some((obp) =>
      Boolean(config.tiers[obp].content),
    )
    const targetBp: Breakpoint = hasOverrideContent ? bp : "base"
    patchTier(tiers, targetBp, {
      content: createDefaultContent(targetContentId, targetBp),
    })
    resolvedContentId = targetContentId
    const prefix = targetBp === "base" ? "" : `${targetBp} `
    notices.push(
      `Switched ${prefix}Content to ${BUILDER_CONTENT_BY_ID[targetContentId].shortLabel} for ${BUILDER_CONTAINER_BY_ID[nextContainerId].label}`,
    )
  }

  patchTier(tiers, bp, {
    container:
      currentTier.container.value.id === nextContainerId
        ? { ...currentTier.container.value }
        : createDefaultContainer(nextContainerId, resolvedContentId),
  })

  const { config: repaired, adjustments } = repairIncompatibleTiers(
    config,
    tiers,
    0,
  )
  const repairNotice = formatContainerAdjustments(
    adjustments,
    notices.length > 0 ? "Adjusted" : "Pinned",
  )
  if (repairNotice !== null) notices.push(repairNotice)
  return {
    config: repaired,
    notice: notices.length > 0 ? notices.join(" · ") : null,
  }
}

export function reconcileContentEdit(
  config: AdaptiveBuilderConfig,
  bp: Breakpoint,
  nextContentId: BuilderContentId | null,
): BuilderReconcileResult {
  if (bp === "base" && nextContentId === null) {
    return { config, notice: null }
  }
  const prevResolved = resolveBuilderCascade(config)
  const tiers = cloneTiers(config)
  if (nextContentId === null) {
    patchTier(tiers, bp, { content: null })
  } else {
    const current = prevResolved[bp].content.value
    patchTier(tiers, bp, {
      content:
        current.id === nextContentId
          ? { ...current }
          : createDefaultContent(nextContentId, bp),
    })
  }
  const { config: repaired, adjustments } = repairIncompatibleTiers(
    config,
    tiers,
    BUILDER_BREAKPOINTS.indexOf(bp),
  )
  return {
    config: repaired,
    notice: formatContainerAdjustments(adjustments, "Adjusted"),
  }
}

export function pairUsesDrilldown(pair: EffectiveBuilderPair): boolean {
  const { container, content } = pair
  if (content.id === "drilldown") return true
  if (content.id === "menu-list") {
    return (
      !isNativeMenuContainer(container.id) &&
      (content.menuSubMode ?? "drilldown") === "drilldown"
    )
  }
  if (content.id === "nav-list") {
    return (
      container.id !== "navigation-menu" &&
      (content.navMode ?? "drilldown") === "drilldown"
    )
  }
  return false
}

export function pairUsesStagedValueHook(pair: EffectiveBuilderPair): boolean {
  return (
    pair.staged &&
    !(pair.usesNativePopup && isNativeStagedTemporalContent(pair.content.id))
  )
}

function someResolvedPair(
  resolved: Readonly<Record<Breakpoint, ResolvedBuilderTier>>,
  predicate: (pair: EffectiveBuilderPair) => boolean,
): boolean {
  return BUILDER_BREAKPOINTS.some((bp) => {
    const pair = resolved[bp].effectivePair
    return pair !== null && predicate(pair)
  })
}

function someEffectivePair(
  config: AdaptiveBuilderConfig,
  predicate: (pair: EffectiveBuilderPair) => boolean,
): boolean {
  return someResolvedPair(resolveBuilderCascade(config), predicate)
}

export function configUsesOverlay(config: AdaptiveBuilderConfig): boolean {
  return someEffectivePair(
    config,
    (pair) => BUILDER_CONTAINER_BY_ID[pair.container.id].usesOverlayHook,
  )
}

export function configUsesSelection(config: AdaptiveBuilderConfig): boolean {
  return someEffectivePair(
    config,
    (pair) => pair.content.id === "accordion" || pair.content.id === "tabs",
  )
}

export function configUsesDrilldown(config: AdaptiveBuilderConfig): boolean {
  return someEffectivePair(config, pairUsesDrilldown)
}

export function configUsesStagedValue(config: AdaptiveBuilderConfig): boolean {
  return someEffectivePair(config, pairUsesStagedValueHook)
}

export function configUsesBreadcrumbCollapse(
  config: AdaptiveBuilderConfig,
): boolean {
  return someEffectivePair(config, (pair) => pair.content.id === "breadcrumb")
}

function resolveTierBreadcrumbMaxItems(
  resolved: Readonly<Record<Breakpoint, ResolvedBuilderTier>>,
  bp: Breakpoint,
): number {
  const tier = resolved[bp]
  const containerId = tier.container.value.id
  const explicitMax = tier.content.value.breadcrumbMaxItems
  if (explicitMax !== undefined) {
    if (
      containerId === "inline" &&
      !tier.content.isExplicit &&
      resolved[tier.content.sourceBreakpoint].container.value.id !== "inline"
    ) {
      return Infinity
    }
    return explicitMax
  }
  return getDefaultBreadcrumbMaxItems(bp, containerId)
}

export function getEffectiveBreadcrumbMaxItems(
  config: AdaptiveBuilderConfig,
  bp: Breakpoint,
): number {
  return resolveTierBreadcrumbMaxItems(resolveBuilderCascade(config), bp)
}

export function getEffectiveBreadcrumbCollapseMap(
  config: AdaptiveBuilderConfig,
): Partial<Record<Breakpoint, number>> {
  const resolved = resolveBuilderCascade(config)
  const map: Partial<Record<Breakpoint, number>> = {}
  let lastMaxItems: number | undefined
  for (const bp of BUILDER_BREAKPOINTS) {
    const pair = resolved[bp].effectivePair
    if (pair === null || pair.content.id !== "breadcrumb") continue
    const maxItems = resolveTierBreadcrumbMaxItems(resolved, bp)
    if (lastMaxItems === undefined || maxItems !== lastMaxItems) {
      map[bp] = maxItems
      lastMaxItems = maxItems
    }
  }
  return map
}

export function buildSimulatedBreakpoints(
  activeBreakpoint: Breakpoint,
): Readonly<Record<BuilderOverrideBreakpoint, string>> {
  const activeIdx = BUILDER_BREAKPOINTS.indexOf(activeBreakpoint)
  return Object.freeze({
    sm: activeIdx >= 1 ? "1px" : "99991px",
    md: activeIdx >= 2 ? "2px" : "99992px",
    lg: activeIdx >= 3 ? "3px" : "99993px",
    xl: activeIdx >= 4 ? "4px" : "99994px",
    "2xl": activeIdx >= 5 ? "5px" : "99995px",
  })
}

export function getRealBreakpoints(): typeof responsiveBreakpoints {
  return responsiveBreakpoints
}

export function edgeToSwipeDirection(
  edge: EdgeDirection = "bottom",
): "down" | "up" | "left" | "right" {
  switch (edge) {
    case "bottom":
      return "down"
    case "top":
      return "up"
    case "left":
      return "left"
    case "right":
      return "right"
    default: {
      const _exhaustive: never = edge
      return _exhaustive
    }
  }
}

export type PersistentTriggerHostKind = "menubar" | "context-menu" | "select"

const PERSISTENT_ADAPTED_SURFACES = new Set<BuilderContainerId>([
  "drawer",
  "drawer-keyboard-shell",
  "sheet",
  "dialog",
])

/**
 * Detects when a synced responsive configuration keeps one persistent stock
 * trigger host (`Menubar`, `ContextMenu`, or `Select`) mounted across every
 * breakpoint while `<Adaptive overlay={overlay} />` swaps only the overlay
 * surface via `useAdaptiveOverlay().getNativeRootProps()`.
 */
export function resolvePersistentTriggerHost(
  config: AdaptiveBuilderConfig,
  resolved: Readonly<Record<Breakpoint, ResolvedBuilderTier>>,
): PersistentTriggerHostKind | null {
  if (!config.includeOverlaySync) return null
  const pairs = BUILDER_BREAKPOINTS.map((bp) => resolved[bp])
    .filter((tier) => tier.isTransition && tier.effectivePair !== null)
    .map((tier) => tier.effectivePair!)
  if (pairs.length < 2) return null

  const hasAdaptedSurface = pairs.some((pair) =>
    PERSISTENT_ADAPTED_SURFACES.has(pair.container.id),
  )
  if (!hasAdaptedSurface) return null

  if (
    pairs.some((pair) => pair.container.id === "menubar") &&
    pairs.every(
      (pair) =>
        pair.content.id === "menu-list" &&
        (pair.container.id === "menubar" ||
          PERSISTENT_ADAPTED_SURFACES.has(pair.container.id)),
    )
  ) {
    return "menubar"
  }

  if (
    pairs.some((pair) => pair.container.id === "context-menu") &&
    pairs.every(
      (pair) =>
        pair.content.id === "menu-list" &&
        (pair.container.id === "context-menu" ||
          PERSISTENT_ADAPTED_SURFACES.has(pair.container.id)),
    )
  ) {
    return "context-menu"
  }

  if (
    pairs.some(
      (pair) => pair.content.id === "select" && pair.usesNativePopup,
    ) &&
    pairs.every(
      (pair) =>
        pair.content.id === "select" &&
        (pair.usesNativePopup ||
          PERSISTENT_ADAPTED_SURFACES.has(pair.container.id)),
    )
  ) {
    return "select"
  }

  return null
}

export function generateInstallCommand(
  config: AdaptiveBuilderConfig,
  options: CliCommandOptions = {},
): string {
  const resolved = resolveBuilderCascade(config)
  const pkgs = new Set<string>(["@systheme/adaptive"])
  if (
    config.includeOverlaySync &&
    someResolvedPair(
      resolved,
      (pair) => BUILDER_CONTAINER_BY_ID[pair.container.id].usesOverlayHook,
    )
  ) {
    pkgs.add("@systheme/use-adaptive-overlay")
  }
  const hasStockDialogOrSheet = someResolvedPair(
    resolved,
    (pair) => pair.container.id === "dialog" || pair.container.id === "sheet",
  )
  const hasTransitiveOverlayCss = someResolvedPair(
    resolved,
    (pair) =>
      pair.container.id === "drawer-keyboard-shell" ||
      pair.container.id === "alert-drawer",
  )
  const activeTransitionCount = BUILDER_BREAKPOINTS.filter(
    (bp) => resolved[bp].isTransition && resolved[bp].effectivePair !== null,
  ).length
  if (
    hasStockDialogOrSheet &&
    activeTransitionCount > 1 &&
    !hasTransitiveOverlayCss
  ) {
    pkgs.add("@systheme/adaptive-overlay-css")
  }
  if (someResolvedPair(resolved, pairUsesDrilldown)) {
    pkgs.add("@systheme/use-drilldown")
  }
  if (someResolvedPair(resolved, pairUsesStagedValueHook)) {
    pkgs.add("@systheme/use-staged-value")
  }
  if (
    someResolvedPair(
      resolved,
      (pair) => pair.content.id === "accordion" || pair.content.id === "tabs",
    )
  ) {
    pkgs.add("@systheme/use-adaptive-selection")
  }
  if (someResolvedPair(resolved, (pair) => pair.content.id === "breadcrumb")) {
    pkgs.add("breadcrumb")
    pkgs.add("@systheme/use-breadcrumb-collapse")
  }

  for (const bp of BUILDER_BREAKPOINTS) {
    const pair = resolved[bp].effectivePair
    if (pair === null) continue
    if (!pair.usesNativePopup) {
      if (pair.content.id === "select") pkgs.add("radio-group")
      for (const pkg of BUILDER_CONTAINER_BY_ID[pair.container.id]
        .installPackages) {
        pkgs.add(pkg)
      }
    }
    for (const pkg of BUILDER_CONTENT_BY_ID[pair.content.id].installPackages) {
      pkgs.add(pkg)
    }
    if (
      pair.container.id === "inline" &&
      (pair.content.id === "form" || pair.content.id === "alert-confirm")
    ) {
      pkgs.add("card")
      pkgs.add("button")
    }
    if (pair.content.id === "breadcrumb" && pair.container.id !== "inline") {
      pkgs.add("@systheme/menu-list")
    }
  }

  const targets = [...pkgs].map((pkg) =>
    pkg.startsWith("@systheme/")
      ? formatRegistryTarget(pkg.slice("@systheme/".length), options)
      : pkg,
  )
  return `pnpm dlx shadcn@latest add ${targets.join(" ")}`
}

const DEFAULT_DRAWER = createDefaultContainer("drawer")
const STAGED_DRAWER: BuilderContainerAssignment = Object.freeze({
  ...DEFAULT_DRAWER,
  staged: true,
})
const DEFAULT_DRAWER_KB = createDefaultContainer("drawer-keyboard-shell")
const STAGED_DRAWER_KB: BuilderContainerAssignment = Object.freeze({
  ...DEFAULT_DRAWER_KB,
  staged: true,
})
const DEFAULT_SHEET = createDefaultContainer("sheet")
const DEFAULT_DIALOG = createDefaultContainer("dialog")
const DEFAULT_POPOVER = createDefaultContainer("popover")
const DEFAULT_INLINE = createDefaultContainer("inline")
const NATIVE_IMMEDIATE_POPOVER: BuilderContainerAssignment = Object.freeze({
  id: "popover",
  edge: "bottom",
  align: "start",
  staged: false,
})

function definePreset(
  id: string,
  label: string,
  category: Exclude<BuilderPresetCategory, "all">,
  summary: string,
  baseContainer: BuilderContainerAssignment,
  baseContent: BuilderContentId | BuilderContentAssignment,
  overrides: Partial<
    Record<BuilderOverrideBreakpoint, BuilderOverrideTierSlot>
  > = {},
  includeOverlaySync = true,
): AdaptiveBuilderPreset {
  const content: BuilderContentAssignment =
    typeof baseContent === "string"
      ? createDefaultContent(baseContent, "base")
      : baseContent
  return Object.freeze({
    id,
    label,
    category,
    summary,
    config: {
      tiers: {
        ...BUILDER_EMPTY_OVERRIDE_TIERS,
        ...overrides,
        base: { container: baseContainer, content },
      },
      includeOverlaySync,
    },
  })
}

export const ADAPTIVE_BUILDER_PRESETS: readonly AdaptiveBuilderPreset[] =
  Object.freeze([
    definePreset(
      "drawer-dialog",
      "Drawer → Dialog",
      "overlays",
      "Bottom Drawer on phones, centered Dialog from md.",
      DEFAULT_DRAWER,
      "form",
      { md: { container: DEFAULT_DIALOG } },
    ),
    definePreset(
      "drawer-sheet-dialog",
      "Drawer → Sheet → Dialog",
      "overlays",
      "3-way progressive overlay: bottom Drawer, right Sheet, Dialog.",
      DEFAULT_DRAWER,
      "form",
      { sm: { container: DEFAULT_SHEET }, lg: { container: DEFAULT_DIALOG } },
    ),
    definePreset(
      "drilldown-drawer-sheet-dialog",
      "Drilldown (Drawer → Sheet → Dialog)",
      "overlays",
      "Multi-view useDrilldown() stack preserved across bottom Drawer, right Sheet, and Dialog.",
      DEFAULT_DRAWER,
      "drilldown",
      { sm: { container: DEFAULT_SHEET }, lg: { container: DEFAULT_DIALOG } },
    ),
    definePreset(
      "drawer-popover",
      "Drawer → Popover",
      "overlays",
      "Bottom Drawer on phones, trigger-anchored Popover from md.",
      DEFAULT_DRAWER,
      "form",
      { md: { container: DEFAULT_POPOVER } },
    ),
    definePreset(
      "accordion-tabs",
      "Accordion → Tabs",
      "layout",
      "Synced stock Accordion on mobile, stock Tabs from md.",
      DEFAULT_INLINE,
      "accordion",
      { md: { content: createDefaultContent("tabs", "md") } },
    ),
    definePreset(
      "cards-table-split",
      "Cards → Table → Split",
      "layout",
      "Pure stateless layout switching in document flow (0 B overlay).",
      DEFAULT_INLINE,
      "card-list",
      {
        md: { content: { id: "data-table" } },
        xl: { content: { id: "split-workbench" } },
      },
    ),
    definePreset(
      "alert-drawer-dialog",
      "AlertDrawer → AlertDialog",
      "overlays",
      "Non-dismissible mobile AlertDrawer to desktop AlertDialog.",
      { id: "alert-drawer", edge: "bottom" },
      "alert-confirm",
      { md: { container: { id: "alert-dialog" } } },
    ),
    definePreset(
      "menu-list-dropdown",
      "MenuList → Dropdown",
      "menus-nav",
      "Shared MenuList in mobile Drawer adapting to stock DropdownMenu.",
      DEFAULT_DRAWER,
      "menu-list",
      { md: { container: { id: "dropdown-menu" } } },
    ),
    definePreset(
      "menu-list-context",
      "MenuList → ContextMenu",
      "menus-nav",
      "Touch Drawer MenuList adapting to right-click ContextMenu from md.",
      DEFAULT_DRAWER,
      "menu-list",
      { md: { container: { id: "context-menu" } } },
    ),
    definePreset(
      "menu-list-menubar",
      "MenuList → Menubar",
      "menus-nav",
      "Mobile Drawer MenuList adapting to desktop Menubar from md.",
      DEFAULT_DRAWER,
      "menu-list",
      { md: { container: { id: "menubar" } } },
    ),
    definePreset(
      "nav-list-navigation",
      "NavList → NavigationMenu",
      "menus-nav",
      "Polymorphic NavList in mobile Drawer adapting to desktop NavigationMenu.",
      DEFAULT_DRAWER,
      "nav-list",
      { md: { container: { id: "navigation-menu" } } },
    ),
    definePreset(
      "action-bar-drawer",
      "Drawer → ActionBar",
      "menus-nav",
      "Bulk selection Drawer on mobile adapting to floating ActionBar on desktop.",
      DEFAULT_DRAWER,
      "bulk-actions",
      { md: { container: createDefaultContainer("action-bar") } },
    ),
    definePreset(
      "navbar-scroll-progress",
      "Navbar → ScrollProgress",
      "menus-nav",
      "Scroll-reactive Navbar preview adapting to synchronized ScrollProgress on wide viewports.",
      DEFAULT_INLINE,
      "navbar",
      { lg: { content: createDefaultContent("scroll-progress", "lg") } },
    ),
    definePreset(
      "breadcrumb-collapse",
      "Breadcrumb Collapse (Drawer → Dropdown)",
      "menus-nav",
      "Stock Breadcrumb + useBreadcrumbCollapse: … opens bottom Drawer on mobile, DropdownMenu on md, expands fully inline on lg.",
      DEFAULT_DRAWER,
      "breadcrumb",
      {
        md: { container: { id: "dropdown-menu" } },
        lg: { container: DEFAULT_INLINE },
      },
    ),
    definePreset(
      "command-palette",
      "Command Palette (KB Drawer → Dialog)",
      "overlays",
      "Virtual-keyboard safe DrawerKeyboardShell hosting CommandPanel to desktop Dialog.",
      DEFAULT_DRAWER_KB,
      "command-panel",
      { md: { container: DEFAULT_DIALOG } },
    ),
    definePreset(
      "date-picker-staged",
      "Date Picker (Staged)",
      "pickers",
      "Staged Calendar (Apply/Cancel) in mobile Drawer adapting to immediate desktop Popover.",
      STAGED_DRAWER,
      "calendar",
      { md: { container: { ...DEFAULT_POPOVER, staged: false } } },
    ),
    definePreset(
      "date-time-picker",
      "DateTimePicker (Staged)",
      "pickers",
      "Staged DateTimePicker in mobile Drawer adapting to immediate native Popover.",
      STAGED_DRAWER,
      "date-time-picker",
      { md: { container: NATIVE_IMMEDIATE_POPOVER } },
    ),
    definePreset(
      "time-range-picker",
      "TimeRangePicker (Staged)",
      "pickers",
      "Staged TimeRangePicker in mobile Drawer adapting to immediate native Popover.",
      STAGED_DRAWER,
      "time-range-picker",
      { md: { container: NATIVE_IMMEDIATE_POPOVER } },
    ),
    definePreset(
      "faceted-filter-staged",
      "FacetedFilter (Staged)",
      "pickers",
      "Staged FacetedFilter in mobile Drawer adapting to immediate native Popover.",
      STAGED_DRAWER,
      "faceted-filter",
      { md: { container: NATIVE_IMMEDIATE_POPOVER } },
    ),
    definePreset(
      "combobox-inline-popup",
      "Combobox Inline → Popup",
      "pickers",
      "Staged inline Combobox in DrawerKeyboardShell adapting to immediate desktop Combobox popup.",
      STAGED_DRAWER_KB,
      "combobox",
      { md: { container: NATIVE_IMMEDIATE_POPOVER } },
    ),
    definePreset(
      "by-input-capability",
      "ByInput (Fine ↔ Coarse)",
      "layout",
      "Pointer-aware fine vs coarse branching driven by Input Capability override.",
      DEFAULT_INLINE,
      "by-input",
      {},
      false,
    ),
  ])

export const INITIAL_ADAPTIVE_BUILDER_CONFIG: AdaptiveBuilderConfig =
  ADAPTIVE_BUILDER_PRESETS[1]!.config

export { generateAdaptiveRuntimeCode } from "./adaptive-builder-codegen"
