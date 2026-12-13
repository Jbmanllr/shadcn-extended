import { publicHosts } from "./hosts.ts"

export const pathsAdr = "docs/adr/0022-shared-path-cost-contracts.md"
export const ceilings = new Map(
  Object.entries({ OV1: 1, OV2: 1, OV3: 1, OV4: 0, OV5: 0, OV6: 0 }),
)

const zeroBounds = new Map([
  ["OV1", "0 remaining after teardown"],
  ["OV2", "0 per unaffected box"],
  ["OV3", "0 per unaffected source"],
])

export function table(text: string, heading: string) {
  const section = text.split(heading + "\n")[1]?.split(/^##+ /m)[0] ?? ""
  return section
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2)
    .map((line) =>
      line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim()),
    )
}

const evidence = / \(NavigationMenu (\d+), Breadcrumb (\d+)\)$/

function recordedCounts(rule: string) {
  const match = evidence.exec(rule)
  if (match)
    return new Map([
      ["NavigationMenu", Number(match[1])],
      ["Breadcrumb", Number(match[2])],
    ])
}

export function counters(markdown: string) {
  return [
    ...table(markdown, "### Enforced").map((row) => ({ row, enforced: true })),
    ...table(markdown, "### Measured, not yet enforced").map((row) => ({
      row,
      enforced: false,
    })),
  ].map(({ row: [label, rule, ...rest], enforced }) => ({
    id: label.split(" ")[0],
    label,
    enforced,
    value: Number(/^(?:ADR ceiling |≤ )?(\d+)(?=,| |$)/.exec(rule)?.[1]),
    recorded: recordedCounts(rule),
    zeroBound: rule?.split(" (")[0].split(", ")[1],
    commands: rest[enforced ? 0 : 1],
    tier: rest[enforced ? 1 : 2],
    rule,
  }))
}

interface Register {
  register: string
  adr: string
  root: Record<string, string>
  docs: Record<string, string>
  limits: Record<string, number>
  hosts: ReadonlyMap<string, string>
}

export function registerProblems({
  register,
  adr,
  root,
  docs,
  limits,
  hosts,
}: Register) {
  const errors: string[] = []
  const rows = counters(register)
  const paths = table(adr, "## Shared paths")
  const expected = [...ceilings.keys()]
  const inventory = paths.flatMap((row) => row[4]?.split(", ") ?? [])
  if (
    !paths.some(([path]) => path.startsWith("[Overflow measurement]")) ||
    inventory.length !== expected.length ||
    expected.some(
      (id) =>
        !inventory.includes(id) ||
        !adr.split("## Overflow measurement")[1]?.includes(id),
    )
  ) {
    errors.push(
      "ADR-0022 shared path or contractual count is missing or unrepresented",
    )
  }

  for (const [id, ceiling] of ceilings) {
    const matches = rows.filter((row) => row.id === id)
    if (matches.length !== 1) {
      errors.push(`${id} requires one register row`)
      continue
    }
    const [row] = matches
    const limit = row.rule.replace(evidence, "")
    if (
      !(row.value <= ceiling) ||
      row.value !== limits[id] ||
      (zeroBounds.has(id) && row.zeroBound !== zeroBounds.get(id)) ||
      /\b[1-9]\d*\b/.test(limit.replace(/^\D*\d+/, ""))
    ) {
      errors.push(`${id} limit must match counter and ADR ceiling ${ceiling}`)
    }
    const layout = ["OV1", "OV2", "OV3", "OV4"].includes(id)
    const commands = layout
      ? "`pnpm test:browser overflow-measurement` and `pnpm test:browser:webkit overflow-measurement`"
      : "`pnpm test:unit overflow-measurement`"
    if (
      row.commands !== commands ||
      row.tier !== (layout ? "Merge gate, T2" : "T1")
    )
      errors.push(`${id} requires focused commands and tier`)
    if (
      row.enforced &&
      (!row.recorded ||
        Math.max(...row.recorded.values()) !== row.value ||
        [...publicHosts.keys()].some((slug) => !hosts.has(slug)))
    )
      errors.push(
        `${id} requires both public maxima and a limit matching the higher count`,
      )
  }
  for (const target of ["Root", "Docs"]) {
    const matching = rows.filter(
      (row) => row.label === target + " TypeScript diagnostics",
    )
    const row = matching[0]
    const command =
      target === "Root"
        ? "`pnpm typecheck`"
        : "`pnpm --filter @shadcn-extended/docs typecheck`"
    const tier =
      target === "Root"
        ? "Implementer done, T1"
        : "Implementer done, Docs T1 when applicable"
    if (
      matching.length !== 1 ||
      !row.enforced ||
      row.rule !== "0 errors" ||
      row.commands !== command ||
      row.tier !== tier
    ) {
      errors.push(
        `${target} TypeScript diagnostics command, limit or tier is invalid`,
      )
    }
  }
  if (rows.length !== expected.length + 2)
    errors.push("Unverified register command")
  if (
    root.typecheck !== "pnpm time:build && tsc --noEmit" ||
    docs.typecheck !==
      "pnpm prepare-registry && react-router typegen && tsc --noEmit" ||
    root["docs:check:t1"] !==
      "pnpm time:build && pnpm --filter @shadcn-extended/docs check:t1" ||
    !docs["check:t1"]?.split(" && ").includes("pnpm typecheck") ||
    !["pnpm typecheck", "pnpm test:unit", "pnpm quality:check"].every(
      (command) => root["check:t1"]?.split(" && ").includes(command),
    ) ||
    root["quality:check"] !== "node scripts/quality/check.ts" ||
    root["test:unit"] !== "vitest run --project unit" ||
    root["test:browser"] !==
      "node scripts/with-heavy-lock.mjs --check-chromium -- vitest run --project browser" ||
    root["test:browser:webkit"] !==
      "node scripts/with-heavy-lock.mjs --check-webkit -- vitest run --project browser-webkit"
  ) {
    errors.push("Missing or unusable command definition")
  }
  if (!register.includes("### Exceptions\n"))
    errors.push("Exceptions table missing")
  for (const row of table(register, "### Exceptions")) {
    const expires = row[5]
    if (
      row.length !== 6 ||
      row.some((cell) => !cell) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(expires) ||
      !(Date.parse(expires) > Date.now()) ||
      new Date(expires).toISOString().slice(0, 10) !== expires
    ) {
      errors.push("Expired or invalid exception")
    }
  }
  return errors
}
