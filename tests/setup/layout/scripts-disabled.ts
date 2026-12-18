import { serializeManifestCssTree } from "../../../scripts/lib/css-syntax.mjs"

export interface LayoutCssManifest {
  readonly css: unknown
}

export interface ScriptsDisabledSrcDocOptions {
  readonly manifests: readonly LayoutCssManifest[]
  readonly markup: string
  readonly baseCss?: string
  readonly extraCss?: string
  readonly scriptSentinel?: string
}

export function serializeLayoutManifestCss(
  manifests: readonly LayoutCssManifest[],
): string {
  return manifests
    .map((manifest) =>
      serializeManifestCssTree(manifest.css as Record<string, unknown>),
    )
    .join("\n")
}

export function buildScriptsDisabledSrcDoc({
  manifests,
  markup,
  baseCss = "",
  extraCss = "",
  scriptSentinel,
}: ScriptsDisabledSrcDocOptions): string {
  const manifestCss = serializeLayoutManifestCss(manifests)
  const styleBlocks = [baseCss.trim(), manifestCss, extraCss.trim()]
    .filter(Boolean)
    .join("\n")
  const sentinelScript = scriptSentinel
    ? `  <script>window.${scriptSentinel} = true;</script>\n`
    : ""
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
${styleBlocks}
</style>
</head>
<body>
${sentinelScript}${markup}
</body>
</html>`
}

export interface ScriptsDisabledIframeContext {
  readonly iframe: HTMLIFrameElement
  readonly doc: Document
  readonly win: Window & Record<string, unknown>
}

export interface ScriptsDisabledIframeOptions {
  readonly srcDoc: string
  readonly width?: number | string
  readonly height?: number | string
}

export async function withScriptsDisabledIframe<T>(
  options: ScriptsDisabledIframeOptions,
  run: (context: ScriptsDisabledIframeContext) => Promise<T> | T,
): Promise<T> {
  const iframe = document.createElement("iframe")
  iframe.setAttribute("sandbox", "allow-same-origin")
  if (options.width !== undefined) {
    iframe.style.width =
      typeof options.width === "number" ? `${options.width}px` : options.width
  }
  if (options.height !== undefined) {
    iframe.style.height =
      typeof options.height === "number"
        ? `${options.height}px`
        : options.height
  }
  document.body.appendChild(iframe)
  try {
    await new Promise<void>((resolve) => {
      iframe.addEventListener("load", () => resolve(), { once: true })
      iframe.srcdoc = options.srcDoc
    })
    const doc = iframe.contentDocument!
    const win = iframe.contentWindow as Window & Record<string, unknown>
    return await run({ iframe, doc, win })
  } finally {
    iframe.remove()
  }
}
