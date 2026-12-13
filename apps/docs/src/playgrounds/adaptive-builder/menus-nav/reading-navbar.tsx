import { useRef, useState } from "react"
import { LayersIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Navbar,
  NavbarBrand,
  NavbarContent,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
} from "@/components/ui/shadcn-extended/navbar"
import { PREVIEW_CHAPTERS, PreviewChapterCards } from "./reading-chapters"

export function NavbarMiniPreview() {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<"sticky" | "floating" | "hide-on-scroll">(
    "hide-on-scroll",
  )
  const [activeChapter, setActiveChapter] = useState("overview")

  return (
    <div className="flex w-full max-w-xl flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          Scroll inside preview ({mode})
        </span>
        <div
          role="group"
          aria-label="Navbar preview mode"
          className="flex items-center gap-1"
        >
          {(["sticky", "floating", "hide-on-scroll"] as const).map((item) => (
            <Button
              key={item}
              type="button"
              size="xs"
              variant={mode === item ? "default" : "outline"}
              onClick={() => setMode(item)}
            >
              {item}
            </Button>
          ))}
        </div>
      </div>
      <div
        ref={scrollRef}
        role="region"
        tabIndex={0}
        aria-label="Scrollable studio navigation preview"
        className="relative h-56 w-full overflow-y-auto rounded-xl border border-border bg-card"
      >
        <NavbarProvider
          container={scrollRef}
          edge="top"
          behavior={mode === "hide-on-scroll" ? "retractable" : "pinned"}
          chrome={mode === "floating" ? "pill" : "full"}
          preset="glass"
          landmark="none"
        >
          <NavbarLayout>
            <Navbar aria-label="Adaptive studio preview navbar">
              <NavbarContent>
                <NavbarBrand>
                  <LayersIcon aria-hidden="true" className="size-4" />
                  <NavbarLabel>shadcn-extended</NavbarLabel>
                </NavbarBrand>
                <NavbarNav aria-label="Studio navbar sections">
                  <NavbarList>
                    {PREVIEW_CHAPTERS.slice(0, 3).map((ch) => (
                      <NavbarItem key={ch.id}>
                        <NavbarLink
                          active={activeChapter === ch.id}
                          href={`#studio-${ch.id}`}
                          onClick={(event) => {
                            event.preventDefault()
                            setActiveChapter(ch.id)
                          }}
                        >
                          <NavbarLabel>{ch.id}</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                    ))}
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <PreviewChapterCards />
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      </div>
    </div>
  )
}
