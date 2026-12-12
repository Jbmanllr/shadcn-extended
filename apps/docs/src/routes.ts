import { index, route, type RouteConfig } from "@react-router/dev/routes"

export default [
  index("routes/home.tsx"),
  route("components", "routes/components.tsx"),
  route("recipes", "routes/recipes.index.tsx"),
  route("recipes/:slug", "routes/recipes.$slug.tsx"),
  route("families", "routes/families.index.tsx"),
  route("families/:family", "routes/families.$family.tsx"),
  route("docs", "routes/docs.tsx", { id: "routes/docs-index" }),
  route("docs/*", "routes/docs.tsx"),
  route("playgrounds", "routes/playgrounds.index.tsx"),
  route("playgrounds/:slug", "routes/playgrounds.$slug.tsx"),
  route("preview/:demo", "routes/preview.$demo.tsx"),
  route("api/search.json", "routes/search.ts"),
  route("404", "routes/404.tsx"),
] satisfies RouteConfig
