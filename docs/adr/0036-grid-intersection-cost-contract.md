# ADR-0036: Measure intersections once per grid

Accepted on 2026-12-14 as an amendment to [ADR-0022](0022-shared-path-cost-contracts.md#shared-paths). Manual marks, corner marks and automatic marks can all target the same position. Keep the measured geometry independent of which mark currently wins so that a change in priority can reuse it.

| Path                                                                                    | Unit                        | Owner                                | Cost contract                                                                                                           | Quality register                                                                   |
| --------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [Automatic intersection detection](0032-grid-guides.md#optional-intersection-detection) | One enabled grid per update | Optional `grid-intersections` module | At most one live resize observer per grid, one calculation per frame and one geometry read per affected cell per update | [Planned Grid intersection limits](../testing.md#planned-grid-intersection-limits) |

The first detector owns one result for its grid. Each finish and priority change uses that result. A duplicate detector adds no observer, measurement, calculation or automatic mark. A nested grid owns its own result. With detection absent, the base grid imports no detector code and performs no client measurements.

Before delivery, [verify the installed implementation](../testing/grid-parity.md#v1-verification) with detection absent, active, duplicated and removed. Record commands, tiers and measured counts in the quality register before promoting the pending limits.
