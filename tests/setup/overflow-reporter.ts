import { createHash } from "node:crypto"
import { appendFileSync, globSync, readFileSync } from "node:fs"
import type { Reporter, TestModule } from "vitest/node"

import type { OverflowSample } from "./overflow-budget"
import { installedHosts, publicHosts } from "../../scripts/quality/hosts.ts"
import { counters } from "../../scripts/quality/register.ts"

interface Case {
  file: string
  name: string
}

function observations(
  samples: OverflowSample[],
  widthChecks: string[],
  maxima: Map<string, number>,
  host?: string,
) {
  const observed = new Set<string>()
  const sequence = new Set<string>()
  for (const { list, operations, phase, widthOnly, update } of samples) {
    if (host && list !== host) continue
    for (const [operation, count] of Object.entries(operations)) {
      observed.add(operation)
      const id = operation.split(" ")[0]
      maxima.set(id, Math.max(maxima.get(id) ?? 0, count))
    }
    if (phase && Object.hasOwn(operations, "OV2 boxes")) observed.add(phase)
    if (
      widthOnly &&
      widthChecks.every((operation) => Object.hasOwn(operations, operation))
    )
      sequence.add(update)
    else sequence.clear()
    if (sequence.size >= 3) observed.add("three width-only updates")
  }
  return observed
}

export function verifyOverflowCases(
  required: ReadonlyMap<string, string>,
  collected: Case[],
  executed: (Case & { state: string; samples?: OverflowSample[] })[],
  operations = new Map<string, string[]>(),
  run?: { engine: string; register: string },
) {
  for (const [file, prefix] of required) {
    if (
      !collected.some(
        (test) => test.file === file && test.name.startsWith(prefix),
      )
    ) {
      throw new Error(`${file} missing from collection: ${prefix}`)
    }
  }
  const key = ({ file, name }: Case) => `${file} > ${name}`
  const passed = executed.filter((test) => test.state === "passed")
  const matched = new Map<string, OverflowSample[][]>()
  const ids = collected.map(key).sort()
  for (const id of ids) {
    const index = passed.findIndex((test) => key(test) === id)
    if (index < 0) throw new Error(`${id} did not pass`)
    const [test] = passed.splice(index, 1)
    if (test.name.startsWith(required.get(test.file) ?? "")) {
      const cases = matched.get(test.file) ?? []
      cases.push(test.samples ?? [])
      matched.set(test.file, cases)
    }
  }
  const rows = counters(run?.register ?? "")
  for (const [file, expected] of operations) {
    const host = [...publicHosts.values()].find(
      (name) => required.get(file) === name + " overflow measurement",
    )
    const widthChecks = expected.filter((operation) =>
      /^OV[45] /.test(operation),
    )
    const maxima = new Map<string, number>()
    const observed = new Set(
      (matched.get(file) ?? []).flatMap((samples) => [
        ...observations(samples, widthChecks, maxima, host),
      ]),
    )
    const checks = [...expected]
    if (host && expected.includes("OV4 geometry"))
      checks.push("initial", "visible", "hidden", "global")
    if (host && widthChecks.length) checks.push("three width-only updates")
    const missing = checks.filter((operation) => !observed.has(operation))
    if (missing.length)
      throw new Error(
        `${file} ${host ?? "Core"} missing measurements: ${missing.join(", ")}`,
      )
    if (host && run) {
      for (const [id, measured] of maxima) {
        const row = rows.find((row) => row.id === id)
        const result =
          run.engine + " " + host + " " + id + " measured " + measured
        const recorded = row?.recorded?.get(host)
        if (!row || (row.enforced && recorded !== measured))
          throw new Error(result + ", recorded " + (recorded ?? "missing"))
        console.info(result + ", recorded " + (recorded ?? "pending"))
      }
    }
  }
  return ids
}

function requiredCases(unit: boolean) {
  const dir = unit ? "tests/unit" : "tests/components"
  const files = globSync(`${dir}/**/*overflow-measurement*.test.{ts,tsx}`)
  const required = new Map(files.map((file) => [file, ""]))
  if (unit)
    required.set(
      "tests/unit/quality/overflow-measurement.test.ts",
      "detects an extra operation",
    )
  else
    required.set(
      "tests/components/navigation/controlled-overflow-measurement.test.tsx",
      "controlled overflow measurement",
    )
  const operations = new Map<string, string[]>()
  function requireCounters(file: string, name: string) {
    required.set(file, name + " overflow measurement")
    operations.set(
      file,
      unit
        ? [
            "OV5 parses",
            "OV5 compilations",
            "OV6 subscriptions",
            "OV6 listeners",
          ]
        : [
            "OV1 observers",
            "OV1 remaining",
            "OV2 boxes",
            "OV2 spacing",
            "OV3 styles",
            "OV4 geometry",
            "OV4 spacing",
            "OV4 style",
          ],
    )
  }
  requireCounters(
    `${dir}/navigation/overflow-measurement.test.${unit ? "ts" : "tsx"}`,
    "Core",
  )
  const hosts = installedHosts()
  if (!unit && hosts.size === publicHosts.size)
    required.set(
      `${dir}/navigation/header-overflow-measurement.test.tsx`,
      "Header overflow measurement",
    )
  for (const [slug, name] of hosts) {
    const path = `${dir}/navigation/${slug}-overflow-measurement.test.`
    requireCounters(
      files.find((file) => file.startsWith(path)) ?? path + "tsx",
      name,
    )
  }
  return { required, operations }
}

// Apply the full inventory to gate and focused register commands. Leave individual-file runs alone.
export function overflowReporter(): Reporter {
  const [command, flag, project, ...filters] = process.argv.slice(2)
  if (
    command !== "run" ||
    flag !== "--project" ||
    filters.some((filter) => filter !== "overflow-measurement")
  )
    return {}
  const engine =
    project === "unit" ? "unit" : project === "browser" ? "chromium" : "webkit"
  const { required, operations } = requiredCases(engine === "unit")
  const collected: Case[] = []
  function cases(module: TestModule) {
    const file = module.relativeModuleId
    if (!required.has(file)) return []
    if (engine !== "unit" && module.project.config.browser.name !== engine)
      throw new Error(`Expected ${engine} for ${file}`)
    return Array.from(module.children.allTests(), (test) => ({
      file,
      name: test.fullName,
      state: test.result().state,
      samples: (test.meta() as { overflow?: OverflowSample[] }).overflow,
    }))
  }
  return {
    onTestModuleCollected(module) {
      collected.push(...cases(module))
    },
    onTestRunEnd(modules, _errors, reason) {
      if (reason !== "passed") {
        process.exitCode = 1
        return
      }
      const ids = verifyOverflowCases(
        required,
        collected,
        modules.flatMap(cases),
        operations,
        { engine, register: readFileSync("docs/testing.md", "utf8") },
      )
      for (const id of ids)
        console.info(`[${engine}] collected and passed ${id}`)
      if (process.env.GITHUB_OUTPUT) {
        const digest = createHash("sha256")
          .update(JSON.stringify(ids))
          .digest("hex")
        appendFileSync(process.env.GITHUB_OUTPUT, `${engine}=${digest}\n`)
      }
    },
  }
}
