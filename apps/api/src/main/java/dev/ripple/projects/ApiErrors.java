package dev.ripple.projects;

import jakarta.validation.ConstraintViolationException;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice
public class ApiErrors {
    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ApiContracts.ApiError> application(ApiException cause) {
        return ResponseEntity.status(cause.status()).body(cause.body());
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, ConstraintViolationException.class,
            HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    public ResponseEntity<ApiContracts.ApiError> validation(Exception cause) {
        return ResponseEntity.badRequest().body(new ApiContracts.ApiError("INVALID_REQUEST",
                "Check identifiers, name, expected revision and snapshot version.", null));
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<ApiContracts.ApiError> storage(DataAccessException cause) {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(
                new ApiContracts.ApiError("STORAGE_UNAVAILABLE", "Storage is unavailable. Retry the same save.", null));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiContracts.ApiError> conflict(DataIntegrityViolationException cause) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(
                new ApiContracts.ApiError("WRITE_CONFLICT", "An identifier or revision conflicts with another write.", null));
    }
}
