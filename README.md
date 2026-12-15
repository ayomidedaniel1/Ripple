# Ripple

**Change one spreadsheet cell and trace what happens next.** Ripple follows formulas across sheets, compares recalculated values with a baseline, and lets you try a scenario without overwriting the original workbook.

![Ripple showing the acquisition model after the cost per customer changes to $150](assets/workspace.png)

[Dependency path](apps/web/public/preview/path.png) · [Scenario comparison](apps/web/public/preview/scenario.png) · [Impact Canvas](assets/impact-canvas.png) · [Mobile view](assets/impact-canvas-mobile.png)

## Try the demo

Use Node.js 24 and pnpm 12.21.0. From the repository root, run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm build:demo
pnpm --filter @ripple/web exec vite preview --outDir dist-demo --port 4190
```

Open [Ripple locally](http://localhost:4190/) and choose **Try demo**. The browser creates a synthetic three-sheet workbook. No account, Java service or database is required. Reloading clears the session.

1. Choose **Set CAC to $150**. The model still targets 100 new customers a month.
2. In **Impact Inspector**, find Financials!B8 and choose **Show path**. The highlighted references connect customer acquisition cost to profit through acquisition spend.
3. Select **Profit**, choose **Bar comparison** in Impact Canvas and click **Pin selected cells**. On narrow screens switch between Inspect and Canvas.

| Monthly model | Opening workbook | After the edit |
| --- | ---: | ---: |
| Cost per new customer | $120 | $150 |
| Acquisition spend | $12,000 | $15,000 |
| Profit | −$5,000 | −$8,000 |
| Cash runway | 48 months | 30 months |

Revenue stays at $40,000 because the customer target is unchanged. The extra $3,000 in monthly spend increases the loss and shortens runway by 18 months.

## Work with saved scenarios

In the full application, choose **Save revision** and **Open saved project**. Name a scenario and select **Branch saved revision**. Edit the workbook and save the scenario. Refresh to resume the draft, discard to return to the project, or apply to create a new revision.

Canvas pins follow sheet IDs and addresses across scenarios. A saved layout is shared by the project. Check the references after inserting or deleting rows. Each chart has an equivalent data table.

## Architecture

```mermaid
flowchart LR
  UI[React workspace] --> SDK[Univer Sheets]
  SDK -->|Static references| Graph[Dependency Explorer]
  SDK -->|Settled values| Diff[Impact Inspector]
  Diff -->|Selected path| Graph
  SDK -->|Pinned cells| Canvas[Impact Canvas]
  UI -->|Full app only| API[Spring Boot REST API]
  API -->|JPA and JDBC| PG[(PostgreSQL)]
  Flyway -->|Schema migrations| PG
```

| Layer | Implementation |
| --- | --- |
| Browser | React, strict TypeScript, Vite, TanStack Router and Query, Tailwind CSS |
| Workbook and visualizations | Univer Sheets Core 1.5.2, React Flow, Recharts and Motion |
| Persistence | Java 21, Spring Boot, Spring Data JPA, JdbcTemplate, PostgreSQL and Flyway |
| Delivery | Docker Compose, Nginx and GitHub Actions |

### Engineering decisions

- **One calculation engine.** The [workbook adapter](apps/web/src/workbook/adapter.ts) owns the Univer instance, native selections, snapshots and calculation events. Java stores snapshots without executing spreadsheet formulas.
- **Connections and changes are different questions.** The [dependency index](apps/web/src/dependencies/index.ts) groups rectangular ranges and bounds traversal through cycles. The [impact engine](apps/web/src/impact/engine.ts) compares observed values and formulas after calculation settles. A static reference can exist even when the result stays the same.
- **Rapid edits invalidate earlier reads.** Generation checks prevent an older asynchronous result from replacing a newer comparison. Undo and redo use the native workbook history.
- **Immutable revisions.** [ProjectService](apps/api/src/main/java/dev/ripple/projects/ProjectService.java) locks the project row and checks the expected head in a transaction. Retrying an identical revision ID returns the saved result. A stale writer receives HTTP 409 and can save a copy.
- **Isolated drafts.** [ScenarioService](apps/api/src/main/java/dev/ripple/projects/ScenarioService.java) keeps a separate snapshot and base revision. Applying checks both the draft version and the project head.
- **Storage and contracts.** PostgreSQL JSONB preserves the native workbook structure while relational keys enforce ownership within a project. The [OpenAPI document](apps/api/openapi.json) supplies [TypeScript contracts](apps/web/src/api-schema.d.ts). After updating the schema, run `pnpm --filter @ripple/web api:types`.

## Local development

For the full stack, also install JDK 21 and Docker with Compose. Set JAVA_HOME to the JDK. Use the included Gradle wrapper. On Windows use `apps\api\gradlew.bat` in place of `sh apps/api/gradlew`.

```sh
pnpm install --frozen-lockfile
docker compose up -d --wait postgres
sh apps/api/gradlew -p apps/api bootRun
```

In a second terminal run `pnpm dev`, then open [localhost:5173](http://localhost:5173). Vite proxies /api to Spring Boot. Check readiness with `curl -fsS http://localhost:8080/api/health`. An available database returns HTTP 200 with status UP. The development API schema is at [/api/openapi](http://localhost:8080/api/openapi).

