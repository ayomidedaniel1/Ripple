package dev.ripple.projects;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "projects")
public class ProjectEntity {
    @Id private UUID id;
    @Column(nullable = false, length = 120) private String name;
    @Column(nullable = false, updatable = false) private String workspaceHash = "local";
    private UUID headRevisionId;
    @Column(nullable = false) private long revisionNumber;
    @Column(nullable = false, updatable = false) private Instant createdAt;
    @Column(nullable = false) private Instant updatedAt;

    protected ProjectEntity() {}

    public ProjectEntity(UUID id, String name) {
        this.id = id;
        this.name = name;
        this.createdAt = Instant.now();
        this.updatedAt = createdAt;
    }

    public void advanceHead(UUID revisionId) {
        headRevisionId = revisionId;
        revisionNumber++;
        updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public String getName() { return name; }
    public UUID getHeadRevisionId() { return headRevisionId; }
    public long getRevisionNumber() { return revisionNumber; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
