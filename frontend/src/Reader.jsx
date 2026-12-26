import { Chat } from "./Chat";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Bookmark,
  Check,
  ChevronRight,
  Clock3,
  ExternalLink,
  Lightbulb,
  List,
  Maximize2,
  Minimize2,
  Minus,
  NotebookPen,
  PencilLine,
  Plus,
  RotateCcw,
  Trash2,
  Type,
  X,
  Brain,
} from "lucide-react";
import { useApp, Tag, IconButton } from "./common";
import { parseReading, positionKey } from "./reading.mjs";
import "./reader.css";
import { inline, TextBlocks } from "./ReadingBlocks";

function readLocal(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function saveLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 隐私模式下仍可阅读 */
  }
}
const settingsKey = "zhiyu.reader.settings";
function preferences() {
  const saved = readLocal(settingsKey);
  return {
    size: [16, 17, 18, 19, 20, 21, 22, 23, 24].includes(saved?.size)
      ? saved.size
      : innerWidth < 600
        ? 17
        : 18,
    spacing: [1.65, 1.95, 2.25].includes(saved?.spacing) ? saved.spacing : 1.95,
    theme: ["light", "paper", "night"].includes(saved?.theme)
      ? saved.theme
      : "light",
  };
}

// 记录当前段落及段内比例，换字号、收起侧栏后也能停在原文附近。
function useReadingPosition(key, outline, layout) {
  const scroll = useRef(null),
    body = useRef(null);
  const [progress, setProgress] = useState(0);
  const [active, setActive] = useState(-1);
  const anchor = useRef(null);
  const positions = useRef([]);
  const trackNow = useRef(null);
  useLayoutEffect(() => {
    const pane = scroll.current;
    let timer;
    function store() {
      if (anchor.current) saveLocal(key, anchor.current);
    }
    function track() {
      const y = pane.scrollTop;
      const max = pane.scrollHeight - pane.clientHeight;
      const end = max > 0 && y >= max - 1;
      const percent =
        max > 0 ? Math.max(0, Math.min(100, Math.round((y * 100) / max))) : 100;
      setProgress(percent);
      const tops = positions.current;
      let left = 0,
        right = tops.length;
      while (left < right) {
        const mid = (left + right) >> 1;
        if (tops[mid] <= y + 24) left = mid + 1;
        else right = mid;
      }
      const index = left - 1;
      const from = tops[index] ?? 0,
        to = tops[index + 1] ?? pane.scrollHeight;
      anchor.current = {
        index,
        part: (y - from) / Math.max(1, to - from),
        end,
      };
      const current = outline.findLastIndex(
        (item) =>
          tops[item.index] <= y + Math.min(140, pane.clientHeight * 0.28),
      );
      setActive(
        end
          ? outline.length - 1
          : current < 0 && outline[0]?.index === 0
            ? 0
            : current,
      );
      clearTimeout(timer);
      timer = setTimeout(store, 200);
    }
    function measure() {
      const old = anchor.current ?? readLocal(key);
      const tops = Array.from(body.current.children, (el) => el.offsetTop);
      positions.current = tops;
      if (old && Number.isFinite(old.part) && Number.isInteger(old.index)) {
        const from = tops[old.index] ?? 0,
          to = tops[old.index + 1] ?? pane.scrollHeight;
        pane.scrollTop = old.end
          ? pane.scrollHeight
          : from + old.part * (to - from);
      }
      track();
    }
    trackNow.current = track;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(body.current);
    observer.observe(pane);
    pane.addEventListener("scroll", track);
    window.addEventListener("pagehide", store);
    return () => {
      observer.disconnect();
      pane.removeEventListener("scroll", track);
      window.removeEventListener("pagehide", store);
      clearTimeout(timer);
      store();
    };
  }, [key, outline, layout]);
  function jump(index) {
    const top = index === -1 ? 0 : positions.current[index] - 20;
    scroll.current.scrollTo({ top, behavior: "instant" });
    trackNow.current?.();
    scroll.current.focus({ preventScroll: true });
  }
  return { scroll, body, progress, active, jump };
}

