import { readFile } from "node:fs/promises"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter } from "react-router"
import { RootProvider } from "fumadocs-ui/provider/react-router"
import { describe, it, expect, vi } from "vitest"

vi.mock("fumadocs-mdx/macro", () => ({
  defineDocs: () => ({
    toFumadocsSource: () => ({ files: [] }),
  }),
}))

import { extractMdxHeadingAnchors } from "../../../src/build/published-urls"
import { recipeSourcePath } from "../../../src/lib/catalog/recipes"
import { parseCodeFolds } from "../../../src/shared/code-folds"
import config from "../../../react-router.config"
import { CATALOG_ITEMS } from "../../../src/.generated/catalog"
import { hasPreviewDemo } from "../../../src/routes/preview.$demo"

describe("public recipe exports", () => {
  it("prerenders profile instructions and a standalone preview outside the component catalog", async () => {
    expect(config.prerender).toEqual(
      expect.arrayContaining([
        "/recipes",
        "/recipes/edit-profile",
        "/preview/edit-profile",
      ]),
    )
    expect(hasPreviewDemo("edit-profile")).toBe(true)
    expect(CATALOG_ITEMS.some((item) => item.name === "edit-profile")).toBe(
      false,
    )
    const { loader } = await import("../../../src/routes/recipes.$slug")
    const result = await loader({ params: { slug: "edit-profile" } } as never)
    const rawProfileSource = await readFile(
      "src/recipes/examples/edit-profile.tsx",
      "utf8",
    )
    expect(result.source).toBe(parseCodeFolds(rawProfileSource).cleanCode)
    expect(result.source).not.toContain("#fold")
    expect(result.source).not.toContain("#endfold")
    await expect(
      loader({ params: { slug: "missing" } } as never),
    ).rejects.toMatchObject({ init: { status: 404 } })
  })

  it("emits text/markdown alternate links and structured JSON-LD from recipe route meta()", async () => {
    const { meta: recipesIndexMeta } =
      await import("../../../src/routes/recipes.index")
    const { meta: recipeDetailMeta } =
      await import("../../../src/routes/recipes.$slug")
    const { profileRecipe } = await import("../../../src/lib/catalog/recipes")
    const { SITE_CONFIG } = await import("../../../src/lib/site-config")

    const extractTypes = (
      descriptors: readonly Record<string, unknown>[],
    ): string[] =>
      descriptors.flatMap((entry) => {
        if (!("script:ld+json" in entry)) return []
        const schema = entry["script:ld+json"]
        return typeof schema === "object" &&
          schema !== null &&
          "@type" in schema &&
          typeof schema["@type"] === "string"
          ? [schema["@type"]]
          : []
      })

    const indexDescriptors = recipesIndexMeta()
    expect(indexDescriptors).toContainEqual({
      tagName: "link",
      rel: "alternate",
      type: "text/markdown",
      href: `${SITE_CONFIG.siteUrl}/recipes.md`,
    })
    expect(extractTypes(indexDescriptors)).toEqual([
      "CollectionPage",
      "BreadcrumbList",
    ])

    const detailDescriptors = recipeDetailMeta({
      loaderData: {
        recipe: profileRecipe,
        source: "",
        highlightedHtml: "",
      },
    } as never)
    expect(detailDescriptors).toContainEqual({
      tagName: "link",
      rel: "alternate",
      type: "text/markdown",
      href: `${SITE_CONFIG.siteUrl}/recipes/edit-profile.md`,
    })
    expect(extractTypes(detailDescriptors)).toEqual([
      "TechArticle",
      "BreadcrumbList",
    ])
    const breadcrumbSchema = detailDescriptors.find(
      (
        entry,
      ): entry is {
        readonly "script:ld+json": {
          readonly "@type": string
          readonly itemListElement: readonly { readonly name: string }[]
        }
      } =>
        "script:ld+json" in entry &&
        typeof entry["script:ld+json"] === "object" &&
        entry["script:ld+json"] !== null &&
        (entry["script:ld+json"] as { readonly "@type"?: unknown })["@type"] ===
          "BreadcrumbList",
    )?.["script:ld+json"]
    expect(
      breadcrumbSchema?.itemListElement.map((entry) => entry.name),
    ).toEqual(["Home", "Docs", "Guides", "Recipes", profileRecipe.title])

    const notFoundDescriptors = recipeDetailMeta({
      loaderData: undefined,
    } as never)
    expect(
      notFoundDescriptors.some(
        (entry) => "rel" in entry && entry.rel === "alternate",
      ),
    ).toBe(false)
  })
})

