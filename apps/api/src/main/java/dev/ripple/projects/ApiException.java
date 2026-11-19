package dev.ripple.projects;

import java.util.UUID;
import org.springframework.http.HttpStatus;

public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final UUID currentRevisionId;

    public ApiException(HttpStatus status, String code, String message) {
        this(status, code, message, null);
    }

    public ApiException(HttpStatus status, String code, String message, UUID currentRevisionId) {
        super(message);
        this.status = status;
        this.code = code;
        this.currentRevisionId = currentRevisionId;
    }

    public HttpStatus status() { return status; }
    public ApiContracts.ApiError body() {
        return new ApiContracts.ApiError(code, getMessage(), currentRevisionId);
    }
}
