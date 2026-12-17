import {
  GRID_BREAKPOINTS,
  type GridBreakpointClasses,
} from "@/components/ui/shadcn-extended/grid"
import {
  computeGridIntersections,
  resolveReservedIntersections,
  type GridFrameAttribute,
  type GridGuideCut,
  type GridGuidesAttribute,
  type GridInsetSpec,
  type GridIntersectionSnapshot,
  type GridMarkCoordInput,
  type GridMarkReservation,
  type GridVisibilityFlags,
} from "@/components/ui/shadcn-extended/grid-intersections-geometry"

const ZERO_INSET: GridInsetSpec = { px: 0, ratio: 0 }

const DEFAULT_VISIBILITY: GridVisibilityFlags = {
  frameBlockStartHidden: false,
  frameBlockEndHidden: false,
  frameInlineStartHidden: false,
  frameInlineEndHidden: false,
  guideHorizontalHidden: false,
  guideVerticalHidden: false,
}

function parsePx(raw: string | null | undefined): number {
  if (!raw || raw === "normal" || raw === "none" || raw === "auto") {
    return 0
  }
  const value = Number.parseFloat(raw)
  return Number.isFinite(value) ? value : 0
}

function parseTrackSizes(raw: string): number[] {
  if (!raw || raw === "none") {
    return []
  }
  const parts = raw.trim().split(/\s+/)
  const out: number[] = []
  for (let i = 0; i < parts.length; i += 1) {
    const val = Number.parseFloat(parts[i])
    if (Number.isFinite(val)) {
      out.push(val)
    }
  }
  return out
}

function parseInsetFallback(raw: string): GridInsetSpec {
  const trimmed = raw.trim()
  if (!trimmed || trimmed === "0" || trimmed === "0px") {
    return ZERO_INSET
  }
  if (trimmed.endsWith("%")) {
    const pct = Number.parseFloat(trimmed)
    return Number.isFinite(pct) && pct > 0
      ? { px: 0, ratio: pct / 100 }
      : ZERO_INSET
  }
  const px = Number.parseFloat(trimmed)
  return Number.isFinite(px) && px > 0 ? { px, ratio: 0 } : ZERO_INSET
}

function parseFrameAttribute(value: string | null): GridFrameAttribute {
  if (value === "all" || value === "horizontal" || value === "vertical") {
    return value
  }
  return "none"
}

function parseGuidesAttribute(value: string | null): GridGuidesAttribute {
  if (value === "both" || value === "horizontal" || value === "vertical") {
    return value
  }
  return "none"
}

function decodeVisibilityMask(mask: number): GridVisibilityFlags {
  const safe = mask < 0 ? 0 : mask
  return {
    frameBlockStartHidden: (safe & 1) !== 0,
    frameBlockEndHidden: (safe & 2) !== 0,
    frameInlineStartHidden: (safe & 4) !== 0,
    frameInlineEndHidden: (safe & 8) !== 0,
    guideHorizontalHidden: (safe & 16) !== 0,
    guideVerticalHidden: (safe & 32) !== 0,
  }
}

function visibilityEquals(
  a: GridVisibilityFlags,
  b: GridVisibilityFlags,
): boolean {
  return (
    a.frameBlockStartHidden === b.frameBlockStartHidden &&
    a.frameBlockEndHidden === b.frameBlockEndHidden &&
    a.frameInlineStartHidden === b.frameInlineStartHidden &&
    a.frameInlineEndHidden === b.frameInlineEndHidden &&
    a.guideHorizontalHidden === b.guideHorizontalHidden &&
    a.guideVerticalHidden === b.guideVerticalHidden
  )
}

function insetEquals(a: GridInsetSpec, b: GridInsetSpec): boolean {
  return Math.abs(a.px - b.px) <= 0.01 && Math.abs(a.ratio - b.ratio) <= 0.0001
}

function serializeReservedKeys(keys: ReadonlySet<string>): string {
  if (keys.size === 0) return ""
  return Array.from(keys).sort().join(",")
}

function parseMarkCoordFromCss(kind: string, col: string): GridMarkCoordInput {
  if (kind === "1") return "start"
  if (kind === "2") return "end"
  if (kind !== "3") return null
  const value = col.trim()
  if (!value || value === "invalid") return null
  if (value === "start" || value === "end") return value
  if (!/^\d+$/.test(value)) return null
  return Number.parseInt(value, 10)
}

type SelectMarkTier = (
  mode: "container" | "viewport",
  keys: readonly string[],
) => string

function readMarkAxisFromElement(
  el: HTMLElement,
  axis: "x" | "y",
  mode: "container" | "viewport",
  selectTier: SelectMarkTier,
): GridMarkCoordInput {
  const style = el.style
  const col = `--_m${axis}c-`
  const kind = `--_m${axis}k-`
  const suffix = mode === "viewport" ? "vp" : "cq"
  const direct = style.getPropertyValue(kind + suffix)
  if (direct) {
    return parseMarkCoordFromCss(
      direct.trim(),
      style.getPropertyValue(col + suffix),
    )
  }
  const prefix = kind + (mode === "viewport" ? "v-" : "c-")
  const keys = Array.from(style)
    .filter((name) => name.startsWith(prefix))
    .map((name) => name.slice(prefix.length))
  const tier = keys.length ? selectTier(mode, keys.sort()) : "base"
  return parseMarkCoordFromCss(
    style.getPropertyValue(kind + tier).trim(),
    style.getPropertyValue(col + tier),
  )
}

