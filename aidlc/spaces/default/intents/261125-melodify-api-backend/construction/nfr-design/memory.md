<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-11-30T23:12:00Z [unit u2-contracts] — Ran this library unit artifact-only: the directive is a gate:false autonomous per-unit body with clear inputs, so no human questions were raised; decisions are recorded in the artifacts and traceability instead. U2 is a `library`, so only security-design, logical-components and traceability are kind-applicable.
- 2026-11-30T23:12:00Z [unit u2-contracts] — Chose strict request schemas (reject unknown fields) and permissive response schemas (ignore unknown fields), so additive evolution under /api/v1 does not break old consumers (NFR9.1).

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
