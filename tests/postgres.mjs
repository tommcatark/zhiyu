// 仅对专用临时 PostgreSQL 实例运行，不读取开发环境的连接配置。
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { createServer, connect } from "node:net";
const url = process.env.TEST_JDBC_URL;
if (
  !/^jdbc:postgresql:\/\/127\.0\.0\.1:\d+\/\w+$/.test(url || "") ||
  !process.env.TEST_DB_USER ||
  !process.env.TEST_DB_PASSWORD
)
  throw new Error("需要显式指定本机专用测试库及凭据");
const jar = fileURLToPath(
  new URL("../backend/target/zhiyu.jar", import.meta.url),
);
// 只中断本测试进程的连接，避免停止 PostgreSQL 服务。
const dbPort = Number(new URL(url.slice(5)).port);
const sockets = new Set();
let offline = false;
const bridge = createServer((client) => {
  if (offline) return client.destroy();
  const db = connect(dbPort, "127.0.0.1");
  sockets.add(client);
  client.on("error", () => client.destroy());
  db.on("error", () => db.destroy());
  client.on("close", () => {
    sockets.delete(client);
    db.destroy();
  });
  db.on("close", () => client.destroy());
  client.pipe(db).pipe(client);
});
bridge.listen(0, "127.0.0.1");
await once(bridge, "listening");
const port = 18824;
const env = {
  ...process.env,
  SPRING_DATASOURCE_URL: url.replace(
    ":" + dbPort + "/",
    ":" + bridge.address().port + "/",
  ),
  SPRING_DATASOURCE_USERNAME: process.env.TEST_DB_USER,
  SPRING_DATASOURCE_PASSWORD: process.env.TEST_DB_PASSWORD,
  SPRING_CONFIG_LOCATION: "classpath:/application.properties",
  SPRING_CONFIG_ADDITIONAL_LOCATION: "",
  SPRING_APPLICATION_JSON: "{}",
};
const api = "http://127.0.0.1:" + port + "/api";
async function request(path, method = "GET", body, status = 200) {
  const response = await fetch(api + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const raw = await response.text();
  if (status !== null)
    assert.equal(response.status, status, path + " 返回 " + response.status);
  return { status: response.status, data: raw ? JSON.parse(raw) : null };
}
const state = async () => (await request("/workspace")).data;
let child;
async function start() {
  const alive = await fetch(api + "/workspace").catch(() => null);
  assert(!alive, "测试端口已被占用");
  child = spawn(
    "java",
    [
      "-jar",
      jar,
      "--server.port=" + port,
      "--zhiyu.ai.url=",
      "--zhiyu.ai.key=",
      "--zhiyu.ai.model=",
      "--spring.profiles.active=test",
      "--spring.datasource.hikari.connection-timeout=1800",
    ],
    { env, windowsHide: true, stdio: ["ignore", "inherit", "inherit"] },
  );
  for (let i = 0; i < 120; i++) {
    await wait(200);
    assert(child.exitCode === null, "测试后端启动失败");
    const snapshot = await state().catch(() => null);
    if (snapshot) return snapshot;
  }
  throw Error("启动超时");
}
async function stop() {
  if (child && child.exitCode === null && child.signalCode === null) {
    const exit = once(child, "exit");
    child.kill();
    await exit;
  }
}
try {
  let original = await start();
  for (const k of ["docs", "tasks", "reviews", "history"])
    assert.equal(original[k].length, 0, "需要独立空白测试库");
  const title = "Java 并发事务测试 " + randomUUID();
  const data = { title, cat: -1, body: "线程池测试 " + title, url: "" };
  const result = await Promise.all(
    Array.from({ length: 6 }, () => request("/documents", "POST", data, null)),
  );
  assert.deepEqual(
    result.map((r) => r.status).sort(),
    [200, 409, 409, 409, 409, 409],
  );
  const id = result.find((r) => r.status === 200).data.id;
  const doc = "/documents/" + id;
  const linked = { ...data, url: "https://example.org/a" };
  const sameTitle = (await request("/documents", "POST", linked)).data;
  const otherLink = (await request("/documents", "POST", { ...data, url: "https://example.org/b" })).data;
  const sameLink = (await request("/documents", "POST", { ...linked, title: title + " 续" })).data;
  const duplicate = { ...linked, title: title.toLowerCase(), url: " " + linked.url + " " };
  const rejected = await request("/documents", "POST", duplicate, 409);
  assert.equal(rejected.data.message, "已收录标题和链接都相同的资料");
  await request("/documents/" + otherLink.id, "PUT", duplicate, 409);
  for (const item of [sameTitle, otherLink, sameLink]) await request("/documents/" + item.id, "DELETE");
  const plan = { doc: id, title, date: "2026-12-15", min: 15 };
  const created = (await request("/tasks", "POST", plan)).data;
  assert.equal(created.content,"");
  assert.equal(created.docTitle,title);
  const taskBody="学习原理\n练习 SQL";
  const path="/tasks/"+created.id;
  await request(path,"PUT",{...plan,content:"长".repeat(8001)},400);
  assert.equal((await request(path,"PUT",{...plan,content:taskBody})).data.content,taskBody);
  assert.equal((await request(path,"PUT",plan)).data.content,taskBody);
  await request("/tasks", "POST", plan, 409);
  await request("/tasks/" + created.id + "/completion", "PUT", { done: true });
  await request(doc + "/bookmark", "PUT", { saved: true });
  const updates = await Promise.all(
    [1, 2].map(() =>
      request(doc + "/notes", "PUT", { notes: title, noteVersion: 0 }, null),
    ),
  );
  assert.deepEqual(updates.map((r) => r.status).sort(), [200, 409]);
  await request(
    doc + "/notes",
    "PUT",
    { notes: "旧窗口不允许覆盖", noteVersion: 0 },
    409,
  );
  const card=(await request("/review-cards","POST",{doc:id,question:"如何检验线程池？",weakness:"队列容量",answer:"==有界=="})).data;
  const cardPath="/review-cards/"+card.id;
  const second=(await request("/review-cards","POST",{doc:id,question:"怎样拒绝任务？"})).data;
  assert.equal((await request("/review-cards?doc="+id)).data.total,2);
  assert.equal((await request("/review-cards?q="+encodeURIComponent("容量"))).data.total,1);
  const ratings=await Promise.all(["MISS","PASS"].map(action=>request(cardPath+"/actions","POST",{action,version:0,requestId:randomUUID()},null)));
  assert.deepEqual(ratings.map((r) => r.status).sort(), [200, 409]);
  const answer = (await request("/ask", "POST", { text: title })).data;
  assert.equal(answer.ref, id);
  await stop();
  const after = await start();
  assert.equal(after.docs.length, original.docs.length + 1);
  const item = after.docs.find((d) => d.id === id);
  assert(item.saved && item.notes === title && item.noteVersion === 1);
  assert(after.tasks.find((t) => t.id === created.id).completedOn);
  assert.equal(after.tasks.find((t) => t.id === created.id).content,taskBody);
  assert(after.reviews.find((r) => r.id === card.id).lastReviewed);
  assert(after.history.find((q) => q.ref === id));
  offline = true;
  for (const socket of sockets) socket.destroy();
  await wait(800);
  const unavailable = await request("/workspace", "GET", undefined, 503);
  assert.match(unavailable.data.message, /数据库暂时不可用/);
  offline = false;
  await wait(1500);
  assert.deepEqual(await state(), after, "数据库恢复后数据不一致");
  await request(doc, "DELETE");
  const final = await state();
  assert.equal(final.reviews.length,2);
  assert(final.reviews.every(c=>c.doc===null));
  assert.equal((await request(cardPath)).data.answer,"==有界==");
  assert.equal((await request(cardPath+"/records")).data.total,1);
  assert.equal((await request("/review-cards/export")).data.cards.length,2);
  for (const key of ["tasks", "docs", "history"])
    assert.deepEqual(final[key], original[key]);
  console.log(
    "通过：并发去重、笔记版本、复习行锁、问答引用、进程重启持久化、断连 503 与恢复、级联删除",
  );
} finally {
  await stop();
  bridge.close();
  for (const socket of sockets) socket.destroy();
}
