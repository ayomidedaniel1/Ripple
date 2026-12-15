package dev.ripple.projects;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static dev.ripple.projects.CanvasContracts.*;

@Service
public class CanvasService {
    private final ProjectRepository projects;
    private final BrowserWorkspace workspace;
    private final JdbcTemplate database;
    private final ObjectMapper mapper;

    public CanvasService(ProjectRepository projects, BrowserWorkspace workspace, JdbcTemplate database, ObjectMapper mapper) {
        this.projects = projects;
        this.workspace = workspace;
        this.database = database;
        this.mapper = mapper;
    }

    @Transactional(readOnly=true)
    public Canvas get(UUID projectId) {
        if (!projects.existsByIdAndWorkspaceHash(projectId, workspace.hash())) throw missing();
        return read(projectId);
    }

    private Canvas read(UUID projectId) {
        return database.query("select version,schema_version,pins from impact_canvases where project_id=?",
            (row, index) -> new Canvas(row.getLong("version"), row.getInt("schema_version"), decode(row.getString("pins"))),
            projectId).stream().findFirst().orElse(new Canvas(0, 1, List.of()));
    }

    @Transactional
    public Canvas save(UUID projectId, SaveCanvas body) {
        // The project lock also serializes two first-time canvas inserts.
        projects.findLockedByIdAndWorkspaceHash(projectId, workspace.hash()).orElseThrow(CanvasService::missing);
        validate(body.pins());
        Canvas current = read(projectId);
        // A lost response can retry the identical committed write without incrementing twice.
        if (current.version() == body.expectedVersion() + 1 && current.pins().equals(body.pins())) return current;
        if (current.version() != body.expectedVersion()) {
            throw new ApiException(HttpStatus.CONFLICT, "CANVAS_CONFLICT",
                "Canvas changed in another tab. Your local layout is retained. Review the saved layout before replacing it.");
        }
        database.update("""
            insert into impact_canvases(project_id,version,schema_version,pins) values (?,?,1,?::jsonb)
            on conflict (project_id) do update set version=excluded.version,pins=excluded.pins,updated_at=now()
            """, projectId, current.version() + 1, encode(body.pins()));
        return read(projectId);
    }

    private void validate(List<Pin> pins) {
        var ids = new HashSet<UUID>();
        for (Pin pin : pins) {
            if (!ids.add(pin.id())) throw invalid("Pin IDs must be unique.");
            String[] ends = pin.address().split(":");
            int[] first = coordinate(ends[0]);
            int[] last = coordinate(ends[ends.length - 1]);
            int rows = last[0] - first[0] + 1;
            int columns = last[1] - first[1] + 1;
            if (rows < 1 || columns < 1 || (rows > 1 && columns > 1) || Math.max(rows, columns) > 60)
                throw invalid("Select one row or column of at most 60 cells.");
            int count = Math.max(rows, columns);
            if (pin.view() == View.metric && count != 1) throw invalid("Metric cards require one cell.");
            if (pin.view() == View.line && count < 2) throw invalid("Line charts require at least two cells.");
        }
    }

    private int[] coordinate(String address) {
        int split = 0;
        int column = 0;
        while (split < address.length() && Character.isLetter(address.charAt(split))) {
            column = column * 26 + address.charAt(split++) - 'A' + 1;
        }
        int row = Integer.parseInt(address.substring(split));
        if (row > 1048576 || column > 16384) throw invalid("Address exceeds supported sheet limits.");
        return new int[]{row, column};
    }

    private List<Pin> decode(String value) {
        try { return mapper.readValue(value, new TypeReference<List<Pin>>() {}); }
        catch (JsonProcessingException error) { throw new IllegalStateException("Invalid stored canvas", error); }
    }
    private String encode(List<Pin> pins) {
        try { return mapper.writeValueAsString(pins); }
        catch (JsonProcessingException error) { throw new IllegalStateException("Could not encode canvas", error); }
    }
    private static ApiException missing() { return new ApiException(HttpStatus.NOT_FOUND,"NOT_FOUND","Project was not found."); }
    private static ApiException invalid(String message) { return new ApiException(HttpStatus.BAD_REQUEST,"INVALID_CANVAS",message); }
}
