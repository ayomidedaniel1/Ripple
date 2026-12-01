package dev.ripple.projects;

import java.util.List;
import java.util.UUID;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import static dev.ripple.projects.ScenarioService.*;

@RestController
@RequestMapping("/api/projects/{project}/scenarios")
public class ScenarioController {
    private final ScenarioService service;
    public ScenarioController(ScenarioService service) { this.service=service; }
    @GetMapping public List<Scenario> list(@PathVariable UUID project) { return service.list(project); }
    @GetMapping("/{id}") public Draft get(@PathVariable UUID project,@PathVariable UUID id) { return service.get(project,id); }
    @PostMapping public Scenario branch(@PathVariable UUID project,@Valid @RequestBody Branch body) { return service.branch(project,body); }
    @PostMapping("/{id}/save") public Scenario save(@PathVariable UUID project,@PathVariable UUID id,@Valid @RequestBody Edit body) { return service.edit(project,id,body); }
    @PostMapping("/{id}/discard") public Scenario discard(@PathVariable UUID project,@PathVariable UUID id,@Valid @RequestBody Expected body) { return service.discard(project,id,body); }
    @PostMapping("/{id}/apply") public Scenario apply(@PathVariable UUID project,@PathVariable UUID id,@Valid @RequestBody Expected body) { return service.apply(project,id,body); }
}
