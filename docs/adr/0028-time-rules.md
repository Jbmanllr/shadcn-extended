# ADR-0028: Keep range validation and wall clock formatting in the time package

Accepted on 2026-12-13.

A second click in a Time Range Picker may complete the selection or start it again. The [range engine](../../packages/time/src/range.ts) already knows whether the endpoints belong to the same Overnight Window, whether crossing midnight is allowed and whether the duration is valid. Ask it once. Keep the same-slot clear or zero-length decision in the transition, and consult start eligibility only when choosing a new start. A valid end can be too late to start another range.

Host and named zones use the same [wall parts formatter](../../packages/time/src/dst.ts). Separate lifetimes remain necessary. Host changes invalidate the current formatter. Named zones cache valid and rejected lookups. The [calendar adapter](../../registry/core/lib/pickers/calendar-date-helpers.ts) uses the package's exported formatter cache bound while managing its own localized formatter keys. The DST tests share a child process fixture that loads the installed subpath. The calendar matrix separately transpiles the adapter into a temporary consumer.

## Host time zone cache key

Approved on 2026-12-13 for `@shadcn-extended/time` 0.2.0. The [DST subpath](../packages/time/dst.mdx) exports `getHostTimeZoneCacheKey()`. The package samples historical and seasonal offsets and reads the runtime's `TZ` setting. It resolves the host zone name once per observed change when available. This detects changes in the sampled offsets even in a browser with no process environment. An OS change between zones with identical sampled offsets and no change to `TZ` may go undetected.

The DST day cache and calendar formatter cache use the same opaque host key. Keep it in memory and compare it directly. The key can contain environment data. Consumers must not parse, persist or log it. Explicit zones still use their own identifiers. Keeping the locale and format options in the calendar avoids introducing UI dependencies in the package.

A private source import would break installed projects. A second probe would require synchronized changes to the samples and invalidation policy. A named export keeps all four public subpaths intact. The [preview installation guide](../guides/installation.mdx#standalone-shadcn-extendedtime-package) and registry require `@shadcn-extended/time@^0.2.0`. Use a matching workspace or packed archive for local verification. For public distribution, publish 0.2.0 before exposing this registry revision. This updates the package version in the H3 release sequence of [ADR-0017](0017-modular-architecture-and-rebrand.md). Publication stays with the owner.
