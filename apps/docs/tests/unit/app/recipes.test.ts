import { readFile } from "node:fs/promises"
import { describe, it, expect } from "vitest"

import { recipeSourcePath } from "../../../src/lib/catalog/recipes"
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
    expect(result.source).toBe(
      await readFile("src/recipes/examples/edit-profile.tsx", "utf8"),
    )
    await expect(
      loader({ params: { slug: "missing" } } as never),
    ).rejects.toMatchObject({ init: { status: 404 } })
  })
})

it("publishes copyable profile TSX and only installable dependencies in both addressing modes", async () => {
  const { renderRecipeMarkdown } =
    await import("../../../src/build/recipe-markdown")
  const { profileRecipe } = await import("../../../src/lib/catalog/recipes")
  const { resolveSiteConfig } = await import("../../../src/lib/site-config")
  const source = await readFile("src/recipes/examples/edit-profile.tsx", "utf8")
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
    expect(md).toContain(source)
    expect(md).toContain(
      "[Dialog](https://ui.shadcn.com/docs/components/base/dialog)",
    )
  }
})

it("keeps the stock Checkbox import distinct from the Studio extension and installs both through one item", async () => {
  const { ImportCollector } =
    await import("../../../src/playgrounds/adaptive-builder/adaptive-builder-imports")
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

it("plans the selected package manager and time setup together", async () => {
  const { recipes } = await import("../../../src/lib/catalog/recipes")
  const { recipeInstallation } =
    await import("../../../src/recipes/dependencies")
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
    "npx shadcn@latest add @local/use-adaptive-overlay @local/drawer-keyboard-shell field @local/time-picker",
  )
  expect(setup.prerequisite?.href).toBe(
    "/docs/guides/installation#standalone-shadcn-extendedtime-package",
  )
})

it("publishes recipe metadata, without assigning registry slugs to examples", async () => {
  const { recipes, recipeHref } =
    await import("../../../src/lib/catalog/recipes")
  const { resolveOgSpecForPathname } =
    await import("../../../src/lib/seo/og-image")
  const { routeToCandidateSourcePaths } =
    await import("../../../src/lib/seo/sitemap-robots")
  expect(CATALOG_ITEMS).toHaveLength(80)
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
  const { recipeParts } = await import("../../../src/recipes/dependencies")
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

it("points to local package setup only when an installed picker depends on the preview package", async () => {
  const { recipes } = await import("../../../src/lib/catalog/recipes")
  const { renderRecipeMarkdown } =
    await import("../../../src/build/recipe-markdown")
  const dependent = [
    "opening-time",
    "choose-time",
    "schedule-window",
    "schedule-meeting",
  ]
  for (const recipe of recipes) {
    const markdown = await renderRecipeMarkdown(recipe)
    const setup =
      markdown.split("## Install dependencies")[1]?.split("```bash")[0] ?? ""
    expect(
      setup.includes(
        "/docs/guides/installation#standalone-shadcn-extendedtime-package",
      ),
      recipe.slug,
    ).toBe(dependent.includes(recipe.slug))
  }
})

it("indexes each choice by its own stock control and links the runnable example", async () => {
  const { renderRecipeIndex } =
    await import("../../../src/build/recipe-markdown")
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
    await import("../../../src/build/recipe-markdown")
  const examples = {
    "edit-profile": "drawer-sheet-dialog",
    "archive-project": "alert-drawer-dialog",
    "find-city": "combobox-inline-popup",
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
      await import("../../../src/recipes/dependencies")
    const { renderRecipeMarkdown } =
      await import("../../../src/build/recipe-markdown")
    const { resolveSiteConfig } = await import("../../../src/lib/site-config")
    expect(hasPreviewDemo(slug)).toBe(true)
    expect(config.prerender).toEqual(
      expect.arrayContaining(["/recipes/" + slug, "/preview/" + slug]),
    )
    const { recipe, source } = await loader({ params: { slug } } as never)
    expect(source).toBe(
      await readFile(`src/recipes/navigation/${slug}.tsx`, "utf8"),
    )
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
        ["adaptive", host, "nav-list", "use-adaptive-overlay"]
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
