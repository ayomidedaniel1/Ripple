package dev.ripple;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.ripple.projects.*;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT)
class ScenarioTest extends DatabaseTest {
 @Autowired TestRestTemplate http;
 @Autowired ObjectMapper json;
 @Test void concurrentBranchRetriesReturnOneDraftAndRejectDifferentContent() throws Exception {
  UUID project = UUID.randomUUID();
  UUID revision = UUID.randomUUID();
  UUID id = UUID.randomUUID();
  String root = "/api/projects/" + project;
  String path = root + "/scenarios";
  http.postForEntity("/api/projects", new ApiContracts.CreateProject(project, "Branch retry"), String.class);
  var snapshot = new ApiContracts.Snapshot(1, "1.5.2", json.readTree("""
   {"id":"book","sheetOrder":["s"],"sheets":{"s":{"id":"s","name":"Inputs","rowCount":10,"columnCount":10}}}
   """));
  assertThat(http.postForEntity(root + "/revisions", new ApiContracts.SaveRevision(revision, null, snapshot),
      String.class).getStatusCode()).isEqualTo(HttpStatus.CREATED);
  var request = java.util.Map.of("id", id, "baseRevisionId", revision, "name", "Draft");
  var first = CompletableFuture.supplyAsync(() -> http.postForEntity(path, request, ScenarioService.Scenario.class));
  var second = http.postForEntity(path, request, ScenarioService.Scenario.class);
  assertThat(first.join().getStatusCode()).isEqualTo(HttpStatus.OK);
  assertThat(second.getStatusCode()).isEqualTo(HttpStatus.OK);
  assertThat(second.getBody().id()).isEqualTo(id);
  assertThat(first.join().getBody()).isEqualTo(second.getBody());
  assertThat(http.getForObject(path, ScenarioService.Scenario[].class)).hasSize(1);
  var different = java.util.Map.of("id", id, "baseRevisionId", revision, "name", "Changed");
  assertThat(http.postForEntity(path, different, String.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
  var fresh = java.util.Map.of("id", UUID.randomUUID(), "baseRevisionId", revision, "name", "Draft");
  assertThat(http.postForEntity(path, fresh, String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
  assertThat(http.getForObject(path, ScenarioService.Scenario[].class)).hasSize(2);
  String discard = path + "/" + id + "/discard";
  var expected = new ScenarioService.Expected(0L);
  assertThat(http.postForEntity(discard, expected, String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
  assertThat(http.postForEntity(discard, expected, String.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
  assertThat(http.postForEntity(path, request, String.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
 }

 @Test void lifecycleAndConflicts() throws Exception {
  UUID project=UUID.randomUUID();
  http.postForEntity("/api/projects",new ApiContracts.CreateProject(project,"Scenario test"),String.class);
  var snapshot=new ApiContracts.Snapshot(1,"1.5.2",json.readTree("""
   {"id":"book","sheetOrder":["s"],"sheets":{"s":{"id":"s","name":"Inputs","rowCount":10,"columnCount":10,"cellData":{"0":{"0":{"v":120}}}}}}
   """));
  UUID revision=UUID.randomUUID();
  String root="/api/projects/"+project;
  assertThat(http.postForEntity(root+"/revisions",new ApiContracts.SaveRevision(revision,null,snapshot),String.class).getStatusCode()).isEqualTo(HttpStatus.CREATED);
  String path=root+"/scenarios";
  var branch=http.postForObject(path,new ScenarioService.Branch(revision,"Draft",null),ScenarioService.Scenario.class);
  String id=path+"/"+branch.id();
  var changed=new ApiContracts.Snapshot(1,"1.5.2",snapshot.workbook().deepCopy());
  ((com.fasterxml.jackson.databind.node.ObjectNode)changed.workbook().at("/sheets/s/cellData/0/0")).put("v",150);
  var edit=new ScenarioService.Edit(0L,"Renamed",changed);
  var a=CompletableFuture.supplyAsync(()->http.postForEntity(id+"/save",edit,String.class).getStatusCode().value());
  var b=CompletableFuture.supplyAsync(()->http.postForEntity(id+"/save",edit,String.class).getStatusCode().value());
  assertThat(java.util.List.of(a.join(),b.join())).containsExactlyInAnyOrder(200,409);
  assertThat(http.getForObject(id,ScenarioService.Draft.class).scenario().name()).isEqualTo("Renamed");
  assertThat(http.getForObject(id,ScenarioService.Draft.class).snapshot()).isEqualTo(changed);
  assertThat(http.getForEntity("/api/projects/"+UUID.randomUUID()+"/scenarios/"+branch.id(),String.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
  assertThat(http.postForEntity(id+"/save",new ScenarioService.Edit(1L,"Bad",new ApiContracts.Snapshot(1,"1.5.2",json.createObjectNode())),String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
  assertThat(http.postForEntity(id+"/apply",new ScenarioService.Expected(0L),String.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
  var applied=http.postForObject(id+"/apply",new ScenarioService.Expected(1L),ScenarioService.Scenario.class);
  assertThat(applied.status()).isEqualTo("APPLIED");
  assertThat(applied.appliedRevisionId()).isNotNull();
  var reopened=http.getForObject(root+"/revisions/"+applied.appliedRevisionId(),ApiContracts.Revision.class);
  assertThat(reopened.snapshot()).isEqualTo(changed);
  assertThat(reopened.parentRevisionId()).isEqualTo(revision);
  assertThat(http.postForEntity(id+"/apply",new ScenarioService.Expected(1L),String.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
  assertThat(http.getForObject(root+"/revisions/"+revision,ApiContracts.Revision.class).snapshot()).isEqualTo(snapshot);
  var older=http.postForObject(path,new ScenarioService.Branch(revision,"Older",null),ScenarioService.Scenario.class);
  assertThat(http.postForEntity(path+"/"+older.id()+"/apply",new ScenarioService.Expected(0L),String.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
  assertThat(http.getForObject(path+"/"+older.id(),ScenarioService.Draft.class).scenario().version()).isZero();
  assertThat(http.postForObject(path+"/"+older.id()+"/discard",new ScenarioService.Expected(0L),ScenarioService.Scenario.class).status()).isEqualTo("DISCARDED");
  assertThat(http.getForEntity(path+"/"+UUID.randomUUID(),String.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
  assertThat(http.postForEntity(path,new ScenarioService.Branch(revision," ",null),String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
  assertThat(http.getForObject(path,ScenarioService.Scenario[].class)).hasSize(2);
 }
}
