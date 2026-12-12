package io.causelume;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties={
    "spring.datasource.url=jdbc:h2:mem:budget",
    "APP_ADMIN_PASSWORD=test-admin-secret","APP_OPERATOR_PASSWORD=test-operator-secret",
    "AGENT_MODE=holmes","MODEL_DAILY_BUDGET_USD=1.00","MODEL_RESERVATION_USD=0.60"})
@Transactional
class ModelBudgetTest {
    @Autowired ModelBudgets budgets;
    @Autowired Store store;
    @Autowired ObjectMapper json;

    @Test void unknownCallsKeepTheirReservationAndReportedUsageSettles() {
        long ticket=store.insert("insert into tickets(service_id,title,status,creator_id,request_id) values(1,'budget','ASSIGNED',1,?)",UUID.randomUUID());
        long first=task(ticket),second=task(ticket);
        budgets.reserve(first);
        var rejected=assertThrows(Problem.class,()->budgets.reserve(second));
        assertEquals(429,rejected.status);
        store.db.update("update tasks set status='FAILED' where id=?",first);
        budgets.reconcileFinished();
        assertEquals("UNKNOWN",store.one("select state from model_reservations where task_id=?",first).get("state"));
        assertThrows(Problem.class,()->budgets.reserve(second));
        store.db.update("update model_reservations set state='SETTLED',actual_usd=0.1 where task_id=?",first);
        budgets.reserve(second);
        store.db.update("update tasks set status='SUCCEEDED',analysis=? where id=?","{\"usage\":{\"costUsd\":0.2}}",second);
        budgets.reconcileFinished();
        assertEquals(0,new BigDecimal("0.2").compareTo((BigDecimal)store.one("select actual_usd from model_reservations where task_id=?",second).get("actualUsd")));
    }

    @Test void unlimitedCallsKeepAnAccountingRecordWithoutBlockingNewCalls() {
        var unlimited=new ModelBudgets(store,new MockEnvironment().withProperty("AGENT_MODE","holmes"),json);
        long ticket=store.insert("insert into tickets(service_id,title,status,creator_id,request_id) values(1,'unlimited','ASSIGNED',1,?)",UUID.randomUUID());
        long first=task(ticket),second=task(ticket);
        unlimited.reserve(first);
        store.db.update("update tasks set status='FAILED' where id=?",first);
        unlimited.reconcileFinished();
        assertEquals("UNKNOWN",store.one("select state from model_reservations where task_id=?",first).get("state"));

        unlimited.reserve(second);
        var entry=store.one("select state,reserved_usd from model_reservations where task_id=?",second);
        assertEquals("HELD",entry.get("state"));
        assertEquals(0,((BigDecimal)entry.get("reservedUsd")).signum());
    }

