import { expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  CommandPanel,
  CommandPanelCollection,
  CommandPanelEmpty,
  CommandPanelGroup,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
} from "@/components/ui/shadcn-extended/command-panel"

it("omits empty groups and keeps the query after choosing a keyword match", async () => {
  const ship = { label: "Déploy-now", keywords: ["ship"] }
  const groups = [
    { value: "Pinned", items: [] },
    { value: "Actions", items: [ship] },
    { value: "Account", items: [{ label: "Profile", keywords: ["user"] }] },
  ]
  const select = vi.fn()
  await render(
    <CommandPanel<typeof ship> items={groups}>
      <CommandPanelInput aria-label="Command" />
      <CommandPanelList>
        {(group: (typeof groups)[number]) => (
          <CommandPanelGroup
            key={group.value}
            heading={group.value}
            items={group.items}
          >
            <CommandPanelCollection>
              {(item: typeof ship) => (
                <CommandPanelItem
                  key={item.label}
                  value={item}
                  onSelect={select}
                >
                  {item.label}
                </CommandPanelItem>
              )}
            </CommandPanelCollection>
          </CommandPanelGroup>
        )}
      </CommandPanelList>
      <CommandPanelEmpty>No matches</CommandPanelEmpty>
    </CommandPanel>,
  )

  const input = page.getByRole("combobox", { name: "Command" })
  expect(page.getByText("Pinned").query()).toBeNull()
  await expect.element(page.getByText("Account")).toBeVisible()
  await input.fill("deploynow")
  await expect.element(page.getByText("Déploy-now")).toBeVisible()
  await expect.element(page.getByText("Account")).not.toBeInTheDocument()
  await input.fill("missing")
  await expect.element(page.getByText("No matches")).toBeVisible()
  await input.fill("ship")
  await expect.element(page.getByText("Déploy-now")).toBeVisible()
  await userEvent.keyboard("{Enter}")
  expect(select).toHaveBeenCalledExactlyOnceWith(ship)
  await expect.element(input).toHaveValue("ship")
})

it("respects filteredItems without running a second local search", async () => {
  const filter = vi.fn(() => false)
  await render(
    <CommandPanel
      filteredItems={["Profile"]}
      defaultValue="server"
      filter={filter}
    >
      <CommandPanelInput aria-label="Command" />
      <CommandPanelList>
        {(item: string) => (
          <CommandPanelItem key={item} value={item}>
            {item}
          </CommandPanelItem>
        )}
      </CommandPanelList>
      <CommandPanelEmpty>No matches</CommandPanelEmpty>
    </CommandPanel>,
  )
  await expect.element(page.getByText("Profile")).toBeVisible()
  expect(filter).not.toHaveBeenCalled()
})
