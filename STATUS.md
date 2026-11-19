# Ripple status · 2026-11-19

## Prompt 05 · Real project and revision persistence

Implemented Java persistence and the save/reopen flow. V1 creates projects and immutable JSONB workbook revisions. JPA repositories and the transactional service enforce an expected head, serialize writers with a project row lock, and replay an identical revision ID without adding history. DTOs, bounded JSON validation and typed error responses cover invalid requests, not-found, conflicts and storage failures. Project metadata is paginated. OpenAPI 3.0 is exported in apps/api/openapi.json and generates apps/web/src/api-schema.d.ts using openapi-typescript 7.10.1.

The editor uses real TanStack Query requests for project discovery, save receipts and reopen. A failed save retains its request and the open workbook. A retry after a lost acknowledgement returns the committed revision while later edits stay unsaved. A stale tab can review the current saved workbook or explicitly create a separate project. Calculation writes are distinguished using the SDK's exported sourceFormulaData field so a reopened workbook remains clean. A new browser assertion reproduced the earlier false-unsaved label, then passed after the fix.

| Verification command / action | Result |
| --- | --- |
| JDK 21 + RIPPLE_TEST_JDBC_URL pointing at ripple_p05_tests, gradlew.bat -p apps/api test bootJar | Ten HTTP integration tests passed against native PostgreSQL 18.1. Flyway validation, JPA schema validation, create/list/get, JSONB reopen, invalid/malformed/deep/oversized input, UUID validation, cross-project 404, explicit expected-head presence, stale conflict, concurrent writers and concurrent retries executed. |
| curl against isolated API port 8081 | Create returned 201 with revisionNumber 0 and null head. GET returned the created project. OpenAPI exported successfully and its nullable IDs generated correctly. |
| pnpm.cmd --filter @ripple/web api:types | Generated web contracts from the live Java schema. |
| pnpm.cmd typecheck, pnpm.cmd test, pnpm.cmd build | Strict TypeScript and production build passed. Five frontend tests passed. The existing lazy SDK chunk-size warning remains. |
| API_PORT=8081, E2E_PORT=5175, pnpm.cmd --filter @ripple/web test:e2e | Six Edge tests passed. Three persistence cases cover native edit → save → project route → reload with formulas/formats; committed response loss/retry with later edits preserved; and stale-tab conflict/save-as-new-project. The three Prompt 04 editor checks also passed. |
| Visual review | [Saved desktop](docs/evidence/prompt-05/saved-desktop.png) and [saved mobile](docs/evidence/prompt-05/saved-mobile.png) were captured. A 390px layout check passed. New evidence remains under the user-ignored docs directory. |

**Approved environment deviation.** Docker is unavailable. The owner explicitly chose native PostgreSQL for this milestone. The isolated verification servers on ports 8081 and 5175 were stopped after testing. The dedicated native databases remain available for inspection. The same integration test classes default to a real Testcontainers PostgreSQL 18.3 container when RIPPLE_TEST_JDBC_URL is absent. That container path is implemented and unverified locally. Native tests use a dedicated database, and the mode is a Gradle test input so switching it does not reuse the other mode's result.

**Limits and decisions.** Snapshot metadata is version 1 / Univer 1.5.2. Requests are capped at 6 MiB, snapshots at 5 MiB, JSON depth at 128, sheets at 64 and populated cells at 100,000. Native resources are preserved opaquely after structural checks. Broader SDK resource validation and version migration remain future work. No server-side formula evaluation was added.

