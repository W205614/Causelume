import { expect, test } from "@playwright/test";
async function login(page, name = "admin") {
  await page.goto("/?demo=1");
  await page.getByLabel("账号", { exact: true }).fill(name);
  await page.getByLabel("密码", { exact: true }).fill("demo");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByRole("heading", { name: "值班工作台" })).toBeVisible();
}
test("模拟登录、各主导航、过滤及权限状态", async ({ page }) => {
  await login(page, "operator");
  for (const name of [
    "服务与资源",
    "告警中心",
    "事件与工单",
    "Agent 调查",
    "用户管理",
  ]) {
    await page.getByRole("navigation").getByRole("link", { name }).click();
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  }
  await expect(page.getByText("权限不足")).toBeVisible();
  await page.getByRole("link", { name: "事件与工单", exact: true }).click();
  await page.getByLabel("搜索工单").fill("no-match");
  await page.getByRole("button", { name: "筛选", exact: true }).click();
  await expect(page.getByText("暂无记录")).toBeVisible();
  await page.getByRole("button", { name: "退出登录" }).click();
  await page.getByLabel("账号", { exact: true }).fill("operator");
  await page.getByLabel("密码", { exact: true }).fill("incorrect");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("账号或密码有误");
});
test("人工建单、派工、模拟调查、反馈、验证和复盘", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "创建工单" }).click();
  await page.getByLabel("事件标题").fill("新故障");
  await page.getByRole("button", { name: "确认", exact: true }).click();
  await expect(page.getByRole("heading", { name: /新故障/ })).toBeVisible();
  for (const action of ["分派", "开始处理"]) {
    await page.getByRole("button", { name: action, exact: true }).click();
    await page.getByLabel("处理说明").fill(action + "记录");
    await page.getByRole("button", { name: "确认", exact: true }).click();
  }
  await page.getByRole("button", { name: "发起调查" }).click();
  await page.getByRole("button", { name: "确认", exact: true }).click();
  await expect(page.getByText("模拟日志")).toBeVisible();
  await page.getByRole("button", { name: "填写反馈" }).click();
  await expect(page.getByLabel("核查结果")).toHaveAttribute("maxlength", "2000");
  await page.getByLabel("核查结果").fill("已复核样本");
  await page.getByLabel("帮助程度").selectOption("PARTIAL");
  await page.getByRole("button", { name: "确认", exact: true }).click();
  await expect(page.getByText("已复核样本")).toBeVisible();
  await expect(page.locator("main").getByText("部分正确", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: /工单 #\d+/ }).click();
  await page.getByRole("button", { name: "验证恢复", exact: true }).click();
  await page.getByLabel("恢复检测结果").selectOption("FAILED");
  await page.getByLabel("恢复验证依据").fill("探测仍失败");
  await page.getByRole("button", { name: "确认", exact: true }).click();
  await expect(page.locator(".timeline")).toContainText("探测仍失败");
  await expect(page.locator(".ticket-facts")).toContainText("处理中");
  for (const [action, field] of [
    ["验证恢复", "恢复验证依据"],
    ["关闭并复盘", "复盘记录"],
  ]) {
    await page.getByRole("button", { name: action, exact: true }).click();
    if (action === "验证恢复") await page.getByLabel("恢复检测结果").selectOption("PASSED");
    else {
      await page.getByLabel("影响范围").fill("仅影响模拟结算");
      await page.getByLabel("故障开始时间").fill("2026-12-12T09:20");
      await page.getByLabel("恢复时间").fill("2026-12-12T09:25");
      await page.getByLabel("原因或尚未确定的原因").fill("示例依赖异常");
      await page.getByLabel("不确定性与证据缺口").fill("仅模拟样本");
    }
    await page.getByLabel(field).fill(action + "记录");
    await page.getByRole("button", { name: "确认", exact: true }).click();
  }
  await expect(page.getByText("已关闭", { exact: true })).toBeVisible();
});

test("工作台统计链接和演示工单状态一致", async ({ page }) => {
  await login(page);
  for (const [hash, count] of [["tickets?scope=open", 3], ["tasks?scope=active", 0],
    ["alerts?severity=CRITICAL&lifecycle=FIRING", 1]]) {
    await page.locator('a[href="#' + hash + '"]').first().click();
    await expect(page.locator(".pagination")).toContainText("共 " + count + " 条");
    await page.goto("/?demo=1#overview");
  }
  await page.goto("/?demo=1#tickets/4");
  for (const [action, reason, expected] of [
    ["重新打开", "重新打开原因", "处理中"], ["优先级", "调整依据", "P1"],
  ]) {
    await page.getByText("更多操作", { exact: true }).click();
    await page.getByRole("button", { name: action, exact: true }).click();
    if (action === "优先级") await page.getByLabel("优先级").selectOption("P1");
    await page.getByLabel(reason).fill("仍然异常");
    await page.getByRole("button", { name: "确认", exact: true }).click();
    await expect(page.locator("main")).toContainText(expected);
  }
});
test("手机菜单能用键盘收起并返回焦点", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  const menu = page.getByRole("button", { name: "菜单" });
  await expect(page.getByRole("navigation")).toBeHidden();
  await menu.click();
  await page.getByRole("link", { name: "事件与工单", exact: true }).focus();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(page.getByRole("navigation")).toBeHidden();
});
