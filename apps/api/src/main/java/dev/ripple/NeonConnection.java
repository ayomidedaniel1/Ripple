package dev.ripple;

import java.net.URI;
import org.springframework.boot.autoconfigure.jdbc.JdbcConnectionDetails;

/** Convert Neon's libpq URL to pgJDBC without putting credentials in the JDBC URL or logs. */
final class NeonConnection implements JdbcConnectionDetails {
    private final String username;
    private final String password;
    private final String host;
    private final String database;

    NeonConnection(String value) {
        String url = value.strip();
        if (url.length() > 1 && (url.startsWith("'") && url.endsWith("'") ||
                url.startsWith("\"") && url.endsWith("\""))) {
            url = url.substring(1, url.length() - 1);
        }
        URI uri;
        try {
            uri = URI.create(url);
        } catch (IllegalArgumentException invalid) {
            // URI syntax errors include the original input, which contains a password.
            throw invalidUrl();
        }
        if (!("postgresql".equals(uri.getScheme()) || "postgres".equals(uri.getScheme()))
                || uri.getHost() == null || !uri.getHost().endsWith(".neon.tech")
                || uri.getUserInfo() == null || uri.getFragment() != null
                || !uri.getPath().matches("/[a-zA-Z0-9_.-]+")) throw invalidUrl();
        String[] credentials = uri.getUserInfo().split(":", 2);
        if (credentials.length != 2 || credentials[0].isBlank() || credentials[1].isBlank()) throw invalidUrl();
        username = credentials[0];
        password = credentials[1];
        host = uri.getHost();
        database = ":" + (uri.getPort() == -1 ? 5432 : uri.getPort()) + uri.getRawPath()
                + "?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory&channelBinding=require";
    }

    private static IllegalArgumentException invalidUrl() {
        return new IllegalArgumentException("Invalid Neon PostgreSQL connection URL.");
    }

    @Override public String getUsername() { return username; }
    @Override public String getPassword() { return password; }
    @Override public String getJdbcUrl() { return "jdbc:postgresql://" + host + database; }

    String directUrl() {
        return "jdbc:postgresql://" + host.replace("-pooler.", ".") + database;
    }
}
