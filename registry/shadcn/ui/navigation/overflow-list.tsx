"use client"

import {
  Fragment,
  cloneElement,
  isValidElement,
  useCallback,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react"

import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useBarRetractionLock } from "@/lib/bar-retraction-lock-context"
import { isNavLinkActivation } from "@/lib/dom-utils"
import { warnDevOnce } from "@/lib/runtime-primitives"
import {
  createOverflowMeasurement,
  SCROLLABLE_OVERFLOW,
  type OverflowPolicy,
  type OverflowLayout,
} from "@/lib/overflow-measurement"

const triggerAppearance = { variant: "ghost", size: "icon-lg" } as const
const triggerProbeClassName = cn(
  buttonVariants(triggerAppearance),
  "w-(--overflow-trigger-width) transition-none",
)

interface OverflowParts {
  readonly dropdown: ReactElement
  readonly trigger: ReactElement
  readonly items: ReactElement[]
}

type RootProps = ComponentProps<typeof DropdownMenu>
type MenuChangeDetails = Parameters<NonNullable<RootProps["onOpenChange"]>>[1]

// Structural binding keeps the adaptive controller out of standalone installs.
interface OverflowOverlay {
  readonly open: boolean
  readonly modal: boolean | "trap-focus"
  readonly session: {
    readonly id: number
    readonly phase: "ended" | "live" | "withdrawing"
  }
  readonly close: () => void
  readonly root: Pick<
    RootProps,
    "open" | "actionsRef" | "onOpenChange" | "onOpenChangeComplete"
  >
  readonly trigger: Pick<ComponentProps<"button">, "ref" | "onClick" | "id">
  readonly content: Pick<
    ComponentProps<typeof DropdownMenuContent>,
    "ref" | "finalFocus"
  >
  readonly triggerRef: React.RefObject<HTMLElement | null>
  readonly contentRef: React.RefObject<HTMLElement | null>
}

export interface OverflowListProps extends Pick<
  RootProps,
  "open" | "onOpenChange" | "onOpenChangeComplete"
> {
  readonly triggerLabel?: string
  readonly triggerIcon?: ReactNode
  readonly triggerWidth?: CSSProperties["width"]
  readonly overlay?: OverflowOverlay
  readonly overflow?: (parts: OverflowParts) => ReactNode
}

export interface OverflowDestinationEntry {
  readonly kind: "destination"
  readonly key: string
  readonly active?: boolean
  readonly empty?: ReactElement
  readonly row: ReactElement
  readonly probe: ReactNode
  readonly item: ReactElement
  readonly closeItemOnActivate?: boolean
  readonly menu: ReactElement
}

export interface OverflowStaticEntry {
  readonly kind: "static"
  readonly key: string
  readonly row: ReactElement
  readonly probe: ReactNode
}

export type OverflowEntry = OverflowDestinationEntry | OverflowStaticEntry

export type OverflowPlacement =
  | {
      readonly kind: "inline"
      readonly separator?: ReactElement<ComponentProps<"li">> | undefined
      readonly renderTriggerItem: (panel: ReactNode) => ReactElement
    }
  | {
      readonly kind: "trailing"
      readonly renderTriggerItem: (
        panel: ((className?: string) => ReactNode) | null,
      ) => ReactElement
    }

export type InertLabelProbeOptions =
  | {
      readonly kind: "trigger"
      readonly probeCustom?:
        ((element: ReactElement, key: number) => ReactNode | null) | undefined
    }
  | { readonly kind: "nav-entry" }
  | { readonly kind: "breadcrumb-entry" }

type LinkProps = useRender.ComponentProps<
  "a",
  { active: boolean },
  ComponentProps<"a">
> & {
  "data-adaptive-focus"?: string
  active?: boolean
  closeOnClick?: boolean
}

