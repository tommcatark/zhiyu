// Run against an empty disposable PostgreSQL DB with the packaged app and loopback mock only.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { spawn } = require("node:child_process");
const { createServer } = require("node:http");
const { setTimeout: wait } = require("node:timers/promises");
const { randomUUID } = require("node:crypto");
const base = "http://127.0.0.1:18835";
const calls = [];
const server = createServer(async (req, res) => {
  let data = "";
  for await (const chunk of req) data += chunk;
  const input = JSON.parse(data);
  calls.push(input);
  const last = input.messages.at(-1).content;
  if (last.startsWith("故障")) {
    res.writeHead(429);
    res.end();
    return;
  }
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  const part = (content) =>
    res.write(
      "data: " + JSON.stringify({ choices: [{ delta: { content } }] }) + "\n\n",
    );
  part("**先看依据** [1]\n\n");
  if (last.startsWith("断流")) return res.end();
  await wait(last.startsWith("慢速") ? 2000 : 100);
  part("示例代码\n\n~~~java\nint n = 42;\n~~~");
  res.end("data: [DONE]\n\n");
});
async function api(path, body, method = body ? "POST" : "GET") {
  const r = await fetch(base + "/api" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw Error(path + " " + r.status + " " + (await r.text()));
  return r.status === 204 ? null : r.json();
}
async function test() {
  const env = process.env;
  assert(
    env.ZHIYU_E2E === "isolated" &&
      /^jdbc:postgresql:\/\/127\.0\.0\.1:\d+\/taskweb\d+$/.test(
        env.TEST_JDBC_URL,
      ),
  );
  assert(!(await fetch(base).catch(() => null)));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const app = spawn(
    "java",
    [
      "-jar",
      "../backend/target/zhiyu.jar",
      "--server.port=18835",
      "--spring.profiles.active=test",
      "--zhiyu.ai.key=fake",
      "--zhiyu.ai.model=test",
      "--zhiyu.ai.url=http://127.0.0.1:" + server.address().port + "/chat",
    ],
    {
      windowsHide: true,
      stdio: "inherit",
      env: {
        ...env,
        SPRING_DATASOURCE_URL: env.TEST_JDBC_URL,
        SPRING_DATASOURCE_USERNAME: env.TEST_DB_USER,
        SPRING_DATASOURCE_PASSWORD: env.TEST_DB_PASSWORD,
      },
    },
  );
  let br;
  try {
    for (let i = 0; i < 120; i++) {
      if (await fetch(base).catch(() => null)) break;
      assert.equal(app.exitCode, null);
      await wait(250);
    }
    assert.equal((await api("/workspace")).docs.length, 0);
    const a = await api("/documents", {
      title: "数据库索引实践",
      body: "索引可以减少扫描行数。",
      cat: 1,
      url: "",
    });
    await api(
      "/documents/" + a.id + "/notes",
      { notes: "仅笔记可见索引", noteVersion: 0 },
      "PUT",
    );
    await api("/documents", {
      title: "索引对比",
      body: "索引需要额外空间。",
      cat: 2,
      url: "",
    });
    const session = (scope, extra = {}) =>
      api("/chat/sessions", {
        scope,
        notes: false,
        title: "验证范围",
        ...extra,
      });
    async function ask(id, text, opts = {}) {
      const path = "/chat/sessions/" + id + "/messages";
      const r = await fetch(base + "/api" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, requestId: randomUUID(), ...opts }),
      });
      if (!r.ok) return r.status;
      assert((await r.text()).includes('"done"'));
      return (await api(path)).at(-1);
    }
    const general = await session("GENERAL");
    const rid = randomUUID();
    assert.equal(
      (await ask(general, "索引", { requestId: rid })).status,
      "DONE",
    );
    assert.equal(await ask(general, "索引", { requestId: rid }), 409);
    assert.equal(calls[0].messages.at(-1).content, "索引");
    assert.equal((await ask(general, "进一步解释")).status, "DONE");
    assert.equal(calls.at(-1).messages.length, 4);
    assert.equal((await ask(general, "断流")).status, "INTERRUPTED");
    assert.equal((await ask(general, "故障")).status, "FAILED");
    const limited = await session("TOPIC", { topic: 1 });
    assert.equal((await ask(limited, "索引")).refs.length, 1);
    assert(!JSON.stringify(calls.at(-1)).includes("仅笔记"));
    const local = await session("ALL", { notes: true });
    assert.equal((await ask(local, "索引")).refs.length, 3);
    assert(JSON.stringify(calls.at(-1)).includes("仅笔记"));
    const empty = await session("ALL");
    let count = calls.length;
    assert.equal((await ask(empty, "abcdef")).source, "未找到依据");
    assert.equal(calls.length, count);
    assert((await ask(empty, "故障索引")).content.includes("扫描行数"));
    const mixed = await session("ALL");
    const rangeAsk = (range, text = "索引", opts = {}) =>
      ask(mixed, text, { range, ...opts });
    const withNotes = await rangeAsk(
      { scope: "DOC", doc: a.id, notes: true },
      "索引",
      { selection: "扫描行数" },
    );
    assert.equal(withNotes.scope_title, "数据库索引实践");
    assert(JSON.stringify(calls.at(-1)).includes("仅笔记"));
    const plain = await rangeAsk({ scope: "GENERAL" }, "普通问题", {
      retry: withNotes.question_id,
    });
    assert.equal(plain.scope, "GENERAL");
    assert.deepEqual(plain.refs, []);
    assert.equal(calls.at(-1).messages.length, 2);
    assert.equal(calls.at(-1).messages.at(-1).content, "索引");
    await rangeAsk({ scope: "GENERAL" }, "追问");
    assert.equal(calls.at(-1).messages.length, 4);
    for (const range of [
      { scope: "TOPIC", topic: 1 },
      { scope: "TOPIC", topic: 2 },
      { scope: "ALL", notes: true },
      { scope: "ALL", notes: false },
      { scope: "DOC", doc: a.id },
    ]) {
      const result = await rangeAsk(range);
      assert.equal(result.scope, range.scope);
      assert.equal(calls.at(-1).messages.length, 2);
      if (!range.notes)
        assert(!JSON.stringify(calls.at(-1)).includes("仅笔记"));
      if (range.topic === 2)
        assert(!JSON.stringify(calls.at(-1)).includes("扫描行数"));
    }
    assert.equal(await rangeAsk({ scope: "DOC" }), 400);
    assert.equal(
      await rangeAsk({ scope: "GENERAL" }, "索引", { selection: "扫描行数" }),
      400,
    );
    console.log(
      "PASS: mode and notes boundaries, topic changes, cross-mode retry, invalid range",
    );
    const slowId = randomUUID();
    const slow = ask(general, "慢速", { requestId: slowId });
    for (
      let i = 0;
      i < 50 && !calls.at(-1).messages.at(-1).content.startsWith("慢速");
      i++
    )
      await wait(20);
    assert.equal(await ask(general, "同时提问"), 409);
    await fetch(base + "/api/chat/requests/" + slowId + "/cancel", {
      method: "POST",
    });
    assert.equal((await slow).status, "CANCELLED");
    console.log(
      "PASS: general, context, scopes, privacy, duplicates, no hit, rate limit, interrupted, cancelled",
    );
    br = await chromium.launch({
      executablePath: env.CHROME_PATH,
      headless: true,
    });
    const p = await br.newPage({ viewport: { width: 1440, height: 880 } });
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const btn = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    await p.goto(base);
    await btn("AI 问答");
    await btn("新建对话");
    await p.locator(".ai-empty").waitFor();
    await p.screenshot({ path: "test-results/chat-empty.png" });
    await p.fill("#question", "索引有什么作用？");
    await btn("提问");
    await p.locator(".ai-reply .snippet").waitFor();
    await p.locator(".ai-refs button").first().waitFor();
    assert.equal(await p.locator(".ai-refs button").count(), 2);
    assert.equal(await p.locator(".ai-inline-ref").count(), 1);
    const sid = (await api("/chat/sessions"))[0].id;
    const switcher = p.locator(".ai-range select").first();
    async function next(text, n) {
      await p.fill("#question", text);
      await btn("提问");
      await p.waitForFunction(
        (n) => document.querySelectorAll(".ai-reply .ai-actions").length === n,
        n,
      );
      assert.equal((await api("/chat/sessions"))[0].id, sid);
    }
    await switcher.selectOption("GENERAL");
    await next("换个思路", 2);
    assert.equal(calls.at(-1).messages.length, 2);
    await switcher.selectOption("TOPIC");
    await p.selectOption('[aria-label="检索主题"]', "1");
    await p.getByLabel("包含笔记").check();
    await next("索引", 3);
    assert(JSON.stringify(calls.at(-1)).includes("仅笔记"));
    await p.getByLabel("包含笔记").uncheck();
    await next("索引", 4);
    assert(!JSON.stringify(calls.at(-1)).includes("仅笔记"));
    await switcher.selectOption("DOC");
    await p
      .locator(".task-option")
      .filter({ hasText: "数据库索引实践" })
      .click();
    await next("索引", 5);
    await p.reload();
    await btn("AI 问答");
    await p.locator(".ai-reply").nth(4).waitFor();
    assert.equal(await switcher.inputValue(), "DOC");
    const labels = await p.locator(".ai-mode").allTextContents();
    assert.equal(labels.length, 5);
    assert(
      labels[0].includes("全部知识库") &&
        labels[1].includes("普通问答") &&
        labels[2].includes("含笔记") &&
        !labels[3].includes("含笔记") &&
        labels[4].includes("数据库索引实践"),
    );
    console.log(
      "PASS: five turns in one session, switch controls and persisted labels",
    );
    const log = p.locator(".ai-log");
    await log.evaluate((el) => (el.scrollTop = 0));
    await btn("回到最新");
    await p.waitForFunction(() => {
      const log = document.querySelector(".ai-log");
      return log.scrollHeight - log.scrollTop - log.clientHeight < 3;
    });
    await p.screenshot({ path: "test-results/chat.png" });
    await p.setViewportSize({ width: 390, height: 844 });
    await p.screenshot({ path: "test-results/chat-phone.png" });
    await btn("会话列表");
    await p.locator(".ai-list.is-open").waitFor();
    await p.keyboard.press("Escape");
    await p.locator(".ai-list").waitFor({ state: "hidden" });
    await p.setViewportSize({ width: 1440, height: 880 });
    await btn("保存笔记");
    await btn("确认保存");
    await p.locator(".ai-append").waitFor({ state: "hidden" });
    await btn("加入复习");
    assert.equal(
      await p.inputValue("dialog [name=question]"),
      "索引有什么作用？",
    );
    await p.locator("dialog .primary:visible").last().click();
    await p.locator("dialog[open]").waitFor({ state: "hidden" });
    assert(
      (await api("/review-cards")).items.some(
        (x) => x.question === "索引有什么作用？",
      ),
    );
    await p
      .locator(".ai-refs button")
      .filter({ hasText: "数据库索引实践" })
      .first()
      .click();
    await p.locator("dialog .read-prose").evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el.querySelector("p") || el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    });
    await btn("选段问 AI");
    await p.fill("#readerQuestion", "请解释选段");
    await p.locator(".reader-ai .ai-compose .primary").click();
    await p.locator(".reader-ai .ai-refs button").first().waitFor();
    assert(calls.at(-1).messages.at(-1).content.includes("扫描行数"));
    assert(!JSON.stringify(calls.at(-1)).includes("额外空间"));
    await p.locator(".reader-ai .ai-range select").selectOption("GENERAL");
    await p.fill("#readerQuestion", "普通追问");
    await p.locator(".reader-ai .ai-compose .primary").click();
    await p.locator(".reader-ai .ai-actions").nth(1).waitFor();
    assert.equal(calls.at(-1).messages.length, 2);
    assert.equal(calls.at(-1).messages.at(-1).content, "普通追问");
    await p
      .locator(".reader-ai .ai-actions")
      .first()
      .getByText("保存笔记")
      .click();
    await p.locator(".reader-ai .ai-append .primary").click();
    assert((await p.inputValue("#notes")).includes("仅笔记可见索引"));
    assert((await p.inputValue("#notes")).includes("先看依据"));
    await p.keyboard.press("Escape");
    await p.locator("dialog[open]").waitFor({ state: "hidden" });
    await btn("新建对话");
    await p.selectOption(".ai-range select", "GENERAL");
    await p.fill("#question", "慢速");
    await btn("提问");
    await p.locator(".ai-reply strong").waitFor();
    await btn("停止");
    await p.getByText("已停止", { exact: false }).first().waitFor();
    await btn("重新生成");
    await p.locator(".ai-reply .snippet").waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    await fetch(base + "/api/documents/" + a.id, { method: "DELETE" });
    assert.equal(
      (await rangeAsk({ scope: "GENERAL" }, "资料删除后继续")).status,
      "DONE",
    );
    const dump = await api("/chat/export");
    assert(
      dump.citations.some(
        (c) => c.document_id === null && c.excerpt.includes("扫描行数"),
      ),
    );
    console.log(
      "PASS: Chrome stream, code block, multiple citations, notes, review, reader selection, phone layout, deletion",
    );
  } finally {
    await br?.close();
    app.kill();
    server.closeAllConnections();
    server.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
