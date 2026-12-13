import {
  useOverflowList,
  overflowLink,
  type OverflowListProps,
} from "@/components/ui/shadcn-extended/overflow-list"

function* suffix(count: number) {
  for (let start = count - 1; start >= 0; start--) yield { start, end: count }
}

export const names = ["Home", "Docs", "API", "SDK"]
export function Row({
  width = 240,
  links = [],
  count = 4,
  ...props
}: Partial<OverflowListProps> & {
  width?: number
  count?: number
  links?: Parameters<typeof overflowLink>[0]["link"][]
}) {
  const entries = names.slice(0, count).map((name, i) => {
    const link = { children: name, href: "#" + name, ...links[i] }
    return overflowLink({
      link,
      row: (
        <li style={{ width: 60 }}>
          <a href={link.href} id={link.id} ref={link.ref}>
            {name}
          </a>
        </li>
      ),
      probe: <span style={{ width: 60 }}>{name}</span>,
      item: <a href={link.href}>{name}</a>,
    })
  })
  const list = useOverflowList<HTMLUListElement>({
    entries,
    policy: suffix,
    triggerLabel: "More guides",
    triggerIcon: "…",
    triggerWidth: 30,
    ...props,
  })
  return <ul style={{ width }} {...list} />
}
