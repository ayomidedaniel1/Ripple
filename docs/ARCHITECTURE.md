# Ripple architecture

## Release architecture

```mermaid
flowchart TD
  P[Public Nginx · dist-demo] -->|HTML and static assets| B[React · TanStack Router]
  N[Trusted Nginx · dist] -->|HTML and static assets| B
  B -->|/demo| W[WorkbookAdapter · Univer Sheets Core 1.5.2]
  W -->|Resolved static ranges| D[DependencyIndex · React Flow]
  W -->|Settled observations| I[Impact Inspector]
  W -->|Selected addresses and settled values| C[Impact Canvas · Recharts]
  I -->|Selected path| D
  B -->|Trusted build only| Q[TanStack Query · typed client]
  Q -->|Same-origin /api| N
  N -->|Private network| J[Spring Boot · Web and Validation]
  J --> S[Transactional project, scenario and canvas services]
  S --> R[Spring Data JPA and JdbcTemplate]
  R --> G[(PostgreSQL · JSONB)]
  F[Flyway V1 to V3] --> G
```

The public build creates the seed in memory. Only the trusted build fetches and stores projects. Both use the same calculation engine and the same investigation components. The landing preview uses captures of the trusted build and identifies them as such. The browser never sends an edit to Java for formula evaluation.

## Components and boundaries

