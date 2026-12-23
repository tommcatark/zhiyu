// Run after vite build. Intercept requests so the test never touches a real workspace.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

test("首页统计按笔记、复习卡筛选知识库", async (t) => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(18000);
  const titles = ["只有笔记", "只有复习卡", "两者都有", "普通资料"];
  const db = {
    profile: { name: "学习者" },
    topics: [
      { id: 0, name: "主题一", color: "#865ef5", icon: "folder" },
      { id: 7, name: "主题二", color: "#e18a36", icon: "book" },
      { id: 4, name: "其他资料", color: "#ec739c", icon: "folder" },
    ],
    tasks: [],
    history: [],
    docs: titles.map((title, id) => ({
      id: id + 1,
      cat: id < 2 ? 0 : 7,
      title,
      notes: ["学习记录", "  \n", "第二篇笔记", ""][id],
      noteVersion: 0,
      saved: id === 3,
      min: 10 - id,
      score: 80,
      body: "## 第一节\n正文内容\n## 第二节\n补充内容",
      desc: "资料摘要",
    })),
    reviews: [
      { doc: 2, due: "2000-01-01" },
      { doc: 3, due: "2099-01-01" },
    ],
  };
  const dist = path.resolve(__dirname, "../dist");
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url()).pathname;
    if (url === "/api/workspace/overview") {
      const { docs, ...rest } = db;
      const stats = [0, 7].map((cat) => {
        const group = docs.filter((d) => d.cat === cat);
        return {
          cat,
          count: group.length,
          minutes: 0,
          saved: group.filter((d) => d.saved).length,
          notes: group.filter((d) => d.notes.trim()).length,
        };
      });
      return route.fulfill({
        json: { ...rest, stats, suggestions: [], references: [] },
      });
    }
    if (url === "/api/review-cards") return route.fulfill({json:{items:[],total:0,page:1,pages:1}});
    if (url === "/api/documents") {
      const params = new URL(request.url()).searchParams;
      const scope = params.get("scope"),
        cat = Number(params.get("cat") ?? -1),
        size = Number(params.get("size"));
      const docs = db.docs.filter(
        (d) =>
          (cat === -1 || d.cat === cat) &&
          (scope !== "notes" || d.notes.trim()) &&
          (scope !== "saved" || d.saved) &&
          (scope !== "reviews" || db.reviews.some((r) => r.doc === d.id)) &&
          (!params.get("q") || d.body.includes(params.get("q"))),
      );
      if (params.get("sort") === "minutes") docs.sort((a, b) => a.min - b.min);
      const pages = Math.max(1, Math.ceil(docs.length / size)),
        current = Math.min(Number(params.get("page")), pages);
      const items = docs
        .slice((current - 1) * size, current * size)
        .map(({ notes, body, ...item }) => item);
      return route.fulfill({
        json: { total: docs.length, page: current, pages, size, items },
      });
    }
    if (/^\/api\/documents\/\d+$/.test(url)) {
      const id = Number(url.split("/").at(-1));
      if (request.method() === "DELETE") {
        db.docs = db.docs.filter((d) => d.id !== id);
        return route.fulfill({ body: "" });
      }
      return route.fulfill({ json: db.docs.find((d) => d.id === id) });
    }
    if (url === "/api/documents/1/notes" && request.method() === "PUT") {
      const notes = request.postDataJSON().notes;
      db.docs[0].notes = notes;
      return route.fulfill({ json: { notes, noteVersion: 1 } });
    }
    if (url === "/" || /^\/assets\/[\w.-]+$/.test(url))
      return route.fulfill({
        path: path.join(dist, url === "/" ? "index.html" : url),
      });
    return route.abort();
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const stat = (name) =>
    page.locator(".counts").getByText(name, { exact: true }).click();
  const expectDocs = async (...ids) => {
    await page.locator(".feed .library, .feed .welcome").waitFor();
    assert.deepEqual(
      await page.locator(".article h3").allTextContents(),
      ids.map((id) => titles[id - 1]),
    );
  };
  await page.goto("http://127.0.0.1/");
  await page.locator(".counts").waitFor();
  assert.deepEqual(await page.locator(".counts b").allTextContents(), [
    "4",
    "1",
    "2",
    "2",
  ]);
  await stat("笔记");
  await expectDocs(1, 3);
  await click("用时最短");
  await expectDocs(3, 1);
  await click("恢复排序");
  await page.locator(".filters").getByText("主题一").click();
  await expectDocs(1);
  await click(titles[0]);
  await page.locator("#notes").waitFor();
  assert.equal(await page.inputValue("#notes"), "学习记录");
  await click("学习笔记");
  await page.locator(".read-toc").waitFor();
  await click("学习笔记");
  await page.fill("#notes", "");
  await page.getByText("已保存到数据库", { exact: true }).waitFor();
  await click("返回");
  await page.getByText("这个主题下还没有笔记").waitFor();
  await expectDocs();
  await click("查看全部资料");
  await expectDocs(1, 2, 3, 4);
  await click("学习概览");
  await stat("复习卡");
  await page.locator(".rc-head").waitFor();
  await click("知识库");
  await click("有复习卡");
  await expectDocs(2, 3);
  await click("主题二");
  await expectDocs(3);
  await click(titles[2]);
  await page.locator(".read-toc").waitFor();
  assert.equal(await page.isVisible("#notes"), false);
  await click("返回");
  await click("知识库");
  await expectDocs(1, 2, 3, 4);
  await click("学习概览");
  await stat("收藏");
  await expectDocs(4);
  await click("学习概览");
  await stat("资料");
  await expectDocs(1, 2, 3, 4);
  await page.setViewportSize({ width: 320, height: 780 });
  await click("有笔记");
  await expectDocs(3);
  await click(titles[2]);
  await page.locator("#notes").waitFor();
  assert.equal(await page.inputValue("#notes"), "第二篇笔记");
  await page.keyboard.press("Escape");
  await page.locator("#notes").waitFor({ state: "hidden" });
  await click("返回");
  await click("有复习卡");
  await expectDocs(2, 3);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    320,
  );

  for (let id = 5; id <= 49; id++) {
    db.docs.push({
      ...db.docs[0],
      id,
      cat: 0,
      title: "资料" + id,
      body: "正文" + id,
    });
  }
  await page.reload();
  await page.locator(".counts").waitFor();
  await stat("资料");
  const expectPage = async (n, length) => {
    await page
      .locator('.pagination [aria-current="page"]')
      .filter({ hasText: new RegExp("^" + n + "$") })
      .waitFor();
    assert.equal(await page.locator(".library .article").count(), length);
  };
  await expectPage(1, 12);
  await click("下一页");
  await expectPage(2, 12);
  await click("资料13");
  await page.getByText("正文13", { exact: true }).waitFor();
  await click("返回");
  await expectPage(2, 12);
  await click("上一页");
  await expectPage(1, 12);
  await page.getByLabel("目标页码").fill("4");
  await click("跳转");
  await expectPage(4, 12);
  await page.locator(".filters").getByText("主题一").click();
  await expectPage(1, 12);
  await click("全部");
  await expectPage(1, 12);
  await page.getByLabel("每页条数").selectOption("24");
  await expectPage(1, 24);
  await page.getByLabel("每页条数").selectOption("48");
  await expectPage(1, 48);
  await page.keyboard.press("Control+k");
  await page.fill("#query", "正文49");
  await page.locator("#results button").filter({ hasText: "资料49" }).click();
  await page.getByText("正文49", { exact: true }).waitFor();
  await click("返回");
  await click("下一页");
  await expectPage(2, 1);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  require("node:fs").mkdirSync("test-results", { recursive: true });
  await page
    .locator(".pagination")
    .screenshot({ path: "test-results/pager-mobile.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page
    .locator(".pagination")
    .screenshot({ path: "test-results/pager.png" });
  await click("资料49");
  await click("删除资料");
  await page.locator("dialog .primary").click();
  await page
    .locator(".pagination")
    .getByText("共 48 条", { exact: false })
    .waitFor();
  // 删除末页最后一条后，等列表回到有效页再核对数量。
  await page
    .locator(".library .article")
    .nth(47)
    .waitFor({ state: "attached" });
  assert.equal(await page.locator(".library .article").count(), 48);
  assert.equal(await page.locator(".pageNumbers").count(), 0);
});

