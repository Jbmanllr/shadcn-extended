import { existsSync } from "node:fs"
import type { CounterId } from "./limits.ts"

export const registerPath = "docs/testing.md"
export const pathsAdr = "docs/adr/0022-shared-path-cost-contracts.md"
export const pathsAdrs = [
  pathsAdr,
  "docs/adr/0035-corner-mark-cost-contract.md",
  "docs/adr/0036-grid-intersection-cost-contract.md",
  "docs/adr/0038-isolated-cli-install-verification.md",
  "docs/adr/0039-grid-declaration-order.md",
] as const

const HOST_LABELS = {
  "navigation-menu": "NavigationMenu",
  breadcrumb: "Breadcrumb",
  "corner-marks": "CornerMarks",
  section: "Section",
  container: "Container",
  grid: "Grid",
  "grid-intersections": "GridIntersections",
} as const

const NAV_HOST_SLUGS = ["navigation-menu", "breadcrumb"] as const
const LAYOUT_HOST_SLUGS = [
  "corner-marks",
  "section",
  "container",
  "grid",
  "grid-intersections",
] as const

export type NavHostSlug = (typeof NAV_HOST_SLUGS)[number]
export type LayoutHostSlug = (typeof LAYOUT_HOST_SLUGS)[number]
export type HostSlug = keyof typeof HOST_LABELS

export const publicHosts: ReadonlyMap<NavHostSlug, string> = new Map(
  NAV_HOST_SLUGS.map((slug) => [slug, HOST_LABELS[slug]]),
)

export function installedHosts(): Map<NavHostSlug, string> {
  return new Map(
    NAV_HOST_SLUGS.filter((slug) =>
      existsSync(
        `registry/shadcn/ui/navigation/${slug}-overflow-list.manifest.json`,
      ),
    ).map((slug) => [slug, HOST_LABELS[slug]]),
  )
}

export function installedLayoutHosts(): Map<LayoutHostSlug, string> {
  return new Map(
    LAYOUT_HOST_SLUGS.filter(
      (slug) =>
        existsSync(`registry/shadcn/ui/layout/${slug}.manifest.json`) ||
        existsSync(`registry/shadcn/ui/layout/${slug}/${slug}.manifest.json`),
    ).map((slug) => [slug, HOST_LABELS[slug]]),
  )
}

export function installedRegisterHosts(): Map<HostSlug, string> {
  return new Map<HostSlug, string>([
    ...installedHosts(),
    ...installedLayoutHosts(),
  ])
}

const OVERFLOW_UNIT_COMMAND = "`pnpm test:unit overflow-measurement`"
const OVERFLOW_BROWSER_COMMANDS =
  "`pnpm test:browser overflow-measurement` and `pnpm test:browser:webkit overflow-measurement`"
const LAYOUT_UNIT_COMMAND = "`pnpm test:unit layout`"
const LAYOUT_BROWSER_COMMANDS =
  "`pnpm test:browser layout` and `pnpm test:browser:webkit layout`"
const CLI_UNIT_COMMAND = "`pnpm test:unit verify-cli-install`"
const TIER_T1 = "T1"
const TIER_T2 = "Merge gate, T2"

const OVERFLOW_ZERO_BOUNDS: Readonly<Record<string, string>> = {
  OV1: "0 remaining after teardown",
  OV2: "0 per unaffected box",
  OV3: "0 per unaffected source",
}

