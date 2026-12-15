// 仅对专用临时 PostgreSQL 实例运行，不读取开发环境的连接配置。
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { randomUUID } from "node:crypto";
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
const port = 18824;
const env = {
  ...process.env,
  SPRING_DATASOURCE_URL: url,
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
      "--zhiyu.starter=false",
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
  const plan = { doc: id, title, date: "2026-12-15", min: 15 };
  const created = (await request("/tasks", "POST", plan)).data;
  await request("/tasks", "POST", plan, 409);
  await request("/tasks/" + created.id + "/completion", "PUT", { done: true });
  await request(doc + "/bookmark", "PUT", { saved: true });
  await request(doc + "/notes", "PUT", { notes: title });
  await request("/reviews/" + id, "POST", { text: "如何检验线程池？" });
  const ratings = await Promise.all(
    [true, false].map((remembered) =>
      request("/reviews/" + id, "PUT", { remembered }, null),
    ),
  );
  assert.deepEqual(ratings.map((r) => r.status).sort(), [200, 409]);
  const answer = (await request("/ask", "POST", { text: title })).data;
  assert.equal(answer.ref, id);
  await stop();
  const after = await start();
  assert.equal(after.docs.length, original.docs.length + 1);
  const item = after.docs.find((d) => d.id === id);
  assert(item.saved && item.notes === title);
  assert(after.tasks.find((t) => t.id === created.id).completedOn);
  assert(after.reviews.find((r) => r.doc === id).lastReviewed);
  assert(after.history.find((q) => q.ref === id));
  await request(doc, "DELETE");
  const final = await state();
  for (const key of ["tasks", "docs", "reviews", "history"])
    assert.deepEqual(final[key], original[key]);
  console.log("通过：并发去重、复习行锁、问答引用、进程重启持久化、级联删除");
} finally {
  await stop();
}
