import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

import { registerProblems, pathsAdr } from "../../../scripts/quality/register"
import { overflowLimits } from "../../../scripts/quality/limits"

const read = (file: string) => readFileSync(file, "utf8")
const register = read("docs/testing.md")
const adr = read(pathsAdr)
const source = {
  register,
  adr,
  limits: overflowLimits,
  root: JSON.parse(read("package.json")).scripts,
  docs: JSON.parse(read("apps/docs/package.json")).scripts,
  hosts: new Map([
    ["navigation-menu", "NavigationMenu"],
    ["breadcrumb", "Breadcrumb"],
  ]),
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
