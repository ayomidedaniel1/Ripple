package dev.ripple.projects;

import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;
import static dev.ripple.projects.CanvasContracts.*;

@RestController
@RequestMapping("/api/projects/{projectId}/canvas")
public class CanvasController {
    private final CanvasService service;
    public CanvasController(CanvasService service) { this.service = service; }
    @GetMapping public Canvas get(@PathVariable UUID projectId) { return service.get(projectId); }
    @PostMapping public Canvas save(@PathVariable UUID projectId, @Valid @RequestBody SaveCanvas body) {
        return service.save(projectId, body);
    }
}
