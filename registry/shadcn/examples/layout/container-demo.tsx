import { Container } from "@/components/ui/shadcn-extended/container"
import { Section } from "@/components/ui/shadcn-extended/section"

export function ContainerDemo() {
  return (
    <div className="flex w-full max-w-2xl flex-col gap-5 p-3">
      {/* Standalone Container with narrow article inside fixed Frame Rails and corner marks */}
      <Container
        rails
        cornerMarks="crosshair"
        className="[--layout-max-width:34rem]"
      >
        <div className="bg-card px-5 py-4">
          <div className="mx-auto max-w-sm">
            <h4 className="text-sm font-medium text-foreground">
              Standalone article with Frame Rails
            </h4>
            <p className="mt-1 text-xs text-muted-foreground">
              Narrowing the inner article leaves the Container&apos;s Frame
              Rails and shared corner marks aligned at the outer frame edges.
            </p>
          </div>
        </div>
      </Container>

      {/* Composed with Section and opt-in dotted spacer band */}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Section rules="bottom">
          <div className="px-4">
            <Container rails className="[--layout-max-width:34rem]">
              <div className="px-5 py-4">
                <h4 className="text-sm font-medium text-foreground">
                  Continuous rails through Section bands
                </h4>
                <p className="mt-1 text-xs text-muted-foreground">
                  Horizontal padding outside Container insets the rails, while
                  vertical padding inside Container keeps them continuous
                  through the band.
                </p>
              </div>
            </Container>
          </div>
        </Section>

        <Section as="div" rules="bottom">
          <div className="px-4">
            <Container rails className="[--layout-max-width:34rem]">
              <div className="pattern-dotted px-5 py-3">
                <p className="text-xs font-medium text-foreground/75">
                  Opt-in <code>pattern-dotted</code> spacer band aligned along
                  the same Frame Rails.
                </p>
              </div>
            </Container>
          </div>
        </Section>

        <Section as="div">
          <div className="px-4">
            <Container
              as="nav"
              aria-label="Container section links"
              rails="start"
              className="[--layout-max-width:34rem]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <span className="text-xs text-muted-foreground">
                  Named <code>as=&quot;nav&quot;</code> host with{" "}
                  <code>rails=&quot;start&quot;</code>
                </span>
                <a
                  href="#container-usage"
                  className="text-xs font-medium text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Jump to usage
                </a>
              </div>
            </Container>
          </div>
        </Section>
      </div>
    </div>
  )
}
