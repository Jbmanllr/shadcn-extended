"use client"

import { useState } from "react"

import { Adaptive } from "@/components/ui/adaptive"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  isNavLinkActivation,
  NavLink,
  NavList,
  NavSection,
  useNavListSession,
  type NavListMode,
} from "@/components/ui/nav-list"
import {
  NavigationMenu,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useDrilldown } from "@/hooks/use-drilldown"

const NAV_MODES: ReadonlyArray<{
  readonly value: NavListMode
  readonly label: string
}> = [
  { value: "accordion", label: "Accordion" },
  { value: "drilldown", label: "Drilldown" },
  { value: "nested-drawer", label: "Nested Drawer" },
]

export function NavListDemo() {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "navigation-menu",
    responsive: { base: "drawer", md: "navigation-menu" },
  })
  const drilldown = useDrilldown({ defaultView: "root" })
  const [mode, setMode] = useState<NavListMode>("accordion")
  const [activePath, setActivePath] = useState("#analytics")

  const drawerRootProps =
    mode === "drilldown" ? drilldown.bindOverlay(overlay.root) : overlay.root

  const items = (
    <>
      <NavSection
        value="products"
        title="Products"
        description="Analytics dashboards and developer SDKs."
      >
        <NavLink
          href="#analytics"
          active={activePath === "#analytics"}
          onClick={(event) =>
            isNavLinkActivation(event) && setActivePath("#analytics")
          }
        >
          Analytics
        </NavLink>
        <NavSection
          value="developer-sdks"
          title="Developer SDKs"
          description="Client libraries and command-line tooling."
        >
          <NavLink
            href="#react-sdk"
            active={activePath === "#react-sdk"}
            onClick={(event) =>
              isNavLinkActivation(event) && setActivePath("#react-sdk")
            }
          >
            React SDK
          </NavLink>
          <NavLink
            href="#cli-tools"
            active={activePath === "#cli-tools"}
            onClick={(event) =>
              isNavLinkActivation(event) && setActivePath("#cli-tools")
            }
          >
            CLI Tools
          </NavLink>
        </NavSection>
      </NavSection>
      <NavLink
        href="#pricing"
        active={activePath === "#pricing"}
        onClick={(event) =>
          isNavLinkActivation(event) && setActivePath("#pricing")
        }
      >
        Pricing
      </NavLink>
    </>
  )

  const [sections, setSections] = useState(false)
  const nav = useNavListSession(overlay, items, {
    entry: sections ? "sections" : "menu",
  })
  return (
    <section
      aria-label="Nav list interactive demo"
      className="flex flex-col items-start gap-3"
    >
      <div className="flex flex-col gap-0.5">
        <h4 className="text-sm font-medium text-foreground">
          Polymorphic adaptive navigation
        </h4>
        <p className="text-xs text-muted-foreground">
          One shared subtree adapts from stock desktop NavigationMenu to mobile
          Accordion, Drilldown, or Nested Drawer.
        </p>
      </div>

      <Button
        variant="outline"
        aria-pressed={sections}
        onClick={() => setSections(!sections)}
      >
        Visible sections
      </Button>
      <ToggleGroup
        value={[mode]}
        onValueChange={(values) => {
          const next = values[0]
          if (
            next === "accordion" ||
            next === "drilldown" ||
            next === "nested-drawer"
          ) {
            setMode(next)
            drilldown.reset()
          }
        }}
        variant="outline"
        size="sm"
        aria-label="Mobile NavList mode"
      >
        {NAV_MODES.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value}>
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="flex flex-wrap items-center gap-2">
        <Adaptive
          overlay={overlay}
          base={
            <Drawer
              {...drawerRootProps}
              swipeDirection={overlay.drawerSwipeDirection}
              showSwipeHandle
            >
              {nav.triggers ?? (
                <DrawerTrigger
                  {...overlay.trigger}
                  render={<Button variant="outline" />}
                >
                  Open menu
                </DrawerTrigger>
              )}
              <DrawerContent {...overlay.content}>
                <DrawerHeader>
                  <DrawerTitle>Navigation</DrawerTitle>
                  <DrawerDescription>
                    Browse products, developer SDKs, and pricing.
                  </DrawerDescription>
                </DrawerHeader>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pt-2">
                  <NavList {...nav.list} mode={mode} drilldown={drilldown} />
                </div>
              </DrawerContent>
            </Drawer>
          }
          md={
            nav.native && (
              <NavigationMenu
                {...nav.native}
                aria-label="Nav list desktop navigation"
              >
                <NavigationMenuList>{nav.nativeItems}</NavigationMenuList>
              </NavigationMenu>
            )
          }
        />

        <Badge variant="outline">
          {overlay.surface} · {mode} · {activePath}
        </Badge>
      </div>
    </section>
  )
}
