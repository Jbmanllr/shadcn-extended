import {
  ActionSheetMenuProvider,
  useOptionalActionSheetMenu,
  type ActionSheetChromeCloseProps,
  type ActionSheetChromeDescriptionProps,
  type ActionSheetChromeFooterProps,
  type ActionSheetChromeHeaderProps,
  type ActionSheetChromeTitleProps,
  type ActionSheetMenuProviderProps,
  type ActionSheetSubContentProps,
  type ActionSheetSubProps,
  type ActionSheetSubTriggerProps,
  type ActionSheetSurfaceContentProps,
} from "@/components/ui/action-sheet-core"
import {
  ActionSheetDrawerClose,
  ActionSheetDrawerContent,
  ActionSheetDrawerDescription,
  ActionSheetDrawerFooter,
  ActionSheetDrawerHeader,
  ActionSheetDrawerSub,
  ActionSheetDrawerSubContent,
  ActionSheetDrawerSubTrigger,
  ActionSheetDrawerTitle,
} from "@/components/ui/action-sheet-drawer-surface"
import {
  ActionSheetSheetClose,
  ActionSheetSheetContent,
  ActionSheetSheetDescription,
  ActionSheetSheetFooter,
  ActionSheetSheetHeader,
  ActionSheetSheetSub,
  ActionSheetSheetSubContent,
  ActionSheetSheetSubTrigger,
  ActionSheetSheetTitle,
} from "@/components/ui/action-sheet-sheet-surface"
import {
  DrilldownControllerContext,
  type DrilldownController,
} from "@/components/ui/responsive-drilldown"

export function ResponsiveMenuProvider({
  drilldownController,
  children,
  ...props
}: ActionSheetMenuProviderProps & {
  readonly drilldownController?: DrilldownController | undefined
}) {
  const inner = (
    <ActionSheetMenuProvider {...props}>{children}</ActionSheetMenuProvider>
  )
  return drilldownController !== undefined ? (
    <DrilldownControllerContext value={drilldownController}>
      {inner}
    </DrilldownControllerContext>
  ) : (
    inner
  )
}

export function ActionSheetSurfaceContent({
  surface: surfaceProp,
  ...props
}: ActionSheetSurfaceContentProps & {
  readonly surface?: "drawer" | "sheet" | undefined
}) {
  const menu = useOptionalActionSheetMenu()
  const surface = surfaceProp ?? menu?.state.surface ?? "drawer"
  return surface === "sheet" ? (
    <ActionSheetSheetContent {...props} />
  ) : (
    <ActionSheetDrawerContent {...props} />
  )
}

export function ActionSheetHeader(props: ActionSheetChromeHeaderProps) {
  const menu = useOptionalActionSheetMenu()
  return menu?.state.surface === "sheet" ? (
    <ActionSheetSheetHeader {...props} />
  ) : (
    <ActionSheetDrawerHeader {...props} />
  )
}

export function ActionSheetTitle(props: ActionSheetChromeTitleProps) {
  const menu = useOptionalActionSheetMenu()
  return menu?.state.surface === "sheet" ? (
    <ActionSheetSheetTitle {...props} />
  ) : (
    <ActionSheetDrawerTitle {...props} />
  )
}

export function ActionSheetDescription(
  props: ActionSheetChromeDescriptionProps,
) {
  const menu = useOptionalActionSheetMenu()
  return menu?.state.surface === "sheet" ? (
    <ActionSheetSheetDescription {...props} />
  ) : (
    <ActionSheetDrawerDescription {...props} />
  )
}

export function ActionSheetFooter(props: ActionSheetChromeFooterProps) {
  const menu = useOptionalActionSheetMenu()
  return menu?.state.surface === "sheet" ? (
    <ActionSheetSheetFooter {...props} />
  ) : (
    <ActionSheetDrawerFooter {...props} />
  )
}

export function ActionSheetClose(props: ActionSheetChromeCloseProps) {
  const menu = useOptionalActionSheetMenu()
  if (
    menu !== null &&
    menu.state.surface !== "drawer" &&
    menu.state.surface !== "sheet"
  ) {
    return null
  }
  return menu?.state.surface === "sheet" ? (
    <ActionSheetSheetClose {...props} />
  ) : (
    <ActionSheetDrawerClose {...props} />
  )
}

export function ActionSheetSub(props: ActionSheetSubProps) {
  const menu = useOptionalActionSheetMenu()
  return menu?.state.surface === "sheet" ? (
    <ActionSheetSheetSub {...props} />
  ) : (
    <ActionSheetDrawerSub {...props} />
  )
}

export function ActionSheetSubTrigger(props: ActionSheetSubTriggerProps) {
  const menu = useOptionalActionSheetMenu()
  return menu?.state.surface === "sheet" ? (
    <ActionSheetSheetSubTrigger {...props} />
  ) : (
    <ActionSheetDrawerSubTrigger {...props} />
  )
}

export function ActionSheetSubContent(props: ActionSheetSubContentProps) {
  const menu = useOptionalActionSheetMenu()
  return menu?.state.surface === "sheet" ? (
    <ActionSheetSheetSubContent {...props} />
  ) : (
    <ActionSheetDrawerSubContent {...props} />
  )
}