const OVERFLOW_IDS = ["OV1", "OV2", "OV3", "OV4", "OV5", "OV6"] as const
const PAGE_EDGE_IDS = ["PE1", "PE2", "PE3", "PE4"] as const
const CORNER_MARK_IDS = [
  "CM1",
  "CM2",
  "CM3",
  "CM4",
  "CM5",
  "CM6",
  "CM7",
  "CM8",
  "CM9",
  "CM10",
] as const
const GRID_RENDER_IDS = [
  "GR1",
  "GR2",
  "GR3",
  "GR4",
  "GR5",
  "GR6",
  "GR7",
  "GR8",
  "GR9",
  "GR10",
  "GR11",
  "GR12",
  "GR13",
  "GR14",
  "GR15",
  "GR16",
  "GR17",
  "GR18",
] as const
const GRID_INTERSECTION_IDS = [
  "GI1",
  "GI2",
  "GI3",
  "GI4",
  "GI5",
  "GI6",
  "GI7",
  "GI8",
  "GI9",
  "GI10",
  "GI11",
  "GI12",
  "GI13",
  "GI14",
  "GI15",
  "GI16",
  "GI17",
  "GI18",
  "GI19",
] as const
const CLI_IDS = ["CLI1", "CLI2", "CLI3", "CLI4", "CLI5"] as const

type ContractId =
  | (typeof OVERFLOW_IDS)[number]
  | (typeof PAGE_EDGE_IDS)[number]
  | (typeof CORNER_MARK_IDS)[number]
  | (typeof GRID_RENDER_IDS)[number]
  | (typeof GRID_INTERSECTION_IDS)[number]
  | (typeof CLI_IDS)[number]

type ExactCounterId =
  Exclude<CounterId, ContractId> extends never
    ? Exclude<ContractId, CounterId> extends never
      ? CounterId
      : never
    : never

// Protected ADR ceilings (immutable without owner approval and ADR amendment).
// Kept distinct from currently enforced executable limits in ./limits.ts so
// ratcheting a counter below its ADR ceiling preserves the ceiling bound, and
// raising any executable limit above its ceiling is always rejected.
export const adrCeilings = {
  OV1: 1,
  OV2: 1,
  OV3: 1,
  OV4: 0,
  OV5: 0,
  OV6: 0,
  PE1: 0,
  PE2: 0,
  PE3: 0,
  PE4: 0,
  CM1: 1,
  CM2: 0,
  CM3: 0,
  CM4: 0,
  CM5: 0,
  CM6: 0,
  CM7: 0,
  CM8: 656,
  CM9: 256,
  CM10: 96,
  GR1: 1,
  GR2: 0,
  GR3: 0,
  GR4: 1,
  GR5: 0,
  GR6: 0,
  GR7: 0,
  GR8: 0,
  GR9: 0,
  GR10: 0,
  GR11: 0,
  GR12: 0,
  GR13: 0,
  GR14: 0,
  GR15: 0,
  GR16: 1,
  GR17: 1,
  GR18: 0,
  GI1: 1,
  GI2: 0,
  GI3: 0,
  GI4: 1,
  GI5: 0,
  GI6: 0,
  GI7: 0,
  GI8: 0,
  GI9: 0,
  GI10: 0,
  GI11: 0,
  GI12: 0,
  GI13: 0,
  GI14: 0,
  GI15: 0,
  GI16: 0,
  GI17: 0,
  GI18: 0,
  GI19: 0,
  CLI1: 1,
  CLI2: 0,
  CLI3: 0,
  CLI4: 0,
  CLI5: 0,
} as const satisfies Record<ExactCounterId, number>

interface CounterContract {
  readonly ceiling: number
  readonly commands: string
  readonly tier: string
  readonly presence: "required" | "required-enforced" | "optional"
  readonly exactRuleSuffix?: string
  readonly zeroBound?: string
  readonly requiredHostSlugs?: readonly HostSlug[]
  readonly evidenceHostSlugs?: readonly HostSlug[]
  readonly allowEvidenceBelowLimit?: boolean
}

const counterContracts: ReadonlyMap<string, CounterContract> = new Map<
  CounterId,
  CounterContract
