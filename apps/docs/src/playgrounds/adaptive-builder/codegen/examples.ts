import { COMMAND_ITEMS } from "../adaptive-builder-catalog"

export const bulkRows = `  const SELECTABLE_DOCS = [
    { id: "doc-1", name: "Q4 Launch Plan" },
    { id: "doc-2", name: "Design Tokens Spec" },
    { id: "doc-3", name: "Accessibility Audit" },
  ] as const
  const selectAllRef = useRef<HTMLButtonElement>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>(["doc-1", "doc-2"])
  const selectedCount = selectedIds.length
  const toggleDoc = (id: string) => setSelectedIds((prev) => prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id])
  const clearSelection = () => setSelectedIds([])
  const [lastAction, setLastAction] = useState("")
  const runBulkAction = (action: string) => {
    setLastAction(action)
    clearSelection()
  }
  const allSelected = selectedCount === SELECTABLE_DOCS.length
  const selectableRows = (
    <div className="space-y-2">
      <Button ref={selectAllRef} variant="outline" onClick={() => setSelectedIds(allSelected ? [] : SELECTABLE_DOCS.map(doc => doc.id))}>
        {allSelected ? "Clear all" : "Select all"}
      </Button>
      <span role="status">{selectedCount} selected {lastAction}</span>
      <ul className="divide-y rounded-lg border">
      {SELECTABLE_DOCS.map((doc) => (
        <li key={doc.id} className="px-3 py-2">
          <Field orientation="horizontal">
            <Checkbox id={doc.id} checked={selectedIds.includes(doc.id)} onCheckedChange={() => toggleDoc(doc.id)} />
            <FieldLabel htmlFor={doc.id}>{doc.name}</FieldLabel>
          </Field>
        </li>
      ))}
      </ul>
    </div>
  )`

export function commandPalette(sync: boolean) {
  return `  const workspaceCommands = ${JSON.stringify(COMMAND_ITEMS)}
  const [lastCommand, setLastCommand] = useState<string | null>(null)
  const commandPalette = (
    <>
      <CommandPanel${sync ? " value={commandQuery} onValueChange={setCommandQuery}" : ""} items={workspaceCommands} itemToStringValue={(item) => item.label}>
        <CommandPanelInput data-adaptive-focus="command-search" aria-label="Search workspace commands" placeholder="Search workspace commands..." />
        <CommandPanelList className="max-h-44">
          <CommandPanelEmpty>No matching command.</CommandPanelEmpty>
          <CommandPanelCollection>
            {(item: (typeof workspaceCommands)[number]) => (
              <CommandPanelItem key={item.value} value={item} onClick={() => setLastCommand(item.label)}>
                {item.label}<span className="ms-auto text-xs text-muted-foreground">{item.hint}</span>
              </CommandPanelItem>
            )}
          </CommandPanelCollection>
        </CommandPanelList>
      </CommandPanel>
      {lastCommand && <p role="status">Last command · {lastCommand}</p>}
    </>
  )`
}
export const drilldownStack = `  const [settings, setSettings] = useState({ push: true, quiet: true, twoFactor: true })
  const toggle = (key: keyof typeof settings, label: string) => (
    <Field orientation="horizontal" className="min-h-11">
      <FieldLabel htmlFor={formId + key}>{label}</FieldLabel>
      <Switch id={formId + key} checked={settings[key]}
        onCheckedChange={(checked) => setSettings(current => ({ ...current, [key]: checked }))} />
    </Field>
  )
  const drilldownContent = (
    <Drilldown controller={drilldown}>
      <DrilldownView id="root">
        {projectForm}
        <DrilldownTrigger to="notifications">Notifications</DrilldownTrigger>
        <DrilldownTrigger to="security">Security</DrilldownTrigger>
      </DrilldownView>
      <DrilldownView id="notifications" title="Notifications" description="Configure alert channels." backLabel="Edit project">
        {toggle("push", "Push alerts")}
        <DrilldownTrigger to="quiet-hours">Quiet hours</DrilldownTrigger>
      </DrilldownView>
      <DrilldownView id="quiet-hours" title="Quiet hours" description="Silence non-urgent alerts overnight." backLabel="Notifications">
        {toggle("quiet", "Mute after 22:00")}
      </DrilldownView>
      <DrilldownView id="security" title="Security" description="Workspace authentication policies." backLabel="Edit project">
        <DrilldownTrigger to="two-factor">Two-factor authentication</DrilldownTrigger>
      </DrilldownView>
      <DrilldownView id="two-factor" title="Two-factor auth" description="Require TOTP codes for maintainers." backLabel="Security">
        {toggle("twoFactor", "Enforce 2FA")}
      </DrilldownView>
    </Drilldown>
  )`
