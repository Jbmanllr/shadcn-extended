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
    samples: [
      {
        list: test.name.split(" ")[0],
        update: "mount",
        operations: ["OV1", "OV2", "OV3", "OV4"],
      },
    ],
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

it("requires counters on the collected host cases in the same file", () => {
  const unrelated = { ...passed[1], name: "unrelated" }
  const unseen = { ...passed[1], name: passed[1].name + " uncollected" }
  const target = new Map([[passed[1].file, ["OV1 observers"]]])
  for (const other of [unrelated, unseen]) {
    expect(() =>
      verifyOverflowCases(
        required,
        [...cases, unrelated],
        [
          ...passed,
          ...(other === unseen ? [unrelated] : []),
          {
            ...other,
            samples: [
              {
                list: "NavigationMenu",
                update: "mount",
                operations: ["OV1 observers"],
              },
            ],
          },
        ],
        target,
      ),
    ).toThrow("missing measurements: OV1 observers")
  }
})

it("requires public measurements for the right list, each invalidation and three consecutive width updates", () => {
  const browser = [
    "OV1 observers",
    "OV1 remaining",
    "OV2 boxes",
    "OV3 styles",
    "OV4 geometry",
    "OV4 style",
  ]
  const unit = [
    "OV5 parses",
    "OV5 compilations",
    "OV6 subscriptions",
    "OV6 listeners",
  ]
  const sample = (operations: string[], update: string, widthOnly = false) => ({
    list: "NavigationMenu",
    operations,
    update,
    widthOnly,
  })
  const widths = (operations: string[]) =>
    ["shrink", "shrink further", "grow"].map((update) =>
      sample(operations, update, true),
    )
  const layout = [
    { ...sample(browser.slice(0, 4), "mount"), phase: "initial" as const },
    ...widths(browser.slice(4)),
    ...(["visible", "hidden", "global"] as const).map((phase) => ({
      ...sample(["OV2 boxes"], "edit " + phase),
      phase,
    })),
  ]
  const run = (expected: string[], samples: typeof layout) =>
    verifyOverflowCases(
      required,
      cases,
      [passed[0], { ...passed[1], samples }, passed[2]],
      new Map([[passed[1].file, expected]]),
    )
  expect(run(browser, layout)).toHaveLength(3)
  expect(run(unit, widths(unit))).toHaveLength(3)
  expect(() =>
    run(
      browser,
      layout.filter((sample) => sample.update !== "edit hidden"),
    ),
  ).toThrow("hidden")
  expect(() =>
    run(
      browser,
      layout.map((sample) => ({ ...sample, list: "Breadcrumb" })),
    ),
  ).toThrow("NavigationMenu")
  expect(() => run(unit, widths(unit).slice(1))).toThrow("width")
  expect(() =>
    run(unit, [widths(unit)[0], ...widths(browser.slice(4))]),
  ).toThrow("width")
  expect(() =>
    run(browser, [
      layout[0],
      layout[1],
      layout[4],
      layout[2],
      layout[3],
      ...layout.slice(5),
    ]),
  ).toThrow("width")
  expect(() =>
    run(
      unit,
      widths(unit).map((sample) => ({ ...sample, update: "same" })),
    ),
  ).toThrow("width")
})