>([
  ...OVERFLOW_IDS.map((id): [CounterId, CounterContract] => {
    const browser = id === "OV1" || id === "OV2" || id === "OV3" || id === "OV4"
    return [
      id,
      {
        ceiling: adrCeilings[id],
        commands: browser ? OVERFLOW_BROWSER_COMMANDS : OVERFLOW_UNIT_COMMAND,
        tier: browser ? TIER_T2 : TIER_T1,
        presence: "required",
        zeroBound: OVERFLOW_ZERO_BOUNDS[id],
        requiredHostSlugs: NAV_HOST_SLUGS,
        evidenceHostSlugs: NAV_HOST_SLUGS,
      },
    ]
  }),
  ...CLI_IDS.map((id): [CounterId, CounterContract] => [
    id,
    {
      ceiling: adrCeilings[id],
      commands: CLI_UNIT_COMMAND,
      tier: TIER_T1,
      presence: "required-enforced",
      exactRuleSuffix: id === "CLI4" || id === "CLI5" ? " each" : "",
    },
  ]),
  ...CORNER_MARK_IDS.map((id): [CounterId, CounterContract] => {
    const browser = id === "CM4" || id === "CM7"
    const assetOnly = id === "CM8" || id === "CM9"
    const byteBudget = id === "CM8" || id === "CM9" || id === "CM10"
    return [
      id,
      {
        ceiling: adrCeilings[id],
        commands: browser ? LAYOUT_BROWSER_COMMANDS : LAYOUT_UNIT_COMMAND,
        tier: browser ? TIER_T2 : TIER_T1,
        presence: "optional",
        requiredHostSlugs: ["corner-marks", "container", "grid"],
        evidenceHostSlugs: assetOnly
          ? ["corner-marks"]
          : ["corner-marks", "container", "grid"],
        allowEvidenceBelowLimit: byteBudget,
      },
    ]
  }),
  ...PAGE_EDGE_IDS.map((id): [CounterId, CounterContract] => {
    const browser = id === "PE3"
    return [
      id,
      {
        ceiling: adrCeilings[id],
        commands: browser ? LAYOUT_BROWSER_COMMANDS : LAYOUT_UNIT_COMMAND,
        tier: browser ? TIER_T2 : TIER_T1,
        presence: "optional",
        requiredHostSlugs: ["section", "container", "grid"],
        evidenceHostSlugs: ["section", "container", "grid"],
      },
    ]
  }),
  ...GRID_RENDER_IDS.map((id): [CounterId, CounterContract] => {
    const browser = id === "GR15"
    const traversal = id === "GR16" || id === "GR17" || id === "GR18"
    return [
      id,
      {
        ceiling: adrCeilings[id],
        commands: browser ? LAYOUT_BROWSER_COMMANDS : LAYOUT_UNIT_COMMAND,
        tier: browser ? TIER_T2 : TIER_T1,
        presence: traversal ? "required-enforced" : "optional",
        requiredHostSlugs: ["grid"],
        evidenceHostSlugs: ["grid"],
      },
    ]
  }),
  ...GRID_INTERSECTION_IDS.map((id): [CounterId, CounterContract] => [
    id,
    {
      ceiling: adrCeilings[id],
      commands: LAYOUT_BROWSER_COMMANDS,
      tier: TIER_T2,
      presence: "optional",
      requiredHostSlugs: ["grid-intersections"],
      evidenceHostSlugs: ["grid-intersections"],
    },
  ]),
])

const TYPECHECK_TARGETS = [
  {
    target: "Root",
    label: "Root TypeScript diagnostics",
    command: "`pnpm typecheck`",
    tier: "Implementer done, T1",
  },
  {
    target: "Docs",
    label: "Docs TypeScript diagnostics",
    command: "`pnpm --filter @shadcn-extended/docs typecheck`",
    tier: "Implementer done, Docs T1 when applicable",
  },
] as const

const PROTECTED_POLICY_SECTIONS = [
  ["### Floor", "floor"],
  ["### Changing and checking limits", "limit policy"],
] as const

