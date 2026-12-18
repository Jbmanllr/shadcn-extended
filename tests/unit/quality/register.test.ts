import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

import { inspectDiff } from "../../../scripts/quality/floor"
import {
  adrCeilings,
  diffRegister,
  hasPromotedEnforcedRow,
  installedLayoutHosts,
  installedRegisterHosts,
  pathsAdr,
  publicHosts,
  registerPath,
  registerProblems,
} from "../../../scripts/quality/register"
import { enforcedLimits } from "../../../scripts/quality/limits"

const read = (file: string) => readFileSync(file, "utf8")
const register = read("docs/testing.md")
const adr = read(pathsAdr)
const navHosts = new Map([
  ["navigation-menu", "NavigationMenu"],
  ["breadcrumb", "Breadcrumb"],
])
const allHosts = new Map([
  ...navHosts,
  ["corner-marks", "CornerMarks"],
  ["section", "Section"],
  ["container", "Container"],
  ["grid", "Grid"],
  ["grid-intersections", "GridIntersections"],
])
const source = {
  register,
  adr,
  limits: enforcedLimits,
  root: JSON.parse(read("package.json")).scripts,
  docs: JSON.parse(read("apps/docs/package.json")).scripts,
  hosts: allHosts,
}

it("checks actual commands, tiers and every shared path against its ADR", () => {
  expect(registerProblems(source)).toEqual([])
  for (const [file, mutation] of [
    ["adr", adr.replace(/^\| \[Overflow measurement\].*$/m, "")],
    ["adr", adr.replace("OV5, OV6", "OV5, OV6, OV7")],
    ["register", register.replace(/^\| OV2 .*/m, "")],
    [
      "register",
      register
        .replace("pnpm typecheck", "pnpm nonexistent")
        .replaceAll("`pnpm typecheck`", ""),
    ],
    ["register", register.replace("ADR ceiling 1", "ADR ceiling 2")],
    [
      "register",
      register.replace(
        "There are no active exceptions.",
        "| X1 | OV4 | row | trial | dev | 2024-01-01 |",
      ),
    ],
  ]) {
    expect(registerProblems({ ...source, [file]: mutation }), file).not.toEqual(
      [],
    )
  }
  expect(
    registerProblems({
      ...source,
      docs: { ...source.docs, typecheck: "true" },
    }),
  ).not.toEqual([])
  expect(
    registerProblems({ ...source, limits: { ...enforcedLimits, OV3: 0 } }),
  ).not.toEqual([])
})

it("retains the secondary zero limits and the root docs entry point", () => {
  for (const [id, zero] of [
    ["OV1", ", 0 remaining after teardown"],
    ["OV2", ", 0 per unaffected box"],
    ["OV3", ", 0 per unaffected source"],
  ]) {
    expect(
      registerProblems({
        ...source,
        register: register.replace(zero, ""),
      }).some((message) => message.startsWith(id)),
    ).toBe(true)
  }
  expect(
    registerProblems({
      ...source,
      root: { ...source.root, "docs:check:t1": "echo pass" },
    }),
  ).not.toEqual([])
})

it("requires a recorded result for each public host within a promoted limit", () => {
  const promote = (evidence: string) => {
    const row = register.match(/^\| OV1 .+$/m)![0]
    const columns = row.split("|")
    columns[2] = " ADR ceiling 1, 0 remaining after teardown" + evidence + " "
    if (columns.length === 7) columns.splice(3, 1)
    return register
      .replace(row, "")
      .replace(
        /^(\| Docs TypeScript diagnostics .+)$/m,
        "$1\n" + columns.join("|"),
      )
  }
  for (const evidence of [
    "",
    " (NavigationMenu 1)",
    " (NavigationMenu 0, Breadcrumb 0)",
    " (NavigationMenu 1, Breadcrumb 2)",
  ]) {
    expect(
      registerProblems({ ...source, register: promote(evidence) }),
    ).not.toEqual([])
  }
  expect(
    registerProblems({
      ...source,
      register: promote(" (NavigationMenu 1, Breadcrumb 1)"),
    }),
  ).toEqual([])
})