it("publishes copyable profile TSX and only installable dependencies in both addressing modes", async () => {
  const { renderRecipeMarkdown } =
    await import("../../../src/build/llms-artifacts")
  const { profileRecipe } = await import("../../../src/lib/catalog/recipes")
  const { resolveSiteConfig } = await import("../../../src/lib/site-config")
  const source = parseCodeFolds(
    await readFile("src/recipes/examples/edit-profile.tsx", "utf8"),
  ).cleanCode
  for (const mode of ["url", "namespace"]) {
    const config = resolveSiteConfig({
      REGISTRY_CLI_ADDRESSING: mode,
      REGISTRY_ORIGIN: "https://registry.example",
    })
    const md = await renderRecipeMarkdown(profileRecipe, config)
    const command = md
      .match(/^pnpm dlx shadcn@latest add (.+)$/m)?.[1]
      ?.split(" ")
    expect(new Set(command)).toEqual(
      new Set([
        "button",
        "field",
        "input",
        "dialog",
        "sheet",
        ...[
          "adaptive",
          "use-adaptive-overlay",
          "use-staged-value",
          "drawer-keyboard-shell",
        ].map((name) =>
          mode === "url"
            ? `https://registry.example/r/${name}.json`
            : `@shadcn-extended/${name}`,
        ),
      ]),
    )
    expect(md).toContain(
      `# ${profileRecipe.title}\n\n${profileRecipe.guideTitle}`,
    )
    expect(md).toContain(source)
    expect(md).toContain(
      "[Dialog](https://ui.shadcn.com/docs/components/base/dialog)",
    )
  }

  await expect(
    renderRecipeMarkdown({
      ...profileRecipe,
      instructions:
        'Unexpanded custom tag leak: <ComponentPreview name="navbar" />',
    }),
  ).rejects.toThrow(/Unexpanded custom MDX tag.*\/recipes\/edit-profile\.md/)
})

it("keeps the stock Checkbox import distinct from the Studio extension and installs both through one item", async () => {
  const { ImportCollector } =
    await import("../../../src/playgrounds/adaptive-builder/codegen/import-collector")
  const imports = new ImportCollector()
  imports.addUi("checkbox", "Checkbox as StockCheckbox")
  imports.addUi("extended-checkbox", "Checkbox")
  expect(imports.format()).toEqual([
    'import { Checkbox as StockCheckbox } from "@/components/ui/checkbox"',
    'import { Checkbox } from "@/components/ui/shadcn-extended/checkbox"',
  ])
  expect(
    imports.installation((slug) => "@local/" + slug, 1).installCommand,
  ).toBe("pnpm dlx shadcn@latest add @local/extended-checkbox")
})

it("recognizes direct, transitive and absent overlay styles from catalog dependencies", async () => {
  const { planInstallation } =
    await import("../../../src/lib/catalog/installation")
  const install = (...names: string[]) =>
    planInstallation(names, (name) => "@local/" + name)
  expect(install("dialog").includesOverlayCss).toBe(false)
  expect(install("adaptive-overlay-css").includesOverlayCss).toBe(true)
  expect(install("alert-drawer").includesOverlayCss).toBe(true)
  expect(
    install("drawer", "alert-drawer", "adaptive-overlay-css").installCommand,
  ).toBe("pnpm dlx shadcn@latest add @local/alert-drawer")
})

