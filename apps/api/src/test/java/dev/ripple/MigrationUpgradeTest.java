package dev.ripple;

import javax.sql.DataSource;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT)
class MigrationUpgradeTest extends DatabaseTest {
    @Autowired DataSource dataSource;

    @Test void preservesExistingRevisionWhenUpgradingV1() {
        // A unique schema isolates this upgrade from application tables and other tests.
        String schema = "upgrade_" + UUID.randomUUID().toString().replace("-", "");
        Flyway.configure().dataSource(dataSource).schemas(schema).target("1").load().migrate();
        JdbcTemplate db = new JdbcTemplate(dataSource);
        UUID project = UUID.randomUUID();
        UUID revision = UUID.randomUUID();
        db.update("insert into " + schema + ".projects(id,name,created_at,updated_at) values (?,'Existing',now(),now())", project);
        db.update("insert into " + schema + ".workbook_revisions(id,project_id,revision_number,schema_version,univer_version,workbook,created_at) values (?,?,1,1,'1.5.2','{\"id\":\"preserved\"}'::jsonb,now())", revision, project);
        db.update("update " + schema + ".projects set head_revision_id=?,revision_number=1 where id=?", revision, project);
        Flyway upgraded = Flyway.configure().dataSource(dataSource).schemas(schema).load();
        upgraded.migrate();
        upgraded.validate();
        assertThat(upgraded.info().current().getVersion().getVersion()).isEqualTo("2");
        assertThat(db.queryForObject("select workbook->>'id' from " + schema + ".workbook_revisions where id=?", String.class, revision)).isEqualTo("preserved");
        assertThat(db.queryForObject("select count(*) from " + schema + ".scenarios", Long.class)).isZero();
    }
}
