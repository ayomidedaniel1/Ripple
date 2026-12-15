package dev.ripple;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.flyway.FlywayConnectionDetails;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

@Configuration(proxyBeanMethods = false)
@Profile("neon")
class NeonConfiguration {
    @Bean
    NeonConnection applicationConnection(@Value("${DATABASE_URL:}") String url) {
        return new NeonConnection(url);
    }

    // Flyway needs a stable session for migration locks. Keep it outside the runtime pool.
    @Bean
    FlywayConnectionDetails migrationConnection(NeonConnection application,
            @Value("${DATABASE_URL_UNPOOLED:}") String url) {
        NeonConnection direct = new NeonConnection(url);
        if (!application.directUrl().equals(direct.getJdbcUrl())) {
            throw new IllegalArgumentException("Neon migration URL must point directly at the application database.");
        }
        // Register only Flyway credentials. Actuator probes every DataSource bean on /api/health.
        return new FlywayConnectionDetails() {
            @Override public String getJdbcUrl() { return direct.getJdbcUrl(); }
            @Override public String getUsername() { return direct.getUsername(); }
            @Override public String getPassword() { return direct.getPassword(); }
        };
    }
}
