import { spawnSync } from "node:child_process"
import path from "node:path"

import { ROOT_DIR } from "./lib/registry-scan.mjs"

const allowFile = path.join(ROOT_DIR, ".deslop-please.allow")
const extraArgs = process.argv.slice(2)

const result = spawnSync(
  "deslop-please",
  ["--allow", allowFile, "--lang", "ts", ...extraArgs],
  {
    cwd: ROOT_DIR,
    stdio: "inherit",
  },
)

if (result.error) {
  if ("code" in result.error && result.error.code === "ENOENT") {
    console.error(
      "error: `deslop-please` is not installed or not on PATH.\n" +
        "Install from upstream git:\n" +
        "  cargo install --git https://github.com/deterministic-machines/deslop-please --locked deslop-please",
    )
    process.exit(1)
  }
  throw result.error
}

process.exit(result.status ?? 1)
