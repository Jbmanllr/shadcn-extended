"use client"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb"
import {
  BreadcrumbOverflowList,
  type BreadcrumbOverflowListProps,
} from "@/components/ui/shadcn-extended/breadcrumb-overflow-list"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { NavList } from "@/components/ui/shadcn-extended/nav-list"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

const defaults = {
  maxWidth: "13rem",
  responsive: { base: "drawer", md: "dropdown" },
} as const

export function BrowseAncestors({
  maxWidth = defaults.maxWidth,
  responsive = defaults.responsive,
  ancestors = projectFolders,
}: {
  maxWidth?: string | number
  responsive?: Record<string, "dropdown" | "drawer">
  ancestors?: readonly (readonly [label: string, href: string])[]
}) {
  const overlay = useAdaptiveOverlay({ nativeSurface: "dropdown", responsive })

  return (
    <ProjectTrail
      maxWidth={maxWidth}
      ancestors={ancestors}
      overlay={overlay}
      data-surface={overlay.surface}
      overflow={({ dropdown, trigger, items }) => (
        <Adaptive.Surface
          overlay={overlay}
          fallback={dropdown}
          drawer={
            <Drawer
              {...overlay.root}
              swipeDirection={overlay.drawerSwipeDirection}
            >
              <DrawerTrigger render={trigger} />
              <DrawerContent {...overlay.content}>
                <DrawerHeader>
                  <DrawerTitle>Project folders</DrawerTitle>
                </DrawerHeader>
                <NavList
                  role="navigation"
                  aria-label="Project ancestors"
                  className="min-h-0 overflow-auto p-3"
                >
                  {items}
                </NavList>
              </DrawerContent>
            </Drawer>
          }
        />
      )}
    />
  )
}

export function ProjectTrail({
  maxWidth,
  ancestors = projectFolders,
  ...panel
}: {
  maxWidth: string | number
  ancestors?: readonly (readonly [label: string, href: string])[]
} & Pick<BreadcrumbOverflowListProps, "overlay" | "overflow">) {
  return (
    <Breadcrumb
      aria-label="Project path"
      className="w-full min-w-0"
      style={{ maxWidth }}
    >
      <BreadcrumbOverflowList triggerLabel="Show project ancestors" {...panel}>
        {ancestors.map(([label, href]) => (
          <BreadcrumbItem key={href}>
            <BreadcrumbLink href={href}>{label}</BreadcrumbLink>
          </BreadcrumbItem>
        ))}
        <BreadcrumbItem>
          <BreadcrumbPage>Settings</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbOverflowList>
    </Breadcrumb>
  )
}

const projectFolders = [
  ["Home", "#home"],
  ["Projects", "#projects"],
  ["Atlas", "#atlas"],
  ["API", "#api"],
] as const
