package io.causelume;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.env.Environment;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/budget")
class ModelBudgets {
    private final Store store;
    private final Environment env;
    private final ObjectMapper json;

    ModelBudgets(Store store, Environment env, ObjectMapper json) {
        this.store=store;
        this.env=env;
        this.json=json;
    }

    private BigDecimal amount(String name) {
        String raw=env.getProperty(name);
        if(raw==null || raw.isBlank()) throw new Problem(503,"真实调查需要配置 "+name);
        try {
            var value=new BigDecimal(raw);
            if(value.signum()<=0 || value.scale()>6 || value.compareTo(new BigDecimal("10000"))>0)
                throw new NumberFormatException();
            return value;
        } catch(NumberFormatException invalid) {
            throw new Problem(503,name+" 必须为正数，最多六位小数且不超过 10000");
        }
    }

    void reserve(long task) {
        if(!env.getProperty("AGENT_MODE","offline").equals("holmes")) return;
        boolean limited=!env.getProperty("MODEL_DAILY_BUDGET_USD","").isBlank();
        BigDecimal reserve=BigDecimal.ZERO;
        store.one("select id from model_budget_lock where id=1 for update");
        LocalDate today=LocalDate.now(ZoneOffset.UTC);
        if(limited) {
            BigDecimal daily=amount("MODEL_DAILY_BUDGET_USD");
            reserve=amount("MODEL_RESERVATION_USD");
            BigDecimal committed=store.db.queryForObject(
                "select coalesce(sum(case when state='SETTLED' then actual_usd else reserved_usd end),0) from model_reservations where budget_date=?",
                BigDecimal.class,today);
            if(committed.add(reserve).compareTo(daily)>0) throw new Problem(429,"今日模型预留额度不足，请核对未结算调查或调整预算");
        }
        store.db.update("insert into model_reservations(task_id,reserved_usd,state,budget_date) values (?,?,'HELD',?)",task,reserve,today);
    }

    @Scheduled(fixedDelay=2000)
    @Transactional
    public void reconcileFinished() {
        store.one("select id from model_budget_lock where id=1 for update");
        for(var row:store.rows("select r.task_id,t.analysis from model_reservations r join tasks t on t.id=r.task_id where r.state='HELD' and t.status in ('SUCCEEDED','FAILED')")) {
            BigDecimal actual=null;
            String analysis=(String)row.get("analysis");
            if(analysis!=null) {
                var usage=json.readTree(analysis).path("usage");
                if(usage.path("costUsd").isNumber() && validAmount(usage.path("costUsd").decimalValue()))
                    actual=usage.get("costUsd").decimalValue();
            }
            store.db.update("update model_reservations set state=?,actual_usd=? where task_id=? and state='HELD'",
                actual==null ? "UNKNOWN" : "SETTLED",actual,row.get("taskId"));
        }
    }

    record Budget(String mode,String dailyBudgetUsd,String reservationUsd,String usageDateUtc,List<ModelUsage> usageByModel,
                  List<Map<String,Object>> reservations,Long nextCursor) {}

    @GetMapping @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    Budget overview(@RequestParam(required=false) Long afterId,@RequestParam(required=false) String state,HttpServletRequest req) {
        Access.actor(req).admin();
        if(afterId!=null && afterId<1) throw new Problem(400,"afterId 必须是正整数");
        if(state!=null) Problem.choice(state,Set.of("UNKNOWN"),"state");
        long cursor=afterId==null ? Long.MAX_VALUE : afterId;
        var rows=store.rows("select * from model_reservations where task_id<?"+
            (state==null ? "" : " and state='UNKNOWN'")+" order by task_id desc limit 101",cursor);
        String daily=env.getProperty("MODEL_DAILY_BUDGET_USD","").strip();
        var today=LocalDate.now(ZoneOffset.UTC);
        return new Budget(env.getProperty("AGENT_MODE","offline"),daily,
            daily.isEmpty() ? "" : env.getProperty("MODEL_RESERVATION_USD",""),
            today.toString(),dailyUsage(today),rows.subList(0,Math.min(100,rows.size())),
            rows.size()>100 ? (Long)rows.get(99).get("taskId") : null);
    }

