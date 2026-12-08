import fs from "node:fs"
import path from "node:path"

export interface FinalizeStatic404Options {
  readonly buildDirectory: string
}

export interface FinalizeStatic404Result {
  readonly htmlPath: string
  readonly removedTempDir: boolean
  readonly removedSpaFallback: boolean
}

export function stampStatic404Html(html: string): string {
  const htmlTagMatch = /<html\b([^>]*)>/i.exec(html)
  if (!htmlTagMatch) {
    throw new Error(
      "Expected prerendered /404 HTML output to contain an <html> opening tag.",
    )
  }

  const attrs = htmlTagMatch[1] ?? ""
  if (/\bdata-static-404\s*=/i.test(attrs)) {
    return html
  }

  const replacement = `<html${attrs} data-static-404="true">`
  return (
    html.slice(0, htmlTagMatch.index) +
    replacement +
    html.slice(htmlTagMatch.index + htmlTagMatch[0].length)
  )
}

export function finalizeStatic404({
  buildDirectory,
}: FinalizeStatic404Options): FinalizeStatic404Result {
  const clientDir = path.join(buildDirectory, "client")
  const prerendered404Dir = path.join(clientDir, "404")
  const prerendered404Html = path.join(prerendered404Dir, "index.html")
  const target404Html = path.join(clientDir, "404.html")

  if (!fs.existsSync(prerendered404Html)) {
    throw new Error(
      `Missing prerendered 404 route output at ${prerendered404Html}. Ensure "/404" is included in reactRouterConfig.prerender.`,
    )
  }

  const rawHtml = fs.readFileSync(prerendered404Html, "utf8")
  const stampedHtml = stampStatic404Html(rawHtml)
  fs.writeFileSync(target404Html, stampedHtml, "utf8")

  fs.rmSync(prerendered404Dir, { recursive: true, force: true })

  const stray404Data = path.join(clientDir, "404.data")
  if (fs.existsSync(stray404Data)) {
    fs.rmSync(stray404Data, { force: true })
  }

  const spaFallbackHtml = path.join(clientDir, "__spa-fallback.html")
  const removedSpaFallback = fs.existsSync(spaFallbackHtml)
  if (removedSpaFallback) {
    fs.rmSync(spaFallbackHtml, { force: true })
  }

  return {
    htmlPath: target404Html,
    removedTempDir: true,
    removedSpaFallback,
  }
}