The [architecture](docs/ARCHITECTURE.md#implemented-in-prompt-05) describes schema, locking, idempotency and payload boundaries. [README Java learning notes](README.md#java-learning-notes) follow ProjectController → ProjectService → ProjectRepository / RevisionRepository → PostgreSQL, explain records, @Entity, @Transactional and Flyway, provide tested curl requests and a ten-minute validation exercise. Existing Prompt 03/04 work and the design direction were preserved.

## Prompt 04 · Real Univer editor

Completed the editor milestone on feat/ripple-foundation. Projects opens /demo with the native open-source Sheets Core editor. The three-sheet financial model includes CAC, customers, revenue, profit and cash runway. Formulas and numeric results come from Univer. The workbook adapter owns initialization, selection/range navigation, reads/writes, subscriptions, applied-result waits, native history and JSON capture/load. Capture is in memory. Restore recreates the editor from a detached versioned snapshot. The React lifecycle cancels the initial StrictMode setup before allocating an instance, then disposes subscriptions and the private host at cleanup.

| Verification | Observed outcome |
| --- | --- |
| pnpm.cmd install --offline --frozen-lockfile | Completed after installing @univerjs/presets and preset-sheets-core 1.5.2, RxJS 7.8.2 and Playwright 1.58.2. All selected Univer runtime packages resolve to 1.5.2. Protobufjs's optional build script is explicitly disabled. |
| pnpm.cmd test | Five tests passed, including detached snapshot, payload bound and sheet-identity validation. |
| pnpm.cmd typecheck and pnpm.cmd build | Strict TypeScript includes the adapter and browser tests. Production build passed with the SDK chunk-size warning. |
| pnpm.cmd --filter @ripple/web test:e2e | Three Edge browser tests passed. Native edit changes profit -5000 → -8000 and runway 48 → 30 months. Undo/redo, capture/fresh-instance restore, rapid edits, cross-sheet navigation, range selection, route unmount/remount, quoted/absolute/mixed refs, native copy/paste, rename, errors, zero, cancel and no-op paths executed. |
| Public dependency spike | A1 queries return direct consumers including B1. Querying B1 finds C1. Literal source cells have no formula tree. Renaming updates the formula qualifier. Details and limits are in the [runtime matrix](docs/FEASIBILITY.md#prompt-04-runtime-capability-matrix) and [raw evidence](docs/evidence/prompt-04/sdk-spike.json). |
| Production preview on port 5174 | Real model computed -5000 profit. Developer diagnostics and window.rippleEditor were absent. No uncaught JavaScript errors during editor initialization. |
| Visual inspection | Reviewed [desktop](docs/evidence/prompt-04/editor-desktop.png) and [390px](docs/evidence/prompt-04/editor-mobile.png) screenshots. Native scroll confines the sheet horizontally. Outputs and diagnostics wrap below on small screens. Corrected global header styling that had affected Univer's toolbar. |

**Known limits.** Five MiB local snapshot bound, no database-backed workbook save yet. Native plain-text paste can replace number formatting. The roughly 6.5 MB editor chunk is isolated from the initial route but still needs later performance work. SheetValueChanged includes calculation writes, so its generation is an observation counter. Tested applied-result behavior covers this synchronous OSS subset. Dynamic refs, spills, volatile formulas, external books, worker execution and async custom functions retain incomplete coverage. Full screen-reader verification and long-session leak profiling await QA.

Used the existing Impeccable guidance, the React quality checklist, official Univer React/formula documentation, installed declarations/ESM, local Playwright tests and Playwright MCP. Univer documentation MCP tools remain unavailable in this session. Kept the existing user additions that ignore docs/ and .impeccable/. New evidence is stored locally under the ignored docs directory. No backend code changed or Java tests rerun in this frontend milestone.

**Java learning notes.** Calculation belongs to the browser's real SDK. The current Java controller handles health. Prompt 05 will accept the adapter's snapshot through a controller, service and repository and store it transactionally. The [README exercise](README.md#java-learning-notes) asks the owner to identify the snapshot method, applied-result wait and current health handler and explain each layer's responsibility.

## Prompt 03 · Runnable foundation

Overview and Projects run in Vite with strict TypeScript, React, TanStack Router/Query, Tailwind tokens and locally bundled fonts. A validated health response drives loading, connected and retry states. Spring Boot 3.5.16 serves GET /api/health using Actuator's database-backed health and a JSON record. Gradle 8.14.3 wrapper, validation, JDBC, PostgreSQL, Flyway, local CORS, Compose and .env.example are in place. The project list describes the current storage state. No workbook or revision functionality was added.

| Verification | Outcome |
| --- | --- |
| pnpm.cmd install, then pnpm.cmd install --offline --frozen-lockfile | Locked install confirmed with pnpm 12.21.0 and Node 24.18.0. |
| pnpm.cmd typecheck, pnpm.cmd build, pnpm.cmd test | Strict check and production build passed. Both route/health tests passed, including malformed-response recovery. |
| gradlew.bat -p apps/api clean test bootJar | Built the executable JAR. Two random-port Spring HTTP integration tests passed against PostgreSQL, including denied CORS preflight. Flyway validated the empty application migration set and initialized its history. |
| gradlew.bat -p apps/api bootRun, pnpm.cmd dev, curl.exe -i http://localhost:8080/api/health | Started the servers. HTTP 200, application/json, Cache-Control no-store and body {"status":"UP"}. |
| Playwright on localhost:5173 | Observed the real proxied health response, navigated to Projects, reloaded that deep link, and returned to Overview. A held request displayed Checking API. An injected 503 displayed Retry and retry reached real Java. Projects fit at 320px. |
| Screenshots | [Desktop overview](docs/evidence/prompt-03/overview-desktop.png), [desktop projects](docs/evidence/prompt-03/projects-desktop.png), [mobile overview](docs/evidence/prompt-03/overview-mobile.png), [mobile projects](docs/evidence/prompt-03/projects-mobile.png). |
| Compose and CORS | Standalone Docker Compose v2.40.3 validated the file with `-f compose.yaml config --quiet` (exit 0). A real OPTIONS request returned HTTP 200 and allowed the configured localhost frontend origin. |

**Environment.** System Java is 17. Used portable Temurin 21.0.13+9 and the Gradle wrapper for verification. Docker Engine and WSL were unavailable. Started an isolated native PostgreSQL 18.1 cluster on 127.0.0.1:55432 for the tests and local preview. This avoids changing the installed database service. For the same local session, use JAVA_HOME=%TEMP%/ripple-p03-jdk21/jdk-21.0.13+9 and POSTGRES_PORT=55432. Normal setup and the Java exercise are in [README](README.md#local-development). Container startup remains unverified. After stopping the preview, stop its disposable database with `& "C:/Program Files/PostgreSQL/18/bin/pg_ctl.exe" -D "$env:TEMP/ripple-p03-pg-4edaacb2-7d17-48c7-9965-19a8e64fe195/data" stop`.

**Prompts 01 and 02 completed as documentation milestones.** [Design specification and acceptance checklist](docs/DESIGN.md) records the selected direction and planned user flows. [SDK feasibility](docs/FEASIBILITY.md) records the 1.5.2 public surface, license boundary, unknowns and Prompt 04 checks. [Architecture](docs/ARCHITECTURE.md) proposes the first save/reopen slice, transaction boundaries and a one-page Java glossary.

## Repository and tools observed at Prompt 01

At entry, local branch `master` tracked `origin/master` at local HEAD `e8854de`. The working tree contained README.md, LICENSE, .gitignore and the pre-existing untracked AGENTS.md and PROMPTS.md. STATUS.md was absent. There were no application directories, package manifests, lockfiles, Gradle wrapper, migrations or tests. Prompt 01 added documentation only.

| Check run | Observed outcome |
| --- | --- |
| `Get-Content -Raw` on AGENTS.md, README.md and PROMPTS.md, `Test-Path STATUS.md`, `rg --files --hidden -g '!.git'`, `git status --short --branch`, `git log -1 --oneline` | Repository contents and initial Git state as above. |
| `Get-Command`, `node --version`, `npm.cmd --version`, `pnpm --version`, `pnpm.cmd --version`, `git --version` | Node 24.18.0, npm 11.6.4, pnpm 12.21.0, Git 2.47.0.windows.2. PowerShell blocked the pnpm.ps1 shim. The .cmd shim worked. |
| `java -version`, `javac -version`, JAVA_HOME, JavaSoft registry and common installation/cache directory inspection | Oracle runtime and compiler 17.0.13, JAVA_HOME points to jdk-17. Gradle's JDK cache also contains Adoptium 17. No 21+ JDK found in the locations inspected. |
| `docker --version`, `docker compose version`, `gradle --version`, wrapper-cache file search | Docker and Gradle commands unresolved on PATH. A Gradle 8.14.3 distribution with gradle.bat exists in the user cache. Docker engine availability and the cached Gradle executable were not runtime-tested. |
| `npm.cmd view` for the four Univer packages in FEASIBILITY | Initial sandbox registry access failed with EACCES. Approved registry read returned version, license and peer metadata. |
| `npm.cmd pack` for engine-formula, sheets-formula and preset-sheets-core at 1.5.2 with `--ignore-scripts`, `tar -xzf`, `rg` on extracted manifests, declarations and ESM | Examined release artifacts in a temp directory. Confirmed facade imports, dependency-tree types, downstream query implementation and the applied-result wait. No project dependencies installed. |
| Official web guide/reference opens, tagged-source reads and text searches | Reached the linked React, Sheets, Formula, selection, events, upstream licensing, Router, Vite, Boot, Gradle and JPA materials. One raw engine source URL missed the web cache. The npm release declarations and ESM supplied the version-specific evidence. |

## Skills, MCPs and browser availability

Directory inspection found local UI skills including design-taste-frontend, impeccable, apple-design, emil-design-eng, break-ui, mobile-native, prototype, animate, choreograph and review-animations. The catalog also exposes system, Vercel, Sites, visualization, plugin-management, Chowdeck and Work Pets skills. No skill workflow was invoked for this research. The session exposes Playwright and Figma MCPs and Codex Apps tools including GitHub, Vercel, Sites, document control, search and plugin management. Exposure alone does not verify account access. No standalone playwright or agent-browser command resolved on PATH.

Used PowerShell, npm, ripgrep, Git, built-in web research and Playwright MCP. Browser navigation and viewport screenshots succeeded for [Knotch](https://knotch.framer.ai/) and [Reflex Services](https://reflex-template.framer.ai/services). Temporary screenshot evidence is under `%TEMP%/ripple-reference-check-7963df20-f54f-498e-8556-09f08359884e/` in `page-2026-11-19T08-11-08-632Z.jpeg` and `page-2026-11-19T08-11-13-270Z.jpeg`, respectively. Prompt 02 owns the full design inspection.

## Prompt 01–02 handoff (historical)

- Run Prompt 03 next. Verify prerequisites again and build the routed browser-to-Java health slice.
- Before Prompt 03 verification, make a compatible JDK 25 or 21 and Docker/Compose engine available, select a compatible wrapper and run a real browser-to-Java health request.
- In Prompt 04, execute the scoped dependency query, rapid-edit/result-applied trace, selection, native undo/redo and isolated snapshot round-trip in [FEASIBILITY](docs/FEASIBILITY.md). Workbook behavior, performance and the exact install/build combination remain unverified.
- There is no runnable Ripple feature or known application test result. Frontend builds, SDK execution, Java tests, Flyway and Testcontainers await their milestones.

## Prompt 02 evidence

Read the project instructions, runbook, feasibility, architecture and prior status. Git inspection and file inventory found a specification repository with no app or test manifests. Inspected local skill directories and the active MCP catalog. Used Impeccable 4.9.1 (context command, shape/new-work and operate guidance), Playwright MCP, image inspection and official web references. Other available local design skills included impeccable's neighboring emil-design-eng, mobile-native, break-ui and design-taste-frontend. Figma MCP was exposed. The context launcher found no existing visual implementation or standalone PRODUCT.md. The repository brief supplied product context for the requested design document.

Playwright navigated, resized, scrolled, inspected computed styles, exercised disclosure and captured both reference sites at 1440 × 900 and 390 × 844. In Univer's public editable comparison, F2, Ctrl+A, replacement text and Enter changed E4 from 18 to 7, recalculated F4 from 6 to 17 and advanced selection. Ctrl+Z restored the original values. The nine reviewed JPEGs are linked from [DESIGN.md](docs/DESIGN.md). These are upstream browser observations. The Ripple editor lifecycle, keyboard behavior, accessibility, layout and demo timing await implementation and verification.

Commands included Get-ChildItem, Get-Content, rg --files, git status, impeccable.cmd context and local Markdown link checks. Outputs comprise the design specification, the reference evidence and this status update. No app build or application test suite exists at this milestone.

## Univer SDK checkpoint before Prompt 03

Rechecked npm with `npm.cmd view` for both entry packages and the two formula packages. All four reported 1.5.2, Apache-2.0 and the official dream-num/univer repository. The checkout still has no installed project SDK. The current React/Vite, formula, event, snapshot and licensing references support the existing feasibility matrix. MCP discovery exposed no Univer tools. Optional connection instructions and the dependency-source decision are recorded in [FEASIBILITY.md](docs/FEASIBILITY.md).

Ready to **start** Prompt 03. The current Java command still reports 17.0.13 and Docker is still absent from PATH. Verifying the foundation requires the project-approved JDK and a usable Docker/Compose environment. Testing the installed SDK, graph completeness, applied-result ordering and isolated restore remains with Prompt 04.

## Exact next prompt

Prompt 06 - Correct, bounded dependency graph index

```text
Study current Univer formula APIs/source and docs/FEASIBILITY.md before implementation. Design and implement a typed dependency indexing layer that derives formula precedents from *actual Univer workbook formulas*, not from hardcoded demo data. Prefer verified public SDK dependency APIs if adequate; otherwise use a well-tested parser/indexer for a precisely documented supported subset. Cover A1 references, absolute/mixed references, rectangles/ranges, multiple sheets, quoted sheet names, cycles and duplicate edges. Show node identifiers containing workbookId/sheetId/address, and track graph confidence/completeness per formula.

Do not claim dynamic arrays, INDIRECT, OFFSET, external workbook references, spills or named ranges are supported unless verified. Mark unknown/dynamic dependencies; never silently show an incomplete graph as comprehensive. Keep performance reasonable for medium-sized sheets: incremental rebuild where feasible, caps/debounce, and no rendering every cell as a node.

Create the Dependency Explorer UI with @xyflow/react: focused upstream/downstream graph, zoom/fit, path highlighting, selected cell details, keyboard navigation and click-to-select cell in Univer. Link to the selected cell and show references visibly.

Add deterministic unit tests for parser/indexer edge cases, cycles and cross-sheet refs; Playwright test with real workbook selection proving the graph's references. Verify builds. Update docs/limitations and STATUS.md. Java learning: short comparison of TS graph indexing vs a Java Map/Set implementation, with a tiny Java exercise (no scope creep). STOP.
```