export function uniqueOverflowKey(rawKey: string, seen: Map<string, number>) {
  const next = (seen.get(rawKey) ?? 0) + 1
  seen.set(rawKey, next)
  if (next === 1) return rawKey
  let suffix = next
  let candidate = `${rawKey}#${suffix}`
  while (seen.has(candidate)) {
    suffix += 1
    candidate = `${rawKey}#${suffix}`
  }
  seen.set(candidate, 1)
  return candidate
}

// Merge stock menu semantics into the actual router anchor. An element's own
// click handler and the declaration both run before Base UI decides to close.
function MenuAnchor({
  link,
  ref,
  ...menu
}: ComponentProps<"a"> & { link: LinkProps }) {
  const {
    render,
    ref: linkRef,
    active = false,
    closeOnClick: _close,
    "data-adaptive-focus": _focus,
    ...anchor
  } = link
  return useRender({
    defaultTagName: "a",
    state: { active },
    ref: [ref ?? null, linkRef ?? null],
    render,
    props: mergeProps<"a">(
      menu,
      active ? { "aria-current": "page" } : undefined,
      anchor,
    ),
  })
}

export function overflowLink({
  link,
  path = [],
  seen,
  closeItemOnActivate,
  ...entry
}: Pick<OverflowDestinationEntry, "row" | "probe" | "item"> & {
  link: LinkProps
  path?: readonly string[]
  seen: Map<string, number>
  closeItemOnActivate?: boolean
}): OverflowDestinationEntry {
  const renderer = isValidElement<{ to?: unknown; href?: string }>(link.render)
    ? link.render.props
    : undefined
  const destination =
    link.href ?? renderer?.href ?? renderer?.to ?? entry.row.key ?? link.id
  const rawKey =
    link["data-adaptive-focus"] ?? JSON.stringify([...path, destination])
  const key = uniqueOverflowKey(rawKey, seen)
  const menu = (
    <DropdownMenuItem
      closeOnClick={link.closeOnClick}
      data-adaptive-focus={key}
      render={<MenuAnchor link={link} />}
      onClick={(event) => {
        if (!isNavLinkActivation(event)) event.preventBaseUIHandler()
      }}
    />
  )
  const item = isValidElement<{ "data-adaptive-focus"?: string }>(entry.item)
    ? cloneElement(entry.item, { key, "data-adaptive-focus": key })
    : entry.item
  return {
    kind: "destination",
    ...entry,
    key,
    menu,
    item,
    closeItemOnActivate,
    active: link.active ?? link["aria-current"] === "page",
  }
}

/**
 * ADR-0021 declarations can be grouped in arrays and fragments. Every
 * other value is opaque to this boundary. In particular a wrapper component
 * stays unsupported even if its own children happen to contain valid links.
 */
export function overflowChildren(children: ReactNode): ReactNode[] {
  if (children == null || typeof children === "boolean") return []
  if (Array.isArray(children)) return children.flatMap(overflowChildren)
  if (
    isValidElement<{ children: ReactNode }>(children) &&
    children.type === Fragment
  )
    return overflowChildren(children.props.children)
  return [children]
}

// Only forward attributes which size a label, never its id, handlers or ref.
export function sizingProps(
  { style, dir, lang }: Pick<ComponentProps<"span">, "style" | "dir" | "lang">,
  override?: CSSProperties,
) {
  return { style: override ? { ...style, ...override } : style, dir, lang }
}

function iconProbe(
  { className, style, width, height }: ComponentProps<"svg">,
  key: number,
) {
  return (
    <svg
      key={key}
      className={className}
      style={style}
      width={width}
      height={height}
    />
  )
}

