// @vitest-environment jsdom
import { act } from "react"
import { BrowseOverflow } from "../../../apps/docs/src/recipes/navigation/browse-overflow"
import { expect, it, vi } from "vitest"
import { createCancelableChangeDetails } from "@/lib/react-utils"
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
import { renderHook } from "../../setup/react-client"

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

it("renders cleanly via renderToString when window is undefined with zero SSR warnings", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {})
  const warnings = vi.spyOn(console, "warn").mockImplementation(() => {})
  vi.stubGlobal("window", undefined)
  vi.stubGlobal("document", undefined)
  vi.resetModules()
  try {
    const [
      { createElement },
      { renderToString },
      { NavigationMenu },
      { NavLink, NavSection },
      {
        NavigationMenuOverflowList: SsrNavigationMenuOverflowList,
        useNavigationMenuOverflow: useSsrNavigationMenuOverflow,
      },
    ] = await Promise.all([
      import("react"),
      import("react-dom/server"),
      import("@/components/ui/navigation-menu"),
      import("@/components/ui/shadcn-extended/nav-entries"),
      import("@/components/ui/shadcn-extended/navigation-menu-overflow-list"),
    ])
    function SsrHeader() {
      const navigation = useSsrNavigationMenuOverflow()
      return createElement(
        NavigationMenu,
        navigation.root,
        createElement(
          SsrNavigationMenuOverflowList,
          navigation.list,
          createElement(NavLink, { href: "/" }, "Home"),
          createElement(
            NavSection,
            { value: "docs", title: "Docs" },
            createElement(NavLink, { href: "/docs" }, "Overview"),
          ),
        ),
      )
    }
    const html = renderToString(createElement(SsrHeader))
    expect(html).toContain("Home")
    expect(html).toContain("Docs")
    expect(errors).not.toHaveBeenCalled()
    expect(warnings).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
    vi.resetModules()
    errors.mockRestore()
    warnings.mockRestore()
  }
})

it("keeps useNavigationMenuOverflow session, handoff, native, and drawer referentially stable across unrelated parent re-renders", () => {
  const hook = renderHook(
    ({ tick }: { tick: number }) => {
      void tick
      return useNavigationMenuOverflow()
    },
    { tick: 0 },
  )
  const first = hook.current
  hook.rerender({ tick: 1 })
  const second = hook.current
  expect(second.list.session).toBe(first.list.session)
  expect(second.list.session.handoff).toBe(first.list.session.handoff)
  expect(second.list.session.native).toBe(first.list.session.native)
  expect(second.list.session.sub).toBe(first.list.session.sub)
  expect(second.drawer).toBe(first.drawer)
  expect(second.drawer.focus).toBe(first.drawer.focus)
})

it("cancels a delayed trigger-hover close captured during withdrawal even after the incoming host is live", () => {
  type Phase = "live" | "withdrawing" | "ended"
  const makeOverlay = (phase: Phase) =>
    ({
      open: true,
      close: vi.fn(),
      session: { id: 1, phase },
      root: {
        open: true,
        onOpenChange: vi.fn(),
        onOpenChangeComplete: vi.fn(),
      },
      trigger: { ref: vi.fn(), onClick: vi.fn() },
      triggerRef: { current: null },
      contentRef: { current: null },
      modal: false,
    }) as unknown as Parameters<typeof useNavigationMenuOverflow>[0] extends {
      readonly overlay?: infer O
    }
      ? NonNullable<O>
      : never

  const hook = renderHook(
    ({ phase }: { phase: Phase }) =>
      useNavigationMenuOverflow({ overlay: makeOverlay(phase) }),
    { phase: "live" as Phase },
  )

  act(() => {
    hook.current.drawer.visit(["products", "tools"])
  })
  expect(hook.current.drawer.path).toEqual(["products", "tools"])

  hook.rerender({ phase: "withdrawing" })
  const withdrawingSub = hook.current.list.session.sub("products")

  hook.rerender({ phase: "live" })
  const details = createCancelableChangeDetails({
    reason: "trigger-hover" as const,
    event: new Event("mouseleave"),
    trigger: undefined,
    preventUnmountOnClose() {},
  })
  act(() => {
    withdrawingSub.onOpenChange(
      false,
      details as Parameters<typeof withdrawingSub.onOpenChange>[1],
    )
  })

  expect(details.isCanceled).toBe(true)
  expect(hook.current.drawer.path).toEqual(["products", "tools"])
})
