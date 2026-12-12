import { spawnSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { expect, it } from "vitest"

import {
  createCleanGitEnv,
  initTempGitRepo,
  REPO_ROOT,
  runGit,
  withLockTestSandbox,
} from "./tooling-test-helpers"

async function history(
  run: (repo: {
    write(path: string, lines: string[]): void
    commit(...trailers: string[]): void
    inspect(code: number, base?: string): string
    stage(): void
  }) => void,
) {
  await withLockTestSandbox(({ makeTempDir }) => {
    const cwd = makeTempDir("quality-guard-")
    initTempGitRepo(cwd)
    const git = (...args: string[]) => runGit(args, cwd)
    const stage = () => git("add", ".")
    run({
      write(file, lines) {
        const path = join(cwd, file)
        mkdirSync(dirname(path), { recursive: true })
        writeFileSync(path, lines.join("\n") + "\n")
      },
      stage,
      commit(...trailers) {
        stage()
        git(
          "-c",
          "user.email=test@example.com",
          "-c",
          "user.name=Test User",
          "commit",
          "-m",
          "candidate",
          "-m",
          trailers.join("\n"),
        )
      },
      inspect(code, base = "main") {
        const result = spawnSync(
          process.execPath,
          [join(REPO_ROOT, "scripts/quality/floor.ts"), base],
          { cwd, env: createCleanGitEnv(), encoding: "utf8" },
        )
        const output = result.stdout + result.stderr
        expect(result.status, output).toBe(code)
        return output
      },
    })
  })
}

it("inspects staged, unstaged and untracked work without revealing a secret", async () => {
  await history(({ write, stage, inspect, commit }) => {
    write(".gitignore", ["ignored.ts"])
    write("index.ts", ["export const value = 1"])
    commit()
    write("ignored.ts", ["// @ts-ignore"])
    inspect(0)
    expect(inspect(2, "missing")).toContain("inspection")
    write("tests/name.test.tsx", [
      "// @ts-expect-error number is forbidden for label",
      "const label: string = 1",
      "// eslint-disable-next-line shadcn/require-static-classes -- preserve Base UI function-form className parity",
      "const node = <Trigger className={() => label} />",
    ])
    inspect(0)
    write("stage.ts", ["// @ts-ignore"])
    stage()
    write("stage.ts", ["export const safe = true"])
    write("fake.tsx", [
      "// eslint-disable-next-line shadcn/require-static-classes -- preserve Base UI function-form className parity",
      "const value = () => true",
    ])
    write("partial.ts", ["function later() { /* TODO implement this */ }"])
    write("index.ts", ["try { work() } catch {", "}"])
    const secret = "ghp_" + "X".repeat(36)
    write("untracked.env", ["TOKEN=" + secret])
    const report = inspect(1)
    expect(report).toContain("stage.ts:1")
    expect(report).toContain("index.ts:1")
    expect(report).toContain("fake.tsx:1")
    expect(report).toContain("partial.ts:1")
    expect(report).toContain("untracked.env:1")
    expect(report).not.toContain(secret)
  })
})

it("requires matching trailers and verifies moved assertions, even when the candidate changes a check", async () => {
  await history(({ write, commit, inspect }) => {
    const test = ['it("contract", () => {', "  expect(value).toBe(3)", "})"]
    write("tests/old.test.ts", test)
    write("vitest.config.ts", ["export default {}"])
    commit()
    write("tests/old.test.ts", ['it("contract", () => {})'])
    write("vitest.config.ts", ["export default { test: {} }"])
    commit(
      "Quality-change: tests/old.test.ts: move",
      "Quality-change: vitest.config.ts:",
    )
    expect(inspect(1, "HEAD~1")).toContain("vitest.config.ts")
    expect(inspect(1, "HEAD~1")).toContain("replacement")
    write("tests/new.test.ts", test)
    commit(
      "Quality-change: tests/old.test.ts: move contract, replacement: tests/new.test.ts",
      "Quality-change: vitest.config.ts: add contract coverage",
    )
    inspect(0, "HEAD~2")
    write("tests/new.test.ts", ['it.skip("contract", () => {})'])
    write("src/index.ts", [
      "// @ts-expect-error undiagnosed error",
      'throw new Error("Not implemented")',
    ])
    commit("Quality-change: src/index.ts: removal pending")
    const report = inspect(1, "HEAD~1")
    expect(report).toContain("skip")
    expect(report).toContain("unfinished stub")
    expect(report).toContain("suppression")
  })
})

it("accepts a tightening, records an increase and refuses an exception or an ADR breach", async () => {
  await history(({ write, commit, inspect }) => {
    const rows = (limit: number) => [
      "### Measured, not yet enforced",
      "| Metric | Today | Direction |",
      "| --- | --- | --- |",
      `| OV2 · Reads | ADR ceiling ${limit} | decrease |`,
      "### Exceptions",
      "| ID | Rule | Path | Reason | Owner | Expires |",
      "| --- | --- | --- | --- | --- | --- |",
    ]
    write("docs/testing.md", rows(1))
    commit()
    write("docs/testing.md", rows(0))
    inspect(0)
    commit()
    write("docs/testing.md", rows(1))
    expect(inspect(1)).toContain("OV2")
    commit("Quality-change: OV2: #434 measures an initially visible trigger")
    inspect(0, "HEAD~1")
    write("docs/testing.md", [
      ...rows(2),
      "| X | OV2 | row | trial | dev | 2099-01-01 |",
    ])
    commit("Quality-change: OV2: Add another consumer")
    const report = inspect(1, "HEAD~1")
    expect(report).toContain("ceiling")
    expect(report).toContain("exception")
  })
})

it("runs the base guard when a candidate replaces the guard", async () => {
  await withLockTestSandbox(({ makeTempDir }) => {
    const cwd = makeTempDir("base-floor-")
    initTempGitRepo(cwd)
    const guard = "scripts/quality/floor.ts"
    mkdirSync(join(cwd, "scripts/quality"), { recursive: true })
    writeFileSync(
      join(cwd, guard),
      'export function inspectFloor() { return ["base detected change"] }',
    )
    runGit(["add", "."], cwd)
    runGit(
      [
        "-c",
        "user.email=test@example.com",
        "-c",
        "user.name=Test User",
        "commit",
        "-m",
        "install base",
      ],
      cwd,
    )
    writeFileSync(
      join(cwd, guard),
      "export function inspectFloor() { return [] }",
    )
    const result = spawnSync(
      process.execPath,
      [join(REPO_ROOT, "scripts/quality/check.ts"), "HEAD"],
      { cwd, env: createCleanGitEnv(), encoding: "utf8" },
    )
    expect(result.status).toBe(1)
    expect(result.stderr).toContain("base detected change")
  })
})

it("requires the T1 verdict and matching evidence only for selected browser jobs", async () => {
  await withLockTestSandbox(({ makeTempDir }) => {
    const cwd = makeTempDir("quality-verdict-")
    const workflow = readFileSync(
      join(REPO_ROOT, ".github/workflows/ci.yml"),
      "utf8",
    )
    const script = workflow
      .split("Evaluate aggregate CI verdict")[1]
      .split("run: |\n")[1]
      .split("\n  deploy-docs:")[0]
      .replace(/^ {10}/gm, "")
    const result = (env: NodeJS.ProcessEnv) =>
      spawnSync("bash", ["-c", script], {
        cwd,
        encoding: "utf8",
        env: {
          EVENT_NAME: "pull_request",
          CHANGES_RESULT: "success",
          T1_RESULT: "success",
          DOCS_ONLY: "false",
          DOCS_AFFECTED: "false",
          REGISTRY_OR_SCRIPTS: "false",
          REGISTRY_TESTS_NEEDED: "true",
          SHARED_PLAYGROUNDS: "false",
          WEBKIT_PARITY: "true",
          T2_BROWSER_RESULT: "success",
          T2_BUILD_CLI_RESULT: "success",
          WEBKIT_RESULT: "success",
          T3_RESULT: "skipped",
          DOCS_T1_RESULT: "skipped",
          DOCS_T2_RESULT: "skipped",
          QUALITY: "passed",
          UNIT_CASES: "units",
          CHROMIUM_CASES: "lists",
          WEBKIT_CASES: "lists",
          GITHUB_STEP_SUMMARY: join(cwd, "summary"),
          ...env,
        },
      }).status
    expect(result({})).toBe(0)
    expect(result({ QUALITY: "" })).toBe(1)
    expect(result({ UNIT_CASES: "" })).toBe(1)
    expect(result({ WEBKIT_CASES: "" })).toBe(1)
    expect(result({ WEBKIT_CASES: "subset" })).toBe(1)
    expect(result({ WEBKIT_RESULT: "cancelled" })).toBe(1)
    expect(
      result({
        DOCS_ONLY: "true",
        T2_BROWSER_RESULT: "skipped",
        T2_BUILD_CLI_RESULT: "skipped",
        WEBKIT_RESULT: "skipped",
        CHROMIUM_CASES: "",
        WEBKIT_CASES: "",
      }),
    ).toBe(0)
  })
})
