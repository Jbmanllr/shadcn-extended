"use client"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"

interface ReleaseRow {
  readonly service: string
  readonly region: string
  readonly status: "Healthy" | "Degraded"
  readonly latency: string
}

const RELEASES: readonly ReleaseRow[] = [
  {
    service: "Edge Router",
    region: "eu-west-1",
    status: "Healthy",
    latency: "18 ms",
  },
  {
    service: "Auth Gateway",
    region: "us-east-1",
    status: "Healthy",
    latency: "24 ms",
  },
  {
    service: "Search Index",
    region: "ap-northeast-1",
    status: "Degraded",
    latency: "92 ms",
  },
] as const

export function AdaptiveDemo() {
  const layoutSummary = useBreakpointValue({
    base: "Compact cards (base)",
    md: "Data table (md+)",
    lg: "Expanded table with region (lg+)",
  })

  return (
    <div className="flex w-full max-w-2xl flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h4 className="text-sm font-medium text-foreground">
            Service status
          </h4>
          <p className="text-xs text-muted-foreground">
            Switches between a card stack and a table via{" "}
            <code className="font-mono text-foreground">&lt;Adaptive&gt;</code>{" "}
            and{" "}
            <code className="font-mono text-foreground">
              useBreakpointValue
            </code>
            .
          </p>
        </div>
        <Badge variant="outline">{layoutSummary}</Badge>
      </div>

      <Adaptive
        base={
          <div className="flex flex-col gap-2">
            {RELEASES.map((row) => (
              <Card key={row.service} size="sm">
                <CardHeader>
                  <CardTitle>{row.service}</CardTitle>
                  <CardDescription>{row.region}</CardDescription>
                  <CardAction>
                    <Badge
                      variant={
                        row.status === "Healthy" ? "secondary" : "default"
                      }
                    >
                      {row.status}
                    </Badge>
                  </CardAction>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-muted-foreground">p95 latency</span>
                    <span className="font-mono text-foreground">
                      {row.latency}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        }
        md={
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service</TableHead>
                  <Adaptive base={null} lg={<TableHead>Region</TableHead>} />
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Latency</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {RELEASES.map((row) => (
                  <TableRow key={row.service}>
                    <TableCell>
                      <span className="font-medium">{row.service}</span>
                    </TableCell>
                    <Adaptive
                      base={null}
                      lg={
                        <TableCell>
                          <span className="font-mono text-xs text-muted-foreground">
                            {row.region}
                          </span>
                        </TableCell>
                      }
                    />
                    <TableCell>
                      <Badge
                        variant={
                          row.status === "Healthy" ? "secondary" : "default"
                        }
                      >
                        {row.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="font-mono text-xs">{row.latency}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        }
      />

      <Adaptive
        base={
          <p className="rounded-md bg-muted px-3 py-1.5 text-xs text-foreground/75">
            Compact-only hint: hidden from{" "}
            <code className="font-mono text-foreground">md</code> upward via{" "}
            <code className="font-mono text-foreground">md={"{null}"}</code>.
          </p>
        }
        md={null}
      />
    </div>
  )
}
