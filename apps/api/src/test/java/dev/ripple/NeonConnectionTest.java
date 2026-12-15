package dev.ripple;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class NeonConnectionTest {
    private static final String URL = "postgresql://owner:p%40ss%3Aword+1@ep-sample-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require";

    @Test void separatesCredentialsFromUrlsAndUsesDirectMigrations() {
        var connection = new NeonConnection("'" + URL + "'");
        assertThat(connection.getUsername()).isEqualTo("owner");
        assertThat(connection.getPassword()).isEqualTo("p@ss:word+1");
        assertThat(connection.getJdbcUrl()).startsWith("jdbc:postgresql://ep-sample-pooler.eu-central-1.aws.neon.tech:5432/neondb?")
                .contains("sslmode=verify-full", "channelBinding=require").doesNotContain("owner", "word");
        assertThat(connection.directUrl()).contains("://ep-sample.eu-central-1.aws.neon.tech:5432/").doesNotContain("-pooler.");
        assertThat(connection.toString()).doesNotContain("word");
    }

    @Test void preservesAnExplicitDirectConnection() {
        var connection = new NeonConnection(URL.replace("-pooler", ""));
        assertThat(connection.directUrl()).isEqualTo(connection.getJdbcUrl());
    }

    @Test void preventsMigrationsThroughThePoolerOrAgainstAnotherBranch() {
        var configuration = new NeonConfiguration();
        var app = configuration.applicationConnection(URL);
        String direct = URL.replace("-pooler", "");
        var migrations = configuration.migrationConnection(app, direct);
        assertThat(migrations.getJdbcUrl()).isEqualTo(app.directUrl());
        assertThat(migrations.getDriverClassName()).isEqualTo("org.postgresql.Driver");
        assertThat(migrations.getUsername()).isEqualTo(app.getUsername());
        for (String invalid : new String[] {URL, direct.replace("ep-sample", "ep-other"), ""}) {
            assertThatThrownBy(() -> configuration.migrationConnection(app, invalid))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    @Test void refusesInvalidOrNonNeonConnectionsWithoutPrintingCredentials() {
        for (String url : new String[] {"", "malformed secret", URL.replace(".neon.tech", ".neon.tech.example"),
                URL.replace("postgresql:", "http:"), URL.replace("/neondb", "/db?unsafe=1#fragment")}) {
            assertThatThrownBy(() -> new NeonConnection(url)).isInstanceOf(IllegalArgumentException.class)
                    .hasMessage("Invalid Neon PostgreSQL connection URL.").hasNoCause();
        }
    }
}
