import { expect, it } from "vitest"

import {
  verifyLayoutCases,
  verifyOverflowCases,
} from "../../setup/overflow/reporter"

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
        operations: { OV1: 1, OV2: 1, OV3: 1, OV4: 0 },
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
                operations: { "OV1 observers": 1 },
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
    operations: Object.fromEntries(operations.map((name) => [name, 0])),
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

it("compares per-source maxima from each passing public host against the promoted register for each engine", () => {
  const expected = new Map(
    cases.slice(1).map(({ file }) => [file, ["OV3 styles"]]),
  )
  const runs = passed.map((test) => ({
    ...test,
    samples: [0, 1, 1].map((n, i) => ({
      list: test.name.split(" ")[0],
      update: "layout " + i,
      operations: { "OV3 styles": n },
    })),
  }))
  const verify = (engine: string, nav: number, trail: number) =>
    verifyOverflowCases(required, cases, runs, expected, {
      engine: "simulated " + engine,
      register: [
        "### Enforced",
        "| Dimension | Rule | Checked by | Runs at |",
        "| --- | --- | --- | --- |",
        `| OV3 · Style | ADR ceiling 1, 0 per unaffected source (NavigationMenu ${nav}, Breadcrumb ${trail}) | browsers | T2 |`,
      ].join("\n"),
    })
  for (const engine of ["chromium", "webkit"]) {
    expect(verify(engine, 1, 1)).toHaveLength(3)
    expect(() => verify(engine, 0, 1)).toThrow(
      `${engine} NavigationMenu OV3 measured 1, recorded 0`,
    )
    expect(() => verify(engine, 1, 0)).toThrow(
      `${engine} Breadcrumb OV3 measured 1, recorded 0`,
    )
    expect(() => verify(engine, 1, 2)).toThrow(
      `${engine} Breadcrumb OV3 measured 1, recorded 2`,
    )
  }
})

it("requires both header presentations even when both browsers omit the same case", () => {
  const file =
    "tests/components/navigation/header-overflow-measurement.test.tsx"
  const header = new Map([[file, "Header overflow measurement"]])
  const measurements = [
    "Header overflow measurement keeps standalone allocations, focus and sessions independent",
    "Header overflow measurement keeps adaptive allocations, focus and sessions independent",
    "Header overflow measurement recovers when column gaps change between zero and a percentage",
  ].map((name) => ({ file, name, state: "passed" }))
  for (const engine of ["chromium", "webkit"]) {
    const run = { engine, register: "" }
    expect(
      verifyOverflowCases(header, measurements, measurements, undefined, run),
    ).toEqual(measurements.map(({ name }) => `${file} > ${name}`).sort())
    for (const missing of measurements) {
      const remaining = measurements.filter((item) => item !== missing)
      const wrong = [
        ...remaining,
        { ...missing, name: missing.name + " unrelated" },
      ]
      expect(() =>
        verifyOverflowCases(header, wrong, wrong, undefined, run),
      ).toThrow(missing.name)
      expect(() =>
        verifyOverflowCases(header, measurements, remaining, undefined, run),
      ).toThrow(missing.name)
    }
  }
})

it("requires the adaptive measurement alongside standalone measurements in each public project", () => {
  const name = "Breadcrumb overflow measurement"
  for (const [project, missing] of [
    ["unit", "reuses the adaptive Surface policy as ancestors move"],
    [
      "components",
      "with Adaptive > uses the same cache and preserves the focused link over consecutive width changes",
    ],
  ]) {
    const file = `tests/${project}/navigation/breadcrumb-overflow-measurement.test.tsx`
    const other = [{ file, name: name + " unrelated", state: "passed" }]
    expect(() =>
      verifyOverflowCases(new Map([[file, name]]), other, other),
    ).toThrow(missing)
  }
})

it("requires named layout cases to be collected and pass in unit, Chromium and WebKit runs", () => {
  const unitFile = "tests/unit/layout/corner-marks.test.tsx"
  const browserFile = "tests/components/layout/corner-marks.test.tsx"
  const unitRequired = new Map([
    [
      unitFile,
      [
        "CornerMarks markup and budgets > counts zero elements when omitted and one span when enabled across three boxes",
        "CornerMarks markup and budgets > emits zero React Flight client references against a positive client control",
      ],
    ],
  ])
  const browserRequired = new Map([
    [
      browserFile,
      [
        "CornerMarks runtime and parity > renders all five finishes and matches plain control interaction",
        "CornerMarks runtime and parity > counts zero runtime reads, observers, subscriptions and color-only layouts",
      ],
    ],
  ])

  const makeRuns = (req: Map<string, string[]>) =>
    Array.from(req).flatMap(([file, names]) =>
      names.map((name) => ({ file, name, state: "passed" })),
    )

  const unitRuns = makeRuns(unitRequired)
  expect(verifyLayoutCases(unitRequired, unitRuns, unitRuns)).toEqual(
    unitRuns.map(({ file, name }) => `${file} > ${name}`).sort(),
  )
  expect(() =>
    verifyLayoutCases(unitRequired, unitRuns.slice(0, 1), unitRuns),
  ).toThrow("missing from collection")
  expect(() =>
    verifyLayoutCases(unitRequired, unitRuns, [
      { ...unitRuns[0], state: "skipped" },
      ...unitRuns.slice(1),
    ]),
  ).toThrow("did not pass")

  const browserRuns = makeRuns(browserRequired)
  expect(verifyLayoutCases(browserRequired, browserRuns, browserRuns)).toEqual(
    verifyLayoutCases(browserRequired, browserRuns, [...browserRuns].reverse()),
  )
  expect(() => verifyLayoutCases(browserRequired, [], browserRuns)).toThrow(
    browserFile,
  )

  const sectionUnitFile = "tests/unit/layout/section.test.tsx"
  const sectionBrowserFile = "tests/components/layout/section.test.tsx"
  const sectionRequired = new Map([
    [
      sectionUnitFile,
      [
        "Section SSR markup, polymorphism, reserved attributes, and edge budgets > counts zero edge wrappers and zero excluded-side elements across three Section hosts (with negative control)",
      ],
    ],
    [
      sectionBrowserFile,
      [
        "Section browser runtime > counts zero edge wrappers, excluded-side elements, geometry reads, observers, and subscriptions across three Section hosts (with negative controls)",
      ],
    ],
  ])
  const sectionRuns = makeRuns(sectionRequired)
  expect(
    verifyLayoutCases(sectionRequired, sectionRuns, sectionRuns),
  ).toHaveLength(2)
  expect(() =>
    verifyLayoutCases(sectionRequired, sectionRuns.slice(0, 1), sectionRuns),
  ).toThrow(sectionBrowserFile)
})
