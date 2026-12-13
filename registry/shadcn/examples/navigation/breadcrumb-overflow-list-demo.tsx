"use client"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb"
import { BreadcrumbOverflowList } from "@/components/ui/shadcn-extended/breadcrumb-overflow-list"

export function BreadcrumbOverflowListDemo() {
  return (
    <Breadcrumb
      aria-label="Atlas project path"
      className="w-full max-w-64 min-w-0"
    >
      <BreadcrumbOverflowList triggerLabel="Show project ancestors">
        {["Home", "Projects", "Atlas", "API"].map((name) => (
          <BreadcrumbItem key={name}>
            <BreadcrumbLink href={"#" + name.toLowerCase()}>
              {name}
            </BreadcrumbLink>
          </BreadcrumbItem>
        ))}
        <BreadcrumbItem>
          <BreadcrumbPage>Settings</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbOverflowList>
    </Breadcrumb>
  )
}
