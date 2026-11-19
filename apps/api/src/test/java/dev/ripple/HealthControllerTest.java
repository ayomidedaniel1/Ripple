package dev.ripple;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class HealthControllerTest extends DatabaseTest {
    @Autowired TestRestTemplate http;

    @Test
    void exposesDatabaseBackedHealthOverHttp() {
        var response = http.getForEntity("/api/health", HealthController.HealthResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isEqualTo(new HealthController.HealthResponse("UP"));
        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
    }

    @Test
    void rejectsAnUnrelatedBrowserOrigin() {
        var headers = new HttpHeaders();
        headers.setOrigin("https://other.example");
        headers.setAccessControlRequestMethod(HttpMethod.GET);
        var response = http.exchange("/api/health", HttpMethod.OPTIONS, new HttpEntity<>(headers), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }
}