// Never run a router or mount a second icon component for sizing. Copy only
// text, empty icon boxes, and mode-permitted inert wrappers into the probe.
export function inertLabelProbe(
  children: ReactNode,
  options: InertLabelProbeOptions,
): ReactNode[] | null {
  const parts: ReactNode[] = []
  for (const part of overflowChildren(children)) {
    if (
      typeof part === "string" ||
      typeof part === "number" ||
      typeof part === "bigint"
    ) {
      parts.push(part)
      continue
    }
    if (isValidElement<ComponentProps<"svg">>(part) && part.type === "svg") {
      parts.push(iconProbe(part.props, parts.length))
      continue
    }
    switch (options.kind) {
      case "trigger": {
        if (
          isValidElement<ComponentProps<"span">>(part) &&
          part.type === "span" &&
          !part.props.dangerouslySetInnerHTML
        ) {
          const label = inertLabelProbe(part.props.children, options)
          if (!label) return null
          parts.push(
            <span
              key={parts.length}
              className={part.props.className}
              {...sizingProps(part.props)}
            >
              {label}
            </span>,
          )
          continue
        }
        if (options.probeCustom && isValidElement(part)) {
          const custom = options.probeCustom(part, parts.length)
          if (custom === null) return null
          parts.push(custom)
          continue
        }
        return null
      }
      case "nav-entry": {
        if (
          isValidElement<ComponentProps<"svg">>(part) &&
          typeof part.type !== "string" &&
          (part.props["aria-hidden"] === true ||
            part.props["aria-hidden"] === "true")
        ) {
          parts.push(iconProbe(part.props, parts.length))
          continue
        }
        return null
      }
      case "breadcrumb-entry":
        return null
      default: {
        const _exhaustive: never = options
        return _exhaustive
      }
    }
  }
  return parts
}

// Sections can be open in a separate portal. The host owns their path and
// intent, while the list still owns both anchor lifetimes and focus timing.
export interface OverflowHandoff {
  readonly rowKey: string | null
  readonly panelKey: string | null
  readonly preview: boolean
  readonly closeRow: () => void
  readonly follow: (
    key: string,
    node: HTMLElement,
    destination: "row" | "panel",
  ) => void
}

interface ListOptions extends OverflowListProps {
  handoff?: OverflowHandoff
  entries: (OverflowEntry | null)[]
  fallback?: ReactNode
  className?: string | undefined
  policy: OverflowPolicy
  placement: OverflowPlacement
  triggerLabel: string
  probeTriggerIcon?: (element: ReactElement, key: number) => ReactNode | null
  renderTriggerProbe?: (props: {
    className: string
    children: ReactNode
  }) => ReactNode
}

// Public focus keys can also be "page" or "trigger".
function placementKey(entry: OverflowEntry) {
  return entry.kind === "static" ? "static:" + entry.key : "entry:" + entry.key
}

function inPanel(layout: OverflowLayout, index: number) {
  return index >= layout.start && index < layout.end
}

function rowEntries(
  entries: readonly (OverflowEntry | undefined)[],
  layout: OverflowLayout,
): OverflowDestinationEntry[] {
  return entries.filter(
    (entry, index): entry is OverflowDestinationEntry =>
      entry?.kind === "destination" && !inPanel(layout, index),
  )
}

// A range belongs to the order that was measured. Keep surviving destinations
// in their previous locations until handoff, even when the bounds are unchanged.
interface Placement extends OverflowLayout {
  readonly keys?: readonly string[]
}

function orderedEntries(entries: readonly OverflowEntry[], layout: Placement) {
  if (
    !layout.keys ||
    (layout.keys.length === entries.length &&
      layout.keys.every((key, index) => key === placementKey(entries[index])))
  )
    return entries
  const byKey = new Map(entries.map((entry) => [placementKey(entry), entry]))
  return layout.keys.map((key) => byKey.get(key))
}

type RestoreTarget =
  "trigger" | { readonly key: string; readonly destination?: "row" | "panel" }

interface PendingTransition {
  readonly target: OverflowLayout
  key: string | undefined
}

type OverflowTransitionPlan =
  | { readonly kind: "wait" }
  | {
      readonly kind: "close-row"
      readonly key: string
      readonly follow: boolean
    }
  | {
      readonly kind: "update-pending"
      readonly key: string | undefined
    }
  | {
      readonly kind: "close-panel"
      readonly pending: PendingTransition
      readonly followKey: string | null
    }
  | {
      readonly kind: "commit"
      readonly restore: RestoreTarget | null
      readonly displacedKey: string | null
      readonly keepFollowing: boolean
    }