it("recognizes approved ADR-0032, ADR-0035 and ADR-0036 ceilings and rejects unknown, inflated, or unverified layout rows", () => {
  const allLayoutHosts = allHosts
  const withEnforcedRow = (row: string) => {
    const id = row.split("|")[1]?.trim().split(" ")[0]
    const existingRow = id ? new RegExp(`^\\| ${id} ·.*$`, "m") : undefined
    if (existingRow && existingRow.test(register)) {
      return register.replace(existingRow, row)
    }
    return register.replace(/^(\| OV6 .+)$/m, "$1\n" + row)
  }

  // Valid promoted rows at or below approved ADR ceilings pass when all required hosts are installed
  const validRows = [
    "| CM1 · Elements for all four corners when enabled | ADR ceiling 1 (CornerMarks 1, Container 1, Grid 1) | `pnpm test:unit layout` | T1 |",
    "| CM4 · Client geometry reads, observers and subscriptions | ADR ceiling 0 (CornerMarks 0, Container 0, Grid 0) | `pnpm test:browser layout` and `pnpm test:browser:webkit layout` | Merge gate, T2 |",
    "| CM8 · Shared CSS per installation (gzip level 9) | ≤ 656 bytes (CornerMarks 646) | `pnpm test:unit layout` | T1 |",
    "| CM9 · Direct client import JavaScript (gzip level 9) | ADR ceiling 256 bytes (CornerMarks 112) | `pnpm test:unit layout` | T1 |",
    "| CM10 · Raw HTML per default decoration | ADR ceiling 96 bytes (CornerMarks 81, Container 81, Grid 81) | `pnpm test:unit layout` | T1 |",
    "| PE1 · Wrappers dedicated to drawing edges | ADR ceiling 0 (Section 0, Container 0, Grid 0) | `pnpm test:unit layout` | T1 |",
    "| GR1 · Row count evaluations for a fixed layout | ADR ceiling 1 (Grid 1) | `pnpm test:unit layout` | T1 |",
    "| GR4 · Query scope wrappers for a grid with container queries | ADR ceiling 1 (Grid 1) | `pnpm test:unit layout` | T1 |",
    "| GI1 · Live resize observers per enabled grid | ADR ceiling 1 (GridIntersections 1) | `pnpm test:browser layout` and `pnpm test:browser:webkit layout` | Merge gate, T2 |",
    "| GI4 · Batched intersection calculations per grid per animation frame | ADR ceiling 1 (GridIntersections 1) | `pnpm test:browser layout` and `pnpm test:browser:webkit layout` | Merge gate, T2 |",
    "| GI6 · Geometry reads per affected cell per update | ≤ 0 (GridIntersections 0) | `pnpm test:browser layout` and `pnpm test:browser:webkit layout` | Merge gate, T2 |",
  ]
  for (const row of validRows) {
    expect(
      registerProblems({
        ...source,
        hosts: allLayoutHosts,
        register: withEnforcedRow(row),
      }),
      row,
    ).toEqual([])
  }

  // Missing installed host fails even when evidence string is present
  expect(
    registerProblems({
      ...source,
      hosts: new Map([
        ...navHosts,
        ["grid", "Grid"],
        ["corner-marks", "CornerMarks"],
      ]),
      register: withEnforcedRow(validRows[0]),
    }),
  ).not.toEqual([])

  // Omitting already-enforced layout contract rows from docs/testing.md fails registerProblems
  for (const requiredId of ["CM1", "PE1", "GR1", "GI1"]) {
    const withoutRow = register.replace(
      new RegExp(`^\\| ${requiredId} ·.*\\n`, "m"),
      "",
    )
    expect(withoutRow, `${requiredId} omission fixture must match`).not.toBe(
      register,
    )
    expect(
      registerProblems({ ...source, register: withoutRow }).some((problem) =>
        problem.startsWith(`${requiredId} `),
      ),
      `omitting ${requiredId} must fail registerProblems`,
    ).toBe(true)
  }

  // Unknown IDs, inflated ceilings, missing evidence, and wrong commands/tiers fail
  const invalidRows = [
    "| XX1 · Unknown metric | ADR ceiling 0 (Grid 0) | `pnpm test:unit layout` | T1 |",
    "| CM99 · Unknown corner metric | ADR ceiling 1 (CornerMarks 1, Container 1, Grid 1) | `pnpm test:unit layout` | T1 |",
    "| CM1 · Inflated corner elements | ADR ceiling 2 (CornerMarks 2, Container 2, Grid 2) | `pnpm test:unit layout` | T1 |",
    "| CM2 · Inflated omitted elements | ADR ceiling 1 (CornerMarks 1, Container 1, Grid 1) | `pnpm test:unit layout` | T1 |",
    "| CM8 · Inflated shared CSS | ≤ 657 bytes (CornerMarks 657) | `pnpm test:unit layout` | T1 |",
    "| CM9 · Inflated client JS | ADR ceiling 257 bytes (CornerMarks 257) | `pnpm test:unit layout` | T1 |",
    "| CM10 · Inflated raw HTML | ADR ceiling 97 bytes (CornerMarks 97, Container 97, Grid 97) | `pnpm test:unit layout` | T1 |",
    "| CM1 · Missing evidence | ADR ceiling 1 | `pnpm test:unit layout` | T1 |",
    "| CM1 · Incomplete hosts | ADR ceiling 1 (CornerMarks 1) | `pnpm test:unit layout` | T1 |",
    "| CM1 · Mismatched max | ADR ceiling 1 (CornerMarks 0, Container 0, Grid 0) | `pnpm test:unit layout` | T1 |",
    "| CM4 · Wrong command | ADR ceiling 0 (CornerMarks 0, Container 0, Grid 0) | `pnpm test:unit layout` | T1 |",
    "| GR1 · Inflated row evaluations | ADR ceiling 2 (Grid 2) | `pnpm test:unit layout` | T1 |",
    "| GI1 · Inflated observers | ADR ceiling 2 (GridIntersections 2) | `pnpm test:browser layout` and `pnpm test:browser:webkit layout` | Merge gate, T2 |",
    "| GI6 · Extra read | ≤ 1 (GridIntersections 1) | `pnpm test:browser layout` and `pnpm test:browser:webkit layout` | Merge gate, T2 |",
    "| GI6 · Missing evidence | ≤ 0 | `pnpm test:browser layout` and `pnpm test:browser:webkit layout` | Merge gate, T2 |",
    "| PE1 · Inflated edge wrappers | ADR ceiling 1 (Section 1, Container 1, Grid 1) | `pnpm test:unit layout` | T1 |",
  ]
  for (const row of invalidRows) {
    expect(
      registerProblems({
        ...source,
        hosts: allLayoutHosts,
        register: withEnforcedRow(row),
      }),
      row,
    ).not.toEqual([])
  }
})

