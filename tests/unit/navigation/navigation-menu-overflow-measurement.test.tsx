// @vitest-environment jsdom
import { BrowseOverflow } from "../../../apps/docs/src/recipes/navigation/browse-overflow"
import { expect, it, vi } from "vitest"
import {
  NavLink,
  NavSection,
} from "@/components/ui/shadcn-extended/nav-entries"
import { NavigationMenu } from "@/components/ui/navigation-menu"
import {
  NavigationMenuOverflowList,
  useNavigationMenuOverflow,
} from "@/components/ui/shadcn-extended/navigation-menu-overflow-list"
import { mountOverflow } from "../../setup/overflow-mount"

const names = ["Home", "Projects", "Docs", "Pricing"]

function Header({ count }: { count: number }) {
  return (
    <NavigationMenu className="min-w-0 max-w-none">
      <NavigationMenuOverflowList>
        <>
          <NavLink href="/" data-adaptive-focus="trigger">
            Home
          </NavLink>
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
  const errors = vi.spyOn(console, "error")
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
  expect(errors).not.toHaveBeenCalled()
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
      [...list.row.querySelectorAll("button:not([aria-label],[hidden])")].map(
        (node) => node.textContent?.trim(),
      ),
    ).toEqual(names.slice(0, shown))
    const empty = list.row.querySelectorAll(
      "li[hidden][aria-hidden=true] > button[hidden]",
    )
    expect(empty).toHaveLength(names.length - shown)
    for (const button of empty) {
      expect(button.textContent?.trim()).toBe("")
      expect(button.querySelector("a")).toBeNull()
    }
  }
})

it("NavigationMenu overflow measurement keeps adaptive configuration and subscriptions independent of section count", async () => {
  const list = await mountOverflow(
    "NavigationMenu",
    <BrowseOverflow>
      <NavLink href="#home">Home</NavLink>
      <NavLink href="#docs">Docs</NavLink>
    </BrowseOverflow>,
  )
  expect(
    [...list.row.querySelectorAll("a,button:not([hidden])")].map(
      (node) => node.textContent,
    ),
  ).toEqual(["Home", "Docs"])
  await list.add(<BrowseOverflow />)
  for (const [width, shown] of [
    [210, ["Home", "Products", "Docs", "…"]],
    [90, ["Home", "…"]],
    [240, ["Home", "Products", "Docs", "Pricing"]],
  ] as const) {
    await list.allocate(width)
    expect(
      [...list.row.querySelectorAll("a,button:not([hidden])")].map((node) =>
        node.textContent?.trim(),
      ),
    ).toEqual(shown)
    expect(
      list.row
        .querySelector("button[aria-label]")
        ?.getAttribute("aria-haspopup"),
    ).toBe(width === 240 ? undefined : "dialog")
  }
})
