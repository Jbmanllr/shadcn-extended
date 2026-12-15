# ADR-0038: Plan isolated CLI file checks once per selected root

Accepted on 2026-12-15 as an amendment to [ADR-0022](0022-shared-path-cost-contracts.md#shared-paths). The [Quality register](../testing.md#planned-isolated-cli-install-limits) lists the pending checks.

[ADR-0031](0031-shadcn-extended-ui-namespace.md) permits stock and extended controls to share a filename. In all three Faceted Filter fixtures at `66ce8b96`, either Checkbox file alone satisfied the filename check. The later TypeScript smoke check imports both. Checking placement first lets the verifier identify the missing destination even when the filename exists elsewhere.

## Plan after selection

The [isolated fixture planner](../../scripts/lib/verify-cli-fixtures.mjs) owns file expectations. Enumerate the fixtures available for the mode and tier, validate `--fixture` names against that list, then plan the selected fixtures. Preserve the existing unknown-name diagnostic. An unfiltered run selects every available fixture.

A root is a registry item explicitly requested in an install step. Within one planning run, resolve each distinct selected root's [installation graph](0024-workspace-dependencies.md) at most once. Reuse the result across steps, aliases, styles and fixtures. Resolve no unselected roots separately. New fixtures declare their steps and file rules through the planner. The runner supplies the configured UI directory and the existing file inventory.

## Check the final installation

Within each fixture, combine the stock dependencies and extended UI targets across all steps before identifying pairs. Two different roots can supply the two sides. Preserve install order and check the final inventory once. Keep each fixture's existing required and forbidden basename rules for other files.

For each declared pair, require exactly one file at each destination under the consumer's UI directory. For Checkbox these are `checkbox.tsx` and `shadcn-extended/checkbox.tsx`. Report the fixture and every missing destination. An unrelated copy cannot fill a gap. Retain separate duplicate diagnostics with the conflicting paths for unexpected pairs, nested duplicates and extra copies.

Keep the [consumer smoke check](../../scripts/verify-cli-install.mjs) after file verification. Compiling both Checkbox imports exercises alias resolution, exports and props that file placement cannot prove.

## Cost contract

| Unit                                     | Owner                    | Ceiling                                                                                        | Register rows    |
| ---------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------- | ---------------- |
| One root per isolated planning run       | Isolated fixture planner | One graph resolution per selected root, zero for unselected roots                              | CLI1, CLI2       |
| One isolated fixture's destination check | Isolated fixture planner | Zero graph resolutions, additional filesystem walks, file reads, CLI invocations or typechecks | CLI3, CLI4, CLI5 |

These counts cover file expectations only. Full installation scenarios, built artifact validation and independent CSS parity checks retain their own work.
