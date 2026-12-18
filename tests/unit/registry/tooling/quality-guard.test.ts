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
    const missingBaseReport = inspect(2, "missing")
    expect(missingBaseReport).toContain("inspection")
    expect(missingBaseReport).toMatch(/missing|merge-base/i)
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

it("accepts a renamed docs package only for the same workspace typecheck", async () => {
  await history(({ write, commit, inspect }) => {
    function docs(name: string, typecheck = "tsc --noEmit") {
      write("apps/docs/package.json", [
        JSON.stringify({ name, scripts: { typecheck } }),
      ])
    }
    function register(command: string) {
      write("docs/testing.md", [
        "### Enforced",
        "| Dimension | Rule | Checked by | Runs at |",
        "| --- | --- | --- | --- |",
        `| Docs TypeScript diagnostics | 0 errors | \`${command}\` | Docs T1 |`,
      ])
    }
    docs("@before/docs")
    register("pnpm --filter @before/docs typecheck")
    commit()
    register("pnpm --filter @after/docs typecheck")
    expect(inspect(1)).toContain("Docs removed or weakened check")
    docs("@after/docs")
    inspect(0)
    register("pnpm --filter @after/docs lint")
    expect(inspect(1)).toContain("Docs removed or weakened check")
    register("pnpm --filter @after/docs typecheck")
    docs("@after/docs", "true")
    expect(inspect(1)).toContain("Docs removed or weakened check")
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
          PROMOTION: "false",
          UNIT_CASES: "units",
          CHROMIUM_CASES: "lists",
          WEBKIT_CASES: "lists",
          GITHUB_STEP_SUMMARY: join(cwd, "summary"),
          ...env,
        },
      }).status
    const promotion = {
      DOCS_ONLY: "true",
      PROMOTION: "true",
      T2_BUILD_CLI_RESULT: "skipped",
    }
    expect(
      result({
        ...promotion,
        T2_BROWSER_RESULT: "skipped",
        WEBKIT_RESULT: "skipped",
        CHROMIUM_CASES: "",
        WEBKIT_CASES: "",
      }),
    ).toBe(1)
    expect(result(promotion)).toBe(0)
    expect(result({ ...promotion, WEBKIT_CASES: "different" })).toBe(1)
    expect(result({ PROMOTION: "" })).toBe(1)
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

it("inspects comments after punctuation, static class values and TypeScript method stubs", async () => {
  await history(({ write, commit, inspect }) => {
    write("index.ts", ["export const value = 1"])
    commit()
    write("valid.tsx", [
      'const label = () => "active"',
      "// eslint-disable-next-line shadcn/require-static-classes -- preserve Base UI function-form className parity",
      "const node = <Trigger className={label} />",
    ])
    inspect(0)
    write("index.ts", ["function f(){ // @ts-ignore", "  missing()", "}"])
    write("label.tsx", [
      'const label = "fixed"',
      "// eslint-disable-next-line shadcn/require-static-classes -- preserve Base UI function-form className parity",
      "const node = <Trigger className={label} />",
    ])
    write("stub.ts", ['throw new Error("Method not implemented.")'])
    const report = inspect(1)
    expect(report).toContain("index.ts:1 suppression")
    expect(report).toContain("label.tsx:2 suppression")
    expect(report).toContain("stub.ts:1 unfinished stub")
  })
})

it("tracks individual data rows, skipped contexts and assertions in disabled branches", async () => {
  await history(({ write, commit, inspect }) => {
    const test = 'it("visible", () => { expect(size).toBe(1) })'
    const each = 'it.each(rows)("size %i", size => expect(size).toBe(1))'
    write("named.test.ts", ["const rows = [1,2] as const", each])
    write("context.test.ts", [test])
    write("dead.test.ts", [test])
    write("data.test.ts", [
      'it.each([1, 2] as const)("size %i", size => expect(size).toBe(1))',
    ])
    write("moved.test.ts", [test, 'it("other", () => expect(other).toBe(2))'])
    commit()
    write("named.test.ts", ["const rows = [1] as const", each])
    write("context.test.ts", [
      'it("visible", ctx => { ctx.skip(); expect(size).toBe(1) })',
    ])
    write("dead.test.ts", [
      'it("visible", () => { if (false) expect(size).toBe(1) })',
    ])
    write("data.test.ts", [
      'it.each([1] as const)("size %i", size => expect(size).toBe(1))',
    ])
    write("moved.test.ts", ['it("other", () => expect(other).toBe(3))'])
    commit(
      "Quality-change: moved.test.ts: migrate case, replacement: moved.test.ts",
    )
    const report = inspect(1, "HEAD~1")
    expect(report).toContain("named.test.ts changed coverage")
    expect(report).toContain("context.test.ts:1 skip")
    expect(report).toContain("dead.test.ts changed coverage")
    expect(report).toContain("data.test.ts changed coverage")
    expect(report).toContain("moved.test.ts missing replacement")
  })
})

it("protects the floor, owner approval policy and secondary limits in the Git diff", async () => {
  await history(({ write, commit, inspect }) => {
    const register = readFileSync(join(REPO_ROOT, "docs/testing.md"), "utf8")
    write("docs/testing.md", [register])
    commit()
    write("docs/testing.md", [
      register
        .replace(
          "Get owner approval in a separate change",
          "No owner approval needed",
        )
        .replace(", 0 per unaffected box", ""),
    ])
    const report = inspect(1)
    expect(report).toContain("OV2")
    expect(report).toContain("policy")
    write("docs/testing.md", [
      register.replace(/### Floor[\s\S]*?### Enforced/, "### Enforced"),
    ])
    commit("Quality-change: docs/testing.md: reorganize")
    expect(inspect(1, "HEAD~1")).toContain("floor")
  })
})

it("protects registrations and assertions in test helpers without granting suppression allowances", async () => {
  await history(({ write, commit, inspect }) => {
    const recipe = "apps/docs/tests/browser/recipe-navigation.ts"
    const studio = "apps/docs/tests/browser/adaptive-studio.ts"
    const helper = "tests/setup/browser-helpers.ts"
    const registration = 'it.each(["wide", "narrow"])("follows %s", visit)'
    const assertion =
      'await expect.poll(() => trigger.textContent()).toContain("Home")'
    write(recipe, [registration])
    write(studio, [assertion])
    write(helper, ["expect(bounds.width).toBeGreaterThan(0)"])
    commit()
    write(recipe, [registration.replace("it.each", "it.skip.each")])
    write(studio, [])
    write(helper, ["// @ts-expect-error number is forbidden for label"])
    write("apps/docs/src/page.ts", [
      registration.replace("it.each", "it.skip.each"),
    ])
    const report = inspect(1)
    expect(report).toContain(recipe + ":1 skip or focus")
    expect(report).toContain(studio + " changed coverage")
    expect(report).toContain(studio + " missing replacement")
    expect(report).toContain(helper + " changed coverage")
    expect(report).toContain(helper + ":1 suppression")
    expect(report).not.toContain("page.ts")
  })
})

it("accepts approved ADR-0032/0035/0036 ceilings in the floor guard and rejects unknown or inflated layout limits", async () => {
  await history(({ write, commit, inspect }) => {
    const baseRegister = [
      "### Enforced",
      "| Dimension | Rule | Checked by | Runs at |",
      "| --- | --- | --- | --- |",
      "| OV1 · Observers | ADR ceiling 1 | `pnpm test:browser overflow-measurement` and `pnpm test:browser:webkit overflow-measurement` | Merge gate, T2 |",
      "### Exceptions",
      "| ID | Rule | Path | Reason | Owner | Expires |",
      "| --- | --- | --- | --- | --- | --- |",
    ]
    write("docs/testing.md", baseRegister)
    commit()

    // Promoting approved positive limits passes floor.ts
    write("docs/testing.md", [
      ...baseRegister.slice(0, 4),
      "| CM1 · Elements | ADR ceiling 1 (CornerMarks 1, Container 1, Grid 1) | `pnpm test:unit layout` | T1 |",
      "| CM8 · Shared CSS | ≤ 656 bytes (CornerMarks 646) | `pnpm test:unit layout` | T1 |",
      "| CM9 · Client JS | ADR ceiling 256 bytes (CornerMarks 112) | `pnpm test:unit layout` | T1 |",
      "| CM10 · Raw HTML | ADR ceiling 96 bytes (CornerMarks 81, Container 81, Grid 81) | `pnpm test:unit layout` | T1 |",
      "| GR1 · Row evaluations | ADR ceiling 1 (Grid 1) | `pnpm test:unit layout` | T1 |",
      "| GI1 · Live observers | ADR ceiling 1 (GridIntersections 1) | `pnpm test:browser layout` and `pnpm test:browser:webkit layout` | Merge gate, T2 |",
      ...baseRegister.slice(4),
    ])
    inspect(0)

    // Unknown positive ID and inflated ADR-0035 / ADR-0036 limits fail floor.ts
    write("docs/testing.md", [
      ...baseRegister.slice(0, 4),
      "| XX1 · Unknown | ADR ceiling 1 (Grid 1) | `pnpm test:unit layout` | T1 |",
      "| CM1 · Elements | ADR ceiling 2 (CornerMarks 2, Container 2, Grid 2) | `pnpm test:unit layout` | T1 |",
      "| CM8 · Shared CSS | ≤ 657 bytes (CornerMarks 657) | `pnpm test:unit layout` | T1 |",
      "| GI1 · Live observers | ADR ceiling 2 (GridIntersections 2) | `pnpm test:browser layout` and `pnpm test:browser:webkit layout` | Merge gate, T2 |",
      ...baseRegister.slice(4),
    ])
    const report = inspect(1)
    expect(report).toContain("XX1 above ADR ceiling")
    expect(report).toContain("CM1 above ADR ceiling")
    expect(report).toContain("CM8 above ADR ceiling")
    expect(report).toContain("GI1 above ADR ceiling")
  })
})

it("protects ADR-0035 and ADR-0036 cost contracts from unauthorized edits", async () => {
  await history(({ write, commit, inspect }) => {
    write("docs/adr/0035-corner-mark-cost-contract.md", ["# ADR-0035"])
    write("docs/adr/0036-grid-intersection-cost-contract.md", ["# ADR-0036"])
    commit()
    write("docs/adr/0035-corner-mark-cost-contract.md", ["# ADR-0035 changed"])
    write("docs/adr/0036-grid-intersection-cost-contract.md", [
      "# ADR-0036 changed",
    ])
    const report = inspect(1)
    expect(report).toContain(
      "docs/adr/0035-corner-mark-cost-contract.md ADR change requires a separate owner decision",
    )
    expect(report).toContain(
      "docs/adr/0036-grid-intersection-cost-contract.md ADR change requires a separate owner decision",
    )
  })
})

it("requires Quality-change trailers for suffixed vitest/playwright/eslint configs and prettier files", async () => {
  await history(({ write, commit, inspect }) => {
    write("apps/docs/vitest.e2e.config.ts", ["export default {}"])
    write(".prettierrc", ['{ "semi": false }'])
    write(".prettierignore", ["dist/"])
    commit()
    write("apps/docs/vitest.e2e.config.ts", ["export default { test: {} }"])
    write(".prettierrc", ['{ "semi": true }'])
    write(".prettierignore", ["dist/", "build/"])
    const report = inspect(1)
    expect(report).toContain(
      "apps/docs/vitest.e2e.config.ts check definition needs Quality-change",
    )
    expect(report).toContain(
      ".prettierrc check definition needs Quality-change",
    )
    expect(report).toContain(
      ".prettierignore check definition needs Quality-change",
    )
    commit(
      "Quality-change: apps/docs/vitest.e2e.config.ts: adjust e2e config",
      "Quality-change: .prettierrc: format policy update",
      "Quality-change: .prettierignore: ignore build artifacts",
    )
    inspect(0, "HEAD~1")
  })
})

it("strips inherited GIT_* repo env vars in floor.ts and reports failure cause on check.ts exit 2", async () => {
  await withLockTestSandbox(({ makeTempDir }) => {
    const cwd = makeTempDir("quality-env-")
    initTempGitRepo(cwd)
    writeFileSync(join(cwd, "index.ts"), "export const ok = true\n")
    runGit(["add", "."], cwd)
    runGit(
      [
        "-c",
        "user.email=test@example.com",
        "-c",
        "user.name=Test User",
        "commit",
        "-m",
        "initial",
      ],
      cwd,
    )
    const cleanEnv = createCleanGitEnv()
    const pollutedResult = spawnSync(
      process.execPath,
      [join(REPO_ROOT, "scripts/quality/floor.ts"), "HEAD"],
      {
        cwd,
        env: {
          ...cleanEnv,
          GIT_DIR: "/nonexistent",
          GIT_WORK_TREE: "/nonexistent",
        },
        encoding: "utf8",
      },
    )
    expect(pollutedResult.status, pollutedResult.stderr).toBe(0)

    const checkExit2 = spawnSync(
      process.execPath,
      [join(REPO_ROOT, "scripts/quality/check.ts"), "nonexistent-ref"],
      { cwd, env: cleanEnv, encoding: "utf8" },
    )
    expect(checkExit2.status, checkExit2.stderr).toBe(2)
    expect(checkExit2.stderr).toContain("Quality inspection failed.")
    expect(checkExit2.stderr).toMatch(/nonexistent-ref|rev-parse/i)
  })
})
