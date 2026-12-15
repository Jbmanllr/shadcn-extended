import {
  BREAKPOINTS,
  BREAKPOINT_MIN_WIDTH_PX,
  mapBreakpoints,
} from "../../shared/breakpoints"
import type { Breakpoint } from "@/lib/responsive-config"
import { isEdgeDirection } from "@/lib/runtime-primitives"
import { isPreviewSessionNonce } from "../../lib/preview-protocol"
import {
  maxListWidth,
  minListWidth,
  overflowPolicy,
} from "./menus-nav/overflow/policy"

import {
  defaultStudioPreset,
  studioPresetNames,
  type StudioPresetId,
} from "../../lib/studio-presets"
import {
  BUILDER_CONTAINER_BY_ID,
  BUILDER_CONTAINER_CATALOG,
  BUILDER_CONTENT_BY_ID,
  DEFAULT_BREADCRUMB_MAX_ITEMS,
  STUDIO_LAYOUTS,
  type StudioContentId,
  type StudioLayoutId,
  type AdaptiveBuilderConfig,
  type AdaptiveBuilderPreset,
  type BuilderContainerAssignment,
  type BuilderContainerId,
  type BuilderContentAssignment,
  type BuilderContentId,
  type BuilderOverrideBreakpoint,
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

// Only offer a plain layout once the current overlay session has withdrawn.
export function isLayoutContainer(containerId: BuilderContainerId): boolean {
  return containerId === "inline" || containerId === "action-bar"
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

export function pairUsesNativeStaging(pair: EffectiveBuilderPair): boolean {
  // A single range bound only exists in the picker. Its own Apply must validate it.
  const id = pair.content.id
  return (
    pair.staged &&
    (id === "time-range-picker" ||
      (pair.usesNativePopup &&
        (id === "time-picker" ||
          id === "date-time-picker" ||
          id === "date-picker" ||
          id === "date-range-picker")))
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

export function isStudioLayout(id: string): id is StudioLayoutId {
  return Object.hasOwn(STUDIO_LAYOUTS, id)
}

export function isBuilderContainerId(id: string): id is BuilderContainerId {
  return Object.hasOwn(BUILDER_CONTAINER_BY_ID, id)
}

export function createStudioContent(
  id: StudioContentId,
): AdaptiveBuilderConfig["content"] {
  return isStudioLayout(id) ? { id } : createDefaultContent(id)
}

export function isStudioContentId(id: string): id is StudioContentId {
  return isStudioLayout(id) || Object.hasOwn(BUILDER_CONTENT_BY_ID, id)
}

export function isAdaptiveBuilderConfig(
  value: unknown,
): value is AdaptiveBuilderConfig {
  const isObj = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v)
  if (!isObj(value) || typeof value.includeOverlaySync !== "boolean")
    return false
  if (
    value.sessionNonce !== undefined &&
    !isPreviewSessionNonce(value.sessionNonce)
  )
    return false
  const { content, surfaces } = value
  if (!isObj(content) || !isObj(surfaces)) return false
  const id = content.id
  if (typeof id !== "string" || !isStudioContentId(id)) return false
  if (
    (content.orientation !== undefined &&
      content.orientation !== "horizontal" &&
      content.orientation !== "vertical") ||
    (content.menuSubMode !== undefined &&
      content.menuSubMode !== "drilldown" &&
      content.menuSubMode !== "nested-drawer") ||
    (content.navMode !== undefined &&
      content.navMode !== "accordion" &&
      content.navMode !== "drilldown" &&
      content.navMode !== "nested-drawer") ||
    (content.scrollProgressEdge !== undefined &&
      !isEdgeDirection(content.scrollProgressEdge)) ||
    (content.breadcrumbMaxItems !== undefined &&
      typeof content.breadcrumbMaxItems !== "number")
  )
    return false
  const width = value.overflowWidth
  if (
    width !== undefined &&
    ((id !== "nav-list" && id !== "breadcrumb") ||
      typeof width !== "number" ||
      !Number.isInteger(width) ||
      width < minListWidth(id) ||
      width > maxListWidth)
  )
    return false
  return BREAKPOINTS.every((bp) => {
    const surface = surfaces[bp]
    if (surface === undefined) return bp !== "base"
    if (
      !isObj(surface) ||
      typeof surface.id !== "string" ||
      !isBuilderContainerId(surface.id)
    )
      return false
    if (
      (surface.edge !== undefined && !isEdgeDirection(surface.edge)) ||
      (surface.align !== undefined && !isAlignment(surface.align)) ||
      (surface.actionBarAnchor !== undefined &&
        !isAlignment(surface.actionBarAnchor)) ||
      (surface.actionBarPosition !== undefined &&
        surface.actionBarPosition !== "top" &&
        surface.actionBarPosition !== "bottom") ||
      (surface.staged !== undefined && typeof surface.staged !== "boolean") ||
      (surface.showSwipeHandle !== undefined &&
        typeof surface.showSwipeHandle !== "boolean") ||
      (surface.showCloseButton !== undefined &&
        typeof surface.showCloseButton !== "boolean") ||
      (surface.showFooterClose !== undefined &&
        typeof surface.showFooterClose !== "boolean")
    )
      return false
    return width === undefined
      ? isPairCompatible(surface.id, id)
      : surface.id === "drawer" || surface.id === "dropdown-menu"
  })
}

function isAlignment(value: unknown) {
  return value === "start" || value === "center" || value === "end"
}

const layoutLabels: Record<StudioLayoutId, string> = {
  "accordion-tabs": "Accordion → Tabs",
  "cards-table-split": "Cards → Table → Split",
  "navbar-scroll-progress": "Navbar → Scroll Progress",
}

export function studioContentLabel(id: StudioContentId): string {
  return isStudioLayout(id) ? layoutLabels[id] : BUILDER_CONTENT_BY_ID[id].label
}

function baseView(id: StudioContentId): BuilderContentId {
  return isStudioLayout(id) ? STUDIO_LAYOUTS[id].base : id
}

export function isPairCompatible(
  containerId: BuilderContainerId,
  contentId: StudioContentId,
): boolean {
  // A surface may be inherited across a layout transition.
  const views = isStudioLayout(contentId)
    ? Object.values(STUDIO_LAYOUTS[contentId])
    : [contentId]
  return views.every((id) =>
    BUILDER_CONTENT_BY_ID[id].compatibleContainers.includes(containerId),
  )
}

export function getGroupedContainersForContent(
  contentId: StudioContentId,
): GroupedBuilderContainers {
  const { recommendedContainers } = BUILDER_CONTENT_BY_ID[baseView(contentId)]
  const recommended = recommendedContainers
    .filter((id) => isPairCompatible(id, contentId))
    .map((id) => BUILDER_CONTAINER_BY_ID[id])
  const compatible = BUILDER_CONTAINER_CATALOG.filter(
    ({ id }) =>
      !recommendedContainers.includes(id) && isPairCompatible(id, contentId),
  )
  return { recommended, compatible }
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
      assignment.breadcrumbMaxItems !== undefined)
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
  const { content, surfaces } = config
  const views: Partial<Record<Breakpoint, BuilderContentId>> = isStudioLayout(
    content.id,
  )
    ? STUDIO_LAYOUTS[content.id]
    : {}
  let view = baseView(content.id)
  let activeContainer = surfaces.base
  let activeContainerSource: Breakpoint = "base"
  let prevSignature: string | null = null

  const step = (bp: Breakpoint): ResolvedBuilderTier => {
    const surface = surfaces[bp]
    if (surface) {
      activeContainer = surface
      activeContainerSource = bp
    }
    view = views[bp] ?? view
    const effectivePair = buildEffectivePair(activeContainer, {
      ...content,
      id: view,
    })
    const signature = effectivePairSignature(effectivePair)
    const isTransition = bp === "base" || signature !== prevSignature
    prevSignature = signature
    return {
      breakpoint: bp,
      container: {
        value: activeContainer,
        sourceBreakpoint: activeContainerSource,
        isExplicit: surface !== undefined,
      },
      isTransition,
      effectivePair,
    }
  }

  return mapBreakpoints(step)
}

// Consecutive changes to presentation props belong to the same mounted
// surface. Content and commit policy can change the controls inside it.
function groupSurfaceTiers(
  resolved: Readonly<Record<Breakpoint, ResolvedBuilderTier>>,
) {
  const groups: [ResolvedBuilderTier, ...ResolvedBuilderTier[]][] = []
  for (const bp of BREAKPOINTS) {
    const tier = resolved[bp]
    if (!tier.isTransition) continue
    const group = groups.at(-1)
    const previous = group?.[0].effectivePair
    const pair = tier.effectivePair
    if (
      group &&
      previous &&
      pair &&
      previous.container.id === pair.container.id &&
      previous.content.id === pair.content.id &&
      previous.staged === pair.staged
    ) {
      group.push(tier)
    } else {
      groups.push([tier])
    }
  }
  return groups
}

export function reconcileContainerEdit(
  config: AdaptiveBuilderConfig,
  bp: Breakpoint,
  nextId: BuilderContainerId | null,
): AdaptiveBuilderConfig {
  if (nextId === null) {
    if (bp === "base" || !config.surfaces[bp]) return config
    const surfaces = { ...config.surfaces }
    delete surfaces[bp]
    return { ...config, surfaces }
  }
  if (!isPairCompatible(nextId, config.content.id)) return config
  const current = resolveBuilderCascade(config)[bp].container.value
  const surface =
    current.id === nextId
      ? current
      : createDefaultContainer(nextId, baseView(config.content.id))
  return { ...config, surfaces: { ...config.surfaces, [bp]: surface } }
}

export function reconcileContentEdit(
  config: AdaptiveBuilderConfig,
  nextId: StudioContentId,
): BuilderReconcileResult {
  if (nextId === config.content.id) return { config, notice: null }
  const view = baseView(nextId)
  const meta = BUILDER_CONTENT_BY_ID[view]
  const surfaces = { ...config.surfaces }
  const changes: string[] = []
  for (const bp of BREAKPOINTS) {
    const surface = surfaces[bp]
    if (!surface || isPairCompatible(surface.id, nextId)) continue
    const id =
      bp === "base"
        ? meta.recommendedContainers[0]
        : meta.defaultDesktopContainer
    surfaces[bp] = createDefaultContainer(id, view)
    changes.push(`${bp} → ${BUILDER_CONTAINER_BY_ID[id].shortLabel}`)
  }
  return {
    config: { ...config, content: createStudioContent(nextId), surfaces },
    notice: changes.length
      ? `Adjusted surfaces for ${studioContentLabel(nextId)}: ${changes.join(", ")}.`
      : null,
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
  return pair.staged && !pairUsesNativeStaging(pair)
}

// The two bounds and the active slot belong to one public picker root.
// Keep it above Adaptive while its panel changes presentation.
function sharesTimeRangePicker(tiers: readonly ResolvedBuilderTier[]) {
  const visible = tiers.filter((tier) => tier.effectivePair !== null)
  return (
    visible.length > 1 &&
    visible.every(
      ({ effectivePair: pair }) =>
        pair?.content.id === "time-range-picker" &&
        pair.container.id !== "inline" &&
        pair.container.id !== "hover-card",
    )
  )
}

export type ResolvedStudio = ReturnType<typeof resolveStudio>

export function resolveStudio(config: AdaptiveBuilderConfig) {
  const cascade = resolveBuilderCascade(config)
  const groups = groupSurfaceTiers(cascade)
  const transitionTiers = groups.map(([first]) => first)
  const pairs = transitionTiers
    .map((tier) => tier.effectivePair)
    .filter((pair) => pair !== null)
  const hasOverlay =
    config.overflowWidth !== undefined
      ? overflowPolicy(config).adaptive
      : pairs.some(
          (pair) => BUILDER_CONTAINER_BY_ID[pair.container.id].usesOverlayHook,
        )
  const syncOverlay = hasOverlay && config.includeOverlaySync
  const externalStagedContentIds = new Set(
    pairs.filter(pairUsesStagedValueHook).map((pair) => pair.content.id),
  )
  const usesBreadcrumbCollapse =
    config.overflowWidth === undefined &&
    pairs.some((pair) => pair.content.id === "breadcrumb")
  return {
    config,
    cascade,
    groups,
    transitionTiers,
    hasOverlay,
    syncOverlay,
    hasSelection: pairs.some(
      (pair) => pair.content.id === "accordion" || pair.content.id === "tabs",
    ),
    useDrilldownFlow: pairs.some(pairUsesDrilldown),
    useStagedFlow: externalStagedContentIds.size > 0,
    externalStagedContentIds,
    usesBreadcrumbCollapse,
    breadcrumbCollapseMap: getEffectiveBreadcrumbCollapseMap(cascade),
    sharedRange: syncOverlay && sharesTimeRangePicker(transitionTiers),
    persistentHost: config.includeOverlaySync
      ? resolvePersistentTriggerHost(pairs)
      : null,
  }
}

function getEffectiveBreadcrumbCollapseMap(
  resolved: ReturnType<typeof resolveBuilderCascade>,
) {
  const map: Partial<Record<Breakpoint, number>> = {}
  let lastMaxItems: number | undefined
  for (const bp of BREAKPOINTS) {
    const pair = resolved[bp].effectivePair
    if (pair === null || pair.content.id !== "breadcrumb") continue
    const maxItems =
      pair.content.breadcrumbMaxItems ??
      getDefaultBreadcrumbMaxItems(bp, pair.container.id)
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
  const activeIdx = BREAKPOINTS.indexOf(activeBreakpoint)
  const { base: _base, ...named } = mapBreakpoints(
    (_, index) => `${index <= activeIdx ? index : 99990 + index}px`,
  )
  return Object.freeze(named)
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
function resolvePersistentTriggerHost(
  pairs: readonly EffectiveBuilderPair[],
): PersistentTriggerHostKind | null {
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
  id: StudioPresetId,
  surface: string,
  summary: string,
  baseContainer: BuilderContainerAssignment,
  contentId: StudioContentId,
  overrides: Partial<
    Record<BuilderOverrideBreakpoint, BuilderContainerAssignment>
  > = {},
  includeOverlaySync = true,
): AdaptiveBuilderPreset {
  return Object.freeze({
    id,
    label: studioPresetNames[id],
    surface,
    summary,
    config: {
      content: createStudioContent(contentId),
      surfaces: { base: baseContainer, ...overrides },
      includeOverlaySync,
    },
  })
}

function overflowPreset(
  id: "navigation-menu-overflow" | "breadcrumb-overflow",
  summary: string,
): AdaptiveBuilderPreset {
  const navigation = id === "navigation-menu-overflow"
  const preset = definePreset(
    id,
    navigation ? "Navigation Menu" : "Breadcrumb",
    summary,
    DEFAULT_DRAWER,
    navigation ? "nav-list" : "breadcrumb",
    { md: { id: "dropdown-menu" } },
  )
  return {
    ...preset,
    config: {
      ...preset.config,
      content: navigation
        ? { id: "nav-list", navMode: "accordion" }
        : { id: "breadcrumb" },
      overflowWidth: navigation ? 144 : 208,
    },
  }
}

export const ADAPTIVE_BUILDER_PRESETS: readonly AdaptiveBuilderPreset[] =
  Object.freeze([
    definePreset(
      "drawer-right-dialog",
      "Dialog",
      `Edit the same form in a bottom Drawer, a right Drawer from ${BREAKPOINT_MIN_WIDTH_PX.md} px and a Dialog from ${BREAKPOINT_MIN_WIDTH_PX.lg} px.`,
      DEFAULT_DRAWER,
      "form",
      { md: { ...DEFAULT_DRAWER, edge: "right" }, lg: DEFAULT_DIALOG },
    ),
    definePreset(
      "drawer-sheet-dialog",
      "Dialog",
      `Use a bottom Drawer, a right Sheet from ${BREAKPOINT_MIN_WIDTH_PX.sm} px and a Dialog from ${BREAKPOINT_MIN_WIDTH_PX.lg} px.`,
      DEFAULT_DRAWER,
      "form",
      { sm: DEFAULT_SHEET, lg: DEFAULT_DIALOG },
    ),
    definePreset(
      "drawer-dialog",
      "Dialog",
      `Use a bottom Drawer on phones and a Dialog from ${BREAKPOINT_MIN_WIDTH_PX.md} px.`,
      DEFAULT_DRAWER,
      "form",
      { md: DEFAULT_DIALOG },
    ),
    definePreset(
      "drilldown-drawer-sheet-dialog",
      "Dialog",
      "Keep your place in nested settings across a Drawer, Sheet and Dialog.",
      DEFAULT_DRAWER,
      "drilldown",
      { sm: DEFAULT_SHEET, lg: DEFAULT_DIALOG },
    ),
    definePreset(
      "drawer-popover",
      "Popover",
      `Use a bottom Drawer on phones and a Popover beside the trigger from ${BREAKPOINT_MIN_WIDTH_PX.md} px.`,
      DEFAULT_DRAWER,
      "form",
      { md: DEFAULT_POPOVER },
    ),
    definePreset(
      "alert-drawer-dialog",
      "Alert Dialog",
      `Ask for confirmation in an Alert Drawer on phones or an Alert Dialog from ${BREAKPOINT_MIN_WIDTH_PX.md} px.`,
      { id: "alert-drawer", edge: "bottom" },
      "alert-confirm",
      { md: { id: "alert-dialog" } },
    ),
    definePreset(
      "menu-list-dropdown",
      "Dropdown Menu",
      "Open document actions in a Drawer or a Dropdown Menu.",
      DEFAULT_DRAWER,
      "menu-list",
      { md: { id: "dropdown-menu" } },
    ),
    definePreset(
      "menu-list-context",
      "Context Menu",
      `Use a Drawer on phones and right-click to open a Context Menu from ${BREAKPOINT_MIN_WIDTH_PX.md} px.`,
      DEFAULT_DRAWER,
      "menu-list",
      { md: { id: "context-menu" } },
    ),
    definePreset(
      "menu-list-menubar",
      "Menubar",
      "Keep File, Edit and View available as the menus switch to a Drawer.",
      DEFAULT_DRAWER,
      "menu-list",
      { md: { id: "menubar" } },
    ),
    overflowPreset(
      "navigation-menu-overflow",
      "Resize the bar to move Products in and out of More links. Only the hidden links switch between a dropdown and a Drawer.",
    ),
    overflowPreset(
      "breadcrumb-overflow",
      "Resize the trail to reveal parent folders. Settings stays in place while the hidden ancestors change Surface.",
    ),
    definePreset(
      "nav-list-navigation",
      "Navigation Menu",
      "Explore the same links in a Drawer and a Navigation Menu.",
      DEFAULT_DRAWER,
      "nav-list",
      { md: { id: "navigation-menu" } },
    ),
    definePreset(
      "action-bar-drawer",
      "Action Bar",
      "Select documents and act on them in a Drawer or a floating Action Bar.",
      DEFAULT_DRAWER,
      "bulk-actions",
      { md: createDefaultContainer("action-bar") },
    ),
    definePreset(
      "navbar-scroll-progress",
      "Layouts and input",
      "Replace a retractable Navbar with a reading progress bar on wide screens.",
      DEFAULT_INLINE,
      "navbar-scroll-progress",
    ),
    definePreset(
      "breadcrumb-collapse",
      "Breadcrumb",
      "Open collapsed links in a Drawer or a Dropdown Menu. See all links on wide screens.",
      DEFAULT_DRAWER,
      "breadcrumb",
      {
        md: { id: "dropdown-menu" },
        lg: DEFAULT_INLINE,
      },
    ),
    definePreset(
      "command-palette",
      "Dialog",
      "Find commands in a keyboard-aware Drawer or a Dialog.",
      DEFAULT_DRAWER_KB,
      "command-panel",
      { md: DEFAULT_DIALOG },
    ),
    definePreset(
      "date-picker-staged",
      "Popover",
      "Confirm the date in a Drawer or pick it directly in a Popover.",
      STAGED_DRAWER,
      "calendar",
      { md: { ...DEFAULT_POPOVER, staged: false } },
    ),
    definePreset(
      "date-field",
      "Popover",
      "Edit the day, month and year with the arrow keys.",
      STAGED_DRAWER,
      "date-field",
      { md: { ...DEFAULT_POPOVER, staged: false } },
    ),
    definePreset(
      "time-field",
      "Popover",
      "Edit hours and minutes independently.",
      STAGED_DRAWER,
      "time-field",
      { md: { ...DEFAULT_POPOVER, staged: false } },
    ),
    definePreset(
      "date-picker",
      "Popover",
      "Use the calendar or edit a date by segment.",
      STAGED_DRAWER,
      "date-picker",
      { md: NATIVE_IMMEDIATE_POPOVER },
    ),
    definePreset(
      "date-range-picker",
      "Popover",
      "Choose check-in and check-out on a shared calendar.",
      STAGED_DRAWER,
      "date-range-picker",
      { md: NATIVE_IMMEDIATE_POPOVER },
    ),
    definePreset(
      "date-time-picker",
      "Popover",
      "Choose a date and time together in a Drawer or a Popover.",
      STAGED_DRAWER,
      "date-time-picker",
      { md: NATIVE_IMMEDIATE_POPOVER },
    ),
    definePreset(
      "time-picker",
      "Popover",
      `Apply a time in a Drawer or pick it immediately in a Popover from ${BREAKPOINT_MIN_WIDTH_PX.md} px.`,
      STAGED_DRAWER,
      "time-picker",
      { md: NATIVE_IMMEDIATE_POPOVER },
    ),
    definePreset(
      "time-range-picker",
      "Popover",
      "Choose a start and end time in a Drawer or a Popover.",
      STAGED_DRAWER,
      "time-range-picker",
      { md: NATIVE_IMMEDIATE_POPOVER },
    ),
    definePreset(
      "faceted-filter-staged",
      "Popover",
      "Apply several filters in a Drawer or update them directly in a Popover.",
      STAGED_DRAWER,
      "faceted-filter",
      { md: NATIVE_IMMEDIATE_POPOVER },
    ),
    definePreset(
      "combobox-inline-popup",
      "Combobox",
      `Search in a keyboard-aware Drawer or use the Combobox popup from ${BREAKPOINT_MIN_WIDTH_PX.md} px.`,
      STAGED_DRAWER_KB,
      "combobox",
      { md: NATIVE_IMMEDIATE_POPOVER },
    ),
    definePreset(
      "accordion-tabs",
      "Layouts and input",
      "Keep the same section open when the accordion changes to tabs.",
      DEFAULT_INLINE,
      "accordion-tabs",
    ),
    definePreset(
      "cards-table-split",
      "Layouts and input",
      "Show cards on phones, a table on tablets and a split view on wide screens.",
      DEFAULT_INLINE,
      "cards-table-split",
    ),
    definePreset(
      "by-input-capability",
      "Layouts and input",
      "Try a fine or coarse pointer in the preview options.",
      DEFAULT_INLINE,
      "by-input",
      {},
      false,
    ),
  ])

export function getStudioPreset(id: StudioPresetId) {
  return ADAPTIVE_BUILDER_PRESETS.find((preset) => preset.id === id)!
}

export const INITIAL_ADAPTIVE_BUILDER_CONFIG =
  getStudioPreset(defaultStudioPreset).config
