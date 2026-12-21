// #fold
"use client"

import { useState, useSyncExternalStore } from "react"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  NavLink,
  NavList,
  NavSection,
  useNavListSession,
  type NavListMode,
} from "@/components/ui/shadcn-extended/nav-list"
import {
  NavigationMenu,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
// #endfold

// #fold Show route and layout helpers
function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify)
  return () => window.removeEventListener("hashchange", notify)
}

const layouts = [
  { value: "accordion", name: "Accordion" },
  { value: "drilldown", name: "Drilldown" },
  { value: "nested-drawer", name: "Nested Drawers" },
] as const
// #endfold

export function SiteNav({ label = "Menu" }: { label?: string }) {
  const page = useSyncExternalStore(
    subscribe,
    () => location.hash || "#pricing",
    () => "#pricing",
  )
  const [mode, setMode] = useState<NavListMode>("accordion")
  const [entry, setEntry] = useState<"menu" | "sections">("menu")
  const overlay = useAdaptiveOverlay({
    nativeSurface: "navigation-menu",
    responsive: { base: "drawer", md: "navigation-menu" },
  })
  const items = (
    <>
      <NavSection value="products" title="Products">
        <NavLink href="#reports" active={page === "#reports"}>
          Reports
        </NavLink>
        <NavSection value="developers" title="Developers">
          <NavLink href="#sdk" active={page === "#sdk"}>
            SDK
          </NavLink>
        </NavSection>
      </NavSection>
      <NavLink href="#pricing" active={page === "#pricing"}>
        Pricing
      </NavLink>
    </>
  )
  const nav = useNavListSession(overlay, items, { entry, mode })
  return (
    <div
      data-surface={overlay.surface}
      className="flex flex-col items-start gap-4"
    >
      <div className="flex flex-wrap gap-3 text-sm">
        <label className="grid gap-1">
          Entry
          <select
            className="min-h-11 rounded-lg border bg-background px-2"
            value={entry}
            onChange={(event) =>
              setEntry(event.target.value === "sections" ? "sections" : "menu")
            }
          >
            <option value="menu">One menu</option>
            <option value="sections">Sections</option>
          </select>
        </label>
        <label className="grid gap-1">
          Layout
          <select
            className="min-h-11 rounded-lg border bg-background px-2"
            value={mode}
            onChange={(event) => {
              const choice = layouts.find(
                (layout) => layout.value === event.target.value,
              )
              if (choice) setMode(choice.value)
            }}
          >
            {layouts.map(({ value, name }) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Adaptive
          overlay={overlay}
          base={
            <Drawer
              {...nav.root}
              swipeDirection={overlay.drawerSwipeDirection}
              showSwipeHandle
            >
              {nav.triggers ?? (
                <DrawerTrigger
                  {...overlay.trigger}
                  render={
                    <Button type="button" className="min-h-11">
                      {label}
                    </Button>
                  }
                />
              )}
              <DrawerContent {...nav.content}>
                <DrawerHeader>
                  <DrawerTitle>Navigation</DrawerTitle>
                </DrawerHeader>
                <div
                  data-adaptive-scroll="links"
                  className="min-h-0 overflow-auto p-4"
                >
                  <NavList {...nav.list} />
                </div>
              </DrawerContent>
            </Drawer>
          }
          md={
            nav.native && (
              <NavigationMenu {...nav.native} aria-label="Site">
                <NavigationMenuList>{nav.nativeItems}</NavigationMenuList>
              </NavigationMenu>
            )
          }
        />
      </div>
      <output className="text-sm text-muted-foreground">
        Current page {page}
      </output>
    </div>
  )
}
