import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

import { registerProblems, pathsAdr } from "../../../scripts/quality/register"
import { overflowLimits } from "../../../scripts/quality/limits"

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
  limits: overflowLimits,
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
    registerProblems({ ...source, limits: { ...overflowLimits, OV3: 0 } }),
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
  const baseWithoutOptionalLayout = register.replace(
    /^\| (?!GR1[678] )(?:PE|CM|GR|GI)\d+ .*\n/gm,
    "",
  )
  const appendEnforced = (row: string) =>
    baseWithoutOptionalLayout.replace(/^(\| OV6 .+)$/m, "$1\n" + row)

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
        register: appendEnforced(row),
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
      register: appendEnforced(validRows[0]),
    }),
  ).not.toEqual([])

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
        register: appendEnforced(row),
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