it.each(["CLI1", "CLI2", "CLI3", "CLI4", "CLI5", "GR16", "GR17", "GR18"])(
  "requires one enforced %s row with its approved ceiling, command and tier",
  (id) => {
    const row = register.split("\n").find((line) => line.startsWith(`| ${id} `))
    if (!row) throw new Error(`Missing ${id} row`)
    for (const replacement of [
      "",
      row + "\n" + row,
      row.replace(/ADR ceiling \d/, "ADR ceiling 2"),
      ...(id.startsWith("GR")
        ? [
            row.replace(/\(Grid \d\)/, "(Grid 2)"),
            row.replace("layout", "verify-cli-install"),
            row.replace(
              /ceiling \d \(Grid \d\)/,
              id === "GR18" ? "ceiling 1 (Grid 1)" : "ceiling 0 (Grid 0)",
            ),
          ]
        : [row.replace("verify-cli-install", "layout")]),
      row.replace("T1", "T2"),
    ]) {
      expect(
        registerProblems({
          ...source,
          register: register.replace(row, replacement),
        }).some((problem) => problem.startsWith(id)),
        replacement,
      ).toBe(true)
    }
  },
)

it("exposes unified host inventory and detects enforced contract promotions", () => {
  expect(registerPath).toBe("docs/testing.md")
  expect([...publicHosts.keys()]).toEqual(["navigation-menu", "breadcrumb"])
  expect([...installedLayoutHosts().keys()]).toEqual([
    "corner-marks",
    "section",
    "container",
    "grid",
    "grid-intersections",
  ])
  expect(installedRegisterHosts()).toEqual(allHosts)

  const before = [
    "### Enforced",
    "| Dimension | Rule | Checked by | Runs at |",
    "| --- | --- | --- | --- |",
    "| Root TypeScript diagnostics | 0 errors | `pnpm typecheck` | T1 |",
    "| OV1 · Observers | ADR ceiling 1 | `pnpm test:browser overflow-measurement` and `pnpm test:browser:webkit overflow-measurement` | Merge gate, T2 |",
    "### Measured, not yet enforced",
    "| Metric | Today | Direction |",
    "| --- | --- | --- |",
    "| CM1 · Corners | ADR ceiling 1 | decrease |",
  ].join("\n")
  const withPromotedCm1 = [
    "### Enforced",
    "| Dimension | Rule | Checked by | Runs at |",
    "| --- | --- | --- | --- |",
    "| Root TypeScript diagnostics | 0 errors | `pnpm typecheck` | T1 |",
    "| OV1 · Observers | ADR ceiling 1 | `pnpm test:browser overflow-measurement` and `pnpm test:browser:webkit overflow-measurement` | Merge gate, T2 |",
    "| CM1 · Corners | ADR ceiling 1 (CornerMarks 1, Container 1, Grid 1) | `pnpm test:unit layout` | T1 |",
  ].join("\n")
  const withAddedDocsRow = [
    "### Enforced",
    "| Dimension | Rule | Checked by | Runs at |",
    "| --- | --- | --- | --- |",
    "| Root TypeScript diagnostics | 0 errors | `pnpm typecheck` | T1 |",
    "| Docs TypeScript diagnostics | 0 errors | `pnpm --filter @shadcn-extended/docs typecheck` | Docs T1 |",
    "| OV1 · Observers | ADR ceiling 1 | `pnpm test:browser overflow-measurement` and `pnpm test:browser:webkit overflow-measurement` | Merge gate, T2 |",
  ].join("\n")

  expect(hasPromotedEnforcedRow(before, before)).toBe(false)
  expect(hasPromotedEnforcedRow(before, withAddedDocsRow)).toBe(false)
  expect(hasPromotedEnforcedRow(before, withPromotedCm1)).toBe(true)
})

