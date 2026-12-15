package dev.ripple;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.ripple.projects.ApiContracts;
import dev.ripple.projects.CanvasContracts;
import dev.ripple.projects.ScenarioService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"spring.profiles.active=hosted", "FRONTEND_ORIGIN=http://localhost:5173"})
class WorkspaceTest extends DatabaseTest {
    @Autowired TestRestTemplate http;
    @Autowired ObjectMapper json;
    private final String owner = UUID.randomUUID().toString();
    private final String visitor = UUID.randomUUID().toString();

    private ResponseEntity<String> send(String key, String path, Object body) {
        var headers = new HttpHeaders();
        if (key != null) headers.setBearerAuth(key);
        return http.exchange("/api/projects" + path, body == null ? HttpMethod.GET : HttpMethod.POST,
                new HttpEntity<>(body, headers), String.class);
    }

    @Test void requiresCredentialsAndLimitsCors() {
        assertThat(send(null, "", null).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(send("bad", "", null).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        for (String route : List.of("", "/canvas", "/scenarios")) {
            var headers = new HttpHeaders();
            headers.setOrigin("http://localhost:5173");
            headers.setAccessControlRequestMethod(HttpMethod.POST);
            headers.setAccessControlRequestHeaders(List.of("authorization", "content-type"));
            var url = "/api/projects/" + UUID.randomUUID() + route;
            var response = http.exchange(url, HttpMethod.OPTIONS, new HttpEntity<>(headers), String.class);
            assertThat(response.getHeaders().getAccessControlAllowOrigin()).isEqualTo("http://localhost:5173");
            headers.setOrigin("https://other.example");
            assertThat(http.exchange(url, HttpMethod.OPTIONS, new HttpEntity<>(headers), String.class)
                    .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        }
    }

    @Test void onlyTheCreatingBrowserCanReadOrChangeTheWorkbook() throws Exception {
        UUID project = UUID.randomUUID(), revision = UUID.randomUUID(), draft = UUID.randomUUID();
        String root = "/" + project;
        var create = new ApiContracts.CreateProject(project, "Private workbook");
        assertThat(send(owner, "", create).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(send(visitor, "", create).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(send(visitor, "", null).getBody()).doesNotContain(project.toString());
        var list = send(owner, "", null);
        assertThat(list.getBody()).contains(project.toString());
        assertThat(list.getHeaders().getCacheControl()).contains("no-store");
        var snapshot = new ApiContracts.Snapshot(1, "1.5.2", json.readTree("""
            {"id":"book","sheetOrder":["s"],"sheets":{"s":{"id":"s","name":"Inputs","rowCount":10,"columnCount":10}}}
            """));
        var save = new ApiContracts.SaveRevision(revision, null, snapshot);
        var branch = Map.of("id", draft, "baseRevisionId", revision, "name", "Forecast");
        String drafts = root + "/scenarios", scenario = drafts + "/" + draft;
        assertThat(send(owner, root + "/revisions", save).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(send(owner, drafts, branch).getStatusCode()).isEqualTo(HttpStatus.OK);
        for (String path : List.of(root, root + "/revisions/" + revision, drafts, scenario, root + "/canvas")) {
            assertThat(send(visitor, path, null).getStatusCode()).as(path).isEqualTo(HttpStatus.NOT_FOUND);
            assertThat(send(owner, path, null).getStatusCode()).as(path).isEqualTo(HttpStatus.OK);
        }
        Map<String, Object> writes = Map.of(root + "/revisions", save, drafts, branch,
                scenario + "/save", new ScenarioService.Edit(0L, "Changed", snapshot),
                scenario + "/apply", new ScenarioService.Expected(0L),
                scenario + "/discard", new ScenarioService.Expected(0L),
                root + "/canvas", new CanvasContracts.SaveCanvas(0L, 1, List.of()));
        writes.forEach((path, body) -> assertThat(send(visitor, path, body).getStatusCode())
                .as(path).isEqualTo(HttpStatus.NOT_FOUND));
        assertThat(send(owner, scenario, null).getBody()).contains("OPEN", "Forecast");
    }
}
