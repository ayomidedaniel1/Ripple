# Running Ripple

Pick one of two builds. Both serve a static React application at the origin root and need a fallback to index.html for browser routes. Keep their output directories separate.

| Target | Build | Data and network |
|---|---|---|
| Signup-free demonstration | `pnpm build:demo` → apps/web/dist-demo | Nginx serves files only. The browser creates a fresh synthetic workbook. No API, project list, save actions or sign-in. Reload clears edits. |
| Trusted full application | `pnpm build` → apps/web/dist | Nginx proxies /api to Spring Boot. PostgreSQL holds durable revisions, scenarios and canvas layouts. Every connected client shares the same projects. |

The verified host is Docker Engine with Compose, Linux containers and local persistent storage on a Mac. No hosted provider was selected. These commands bind loopback. No domain, external TLS endpoint, cloud account or production database is provisioned.

## Build the browser demo

Use Node 24 and pnpm 12.21.0 from the repository root. The local release checks also ran on Node 26.14. Use a separate origin with no existing application cookies or API proxy for any future public site.

```sh
pnpm install --frozen-lockfile
pnpm build:demo
docker run --rm -d --name ripple-demo -p 127.0.0.1:4190:80 \
  -v "$PWD/apps/web/dist-demo:/usr/share/nginx/html:ro" \
  -v "$PWD/release/public.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.29-alpine
curl --retry 10 --retry-all-errors -fsS http://localhost:4190/demo
curl -i http://localhost:4190/api/projects
PUBLIC_BUILD=1 E2E_PORT=4190 pnpm --filter @ripple/web test:e2e release.spec.ts
docker stop ripple-demo
```

Expect HTML for /demo and 404 for /api/projects. Visit [Home](http://localhost:4190) before stopping the container. The test uses installed Chrome or Edge where available. Otherwise run `pnpm --filter @ripple/web exec playwright install chromium`. In a fresh tab choose **Try demo**, **Set CAC to $150**, then **Show path** on Financials!B8. The monthly loss grows from $5,000 to $8,000. Select **Profit**, then **Pin selected cells**. At narrower widths switch to **Canvas**. Never enter customer data during a demo.

The separate output is selected by Vite mode demo at build time. No runtime variable converts a full build to the public one. Before publishing, serve only dist-demo behind HTTPS, verify the root and direct /demo route and repeat the no-API test on the intended artifact. Publish assets and index atomically. Retain the previous complete directory for rollback. [Vite deployment guidance](https://vite.dev/guide/static-deploy.html) describes the static output and limits of the preview server.

## Run the private stack

Use JDK 21, Gradle wrapper 9.7.1 and a Docker daemon capable of running Testcontainers. Build artifacts before mounting them. Keep the environment file outside the checkout and reuse the same credentials for a persistent database. The snippet creates a fresh file for a new stack.

```sh
pnpm install --frozen-lockfile
pnpm build
sh apps/api/gradlew -p apps/api test bootJar
envfile=$(mktemp)
printf 'DB_PASSWORD=%s\nFRONTEND_ORIGIN=http://localhost:8088\nWEB_PORT=8088\n' "$(openssl rand -hex 24)" > "$envfile"
docker compose --env-file "$envfile" -p ripple-private -f release/compose.yaml up -d --wait
curl -fsS http://localhost:8088/api/health
E2E_PORT=8088 pnpm --filter @ripple/web test:e2e keyboard.spec.ts release.spec.ts
docker compose --env-file "$envfile" -p ripple-private -f release/compose.yaml down
```

Keep a secure copy of the password for reuse before the temporary file expires. The tests create synthetic projects, so use a disposable database. The final command retains the named data volume. Avoid deleting production volumes. For ongoing operation, provision the file through your host's secret manager. Keep shell variables consistent because exported values can override the file.

| Setting | Meaning |
|---|---|
| WEB_PORT / FRONTEND_ORIGIN | Loopback port and exact browser origin including scheme and port. Default port 8088. Change both together. |
| DB_PASSWORD | Required private Compose value mapped to POSTGRES_PASSWORD on both services. Rotate existing database credentials in PostgreSQL before switching clients. |
| SPRING_DATASOURCE_URL | Compose sets jdbc:postgresql://postgres:5432/ripple. The database has no published port. |
| POSTGRES_USER / POSTGRES_DB | Both ripple in Compose. Local development defaults and POSTGRES_PORT are in .env.example. |
| API_PORT | Development proxy target and Java listener, normally 8080. Use the same value for both. Private Compose uses internal port 8080. |
| E2E_PORT / E2E_BROWSER | Browser test target and optional chrome, msedge or chromium channel. Start the target first so Playwright reuses it. |
| RIPPLE_TEST_JDBC_URL | Leave unset to run isolated Testcontainers tests. Never supply a live database. |

PostgreSQL readiness uses pg_isready. Flyway runs before Hibernate validates mappings. The API health request uses Actuator's database check. Nginx starts after the API is healthy and probes the same endpoint through its proxy. Expect HTTP 200 with status UP. A 503 indicates a dependency is unavailable. Port 8080 and database port 5432 stay internal. The production Compose configuration disables OpenAPI publication. The jar name must match the version in apps/api/build.gradle. If replacing the API container, recreate web so Nginx resolves its new address. See [Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/).

## Migrations, CI and recovery

1. Before an upgrade, take a PostgreSQL backup and prove restoration on an isolated database. Test the new jar against that copy. Record the current image digests, artifacts and Flyway schema version. Use immutable image digests for a managed release.
2. Ship new numbered SQL files in apps/api/src/main/resources/db/migration. Keep applied checksums intact. V1 creates projects and revisions, V2 adds scenarios, V3 adds impact_canvases. Never use schema auto-update or Flyway clean. MigrationUpgradeTest checks a V1 JSONB revision through V3. Flyway currently warns that PostgreSQL 18.3 is newer than its tested range through 17.
3. Run a single API instance through startup. Check health, open an existing revision and verify a disposable branch and discard before admitting users. On failure stop writes and inspect migration logs. Reuse an older jar only with a compatible schema. Otherwise restore the verified backup to a separate database and switch the application after reconciliation, or ship a forward migration.
4. The [CI workflow](../.github/workflows/verify.yml) checks the frozen install, frontend checks and both builds, real PostgreSQL migrations and tests, the development browser suite and the static demo. It has no publish job. A hosted Actions run still requires a push.

| Symptom | Check |
|---|---|
| Blank page on direct navigation | Check index fallback and that /assets requests return actual files. Serve from the origin root. |
| No save button | Browser demo is session-only. For trusted persistence start the full stack. |
| API unavailable or 502 | Check Compose ps and logs for postgres, api and web. Confirm the jar exists and is readable, credentials match and readiness is UP. |
| POST returns 403 | Check the exact browser origin, including localhost versus 127.0.0.1. |
| 409 or a lost response | Keep the tab open. Retry the same save or inspect the saved revision in a new tab. Save a copy before abandoning unsaved edits. |
| 413 or incomplete graph | Check the 5 MiB snapshot and 6 MiB request limits. Reduce workbook size and review the formula coverage warning. |
| Missing Java toolchain or Docker | Check JAVA_HOME, JDK 21, docker info and the Gradle wrapper. Testcontainers requires Docker even when a local server already exists. |