Copy [.env.example](.env.example) to .env for overrides. Keep real credentials outside Git.

| Variable | Local default or use |
| --- | --- |
| POSTGRES_DB, POSTGRES_USER | ripple |
| POSTGRES_PASSWORD | Local development value from .env.example |
| POSTGRES_PORT | 5433 on the host |
| API_PORT | 8080 for Spring and the Vite proxy |
| FRONTEND_ORIGIN | http://localhost:5173, including the exact host and port |

## Testing

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm build:demo
sh apps/api/gradlew -p apps/api test bootJar
pnpm --filter @ripple/web exec playwright install chromium
pnpm --filter @ripple/web test:e2e
```

Vitest and Testing Library cover reference handling, comparisons and UI states. JUnit and Testcontainers exercise HTTP requests, competing writes and schema upgrades against PostgreSQL. Leave RIPPLE_TEST_JDBC_URL unset for isolated database tests.

Playwright starts or reuses the development web server. Start the Java API first with a disposable database because these tests create projects. Set E2E_BROWSER to chromium, chrome or msedge to override detection. The [CI workflow](.github/workflows/verify.yml) also tests the standalone distribution without an API.

## Deployment

**Public demo.** Serve only `apps/web/dist-demo` at the origin root behind HTTPS. The [static Nginx configuration](deploy/public.conf) handles deep links and rejects API routes. Use Vite preview only for local checks. Publish the complete directory atomically and retain the previous build for rollback.

### Hosted workspaces on Vercel, Render and Neon

The full build connects directly to the Spring API over HTTPS. Each browser generates a random bearer key stored in local storage on the frontend origin. The database holds its SHA-256 hash. Sharing a project URL does not grant access. Clearing site data, switching browsers or changing the frontend domain removes access to existing workbooks. Use sample data only. There is no account recovery or quota per visitor.

1. Create a Neon Free PostgreSQL project. Choose a region close to the API. In **Connect**, copy the connection string once with pooling on and once with pooling off. Keep both private. Use a database dedicated to Ripple.
2. [Deploy the API to Render](https://render.com/deploy?repo=https://github.com/ayomidedaniel1/Ripple) with the [Blueprint](render.yaml). It selects one Free Docker web service in Frankfurt and reuses your existing Neon database. Confirm the plan is Free before deploying. Set the variables below and deploy. With the Neon profile enabled, the API listens on Render’s port and runs Flyway. Open `/api/health` on the service URL and check for `UP`.
3. In Vercel, import the repository from `master` with **Other**, repository root `./` and Node.js **24.x**. Set `VITE_API_ORIGIN` to the Render HTTPS origin without a path or trailing slash. Leave build overrides off. [vercel.json](vercel.json) runs the full build and serves `apps/web/dist`. The API origin is public. Never place database credentials in Vercel.
4. Copy the stable Vercel production origin back into Render as `FRONTEND_ORIGIN`. Redeploy the API and use that exact production domain. Other origins, including preview URLs, do not have access. Changing the API URL requires rebuilding the frontend.
5. Save a project, reload, branch a scenario, pin a result and discard the scenario. An incognito window should show an empty list and deny access to the saved URL. A direct request to `/api/projects` without credentials should return 401.

| Render variable | Value |
| --- | --- |
| `SPRING_PROFILES_ACTIVE` | `neon` |
| `DATABASE_URL` | Pooled PostgreSQL URL, stored as a Render secret |
| `DATABASE_URL_UNPOOLED` | Direct URL for the same endpoint and database, stored as a Render secret for Flyway |
| `FRONTEND_ORIGIN` | Exact HTTPS frontend origin without a trailing slash. Use `https://pending.invalid` until the domain exists. |

