export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const paths = {
  brand: "M3 15h4l3-10 4 15 3-11 2 6h2",
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  services: "M3 4h18v6H3z M3 14h18v6H3z M6 7h1 M6 17h1",
  alerts: "M12 3 2 21h20z M12 9v5 M12 17h.01",
  tickets: "M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h4",
  collaboration: "M3 5h18v11H9l-4 4v-4H3z M7 9h10 M7 12h6",
  teams: "M3 20v-2a4 4 0 0 1 8 0v2 M7 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6 M14 20v-2a4 4 0 0 1 7 0v2 M17 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6",
  tasks: "M4 12h5l3-8 3 16 3-8h3",
  notifications: "M5 17h14l-2-3V8a5 5 0 0 0-10 0v6z M10 20h4",
  budget: "M3 5h18v15H3z M3 9h18 M15 13h3",
  improvements: "M4 4h16v16H4z M8 12l3 3 5-6",
  recovery: "M4 5h16v14H4z M8 9h8 M8 14h4 M15 15l2 2 3-4",
  account: "M12 3 3 7v6c0 5 9 8 9 8s9-3 9-8V7z M9 12l2 2 4-4",
  users:
    "M5 20v-2a5 5 0 0 1 10 0v2 M14 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M17 4a4 4 0 0 1 0 8 M18 15a4 4 0 0 1 3 4",
};
export const icon = (n) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
  paths[n] +
  '"/></svg>';
export const brand =
  '<div class="brand"><span class="mark">' +
  icon("brand") +
  "</span>Causelume</div>";
export const pages = {
  overview: "运维概览",
  services: "服务与资源",
  alerts: "告警中心",
  tickets: "事件与工单",
  collaboration: "协作工单",
  tasks: "Agent 调查",
  improvements: "我的改进事项",
  users: "用户管理",
  teams: "团队管理",
  account: "账户安全",
  notifications: "通知中心",
  budget: "模型预算",
  recovery: "备份与恢复",
};
const labels = {
  OPEN: "待分派",
  ASSIGNED: "已分派",
  PROCESSING: "处理中",
  VERIFIED: "已验证 · 待关闭",
  CLOSED: "已关闭",
  PENDING: "等待调查",
  RUNNING: "调查中",
  SUCCEEDED: "已完成",
  FAILED: "失败",
  CRITICAL: "严重",
  WARNING: "警告",
  INFO: "提示",
  ASSIGN: "分派",
  REASSIGN: "转派工单",
  START: "开始处理",
  VERIFY: "验证恢复",
  CLOSE: "关闭并复盘",
  NOTE: "添加记录",
  CREATE: "创建",
  ADMIN: "管理员",
  OPERATOR: "运维人员",
  offline: "离线规则 · 无模型调用",
  holmes: "HolmesGPT 模型调查",
  QUEUED: "排队中",
};
export const label = (v) => labels[v] ?? v;
const pill = (v) =>
  '<span class="badge ' + esc(v) + '">' + esc(label(v)) + "</span>";
const time = (v) =>
  v ? esc(new Date(v).toLocaleString("zh-CN", { hour12: false })) : "—";
const button = (op, name, primary = false) =>
  '<button data-op="' +
  op +
  '" class="' +
  (primary ? "primary" : "") +
  '">' +
  name +
  "</button>";
const header = (title, actions = "") =>
  '<div class="head"><h1>' +
  esc(title) +
  '</h1><div class="actions">' +
  actions +
  "</div></div>";
const panel = (title, body, link = "") =>
  '<section class="panel"><div class="panel-head"><h2>' +
  esc(title) +
  "</h2>" +
  link +
  "</div>" +
  body +
  "</section>";
