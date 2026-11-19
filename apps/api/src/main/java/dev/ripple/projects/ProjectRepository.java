package dev.ripple.projects;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectRepository extends JpaRepository<ProjectEntity, UUID> {
    @Modifying
    @Query(value = "insert into projects(id, name, revision_number, created_at, updated_at) values (:id, :name, 0, now(), now()) on conflict (id) do nothing", nativeQuery = true)
    void insertIfAbsent(@Param("id") UUID id, @Param("name") String name);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select project from ProjectEntity project where project.id = :id")
    Optional<ProjectEntity> lockById(@Param("id") UUID id);
}
