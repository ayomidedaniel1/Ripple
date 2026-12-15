package dev.ripple.projects;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ScenarioService {
    public record Branch(
            @NotNull UUID baseRevisionId,
            @NotBlank @Size(max=120) String name,
            @Schema(description="Reuse this client-generated scenario ID when retrying a branch.") UUID id) {}
    public record Edit(@NotNull @PositiveOrZero Long version,@NotBlank @Size(max=120) String name,@Valid @NotNull ApiContracts.Snapshot snapshot) {}
    public record Expected(@NotNull @PositiveOrZero Long version) {}
    @Schema(requiredProperties={"id","baseRevisionId","name","version","status","appliedRevisionId"})
    public record Scenario(UUID id, UUID baseRevisionId, String name, long version, String status, @Schema(nullable=true) UUID appliedRevisionId) {}
    @Schema(requiredProperties={"scenario","snapshot"})
    public record Draft(Scenario scenario, ApiContracts.Snapshot snapshot) {}

    private final JdbcTemplate db;
    private final ProjectService projects;
    private final SnapshotValidator validator;
    private final ObjectMapper json;
    public ScenarioService(JdbcTemplate db, ProjectService projects, SnapshotValidator validator, ObjectMapper json) {
        this.db=db; this.projects=projects; this.validator=validator; this.json=json;
    }
    private Scenario summary(java.sql.ResultSet row) throws java.sql.SQLException {
        return new Scenario(row.getObject("id",UUID.class), row.getObject("base_revision_id",UUID.class),
            row.getString("name"),row.getLong("version"),row.getString("status"),row.getObject("applied_revision_id",UUID.class));
    }
    private ApiContracts.Snapshot decode(String value) {
        try { return json.readValue(value,ApiContracts.Snapshot.class); }
        catch(JsonProcessingException error) { throw new IllegalStateException("Invalid stored scenario",error); }
    }
    private String encode(ApiContracts.Snapshot snapshot) {
        try { return json.writeValueAsString(snapshot); }
        catch(JsonProcessingException error) { throw new IllegalStateException(error); }
    }
    public List<Scenario> list(UUID project) {
        projects.get(project);
        return db.query("select id,base_revision_id,name,version,status,applied_revision_id from scenarios where project_id=? order by name,id",
            (row,i)->summary(row),project);
    }
    public Draft get(UUID project, UUID id) { return read(project,id,false); }
    private Draft read(UUID project, UUID id, boolean lock) {
        projects.get(project);
        return db.query("select * from scenarios where project_id=? and id=?"+(lock?" for update":""),
            (row,i)->new Draft(summary(row),decode(row.getString("snapshot"))),project,id).stream().findFirst()
            .orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"NOT_FOUND","Scenario was not found."));
    }
    private Draft editable(UUID project, UUID id, long version) {
        Draft draft=read(project,id,true);
        if (!draft.scenario.status.equals("OPEN") || draft.scenario.version!=version)
            throw new ApiException(HttpStatus.CONFLICT,"SCENARIO_CONFLICT","Scenario changed in another tab or has been closed. Reopen the saved scenario to review.");
        return draft;
    }
    @Transactional
    public Scenario branch(UUID project, Branch body) {
        var base = projects.revision(project, body.baseRevisionId());
        // Older clients omit the ID. New clients retain it until the branch opens.
        UUID id = body.id() == null ? UUID.randomUUID() : body.id();
        String name = body.name().trim();
        db.update("""
            insert into scenarios(id,project_id,base_revision_id,name,snapshot,status)
            values (?,?,?,?,?::jsonb,'OPEN') on conflict (id) do nothing
            """, id, project, base.id(), name, encode(base.snapshot()));
        // A concurrent insert has committed by the time PostgreSQL returns from
        // ON CONFLICT. Never reset a draft that has since changed or closed.
        Scenario scenario = read(project, id, true).scenario();
        if (!scenario.baseRevisionId().equals(base.id()) || !scenario.name().equals(name)
                || scenario.version() != 0 || !scenario.status().equals("OPEN")) {
            throw new ApiException(HttpStatus.CONFLICT, "SCENARIO_ID_REUSED",
                    "This scenario ID is already in use. Review the saved scenarios before branching again.");
        }
        return scenario;
    }
    @Transactional
    public Scenario edit(UUID project, UUID id, Edit body) {
        editable(project,id,body.version);
        validator.validate(body.snapshot);
        db.update("update scenarios set name=?,snapshot=?::jsonb,version=version+1 where id=?",body.name.trim(),encode(body.snapshot),id);
        return get(project,id).scenario;
    }
    @Transactional
    public Scenario discard(UUID project, UUID id, Expected body) {
        editable(project,id,body.version);
        db.update("update scenarios set status='DISCARDED',version=version+1 where id=?",id);
        return get(project,id).scenario;
    }
    @Transactional
    public Scenario apply(UUID project, UUID id, Expected body) {
        Draft draft=editable(project,id,body.version);
        var revision=projects.save(project,new ApiContracts.SaveRevision(UUID.randomUUID(),draft.scenario.baseRevisionId,draft.snapshot));
        db.update("update scenarios set status='APPLIED',applied_revision_id=?,version=version+1 where id=?",revision.id(),id);
        return get(project,id).scenario;
    }
}
