import { layoutPublicHosts, publicHosts } from "./hosts.ts"
import {
  approvedLayoutCeilings,
  cliCeilings,
  cornerMarkCeilings,
  gridIntersectionCeilings,
  gridRenderCeilings,
  overflowLimits,
  pageEdgeCeilings,
} from "./limits.ts"

export const pathsAdr = "docs/adr/0022-shared-path-cost-contracts.md"
export const pathsAdrs = [
  pathsAdr,
  "docs/adr/0035-corner-mark-cost-contract.md",
  "docs/adr/0036-grid-intersection-cost-contract.md",
  "docs/adr/0038-isolated-cli-install-verification.md",
  "docs/adr/0039-grid-declaration-order.md",
] as const

const overflowIds = Object.keys(overflowLimits)

export const ceilings = new Map<string, number>(
  Object.entries({
    ...overflowLimits,
    ...approvedLayoutCeilings,
    ...cliCeilings,
  }),
)

const zeroBounds = new Map([
  ["OV1", "0 remaining after teardown"],
  ["OV2", "0 per unaffected box"],
  ["OV3", "0 per unaffected source"],
])

const LAYOUT_UNIT_COMMAND = "`pnpm test:unit layout`"
const LAYOUT_BROWSER_COMMANDS =
  "`pnpm test:browser layout` and `pnpm test:browser:webkit layout`"

interface LayoutContract {
  readonly ceiling: number
  readonly commands: string
  readonly tier: string
  readonly requiredHostSlugs: readonly string[]
  readonly evidenceHosts: readonly string[]
  readonly allowBelowCeiling: boolean
}

