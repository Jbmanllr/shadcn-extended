// @vitest-environment jsdom
import { expect, it } from "vitest"
import { NavLink, NavSection } from "@/components/ui/nav-entries"
import { NavigationMenu } from "@/components/ui/navigation-menu"
import {
  NavigationMenuOverflowList,
  useNavigationMenuOverflow,
} from "@/components/ui/navigation-menu-overflow-list"
import { mountOverflow } from "../../setup/overflow-mount"

const names = ["Home", "Projects", "Docs", "Pricing"]

function Header({ count }: { count: number }) {
  return (
    <NavigationMenu className="min-w-0 max-w-none">
      <NavigationMenuOverflowList>
        <>
          <NavLink href="/">Home</NavLink>
          {names.slice(1, count).map((name) => (
            <NavLink key={name} href={"/" + name}>
              {name}
            </NavLink>
          ))}
        </>
      </NavigationMenuOverflowList>
    </NavigationMenu>
  )
}

it("NavigationMenu overflow measurement keeps a prefix without rebuilding configuration or subscribing per link", async () => {
  const list = await mountOverflow("NavigationMenu", <Header count={2} />)
  await list.add(<Header count={4} />)
  for (const [width, shown] of [
    [210, 3],
    [90, 1],
    [240, 4],
  ] as const) {
    await list.allocate(width)
    expect(
      [...list.row.querySelectorAll("a")].map((link) => link.textContent),
    ).toEqual(names.slice(0, shown))
    expect(list.row.querySelectorAll("button")).toHaveLength(shown < 4 ? 1 : 0)
  }
})

it("NavigationMenu overflow measurement treats each section as one entry regardless of depth", async () => {
  function Sections({ count }: { count: number }) {
    const navigation = useNavigationMenuOverflow()
    return (
      <NavigationMenu {...navigation.root} className="min-w-0 max-w-none">
        <NavigationMenuOverflowList {...navigation.list}>
          {names.slice(0, count).map((name) => (
            <NavSection value={name} title={name} key={name}>
              <NavSection value={name + "-tools"} title="Tools">
                <NavLink href={"/" + name}>SDK</NavLink>
              </NavSection>
            </NavSection>
          ))}
        </NavigationMenuOverflowList>
      </NavigationMenu>
    )
  }
  const list = await mountOverflow("NavigationMenu", <Sections count={2} />)
  await list.add(<Sections count={4} />)
  for (const [width, shown] of [
    [210, 3],
    [90, 1],
    [240, 4],
  ] as const) {
    await list.allocate(width)
    expect(
      [...list.row.querySelectorAll("button:not([aria-label])")].map((node) =>
        node.textContent?.trim(),
      ),
    ).toEqual(names.slice(0, shown))
  }
})
