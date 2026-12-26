import { useState, useEffect, useRef } from "react";
import {
  MessagesSquare,
  Plus,
  SendHorizontal,
  Square,
  BookOpen,
  History,
  X,
  Sparkles,
} from "lucide-react";
import { useApp, request } from "./common";
import { MaterialPicker } from "./Dialogs";
import { TextBlocks } from "./ReadingBlocks";
import { parseReading } from "./reading.mjs";
import "./chat.css";

const api = "/chat/sessions";
const labels = {
  ALL: "全部知识库",
  GENERAL: "普通问答",
  DOC: "指定资料",
  TOPIC: "指定主题",
};
const fresh = (doc) => ({
  scope: doc ? "DOC" : "ALL",
  doc: doc?.id,
  docTitle: doc?.title,
  notes: false,
});
async function stream(id, payload, onEvent) {
  const r = await fetch("/api" + api + "/" + id + "/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw Error((await r.json()).message || "无法提交问题");
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) throw Error("连接中断，请刷新会话");
    const lines = (rest + value).split(/\r?\n/);
    rest = lines.pop();
    for (const line of lines)
      if (line.startsWith("data:")) {
        const event = JSON.parse(line.slice(5));
        if (event.type === "done") return;
        if (event.type === "failed") throw Error(event.data);
        onEvent(event);
      }
  }
}
function Append({ answer, doc, onClose, reader }) {
  const { mutate, notify } = useApp();
  const [target, setTarget] = useState(null),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  async function choose(d) {
    try {
      const data = await request("/documents/" + d.id);
      setTarget(data);
      setText([data.notes, answer].filter(Boolean).join("\n\n"));
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    if (reader) {
      setTarget(reader.doc);
      setText([reader.currentNote(), answer].filter(Boolean).join("\n\n"));
    } else if (doc) choose(doc);
  }, []);
  async function save() {
    if (reader) {
      reader.append(text);
      onClose();
      return;
    }
    setSaving(true);
    const ok = await mutate("/documents/" + target.id + "/notes", "PUT", {
      notes: text,
      noteVersion: target.noteVersion,
    });
    setSaving(false);
    if (ok) {
      notify("已保存笔记");
      onClose();
    } else setError("未保存，请保留草稿并核对最新版本。");
  }
  return (
    <div className="ai-append">
      <b>追加到笔记</b> <button onClick={onClose}>取消</button>
      {target ? (
        <>
          <p>
            {target.title}{" "}
            {!reader && (
              <button onClick={() => setTarget(null)}>更换资料</button>
            )}
          </p>
          <textarea
            aria-label="笔记预览"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <small>{text.length} / 8000</small>{" "}
          <button
            className="primary"
            disabled={saving || !text.trim() || text.length > 8000}
            onClick={save}
          >
            确认保存
          </button>
        </>
      ) : (
        <MaterialPicker select={choose} />
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
function Reply({ m, question, retry, busy, reader, archived }) {
  const { show, notify } = useApp();
  const [append, setAppend] = useState(false);
  const refs = m.refs || [],
    doc = refs.find((x) => x.document_id);
  const pending = m.status === "RUNNING";
  const q = question?.content || "";
  function card() {
    const action = () =>
      show("review", {
        answer: m.content,
        seed: { title: q, doc: doc?.document_id, docTitle: doc?.title },
      });
    if (reader) reader.leave(action);
    else action();
  }
  function locate(r) {
    if (reader?.doc.id === r.document_id) return reader.locate(r);
    const open = () =>
      show("read", {
        doc: r.document_id,
        citation: r,
        openNotes: r.kind === "NOTES",
      });
    if (reader) reader.leave(open);
    else open();
  }
  return (
    <article className="ai-reply">
      <small>
        <Sparkles size={15} />
        {m.scope && (
          <span className="ai-mode">
            {labels[m.scope]}
            {m.scope_title ? " · " + m.scope_title : ""}
            {m.include_notes ? " · 含笔记" : ""}
          </span>
        )}
        {m.source === "普通问答" || m.source === "知识库回答"
          ? ""
          : m.source || "正在回答…"}{" "}
        {m.model && m.model}
      </small>
      {m.content && (
        <div className="read-prose">
          <TextBlocks
            blocks={parseReading(m.content).blocks}
            sources={refs}
            locate={locate}
          />
        </div>
      )}
      {refs.length > 0 && (
        <div className="ai-refs">
          <small>相关资料</small>
          {refs.map((r) => (
            <button
              key={r.id}
              disabled={!r.document_id}
              title={r.excerpt}
              onClick={() => locate(r)}
            >
              <BookOpen size={14} /> [{r.ordinal}] {r.title}
              {r.kind === "NOTES" ? " · 笔记" : ""}
              {!r.document_id ? "（已删除）" : ""}
            </button>
          ))}
        </div>
      )}
      {!pending && !archived && (
        <div className="ai-actions">
          {m.content && (
            <button
              onClick={() =>
                navigator.clipboard.writeText(m.content).then(
                  () => notify("已复制"),
                  () => notify("请手动复制"),
                )
              }
            >
              复制
            </button>
          )}
          {question && (
            <button disabled={busy} onClick={() => retry(question)}>
              重新生成
            </button>
          )}
          {m.status === "DONE" && m.source !== "未找到依据" && (
            <>
              <button onClick={() => setAppend(!append)}>保存笔记</button>
              <button onClick={card}>加入复习</button>
            </>
          )}
        </div>
      )}
      {append && (
        <Append
          reader={reader}
          answer={m.content}
          doc={doc && { id: doc.document_id }}
          onClose={() => setAppend(false)}
        />
      )}
    </article>
  );
}
export function Chat({ reader }) {
  const { db, topicList, notify } = useApp();
  const [sessions, setSessions] = useState([]),
    [active, setActive] = useState(null),
    [cfg, setCfg] = useState(fresh(reader?.doc)),
    [model, setModel] = useState({}),
    [search, setSearch] = useState(""),
    [archive, setArchive] = useState(false),
    [drawer, setDrawer] = useState(false),
    [rows, setRows] = useState([]),
    [more, setMore] = useState(false),
    [text, setText] = useState(""),
    [run, setRun] = useState(null),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false),
    [pending, setPending] = useState(false);
  const log = useRef(null),
    generation = useRef(0),
    lock = useRef(false);
  const disabled =
    !!run || pending || !ready || rows.at(-1)?.status === "RUNNING";
  const general = cfg.scope === "GENERAL",
    archived = active?.archived;
  const scopeInvalid =
    (cfg.scope === "DOC" && !cfg.doc) ||
    (cfg.scope === "TOPIC" && cfg.topic == null);
  const blocked =
    scopeInvalid || (!general && !db.total) || (general && !model.enabled);
  const quote = reader && cfg.doc === reader.doc.id ? reader.selection : "";
  useEffect(() => {
    if (reader?.selection)
      setCfg((old) => (old.doc === reader.doc.id ? old : fresh(reader.doc)));
  }, [reader?.selection, reader?.doc.id]);
  function changeScope(scope) {
    reader?.clear();
    setCfg(
      scope === "DOC" && reader ? fresh(reader.doc) : { scope, notes: false },
    );
  }
  const path = (id) => api + "/" + id + "/messages";
  async function load(s) {
    const gen = ++generation.current;
    setError("");
    setDrawer(false);
    setText("");
    setRows([]);
    setMore(false);
    setActive(s);
    setCfg(
      s
        ? {
            scope: s.scope,
            doc: s.document_id,
            topic: s.topic_id,
            notes: s.include_notes,
            docTitle: s.doc_title,
          }
        : fresh(reader?.doc),
    );
    if (!s) {
      setPending(false);
      return;
    }
    setPending(true);
    try {
      const data = await request(path(s.id));
      if (gen === generation.current) {
        setRows(data);
        setMore(data.length === 40);
        requestAnimationFrame(() => {
          if (log.current) log.current.scrollTop = log.current.scrollHeight;
        });
      }
    } catch (e) {
      setError(e.message);
    } finally {
      if (gen === generation.current) setPending(false);
    }
  }
  async function reload() {
    const [list, caps] = await Promise.all([
      request(api),
      request("/chat/capabilities"),
    ]);
    setSessions(list);
    setModel(caps);
    return list;
  }
  useEffect(() => {
    reload()
      .then((list) => {
        if (!reader) load(list.find((s) => !s.archived) || null);
        setReady(true);
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (log.current && !more) log.current.scrollTop = log.current.scrollHeight;
  }, [rows, more]);
  useEffect(() => {
    if (run || !active || rows.at(-1)?.status !== "RUNNING") return;
    const timer = setTimeout(() => load(active), 1800);
    return () => clearTimeout(timer);
  }, [rows, run, active]);
  async function older() {
    const el = log.current,
      old = el.scrollHeight;
    setPending(true);
    try {
      const data = await request(path(active.id) + "?before=" + rows[0].seq);
      setRows((r) => [...data, ...r]);
      setMore(data.length === 40);
      requestAnimationFrame(() => (el.scrollTop = el.scrollHeight - old));
    } catch (e) {
      setError(e.message);
    } finally {
      setPending(false);
    }
  }
  async function change(patch) {
    try {
      await request(api + "/" + active.id, "PATCH", patch);
      const list = await reload();
      if ("archived" in patch) load(null);
      else setActive(list.find((x) => x.id === active.id));
    } catch (e) {
      setError(e.message);
    }
  }
  async function send(retry) {
    const question = retry?.content || text.trim();
    if (disabled || !question || lock.current || blocked) return;
    lock.current = true;
    const requestId = crypto.randomUUID();
    let id = active?.id;
    setError("");
    setRun({ requestId });
    setMore(false);
    const selection = retry ? "" : quote || "";
    const range = {
      scope: cfg.scope,
      notes: cfg.notes,
      doc: cfg.doc,
      topic: cfg.topic,
    };
    const pendingReply = {
      status: "RUNNING",
      content: "",
      scope: cfg.scope,
      scope_title:
        cfg.docTitle || topicList.find((t) => t.id === cfg.topic)?.name,
      include_notes: cfg.notes,
    };
    try {
      if (!id) {
        const setup = {
          title: Array.from(question).slice(0, 50).join(""),
          ...range,
        };
        id = await request(api, "POST", setup);
        setActive({ id, ...setup });
      }
      setRows((r) => [
        ...r,
        ...(retry ? [] : [{ speaker: "user", content: question, selection }]),
        pendingReply,
      ]);
      await stream(
        id,
        { text: question, selection, requestId, retry: retry?.id, range },
        (e) => {
          if (e.type === "start") {
            setRun({ requestId, started: true });
            if (!retry) {
              setText("");
              reader?.clear();
            }
          }
          if (e.type === "delta")
            setRows((r) => [
              ...r.slice(0, -1),
              { ...pendingReply, content: r.at(-1).content + e.data },
            ]);
        },
      );
    } catch (e) {
      setError(e.message);
      if (!retry) setText(question);
    } finally {
      try {
        if (id) {
          const data = await request(path(id));
          setRows(data);
          setMore(data.length === 40);
          await reload();
          requestAnimationFrame(() => {
            if (log.current) log.current.scrollTop = log.current.scrollHeight;
          });
        }
      } catch (e) {
        setError(e.message);
      }
      setRun(null);
      lock.current = false;
    }
  }
  function start() {
    reader?.clear();
    load(null);
    setArchive(false);
  }
  const matches = sessions.filter(
    (s) =>
      s.archived === archive &&
      s.title.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <section className={"ai-shell " + (reader ? "ai-compact" : "panel")}>
      {!reader && (
        <nav
          className={"ai-list " + (drawer ? "is-open" : "")}
          aria-label="会话列表"
        >
          <button className="primary" disabled={disabled} onClick={start}>
            <Plus />
            新建对话
          </button>
          <input
            type="search"
            placeholder="搜索会话标题"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button className="ai-filter" onClick={() => setArchive(!archive)}>
            {archive ? "返回最近对话" : "最近对话 · 查看归档"}
          </button>
          <div>
            {matches.map((s) => (
              <button
                className="ai-session"
                key={s.id}
                disabled={disabled}
                aria-current={active?.id === s.id}
                onClick={() => load(s)}
              >
                <span>{s.title}</span>
                <small>
                  {labels[s.scope]} ·{" "}
                  {new Date(s.update_time).toLocaleDateString("zh-CN")}
                </small>
              </button>
            ))}
            {!matches.length && (
              <p className="hint">{archive ? "暂无归档" : "暂无匹配的对话"}</p>
            )}
          </div>
        </nav>
      )}
      <div className="ai-board">
        <header className="ai-bar">
          {!reader && (
            <button
              aria-label="会话列表"
              className="ai-menu"
              onClick={() => setDrawer(!drawer)}
            >
              {drawer ? <X /> : <History />}
            </button>
          )}
          <strong>{active?.title || "AI 学习助手"}</strong>
          {active && !reader && (
            <>
              <button
                disabled={disabled}
                onClick={() => {
                  const title = prompt("会话名称", active.title);
                  if (title?.trim()) change({ title });
                }}
              >
                重命名
              </button>
              <button
                disabled={disabled}
                onClick={() => change({ archived: !archived })}
              >
                {archived ? "恢复" : "归档"}
              </button>
            </>
          )}
          {reader && (
            <>
              <button disabled={disabled} onClick={start}>
                新对话
              </button>
              <button aria-label="关闭问答" onClick={reader.close}>
                <X />
              </button>
            </>
          )}
        </header>
        <div className="ai-log" ref={log}>
          {more && (
            <button className="plain" disabled={disabled} onClick={older}>
              加载更早消息
            </button>
          )}
          {!rows.length && !pending && (
            <div className="ai-empty">
              <MessagesSquare />
              <h2>{general ? "普通问答" : "从资料中寻找答案"}</h2>
              <p>
                {general
                  ? "使用模型自身知识，不读取知识库。"
                  : reader
                    ? "围绕这篇资料提问，或选中正文再提问。"
                    : "选择检索范围，回答下方可查看相关原文。"}
              </p>
              {!general &&
                !reader &&
                !active &&
                cfg.scope === "ALL" &&
                db.suggestions.map((d) => (
                  <button key={d.id} onClick={() => setText(d.title)}>
                    {d.title}
                  </button>
                ))}
            </div>
          )}
          {rows.map((m, i) =>
            m.speaker === "user" ? (
              <div className="ai-me" key={m.id || i}>
                {m.selection && <blockquote>{m.selection}</blockquote>}
                {m.content}
              </div>
            ) : (
              <Reply
                key={m.id || i}
                m={m}
                reader={reader}
                archived={archived}
                question={rows.find((q) => q.id && q.id === m.question_id)}
                busy={disabled || blocked}
                retry={send}
              />
            ),
          )}
        </div>
        {error && <div role="alert">{error}</div>}
        {!archived && (
          <div className="ai-compose">
            <div className="ai-range">
              <select
                aria-label="问答范围"
                value={cfg.scope}
                disabled={disabled}
                onChange={(e) => changeScope(e.target.value)}
              >
                {Object.entries(labels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              {cfg.scope === "TOPIC" && (
                <select
                  aria-label="检索主题"
                  disabled={disabled}
                  value={cfg.topic ?? ""}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      notes: false,
                      topic:
                        e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                >
                  <option value="">选择主题</option>
                  {topicList.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
              {cfg.docTitle && (
                <button
                  disabled={disabled}
                  title="更换资料"
                  onClick={() => {
                    reader?.clear();
                    setCfg({ ...cfg, doc: null, docTitle: null, notes: false });
                  }}
                >
                  {cfg.docTitle} ×
                </button>
              )}
              {!general && (
                <label>
                  <input
                    type="checkbox"
                    checked={cfg.notes}
                    disabled={disabled}
                    onChange={(e) =>
                      setCfg({ ...cfg, notes: e.target.checked })
                    }
                  />
                  包含笔记
                </label>
              )}
              <small title={model.last}>
                {model.enabled
                  ? model.model
                  : general
                    ? "未配置 DeepSeek"
                    : "本地检索"}
              </small>
            </div>
            {cfg.scope === "DOC" && !cfg.doc && (
              <MaterialPicker
                select={(d) => setCfg({ ...cfg, doc: d.id, docTitle: d.title })}
              />
            )}
            {quote && (
              <button className="ai-selection" onClick={reader.clear}>
                选段 · {quote} ×
              </button>
            )}
            <textarea
              id={reader ? "readerQuestion" : "question"}
              aria-label="问题"
              placeholder="输入问题，Enter 发送，Shift + Enter 换行"
              maxLength={4000}
              disabled={blocked || disabled}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <footer>
              <small>
                {scopeInvalid && active
                  ? "请先选择资料或主题"
                  : model.enabled
                    ? general
                      ? "问题和近期对话将发送给模型"
                      : "问题、近期对话和命中片段将发送给模型"
                    : general
                      ? "请在后端配置 DeepSeek 密钥"
                      : "仅显示原文，不调用模型"}
                {active ? " · 切换范围或笔记权限后重新开始上下文" : ""}
              </small>
              {run ? (
                <button
                  className="primary"
                  disabled={!run.started}
                  onClick={() =>
                    request(
                      "/chat/requests/" + run.requestId + "/cancel",
                      "POST",
                    ).catch((e) => notify(e.message))
                  }
                >
                  <Square />
                  停止
                </button>
              ) : (
                <button
                  className="primary"
                  onClick={() => send()}
                  disabled={disabled || blocked || !text.trim()}
                >
                  <SendHorizontal />
                  提问
                </button>
              )}
            </footer>
          </div>
        )}
      </div>
    </section>
  );
}
