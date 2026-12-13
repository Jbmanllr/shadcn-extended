"use client"

import {
  NavLink,
  NavSection,
} from "@/components/ui/shadcn-extended/nav-entries"
import { NavigationMenu } from "@/components/ui/navigation-menu"
import {
  NavigationMenuOverflowList,
  useNavigationMenuOverflow,
} from "@/components/ui/shadcn-extended/navigation-menu-overflow-list"

export function NavigationMenuOverflowListDemo() {
  const navigation = useNavigationMenuOverflow()
  return (
    <div className="flex w-full min-w-0 max-w-64">
      <NavigationMenu
        {...navigation.root}
        aria-label="Developer resources"
        className="min-w-0 max-w-none"
      >
        <NavigationMenuOverflowList
          {...navigation.list}
          triggerLabel="More resources"
        >
          <NavLink href="#home">Home</NavLink>
          <NavSection value="products" title="Products">
            <NavLink href="#products">Overview</NavLink>
            <NavSection value="tools" title="Tools">
              <NavLink href="#sdk" active>
                SDK
              </NavLink>
              <NavLink href="#api">API</NavLink>
            </NavSection>
          </NavSection>
          <NavLink href="#docs">Docs</NavLink>
          <NavLink href="#pricing">Pricing</NavLink>
          <NavLink href="#support">Support</NavLink>
        </NavigationMenuOverflowList>
      </NavigationMenu>
    </div>
  )
}