    record ModelUsage(String model,int investigations,int called,int skipped,int unknownExecution,
                      Long inputTokens,int inputReported,Long outputTokens,int outputReported,
                      BigDecimal estimatedUsd,int estimatedReported,BigDecimal actualUsd,int actualReported) {}

    List<ModelUsage> dailyUsage(LocalDate date) {
        var byModel=new TreeMap<String,UsageTotals>();
        for(var row:store.rows("""
            select t.analysis,r.actual_usd,r.state from model_reservations r join tasks t on t.id=r.task_id
            where r.budget_date=?
            """,date)) {
            var analysis=row.get("analysis") instanceof String stored ? json.readTree(stored) : json.createObjectNode();
            var usage=analysis.path("usage");
            var execution=analysis.path("modelExecution").asString("");
            var model=usage.path("model").asString("");
            var skipped="skipped_no_evidence".equals(execution) || "offline".equals(execution);
            var group=skipped ? "offline" : model;
            var total=byModel.computeIfAbsent(group,key->new UsageTotals());
            total.add(usage,skipped,"called".equals(execution)||!model.isBlank(),
                      "SETTLED".equals(row.get("state")) ? (BigDecimal)row.get("actualUsd") : null);
        }
        return byModel.entrySet().stream().map(entry->entry.getValue().toUsage(entry.getKey())).toList();
    }

    private static class UsageTotals {
        int investigations,called,skipped,inputReported,outputReported,estimatedReported,actualReported;
        long inputTokens,outputTokens;
        BigDecimal estimatedUsd=BigDecimal.ZERO,actualUsd=BigDecimal.ZERO;

        void add(JsonNode usage,boolean skippedModel,boolean calledModel,BigDecimal actual) {
            investigations++;
            if(skippedModel) skipped++;
            else if(calledModel) called++;
            var input=usage.path("inputTokens");
            if(input.isIntegralNumber() && input.canConvertToLong() && input.longValue()>=0) {
                inputReported++;
                inputTokens+=input.longValue();
            }
            var output=usage.path("outputTokens");
            if(output.isIntegralNumber() && output.canConvertToLong() && output.longValue()>=0) {
                outputReported++;
                outputTokens+=output.longValue();
            }
            var estimated=usage.path("estimatedCostUsd");
            if(skippedModel || (estimated.isNumber() && estimated.decimalValue().signum()>=0)) {
                estimatedReported++;
                if(!skippedModel) estimatedUsd=estimatedUsd.add(estimated.decimalValue());
            }
            if(actual!=null) {
                actualReported++;
                actualUsd=actualUsd.add(actual);
            }
        }

        ModelUsage toUsage(String model) {
            return new ModelUsage(model.isEmpty()?null:model,investigations,called,skipped,investigations-called-skipped,
                inputReported==0?null:inputTokens,inputReported,outputReported==0?null:outputTokens,outputReported,
                estimatedReported==0?null:estimatedUsd,estimatedReported,actualReported==0?null:actualUsd,actualReported);
        }
    }

    private boolean validAmount(BigDecimal value) {
        return value!=null && value.signum()>=0 && value.scale()<=6 && value.compareTo(new BigDecimal("99999999"))<=0;
    }

    record Settlement(BigDecimal actualCostUsd,String reason) {}
    @PostMapping("/{taskId}/reconcile") @Transactional
    public Object settle(@PathVariable long taskId,@RequestBody Settlement input,HttpServletRequest req) {
        var actor=Access.actor(req);
        actor.admin();
        String reason=Problem.text(input.reason,2000,"reason");
        store.one("select id from model_budget_lock where id=1 for update");
        if(!validAmount(input.actualCostUsd))
            throw new Problem(400,"actualCostUsd 需要非负金额，最多六位小数");
        if(store.db.update("update model_reservations set state='SETTLED',actual_usd=?,reason=? where task_id=? and state='UNKNOWN'",
                input.actualCostUsd,reason,taskId)==0) throw new Problem(409,"仅可核对结果未知的预留");
        store.audit(actor.username(),"BUDGET_RECONCILE",taskId);
        return Map.of("ok",true);
    }
}