const layoutContracts = new Map<string, LayoutContract>([
  ...Object.entries(cornerMarkCeilings).map(
    ([id, ceiling]): [string, LayoutContract] => {
      const browser = id === "CM4" || id === "CM7"
      const assetOnly = id === "CM8" || id === "CM9"
      const byteBudget = id === "CM8" || id === "CM9" || id === "CM10"
      return [
        id,
        {
          ceiling,
          commands: browser ? LAYOUT_BROWSER_COMMANDS : LAYOUT_UNIT_COMMAND,
          tier: browser ? "Merge gate, T2" : "T1",
          requiredHostSlugs: ["corner-marks", "container", "grid"],
          evidenceHosts: assetOnly
            ? ["CornerMarks"]
            : ["CornerMarks", "Container", "Grid"],
          allowBelowCeiling: byteBudget,
        },
      ]
    },
  ),
  ...Object.entries(pageEdgeCeilings).map(
    ([id, ceiling]): [string, LayoutContract] => {
      const browser = id === "PE3"
      return [
        id,
        {
          ceiling,
          commands: browser ? LAYOUT_BROWSER_COMMANDS : LAYOUT_UNIT_COMMAND,
          tier: browser ? "Merge gate, T2" : "T1",
          requiredHostSlugs: ["section", "container", "grid"],
          evidenceHosts: ["Section", "Container", "Grid"],
          allowBelowCeiling: false,
        },
      ]
    },
  ),
  ...Object.entries(gridRenderCeilings).map(
    ([id, ceiling]): [string, LayoutContract] => {
      const browser = id === "GR15"
      return [
        id,
        {
          ceiling,
          commands: browser ? LAYOUT_BROWSER_COMMANDS : LAYOUT_UNIT_COMMAND,
          tier: browser ? "Merge gate, T2" : "T1",
          requiredHostSlugs: ["grid"],
          evidenceHosts: ["Grid"],
          allowBelowCeiling: false,
        },
      ]
    },
  ),
  ...Object.entries(gridIntersectionCeilings).map(
    ([id, ceiling]): [string, LayoutContract] => [
      id,
      {
        ceiling,
        commands: LAYOUT_BROWSER_COMMANDS,
        tier: "Merge gate, T2",
        requiredHostSlugs: ["grid-intersections"],
        evidenceHosts: ["GridIntersections"],
        allowBelowCeiling: false,
      },
    ],
  ),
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

const evidenceSuffix = / \(([^()]+)\)$/

function recordedCounts(rule: string) {
  const match = evidenceSuffix.exec(rule)
  if (!match) return undefined
  const entries = match[1].split(", ")
  const map = new Map<string, number>()
  for (const entry of entries) {
    const item = /^([A-Za-z][A-Za-z0-9-]*) (\d+)$/.exec(entry)
    if (!item || map.has(item[1])) return undefined
    map.set(item[1], Number(item[2]))
  }
  return map.size > 0 ? map : undefined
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
  const inventory = paths.flatMap((row) => row[4]?.split(", ") ?? [])
  if (
    !paths.some(([path]) => path.startsWith("[Overflow measurement]")) ||
    inventory.length !== overflowIds.length ||
    overflowIds.some(
      (id) =>
        !inventory.includes(id) ||
        !adr.split("## Overflow measurement")[1]?.includes(id),
    )
  ) {
    errors.push(
      "ADR-0022 shared path or contractual count is missing or unrepresented",
    )
  }

  for (const id of overflowIds) {
    const ceiling = ceilings.get(id)!
    const matches = rows.filter((row) => row.id === id)
    if (matches.length !== 1) {
      errors.push(`${id} requires one register row`)
      continue
    }
    const [row] = matches
    const limit = row.rule.replace(evidenceSuffix, "")
    if (
      !Number.isFinite(row.value) ||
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
    const navHostNames = [...publicHosts.values()]
    if (
      row.enforced &&
      (!row.recorded ||
        row.recorded.size !== navHostNames.length ||
        navHostNames.some((name) => !row.recorded!.has(name)) ||
        Math.max(...row.recorded.values()) !== row.value ||
        [...publicHosts.keys()].some((slug) => !hosts.has(slug)))
    )
      errors.push(
        `${id} requires both public maxima and a limit matching the higher count`,
      )
  }

  for (const [id, ceiling] of Object.entries(cliCeilings)) {
    const matches = rows.filter((row) => row.id === id)
    if (matches.length !== 1 || !matches[0].enforced) {
      errors.push(`${id} requires one enforced register row`)
      continue
    }
    const [row] = matches
    const each = id === "CLI4" || id === "CLI5" ? " each" : ""
    if (row.rule !== `ADR ceiling ${ceiling}${each}`) {
      errors.push(`${id} limit must match counter and ADR ceiling ${ceiling}`)
    }
    if (
      row.commands !== "`pnpm test:unit verify-cli-install`" ||
      row.tier !== "T1"
    ) {
      errors.push(`${id} requires focused commands and tier`)
    }
  }

  for (const id of ["GR16", "GR17", "GR18"] as const) {
    if (
      !rows.some(
        (row) =>
          row.id === id && row.enforced && row.value === gridRenderCeilings[id],
      )
    ) {
      errors.push(
        `${id} requires an enforced row matching the traversal counter`,
      )
    }
  }

  const seenLayoutIds = new Set<string>()
  for (const row of rows) {
    const contract = layoutContracts.get(row.id)
    if (!contract) continue
    if (seenLayoutIds.has(row.id)) {
      errors.push(`${row.id} requires one register row`)
      continue
    }
    seenLayoutIds.add(row.id)
    const limit = row.rule.replace(evidenceSuffix, "")
    if (
      !Number.isFinite(row.value) ||
      !(row.value <= contract.ceiling) ||
      /\b[1-9]\d*\b/.test(limit.replace(/^\D*\d+/, ""))
    ) {
      errors.push(
        `${row.id} limit must not exceed ADR ceiling ${contract.ceiling}`,
      )
    }
    if (row.commands !== contract.commands || row.tier !== contract.tier) {
      errors.push(`${row.id} requires focused commands and tier`)
    }
    if (row.enforced) {
      const missingInstalledHost = contract.requiredHostSlugs.some(
        (slug) => !hosts.has(slug) || !layoutPublicHosts.has(slug),
      )
      const recorded = row.recorded
      const missingEvidence =
        !recorded ||
        recorded.size !== contract.evidenceHosts.length ||
        contract.evidenceHosts.some((name) => !recorded.has(name))
      const maxRecorded = recorded ? Math.max(...recorded.values()) : NaN
      const invalidRecorded = contract.allowBelowCeiling
        ? !(maxRecorded <= row.value)
        : maxRecorded !== row.value
      if (missingInstalledHost || missingEvidence || invalidRecorded) {
        errors.push(
          `${row.id} requires installed host evidence matching the recorded limit`,
        )
      }
    }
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
  const hasUnknownRow = rows.some(
    (row) =>
      row.label !== "Root TypeScript diagnostics" &&
      row.label !== "Docs TypeScript diagnostics" &&
      !ceilings.has(row.id),
  )
  if (
    hasUnknownRow ||
    rows.length !==
      overflowIds.length +
        Object.keys(cliCeilings).length +
        seenLayoutIds.size +
        2
  )
    errors.push("Unverified register command")
  if (
    root.typecheck !== "tsc --noEmit" ||
    docs.typecheck !==
      "pnpm prepare-registry && react-router typegen && tsc --noEmit" ||
    root["docs:check:t1"] !== "pnpm --filter @shadcn-extended/docs check:t1" ||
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
