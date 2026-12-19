"use client"

import {
  Fragment,
  cloneElement,
  isValidElement,
  useCallback,
  useMemo,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react"
import { cn } from "cn"
import {
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import {
  inertLabelProbe,
  overflowChildren,
  overflowLink,
  sizingProps,
  useOverflowList,
  type OverflowEntry,
  type OverflowListProps,
} from "@/components/ui/shadcn-extended/overflow-list"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"

// Try every root-preserving range before allowing Home into the menu.
function* ancestors(count: number) {
  for (const start of [1, 0]) {
    for (let end = start + 1; end < count; end++) yield { start, end }
  }
}

interface RouterRefs {
  source: HTMLLIElement | null
  label: HTMLSpanElement | null
}

type RouterSlot = keyof RouterRefs

interface RouterBinding {
  readonly setSource: (
    entryKey: string,
    node: HTMLLIElement | null,
  ) => (() => void) | undefined
  readonly setLabel: (
    entryKey: string,
    node: HTMLSpanElement | null,
  ) => (() => void) | undefined
}

function attachRouterNode<K extends RouterSlot>(
  map: Map<string, RouterRefs>,
  entryKey: string,
  slot: K,
  node: RouterRefs[K],
) {
  if (node) {
    let refs = map.get(entryKey)
    if (!refs) {
      refs = { source: null, label: null }
      map.set(entryKey, refs)
    }
    refs[slot] = node
    return () => {
      const current = map.get(entryKey)
      if (current && current[slot] === node) {
        current[slot] = null
        if (current.source === null && current.label === null)
          map.delete(entryKey)
      }
    }
  }
  const refs = map.get(entryKey)
  if (refs) {
    refs[slot] = null
    if (refs.source === null && refs.label === null) map.delete(entryKey)
  }
  return undefined
}

function createRouterStore() {
  const refs = new Map<string, RouterRefs>()
  const styled = new WeakSet<HTMLElement>()
  return {
    setSource(entryKey: string, node: HTMLLIElement | null) {
      return attachRouterNode(refs, entryKey, "source", node)
    },
    setLabel(entryKey: string, node: HTMLSpanElement | null) {
      return attachRouterNode(refs, entryKey, "label", node)
    },
    sync() {
      for (const { source, label } of refs.values()) {
        const element = source?.firstElementChild
        if (!(element instanceof HTMLElement) || !label || styled.has(label))
          continue
        label.className = element.className
        label.style.cssText = element.style.cssText
        styled.add(label)
      }
    },
  }
}

function RouterItem({
  item,
  entryKey,
  setSource,
}: {
  item: ReactElement<ComponentProps<typeof BreadcrumbItem>>
  entryKey: string
  setSource: RouterBinding["setSource"]
}) {
  const attach = useCallback(
    (node: HTMLLIElement | null) => setSource(entryKey, node),
    [setSource, entryKey],
  )
  const mergedRef = useMergedRefs(item.props.ref, attach)
  return cloneElement(item, { ref: mergedRef })
}

// Replace the inner label when its renderer changes, even in the menu.
// The measured wrapper stays mounted so only a real resize invalidates it.
function RouterLabel({
  link,
  probedChildren,
  entryKey,
  setLabel,
}: {
  link: ComponentProps<typeof BreadcrumbLink>
  probedChildren: ReactNode[]
  entryKey: string
  setLabel: RouterBinding["setLabel"]
}) {
  const { render, className } = link
  const [previous, setPrevious] = useState({ render, key: 0 })
  if (previous.render !== render) setPrevious({ render, key: previous.key + 1 })
  const attach = useCallback(
    (node: HTMLSpanElement | null) => setLabel(entryKey, node),
    [setLabel, entryKey],
  )
  const router = isValidElement<ComponentProps<"a">>(render)
    ? render.props
    : undefined
  return (
    <span
      key={previous.key}
      ref={attach}
      className={cn(className, router?.className)}
      {...sizingProps(link, router?.style)}
    >
      {probedChildren}
    </span>
  )
}

function probeEllipsis(part: ReactElement, key: number): ReactNode | null {
  if (
    !isValidElement<ComponentProps<typeof BreadcrumbEllipsis>>(part) ||
    part.type !== BreadcrumbEllipsis
  )
    return null
  return (
    <span
      key={key}
      className={cn(
        "flex size-5 items-center justify-center [&>svg]:size-4",
        part.props.className,
      )}
      {...sizingProps(part.props)}
    >
      <svg />
    </span>
  )
}

function triggerItem(panel: ReactNode) {
  return <BreadcrumbItem>{panel}</BreadcrumbItem>
}

function ancestor(
  item: ReactNode,
  terminal: boolean,
  seen: Map<string, number>,
  router: RouterBinding,
): OverflowEntry | null {
  if (
    !isValidElement<ComponentProps<typeof BreadcrumbItem>>(item) ||
    item.type !== BreadcrumbItem
  )
    return null
  const parts = overflowChildren(item.props.children)
  const part = parts[0]
  if (
    parts.length !== 1 ||
    !isValidElement<ComponentProps<typeof BreadcrumbLink>>(part) ||
    part.type !== (terminal ? BreadcrumbPage : BreadcrumbLink)
  )
    return null
  const { className, children } = part.props
  // Only copy text and intrinsic SVG boxes into the inert probe. A component
  // label could own a second ref or run effects while its ancestor is hidden.
  const probed = inertLabelProbe(children)
  if (!probed) return null
  if (terminal) {
    return {
      kind: "static",
      key: "page",
      row: item,
      probe: (
        <span
          className={cn("inline-flex items-center gap-1", item.props.className)}
          {...sizingProps(item.props)}
        >
          <span
            className={cn("font-normal", className)}
            {...sizingProps(part.props)}
          >
            {probed}
          </span>
        </span>
      ),
    }
  }
  const panelLink = cloneElement(part, {
    className: cn(
      "flex min-h-11 w-full items-center rounded-md px-3 py-2 hover:bg-muted",
      className,
    ),
  })
  const hasCustomRender = part.props.render !== undefined
  const probe = hasCustomRender ? null : (
    <span
      className={cn("inline-flex items-center gap-1", item.props.className)}
      {...sizingProps(item.props)}
    >
      <span className={className} {...sizingProps(part.props)}>
        {probed}
      </span>
    </span>
  )
  const entry = overflowLink({
    row: item,
    probe,
    link: part.props,
    item: panelLink,
    closeItemOnActivate: true,
    seen,
  })
  if (!hasCustomRender) return entry
  return {
    ...entry,
    row: (
      <RouterItem
        item={item}
        entryKey={entry.key}
        setSource={router.setSource}
      />
    ),
    probe: (
      <span
        className={cn("inline-flex items-center gap-1", item.props.className)}
        {...sizingProps(item.props)}
      >
        <RouterLabel
          link={part.props}
          probedChildren={probed}
          entryKey={entry.key}
          setLabel={router.setLabel}
        />
      </span>
    ),
  }
}

export interface BreadcrumbOverflowListProps
  extends ComponentProps<"ol">, OverflowListProps {
  /** Decorative content inside each stock separator. */
  separator?: ReactNode
}

export function BreadcrumbOverflowList({
  children,
  separator,
  triggerLabel = "Show hidden ancestors",
  triggerIcon,
  triggerWidth,
  overflow,
  overlay,
  open,
  onOpenChange,
  onOpenChangeComplete,
  className,
  ref,
  ...props
}: BreadcrumbOverflowListProps) {
  const parts = useMemo(() => overflowChildren(children), [children])
  const icon = useMemo(
    () => triggerIcon ?? <BreadcrumbEllipsis />,
    [triggerIcon],
  )
  const divider = <BreadcrumbSeparator>{separator}</BreadcrumbSeparator>
  const [router] = useState(createRouterStore)
  const entries = useMemo(() => {
    const seen = new Map<string, number>()
    return parts.map((child, index) =>
      ancestor(child, index === parts.length - 1, seen, router),
    )
  }, [parts, router])
  // A renderer can supply classes and inline styles only when mounted in the
  // real row. Snapshot once per label instance before useOverflowList observes
  // probes so ResizeObserver sees styled boxes in the initial batch.
  useIsomorphicLayoutEffect(() => {
    router.sync()
  })
  const list = useOverflowList<HTMLOListElement>({
    className,
    entries,
    fallback:
      entries.includes(null) &&
      !parts.some(
        (part) => isValidElement(part) && part.type === BreadcrumbSeparator,
      )
        ? parts.map((part, index) => (
            <Fragment key={index}>
              {index > 0 ? divider : null}
              {part}
            </Fragment>
          ))
        : children,
    policy: ancestors,
    placement: {
      kind: "inline",
      separator: divider,
      renderTriggerItem: triggerItem,
    },
    probeTriggerIcon: probeEllipsis,
    triggerLabel,
    triggerIcon: icon,
    triggerWidth,
    overflow,
    overlay,
    open,
    onOpenChange,
    onOpenChangeComplete,
  })
  const mergedRef = useMergedRefs(list.ref, ref)
  return <BreadcrumbList {...props} {...list} ref={mergedRef} />
}
