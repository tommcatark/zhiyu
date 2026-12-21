import { test } from "node:test";
import assert from "node:assert/strict";
import { parseReading } from "../src/reading.mjs";
test("章节与列表各自识别", () => {
  const x = parseReading(
    "1. 第一章\n解释。\n2. 第二章\n\n1. 苹果\n2. 香蕉\n> 备注\n## 细节",
  );
  assert.equal(x.outline.length, 3);
  assert.deepEqual(x.blocks[3].items, ["苹果", "香蕉"]);
  assert.equal(x.blocks[4].kind, "quote");
});
test("长文按句子分段，原文内容不丢失", () => {
  const raw =
    "第一句话。下一句包含 1.25 和英文 URL https://example.org 。".repeat(100);
  const { blocks, outline } = parseReading(raw);
  assert.ok(blocks.length > 10 && outline.length > 2);
  assert.equal(blocks.map((b) => b.text).join(""), raw);
});
test("代码内部不解析标题，表格正确分列", () => {
  const { blocks, outline } = parseReading(
    "~~~python\n  # 代码\n~~~\n|列一|列二|\n|---|---|\n|a|b|",
  );
  assert.equal(outline.length, 0);
  assert.deepEqual(blocks[0].lines, ["  # 代码"]);
  assert.equal(blocks[0].language, "python");
  assert.deepEqual(blocks[1].rows, [["a", "b"]]);
});
test("长文保留链接中的查询参数", () => {
  const link = "[文章](https://example.org/read?id=123&lang=zh)";
  const raw = "前文".repeat(90) + link + "。再读一段。".repeat(32);
  const { blocks } = parseReading(raw);
  assert.ok(blocks.length > 1);
  assert.ok(blocks[0].text.includes(link));
});
