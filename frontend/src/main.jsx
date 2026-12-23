import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  PanelLeft,
  Plus,
  Settings,
  SlidersHorizontal,
  Bell,
  Search,
  Sparkles,
  SendHorizontal,
  BookOpen,
} from "lucide-react";
import {
  Context,
  request,
  Art,
  IconButton,
  dateKey,
  Empty,
  pages,
  TopicIcon,
  glyph,
  useApp,
} from "./common";
import { Dashboard, Feed, Planner } from "./Dashboard";
import { Dialogs } from "./Dialogs";
import "./ui.css";
import { ReviewCenter } from "./ReviewCenter";

function Shell() {
  const { db, filter, scope, page, go, show, daily, topicList, topicMap } =
    useApp();
  return (
    <>
      <div id="shade" onClick={() => document.body.classList.remove("menu")} />
      <aside>
        <div className="brand">
          <Art scene="logo" />
          知屿 <small>AI</small>
        </div>
        {pages.map((x, i) => {
          const Icon = glyph[i];
          return (
            <button
              key={i}
              className={"nav " + (page === i ? "chosen" : "")}
              onClick={() => go(i)}
            >
              <Icon />
              {x}
            </button>
          );
        })}
        <div className="sep" />
        <div className="smallTitle between">
          学习主题
          <IconButton
            icon={SlidersHorizontal}
            label="管理主题"
            onClick={() => show("topics")}
          />
        </div>
        {topicList
          .filter((t) => t.id !== 4 || db.stats.some((t) => t.cat === 4))
          .map(({ id: i, name: x }) => (
            <button
              key={i}
              className={"nav category " + (filter === i ? "chosen" : "")}
              onClick={() => go(1, i, page === 1 ? scope : "all")}
            >
              <TopicIcon topic={topicMap[i]} />
              <span title={x}>{x}</span>
            </button>
          ))}
        <div className="spacer" />
        <button className="nav" onClick={() => show("settings")}>
          <Settings />
          设置
        </button>
        <button className="profile" onClick={() => show("settings")}>
          <Art scene="avatar" />
          <span>
            <b>{db.profile.name}</b>
            <small>个人工作区</small>
          </span>
        </button>
      </aside>
      <main>
        <header>
          <IconButton
            label="切换侧栏"
            icon={PanelLeft}
            onClick={() =>
              document.body.classList.toggle(
                innerWidth <= 900 ? "menu" : "compact",
              )
            }
          />
          <h1>{pages[page]}</h1>
          <button
            className="search"
            aria-label="搜索资料"
            onClick={() => show("search")}
          >
            <Search />
            搜索知识库...<kbd>Ctrl K</kbd>
          </button>
          <IconButton
            label="学习提醒"
            icon={Bell}
            className={daily.some((t) => !t.completedOn) ? "dot" : ""}
            onClick={() => show("bell")}
          />
          <button className="primary" onClick={() => show("add")}>
            <Plus />
            添加资料
          </button>
        </header>
        <div id="stage">
          {page === 0 ? (
            <Dashboard />
          ) : page <= 2 ? (
            <Feed key={page} />
          ) : page === 3 ? (
            <Planner />
          ) : page === 4 ? (
            <Chat />
          ) : (
            <ReviewCenter />
          )}
        </div>
      </main>
    </>
  );
}
function Chat() {
  const { db, chat, ask, waiting, show } = useApp();
  const scroll = useRef();
  useEffect(() => {
    scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [chat, waiting]);
  return (
    <section className="panel chat">
      <div className="between">
        <h2>
          <Sparkles />
          向知识库提问
        </h2>
        {chat.length > 0 && (
          <button
            className="small"
            disabled={waiting}
            onClick={() => show("clearHistory")}
          >
            清空记录
          </button>
        )}
      </div>
      <p className="hint pad">
        {db.aiEnabled
          ? "将问题和命中资料片段发送给已配置的模型。请勿输入敏感信息。"
          : "当前使用本地关键词检索，显示资料或笔记原文。未配置大模型。"}
      </p>
      {db.total > 0 && (
        <div className="filters">
          {db.suggestions.map((d) => (
            <button key={d.id} disabled={waiting} onClick={() => ask(d.title)}>
              {d.title}
            </button>
          ))}
        </div>
      )}
      <div ref={scroll} className="convo" aria-live="polite">
        {chat.length ? (
          chat.map((m, i) => {
            const d = db.references.find((x) => x.id === m.ref);
            return (
              <div key={i} className={"bubble " + (m.mine ? "me" : "")}>
                {m.source && <div className="muted">{m.source}</div>}
                {m.text}
                {d && (
                  <div style={{ marginTop: 10 }}>
                    <button
                      className="plain"
                      onClick={() => show("read", { doc: d.id })}
                    >
                      <BookOpen />
                      {d.title}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <Empty>
            {db.total
              ? "输入资料标题或笔记中的关键词，查找相关内容"
              : "知识库还是空的，添加资料后就能检索正文和笔记"}
          </Empty>
        )}
        {waiting && <div className="hint">正在查询…</div>}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget;
          ask(f.question.value);
          f.reset();
        }}
      >
        <input
          id="question"
          disabled={!db.total}
          name="question"
          maxLength={200}
          required
          aria-label="问题"
          placeholder="输入一个问题…"
        />
        <button disabled={waiting || !db.total} className="primary">
          <SendHorizontal />
          提问
        </button>
      </form>
    </section>
  );
}
function App() {
  const [reviewDoc, setReviewDoc] = useState(null);
  const [db, setDb] = useState(null),
    [error, setError] = useState(""),
    [planDate, setPlanDate] = useState(""),
    [page, setPage] = useState(0),
    [scope, setScope] = useState("all"),
    [filter, setFilter] = useState(-1);
  const [modal, setModal] = useState(null),
    [today, setToday] = useState(dateKey(new Date())),
    [toast, setToast] = useState("");
  const [chat, setChat] = useState([]),
    [waiting, setWaiting] = useState(false);
  const timer = useRef(),
    queue = useRef(Promise.resolve());
  const show = (type, params = {}) => {
    setError("");
    setModal((prev) => ({
      type,
      ...params,
      detail:
        params.detail ??
        (params.doc && prev?.doc === params.doc ? prev.detail : undefined),
    }));
  };
  useEffect(() => {
    if (modal?.type !== "read" || modal.detail) return;
    const controller = new AbortController();
    request("/documents/" + modal.doc, "GET", undefined, controller.signal)
      .then((detail) => {
        if (!controller.signal.aborted) setModal({ ...modal, detail });
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setModal(null);
          setError(e.message);
        }
      });
    return () => controller.abort();
  }, [modal]);
  const close = () => {
    setModal(null);
    setError("");
  };
  const go = (next, category = -1, libraryScope = "all") => {
    close();
    setPage(next);
    setPlanDate("");
    setScope(libraryScope);
    setReviewDoc(next === 5 && category > 0 ? category : null);
    setFilter(next === 5 ? -1 : category);
    document.body.classList.remove("menu");
    window.scrollTo(0, 0);
  };
  function notify(text) {
    clearTimeout(timer.current);
    setToast(text);
    timer.current = setTimeout(() => setToast(""), 2500);
  }
  async function refresh() {
    const snapshot = await request("/workspace/overview");
    if (!Array.isArray(snapshot.topics))
      throw new Error("未获取到主题列表，请检查知屿后端版本。");
    setDb({
      ...snapshot,
      total: snapshot.stats.reduce((n, t) => n + t.count, 0),
    });
    setFilter((id) => (snapshot.topics.some((t) => t.id === id) ? id : -1));
    setChat(
      snapshot.history
        .slice()
        .reverse()
        .flatMap((item) => [{ mine: true, text: item.question }, item]),
    );
  }
  function mutate(path, method, data, success) {
    // 顺序提交，避免较早的响应覆盖新修改。
    const operation = queue.current
      .then(async () => {
        setError("");
        const body = typeof data === "function" ? data() : data;
        const result = await request(path, method, body);
        const match = path.match(/^\/documents\/(\d+)\/(notes|bookmark)$/);
        if (match) {
          const patch = result ?? body;
          setModal((current) =>
            current?.detail?.id === Number(match[1])
              ? { ...current, detail: { ...current.detail, ...patch } }
              : current,
          );
          if (match[2] === "bookmark") await refresh();
          else if (
            Boolean(modal?.detail?.notes?.trim()) !==
            Boolean(patch.notes?.trim())
          )
            await refresh().catch((e) =>
              notify("笔记已保存，统计刷新失败：" + e.message),
            );
        } else {
          await refresh();
        }
        success?.(result);
        return true;
      })
      .catch((e) => {
        setError(e.message);
        return false;
      });
    queue.current = operation;
    return operation;
  }
  useEffect(() => {
    refresh().catch((e) => setError(e.message));
    const interval = setInterval(() => setToday(dateKey(new Date())), 30000);
    function key(e) {
      if (e.key === "Escape") document.body.classList.remove("menu");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!document.querySelector("dialog[open]")) show("search");
      }
    }
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(interval);
      window.removeEventListener("keydown", key);
    };
  }, []);
  async function ask(text) {
    if (waiting || !text.trim() || !db.total) return;
    setChat((c) => [...c, { mine: true, text }]);
    setWaiting(true);
    try {
      await request("/ask", "POST", { text });
      const synced = queue.current.then(refresh);
      queue.current = synced.catch(() => false);
      await synced;
    } catch (e) {
      setChat((c) => [...c, { text: e.message }]);
    } finally {
      setWaiting(false);
    }
  }
  if (!db)
    return (
      <div className="empty">
        {error || "正在载入知屿…"}
        {error && (
          <p>
            <button className="plain" onClick={() => location.reload()}>
              重新连接
            </button>
          </p>
        )}
      </div>
    );
  const start = (t) => show("taskDetail", { task: t.id });
  const toggle = (t) =>
    mutate(
      "/tasks/" + t.id + "/completion",
      "PUT",
      { done: !t.completedOn },
      () => {
        close();
        notify(t.completedOn ? "已撤销完成" : "已完成学习任务");
      },
    );
  const star = (d) =>
    mutate("/documents/" + d.id + "/bookmark", "PUT", { saved: !d.saved }, () =>
      notify(d.saved ? "已取消收藏" : "已加入我的收藏"),
    );
  const daily = db.tasks.filter((t) => t.date === today),
    topicList = db.topics,
    topicMap = Object.fromEntries(topicList.map((t) => [t.id, t]));
  return (
    <Context.Provider
      value={{
        db,
        topicList,
        reviewDoc,
        setReviewDoc,
        topicMap,
        scope,
        filter,
        setFilter,
        page,
        go,
        show,
        modal,
        close,
        daily,
        planDate,
        setPlanDate,
        today,
        start,
        toggle,
        star,
        error,
        mutate,
        chat,
        waiting,
        ask,
        notify,
      }}
    >
      <Shell />
      {modal && <Dialogs key={modal.type + ":" + modal.doc} />}
      <div
        id="toast"
        role="status"
        style={{ opacity: toast || (error && !modal) ? 1 : 0 }}
      >
        {error && !modal ? error : toast}
      </div>
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")).render(<App />);
