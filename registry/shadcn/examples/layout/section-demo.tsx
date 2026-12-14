import { Section } from "@/components/ui/shadcn-extended/section"

export function SectionDemo() {
  return (
    <div className="w-full max-w-xl overflow-hidden rounded-lg border border-border bg-card">
      <Section>
        <div className="px-6 py-5 text-center">
          <h4 className="text-sm font-medium text-foreground">
            Full-width heading band
          </h4>
          <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
            Centered prose sits directly inside a default Section with no Grid,
            wrapper, or extra spacing.
          </p>
        </div>
      </Section>

      <Section as="div" rules>
        <div className="bg-muted px-6 py-4">
          <p className="text-xs font-medium text-foreground">
            Visual band (<code>as=&quot;div&quot;</code>, <code>rules</code>)
          </p>
          <p className="mt-1 text-xs text-foreground/75">
            Top and bottom rules span the full band width without changing box
            dimensions or adding a landmark.
          </p>
        </div>
      </Section>

      <Section aria-labelledby="section-demo-highlights-heading" rules="bottom">
        <div className="px-6 py-5">
          <h4
            id="section-demo-highlights-heading"
            className="text-sm font-medium text-foreground"
          >
            Section release highlights
          </h4>
          <p className="mt-1 text-xs text-muted-foreground">
            Referencing the visible heading with <code>aria-labelledby</code>{" "}
            exposes this band as a named region while sharing one separator
            edge.
          </p>
        </div>
      </Section>
    </div>
  )
}
