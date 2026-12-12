import { expect, it } from "vitest"

import { verifyOverflowCases } from "../../setup/overflow-reporter"

const required = new Map([
  ["controlled.test.ts", "controlled overflow measurement"],
  ["navigation-menu.test.ts", "NavigationMenu overflow measurement"],
  ["breadcrumb.test.ts", "Breadcrumb overflow measurement"],
])
const cases = Array.from(required, ([file, name]) => ({ file, name }))
const passed = cases.map((test) => ({ ...test, state: "passed" }))

it("rejects WebKit dropping navigation even if controlled and Breadcrumb passed", () => {
  expect(() =>
    verifyOverflowCases(
      required,
      cases.filter((_, i) => i !== 1),
      passed,
    ),
  ).toThrow("navigation-menu.test.ts")
  expect(() =>
    verifyOverflowCases(required, cases, passed.slice(0, 2)),
  ).toThrow("breadcrumb.test.ts")
})

it.each(["skipped", "pending", "failed", "cancelled"])(
  "rejects a %s case",
  (state) => {
    expect(() =>
      verifyOverflowCases(required, cases, [
        { ...passed[0], state },
        ...passed.slice(1),
      ]),
    ).toThrow("controlled.test.ts")
  },
)

it("matches executed case identities across engines independent of order", () => {
  expect(verifyOverflowCases(required, cases, passed)).toEqual(
    verifyOverflowCases(required, cases, [...passed].reverse()),
  )
})

it("does not credit a public host for controlled observations", () => {
  const withEvidence = passed.map((test) => ({
    ...test,
    counters: ["OV1", "OV2", "OV3", "OV4"],
  }))
  const target = new Map([
    ["navigation-menu.test.ts", ["OV1", "OV2", "OV3", "OV4"]],
  ])
  expect(() =>
    verifyOverflowCases(
      required,
      cases,
      [withEvidence[0], passed[1], withEvidence[2]],
      target,
    ),
  ).toThrow("navigation-menu.test.ts")
  expect(
    verifyOverflowCases(required, cases, withEvidence, target),
  ).toHaveLength(3)
})
