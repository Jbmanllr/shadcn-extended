import fs from "node:fs"
import path from "node:path"
import { validateManifestCssMirrorSync } from "../../../scripts/lib/invariants/manifest-css-governance.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"

export function checkCssMirrors(
  entries: Parameters<typeof validateManifestCssMirrorSync>[0],
) {
  const indexCss = fs.readFileSync(path.join(ROOT_DIR, "src/index.css"), "utf8")
  const docsCss = fs.readFileSync(
    path.join(ROOT_DIR, "apps/docs/src/app.css"),
    "utf8",
  )
  const errors = [
    ...validateManifestCssMirrorSync(entries, indexCss, {
      indexCssPath: "src/index.css",
    }),
    ...validateManifestCssMirrorSync(entries, docsCss, {
      indexCssPath: "apps/docs/src/app.css",
    }),
  ]
  return { indexCss, docsCss, errors }
}
