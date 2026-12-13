import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { ROOT_DIR, SOURCE_EXTENSIONS_RE } from "./lib/registry-scan.mjs"

export const TIME_WORKSPACE_PACKAGE = "@shadcn-extended/time"

const ROOT_SOURCE_DIRS = ["src", "registry", "scripts", "tests"]

const EXCLUDED_DIR_NAMES = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "apps",
  "packages",
  ".vitest",
  ".scratch",
  ".agents",
  ".claude",
  ".githooks",
  ".github",
  "coverage",
  "test-results",
  "playwright-report",
])

const ROOT_CONFIG_FILES = new Set(["tsconfig.json", ".deslop-please.allow"])

function copyNonSymlinkDirectory(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true })
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) {
      continue
    }
    if (EXCLUDED_DIR_NAMES.has(entry.name)) {
      continue
    }
    const srcPath = path.join(srcDir, entry.name)
    const dstPath = path.join(dstDir, entry.name)
    if (entry.isDirectory()) {
      copyNonSymlinkDirectory(srcPath, dstPath)
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath)
    }
  }
}

function stageWorkspaceFreePackageJson(srcPath, dstPath) {
  const raw = fs.readFileSync(srcPath, "utf8")
  const parsed = JSON.parse(raw)
  if (
    parsed !== null &&
    typeof parsed === "object" &&
    !Array.isArray(parsed) &&
    "workspaces" in parsed
  ) {
    const rest = { ...parsed }
    delete rest.workspaces
    fs.writeFileSync(dstPath, `${JSON.stringify(rest, null, 2)}\n`, "utf8")
    return
  }
  fs.writeFileSync(dstPath, raw, "utf8")
}

export function stageWorkspaceFreeRootTree(rootDir, stageDir) {
  fs.mkdirSync(stageDir, { recursive: true })

  for (const dirName of ROOT_SOURCE_DIRS) {
    const srcSubDir = path.join(rootDir, dirName)
    if (!fs.existsSync(srcSubDir)) {
      continue
    }
    const stat = fs.lstatSync(srcSubDir)
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      continue
    }
    copyNonSymlinkDirectory(srcSubDir, path.join(stageDir, dirName))
  }

  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (entry.isSymbolicLink() || !entry.isFile()) {
      continue
    }
    if (entry.name === "pnpm-workspace.yaml") {
      continue
    }
    const srcPath = path.join(rootDir, entry.name)
    const dstPath = path.join(stageDir, entry.name)
    if (entry.name === "package.json") {
      stageWorkspaceFreePackageJson(srcPath, dstPath)
      continue
    }
    if (
      ROOT_CONFIG_FILES.has(entry.name) ||
      SOURCE_EXTENSIONS_RE.test(entry.name)
    ) {
      fs.copyFileSync(srcPath, dstPath)
    }
  }
}

function handleSpawnResult(result) {
  if (result.error) {
    if ("code" in result.error && result.error.code === "ENOENT") {
      console.error(
        "error: `deslop-please` is not installed or not on PATH.\n" +
          "Install from upstream git:\n" +
          "  cargo install --git https://github.com/deterministic-machines/deslop-please --locked deslop-please",
      )
      return 1
    }
    throw result.error
  }
  return result.status ?? 1
}

function getMachineOutputMode(extraArgs) {
  if (extraArgs.includes("--sarif")) {
    return "sarif"
  }
  if (extraArgs.includes("--json")) {
    return "json"
  }
  return null
}

function parseMachineStdout(rawStdout, label) {
  const trimmed = String(rawStdout ?? "").trim()
  if (trimmed.length === 0) {
    throw new Error(
      `Expected ${label} output from deslop-please, received empty stdout.`,
    )
  }
  return JSON.parse(trimmed)
}

function mergeJsonReports(first, second) {
  const firstDiagnostics = Array.isArray(first?.diagnostics)
    ? first.diagnostics
    : []
  const secondDiagnostics = Array.isArray(second?.diagnostics)
    ? second.diagnostics
    : []
  const diagnostics = [...firstDiagnostics, ...secondDiagnostics]
  return {
    ok: Boolean(first?.ok) && Boolean(second?.ok),
    count:
      (typeof first?.count === "number"
        ? first.count
        : firstDiagnostics.length) +
      (typeof second?.count === "number"
        ? second.count
        : secondDiagnostics.length),
    fixed_allowed:
      (typeof first?.fixed_allowed === "number" ? first.fixed_allowed : 0) +
      (typeof second?.fixed_allowed === "number" ? second.fixed_allowed : 0),
    diagnostics,
  }
}