function extractSection(text: string, heading: string): string | undefined {
  return text.split(`${heading}\n`)[1]?.split(/^##+ /m)[0]
}

function table(text: string, heading: string): string[][] {
  const section = extractSection(text, heading) ?? ""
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

function recordedCounts(rule: string): Map<string, number> | undefined {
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

export interface CounterRow {
  readonly id: string
  readonly label: string
  readonly enforced: boolean
  readonly value: number
  readonly recorded: Map<string, number> | undefined
  readonly zeroBound: string | undefined
  readonly commands: string | undefined
  readonly tier: string | undefined
  readonly rule: string
}

export function counters(markdown: string): CounterRow[] {
  return [
    ...table(markdown, "### Enforced").map((row) => ({ row, enforced: true })),
    ...table(markdown, "### Measured, not yet enforced").map((row) => ({
      row,
      enforced: false,
    })),
  ].map(({ row: [label = "", rule = "", ...rest], enforced }) => ({
    id: label.split(" ")[0],
    label,
    enforced,
    value: Number(/^(?:ADR ceiling |≤ )?(\d+)(?=,| |$)/.exec(rule)?.[1]),
    recorded: recordedCounts(rule),
    zeroBound: rule.split(" (")[0].split(", ")[1],
    commands: rest[enforced ? 0 : 1],
    tier: rest[enforced ? 1 : 2],
    rule,
  }))
}

function isValidIsoDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) return false
  return new Date(parsed).toISOString().slice(0, 10) === value
}

function isActiveExceptionDate(
  value: string | undefined,
  now: number,
): boolean {
  return isValidIsoDate(value) && Date.parse(value) > now
}

function isCompleteExceptionRow(row: readonly string[]): boolean {
  return row.length === 6 && row.every(Boolean)
}

export function hasPromotedEnforcedRow(before: string, after: string): boolean {
  const enforcedContractIds = (markdown: string) =>
    new Set(
      counters(markdown)
        .filter((row) => row.enforced && counterContracts.has(row.id))
        .map((row) => row.id),
    )
  const previousIds = enforcedContractIds(before)
  for (const id of enforcedContractIds(after)) {
    if (!previousIds.has(id)) return true
  }
  return false
}

export interface RegisterManifestChange {
  readonly before: string
  readonly after: string
}

function parseManifestTypecheck(
  raw: string,
): { name: string | undefined; typecheck: string | undefined } | undefined {
  const parsed: unknown = JSON.parse(raw)
  if (typeof parsed !== "object" || parsed === null) return undefined
  const name =
    "name" in parsed && typeof parsed.name === "string"
      ? parsed.name
      : undefined
  const scripts =
    "scripts" in parsed &&
    typeof parsed.scripts === "object" &&
    parsed.scripts !== null
      ? parsed.scripts
      : undefined
  const typecheck =
    scripts && "typecheck" in scripts && typeof scripts.typecheck === "string"
      ? scripts.typecheck
      : undefined
  return { name, typecheck }
}

function renamedDocsTypecheck(
  manifest: RegisterManifestChange | undefined,
  before: string,
  after: string | undefined,
): boolean {
  if (!manifest?.before || !manifest.after || !after) return false
  const previous = parseManifestTypecheck(manifest.before)
  const current = parseManifestTypecheck(manifest.after)
  if (!previous || !current) return false
  const matches = (name: string | undefined, command: string) =>
    typeof name === "string" &&
    /^@[a-z0-9][a-z0-9-]*\/docs$/.test(name) &&
    command === `\`pnpm --filter ${name} typecheck\``
  return (
    matches(previous.name, before) &&
    matches(current.name, after) &&
    Boolean(previous.typecheck) &&
    previous.typecheck === current.typecheck
  )
}

export interface RegisterDiffInput {
  readonly before: string
  readonly after: string
  readonly reasons: ReadonlyMap<string, string>
  readonly docsManifest?: RegisterManifestChange
  readonly now?: number
}

export function diffRegister({
  before,
  after,
  reasons,
  docsManifest,
  now = Date.now(),
}: RegisterDiffInput): string[] {
  const issues: string[] = []
  const registerReason = reasons.get(registerPath)
  for (const [heading, label] of PROTECTED_POLICY_SECTIONS) {
    const priorSection = extractSection(before, heading)?.trim()
    const nextSection = extractSection(after, heading)?.trim()
    if (priorSection && !nextSection) {
      issues.push(`removed ${label}`)
    } else if (priorSection !== nextSection && !registerReason) {
      issues.push(`${label} changes need Quality-change`)
    }
  }

  const priorExceptions = table(before, "### Exceptions")
  for (const entry of table(after, "### Exceptions")) {
    if (!priorExceptions.some((row) => row.join("|") === entry.join("|"))) {
      issues.push("new or extended exception")
    }
    if (!isActiveExceptionDate(entry[5], now)) {
      issues.push(
        isValidIsoDate(entry[5])
          ? "expired exception"
          : "invalid exception expiry",
      )
    } else if (!isCompleteExceptionRow(entry)) {
      issues.push("invalid exception")
    }
  }

  const next = counters(after)
  for (const row of next) {
    const ceiling = counterContracts.get(row.id)?.ceiling ?? 0
    if (!(row.value <= ceiling)) {
      issues.push(`${row.id} above ADR ceiling`)
    }
  }
  for (const prior of counters(before)) {
    const row = next.find((candidate) => candidate.id === prior.id)
    if (
      !row ||
      (prior.enforced && !row.enforced) ||
      (prior.zeroBound && prior.zeroBound !== row.zeroBound) ||
      (prior.commands &&
        prior.commands !== row.commands &&
        !(
          prior.id === "Docs" &&
          renamedDocsTypecheck(docsManifest, prior.commands, row.commands)
        )) ||
      (prior.tier && prior.tier !== row.tier)
    ) {
      issues.push(`${prior.id} removed or weakened check`)
    } else if (row.value > prior.value && !reasons.has(prior.id)) {
      issues.push(`${prior.id} increase needs Quality-change`)
    }
  }
  return issues
}

export interface RegisterInput {
  readonly register: string
  readonly adr: string
  readonly root: Record<string, string>
  readonly docs: Record<string, string>
  readonly limits: Readonly<Record<string, number>>
  readonly hosts: ReadonlyMap<string, string>
  readonly now?: number
}

function validateCounterRow(
  id: string,
  row: CounterRow,
  contract: CounterContract,
  enforcedLimit: number | undefined,
  hosts: ReadonlyMap<string, string>,
  errors: string[],
) {
  const expectedLimit = enforcedLimit ?? contract.ceiling
  if (contract.exactRuleSuffix !== undefined) {
    const expectedAdrRule = `ADR ceiling ${expectedLimit}${contract.exactRuleSuffix}`
    const expectedTightenedRule = `≤ ${expectedLimit}${contract.exactRuleSuffix}`
    if (
      !Number.isFinite(row.value) ||
      !(row.value <= contract.ceiling) ||
      (row.rule !== expectedAdrRule && row.rule !== expectedTightenedRule)
    ) {
      errors.push(
        `${id} limit must match enforced counter ${expectedLimit} (ADR ceiling ${contract.ceiling})`,
      )
    }
  } else {
    const limit = row.rule.replace(evidenceSuffix, "")
    if (
      !Number.isFinite(row.value) ||
      !(row.value <= contract.ceiling) ||
      (enforcedLimit !== undefined && row.value !== enforcedLimit) ||
      (contract.zeroBound !== undefined &&
        row.zeroBound !== contract.zeroBound) ||
      /\b[1-9]\d*\b/.test(limit.replace(/^\D*\d+/, ""))
    ) {
      errors.push(
        `${id} limit must match enforced counter ${expectedLimit} (ADR ceiling ${contract.ceiling})`,
      )
    }
  }
  if (row.commands !== contract.commands || row.tier !== contract.tier) {
    errors.push(`${id} requires focused commands and tier`)
  }
  if (
    row.enforced &&
    (contract.requiredHostSlugs || contract.evidenceHostSlugs)
  ) {
    const missingInstalledHost = (contract.requiredHostSlugs ?? []).some(
      (slug) => !hosts.has(slug),
    )
    const evidenceHostNames = (contract.evidenceHostSlugs ?? []).map(
      (slug) => HOST_LABELS[slug],
    )
    const recorded = row.recorded
    const missingEvidence =
      !recorded ||
      recorded.size !== evidenceHostNames.length ||
      evidenceHostNames.some((name) => !recorded.has(name))
    const maxRecorded = recorded ? Math.max(...recorded.values()) : NaN
    const invalidRecorded = contract.allowEvidenceBelowLimit
      ? !(maxRecorded <= row.value)
      : maxRecorded !== row.value
    if (missingInstalledHost || missingEvidence || invalidRecorded) {
      errors.push(
        `${id} requires installed host evidence matching the recorded limit`,
      )
    }
  }
}

export function registerProblems({
  register,
  adr,
  root,
  docs,
  limits,
  hosts,
  now = Date.now(),
}: RegisterInput): string[] {
  const errors: string[] = []
  const rows = counters(register)
  const paths = table(adr, "## Shared paths")
  const inventory = paths.flatMap((row) => row[4]?.split(", ") ?? [])
  if (
    !paths.some(([path]) => path.startsWith("[Overflow measurement]")) ||
    inventory.length !== OVERFLOW_IDS.length ||
    OVERFLOW_IDS.some(
      (id) =>
        !inventory.includes(id) ||
        !adr.split("## Overflow measurement")[1]?.includes(id),
    )
  ) {
    errors.push(
      "ADR-0022 shared path or contractual count is missing or unrepresented",
    )
  }

  for (const key of Object.keys(limits)) {
    if (!counterContracts.has(key)) {
      errors.push(`${key} is an unknown enforced limit`)
    }
  }

  const typecheckLabels = new Set<string>(
    TYPECHECK_TARGETS.map((entry) => entry.label),
  )
  const rowsById = new Map<string, CounterRow[]>()
  for (const row of rows) {
    if (typecheckLabels.has(row.label)) continue
    const list = rowsById.get(row.id) ?? []
    list.push(row)
    rowsById.set(row.id, list)
  }

  let matchedContractRows = 0
  for (const [id, contract] of counterContracts) {
    const rawLimit = Object.hasOwn(limits, id) ? limits[id] : undefined
    let enforcedLimit: number | undefined
    if (
      typeof rawLimit !== "number" ||
      !Number.isSafeInteger(rawLimit) ||
      rawLimit < 0
    ) {
      errors.push(`${id} enforced limit is missing or invalid`)
    } else if (rawLimit > contract.ceiling) {
      errors.push(
        `${id} enforced limit ${rawLimit} exceeds ADR ceiling ${contract.ceiling}`,
      )
    } else {
      enforcedLimit = rawLimit
    }

    const matches = rowsById.get(id) ?? []
    if (contract.presence === "optional" && matches.length === 0) continue
    if (contract.presence === "required-enforced") {
      if (matches.length !== 1 || !matches[0].enforced) {
        errors.push(`${id} requires one enforced register row`)
        continue
      }
    } else if (matches.length !== 1) {
      errors.push(`${id} requires one register row`)
      continue
    }
    matchedContractRows += 1
    validateCounterRow(id, matches[0], contract, enforcedLimit, hosts, errors)
  }

  for (const { target, label, command, tier } of TYPECHECK_TARGETS) {
    const matching = rows.filter((row) => row.label === label)
    const row = matching[0]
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
    (row) => !typecheckLabels.has(row.label) && !counterContracts.has(row.id),
  )
  if (
    hasUnknownRow ||
    rows.length !== matchedContractRows + TYPECHECK_TARGETS.length
  ) {
    errors.push("Unverified register command")
  }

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

  if (!register.includes("### Exceptions\n")) {
    errors.push("Exceptions table missing")
  }
  for (const row of table(register, "### Exceptions")) {
    if (!isCompleteExceptionRow(row) || !isActiveExceptionDate(row[5], now)) {
      errors.push("Expired or invalid exception")
    }
  }
  return errors
}
