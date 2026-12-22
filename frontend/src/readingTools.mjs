export const MAX_BODY_LENGTH = 35_000;

// Formatting is stored as plain text so it survives export and re-editing.
export function formatSelection(text, start, end, type, language = "") {
  let value = text.slice(start, end);
  let prefix = "",
    suffix = "";
  if (type === "mark") {
    if (value.includes("\n"))
      return { error: "请选择单行文字，跨行请用区域标注" };
    if (
      start >= 6 &&
      text.slice(start - 6, start) === "<mark>" &&
      text.slice(end, end + 7) === "</mark>"
    ) {
      start -= 6;
      end += 7;
    } else if (value.startsWith("<mark>") && value.endsWith("</mark>")) {
      value = value.slice(6, -7);
    } else if (
      start >= 2 &&
      text.slice(start - 2, start) === "==" &&
      text.slice(end, end + 2) === "=="
    ) {
      start -= 2;
      end += 2;
    } else if (/^==.+==$/.test(value)) {
      value = value.slice(2, -2);
    } else {
      value ||= "重点文字";
      if (value.includes("=")) {
        prefix = "<mark>";
        suffix = "</mark>";
      } else prefix = suffix = "==";
    }
  } else {
    if (end > start && text[end - 1] === "\n") end--;
    start = start === 0 ? 0 : text.lastIndexOf("\n", start - 1) + 1;
    const next = text.indexOf("\n", end);
    end = next < 0 ? text.length : next;
    value = text.slice(start, end);
    if (type === "tip") {
      if (/^> \[!TIP\]\n/.test(value)) {
        value = value.slice(9).replace(/^> ?/gm, "");
      } else {
        value = "> [!TIP]\n" + (value || "重点内容").replace(/^/gm, "> ");
      }
    } else {
      const fence = "~".repeat(
        Math.max(3, ...(value.match(/~+/g) || []).map((x) => x.length + 1)),
      );
      prefix = fence + language + "\n";
      suffix = "\n" + fence;
    }
  }
  const body = text.slice(0, start) + prefix + value + suffix + text.slice(end);
  if (body.length > MAX_BODY_LENGTH)
    return { error: "添加标记后超过 " + MAX_BODY_LENGTH + " 字符" };
  const from = start + prefix.length;
  return { body, start: from, end: from + value.length };
}