function mergeSarifReports(first, second) {
  const firstRuns = Array.isArray(first?.runs) ? first.runs : []
  const secondRuns = Array.isArray(second?.runs) ? second.runs : []

  if (firstRuns.length === 1 && secondRuns.length === 1) {
    const runA = firstRuns[0]
    const runB = secondRuns[0]
    const rulesById = new Map()
    for (const rule of [
      ...(runA?.tool?.driver?.rules ?? []),
      ...(runB?.tool?.driver?.rules ?? []),
    ]) {
      if (rule && typeof rule.id === "string" && !rulesById.has(rule.id)) {
        rulesById.set(rule.id, rule)
      }
    }
    const mergedRules = [...rulesById.values()]
    const ruleIndexById = new Map(
      mergedRules.map((rule, index) => [rule.id, index]),
    )
    const remapRunResults = (run) => {
      const sourceRules = Array.isArray(run?.tool?.driver?.rules)
        ? run.tool.driver.rules
        : []
      const rawResults = Array.isArray(run?.results) ? run.results : []
      return rawResults.map((result) => {
        if (result === null || typeof result !== "object") {
          return result
        }
        const resolvedRuleId =
          typeof result.ruleId === "string"
            ? result.ruleId
            : typeof result.ruleIndex === "number" &&
                typeof sourceRules[result.ruleIndex]?.id === "string"
              ? sourceRules[result.ruleIndex].id
              : undefined
        if (resolvedRuleId === undefined || !("ruleIndex" in result)) {
          return result
        }
        const remappedIndex = ruleIndexById.get(resolvedRuleId)
        if (remappedIndex === undefined) {
          return result
        }
        return {
          ...result,
          ruleIndex: remappedIndex,
        }
      })
    }
    const mergedRun = {
      ...runA,
      tool: {
        ...runA?.tool,
        driver: {
          ...runA?.tool?.driver,
          rules: mergedRules,
        },
      },
      results: [...remapRunResults(runA), ...remapRunResults(runB)],
    }
    return {
      ...first,
      runs: [mergedRun],
    }
  }

  return {
    ...first,
    runs: [...firstRuns, ...secondRuns],
  }
}

export function runDeslopPlease({
  rootDir = ROOT_DIR,
  extraArgs = [],
  spawn = spawnSync,
  tmpDir = os.tmpdir(),
  stagePrefix = "shadcn-extended-deslop-",
} = {}) {
  const machineMode = getMachineOutputMode(extraArgs)
  const spawnOptions = (cwd) =>
    machineMode !== null
      ? { cwd, stdio: ["inherit", "pipe", "inherit"], encoding: "utf8" }
      : { cwd, stdio: "inherit" }

  const timeResult = spawn(
    "deslop-please",
    [TIME_WORKSPACE_PACKAGE, "--lang", "ts", "--lang", "js", ...extraArgs],
    spawnOptions(rootDir),
  )
  const timeStatus = handleSpawnResult(timeResult)
  if (timeResult.error) {
    return timeStatus
  }
  if (machineMode === null && timeStatus !== 0) {
    return timeStatus
  }

  const stageDir = fs.mkdtempSync(path.join(tmpDir, stagePrefix))
  let rootResult
  let rootStatus
  try {
    stageWorkspaceFreeRootTree(rootDir, stageDir)
    const stagedAllowFile = path.join(stageDir, ".deslop-please.allow")
    const allowArgs = fs.existsSync(stagedAllowFile)
      ? ["--allow", stagedAllowFile]
      : []
    rootResult = spawn(
      "deslop-please",
      [...allowArgs, "--lang", "ts", "--lang", "js", ...extraArgs],
      spawnOptions(stageDir),
    )
    rootStatus = handleSpawnResult(rootResult)
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true })
  }

  if (machineMode !== null && !rootResult.error) {
    const timeReport = parseMachineStdout(timeResult.stdout, machineMode)
    const rootReport = parseMachineStdout(rootResult.stdout, machineMode)
    const merged =
      machineMode === "sarif"
        ? mergeSarifReports(timeReport, rootReport)
        : mergeJsonReports(timeReport, rootReport)
    process.stdout.write(`${JSON.stringify(merged, null, 2)}\n`)
  }

  return timeStatus !== 0 ? timeStatus : rootStatus
}

const isMainModule =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMainModule) {
  const rawExtraArgs = process.argv.slice(2)
  const extraArgs =
    rawExtraArgs[0] === "--" ? rawExtraArgs.slice(1) : rawExtraArgs
  process.exitCode = runDeslopPlease({ extraArgs })
}
