package dev.ripple.projects;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "workbook_revisions")
public class RevisionEntity {
    @Id private UUID id;
    @Column(nullable = false, updatable = false) private UUID projectId;
    @Column(updatable = false) private UUID parentRevisionId;
    @Column(nullable = false, updatable = false) private long revisionNumber;
    @Column(nullable = false, updatable = false) private int schemaVersion;
    @Column(nullable = false, updatable = false, length = 32) private String univerVersion;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, updatable = false, columnDefinition = "jsonb")
    private JsonNode workbook;
    @Column(nullable = false, updatable = false) private Instant createdAt;

    protected RevisionEntity() {}

    public RevisionEntity(UUID id, ProjectEntity project, ApiContracts.Snapshot snapshot) {
        this.id = id;
        this.projectId = project.getId();
        this.parentRevisionId = project.getHeadRevisionId();
        this.revisionNumber = project.getRevisionNumber() + 1;
        this.schemaVersion = snapshot.schemaVersion();
        this.univerVersion = snapshot.univerVersion();
        this.workbook = snapshot.workbook().deepCopy();
        this.createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getProjectId() { return projectId; }
    public UUID getParentRevisionId() { return parentRevisionId; }
    public long getRevisionNumber() { return revisionNumber; }
    public Instant getCreatedAt() { return createdAt; }
    public ApiContracts.Snapshot snapshot() {
        return new ApiContracts.Snapshot(schemaVersion, univerVersion, workbook.deepCopy());
    }
}
