# Ripple

**See the impact of every change.**

Ripple is an interactive spreadsheet debugger and scenario explorer built with the open-source **Univer Office SDK**. It helps people answer: **“If I change this cell, what else changes, and why?”**

> **Foundation milestone.** The overview and projects routes share a live connectivity indicator backed by a Spring Boot HTTP endpoint and PostgreSQL. The workbook workflows below describe subsequent milestones.

## The problem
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

## Proposed technical stack
| Layer | Tooling | Responsibility |
| --- | --- | --- |
| Frontend | Vite, React, strict TypeScript, TanStack Router + Query | Application UI, data fetching, navigation |
| Spreadsheet | Univer Sheets Core preset | Workbook editing, calculation, snapshots |
| Graph | `@xyflow/react` | Dependency navigation and change paths |
| Visualizations | Recharts, Motion | Small impact charts, metric transitions |
| Design | Tailwind CSS, accessible primitives | Responsive UI and interaction patterns |
| API | Java (prefer Java 25 LTS if available), Spring Boot, Gradle | Projects, snapshots, scenarios, revisions, validation |
| Data | PostgreSQL, Flyway, Spring Data JPA | Persistent project and workbook versions |
| Integration | OpenAPI-generated TS types when practical | Typed frontend/backend contract |
| Quality | Vitest, Testing Library, Playwright, JUnit 5, Testcontainers | Functional and regression verification |

Java runs the API; Univer runs inside the web application. Java does **not** reimplement or calculate the workbook formulas.

## Intended repository structure
```text
ripple/
├── apps/
│   ├── web/                    # Vite + React
│   └── api/                    # Spring Boot + Gradle
├── docs/                       # Architecture/design/testing notes produced by implementation
├── AGENTS.md
├── PROMPTS.md                 # Codex runbook: one prompt at a time
├── STATUS.md                  # Actual progress, tests, blockers
├── README.md
├── pnpm-workspace.yaml
└── compose.yaml                # PostgreSQL for local development
```
The structure may evolve with evidence. Do not create empty directories just to match a diagram.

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

Use Node 24, pnpm 12.21.0, JDK 21 and PostgreSQL. The Gradle 8.14.3 wrapper is included. Set `JAVA_HOME` to the JDK 21 installation. Commands below run in PowerShell from the repository root. On POSIX use `pnpm` and `sh apps/api/gradlew` in place of the Windows launchers.

1. Copy `.env.example` to `.env` for local overrides. Defaults use PostgreSQL database/user `ripple`, local password `ripple_local`, host port 5433, API port 8080 and frontend origin `http://localhost:5173`.
2. With Docker Engine and Compose available, start PostgreSQL using `docker compose up -d --wait postgres`. Alternatively point the API at a dedicated local PostgreSQL database using the POSTGRES settings in `.env`. The database user needs permission to create Flyway's history table. This milestone has zero application migrations.
3. Install dependencies and start the API:

```powershell
pnpm.cmd install --frozen-lockfile
.\apps\api\gradlew.bat -p apps/api bootRun
```

4. From another root terminal, run `pnpm.cmd dev` and open [Ripple locally](http://localhost:5173). Overview and Projects use the same health query. Vite forwards relative `/api` requests to Spring. The status refreshes every 30 seconds while the page is active and offers Retry after failure.

```powershell
curl.exe -i http://localhost:8080/api/health
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd build
.\apps\api\gradlew.bat -p apps/api test bootJar
```

With PostgreSQL healthy, curl returns HTTP 200 and `{"status":"UP"}`. Integration tests use a running local database with the same configuration as the app. Stop the development servers with Ctrl+C and the Compose database with `docker compose stop postgres`. The named volume retains its data. For a static frontend deployment, route `/api/*` to Java and other application paths to index.html.

### Java learning notes

[RippleApplication](apps/api/src/main/java/dev/ripple/RippleApplication.java) calls `SpringApplication.run`. The `@SpringBootApplication` annotation enables component discovery and auto-configuration, including the embedded HTTP server. In Express you would usually instantiate the server and attach each handler yourself.

[HealthController](apps/api/src/main/java/dev/ripple/HealthController.java) uses `@RestController` to register an HTTP handler whose return value Spring serializes as JSON. Spring passes its managed Actuator `HealthEndpoint` into the constructor (dependency injection). The nested `HealthResponse` record supplies a constructor and accessor for the response field at runtime. A TypeScript interface alone disappears during compilation.

**Follow a request.** Vite proxies GET /api/health to the controller. Actuator aggregates its health contributors, including a JDBC connection check against PostgreSQL. The controller maps UP to HTTP 200 and other states to 503. The React client validates the JSON before displaying “API connected.” This slice needs no business service or JPA repository. Flyway runs during startup.

**Ten-minute exercise.** Read [HealthControllerTest](apps/api/src/test/java/dev/ripple/HealthControllerTest.java). Temporarily add a `service` field with value `ripple-api` to the record, adjust the controller and test expectation, then run the Gradle test and curl commands above. Compare the JSON keys with the record components. Revert your exercise changes when finished.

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
After Ripple MVP is stable, document concrete Univer shortcomings with minimal reproducible examples, tests, and version information. Check upstream issues and discuss improvements before opening focused PRs. Contributing upstream is a **later phase**, not a Ripple milestone.
