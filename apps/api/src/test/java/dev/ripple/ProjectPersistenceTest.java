package dev.ripple;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.ripple.projects.ApiContracts;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ProjectPersistenceTest extends DatabaseTest {
    @Autowired TestRestTemplate http;
    @Autowired ObjectMapper mapper;
    @Autowired JdbcTemplate database;
    @Autowired Flyway flyway;

    private ApiContracts.Project project() {
        UUID id = UUID.randomUUID();
        var response = http.postForEntity("/api/projects", new ApiContracts.CreateProject(id, "Forecast"), ApiContracts.Project.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    private JsonNode workbook() throws Exception {
        return mapper.readTree("""
                {"id":"test-book","sheetOrder":["inputs"],"sheets":{"inputs":{"id":"inputs","name":"Cost Inputs",
                "rowCount":60,"columnCount":12,"cellData":{"0":{"0":{"v":120},"1":{"f":"=A1*2","v":240}}}}},
                "styles":{"money":{"n":{"pattern":"$#,##0.00"}}},"resources":[{"name":"custom","data":"preserve"}]}
                """);
    }

    private ApiContracts.SaveRevision request(UUID parent) throws Exception {
        return new ApiContracts.SaveRevision(UUID.randomUUID(), parent, new ApiContracts.Snapshot(1, "1.5.2", workbook()));
    }

    private String revisions(UUID id) { return "/api/projects/" + id + "/revisions"; }

    @Test
    void migrationCrudAndReopenPreserveSnapshotAndIdempotency() throws Exception {
        flyway.validate();
        assertThat(flyway.info().current().getVersion().toString()).isEqualTo("3");
        assertThat(flyway.info().applied()).hasSize(3);
        var project = project();
        var headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        String missingExpected = mapper.writeValueAsString(request(null)).replace("\"expectedRevisionId\":null,", "");
        assertThat(http.postForEntity(revisions(project.id()), new HttpEntity<>(missingExpected, headers), ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        var duplicate = http.postForEntity("/api/projects", new ApiContracts.CreateProject(project.id(), "Forecast"), ApiContracts.Project.class);
        assertThat(duplicate.getBody().id()).isEqualTo(project.id());
        var request = request(null);
        var saved = http.postForEntity(revisions(project.id()), request, ApiContracts.Revision.class);
        assertThat(saved.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(saved.getBody().revisionNumber()).isEqualTo(1);
        var reopened = http.getForObject(revisions(project.id()) + "/" + request.id(), ApiContracts.Revision.class);
        assertThat(reopened.snapshot()).isEqualTo(request.snapshot());
        var head = http.getForObject("/api/projects/" + project.id(), ApiContracts.Project.class);
        assertThat(head.headRevisionId()).isEqualTo(request.id());
        assertThat(http.getForObject("/api/projects?size=100", ApiContracts.ProjectPage.class).projects()).isNotEmpty();
        var replay = http.postForEntity(revisions(project.id()), request, ApiContracts.Revision.class);
        assertThat(replay.getBody().id()).isEqualTo(request.id());
        assertThat(replay.getBody().revisionNumber()).isEqualTo(1);
        assertThat(database.queryForObject("select count(*) from workbook_revisions where project_id = ?", Long.class, project.id())).isEqualTo(1);
        assertThat(database.queryForObject("select jsonb_typeof(workbook) from workbook_revisions where id = ?", String.class, request.id())).isEqualTo("object");
    }

    @Test
    void rejectsStaleHeadAndReusedIdentifierWithoutLosingEarlierRevision() throws Exception {
        var project = project();
        var first = request(null);
        http.postForEntity(revisions(project.id()), first, ApiContracts.Revision.class);
        var second = request(first.id());
        http.postForEntity(revisions(project.id()), second, ApiContracts.Revision.class);
        var stale = http.postForEntity(revisions(project.id()), request(first.id()), ApiContracts.ApiError.class);
        assertThat(stale.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(stale.getBody().currentRevisionId()).isEqualTo(second.id());
        var changedReplay = new ApiContracts.SaveRevision(first.id(), second.id(), first.snapshot());
        assertThat(http.postForEntity(revisions(project.id()), changedReplay, ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(http.getForObject(revisions(project.id()) + "/" + first.id(), ApiContracts.Revision.class).snapshot()).isEqualTo(first.snapshot());
        assertThat(database.queryForObject("select count(*) from workbook_revisions where project_id = ?", Long.class, project.id())).isEqualTo(2);
    }

    @Test
    void concurrentWritersProduceOneRevisionAndOneConflict() throws Exception {
        var project = project();
        var first = request(null);
        var second = request(null);
        var a = CompletableFuture.supplyAsync(() -> http.postForEntity(revisions(project.id()), first, String.class).getStatusCode().value());
        var b = CompletableFuture.supplyAsync(() -> http.postForEntity(revisions(project.id()), second, String.class).getStatusCode().value());
        assertThat(List.of(a.join(), b.join())).containsExactlyInAnyOrder(201, 409);
        assertThat(http.getForObject("/api/projects/" + project.id(), ApiContracts.Project.class).revisionNumber()).isEqualTo(1);
    }

    @Test
    void concurrentRetriesReturnTheSameRevision() throws Exception {
        var project = project();
        var same = request(null);
        var a = CompletableFuture.supplyAsync(() -> http.postForEntity(revisions(project.id()), same, ApiContracts.Revision.class));
        var b = CompletableFuture.supplyAsync(() -> http.postForEntity(revisions(project.id()), same, ApiContracts.Revision.class));
        assertThat(a.join().getBody().id()).isEqualTo(same.id());
        assertThat(b.join().getBody().id()).isEqualTo(same.id());
        assertThat(http.getForObject("/api/projects/" + project.id(), ApiContracts.Project.class).revisionNumber()).isEqualTo(1);
    }

    @Test
    void validationAndNotFoundHaveTypedErrors() throws Exception {
        assertThat(http.postForEntity("/api/projects", new ApiContracts.CreateProject(UUID.randomUUID(), " "), ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(http.getForEntity("/api/projects/not-a-uuid", ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(http.getForEntity("/api/projects?size=101", ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(http.getForEntity("/api/projects/" + UUID.randomUUID(), ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        var project = project();
        var missing = http.getForEntity(revisions(project.id()) + "/" + UUID.randomUUID(), ApiContracts.ApiError.class);
        assertThat(missing.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(missing.getBody().code()).isEqualTo("NOT_FOUND");
        var unsupported = new ApiContracts.SaveRevision(UUID.randomUUID(), null, new ApiContracts.Snapshot(2, "1.5.2", workbook()));
        assertThat(http.postForEntity(revisions(project.id()), unsupported, ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        var invalid = new ApiContracts.SaveRevision(UUID.randomUUID(), null, new ApiContracts.Snapshot(1, "1.5.2", mapper.readTree("{}")));
        assertThat(http.postForEntity(revisions(project.id()), invalid, ApiContracts.ApiError.class).getBody().code()).isEqualTo("INVALID_SNAPSHOT");
        assertThat(http.postForEntity(revisions(UUID.randomUUID()), request(null), ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void crossProjectRevisionCannotBeReopened() throws Exception {
        var first = project();
        var second = project();
        var request = request(null);
        http.postForEntity(revisions(first.id()), request, ApiContracts.Revision.class);
        assertThat(http.getForEntity(revisions(second.id()) + "/" + request.id(), ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void malformedOversizedAndDeepPayloadsAreRejected() throws Exception {
        var headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        assertThat(http.postForEntity("/api/projects", new HttpEntity<>("{", headers), ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(http.postForEntity("/api/projects", new HttpEntity<>(" ".repeat(6 * 1024 * 1024 + 1), headers), ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
        String deep = "{\"id\":" + "[".repeat(150) + "0" + "]".repeat(150) + "}";
        assertThat(http.postForEntity("/api/projects", new HttpEntity<>(deep, headers), ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        var project = project();
        var largeWorkbook = mapper.createObjectNode().put("padding", "x".repeat(5 * 1024 * 1024));
        var oversized = new ApiContracts.SaveRevision(UUID.randomUUID(), null, new ApiContracts.Snapshot(1, "1.5.2", largeWorkbook));
        assertThat(http.postForEntity(revisions(project.id()), oversized, ApiContracts.ApiError.class).getStatusCode()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
        assertThat(http.getForObject("/api/projects/" + project.id(), ApiContracts.Project.class).revisionNumber()).isZero();
    }

    @Test
    void openApiDescribesRevisionAndErrorContracts() {
        var schema = http.getForObject("/api/openapi", JsonNode.class);
        assertThat(schema.path("paths").has("/api/projects/{id}/revisions")).isTrue();
        assertThat(schema.path("components").path("schemas").has("SaveRevision")).isTrue();
        assertThat(schema.path("paths").path("/api/projects").path("get").path("responses").has("200")).isTrue();
        assertThat(schema.path("components").path("schemas").path("SaveRevision").path("properties")
                .path("expectedRevisionId").path("nullable").asBoolean()).isTrue();
    }
}
