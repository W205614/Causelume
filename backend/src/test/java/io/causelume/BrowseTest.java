package io.causelume;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.transaction.annotation.Transactional;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:browse",
    "APP_ADMIN_PASSWORD=test-admin-secret", "APP_OPERATOR_PASSWORD=test-operator-secret"})
@Transactional
class BrowseTest {
    @Autowired Browse browse;
    @Autowired Store store;

    @Test void pageTotalsAndLinksUseTheWholeFilteredDataset() {
        long secondService = store.insert("insert into services(name, description, resource) values (?,?,?)", "payments", "test", "test");
        long alert = store.insert("insert into alerts(service_id,source,external_id,severity,title,occurred_at) values (1,'probe','a','CRITICAL','slow',current_timestamp)");
        long first = ticket("Pool 100% unavailable", 1, alert);
        long second = ticket("Pool busy", 1, null);
        ticket("Other service", secondService, null);

        var page = browse.tickets(2, 1, "OPEN", 1L, 1L, "pool");
        assertEquals(2, page.total());
        assertEquals(first, page.items().getFirst().get("id"));
        assertEquals(second, browse.tickets(1, 1, null, null, null, "#" + second).items().getFirst().get("id"));
        assertEquals(1, browse.tickets(1, 20, null, null, null, "%").total());
        assertTrue(browse.tickets(3, 1, null, 1L, null, null).items().isEmpty());
        var linked = browse.alerts(1, 1, "CRITICAL", 1L,null,null,request()).items().getFirst();
        assertEquals(first, linked.get("ticketId"));
        assertEquals("checkout", linked.get("serviceName"));

        store.insert("insert into tasks(ticket_id,creator_id,request_id,status) values (?,1,?,'PENDING')", first, UUID.randomUUID());
        store.insert("insert into tasks(ticket_id,creator_id,request_id,status,summary,analysis) values (?,1,?,'SUCCEEDED',?,?)",
            second, UUID.randomUUID(), "saved summary", "{\"evidence\":[]}");
        var item = browse.tasks(1, 1, "SUCCEEDED", second, 1L,null,null,request()).items().getFirst();
        assertEquals("saved summary", item.get("summary"));
        assertFalse(item.containsKey("analysis"));
        assertFalse(item.containsKey("result"));
        var overview = browse.overview(null,request());
        assertEquals(3L, overview.get("openTickets"));
        assertEquals(1L, overview.get("activeTasks"));
        assertEquals(1L, ((Map<?,?>)overview.get("taskCounts")).get("PENDING"));
        assertEquals(0L, overview.get("activeCriticalAlerts"));
        assertNull(((Map<?,?>)overview.get("latestTask")).get("completeness"));
    }

    @Test void dashboardLinksAndLatestResultRespectMembershipAndExplicitTeamScope() {
        var operator = new MockHttpServletRequest();
        operator.setAttribute("currentActor",new Actor(2L,"operator","OPERATOR",null,false,false,0));
        long team = store.insert("insert into teams(slug,name) values ('other','Other team')");
        long otherService = store.insert("insert into services(name,description,resource,team_id) values ('checkout','test','test',?)",team);
        long active = ticket("Active incident",1,null);
        long closed = ticket("Closed incident",1,null);
        store.db.update("update tickets set status='CLOSED' where id=?",closed);
        long other = ticket("Other incident",otherService,null);
        String alertSql = "insert into alerts(service_id,source,external_id,severity,title,occurred_at,lifecycle_status) values (?,'am',?,'CRITICAL','503',current_timestamp,?)";
        store.db.update(alertSql,1,"a","FIRING");
        store.db.update(alertSql,1,"b","RESOLVED");
        store.db.update(alertSql,otherService,"c","FIRING");
        String taskSql = "insert into tasks(ticket_id,creator_id,request_id,status,analysis,finished_at) values (?,1,?,?,?,?)";
        var now = java.time.Instant.now();
        long latest = store.insert(taskSql,active,UUID.randomUUID(),"SUCCEEDED",
            "{\"completeness\":\"partial\",\"modelExecution\":\"called\",\"evidence\":[\"private\"]}",now);
        store.insert(taskSql,closed,UUID.randomUUID(),"SUCCEEDED","{}",now.minusSeconds(5));
        store.insert(taskSql,other,UUID.randomUUID(),"SUCCEEDED","{}",now.plusSeconds(5));
        store.insert(taskSql,active,UUID.randomUUID(),"PENDING",null,null);
        store.insert(taskSql,active,UUID.randomUUID(),"RUNNING",null,null);
        store.insert(taskSql,other,UUID.randomUUID(),"PENDING",null,null);

        var summary = browse.overview(null,operator);
        assertEquals(1L,summary.get("openTickets"));
        assertEquals(2L,summary.get("criticalAlerts"));
        assertEquals(1L,summary.get("activeCriticalAlerts"));
        assertEquals(2L,summary.get("activeTasks"));
        var result = (Map<?,?>)summary.get("latestTask");
        assertEquals(latest,result.get("id"));
        assertEquals(1L,result.get("teamId"));
        assertEquals("partial",result.get("completeness"));
        assertEquals("called",result.get("modelExecution"));
        assertFalse(result.containsKey("analysis"));
        assertFalse(result.containsKey("evidence"));
        assertNull(browse.overview(team,operator).get("latestTask"));
        assertEquals(team,((Map<?,?>)browse.overview(team,request()).get("latestTask")).get("teamId"));
        var alerts = browse.alerts(1,20,"CRITICAL",null,null,"FIRING",operator);
        assertEquals(summary.get("activeCriticalAlerts"),alerts.total());
        assertEquals(1L,alerts.items().getFirst().get("teamId"));
        var tasks = browse.tasks(1,20,null,null,null,null,"active",operator);
        assertEquals(summary.get("activeTasks"),tasks.total());
        assertEquals(1L,tasks.items().getFirst().get("teamId"));
        var tickets = browse.tickets(1,20,null,null,null,null,null,"open",null,operator);
        assertEquals(summary.get("openTickets"),tickets.total());
        assertEquals(active,tickets.items().getFirst().get("id"));
    }

    @Test void invalidFiltersAndPageSizesFailAtTheBoundary() {
        assertThrows(Problem.class, () -> browse.tickets(1, 101, null, null, null, null));
        assertThrows(Problem.class, () -> browse.alerts(0, 20, "CRITICAL", null,null,null,request()));
        assertThrows(Problem.class, () -> browse.alerts(1, 20, null, null,null,"WRONG",request()));
        assertThrows(Problem.class, () -> browse.tasks(1, 20, "WRONG", null, null,null,null,request()));
        assertThrows(Problem.class, () -> browse.tasks(1, 20, null, null, null,null,"WRONG",request()));
        assertThrows(Problem.class, () -> browse.tickets(1, 20, null, -1L, null, null));
    }

    private MockHttpServletRequest request() {
        var request=new MockHttpServletRequest();
        request.setAttribute("currentActor",new Actor(1L,"admin","ADMIN",null,false,false,0));
        return request;
    }

    private long ticket(String title, long service, Long alert) {
        return store.insert("insert into tickets(service_id,alert_id,title,status,creator_id,request_id,assignee_id) values (?,?,?,'OPEN',1,?,1)",
            service, alert, title, UUID.randomUUID());
    }
}
