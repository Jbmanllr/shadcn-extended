import { execFile, execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"
import {
  isAlias,
  isMap,
  isScalar,
  isSeq,
  LineCounter,
  parseDocument,
} from "yaml"

import { WEBKIT_TEST_INCLUDES } from "../../../../scripts/lib/webkit-test-includes.mjs"
import { getAssembledRegistryMap } from "../../../setup/registry-test-helpers"
import {
  createCleanGitEnv,
  GIT_REPO_ENV_VARS,
  initTempGitRepo,
  PRE_PUSH_HOOK_PATH,
  REPO_ROOT,
  runGit,
  withLockTestSandbox,
} from "./tooling-test-helpers"

const execFileAsync = promisify(execFile)

describe.concurrent(
  "CI workflows and .githooks/pre-push integration",
  { timeout: 15_000 },
  () => {
    const ciContent = fs.readFileSync(
      path.join(REPO_ROOT, ".github", "workflows", "ci.yml"),
      "utf8",
    )
    const ci = parseDocument(ciContent, { stringKeys: true })
    if (ci.errors.length) throw ci.errors[0]

    function ciScript(job: string, id: string) {
      const steps = ci.getIn(["jobs", job, "steps"])
      if (!isSeq(steps)) throw new Error(`Missing steps for ${job}`)
      const matches = steps.items.filter(
        (step) => isMap(step) && step.get("id") === id,
      )
      expect(matches, `Expected a unique step ${job}.${id}`).toHaveLength(1)
      const [step] = matches
      const run = isMap(step) && step.get("run")
      if (typeof run !== "string" || !run.trim())
        throw new Error(`Missing run script for ${job}.${id}`)
      return run
    }

    type PrePushCall = {
      readonly args: readonly string[]
      readonly gitEnv: Record<string, string | null>
    }

    const execPrePushWithStub = async (options: {
      readonly cwd: string
      readonly stdin: string
      readonly args?: readonly string[]
      readonly envOverrides?: NodeJS.ProcessEnv
      readonly makeTempDir: (prefix: string) => string
    }): Promise<{
      readonly code: number | null
      readonly stderr: string
      readonly calls: readonly PrePushCall[]
    }> => {
      const stubBinDir = options.makeTempDir("pre-push-stub-bin-")
      const stubPnpmPath = path.join(stubBinDir, "pnpm")
      const resultFile = path.join(stubBinDir, "results.jsonl")

      fs.writeFileSync(
        stubPnpmPath,
        [
          `#!${process.execPath}`,
          'const fs = require("node:fs");',
          `const keys = ${JSON.stringify(GIT_REPO_ENV_VARS)};`,
          "const gitEnv = Object.fromEntries(keys.map((key) => [key, process.env[key] ?? null]));",
          `fs.appendFileSync(${JSON.stringify(resultFile)}, JSON.stringify({ args: process.argv.slice(2), gitEnv }) + "\\n", "utf8");`,
        ].join("\n"),
        { mode: 0o755 },
      )

      const { code, stderr } = await new Promise<{
        readonly code: number | null
        readonly stderr: string
      }>((resolve, reject) => {
        const child = spawn(
          "bash",
          [PRE_PUSH_HOOK_PATH, ...(options.args ?? [])],
          {
            cwd: options.cwd,
            env: createCleanGitEnv({
              PATH: `${stubBinDir}${path.delimiter}${process.env.PATH ?? ""}`,
              ...options.envOverrides,
            }),
            stdio: ["pipe", "ignore", "pipe"],
          },
        )
        let capturedStderr = ""
        child.stderr?.on("data", (chunk) => {
          capturedStderr += String(chunk)
        })
        child.once("error", reject)
        child.once("close", (exitCode) => {
          resolve({ code: exitCode, stderr: capturedStderr })
        })
        child.stdin?.end(options.stdin)
      })

      const calls = fs.existsSync(resultFile)
        ? fs
            .readFileSync(resultFile, "utf8")
            .split("\n")
            .filter(Boolean)
            .map((line) => JSON.parse(line) as PrePushCall)
        : []

      return { code, stderr, calls }
    }

    const runPrePushWithStub = async (options: {
      readonly cwd: string
      readonly stdin: string
      readonly args?: readonly string[]
      readonly envOverrides?: NodeJS.ProcessEnv
      readonly makeTempDir: (prefix: string) => string
    }): Promise<readonly PrePushCall[]> => {
      const result = await execPrePushWithStub(options)
      if (result.code !== 0) {
        throw new Error(
          `pre-push exited with code ${String(result.code)}: ${result.stderr}`,
        )
      }
      return result.calls
    }

    it("unsets inherited GIT_* variables and fails open to check:t1 + docs:check:t1 on unresolvable OIDs", async () => {
      await withLockTestSandbox(async ({ makeTempDir }) => {
        const calls = await runPrePushWithStub({
          cwd: REPO_ROOT,
          stdin:
            "refs/heads/test 1111111111111111111111111111111111111111 refs/heads/test 0000000000000000000000000000000000000000\n",
          envOverrides: {
            GIT_DIR: "/tmp/leaked-host/.git/worktrees/subagent",
            GIT_WORK_TREE: "/tmp/leaked-host",
            GIT_COMMON_DIR: "/tmp/leaked-host/.git",
            GIT_INDEX_FILE: "/tmp/leaked-host/.git/index",
            GIT_OBJECT_DIRECTORY: "/tmp/leaked-host/.git/objects",
            GIT_ALTERNATE_OBJECT_DIRECTORIES: "/tmp/leaked-host/.git/alt",
            GIT_PREFIX: "nested/",
          },
          makeTempDir,
        })

        const cleanGitEnv = Object.fromEntries(
          GIT_REPO_ENV_VARS.map((key) => [key, null]),
        )
        expect(calls).toEqual([
          { args: ["check:t1"], gitEnv: cleanGitEnv },
          { args: ["docs:check:t1"], gitEnv: cleanGitEnv },
        ])
      })
    })

    it("gates pnpm docs:check:t1 in .githooks/pre-push by pushed diff, main ref, deletions, tags, force-pushes, and worktrees", async () => {
      await withLockTestSandbox(async ({ makeTempDir }) => {
        const repoDir = makeTempDir("pre-push-repo-")
        initTempGitRepo(repoDir)
        const commitFile = (
          cwd: string,
          relPath: string,
          content: string,
          message: string,
        ): string => {
          const fullPath = path.join(cwd, relPath)
          fs.mkdirSync(path.dirname(fullPath), { recursive: true })
          fs.writeFileSync(fullPath, content, "utf8")
          runGit(["add", relPath], cwd)
          runGit(
            [
              "-c",
              "user.email=test@example.com",
              "-c",
              "user.name=Test User",
              "commit",
              "-m",
              message,
            ],
            cwd,
          )
          return execFileSync("git", ["rev-parse", "HEAD"], {
            cwd,
            encoding: "utf8",
            env: createCleanGitEnv(),
          }).trim()
        }

        const baseSha = commitFile(repoDir, "README.md", "# base\n", "base")
        const zeroSha = "0".repeat(40)

        // 1. Remote deletion only -> skips both gates
        expect(
          await runPrePushWithStub({
            cwd: repoDir,
            stdin: `(delete) ${zeroSha} refs/heads/old ${baseSha}\n`,
            makeTempDir,
          }),
        ).toEqual([])

        // 2. Non-docs feature branch (README.md only) -> check:t1 only
        runGit(["checkout", "-b", "feat/readme"], repoDir)
        const readmeSha = commitFile(
          repoDir,
          "README.md",
          "# updated\n",
          "readme",
        )
        const readmeOnlyCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/feat/readme ${readmeSha} refs/heads/feat/readme ${zeroSha}\n`,
          makeTempDir,
        })
        expect(readmeOnlyCalls.map((call) => call.args)).toEqual([["check:t1"]])

        // 3. Push to refs/heads/main (even markdown-only diff) -> both gates
        const mainPushCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/main ${readmeSha} refs/heads/main ${baseSha}\n`,
          makeTempDir,
        })
        expect(mainPushCalls.map((call) => call.args)).toEqual([
          ["check:t1"],
          ["docs:check:t1"],
        ])

        // 4. Annotated tag pointing at main (empty diff vs main) -> check:t1 only
        runGit(["checkout", "main"], repoDir)
        runGit(
          [
            "-c",
            "user.email=test@example.com",
            "-c",
            "user.name=Test User",
            "tag",
            "-a",
            "v0.1.0",
            baseSha,
            "-m",
            "release tag",
          ],
          repoDir,
        )
        const tagOid = execFileSync("git", ["rev-parse", "v0.1.0"], {
          cwd: repoDir,
          encoding: "utf8",
          env: createCleanGitEnv(),
        }).trim()
        const tagCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/tags/v0.1.0 ${tagOid} refs/tags/v0.1.0 ${zeroSha}\n`,
          makeTempDir,
        })
        expect(tagCalls.map((call) => call.args)).toEqual([["check:t1"]])

        // 5. Docs-affecting branches (apps/docs/, docs/**/*.mdx, tsconfig.json, src/hooks/) -> both gates
        for (const [branch, relPath] of [
          ["feat/docs-app", "apps/docs/src/app.css"],
          ["feat/docs-mdx", "docs/components/dialog.mdx"],
          ["feat/tsconfig", "tsconfig.json"],
          ["feat/stock-hook", "src/hooks/use-highlighted-code.ts"],
        ] as const) {
          runGit(["checkout", "-b", branch, "main"], repoDir)
          const sha = commitFile(repoDir, relPath, "changed\n", branch)
          const calls = await runPrePushWithStub({
            cwd: repoDir,
            stdin: `refs/heads/${branch} ${sha} refs/heads/${branch} ${zeroSha}\n`,
            makeTempDir,
          })
          expect(
            calls.map((call) => call.args),
            `branch ${branch}`,
          ).toEqual([["check:t1"], ["docs:check:t1"]])
        }

        // 6. Mixed push (deletion + checked-out docs-affecting ref) -> must NOT stop at deletion or skip docs
        runGit(["checkout", "feat/docs-app"], repoDir)
        const docsAppSha = execFileSync(
          "git",
          ["rev-parse", "refs/heads/feat/docs-app"],
          { cwd: repoDir, encoding: "utf8", env: createCleanGitEnv() },
        ).trim()
        const mixedCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: [
            `(delete) ${zeroSha} refs/heads/stale ${baseSha}`,
            `refs/heads/feat/docs-app ${docsAppSha} refs/heads/feat/docs-app ${zeroSha}`,
          ].join("\n"),
          makeTempDir,
        })
        expect(mixedCalls.map((call) => call.args)).toEqual([
          ["check:t1"],
          ["docs:check:t1"],
        ])

        // 7. Force-push (non-ancestor remote OID) computes diff from merge-base with main
        runGit(["checkout", "feat/readme"], repoDir)
        const forceNonDocsCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/feat/readme ${readmeSha} refs/heads/feat/readme ${docsAppSha}\n`,
          makeTempDir,
        })
        expect(forceNonDocsCalls.map((call) => call.args)).toEqual([
          ["check:t1"],
        ])
        runGit(["checkout", "feat/docs-app"], repoDir)
        const forceDocsCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/feat/docs-app ${docsAppSha} refs/heads/feat/docs-app ${readmeSha}\n`,
          makeTempDir,
        })
        expect(forceDocsCalls.map((call) => call.args)).toEqual([
          ["check:t1"],
          ["docs:check:t1"],
        ])

        // 8. Linked git worktree with leaked GIT_DIR still resolves worktree history accurately
        const wtDir = path.join(makeTempDir("pre-push-wt-"), "wt")
        runGit(
          ["worktree", "add", "-b", "feat/wt-readme", wtDir, "main"],
          repoDir,
        )
        const wtSha = commitFile(wtDir, "README.md", "# wt\n", "wt readme")
        const wtCalls = await runPrePushWithStub({
          cwd: wtDir,
          stdin: `refs/heads/feat/wt-readme ${wtSha} refs/heads/feat/wt-readme ${zeroSha}\n`,
          envOverrides: {
            GIT_DIR: "/tmp/bogus-leaked-git-dir",
            GIT_WORK_TREE: "/tmp/bogus-leaked-work-tree",
          },
          makeTempDir,
        })
        expect(wtCalls.map((call) => call.args)).toEqual([["check:t1"]])

        // 9. Exact-content renames out of docs-affecting paths still trigger docs:check:t1 (--no-renames -z)
        const multiLinePayload = Array.from(
          { length: 20 },
          (_, index) => `line ${String(index + 1)} payload for rename fidelity`,
        ).join("\n")

        runGit(["checkout", "-b", "feat/rename-mdx", "main"], repoDir)
        const mdxBaseSha = commitFile(
          repoDir,
          "docs/components/foo.mdx",
          `${multiLinePayload}\n`,
          "add component mdx",
        )
        runGit(["mv", "docs/components/foo.mdx", "docs/foo.md"], repoDir)
        runGit(
          [
            "-c",
            "user.email=test@example.com",
            "-c",
            "user.name=Test User",
            "commit",
            "-m",
            "rename mdx to plain md",
          ],
          repoDir,
        )
        const mdxRenameSha = execFileSync("git", ["rev-parse", "HEAD"], {
          cwd: repoDir,
          encoding: "utf8",
          env: createCleanGitEnv(),
        }).trim()
        const renameMdxCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/feat/rename-mdx ${mdxRenameSha} refs/heads/feat/rename-mdx ${mdxBaseSha}\n`,
          makeTempDir,
        })
        expect(renameMdxCalls.map((call) => call.args)).toEqual([
          ["check:t1"],
          ["docs:check:t1"],
        ])

        runGit(["checkout", "-b", "feat/rename-apps-docs", "main"], repoDir)
        const appsBaseSha = commitFile(
          repoDir,
          "apps/docs/public/a.txt",
          `${multiLinePayload}\n`,
          "add apps docs asset",
        )
        runGit(["mv", "-f", "apps/docs/public/a.txt", "README.md"], repoDir)
        runGit(
          [
            "-c",
            "user.email=test@example.com",
            "-c",
            "user.name=Test User",
            "commit",
            "-m",
            "rename apps docs file to README",
          ],
          repoDir,
        )
        const appsRenameSha = execFileSync("git", ["rev-parse", "HEAD"], {
          cwd: repoDir,
          encoding: "utf8",
          env: createCleanGitEnv(),
        }).trim()
        const renameAppsCalls = await runPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/feat/rename-apps-docs ${appsRenameSha} refs/heads/feat/rename-apps-docs ${appsBaseSha}\n`,
          makeTempDir,
        })
        expect(renameAppsCalls.map((call) => call.args)).toEqual([
          ["check:t1"],
          ["docs:check:t1"],
        ])
      })
    })

    it("keeps .githooks/pre-push docs-affecting detection in parity with .github/workflows/ci.yml docs_affected", async () => {
      await withLockTestSandbox(async ({ makeTempDir }) => {
        const rawScript = ciScript("changes", "classify")

        const parityCases: ReadonlyArray<{
          readonly relPath: string
          readonly expectedDocsAffected: boolean
        }> = [
          { relPath: "apps/docs/src/app.css", expectedDocsAffected: true },
          {
            relPath: "docs/components/alert-drawer.mdx",
            expectedDocsAffected: true,
          },
          {
            relPath: "registry/core/lib/responsive-engine.ts",
            expectedDocsAffected: true,
          },
          { relPath: "scripts/build-registry.mjs", expectedDocsAffected: true },
          {
            relPath: "registry/shadcn/ui/pickers/time/time-field.tsx",
            expectedDocsAffected: true,
          },
          {
            relPath: "src/components/ui/dialog.tsx",
            expectedDocsAffected: true,
          },
          { relPath: "src/lib/utils.ts", expectedDocsAffected: true },
          {
            relPath: "src/hooks/use-highlighted-code.ts",
            expectedDocsAffected: true,
          },
          { relPath: "src/index.css", expectedDocsAffected: true },
          { relPath: ".github/workflows/ci.yml", expectedDocsAffected: true },
          { relPath: "registry.json", expectedDocsAffected: true },
          { relPath: "components.json", expectedDocsAffected: true },
          { relPath: "package.json", expectedDocsAffected: true },
          { relPath: "pnpm-lock.yaml", expectedDocsAffected: true },
          { relPath: "pnpm-workspace.yaml", expectedDocsAffected: true },
          { relPath: "tsconfig.json", expectedDocsAffected: true },
          { relPath: ".prettierrc", expectedDocsAffected: true },
          { relPath: ".prettierignore", expectedDocsAffected: true },
          { relPath: "README.md", expectedDocsAffected: false },
          { relPath: "docs/testing.md", expectedDocsAffected: false },
          {
            relPath: "tests/components/pickers/facets/faceted-filter.test.tsx",
            expectedDocsAffected: false,
          },
        ]

        const stubDir = makeTempDir("pre-push-ci-parity-")
        const classifyScriptPath = path.join(stubDir, "classify.sh")
        const harnessScriptPath = path.join(stubDir, "run-parity.sh")
        const outFile = path.join(stubDir, ".gh-output")
        const reportFile = path.join(stubDir, ".report")
        fs.writeFileSync(classifyScriptPath, `${rawScript}\n`, "utf8")

        const shellQuote = (value: string): string =>
          `'${value.replace(/'/g, "'\\''")}'`

        const harnessLines = [
          "set -euo pipefail",
          "git() {",
          '  case "$1" in',
          "    cat-file) return 0 ;;",
          "    merge-base) printf 'base000\\n'; return 0 ;;",
          "    diff)",
          "      printf '%s\\0' \"$STUB_CHANGED_FILE\"",
          "      return 0",
          "      ;;",
          "    *) return 1 ;;",
          "  esac",
          "}",
          "run_case() {",
          '  export EVENT_NAME="pull_request"',
          '  export BASE_SHA="base000"',
          '  export STUB_CHANGED_FILE="$1"',
          `  export GITHUB_OUTPUT=${shellQuote(outFile)}`,
          '  : > "$GITHUB_OUTPUT"',
          `  ( source ${shellQuote(classifyScriptPath)} ) >/dev/null`,
          '  local val=""',
          '  val="$(grep "^docs_affected=" "$GITHUB_OUTPUT" | tail -n 1 | cut -d= -f2-)"',
          `  printf '%s=%s\\n' "$1" "$val" >> ${shellQuote(reportFile)}`,
          "}",
          `: > ${shellQuote(reportFile)}`,
          ...parityCases.map(
            (entry) => `run_case ${shellQuote(entry.relPath)}`,
          ),
        ]
        fs.writeFileSync(
          harnessScriptPath,
          `${harnessLines.join("\n")}\n`,
          "utf8",
        )
        await execFileAsync("bash", [harnessScriptPath], {
          cwd: stubDir,
          encoding: "utf8",
          env: createCleanGitEnv(),
        })

        const ciDocsAffectedByPath = new Map<string, boolean>()
        for (const line of fs
          .readFileSync(reportFile, "utf8")
          .split("\n")
          .filter(Boolean)) {
          const eq = line.lastIndexOf("=")
          if (eq > 0) {
            ciDocsAffectedByPath.set(
              line.slice(0, eq),
              line.slice(eq + 1) === "true",
            )
          }
        }

        const repoDir = makeTempDir("pre-push-parity-repo-")
        initTempGitRepo(repoDir)
        const prePushStubDir = makeTempDir("pre-push-parity-bin-")
        const prePushPnpmStub = path.join(prePushStubDir, "pnpm")
        const prePushLogFile = path.join(prePushStubDir, "pnpm.log")
        const prePushReportFile = path.join(prePushStubDir, "pre-push.report")
        const prePushHarnessPath = path.join(
          prePushStubDir,
          "run-pre-push-parity.sh",
        )

        fs.writeFileSync(
          prePushPnpmStub,
          `#!/bin/sh\nprintf '%s\\n' "$*" >> ${shellQuote(prePushLogFile)}\n`,
          { mode: 0o755 },
        )

        const prePushHarnessLines = [
          "set -euo pipefail",
          "printf 'base\\n' > .gitkeep",
          "git add .gitkeep",
          "git -c user.email=test@example.com -c user.name='Test User' commit -q -m base",
          `export PATH=${shellQuote(prePushStubDir)}:"$PATH"`,
          `: > ${shellQuote(prePushReportFile)}`,
          "run_pre_push_case() {",
          '  local idx="$1" rel_path="$2"',
          '  local branch="feat/parity-${idx}"',
          '  git checkout -q -b "$branch" main',
          '  mkdir -p "$(dirname "$rel_path")"',
          '  printf \'changed %s\\n\' "$idx" > "$rel_path"',
          '  git add "$rel_path"',
          "  git -c user.email=test@example.com -c user.name='Test User' commit -q -m \"touch $rel_path\"",
          '  local sha=""',
          '  sha="$(git rev-parse HEAD)"',
          `  : > ${shellQuote(prePushLogFile)}`,
          `  printf 'refs/heads/%s %s refs/heads/%s 0000000000000000000000000000000000000000\\n' "$branch" "$sha" "$branch" | bash ${shellQuote(PRE_PUSH_HOOK_PATH)} >/dev/null`,
          '  local ran_docs="false"',
          `  if grep -qx 'docs:check:t1' ${shellQuote(prePushLogFile)}; then ran_docs="true"; fi`,
          `  printf '%s=%s\\n' "$rel_path" "$ran_docs" >> ${shellQuote(prePushReportFile)}`,
          "}",
          ...parityCases.map(
            (entry, index) =>
              `run_pre_push_case ${String(index)} ${shellQuote(entry.relPath)}`,
          ),
        ]
        fs.writeFileSync(
          prePushHarnessPath,
          `${prePushHarnessLines.join("\n")}\n`,
          "utf8",
        )
        await execFileAsync("bash", [prePushHarnessPath], {
          cwd: repoDir,
          encoding: "utf8",
          env: createCleanGitEnv(),
        })

        const prePushDocsByPath = new Map<string, boolean>()
        for (const line of fs
          .readFileSync(prePushReportFile, "utf8")
          .split("\n")
          .filter(Boolean)) {
          const eq = line.lastIndexOf("=")
          if (eq > 0) {
            prePushDocsByPath.set(
              line.slice(0, eq),
              line.slice(eq + 1) === "true",
            )
          }
        }

        for (const entry of parityCases) {
          const ciDocsAffected = ciDocsAffectedByPath.get(entry.relPath)
          const prePushRanDocsT1 = prePushDocsByPath.get(entry.relPath)

          expect(
            ciDocsAffected,
            `ci.yml docs_affected for ${entry.relPath}`,
          ).toBe(entry.expectedDocsAffected)
          expect(
            prePushRanDocsT1,
            `.githooks/pre-push docs:check:t1 parity with ci.yml for ${entry.relPath}`,
          ).toBe(ciDocsAffected)
        }
      })
    })

    it("rejects pushing a non-HEAD commit or dirty tracked working tree in .githooks/pre-push while allowing untracked files", async () => {
      await withLockTestSandbox(async ({ makeTempDir }) => {
        const repoDir = makeTempDir("pre-push-head-guard-")
        initTempGitRepo(repoDir)
        const commitFile = (
          relPath: string,
          content: string,
          message: string,
        ): string => {
          const fullPath = path.join(repoDir, relPath)
          fs.mkdirSync(path.dirname(fullPath), { recursive: true })
          fs.writeFileSync(fullPath, content, "utf8")
          runGit(["add", relPath], repoDir)
          runGit(
            [
              "-c",
              "user.email=test@example.com",
              "-c",
              "user.name=Test User",
              "commit",
              "-m",
              message,
            ],
            repoDir,
          )
          return execFileSync("git", ["rev-parse", "HEAD"], {
            cwd: repoDir,
            encoding: "utf8",
            env: createCleanGitEnv(),
          }).trim()
        }

        const zeroSha = "0".repeat(40)
        commitFile("README.md", "# base\n", "base")

        runGit(["checkout", "-b", "feat/docs-app", "main"], repoDir)
        const docsAppSha = commitFile(
          "apps/docs/src/app.css",
          "/* docs */\n",
          "docs app",
        )

        runGit(["checkout", "-b", "feat/readme", "main"], repoDir)
        const readmeSha = commitFile("README.md", "# updated\n", "readme")

        // 1. Pushing another branch's commit while checked out on feat/readme must fail before running pnpm
        const mismatched = await execPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/feat/docs-app ${docsAppSha} refs/heads/feat/docs-app ${zeroSha}\n`,
          makeTempDir,
        })
        expect(mismatched.code).not.toBe(0)
        expect(mismatched.stderr).toMatch(/does not match checked-out HEAD/i)
        expect(mismatched.calls).toEqual([])

        // 2. Pushing mixed commits where one differs from HEAD must also fail
        const mixedMismatch = await execPrePushWithStub({
          cwd: repoDir,
          stdin: [
            `refs/heads/feat/readme ${readmeSha} refs/heads/feat/readme ${zeroSha}`,
            `refs/heads/feat/docs-app ${docsAppSha} refs/heads/feat/docs-app ${zeroSha}`,
          ].join("\n"),
          makeTempDir,
        })
        expect(mixedMismatch.code).not.toBe(0)
        expect(mixedMismatch.stderr).toMatch(/does not match checked-out HEAD/i)
        expect(mixedMismatch.calls).toEqual([])

        // 3. Untracked files alone do not make tracked HEAD dirty
        const untrackedPath = path.join(repoDir, "scratch.tmp")
        fs.writeFileSync(untrackedPath, "untracked\n", "utf8")
        const untrackedRes = await execPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/feat/readme ${readmeSha} refs/heads/feat/readme ${zeroSha}\n`,
          makeTempDir,
        })
        expect(untrackedRes.code).toBe(0)
        expect(untrackedRes.calls.map((call) => call.args)).toEqual([
          ["check:t1"],
        ])
        fs.rmSync(untrackedPath)

        // 4. Dirty tracked working tree must fail before running pnpm
        fs.writeFileSync(
          path.join(repoDir, "README.md"),
          "# uncommitted edit\n",
          "utf8",
        )
        const dirtyRes = await execPrePushWithStub({
          cwd: repoDir,
          stdin: `refs/heads/feat/readme ${readmeSha} refs/heads/feat/readme ${zeroSha}\n`,
          makeTempDir,
        })
        expect(dirtyRes.code).not.toBe(0)
        expect(dirtyRes.stderr).toMatch(/dirty working tree/i)
        expect(dirtyRes.calls).toEqual([])
      })
    })

    it("wires conditional browser-webkit in .github/workflows/ci.yml across navigation, shared/time/datetime pickers, PickerTabs, and workflow_dispatch while excluding FacetedFilter", async () => {
      await withLockTestSandbox(async ({ makeTempDir }) => {
        expect(ciContent).toContain('NODE_VERSION: "22.22.0"')
        expect(ciContent).toContain("browser-webkit:")
        expect(ciContent).toContain(
          "pnpm exec playwright install --with-deps webkit",
        )
        expect(ciContent).toContain("pnpm test:browser:webkit")
        expect(ciContent).toContain("docs_affected")
        expect(ciContent).toContain("registry_tests_needed")
        expect(ciContent).toContain("shared_playgrounds")
        expect(ciContent).toContain("webkit_parity")
        expect(ciContent).toContain("docs-t1:")
        expect(ciContent).toContain("docs-t2:")
        expect(ciContent).toContain("deploy-docs:")

        const cleanupPath = path.join(
          REPO_ROOT,
          ".github",
          "workflows",
          "preview-cleanup.yml",
        )
        const cleanupContent = fs.readFileSync(cleanupPath, "utf8")
        expect(cleanupContent).toContain("preview delete")

        const rawScript = ciScript("changes", "classify")

        const stubDir = makeTempDir("ci-classify-stub-")
        const classifyScriptPath = path.join(stubDir, "classify.sh")
        const harnessScriptPath = path.join(stubDir, "run-cases.sh")
        const outFile = path.join(stubDir, ".gh-output")
        const reportFile = path.join(stubDir, ".report")
        fs.writeFileSync(classifyScriptPath, `${rawScript}\n`, "utf8")

        const registryMap = getAssembledRegistryMap()
        const collectManifestFilePaths = (itemName: string): string[] => {
          const manifest = registryMap.get(itemName) as
            | { readonly files?: ReadonlyArray<{ readonly path?: string }> }
            | undefined
          const paths = (manifest?.files ?? [])
            .map((entry) => entry.path)
            .filter((entry): entry is string => typeof entry === "string")
          expect(
            paths.length,
            `Missing manifest files for ${itemName}`,
          ).toBeGreaterThan(0)
          return paths
        }

        const webkitTriggerItems = [
          "navbar",
          "temporal-segments",
          "calendar-adapter",
          "time-field",
          "date-field",
          "date-picker",
          "date-range-picker",
          "time-picker-base",
          "time-picker",
          "temporal-picker",
          "time-range-picker",
          "date-time-picker",
        ] as const

        const collectedWebkitTestFiles = [
          ...new Set(
            WEBKIT_TEST_INCLUDES.flatMap((pattern) =>
              fs
                .globSync(pattern, { cwd: REPO_ROOT })
                .map((entry) => entry.replaceAll("\\", "/"))
                .filter((entry) =>
                  fs.statSync(path.join(REPO_ROOT, entry)).isFile(),
                ),
            ),
          ),
        ].sort()
        expect(collectedWebkitTestFiles.length).toBeGreaterThan(0)
        expect(collectedWebkitTestFiles).toContain(
          "tests/components/pickers/command-panel-webkit.test.tsx",
        )

        const webkitPaths = new Set([
          "scripts/with-heavy-lock.mjs",
          "scripts/lib/process-group.mjs",
          "scripts/lib/webkit-test-includes.mjs",
          "src/index.css",
          "registry/core/lib/runtime/react-utils.ts",
          "registry/core/lib/responsive-engine.ts",
          "registry/core/lib/overlay/overlay-transfer.ts",
          "registry/core/lib/overlay/adaptive-handle.ts",
          "registry/core/hooks/use-adaptive-overlay.ts",
          "registry/core/hooks/use-drilldown.ts",
          "registry/core/hooks/use-overlay-outside-dismiss.ts",
          "registry/core/hooks/use-responsive-surface.ts",
          "registry/core/providers/responsive-provider.tsx",
          "registry/shadcn/ui/overlays/drawer-keyboard-shell.tsx",
          "registry/shadcn/ui/overlays/alert-drawer.tsx",
          "registry/shadcn/ui/overlays/drilldown.tsx",
          "registry/shadcn/ui/menus/menu-list.tsx",
          "registry/shadcn/ui/pickers/command-panel.tsx",
          "registry/shadcn/ui/pickers/command-panel-core.tsx",
          "registry/shadcn/examples/navigation/navbar-demo.tsx",
          "registry/shadcn/examples/pickers/time/time-picker-demo.tsx",
          "registry/shadcn/examples/pickers/datetime/date-time-picker-demo.tsx",
          "tests/components/navigation/navbar/navbar-layout-scroll.test.tsx",
          "tests/components/navigation/controlled-overflow-measurement.test.tsx",
          "tests/components/navigation/navigation-menu-overflow-measurement.test.tsx",
          "tests/components/navigation/breadcrumb-overflow-measurement.test.tsx",
          "tests/unit/navigation/overflow-measurement.test.ts",
          "scripts/quality/check.ts",
          "tests/components/foundation/overlay/adaptive-overlay-race-matrix-webkit.test.tsx",
          "tests/components/overlays/drawer-keyboard-shell-alert-drawer-webkit.test.tsx",
          "tests/components/pickers/command-panel-webkit.test.tsx",
          "tests/components/pickers/time/time-picker-webkit.test.tsx",
          "tests/components/pickers/time/time-picker-views.test.tsx",
          "tests/components/pickers/datetime/date-time-picker-webkit.test.tsx",
          "registry/core/hooks/navigation/use-scroll-state.ts",
          "registry/core/hooks/navigation/use-nav-indicator.ts",
          "registry/core/hooks/navigation/use-virtual-keyboard.ts",
          "registry/shadcn/ui/layout/corner-marks.tsx",
          "registry/shadcn/ui/layout/grid.tsx",
          "registry/shadcn/examples/layout/corner-marks-demo.tsx",
          "registry/shadcn/styles/patterns.manifest.json",
          "tests/components/layout/corner-marks.test.tsx",
          "tests/unit/layout/corner-marks.test.tsx",
          ...collectedWebkitTestFiles,
          ...webkitTriggerItems.flatMap(collectManifestFilePaths),
        ])

        const cases: ReadonlyArray<{
          readonly id: string
          readonly eventName: string
          readonly changedRelPaths: readonly string[]
        }> = [
          {
            id: "workflow_dispatch",
            eventName: "workflow_dispatch",
            changedRelPaths: ["docs/testing.md"],
          },
          {
            id: "faceted-filter-src-pr",
            eventName: "pull_request",
            changedRelPaths: [
              "registry/shadcn/ui/pickers/facets/faceted-filter.tsx",
            ],
          },
          {
            id: "faceted-filter-test-pr",
            eventName: "pull_request",
            changedRelPaths: [
              "tests/components/pickers/facets/faceted-filter.test.tsx",
            ],
          },
          {
            id: "docs-only-pr",
            eventName: "pull_request",
            changedRelPaths: [
              "docs/adr/0016-static-docs-site-and-multi-style-preview.md",
            ],
          },
          {
            id: "repo-markdown-and-license-pr",
            eventName: "pull_request",
            changedRelPaths: ["docs/testing.md", "README.md", "LICENSE"],
          },
          {
            id: "site-mdx-component-pr",
            eventName: "pull_request",
            changedRelPaths: ["docs/components/alert-drawer.mdx"],
          },
          {
            id: "site-mdx-guide-pr",
            eventName: "pull_request",
            changedRelPaths: ["docs/guides/getting-started.mdx"],
          },
          {
            id: "site-mdx-package-pr",
            eventName: "pull_request",
            changedRelPaths: ["docs/guides/date-and-time.mdx"],
          },
          {
            id: "mixed-site-mdx-and-readme-pr",
            eventName: "pull_request",
            changedRelPaths: ["docs/components/alert-drawer.mdx", "README.md"],
          },
          {
            id: "non-site-mdx-pr",
            eventName: "pull_request",
            changedRelPaths: ["docs/adr/sample.mdx"],
          },
          {
            id: "docs-app-route-pr",
            eventName: "pull_request",
            changedRelPaths: ["apps/docs/src/routes/home.tsx"],
          },
          {
            id: "shared-playground-pr",
            eventName: "pull_request",
            changedRelPaths: [
              "apps/docs/src/playgrounds/navbar-playground.tsx",
            ],
          },
          {
            id: "shared-recipe-navigation-pr",
            eventName: "pull_request",
            changedRelPaths: [
              "apps/docs/src/recipes/navigation/browse-overflow.tsx",
            ],
          },
          {
            id: "shared-recipe-example-pr",
            eventName: "pull_request",
            changedRelPaths: ["apps/docs/src/recipes/examples/browse-site.tsx"],
          },
          {
            id: "stock-ui-pr",
            eventName: "pull_request",
            changedRelPaths: ["src/components/ui/dialog.tsx"],
          },
          {
            id: "stock-hook-pr",
            eventName: "pull_request",
            changedRelPaths: ["src/hooks/use-highlighted-code.ts"],
          },
          {
            id: "root-tsconfig-pr",
            eventName: "pull_request",
            changedRelPaths: ["tsconfig.json"],
          },
          {
            id: "root-prettier-pr",
            eventName: "pull_request",
            changedRelPaths: [".prettierrc"],
          },
          {
            id: "root-prettierignore-pr",
            eventName: "pull_request",
            changedRelPaths: [".prettierignore"],
          },
          {
            id: "time-field-pr",
            eventName: "pull_request",
            changedRelPaths: ["registry/shadcn/ui/pickers/time/time-field.tsx"],
          },
          {
            id: "index-css-pr",
            eventName: "pull_request",
            changedRelPaths: ["src/index.css"],
          },
          ...[...webkitPaths].map((triggerPath) => ({
            id: `webkit:${triggerPath}`,
            eventName: "pull_request",
            changedRelPaths: [triggerPath],
          })),
        ]

        const shellQuote = (value: string): string =>
          `'${value.replace(/'/g, "'\\''")}'`

        // Execute every case in a single bash process using a shell-function `git` stub
        // and subshell sourcing so the verbatim CI classifier runs end-to-end without
        // spawning 60+ Node/bash subprocesses.
        const harnessLines = [
          "set -euo pipefail",
          "git() {",
          '  case "$1" in',
          "    cat-file) return 0 ;;",
          "    merge-base) printf 'base000\\n'; return 0 ;;",
          "    diff)",
          "      local has_no_renames=0 has_name_only=0 has_z=0 arg",
          '      for arg in "$@"; do',
          '        case "$arg" in',
          "          --no-renames) has_no_renames=1 ;;",
          "          --name-only) has_name_only=1 ;;",
          "          -z) has_z=1 ;;",
          "        esac",
          "      done",
          '      if [ "$has_no_renames" -ne 1 ] || [ "$has_name_only" -ne 1 ] || [ "$has_z" -ne 1 ]; then',
          '        echo "CI classifier must invoke git diff with --no-renames --name-only -z" >&2',
          "        return 2",
          "      fi",
          '      if [ -n "$STUB_CHANGED_FILES" ]; then',
          "        local changed_path",
          "        while IFS= read -r changed_path; do",
          '          [ -n "$changed_path" ] && printf \'%s\\0\' "$changed_path"',
          '        done <<< "$STUB_CHANGED_FILES"',
          "      fi",
          "      return 0",
          "      ;;",
          "    *) return 1 ;;",
          "  esac",
          "}",
          "run_case() {",
          '  local case_id="$1"',
          '  export EVENT_NAME="$2"',
          '  export BASE_SHA="base000"',
          '  export STUB_CHANGED_FILES="$3"',
          `  export GITHUB_OUTPUT=${shellQuote(outFile)}`,
          '  : > "$GITHUB_OUTPUT"',
          `  ( source ${shellQuote(classifyScriptPath)} ) >/dev/null`,
          `  printf '__CASE__=%s\\n' "$case_id" >> ${shellQuote(reportFile)}`,
          `  cat "$GITHUB_OUTPUT" >> ${shellQuote(reportFile)}`,
          "}",
          `: > ${shellQuote(reportFile)}`,
          ...cases.map(
            (entry) =>
              `run_case ${shellQuote(entry.id)} ${shellQuote(entry.eventName)} ${shellQuote(`${entry.changedRelPaths.join("\n")}\n`)}`,
          ),
        ]
        fs.writeFileSync(
          harnessScriptPath,
          `${harnessLines.join("\n")}\n`,
          "utf8",
        )

        await execFileAsync("bash", [harnessScriptPath], {
          cwd: stubDir,
          encoding: "utf8",
          env: createCleanGitEnv(),
        })

        const resultsByCase = new Map<string, Record<string, string>>()
        let currentCaseId: string | null = null
        for (const line of fs
          .readFileSync(reportFile, "utf8")
          .split("\n")
          .filter(Boolean)) {
          if (line.startsWith("__CASE__=")) {
            currentCaseId = line.slice("__CASE__=".length)
            resultsByCase.set(currentCaseId, {})
            continue
          }
          if (currentCaseId !== null) {
            const eq = line.indexOf("=")
            const current = resultsByCase.get(currentCaseId)
            if (eq > 0 && current) {
              current[line.slice(0, eq)] = line.slice(eq + 1)
            }
          }
        }

        // 1. workflow_dispatch always enables full pipeline outputs
        expect(resultsByCase.get("workflow_dispatch")).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_or_scripts: "true",
          registry_tests_needed: "true",
          shared_playgrounds: "true",
          webkit_parity: "true",
        })

        // 2. FacetedFilter source & test PRs skip webkit_parity; source triggers docs_affected + registry_tests_needed
        expect(resultsByCase.get("faceted-filter-src-pr")).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_or_scripts: "true",
          registry_tests_needed: "true",
          shared_playgrounds: "false",
          webkit_parity: "false",
        })
        expect(resultsByCase.get("faceted-filter-test-pr")).toMatchObject({
          docs_only: "false",
          docs_affected: "false",
          registry_or_scripts: "false",
          registry_tests_needed: "true",
          shared_playgrounds: "false",
          webkit_parity: "false",
        })

        // 3. Repo/process markdown & LICENSE stay docs_only=true, docs_affected=false, registry_tests_needed=false
        expect(resultsByCase.get("docs-only-pr")).toMatchObject({
          docs_only: "true",
          docs_affected: "false",
          registry_or_scripts: "false",
          registry_tests_needed: "false",
          shared_playgrounds: "false",
          webkit_parity: "false",
        })
        expect(resultsByCase.get("repo-markdown-and-license-pr")).toMatchObject(
          {
            docs_only: "true",
            docs_affected: "false",
            registry_or_scripts: "false",
            registry_tests_needed: "false",
            shared_playgrounds: "false",
            webkit_parity: "false",
          },
        )

        // 4. Site MDX docs and docs app routes classify as docs_affected=true, registry_tests_needed=false
        for (const caseId of [
          "site-mdx-component-pr",
          "site-mdx-guide-pr",
          "site-mdx-package-pr",
          "mixed-site-mdx-and-readme-pr",
          "docs-app-route-pr",
        ]) {
          expect(
            resultsByCase.get(caseId),
            `Expected docs_affected=true, registry_tests_needed=false for ${caseId}`,
          ).toMatchObject({
            docs_only: "false",
            docs_affected: "true",
            registry_or_scripts: "false",
            registry_tests_needed: "false",
            shared_playgrounds: "false",
            webkit_parity: "false",
          })
        }

        // 5. Shared playgrounds trigger docs gates + Chromium/WebKit suites
        expect(resultsByCase.get("shared-playground-pr")).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_or_scripts: "false",
          registry_tests_needed: "false",
          shared_playgrounds: "true",
          webkit_parity: "true",
        })
        for (const caseId of [
          "shared-recipe-navigation-pr",
          "shared-recipe-example-pr",
        ]) {
          expect(resultsByCase.get(caseId), caseId).toMatchObject({
            docs_only: "false",
            docs_affected: "true",
            registry_or_scripts: "false",
            registry_tests_needed: "false",
            shared_playgrounds: "true",
            webkit_parity: "true",
          })
        }

        // 6. Stock UI, stock hooks & TimeField edits trigger full registry + docs gates
        for (const caseId of ["stock-ui-pr", "stock-hook-pr"]) {
          expect(resultsByCase.get(caseId), caseId).toMatchObject({
            docs_only: "false",
            docs_affected: "true",
            registry_or_scripts: "true",
            registry_tests_needed: "true",
            webkit_parity: "false",
          })
        }
        expect(resultsByCase.get("time-field-pr")).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_or_scripts: "true",
          registry_tests_needed: "true",
          webkit_parity: "true",
        })
        expect(resultsByCase.get("index-css-pr")).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_or_scripts: "true",
          registry_tests_needed: "true",
          webkit_parity: "true",
        })

        // Root tsconfig triggers docs_affected=true, registry_tests_needed=true, and webkit_parity=true (vite-aliases reads tsconfig.json)
        expect(
          resultsByCase.get("root-tsconfig-pr"),
          "root-tsconfig-pr",
        ).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_or_scripts: "false",
          registry_tests_needed: "true",
          shared_playgrounds: "false",
          webkit_parity: "true",
        })

        // Root prettier & non-site MDX trigger docs_affected=true and keep registry_tests_needed=true
        for (const caseId of [
          "root-prettier-pr",
          "root-prettierignore-pr",
          "non-site-mdx-pr",
        ]) {
          expect(resultsByCase.get(caseId), caseId).toMatchObject({
            docs_only: "false",
            docs_affected: "true",
            registry_or_scripts: "false",
            registry_tests_needed: "true",
            shared_playgrounds: "false",
            webkit_parity: "false",
          })
        }

        // 4. Every navigation, shared/time/datetime picker, picker lib, PickerTabs, and picker test path triggers webkit_parity
        for (const triggerPath of webkitPaths) {
          expect(
            resultsByCase.get(`webkit:${triggerPath}`),
            `Expected webkit_parity=true for ${triggerPath}`,
          ).toMatchObject({
            docs_only: "false",
            webkit_parity: "true",
          })
        }

        // 5. Real git repo rename regression (--no-renames -z): moving a docs-affecting file to a plain
        // markdown target must never be misclassified as docs_only=true or docs_affected=false.
        const renameRepo = makeTempDir("ci-classify-rename-repo-")
        initTempGitRepo(renameRepo)
        const commitInRepo = (
          relPath: string,
          content: string,
          message: string,
        ): string => {
          const fullPath = path.join(renameRepo, relPath)
          fs.mkdirSync(path.dirname(fullPath), { recursive: true })
          fs.writeFileSync(fullPath, content, "utf8")
          runGit(["add", relPath], renameRepo)
          runGit(
            [
              "-c",
              "user.email=test@example.com",
              "-c",
              "user.name=Test User",
              "commit",
              "-m",
              message,
            ],
            renameRepo,
          )
          return execFileSync("git", ["rev-parse", "HEAD"], {
            cwd: renameRepo,
            encoding: "utf8",
            env: createCleanGitEnv(),
          }).trim()
        }
        const runRealClassify = async (
          baseSha: string,
        ): Promise<Record<string, string>> => {
          const realOut = path.join(stubDir, ".gh-output-real")
          fs.writeFileSync(realOut, "", "utf8")
          await execFileAsync("bash", [classifyScriptPath], {
            cwd: renameRepo,
            encoding: "utf8",
            env: createCleanGitEnv({
              EVENT_NAME: "pull_request",
              BASE_SHA: baseSha,
              GITHUB_OUTPUT: realOut,
            }),
          })
          const parsed: Record<string, string> = {}
          for (const line of fs
            .readFileSync(realOut, "utf8")
            .split("\n")
            .filter(Boolean)) {
            const eq = line.indexOf("=")
            if (eq > 0) {
              parsed[line.slice(0, eq)] = line.slice(eq + 1)
            }
          }
          return parsed
        }

        const renamePayload = Array.from(
          { length: 20 },
          (_, index) => `line ${String(index + 1)} exact rename payload`,
        ).join("\n")

        const mdxBaseSha = commitInRepo(
          "docs/components/foo.mdx",
          `${renamePayload}\n`,
          "add component mdx",
        )
        runGit(["mv", "docs/components/foo.mdx", "docs/foo.md"], renameRepo)
        runGit(
          [
            "-c",
            "user.email=test@example.com",
            "-c",
            "user.name=Test User",
            "commit",
            "-m",
            "rename mdx to plain md",
          ],
          renameRepo,
        )
        expect(await runRealClassify(mdxBaseSha)).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_tests_needed: "false",
        })

        const appsBaseSha = commitInRepo(
          "apps/docs/public/a.txt",
          `${renamePayload}\n`,
          "add apps docs file",
        )
        runGit(["mv", "apps/docs/public/a.txt", "README.md"], renameRepo)
        runGit(
          [
            "-c",
            "user.email=test@example.com",
            "-c",
            "user.name=Test User",
            "commit",
            "-m",
            "rename apps docs file to README",
          ],
          renameRepo,
        )
        expect(await runRealClassify(appsBaseSha)).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_tests_needed: "false",
        })
      })
    })

    it("hardens CI concurrency, loopback deploy guards, PR open checks, preview cleanup errors, and wrangler-action SHA pins", async () => {
      await withLockTestSandbox(async ({ makeTempDir }) => {
        const cleanupPath = path.join(
          REPO_ROOT,
          ".github",
          "workflows",
          "preview-cleanup.yml",
        )
        const cleanupContent = fs.readFileSync(cleanupPath, "utf8")

        // 1. Top-level concurrency must never cancel push runs on main (neon:F1)
        const cancellation = ci.getIn(["concurrency", "cancel-in-progress"])
        expect(cancellation).toBeDefined()
        expect(cancellation).not.toBe(true)
        expect(cancellation).toMatch(
          /^\$\{\{\s*(?:github\.event_name == 'pull_request'|github\.ref != 'refs\/heads\/main')\s*\}\}$/,
        )

        expect(ci.getIn(["jobs", "docs-t2", "outputs", "deployable"])).toBe(
          "${{ steps.site-target.outputs.deployable }}",
        )
        const siteTargetScript = ciScript("docs-t2", "site-target")

        const scriptDir = makeTempDir("ci-site-target-")
        const siteTargetScriptPath = path.join(scriptDir, "site-target.sh")
        fs.writeFileSync(siteTargetScriptPath, `${siteTargetScript}\n`, "utf8")

        const runSiteTarget = async (
          envVars: Record<string, string>,
        ): Promise<Record<string, string>> => {
          const outFile = path.join(
            scriptDir,
            `out-${Math.random().toString(36).slice(2)}`,
          )
          fs.writeFileSync(outFile, "", "utf8")
          await execFileAsync("bash", [siteTargetScriptPath], {
            cwd: scriptDir,
            encoding: "utf8",
            env: createCleanGitEnv({
              EVENT_NAME: "",
              PR_NUMBER: "",
              CF_SUBDOMAIN: "",
              PROD_SITE_URL: "",
              PROD_CLI_ADDRESSING: "",
              GITHUB_OUTPUT: outFile,
              ...envVars,
            }),
          })
          const parsed: Record<string, string> = {}
          for (const line of fs
            .readFileSync(outFile, "utf8")
            .split("\n")
            .filter(Boolean)) {
            const eq = line.indexOf("=")
            if (eq > 0) {
              parsed[line.slice(0, eq)] = line.slice(eq + 1)
            }
          }
          return parsed
        }

        expect(
          await runSiteTarget({
            EVENT_NAME: "pull_request",
            PR_NUMBER: "42",
            CF_SUBDOMAIN: "",
          }),
        ).toMatchObject({
          site_env: "preview",
          site_url: "http://127.0.0.1:8787",
          deployable: "false",
        })
        expect(
          await runSiteTarget({
            EVENT_NAME: "pull_request",
            PR_NUMBER: "42",
            CF_SUBDOMAIN: "shadcn-extended-preview",
          }),
        ).toMatchObject({
          site_env: "preview",
          site_url:
            "https://pr-42-shadcn-extended-docs.shadcn-extended-preview.workers.dev",
          deployable: "true",
        })
        expect(
          await runSiteTarget({
            EVENT_NAME: "push",
            PROD_SITE_URL: "",
          }),
        ).toMatchObject({
          site_env: "production",
          site_url: "https://shadcn-extended.dev",
          deployable: "true",
        })
        for (const nonDeployableProdUrl of [
          "https://127.0.0.1:8787",
          "http://localhost:8787",
          "https://sub.localhost",
          "http://shadcn-extended.dev",
        ]) {
          expect(
            await runSiteTarget({
              EVENT_NAME: "push",
              PROD_SITE_URL: nonDeployableProdUrl,
            }),
            `Expected deployable=false for ${nonDeployableProdUrl}`,
          ).toMatchObject({
            site_env: "production",
            deployable: "false",
          })
        }

        const deployment = ci.getIn(["jobs", "deploy-docs"])
        if (!isMap(deployment) || !deployment.range)
          throw new Error("Missing deploy-docs job")
        const [start, end] = deployment.range
        const deployDocsBlock = ciContent.slice(start, end)
        const checkCfScript = ciScript("deploy-docs", "check-cf")
        const checkCfPath = path.join(scriptDir, "check-cf.sh")
        fs.writeFileSync(checkCfPath, `${checkCfScript}\n`, "utf8")

        const runCheckCf = async (
          envVars: Record<string, string>,
        ): Promise<{ readonly ok: boolean; readonly output: string }> => {
          const outFile = path.join(
            scriptDir,
            `cf-out-${Math.random().toString(36).slice(2)}`,
          )
          fs.writeFileSync(outFile, "", "utf8")
          try {
            await execFileAsync("bash", [checkCfPath], {
              cwd: scriptDir,
              encoding: "utf8",
              env: createCleanGitEnv({
                CF_TOKEN: "",
                CF_ACCOUNT: "",
                DEPLOYABLE: "false",
                SITE_URL: "http://127.0.0.1:8787",
                GITHUB_OUTPUT: outFile,
                ...envVars,
              }),
            })
            return { ok: true, output: fs.readFileSync(outFile, "utf8") }
          } catch {
            return { ok: false, output: fs.readFileSync(outFile, "utf8") }
          }
        }

        expect(
          await runCheckCf({
            CF_TOKEN: "tok",
            CF_ACCOUNT: "acc",
            DEPLOYABLE: "false",
            SITE_URL: "http://127.0.0.1:8787",
          }),
        ).toMatchObject({ ok: false })
        expect(
          await runCheckCf({
            CF_TOKEN: "tok",
            CF_ACCOUNT: "acc",
            DEPLOYABLE: "true",
            SITE_URL: "https://pr-42-shadcn-extended-docs.sub.workers.dev",
          }),
        ).toMatchObject({ ok: true, output: "enabled=true\n" })
        expect(
          await runCheckCf({
            CF_TOKEN: "",
            CF_ACCOUNT: "",
            DEPLOYABLE: "false",
          }),
        ).toMatchObject({ ok: true, output: "enabled=false\n" })

        expect(deployDocsBlock).toContain(
          "needs.docs-t2.outputs.deployable == 'true'",
        )

        // 4. deploy-docs & preview-cleanup share non-cancelling concurrency and recheck PR open state (astra:F12)
        expect(deployDocsBlock).toMatch(
          /concurrency:\n\s+group:[\s\S]*cf-preview-pr-[\s\S]*cf-prod-docs[\s\S]*\n\s+cancel-in-progress:\s*false/,
        )
        expect(ciScript("deploy-docs", "check-pr-open")).toContain("gh pr view")
        expect(deployDocsBlock).toContain(
          "steps.check-pr-open.outputs.open == 'true'",
        )
        expect(cleanupContent).toMatch(
          /concurrency:\n\s+group:\s*cf-preview-pr-\$\{\{\s*github\.event\.pull_request\.number\s*\}\}\n\s+cancel-in-progress:\s*false/,
        )

        // 5. preview-cleanup.yml removes blanket continue-on-error and checks preview existence (astra:F13)
        expect(cleanupContent).not.toContain("continue-on-error: true")
        expect(cleanupContent).toContain("id: check-preview")
        expect(cleanupContent).toContain('if [ "$status" = "200" ]; then')
        expect(cleanupContent).toContain('elif [ "$status" = "404" ]; then')
        expect(cleanupContent).toContain(
          "steps.check-preview.outputs.exists == 'true'",
        )

        // 6. All cloudflare/wrangler-action invocations are pinned to the same 40-hex-char SHA (astra:F15)
        const wranglerActionRe =
          /uses:\s*(cloudflare\/wrangler-action@[^\s#]+)/g
        const ciWranglerRefs = [...ciContent.matchAll(wranglerActionRe)].map(
          (m) => m[1] ?? "",
        )
        const cleanupWranglerRefs = [
          ...cleanupContent.matchAll(wranglerActionRe),
        ].map((m) => m[1] ?? "")
        expect(ciWranglerRefs).toHaveLength(2)
        expect(cleanupWranglerRefs).toHaveLength(1)
        const allWranglerRefs = [...ciWranglerRefs, ...cleanupWranglerRefs]
        for (const ref of allWranglerRefs) {
          expect(
            ref,
            `wrangler-action must be pinned to a full 40-char commit SHA, got ${ref}`,
          ).toMatch(/^cloudflare\/wrangler-action@[0-9a-f]{40}$/)
        }
        expect(new Set(allWranglerRefs).size).toBe(1)
        expect(ciContent).not.toContain("cloudflare/wrangler-action@v")
        expect(cleanupContent).not.toContain("cloudflare/wrangler-action@v")
      })
    })

    it("rejects GitHub Actions secrets context references in job-level and step-level if: conditions across all workflows", () => {
      const SECRETS_CONTEXT_RE = /\bsecrets(?:\.[A-Za-z_][A-Za-z0-9_]*|\s*\[)/
      function findSecretsInWorkflowIfConditions(source: string) {
        const lineCounter = new LineCounter()
        const workflow = parseDocument(source, {
          lineCounter,
          stringKeys: true,
        })
        if (workflow.errors.length) throw workflow.errors[0]

        const violations: { line: number; expression: string }[] = []
        function resolve(node: unknown) {
          if (!isAlias(node)) return node
          const target = node.resolve(workflow)
          if (!target)
            throw new Error(`Unresolved workflow alias *${node.source}`)
          return target
        }

        function checkCondition(node: unknown) {
          const owner = resolve(node)
          if (!isMap(owner)) throw new Error("Expected a workflow job or step")
          const condition = resolve(owner.get("if", true))
          if (condition === undefined) return owner
          if (!isScalar(condition) || !condition.range) {
            throw new Error("Expected a scalar workflow condition")
          }
          if (
            typeof condition.value !== "string" ||
            !SECRETS_CONTEXT_RE.test(condition.value)
          )
            return owner

          // Report physical lines even when YAML folded the expression.
          const [start, end] = condition.range
          const { line } = lineCounter.linePos(start)
          const block =
            condition.type === "BLOCK_FOLDED" ||
            condition.type === "BLOCK_LITERAL"
          const lines = source.slice(start, end).trimEnd().split(/\r?\n/)
          const matches = lines.flatMap((text, index) =>
            (index > 0 || !block) && SECRETS_CONTEXT_RE.test(text)
              ? [{ line: line + index, expression: text.trim() }]
              : [],
          )
          if (lines.length > 1 && matches.length) violations.push(...matches)
          else violations.push({ line, expression: condition.value.trim() })
          return owner
        }

        const jobs = resolve(workflow.get("jobs"))
        if (!isMap(jobs)) throw new Error("Expected a workflow jobs mapping")
        for (const { value } of jobs.items) {
          const job = checkCondition(value)
          const steps = resolve(job.get("steps"))
          if (steps === undefined) continue
          if (!isSeq(steps)) throw new Error("Expected a workflow steps list")
          for (const step of steps.items) checkCondition(step)
        }
        return violations
      }

      // Synthetic negatives: job-level single-line, job-level multiline block, step-level, bracket access
      expect(
        findSecretsInWorkflowIfConditions(
          [
            "jobs:",
            "  deploy:",
            "    if: secrets.CLOUDFLARE_API_TOKEN != ''",
            "    steps:",
            "      - name: Step",
            "        if: secrets['DEPLOY_KEY'] != ''",
          ].join("\n"),
        ),
      ).toHaveLength(2)

      expect(
        findSecretsInWorkflowIfConditions(
          [
            "jobs:",
            "  deploy:",
            "    if: >-",
            "      github.event_name == 'push' &&",
            "      secrets.CLOUDFLARE_API_TOKEN != ''",
            "    steps:",
            "      - if: |",
            "          secrets.FOO != ''",
          ].join("\n"),
        ),
      ).toHaveLength(2)

      expect(
        findSecretsInWorkflowIfConditions(
          [
            "jobs:",
            "  deploy:",
            '    "if": >- # secrets.COMMENT',
            "      success() &&",
            "      secrets.TOKEN != ''",
            "    steps:",
            `      - { "if": "se\\u0063rets['KEY']", run: test }`,
            "      - if: success()",
            "        env: { KEY: '${{ secrets.ALLOWED }}' }",
          ].join("\n"),
        ),
      ).toEqual([
        { line: 5, expression: "secrets.TOKEN != ''" },
        { line: 7, expression: "secrets['KEY']" },
      ])

      expect(
        findSecretsInWorkflowIfConditions(
          [
            "env: { CHECK: &check secrets.ALIASED }",
            "jobs: { deploy: { if: *check } }",
          ].join("\n"),
        ),
      ).toEqual([{ line: 1, expression: "secrets.ALIASED" }])

      expect(() => findSecretsInWorkflowIfConditions("jobs: {")).toThrow()
      expect(() =>
        findSecretsInWorkflowIfConditions(
          "jobs: { deploy: { if: [secrets.KEY] } }",
        ),
      ).toThrow(/condition/)

      // Synthetic positives: env/with secrets, comments, and shell scripts inside run: |
      expect(
        findSecretsInWorkflowIfConditions(
          [
            "jobs:",
            "  deploy:",
            "    # if: secrets.COMMENTED_OUT != ''",
            "    if: github.event_name == 'push' # secrets.TRAILING != ''",
            "    env:",
            "      TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}",
            "    steps:",
            "      - name: Run shell",
            "        run: |",
            "          if: secrets.NOT_A_YAML_IF",
            '          echo "secrets.CLOUDFLARE_API_TOKEN"',
          ].join("\n"),
        ),
      ).toEqual([])

      // Live scan across every workflow file in .github/workflows/
      const workflowsDir = path.join(REPO_ROOT, ".github", "workflows")
      const workflowFiles = fs
        .readdirSync(workflowsDir)
        .filter((name) => /\.(?:yml|yaml)$/i.test(name))
        .sort()
      expect(workflowFiles.length).toBeGreaterThan(0)

      for (const file of workflowFiles) {
        const content = fs.readFileSync(path.join(workflowsDir, file), "utf8")
        expect(
          findSecretsInWorkflowIfConditions(content),
          `Workflow ${file} must not reference secrets.* inside job/step if: conditions`,
        ).toEqual([])
      }
    })
  },
)
