package dev.ripple.projects;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RevisionRepository extends JpaRepository<RevisionEntity, UUID> {
    Optional<RevisionEntity> findByIdAndProjectId(UUID id, UUID projectId);
}
