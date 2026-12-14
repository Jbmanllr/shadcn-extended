import {
  computeGridIntersections,
  decodeVisibilityMask,
  DEFAULT_VISIBILITY,
  insetEquals,
  parseFrameAttribute,
  parseGuidesAttribute,
  parseInsetFallback,
  parsePx,
  parseSolidMode,
  parseTrackSizes,
  resolveReservedIntersections,
  serializeReservedKeys,
  visibilityEquals,
  ZERO_INSET,
  type DetectedIntersection,
  type GridFrameAttribute,
  type GridGeometryInput,
  type GridGuidesAttribute,
  type GridInsetSpec,
  type GridIntersectionArms,
  type GridIntersectionExposed,
  type GridIntersectionSnapshot,
  type GridSolidMode,
  type GridSolidRect,
  type GridVisibilityFlags,
} from "@/components/ui/shadcn-extended/grid-intersections-geometry"

export {
  computeGridIntersections,
  resolveReservedIntersections,
  type DetectedIntersection,
  type GridFrameAttribute,
  type GridGeometryInput,
  type GridGuidesAttribute,
  type GridInsetSpec,
  type GridIntersectionArms,
  type GridIntersectionExposed,
  type GridIntersectionSnapshot,
  type GridSolidMode,
  type GridSolidRect,
  type GridVisibilityFlags,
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

function supportsAnchorPositioning(): boolean {
  return (
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("right", "anchor(--a right)")
  )
}

function readCellCutOverride(cell: HTMLElement): {
  readonly horizontal: boolean | undefined
  readonly vertical: boolean | undefined
} {
  const s = cell.style
  const shared = s.getPropertyValue("--grid-cut").trim()
  const h = s.getPropertyValue("--grid-cut-horizontal").trim() || shared
  const v = s.getPropertyValue("--grid-cut-vertical").trim() || shared
  return {
    horizontal: h === "none" ? true : h !== "" ? false : undefined,
    vertical: v === "none" ? true : v !== "" ? false : undefined,
  }
}

function readInlineLayoutStyleKey(el: HTMLElement): string {
  const s = el.style
  return [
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

function readCellCutStyleKey(el: HTMLElement): string {
  const s = el.style
  return [
    s.getPropertyValue("--grid-cut"),
    s.getPropertyValue("--grid-cut-horizontal"),
    s.getPropertyValue("--grid-cut-vertical"),
  ].join("|")
}

const OBSERVED_MUTATION_ATTRIBUTES = [
  "data-frame",
  "data-guides",
  "data-segmented-guides",
  "data-corner-marks",
  "data-responsive",
  "dir",
  "data-solid",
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

interface AnchorProbeRecord {
  readonly cell: HTMLElement
  readonly probeEl: HTMLSpanElement
  lastWidth: number
  lastHeight: number
}

let nextAnchorId = 1

class GridDetectorCoordinator {
  private readonly gridEl: HTMLElement
  private readonly handles: GridDetectorHandle[] = []
  private activeHandle: GridDetectorHandle | null = null

  private ro: ResizeObserver | null = null
  private mo: MutationObserver | null = null
  private rafId: number | null = null
  private disposed = false

  private probeHost: HTMLSpanElement | null = null
  private visProbe: HTMLSpanElement | null = null
  private insetProbes: {
    hStart: HTMLSpanElement
    hEnd: HTMLSpanElement
    vStart: HTMLSpanElement
    vEnd: HTMLSpanElement
  } | null = null
  private scopeEl: Element | null = null
  private viewportObserved = false

  private readonly anchorSupported: boolean
  private readonly observedCells = new Set<HTMLElement>()
  private readonly solidAnchorProbes = new Map<HTMLElement, AnchorProbeRecord>()
  private readonly probeToCell = new Map<Element, AnchorProbeRecord>()
  private readonly cachedSolidRects = new Map<HTMLElement, GridSolidRect>()
  private readonly dirtyCells = new Set<HTMLElement>()
  private readonly cellInlineStyleKeys = new WeakMap<HTMLElement, string>()
  private readonly cellCutStyleKeys = new WeakMap<HTMLElement, string>()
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

  private gridBoxWidth = 0
  private gridBoxHeight = 0
  private scopeWidth = 0
  private viewportWidth = 0
  private cachedTracks: CachedTracks | null = null
  private cachedSnapshot: GridIntersectionSnapshot | null = null
  private cachedReservedKeys: ReadonlySet<string> = new Set<string>()
  private cachedReservedSignature = ""
  private lastPublishedSignature = ""

  constructor(gridEl: HTMLElement) {
    this.gridEl = gridEl
    this.anchorSupported = supportsAnchorPositioning()
    this.gridInlineStyleKey = readInlineLayoutStyleKey(gridEl)
    this.viewportWidth = typeof window !== "undefined" ? window.innerWidth : 0
  }

  register(handle: GridDetectorHandle): void {
    const alreadyHasActive = this.handles.length > 0
    this.handles.push(handle)
    this.handles.sort(compareHandlesInDomOrder)

    const nextActive = this.handles[0]
    if (alreadyHasActive) {
      if (handle !== nextActive) {
        warnDuplicateDetector()
        handle.onState({
          active: false,
          snapshot: null,
          reservedKeys: this.cachedReservedKeys,
        })
        return
      }
      // New handle mounted ahead of the previous active handle: transfer ownership.
      warnDuplicateDetector()
      const prev = this.activeHandle
      this.activeHandle = nextActive
      if (prev && prev !== nextActive) {
        prev.onState({
          active: false,
          snapshot: null,
          reservedKeys: this.cachedReservedKeys,
        })
      }
      this.attachProbeHostTo(nextActive.anchorEl)
      this.publishCurrentToActive(true)
      return
    }

    this.activeHandle = nextActive
    this.startEngine(nextActive.anchorEl)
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
      const nextActive = this.handles[0]
      this.activeHandle = nextActive
      this.attachProbeHostTo(nextActive.anchorEl)
      this.publishCurrentToActive(true)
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
    this.ro.observe(visProbe)
    this.ro.observe(insetProbes.hStart)
    this.ro.observe(insetProbes.hEnd)
    this.ro.observe(insetProbes.vStart)
    this.ro.observe(insetProbes.vEnd)

    this.attachScopeObserver()
    this.syncDirectCells(true)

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

    this.scheduleFlush()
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

  private syncDirectCells(initial: boolean): void {
    const currentCells = new Set<HTMLElement>()
    const children = this.gridEl.children
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i]
      if (
        child instanceof HTMLElement &&
        child.getAttribute("data-slot") === "grid-cell"
      ) {
        currentCells.add(child)
      }
    }

    // Remove departed cells
    for (const cell of this.observedCells) {
      if (!currentCells.has(cell)) {
        this.ro?.unobserve(cell)
        this.observedCells.delete(cell)
        this.cachedSolidRects.delete(cell)
        this.dirtyCells.delete(cell)
        this.removeAnchorProbe(cell)
      }
    }

    // Add newly mounted cells and sync solid anchor probes
    for (const cell of currentCells) {
      if (!this.observedCells.has(cell)) {
        this.observedCells.add(cell)
        this.ro?.observe(cell)
        this.cellInlineStyleKeys.set(cell, readCellInlineLayoutStyleKey(cell))
        this.cellCutStyleKeys.set(cell, readCellCutStyleKey(cell))
        if (!initial) {
          this.tracksDirty = true
        }
      }
      const solidMode = parseSolidMode(cell.getAttribute("data-solid"))
      if (solidMode !== null) {
        if (!this.cachedSolidRects.has(cell)) {
          this.dirtyCells.add(cell)
        }
        this.ensureAnchorProbe(cell)
      } else if (this.solidAnchorProbes.has(cell)) {
        this.removeAnchorProbe(cell)
        this.cachedSolidRects.delete(cell)
        this.configDirty = true
      }
    }
  }

  private ensureAnchorProbe(cell: HTMLElement): void {
    if (!this.anchorSupported || !this.probeHost || !this.ro) {
      return
    }
    if (this.solidAnchorProbes.has(cell)) {
      return
    }
    const anchorName = `--_gi-c-${nextAnchorId}`
    nextAnchorId += 1
    cell.setAttribute("data-gi-anchor", "")
    cell.style.setProperty("--_gi-anchor", anchorName)

    const probeEl = document.createElement("span")
    probeEl.setAttribute("aria-hidden", "true")
    probeEl.setAttribute("data-grid-anchor-probe", "")
    probeEl.style.setProperty("right", `anchor(${anchorName} right, 0px)`)
    probeEl.style.setProperty("bottom", `anchor(${anchorName} bottom, 0px)`)
    this.probeHost.appendChild(probeEl)

    const record: AnchorProbeRecord = {
      cell,
      probeEl,
      lastWidth: -1,
      lastHeight: -1,
    }
    this.solidAnchorProbes.set(cell, record)
    this.probeToCell.set(probeEl, record)
    this.ro.observe(probeEl)
  }

  private removeAnchorProbe(cell: HTMLElement): void {
    const record = this.solidAnchorProbes.get(cell)
    if (!record) return
    this.ro?.unobserve(record.probeEl)
    record.probeEl.remove()
    cell.removeAttribute("data-gi-anchor")
    cell.style.removeProperty("--_gi-anchor")
    this.probeToCell.delete(record.probeEl)
    this.solidAnchorProbes.delete(cell)
  }

  private onResize(entries: ResizeObserverEntry[]): void {
    if (this.disposed) return

    let needsFlush = false

    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i]
      const target = entry.target

      if (target === this.gridEl) {
        const size = readBorderBoxSize(entry)
        if (
          size &&
          (Math.abs(size.width - this.gridBoxWidth) > 0.01 ||
            Math.abs(size.height - this.gridBoxHeight) > 0.01)
        ) {
          this.gridBoxWidth = size.width
          this.gridBoxHeight = size.height
          this.tracksDirty = true
          // Grid size changed: solid cells may have resized or shifted.
          for (const solidCell of this.solidAnchorProbes.keys()) {
            this.dirtyCells.add(solidCell)
          }
          if (!this.anchorSupported) {
            for (const cell of this.observedCells) {
              if (parseSolidMode(cell.getAttribute("data-solid")) !== null) {
                this.dirtyCells.add(cell)
              }
            }
          }
          needsFlush = true
        }
        continue
      }

      if (target === this.scopeEl) {
        const size = readBorderBoxSize(entry)
        if (size && Math.abs(size.width - this.scopeWidth) > 0.01) {
          this.scopeWidth = size.width
          this.tracksDirty = true
          this.priorityDirty = true
          for (const cell of this.observedCells) {
            if (parseSolidMode(cell.getAttribute("data-solid")) !== null) {
              this.dirtyCells.add(cell)
            }
          }
          needsFlush = true
        }
        continue
      }

      if (this.viewportObserved && target === document.documentElement) {
        const size = readBorderBoxSize(entry)
        if (size && Math.abs(size.width - this.viewportWidth) > 0.01) {
          this.viewportWidth = size.width
          this.tracksDirty = true
          this.priorityDirty = true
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

      const anchorRecord = this.probeToCell.get(target)
      if (anchorRecord) {
        const size = readBorderBoxSize(entry)
        if (size) {
          const moved =
            anchorRecord.lastWidth < 0 ||
            Math.abs(size.width - anchorRecord.lastWidth) > 0.25 ||
            Math.abs(size.height - anchorRecord.lastHeight) > 0.25
          anchorRecord.lastWidth = size.width
          anchorRecord.lastHeight = size.height
          if (moved) {
            this.dirtyCells.add(anchorRecord.cell)
            needsFlush = true
          }
        }
        continue
      }

      // Direct [data-slot="grid-cell"] resized or toggled display:none <-> visible.
      // Do NOT read entry.borderBoxSize on the cell so affected-cell read count stays <= 1.
      if (target instanceof HTMLElement && this.observedCells.has(target)) {
        this.tracksDirty = true
        if (parseSolidMode(target.getAttribute("data-solid")) !== null) {
          this.dirtyCells.add(target)
        }
        needsFlush = true
      }
    }

    if (needsFlush) {
      this.scheduleFlush()
    }
  }

  private onMutations(records: MutationRecord[]): void {
    if (this.disposed) return

    let geometryDirty = false
    let priorityOnlyDirty = false
    let cellsChanged = false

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
          } else if (
            slot === "grid-intersections" ||
            slot === "grid-guide" ||
            node.hasAttribute("data-grid-gutter")
          ) {
            // Ignored decorative mutations handled elsewhere.
          } else {
            cellsChanged = true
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

        if (slot === "grid-cell" && target instanceof HTMLElement) {
          if (attr === "data-solid") {
            cellsChanged = true
            this.dirtyCells.add(target)
            this.configDirty = true
            geometryDirty = true
          } else if (attr === "style") {
            const nextKey = readCellInlineLayoutStyleKey(target)
            const prevKey = this.cellInlineStyleKeys.get(target) ?? ""
            const nextCutKey = readCellCutStyleKey(target)
            const prevCutKey = this.cellCutStyleKeys.get(target) ?? ""
            if (nextKey !== prevKey) {
              this.cellInlineStyleKeys.set(target, nextKey)
              this.cellCutStyleKeys.set(target, nextCutKey)
              this.tracksDirty = true
              if (parseSolidMode(target.getAttribute("data-solid")) !== null) {
                this.dirtyCells.add(target)
              }
              geometryDirty = true
            } else if (nextCutKey !== prevCutKey) {
              this.cellCutStyleKeys.set(target, nextCutKey)
              if (parseSolidMode(target.getAttribute("data-solid")) !== null) {
                const cached = this.cachedSolidRects.get(target)
                if (cached) {
                  const cutOverride = readCellCutOverride(target)
                  this.cachedSolidRects.set(target, {
                    ...cached,
                    cutHorizontalSuspended: cutOverride.horizontal,
                    cutVerticalSuspended: cutOverride.vertical,
                  })
                } else {
                  this.dirtyCells.add(target)
                }
                this.configDirty = true
                geometryDirty = true
              }
            }
          }
        }
      }
    }

    if (cellsChanged) {
      this.syncDirectCells(false)
    }

    if (geometryDirty) {
      if (priorityOnlyDirty) {
        this.priorityDirty = true
      }
      this.scheduleFlush()
      return
    }

    // Pure priority-only update: zero geometry reads, zero recalculations, zero rAF.
    if (priorityOnlyDirty && this.cachedSnapshot) {
      this.refreshPriorityOnly()
    }
  }

  private refreshPriorityOnly(): void {
    const snap = this.cachedSnapshot
    if (!snap) return
    const nextReserved = resolveReservedIntersections(
      this.gridEl,
      snap.colCount,
      snap.rowCount,
    )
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
    const hadDirtyCells = this.dirtyCells.size > 0
    const hadPriorityDirty = this.priorityDirty

    if (
      !hadTracksDirty &&
      !hadConfigDirty &&
      !hadDirtyCells &&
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
      const colGap = parsePx(cs.columnGap)
      const rowGap = parsePx(cs.rowGap)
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
        const readCut = (specific: string): boolean => {
          const val = (
            cs.getPropertyValue(specific) || cs.getPropertyValue("--grid-cut")
          ).trim()
          return val === "none"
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
          cutHorizontalSuspended: readCut("--grid-cut-horizontal"),
          cutVerticalSuspended: readCut("--grid-cut-vertical"),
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

      this.cachedTracks = {
        colTrackSizes,
        rowTrackSizes,
        colGap,
        rowGap,
        paddingLeft,
        paddingRight,
        paddingTop,
        paddingBottom,
        boxWidth: this.gridBoxWidth,
        boxHeight: this.gridBoxHeight,
        frameWidth,
        dir,
        declaredCols,
      }
      this.tracksDirty = false
    }

    // 2. Read at most once per affected solid cell (0 reads on unaffected cells).
    if (hadDirtyCells) {
      const gridRect = this.gridEl.getBoundingClientRect()
      for (const cell of this.dirtyCells) {
        const mode = parseSolidMode(cell.getAttribute("data-solid"))
        if (mode === null || !cell.isConnected) {
          this.cachedSolidRects.delete(cell)
          continue
        }
        const rect = cell.getBoundingClientRect()
        if (rect.width <= 0.5 || rect.height <= 0.5) {
          this.cachedSolidRects.delete(cell)
        } else {
          const cutOverride = readCellCutOverride(cell)
          this.cachedSolidRects.set(cell, {
            left: rect.left - gridRect.left,
            top: rect.top - gridRect.top,
            right: rect.right - gridRect.left,
            bottom: rect.bottom - gridRect.top,
            mode,
            cutHorizontalSuspended: cutOverride.horizontal,
            cutVerticalSuspended: cutOverride.vertical,
          })
        }
      }
      this.dirtyCells.clear()
    }

    // 3. Recompute intersection geometry from cached inputs.
    const tracks = this.cachedTracks
    const nextSnapshot = computeGridIntersections({
      colTrackSizes: tracks.colTrackSizes,
      rowTrackSizes: tracks.rowTrackSizes,
      colGap: tracks.colGap,
      rowGap: tracks.rowGap,
      paddingLeft: tracks.paddingLeft,
      paddingRight: tracks.paddingRight,
      paddingTop: tracks.paddingTop,
      paddingBottom: tracks.paddingBottom,
      boxWidth: tracks.boxWidth,
      boxHeight: tracks.boxHeight,
      frameWidth: tracks.frameWidth,
      dir: this.probeDir ?? tracks.dir,
      declaredCols: tracks.declaredCols,
      frame: parseFrameAttribute(this.gridEl.getAttribute("data-frame")),
      guides: parseGuidesAttribute(this.gridEl.getAttribute("data-guides")),
      segmentedGuides: parseGuidesAttribute(
        this.gridEl.getAttribute("data-segmented-guides"),
      ),
      visibility: this.visibility,
      insets: this.insets,
      solidRects: Array.from(this.cachedSolidRects.values()),
    })

    this.configDirty = false

    const nextReserved = resolveReservedIntersections(
      this.gridEl,
      nextSnapshot.colCount,
      nextSnapshot.rowCount,
    )
    const nextReservedSig = serializeReservedKeys(nextReserved)
    this.priorityDirty = false

    const snapshotChanged =
      this.cachedSnapshot === null ||
      this.cachedSnapshot.signature !== nextSnapshot.signature
    const reservedChanged = nextReservedSig !== this.cachedReservedSignature

    if (snapshotChanged) {
      this.cachedSnapshot = nextSnapshot
    }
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
    for (const cell of this.solidAnchorProbes.keys()) {
      cell.removeAttribute("data-gi-anchor")
      cell.style.removeProperty("--_gi-anchor")
    }
    this.solidAnchorProbes.clear()
    this.probeToCell.clear()
    this.observedCells.clear()
    this.cachedSolidRects.clear()
    this.dirtyCells.clear()
    if (this.probeHost) {
      this.probeHost.remove()
      this.probeHost = null
    }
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
