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
  colors,
  glyph,
  useApp,
} from "./common";
import { Dashboard, Feed, Planner } from "./Dashboard";
import { Dialogs } from "./Dialogs";
import "./ui.css";
import { ReviewCenter } from "./ReviewCenter";

function Shell() {
  const { db, filter, page, go, show, daily } = useApp();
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
        {db.profile.topics.map((x, i) => (
          <button
            key={i}
            className={"nav category " + (filter === i ? "chosen" : "")}
            onClick={() => go(1, i)}
          >
            <i className="tagdot" style={{ "--tag": colors[i] }} />
            {x}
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
      <div className="filters">
        {["如何排查接口超时？", "RAG 怎么做？", "线程池参数", "滑动窗口"].map(
          (q) => (
            <button key={q} disabled={waiting} onClick={() => ask(q)}>
              {q}
            </button>
          ),
        )}
      </div>
      <div ref={scroll} className="convo" aria-live="polite">
        {chat.length ? (
          chat.map((m, i) => {
            const d = db.docs.find((x) => x.id === m.ref);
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
          <Empty>试试上面的问题，或输入你想了解的知识点</Empty>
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
          name="question"
          maxLength={200}
          required
          aria-label="问题"
          placeholder="输入一个问题…"
        />
        <button disabled={waiting} className="primary">
          <SendHorizontal />
          提问
        </button>
      </form>
    </section>
  );
}
function App() {
  const [db, setDb] = useState(null),
    [error, setError] = useState(""),
    [page, setPage] = useState(0),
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
    setModal({ type, ...params });
  };
  const close = () => {
    setModal(null);
    setError("");
  };
  const go = (next, category = -1) => {
    close();
    setPage(next);
    setFilter(category);
    document.body.classList.remove("menu");
    window.scrollTo(0, 0);
  };
  function notify(text) {
    clearTimeout(timer.current);
    setToast(text);
    timer.current = setTimeout(() => setToast(""), 2500);
  }
  async function refresh() {
    const snapshot = await request("/workspace");
    setDb(snapshot);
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
        const result = await request(path, method, data);
        const match = path.match(/^\/documents\/(\d+)\/(notes|bookmark)$/);
        if (match) {
          setDb((current) => ({
            ...current,
            docs: current.docs.map((doc) =>
              doc.id === Number(match[1]) ? { ...doc, ...data } : doc,
            ),
          }));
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
    if (waiting || !text.trim()) return;
    setChat((c) => [...c, { mine: true, text }]);
    setWaiting(true);
    try {
      await request("/ask", "POST", { text });
      await refresh();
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
  const start = (t) =>
    show(t.doc ? "read" : "task", { task: t.id, doc: t.doc });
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
    topics = [...db.profile.topics, "其他资料"];
  return (
    <Context.Provider
      value={{
        db,
        topics,
        filter,
        setFilter,
        page,
        go,
        show,
        modal,
        close,
        daily,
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
