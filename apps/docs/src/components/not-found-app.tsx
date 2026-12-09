import {
  SiteSearchProvider,
  SiteSearchTrigger,
  useModShortcutLabel,
} from "./site-search"

export function NotFoundApp() {
  const shortcutLabel = useModShortcutLabel("K")

  return (
    <SiteSearchProvider>
      <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-start justify-center px-6 py-16">
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            HTTP 404
          </p>
          <SiteSearchTrigger label="Search site…" />
        </div>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-foreground">
          Page not found
        </h1>
        <p className="mt-3 text-base text-muted-foreground">
          The requested route or registry artifact does not exist on this static
          build. Press{" "}
          <kbd className="rounded border px-1.5 py-0.5 font-mono text-xs">
            {shortcutLabel}
          </kbd>{" "}
          to jump to any component or guide.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href="/"
            className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-[transform,background-color] duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-primary/90"
          >
            Back to Home
          </a>
          <a
            href="/components"
            className="inline-flex h-9 items-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-[transform,background-color,color] duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-accent [@media(hover:hover)_and_(pointer:fine)]:hover:text-accent-foreground"
          >
            Browse Components
          </a>
          <a
            href="/families"
            className="inline-flex h-9 items-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-[transform,background-color,color] duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-accent [@media(hover:hover)_and_(pointer:fine)]:hover:text-accent-foreground"
          >
            Browse Families
          </a>
          <a
            href="/docs"
            className="inline-flex h-9 items-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-[transform,background-color,color] duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-accent [@media(hover:hover)_and_(pointer:fine)]:hover:text-accent-foreground"
          >
            Browse Docs
          </a>
          <a
            href="/playgrounds"
            className="inline-flex h-9 items-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-[transform,background-color,color] duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-accent [@media(hover:hover)_and_(pointer:fine)]:hover:text-accent-foreground"
          >
            Playgrounds
          </a>
        </div>
      </main>
    </SiteSearchProvider>
  )
}
