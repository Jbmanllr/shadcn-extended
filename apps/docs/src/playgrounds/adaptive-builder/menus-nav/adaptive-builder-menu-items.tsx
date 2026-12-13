import {
  MenuCheckboxItem,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
} from "@/components/ui/shadcn-extended/menu-list"

export function documentItems(
  showGrid: boolean,
  setShowGrid: (enabled: boolean) => void,
  density: string,
  setDensity: (value: string) => void,
  onAction: (label: string) => void,
) {
  return (
    <>
      <MenuGroup>
        <MenuLabel>Document</MenuLabel>
        <MenuItem
          data-adaptive-focus="rename"
          onClick={(event) => {
            if (!event.defaultPrevented) onAction("Rename")
          }}
        >
          Rename
          <MenuShortcut>⌘R</MenuShortcut>
        </MenuItem>
        <MenuItem
          data-adaptive-focus="duplicate"
          onClick={(event) => {
            if (!event.defaultPrevented) onAction("Duplicate")
          }}
        >
          Duplicate
          <MenuShortcut>⌘D</MenuShortcut>
        </MenuItem>
        <MenuSub id="share" label="Share">
          <MenuSubTrigger>Share</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem
              data-adaptive-focus="copy-link"
              onClick={(event) => {
                if (!event.defaultPrevented) onAction("Copy link")
              }}
            >
              Copy link
            </MenuItem>
            <MenuSub id="export" label="Export">
              <MenuSubTrigger>Export</MenuSubTrigger>
              <MenuSubContent>
                <MenuItem
                  data-adaptive-focus="export-pdf"
                  onClick={(event) => {
                    if (!event.defaultPrevented) onAction("Export PDF")
                  }}
                >
                  Export PDF
                </MenuItem>
                <MenuItem
                  data-adaptive-focus="export-markdown"
                  onClick={(event) => {
                    if (!event.defaultPrevented) onAction("Export Markdown")
                  }}
                >
                  Export Markdown
                </MenuItem>
              </MenuSubContent>
            </MenuSub>
          </MenuSubContent>
        </MenuSub>
      </MenuGroup>
      <MenuSeparator />
      <MenuGroup>
        <MenuLabel>View</MenuLabel>
        <MenuCheckboxItem
          data-adaptive-focus="grid"
          checked={showGrid}
          onCheckedChange={setShowGrid}
        >
          Show grid
        </MenuCheckboxItem>
      </MenuGroup>
      <MenuSeparator />
      <MenuGroup>
        <MenuLabel>Density</MenuLabel>
        <MenuRadioGroup
          value={density}
          onValueChange={(next) => {
            if (typeof next === "string") setDensity(next)
          }}
        >
          <MenuRadioItem data-adaptive-focus="compact" value="compact">
            Compact
          </MenuRadioItem>
          <MenuRadioItem data-adaptive-focus="comfortable" value="comfortable">
            Comfortable
          </MenuRadioItem>
        </MenuRadioGroup>
      </MenuGroup>
      <MenuSeparator />
      <MenuItem
        variant="destructive"
        data-adaptive-focus="delete"
        onClick={(event) => {
          if (!event.defaultPrevented) onAction("Delete")
        }}
      >
        Delete
        <MenuShortcut>⌫</MenuShortcut>
      </MenuItem>
    </>
  )
}
