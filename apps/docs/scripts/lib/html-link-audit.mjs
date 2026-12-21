const STATIC_ENDPOINT_PATTERNS = [
  /^\/registry\.json$/,
  /^\/favicon\.svg$/,
  /^\/robots\.txt$/,
  /^\/sitemap\.xml$/,
  /^\/api\/search\.json$/,
  /^\/r\/[a-z0-9_-]+\.json$/i,
  /^\/llms(?:-[a-z0-9_-]+)?\.txt$/i,
  /^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.md$/i,
  /^\/og\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.png$/i,
]

function isKnownStaticEndpointPath(normalizedPath) {
  return STATIC_ENDPOINT_PATTERNS.some((pattern) =>
    pattern.test(normalizedPath),
  )
}

function normalizeRoutePath(rawPath) {
  const collapsed = rawPath.replace(/\/{2,}/g, "/")
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, "") || "/" : collapsed
}

function safeDecodeFragment(raw) {
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

export function auditBuiltHtmlLinks({
  snapshot,
  inspectedPublicRoutes,
  inspectedPreviewRoutes,
  inspected404,
  errors,
}) {
  const htmlInspectionsByRoute = new Map(inspectedPublicRoutes)
  for (const [previewRoute, inspection] of inspectedPreviewRoutes) {
    htmlInspectionsByRoute.set(previewRoute, inspection)
  }

  const auditedSources = [...inspectedPublicRoutes.entries()]
  if (inspected404) {
    auditedSources.push(["/404.html", inspected404])
  }

  for (const [sourceRoute, sourceInspection] of auditedSources) {
    for (const rawHref of sourceInspection.internalLinks) {
      const href = rawHref.trim()
      if (href.length === 0) {
        continue
      }

      if (!href.startsWith("/") && !href.startsWith("#")) {
        errors.push(
          `Route ${sourceRoute} contains relative internal link "${href}" (expected root-relative "/" or "#fragment")`,
        )
        continue
      }

      const hashIdx = href.indexOf("#")
      const beforeHash = hashIdx >= 0 ? href.slice(0, hashIdx) : href
      const rawFragment = hashIdx >= 0 ? href.slice(hashIdx + 1) : null
      const queryIdx = beforeHash.indexOf("?")
      const rawPathname =
        queryIdx >= 0 ? beforeHash.slice(0, queryIdx) : beforeHash

      if (rawPathname === "") {
        if (rawFragment === null || rawFragment.length === 0) {
          errors.push(
            `Route ${sourceRoute} contains empty fragment link "${href}"`,
          )
          continue
        }
        const fragment = safeDecodeFragment(rawFragment)
        if (!sourceInspection.elementIds.has(fragment)) {
          errors.push(
            `Route ${sourceRoute} contains broken same-page anchor "${href}" (missing id="${fragment}")`,
          )
        }
        continue
      }

      const normalizedPath = normalizeRoutePath(rawPathname)
      const targetInspection = htmlInspectionsByRoute.get(normalizedPath)
      if (targetInspection !== undefined) {
        if (rawFragment !== null) {
          if (rawFragment.length === 0) {
            errors.push(
              `Route ${sourceRoute} contains empty fragment link "${href}"`,
            )
            continue
          }
          const fragment = safeDecodeFragment(rawFragment)
          if (!targetInspection.elementIds.has(fragment)) {
            errors.push(
              `Route ${sourceRoute} contains broken cross-page anchor "${href}" (missing id="${fragment}" on ${normalizedPath})`,
            )
          }
        }
        continue
      }

      const relPosix = normalizedPath.slice(1)
      if (
        isKnownStaticEndpointPath(normalizedPath) &&
        snapshot.hasFile(relPosix)
      ) {
        if (rawFragment !== null && rawFragment.length === 0) {
          errors.push(
            `Route ${sourceRoute} contains empty fragment link "${href}"`,
          )
        }
        continue
      }

      errors.push(
        `Route ${sourceRoute} contains broken internal link "${href}" (target "${normalizedPath}" not found in built output)`,
      )
    }
  }
}
