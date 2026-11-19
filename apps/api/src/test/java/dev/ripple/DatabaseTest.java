package dev.ripple;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;

public abstract class DatabaseTest {
    private static PostgreSQLContainer<?> container;

    @DynamicPropertySource
    static synchronized void database(DynamicPropertyRegistry registry) {
        String nativeUrl = System.getenv("RIPPLE_TEST_JDBC_URL");
        if (nativeUrl != null) {
            System.out.println("Persistence tests use explicitly configured native PostgreSQL.");
            registry.add("spring.datasource.url", () -> nativeUrl);
            registry.add("spring.datasource.username", () -> System.getenv().getOrDefault("RIPPLE_TEST_DB_USER", "ripple"));
            registry.add("spring.datasource.password", () -> System.getenv().getOrDefault("RIPPLE_TEST_DB_PASSWORD", "ripple_local"));
            return;
        }
        if (container == null) {
            container = new PostgreSQLContainer<>("postgres:18.3-alpine");
            container.start();
        }
        registry.add("spring.datasource.url", container::getJdbcUrl);
        registry.add("spring.datasource.username", container::getUsername);
        registry.add("spring.datasource.password", container::getPassword);
    }
}