interface TransitionSnapshot {
  readonly layout: Placement
  readonly target: Placement
  readonly entries: readonly OverflowEntry[]
  readonly visible: readonly OverflowDestinationEntry[]
  readonly open: boolean
  readonly mounted: boolean
  readonly hasButton: boolean
  readonly buttonFocused: boolean
  readonly activeEntry: OverflowDestinationEntry | undefined
  readonly focusedPanelKey: string | null
  readonly handoff:
    Pick<OverflowHandoff, "rowKey" | "panelKey" | "preview"> | undefined
  readonly pending: PendingTransition | null
  readonly closingRow: string | null
  readonly following: string | null
  readonly displaced: string | null
}

function planOverflowTransition({
  layout,
  target,
  entries,
  visible,
  open,
  mounted,
  hasButton,
  buttonFocused,
  activeEntry,
  focusedPanelKey,
  handoff,
  pending,
  closingRow,
  following,
  displaced,
}: TransitionSnapshot): OverflowTransitionPlan {
  const moved =
    activeEntry && inPanel(target, entries.indexOf(activeEntry))
      ? activeEntry
      : null
  const restored = rowEntries(entries, target)
  const restoredSet = new Set(restored)
  const leaving = visible.find(
    (entry) => entry.key === handoff?.rowKey && !restoredSet.has(entry),
  )
  if (leaving && handoff) {
    return closingRow === leaving.key
      ? { kind: "wait" }
      : { kind: "close-row", key: leaving.key, follow: !handoff.preview }
  }

  // A Drawer can keep an accordion expanded after focus moves to a
  // sibling link. Follow that link before considering the open section.
  const panelKey =
    focusedPanelKey &&
    entries.some(
      (entry) => entry.kind === "destination" && entry.key === focusedPanelKey,
    )
      ? focusedPanelKey
      : (handoff?.panelKey ?? undefined)
  const returning = restored.find((entry) => entry.key === panelKey)
  const removeTrigger = target.start === target.end

  // Keep the entire old range through a dismissal request, a veto, and
  // the accepted exit. Until completion the popup still owns its anchors.
  if (
    hasButton &&
    mounted &&
    (returning || removeTrigger || !open || pending?.target === target)
  ) {
    if (pending?.target === target) {
      // After a veto the user can keep navigating until close is accepted.
      return { kind: "update-pending", key: panelKey }
    }
    if (open) {
      const startEntry = entries[layout.start]
      return {
        kind: "close-panel",
        pending: {
          target,
          key:
            returning?.key ??
            (startEntry?.kind === "destination" ? startEntry.key : undefined),
        },
        followKey:
          returning && handoff?.panelKey === returning.key && !handoff.preview
            ? returning.key
            : null,
      }
    }
    return { kind: "wait" }
  }

  // An accepted exit can outlive another ResizeObserver delivery.
  const accepted =
    !mounted && pending
      ? (restored.find((item) => item.key === pending.key) ??
        (removeTrigger ? restored[layout.start] : "trigger"))
      : null

  let restore: RestoreTarget | null = null
  let displacedKey: string | null = null
  if (
    closingRow &&
    closingRow === following &&
    !handoff?.rowKey &&
    !restored.some((entry) => entry.key === closingRow)
  ) {
    restore = { key: closingRow, destination: "panel" }
  } else if (accepted === "trigger") {
    restore = "trigger"
  } else if (accepted) {
    restore =
      accepted.key === following
        ? { key: accepted.key, destination: "row" }
        : { key: accepted.key }
  } else if (moved) {
    displacedKey = moved.key
    restore = "trigger"
  } else if (buttonFocused) {
    const candidate =
      restored.find((entry) => entry.key === displaced) ??
      (removeTrigger ? restored[layout.start] : undefined)
    restore = candidate ? { key: candidate.key } : null
  }
  return {
    kind: "commit",
    restore,
    displacedKey,
    keepFollowing: restore !== null,
  }
}

