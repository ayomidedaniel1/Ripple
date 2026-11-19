package dev.ripple.projects;

import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping(value = "/api/projects", produces = "application/json")
@CrossOrigin(origins = "${ripple.frontend-origin}")
@Validated
@ApiResponses({
    @ApiResponse(responseCode = "400", description = "Invalid request", content = @Content(schema = @Schema(implementation = ApiContracts.ApiError.class))),
    @ApiResponse(responseCode = "404", description = "Unknown resource", content = @Content(schema = @Schema(implementation = ApiContracts.ApiError.class))),
    @ApiResponse(responseCode = "409", description = "Revision or request conflict", content = @Content(schema = @Schema(implementation = ApiContracts.ApiError.class))),
    @ApiResponse(responseCode = "413", description = "Payload exceeds limit", content = @Content(schema = @Schema(implementation = ApiContracts.ApiError.class))),
    @ApiResponse(responseCode = "503", description = "Storage unavailable", content = @Content(schema = @Schema(implementation = ApiContracts.ApiError.class)))
})
public class ProjectController {
    private final ProjectService service;
    public ProjectController(ProjectService service) { this.service = service; }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiContracts.Project create(@Valid @RequestBody ApiContracts.CreateProject request) { return service.create(request); }

    @GetMapping
    @ApiResponse(responseCode = "200", description = "Project metadata page", content = @Content(schema = @Schema(implementation = ApiContracts.ProjectPage.class)))
    public ApiContracts.ProjectPage list(@RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "25") @Min(1) @Max(100) int size) { return service.list(page, size); }

    @GetMapping("/{id}")
    @ApiResponse(responseCode = "200", description = "Project metadata", content = @Content(schema = @Schema(implementation = ApiContracts.Project.class)))
    public ApiContracts.Project get(@PathVariable UUID id) { return service.get(id); }

    @PostMapping("/{id}/revisions")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiContracts.Revision save(@PathVariable UUID id, @Valid @RequestBody ApiContracts.SaveRevision request) {
        return service.save(id, request);
    }

    @GetMapping("/{id}/revisions/{revisionId}")
    @ApiResponse(responseCode = "200", description = "Immutable revision", content = @Content(schema = @Schema(implementation = ApiContracts.Revision.class)))
    public ApiContracts.Revision revision(@PathVariable UUID id, @PathVariable UUID revisionId) {
        return service.revision(id, revisionId);
    }
}
