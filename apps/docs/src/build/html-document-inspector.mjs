export const EXCLUDED_PUBLIC_HTML_TOP_DIRS = new Set([
  "assets",
  "r",
  "og",
  "api",
  "preview",
  "404",
])

export function htmlRelPathToRoutePath(relPosix) {
  if (relPosix === "index.html") {
    return "/"
  }
  let raw = null
  if (relPosix.endsWith("/index.html")) {
    raw = relPosix.slice(0, -"/index.html".length)
  } else if (relPosix.endsWith(".html")) {
    raw = relPosix.slice(0, -".html".length)
  }
  if (raw === null) {
    return null
  }
  const collapsed = `/${raw}`.replace(/\/{2,}/g, "/")
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, "") || "/" : collapsed
}

const TAG_ATTR_RE =
  /([a-zA-Z_:][a-zA-Z0-9_:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

// Single-pass HTML token scanner: skips comments and <style> bodies, consumes
// <script> and <title> blocks atomically so inner JS/text never produces false
// tag matches, tracks <head>/<body> boundaries, and visits <meta>/<link> tags.
const HTML_TOKEN_RE =
  /<!--[\s\S]*?-->|<style\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/style\s*>|<script\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/script\s*>|<title\b(?:"[^"]*"|'[^']*'|[^>"'])*>([\s\S]*?)<\/title\s*>|<(\/?)(html|head|body)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>|<(meta|link)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi

function parseTagAttributes(tagContent) {
  const attrs = {}
  for (const match of tagContent.matchAll(TAG_ATTR_RE)) {
    const key = match[1].toLowerCase()
    if (key !== "__proto__" && !Object.hasOwn(attrs, key)) {
      attrs[key] = match[2] ?? match[3] ?? match[4] ?? ""
    }
  }
  return attrs
}

function parseJsonLdType(body) {
  try {
    const parsed = JSON.parse(body)
    return parsed && typeof parsed["@type"] === "string"
      ? parsed["@type"]
      : null
  } catch {
    return null
  }
}

function isAntiFoucBootScript(attrs, body) {
  const hasSrc = Object.hasOwn(attrs, "src")
  const hasAsync = Object.hasOwn(attrs, "async")
  const hasDefer = Object.hasOwn(attrs, "defer")
  const type = (attrs.type ?? "").trim().toLowerCase()
  const isClassicInline =
    !type || type === "text/javascript" || type === "application/javascript"
  return (
    !hasSrc &&
    !hasAsync &&
    !hasDefer &&
    isClassicInline &&
    body.includes("classList.add") &&
    body.includes("colorScheme")
  )
}

export function inspectHtmlDocument(html) {
  let htmlAttrs = {}
  let seenHtmlTag = false
  let inHead = true
  let title = null
  let description = null
  let robots = null
  let canonical = null
  let markdownAlternate = null
  const og = {}
  const metaTags = []
  const linkTags = []
  const jsonLdTypes = new Set()
  const linkedAssetStylesheets = new Set()
  const eagerAssetScriptsSet = new Set()
  let seenHeadStylesheet = false
  let antiFoucPresent = false
  let antiFoucBeforeStylesheets = false

  for (const match of html.matchAll(HTML_TOKEN_RE)) {
    if (match[1] !== undefined) {
      const attrs = parseTagAttributes(match[1])
      const body = match[2] ?? ""
      const src = attrs.src ?? ""
      if (src.startsWith("/assets/") && src.endsWith(".js")) {
        eagerAssetScriptsSet.add(src.slice("/assets/".length))
      }

      if (inHead) {
        const type = (attrs.type ?? "").trim().toLowerCase()
        if (type === "application/ld+json") {
          const schemaType = parseJsonLdType(body)
          if (schemaType !== null) {
            jsonLdTypes.add(schemaType)
          }
        } else if (!antiFoucPresent && isAntiFoucBootScript(attrs, body)) {
          antiFoucPresent = true
          antiFoucBeforeStylesheets = !seenHeadStylesheet
        }
      }
      continue
    }

    if (match[3] !== undefined) {
      if (inHead && title === null) {
        title = match[3].trim()
      }
      continue
    }

    if (match[5] !== undefined) {
      const isClose = match[4] === "/"
      const tagName = match[5].toLowerCase()
      if (tagName === "html") {
        if (!isClose && !seenHtmlTag) {
          seenHtmlTag = true
          htmlAttrs = parseTagAttributes(match[6] ?? "")
        }
      } else if (tagName === "head") {
        inHead = !isClose
      } else if (tagName === "body" && !isClose) {
        inHead = false
      }
      continue
    }

    if (match[7] !== undefined) {
      const tagName = match[7].toLowerCase()
      const attrs = parseTagAttributes(match[8] ?? "")

      if (tagName === "meta") {
        if (inHead) {
          metaTags.push(attrs)
          const name = (attrs.name ?? "").trim().toLowerCase()
          const property = (attrs.property ?? "").trim().toLowerCase()
          if (name === "description" && description === null) {
            description = attrs.content ?? ""
          } else if (name === "robots" && robots === null) {
            robots = attrs.content ?? ""
          }
          if (
            property.startsWith("og:") &&
            property !== "__proto__" &&
            !Object.hasOwn(og, property)
          ) {
            og[property] = attrs.content ?? ""
          }
        }
        continue
      }

      const rel = (attrs.rel ?? "").trim().toLowerCase()
      const href = attrs.href ?? ""

      if (
        rel === "stylesheet" &&
        href.startsWith("/assets/") &&
        href.endsWith(".css")
      ) {
        linkedAssetStylesheets.add(href.slice(1))
      }
      if (
        rel === "modulepreload" &&
        href.startsWith("/assets/") &&
        href.endsWith(".js")
      ) {
        eagerAssetScriptsSet.add(href.slice("/assets/".length))
      }

      if (inHead) {
        linkTags.push(attrs)
        if (rel === "stylesheet") {
          seenHeadStylesheet = true
        } else if (rel === "canonical" && canonical === null) {
          canonical = href
        } else if (
          rel === "alternate" &&
          (attrs.type ?? "").trim().toLowerCase() === "text/markdown" &&
          markdownAlternate === null
        ) {
          markdownAlternate = href
        }
      }
    }
  }

  return {
    htmlAttrs,
    head: {
      title,
      description,
      robots,
      canonical,
      markdownAlternate,
      og,
      metaTags,
      linkTags,
    },
    jsonLdTypes,
    linkedAssetStylesheets,
    eagerAssetScripts: [...eagerAssetScriptsSet],
    antiFouc: {
      present: antiFoucPresent,
      beforeStylesheets: antiFoucBeforeStylesheets,
    },
  }
}