interface TransitionSyncOptions {
  readonly sync: () => void
  readonly layout: Placement
  readonly target: Placement
  readonly open: boolean
  readonly mounted: boolean
  readonly following: string | null
  readonly rowKey: string | null | undefined
  readonly panelKey: string | null | undefined
  readonly preview: boolean | undefined
}

function useTransitionSync({
  sync,
  layout,
  target,
  open,
  mounted,
  following,
  rowKey,
  panelKey,
  preview,
}: TransitionSyncOptions) {
  const run = useEffectEvent(sync)
  useLayoutEffect(() => {
    run()
  }, [layout, target, open, mounted, following, rowKey, panelKey, preview])
}

function useOverflowSession({
  entries,
  row,
  target,
  overlay,
  open: controlled,
  onOpenChange,
  onOpenChangeComplete,
  handoff,
}: OverflowListProps &
  Pick<ListOptions, "handoff"> & {
    readonly entries: readonly OverflowEntry[]
    readonly row: React.RefObject<HTMLElement | null>
    readonly target: Placement
  }) {
  const [layout, setLayout] = useState<Placement>(SCROLLABLE_OVERFLOW)
  const hasTrigger = layout.start !== layout.end
  const [uncontrolled, setOpen] = useState(false)
  const standaloneOpen = hasTrigger && (controlled ?? uncontrolled)
  const actionsRef =
    useRef<NonNullable<RootProps["actionsRef"]>["current"]>(null)
  const [standaloneMounted, setMounted] = useState(false)
  if (standaloneOpen && !standaloneMounted) setMounted(true)

  const sessionActive =
    overlay !== undefined && overlay.session.phase !== "ended"
  const open = overlay ? overlay.open : standaloneOpen
  const mounted = overlay ? hasTrigger && sessionActive : standaloneMounted

  const root: RootProps = overlay
    ? { ...overlay.root, modal: overlay.modal === true }
    : {
        open: standaloneOpen,
        actionsRef,
        onOpenChange(next, details) {
          onOpenChange?.(next, details)
          if (!details.isCanceled && controlled === undefined) setOpen(next)
        },
        onOpenChangeComplete(next) {
          if (!next) setMounted(false)
          onOpenChangeComplete?.(next)
        },
      }

  const close = overlay
    ? overlay.close
    : () => {
        if (actionsRef.current) {
          actionsRef.current.close()
          return
        }
        if (!standaloneOpen) return
        let canceled = false
        let propagationAllowed = false
        const details: MenuChangeDetails = {
          reason: "imperative-action",
          event: new Event("change"),
          cancel() {
            canceled = true
          },
          allowPropagation() {
            propagationAllowed = true
          },
          preventUnmountOnClose() {},
          get isCanceled() {
            return canceled
          },
          get isPropagationAllowed() {
            return propagationAllowed
          },
          trigger: undefined,
        }
        onOpenChange?.(false, details)
        if (!canceled && controlled === undefined) setOpen(false)
      }

  // Keep the same Retraction Lock while waiting for one host to close and
  // the other host to register its new trigger in the stock arrow sequence.
  const [following, setFollowing] = useState<string | null>(null)
  useBarRetractionLock(
    !!following ||
      !!handoff?.rowKey ||
      (hasTrigger && (overlay ? sessionActive : standaloneMounted)),
  )

  const placed = orderedEntries(entries, layout)
  const localButton = useRef<HTMLButtonElement>(null)
  const localContent = useRef<HTMLDivElement>(null)
  const button = overlay?.triggerRef ?? localButton
  const content = overlay?.contentRef ?? localContent
  const pending = useRef<PendingTransition | null>(null)
  const closingRow = useRef<string | null>(null)
  const displaced = useRef<string | null>(null)
  const restore = useRef<RestoreTarget | null>(null)

  useTransitionSync({
    sync() {
      if (
        !overlay &&
        !standaloneOpen &&
        standaloneMounted &&
        !actionsRef.current
      )
        setMounted(false)
      const list = row.current!
      if (layout === target && !restore.current) {
        if (closingRow.current || pending.current) setFollowing(null)
        closingRow.current = null
        pending.current = null
        return
      }
      const controls = Array.from(
        list.querySelectorAll<HTMLElement>("a,button:not([hidden])"),
      ).filter((node) => node !== button.current && !node.closest("[inert]"))
      const visible = rowEntries(placed, layout)
      const focus = restore.current
      if (focus) {
        restore.current = null
        const node =
          focus === "trigger" || focus.destination === "panel"
            ? button.current
            : controls[visible.findIndex((e) => e.key === focus.key)]
        // Composite items register in layout effects. Wait for their indexes
        // before focusing a newly mounted link or trigger.
        const previous = list.ownerDocument.activeElement
        queueMicrotask(() => {
          // Drawer can restore its own trigger in the preceding microtask.
          // Continue that return to the row link, but respect unrelated focus.
          const active = list.ownerDocument.activeElement
          const returned =
            overlay && focus !== "trigger" && active === button.current
          if (node?.isConnected && (active === previous || returned)) {
            node.focus()
            if (focus !== "trigger" && focus.destination)
              handoff?.follow(focus.key, node, focus.destination)
          }
          // Focus may synchronously flush a render in WebKit. Keep the lock
          // through activation so the incoming section owns it before release.
          setFollowing(null)
        })
      }
      if (layout === target) return
      const active = list.ownerDocument.activeElement
      const activeEntry =
        visible[controls.findIndex((control) => control === active)]
      const focusedPanelKey = content.current?.contains(active)
        ? (active?.getAttribute("data-adaptive-focus") ?? null)
        : null
      const plan = planOverflowTransition({
        layout,
        target,
        entries,
        visible,
        open,
        mounted,
        hasButton: Boolean(button.current),
        buttonFocused: Boolean(active && active === button.current),
        activeEntry,
        focusedPanelKey,
        handoff,
        pending: pending.current,
        closingRow: closingRow.current,
        following,
        displaced: displaced.current,
      })
      switch (plan.kind) {
        case "wait":
          return
        case "close-row":
          closingRow.current = plan.key
          if (plan.follow) setFollowing(plan.key)
          handoff?.closeRow()
          return
        case "update-pending":
          if (plan.key && pending.current) pending.current.key = plan.key
          return
        case "close-panel":
          pending.current = plan.pending
          if (plan.followKey) setFollowing(plan.followKey)
          close()
          return
        case "commit":
          pending.current = null
          closingRow.current = null
          if (plan.displacedKey !== null) displaced.current = plan.displacedKey
          restore.current = plan.restore
          if (!plan.keepFollowing) setFollowing(null)
          setLayout(target)
          return
        default: {
          const _exhaustive: never = plan
          return _exhaustive
        }
      }
    },
    layout,
    target,
    open,
    mounted,
    following,
    rowKey: handoff?.rowKey,
    panelKey: handoff?.panelKey,
    preview: handoff?.preview,
  })

  return {
    layout,
    placed,
    root,
    mounted,
    close,
    button: localButton,
    content: localContent,
    onBlur() {
      displaced.current = null
    },
  }
}

