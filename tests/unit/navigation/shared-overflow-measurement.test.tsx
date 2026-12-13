// @vitest-environment jsdom
import { expect, it } from "vitest"
import { Row, names } from "../../setup/overflow-row"
import { mountOverflow } from "../../setup/overflow-mount"

it("Shared overflow measurement reuses configuration and adds no responsive work per link", async () => {
  const list = await mountOverflow("Shared", <Row count={2} />)
  await list.add(<Row count={4} />)
  for (const [width, shown] of [
    [210, 3],
    [150, 2],
    [240, 4],
  ] as const) {
    await list.allocate(width)
    expect(
      [...list.row.querySelectorAll("a")].map((link) => link.textContent),
    ).toEqual(names.slice(0, shown))
  }
})
