import { useState, useRef, useEffect } from "react";
import {
  X,
  Bookmark,
  ChevronDown,
  Check,
  Trash2,
  Plus,
  RotateCcw,
  Link,
  Lightbulb,
} from "lucide-react";
import { useApp, IconButton, Tag, Empty } from "./common";
import { Meta, Tasks } from "./Dashboard";

function SearchBox() {
  const { db, topics, show } = useApp(),
    [q, setQ] = useState("");
  const list = db.docs.filter((d) =>
    [d.title, d.desc, d.body, d.notes, topics[d.cat]]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <input
        id="query"
        type="search"
        autoFocus
        onChange={(e) => setQ(e.target.value)}
        placeholder="搜索标题、正文、主题和笔记"
        aria-label="搜索知识库"
      />
      <div id="results">
        {list.length ? (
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
    </>
  );
}
function EntryForm({ children, submit, label = "保存", extra }) {
  const { close } = useApp(),
    [pending, setPending] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (pending) return;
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
        <button disabled={pending} className="primary">
          {label}
        </button>
      </div>
    </form>
  );
}
function Add() {
  const { topics, mutate, go, show } = useApp();
  return (
    <EntryForm
      label="保存并分析"
      submit={(v) =>
        mutate("/documents", "POST", { ...v, cat: Number(v.cat) }, (d) => {
          go(1);
          show("read", { doc: d.id });
        })
      }
    >
      <p className="hint">
        按标题和正文字段匹配学习主题。链接仅用于打开原文，不会自动抓取网页。
      </p>
      <label>
        资料标题
        <input
          name="title"
          maxLength={80}
          required
          placeholder="例如，Java 线程池排查笔记"
        />
      </label>
      <label>
        原文链接（选填）
        <input name="url" type="url" maxLength={1500} placeholder="https://" />
      </label>
      <label>
        正文或笔记（选填）
        <textarea
          name="body"
          maxLength={35000}
          placeholder="粘贴正文，估算阅读时间…"
        />
      </label>
      <label>
        学习主题
        <span className="select">
          <select name="cat">
            <option value="-1">自动识别</option>
            {topics.map((x, i) => (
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
function TaskForm({ task: t, doc: d }) {
  const { mutate, close, show, today, toggle, notify } = useApp();
  return (
    <EntryForm
      label={t ? "保存" : "加入计划"}
      submit={(v) =>
        mutate(
          t ? "/tasks/" + t.id : "/tasks",
          t ? "PUT" : "POST",
          { ...v, min: Number(v.min), doc: t?.doc ?? d?.id ?? null },
          () => {
            close();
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
          defaultValue={t?.title ?? d?.title ?? ""}
        />
      </label>
      <div className="row">
        <label style={{ flex: 1, minWidth: 0 }}>
          计划日期
          <input
            type="date"
            name="date"
            required
            defaultValue={t?.date || today}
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
            defaultValue={t?.min || d?.min || 20}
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
function Reader({ doc: d, task: t }) {
  const { mutate, show, star, toggle, daily } = useApp();
  const target = t || daily.find((x) => x.doc === d.id);
  const [state, setState] = useState("笔记暂存在服务内存中");
  const version = useRef(0);
  const pending = useRef(null);
  const timer = useRef();
  function flush() {
    clearTimeout(timer.current);
    if (pending.current === null) return;
    const text = pending.current;
    pending.current = null;
    const current = version.current;
    mutate("/documents/" + d.id + "/notes", "PUT", { notes: text }).then(
      (ok) => {
        if (version.current === current)
          setState(ok ? "已保存到服务内存" : "保存失败，请重试");
      },
    );
  }
  useEffect(() => () => flush(), []);
  function note(text) {
    ++version.current;
    setState("正在保存…");
    pending.current = text;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 350);
  }
  return (
    <>
      <Meta doc={d} />
      <h3>学习要点</h3>
      <p>{d.body || d.desc}</p>
      {d.url && (
        <p>
          <a href={d.url} target="_blank" rel="noreferrer">
            <Link /> 打开原文
          </a>
        </p>
      )}
      <div className="note">
        <b>
          <Lightbulb />
          学习建议
        </b>
        <p>{d.tip}</p>
      </div>
      <label>
        学习笔记
        <textarea
          id="notes"
          maxLength={8000}
          defaultValue={d.notes}
          onChange={(e) => note(e.target.value)}
          onBlur={flush}
          placeholder="写下收获或疑问，自动保存…"
        />
      </label>
      <div className="hint" role="status">
        {state}
      </div>
      <div className="actions">
        <IconButton
          label="删除资料"
          icon={Trash2}
          className="danger"
          onClick={() => show("delDoc", { doc: d.id })}
        />
        <button
          className={"outline " + (d.saved ? "saved" : "")}
          onClick={() => star(d)}
        >
          <Bookmark />
          {d.saved ? "已收藏" : "收藏"}
        </button>
        {target ? (
          <button className="primary" onClick={() => toggle(target)}>
            {target.completedOn ? (
              <>
                <RotateCcw />
                撤销完成
              </>
            ) : (
              <>
                <Check />
                完成学习
              </>
            )}
          </button>
        ) : (
          <button
            className="primary"
            onClick={() => show("task", { doc: d.id })}
          >
            <Plus />
            加入计划
          </button>
        )}
      </div>
    </>
  );
}
function Profile({ topicsOnly }) {
  const { db, mutate, close } = useApp(),
    p = db.profile;
  return (
    <EntryForm
      submit={(v) =>
        mutate(
          "/profile",
          "PUT",
          topicsOnly
            ? { ...p, topics: Object.values(v) }
            : { ...p, name: v.name },
          close,
        )
      }
    >
      {topicsOnly ? (
        p.topics.map((x, i) => (
          <label key={i}>
            主题 {i + 1}
            <input name={"topic" + i} required maxLength={9} defaultValue={x} />
          </label>
        ))
      ) : (
        <>
          <label>
            你的昵称
            <input name="name" maxLength={8} required defaultValue={p.name} />
          </label>
          <p className="hint pad">
            单人工作区 ·
            暂未连接数据库。刷新页面会保留数据，重启后端将重置资料、计划和笔记。
          </p>
          <p className="hint">
            问答模式 · {db.aiEnabled ? "已配置外部模型" : "本地资料检索"}
          </p>
        </>
      )}
    </EntryForm>
  );
}
export function Dialogs() {
  const { modal, db, close, daily, mutate, error } = useApp();
  const ref = useRef(),
    x = modal.type,
    d = db.docs.find((v) => v.id === modal.doc),
    t = db.tasks.find((v) => v.id === modal.task);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    node.querySelector("input")?.focus();
    return () => node.close();
  }, []);
  const pending = daily.filter((t) => !t.completedOn);
  const title = {
    topics: "管理学习主题",
    settings: "设置",
    add: "添加资料",
    bell: "今日提醒",
    search: "搜索知识库",
    read: d?.title,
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
        {x === "read" && d && <Reader doc={d} task={t} />}
        {x === "search" && <SearchBox />}
        {x === "add" && <Add />}
        {x === "task" && <TaskForm task={t} doc={d} />}
        {x === "bell" &&
          (pending.length ? (
            <Tasks items={pending} />
          ) : (
            <Empty>今天没有待完成的学习任务</Empty>
          ))}
        {(x === "topics" || x === "settings") && (
          <Profile topicsOnly={x === "topics"} />
        )}
        {(x === "delDoc" || x === "delTask") && (
          <EntryForm
            label="确认删除"
            submit={() =>
              mutate(
                d ? "/documents/" + d.id : "/tasks/" + t.id,
                "DELETE",
                undefined,
                close,
              )
            }
          >
            <p>{d ? "同时删除该资料的笔记和关联任务。" : t?.title}</p>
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
