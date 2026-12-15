package dev.ripple.projects;

import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
public class BrowserWorkspace {
    private static final Pattern KEY = Pattern.compile(
            "Bearer [0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}");
    private final HttpServletRequest request;
    private final boolean required;

    public BrowserWorkspace(HttpServletRequest request, @Value("${ripple.require-workspace:false}") boolean required) {
        this.request = request;
        this.required = required;
    }

    public String hash() {
        String header = request.getHeader("Authorization");
        if (header == null && !required) return "local";
        if (header == null || !KEY.matcher(header).matches()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "WORKSPACE_REQUIRED", "A browser workspace key is required.");
        }
        try {
            byte[] key = header.substring("Bearer ".length()).getBytes(StandardCharsets.US_ASCII);
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(key));
        } catch (NoSuchAlgorithmException cause) {
            throw new IllegalStateException(cause);
        }
    }
}