it("diffs register policies, exception ISO dates, ceilings, tightenings and docs typecheck renames", () => {
  const fixedNow = Date.parse("2026-06-01T00:00:00Z")
  const baseDoc = [
    "### Floor",
    "Keep every rule active.",
    "### Enforced",
    "| Dimension | Rule | Checked by | Runs at |",
    "| --- | --- | --- | --- |",
    "| Docs TypeScript diagnostics | 0 errors | `pnpm --filter @before/docs typecheck` | Docs T1 |",
    "| OV2 · Reads | ADR ceiling 1, 0 per unaffected box (NavigationMenu 1, Breadcrumb 1) | `pnpm test:browser overflow-measurement` and `pnpm test:browser:webkit overflow-measurement` | Merge gate, T2 |",
    "### Exceptions",
    "| ID | Rule | Path | Reason | Owner | Expires |",
    "| --- | --- | --- | --- | --- | --- |",
    "### Changing and checking limits",
    "Get owner approval in a separate change.",
  ].join("\n")

  expect(
    diffRegister({
      before: baseDoc,
      after: baseDoc,
      reasons: new Map(),
      now: fixedNow,
    }),
  ).toEqual([])

  // Rejects rolled-over or non-ISO exception expiry dates as well as expired valid ISO dates
  const withRolloverException = baseDoc.replace(
    "| --- | --- | --- | --- | --- | --- |",
    "| --- | --- | --- | --- | --- | --- |\n| X1 | OV2 | row | trial | dev | 2099-02-30 |",
  )
  const rolloverIssues = diffRegister({
    before: baseDoc,
    after: withRolloverException,
    reasons: new Map(),
    now: fixedNow,
  })
  expect(rolloverIssues).toContain("new or extended exception")
  expect(rolloverIssues).toContain("invalid exception expiry")

  const withExpiredException = baseDoc.replace(
    "| --- | --- | --- | --- | --- | --- |",
    "| --- | --- | --- | --- | --- | --- |\n| X1 | OV2 | row | trial | dev | 2026-05-31 |",
  )
  const expiredIssues = diffRegister({
    before: withExpiredException,
    after: withExpiredException,
    reasons: new Map(),
    now: fixedNow,
  })
  expect(expiredIssues).toEqual(["expired exception"])

  // Rejects non-numeric ceiling text (NaN) as above ADR ceiling
  const withNonNumericValue = baseDoc.replace(
    "ADR ceiling 1, 0 per unaffected box",
    "ADR ceiling unlimited, 0 per unaffected box",
  )
  expect(
    diffRegister({
      before: baseDoc,
      after: withNonNumericValue,
      reasons: new Map(),
      now: fixedNow,
    }),
  ).toContain("OV2 above ADR ceiling")

  // Allows tightening and trailer-recorded increases within ceiling, rejects unrecorded increases
  const tightened = baseDoc.replace(
    "ADR ceiling 1, 0 per unaffected box",
    "ADR ceiling 0, 0 per unaffected box",
  )
  expect(
    diffRegister({
      before: baseDoc,
      after: tightened,
      reasons: new Map(),
      now: fixedNow,
    }),
  ).toEqual([])
  expect(
    diffRegister({
      before: tightened,
      after: baseDoc,
      reasons: new Map(),
      now: fixedNow,
    }),
  ).toContain("OV2 increase needs Quality-change")
  expect(
    diffRegister({
      before: tightened,
      after: baseDoc,
      reasons: new Map([["OV2", "measure initially visible trigger"]]),
      now: fixedNow,
    }),
  ).toEqual([])

  // Protects policy sections from removal and undocumented edits
  expect(
    diffRegister({
      before: baseDoc,
      after: baseDoc.replace("Keep every rule active.", "Relaxed."),
      reasons: new Map(),
      now: fixedNow,
    }),
  ).toContain("floor changes need Quality-change")
  expect(
    diffRegister({
      before: baseDoc,
      after: baseDoc.replace("Keep every rule active.", "Relaxed."),
      reasons: new Map([[registerPath, "clarify wording"]]),
      now: fixedNow,
    }),
  ).toEqual([])
  expect(
    diffRegister({
      before: baseDoc,
      after: baseDoc.replace(/### Floor[\s\S]*?### Enforced/, "### Enforced"),
      reasons: new Map([[registerPath, "reorganize"]]),
      now: fixedNow,
    }),
  ).toContain("removed floor")

  // Accepts renamed docs package typecheck only when package.json confirms identical typecheck script
  const renamedDoc = baseDoc.replace("@before/docs", "@after/docs")
  expect(
    diffRegister({
      before: baseDoc,
      after: renamedDoc,
      reasons: new Map(),
      now: fixedNow,
    }),
  ).toContain("Docs removed or weakened check")
  expect(
    diffRegister({
      before: baseDoc,
      after: renamedDoc,
      reasons: new Map(),
      docsManifest: {
        before: JSON.stringify({
          name: "@before/docs",
          scripts: { typecheck: "tsc --noEmit" },
        }),
        after: JSON.stringify({
          name: "@after/docs",
          scripts: { typecheck: "tsc --noEmit" },
        }),
      },
      now: fixedNow,
    }),
  ).toEqual([])
})

it("inspects pure floor diffs in-process for suppressions, stubs, secrets, coverage, checks and register policy", () => {
  const fixedNow = Date.parse("2026-06-01T00:00:00Z")
  const secretToken = "ghp_" + "A".repeat(36)
  const tsIgnoreComment = "// " + "@ts-ignore"
  const tsExpectValid = "// " + "@ts-expect-error number is forbidden for label"
  const allowedBaseUiComment =
    "// " +
    "eslint-disable-next-line shadcn/require-static-classes -- preserve Base UI function-form className parity"

  // Clean allowed comments (negative type test + Base UI function-form className via local const) pass
  expect(
    inspectDiff({
      changes: [
        {
          path: "tests/sample.test.tsx",
          before: "",
          after: [
            tsExpectValid,
            "const label: string = 1",
            'const fn = () => "active"',
            allowedBaseUiComment,
            "const node = <Trigger className={fn} />",
          ].join("\n"),
        },
      ],
      now: fixedNow,
    }),
  ).toEqual([])

  // Detects staged-only suppression alongside working-tree snapshot, static className misuse,
  // empty catch, unfinished stub, and secrets without leaking the secret value
  const scanIssues = inspectDiff({
    changes: [
      { path: "stage.ts", before: "", after: tsIgnoreComment },
      { path: "stage.ts", before: "", after: "export const safe = true" },
      {
        path: "static.tsx",
        before: "",
        after: [
          'const label = "fixed"',
          allowedBaseUiComment,
          "const node = <Trigger className={label} />",
        ].join("\n"),
      },
      {
        path: "broken.ts",
        before: "export const ok = true",
        after: [
          "try { work() } catch {}",
          'throw new Error("Not implemented")',
        ].join("\n"),
      },
      { path: ".env.local", before: "", after: `TOKEN=${secretToken}` },
    ],
    now: fixedNow,
  })
  expect(scanIssues).toContain("stage.ts:1 suppression")
  expect(scanIssues).toContain("static.tsx:2 suppression")
  expect(scanIssues).toContain("broken.ts:1 empty catch")
  expect(scanIssues).toContain("broken.ts:2 unfinished stub")
  expect(scanIssues).toContain(".env.local:1 secret")
  expect(scanIssues.join("\n")).not.toContain(secretToken)

  // Enforces trailers on check definitions, package.json scripts, ADR edits, and moved test coverage
  const oldTest = 'it("contract", () => {\n  expect(value).toBe(3)\n})'
  const policyIssues = inspectDiff({
    changes: [
      {
        path: "tests/old.test.ts",
        before: oldTest,
        after: 'it("contract", () => {})',
      },
      {
        path: "vitest.config.ts",
        before: "export default {}",
        after: "export default { test: {} }",
      },
      {
        path: "package.json",
        before: JSON.stringify({ scripts: { lint: "eslint ." } }),
        after: JSON.stringify({ scripts: { lint: "eslint --cache ." } }),
      },
      {
        path: "docs/adr/0035-corner-mark-cost-contract.md",
        before: "# ADR-0035",
        after: "# ADR-0035 edited",
      },
    ],
    trailers: [
      "Quality-change: tests/old.test.ts: move",
      "Quality-change: vitest.config.ts:",
    ],
    now: fixedNow,
  })
  expect(policyIssues).toContain(
    "tests/old.test.ts missing replacement coverage",
  )
  expect(policyIssues).toContain(
    "vitest.config.ts check definition needs Quality-change",
  )
  expect(policyIssues).toContain(
    "package.json check definition needs Quality-change",
  )
  expect(policyIssues).toContain(
    "docs/adr/0035-corner-mark-cost-contract.md ADR change requires a separate owner decision",
  )

  // Later trailer overrides earlier trailer and valid replacement coverage passes
  expect(
    inspectDiff({
      changes: [
        {
          path: "tests/old.test.ts",
          before: oldTest,
          after: 'it("contract", () => {})',
        },
        { path: "tests/new.test.ts", before: "", after: oldTest },
        {
          path: "vitest.config.ts",
          before: "export default {}",
          after: "export default { test: {} }",
        },
      ],
      trailers: [
        "Quality-change: tests/old.test.ts: move",
        "Quality-change: tests/old.test.ts: move, replacement: tests/new.test.ts",
        "Quality-change: vitest.config.ts: keep coverage",
      ],
      now: fixedNow,
    }),
  ).toEqual([])

  // Delegates docs/testing.md diffing with deterministic now and apps/docs/package.json rename check
  const beforeRegister = [
    "### Enforced",
    "| Dimension | Rule | Checked by | Runs at |",
    "| --- | --- | --- | --- |",
    "| Docs TypeScript diagnostics | 0 errors | `pnpm --filter @before/docs typecheck` | Docs T1 |",
    "### Exceptions",
    "| ID | Rule | Path | Reason | Owner | Expires |",
    "| --- | --- | --- | --- | --- | --- |",
  ].join("\n")
  const afterRegister = beforeRegister
    .replace("@before/docs", "@after/docs")
    .replace(
      "| --- | --- | --- | --- | --- | --- |",
      "| --- | --- | --- | --- | --- | --- |\n| X1 | OV1 | row | trial | dev | 2099-02-30 |",
    )
  const registerDiffIssues = inspectDiff({
    changes: [
      { path: registerPath, before: beforeRegister, after: afterRegister },
      {
        path: "apps/docs/package.json",
        before: JSON.stringify({
          name: "@before/docs",
          scripts: { typecheck: "tsc --noEmit" },
        }),
        after: JSON.stringify({
          name: "@after/docs",
          scripts: { typecheck: "tsc --noEmit" },
        }),
      },
    ],
    now: fixedNow,
  })
  expect(registerDiffIssues).not.toContain(
    "docs/testing.md Docs removed or weakened check",
  )
  expect(registerDiffIssues).toContain(
    "docs/testing.md new or extended exception",
  )
  expect(registerDiffIssues).toContain(
    "docs/testing.md invalid exception expiry",
  )
})

it("rejects register-only tightening on CM9 and other non-OV counters when executable limits still enforce the old value", () => {
  // Live CM9 desync: mutating only the CM9 register row from 256 B to 100 B
  // (while keeping observed 93 B) must fail because limits.ts and unit tests
  // still enforce 256 B.
  const cm9TightenedOnly = register.replace(
    /(\| CM9 ·[^|]+\| )ADR ceiling 256 B \(CornerMarks 93\)/,
    "$1≤ 100 B (CornerMarks 93)",
  )
  expect(cm9TightenedOnly).not.toBe(register)
  expect(
    registerProblems({ ...source, register: cm9TightenedOnly }).some(
      (problem) => problem.startsWith("CM9 "),
    ),
    "CM9 register-only tightening must be rejected",
  ).toBe(true)

  // Non-OV counters across CM, GR, GI, and CLI must also fail when tightened
  // in docs/testing.md alone without updating the executable limit constant.
  const registerOnlyMutations: readonly [string, string][] = [
    [
      "CM10",
      register.replace(
        /(\| CM10 ·[^|]+\| )ADR ceiling 96 B \(CornerMarks 81, Container 81, Grid 81\)/,
        "$1≤ 84 B (CornerMarks 81, Container 81, Grid 81)",
      ),
    ],
    [
      "GR1",
      register.replace(
        /(\| GR1 ·[^|]+\| )ADR ceiling 1 \(Grid 1\)/,
        "$1≤ 0 (Grid 0)",
      ),
    ],
    [
      "GI1",
      register.replace(
        /(\| GI1 ·[^|]+\| )ADR ceiling 1 \(GridIntersections 1\)/,
        "$1≤ 0 (GridIntersections 0)",
      ),
    ],
    ["CLI1", register.replace(/(\| CLI1 ·[^|]+\| )ADR ceiling 1/, "$1≤ 0")],
    [
      "PE1",
      register.replace(
        /(\| PE1 ·[^|]+\| )ADR ceiling 0 \(Section 0, Container 0, Grid 0\)/,
        "$1ADR ceiling 1 (Section 1, Container 1, Grid 1)",
      ),
    ],
  ]
  for (const [id, mutated] of registerOnlyMutations) {
    expect(mutated, `${id} fixture mutation must match`).not.toBe(register)
    expect(
      registerProblems({ ...source, register: mutated }).some((problem) =>
        problem.startsWith(`${id} `),
      ),
      `${id} register-only mutation must be rejected`,
    ).toBe(true)
  }

  // Limits-only tightening (without updating docs/testing.md) must also fail
  for (const [id, nextLimit] of [
    ["CM9", 100],
    ["CM10", 84],
    ["GR1", 0],
    ["GI1", 0],
    ["CLI1", 0],
    ["OV1", 0],
  ] as const) {
    expect(
      registerProblems({
        ...source,
        limits: { ...enforcedLimits, [id]: nextLimit },
      }).some((problem) => problem.startsWith(`${id} `)),
      `${id} limits-only tightening must be rejected`,
    ).toBe(true)
  }
})

it("supports synchronized ratcheting below protected ADR ceilings while rejecting ceiling breaches and invalid limits", () => {
  // Protected ADR ceilings and enforced limits cover the exact same counter inventory
  const enforcedById = new Map<string, number>(Object.entries(enforcedLimits))
  expect([...enforcedById.keys()].sort()).toEqual(
    Object.keys(adrCeilings).sort(),
  )
  for (const [id, ceiling] of Object.entries(adrCeilings)) {
    const enforced = enforcedById.get(id)
    expect(enforced, id).toBeGreaterThanOrEqual(0)
    expect(enforced, id).toBeLessThanOrEqual(ceiling)
  }

  // Tightening BOTH the register row AND executable limit below the ADR ceiling
  // with valid observed evidence passes cleanly across byte and discrete counters.
  const validRatchets: readonly [string, number, string][] = [
    [
      "CM9",
      100,
      register.replace(
        /(\| CM9 ·[^|]+\| )ADR ceiling 256 B \(CornerMarks 93\)/,
        "$1≤ 100 B (CornerMarks 93)",
      ),
    ],
    [
      "CM10",
      84,
      register.replace(
        /(\| CM10 ·[^|]+\| )ADR ceiling 96 B \(CornerMarks 81, Container 81, Grid 81\)/,
        "$1≤ 84 B (CornerMarks 81, Container 81, Grid 81)",
      ),
    ],
    [
      "GR1",
      0,
      register.replace(
        /(\| GR1 ·[^|]+\| )ADR ceiling 1 \(Grid 1\)/,
        "$1≤ 0 (Grid 0)",
      ),
    ],
    [
      "GI1",
      0,
      register.replace(
        /(\| GI1 ·[^|]+\| )ADR ceiling 1 \(GridIntersections 1\)/,
        "$1≤ 0 (GridIntersections 0)",
      ),
    ],
    ["CLI1", 0, register.replace(/(\| CLI1 ·[^|]+\| )ADR ceiling 1/, "$1≤ 0")],
    [
      "OV1",
      0,
      register.replace(
        /(\| OV1 ·[^|]+\| )ADR ceiling 1, 0 remaining after teardown \(NavigationMenu 1, Breadcrumb 1\)/,
        "$1≤ 0, 0 remaining after teardown (NavigationMenu 0, Breadcrumb 0)",
      ),
    ],
  ]
  for (const [id, nextLimit, mutatedRegister] of validRatchets) {
    expect(mutatedRegister, `${id} ratchet fixture must match`).not.toBe(
      register,
    )
    expect(
      registerProblems({
        ...source,
        register: mutatedRegister,
        limits: { ...enforcedLimits, [id]: nextLimit },
      }),
      `${id} synchronized ratchet to ${nextLimit}`,
    ).toEqual([])
  }

  // Tightening both register and executable limit below observed evidence fails
  const cm9BelowObserved = register.replace(
    /(\| CM9 ·[^|]+\| )ADR ceiling 256 B \(CornerMarks 93\)/,
    "$1≤ 90 B (CornerMarks 93)",
  )
  expect(
    registerProblems({
      ...source,
      register: cm9BelowObserved,
      limits: { ...enforcedLimits, CM9: 90 },
    }).some((problem) => problem.startsWith("CM9 ")),
  ).toBe(true)

  const gr1StaleObserved = register.replace(
    /(\| GR1 ·[^|]+\| )ADR ceiling 1 \(Grid 1\)/,
    "$1≤ 0 (Grid 1)",
  )
  expect(
    registerProblems({
      ...source,
      register: gr1StaleObserved,
      limits: { ...enforcedLimits, GR1: 0 },
    }).some((problem) => problem.startsWith("GR1 ")),
  ).toBe(true)

  // Raising an enforced limit above its protected ADR ceiling is always rejected,
  // even when docs/testing.md is raised to match.
  const ceilingBreaches: readonly [string, number, string][] = [
    [
      "OV1",
      2,
      register.replace(
        /(\| OV1 ·[^|]+\| )ADR ceiling 1, 0 remaining after teardown \(NavigationMenu 1, Breadcrumb 1\)/,
        "$1ADR ceiling 2, 0 remaining after teardown (NavigationMenu 2, Breadcrumb 2)",
      ),
    ],
    [
      "PE1",
      1,
      register.replace(
        /(\| PE1 ·[^|]+\| )ADR ceiling 0 \(Section 0, Container 0, Grid 0\)/,
        "$1ADR ceiling 1 (Section 1, Container 1, Grid 1)",
      ),
    ],
    [
      "CM8",
      657,
      register.replace(
        /(\| CM8 ·[^|]+\| )≤ 656 B \(CornerMarks 656\)/,
        "$1≤ 657 B (CornerMarks 657)",
      ),
    ],
    [
      "CM9",
      257,
      register.replace(
        /(\| CM9 ·[^|]+\| )ADR ceiling 256 B \(CornerMarks 93\)/,
        "$1ADR ceiling 257 B (CornerMarks 93)",
      ),
    ],
    [
      "GR1",
      2,
      register.replace(
        /(\| GR1 ·[^|]+\| )ADR ceiling 1 \(Grid 1\)/,
        "$1ADR ceiling 2 (Grid 2)",
      ),
    ],
    [
      "GI6",
      1,
      register.replace(
        /(\| GI6 ·[^|]+\| )≤ 0 \(GridIntersections 0\)/,
        "$1≤ 1 (GridIntersections 1)",
      ),
    ],
    [
      "CLI1",
      2,
      register.replace(/(\| CLI1 ·[^|]+\| )ADR ceiling 1/, "$1ADR ceiling 2"),
    ],
  ]
  for (const [id, aboveCeiling, mutatedRegister] of ceilingBreaches) {
    expect(mutatedRegister, `${id} breach fixture must match`).not.toBe(
      register,
    )
    const issues = registerProblems({
      ...source,
      register: mutatedRegister,
      limits: { ...enforcedLimits, [id]: aboveCeiling },
    })
    expect(
      issues.some(
        (problem) =>
          problem.startsWith(`${id} `) && problem.includes("ADR ceiling"),
      ),
      `${id} above ceiling (${aboveCeiling}) must fail`,
    ).toBe(true)
  }

  // Missing, negative, non-integer, and unknown limit keys are rejected
  const { CM9: _droppedCm9, ...withoutCm9 } = enforcedLimits
  expect(
    registerProblems({ ...source, limits: withoutCm9 }).some((problem) =>
      problem.startsWith("CM9 "),
    ),
  ).toBe(true)
  expect(
    registerProblems({
      ...source,
      limits: { ...enforcedLimits, CM9: -1 },
    }).some((problem) => problem.startsWith("CM9 ")),
  ).toBe(true)
  expect(
    registerProblems({
      ...source,
      limits: { ...enforcedLimits, CM9: 99.5 },
    }).some((problem) => problem.startsWith("CM9 ")),
  ).toBe(true)
  expect(
    registerProblems({
      ...source,
      limits: { ...enforcedLimits, XX1: 0 },
    }).some((problem) => problem.startsWith("XX1 ")),
  ).toBe(true)
})
