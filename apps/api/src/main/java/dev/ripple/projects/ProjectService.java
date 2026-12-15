package dev.ripple.projects;

import java.util.Objects;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectService {
    private final ProjectRepository projects;
    private final BrowserWorkspace workspace;
    private final RevisionRepository revisions;
    private final SnapshotValidator validator;

    public ProjectService(ProjectRepository projects, BrowserWorkspace workspace, RevisionRepository revisions, SnapshotValidator validator) {
        this.projects = projects;
        this.workspace = workspace;
        this.revisions = revisions;
        this.validator = validator;
    }

    @Transactional
    public ApiContracts.Project create(ApiContracts.CreateProject request) {
        // INSERT ON CONFLICT in the repository's database avoids a racing check-then-insert.
        projects.insertIfAbsent(request.id(), request.name().trim(), workspace.hash());
        ProjectEntity project = projects.findLockedByIdAndWorkspaceHash(request.id(), workspace.hash()).orElseThrow(ProjectService::notFound);
        if (!project.getName().equals(request.name().trim())) {
            throw new ApiException(HttpStatus.CONFLICT, "PROJECT_ID_REUSED", "This project ID already has a different name.");
        }
        return projectDto(project);
    }

    @Transactional(readOnly = true)
    public ApiContracts.ProjectPage list(int page, int size) {
        Page<ProjectEntity> result = projects.findAllByWorkspaceHash(workspace.hash(), PageRequest.of(page, size,
                Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.asc("id"))));
        return new ApiContracts.ProjectPage(result.map(ProjectService::projectDto).getContent(), result.hasNext());
    }

    @Transactional(readOnly = true)
    public ApiContracts.Project get(UUID id) {
        return projectDto(projects.findByIdAndWorkspaceHash(id, workspace.hash()).orElseThrow(ProjectService::notFound));
    }

    @Transactional
    public ApiContracts.Revision save(UUID projectId, ApiContracts.SaveRevision request) {
        validator.validate(request.snapshot());
        ProjectEntity project = projects.findLockedByIdAndWorkspaceHash(projectId, workspace.hash()).orElseThrow(ProjectService::notFound);
        RevisionEntity existing = revisions.findById(request.id()).orElse(null);
        if (existing != null) {
            if (existing.getProjectId().equals(projectId)
                    && Objects.equals(existing.getParentRevisionId(), request.expectedRevisionId())
                    && existing.snapshot().equals(request.snapshot())) return revisionDto(existing);
            throw new ApiException(HttpStatus.CONFLICT, "REVISION_ID_REUSED",
                    "This revision ID was already used for different content.", project.getHeadRevisionId());
        }
        if (!Objects.equals(project.getHeadRevisionId(), request.expectedRevisionId())) {
            throw new ApiException(HttpStatus.CONFLICT, "REVISION_CONFLICT",
                    "A newer revision exists. Your workbook remains open for review.", project.getHeadRevisionId());
        }
        RevisionEntity revision = revisions.saveAndFlush(new RevisionEntity(request.id(), project, request.snapshot()));
        project.advanceHead(revision.getId());
        return revisionDto(revision);
    }

    @Transactional(readOnly = true)
    public ApiContracts.Revision revision(UUID projectId, UUID revisionId) {
        if (!projects.existsByIdAndWorkspaceHash(projectId, workspace.hash())) throw notFound();
        return revisionDto(revisions.findByIdAndProjectId(revisionId, projectId).orElseThrow(ProjectService::notFound));
    }

    private static ApiContracts.Project projectDto(ProjectEntity project) {
        return new ApiContracts.Project(project.getId(), project.getName(), project.getHeadRevisionId(),
                project.getRevisionNumber(), project.getCreatedAt(), project.getUpdatedAt());
    }

    private static ApiContracts.Revision revisionDto(RevisionEntity revision) {
        return new ApiContracts.Revision(revision.getId(), revision.getProjectId(), revision.getParentRevisionId(),
                revision.getRevisionNumber(), revision.getCreatedAt(), revision.snapshot());
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Project or revision was not found.");
    }
}
