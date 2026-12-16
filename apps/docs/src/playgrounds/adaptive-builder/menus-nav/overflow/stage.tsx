import { memo, type CSSProperties } from "react"
import { useNavigationMenuOverflow } from "@/components/ui/shadcn-extended/navigation-menu-overflow-list"
import {
  BrowseAncestors,
  ProjectTrail,
} from "../../../../recipes/navigation/browse-ancestors"
import {
  BrowseOverflow,
  SiteMenu,
} from "../../../../recipes/navigation/browse-overflow"
import type { Breakpoint } from "@/lib/responsive-config"
import type {
  ResolvedStudioOverflow,
  StudioOverflowSurface,
} from "../../adaptive-builder-model"
import { usePreviewFrameMetadata } from "../../../../lib/preview/react"

function DropdownNavigation() {
  const navigation = useNavigationMenuOverflow()
  return <SiteMenu navigation={navigation} maxWidth="100%" />
}

// postMessage clones the settings. Pass primitive tier values so changing only
// the parent allocation leaves the mounted controller and its inputs alone.
const OverflowExample = memo(function OverflowExample({
  navigation,
  adaptive,
  ...responsive
}: { navigation: boolean; adaptive: boolean } & Partial<
  Record<Breakpoint, StudioOverflowSurface>
>) {
  if (!adaptive)
    return navigation ? (
      <DropdownNavigation />
    ) : (
      <ProjectTrail maxWidth="100%" />
    )
  const List = navigation ? BrowseOverflow : BrowseAncestors
  return <List maxWidth="100%" responsive={responsive} />
})

export function OverflowStage({
  overflow,
  sessionNonce = 0,
}: {
  readonly overflow: ResolvedStudioOverflow
  readonly sessionNonce?: number | undefined
}) {
  const { navigation, adaptive, responsive, width } = overflow
  usePreviewFrameMetadata({ sessionNonce })
  return (
    <div
      data-testid="adaptive-builder-live-output"
      data-preview-session={sessionNonce}
      data-surface={adaptive ? undefined : "dropdown"}
      className="mx-auto w-full min-w-0 max-w-(--list-width) rounded-md outline-1 outline-offset-4 outline-dashed outline-border"
      style={{ "--list-width": `${width}px` } as CSSProperties}
    >
      <OverflowExample
        navigation={navigation}
        adaptive={adaptive}
        {...responsive}
      />
    </div>
  )
}