    @Test void usageTotalsSeparateModelsUnknownCallsAndSettledFees() {
        var unlimited=new ModelBudgets(store,new MockEnvironment().withProperty("AGENT_MODE","holmes"),json);
        long ticket=store.insert("insert into tickets(service_id,title,status,creator_id,request_id) values(1,'usage','ASSIGNED',1,?)",UUID.randomUUID());
        for (String analysis:new String[]{
                "{\"modelExecution\":\"called\",\"usage\":{\"model\":\"gpt-6.1-sol\",\"inputTokens\":120,\"outputTokens\":20,\"estimatedCostUsd\":0.02}}",
                "{\"modelExecution\":\"called\",\"usage\":{\"model\":\"gpt-6.1-sol\",\"inputTokens\":100}}",
                "{\"modelExecution\":\"called\",\"usage\":{\"model\":\"gpt-6-luna\",\"outputTokens\":10}}",
                "{\"modelExecution\":\"skipped_no_evidence\",\"usage\":{\"inputTokens\":0,\"outputTokens\":0,\"costUsd\":0}}",null}) {
            long id=task(ticket);
            unlimited.reserve(id);
            store.db.update("update tasks set status=?,analysis=? where id=?",analysis==null?"FAILED":"SUCCEEDED",analysis,id);
            if(analysis!=null && analysis.contains("0.02"))
                store.db.update("update model_reservations set state='SETTLED',actual_usd=0.01 where task_id=?",id);
        }
        unlimited.reconcileFinished();
        var date=LocalDate.now(ZoneOffset.UTC);
        var totals=unlimited.dailyUsage(date);
        assertEquals(4,totals.size());
        var sol=totals.stream().filter(row->"gpt-6.1-sol".equals(row.model())).findFirst().orElseThrow();
        assertEquals(2,sol.called());
        assertEquals(220L,sol.inputTokens());
        assertEquals(20L,sol.outputTokens());
        assertEquals(1,sol.outputReported());
        assertEquals(1,sol.estimatedReported());
        assertEquals(0,new BigDecimal("0.02").compareTo(sol.estimatedUsd()));
        assertEquals(1,sol.actualReported());
        assertEquals(0,new BigDecimal("0.01").compareTo(sol.actualUsd()));
        assertEquals(1,totals.getFirst().unknownExecution());
        assertNull(totals.getFirst().inputTokens());
        assertEquals(1,totals.getLast().skipped());
        assertEquals(0L,totals.getLast().inputTokens());
        assertTrue(unlimited.dailyUsage(date.minusDays(1)).isEmpty());
    }

    @Test void ledgerCursorFindsOlderUnknownCostsWithoutChangingDailyTotals() {
        var request=new MockHttpServletRequest();
        request.setAttribute("currentActor",new Actor(1L,"admin","ADMIN",null,false,false,0));
        long ticket=store.insert("insert into tickets(service_id,title,status,creator_id,request_id) values(1,'ledger','ASSIGNED',1,?)",UUID.randomUUID());
        var today=LocalDate.now(ZoneOffset.UTC);
        long first=0;
        for(int i=0;i<=100;i++) {
            long id=store.insert("insert into tasks(ticket_id,creator_id,request_id,status) values(?,1,?,'FAILED')",ticket,UUID.randomUUID());
            if(i==0) first=id;
            store.db.update("insert into model_reservations(task_id,reserved_usd,state,budget_date) values(?,0.5,'UNKNOWN',?)",id,today.minusDays(1));
        }
        long current=task(ticket);
        budgets.reserve(current);
        var all=budgets.overview(null,null,request);
        assertEquals(current,all.reservations().getFirst().get("taskId"));
        assertEquals(100,all.reservations().size());
        var pending=budgets.overview(null,"UNKNOWN",request);
        assertEquals(100,pending.reservations().size());
        assertTrue(pending.reservations().stream().allMatch(r->"UNKNOWN".equals(r.get("state"))));
        assertEquals(pending.reservations().getLast().get("taskId"),pending.nextCursor());
        var last=budgets.overview(pending.nextCursor(),"UNKNOWN",request);
        assertEquals(1,last.reservations().size());
        assertEquals(first,last.reservations().getFirst().get("taskId"));
        assertNull(last.nextCursor());
        assertEquals(1,all.usageByModel().size());
        assertEquals(all.usageByModel(),last.usageByModel());
        budgets.settle(first,new ModelBudgets.Settlement(new BigDecimal("0.1"),"provider invoice"),request);
        assertTrue(budgets.overview(pending.nextCursor(),"UNKNOWN",request).reservations().isEmpty());
        assertThrows(Problem.class,()->budgets.overview(0L,null,request));
        assertThrows(Problem.class,()->budgets.overview(null,"INVALID",request));
        request.setAttribute("currentActor",new Actor(2L,"operator","OPERATOR",null,false,false,0));
        assertEquals(403,assertThrows(Problem.class,()->budgets.overview(null,"UNKNOWN",request)).status);
    }

    private long task(long ticket) {
        return store.insert("insert into tasks(ticket_id,creator_id,request_id,status) values(?,1,?,'PENDING')",ticket,UUID.randomUUID());
    }
}
