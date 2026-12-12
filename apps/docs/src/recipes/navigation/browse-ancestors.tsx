"use client"

import { Adaptive } from "@/components/ui/adaptive"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb"
import { BreadcrumbOverflowList } from "@/components/ui/breadcrumb-overflow-list"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { NavList } from "@/components/ui/nav-list"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

const projectFolders = [
  ["Home", "#home"],
  ["Projects", "#projects"],
  ["Atlas", "#atlas"],
  ["API", "#api"],
] as const

export function BrowseAncestors({
  ancestors = projectFolders,
}: {
  ancestors?: readonly (readonly [label: string, href: string])[]
}) {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "dropdown",
    responsive: { base: "drawer", md: "dropdown" },
  })

  return (
    <Breadcrumb aria-label="Project path" className="w-full min-w-0 max-w-52">
      <BreadcrumbOverflowList
        overlay={overlay}
        triggerLabel="Show project ancestors"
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
      >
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