Free services have usage limits. The first request after inactivity can be slow. Wait for **API connected** or retry. Monitor storage because each saved revision persists a full snapshot. Use the free plans without paid add-ons, overages or automatic upgrades.

### Run against a linked Neon branch

Use a development branch for routine work. Check the active Neon branch before starting the API. The Neon CLI writes `DATABASE_URL` and `DATABASE_URL_UNPOOLED` into the ignored root `.env` or `.env.local`. After switching branches, refresh the URLs with `neon env pull` and restart the API. Never prefix these variables with `VITE_`.

From the repository root, start the API with `sh apps/api/gradlew -p apps/api bootRun --args='--spring.profiles.active=neon'`. Flyway will apply pending migrations to the selected database. Spring uses pgJDBC and HikariCP for application traffic and a separate direct connection for migrations. The API requires a browser workspace key.

In a second terminal, run `VITE_API_ORIGIN=http://127.0.0.1:8080 pnpm dev` and open `http://localhost:5173`. Adjust both ports and `FRONTEND_ORIGIN` together if using overrides. The default local profile continues to use local PostgreSQL.

### Private Docker Compose installation

**Trusted full stack.** The default private configuration has no sign-in or per-user isolation. Anyone with access can read and change shared projects. Keep it on a trusted network. Build the frontend and boot JAR first, then run the following from a POSIX shell.

```sh
pnpm build
sh apps/api/gradlew -p apps/api bootJar
export DB_PASSWORD="$(openssl rand -hex 24)"
export FRONTEND_ORIGIN=http://localhost:8088
export WEB_PORT=8088
docker compose -f deploy/compose.yaml up -d --wait
curl -fsS http://localhost:8088/api/health
```

Generate the password once per new database and store it securely. Reuse it for existing volumes. Only Nginx publishes a loopback port. PostgreSQL readiness gates API startup, and Nginx waits for API health. Use `docker compose -f deploy/compose.yaml down` to stop the stack while retaining its data.

Flyway applies [versioned migrations](apps/api/src/main/resources/db/migration) before Hibernate validates the schema. Back up and test a restore before upgrading. Add new migrations instead of editing applied SQL. If a migration fails, stop writes and investigate the logs. Restore a verified backup to a separate database if the previous service cannot use the upgraded schema.

## Limits and troubleshooting

- Static A1 references, mixed and absolute addresses, quoted sheet names and rectangles are supported. External workbooks, dynamic arrays, volatile functions, INDIRECT and OFFSET can leave gaps. The graph marks incomplete analysis.
- Dependency indexing is bounded to 100,000 populated cells, 2,000 formulas and 20,000 references. The visible graph is limited to 60 nodes, 120 links and four hops. Impact comparison supports 10,000 populated cells.
- Snapshots are limited to 5 MiB and HTTP requests to 6 MiB. Each canvas supports 12 pins and up to 60 cells in a single row or column per series.
- The lazy editor bundle is about 1.86 MB compressed. PostgreSQL 18.3 passed the integration suite, although the bundled Flyway version reports testing through PostgreSQL 17.
- If saves fail, keep the tab open. Check database health and FRONTEND_ORIGIN. On a conflict, inspect the latest revision or save a copy before reloading. Missing save controls are expected in the standalone demo.

## License

Ripple is available under the [MIT License](LICENSE). Spreadsheet editing and calculation use the open-source [Univer SDK](https://github.com/dream-num/univer).
