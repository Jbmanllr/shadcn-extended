import {
  BREAKPOINTS,
  BREAKPOINT_MIN_WIDTH_PX,
  mapBreakpoints,
} from "../../shared/breakpoints"
import type { Breakpoint } from "@/lib/responsive-config"
import { isEdgeDirection } from "@/lib/runtime-primitives"
import { isPreviewSessionNonce } from "../../lib/preview/bridge"

import {
  defaultStudioPreset,
  studioPresetNames,
  type StudioPresetId,
} from "../../lib/studio-presets"
import {
  BUILDER_CONTAINER_BY_ID,
  BUILDER_CONTAINER_CATALOG,
  BUILDER_CONTENT_BY_ID,
  CONTENT_STATE_KEY,
  DEFAULT_BREADCRUMB_MAX_ITEMS,
  STUDIO_LAYOUTS,
  type StagedStateKey,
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

const STUDIO_OVERFLOW_MAX_WIDTH = 560

export type StudioOverflowKind = "navigation" | "breadcrumb"
export type StudioOverflowSurface = "drawer" | "dropdown"

export interface ResolvedStudioOverflow {
  readonly kind: StudioOverflowKind
  readonly navigation: boolean
  readonly width: number
  readonly minWidth: number
  readonly maxWidth: number
  readonly adaptive: boolean
  readonly responsive: Readonly<
    Partial<Record<Breakpoint, StudioOverflowSurface>>
  >
}

function getOverflowMinWidth(contentId: StudioContentId): number {
  return contentId === "nav-list" ? 64 : 128
}

export type OverlayFooterKind =
  "none" | "native-range" | "staged" | "confirm" | "save" | "close"

export type OverlaySessionChannel = "nav" | "menu" | "overlay"
export type StagedDraftBinding = "none" | "hook" | "native"

export interface OverlayFooterPolicy {
  readonly kind: OverlayFooterKind
  readonly allowsClose: boolean
  readonly showClose: boolean
  readonly dynamicStaged: boolean
  readonly immediateFallback: "close" | "none"
}

export interface OverlayFooterContext {
  readonly syncOverlay: boolean
  readonly sharedRange: boolean
  readonly stagedStateKey: StagedStateKey | undefined
}

export interface StudioPairPlan {
  readonly pair: EffectiveBuilderPair
  readonly sessionChannel: OverlaySessionChannel
  readonly bindDrilldown: boolean
  readonly stagedBinding: StagedDraftBinding
  readonly needsLocalOpen: boolean
  readonly footer: OverlayFooterPolicy
}

export interface ResolvedStudioBranch {
  readonly breakpoint: Breakpoint
  readonly plan: StudioPairPlan | null
}

export interface ActiveStudioBranch {
  readonly openingBreakpoint: Breakpoint
  readonly plan: StudioPairPlan | null
}

function capitalizeWord(value: string): string {
  return value.length === 0
    ? value
    : `${value[0]!.toUpperCase()}${value.slice(1)}`
}

// Only offer a plain layout once the current overlay session has withdrawn.
export function isLayoutContainer(containerId: BuilderContainerId): boolean {
  return containerId === "inline" || containerId === "action-bar"
}

function isNativeMenuContainer(containerId: BuilderContainerId): boolean {
  return (
    containerId === "dropdown-menu" ||
    containerId === "context-menu" ||
    containerId === "menubar"
  )
}

function pairUsesNativeStaging(pair: EffectiveBuilderPair): boolean {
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

function usesNativePopup(
  containerId: BuilderContainerId,
  contentId: BuilderContentId,
) {
  return (
    containerId === "popover" &&
    BUILDER_CONTENT_BY_ID[contentId].supportsNativePopup
  )
}

export function containerSupportsFooterClose(
  containerId: BuilderContainerId,
  contentId: BuilderContentId,
): boolean {
  return (
    BUILDER_CONTAINER_BY_ID[containerId].defaults.showFooterClose !==
      undefined && !usesNativePopup(containerId, contentId)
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

function getDefaultBreadcrumbMaxItems(
  bp: Breakpoint,
  containerId?: BuilderContainerId,
): number {
  return containerId === "inline" ? Infinity : DEFAULT_BREADCRUMB_MAX_ITEMS[bp]
}

export function createDefaultContainer(
  id: BuilderContainerId,
  contentId?: BuilderContentId,
): BuilderContainerAssignment {
  const { defaults } = BUILDER_CONTAINER_BY_ID[id]
  if (contentId !== undefined && !containerSupportsFooterClose(id, contentId)) {
    const { showFooterClose: _footer, ...applicable } = defaults
    return { id, ...applicable }
  }
  return { id, ...defaults }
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

function isStudioLayout(id: string): id is StudioLayoutId {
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
      width < getOverflowMinWidth(id) ||
      width > STUDIO_OVERFLOW_MAX_WIDTH)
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

function isPairCompatible(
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
  return (
    BUILDER_CONTAINER_BY_ID[containerId].hasPresentationSettings ||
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

export function summarizeContainerSettings({
  container,
  content,
  staged,
}: EffectiveBuilderPair): string {
  const parts: string[] = []
  if (container.edge) parts.push(capitalizeWord(container.edge))
  if (container.align) parts.push(capitalizeWord(container.align))
  if (container.actionBarPosition)
    parts.push(capitalizeWord(container.actionBarPosition))
  if (container.actionBarAnchor)
    parts.push(capitalizeWord(container.actionBarAnchor))
  if (container.showSwipeHandle) parts.push("Handle")
  if (container.showCloseButton) parts.push("Corner ×")
  if (container.showFooterClose) parts.push("Footer close")
  if (pairSupportsStaged(container.id, content.id)) {
    parts.push(staged ? "Staged draft" : "Immediate")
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
  assignment: BuilderContainerAssignment,
  content: BuilderContentAssignment,
): EffectiveBuilderPair | null {
  const { id } = assignment
  if (id === "none") return null
  const { defaults } = BUILDER_CONTAINER_BY_ID[id]
  const nativePopup = usesNativePopup(id, content.id)
  const staged =
    pairSupportsStaged(id, content.id) && Boolean(assignment.staged)
  let customized = staged
  function setting<K extends keyof typeof defaults>(key: K) {
    const fallback = defaults[key]
    if (fallback === undefined) return undefined
    const value = assignment[key] ?? fallback
    if (value !== fallback) customized = true
    return value
  }
  const container = {
    id,
    edge: setting("edge"),
    align: setting("align"),
    showSwipeHandle: setting("showSwipeHandle"),
    showCloseButton: setting("showCloseButton"),
    showFooterClose: nativePopup ? undefined : setting("showFooterClose"),
    actionBarPosition: setting("actionBarPosition"),
    actionBarAnchor: setting("actionBarAnchor"),
  }
  return {
    container,
    content,
    staged,
    usesNativePopup: nativePopup,
    customized,
  }
}

function effectivePairSignature(pair: EffectiveBuilderPair | null): string {
  if (pair === null) return "none"
  const { container: c, content: k, staged, usesNativePopup } = pair
  const kMeta = BUILDER_CONTENT_BY_ID[k.id]
  return [
    c.id,
    c.edge,
    c.align,
    c.showSwipeHandle,
    c.showCloseButton,
    c.showFooterClose,
    c.actionBarPosition,
    c.actionBarAnchor,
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
  let effectivePair: EffectiveBuilderPair | null = null
  let prevSignature: string | null = null

  const step = (bp: Breakpoint): ResolvedBuilderTier => {
    const surface = surfaces[bp]
    if (surface) {
      activeContainer = surface
      activeContainerSource = bp
    }
    const nextView = views[bp] ?? view
    let isTransition = false
    if (surface || nextView !== view) {
      view = nextView
      effectivePair = buildEffectivePair(activeContainer, {
        ...content,
        id: view,
      })
      const signature = effectivePairSignature(effectivePair)
      isTransition = signature !== prevSignature
      prevSignature = signature
    }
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
  { config, cascade, overflow }: ResolvedStudio,
  bp: Breakpoint,
  nextId: BuilderContainerId | null,
): AdaptiveBuilderConfig {
  if (nextId === null) {
    if (bp === "base" || !config.surfaces[bp]) return config
    const surfaces = { ...config.surfaces }
    delete surfaces[bp]
    return { ...config, surfaces }
  }
  if (overflow !== null) {
    if (nextId !== "drawer" && nextId !== "dropdown-menu") return config
    if (config.surfaces[bp]?.id === nextId) return config
    return {
      ...config,
      surfaces: { ...config.surfaces, [bp]: { id: nextId } },
    }
  }
  if (!isPairCompatible(nextId, config.content.id)) return config
  const current = cascade[bp].container.value
  const surface = current.id === nextId ? current : { id: nextId }
  return { ...config, surfaces: { ...config.surfaces, [bp]: surface } }
}

export function reconcileOverflowWidth(
  { config, overflow }: ResolvedStudio,
  width: number,
): AdaptiveBuilderConfig {
  if (overflow === null || !Number.isFinite(width)) return config
  const clamped = Math.min(
    overflow.maxWidth,
    Math.max(overflow.minWidth, Math.round(width)),
  )
  return clamped === overflow.width
    ? config
    : { ...config, overflowWidth: clamped }
}

export function patchContainerSettings(
  { config, cascade }: ResolvedStudio,
  bp: Breakpoint,
  patch?: Partial<Omit<BuilderContainerAssignment, "id">>,
): AdaptiveBuilderConfig {
  // Copy the editable assignment, including choices hidden by the current content.
  const assignment = cascade[bp].container.value
  const surface = patch ? { ...assignment, ...patch } : { id: assignment.id }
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
  const { overflowWidth: _overflowWidth, ...rest } = config
  return {
    config: { ...rest, content: createStudioContent(nextId), surfaces },
    notice: changes.length
      ? `Adjusted surfaces for ${studioContentLabel(nextId)}: ${changes.join(", ")}.`
      : null,
  }
}

function pairUsesDrilldown(pair: EffectiveBuilderPair): boolean {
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

function pairUsesStagedValueHook(pair: EffectiveBuilderPair): boolean {
  return pair.staged && !pairUsesNativeStaging(pair)
}

const LOCAL_OPEN_CONTENTS = new Set<BuilderContentId>([
  "nav-list",
  "menu-list",
  "bulk-actions",
  "alert-confirm",
  "breadcrumb",
])

/** True when an unsynced overlay needs controlled local open state so internal actions can dismiss it. */
export function pairNeedsLocalOpen(pair: EffectiveBuilderPair): boolean {
  const { id } = pair.container
  if (id === "dropdown-menu" || !BUILDER_CONTAINER_BY_ID[id].usesOverlayHook) {
    return false
  }
  return (
    CONTENT_STATE_KEY[pair.content.id] !== undefined ||
    LOCAL_OPEN_CONTENTS.has(pair.content.id)
  )
}

function resolvePairStagedBinding(
  pair: EffectiveBuilderPair,
  ctx: OverlayFooterContext,
): StagedDraftBinding {
  if (pair.container.id === "inline") return "none"
  const contentId = pair.content.id
  if (
    contentId === "time-range-picker" &&
    (ctx.sharedRange || pairUsesNativeStaging(pair))
  ) {
    return "native"
  }
  const stateKey = CONTENT_STATE_KEY[contentId]
  if (
    stateKey !== undefined &&
    ctx.stagedStateKey === stateKey &&
    (ctx.syncOverlay || pair.staged)
  ) {
    return "hook"
  }
  return pairUsesNativeStaging(pair) ? "native" : "none"
}

export function resolveOverlayFooter(
  pair: EffectiveBuilderPair,
  ctx: OverlayFooterContext,
): OverlayFooterPolicy {
  const contentId = pair.content.id
  const containerId = pair.container.id
  if (contentId === "breadcrumb") {
    return {
      kind: "none",
      allowsClose: false,
      showClose: false,
      dynamicStaged: false,
      immediateFallback: "none",
    }
  }
  const stagedBinding = resolvePairStagedBinding(pair, ctx)
  if (contentId === "time-range-picker" && stagedBinding === "native") {
    return {
      kind: "native-range",
      allowsClose: false,
      showClose: false,
      dynamicStaged: ctx.sharedRange,
      immediateFallback: "none",
    }
  }
  const isCalendarPopover =
    containerId === "popover" &&
    (contentId === "calendar" || contentId === "calendar-range")
  const allowsClose =
    !isCalendarPopover && (containerId !== "popover" || ctx.syncOverlay)
  const showClose = allowsClose && Boolean(pair.container.showFooterClose)
  if (stagedBinding === "hook") {
    return {
      kind: "staged",
      allowsClose,
      showClose,
      dynamicStaged: ctx.syncOverlay,
      immediateFallback: allowsClose ? "close" : "none",
    }
  }
  if (contentId === "alert-confirm") {
    return {
      kind: "confirm",
      allowsClose: true,
      showClose: true,
      dynamicStaged: false,
      immediateFallback: "none",
    }
  }
  if (contentId === "form") {
    return {
      kind: "save",
      allowsClose,
      showClose,
      dynamicStaged: false,
      immediateFallback: "none",
    }
  }
  if (!allowsClose) {
    return {
      kind: "none",
      allowsClose: false,
      showClose: false,
      dynamicStaged: false,
      immediateFallback: "none",
    }
  }
  return {
    kind: "close",
    allowsClose: true,
    showClose,
    dynamicStaged: false,
    immediateFallback: "none",
  }
}

function resolveOverflow(
  config: AdaptiveBuilderConfig,
  cascade: Readonly<Record<Breakpoint, ResolvedBuilderTier>>,
): ResolvedStudioOverflow | null {
  if (config.overflowWidth === undefined) return null
  const responsive: Partial<Record<Breakpoint, StudioOverflowSurface>> = {}
  let adaptive = false
  for (const bp of BREAKPOINTS) {
    const { isExplicit, value } = cascade[bp].container
    if (!isExplicit) continue
    const surface: StudioOverflowSurface =
      value.id === "drawer" ? "drawer" : "dropdown"
    responsive[bp] = surface
    if (surface === "drawer") adaptive = true
  }
  const navigation = config.content.id === "nav-list"
  return {
    kind: navigation ? "navigation" : "breadcrumb",
    navigation,
    width: config.overflowWidth,
    minWidth: getOverflowMinWidth(config.content.id),
    maxWidth: STUDIO_OVERFLOW_MAX_WIDTH,
    adaptive,
    responsive,
  }
}

function resolveDraftOwnership(
  pairs: readonly EffectiveBuilderPair[],
  syncOverlay: boolean,
) {
  // A layout or hidden tier ends a session. It cannot change who holds the
  // selection while the user moves between the remaining overlays.
  const overlays = pairs.filter((pair) =>
    pairSupportsStaged(pair.container.id, pair.content.id),
  )
  const sharedSession = syncOverlay && overlays.length > 1

  // Keep the range and its validation in one picker root above Adaptive.
  if (overlays[0]?.content.id === "time-range-picker") {
    return {
      sharedRange: sharedSession,
      stagedContentId: undefined,
      stagedStateKey: undefined,
    }
  }

  // Studio edits one selection. Even an immediate destination must be able to
  // continue a staged opening after the native Popover unmounts.
  const staged = overlays.find((pair) =>
    sharedSession ? pair.staged : pairUsesStagedValueHook(pair),
  )
  const stagedContentId = staged?.content.id
  return {
    sharedRange: false,
    stagedContentId,
    stagedStateKey: stagedContentId
      ? CONTENT_STATE_KEY[stagedContentId]
      : undefined,
  }
}

export type ResolvedStudio = ReturnType<typeof resolveStudio>

export function resolveStudio(config: AdaptiveBuilderConfig) {
  const cascade = resolveBuilderCascade(config)
  const overflow = resolveOverflow(config, cascade)
  const groups = groupSurfaceTiers(cascade)
  const transitionTiers = groups.map(([first]) => first)
  const pairs = transitionTiers
    .map((tier) => tier.effectivePair)
    .filter((pair) => pair !== null)
  const hasOverlay =
    overflow !== null
      ? overflow.adaptive
      : pairs.some(
          (pair) => BUILDER_CONTAINER_BY_ID[pair.container.id].usesOverlayHook,
        )
  const syncOverlay = hasOverlay && config.includeOverlaySync
  const { stagedContentId, stagedStateKey, sharedRange } =
    overflow !== null
      ? {
          sharedRange: false,
          stagedContentId: undefined,
          stagedStateKey: undefined,
        }
      : resolveDraftOwnership(pairs, syncOverlay)
  const usesBreadcrumbCollapse =
    overflow === null && pairs.some((pair) => pair.content.id === "breadcrumb")
  const runtimeCtx: OverlayFooterContext = {
    syncOverlay,
    sharedRange,
    stagedStateKey,
  }
  const planCache = new Map<EffectiveBuilderPair, StudioPairPlan>()
  const getPairPlan = (
    pair: EffectiveBuilderPair | null,
  ): StudioPairPlan | null => {
    if (pair === null) return null
    const cached = planCache.get(pair)
    if (cached) return cached
    const plan: StudioPairPlan = Object.freeze({
      pair,
      sessionChannel:
        pair.content.id === "nav-list"
          ? "nav"
          : pair.content.id === "menu-list"
            ? "menu"
            : "overlay",
      bindDrilldown:
        pair.content.id === "drilldown" &&
        BUILDER_CONTAINER_BY_ID[pair.container.id].usesOverlayHook &&
        pair.container.id !== "hover-card",
      stagedBinding: resolvePairStagedBinding(pair, runtimeCtx),
      needsLocalOpen: !syncOverlay && pairNeedsLocalOpen(pair),
      footer: resolveOverlayFooter(pair, runtimeCtx),
    })
    planCache.set(pair, plan)
    return plan
  }
  const plansByBreakpoint = mapBreakpoints((bp) =>
    getPairPlan(cascade[bp].effectivePair),
  )
  const transitionBranches: readonly ResolvedStudioBranch[] = groups.map(
    ([first]) => ({
      breakpoint: first.breakpoint,
      plan: getPairPlan(first.effectivePair),
    }),
  )
  const branchesByBreakpoint = mapBreakpoints((liveBp) => {
    const liveIndex = BREAKPOINTS.indexOf(liveBp)
    return groups.map(([first, ...changes]): ResolvedStudioBranch => {
      let current = first
      for (const tier of changes) {
        if (BREAKPOINTS.indexOf(tier.breakpoint) > liveIndex) break
        current = tier
      }
      return {
        breakpoint: first.breakpoint,
        plan: getPairPlan(current.effectivePair),
      }
    })
  })
  const activeBranchByBreakpoint = mapBreakpoints(
    (liveBp): ActiveStudioBranch => {
      const liveIndex = BREAKPOINTS.indexOf(liveBp)
      const liveBranches = branchesByBreakpoint[liveBp]
      let active = liveBranches[0]!
      for (const branch of liveBranches) {
        if (BREAKPOINTS.indexOf(branch.breakpoint) > liveIndex) break
        active = branch
      }
      return {
        openingBreakpoint: active.breakpoint,
        plan: active.plan,
      }
    },
  )
  return {
    config,
    cascade,
    overflow,
    groups,
    plansByBreakpoint,
    transitionBranches,
    branchesByBreakpoint,
    activeBranchByBreakpoint,
    hasOverlay,
    syncOverlay,
    hasSelection:
      overflow === null &&
      pairs.some(
        (pair) => pair.content.id === "accordion" || pair.content.id === "tabs",
      ),
    useDrilldownFlow: overflow === null && pairs.some(pairUsesDrilldown),
    useStagedFlow: stagedStateKey !== undefined,
    stagedContentId,
    stagedStateKey,
    usesLocalPicker:
      overflow === null &&
      transitionBranches.some((branch) => branch.plan?.needsLocalOpen === true),
    usesBreadcrumbCollapse,
    breadcrumbCollapseMap: usesBreadcrumbCollapse
      ? getEffectiveBreadcrumbCollapseMap(cascade)
      : {},
    sharedRange,
    persistentHost:
      overflow === null && config.includeOverlaySync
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
  ...createDefaultContainer("popover", "time-picker"),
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
      createDefaultContainer("alert-drawer"),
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