function table(headers, rows) {
  if (!rows.length) return '<div class="empty">暂无记录</div>';
  return (
    '<div class="scroll" tabindex="0" aria-label="数据表格"><table><thead><tr>' +
    headers.map((h) => "<th>" + h + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (cells) =>
          "<tr>" +
          cells
            .map(
              (c, i) =>
                '<td class="' + (i === 1 ? "wrap" : "") + '">' + c + "</td>",
            )
            .join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
function ticketTable(tickets) {
  return table(
    ["工单", "关联服务", "状态"],
    tickets.map((t) => [
      '<div class="record"><small>工单 #' +
        t.id +
        '</small><a href="#tickets/' +
        t.id +
        '">' +
        esc(t.title) +
        "</a></div>",
      '<span class="resource">' + esc(t.serviceName) + "</span>",
      pill(t.status),
    ]),
  );
}
const workLabels = { mine: "我的待处理", unassigned: "待派工或交接", recovery: "待验证恢复" };
const sourceLabels = { prometheus: "Prometheus", loki: "Loki", checkout: "checkout" };
export const sourceLabel = (source) => sourceLabels[source] || source;
const navLink = (page, title) =>
  '<a href="#' + esc(page) + '">' + esc(title) + " →</a>";
const metric = (num, title, href, key) =>
  '<a class="metric metric-' +
  key +
  '" href="#' +
  href +
  '"><span>' +
  icon(key) +
  esc(title) +
  "</span><strong>" +
  num +
  "</strong></a>";
export function overview({ summary: s }) {
  const counts = s.taskCounts;
  const states = ["PENDING", "RUNNING", "SUCCEEDED", "FAILED"];
  const total = states.reduce((sum, key) => sum + counts[key], 0);
  const distribution = total
    ? '<div class="distribution"><span>调查状态分布 · 共 ' +
      total +
      ' 项</span><div class="track" aria-hidden="true">' +
      states
        .filter((key) => counts[key] > 0)
        .map(
          (key) =>
            '<i class="' +
            key +
            '" data-count="' +
            Number(counts[key]) +
            '"></i>',
        )
        .join("") +
      "</div></div>"
    : '<p class="empty">尚无调查任务</p>';
  const taskStates = states
    .map(
      (key) =>
        '<a class="count-line" href="#tasks?status=' +
        key +
        '">' +
        pill(key) +
        "<strong>" +
        counts[key] +
        " 项</strong></a>",
    )
    .join("");
  const alarms = s.recentAlerts
    .map(
      (a) =>
        "<li>" +
        pill(a.severity) +
        "<div><strong>" +
        esc(a.title) +
        "</strong><small>" +
        esc(a.serviceName) +
        " · " +
        esc(a.source) +
        "</small></div><time>" +
        time(a.occurredAt) +
        "</time></li>",
    )
    .join("");
  return (
    header("运维概览", button("newTicket", "＋ 创建工单", true)) +
    '<div class="work-items">' +
    (s.workItems ? Object.keys(workLabels).map(scope => {
      const result = s.workItems[scope];
      return panel(workLabels[scope] + " · " + result.total,
        result.items.length ? '<ul class="work-list">' + result.items.map(t =>
          '<li><a href="#tickets/' + t.id + '">' + esc(t.title) + '</a><span>' +
          esc(t.priority) + ' · ' + esc(t.serviceName) + '</span></li>').join("") + '</ul>'
          : '<p class="empty">暂无待办</p>',
        navLink("tickets?scope=" + scope, "查看全部" + workLabels[scope]));
    }).join("") : "") +
    '</div>' +
    '<div class="metrics">' +
    metric(s.openTickets, "未关闭工单", "tickets", "tickets") +
    metric(s.criticalAlerts, "历史严重告警", "alerts?severity=CRITICAL", "alerts") +
    metric(s.activeTasks, "待执行与运行中调查", "tasks", "tasks") +
    metric(s.services, "监控服务", "services", "services") +
    "</div>" +
    '<div class="overview-columns">' +
    panel(
      "近期工单",
      ticketTable(s.recentTickets),
      navLink("tickets", "工单列表"),
    ) +
    panel(
      "调查队列",
      distribution + '<div class="queue">' + taskStates + "</div>",
      navLink("tasks", "查看调查"),
    ) +
    "</div>" +
    panel(
      "近期告警",
      alarms
        ? '<ul class="alerts-feed">' + alarms + "</ul>"
        : '<p class="empty">暂无告警</p>',
      navLink("alerts", "告警中心"),
    )
  );
}
function selectFilter(key, title, choices, params) {
  const options = choices
    .map(
      ([value, text]) =>
        '<option value="' +
        esc(value) +
        '" ' +
        (String(value) === params.get(key) ? "selected" : "") +
        ">" +
        esc(text) +
        "</option>",
    )
    .join("");
  return (
    "<label>" +
    title +
    '<select name="' +
    key +
    '"><option value="">全部</option>' +
    options +
    "</select></label>"
  );
}
const enumOptions = (keys) => keys.map((k) => [k, label(k)]);
function filters(group, data) {
  const { services, users, params } = data;
  const fields = [];
  if (group === "tickets")
    fields.push(
      '<label>工单搜索<input name="q" aria-label="搜索工单" placeholder="标题或编号" value="' +
        esc(params.get("q")) +
        '"></label>',
    );
  if (services)
    fields.push(
      selectFilter(
        "serviceId",
        "关联服务",
        services.map((s) => [s.id, s.name]),
        params,
      ),
    );
  if (group === "tickets") {
    fields.push(
      selectFilter(
        "status",
        "工单状态",
        enumOptions(["OPEN", "ASSIGNED", "PROCESSING", "VERIFIED", "CLOSED"]),
        params,
      ),
    );
    fields.push(
      selectFilter(
        "assigneeId",
        "处理人",
        users.map((u) => [u.id, u.username]),
        params,
      ),
    );
  }
  if (group === "alerts")
    fields.push(
      selectFilter(
        "severity",
        "严重级别",
        enumOptions(["CRITICAL", "WARNING", "INFO"]),
        params,
      ),
    );
  if (group === "tasks")
    fields.push(
      selectFilter(
        "status",
        "任务状态",
        enumOptions(["PENDING", "RUNNING", "SUCCEEDED", "FAILED"]),
        params,
      ),
    );
  return (
    '<form class="filters" data-filter>' +
    fields.join("") +
    "<button>筛选</button>" +
    navLink(group + (group === "tickets" && params.has("scope")
      ? "?scope=" + encodeURIComponent(params.get("scope")) : ""), "清除筛选") +
    "</form>"
  );
}
function pagination(group, { page: p, params }) {
  const totalPages = Math.max(1, Math.ceil(p.total / p.size));
  function link(num, text) {
    if (num < 1 || num > totalPages)
      return '<span aria-disabled="true">' + text + "</span>";
    const q = new URLSearchParams(params);
    q.set("page", num);
    return '<a href="#' + group + "?" + esc(q) + '">' + text + "</a>";
  }
  return (
    '<div class="pagination"><span>共 ' +
    p.total +
    " 条</span><span>" +
    link(p.page - 1, "上一页") +
    "　" +
    p.page +
    " / " +
    totalPages +
    "　" +
    link(p.page + 1, "下一页") +
    "</span></div>"
  );
}
export function ticketsPage(data) {
  const rows = data.page.items.map((t) => [
    '<div class="record"><small>工单 #' +
      t.id +
      '</small><a href="#tickets/' +
      t.id +
      '">' +
      esc(t.title) +
      "</a></div>",
    esc(t.serviceName),
    esc(t.priority),
    pill(t.status),
    esc(t.assigneeName || "待分派"),
    time(t.createdAt),
  ]);
  return (
    header(workLabels[data.params.get("scope")] || pages.tickets,
      (data.params.has("scope") ? navLink("tickets", "全部工单") + " " : "") +
      button("newTicket", "＋ 创建工单", true)) +
    filters("tickets", data) +
    panel(
      "工单列表",
      table(["事件标题", "关联服务", "优先级", "状态", "处理人", "创建时间"], rows) +
        pagination("tickets", data),
    )
  );
}
export function improvementsPage(data) {
  const today = new Date();
  const localDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const done = data.params.get("status") === "DONE";
  const rows = data.page.items.map(item => [
    '<a href="#tickets/' + item.ticketId + '?improvementId=' + item.id + '">' + esc(item.title) + '</a>',
    esc(item.ticketTitle),
    esc(item.dueDate),
    item.status === "DONE" ? "已完成" : item.dueDate < localDate ? "已逾期" : "待完成",
  ]);
  return header(pages.improvements, navLink(done ? "improvements" : "improvements?status=DONE",
    done ? "查看未完成" : "查看已完成")) +
    panel(done ? "已完成" : "未完成",
      table(["事项", "原工单", "截止日期", "状态"], rows) + pagination("improvements", data));
}
export function servicesPage({ services, admin, managers, teamNames }) {
  return (
    header(
      pages.services,
      admin || managers?.size ? button("newService", "＋ 添加服务", true) : "",
    ) +
    (services.length
      ? '<div class="grid">' +
        services
          .map(
            (s) =>
              '<article class="item">' +
              icon("services") +
              '<p class="mono"><strong>' +
              esc(s.name) +
              "</strong></p><p>" +
              esc(s.description) +
              '</p><p class="muted">' +
              esc(s.resource) +
              "</p>" +
              (s.sourceId && s.sourceId !== "checkout-demo"
                ? navLink("tasks?serviceId=" + s.id, "查看观测调查")
                : s.name === "checkout" ? navLink("services/" + s.id, "查看日志与指标") : "") +
              (teamNames?.size > 1 ? '<p>' + esc(teamNames.get(s.teamId)) + '</p>' : "") +
              (admin || managers?.has(s.teamId) ? '<p>' + button("serviceEdit:" + s.id, "编辑") + button("sourceCheck:" + s.id, "连接检测") +
              (s.maintenanceUntil ? button("maintenanceEnd:" + s.id, "结束静默") : button("maintenance:" + s.id, "维护静默")) + '</p>' : "") +
              '<p>' + esc(s.environment || "default") + " · " + (s.active === false ? "已停用" : "启用") + '</p></article>',
          )
          .join("") +
        "</div>"
      : '<p class="empty">暂无服务</p>')
  );
}
export function observations(service, metrics, logs) {
  return (
    navLink("services", "返回服务列表") +
    header(service.name, button("refresh", "刷新读数")) +
    panel(
      "请求指标",
      '<div class="pad"><p>采样时间　' +
        time(metrics.observedAt) +
        "</p><p>最近请求　" +
        esc(metrics.requests) +
        "　　错误请求　" +
        esc(metrics.errors) +
        "</p></div>",
    ) +
    panel(
      "请求日志",
      table(
        ["时间", "事件", "HTTP 状态", "请求 ID"],
        logs.entries.map((row) => [
          time(row.at),
          esc(row.event),
          esc(row.status),
          esc(row.id),
        ]),
      ),
    )
  );
}
export function alertsPage(data) {
  const rows = data.page.items.map((a) => [
    pill(a.severity),
    esc(a.title),
    esc(a.serviceName),
    esc(a.source),
    time(a.occurredAt),
    a.resolvedAt ? "已恢复 · " + time(a.resolvedAt) : a.fingerprint ? "发生中" : "已记录",
    a.ticketId
      ? navLink("tickets/" + a.ticketId, "#" + a.ticketId)
      : button("fromAlert:" + a.id, "创建工单"),
  ]);
  return (
    header(pages.alerts, button("newAlert", "＋ 录入告警", true)) +
    filters("alerts", data) +
    panel(
      "告警记录",
      table(
        ["级别", "告警标题", "服务", "来源", "发生时间", "监控恢复", "关联工单"],
        rows,
      ) + pagination("alerts", data),
    )
  );
}
export const usersPage = ({ users, admin, audit }) =>
  admin
    ? header(pages.users, button("newUser", "＋ 添加用户", true) + button("retention", "历史保留预览")) +
      panel(
        "成员名单",
        table(
          ["编号", "账号", "角色", "状态", "管理"],
          users.map((u) => [u.id, esc(u.username), esc(label(u.role)), u.active === false ? "停用" : "启用", button("userStatus:" + u.id, u.active === false ? "启用" : "停用") + button("userPassword:" + u.id, "重置密码")]),
        ),
      ) +
      (audit
        ? panel(
            "操作审计",
            table(
              ["操作者", "操作（最近 100 条）", "对象编号", "发生时间"],
              audit.map((entry) => [
                esc(entry.actor),
                esc(entry.action),
                esc(entry.targetId),
                time(entry.createdAt),
              ]),
            ),
          )
        : "")
    : header(pages.users) +
      '<div class="retry"><strong>权限不足</strong><p>此页面仅对管理员开放。</p></div>';
export function taskRows(data) {
  const rows = data.page.items.map((t) => [
    '<div class="record"><small>' +
      esc(t.serviceName) +
      "</small>" +
      navLink("tasks/" + t.id, "调查 #" + t.id) +
      "</div>",
    '<div class="record">' +
      navLink("tickets/" + t.ticketId, "工单 #" + t.ticketId) +
      "<small>" +
      esc(t.ticketTitle) +
      "</small></div>",
    pill(t.status),
    '<span class="task-summary">' +
      esc(t.summary || t.errorCode || "—") +
      "</span>",
    time(t.createdAt),
  ]);
  return (
    table(["调查任务", "关联工单", "任务状态", "摘要", "创建时间"], rows) +
    pagination("tasks", data)
  );
}
export function tasksPage(data) {
  return (
    header(pages.tasks, button("refresh", "刷新状态")) +
    filters("tasks", data) +
    panel("调查任务", '<div id="task-list">' + taskRows(data) + "</div>")
  );
}
export function taskDetail(t, { tickets, admin, actorId }) {
  const r = t.result,
    mode = t.mode ? esc(label(t.mode)) : "待确认",
    owner = tickets[0]?.assigneeId;
  const summary =
    '<div class="task-meta">' +
    pill(t.status) +
    "<span>" +
    mode +
    "</span>" +
    navLink("tickets/" + t.ticketId, "工单 #" + t.ticketId) +
    "<time>创建于 " +
    time(t.createdAt) +
    "</time></div>";
  const events = [
    ["开始", t.startedAt],
    ["结束", t.finishedAt],
  ]
    .filter(([, date]) => date)
    .map(([name, date]) => "<span>" + name + "　" + time(date) + "</span>")
    .join("");
  let evidence = "",
    analysis = "";
  if (r) {
    const samples = (r.observations ? r.evidence.filter(e => !Object.values(r.observations)
      .some(source => source.source === e.source)) : r.evidence)
      .map(
        (e) =>
          '<li><span class="evidence-source">' +
          esc(e.source) +
          "</span><p>" +
          esc(e.detail) +
          "</p></li>",
      )
      .join("");
    const sources = Object.values(r.observations || {}).map(source => {
      const state = { ok: "有样本", empty: "无样本", error: "查询失败", pending: "等待窗口开始" }[source.status];
      const details = source.source === "prometheus"
        ? source.samples.map(sample => esc(({ min_up: "采集状态", requests: "请求增量", errors: "5xx 增量",
          mean_seconds: "平均响应（秒）" })[sample.signal] || sample.signal) + " " + esc(sample.value)).join(" · ")
        : source.samples.map(sample => [
          time(Number(BigInt(sample.timestampNs) / 1000000n)), esc(sample.level), esc(sample.event),
          sample.status ? "HTTP " + esc(sample.status) : "",
          sample.duration_ms != null ? esc(sample.duration_ms) + " ms" : "",
        ].filter(Boolean).join(" · ")).join("<br>");
      return '<li><span class="evidence-source">' + esc(sourceLabel(source.source)) + '</span><strong>　' +
        esc(state || source.status) + (source.truncated ? " · 采样截断" : "") +
        (source.completeness === "partial" && !source.truncated && source.status === "ok" ? " · 证据不完整" : "") +
        "</strong>" + (source.error ? "<p>" + esc(source.error) + "</p>" : "") +
        (details ? "<p>" + details + "</p>" : "") + "</li>";
    }).join("");
    const snapshot = [
      r.sampledAt ? "采样于 " + time(r.sampledAt) : "",
      r.snapshotId ? "快照 " + esc(r.snapshotId) : "",
    ]
      .filter(Boolean)
      .join("　");
    const showRequested = r.requestedRange &&
      (r.requestedRange.start !== r.effectiveRange?.start || r.requestedRange.end !== r.effectiveRange?.end);
    const warning = {
      partial: "证据不完整，请核对缺失的数据源和已截断的样本。",
      empty: "本次查询未取得样本，请核对服务标签和时间范围。",
    }[r.completeness];
    evidence = panel(
      "现场证据",
      (snapshot ? '<div class="snapshot">' + snapshot + "</div>" : "") +
      (t.sourceId === "checkout-demo" ? '<div class="snapshot">近期快照</div>' : "") +
      (showRequested ? '<div class="snapshot">请求范围 ' + time(r.requestedRange.start) + ' — ' + time(r.requestedRange.end) + '</div>' : "") +
      (r.windowStart ? '<div class="snapshot">' + (showRequested ? "实际查询范围 " : "查询范围 ") +
        time(r.windowStart) + ' — ' + time(r.windowEnd) + '</div>' : "") +
      (warning ? '<p class="retry">' + warning + '</p>' : "") +
        '<ol class="evidence">' +
        (sources + samples || "<li>未取得证据</li>") +
        "</ol>",
    );
    analysis = panel(
      {
        offline: "离线规则推断",
        holmes: "HolmesGPT 模型推断",
        模拟数据: "模拟诊断分析",
      }[t.mode] || "诊断分析",
      '<div class="analysis"><section><h3>可能原因</h3><p>' +
        esc(r.possibleCause) +
        "</p></section><section><h3>不确定性</h3><p>" +
        esc(r.uncertainty) +
        "</p></section><section><h3>处理建议（待人工确认）</h3><p>" +
        esc(r.recommendation) +
        "</p></section></div>",
    );
  }
  const error = t.error
    ? '<div class="retry error"><strong>' +
      esc(t.errorCode || "调查失败") +
      "</strong><p>" +
      esc(t.error) +
      "</p></div>"
    : "";
  const pending = ["PENDING", "RUNNING"].includes(t.status)
    ? '<p class="progress">正在等待调查结果，每 5 秒更新一次。</p>'
    : "";
  const feedback = t.feedback
    ? "<p>" + esc(t.feedback) + "</p>"
    : '<p class="muted">暂无人工反馈</p>';
  const canComment =
    !t.feedback &&
    ["SUCCEEDED", "FAILED"].includes(t.status) &&
    (admin || actorId === owner);
  return (
    navLink("tasks", "返回任务列表") +
    header("调查 #" + t.id, button("refresh", "刷新状态")) +
    summary +
    (events ? '<div class="stage-times">' + events + "</div>" : "") +
    error +
    (r?.limitation ? '<p class="retry">' + esc(r.limitation) + '</p>' : "") +
    (r?.modelExecution ? '<p class="snapshot">模型执行：' + esc({
      called: "已调用", offline: "离线模式，未调用", skipped_no_evidence: "无可用证据，已跳过",
    }[r.modelExecution] || r.modelExecution) + '</p>' : "") +
    (r?.usage && (!r.modelExecution || r.modelExecution === "called") ?
      '<div class="snapshot">模型 ' + esc(r.usage.model || "未调用") + ' · 模板 ' + esc(r.usage.promptVersion || "未知") +
      ' · 输入 token ' + esc(r.usage.inputTokens ?? "未知") + ' · 输出 token ' + esc(r.usage.outputTokens ?? "未知") +
      ' · 估算 ' + esc(r.usage.estimatedCostUsd == null ? "未知" : "$" + r.usage.estimatedCostUsd) +
      (t.modelBilling ? ' · 实际 ' + esc(t.modelBilling.state === "SETTLED" ? "$" + t.modelBilling.actualUsd : "待供应商核对") : "") + '</div>' : "") +
    pending +
    (r ? '<div class="investigation">' + evidence + analysis + "</div>" : "") +
    panel(
      "人工反馈",
      '<div class="pad">' + feedback + "</div>",
      canComment ? button("feedback", "填写反馈") : "",
    )
  );
}
export function detail(
  t,
  { users, services, tasks, admin, managesTicket, actorId, relatedTotal, params, invites },
) {
  const next = {
    OPEN: "ASSIGN",
    ASSIGNED: "START",
    PROCESSING: "VERIFY",
    VERIFIED: "CLOSE",
  }[t.status];
  const canAdvance = managesTicket || admin || (next !== "ASSIGN" && actorId === t.assigneeId);
  let actions =
    next && canAdvance ? button("action:" + next, label(next), true) : "";
  if ((admin || managesTicket) && t.status === "ASSIGNED")
    actions += button("action:ASSIGN", "改派");
  if ((admin || managesTicket) && ["PROCESSING", "VERIFIED"].includes(t.status))
    actions += button("action:REASSIGN", "转派工单");
  if (next) actions += button("action:NOTE", "添加记录");
  if (invites && next) {
    actions += button("collabNote", "添加协作留言");
    if (actorId === t.assigneeId) actions += button("invite", "邀请跨团队协作");
  }
  if (admin || actorId === t.assigneeId) {
    if (t.status !== "CLOSED") actions += button("priority", "优先级");
    actions += button("improvement", "改进事项");
    if (t.status === "CLOSED") actions += button("reopen", "重新打开");
    actions += button("export", "导出复盘");
  }
  const related = tasks.filter((task) => task.ticketId === t.id);
  if (
    ["ASSIGNED", "PROCESSING"].includes(t.status) &&
    (admin || actorId === t.assigneeId) &&
    !related.some((task) =>
      ["QUEUED", "PENDING", "RUNNING"].includes(task.status),
    )
  )
    actions += button("investigate", "发起调查");
  const assignee = users.find((u) => u.id === t.assigneeId);
  const about =
    '<div class="pad"><p>' +
    pill(t.status) +
    "　" +
    esc(services.find((s) => s.id === t.serviceId)?.name) +
    "</p><p>处理人　" +
    esc(assignee?.username || "待分派") + (assignee?.active === false ? "（已停用）" : "") +
    "</p><p>创建时间　" +
    time(t.createdAt) +
    "</p>" +
    (t.runbook ? '<p><a href="' + esc(t.runbook) + '" target="_blank" rel="noopener noreferrer">打开运行手册</a></p>' : "") +
    (t.review ? "<p>" + (t.status === "CLOSED" ? "复盘" : "上次关闭复盘") + "　" + esc(t.review) + "</p>" : "") +
    "</div>";
  const timeline =
    '<ol class="timeline">' +
    t.timeline
      .map(
        (e) =>
          "<li><strong>" +
          esc(label(e.action)) +
          "</strong>　" +
          esc(e.actor) +
          "<p>" +
          esc(e.note) +
          "</p><time>" +
          time(e.createdAt) +
          "</time></li>",
      )
      .join("") +
    "</ol>";
  return (
    navLink("tickets", "返回工单列表") +
    header("#" + t.id + "　" + t.title, actions) +
    '<div class="ticket-layout">' +
    panel("处理时间线", '<div class="pad">' + timeline +
      (t.timelineTotal > 50 ? '<p><a href="#tickets/' + t.id + '?timelinePage=' +
        (Math.min(Math.ceil(t.timelineTotal / 50), Number(params?.get("timelinePage") || 1) + 1)) + '">更早处理记录</a> · <a href="#tickets/' + t.id + '">最新记录</a></p>' : "") + "</div>") +
    '<div class="ticket-aside">' +
    (invites?.length ? panel("跨团队协作者", '<div class="pad">' + invites.map(invite =>
      '<p>' + esc(invite.username) + ' ' + button("inviteRevoke:" + invite.id, "撤销邀请") + '</p>').join("") + '</div>') : "") +
    panel("工单信息", about + '<div class="pad">优先级 ' + esc(t.priority || "P3") + ' · 恢复验证 ' + esc(t.verification || "尚未记录") + '</div>') +
    (t.impact ? panel(t.status === "CLOSED" ? "结构化复盘" : "上次结构化复盘", '<div class="pad"><p>影响范围 ' + esc(t.impact) + '</p><p>发生 ' + time(t.incidentStartedAt) +
      ' · 恢复 ' + time(t.incidentEndedAt) + '</p><h3>原因</h3><p>' + esc(t.cause) + '</p><h3>不确定性</h3><p>' + esc(t.uncertainty) + '</p></div>') : "") +
    panel("改进事项", '<div class="pad">' + (t.improvements || []).map(item => '<p id="improvement-' + item.id + '" tabindex="-1">' + esc(item.title) + ' · ' + (item.status === "DONE" ? "已完成" : "待完成") + ' · 负责人 ' + esc(users.find(user => user.id === item.ownerId)?.username || item.ownerId || "待交接") + ' · 截止 ' + esc(item.dueDate) +
      (item.status !== "DONE" && (admin || managesTicket || actorId === t.assigneeId) && invites ? button("improvementAssign:" + item.id, "交接") : "") +
      (item.status !== "DONE" && (admin || actorId === t.assigneeId || actorId === item.ownerId) ? button("improvementDone:" + item.id, "标记完成") : "") + '</p>').join("") + '</div>') +
    panel(
      "关联调查",
      '<div class="pad stack">' +
        (related
          .map(
            (task) =>
              "<div>" +
              navLink("tasks/" + task.id, "调查 #" + task.id) +
              "　" +
              pill(task.status) +
              "</div>",
          )
          .join("") || "暂无调查任务") +
        (relatedTotal > related.length
          ? navLink(
              "tasks?ticketId=" + t.id,
              "查看全部 " + relatedTotal + " 项",
            )
          : "") +
        "</div>",
    ) +
    "</div></div>"
  );
}