| Component | Owns | Boundary |
| --- | --- | --- |
| Vite + React workspace | Routing, workspace panels, keyboard focus, loading and recovery | Code-defined TanStack Router routes. Lazy-load the editor route. In development proxy relative `/api` requests to Spring. In production serve static assets with SPA fallback and route `/api/*` to Java before that fallback. [Router integration](https://tanstack.com/router/latest/docs/installation/with-vite) · [Vite proxy](https://vite.dev/config/server-options.html) |
| Workbook adapter | One active Univer instance, disposable observers, addresses, typed reads, edits, capture and restore | Exchange detached data with React. Preserve native keyboard behavior. Route unmount, workbook switch and scenario discard invalidate pending reads. [SDK evidence and spike](FEASIBILITY.md) |
| Investigation state | Baseline observations, query scope, edge coverage, current applied generation | React Flow consumes a bounded neighborhood. Inspector and Recharts pins consume the same observed result set. Keep editing and cell rendering inside Univer. |
| API client | Typed HTTP, retry state, query invalidation | Generate request/response types from versioned OpenAPI. TanStack Query caches metadata and immutable revisions by ID. A refetch must never overwrite a dirty editor. |
| Spring Boot + PostgreSQL | Validate snapshot envelopes, persist revisions and scenario state, control concurrency | Spring Web controllers, validation, transactional services, Spring Data JPA, Flyway. Keep workbook JSON opaque to business logic. Local Compose database. [Spring Data guide](https://spring.io/guides/gs/accessing-data-jpa/) |

The API targets Java 21, Spring Boot 3.5.16 and Gradle wrapper 9.7.1. The [release runbook](../release/README.md) covers both distributions, readiness and rollback.

## Dependency indexing implemented in Prompt 06

The workbook adapter exports detached typed dependency data derived from live formula cells and the public Univer 1.5.2 dependency facade. The TypeScript index owns canonical workbook/sheet/address IDs, deduplicated range-to-consumer adjacency, coverage reasons and bounded traversal. React Flow 12.10.0 renders this derived view. Neither Java persistence DTOs nor the PostgreSQL schema change for graph navigation.

Selections and author edits debounce, await applied calculations, and invalidate stale query publication. Resolved dependencies cache against a formula/sheet signature. Formula changes rebuild the bounded index. Rectangle nodes preserve large-range structure. Dynamic expressions make analysis incomplete across the workbook, even outside the displayed neighborhood. [Exact bounds and evidence](LIMITATIONS.md) document the current conservative grammar and browser tests. Impact comparisons remain a separate milestone.

## Snapshot contract and storage

The wire envelope contains a Ripple schema version, exact Univer version and workbook object. Validate supported envelope version, required identifiers, sheet-order consistency, JSON shape and size before persistence or mounting. Bound request bytes before full parsing, and bound depth, sheets and populated cells. Set numeric limits from the seed size and measured restore costs, then test just below and above them. Return a readable unsupported-version error on reopen. Persist complete native resources and formatting with the workbook.

| Milestone | Table | Keys and constraints |
| --- | --- | --- |
| 05 | projects | UUID id, name, created/updated timestamps, nullable head revision ID and revision number. A new empty project has no head. |
| 05 | workbook_revisions | Client UUID id doubles as the retry key, project FK, parent revision, sequence, envelope metadata, JSONB workbook and creation time. Immutable rows. Unique (project, sequence). Same-project head and parent references. |
| 08 | scenarios | UUID id, project FK, immutable base revision FK, name, version, draft envelope, state, optional applied revision FK. Base/applied revision belong to the same project. Applied revision records scenario provenance. |
| 09 | impact_canvases | One versioned JSONB layout per project. Store ordered pins and resolve values against the open workbook. |

### Implemented in Prompt 05

The implemented tables are `projects` and `workbook_revisions`. The revision's client-generated UUID doubles as its retry key. Each project has a nullable head and monotonically increasing revision number. A pessimistic row lock serializes saves. A transaction checks the retry key before comparing the expected head, inserts the revision, and advances the project. Repeating the same ID, parent and snapshot returns the original receipt. Reusing an ID for different data or saving against a stale head returns 409. Foreign keys keep a head and parent within the owning project. [Migration](../apps/api/src/main/resources/db/migration/V1__projects_and_revisions.sql) · [Service](../apps/api/src/main/java/dev/ripple/projects/ProjectService.java)

The request has `id`, explicit nullable `expectedRevisionId`, and a snapshot envelope with schemaVersion 1, univerVersion 1.5.2 and the native workbook object. Java preserves that object as JSONB with separate version columns. Validation checks the version, sheet identities/names, dimensions and sparse cell bounds while preserving opaque SDK resources. Limits are 6 MiB per HTTP request, 5 MiB per snapshot, 128 JSON nesting levels, 64 sheets, 100,000 rows per sheet, 16,384 columns and 100,000 populated cells in total. This bounds the current supported format. Comprehensive validation of every native resource remains outside this milestone.

GET /api/projects accepts page (zero-based) and size (1–100, default 25) and returns metadata with hasMore. GET /api/projects/{id} returns the head ID. Revision bodies are fetched separately by project and revision ID. An unknown or cross-project revision yields 404. Project creation accepts a client UUID and name. Repeating that creation with the same name is idempotent. API errors carry a stable code, message and nullable currentRevisionId. Validation returns 400, conflicts 409, excessive payloads 413 and storage failure 503.

The web editor fetches its project/head once on entry and keeps the live workbook locally. Background metadata refetch cannot replace the editor. A pending save retains its immutable request ID and snapshot after a network failure. Newer edits keep their unsaved state when an older receipt arrives. Validation failures allow a corrected snapshot to be captured again. Conflict recovery opens the saved project for review or explicitly creates a separate project. Snapshot capture/restore remains an adapter capability. The editor's save controls now use the Java API.

Development exposes /api/openapi. [Exported schema](../apps/api/openapi.json) and [generated TypeScript](../apps/web/src/api-schema.d.ts) describe the boundary. Default integration tests start Testcontainers PostgreSQL. The owner approved an explicit native PostgreSQL test URL for this environment, whose Docker engine is unavailable. [HTTP suite](../apps/api/src/test/java/dev/ripple/ProjectPersistenceTest.java) · [Browser save/reload suite](../apps/web/e2e/persistence.spec.ts)

## HTTP operations

| Prompt | Operation | Outcome |
| --- | --- | --- |
| 03 | GET /api/health | Minimal connectivity response used by the routed web client. |
| 05 | POST/GET /api/projects, GET /api/projects/{id} | Create/list metadata or return the project head. Lists omit snapshot bodies. |
| 05 | POST /api/projects/{id}/revisions, GET /api/projects/{id}/revisions/{revisionId} | Submit snapshot, expected head (nullable for first save) and request key. Read an immutable revision by ID. |
| 08 | POST/GET /api/projects/{id}/scenarios, GET an individual scenario and POST to its /save or /discard subroute | Branch from a revision, list, resume, version-check draft saves/renames or discard. |
| 08 | POST /api/projects/{id}/scenarios/{scenarioId}/apply | Compare expected draft version and project head to the scenario base. Create a new revision and record the applied state in one transaction. |
| 09 | GET/POST /api/projects/{id}/canvas | Read or version-check the ordered pin configuration. |

Serialize competing revision writes on the project row. Within one transaction check an existing request key first, compare the expected head, insert a revision and advance the head. An identical retry returns the original receipt. Reusing a key for different content or competing with a changed head yields 409. Scenario apply checks and locks the project and scenario in a consistent order. On conflict preserve the draft for review. Dirty state clears only when the acknowledged save still matches the editor generation.

Use 400 for malformed/invalid envelopes, 413 for excessive size, 404 for unknown or mismatched resource IDs and 409 for version conflicts. Return a stable error code and actionable message. After network failure retain unsaved work in the active editor and retry using the original request key. Use an explicit local frontend origin if cross-origin development is needed. Render workbook strings as text. Keep credentials server-side and workbook contents out of telemetry.

## Recalculation, graph coverage and isolation

1. Load a validated snapshot in the editor. Wait for the tested applied-result barrier and capture detached baseline observations keyed by workbook ID, sheet ID, row and column. Preserve formula, value type, error and display string. Include added/deleted populated cells when comparing snapshots.
2. A committed edit invalidates the previous comparison. Increment a generation, batch affected ranges and await the tested barrier for this workbook. Discard stale work after another edit or switch. Calculation writes must not recursively start new user-edit generations. If freshness cannot be established, expose a pending/error state with retry. A sleep or two identical reads cannot prove settlement.
3. Read observed cells within a declared comparison scope and budget, including inputs without dependents. Compare typed results against the baseline, including errors, blanks and formula changes with equal values. Report numeric deltas only for compatible numeric values, and percentages only for a nonzero baseline. Mark partial scans. A dependency candidate with an unchanged result contributes no value delta.
4. Prefer scoped public tree/range queries. Resolve names to sheet IDs, preserve rectangles, deduplicate edges and stop cycles with a visited set. Bound nodes, depth and range expansion. Invalidate on formula edits and structural changes. If a query misses static precedents, use the SDK tokenizer or a tested static-reference parser for A1, mixed/absolute refs, quoted sheet names and rectangles. Keep INDIRECT, OFFSET, spills, volatile functions, external books and untested names explicitly incomplete. An observed change can have an unknown path.
5. Branch only from a persisted revision. Keep serialized baseline bytes outside the SDK, deserialize a new working copy and use a fresh editor instance for each branch switch. Save drafts only to the scenario endpoint. On discard dispose the instance, invalidate pending callbacks and reopen the base revision. Apply commits the checked draft as a new revision. A later project head requires conflict resolution.

## Build and verification order

| Prompt | Smallest useful result | Evidence required |
| --- | --- | --- |
| 02 | Investigation workspace and demo specified | Reference inspection, accessibility and responsive acceptance checklist. |
| 03 | Browser route reads a real Java health endpoint | Frontend smoke/build/typecheck, Gradle HTTP test, browser request, local PostgreSQL startup. |
| 04 | Seed edits and restores in the native editor | Strict typecheck and Playwright fixture in FEASIBILITY, including cleanup and cross-sheet applied results. |
| 05 | Save, close, reload a real revision | JUnit HTTP tests with PostgreSQL Testcontainers and Flyway. Check invalid payloads, missing IDs, duplicate requests, simultaneous writers, rollback and reload. |
| 06–07 | Navigate dependencies and explain an actual edit | Vitest coverage for ranges, cycles, unsupported refs and stale async completion. Browser proof of selected address, observed delta, no-op, errors and undo/redo. |
| 08–09 | Branch, discard/apply and persist pins | Verify baseline unchanged across refresh/discard, stale scenario conflict, retry after lost receipt, pin updates and missing targets. Test draft endpoints against PostgreSQL. |
| 10–12 | Polished investigation, hostile QA, release evidence | Keyboard/reduced-motion checks, desktop/small viewport screenshots, bounded large-workbook timings, clean startup and demo replay. |

## Java learning notes

These are proposed responsibilities. The repository currently contains no Ripple Java classes. First build the Prompt 03 health controller and its HTTP test. The first request that needs all layers is saving a revision in Prompt 05.

| Java/Spring term | Familiar TypeScript/Node concept | What to look for in Ripple |
| --- | --- | --- |
| Controller, `@RestController` | An Express router with JSON serialization | Maps HTTP input to a typed request and calls a service. Read HealthController first. |
| DTO and record | Wire type and a small data constructor | A DTO describes the HTTP shape. A Java record supplies a constructor and accessors at runtime. Its component references are final, so nested mutable data still needs care. |
| Validation, `@Valid` | Running a schema validator at a route boundary | Checks the decoded DTO before business rules. A valid JSON shape can still conflict with the current head. |
| Service, constructor injection | A use-case function receiving its database dependency | Spring constructs the service with its repository. The revision service owns expected-head and retry semantics. |
| Repository and entity | A typed persistence gateway and ORM row mapping | Spring Data implements the repository interface. An `@Entity` maps persisted fields to table columns. Keep API DTOs independent of entity lifecycles. |
| Transaction, `@Transactional` | A database transaction callback | Insert the revision and move the head together. An exception must leave the previous head usable. |
| Flyway migration | A numbered SQL migration | Creates the actual constraints. PostgreSQL integration tests exercise them on a fresh database. |

**Trace a save.** The controller decodes the DTO. The service opens the transaction and checks the expected head through the repository. PostgreSQL stores the revision and updates the project. After commit the controller returns a receipt, and the client can display the saved revision.

**Five-minute exercise.** Sketch two requests that both expect revision 3. Label where JSON validation succeeds, which transaction advances the head to 4, where the other receives 409, and what each browser retains. Revisit the sketch against the actual controller, service and concurrent HTTP test in Prompt 05.

## Implemented in Prompt 09: Impact Canvas

Canvas configuration is a project-level resource, shared across scenarios so the same source references can compare each draft with its persisted baseline. V3 adds impact_canvases(project_id PK/FK, version, schema_version, pins JSONB, updated_at). Pins contain UUID identity, workbookId, sheetId, A1 address/range, title and metric/bar/line view; array position is display order. No evaluated values, baseline values or formula copies are persisted in this table.

GET /api/projects/{projectId}/canvas returns an empty version-0 configuration for an existing project with no canvas. POST accepts schemaVersion 1, expectedVersion and a complete bounded pin array. Bean Validation checks wire shapes; CanvasService validates IDs, range shape and size. The project row lock serializes both first insertion and updates. Stale writes return 409; an identical retry of the most recent write returns its existing receipt. CanvasService uses JdbcTemplate in the same Spring transaction manager as ProjectRepository. This mirrors the explicit SQL approach used for scenarios without adding an artificial ORM entity.

A bounded JSONB configuration is preferable to normalized pin/order tables for this twelve-card, whole-layout update. A future independent pin-query or concurrent per-pin editing requirement would justify normalization; it is not implemented here. The request-size filter remains active. Server validation cannot establish that arbitrary cell references exist or contain numeric data: the frontend verifies them against the actual open Univer workbook.

The React canvas reads only pinned cells after the adapter's applied-result wait. Edits and calculation events invalidate pending publications immediately; a 100 ms debounce coalesces work, and version checks reject stale completions. Array identity also prevents a reordered card from briefly showing the prior index's result. The immutable baseline is captured by the existing editor/impact lifecycle. In scenarios it comes from the persisted base revision, not from the saved draft. Missing baselines produce null chart values, not zeros.

Current limits are twelve pins, sixty points per single-row/single-column series and 720 SDK reads per full refresh. Existing baseline capture has a separate 10,000-populated-cell limit. Charts require finite numeric current cells; text/blank/error results keep their accessible table and suppress the graphic. Source workbook/sheet mismatch leaves an unavailable card. Row insertion/deletion does not transform stored A1 references: review pins after structural edits. Units cannot be inferred reliably; the interface asks users to select compatible units.

Recharts supplies SVG bars/lines with an equivalent visible table and source-rich accessible description. Financial values update atomically, without numeric tweening. Motion handles only pin-entry opacity and honors reduced motion. Save failures preserve local configuration, conflicts offer a saved-layout review and explicit replacement, and unsaved layout changes block scenario transitions.

Evidence lives in CanvasTest.java, canvas/model.test.ts, canvas/ImpactCanvas.test.tsx and e2e/canvas.spec.ts. These cover persistence, ordering/removal, idempotent retries, concurrency, invalid payloads/ranges, unknown projects, bounded reads, async cancellation, accessible descriptions, real recalculation, scenario refresh/discard, failed saves and conflict recovery. Native PostgreSQL is the owner-approved local test mode; Docker/Testcontainers remains an unexecuted environment path.