function useMeasurement<T extends HTMLElement>(
  policy: OverflowPolicy,
  entries: readonly OverflowEntry[],
) {
  const keys = useRef<string[]>([])
  const [target, setTarget] = useState<Placement>(SCROLLABLE_OVERFLOW)
  const ref = useRef<T>(null)
  const probes = useRef<HTMLLIElement>(null)
  const boundary = useRef<HTMLLIElement>(null)
  const measurement = useRef<ReturnType<
    typeof createOverflowMeasurement
  > | null>(null)
  useLayoutEffect(() => {
    // Inherit the live row gap when attaching the sensor. WebKit does
    // not track gap changes through a var() fallback of "inherit".
    const container = probes.current!
    const gap = container.children[0] as HTMLElement
    container.style.columnGap = "inherit"
    gap.style.columnGap = "inherit"
    for (const child of gap.querySelectorAll("span"))
      child.style.columnGap = "inherit"
    const current = createOverflowMeasurement(ref.current!, (layout) =>
      setTarget({ ...layout, keys: keys.current }),
    )
    measurement.current = current
    return () => current.disconnect()
  }, [])
  useLayoutEffect(() => {
    const [gapProbe, trigger, ...boxes] = Array.from(probes.current!.children)
    keys.current = entries.map(placementKey)
    measurement.current!.update({
      entries: boxes,
      trigger,
      gapProbe,
      policy,
      separator: boundary.current
        ? { element: boundary.current, box: "border-box" }
        : undefined,
    })
  })
  return { ref, probes, target, boundary }
}

