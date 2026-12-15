const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const base = "http://127.0.0.1:18820";
  if (process.env.ZHIYU_E2E !== "isolated")
    throw Error("仅可在隔离测试环境执行，请设置 ZHIYU_E2E=isolated");
  const options = process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : {};
  const br = await chromium.launch({ ...options, headless: true });
  require("node:fs").mkdirSync("test-results", { recursive: true });
  const p = await br.newPage();
  const failures = [];
  p.on("pageerror", (e) => {
    failures.push(e.message);
    console.log(e.message);
  });
  p.setDefaultTimeout(10000);
  const state = async () =>
    fetch(base + "/api/workspace").then((r) => r.json());
  const btn = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const save = () => p.locator("dialog .primary").click();
  const waitClose = () => p.waitForSelector("dialog", { state: "detached" });
  const title = "Java 并发与线程池 " + Date.now();
  try {
    const initial = await state();
    assert(
      !initial.aiEnabled &&
        !initial.history.length &&
        !initial.reviews.length &&
        initial.docs.length === 12 &&
        initial.tasks.length === 3 &&
        initial.docs.every((d) => !d.saved && !d.notes),
      "测试需要独立的初始工作区并关闭外部模型",
    );
    await p.goto(base);
    await p.waitForSelector(".article");
    for (let w of [320, 390, 768, 1024, 1280, 1440]) {
      await p.setViewportSize({ width: w, height: w < 500 ? 844 : 980 });
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        w,
      );
      if ([390, 1440].includes(w))
        await p.screenshot({ path: "test-results/react" + w + ".png" });
    }
    await btn("换一批");
    await btn("Java 后端");
    await btn("全部");
    await btn("添加资料");
    await p.fill("[name=title]", title);
    await p.fill("[name=body]", "线程池优化，注意任务积压和拒绝策略。");
    await save();
    await p.waitForSelector("#notes");
    await p.fill("#notes", "测试海浪 ABCDEF");
    await p.getByText("已保存到数据库", { exact: true }).waitFor();
    await btn("编辑资料");
    await p.fill("[name=title]", title + " 修改");
    await save();
    await p.waitForSelector("#notes");
    await btn("编辑资料");
    await p.fill("[name=title]", title);
    await save();
    await p.waitForSelector("#notes");
    await p.locator("dialog .outline").click();
    await p.locator("dialog .saved").waitFor();
    await save();
    await p.waitForSelector("input[name=date]");
    await save();
    await waitClose();
    await p.reload();
    await p.waitForSelector(".article");
    await p.keyboard.press("Control+k");
    await p.fill("#query", "海浪");
    await p.locator("#results button").click();
    await save();
    await waitClose();
    const a = await state(),
      d = a.docs.find((x) => x.title === title);
    assert.equal(d.cat, 1);
    assert.equal(d.saved, true);
    assert(a.tasks.find((t) => t.doc === d.id).completedOn);
    await btn("AI 问答");
    await btn("如何排查接口超时？");
    await p.getByText(/先用请求 ID/).waitFor();
    await p.reload();
    await btn("AI 问答");
    await p.getByText(/先用请求 ID/).waitFor();
    await btn("清空记录");
    await save();
    await waitClose();
    await btn("学习计划");
    await btn("添加任务");
    await p.fill("[name=title]", "新任务");
    await save();
    await waitClose();
    await btn("新任务");
    await p.fill("[name=title]", "已修改的任务");
    await save();
    await waitClose();
    await btn("已修改的任务");
    await btn("删除任务");
    await save();
    await waitClose();
    await btn("我的收藏");
    await btn(title);
    await btn("制作复习卡");
    await save();
    await p.waitForSelector("#notes");
    await btn("前往复习中心");
    await btn("查看参考答案");
    await btn("已掌握");
    await btn("移出复习");
    await save();
    await waitClose();
    await btn("我的收藏");
    await btn(title);
    await btn("删除资料");
    await save();
    await waitClose();
    const b = await state();
    assert(!b.docs.some((x) => x.id === d.id));
    assert(!b.tasks.some((x) => x.doc === d.id));
    await p.setViewportSize({ width: 375, height: 812 });
    await btn("切换侧栏");
    await btn("学习概览");
    await btn("学习提醒");
    await btn("关闭");
    await btn("添加资料");
    await p.setInputFiles("input[type=file]", {
      name: "学习.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("知识库检索"),
    });
    await p.getByText(/已提取/).waitFor();
    assert.equal(await p.inputValue("[name=body]"), "知识库检索");
    await btn("取消");
    assert.deepEqual(failures, []);
    console.log(
      "PASS: layout, add, classify, notes, favorite, reload, search, complete, ask, edit, delete, mobile",
    );
  } catch (e) {
    console.log(e);
    await p.screenshot({ path: "test-results/error.png" });
    process.exitCode = 1;
  } finally {
    await br.close();
  }
})();