it("installs the complete time picker with the selected package manager", async () => {
  const { recipes } = await import("../../../src/lib/catalog/recipes")
  const { recipeInstallation } =
    await import("../../../src/lib/catalog/recipe-dependencies")
  const { resolveSiteConfig } = await import("../../../src/lib/site-config")
  const recipe = recipes.find(({ slug }) => slug === "choose-time")!
  const setup = recipeInstallation(
    recipe,
    "npm",
    resolveSiteConfig({
      REGISTRY_CLI_ADDRESSING: "namespace",
      REGISTRY_DEP_PREFIX: "@local",
    }),
  )
  expect(setup.command).toBe(
    "npx shadcn@latest add @local/use-adaptive-overlay @local/drawer-keyboard-shell @local/time-picker",
  )
  expect(setup).not.toHaveProperty("prerequisite")
})

it("publishes recipe metadata, without assigning registry slugs to examples", async () => {
  const { recipes, recipeHref } =
    await import("../../../src/lib/catalog/recipes")
  const { resolveOgSpecForPathname } =
    await import("../../../src/lib/seo/og-image")
  const { routeToCandidateSourcePaths } =
    await import("../../../src/lib/seo/sitemap-robots")
  expect(CATALOG_ITEMS).toHaveLength(89)
  for (const recipe of recipes) {
    const href = recipeHref(recipe)
    expect(resolveOgSpecForPathname(href)).toMatchObject({
      title: recipe.title,
      description: recipe.description,
    })
    expect(routeToCandidateSourcePaths(href)).toContain(
      `apps/docs/src/recipes/${recipe.directory ?? "examples"}/${recipe.slug}.tsx`,
    )
    expect(CATALOG_ITEMS.some((item) => item.name === recipe.slug)).toBe(false)
  }
})

