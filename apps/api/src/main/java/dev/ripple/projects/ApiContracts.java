package dev.ripple.projects;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.annotation.JsonProperty;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ApiContracts {
    private ApiContracts() {}

    public record CreateProject(@NotNull UUID id, @NotBlank @Size(max = 120) String name) {}

    public record Snapshot(
            @NotNull @Min(1) @Max(1) Integer schemaVersion,
            @NotNull @Pattern(regexp = "1\\.5\\.2") String univerVersion,
            @NotNull @Schema(type = "object", implementation = Object.class,
                    additionalProperties = Schema.AdditionalPropertiesValue.TRUE) JsonNode workbook) {}

    public record SaveRevision(
            @NotNull UUID id,
            @JsonProperty(required = true) @Schema(nullable = true, requiredMode = Schema.RequiredMode.REQUIRED) UUID expectedRevisionId,
            @NotNull @Valid Snapshot snapshot) {}

    @Schema(requiredProperties = {"id", "name", "headRevisionId", "revisionNumber", "createdAt", "updatedAt"})
    public record Project(
            UUID id, String name,
            @Schema(nullable = true) UUID headRevisionId,
            long revisionNumber, Instant createdAt, Instant updatedAt) {}

    @Schema(requiredProperties = {"projects", "hasMore"})
    public record ProjectPage(List<Project> projects, boolean hasMore) {}

    @Schema(requiredProperties = {"id", "projectId", "parentRevisionId", "revisionNumber", "createdAt", "snapshot"})
    public record Revision(
            UUID id, UUID projectId,
            @Schema(nullable = true) UUID parentRevisionId,
            long revisionNumber, Instant createdAt, Snapshot snapshot) {}

    @Schema(requiredProperties = {"code", "message", "currentRevisionId"})
    public record ApiError(String code, String message,
            @Schema(nullable = true) UUID currentRevisionId) {}
}
