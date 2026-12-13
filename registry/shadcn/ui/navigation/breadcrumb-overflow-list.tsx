"use client"

import {
  Fragment,
  cloneElement,
  createRef,
  isValidElement,
  useMemo,
  useState,
  type ComponentProps,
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
  overflowChildren,
  overflowLink,
  sizingProps,
  useOverflowList,
  type OverflowEntry,
  type OverflowListProps,
} from "@/components/ui/shadcn-extended/overflow-list"
import { isNavLinkActivation } from "@/lib/dom-utils"
import { mergeRefs, useMergedRefs } from "@/lib/react-utils"

// Try every root-preserving range before allowing Home into the menu.
function* ancestors(count: number) {
  for (const start of [1, 0]) {
    for (let end = start + 1; end < count; end++) yield { start, end }
  }
}

// Replace the inner label when its renderer changes, even in the menu.
// The measured wrapper stays mounted so only a real resize invalidates it.
function RouterLabel({
  link,
  ref,
}: {
  link: ComponentProps<typeof BreadcrumbLink>
  ref: React.Ref<HTMLSpanElement>
}) {
  const { render, className, children } = link
  const [previous, setPrevious] = useState({ render, key: 0 })
  if (previous.render !== render) setPrevious({ render, key: previous.key + 1 })
  const router = isValidElement<ComponentProps<"a">>(render)
    ? render.props
    : undefined
  return (
    <span
      key={previous.key}
      ref={ref}
      className={cn(className, router?.className)}
      {...sizingProps(link, router?.style)}
    >
      {children}
    </span>
  )
}

function ancestor(
  item: ReactNode,
  terminal: boolean,
  close?: () => void,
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
  // Only copy text into the inert probe. A component label could own a
  // second ref or run effects even while its ancestor is in the menu.
  if (
    !overflowChildren(children).every(
      (value) =>
        typeof value === "string" ||
        typeof value === "number" ||
        typeof value === "bigint",
    )
  )
    return null
  const router = part.props.render
    ? {
        source: createRef<HTMLLIElement>(),
        label: createRef<HTMLSpanElement>(),
      }
    : null
  const row = router
    ? cloneElement(item, { ref: mergeRefs(item.props.ref, router.source) })
    : item
  const probe = (
    <span
      className={cn("inline-flex items-center gap-1", item.props.className)}
      {...sizingProps(item.props)}
    >
      {router ? (
        <RouterLabel link={part.props} ref={router.label} />
      ) : (
        <span
          className={cn(terminal && "font-normal", className)}
          {...sizingProps(part.props)}
        >
          {children}
        </span>
      )}
    </span>
  )
  if (terminal)
    return {
      key: "page",
      placementKey: "page",
      row: item,
      probe,
      item: part,
      menu: <></>,
    }
  const panelLink = close
    ? cloneElement(part, {
        className: cn(
          "flex min-h-11 w-full items-center rounded-md px-3 py-2 hover:bg-muted",
          className,
        ),
        onClick(event) {
          part.props.onClick?.(event)
          if (isNavLinkActivation(event)) close()
        },
      })
    : part
  const entry = overflowLink({ row, probe, link: part.props, item: panelLink })
  if (!router) return entry
  return {
    ...entry,
    sizingSource: () => ({
      source: router.source.current?.firstElementChild,
      label: router.label.current,
    }),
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
  triggerIcon = <BreadcrumbEllipsis />,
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
  const divider = <BreadcrumbSeparator>{separator}</BreadcrumbSeparator>
  const close = overlay?.close
  const entries = useMemo(
    () =>
      parts.map((child, index) =>
        ancestor(child, index === parts.length - 1, close),
      ),
    [parts, close],
  )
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
    separator: divider,
    triggerLabel,
    triggerIcon,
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
