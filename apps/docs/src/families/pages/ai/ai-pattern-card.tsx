import { cn } from "cn"
import type { ReactNode } from "react"

import { Badge } from "@/components/ui/badge"

export interface AiPatternCardProps {
  readonly title: string
  readonly description: string
  readonly badges?: readonly string[] | undefined
  readonly badgesPlacement?: "title" | "below" | undefined
  readonly titleBadge?: ReactNode | undefined
  readonly actions?: ReactNode | undefined
  readonly dataAiElement?: string | undefined
  readonly dataAiWorkbench?: string | undefined
  readonly descriptionClassName?: string | undefined
  readonly headerClassName?: string | undefined
  readonly bodyClassName?: string | undefined
  readonly children: ReactNode
}

export function AiPatternCard({
  title,
  description,
  badges,
  badgesPlacement = "title",
  titleBadge,
  actions,
  dataAiElement,
  dataAiWorkbench,
  descriptionClassName,
  headerClassName,
  bodyClassName,
  children,
}: AiPatternCardProps) {
  return (
    <article
      data-ai-element={dataAiElement}
      data-ai-workbench={dataAiWorkbench}
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs"
    >
      <div
        className={cn(
          "flex flex-wrap items-start justify-between gap-2 border-b border-border p-4",
          headerClassName,
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              {title}
            </h3>
            {titleBadge}
            {badgesPlacement === "title" &&
              badges?.map((badge) => (
                <Badge key={badge} variant="outline" className="font-mono">
                  {badge}
                </Badge>
              ))}
          </div>
          <p
            className={cn(
              "text-xs text-muted-foreground",
              descriptionClassName,
            )}
          >
            {description}
          </p>
          {badgesPlacement === "below" && badges && badges.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-1">
              {badges.map((badge) => (
                <Badge key={badge} variant="outline" className="font-mono">
                  {badge}
                </Badge>
              ))}
            </div>
          )}
        </div>

        {actions}
      </div>

      <div
        className={cn(
          "docs-preview-surface flex min-w-0 flex-1 flex-col gap-4 bg-background/60 p-4 sm:p-5",
          bodyClassName,
        )}
      >
        {children}
      </div>
    </article>
  )
}
