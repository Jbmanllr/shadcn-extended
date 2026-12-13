"use client"

import {
  Fragment,
  cloneElement,
  createRef,
  isValidElement,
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
  useOverflowList,
  type OverflowEntry,
  type OverflowListProps,
} from "@/components/ui/overflow-list"
import { isNavLinkActivation } from "@/lib/dom-utils"
import { mergeRefs, useMergedRefs } from "@/lib/react-utils"

// Try every root-preserving range before allowing Home into the menu.
function* ancestors(count: number) {
  for (const start of [1, 0]) {
    for (let end = start + 1; end < count; end++) yield { start, end }
  }
}

function sizingProps({
  style,
  dir,
  lang,
}: Pick<ComponentProps<"span">, "style" | "dir" | "lang">) {
  return { style, dir, lang }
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
  // Only a mounted router knows its final class and inline styles. The
  // inert probe follows the row in DOM order and retains the last sizing
  // while the router is unmounted or rendered with menu styling.
  const source = part.props.render ? createRef<HTMLLIElement>() : null
  const row = source
    ? cloneElement(item, { ref: mergeRefs(item.props.ref, source) })
    : item
  const probe = (
    <span
      className={cn("inline-flex items-center gap-1", item.props.className)}
      {...sizingProps(item.props)}
    >
      <span
        ref={
          source
            ? (node) => {
                const anchor = source.current?.firstElementChild
                if (!node || !(anchor instanceof HTMLElement)) return
                node.className = anchor.className
                node.style.cssText = anchor.style.cssText
              }
            : undefined
        }
        className={cn(terminal && "font-normal", className)}
        {...sizingProps(part.props)}
      >
        {children}
      </span>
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
  return overflowLink({ row, probe, link: part.props, item: panelLink })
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
  const parts = overflowChildren(children)
  const divider = <BreadcrumbSeparator>{separator}</BreadcrumbSeparator>
  const entries = parts.map((child, index, all) =>
    ancestor(child, index === all.length - 1, overlay?.close),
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
