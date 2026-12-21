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

const ID_ATTR_HINT_RE = /(?:^|[\s"'/])id\s*=/i
const EXTERNAL_OR_NON_INTERNAL_HREF_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i

const NAMED_HTML_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
}

function decodeHtmlEntities(value) {
  if (!value.includes("&")) {
    return value
  }
  return value.replace(
    /&(amp|lt|gt|quot|apos|#x[0-9a-fA-F]+|#[0-9]+);/g,
    (full, entity) => {
      if (entity[0] === "#") {
        const codePoint =
          entity[1] === "x" || entity[1] === "X"
            ? Number.parseInt(entity.slice(2), 16)
            : Number.parseInt(entity.slice(1), 10)
        return Number.isFinite(codePoint) &&
          codePoint >= 0 &&
          codePoint <= 0x10ffff
          ? String.fromCodePoint(codePoint)
          : full
      }
      return Object.hasOwn(NAMED_HTML_ENTITIES, entity)
        ? NAMED_HTML_ENTITIES[entity]
        : full
    },
  )
}

function recordElementId(attrs, elementIds) {
  if (Object.hasOwn(attrs, "id")) {
    const id = decodeHtmlEntities(attrs.id)
    if (id.trim().length > 0) {
      elementIds.add(id)
    }
  }
}

// Single-pass HTML token scanner: skips comments, <style>, and <textarea>
// bodies, consumes <script> and <title> blocks atomically so inner JS/text
// never produces false tag matches, tracks nested <template> depth and
// <head>/<body> boundaries, and extracts head metadata, internal <a href>
// targets, and element id attributes.
const HTML_TOKEN_RE =
  /<!--[\s\S]*?-->|<style\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/style\s*>|<textarea\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/textarea\s*>|<script\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/script\s*>|<title\b(?:"[^"]*"|'[^']*'|[^>"'])*>([\s\S]*?)<\/title\s*>|<\/(html|head|body|template)\s*>|<([a-zA-Z][a-zA-Z0-9:-]*)(?=[\s/>])((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi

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
  let templateDepth = 0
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
  const internalLinksSet = new Set()
  const elementIds = new Set()
  let seenHeadStylesheet = false
  let antiFoucPresent = false
  let antiFoucBeforeStylesheets = false

  for (const match of html.matchAll(HTML_TOKEN_RE)) {
    if (match[1] !== undefined) {
      if (templateDepth > 0) {
        continue
      }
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
      if (templateDepth === 0 && inHead && title === null) {
        title = match[3].trim()
      }
      continue
    }

    if (match[4] !== undefined) {
      const closeTag = match[4].toLowerCase()
      if (closeTag === "template") {
        if (templateDepth > 0) {
          templateDepth -= 1
        }
        continue
      }
      if (templateDepth > 0) {
        continue
      }
      if (closeTag === "head") {
        inHead = false
      }
      continue
    }

    if (match[5] !== undefined) {
      const tagName = match[5].toLowerCase()
      const rawAttrs = match[6] ?? ""

      if (tagName === "template") {
        templateDepth += 1
        continue
      }
      if (templateDepth > 0) {
        continue
      }

      if (tagName === "html" || tagName === "head" || tagName === "body") {
        const attrs = rawAttrs ? parseTagAttributes(rawAttrs) : {}
        recordElementId(attrs, elementIds)
        if (tagName === "html") {
          if (!seenHtmlTag) {
            seenHtmlTag = true
            htmlAttrs = attrs
          }
        } else if (tagName === "head") {
          inHead = true
        } else {
          inHead = false
        }
        continue
      }

      if (tagName === "meta" || tagName === "link") {
        const attrs = parseTagAttributes(rawAttrs)
        recordElementId(attrs, elementIds)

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
            if (property.startsWith("og:") && !Object.hasOwn(og, property)) {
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
        continue
      }

      if (tagName === "a") {
        const attrs = parseTagAttributes(rawAttrs)
        recordElementId(attrs, elementIds)
        if (Object.hasOwn(attrs, "href")) {
          const href = decodeHtmlEntities(attrs.href).trim()
          if (href.length > 0 && !EXTERNAL_OR_NON_INTERNAL_HREF_RE.test(href)) {
            internalLinksSet.add(href)
          }
        }
        continue
      }

      if (rawAttrs && ID_ATTR_HINT_RE.test(rawAttrs)) {
        const attrs = parseTagAttributes(rawAttrs)
        recordElementId(attrs, elementIds)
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
    internalLinks: [...internalLinksSet],
    elementIds,
  }
}
