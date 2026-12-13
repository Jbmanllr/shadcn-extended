import { surfaceClasses } from "../../../recipes/surface-classes"

export function sectionLayout(
  mode: "accordion" | "tabs",
  vertical: boolean,
  panel: boolean,
) {
  const target = panel ? ' className="min-h-11"' : ""
  const list = vertical
    ? surfaceClasses.tabsVertical
    : surfaceClasses.tabsHorizontal
  const body =
    mode === "accordion"
      ? `<Accordion {...section.accordion}>
    {sections.map(([value, label, body]) => (
      <AccordionItem key={value} value={value}>
        <AccordionTrigger${target}>{label}</AccordionTrigger>
        <AccordionContent>{body}</AccordionContent>
      </AccordionItem>
    ))}
  </Accordion>`
      : `<TabsPrimitive.Root {...section.tabs} data-slot="tabs" orientation="${vertical ? "vertical" : "horizontal"}" className="${surfaceClasses.tabsRoot}">
    <TabsList${panel ? ` className="${list}"` : ""}>
      {sections.map(([value, label]) => <TabsTrigger key={value} value={value}${panel ? ` className="${surfaceClasses.tab}"` : ""}>{label}</TabsTrigger>)}
    </TabsList>
    {sections.map(([value, , body]) => <TabsContent key={value} value={value}>{body}</TabsContent>)}
  </TabsPrimitive.Root>`
  return `<div className="flex flex-col gap-3">
  ${body}
  <Button size="xs" variant="outline"${target} onClick={advance}>Next ${mode === "accordion" ? "section" : "tab"}</Button>
</div>`
}

export function projectLayout(
  kind: "card-list" | "data-table" | "split-workbench",
  inline: boolean,
) {
  const target = inline ? "" : ' className="min-h-11"'
  if (kind === "data-table") {
    const cell = inline ? "" : ' className="@max-[26rem]:whitespace-normal"'
    const action = inline
      ? ""
      : ' className="min-h-11 @max-[26rem]:h-auto @max-[26rem]:whitespace-normal"'
    return `<div className="${inline ? "rounded-xl border bg-card" : "@container w-full"}">
  <Table>
    <TableHeader>
      <TableRow>{["Project","Owner","Status","Updated"].map(label => <TableHead${cell} key={label}>{label}</TableHead>)}</TableRow>
    </TableHeader>
    <TableBody>
      {projects.map(project => (
        <TableRow key={project.id} data-state={selectedProject === project.id ? "selected" : undefined}>
          <TableCell${cell}>
            <Button size="xs"${action} variant={selectedProject === project.id ? "secondary" : "ghost"} aria-pressed={selectedProject === project.id} onClick={() => selectProject(project.id)}>
              {project.name}
            </Button>
          </TableCell>
          <TableCell${cell}>{project.owner}</TableCell>
          <TableCell${cell}><Badge variant="secondary">{project.status}</Badge></TableCell>
          <TableCell${cell}>{project.updated}</TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
</div>`
  }
  if (kind === "card-list") {
    return `<div className="grid gap-3">
  {projects.map(project => {
    const selected = project.id === selectedProject
    const action = selected ? "Selected" : "Select"
    return (
      <Card size="sm" key={project.id}>
        <CardHeader>
          <CardTitle>{project.name}</CardTitle>
          <Badge variant={selected ? "default" : "secondary"}>{project.status}</Badge>
          <CardDescription>{project.owner}</CardDescription>
        </CardHeader>
        <CardFooter className="justify-between">
          Updated {project.updated}
          <Button size="xs"${target} variant={selected ? "secondary" : "ghost"} aria-label={action + " " + project.name}
            aria-pressed={selected} onClick={() => selectProject(project.id)}>{action}</Button>
        </CardFooter>
      </Card>
    )
  })}
</div>`
  }
  return `<div className="@container w-full">
  <div className="grid grid-cols-1 gap-3 @min-[32rem]:grid-cols-12">
    <div className="flex min-w-0 flex-col gap-1 @min-[32rem]:col-span-5 @min-[32rem]:rounded-xl @min-[32rem]:border @min-[32rem]:p-2">
      {projects.map(project => (
        <Button key={project.id} className="w-full justify-between${inline ? "" : " min-h-11"}" aria-pressed={selectedProject === project.id}
          variant={selectedProject === project.id ? "secondary" : "ghost"} onClick={() => selectProject(project.id)}>
          <span className="truncate">{project.name}</span> <Badge>{project.status}</Badge>
        </Button>
      ))}
    </div>
    <Card size="sm" className="min-w-0 @min-[32rem]:col-span-7">
      <CardHeader>
        <CardTitle>{activeProject.name}</CardTitle>
        <CardDescription>Owned by {activeProject.owner} · Updated {activeProject.updated}</CardDescription>
        <Badge variant="outline">{activeProject.status}</Badge>
      </CardHeader>
      <CardFooter>
        <Button size="xs"${target} variant="outline" onClick={() => setProjectSaves(n => n + 1)}>
          {projectSaves ? "Saved (" + projectSaves + ")" : "Save changes"}
        </Button>
      </CardFooter>
    </Card>
  </div>
</div>`
}
