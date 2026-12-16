// 保留原始资料，仅给阅读视图分段。代码块内部不识别小标题。
const heading =
  /^(?:第[一二三四五六七八九十百零〇两\d]+[章节篇部分]|[一二三四五六七八九十百]+[、.．]|[（(][一二三四五六七八九十百\d]+[）)]|\d{1,3}(?:[、．]|[.](?!\d)))\s*\S/u;

export function parseReading(text) {
  const blocks = [];
  const outline = [];
  let fence = null;
  for (const raw of text.split(/\r\n?|\n/)) {
    const line = raw.trim();
    if (fence) {
      if (line.startsWith(fence.marker)) fence = null;
      else fence.lines.push(raw);
      continue;
    }
    if (!line) continue;
    if (/^(?:\x60{3}|~~~)/.test(line)) {
      fence = { kind: "code", marker: line.slice(0, 3), lines: [] };
      blocks.push(fence);
      continue;
    }
    const md = /^(#{1,6})\s+(.+)$/.exec(line);
    const numbered =
      heading.test(line) && line.length <= 65 && !/[。！？；]$/.test(line);
    if (md || numbered) {
      const title = md ? md[2].replace(/\s+#+$/, "") : line;
      const level = md?.[1].length ?? 2;
      outline.push({ index: blocks.length, title, level });
      blocks.push({ kind: "heading", text: title, level });
    } else if (/^[-*+]\s+/.test(line)) {
      const previous = blocks.at(-1);
      const item = line.slice(2).trimStart();
      if (previous?.kind === "list") previous.items.push(item);
      else blocks.push({ kind: "list", items: [item] });
    } else if (line.startsWith("> ")) {
      blocks.push({ kind: "quote", text: line.slice(2) });
    } else {
      blocks.push({ kind: "paragraph", text: raw.trimEnd() });
    }
  }
  // 没有标题的长文用段落开头导航，不在正文中插入额外标题。
  if (!outline.length && text.length > 900) {
    let distance = 900;
    blocks.forEach((b, index) => {
      if (distance >= 800 && b.text) {
        const line = b.text.trim();
        outline.push({
          index,
          title: line.slice(0, 22) + (line.length > 22 ? "…" : ""),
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
