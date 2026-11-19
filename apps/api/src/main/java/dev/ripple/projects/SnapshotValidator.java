package dev.ripple.projects;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
public class SnapshotValidator {
    private static final int MAX_BYTES = 5 * 1024 * 1024;
    private static final int MAX_CELLS = 100_000;
    private final ObjectMapper mapper;

    public SnapshotValidator(ObjectMapper mapper) { this.mapper = mapper; }

    public void validate(ApiContracts.Snapshot snapshot) {
        try {
            if (mapper.writeValueAsBytes(snapshot).length > MAX_BYTES) {
                throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "SNAPSHOT_TOO_LARGE", "Snapshot exceeds 5 MiB.");
            }
        } catch (JsonProcessingException cause) {
            throw invalid();
        }
        JsonNode workbook = snapshot.workbook();
        JsonNode order = workbook.path("sheetOrder");
        JsonNode sheets = workbook.path("sheets");
        if (!workbook.isObject() || !validIdentifier(workbook.path("id"))
                || !order.isArray() || order.isEmpty() || order.size() > 64
                || !sheets.isObject() || sheets.size() != order.size()) throw invalid();
        HashSet<String> identities = new HashSet<>();
        HashSet<String> names = new HashSet<>();
        int cells = 0;
        for (JsonNode identity : order) {
            if (!validIdentifier(identity) || !identities.add(identity.asText())) throw invalid();
            JsonNode sheet = sheets.path(identity.asText());
            if (!identity.equals(sheet.path("id")) || !sheet.path("name").isTextual()
                    || sheet.path("name").asText().isBlank() || sheet.path("name").asText().length() > 120
                    || !names.add(sheet.path("name").asText())) throw invalid();
            int rows = positiveBound(sheet.path("rowCount"), 100_000);
            int columns = positiveBound(sheet.path("columnCount"), 16_384);
            JsonNode data = sheet.path("cellData");
            if (data.isMissingNode()) continue;
            if (!data.isObject()) throw invalid();
            Iterator<Map.Entry<String, JsonNode>> rowEntries = data.properties().iterator();
            while (rowEntries.hasNext()) {
                Map.Entry<String, JsonNode> row = rowEntries.next();
                if (!validIndex(row.getKey(), rows) || !row.getValue().isObject()) throw invalid();
                Iterator<Map.Entry<String, JsonNode>> columnEntries = row.getValue().properties().iterator();
                while (columnEntries.hasNext()) {
                    Map.Entry<String, JsonNode> cell = columnEntries.next();
                    if (++cells > MAX_CELLS || !validIndex(cell.getKey(), columns)
                            || !(cell.getValue().isObject() || cell.getValue().isNull())) throw invalid();
                }
            }
        }
    }

    private boolean validIdentifier(JsonNode node) {
        return node.isTextual() && !node.asText().isBlank() && node.asText().length() <= 128;
    }

    private int positiveBound(JsonNode node, int maximum) {
        if (!node.isIntegralNumber() || !node.canConvertToInt() || node.intValue() < 1 || node.intValue() > maximum) throw invalid();
        return node.intValue();
    }

    private boolean validIndex(String index, int maximum) {
        try {
            int value = Integer.parseInt(index);
            return value >= 0 && value < maximum && Integer.toString(value).equals(index);
        } catch (NumberFormatException cause) {
            return false;
        }
    }

    private ApiException invalid() {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_SNAPSHOT",
                "Snapshot requires consistent sheet identities, dimensions and bounded cell data.");
    }
}
