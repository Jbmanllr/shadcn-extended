// Shared by the Studio preview and its copyable examples.
export const surfaceClasses = {
  // The overlay restores the scroll offset across a change of surface.
  projectForm:
    "-mx-1 flex max-h-[45dvh] min-h-0 flex-col gap-3 scroll-py-2 overflow-y-auto overscroll-contain px-1 py-2 [overflow-anchor:none]",
  tabsRoot: "group/tabs flex gap-2 data-horizontal:flex-col",
  tabsHorizontal: "w-full group-data-horizontal/tabs:h-auto",
  tabsVertical: "min-w-24",
  tab: "min-h-11 min-w-0 wrap-anywhere whitespace-normal",
  choice: "flex min-h-11 cursor-pointer items-center gap-3 text-sm",
  comboboxInput: "min-h-11 w-full [&_input]:min-h-11",
  comboboxList: "min-h-0 max-h-[min(14.25rem,45dvh)]",
}
