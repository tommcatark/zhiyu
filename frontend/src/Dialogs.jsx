import { Loading, Pagination, useDocuments } from "./Pagination";
import { useState, useRef, useEffect } from "react";
import {
  X,
  ChevronDown,
  Check,
  RotateCcw,
  CalendarDays,
  Clock3,
  BookOpen,
  ChevronRight,
} from "lucide-react";
import { useApp, IconButton, Tag, Empty, request } from "./common";
import { Tasks } from "./Dashboard";
import { Reader } from "./Reader";
import { TopicManager } from "./Topics";
import { BodyEditor } from "./BodyEditor";

function SearchBox() {
  const { db, show } = useApp();
  const [q, setQ] = useState(""),
    [query, setQuery] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);
  const result = useDocuments({ q: query }, db);
  const list = result.data?.items;
  const results = useRef();
  return (
    <>
      <input
        id="query"
        maxLength={200}
        type="search"
        autoFocus
        onChange={(e) => setQ(e.target.value)}
        placeholder="搜索标题、正文、主题和笔记"
        aria-label="搜索知识库"
      />
      <div id="results" ref={results}>
        {query !== q.trim() ? (
          <p className="hint">正在搜索…</p>
        ) : !list ? (
          <Loading result={result} />
        ) : list.length ? (
          list.map((d) => (
            <button key={d.id} onClick={() => show("read", { doc: d.id })}>
              <Tag cat={d.cat} />
              {d.title}
            </button>
          ))
        ) : (
          <Empty>没有匹配的资料</Empty>
        )}
      </div>
      {query === q.trim() && result.data?.pages > 1 && (
        <Pagination
          result={result}
          onChange={() => (results.current.scrollTop = 0)}
        />
      )}
    </>
  );
}
function EntryForm({ children, submit, label = "保存", extra, busy }) {
  const { close } = useApp(),
    [pending, setPending] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (pending || busy) return;
        setPending(true);
        try {
          await submit(Object.fromEntries(new FormData(e.currentTarget)));
        } finally {
          setPending(false);
        }
      }}
    >
      {children}
      <div className="actions">
        {extra}
        <button type="button" className="outline" onClick={close}>
          取消
        </button>
        <button disabled={pending || busy} className="primary">
          {label}
        </button>
      </div>
    </form>
  );
}
function Add({ doc }) {
  const { topicList, filter, mutate, go, show } = useApp();
  const [body, setBody] = useState(doc?.body ?? "");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  async function loadFile(e) {
    const file = e.currentTarget.files[0],
      form = e.currentTarget.form;
    if (!file) return;
    e.currentTarget.value = "";
    if (file.size > 8 * 1024 * 1024) {
      setInfo("请上传不超过 8 MB 的文件");
      return;
    }
    if (body.trim() && !window.confirm("用文件内容替换当前正文？")) return;
    const data = new FormData();
    data.append("file", file);
    setBusy(true);
    setInfo("正在解析文件…");
    try {
      const result = await request("/import", "POST", data);
      if (!form.elements.title.value.trim())
        form.elements.title.value = result.title;
      setBody(result.body);
      setInfo("已提取 " + result.body.length + " 个字符，请检查后保存。");
    } catch (e) {
      setInfo(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <EntryForm
      busy={busy}
      label={doc ? "保存修改" : "保存并分析"}
      submit={(v) =>
        mutate(
          doc ? "/documents/" + doc.id : "/documents",
          doc ? "PUT" : "POST",
          { ...v, cat: Number(v.cat) },
          (d) => {
            if (!doc) go(1);
            show("read", { doc: d.id, detail: d });
          },
        )
      }
    >
      <p className="hint">
        可导入 8 MB 以内的文字版
        PDF、Markdown、TXT，或粘贴正文。链接仅用于打开原文。
      </p>
      <label className="fileInput">
        导入文件
        <input
          disabled={busy}
          type="file"
          accept=".md,.markdown,.txt,.pdf"
          onChange={loadFile}
        />
      </label>
      <div className="hint" role="status">
        {info}
      </div>
      <label>
        资料标题
        <input
          name="title"
          defaultValue={doc?.title}
          maxLength={80}
          required
          placeholder="例如，Java 线程池排查笔记"
        />
      </label>
      <label>
        原文链接（选填）
        <input
          name="url"
          defaultValue={doc?.url}
          type="url"
          maxLength={1500}
          placeholder="https://"
        />
      </label>
      <BodyEditor body={body} onChange={setBody} busy={busy} />
      <label>
        学习主题
        <span className="select">
          <select name="cat" defaultValue={doc?.cat ?? filter}>
            <option value="-1">自动识别</option>
            {topicList.map(({ name: x, id: i }) => (
              <option key={i} value={i}>
                {x}
              </option>
            ))}
          </select>
          <ChevronDown />
        </span>
      </label>
    </EntryForm>
  );
}
function MaterialPicker({ select }) {
  const { db } = useApp();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(q.trim()), 200);
    return () => clearTimeout(timer);
  }, [q]);
  const result = useDocuments({ q: query }, db, 4);
  const page = result.data;
  return (
    <div className="task-picker">
      <input
        autoFocus
        type="search"
        placeholder="搜索知识库"
        maxLength={200}
        aria-label="搜索关联资料"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
      />
      {q.trim() !== query ? (
        <p className="hint">正在搜索…</p>
      ) : !page ? (
        <Loading result={result} />
      ) : (
        <>
          {page.items.length === 0 && <p className="hint">没有匹配的资料</p>}
          {page.items.map((doc) => (
            <button
              className="task-option"
              type="button"
              key={doc.id}
              onClick={() => select(doc)}
            >
              <Tag cat={doc.cat} />
              <span>{doc.title}</span>
            </button>
          ))}
          {page.pages > 1 && (
            <div className="task-pages">
              <button
                type="button"
                disabled={page.page === 1}
                onClick={() => result.select(page.page - 1)}
              >
                上一页
              </button>
              {page.page} / {page.pages}
              <button
                type="button"
                disabled={page.page === page.pages}
                onClick={() => result.select(page.page + 1)}
              >
                下一页
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function TaskDetail({ task: t }) {
  const { show, toggle } = useApp();
  return (
    <div className="task-detail">
      <div className="task-meta">
        <span>
          <CalendarDays />
          {t.date}
        </span>
        <span>
          <Clock3 />
          {t.min} 分钟
        </span>
        <span className="badge">{t.completedOn ? "已完成" : "待完成"}</span>
      </div>
      <h3>学习内容</h3>
      {t.content?.trim() ? (
        <p className="task-content" tabIndex={0}>
          {t.content}
        </p>
      ) : (
        <p className="hint">暂无学习内容，可在编辑任务时补充。</p>
      )}
      {t.doc != null && (
        <>
          <h3>关联资料</h3>
          <button
            className="task-link"
            onClick={() => show("read", { task: t.id, doc: t.doc })}
          >
            <BookOpen />
            <span>{t.docTitle}</span>去学习
            <ChevronRight />
          </button>
        </>
      )}
      <button
        className="plain more"
        onClick={() => show("review", { seed: t })}
      >
        <BookOpen />
        加入复习中心
      </button>
      <div className="actions">
        <button
          className="danger"
          onClick={() => show("delTask", { task: t.id })}
        >
          删除任务
        </button>
        <button
          className="outline"
          onClick={() => show("task", { task: t.id })}
        >
          编辑任务
        </button>
        <button className="primary" onClick={() => toggle(t)}>
          {t.completedOn ? <RotateCcw /> : <Check />}
          {t.completedOn ? "撤销完成" : "完成学习"}
        </button>
      </div>
    </div>
  );
}

function TaskForm({ task: t, doc: d }) {
  const {
    mutate,
    close,
    show,
    today,
    planDate,
    setPlanDate,
    toggle,
    notify,
    topicMap,
    filter,
  } = useApp();
  const [linked, setLinked] = useState(
    t?.doc != null ? { id: t.doc, title: t.docTitle } : d,
  );
  const [choosing, setChoosing] = useState(false);
  const [title, setTitle] = useState(t?.title ?? d?.title ?? "");
  // 已保存或手动填写的时长始终优先，只有新任务的默认值随标题变化。
  const [minutes, setMinutes] = useState(t?.min);
  const algorithmPractice =
    topicMap[linked?.cat ?? filter]?.name === "算法刷题" ||
    /算法刷题|算法题|刷算法|力扣|leetcode/i.test(title.replace(/\s+/g, ""));
  const defaultMinutes = algorithmPractice ? 60 : (linked?.min ?? 20);
  return (
    <EntryForm
      label={t ? "保存" : "加入计划"}
      submit={(v) =>
        mutate(
          t ? "/tasks/" + t.id : "/tasks",
          t ? "PUT" : "POST",
          { ...v, min: Number(v.min), doc: linked?.id ?? null },
          () => {
            close();
            if (planDate) setPlanDate(v.date);
            notify(t ? "计划已更新" : "已加入学习计划");
          },
        )
      }
      extra={
        t && (
          <button
            type="button"
            className="danger"
            onClick={() => show("delTask", { task: t.id })}
          >
            删除任务
          </button>
        )
      }
    >
      <label>
        任务名称
        <input
          name="title"
          required
          maxLength={90}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <label>
        学习内容（选填）
        <textarea
          name="content"
          maxLength={8000}
          rows={4}
          defaultValue={t?.content ?? ""}
          placeholder="写下这次要学的知识点、练习或目标，可分行填写"
        />
      </label>
      <div className="task-material">
        <div className="between">
          <span>关联资料（选填）</span>
          <button
            type="button"
            className="plain"
            aria-expanded={choosing}
            onClick={() => setChoosing(!choosing)}
          >
            {choosing ? "收起" : linked ? "更换资料" : "选择资料"}
          </button>
        </div>
        {linked && (
          <div className="task-link">
            <BookOpen />
            <span>{linked.title}</span>
            <button type="button" onClick={() => setLinked(null)}>
              取消关联
            </button>
          </div>
        )}
        {choosing && (
          <MaterialPicker
            select={(doc) => {
              setLinked(doc);
              setChoosing(false);
              if (!title.trim()) setTitle(doc.title);
            }}
          />
        )}
      </div>
      <div className="row">
        <label style={{ flex: 1, minWidth: 0 }}>
          计划日期
          <input
            type="date"
            name="date"
            required
            defaultValue={t?.date || planDate || today}
          />
        </label>
        <label style={{ width: "39%" }}>
          预计分钟
          <input
            type="number"
            name="min"
            min={1}
            max={720}
            required
            value={minutes ?? defaultMinutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
        </label>
      </div>
      {t && (
        <button type="button" className="plain pad" onClick={() => toggle(t)}>
          {t.completedOn ? <RotateCcw /> : <Check />}
          {t.completedOn ? "撤销完成" : "完成学习"}
        </button>
      )}
    </EntryForm>
  );
}
function ReviewForm() {
  const { modal, topicList, today, mutate, close, notify, show } = useApp();
  const { card, detail, seed } = modal;
  const [linked, setLinked] = useState(
    card
      ? card.doc
        ? { id: card.doc, title: card.sourceTitle }
        : null
      : detail || (seed?.doc ? { id: seed.doc, title: seed.docTitle } : null),
  );
  const [choose, setChoose] = useState(false);
  const [answer, setAnswer] = useState(card?.answer ?? "");
  const initial =
    card?.question ??
    seed?.title ??
    (detail ? "如何用自己的话解释「" + detail.title + "」？" : "");
  return (
    <EntryForm
      label={card ? "保存修改" : "加入复习"}
      submit={(v) =>
        mutate(
          "/review-cards" + (card ? "/" + card.id : ""),
          card ? "PUT" : "POST",
          {
            question: v.question,
            weakness: v.weakness,
            answer,
            excerpt: v.excerpt,
            doc: linked?.id ?? null,
            topic: v.topic === "" ? null : Number(v.topic),
            due: v.due || null,
            version: card?.version,
          },
          (saved) => {
            if (modal.onSaved) modal.onSaved(saved);
            if (detail)
              show("read", { doc: detail.id, detail, task: modal.task });
            else if (seed) show("taskDetail", { task: seed.id });
            else close();
            notify(card ? "知识点已更新" : "已加入复习中心");
          },
        )
      }
    >
      <label>
        知识点或问题
        <input
          name="question"
          required
          maxLength={240}
          defaultValue={initial}
          placeholder="例如：线程池什么时候会创建非核心线程？"
        />
      </label>
      <div className="row">
        <label style={{ flex: 1, minWidth: 0 }}>
          学习主题
          <select name="topic" defaultValue={card?.topic ?? ""}>
            <option value="">跟随资料或不分类</option>
            {topicList.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        {!card && (
          <label style={{ minWidth: 0, flex: 1 }}>
            首次复习日期
            <input type="date" name="due" required defaultValue={today} />
          </label>
        )}
      </div>
      <label>
        还没掌握的地方（选填）
        <textarea
          name="weakness"
          maxLength={2000}
          defaultValue={card?.weakness ?? ""}
          placeholder="哪一步容易混淆，或哪里还讲不清楚？"
        />
      </label>
      <div className="task-material">
        <div className="between">
          关联资料（选填）
          <button
            type="button"
            className="plain"
            onClick={() => setChoose(!choose)}
          >
            {choose ? "收起" : linked ? "更换资料" : "选择资料"}
          </button>
        </div>
        {linked && (
          <div className="task-link">
            <BookOpen />
            <span>{linked.title}</span>
            <button type="button" onClick={() => setLinked(null)}>
              取消关联
            </button>
          </div>
        )}
        {choose && (
          <MaterialPicker
            select={(x) => {
              setLinked(x);
              setChoose(false);
            }}
          />
        )}
      </div>
      <details
        open={!!(card?.excerpt || modal.excerpt || seed?.content)}
        className="review-excerpt"
      >
        <summary>原文摘录（选填）</summary>
        <textarea
          aria-label="原文摘录"
          name="excerpt"
          maxLength={8000}
          defaultValue={card?.excerpt ?? modal.excerpt ?? seed?.content ?? ""}
        />
      </details>
      <BodyEditor
        label="参考答案与学习笔记（选填）"
        body={answer}
        onChange={setAnswer}
      />
    </EntryForm>
  );
}

function Profile() {
  const { db, mutate, close, notify } = useApp(),
    p = db.profile;
  return (
    <EntryForm
      submit={(v) =>
        mutate("/profile", "PUT", { name: v.name }, () => {
          close();
          notify("设置已保存");
        })
      }
    >
      <label>
        你的昵称
        <input name="name" maxLength={8} required defaultValue={p.name} />
      </label>
      <p className="hint pad">
        单人工作区 · 资料、计划、笔记和问答已存入 PostgreSQL。
      </p>
      <p className="hint">
        问答模式 · {db.aiEnabled ? "已配置外部模型" : "本地资料检索"}
      </p>
      <button
        type="button"
        className="plain pad"
        onClick={async () => {
          try {
            const snapshot = await request("/workspace");
            snapshot.reviewCenter = await request("/review-cards/export");
            const url = URL.createObjectURL(
              new Blob([JSON.stringify(snapshot, null, 2)], {
                type: "application/json",
              }),
            );
            const a = document.createElement("a");
            a.href = url;
            a.download = "知屿学习记录.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          } catch (e) {
            notify(e.message);
          }
        }}
      >
        导出学习记录（含最近 100 条问答）
      </button>
    </EntryForm>
  );
}
export function Dialogs() {
  const { modal, db, close, daily, mutate, error, show } = useApp();
  const ref = useRef(),
    x = modal.type,
    d = modal.detail,
    t = db.tasks.find((v) => v.id === modal.task);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.showModal();
    node.querySelector("input:not([type=file])")?.focus();
    return () => node.close();
  }, []);
  if (x === "read" && d)
    return <Reader doc={d} task={t} openNotes={modal.openNotes} />;
  const pending = daily.filter((t) => !t.completedOn);
  const title = {
    topics: "管理学习主题",
    settings: "设置",
    add: "添加资料",
    editDoc: "编辑资料",
    review: modal.card ? "编辑知识点" : "新增知识点",
    clearHistory: "清空全部问答记录？",
    bell: "今日提醒",
    search: "搜索知识库",
    read: "正在加载资料…",
    taskDetail: t?.title,
    task: t ? "编辑任务" : "添加学习任务",
    delDoc: "删除这篇资料？",
    delTask: "删除这项学习任务？",
  }[x];
  return (
    <dialog
      ref={ref}
      aria-labelledby="modalTitle"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modalBody">
        <div className="head">
          <h2 id="modalTitle">{title}</h2>
          <IconButton icon={X} label="关闭" onClick={close} />
        </div>
        {x === "search" && <SearchBox />}
        {(x === "add" || x === "editDoc") && <Add doc={d} />}
        {x === "review" && <ReviewForm />}
        {x === "clearHistory" && (
          <EntryForm
            label="确认删除"
            submit={() => mutate("/history", "DELETE", undefined, close)}
          >
            <p>清空后无法恢复，确认清空全部问答吗？</p>
          </EntryForm>
        )}
        {x === "taskDetail" && t && <TaskDetail task={t} />}
        {x === "task" && <TaskForm task={t} doc={d} />}
        {x === "bell" &&
          (pending.length ? (
            <Tasks items={pending} />
          ) : (
            <Empty>今天没有待完成的学习任务</Empty>
          ))}
        {x === "topics" && <TopicManager />}
        {x === "settings" && <Profile />}
        {(x === "delDoc" || x === "delTask") && (
          <EntryForm
            label="确认删除"
            submit={() =>
              mutate(
                x === "delDoc" ? "/documents/" + d.id : "/tasks/" + t.id,
                "DELETE",
                undefined,
                close,
              )
            }
          >
            <p>
              {x === "delDoc"
                ? "将同时删除关联的笔记、计划和问答。复习知识点与历史会保留，并解除资料关联。"
                : t?.title}
            </p>
          </EntryForm>
        )}
        {error && (
          <p className="danger" role="alert">
            {error}
          </p>
        )}
      </div>
    </dialog>
  );
}
