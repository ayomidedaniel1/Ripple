# Ripple

**See the impact of every change.**

Ripple is an interactive spreadsheet debugger and scenario explorer built with the open-source **Univer Office SDK**. It helps people answer: **“If I change this cell, what else changes, and why?”**

## Try Ripple without an account

From the repository root, run `pnpm install --frozen-lockfile`, then `pnpm build:demo` and `pnpm --filter @ripple/web exec vite preview --outDir dist-demo --port 4190`. Open [the local demo](http://localhost:4190/) and choose **Try demo**. No Java service, database or signup is needed for the browser-only version. Reloading resets the workbook.

1. Choose **Set CAC to $150**. The synthetic model keeps the customer target at 100.
2. Find **Financials!B8** in Impact Inspector and choose **Show path**. Follow acquisition spend into the profit formula.
3. Select **Profit**, then **Pin selected cells** in Impact Canvas. The original monthly loss of $5,000 becomes $8,000. On a narrow screen use Inspect and Canvas to switch views.

Home offers three selectable captures from the running app. [Dependency path](apps/web/public/preview/path.png) · [Saved scenario](apps/web/public/preview/scenario.png) · [Impact Canvas](apps/web/public/preview/canvas.png) · [Desktop](release/screens/home-1440.png) · [Phone](release/screens/home-390.png) · [Pinned chart](release/screens/pin-390.png)

**For saved work**, use the trusted [full stack](release/README.md). Save revision → Open saved project → Branch saved revision. Edit the draft, save it and refresh. Discard returns to the project or apply creates a new revision. The API has no account isolation. Keep the full service private and use synthetic data for demonstrations.

[Release and troubleshooting guide](release/README.md) · [Architecture diagram](docs/ARCHITECTURE.md) · [75-second demo](release/DEMO.md) · [Case study outline](release/CASE-STUDY.md)

**Local release verification, 15 December 2026.** Frozen installation, lint, typechecking, 79 unit tests, both production builds and 16 Java integration tests passed. Chrome passed 29 development cases, two private release cases and one static release case. The private runtime used Java 21 with PostgreSQL 18.3. The release has not been published. The editor chunk is about 1.86 MB compressed. Flyway warns that its tested PostgreSQL range ends at 17. Windows, hosted CI and full screen-reader coverage were not verified in this run.

The Dependency Explorer now reads real SDK dependency ranges. Open the demo, select CAC or Profit, switch Inputs / Dependents, hover a node to highlight its path, and click a node or reference-list address to select it in Univer. Tab and Enter work on the reference list. Arrow keys then continue in the native grid. Zoom and Fit controls handle larger views. Selected node identity exposes the workbook/sheet/address identifier.

Coverage is conservative. Static A1 references, mixed/absolute references, quoted sheets and rectangles are checked. Unknown or dynamic formulas produce an incomplete-analysis warning. Views are bounded and ranges stay grouped. See [coverage and limits](#formula-investigation-prompt-10) for the supported subset and caps; executable edge cases live in `apps/web/src/dependencies/index.test.ts`. Path highlighting describes possible dependencies. The Impact Inspector compares observed values; saved scenarios isolate experiments, and Impact Canvas pins their real outcomes.

## The problem

Open the demo and change Cost Inputs!B4 from 120 to 150. The Impact Inspector compares the current workbook with the values and formulas captured after its opening calculation. Financials!B8 moves from ($5,000.00) to ($8,000.00), a difference of −3,000 or −60% of the opening magnitude. Choose **Show path** on the profit row to follow the possible dependency through acquisition spend. Native Undo restores the opening values. Reopening a workbook establishes a fresh baseline.

### Java learning exercise for impact comparison

In `apps/web/src/impact/engine.ts`, each observation contains detached primitive fields. The baseline keeps those fields while later SDK reads create new observations. A Java equivalent is a record containing immutable fields, stored in a `Map.copyOf` snapshot. Copying a map alone still shares any mutable objects inside it.

The inspector increments a version as soon as a new edit arrives. Each asynchronous comparison carries the version it started with and checks it before publishing. A Java worker could capture `long token = version.incrementAndGet()` from an `AtomicLong`, then check `version.get() == token` on a serialized publication thread. This local counter identifies pending UI work. The Java save request still goes through ProjectController, ProjectService and the revision repository to PostgreSQL.

**Five-minute exercise.** In JShell, make a record `Observation(double profit)`, put an observation of −5000 into a HashMap, and use `Map.copyOf` to capture it. Replace the live entry with −8000 and print both maps. Then increment an AtomicLong twice and check which of the two returned tokens equals its current value. Compare with the stale-read test in `apps/web/src/impact/engine.test.ts`.

Complex workbooks show calculated numbers without making the *chain of causality* easy to inspect. When a business assumption changes, users struggle to see which other cells changed, whether a formula is broken, and what would happen if they try another assumption. Traditional formula-auditing tools are useful, but full-workbook impact analysis and clear scenario comparisons are awkward.

## Product promise
1. **Edit a real workbook:** Univer provides spreadsheet editing, formulas, calculations, and workbook snapshots.
2. **Explore relationships:** select a cell, see precedents/dependents in an interactive graph, and navigate between nodes and sheet cells.
3. **Understand impact:** capture a baseline, make a change, and see accurate before/after results, paths, and changes based on recalculated values.
4. **Experiment safely:** create a scenario, edit assumptions in isolation, compare to baseline, apply or discard.
5. **Tell a visual story:** pin outcome metrics and small linked visualizations to an **Impact Canvas**. It is an impact-analysis workspace, not a general dashboard builder.

### Flagship demonstration
Open a seeded multi-sheet business model. Change customer acquisition cost. Ripple highlights downstream formulas, shows profit and runway changes, and updates a pinned comparison chart. Discard the scenario to restore the unmodified baseline. All displayed numbers come from the actual Univer workbook.

## Non-goals for MVP
No AI chat, universal Excel compatibility, native charts, commercial SDK extensions, multiplayer editing, file import/export guarantees, arbitrary visual dashboard builder, autonomous recommendations, mobile spreadsheet editing, or full support for every Excel formula. Features beyond the verified SDK subset must be marked unsupported.

## Technical stack
| Layer | Tooling | Responsibility |
| --- | --- | --- |
| Frontend | Vite, React, strict TypeScript, TanStack Router + Query | Application UI, data fetching, navigation |
| Spreadsheet | Univer Sheets Core preset | Workbook editing, calculation, snapshots |
| Graph | `@xyflow/react` | Dependency navigation and change paths |
| Visualizations | Recharts, Motion | Small impact charts, metric transitions |
| Design | Tailwind CSS, accessible primitives | Responsive UI and interaction patterns |
| API | Java 21, Spring Boot, Gradle | Projects, snapshots, scenarios, revisions, validation |
| Data | PostgreSQL, Flyway, Spring Data JPA | Persistent project and workbook versions |
| Integration | OpenAPI-generated TS types when practical | Typed frontend/backend contract |
| Quality | Vitest, Testing Library, Playwright, JUnit 5, Testcontainers | Functional and regression verification |

Java runs the API; Univer runs inside the web application. Java does **not** reimplement or calculate the workbook formulas.

## Repository structure
```text
ripple/
├── apps/
│   ├── web/                    # Vite + React
│   └── api/                    # Spring Boot + Gradle
├── docs/                       # Architecture/design/testing notes produced by implementation
├── AGENTS.md
├── PROMPTS.md                 # Codex runbook: one prompt at a time
├── release/                    # Private stack, static host and demo materials
├── README.md
├── pnpm-workspace.yaml
└── compose.yaml                # PostgreSQL for local development
```
Local verification notes are kept in the ignored STATUS.md.

## Primary workflows and acceptance criteria
**Explore:** load a real workbook, select formula/input cells, view verified upstream/downstream dependencies and navigate to their sources. Cross-sheet links and absolute/relative references must be explicitly tested. Mark unsupported or partial coverage rather than asserting completeness.

**Compare:** start a baseline, edit an input, wait for calculations to settle, then show true before/after values. Rapid edits must never display stale comparisons. Support undo/redo.

**Experiment:** create isolated scenario from a baseline snapshot; modifying it does not change baseline. Discard leaves baseline untouched; apply produces a clearly versioned, persisted change.

**Visualize:** pin real workbook values to Impact Canvas, select a simple supported chart, and update it in response to workbook recalculations. Saved pins and restored values survive reload.

**Persist:** save/reopen projects and versions through the Java API with clear conflicts, errors, and validation. Seed demo data works without paid services or authentication.

## Design references
- Knotch: https://knotch.framer.ai/
- Reflex services: https://reflex-template.framer.ai/services

These are **directional inspiration**, not templates to clone. Aim for premium editorial rhythm, visually focused sections, restrained motion, meaningful interactive demos, crisp surfaces, and a serious technical workspace. See `PROMPTS.md` Prompt 02 for discovery and implementation requirements. Inspect any installed local UI/browser/design skills before starting UI work; record what is actually available.

## Implementation sequence
Follow `PROMPTS.md`, one numbered prompt at a time. The prompts cover discovery, product design, project setup, Java persistence, Univer integration, dependency engine, change tracking, scenarios, Impact Canvas, QA, and release. **Do not skip gate verification.**

## Local development

Use Node 24, pnpm 12.21.0, JDK 21 and PostgreSQL. The Gradle 9.7.1 wrapper is included. Set `JAVA_HOME` to the JDK 21 installation. Commands below run in PowerShell from the repository root. On POSIX use `pnpm` and `sh apps/api/gradlew` in place of the Windows launchers.

1. Copy `.env.example` to `.env` for local overrides. Defaults use PostgreSQL database/user `ripple`, local password `ripple_local`, host port 5433, API port 8080 and frontend origin `http://localhost:5173`.
2. With Docker Engine and Compose available, start PostgreSQL using `docker compose up -d --wait postgres`. Alternatively point the API at a dedicated local PostgreSQL database using the POSTGRES settings in `.env`. Flyway applies V1 through V3 for revisions, scenarios and canvas layouts. Hibernate validates that its mappings match that schema.
3. Install dependencies and start the API:

```powershell
pnpm.cmd install --frozen-lockfile
.\apps\api\gradlew.bat -p apps/api bootRun
```

4. From another root terminal, run `pnpm.cmd dev` and open [Ripple locally](http://localhost:5173). Overview and Projects use the same health query. Vite forwards relative `/api` requests to Spring. The status refreshes every 30 seconds while the page is active and offers Retry after failure.

```powershell
curl.exe -i http://localhost:8080/api/health
pnpm.cmd lint
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd build
.\apps\api\gradlew.bat -p apps/api test bootJar
```

With PostgreSQL healthy, curl returns HTTP 200 and `{"status":"UP"}`. The Gradle HTTP tests start PostgreSQL through Testcontainers by default. For the owner-approved native PostgreSQL path, create a dedicated empty test database and set the following environment variable before running Gradle. Tests create project data in that database.

```powershell
$env:RIPPLE_TEST_JDBC_URL = "jdbc:postgresql://127.0.0.1:55432/ripple_p05_tests"
.\apps\api\gradlew.bat -p apps/api test
```

The native test path defaults to user `ripple` and password `ripple_local`. Override with RIPPLE_TEST_DB_USER and RIPPLE_TEST_DB_PASSWORD when needed. Remove RIPPLE_TEST_JDBC_URL from the terminal environment to use Testcontainers again. Native verification used PostgreSQL 18.1. The repair tests also ran against PostgreSQL 18.3 in Testcontainers. Flyway validated all three migrations but warned that this PostgreSQL major was newer than its tested range.

The demo opens with seed data even when the API is unavailable. Edit Cost Inputs!B4 to change CAC. Choose a project name and Save revision, then Open saved project. Reload that project URL to read its saved snapshot. Save failures retain the open editor and expose Retry save. The same revision ID is reused after a lost response. Edits made during the request stay marked unsaved. A conflict offers review in a new tab or saving a separate project. Each successful new save appends a revision.

Stop the development servers with Ctrl+C and the Compose database with `docker compose stop postgres`. Its named volume retains data. A static frontend host must route `/api/*` to Java and other application paths to index.html.

Run `pnpm.cmd --filter @ripple/web test:e2e` with the API available for save/reload, native editing, snapshot, dependency and clipboard checks. Playwright looks for Chrome then Edge in /Applications on macOS, or Edge then Chrome in standard Windows install directories. Otherwise it uses Playwright Chromium. Install that fallback with `pnpm --filter @ripple/web exec playwright install chromium`. Set `E2E_BROWSER` to `chrome`, `msedge` or `chromium` to override detection. Keyboard tests use native platform shortcuts and wait for the copied value before pasting.

The runner starts Vite or reuses the server on `E2E_PORT` (default 5173). When changing ports, set Spring's `FRONTEND_ORIGIN` to the same origin, for example `http://localhost:15192`, and use the same `API_PORT` for Spring and Vite. Use a dedicated local database because these tests create real projects and scenarios.

The live OpenAPI document is at `/api/openapi`. Refresh the checked-in schema and generated web contracts after changing transport DTOs.

```powershell
curl.exe -f http://localhost:8080/api/openapi -o apps/api/openapi.json
pnpm.cmd --filter @ripple/web api:types
```

### Java learning notes

Calculation stays in the browser because Univer owns formula evaluation and native editing/history. [WorkbookAdapter.saveSnapshot](apps/web/src/workbook/adapter.ts) waits for applied results and captures native data. Java validates the envelope and preserves the workbook as JSONB.

Follow one save through the actual code:

1. [ProjectController.save](apps/api/src/main/java/dev/ripple/projects/ProjectController.java) decodes the SaveRevision record. `@Valid` checks the request before the service runs. A record is a Java runtime data class with constructor/accessors, while a TypeScript interface supplies compile-time checking.
2. [ProjectService.save](apps/api/src/main/java/dev/ripple/projects/ProjectService.java) uses `@Transactional` to surround the operation with one database transaction. Spring's proxy opens and commits it, or rolls it back if the operation fails. Compare this with an explicit database transaction callback in Node.
3. [ProjectRepository](apps/api/src/main/java/dev/ripple/projects/ProjectRepository.java) requests a row lock. Spring Data generates the repository implementation. The service checks the expected head and the request's revision ID, then persists through RevisionRepository.
4. [ProjectEntity](apps/api/src/main/java/dev/ripple/projects/ProjectEntity.java) and RevisionEntity use `@Entity` to map Java objects to tables. Their protected no-argument constructors let JPA hydrate database rows. Revision workbook data uses Hibernate's JSON mapping. Flyway's [V1 migration](apps/api/src/main/resources/db/migration/V1__projects_and_revisions.sql) creates the real PostgreSQL constraints.
5. After commit, the controller returns a revision DTO. The web mutation records the receipt and refreshes the project list. The editor's captured generation determines whether later edits still need saving.

Create and read an empty project with curl. The file avoids PowerShell's native argument quoting ambiguity.

```powershell
$projectId = [guid]::NewGuid().ToString()
$bodyPath = Join-Path $env:TEMP "ripple-create-project.json"
[IO.File]::WriteAllText($bodyPath, (@{ id = $projectId; name = "Learning project" } | ConvertTo-Json))
curl.exe -i --json "@$bodyPath" http://localhost:8080/api/projects
curl.exe http://localhost:8080/api/projects/$projectId
```

Expect HTTP 201, revisionNumber 0 and a null headRevisionId. Open it from Projects and save a workbook to create its first revision. [ProjectPersistenceTest](apps/api/src/test/java/dev/ripple/ProjectPersistenceTest.java) tests the corresponding create/save/reopen request chain, validation, migration and conflicts.

**Ten-minute persistence exercise.** Change the curl body's name to whitespace and send it again. Observe the 400 response, locate `@NotBlank` in ApiContracts and its assertion in ProjectPersistenceTest, and explain why the service cannot insert that invalid name. Then read the concurrent-writers test and identify the repository lock that makes exactly one save succeed.

**Five-minute layer exercise.** Identify the method that captures the workbook, the method that waits for applied calculations, and the existing Java method that handles GET /api/health. Trace each caller. Explain why adding a financial formula to the seed requires no Java arithmetic.

[RippleApplication](apps/api/src/main/java/dev/ripple/RippleApplication.java) calls `SpringApplication.run`. The `@SpringBootApplication` annotation enables component discovery and auto-configuration, including the embedded HTTP server. In Express you would usually instantiate the server and attach each handler yourself.

[HealthController](apps/api/src/main/java/dev/ripple/HealthController.java) uses `@RestController` to register an HTTP handler whose return value Spring serializes as JSON. Spring passes its managed Actuator `HealthEndpoint` into the constructor (dependency injection). The nested `HealthResponse` record supplies a constructor and accessor for the response field at runtime. A TypeScript interface alone disappears during compilation.

**Follow a request.** Vite proxies GET /api/health to the controller. Actuator aggregates its health contributors, including a JDBC connection check against PostgreSQL. The controller maps UP to HTTP 200 and other states to 503. The React client validates the JSON before displaying “API connected.” This slice needs no business service or JPA repository. Flyway runs during startup.

**Ten-minute exercise.** Read [HealthControllerTest](apps/api/src/test/java/dev/ripple/HealthControllerTest.java). Temporarily add a `service` field with value `ripple-api` to the record, adjust the controller and test expectation, then run the Gradle test and curl commands above. Compare the JSON keys with the record components. Revert your exercise changes when finished.

### Java learning notes for dependency indexing

The actual [DependencyIndex](apps/web/src/dependencies/index.ts) uses `Map<string, Set<string>>` to map a canonical input-range ID to unique consuming formula IDs. Java's equivalent is `Map<String, Set<String>>`, commonly backed by `HashMap` and `HashSet`. TypeScript uses `get`, `set` and `has`. Java uses `get`, `put` and `containsKey`, with `computeIfAbsent(id, key -> new HashSet<>()).add(consumer)` for the insert-or-create operation. Both versions use a visited set for traversal and an active-path set for cycle detection. Neither structure calculates formulas.

**Files to read.** Follow `WorkbookAdapter.collectDependencies` into the index constructor, `neighborhood` and `hasCycle`, then compare the duplicate-edge and cycle tests in [index.test.ts](apps/web/src/dependencies/index.test.ts).

**Request boundary.** Graph interaction stays in React → adapter → Univer → TypeScript index. No Java request is needed to explore an open workbook. Saving still follows ProjectController → ProjectService → repositories → PostgreSQL and returns an immutable revision DTO. Java persists snapshots without interpreting their formulas.

**Five-minute exercise.** On paper or in a scratch Java file, create a `Map<String, Set<String>>` with A1 → B1 twice, then B1 → A1. Check that A1 has one consumer. Explain why a visited set stops repeated traversal and why a second active-path set detects the cycle. Do not add a backend graph endpoint.

## Saved scenarios (Prompt 08)

Save the demo as a project and choose **Open saved project**, then **Branch saved revision**. The branch always starts from the persisted revision. Change CAC, inspect the baseline/current rows, rename the scenario and choose **Save scenario**. Refresh preserves the saved draft. **Discard scenario** asks for confirmation and returns to the unchanged project; **Apply scenario** creates a new immutable revision and retains the scenario's applied-revision link. Apply requires saved changes and an unchanged project head. A 409 preserves the open grid and provides a link to inspect the saved scenario in another tab; compare before reloading, since reload replaces local unsaved edits. This version does not merge conflicting drafts automatically.

Scenario switching recreates the editor from detached snapshots. While the draft and base revision load, Ripple disables workbook, scenario and canvas editing. A delayed SDK edit cancels the switch and keeps the current workbook open. Existing unsaved changes must be saved before switching. Univer 1.5.2 owns calculation. Java persists bounded JSON snapshots.

When a branch response is lost, repeat **Branch saved revision** with the same name in the same editor. Ripple reuses the scenario ID for that attempt. Changing the name or reloading starts a new attempt. API clients can supply an optional UUID `id` on the branch request. The existing scenario primary key prevents duplicate inserts. A matching untouched draft returns the original receipt. A changed or closed draft returns 409. Clients omitting the ID still receive a server-generated ID and cannot safely replay the request.

Save, apply and discard retain their version checks. A retry after a successful commit with a lost response returns 409. Review the saved state before taking further action.

### Java learning notes: scenario transactions and conflicts

Read [ScenarioController](apps/api/src/main/java/dev/ripple/projects/ScenarioController.java), [ScenarioService](apps/api/src/main/java/dev/ripple/projects/ScenarioService.java), [V2 migration](apps/api/src/main/resources/db/migration/V2__scenarios.sql) and [ScenarioTest](apps/api/src/test/java/dev/ripple/ScenarioTest.java).

A POST to `/api/projects/{projectId}/scenarios/{scenarioId}/apply` flows through controller validation into `ScenarioService.apply`. Its `@Transactional` boundary locks the scenario row using `SELECT FOR UPDATE`, checks its expected version and OPEN status, then calls `ProjectService.save`. That service uses the existing JPA repositories and project lock to require the base revision still be the current head. PostgreSQL inserts the revision and records the scenario's applied revision in one transaction. A conflict rolls back both changes. Scenario SQL uses Spring's injected `JdbcTemplate` directly; there is no separate scenario repository or JPA entity. This keeps the small set of explicit locking queries visible and shares the existing transaction manager.

In Node this resembles an explicit transaction callback with parameterized SQL and row locks. Spring's proxy starts/commits the transaction around the public service call; throwing the runtime `ApiException` causes rollback. Java records are real immutable DTO objects, while TypeScript types disappear at runtime. `@Valid`, `@NotBlank`, `@PositiveOrZero` and `@NotNull` reject invalid HTTP bodies before mutation. A record containing a JSON tree is not deeply immutable; persisted revisions and detached SDK snapshots provide that isolation here.

**Five-minute branch exercise.** In [ScenarioTest](apps/api/src/test/java/dev/ripple/ScenarioTest.java), run `concurrentBranchRetriesReturnOneDraftAndRejectDifferentContent`. Compare the ID reused by the first two POSTs with the fresh UUID. Follow [ScenarioService.branch](apps/api/src/main/java/dev/ripple/projects/ScenarioService.java) to see how PostgreSQL handles concurrent requests inside Spring's transaction.

**Ten-minute conflict exercise.** On a disposable local project, replace the IDs and port in these PowerShell commands:

```powershell
$root = 'http://localhost:8080/api/projects/PROJECT_ID/scenarios'
$draft = Invoke-RestMethod -Method Post -Uri $root -ContentType 'application/json' -Body '{"baseRevisionId":"REVISION_ID","name":"Concurrency exercise"}'
curl.exe -i "$root/$($draft.id)"
curl.exe -i -H 'Content-Type: application/json' --data-raw '{"version":99}' "$root/$($draft.id)/discard"
# Expect 409. The scenario remains OPEN at version 0.
curl.exe -i -H 'Content-Type: application/json' --data-raw '{"version":0}' "$root/$($draft.id)/discard"
# Expect 200 and DISCARDED. Repeating version 0 returns 409.
```

Find the matching assertions in `ScenarioTest.lifecycleAndConflicts`, then explain why two concurrent saves using the same version produce one 200 and one 409. Run `apps/api/gradlew.bat -p apps/api test` with the native PostgreSQL test variables described above, or without `RIPPLE_TEST_JDBC_URL` when Docker is available for Testcontainers.

## Impact Canvas (Prompt 09)

In a saved project, select **Profit** in Model outputs, follow **Impact Canvas**, and choose **Pin selected cells**. The Metric view displays the cell's real formatted result and a baseline/current table. Choose Bar comparison for a numeric cell or select a contiguous numeric row/column in Univer for a bar/line series. Line charts follow cell order, not inferred dates. Select compatible units; Ripple cannot infer business units from arbitrary formulas.

Use **Move earlier/later**, **Remove** and each pin's **View** control, then **Save canvas**. The layout is shared across a project's scenarios and survives reload. Workbook/scenario edits have their own save buttons: canvas saves store references and presentation only. An unsaved canvas blocks scenario switching/apply/discard until saved. Demo pins are a local preview until a project exists. A conflict retains local pins and offers **Review saved layout**, followed by an explicit replacement action.

Values come from the pinned Univer 1.5.2 SDK after calculation results apply. Charts never interpolate financial values during animation; Motion uses only a brief pin-entry opacity transition and disables it for reduced motion. Tables and chart descriptions expose the same baseline/current numbers to assistive technology. Chart baselines use captured revision values in a scenario and opening values in a normal project session.

Limits: 12 pins, 60 cells per series, a single row/column per pin, 720 current-cell reads per refresh at maximum capacity. Numeric-looking text, blanks, booleans and formula errors are not coerced to numbers. Invalid current series suppress the chart while keeping the cell table. Missing numeric baseline values remain gaps. Removed sheets or a different workbook ID leave an unavailable pin; no substitute data is supplied. Pins follow addresses, not moving cells after structural edits. Review them after inserting/deleting rows or columns.

### Java learning notes: JSON configuration persistence

Read [CanvasContracts](apps/api/src/main/java/dev/ripple/projects/CanvasContracts.java), [CanvasController](apps/api/src/main/java/dev/ripple/projects/CanvasController.java), [CanvasService](apps/api/src/main/java/dev/ripple/projects/CanvasService.java), [V3 migration](apps/api/src/main/resources/db/migration/V3__impact_canvas.sql) and [CanvasTest](apps/api/src/test/java/dev/ripple/CanvasTest.java).

`impact_canvases` has one row per project: a foreign-key primary key, schema version, optimistic version, bounded JSONB pin array and update time. Array position defines card order. JSONB fits this small configuration because the UI saves the whole ordered layout; it avoids pin/order join tables and partial-update ordering conflicts. Normalized child rows would be preferable for independently queried pins or large collaborative layouts. Neither design should store duplicated live formula results.

The HTTP request flows through `CanvasController` → validated record DTO → `CanvasService.save` transaction → `ProjectRepository.lockById` and parameterized `JdbcTemplate` SQL → PostgreSQL → Canvas response → generated TypeScript contract. The project lock serializes initial insertion as well as subsequent writes. Expected-version comparison rejects stale layouts with 409; retrying the identical most recent write returns its receipt. Unlike a TypeScript interface, Java's record exists at runtime, and Bean Validation checks its nested pins before the service runs.

**Ten-minute exercise.** On a disposable project with no pins, read its version, save an empty layout, then try a stale version with different content. Observe 409, inspect `CanvasTest.concurrentFirstWritersCannotOverwriteEachOther`, and locate the check that prevents overwrite. Change an address to `A1:B2` and verify HTTP 400 instead. The API only validates references/configuration; the browser verifies source existence and numeric compatibility against the open SDK workbook.

```powershell
curl.exe -i http://localhost:8080/api/projects/PROJECT_ID/canvas
# For a new canvas only (expectedVersion must match the GET response):
curl.exe -i -H 'Content-Type: application/json' --data-raw '{"expectedVersion":0,"schemaVersion":1,"pins":[]}' http://localhost:8080/api/projects/PROJECT_ID/canvas
pnpm.cmd --filter @ripple/web test:e2e canvas.spec.ts
```

Library references checked: [Univer applied results](https://docs.univer.ai/guides/sheets/features/core/formula), [Recharts animation controls](https://recharts.github.io/en-US/guide/animations/), [Motion reduced-motion hook](https://motion.dev/docs/react-use-reduced-motion). Installed chart packages are Recharts 3.11.3, Motion 14.14.0 and React-is 19.2.4. Current Univer docs describe 1.6.2; installed 1.5.2 declarations and runtime tests remain authoritative for Ripple.

## Formula investigation (Prompt 10)

Selected-cell context shows the actual formula and settled SDK display value. For a range it describes the top-left cell. Broken `#REF!` tokens outside quoted strings/sheet names are identified; error-looking results are labeled cautiously because a formula can return the same text. Dependency coverage stays conservative: static A1, mixed/absolute and cross-sheet references are checked, while `INDIRECT`, `OFFSET`, named/external/structured/spilled references and unverified functions remain **not fully analyzed**. Cycle indications apply only to the bounded displayed graph. The view is capped at 60 nodes, 120 links and four steps; impact capture supports 10,000 populated cells.

Impact rows expose the possible address path separately from the observed value difference. **Show changed cell in sheet**, graph reference buttons and Canvas source buttons select and focus the real grid. Native undo/redo and editing shortcuts remain Univer's responsibility; Ripple adds no global shortcut interception.

At phone/tablet widths, **Sheet / Inspect / Canvas** switches the visible surface while keeping the same SDK instance and unsaved state. Desktop retains the workbook and investigation margin. Navigation away from dirty workbook/scenario/canvas state asks for confirmation; browser reload uses the browser's own unload warning. Saving remains explicit. Discard confirmation starts on **Keep editing**, traps Tab within its controls, supports Escape and restores trigger focus.

### Java learning notes: exceptions become recovery choices

Read [ApiErrors](apps/api/src/main/java/dev/ripple/projects/ApiErrors.java), [ApiException](apps/api/src/main/java/dev/ripple/projects/ApiException.java), [projects-api.ts](apps/web/src/projects-api.ts), and [useProjectSave](apps/web/src/workbook/useProjectSave.ts). `@RestControllerAdvice` is Spring's shared HTTP exception boundary, similar to Express error middleware. `@ExceptionHandler` selects a handler by exception type; the returned `ResponseEntity` sets both status and the serialized error record. Generated TypeScript contracts describe wire shapes, while the HTTP client checks the error message at runtime and throws `ApiFailure`.

A revision request flows through ProjectController validation → ProjectService transaction → ProjectRepository/RevisionRepository → PostgreSQL. A stale expected revision throws ApiException; advice returns 409; the client preserves the open workbook and offers review or save-as-copy. A database access failure maps to 503 with retry guidance. The new navigation confirmation protects that retained local work. No Java formula calculation or new API schema was introduced in Prompt 10.

**Five-minute exercise.** Run `curl.exe -i http://localhost:8080/api/projects/not-a-uuid`. Expect 400, find the `MethodArgumentTypeMismatchException` handler, and compare it with the invalid-identifier assertion in [ProjectPersistenceTest](apps/api/src/test/java/dev/ripple/ProjectPersistenceTest.java). Then inspect the stale-write browser case in `apps/web/e2e/persistence.spec.ts`: identify why 409 offers review rather than silently retrying with the newest revision ID. Do not change the expected version to bypass the conflict.

## Engineering principles

- Verify installed Univer APIs before using them. SDK behavior is authoritative, not README promises.
- Prefer integration tests proving actual spreadsheet calculations and persistence over UI mocks.
- Use precise change explanations grounded in cell references and recorded values.
- Treat scenario snapshots as immutable baselines; isolate all experimental edits.
- Accessible controls, reduced motion, helpful empty/loading/error states and realistic seeded data are required.
- Document limitations around dynamic arrays, `INDIRECT`, volatile formulas, external links, large ranges and cross-sheet references.
- Every milestone updates `STATUS.md` and teaches one relevant Java concept using the real code.

## Sources and upstream
- Univer: https://github.com/dream-num/univer
- Univer React integration: https://docs.univer.ai/guides/sheets/getting-started/integrations/react
- Univer installation: https://docs.univer.ai/guides/sheets/getting-started/installation
- TanStack Router Vite integration: https://tanstack.com/router/latest/docs/installation/with-vite
- Univer contribution guide: https://github.com/dream-num/univer/blob/dev/CONTRIBUTING.md

## Open-source contribution plan
Start with keyboard focus after external range activation in Univer 1.5.2. In Chrome the project-name input retained focus after selecting Financials B8. Ripple currently targets a mount-specific canvas selector to restore ArrowDown and F2. Reproduce against the current upstream version and ask for a documented public focus handoff before proposing an API change. No upstream submission has been made.