it("lists every local import of each standalone recipe and resolves it to a real building block", async () => {
  const { preProcessFile } = await import("typescript")
  const { recipes } = await import("../../../src/lib/catalog/recipes")
  const { recipeParts } =
    await import("../../../src/lib/catalog/recipe-dependencies")
  for (const recipe of recipes) {
    const code = await readFile("src/" + recipeSourcePath(recipe), "utf8")
    const parts = recipeParts(recipe)
    const required = preProcessFile(code, true, true).importedFiles.flatMap(
      ({ fileName }) =>
        fileName.startsWith("@/") ? [fileName.split("/").at(-1)] : [],
    )
    expect(parts.map((part) => part.name).sort(), recipe.slug).toEqual(
      [...new Set(required)].sort(),
    )
    expect(new Set(recipe.dependencies).size).toBe(recipe.dependencies.length)
    for (const part of parts) {
      if (part.source === "stock") {
        expect(part.href).toBe(
          "https://ui.shadcn.com/docs/components/base/" + part.name,
        )
        expect(
          await readFile(
            "../../src/components/ui/" + part.name + ".tsx",
            "utf8",
          ),
        ).not.toBe("")
      } else {
        expect(part.href).toMatch(/^\/docs\//)
      }
    }
  }
})

it("indexes each choice by its own stock control and links the runnable example", async () => {
  const { renderRecipeIndex } =
    await import("../../../src/build/llms-artifacts")
  const markdown = renderRecipeIndex("https://recipes.example")
  for (const [heading, slug] of [
    ["Select", "set-priority"],
    ["Combobox", "find-city"],
  ] as const) {
    const section = markdown.split("## " + heading + "\n")[1]?.split("## ")[0]
    expect(section).toContain(
      "(https://recipes.example/recipes/" + slug + ".md)",
    )
  }
})

it("links each supported composition to the same named Studio starting recipe in Markdown", async () => {
  const { recipes } = await import("../../../src/lib/catalog/recipes")
  const { studioPresetNames } = await import("../../../src/lib/studio-presets")
  const { renderRecipeMarkdown } =
    await import("../../../src/build/llms-artifacts")
  const examples = {
    "edit-profile": "drawer-sheet-dialog",
    "archive-project": "alert-drawer-dialog",
    "find-city": "combobox-inline-popup",
    "pick-date": "date-picker",
    "plan-stay": "date-range-picker",
    "schedule-window": "time-range-picker",
    "organize-table": "menu-list-menubar",
    "browse-site": "nav-list-navigation",
    "browse-overflow": "navigation-menu-overflow",
    "browse-ancestors": "breadcrumb-overflow",
  } as const
  for (const [slug, id] of Object.entries(examples)) {
    const markdown = await renderRecipeMarkdown(
      recipes.find((recipe) => recipe.slug === slug)!,
    )
    expect(markdown).toContain(studioPresetNames[id])
    expect(markdown).toContain("/playgrounds/adaptive?preset=" + id + ")")
  }
  for (const recipe of recipes.filter((entry) =>
    ["opening-time", "set-priority"].includes(entry.slug),
  )) {
    const markdown = await renderRecipeMarkdown(recipe)
    expect(markdown).not.toContain("/playgrounds/adaptive?")
    expect(markdown).toContain("```tsx")
  }
})

it.each([
  ["browse-ancestors", "breadcrumb-overflow-list"],
  ["browse-overflow", "navigation-menu-overflow-list"],
])(
  "publishes %s as a copyable, installable recipe with its own preview",
  async (slug, host) => {
    const { loader } = await import("../../../src/routes/recipes.$slug")
    const { recipeInstallation } =
      await import("../../../src/lib/catalog/recipe-dependencies")
    const { renderRecipeMarkdown } =
      await import("../../../src/build/llms-artifacts")
    const { resolveSiteConfig } = await import("../../../src/lib/site-config")
    expect(hasPreviewDemo(slug)).toBe(true)
    expect(config.prerender).toEqual(
      expect.arrayContaining(["/recipes/" + slug, "/preview/" + slug]),
    )
    const { recipe, source } = await loader({ params: { slug } } as never)
    const rawNavSource = await readFile(
      `src/recipes/navigation/${slug}.tsx`,
      "utf8",
    )
    expect(source).toBe(parseCodeFolds(rawNavSource).cleanCode)
    expect(source).not.toContain("#fold")
    expect(await renderRecipeMarkdown(recipe)).toContain(source)
    for (const mode of ["url", "namespace"]) {
      const config = resolveSiteConfig({
        REGISTRY_CLI_ADDRESSING: mode,
        REGISTRY_ORIGIN: "https://registry.example",
      })
      const targets = recipeInstallation(recipe, "pnpm", config)
        .command.split(" ")
        .slice(4)
      expect(targets.sort()).toEqual(
        [host, "nav-list", "use-adaptive-overlay"]
          .sort()
          .map((name) =>
            mode === "url"
              ? "https://registry.example/r/" + name + ".json"
              : "@shadcn-extended/" + name,
          ),
      )
    }
  },
)

describe("upgraded Guide-shaped recipes inside DocsLayout", () => {
  it("renders /recipes/$slug inside DocsLayout + DocsPage with sidebar, matching TOC heading IDs, folded code, Learn links, and walkthrough steps", async () => {
    const {
      default: RecipePage,
      loader,
      RECIPE_TOC,
    } = await import("../../../src/routes/recipes.$slug")
    const loaderData = await loader({
      params: { slug: "edit-profile" },
    } as never)

    expect(loaderData.codeSegments.some((seg) => seg.kind === "fold")).toBe(
      true,
    )
    expect(loaderData.source).not.toContain("#fold")
    expect(loaderData.source).not.toContain("#endfold")

    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ["/recipes/edit-profile"] },
        createElement(
          RootProvider,
          { search: { enabled: false } },
          createElement(RecipePage, {
            loaderData,
            params: { slug: "edit-profile" },
            matches: [] as never,
          }),
        ),
      ),
    )

    expect(html).toContain('id="nd-docs-layout"')
    expect(html).toContain('id="nd-page"')
    expect(html).toContain('id="nd-sidebar"')
    expect(html).toContain('id="nd-toc"')
    expect(html).toMatch(new RegExp(`<h1[^>]*>${loaderData.recipe.title}</h1>`))
    expect(html).toContain(loaderData.recipe.guideTitle)
    expect(html).toContain(loaderData.recipe.guideSubtitle)
    expect(html).toContain('href="/docs"')
    expect(html).toContain('href="/docs/guides"')
    expect(html).toContain('href="/recipes"')
    expect(html).toContain('data-slot="navbar"')
    expect(html).toContain('data-slot="ai-handoff-control"')
    expect(html).toContain('data-slot="component-preview"')
    expect(html).toContain('data-slot="folded-code-block"')
    expect(html).toMatch(
      /<details\b(?![^>]*\bopen\b)[^>]*data-slot="code-fold"/,
    )
    expect(html).toContain("Show imports")
    expect(html).not.toContain("// #fold")
    expect(html).not.toContain("// #endfold")
    expect(html).toContain(
      'href="/playgrounds/adaptive?preset=drawer-sheet-dialog"',
    )
    expect(html).toContain("Copy recipe")
    expect(html).toContain("Install dependencies")

    for (const item of RECIPE_TOC) {
      const id = item.url.slice(1)
      expect(html, `missing <h2 id="${id}"> for TOC entry`).toContain(
        `id="${id}"`,
      )
    }
    for (const assumption of loaderData.recipe.assumes) {
      expect(html).toContain(`href="${assumption.href}"`)
    }
    for (const step of loaderData.recipe.steps) {
      expect(html).toContain(step.title)
    }
  })

  it("wires valid Learn anchors, 3-5 walkthrough steps, and valid code folds for all 18 recipes", async () => {
    const { recipes } = await import("../../../src/lib/catalog/recipes")
    const learnAnchorsByRoute = new Map<string, ReadonlySet<string>>()

    expect(recipes).toHaveLength(18)

    for (const recipe of recipes) {
      expect(recipe.guideTitle.length, recipe.slug).toBeGreaterThan(10)
      expect(recipe.guideSubtitle.length, recipe.slug).toBeGreaterThan(20)
      expect(recipe.assumes.length, recipe.slug).toBeGreaterThanOrEqual(2)
      expect(recipe.steps.length, recipe.slug).toBeGreaterThanOrEqual(3)
      expect(recipe.steps.length, recipe.slug).toBeLessThanOrEqual(5)

      const rawCode = await readFile("src/" + recipeSourcePath(recipe), "utf8")
      const parsed = parseCodeFolds(rawCode)
      expect(parsed.errors, `${recipe.slug} fold syntax`).toEqual([])
      expect(
        parsed.folds.length,
        `${recipe.slug} should fold boilerplate`,
      ).toBeGreaterThanOrEqual(1)
      expect(parsed.cleanCode).not.toContain("#fold")
      expect(parsed.cleanCode).not.toContain("#endfold")

      for (const assumption of recipe.assumes) {
        expect(assumption.href, recipe.slug).toMatch(
          /^\/docs\/learn\/[a-z0-9-]+#[a-z0-9-]+$/,
        )
        const [route, anchor] = assumption.href.split("#") as [string, string]
        let anchors = learnAnchorsByRoute.get(route)
        if (!anchors) {
          const slug = route.slice("/docs/learn/".length)
          const mdx = await readFile(`../../docs/learn/${slug}.mdx`, "utf8")
          anchors = new Set(extractMdxHeadingAnchors(mdx))
          learnAnchorsByRoute.set(route, anchors)
        }
        expect(
          anchors.has(anchor),
          `${recipe.slug}: missing Learn anchor ${assumption.href}`,
        ).toBe(true)
      }
    }
  })
})
