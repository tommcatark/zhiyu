// 只生成展示用的结构，正文和代码均不写回数据库。
const heading =
  /^(?:第[一二三四五六七八九十百零〇两\d]+(?:章|节|篇|部分)|[一二三四五六七八九十百]+[、.．]|[（(][一二三四五六七八九十百\d]+[）)]|【[^】]+】$|\d+(?:\.\d+){1,3}\s+)\s*\S*/u;
const numbered = /^(\d{1,4})(?:[、．)]|\.(?!\d))\s*(\S.*)$/;
const bullet = /^[-*+•]\s+(.+)/;
const cells = (line) =>
  line
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());
const divider = (line) =>
  line.includes("|") && cells(line).every((c) => /^:?-{3,}:?$/.test(c));

function paragraphs(raw) {
  if (raw.length < 280) return [raw];
  const result = [];
  let start = 0;
  // 只在句末拆分，避免截断网址、小数和技术名词。
  for (const m of raw.matchAll(/[。？！]+[”’」』）)]*|[.!?]+(?=\s)/gu)) {
    const end = m.index + m[0].length;
    if (end - start >= 165 && raw.length - end > 45) {
      result.push(raw.slice(start, end));
      start = end;
    }
  }
  result.push(raw.slice(start));
  return result;
}
export function parseReading(text, insideTip = false) {
  const blocks = [],
    outline = [];
  const lines = text.split(/\r\n?|\n/);
  const get = (i) => lines[i]?.trim() ?? "";
  function title(value, level) {
    outline.push({ index: blocks.length, title: value, level });
    blocks.push({ kind: "heading", text: value, level });
  }
  for (let i = 0; i < lines.length; i++) {
    const line = get(i);
    if (!line) continue;
    const fence = /^(\x60{3,}|~{3,})\s*([^\s]*)/.exec(line);
    if (fence) {
      const code = { kind: "code", language: fence[2].slice(0, 32), lines: [] };
      while (++i < lines.length) {
        const close = get(i);
        if (close.startsWith(fence[1]) && /^(?:\x60+|~+)$/.test(close)) break;
        code.lines.push(lines[i]);
      }
      blocks.push(code);
      continue;
    }
    const md = /^(#{1,6})\s+(.+)$/.exec(line);
    if (md) {
      title(md[2].replace(/\s+#+$/, ""), md[1].length);
      continue;
    }
    if (line.includes("|") && divider(get(i + 1))) {
      const header = cells(line),
        rows = [];
      i++;
      while (get(i + 1).includes("|")) rows.push(cells(get(++i)));
      blocks.push({ kind: "table", header, rows });
      continue;
    }
    if (/^[-*_]{3,}$/.test(line) && new Set(line).size === 1) {
      blocks.push({ kind: "rule" });
      continue;
    }
    const numberedItem = numbered.exec(line);
    if (
      numberedItem &&
      (numbered.test(get(i + 1)) ||
        /^\d+\)/.test(line) ||
        line.length > 65 ||
        /[。！？；]$/.test(line))
    ) {
      const items = [],
        values = [];
      while (true) {
        const match = numbered.exec(get(i));
        items.push(match[2]);
        values.push(Number(match[1]));
        if (!numbered.test(get(i + 1))) break;
        i++;
      }
      blocks.push({ kind: "ordered", items, values });
      continue;
    }
    if (
      (heading.test(line) || numberedItem) &&
      line.length <= 65 &&
      !/[。！？；]$/.test(line)
    ) {
      const major = /^[一二三四五六七八九十百]+[、.．]|^第.+?章/.test(line);
      const decimal = /^\d+((?:\.\d+)+)\s/.exec(line);
      const depth = decimal ? decimal[1].split(".").length - 1 : 0;
      title(line, major ? 1 : /^[（(]/.test(line) ? 3 : 2 + depth);
      continue;
    }
    if (bullet.test(line)) {
      const items = [bullet.exec(line)[1]];
      while (bullet.test(get(i + 1))) items.push(bullet.exec(get(++i))[1]);
      blocks.push({ kind: "list", items });
      continue;
    }
    if (line.startsWith(">")) {
      if (
        !insideTip &&
        /^>\s*\[!TIP\]$/i.test(line) &&
        get(i + 1).startsWith(">")
      ) {
        const region = [];
        while (get(i + 1).startsWith(">"))
          region.push(get(++i).replace(/^> ?/, ""));
        blocks.push({
          kind: "tip",
          blocks: parseReading(region.join("\n"), true).blocks,
        });
        continue;
      }
      let quote = line.slice(1).trimStart();
      while (get(i + 1).startsWith(">"))
        quote += "\n" + get(++i).slice(1).trimStart();
      blocks.push({ kind: "quote", text: quote });
      continue;
    }
    for (const part of paragraphs(lines[i].trimEnd()))
      blocks.push({ kind: "paragraph", text: part });
  }
  if (!outline.length && text.length > 900) {
    let distance = 900;
    blocks.forEach((b, index) => {
      if (distance >= 800 && b.text) {
        const t = b.text.trim();
        outline.push({
          index,
          title: t.slice(0, 22) + (t.length > 22 ? "…" : ""),
          level: 2,
        });
        distance = 0;
      }
      distance += b.text?.length ?? 0;
    });
  }
  return { blocks, outline };
}
export function positionKey(id, text) {
  // 避免正文修改后恢复到错误段落，本地不保存原文。
  let hash = 0;
  for (let i = 0; i < text.length; i++)
    hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
  return "zhiyu.reader.position." + id + "." + hash;
}
