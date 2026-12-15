package dev.ripple.projects;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.repository.query.Param;

public interface ProjectRepository extends JpaRepository<ProjectEntity, UUID> {
    @Modifying
    @Query(value = "insert into projects(id, name, workspace_hash, revision_number, created_at, updated_at) values (:id, :name, :workspace, 0, now(), now()) on conflict (id) do nothing", nativeQuery = true)
    void insertIfAbsent(@Param("id") UUID id, @Param("name") String name, @Param("workspace") String workspace);

    Page<ProjectEntity> findAllByWorkspaceHash(String workspaceHash, Pageable page);
    Optional<ProjectEntity> findByIdAndWorkspaceHash(UUID id, String workspaceHash);
    boolean existsByIdAndWorkspaceHash(UUID id, String workspaceHash);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<ProjectEntity> findLockedByIdAndWorkspaceHash(UUID id, String workspaceHash);
}
