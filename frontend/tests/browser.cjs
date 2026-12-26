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
          SPRING_DATASOURCE_URL: url + "?sslResponseTimeout=60000",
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
    for (let i = 0; i < 900; i++) {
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
  const br = await chromium.launch({
    ...options,
    downloadsPath,
    headless: true,
  });
  const p = await br.newPage();
  const failures = [];
  p.on("pageerror", (e) => {
    failures.push(e.message);
    console.log(e.message);
  });
  p.setDefaultTimeout(45000);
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
        timeout: 90000,
      },
    );
    assert.equal(check.status, 0, "PostgreSQL 与 API 比对失败");
    console.log("PASS: API = PostgreSQL");
  };
  const btn = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const save = () => p.locator("dialog .primary:visible").click();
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
    await btn("管理主题");
    await btn("新增主题");
    await p.getByLabel("主题名称").fill("摄影笔记");
    await btn("绿色");
    await btn("星标");
    await btn("保存主题");
    await btn("编辑主题 摄影笔记");
    await p.getByLabel("主题名称").fill("摄影实战");
    await btn("保存主题");
    await p.getByLabel("编辑主题 摄影实战").waitFor();
    await btn("完成");
    await p.reload();
    const topic = (await state()).topics.find((t) => t.name === "摄影实战");
    assert.equal(topic.icon, "star");
    assert.equal(topic.color, "#538C46");
    await btn("摄影实战");
    await btn("添加资料");
    assert.equal(await p.inputValue("select[name=cat]"), String(topic.id));
    await p.fill("[name=title]", "预览排版测试");
    const raw = [
      "# 光线",
      "1. 逆光",
      "2. 柔光",
      "> 注意曝光",
      "|镜头|光圈|",
      "|---|---|",
      "|定焦|1.8|",
      "~~~js",
      "const aperture = 1.8;",
      "~~~",
      "<img src=x onerror=alert(1)>",
    ].join("\n");
    await btn("放大编辑");
    await p.fill(".draftArea", raw);
    await btn("排版预览");
    assert.equal(await p.locator(".previewScroll ol li").count(), 2);
    assert.equal(await p.locator(".previewScroll table td").count(), 2);
    assert.equal(
      await p.locator(".previewScroll .syntax-keyword").innerText(),
      "const",
    );
    assert.equal(await p.locator(".previewScroll img").count(), 0);
    await p.screenshot({ path: "test-results/preview.png" });
    await p.keyboard.press("Escape");
    assert.equal(await p.inputValue("[name=body]"), raw);
    await save();
    await p.waitForSelector(".reader .snippet");
    assert.equal((await state()).docs[0].body, raw);
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await btn("复制代码");
    assert.equal(
      await p.evaluate(() => navigator.clipboard.readText()),
      "const aperture = 1.8;",
    );
    await btn("编辑资料");
    await btn("放大编辑");
    assert.equal(await p.inputValue(".draftArea"), raw);
    await btn("完成编辑");
    await save();
    await btn("返回");
    await btn("学习概览");
    assert(await p.locator(".topicStats").getByText("摄影实战").isVisible());
    await btn("管理主题");
    await p.screenshot({ path: "test-results/topics.png" });
    await btn("删除主题 摄影实战");
    await btn("确认删除");
    await btn("完成");
    assert.equal((await state()).docs[0].cat, 4);
    await btn("预览排版测试");
    await btn("删除资料");
    await save();
    await waitClose();
    await compare();
    console.log(
      "PASS: custom topic lifecycle, expanded editor, safe preview, code copy, fallback",
    );
    await btn("AI 问答");
    assert(await p.locator("#question").isDisabled());
    await btn("Java 后端");
    await btn("全部");
    await btn("添加资料");
    await p.fill("[name=title]", title);
    const sample = [
      "1. 线程池参数",
      "线程池优化，注意任务积压和拒绝策略。",
      ...Array.from(
        { length: 9 },
        (_, i) =>
          i +
          2 +
          ". 排查步骤 " +
          (i + 2) +
          "\n" +
          "记录现象，核对日志和线程状态。".repeat(24),
      ),
      "## 总结",
      "\x60\x60\x60java\n# 示例代码不生成目录\n" +
        "x".repeat(300) +
        "\n\x60\x60\x60",
    ].join("\n\n");
    await p.fill("[name=body]", sample);
    await save();
    await p.waitForSelector(".read-prose");
    assert.equal(await p.locator(".read-outline button").count(), 11);
    const position = () =>
      p
        .locator(".read-prose h2")
        .nth(4)
        .evaluate(
          (el) =>
            el.getBoundingClientRect().top -
            document.querySelector(".read-scroll").getBoundingClientRect().top,
        );
    for (const width of [320, 390, 758, 1024, 1440]) {
      await p.setViewportSize({ width, height: 850 });
      await p.waitForFunction(
        (w) => Boolean(document.querySelector(".read-toc")) === w >= 1060,
        width,
      );
      if (width < 1060) await btn("目录");
      await p.locator(".read-outline button").nth(4).click();
      assert(Math.abs((await position()) - 20) < 4);
      await btn("阅读排版");
      await btn("增大字号");
      await btn("宽松");
      await btn("夜间");
      await btn("阅读排版");
      await btn("专注阅读");
      assert(Math.abs((await position()) - 20) < 10);
      assert(
        await p
          .locator(".read-scroll")
          .evaluate((el) => el.scrollWidth === el.clientWidth),
      );
      await btn("退出专注");
      await btn("返回");
      await btn(title);
      await p.waitForSelector(".read-prose");
      assert(Math.abs((await position()) - 20) < 10);
      assert.equal(
        await p.locator(".reader").getAttribute("data-theme"),
        "night",
      );
      await btn("阅读排版");
      await btn("明亮");
      await btn("适中");
      await btn("减小字号");
      await btn("阅读排版");
      if (width < 1060) await btn("目录");
      await btn("回到顶部");
      assert.equal(
        await p.locator(".read-scroll").evaluate((el) => el.scrollTop),
        0,
      );
    }
    console.log(
      "PASS: long-form navigation, focus, typography, local resume on five widths",
    );
    const stale = await br.newPage();
    await stale.goto(base);
    await stale.getByRole("button", { name: title, exact: true }).click();
    await stale.getByRole("button", { name: "学习笔记", exact: true }).click();
    await stale.waitForSelector("#notes");
    await btn("学习笔记");
    await p.fill("#notes", "测试海浪 ABCDEF");
    await p.getByText("已保存到数据库", { exact: true }).waitFor();
    await stale.fill("#notes", "旧窗口草稿");
    await stale.getByText(/另一窗口已修改笔记/).waitFor({ timeout: 30000 });
    assert.equal(await stale.inputValue("#notes"), "旧窗口草稿");
    assert.equal((await state()).docs[0].notes, "测试海浪 ABCDEF");
    await stale.close();
    await p.locator(".read-notes .iconBtn").click();
    await btn("编辑资料");
    await p.fill("[name=title]", title + " 修改");
    await save();
    await p.waitForSelector(".read-prose");
    await btn("编辑资料");
    await p.fill("[name=title]", title);
    await save();
    await p.waitForSelector(".read-prose");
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
      {...await state(),chat:await fetch(base+"/api/chat/export").then(r=>r.json()),reviewCenter:await fetch(base+"/api/review-cards/export").then(r=>r.json())},
    );
    await btn("取消");
    await waitClose();
    await btn("归档");
    await p.locator(".ai-empty").waitFor();
    await btn("最近对话 · 查看归档");
    await p.locator(".ai-session").first().click();
    await btn("恢复");
    await p.locator(".ai-empty").waitFor();
    await btn("学习计划");
    await btn("添加任务");
    const minutes = () => p.inputValue('input[name="min"]');
    assert.equal(await minutes(), "20");
    await p.fill("[name=title]", "每日算法刷题");
    assert.equal(await minutes(), "60");
    await p.fill("[name=title]", "复习笔记");
    assert.equal(await minutes(), "20");
    await p.fill("[name=title]", "LeetCode 两数之和");
    assert.equal(await minutes(), "60");
    await p.fill("[name=min]", "45");
    const content = "先读线程池原理\n写一个并发示例";
    await p.fill("[name=content]", content);
    await btn("选择资料");
    await p.fill('[aria-label="搜索关联资料"]',"海浪");
    await p.locator(".task-option").first().click();
    await p.fill("[name=title]", "算法刷题");
    assert.equal(await minutes(), "45");
    // 同一份资料明天再学习，避免和今日已完成的计划重复。
    const date = await p.inputValue("[name=date]");
    const next = new Date(date+"T12:00:00Z");
    next.setUTCDate(next.getUTCDate()+1);
    await p.fill("[name=date]",next.toISOString().slice(0,10));
    await save();
    await waitClose();
    await p.locator(".taskText").filter({ hasText: "算法刷题" }).first().click();
    assert.equal(await p.locator(".task-content").textContent(),content);
    await p.locator(".task-detail .task-link").click();
    await p.waitForSelector(".read-prose");
    await btn("返回");
    await p.locator(".task-detail").getByText("编辑任务").click();
    assert.equal(await p.inputValue("[name=content]"),content);
    await btn("取消关联");
    await p.fill("[name=date]",date);
    await p.fill("[name=content]","新内容");
    assert.equal(await minutes(), "45");
    await p.fill("[name=title]", "新任务");
    await save();
    await waitClose();
    await btn("新任务");
    assert.equal(await p.locator(".task-content").textContent(),"新内容");
    assert.equal(await p.locator(".task-detail .task-link").count(),0);
    await p.locator(".task-detail").getByText("编辑任务").click();
    assert.equal(await minutes(), "45");
    await p.fill("[name=title]", "已修改的任务");
    await save();
    await waitClose();
    await btn("已修改的任务");
    await btn("加入复习中心");
    assert.equal(await p.inputValue("[name=excerpt]"),"新内容");
    await btn("取消");
    await waitClose();
    await btn("已修改的任务");
    await btn("完成学习");
    await waitClose();
    await btn("已修改的任务");
    await btn("撤销完成");
    await waitClose();
    await btn("已修改的任务");
    await btn("删除任务");
    await save();
    await waitClose();
    await btn("学习概览");
    await p
      .locator(".filters")
      .getByRole("button", { name: "算法刷题" })
      .click();
    await btn("添加任务");
    assert.equal(await minutes(), "60");
    await btn("取消");
    await waitClose();
    await btn("添加资料");
    await p.fill("[name=title]", "滑动窗口限时练习");
    await p.selectOption("select[name=cat]", { label: "算法刷题" });
    await save();
    await btn("加入计划");
    assert.equal(await minutes(), "60");
    await save();
    await waitClose();
    const scheduled = await state();
    const practice = scheduled.docs.find(
      (doc) => doc.title === "滑动窗口限时练习",
    );
    assert.equal(
      scheduled.tasks.find((task) => task.doc === practice.id).min,
      60,
    );
    await btn("滑动窗口限时练习");
    await btn("删除资料");
    await save();
    await waitClose();
    console.log(
      "PASS: algorithm default 60, manual override and edit preserved",
    );
    await btn("我的收藏");
    await btn(title);
    await p.locator(".read-prose").evaluate(el=>{
      const range=document.createRange();
      range.selectNodeContents(el.firstElementChild);
      const selection=window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    });
    await btn("摘录并加入复习");
    assert((await p.inputValue("[name=excerpt]")).length>0);
    await p.fill('[name=question]',"线程池如何提交任务？");
    await p.fill('[name=weakness]',"不熟悉队列已满后的处理");
    await btn("放大编辑");
    await p.fill(".draftArea","**先入队**\n~~~java\nexecutor.execute(task);\n~~~");
    await btn("完成编辑");
    await save();
    await p.waitForSelector(".read-prose");
    await btn("前往复习中心");
    await btn("查看参考答案");
    await p.locator(".rc-ref .snippet").waitFor();
    await p.locator(".rc-study .task-link").click();
    await p.waitForSelector(".reader");
    await btn("返回");
    await p.screenshot({ path: "test-results/review-center.png" });
    await btn("独立答出");
    await p.getByText(/下次评分在/).waitFor();
    await btn("复习历史");
    await p.locator(".rc-events b").getByText("独立答出").waitFor();
    await compare();
    await btn("标记已掌握");
    await btn("重新学习");
    await p.getByText(/下次评分在/).waitFor();
    await btn("归档");
    await p.getByText("没有符合条件的知识点").waitFor();
    await btn("已归档");
    await btn("恢复复习");
    await p.getByText(/下次评分在/).waitFor();
    await btn("归档");
    await p.getByText("没有符合条件的知识点").waitFor();
    await btn("取消资料筛选");
    const beforeTasks=(await state()).tasks;
    await btn("新增知识点");
    await p.fill('[name=question]',"独立知识点");
    await save();
    await waitClose();
    await p.locator(".rc-study h2").getByText("独立知识点").waitFor();
    assert.deepEqual((await state()).tasks,beforeTasks);
    await btn("编辑知识点");
    await p.fill('[name=question]',"独立知识点改名");
    await save();
    await waitClose();
    await p.locator(".rc-study h2").getByText("独立知识点改名").waitFor();
    await p.setViewportSize({width:375,height:812});
    await p.locator(".rc-list>button").first().click();
    await p.locator(".rc-study").waitFor();
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=375));
    await btn("归档");
    await p.getByText("今天没有待复习的知识点").waitFor();
    await p.setViewportSize({width:1440,height:980});
    console.log("PASS: review editing, reference, history, archive, restore, mobile and task isolation");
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
    await btn("放大编辑");
    await p.fill(".draftArea", "移动编辑");
    await btn("完成编辑");
    assert.equal(await p.inputValue("[name=body]"), "移动编辑");
    await p.fill("[name=body]", "");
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
    await p.waitForSelector(".read-prose");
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