export interface GridIntersectionsState {
  readonly active: boolean
  readonly snapshot: GridIntersectionSnapshot | null
  readonly reservedKeys: ReadonlySet<string>
}

export interface GridDetectorHandle {
  readonly anchorEl: HTMLElement
  onState: (state: GridIntersectionsState) => void
}

declare const process: { readonly env: { readonly NODE_ENV?: string } }

function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

function warnDuplicateDetector(): void {
  if (isDevEnvironment()) {
    console.warn(
      "[GridIntersections] Duplicate <GridIntersections /> detected inside the same <Grid>. Only the first detector in JSX order is active; ignoring this duplicate.",
    )
  }
}

function compareHandlesInDomOrder(
  a: GridDetectorHandle,
  b: GridDetectorHandle,
): number {
  if (a === b) return 0
  const pos = a.anchorEl.compareDocumentPosition(b.anchorEl)
  if ((pos & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) return -1
  if ((pos & Node.DOCUMENT_POSITION_PRECEDING) !== 0) return 1
  return 0
}

function readBorderBoxSize(
  entry: ResizeObserverEntry,
): { readonly width: number; readonly height: number } | null {
  const box = entry.borderBoxSize
  if (box && box.length > 0) {
    return {
      width: box[0].inlineSize,
      height: box[0].blockSize,
    }
  }
  return null
}

function resolveGap(value: string, contentSize: number): number {
  return value.endsWith("%")
    ? (parsePx(value) * contentSize) / 100
    : parsePx(value)
}

function readInlineLayoutStyleKey(el: HTMLElement): string {
  const s = el.style
  // Responsive counts can change without resizing the host or adding guides.
  const counts: string[] = []
  for (const name of s) {
    if (name.startsWith("--_gc-") || name.startsWith("--_gr-")) {
      counts.push(name, s.getPropertyValue(name))
    }
  }
  return [
    ...counts,
    s.gap,
    s.columnGap,
    s.rowGap,
    s.gridTemplateColumns,
    s.gridTemplateRows,
    s.padding,
    s.paddingLeft,
    s.paddingRight,
    s.paddingTop,
    s.paddingBottom,
    s.direction,
    s.getPropertyValue("--_grid-cols"),
    s.getPropertyValue("--_grid-rows"),
  ].join("|")
}

function readCellInlineLayoutStyleKey(el: HTMLElement): string {
  const s = el.style
  return [
    s.gridColumn,
    s.gridColumnStart,
    s.gridColumnEnd,
    s.gridRow,
    s.gridRowStart,
    s.gridRowEnd,
    s.gridArea,
    s.order,
    s.display,
    s.getPropertyValue("--_c-start"),
    s.getPropertyValue("--_c-span"),
    s.getPropertyValue("--_r-start"),
    s.getPropertyValue("--_r-span"),
  ].join("|")
}

const OBSERVED_MUTATION_ATTRIBUTES = [
  "data-frame",
  "data-guides",
  "data-segmented-guides",
  "data-corner-marks",
  "data-responsive",
  "dir",
  "style",
]

interface CachedTracks {
  readonly colTrackSizes: readonly number[]
  readonly rowTrackSizes: readonly number[]
  readonly colGap: number
  readonly rowGap: number
  readonly paddingLeft: number
  readonly paddingRight: number
  readonly paddingTop: number
  readonly paddingBottom: number
  readonly boxWidth: number
  readonly boxHeight: number
  readonly frameWidth: number
  readonly dir: "ltr" | "rtl"
  readonly declaredCols: number
}

interface TierProbe {
  readonly element: HTMLElement
  readonly tiers: readonly string[]
  active: string
}

class GridDetectorCoordinator {
  private readonly gridEl: HTMLElement
  private readonly handles: GridDetectorHandle[] = []
  private activeHandle: GridDetectorHandle | null = null

  private ro: ResizeObserver | null = null
  private mo: MutationObserver | null = null
  private rafId: number | null = null
  private disposed = false

  private probeHost: HTMLSpanElement | null = null
  private gapProbe: HTMLSpanElement | null = null
  private frameProbe: HTMLSpanElement | null = null
  private frameWidth: number | null = null
  private visProbe: HTMLSpanElement | null = null
  private insetProbes: {
    hStart: HTMLSpanElement
    hEnd: HTMLSpanElement
    vStart: HTMLSpanElement
    vEnd: HTMLSpanElement
  } | null = null
  private scopeEl: Element | null = null
  private viewportObserved = false

  private readonly tierProbes = new Map<string, TierProbe>()
  private readonly observedCells = new Set<HTMLElement>()
  private gutter: HTMLElement | undefined
  private readonly lineProbes = new Map<HTMLElement, number>()
  private readonly columnEnds: number[] = []
  private readonly rowEnds: number[] = []
  private readonly cutGuides = new Set<HTMLElement>()
  private readonly collapsedGuides = new Set<HTMLElement>()
  private readonly cellInlineStyleKeys = new WeakMap<HTMLElement, string>()
  private gridInlineStyleKey = ""

  private tracksDirty = true
  private configDirty = true
  private priorityDirty = true

  private visProbeReady = false
  private insetProbeReady = {
    hStart: false,
    hEnd: false,
    vStart: false,
    vEnd: false,
  }
  private visibility: GridVisibilityFlags = DEFAULT_VISIBILITY
  private probeDir: "ltr" | "rtl" | null = null
  private insets: {
    hStart: GridInsetSpec
    hEnd: GridInsetSpec
    vStart: GridInsetSpec
    vEnd: GridInsetSpec
  } = {
    hStart: ZERO_INSET,
    hEnd: ZERO_INSET,
    vStart: ZERO_INSET,
    vEnd: ZERO_INSET,
  }

  private contentWidth = 0
  private contentHeight = 0
  private scopeWidth = 0
  private viewportWidth = 0
  private cachedTracks: CachedTracks | null = null
  private cachedSnapshot: GridIntersectionSnapshot | null = null
  private cachedReservedKeys: ReadonlySet<string> = new Set<string>()
  private cachedReservedSignature = ""
  private lastPublishedSignature = ""

  constructor(gridEl: HTMLElement) {
    this.gridEl = gridEl
    this.gridInlineStyleKey = readInlineLayoutStyleKey(gridEl)
    this.viewportWidth = typeof window !== "undefined" ? window.innerWidth : 0
  }

  register(handle: GridDetectorHandle): void {
    this.handles.push(handle)
    if (this.handles.length === 1) {
      this.activeHandle = handle
      this.startEngine(handle.anchorEl)
      return
    }
    warnDuplicateDetector()
    this.selectOwner()
  }

  private selectOwner(): void {
    this.handles.sort(compareHandlesInDomOrder)
    const next = this.handles[0]
    if (next === this.activeHandle) return
    this.activeHandle?.onState({
      active: false,
      snapshot: null,
      reservedKeys: this.cachedReservedKeys,
    })
    this.activeHandle = next
    this.attachProbeHostTo(next.anchorEl)
    this.publishCurrentToActive(true)
  }

  unregister(handle: GridDetectorHandle): boolean {
    const idx = this.handles.indexOf(handle)
    if (idx !== -1) {
      this.handles.splice(idx, 1)
    }

    if (this.handles.length === 0) {
      this.dispose()
      return true
    }

    if (this.activeHandle === handle) {
      this.activeHandle = null
      this.selectOwner()
    }
    return false
  }

  private startEngine(anchorEl: HTMLElement): void {
    if (typeof ResizeObserver === "undefined") {
      this.scheduleFlush()
      return
    }

    this.ro = new ResizeObserver((entries) => {
      this.onResize(entries)
    })

    // Create probe DOM tree inside the active detector span (never inside gridEl directly).
    const host = document.createElement("span")
    host.setAttribute("aria-hidden", "true")
    host.setAttribute("data-grid-probes", "")

    // A two-track max-content box changes size with the inherited gap,
    // even on an empty Grid with a fixed outer size.
    this.gapProbe = document.createElement("span")
    this.gapProbe.setAttribute("data-grid-gap-probe", "")
    host.appendChild(this.gapProbe)
    this.frameProbe = document.createElement("span")
    this.frameProbe.setAttribute("data-grid-frame-probe", "")
    host.appendChild(this.frameProbe)

    const visProbe = document.createElement("span")
    visProbe.setAttribute("aria-hidden", "true")
    visProbe.setAttribute("data-grid-vis-probe", "")
    host.appendChild(visProbe)

    const insetBox = document.createElement("span")
    insetBox.setAttribute("aria-hidden", "true")
    insetBox.setAttribute("data-grid-inset-box", "")

    const makeInsetProbe = (which: string): HTMLSpanElement => {
      const el = document.createElement("span")
      el.setAttribute("aria-hidden", "true")
      el.setAttribute("data-grid-inset-probe", which)
      insetBox.appendChild(el)
      return el
    }

    const insetProbes = {
      hStart: makeInsetProbe("h-start"),
      hEnd: makeInsetProbe("h-end"),
      vStart: makeInsetProbe("v-start"),
      vEnd: makeInsetProbe("v-end"),
    }
    host.appendChild(insetBox)

    this.probeHost = host
    this.visProbe = visProbe
    this.insetProbes = insetProbes
    anchorEl.appendChild(host)

    // Single ResizeObserver watches gridEl, scope, probes, and direct cells.
    this.ro.observe(this.gridEl)
    this.ro.observe(this.gapProbe)
    this.ro.observe(this.frameProbe, { box: "border-box" })
    this.ro.observe(visProbe)
    this.ro.observe(insetProbes.hStart)
    this.ro.observe(insetProbes.hEnd)
    this.ro.observe(insetProbes.vStart)
    this.ro.observe(insetProbes.vEnd)

    this.attachScopeObserver()
    this.syncLayoutNodes()

    if (typeof MutationObserver !== "undefined") {
      this.mo = new MutationObserver((records) => {
        this.onMutations(records)
      })
      this.mo.observe(this.gridEl, {
        childList: true,
        attributes: true,
        subtree: true,
        attributeFilter: OBSERVED_MUTATION_ATTRIBUTES,
      })
    }
  }

  private attachProbeHostTo(anchorEl: HTMLElement): void {
    if (this.probeHost && this.probeHost.parentElement !== anchorEl) {
      anchorEl.appendChild(this.probeHost)
    }
  }

  private attachScopeObserver(): void {
    if (!this.ro) return
    const scope = this.gridEl.closest('[data-slot="grid-scope"]')
    if (scope && scope !== this.gridEl) {
      this.scopeEl = scope
      this.ro.observe(scope)
    }
    if (
      this.gridEl.getAttribute("data-responsive") === "viewport" &&
      document.documentElement !== this.gridEl &&
      document.documentElement !== this.scopeEl
    ) {
      this.viewportObserved = true
      this.ro.observe(document.documentElement)
    }
  }

  private syncLayoutNodes(): void {
    // Listen only to intervals the Grid can clip. Their length already
    // reflects the cascade, overlapping cuts and hidden or removed cells.
    const cells = new Set<HTMLElement>()
    const guides = new Set<HTMLElement>()
    let gutter: HTMLElement | undefined
    let lastLine = 2
    for (const child of this.gridEl.children) {
      if (!(child instanceof HTMLElement)) continue
      if (child.dataset.slot === "grid-cell") {
        cells.add(child)
        if (!this.observedCells.has(child)) {
          this.cellInlineStyleKeys.set(
            child,
            readCellInlineLayoutStyleKey(child),
          )
        }
      } else if (child.dataset.slot === "grid-guide") {
        lastLine = Math.max(lastLine, Number(child.dataset.line ?? 0))
        if (child.style.getPropertyValue("--_g-cut-alive")) guides.add(child)
      } else if (child.hasAttribute("data-grid-gutter")) {
        gutter ??= child
      }
    }
    // Start measuring numbered lines in the first observer delivery.
    // The active track list refines this estimate after layout.
    if (this.gutter !== gutter) {
      this.syncLineProbes(0)
      this.gutter = gutter
    }
    if (lastLine > this.lineProbes.size) this.syncLineProbes(lastLine)
    for (const [current, next] of [
      [this.observedCells, cells],
      [this.cutGuides, guides],
    ]) {
      for (const node of current) {
        if (!next.has(node)) {
          this.ro?.unobserve(node)
          current.delete(node)
          this.collapsedGuides.delete(node)
        }
      }
      for (const node of next) {
        if (!current.has(node)) {
          current.add(node)
          this.ro?.observe(node)
        }
      }
    }
  }

  // Absolute children of the display:contents gutter follow native lines
  // even when a class moves the tracks without resizing the Grid or cells.
  // Each box reports both axes. Line 1 measures back from the opposite edge
  // to the start of track 2, the others end at the preceding track.
  private syncLineProbes(lastLine: number): void {
    const gutter = this.gutter
    const count = gutter && lastLine > 1 ? lastLine : 0
    if (count === this.lineProbes.size) return
    for (const [probe, line] of this.lineProbes) {
      if (line <= count) continue
      this.ro?.unobserve(probe)
      probe.remove()
      this.lineProbes.delete(probe)
    }
    this.columnEnds.length = this.rowEnds.length = this.lineProbes.size
    if (!gutter) return
    for (let line = this.lineProbes.size + 1; line <= count; line++) {
      const probe = document.createElement("i")
      probe.style.cssText =
        "position:absolute;inset:0;visibility:hidden;pointer-events:none"
      probe.style.gridArea =
        line === 1 ? "2 / 2 / auto / auto" : `auto / auto / ${line} / ${line}`
      gutter.appendChild(probe)
      this.lineProbes.set(probe, line)
      this.ro?.observe(probe)
    }
  }

  private guideCuts(): GridGuideCut[] {
    return Array.from(this.collapsedGuides, (guide) => ({
      vertical: guide.dataset.axis === "vertical",
      line: Number(guide.dataset.line),
      start: Number(guide.style.getPropertyValue("--_g-seg-start")),
      end: Number(guide.style.getPropertyValue("--_g-seg-end")) || null,
    }))
  }

  private onResize(entries: ResizeObserverEntry[]): void {
    if (this.disposed) return

    let needsFlush = false
    let tierChanged = false

    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i]
      const target = entry.target

      if (target === this.gridEl) {
        this.contentWidth = entry.contentRect.width
        this.contentHeight = entry.contentRect.height
        this.tracksDirty = true
        needsFlush = true
        continue
      }

      if (target === this.scopeEl) {
        const size = readBorderBoxSize(entry)
        if (size && Math.abs(size.width - this.scopeWidth) > 0.01) {
          this.scopeWidth = size.width
          this.tracksDirty = true
          needsFlush = true
        }
        continue
      }

      if (this.viewportObserved && target === document.documentElement) {
        const size = readBorderBoxSize(entry)
        if (size && Math.abs(size.width - this.viewportWidth) > 0.01) {
          this.viewportWidth = size.width
          this.tracksDirty = true
          needsFlush = true
        }
        continue
      }

      if (target === this.gapProbe) {
        this.tracksDirty = true
        needsFlush = true
        continue
      }

      if (target === this.frameProbe) {
        const size = readBorderBoxSize(entry)
        if (size && size.width !== this.frameWidth) {
          this.frameWidth = size.width
          this.configDirty = true
          needsFlush = true
        }
        continue
      }

      if (target === this.visProbe) {
        const size = readBorderBoxSize(entry)
        if (size) {
          const nextVis = decodeVisibilityMask(Math.round(size.width) - 1)
          const nextDir: "ltr" | "rtl" =
            Math.round(size.height) >= 2 ? "rtl" : "ltr"
          const changed =
            !this.visProbeReady ||
            !visibilityEquals(this.visibility, nextVis) ||
            this.probeDir !== nextDir
          this.visProbeReady = true
          if (changed) {
            if (this.probeDir !== null && this.probeDir !== nextDir) {
              this.tracksDirty = true
            }
            this.visibility = nextVis
            this.probeDir = nextDir
            this.configDirty = true
            needsFlush = true
          }
        }
        continue
      }

      if (this.insetProbes) {
        const insetKey =
          target === this.insetProbes.hStart
            ? "hStart"
            : target === this.insetProbes.hEnd
              ? "hEnd"
              : target === this.insetProbes.vStart
                ? "vStart"
                : target === this.insetProbes.vEnd
                  ? "vEnd"
                  : null
        if (insetKey !== null) {
          const size = readBorderBoxSize(entry)
          if (size) {
            const px = Math.max(0, size.width - 1)
            const ratio = Math.max(0, (size.height - size.width) / 1000)
            const nextSpec: GridInsetSpec = { px, ratio }
            if (
              !this.insetProbeReady[insetKey] ||
              !insetEquals(this.insets[insetKey], nextSpec)
            ) {
              this.insetProbeReady[insetKey] = true
              this.insets[insetKey] = nextSpec
              this.configDirty = true
              needsFlush = true
            }
          }
          continue
        }
      }

      if (!(target instanceof HTMLElement)) continue
      const line = this.lineProbes.get(target)
      if (line) {
        const size = readBorderBoxSize(entry)
        if (size) {
          if (this.columnEnds[line - 1] !== undefined) this.tracksDirty = true
          this.columnEnds[line - 1] = size.width
          this.rowEnds[line - 1] = size.height
          this.configDirty = true
          needsFlush = true
        }
        continue
      }
      const tier = target.dataset.gridMarkTiers
      const probe = tier ? this.tierProbes.get(tier) : undefined
      if (probe?.element === target) {
        const size = readBorderBoxSize(entry)
        if (size) {
          const active = probe.tiers[Math.round(size.width) - 1]
          if (active && active !== probe.active) {
            probe.active = active
            tierChanged = true
          }
        }
      } else if (this.cutGuides.has(target)) {
        const size = readBorderBoxSize(entry)
        if (!size) continue
        const collapsed =
          (target.dataset.axis === "vertical" ? size.height : size.width) === 0
        if (collapsed !== this.collapsedGuides.has(target)) {
          if (collapsed) this.collapsedGuides.add(target)
          else this.collapsedGuides.delete(target)
          this.configDirty = true
          needsFlush = true
        }
      } else if (this.observedCells.has(target)) {
        this.tracksDirty = true
        needsFlush = true
      }
    }

    if (needsFlush) {
      if (tierChanged) this.priorityDirty = true
      this.scheduleFlush()
    } else if (tierChanged) {
      this.refreshPriorityOnly()
    }
  }

  private onMutations(records: MutationRecord[]): void {
    if (this.disposed) return

    let geometryDirty = false
    let priorityOnlyDirty = false
    let layoutNodesChanged = false
    let detectorsChanged = false

    for (let i = 0; i < records.length; i += 1) {
      const record = records[i]
      const target = record.target
      if (!(target instanceof Element)) continue
      // Strictly isolate nested Grids: ignore mutations owned by any inner Grid.
      if (target.closest('[data-slot="grid"]') !== this.gridEl) {
        continue
      }

      if (record.type === "childList") {
        if (target !== this.gridEl) {
          continue
        }
        const nodes = [
          ...Array.from(record.addedNodes),
          ...Array.from(record.removedNodes),
        ]
        for (let j = 0; j < nodes.length; j += 1) {
          const node = nodes[j]
          if (!(node instanceof Element)) continue
          const slot = node.getAttribute("data-slot")
          if (
            slot === "grid-mark" ||
            slot === "corner-marks" ||
            slot === "grid-corner-gate" ||
            node.hasAttribute("data-grid-corner-gate") ||
            node.hasAttribute("data-grid-mark-probe")
          ) {
            priorityOnlyDirty = true
          } else if (slot === "grid-intersections") {
            detectorsChanged = true
          } else if (
            slot === "grid-inset" ||
            node.hasAttribute("data-grid-gutter")
          ) {
            // Ignored decorative mutations handled elsewhere.
          } else {
            layoutNodesChanged = true
            geometryDirty = true
          }
        }
        continue
      }

      if (record.type === "attributes") {
        const attr = record.attributeName
        if (!attr) continue

        if (target === this.gridEl) {
          if (attr === "data-corner-marks") {
            priorityOnlyDirty = true
          } else if (
            attr === "data-frame" ||
            attr === "data-guides" ||
            attr === "data-segmented-guides"
          ) {
            this.configDirty = true
            geometryDirty = true
          } else if (attr === "data-responsive" || attr === "dir") {
            this.tracksDirty = true
            if (attr === "data-responsive") {
              this.priorityDirty = true
              if (
                this.gridEl.getAttribute("data-responsive") === "viewport" &&
                !this.viewportObserved &&
                this.ro
              ) {
                this.viewportObserved = true
                this.ro.observe(document.documentElement)
              }
            }
            geometryDirty = true
          } else if (attr === "style") {
            const nextKey = readInlineLayoutStyleKey(this.gridEl)
            if (nextKey !== this.gridInlineStyleKey) {
              this.gridInlineStyleKey = nextKey
              this.tracksDirty = true
              geometryDirty = true
            }
          }
          continue
        }

        if (target.parentElement !== this.gridEl) {
          continue
        }

        const slot = target.getAttribute("data-slot")
        if (slot === "grid-mark") {
          if (attr === "style") {
            priorityOnlyDirty = true
          }
          continue
        }

        if (slot === "grid-guide" && attr === "style") {
          layoutNodesChanged = true
        } else if (
          slot === "grid-cell" &&
          target instanceof HTMLElement &&
          attr === "style"
        ) {
          const key = readCellInlineLayoutStyleKey(target)
          if (this.cellInlineStyleKeys.get(target) !== key) {
            this.cellInlineStyleKeys.set(target, key)
            this.tracksDirty = true
            geometryDirty = true
          }
        }
      }
    }

    // React can move keyed detectors without rerunning their effects.
    if (detectorsChanged && this.handles.length > 1) this.selectOwner()

    if (layoutNodesChanged) {
      this.syncLayoutNodes()
      this.tracksDirty = true
      geometryDirty = true
    }

    if (geometryDirty) {
      if (priorityOnlyDirty) {
        this.priorityDirty = true
      }
      if (this.tracksDirty && this.ro && this.gapProbe) {
        // Request a fresh delivery even when a removed cut resizes no
        // boxes. Batch the mutation with this layout's native lines.
        this.ro.unobserve(this.gapProbe)
        this.ro.observe(this.gapProbe)
      } else {
        this.scheduleFlush()
      }
      return
    }

    // Pure priority-only update: zero geometry reads, zero recalculations, zero rAF.
    if (priorityOnlyDirty && this.cachedSnapshot) {
      this.refreshPriorityOnly()
    }
  }

  private reservations(
    snapshot: GridIntersectionSnapshot,
  ): ReadonlySet<string> {
    const live = new Set<string>()
    const marks: GridMarkReservation[] = []
    if (snapshot.colCount > 0) {
      const mode: "container" | "viewport" =
        this.gridEl.getAttribute("data-responsive") === "viewport"
          ? "viewport"
          : "container"
      const selectTier: SelectMarkTier = (tierMode, keys) => {
        if (!this.probeHost || !this.ro) return "base"
        // Let the same host-compiled utilities select the winning tier, including
        // omitted and reordered variants. All axes with the same keys share one
        // probe. Its size encodes a tier index, independent of mark coordinates.
        const id = [tierMode, ...keys].join(":")
        live.add(id)
        const cached = this.tierProbes.get(id)
        if (cached) return cached.active
        const tag = tierMode === "viewport" ? "v" : "c"
        const suffix = tierMode === "viewport" ? "vp" : "cq"
        const entries: Readonly<Record<string, GridBreakpointClasses>> =
          GRID_BREAKPOINTS[tierMode]
        const element = document.createElement("span")
        element.dataset.gridMarkTiers = id
        element.style.position = "absolute"
        element.style.width = `var(--_mxk-${suffix}, 1px)`
        const tiers = ["base"]
        for (const key of keys) {
          if (!Object.hasOwn(entries, key)) continue
          element.classList.add(...entries[key].markX.split(" "))
          const index = tiers.push(`${tag}-${key}`)
          element.style.setProperty(`--_mxk-${tag}-${key}`, `${index}px`)
        }
        this.tierProbes.set(id, { element, tiers, active: "base" })
        this.probeHost.appendChild(element)
        this.ro.observe(element)
        return "base"
      }
      // Direct GridMark children only; CSS-hidden valid marks still reserve.
      for (let i = 0; i < this.gridEl.children.length; i += 1) {
        const child = this.gridEl.children[i]
        if (
          !(child instanceof HTMLElement) ||
          child.getAttribute("data-slot") !== "grid-mark"
        ) {
          continue
        }
        const x = readMarkAxisFromElement(child, "x", mode, selectTier)
        const y = readMarkAxisFromElement(child, "y", mode, selectTier)
        marks.push({ x, y })
      }
    }
    const cornerMarks = this.gridEl.getAttribute("data-corner-marks")
    const reserved = resolveReservedIntersections({
      colCount: snapshot.colCount,
      rowCount: snapshot.rowCount,
      detachedEdges: snapshot.detachedEdges,
      hasCornerMarks: Boolean(cornerMarks && cornerMarks !== "none"),
      marks,
    })
    for (const [id, probe] of this.tierProbes) {
      if (live.has(id)) continue
      this.ro?.unobserve(probe.element)
      probe.element.remove()
      this.tierProbes.delete(id)
    }
    return reserved
  }

  private refreshPriorityOnly(): void {
    const snap = this.cachedSnapshot
    if (!snap) return
    const nextReserved = this.reservations(snap)
    const nextSig = serializeReservedKeys(nextReserved)
    if (nextSig === this.cachedReservedSignature) {
      return
    }
    this.cachedReservedKeys = nextReserved
    this.cachedReservedSignature = nextSig
    this.publishCurrentToActive(false)
  }

  private scheduleFlush(): void {
    if (this.disposed || this.rafId !== null) {
      return
    }
    if (typeof requestAnimationFrame === "undefined") {
      this.flush()
      return
    }
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null
      this.flush()
    })
  }

  private flush(): void {
    if (this.disposed || !this.activeHandle) {
      return
    }

    const hadTracksDirty = this.tracksDirty
    const hadConfigDirty = this.configDirty
    const hadPriorityDirty = this.priorityDirty

    if (
      !hadTracksDirty &&
      !hadConfigDirty &&
      !hadPriorityDirty &&
      this.cachedSnapshot
    ) {
      return
    }

    // 1. Read grid tracks once only when tracksDirty (or before first measurement).
    if (hadTracksDirty || !this.cachedTracks) {
      const cs = window.getComputedStyle(this.gridEl)
      const colTrackSizes = parseTrackSizes(cs.gridTemplateColumns)
      const rowTrackSizes = parseTrackSizes(cs.gridTemplateRows)
      const paddingLeft = parsePx(cs.paddingLeft)
      const paddingRight = parsePx(cs.paddingRight)
      const paddingTop = parsePx(cs.paddingTop)
      const paddingBottom = parsePx(cs.paddingBottom)
      const frameWidth = parsePx(cs.getPropertyValue("--_frame-width") || "1px")
      const dir: "ltr" | "rtl" = cs.direction === "rtl" ? "rtl" : "ltr"

      const declaredFromVar = Number.parseInt(
        cs.getPropertyValue("--_grid-cols"),
        10,
      )
      const declaredCols =
        Number.isInteger(declaredFromVar) && declaredFromVar >= 1
          ? declaredFromVar
          : Math.max(1, colTrackSizes.length)

      // Fallback visibility / inset resolution before ResizeObserver probes deliver first frame.
      if (!this.visProbeReady) {
        const readVis = (specific: string, fallback: string): boolean => {
          const val = (
            cs.getPropertyValue(specific) || cs.getPropertyValue(fallback)
          ).trim()
          return val === "hidden"
        }
        this.visibility = {
          frameBlockStartHidden: readVis(
            "--frame-block-start-visibility",
            "--frame-visibility",
          ),
          frameBlockEndHidden: readVis(
            "--frame-block-end-visibility",
            "--frame-visibility",
          ),
          frameInlineStartHidden: readVis(
            "--frame-inline-start-visibility",
            "--frame-visibility",
          ),
          frameInlineEndHidden: readVis(
            "--frame-inline-end-visibility",
            "--frame-visibility",
          ),
          guideHorizontalHidden: readVis(
            "--guide-horizontal-visibility",
            "--guide-visibility",
          ),
          guideVerticalHidden: readVis(
            "--guide-vertical-visibility",
            "--guide-visibility",
          ),
        }
      }

      if (
        !this.insetProbeReady.hStart ||
        !this.insetProbeReady.hEnd ||
        !this.insetProbeReady.vStart ||
        !this.insetProbeReady.vEnd
      ) {
        const readInset = (
          endProp: string,
          axisProp: string,
        ): GridInsetSpec => {
          const raw =
            cs.getPropertyValue(endProp) ||
            cs.getPropertyValue(axisProp) ||
            cs.getPropertyValue("--guide-inset")
          return parseInsetFallback(raw)
        }
        if (!this.insetProbeReady.hStart) {
          this.insets.hStart = readInset(
            "--guide-horizontal-inset-start",
            "--guide-horizontal-inset",
          )
        }
        if (!this.insetProbeReady.hEnd) {
          this.insets.hEnd = readInset(
            "--guide-horizontal-inset-end",
            "--guide-horizontal-inset",
          )
        }
        if (!this.insetProbeReady.vStart) {
          this.insets.vStart = readInset(
            "--guide-vertical-inset-start",
            "--guide-vertical-inset",
          )
        }
        if (!this.insetProbeReady.vEnd) {
          this.insets.vEnd = readInset(
            "--guide-vertical-inset-end",
            "--guide-vertical-inset",
          )
        }
      }

      // The grid may already have resized again by this rAF. Resolve its
      // padding box and tracks from the same style snapshot.
      const borderBox = cs.boxSizing === "border-box"
      const boxWidth =
        parsePx(cs.width) +
        (borderBox
          ? -parsePx(cs.borderLeftWidth) - parsePx(cs.borderRightWidth)
          : paddingLeft + paddingRight)
      const boxHeight =
        parsePx(cs.height) +
        (borderBox
          ? -parsePx(cs.borderTopWidth) - parsePx(cs.borderBottomWidth)
          : paddingTop + paddingBottom)
      this.cachedTracks = {
        colTrackSizes,
        rowTrackSizes,
        colGap: resolveGap(cs.columnGap, boxWidth - paddingLeft - paddingRight),
        rowGap: resolveGap(cs.rowGap, boxHeight - paddingTop - paddingBottom),
        paddingLeft,
        paddingRight,
        paddingTop,
        paddingBottom,
        boxWidth,
        boxHeight,
        frameWidth,
        dir,
        declaredCols,
      }
      this.tracksDirty = false
    }

    // 2. Recompute intersection geometry from cached inputs.
    const tracks = this.cachedTracks
    const guides = parseGuidesAttribute(this.gridEl.getAttribute("data-guides"))
    if (hadTracksDirty || hadConfigDirty) {
      // Count native tracks, including rows emitted by an opaque group.
      // Declared guide capacity may be larger or smaller than this layout.
      const lastLine = Math.max(
        2,
        guides === "both" || guides === "vertical"
          ? Math.min(tracks.declaredCols, tracks.colTrackSizes.length)
          : 0,
        guides === "both" || guides === "horizontal"
          ? tracks.rowTrackSizes.length
          : 0,
      )
      this.syncLineProbes(lastLine)
      // New lines are observed together before publishing their crossings.
      if (this.lineProbes.size > this.columnEnds.length) return
    }
    const nextSnapshot = computeGridIntersections({
      colTrackSizes: tracks.colTrackSizes,
      rowTrackSizes: tracks.rowTrackSizes,
      // An animation frame can change the Grid again after observation.
      // Use the observed lines only when their content size is current.
      columnEnds:
        Math.abs(
          tracks.boxWidth -
            tracks.paddingLeft -
            tracks.paddingRight -
            this.contentWidth,
        ) < 0.01
          ? this.columnEnds
          : undefined,
      rowEnds:
        Math.abs(
          tracks.boxHeight -
            tracks.paddingTop -
            tracks.paddingBottom -
            this.contentHeight,
        ) < 0.01
          ? this.rowEnds
          : undefined,
      colGap: tracks.colGap,
      rowGap: tracks.rowGap,
      paddingLeft: tracks.paddingLeft,
      paddingRight: tracks.paddingRight,
      paddingTop: tracks.paddingTop,
      paddingBottom: tracks.paddingBottom,
      boxWidth: tracks.boxWidth,
      boxHeight: tracks.boxHeight,
      frameWidth: this.frameWidth ?? tracks.frameWidth,
      dir: this.probeDir ?? tracks.dir,
      declaredCols: tracks.declaredCols,
      frame: parseFrameAttribute(this.gridEl.getAttribute("data-frame")),
      guides,
      segmentedGuides: parseGuidesAttribute(
        this.gridEl.getAttribute("data-segmented-guides"),
      ),
      visibility: this.visibility,
      insets: this.insets,
      cuts: this.guideCuts(),
    })

    this.configDirty = false

    // Reuse declarations across resizes while the active lines and their
    // relationship to the frame are unchanged.
    const reusePriority =
      !hadPriorityDirty &&
      this.cachedSnapshot?.colCount === nextSnapshot.colCount &&
      this.cachedSnapshot.rowCount === nextSnapshot.rowCount &&
      this.cachedSnapshot.detachedEdges === nextSnapshot.detachedEdges
    const nextReserved = reusePriority
      ? this.cachedReservedKeys
      : this.reservations(nextSnapshot)
    const nextReservedSig = reusePriority
      ? this.cachedReservedSignature
      : serializeReservedKeys(nextReserved)
    this.priorityDirty = false

    const snapshotChanged =
      this.cachedSnapshot === null ||
      this.cachedSnapshot.signature !== nextSnapshot.signature
    const reservedChanged = nextReservedSig !== this.cachedReservedSignature

    // A movement inside the frame may affect future claims only.
    this.cachedSnapshot = nextSnapshot
    if (reservedChanged) {
      this.cachedReservedKeys = nextReserved
      this.cachedReservedSignature = nextReservedSig
    }

    if (snapshotChanged || reservedChanged) {
      this.publishCurrentToActive(false)
    }
  }

  private publishCurrentToActive(force: boolean): void {
    const active = this.activeHandle
    if (!active) return
    const combinedSig = `${this.cachedSnapshot?.signature ?? "null"}##${this.cachedReservedSignature}`
    if (!force && combinedSig === this.lastPublishedSignature) {
      return
    }
    this.lastPublishedSignature = combinedSig
    active.onState({
      active: true,
      snapshot: this.cachedSnapshot,
      reservedKeys: this.cachedReservedKeys,
    })
  }

  private dispose(): void {
    this.disposed = true
    if (this.rafId !== null) {
      if (typeof cancelAnimationFrame !== "undefined") {
        cancelAnimationFrame(this.rafId)
      }
      this.rafId = null
    }
    if (this.ro) {
      this.ro.disconnect()
      this.ro = null
    }
    if (this.mo) {
      this.mo.disconnect()
      this.mo = null
    }
    this.tierProbes.clear()
    this.syncLineProbes(0)
    this.observedCells.clear()
    this.cutGuides.clear()
    this.collapsedGuides.clear()
    if (this.probeHost) {
      this.probeHost.remove()
      this.probeHost = null
    }
    this.frameProbe = null
    this.gapProbe = null
    this.visProbe = null
    this.insetProbes = null
    this.activeHandle = null
  }
}

const coordinators = new WeakMap<HTMLElement, GridDetectorCoordinator>()

export function registerGridDetector(
  gridEl: HTMLElement,
  handle: GridDetectorHandle,
): () => void {
  let coordinator = coordinators.get(gridEl)
  if (!coordinator) {
    coordinator = new GridDetectorCoordinator(gridEl)
    coordinators.set(gridEl, coordinator)
  }
  coordinator.register(handle)

  let unregistered = false
  return () => {
    if (unregistered) return
    unregistered = true
    const current = coordinators.get(gridEl)
    if (!current) return
    const empty = current.unregister(handle)
    if (empty) {
      coordinators.delete(gridEl)
    }
  }
}
