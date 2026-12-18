import { execFile, execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"

import {
  commitTempFile,
  createCleanGitEnv,
  GIT_REPO_ENV_VARS,
  initTempGitRepo,
  loadCiWorkflow,
  PRE_PUSH_HOOK_PATH,
  REPO_ROOT,
  runGit,
  shellQuote,
  withLockTestSandbox,
} from "./tooling-test-helpers"

const execFileAsync = promisify(execFile)

describe.concurrent(
  ".githooks/pre-push integration",
  { timeout: 15_000 },
  () => {
    const { getStepRunScript: ciScript } = loadCiWorkflow()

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

        const baseSha = commitTempFile(repoDir, "README.md", "# base\n", "base")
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
        const readmeSha = commitTempFile(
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
          const sha = commitTempFile(repoDir, relPath, "changed\n", branch)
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
        const wtSha = commitTempFile(wtDir, "README.md", "# wt\n", "wt readme")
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
        const mdxBaseSha = commitTempFile(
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
        const appsBaseSha = commitTempFile(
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

        const zeroSha = "0".repeat(40)
        commitTempFile(repoDir, "README.md", "# base\n", "base")

        runGit(["checkout", "-b", "feat/docs-app", "main"], repoDir)
        const docsAppSha = commitTempFile(
          repoDir,
          "apps/docs/src/app.css",
          "/* docs */\n",
          "docs app",
        )

        runGit(["checkout", "-b", "feat/readme", "main"], repoDir)
        const readmeSha = commitTempFile(
          repoDir,
          "README.md",
          "# updated\n",
          "readme",
        )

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
  },
)
