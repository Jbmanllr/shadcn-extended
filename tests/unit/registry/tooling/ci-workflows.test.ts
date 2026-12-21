import { execFile } from "node:child_process"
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
  commitTempFile,
  createCleanGitEnv,
  initTempGitRepo,
  loadCiWorkflow,
  REPO_ROOT,
  runGit,
  shellQuote,
  withLockTestSandbox,
} from "./tooling-test-helpers"

const execFileAsync = promisify(execFile)

describe.concurrent("CI workflows integration", { timeout: 15_000 }, () => {
  const {
    content: ciContent,
    document: ci,
    getStepRunScript: ciScript,
  } = loadCiWorkflow()

  it("wires conditional browser-webkit in .github/workflows/ci.yml across navigation, pickers, stock UI, use-mobile, and workflow_dispatch while excluding Chromium-only facet tests and non-WebKit stock hooks", async () => {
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
        "src/components/ui/dialog.tsx",
        "src/hooks/use-mobile.ts",
        "src/index.css",
        "registry/core/lib/facet-items.ts",
        "registry/core/lib/runtime/react-utils.ts",
        "registry/core/lib/responsive-engine.ts",
        "registry/core/lib/overlay/overlay-transfer.ts",
        "registry/core/lib/overlay/adaptive-handle.ts",
        "registry/core/hooks/use-adaptive-overlay.ts",
        "registry/core/hooks/use-drilldown.ts",
        "registry/core/hooks/use-overlay-outside-dismiss.ts",
        "registry/core/hooks/use-responsive-surface.ts",
        "registry/core/providers/responsive-provider.tsx",
        "registry/shadcn/ui/controls/checkbox.tsx",
        "registry/shadcn/ui/overlays/drawer-keyboard-shell.tsx",
        "registry/shadcn/ui/overlays/alert-drawer.tsx",
        "registry/shadcn/ui/overlays/drilldown.tsx",
        "registry/shadcn/ui/menus/menu-list.tsx",
        "registry/shadcn/ui/pickers/command-panel.tsx",
        "registry/shadcn/ui/pickers/command-panel-core.tsx",
        "registry/shadcn/ui/pickers/facets/faceted-filter.tsx",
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
          changedRelPaths: ["docs/guides/index.mdx"],
        },
        {
          id: "site-mdx-quick-start-pr",
          eventName: "pull_request",
          changedRelPaths: ["docs/quick-start/vite.mdx"],
        },
        {
          id: "site-mdx-learn-pr",
          eventName: "pull_request",
          changedRelPaths: ["docs/learn/date-and-time.mdx"],
        },
        {
          id: "site-mdx-reference-pr",
          eventName: "pull_request",
          changedRelPaths: ["docs/reference/hooks.mdx"],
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
          changedRelPaths: ["apps/docs/src/playgrounds/navbar-playground.tsx"],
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
          id: "stock-mobile-hook-pr",
          eventName: "pull_request",
          changedRelPaths: ["src/hooks/use-mobile.ts"],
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

      // 2. FacetedFilter source triggers webkit_parity (exercised by overlay-session-webkit); Chromium-only facet tests skip webkit_parity
      expect(resultsByCase.get("faceted-filter-src-pr")).toMatchObject({
        docs_only: "false",
        docs_affected: "true",
        registry_or_scripts: "true",
        registry_tests_needed: "true",
        shared_playgrounds: "false",
        webkit_parity: "true",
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
      expect(resultsByCase.get("repo-markdown-and-license-pr")).toMatchObject({
        docs_only: "true",
        docs_affected: "false",
        registry_or_scripts: "false",
        registry_tests_needed: "false",
        shared_playgrounds: "false",
        webkit_parity: "false",
      })

      // 4. Site MDX docs and docs app routes classify as docs_affected=true, registry_tests_needed=false
      for (const caseId of [
        "site-mdx-component-pr",
        "site-mdx-guide-pr",
        "site-mdx-quick-start-pr",
        "site-mdx-learn-pr",
        "site-mdx-reference-pr",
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

      // 6. Stock UI and use-mobile trigger full registry + docs + WebKit gates; non-WebKit stock hooks skip webkit_parity
      for (const caseId of ["stock-ui-pr", "stock-mobile-hook-pr"]) {
        expect(resultsByCase.get(caseId), caseId).toMatchObject({
          docs_only: "false",
          docs_affected: "true",
          registry_or_scripts: "true",
          registry_tests_needed: "true",
          webkit_parity: "true",
        })
      }
      expect(resultsByCase.get("stock-hook-pr"), "stock-hook-pr").toMatchObject(
        {
          docs_only: "false",
          docs_affected: "true",
          registry_or_scripts: "true",
          registry_tests_needed: "true",
          webkit_parity: "false",
        },
      )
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

      const mdxBaseSha = commitTempFile(
        renameRepo,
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

      const appsBaseSha = commitTempFile(
        renameRepo,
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
      const wranglerActionRe = /uses:\s*(cloudflare\/wrangler-action@[^\s#]+)/g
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
})