function Settings({ prefs, change }) {
  return (
    <section className="read-settings" aria-label="阅读排版">
      <div>
        <b>字号</b>
        <div className="read-choice">
          <button
            aria-label="减小字号"
            disabled={prefs.size <= 16}
            onClick={() => change({ size: prefs.size - 1 })}
          >
            <Minus />
          </button>
          <span>{prefs.size} px</span>
          <button
            aria-label="增大字号"
            disabled={prefs.size >= 24}
            onClick={() => change({ size: prefs.size + 1 })}
          >
            <Plus />
          </button>
        </div>
      </div>
      <div>
        <b>行距</b>
        <div className="read-choice">
          {[1.65, 1.95, 2.25].map((n, i) => (
            <button
              key={n}
              aria-pressed={prefs.spacing === n}
              onClick={() => change({ spacing: n })}
            >
              {["紧凑", "适中", "宽松"][i]}
            </button>
          ))}
        </div>
      </div>
      <div>
        <b>背景</b>
        <div className="read-choice">
          {["light", "paper", "night"].map((n, i) => (
            <button
              key={n}
              aria-pressed={prefs.theme === n}
              onClick={() => change({ theme: n })}
            >
              {["明亮", "纸张", "夜间"][i]}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Reader({ doc: d, task: t, openNotes = false, citation }) {
  const { mutate, show, star, toggle, daily, db, go, close, error } = useApp();
  const target = t || daily.find((x) => x.doc === d.id);
  const reviewed = db.reviews.some((r) => r.doc === d.id);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiSelection, setAiSelection] = useState("");
  const [excerpt, setExcerpt] = useState("");
  useEffect(() => {
    function capture() {
      const selection = window.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) return;
      if (
        body.current?.contains(selection.getRangeAt(0).commonAncestorContainer)
      )
        setExcerpt(selection.toString().trim());
    }
    document.addEventListener("selectionchange", capture);
    return () => document.removeEventListener("selectionchange", capture);
  }, []);
  function makeCard(quote = "") {
    if (
      quote.length > 8000 &&
      !window.confirm("选中内容超过 8000 字符，仅摘录前 8000 字，继续吗？")
    )
      return;
    leave(() =>
      show("review", {
        doc: d.id,
        detail: d,
        task: t?.id,
        excerpt: quote.slice(0, 8000),
      }),
    );
  }
  const text = d.body || d.desc;
  const { outline, blocks } = useMemo(() => parseReading(text), [text]);
  const firstLevel = useMemo(
    () => outline.reduce((n, item) => Math.min(n, item.level), 6),
    [outline],
  );
  const key = useMemo(() => positionKey(d.id, text), [d.id, text]);
  const words = useMemo(() => text.replace(/\s/g, "").length, [text]);
  const dialog = useRef(null),
    format = useRef(null),
    contents = useRef(null);
  const [narrow, setNarrow] = useState(() => innerWidth < 1060);
  const defaultSide = !narrow && outline.length ? "toc" : null;
  const [side, setSide] = useState(openNotes ? "notes" : defaultSide);
  const returnToContents = useRef(openNotes && defaultSide === "toc");
  const [focus, setFocus] = useState(false);
  const [formatting, setFormatting] = useState(false);
  const [prefs, setPrefs] = useState(preferences);
  const panel = focus ? null : side;
  const change = (patch) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveLocal(settingsKey, next);
  };
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    el.querySelector(".read-scroll").focus({ preventScroll: true });
    const media = matchMedia("(max-width: 1059px)");
    function resize() {
      setNarrow(media.matches);
      setSide((current) =>
        current === "notes" || current === "ai"
          ? current
          : media.matches || !outline.length
            ? null
            : "toc",
      );
    }
    media.addEventListener("change", resize);
    return () => {
      media.removeEventListener("change", resize);
      el.close();
    };
  }, [outline]);
  const { scroll, body, progress, active, jump } = useReadingPosition(
    key,
    outline,
    [prefs.size, prefs.spacing, narrow ? null : panel, narrow, focus].join("/"),
  );
  useEffect(() => {
    contents.current
      ?.querySelector('[aria-current="location"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [active, panel]);
  function switchPanel(name) {
    if (name === "notes" && panel !== "notes")
      returnToContents.current = panel === "toc" && !narrow;
    const previous =
      name === "notes" && returnToContents.current && !narrow ? "toc" : null;
    setSide(panel === name ? previous : name);
    setFocus(false);
    setFormatting(false);
  }
  const [status, setStatus] = useState("自动保存到数据库");
  const version = useRef(0),
    revision = useRef(d.noteVersion);
  const pending = useRef(null),
    timer = useRef(),
    saving = useRef(Promise.resolve(true));
  const dirty = useRef(false);
  function flush() {
    clearTimeout(timer.current);
    if (pending.current === null) return saving.current;
    const notes = pending.current,
      current = version.current;
    pending.current = null;
    saving.current = mutate(
      "/documents/" + d.id + "/notes",
      "PUT",
      () => ({ notes, noteVersion: revision.current }),
      (saved) => {
        revision.current = saved.noteVersion;
      },
    ).then((ok) => {
      if (version.current === current) {
        dirty.current = !ok;
        if (!ok) {
          pending.current = notes;
          setFocus(false);
          setSide("notes");
        }
        setStatus(ok ? "已保存到数据库" : "未能保存，请保留草稿");
      }
      return ok;
    });
    return saving.current;
  }
  function note(text) {
    version.current++;
    dirty.current = true;
    setStatus("正在保存…");
    pending.current = text;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 350);
  }
  useEffect(() => {
    const warn = (event) => {
      if (dirty.current) {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      clearTimeout(timer.current);
    };
  }, []);
  async function leave(action) {
    if (dirty.current) {
      const ok = await flush();
      if (
        !ok &&
        !window.confirm("笔记还未保存，离开会丢失当前草稿。确认离开？")
      )
        return;
      if (ok && dirty.current) return;
    }
    action();
  }

  function askAI(quote = "") {
    if (quote.length > 3000) {
      window.alert("请选择不超过 3000 字的内容");
      return;
    }
    setAiSelection(quote);
    setExcerpt("");
    window.getSelection()?.removeAllRanges();
    setAiOpen(true);
    setSide("ai");
  }
  function locate(ref) {
    if (!ref?.excerpt) return;
    if (ref.kind === "NOTES") {
      setSide("notes");
      const box = dialog.current.querySelector("#notes");
      const at = box.value.indexOf(ref.excerpt);
      if (at < 0) {
        setStatus("原笔记已修改，未找到原文");
        return;
      }
      requestAnimationFrame(() => {
        box.focus();
        box.setSelectionRange(at, at + ref.excerpt.length);
      });
      return;
    }
    if (narrow) setSide(null);
    requestAnimationFrame(() => {
      const clean = (x) => x.replace(/[\s*#_~|>=\x60]+/g, "");
      const sample = clean(ref.excerpt).slice(0, 40);
      const node = [...body.current.children].find((n) => {
        const value = clean(n.textContent);
        return (
          value &&
          sample &&
          (value.includes(sample) || sample.startsWith(value))
        );
      });
      if (node) {
        node.scrollIntoView({ block: "center" });
        node.animate(
          [
            { backgroundColor: "#fed87888" },
            { backgroundColor: "transparent" },
          ],
          { duration: 3000 },
        );
      } else window.alert("资料内容可能已变化，未定位到该片段。");
    });
  }
  useEffect(() => {
    if (citation) locate(citation);
  }, [citation]);
  function appendAnswer(content) {
    const box = dialog.current.querySelector("#notes");
    box.value = content;
    note(content);
    setSide("notes");
  }
  const back = () => (t ? show("taskDetail", { task: t.id }) : close());
  function escape(e) {
    e.preventDefault();
    if (formatting) setFormatting(false);
    else if (narrow && panel) setSide(null);
    else if (focus) setFocus(false);
    else leave(back);
  }
  return (
    <dialog
      ref={dialog}
      className="reader"
      data-theme={prefs.theme}
      data-focus={focus}
      aria-labelledby="reader-title"
      onCancel={escape}
      onPointerDown={(e) => {
        if (!format.current?.contains(e.target)) setFormatting(false);
      }}
      style={{
        "--read-size": prefs.size + "px",
        "--read-spacing": prefs.spacing,
      }}
    >
      <div className="read-toolbar">
        <button
          className="read-back"
          aria-label="返回"
          title="返回"
          onClick={() => leave(back)}
        >
          <ArrowLeft />
          <span>返回</span>
        </button>
        {!focus && outline.length > 0 && (
          <button
            aria-label="目录"
            title="目录"
            aria-expanded={panel === "toc"}
            onClick={() => switchPanel("toc")}
          >
            <List />
            <span>目录</span>
          </button>
        )}
        <span className="read-percent">{progress}%</span>
        <div className="read-spacer">
          {!focus && <span title={d.title}>{d.title}</span>}
        </div>
        <div ref={format}>
          <button
            title="阅读排版"
            aria-label="阅读排版"
            aria-expanded={formatting}
            onClick={() => setFormatting(!formatting)}
          >
            <Type />
            <span>排版</span>
          </button>
          {formatting && <Settings prefs={prefs} change={change} />}
        </div>
        <button
          title={focus ? "退出专注" : "专注阅读"}
          aria-label={focus ? "退出专注" : "专注阅读"}
          onClick={() => setFocus(!focus)}
        >
          {focus ? <Minimize2 /> : <Maximize2 />}
          <span>{focus ? "退出专注" : "专注"}</span>
        </button>
        {!focus && (
          <>
            <button
              title="学习笔记"
              aria-label="学习笔记"
              aria-expanded={panel === "notes"}
              onClick={() => switchPanel("notes")}
            >
              <NotebookPen />
              <span>笔记</span>
            </button>
            <i />
            <button
              className={"outline" + (d.saved ? " saved" : "")}
              title={d.saved ? "取消收藏" : "收藏"}
              aria-label={d.saved ? "取消收藏" : "收藏"}
              onClick={() => star(d)}
            >
              <Bookmark />
            </button>
            <button
              className="primary"
              aria-label={
                target
                  ? target.completedOn
                    ? "撤销完成"
                    : "完成学习"
                  : "加入计划"
              }
              onClick={() =>
                leave(() =>
                  target ? toggle(target) : show("task", { doc: d.id }),
                )
              }
            >
              {target ? (
                target.completedOn ? (
                  <RotateCcw />
                ) : (
                  <Check />
                )
              ) : (
                <Plus />
              )}
              <span>
                {target
                  ? target.completedOn
                    ? "撤销完成"
                    : "完成学习"
                  : "加入计划"}
              </span>
            </button>
          </>
        )}
        <div className="read-progress">
          <div style={{ width: progress + "%" }} />
        </div>
      </div>
      {!focus && excerpt && (
        <div className="quote-actions">
          <button onClick={() => askAI(excerpt)}>选段问 AI</button>
          <button onClick={() => makeCard(excerpt)}>
            <Brain />
            摘录并加入复习
          </button>
          <IconButton
            icon={X}
            label="取消摘录"
            onClick={() => {
              window.getSelection()?.removeAllRanges();
              setExcerpt("");
            }}
          />
        </div>
      )}
      <div className="read-layout">
        {narrow && panel && (
          <button
            className="read-shade"
            aria-label="收起侧栏"
            onClick={() => setSide(null)}
          />
        )}
        {panel === "toc" && (
          <nav className="read-sidebar read-toc" aria-label="文章目录">
            <div className="read-side-head">
              <BookOpen />
              <button
                className="read-root"
                title={d.title}
                onClick={() => {
                  jump(-1);
                  if (narrow) setSide(null);
                }}
              >
                {d.title}
              </button>
              <IconButton
                label="收起目录"
                icon={X}
                onClick={() => setSide(null)}
              />
            </div>
            <div ref={contents} className="read-outline">
              {outline.map(({ index, title, level }, i) => (
                <button
                  key={index}
                  title={title}
                  style={{ "--depth": Math.min(4, level - firstLevel) }}
                  aria-current={active === i ? "location" : undefined}
                  onClick={() => {
                    jump(index);
                    if (narrow) setSide(null);
                  }}
                >
                  {inline(title)}
                </button>
              ))}
            </div>
            <button
              className="read-top"
              onClick={() => {
                jump(-1);
                if (narrow) setSide(null);
              }}
            >
              <ArrowUp />
              回到顶部
            </button>
          </nav>
        )}
        <div
          className="read-scroll"
          ref={scroll}
          tabIndex={0}
          aria-label="正文"
          role="region"
          inert={narrow && Boolean(panel)}
        >
          <article className="read-page">
            <h1 id="reader-title">{d.title}</h1>
            <div className="read-info">
              <Tag cat={d.cat} />
              <span>{words.toLocaleString("zh-CN")} 字</span>
              <span>
                <Clock3 />约 {d.min} 分钟
              </span>
              {d.url && (
                <a href={d.url} target="_blank" rel="noreferrer">
                  <ExternalLink />
                  原文
                </a>
              )}
              {!focus && (
                <div className="read-tools">
                  <button
                    onClick={() => leave(() => show("editDoc", { doc: d.id }))}
                  >
                    <PencilLine />
                    编辑资料
                  </button>
                  <button onClick={() => askAI()}>问 AI</button>
                  <button onClick={() => makeCard()}>
                    <Brain />
                    制作复习卡
                  </button>
                  {reviewed && (
                    <button onClick={() => leave(() => go(5, d.id, "all"))}>
                      前往复习中心
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="read-prose" ref={body}>
              <TextBlocks blocks={blocks} />
            </div>
            {!focus && (
              <div className="read-end">
                <div>
                  <Lightbulb />
                  学习建议 · {d.score}% 匹配
                </div>
                <p>{d.tip}</p>
                <button onClick={() => switchPanel("notes")}>
                  <NotebookPen />
                  {panel === "notes" ? "收起笔记" : "写学习笔记"}
                  <ChevronRight />
                </button>
                <button
                  className="read-delete"
                  onClick={() => leave(() => show("delDoc", { doc: d.id }))}
                >
                  <Trash2 />
                  删除资料
                </button>
              </div>
            )}
          </article>
        </div>
        {aiOpen && (
          <section hidden={panel !== "ai"} className="read-sidebar reader-ai">
            <Chat
              reader={{
                doc: d,
                selection: aiSelection,
                clear: () => setAiSelection(""),
                leave,
                append: appendAnswer,
                currentNote: () => dialog.current.querySelector("#notes").value,
                locate,
                close: () => setSide(null),
              }}
            />
          </section>
        )}
        <section
          className="read-sidebar read-notes"
          hidden={panel !== "notes"}
          aria-label="笔记面板"
        >
          <div className="read-side-head">
            <NotebookPen />
            学习笔记
            <IconButton
              label="收起笔记"
              icon={X}
              onClick={() => switchPanel("notes")}
            />
          </div>
          <textarea
            id="notes"
            aria-label="学习笔记"
            maxLength={8000}
            defaultValue={d.notes}
            onChange={(e) => note(e.target.value)}
            onBlur={flush}
            placeholder="写下收获或疑问…"
          />
          <div role="status">
            {status}
            {status.startsWith("未能") && (
              <button onClick={flush}>重试保存</button>
            )}
          </div>
          {error && panel === "notes" && <p role="alert">{error}</p>}
        </section>
        {error && panel !== "notes" && <p role="alert">{error}</p>}
      </div>
    </dialog>
  );
}
