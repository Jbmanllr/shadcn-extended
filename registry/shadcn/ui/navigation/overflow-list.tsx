"use client"

import {
  Fragment,
  cloneElement,
  isValidElement,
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
  readonly active?: boolean
  readonly row: ReactElement
  readonly probe: ReactNode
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
  renderTrigger?: (
    button: ReactElement<ComponentProps<"button">>,
  ) => ReactElement
  renderTriggerProbe?: (props: {
    className: string
    children: ReactNode
  }) => ReactNode
  separator?: ReactElement<ComponentProps<"li">>
}

function inPanel(layout: OverflowLayout, index: number) {
  return index >= layout.start && index < layout.end
}

function rowEntries(entries: OverflowEntry[], layout: OverflowLayout) {
  return entries.filter((_, index) => !inPanel(layout, index))
}

function useOverflowSession({
  overlay,
  open: controlled,
  onOpenChange,
  onOpenChangeComplete,
  handoff,
}: OverflowListProps & Pick<ListOptions, "handoff">) {
  const [layout, setLayout] = useState(SCROLLABLE_OVERFLOW)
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
  target: OverflowLayout,
  session: ReturnType<typeof useOverflowSession>,
  overlay?: OverflowOverlay,
  handoff?: OverflowHandoff,
) {
  const { layout, setLayout, following, setFollowing } = session
  const localButton = useRef<HTMLButtonElement>(null)
  const localContent = useRef<HTMLDivElement>(null)
  const button = overlay?.triggerRef ?? localButton
  const content = overlay?.contentRef ?? localContent
  const pending = useRef<{ target: OverflowLayout; key: string } | null>(null)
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
      list.querySelectorAll<HTMLElement>("a[href],button"),
    ).filter((node) => node !== button.current)
    const visible = rowEntries(entries, layout)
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
    const leaving = visible.find(
      (e) => e.key === handoff?.rowKey && !restored.includes(e),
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
        if (returning) pending.current.key = returning.key
      } else if (session.open) {
        pending.current = {
          target,
          key: (returning ?? entries[layout.start]).key,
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
          restored[layout.start])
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
    button: localButton,
    content: localContent,
    onBlur() {
      displaced.current = null
    },
  }
}

function useMeasurement<T extends HTMLElement>(policy: OverflowPolicy) {
  const [target, setTarget] = useState(SCROLLABLE_OVERFLOW)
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
    const current = createOverflowMeasurement(ref.current!, setTarget)
    measurement.current = current
    return () => current.disconnect()
  }, [])
  useLayoutEffect(() => {
    const [gapProbe, trigger, ...boxes] = Array.from(probes.current!.children)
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
  triggerLabel,
  triggerIcon,
  triggerWidth = "2.25rem",
  overflow,
  renderTrigger,
  renderTriggerProbe,
  separator,
  ...options
}: ListOptions) {
  const { ref, probes, target, boundary } = useMeasurement<T>(policy)
  const session = useOverflowSession(options)
  const warnings = useRef(new Set<string>())
  const unsupported = parsed.includes(null)
  useLayoutEffect(() => {
    if (unsupported)
      warnDevOnce(
        warnings.current,
        "unsupported",
        "[systheme] Unsupported overflow entry. Showing the full scrollable list.",
      )
  }, [unsupported])

  const supported = parsed.filter((entry) => entry !== null)
  const [opening, setOpening] = useState<OverflowEntry[] | null>(null)
  if (session.mounted && !opening && !unsupported) setOpening(supported)
  if (!session.mounted && opening) setOpening(null)
  const retain = opening && (unsupported || supported.length < opening.length)
  const entries = retain ? opening : supported
  const next = retain || unsupported ? SCROLLABLE_OVERFLOW : target
  const { layout, button, content, onBlur } = useOverflowFocus(
    entries,
    ref,
    next,
    session,
    options.overlay,
    options.handoff,
  )
  const { start, end } = layout
  const hidden = entries.slice(start, end)
  const active = hidden.some((entry) => entry.active)
  const dimensions = {
    "--overflow-trigger-width":
      typeof triggerWidth === "number"
        ? String(triggerWidth) + "px"
        : triggerWidth,
  } as CSSProperties
  const triggerProbe = useMemo(
    () =>
      renderTriggerProbe?.({
        className: triggerProbeClassName,
        children: triggerIcon,
      }) ?? <span className={triggerProbeClassName} />,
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
  const trigger = renderTrigger ? renderTrigger(control) : control
  const dropdown = (
    <DropdownMenu {...session.root}>
      <DropdownMenuTrigger render={trigger} />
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
  const visible = entries.map((entry, i) => {
    const replaces = inPanel(layout, i)
    if (replaces && i !== start) return null
    return (
      <Fragment key={replaces ? "trigger" : entry.key}>
        {/* The terminal page never moves. Observe its live separator so a
            custom separator mounts once per boundary, even during sizing. */}
        {i > 0 && separator
          ? i === entries.length - 1
            ? cloneElement(separator, { ref: boundary })
            : separator
          : null}
        {replaces ? (
          <li>
            {overflow
              ? overflow({
                  trigger,
                  dropdown,
                  items: hidden.map((e) => e.item),
                })
              : dropdown}
          </li>
        ) : (
          entry.row
        )}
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
        {unsupported && !retain ? fallback : visible}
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
            <span className="flex w-max" key={entry.key}>
              {entry.probe}
            </span>
          ))}
        </li>
      </>
    ),
  }
}
