# Ripple status · 2026-11-19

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

Prompt 04 - Real Univer editor spike and demo workbook

```text
Read current project state and the SDK feasibility notes. Integrate the current *open-source Univer Sheets Core preset* into the actual React workspace. Check installed types and official docs before coding. Initialize/dispose only once per editor lifecycle; ensure editor has usable dimensions and no React StrictMode double-mount problems. Keep an adapter boundary around SDK calls with typed methods: initialize, load workbook, save snapshot, get/set selected cell or range, subscribe/unsubscribe to events where supported.

Create a believable multi-sheet demo financial workbook with inputs, formulas, money/percent formatting, cross-sheet references and multiple named business metrics (CAC, customers, revenue, profit, runway). Values must be calculated by Univer, not manually hardcoded. Render the native editor, allow editing, verify recalculation, undo/redo and snapshot round-trip. Build a small developer diagnostic panel (development only) to show selected address and observed formula/value to help future milestones.

Execute the minimum feasibility spikes noted in docs/FEASIBILITY.md and update the capability matrix with actual code/test evidence. Add tests for adapter logic and a browser E2E of editing a formula input and seeing the real computed result. If formula recalculation/events are async, await real readiness instead of sleeps. Do not build the graph yet.

Record exact SDK versions, known limitations, test outcomes and screenshots; update STATUS.md. Java learning: describe why calculation remains in the browser, the API's future responsibilities, and a small exercise identifying the responsibility of each layer. STOP.
```
