package dev.ripple;

import dev.ripple.projects.ApiContracts;
import dev.ripple.projects.CanvasContracts.*;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT)
class CanvasTest extends DatabaseTest {
    @Autowired TestRestTemplate http;

    private String project() {
        UUID id = UUID.randomUUID();
        http.postForEntity("/api/projects", new ApiContracts.CreateProject(id, "Canvas"), String.class);
        return "/api/projects/" + id + "/canvas";
    }
    private Pin pin(String address, View view) {
        return new Pin(UUID.randomUUID(), "book", "financials", address, "Profit", view);
    }

    @Test void persistsOrderRemovalAndIdempotentRetryWithConflicts() {
        String path = project();
        assertThat(http.getForObject(path, Canvas.class)).isEqualTo(new Canvas(0, 1, List.of()));
        Pin profit = pin("B8", View.bar);
        Pin series = pin("B4:B6", View.line);
        SaveCanvas save = new SaveCanvas(0L, 1, List.of(profit, series));
        assertThat(http.postForObject(path, save, Canvas.class).version()).isEqualTo(1);
        assertThat(http.postForObject(path, save, Canvas.class).version()).isEqualTo(1);
        assertThat(http.getForObject(path, Canvas.class).pins()).containsExactly(profit, series);
        assertThat(http.postForObject(path, new SaveCanvas(1L, 1, List.of(series, profit)), Canvas.class).pins()).containsExactly(series, profit);
        assertThat(http.postForEntity(path, save, String.class).getStatusCode().value()).isEqualTo(409);
        assertThat(http.postForObject(path, new SaveCanvas(2L, 1, List.of()), Canvas.class).pins()).isEmpty();
        assertThat(http.getForObject(path, Canvas.class).version()).isEqualTo(3);
    }

    @Test void rejectsInvalidRangesPayloadsAndUnknownProjects() {
        String path = project();
        for (Pin invalid : List.of(pin("A1:B2",View.bar),pin("A1:A61",View.line),
                pin("B3:B2",View.bar),pin("B8",View.line),pin("A1:A2",View.metric),
                pin("XFE1",View.metric),pin("A0",View.metric),pin("Sheet!A1",View.metric))) {
            assertThat(http.postForEntity(path,new SaveCanvas(0L,1,List.of(invalid)),String.class).getStatusCode().value()).isEqualTo(400);
        }
        Pin p = pin("A1",View.metric);
        assertThat(http.postForEntity(path,new SaveCanvas(0L,1,List.of(p,p)),String.class).getStatusCode().value()).isEqualTo(400);
        assertThat(http.postForEntity(path,new SaveCanvas(0L,2,List.of(p)),String.class).getStatusCode().value()).isEqualTo(400);
        assertThat(http.postForEntity(path,new SaveCanvas(-1L,1,List.of(p)),String.class).getStatusCode().value()).isEqualTo(400);
        assertThat(http.postForEntity(path,new SaveCanvas(0L,1,java.util.Collections.nCopies(13,p)),String.class).getStatusCode().value()).isEqualTo(400);
        String missing = "/api/projects/" + UUID.randomUUID() + "/canvas";
        assertThat(http.getForEntity(missing,String.class).getStatusCode().value()).isEqualTo(404);
        assertThat(http.postForEntity(missing,new SaveCanvas(0L,1,List.of(p)),String.class).getStatusCode().value()).isEqualTo(404);
    }

    @Test void concurrentFirstWritersCannotOverwriteEachOther() {
        String path = project();
        var a = CompletableFuture.supplyAsync(() -> http.postForEntity(path,new SaveCanvas(0L,1,List.of(pin("A1",View.metric))),String.class).getStatusCode().value());
        var b = CompletableFuture.supplyAsync(() -> http.postForEntity(path,new SaveCanvas(0L,1,List.of(pin("A2",View.metric))),String.class).getStatusCode().value());
        assertThat(List.of(a.join(),b.join())).containsExactlyInAnyOrder(200,409);
        assertThat(http.getForObject(path, Canvas.class).version()).isEqualTo(1);
    }
}
