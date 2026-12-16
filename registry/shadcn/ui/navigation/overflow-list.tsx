"use client"

import {
  Fragment,
  cloneElement,
  isValidElement,
  useCallback,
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
  type OverflowSizingSource,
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
// Structural binding keeps the adaptive controller out of standalone installs.
interface OverflowOverlay {
  readonly swapPhase: "idle" | "withdrawing"
  readonly open: boolean
  readonly modal: boolean | "trap-focus"
  readonly isSwapActive: boolean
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

export interface OverflowEntry {
  readonly key: string
  readonly placementKey?: string
  readonly active?: boolean
  readonly empty?: ReactElement
  readonly row: ReactElement
  readonly probe: ReactNode
  readonly sizingSource?: () => OverflowSizingSource
  readonly item: ReactElement
  readonly menu: ReactElement
}

type LinkProps = useRender.ComponentProps<
  "a",
  { active: boolean },
  ComponentProps<"a">
> & {
  "data-adaptive-focus"?: string
  active?: boolean
  closeOnClick?: boolean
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
  ...entry
}: Pick<OverflowEntry, "row" | "probe" | "item"> & {
  link: LinkProps
  path?: readonly string[]
}): OverflowEntry {
  const renderer = isValidElement<{ to?: unknown; href?: string }>(link.render)
    ? link.render.props
    : undefined
  const destination =
    link.href ?? renderer?.href ?? renderer?.to ?? entry.row.key ?? link.id
  const key =
    link["data-adaptive-focus"] ?? JSON.stringify([...path, destination])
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
  const item = cloneElement(
    entry.item as ReactElement<{ "data-adaptive-focus"?: string }>,
    { key, "data-adaptive-focus": key },
  )
  return {
    ...entry,
    key,
    menu,
    item,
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
  triggerLabel: string
  triggerItem?: (
    panel: ((className?: string) => ReactNode) | null,
  ) => ReactElement
  renderTriggerProbe?: (props: {
    className: string
    children: ReactNode
  }) => ReactNode
  separator?: ReactElement<ComponentProps<"li">>
}

// Public focus keys can also be "page" or "trigger".
function placementKey(entry: OverflowEntry) {
  return entry.placementKey ?? "entry:" + entry.key
}

function inPanel(layout: OverflowLayout, index: number) {
  return index >= layout.start && index < layout.end
}

function rowEntries(
  entries: (OverflowEntry | undefined)[],
  layout: OverflowLayout,
) {
  return entries.filter(
    (entry, index): entry is OverflowEntry =>
      !!entry && entry.placementKey !== "page" && !inPanel(layout, index),
  )
}

// A range belongs to the order that was measured. Keep surviving destinations
// in their previous locations until handoff, even when the bounds are unchanged.
interface Placement extends OverflowLayout {
  readonly keys?: readonly string[]
}

function orderedEntries(entries: OverflowEntry[], layout: Placement) {
  if (
    !layout.keys ||
    (layout.keys.length === entries.length &&
      layout.keys.every((key, index) => key === placementKey(entries[index])))
  )
    return entries
  const byKey = new Map(entries.map((entry) => [placementKey(entry), entry]))
  return layout.keys.map((key) => byKey.get(key))
}

function useOverflowSession({
  overlay,
  open: controlled,
  onOpenChange,
  onOpenChangeComplete,
  handoff,
}: OverflowListProps & Pick<ListOptions, "handoff">) {
  const [layout, setLayout] = useState<Placement>(SCROLLABLE_OVERFLOW)
  const hasTrigger = layout.start !== layout.end
  const [uncontrolled, setOpen] = useState(false)
  const open = hasTrigger && (controlled ?? uncontrolled)
  const actionsRef =
    useRef<NonNullable<RootProps["actionsRef"]>["current"]>(null)
  const [mounted, setMounted] = useState(false)
  if (open && !mounted) setMounted(true)
  const root: RootProps = {
    open,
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

  // Keep the same Retraction Lock while waiting for one host to close and
  // the other host to register its new trigger in the stock arrow sequence.
  const [following, setFollowing] = useState<string | null>(null)
  useBarRetractionLock(
    !!following ||
      !!handoff?.rowKey ||
      (hasTrigger && (overlay?.isSwapActive ?? mounted)),
  )
  const shared = { layout, setLayout, following, setFollowing }
  if (overlay)
    return {
      ...shared,
      root: { ...overlay.root, modal: overlay.modal === true },
      open: overlay.open,
      mounted: hasTrigger && overlay.isSwapActive,
      close: overlay.close,
    }
  return {
    ...shared,
    root,
    open,
    mounted,
    close: () => actionsRef.current?.close(),
  }
}

function useOverflowFocus(
  entries: OverflowEntry[],
  row: React.RefObject<HTMLElement | null>,
  target: Placement,
  session: ReturnType<typeof useOverflowSession>,
  overlay?: OverflowOverlay,
  handoff?: OverflowHandoff,
) {
  const { layout, setLayout, following, setFollowing } = session
  const placed = orderedEntries(entries, layout)
  const localButton = useRef<HTMLButtonElement>(null)
  const localContent = useRef<HTMLDivElement>(null)
  const button = overlay?.triggerRef ?? localButton
  const content = overlay?.contentRef ?? localContent
  const pending = useRef<{
    target: OverflowLayout
    key: string | undefined
  } | null>(null)
  const closingRow = useRef<string | null>(null)
  const displaced = useRef<string | null>(null)
  const restore = useRef<
    "trigger" | { key: string; destination?: "row" | "panel" } | null
  >(null)
  useLayoutEffect(() => {
    const list = row.current!
    if (layout === target && !restore.current) {
      if (closingRow.current || pending.current) setFollowing(null)
      closingRow.current = null
      pending.current = null
      return
    }
    const controls = Array.from(
      list.querySelectorAll<HTMLElement>("a,button:not([hidden])"),
    ).filter((node) => node !== button.current)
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
    const entry = visible[controls.findIndex((control) => control === active)]
    const moved =
      entry && inPanel(target, entries.indexOf(entry)) ? entry : null
    const restored = rowEntries(entries, target)
    const restoredSet = new Set(restored)
    const leaving = visible.find(
      (e) => e.key === handoff?.rowKey && !restoredSet.has(e),
    )
    if (leaving && handoff) {
      if (closingRow.current !== leaving.key) {
        closingRow.current = leaving.key
        if (!handoff.preview) setFollowing(leaving.key)
        handoff.closeRow()
      }
      return
    }
    // A Drawer can keep an accordion expanded after focus moves to a
    // sibling link. Follow that link before considering the open section.
    const focusedKey = content.current?.contains(active)
      ? active?.getAttribute("data-adaptive-focus")
      : null
    const panelKey =
      focusedKey && entries.some((entry) => entry.key === focusedKey)
        ? focusedKey
        : handoff?.panelKey
    const returning = restored.find((e) => e.key === panelKey)
    const removeTrigger = target.start === target.end
    // Keep the entire old range through a dismissal request, a veto, and
    // the accepted exit. Until completion the popup still owns its anchors.
    if (
      button.current &&
      session.mounted &&
      (returning ||
        removeTrigger ||
        !session.open ||
        pending.current?.target === target)
    ) {
      if (pending.current?.target === target) {
        // After a veto the user can keep navigating until close is accepted.
        if (panelKey) pending.current.key = panelKey
      } else if (session.open) {
        pending.current = {
          target,
          key: returning?.key ?? entries[layout.start]?.key,
        }
        if (
          returning &&
          handoff?.panelKey === returning.key &&
          !handoff.preview
        )
          setFollowing(returning.key)
        session.close()
      }
      return
    }
    // An accepted exit can outlive another ResizeObserver delivery.
    const accepted =
      !session.mounted && pending.current
        ? (restored.find((item) => item.key === pending.current?.key) ??
          (removeTrigger ? restored[layout.start] : "trigger"))
        : null
    pending.current = null
    const closed = closingRow.current
    closingRow.current = null
    if (
      closed &&
      closed === following &&
      !handoff?.rowKey &&
      !restored.some((e) => e.key === closed)
    ) {
      restore.current = { key: closed, destination: "panel" }
    } else if (accepted === "trigger") {
      restore.current = "trigger"
    } else if (accepted) {
      restore.current =
        accepted.key === following
          ? { key: accepted.key, destination: "row" }
          : accepted
    } else if (moved) {
      displaced.current = moved.key
      restore.current = "trigger"
    } else if (active === button.current && active) {
      restore.current =
        restored.find((e) => e.key === displaced.current) ??
        (target.start === target.end ? restored[layout.start] : null)
    }
    if (!restore.current) setFollowing(null)
    setLayout(target)
  }, [
    row,
    layout,
    placed,
    target,
    entries,
    content,
    button,
    session,
    setLayout,
    overlay,
    following,
    setFollowing,
    handoff,
  ])
  return {
    layout,
    placed,
    button: localButton,
    content: localContent,
    onBlur() {
      displaced.current = null
    },
  }
}

function useMeasurement<T extends HTMLElement>(
  policy: OverflowPolicy,
  entries: OverflowEntry[],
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
      sources: entries.flatMap((entry) => entry.sizingSource?.() ?? []),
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
  triggerLabel,
  triggerIcon,
  triggerWidth = "2.25rem",
  overflow,
  triggerItem,
  renderTriggerProbe,
  separator,
  ...options
}: ListOptions) {
  const session = useOverflowSession(options)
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

  const entries = parsed.filter((entry) => entry !== null)
  const retain = unsupported && session.mounted
  const { ref, probes, target, boundary } = useMeasurement<T>(policy, entries)
  const next = unsupported ? SCROLLABLE_OVERFLOW : target
  const { layout, placed, button, content, onBlur } = useOverflowFocus(
    entries,
    ref,
    next,
    session,
    options.overlay,
    options.handoff,
  )
  const { start, end } = layout
  const hidden = placed.slice(start, end).filter((entry) => entry !== undefined)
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
  const triggerProbe = useMemo(
    () =>
      renderTriggerProbe?.({
        className: triggerProbeClassName,
        children: triggerIcon,
      }) ?? (
        // An empty label must report zero for intrinsic widths. Otherwise
        // Core could mistake the button border for the entire trigger.
        <span className={cn(triggerProbeClassName, "border-0 p-0")} />
      ),
    [renderTriggerProbe, triggerIcon],
  )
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
          items: hidden.map((e) => e.item),
        })
      : dropdown
  }
  const visible = placed.map((entry, i) => {
    const replaces = inPanel(layout, i)
    if (triggerItem)
      return entry ? (
        <Fragment key={placementKey(entry)}>
          {replaces ? entry.empty : entry.row}
        </Fragment>
      ) : null
    if (replaces ? i !== start : !entry) return null
    return (
      <Fragment key={replaces || !entry ? "trigger" : placementKey(entry)}>
        {/* The terminal page never moves. Observe its live separator so a
            custom separator mounts once per boundary, even during sizing. */}
        {i > 0 && separator
          ? i === placed.length - 1
            ? cloneElement(separator, { ref: boundary })
            : separator
          : null}
        {replaces ? <li>{panel()}</li> : entry?.row}
      </Fragment>
    )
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
            {triggerItem?.(start === end ? null : panel)}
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