export function useOverflowList<T extends HTMLElement>({
  entries: parsed,
  fallback,
  className,
  policy,
  placement,
  triggerLabel,
  triggerIcon,
  triggerWidth = "2.25rem",
  overflow,
  probeTriggerIcon,
  renderTriggerProbe,
  ...options
}: ListOptions) {
  const warnings = useRef(new Set<string>())
  const unsupported = parsed.includes(null)
  useLayoutEffect(() => {
    if (unsupported)
      warnDevOnce(
        warnings.current,
        "unsupported",
        "[shadcn-extended] Unsupported overflow entry. Showing the full scrollable list.",
      )
  }, [unsupported])

  const entries = useMemo(
    () => parsed.filter((entry) => entry !== null),
    [parsed],
  )
  const { ref, probes, target, boundary } = useMeasurement<T>(policy, entries)
  const next = unsupported ? SCROLLABLE_OVERFLOW : target
  const session = useOverflowSession({
    ...options,
    entries,
    row: ref,
    target: next,
  })
  const { layout, placed, button, content, onBlur } = session
  const retain = unsupported && session.mounted
  const { start, end } = layout
  const hidden = placed
    .slice(start, end)
    .filter(
      (entry): entry is OverflowDestinationEntry =>
        entry?.kind === "destination",
    )
  const active = hidden.some((entry) => entry.active)
  const dimensions = {
    "--overflow-trigger-width":
      typeof triggerWidth === "number"
        ? String(triggerWidth) + "px"
        : triggerWidth,
  } as CSSProperties
  // Closed Surface changes replace the trigger without changing the range.
  const triggerRef = options.overlay?.triggerRef
  const preserveFocus = useCallback(
    (node: HTMLButtonElement | null) => {
      if (!node || !triggerRef) return
      const doc = node.ownerDocument
      return () => {
        if (doc.activeElement !== node) return
        queueMicrotask(() => {
          if (!node.isConnected && doc.activeElement === doc.body)
            triggerRef.current?.focus({ preventScroll: true })
        })
      }
    },
    [triggerRef],
  )
  const triggerProbe = useMemo(() => {
    const parts = inertLabelProbe(triggerIcon, {
      kind: "trigger",
      probeCustom: probeTriggerIcon,
    })
    if (!parts)
      return (
        // An empty label must report zero for intrinsic widths. Otherwise
        // Core could mistake the button border for the entire trigger.
        <span className={cn(triggerProbeClassName, "border-0 p-0")} />
      )
    return (
      renderTriggerProbe?.({
        className: triggerProbeClassName,
        children: parts,
      }) ?? <span className={triggerProbeClassName}>{parts}</span>
    )
  }, [probeTriggerIcon, renderTriggerProbe, triggerIcon])
  const control = (
    <Button
      {...triggerAppearance}
      ref={button}
      {...options.overlay?.trigger}
      onBlur={onBlur}
      type="button"
      className="w-(--overflow-trigger-width) transition-colors data-active:bg-muted"
      data-active={active ? "" : undefined}
      style={dimensions}
      aria-label={triggerLabel}
    >
      {triggerIcon}
    </Button>
  )
  const trigger = useRender({
    render: control,
    ref: triggerRef && !session.mounted ? preserveFocus : null,
  })
  function panel(className?: string) {
    const button =
      className && isValidElement<ComponentProps<"button">>(trigger)
        ? cloneElement(trigger, {
            className: cn(className, control.props.className),
          })
        : trigger
    const dropdown = (
      <DropdownMenu {...session.root}>
        <DropdownMenuTrigger render={button} />
        <DropdownMenuContent
          ref={content}
          {...options.overlay?.content}
          finalFocus={
            layout === next ? options.overlay?.content.finalFocus : false
          }
          aria-label={triggerLabel}
        >
          {hidden.map((entry) => (
            <Fragment key={entry.key}>{entry.menu}</Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    )
    return overflow
      ? overflow({
          trigger: button,
          dropdown,
          items: hidden.map((entry) => {
            if (
              !entry.closeItemOnActivate ||
              !isValidElement<{
                onClick?: React.MouseEventHandler<HTMLElement>
              }>(entry.item)
            )
              return entry.item
            const item = entry.item
            return cloneElement(item, {
              onClick(event) {
                item.props.onClick?.(event)
                if (isNavLinkActivation(event)) session.close()
              },
            })
          }),
        })
      : dropdown
  }
  const visible = placed.map((entry, i) => {
    const replaces = inPanel(layout, i)
    switch (placement.kind) {
      case "trailing":
        return entry ? (
          <Fragment key={placementKey(entry)}>
            {replaces && entry.kind === "destination" ? entry.empty : entry.row}
          </Fragment>
        ) : null
      case "inline": {
        if (replaces ? i !== start : !entry) return null
        return (
          <Fragment key={replaces || !entry ? "trigger" : placementKey(entry)}>
            {/* The terminal page never moves. Observe its live separator so a
                custom separator mounts once per boundary, even during sizing. */}
            {i > 0 && placement.separator
              ? i === placed.length - 1
                ? cloneElement(placement.separator, { ref: boundary })
                : placement.separator
              : null}
            {replaces ? placement.renderTriggerItem(panel()) : entry?.row}
          </Fragment>
        )
      }
      default: {
        const _exhaustive: never = placement
        return _exhaustive
      }
    }
  })
  return {
    ref,
    // overflow-x-auto: Children draw focus rings and outlines inward so fallback never changes the measured allocation.
    className: cn(
      className,
      "relative flex min-w-0 flex-nowrap justify-start whitespace-nowrap [&>li]:shrink-0",
      (layout.scrollable || unsupported) &&
        "overflow-x-auto [&_:focus-visible]:ring-inset [&_:focus-visible]:-outline-offset-2",
    ),
    children: (
      <>
        {unsupported && !retain ? (
          fallback
        ) : (
          <>
            {visible}
            {placement.kind === "trailing"
              ? placement.renderTriggerItem(start === end ? null : panel)
              : null}
          </>
        )}
        <li
          inert
          aria-hidden="true"
          ref={probes}
          className="invisible absolute inset-0 overflow-hidden"
        >
          {/* A percentage gap and zero both contribute zero intrinsic width.
              The fixed grid gives percentages a basis so its square changes
              the sensor height, without changing its measured inline size. */}
          <span className="flex min-h-px w-max">
            <span className="w-0">
              <span className="grid w-[1024px] grid-cols-2">
                <span className="aspect-square w-full" />
              </span>
            </span>
            <span />
          </span>
          <span className="flex w-max" style={dimensions}>
            {triggerProbe}
          </span>
          {entries.map((entry) => (
            <span className="flex w-max" key={placementKey(entry)}>
              {entry.probe}
            </span>
          ))}
        </li>
      </>
    ),
  }
}
