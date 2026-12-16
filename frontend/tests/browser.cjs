const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const base = "http://127.0.0.1:18820";
  if (process.env.ZHIYU_E2E !== "isolated")
    throw Error("仅可在隔离测试环境执行，请设置 ZHIYU_E2E=isolated");
  const managed = process.argv.includes("--managed");
  const { spawn } = require("node:child_process");
  const { once } = require("node:events");
  const wait = require("node:timers/promises").setTimeout;
  let child;
  async function start() {
    const url = process.env.TEST_JDBC_URL;
    if (
      !/^jdbc:postgresql:\/\/127\.0\.0\.1:\d+\/\w+$/.test(url || "") ||
      !process.env.TEST_DB_USER ||
      !process.env.TEST_DB_PASSWORD ||
      !process.env.TEST_JDBC_DRIVER
    )
      throw Error("需要本机专用测试库、凭据和 JDBC 驱动");
    assert(!(await fetch(base).catch(() => null)), "测试端口 18820 已占用");
    child = spawn(
      "java",
      [
        "-jar",
        "../backend/target/zhiyu.jar",
        "--server.port=18820",
        "--spring.profiles.active=test",
        "--zhiyu.ai.key=",
      ],
      {
        env: {
          ...process.env,
          SPRING_DATASOURCE_URL: url,
          SPRING_DATASOURCE_USERNAME: process.env.TEST_DB_USER,
          SPRING_DATASOURCE_PASSWORD: process.env.TEST_DB_PASSWORD,
          SPRING_CONFIG_LOCATION: "classpath:/application.properties",
          SPRING_CONFIG_ADDITIONAL_LOCATION: "",
          SPRING_APPLICATION_JSON: "{}",
        },
        windowsHide: true,
        stdio: ["ignore", "inherit", "inherit"],
      },
    );
    for (let i = 0; i < 120; i++) {
      await wait(200);
      assert(child.exitCode === null, "后端进程启动失败");
      if (await state().catch(() => null)) return;
    }
    throw Error("后端启动超时");
  }
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exit = once(child, "exit");
      child.kill();
      await exit;
    }
  }
  const options = process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : {};
  const downloadsPath = require("node:path").resolve("test-results");
  require("node:fs").mkdirSync(downloadsPath, { recursive: true });
  const br = await chromium.launch({ ...options, downloadsPath, headless: true });
  const p = await br.newPage();
  const failures = [];
  p.on("pageerror", (e) => {
    failures.push(e.message);
    console.log(e.message);
  });
  p.setDefaultTimeout(10000);
  const state = async () =>
    fetch(base + "/api/workspace").then((r) => r.json());
  const compare = async () => {
    if (!process.env.TEST_JDBC_DRIVER) return;
    const check = require("node:child_process").spawnSync(
      "java",
      ["-cp", process.env.TEST_JDBC_DRIVER, "../tests/VerifyWorkspace.java"],
      {
        input: JSON.stringify(await state()),
        windowsHide: true,
        timeout: 15000,
      },
    );
    assert.equal(check.status, 0, "PostgreSQL 与 API 比对失败");
    console.log("PASS: API = PostgreSQL");
  };
  const btn = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const save = () => p.locator("dialog .primary").click();
  const waitClose = () => p.waitForSelector("dialog", { state: "detached" });
  const title = "Java 并发与线程池 " + Date.now();
  try {
    if (managed) await start();
    const initial = await state();
    assert(
      !initial.aiEnabled &&
        !initial.history.length &&
        !initial.reviews.length &&
        initial.docs.length === 0 &&
        initial.tasks.length === 0 &&
        initial.docs.every((d) => !d.saved && !d.notes),
      "测试需要独立的初始工作区并关闭外部模型",
    );
    await compare();
    await p.goto(base);
    await p.getByText("从第一篇资料开始").waitFor();
    assert.deepEqual(await p.locator(".counts b").allTextContents(), [
      "0",
      "0",
      "0",
      "0",
    ]);
    for (let w of [320, 390, 768, 1024, 1280, 1440]) {
      await p.setViewportSize({ width: w, height: w < 500 ? 844 : 980 });
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        w,
      );
      if ([390, 1440].includes(w))
        await p.screenshot({ path: "test-results/react" + w + ".png" });
    }
    await btn("AI 问答");
    assert(await p.locator("#question").isDisabled());
    await btn("Java 后端");
    await btn("全部");
    await btn("添加资料");
    await p.fill("[name=title]", title);
    await p.fill("[name=body]", "线程池优化，注意任务积压和拒绝策略。");
    await save();
    await p.waitForSelector("#notes");
    const stale = await br.newPage();
    await stale.goto(base);
    await stale.getByRole("button", { name: title, exact: true }).click();
    await stale.waitForSelector("#notes");
    await p.fill("#notes", "测试海浪 ABCDEF");
    await p.getByText("已保存到数据库", { exact: true }).waitFor();
    await stale.fill("#notes", "旧窗口草稿");
    await stale.getByText(/另一窗口已修改笔记/).waitFor({ timeout: 5000 });
    assert.equal(await stale.inputValue("#notes"), "旧窗口草稿");
    assert.equal((await state()).docs[0].notes, "测试海浪 ABCDEF");
    await stale.close();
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
    if (managed) {
      const before = await state();
      await stop();
      await start();
      await p.reload();
      assert.deepEqual(await state(), before);
      console.log("PASS: browser writes persisted after backend restart");
    } else await p.reload();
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
    await btn("学习概览");
    assert.deepEqual(await p.locator(".counts b").allTextContents(), [
      "1",
      "1",
      "1",
      "0",
    ]);
    await p.getByText("1 / 1 已完成").waitFor();
    await btn("AI 问答");
    await p.fill("#question", "任务积压");
    await btn("提问");
    await p.getByText(/注意任务积压和拒绝策略/).waitFor();
    await p.reload();
    await btn("AI 问答");
    await p.getByText(/注意任务积压和拒绝策略/).waitFor();
    await compare();
    await btn("设置");
    const download = p.waitForEvent("download");
    await p.getByText(/导出学习记录/).click();
    const path = await (await download).path();
    assert.deepEqual(
      JSON.parse(require("node:fs").readFileSync(path, "utf8")),
      await state(),
    );
    await btn("取消");
    await waitClose();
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
    await p.getByText("今天的复习已完成", { exact: false }).waitFor();
    await compare();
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
    await waitClose();
    await btn("添加资料");
    await p.setInputFiles("input[type=file]", {
      name: "已入库.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("知识库检索"),
    });
    await p.getByText(/已提取/).waitFor();
    await save();
    await p.waitForSelector("#notes");
    const imported = (await state()).docs;
    assert.equal(imported[0].body, "知识库检索");
    await btn("删除资料");
    await save();
    await waitClose();
    await p.setViewportSize({ width: 1440, height: 980 });
    await btn("设置");
    await p.fill("[name=name]", "测试学习者");
    await save();
    await waitClose();
    await p.reload();
    await p.getByText("测试学习者", { exact: true }).waitFor();
    await btn("设置");
    await p.fill("[name=name]", initial.profile.name);
    await save();
    await waitClose();
    assert.deepEqual(await state(), initial);
    await compare();
    assert.deepEqual(failures, []);
    console.log(
      "PASS: layout, add, classify, notes, favorite, reload, search, complete, ask, edit, delete, mobile",
    );
  } catch (e) {
    console.log(e);
    await p.screenshot({ path: "test-results/error.png" });
    process.exitCode = 1;
  } finally {
    await stop();
    await br.close();
  }
})();
