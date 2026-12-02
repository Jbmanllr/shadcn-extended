import { spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const allowFile = path.join(rootDir, ".deslop-please.allow")
const extraArgs = process.argv.slice(2)

const result = spawnSync(
  "deslop-please",
  ["--allow", allowFile, "--lang", "ts", ...extraArgs],
  {
    cwd: rootDir,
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
