import { createContext, useContext, useRef, useLayoutEffect } from "react";
import {
  FolderOpen,
  Folder,
  BookOpen,
  Coffee,
  CodeXml,
  Layers,
  Globe,
  Music,
  PenLine,
  FlaskConical,
  ChartColumn,
  Star,
  Brain,
  LayoutDashboard,
  LibraryBig,
  Bookmark,
  CalendarDays,
  MessageCircleMore,
} from "lucide-react";
import { paint } from "./art";
import { thumb } from "./thumbs";

export const Context = createContext(null);
export const useApp = () => useContext(Context);
export const pages = [
  "学习概览",
  "知识库",
  "我的收藏",
  "学习计划",
  "AI 问答",
  "复习中心",
];
export const glyph = [
  LayoutDashboard,
  LibraryBig,
  Bookmark,
  CalendarDays,
  MessageCircleMore,
  Brain,
];
export const colors = ["#865ef5", "#e18a36", "#18ac94", "#4d8ff0", "#ec739c"];
export function dateKey(d) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
}
export async function request(path, method = "GET", body, signal) {
  let r;
  try {
    r = await fetch("/api" + path, {
      method,
      signal,
      headers:
        body && !(body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {},
      body: body instanceof FormData ? body : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new Error("无法连接服务，请检查 Spring Boot 是否正在运行");
  }
  const data = await r.text();
  let value;
  try {
    value = data ? JSON.parse(data) : null;
  } catch {
    throw new Error("服务返回了无效响应");
  }
  if (!r.ok) throw new Error(value?.message || "操作失败，请重试");
  return value;
}
export function Art({ scene }) {
  const ref = useRef();
  useLayoutEffect(() => {
    if (typeof scene === "number") thumb(ref.current, scene);
    else paint(ref.current, scene);
  }, [scene]);
  const [w, h] = { banner: [380, 100], avatar: [21, 21], logo: [22, 22] }[
    scene
  ] || [64, 48];
  return <canvas width={w} height={h} aria-hidden="true" ref={ref} />;
}
export function IconButton({ icon: Icon, label, onClick, className = "" }) {
  return (
    <button
      type="button"
      className={"iconBtn " + className}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon />
    </button>
  );
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <FolderOpen />
      {children}
    </div>
  );
}
export const icons = {
  folder: [Folder, "文件夹"],
  book: [BookOpen, "书本"],
  brain: [Brain, "思维"],
  coffee: [Coffee, "咖啡"],
  code: [CodeXml, "编程"],
  layers: [Layers, "架构"],
  globe: [Globe, "世界"],
  music: [Music, "音乐"],
  pen: [PenLine, "写作"],
  flask: [FlaskConical, "科学"],
  chart: [ChartColumn, "图表"],
  star: [Star, "星标"],
};
export function TopicIcon({ topic }) {
  const Icon = icons[topic?.icon]?.[0] ?? Folder;
  return <Icon aria-hidden="true" style={{ color: topic?.color }} />;
}

export function Tag({ cat }) {
  const { topicMap } = useApp();
  const topic = topicMap[cat] ?? topicMap[4];
  return (
    <span className="tag" style={{ "--tag": topic.color }}>
      <TopicIcon topic={topic} />
      <span>{topic.name}</span>
    </span>
  );
}