test("按计划日期切换、跨年、新建和改期", async (t) => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ timezoneId: "Asia/Shanghai" });
  page.setDefaultTimeout(5000);
  await page.clock.setFixedTime(new Date("2026-12-31T01:00:00+08:00"));
  const tasks = ["2026-12-30", "2026-12-31", "2027-01-01"].map((date, i) => ({
    id: i + 1,
    title: ["昨日任务", "今日任务", "明日任务"][i],
    date,
    min: 20,
    completedOn: i === 1 ? date : null,
  }));
  await page.route("**/*", (route) => {
    const req = route.request(),
      url = new URL(req.url()).pathname;
    if (url === "/api/workspace/overview")
      return route.fulfill({
        json: {
          profile: { name: "测试" },
          tasks,
          topics: [],
          stats: [],
          history: [],
          reviews: [],
          references: [],
          suggestions: [],
        },
      });
    if (url === "/api/documents")
      return route.fulfill({
        json: { items: [], total: 0, page: 1, pages: 1, size: 4 },
      });
    if (url === "/api/tasks" || url === "/api/tasks/4") {
      const task = { id: 4, ...req.postDataJSON() };
      tasks[3] = task;
      return route.fulfill({ json: task });
    }
    if (url === "/" || /^\/assets\/[\w.-]+$/.test(url))
      return route.fulfill({
        path: path.join(__dirname, "../dist", url === "/" ? "index.html" : url),
      });
    return route.abort();
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const date = page.getByLabel("查看日期");
  const names = () => page.locator(".taskText > span").allTextContents();
  await page.goto("http://127.0.0.1/");
  await click("学习计划");
  assert.equal((await names()).length, 3);
  await click("今天");
  assert.deepEqual(await names(), ["今日任务"]);
  await page.getByText("1 / 1 已完成").waitFor();
  await click("前一天");
  assert.deepEqual(await names(), ["昨日任务"]);
  await click("2026-12-31，1 项任务");
  await click("后一天");
  assert.equal(await date.inputValue(), "2027-01-01");
  assert.deepEqual(await names(), ["明日任务"]);
  await date.fill("2028-03-01");
  await click("前一天");
  assert.equal(await date.inputValue(), "2028-02-29");
  await page.locator(".plan-empty").waitFor();
  await click("添加任务");
  assert.equal(await page.inputValue("[name=date]"), "2028-02-29");
  await page.fill("[name=title]", "闰日任务");
  await click("加入计划");
  await page.locator(".taskText").waitFor();
  assert.deepEqual(await names(), ["闰日任务"]);
  await click("编辑任务");
  await page.fill("[name=date]", "2028-03-02");
  await click("保存");
  await page.locator("dialog").waitFor({ state: "detached" });
  assert.equal(await date.inputValue(), "2028-03-02");
  await page.setViewportSize({ width: 320, height: 700 });
  await click("今天");
  assert.deepEqual(await names(), ["今日任务"]);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  await click("全部日期");
  assert.equal((await names()).length, 4);
});
