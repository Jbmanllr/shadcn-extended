import fs from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"

import { withTempDir } from "../../setup/registry-test-helpers"
import {
  extractMdxHeadingsAndLinks,
  mdxFilePathToDocRoute,
  validateMdxLinks,
} from "./docs/mdx-links"
import { validateSiteMdxTree } from "./docs/registry-docs-helpers"

const PUBLIC_UI_SLUGS = new Set([
  "alert-drawer",
  "command-panel",
  "drawer-keyboard-shell",
])
const DEMO_SLUGS = new Set(["alert-drawer-demo", "command-panel-demo"])

describe("MDX internal link and heading-anchor validation", () => {
  it("extracts Fumadocs/github-slugger heading slugs (including inline code, punctuation, duplicates, and [#custom-id]) while ignoring links inside code", () => {
    const sample = `---
title: Example
description: Heading and link extraction fixture.
---

## Stock Overlays (\`useAdaptiveOverlay\`)

## Global Config & \`<ResponsiveProvider>\`

### 2. Share One Server Component Across \`<Adaptive>\` Branches

## Usage

## Usage

## Legacy Section [#custom-section-id]

See [Valid Same](#stock-overlays-useadaptiveoverlay) and [Custom](#custom-section-id) and [Duplicate](#usage-1).

Inline code \`[Ignored Inline](/does-not-exist#bad)\` is ignored.

\`\`\`mdx
[Ignored Fence](/does-not-exist#bad-fence)
## Heading Inside Fence
\`\`\`

~~~markdown
[Ignored Tilde Fence](/also-missing#bad-tilde)
~~~

<Aside title="Deep dive">
Inside aside: [Aside Link](/docs/guides/hooks#use-staged-value).
</Aside>
`
    const extracted = extractMdxHeadingsAndLinks(sample)

    expect([...extracted.headingSlugs]).toEqual([
      "stock-overlays-useadaptiveoverlay",
      "global-config--responsiveprovider",
      "2-share-one-server-component-across-adaptive-branches",
      "usage",
      "usage-1",
      "custom-section-id",
    ])
    expect(extracted.links.map((entry) => entry.url)).toEqual([
      "#stock-overlays-useadaptiveoverlay",
      "#custom-section-id",
      "#usage-1",
      "/docs/guides/hooks#use-staged-value",
    ])
    expect(extracted.links[0]?.line).toBe(18)
    expect(extracted.links[3]?.line).toBe(32)
  })

  it("throws clearly on malformed MDX JSX instead of falling back to plain Markdown", () => {
    const malformed = `---
title: Broken JSX
description: Unclosed tag fixture.
---

## Overview

<Aside title="Broken">
See [Broken](/docs/does-not-exist)
`

    expect(() => extractMdxHeadingsAndLinks(malformed)).toThrow(
      /closing tag|unexpected end of file|aside/i,
    )
  })

  it("maps docs MDX paths to canonical /docs routes including overview and future sections", () => {
    expect(mdxFilePathToDocRoute("docs/index.mdx")).toBe("/docs")
    expect(mdxFilePathToDocRoute("docs/guides/hooks.mdx")).toBe(
      "/docs/guides/hooks",
    )
    expect(mdxFilePathToDocRoute("docs/components/alert-drawer.mdx")).toBe(
      "/docs/components/alert-drawer",
    )
    expect(mdxFilePathToDocRoute("docs/quick-start/react-vite.mdx")).toBe(
      "/docs/quick-start/react-vite",
    )
    expect(mdxFilePathToDocRoute("docs/learn/index.mdx")).toBe("/docs/learn")
    expect(mdxFilePathToDocRoute("docs/reference/hooks.mdx")).toBe(
      "/docs/reference/hooks",
    )
  })

  it("rejects broken internal routes, broken same-page anchors, broken cross-page anchors, empty fragments, and relative links while allowing valid routes, static endpoints, and heading aliases", () => {
    const docs = [
      {
        filePath: "docs/index.mdx",
        route: "/docs",
        content: `---
title: Documentation
description: Docs overview.
---

## Start Here

- [Good Guide](/docs/guides/hooks#use-staged-value)
- [Good Alias](/docs/guides/hooks#legacy-staged-hook)
- [Good Same](#start-here)
- [Good Query](/playgrounds/adaptive?preset=drawer-sheet-dialog)
- [Good Recipe](/recipes/edit-profile)
- [Good Endpoint](/r/alert-drawer.json)
- [Good LLMs](/llms.txt)
- [Good Markdown](/docs/guides/hooks.md)
- [External](https://base-ui.com/missing#whatever)
- [Mail](mailto:docs@example.com)
- [Broken Route](/docs/guides/nonexistent)
- [Broken Overview Anchor](#missing-overview-anchor)
- [Broken Cross Anchor](/docs/guides/hooks#nonexistent-hook)
- [Empty Fragment](/docs/guides/hooks#)
- [Relative Link](guides/hooks)
- [Good Ref][good-ref]
- [Broken Ref][broken-ref]
- ![Ignored Image](/images/not-a-route.png)

[good-ref]: /docs/guides/hooks#use-staged-value
[broken-ref]: /docs/guides/hooks#missing-ref-anchor
`,
      },
      {
        filePath: "docs/guides/hooks.mdx",
        route: "/docs/guides/hooks",
        content: `---
title: Hooks
description: Hook reference.
---

## \`use-staged-value\`

See [Overview](/docs#start-here) and [Broken Overview Section](/docs#missing-section).
`,
      },
    ]

    const errors = validateMdxLinks({
      docs,
      validRoutes: new Set([
        "/",
        "/components",
        "/docs",
        "/docs/guides/hooks",
        "/recipes",
        "/recipes/edit-profile",
        "/playgrounds",
        "/playgrounds/adaptive",
      ]),
      validStaticEndpoints: new Set([
        "/r/alert-drawer.json",
        "/llms.txt",
        "/llms-full.txt",
        "/docs.md",
        "/docs/guides/hooks.md",
      ]),
      headingAliases: new Map([
        ["/docs/guides/hooks", new Set(["legacy-staged-hook"])],
      ]),
    })

    expect(errors).toHaveLength(7)
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /docs\/index\.mdx:\d+:.*Broken internal link "\/docs\/guides\/nonexistent"/,
        ),
        expect.stringMatching(
          /docs\/index\.mdx:\d+:.*Broken same-page anchor "#missing-overview-anchor"/,
        ),
        expect.stringMatching(
          /docs\/index\.mdx:\d+:.*Broken anchor in internal link "\/docs\/guides\/hooks#nonexistent-hook"/,
        ),
        expect.stringMatching(
          /docs\/index\.mdx:\d+:.*Empty fragment.*\/docs\/guides\/hooks#/,
        ),
        expect.stringMatching(
          /docs\/index\.mdx:\d+:.*Relative internal link "guides\/hooks"/,
        ),
        expect.stringMatching(
          /docs\/index\.mdx:\d+:.*Broken anchor in internal link "\/docs\/guides\/hooks#missing-ref-anchor"/,
        ),
        expect.stringMatching(
          /docs\/guides\/hooks\.mdx:\d+:.*Broken anchor in internal link "\/docs#missing-section"/,
        ),
      ]),
    )
  })

  it("validates docs/index.mdx and future docs/{quick-start,learn,reference}/*.mdx through validateSiteMdxTree with single-read file access", () => {
    withTempDir("shadcn-extended-mdx-links-tree-", (tmpRoot) => {
      const write = (rel: string, content: string) => {
        const abs = path.join(tmpRoot, rel)
        fs.mkdirSync(path.dirname(abs), { recursive: true })
        fs.writeFileSync(abs, content, "utf8")
      }

      write(
        "docs/index.mdx",
        `---
title: Documentation
description: Site documentation overview.
---

## Overview

Start with [Quick Start](/docs/quick-start/vite#install), [Learn](/docs/learn/concepts#surface), and [Reference](/docs/reference/hooks#use-staged-value).
`,
      )
      write(
        "docs/quick-start/vite.mdx",
        `---
title: Vite Quick Start
description: Set up with Vite.
---

## Install

Back to [Docs](/docs#overview) or [Alert Drawer](/docs/components/alert-drawer#installation).
`,
      )
      write(
        "docs/learn/concepts.mdx",
        `---
title: Core Concepts
description: Learn adaptive surfaces.
---

## Surface

Jump to [Same](#surface).
`,
      )
      write(
        "docs/reference/hooks.mdx",
        `---
title: Hooks Reference
description: Hook contracts.
---

## \`use-staged-value\`

See [Learn](/docs/learn/concepts#surface).
`,
      )
      write(
        "docs/components/alert-drawer.mdx",
        `---
title: Alert Drawer
description: Non-dismissible confirmation Drawer surface.
component: alert-drawer
related:
  - command-panel
  - drawer-keyboard-shell
---

## Installation

<InstallTabs name="alert-drawer" />

## Related

<RelatedComponents />
`,
      )

      const readSpy = vi.spyOn(fs, "readFileSync")
      try {
        const passErrors = validateSiteMdxTree(
          tmpRoot,
          PUBLIC_UI_SLUGS,
          DEMO_SLUGS,
        )
        expect(passErrors).toEqual([])
        const mdxReads = readSpy.mock.calls.filter(([filePath]) =>
          String(filePath).endsWith(".mdx"),
        )
        expect(mdxReads).toHaveLength(5)
      } finally {
        readSpy.mockRestore()
      }

      // Now break an anchor in docs/index.mdx, a route in docs/index.mdx, and a same-page anchor in docs/components/alert-drawer.mdx
      write(
        "docs/index.mdx",
        `---
title: Documentation
description: Site documentation overview.
---

## Overview

Broken [Quick Start](/docs/quick-start/vite#missing-heading) and [Missing Page](/docs/learn/ghost).
`,
      )
      write(
        "docs/components/alert-drawer.mdx",
        `---
title: Alert Drawer
description: Non-dismissible confirmation Drawer surface.
component: alert-drawer
related:
  - command-panel
  - drawer-keyboard-shell
---

## Installation

See [Missing Local](#does-not-exist).

<InstallTabs name="alert-drawer" />

## Related

<RelatedComponents />
`,
      )

      const failErrors = validateSiteMdxTree(
        tmpRoot,
        PUBLIC_UI_SLUGS,
        DEMO_SLUGS,
      )
      expect(failErrors).toHaveLength(3)
      expect(failErrors).toEqual(
        expect.arrayContaining([
          expect.stringMatching(
            /docs\/index\.mdx:\d+:.*\/docs\/quick-start\/vite#missing-heading/,
          ),
          expect.stringMatching(/docs\/index\.mdx:\d+:.*\/docs\/learn\/ghost/),
          expect.stringMatching(
            /docs\/components\/alert-drawer\.mdx:\d+:.*#does-not-exist/,
          ),
        ]),
      )
    })
  })
})
