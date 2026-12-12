package io.causelume;

import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.*;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
    "spring.datasource.url=jdbc:h2:mem:incident-review;DB_CLOSE_DELAY=-1",
    "APP_ADMIN_PASSWORD=test-admin-secret","APP_OPERATOR_PASSWORD=test-operator-secret"})
class IncidentReviewTest {
    @LocalServerPort int port;
    @Autowired Store store;
    final HttpClient http=HttpClient.newBuilder().cookieHandler(new CookieManager(null,CookiePolicy.ACCEPT_ALL)).build();
    final ObjectMapper json=new ObjectMapper();
    HttpResponse<String> call(String path,Object data) throws Exception{
        var req=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/"+path));
        if(data!=null)req.header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(data)));
        return http.send(req.build(),HttpResponse.BodyHandlers.ofString());
    }
    JsonNode ok(String path,Object data)throws Exception{
        var response=call(path,data);assertEquals(200,response.statusCode(),response.body());return json.readTree(response.body());
    }
    void login(String user)throws Exception{ok("login",Map.of("username",user,"password","test-"+user+"-secret"));}
    String path;
    JsonNode act(String action,Map<String,Object> extras)throws Exception{
        var body=new HashMap<>(extras);
        body.put("action",action);body.put("version",ok(path,null).get("version").asLong());body.put("note","operator observed a probe");
        return ok(path+"/actions",body);
    }
    @Test void incidentReviewAccessAndImmutableHistory()throws Exception{
        login("admin");
        var service=ok("services",Map.of("name","review-test","description","test","resource","http"));
        long sid=service.get("id").asLong();
        var settings=new HashMap<String,Object>(Map.of("version",0,"active",true,"ownerId",2,"environment","test",
            "name","review-test","description","test","resource","http","runbook","https://example.invalid/runbook"));
        assertEquals(1,ok("services/"+sid,settings).get("version").asLong());
        assertEquals(409,call("services/"+sid,settings).statusCode());
        settings.put("version",1);settings.put("runbook","javascript:alert(1)");
        assertEquals(400,call("services/"+sid,settings).statusCode());

        var created=ok("tickets",Map.of("serviceId",sid,"requestId",UUID.randomUUID(),"title","checkout failed","priority","P1"));
        path="tickets/"+created.get("id").asLong();
        login("operator");assertEquals(403,call(path+"/export",Map.of()).statusCode());
        login("admin");act("ASSIGN",Map.of("assigneeId",2));
        login("operator");act("START",Map.of());
        for(String result:new String[]{"UNKNOWN","FAILED"})
            assertEquals("PROCESSING",act("VERIFY",Map.of("verification",result)).get("status").asString());
        assertEquals("VERIFIED",act("VERIFY",Map.of("verification","PASSED")).get("status").asString());
        assertTrue(ok("overview",null).get("workItems").get("mine").get("items").toString().contains("checkout failed"));
        assertTrue(ok("tickets/page?scope=mine",null).get("items").toString().contains("checkout failed"));
        assertEquals("https://example.invalid/runbook",ok(path,null).get("runbook").asString());
        var review=Map.of("impact","payment backlog","startedAt","2026-05-01T10:00:00Z","endedAt","2026-05-01T10:15:00Z",
            "cause","saturated upstream pool","uncertainty","diagnosis pending traffic replay");
        assertEquals("CLOSED",act("CLOSE",Map.of("postmortem",review)).get("status").asString());
        assertFalse(ok("tickets/page?scope=mine",null).get("items").toString().contains("checkout failed"));
        var item=ok(path+"/improvements",Map.of("ownerId",2,"dueDate","2026-07-10","title","monitor upstream capacity"));
        var tracked=ok(path+"/improvements",Map.of("ownerId",2,"dueDate","2026-07-01","title","keep the probe enabled"));
        assertEquals(tracked.get("id"),ok("improvements/page",null).get("items").get(0).get("id"));
        ok(path+"/improvements/"+tracked.get("id").asLong(),Map.of("status","DONE","evidence","Probe returned 200 after deployment"));
        assertEquals(1,ok("improvements/page",null).get("total").asLong());
        assertTrue(ok(path,null).get("timeline").toString().contains("Probe returned 200 after deployment"));
        ok(path+"/improvements/"+item.get("id").asLong(),Map.of("status","DONE"));
        assertEquals(1,ok("tickets/page?q=saturated&priority=P1",null).get("total").asLong());
        assertEquals(2,ok(path+"/timeline?page=2&size=2",null).get("items").size());
        store.insert("insert into tasks(ticket_id,creator_id,request_id,status,analysis) values (?,?,?,'SUCCEEDED',?)",
            created.get("id").asLong(),2,UUID.randomUUID(),"{\"privateTrace\":\"excluded-sample\"}");
        long exports=store.db.queryForObject("select count(*) from audit where action='EXPORT_TICKET'",Long.class);
        assertEquals(405,call(path+"/export",null).statusCode());
        var crossSite=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/"+path+"/export"))
            .header("Content-Type","application/json").header("Origin","https://evil.example")
            .POST(HttpRequest.BodyPublishers.ofString("{}")).build();
        assertEquals(403,http.send(crossSite,HttpResponse.BodyHandlers.discarding()).statusCode());
        var formPost=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/"+path+"/export"))
            .header("Content-Type","application/x-www-form-urlencoded")
            .POST(HttpRequest.BodyPublishers.ofString("format=markdown")).build();
        assertEquals(415,http.send(formPost,HttpResponse.BodyHandlers.discarding()).statusCode());
        assertEquals(exports,store.db.queryForObject("select count(*) from audit where action='EXPORT_TICKET'",Long.class));
        var report=ok(path+"/export?format=json",Map.of());
        assertEquals("DONE",report.get("improvements").get(0).get("status").asString());
        assertEquals(1,report.get("investigations").size());
        assertFalse(report.toString().contains("excluded-sample"));
        var markdown=call(path+"/export?format=markdown",Map.of());assertEquals(200,markdown.statusCode());assertTrue(markdown.body().contains("saturated upstream pool"));
        assertEquals(exports+2,store.db.queryForObject("select count(*) from audit where action='EXPORT_TICKET'",Long.class));
        assertEquals(403,call("retention/preview",null).statusCode());
        var reopened=act("REOPEN",Map.of());
        assertEquals("PROCESSING",reopened.get("status").asString());
        assertEquals("saturated upstream pool",reopened.get("cause").asString());
        assertEquals("P2",act("PRIORITY",Map.of("priority","P2")).get("priority").asString());
        var verified=act("VERIFY",Map.of("verification","PASSED"));
        var reclosed=ok(path+"/actions",Map.of("action","CLOSE","version",verified.get("version"),"note","new review"));
        assertEquals("new review",reclosed.get("review").asString());
        var latest=ok(path+"/export",Map.of()).get("ticket");
        for(String field:new String[]{"impact","incidentStartedAt","incidentEndedAt","cause","uncertainty"}) {
            assertTrue(reclosed.get(field).isNull(),field);
            assertTrue(latest.get(field).isNull(),field);
        }
        assertEquals(0,ok("tickets/page?q=saturated",null).get("total").asLong());
        login("admin");settings.put("active",false);settings.put("runbook","https://example.invalid/guide");ok("services/"+sid,settings);
        assertEquals(409,call("tickets",Map.of("serviceId",sid,"requestId",UUID.randomUUID(),"title","new")).statusCode());
        assertTrue(ok("retention/preview",null).get("previewOnly").asBoolean());
        var deletion=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/retention/preview"))
            .header("Content-Type","application/json").DELETE().build();
        assertEquals(405,http.send(deletion,HttpResponse.BodyHandlers.discarding()).statusCode());
        assertEquals("P2",ok(path,null).get("priority").asString());
    }

    @Test void processingHandoverChecksVersionAndNotifiesTheNewOwnerOnce()throws Exception{
        login("admin");
        var created=ok("tickets",Map.of("serviceId",1,"requestId",UUID.randomUUID(),"title","processing handover","priority","P1"));
        path="tickets/"+created.get("id").asLong();
        act("ASSIGN",Map.of("assigneeId",2));
        login("operator");
        var processing=act("START",Map.of());
        var handover=Map.of("action","REASSIGN","version",processing.get("version"),"assigneeId",1,"note","probe log is on the ticket");
        assertEquals(403,call(path+"/actions",handover).statusCode());
        assertTrue(ok("tickets/page?scope=mine",null).get("items").toString().contains("processing handover"));
        login("admin");
        var request=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/"+path+"/actions"))
            .header("Content-Type","application/json")
            .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(handover))).build();
        var first=http.sendAsync(request,HttpResponse.BodyHandlers.ofString());
        var second=http.sendAsync(request,HttpResponse.BodyHandlers.ofString());
        assertEquals(java.util.Set.of(200,409),java.util.Set.of(first.get().statusCode(),second.get().statusCode()));
        var detail=ok(path,null);
        assertEquals("PROCESSING",detail.get("status").asString());
        assertEquals(1,detail.get("assigneeId").asLong());
        assertTrue(detail.get("timeline").toString().contains("operator → admin"));
        assertEquals(1L,store.db.queryForObject("select count(*) from notifications where ticket_id=? and event_type='REASSIGN' and recipient_id=1",Long.class,created.get("id").asLong()));
        login("operator");
        assertEquals(403,call(path+"/actions",Map.of("action","VERIFY","version",detail.get("version"),"note","old owner")).statusCode());
        login("admin");
        act("VERIFY",Map.of("verification","PASSED"));
        long relief=ok("users",Map.of("username","relief","password","test-relief-secret","role","OPERATOR")).get("id").asLong();
        var originallyVerified=act("REASSIGN",Map.of("assigneeId",relief));
        assertEquals("VERIFIED",originallyVerified.get("status").asString());
        ok("users/"+relief+"/status",Map.of("active",false));
        assertTrue(ok("tickets/page?scope=unassigned",null).get("items").toString().contains("processing handover"));
        assertEquals("VERIFIED",act("REASSIGN",Map.of("assigneeId",1)).get("status").asString());
        assertFalse(ok("tickets/page?scope=unassigned",null).get("items").toString().contains("processing handover"));
    }
}
