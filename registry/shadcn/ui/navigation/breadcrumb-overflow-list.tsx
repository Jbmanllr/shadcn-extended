"use client"

import {
  Fragment,
  cloneElement,
  isValidElement,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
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
  reset: (() => void) | null
  dirty: boolean
}

interface RouterBinding {
  readonly setSource: (
    entryKey: string,
    node: HTMLLIElement | null,
  ) => (() => void) | undefined
  readonly setLabel: (
    entryKey: string,
    node: HTMLSpanElement | null,
    reset: () => void,
  ) => (() => void) | undefined
  readonly markDirty: (entryKey: string) => void
}

function areStyleObjectsEqual(
  a: CSSProperties | undefined,
  b: CSSProperties | undefined,
): boolean {
  if (Object.is(a, b)) return true
  if (
    typeof a !== "object" ||
    a === null ||
    typeof b !== "object" ||
    b === null
  ) {
    return false
  }
  const aRecord = a as Record<string, unknown>
  const bRecord = b as Record<string, unknown>
  const aKeys = Object.keys(aRecord)
  const bKeys = Object.keys(bRecord)
  if (aKeys.length !== bKeys.length) return false
  for (let i = 0; i < aKeys.length; i += 1) {
    const key = aKeys[i]!
    if (key !== bKeys[i] || !Object.is(aRecord[key], bRecord[key])) {
      return false
    }
  }
  return true
}

function areRouterRendersEqual(
  a: ComponentProps<typeof BreadcrumbLink>["render"],
  b: ComponentProps<typeof BreadcrumbLink>["render"],
): boolean {
  if (Object.is(a, b)) return true
  if (
    !isValidElement<Record<string, unknown>>(a) ||
    !isValidElement<Record<string, unknown>>(b)
  ) {
    return false
  }
  if (a.type !== b.type || a.key !== b.key) return false
  const aProps = a.props
  const bProps = b.props
  const aKeys = Object.keys(aProps)
  const bKeys = Object.keys(bProps)
  if (aKeys.length !== bKeys.length) return false
  for (let i = 0; i < aKeys.length; i += 1) {
    const key = aKeys[i]!
    if (key !== bKeys[i]) return false
    const aValue = aProps[key]
    const bValue = bProps[key]
    if (key === "style") {
      if (
        !areStyleObjectsEqual(
          aValue as CSSProperties | undefined,
          bValue as CSSProperties | undefined,
        )
      ) {
        return false
      }
      continue
    }
    if (!Object.is(aValue, bValue)) return false
  }
  return true
}

function createRouterStore() {
  const refs = new Map<string, RouterRefs>()
  const styled = new WeakSet<HTMLElement>()
  const ensure = (entryKey: string): RouterRefs => {
    let entry = refs.get(entryKey)
    if (!entry) {
      entry = { source: null, label: null, reset: null, dirty: false }
      refs.set(entryKey, entry)
    }
    return entry
  }
  const prune = (entryKey: string, entry: RouterRefs) => {
    if (entry.source === null && entry.label === null) refs.delete(entryKey)
  }
  return {
    setSource(entryKey: string, node: HTMLLIElement | null) {
      if (node) {
        const entry = ensure(entryKey)
        entry.source = node
        return () => {
          const current = refs.get(entryKey)
          if (current && current.source === node) {
            current.source = null
            prune(entryKey, current)
          }
        }
      }
      const current = refs.get(entryKey)
      if (current) {
        current.source = null
        prune(entryKey, current)
      }
      return undefined
    },
    setLabel(
      entryKey: string,
      node: HTMLSpanElement | null,
      reset: () => void,
    ) {
      if (node) {
        const entry = ensure(entryKey)
        entry.label = node
        entry.reset = reset
        return () => {
          const current = refs.get(entryKey)
          if (current && current.label === node) {
            current.label = null
            current.reset = null
            prune(entryKey, current)
          }
        }
      }
      const current = refs.get(entryKey)
      if (current) {
        current.label = null
        current.reset = null
        prune(entryKey, current)
      }
      return undefined
    },
    markDirty(entryKey: string) {
      ensure(entryKey).dirty = true
    },
    sync() {
      for (const entry of refs.values()) {
        const { source, label } = entry
        if (!label) continue
        const element = source?.firstElementChild
        if (element instanceof HTMLElement) {
          if (styled.has(label) && !entry.dirty) continue
          if (label.className !== element.className) {
            label.className = element.className
          }
          const nextCssText = element.style.cssText
          if (label.style.cssText !== nextCssText) {
            label.style.cssText = nextCssText
          }
          styled.add(label)
          entry.dirty = false
        } else if (entry.dirty) {
          entry.dirty = false
          if (styled.has(label)) {
            entry.reset?.()
          }
        }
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

// Keep the inner probe mounted across equivalent renders; re-sync in place
// while mounted in the row, and reset only when a hidden renderer changes.
function RouterLabel({
  link,
  probedChildren,
  entryKey,
  setLabel,
  markDirty,
}: {
  link: ComponentProps<typeof BreadcrumbLink>
  probedChildren: ReactNode[]
  entryKey: string
  setLabel: RouterBinding["setLabel"]
  markDirty: RouterBinding["markDirty"]
}) {
  const { render, className, style, dir, lang } = link
  const [resetKey, setResetKey] = useState(0)
  const prevPropsRef = useRef({ entryKey, render, className, style, dir, lang })
  const reset = useCallback(() => {
    setResetKey((key) => key + 1)
  }, [])
  const attach = useCallback(
    (node: HTMLSpanElement | null) => setLabel(entryKey, node, reset),
    [setLabel, entryKey, reset],
  )
  useIsomorphicLayoutEffect(() => {
    const prev = prevPropsRef.current
    if (
      prev.entryKey !== entryKey ||
      !areRouterRendersEqual(prev.render, render) ||
      !Object.is(prev.className, className) ||
      !areStyleObjectsEqual(prev.style, style) ||
      !Object.is(prev.dir, dir) ||
      !Object.is(prev.lang, lang)
    ) {
      prevPropsRef.current = { entryKey, render, className, style, dir, lang }
      markDirty(entryKey)
    }
  }, [className, dir, entryKey, lang, markDirty, render, style])
  const router = isValidElement<ComponentProps<"a">>(render)
    ? render.props
    : undefined
  return (
    <span
      key={resetKey}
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
          markDirty={router.markDirty}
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
