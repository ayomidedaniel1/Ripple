package dev.ripple.projects;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.UUID;

public final class CanvasContracts {
    private CanvasContracts() {}
    public enum View { metric, bar, line }

    @Schema(requiredProperties={"id","workbookId","sheetId","address","title","view"})
    public record Pin(
        @NotNull UUID id,
        @NotBlank @Size(max=128) String workbookId,
        @NotBlank @Size(max=128) String sheetId,
        @NotBlank @Pattern(regexp="[A-Z]{1,3}[1-9][0-9]{0,6}(:[A-Z]{1,3}[1-9][0-9]{0,6})?") String address,
        @NotBlank @Size(max=80) String title,
        @NotNull View view) {}

    public record SaveCanvas(
        @NotNull @PositiveOrZero Long expectedVersion,
        @NotNull @Min(1) @Max(1) Integer schemaVersion,
        @NotNull @Size(max=12) List<@NotNull @Valid Pin> pins) {}

    @Schema(requiredProperties={"version","schemaVersion","pins"})
    public record Canvas(long version, int schemaVersion, List<Pin> pins) {}
}
