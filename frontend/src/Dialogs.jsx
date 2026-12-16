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
import { useApp, IconButton, Tag, Empty, request } from "./common";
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
  const { topics, mutate, go, show } = useApp();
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
    if (
      form.elements.body.value.trim() &&
      !window.confirm("用文件内容替换当前正文？")
    )
      return;
    const data = new FormData();
    data.append("file", file);
    setBusy(true);
    setInfo("正在解析文件…");
    try {
      const result = await request("/import", "POST", data);
      if (!form.elements.title.value.trim())
        form.elements.title.value = result.title;
      form.elements.body.value = result.body;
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
            go(1);
            show("read", { doc: d.id });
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
      <label>
        正文或笔记（选填）
        <textarea
          name="body"
          defaultValue={doc?.body}
          maxLength={35000}
          placeholder="粘贴正文，估算阅读时间…"
        />
      </label>
      <label>
        学习主题
        <span className="select">
          <select name="cat" defaultValue={doc?.cat ?? -1}>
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
  const { mutate, show, star, toggle, daily, db, go } = useApp();
  const target = t || daily.find((x) => x.doc === d.id);
  const [state, setState] = useState("笔记自动保存到数据库");
  const version = useRef(0);
  const revision = useRef(d.noteVersion);
  const dirty = useRef(false);
  const pending = useRef(null);
  const timer = useRef();
  function flush() {
    clearTimeout(timer.current);
    timer.current = null;
    if (pending.current === null) return;
    const text = pending.current;
    pending.current = null;
    const current = version.current;
    mutate(
      "/documents/" + d.id + "/notes",
      "PUT",
      () => ({ notes: text, noteVersion: revision.current }),
      (saved) => {
        revision.current = saved.noteVersion;
      },
    ).then((ok) => {
      if (version.current === current) {
        dirty.current = !ok;
        if (!ok) pending.current = text;
        setState(ok ? "已保存到数据库" : "保存失败，请保留草稿并按提示重试");
      }
    });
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
      if (timer.current) flush();
    };
  }, []);
  function note(text) {
    ++version.current;
    dirty.current = true;
    setState("正在保存…");
    pending.current = text;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 350);
  }
  return (
    <>
      <Meta doc={d} />
      <div className="row pad">
        <button
          className="plain"
          onClick={() => show("editDoc", { doc: d.id })}
        >
          编辑资料
        </button>
        {db.reviews.some((r) => r.doc === d.id) ? (
          <button className="plain" onClick={() => go(5)}>
            前往复习中心
          </button>
        ) : (
          <button
            className="plain"
            onClick={() => show("review", { doc: d.id })}
          >
            制作复习卡
          </button>
        )}
      </div>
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
        {state.startsWith("保存失败") && (
          <button className="plain" onClick={flush}>
            重试保存
          </button>
        )}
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
  const { db, mutate, close, notify } = useApp(),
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
          () => {
            close();
            notify("设置已保存");
          },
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
            单人工作区 · 资料、计划、笔记和问答已存入 PostgreSQL。
          </p>
          <p className="hint">
            问答模式 · {db.aiEnabled ? "已配置外部模型" : "本地资料检索"}
          </p>
          <button
            type="button"
            className="plain pad"
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([JSON.stringify(db, null, 2)], {
                  type: "application/json",
                }),
              );
              const a = document.createElement("a");
              a.href = url;
              a.download = "知屿学习记录.json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            导出学习记录（含最近 100 条问答）
          </button>
        </>
      )}
    </EntryForm>
  );
}
export function Dialogs() {
  const { modal, db, close, daily, mutate, error, show } = useApp();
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
    editDoc: "编辑资料",
    review: "制作复习卡",
    deleteReview: "移出复习？",
    clearHistory: "清空全部问答记录？",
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
        {(x === "add" || x === "editDoc") && <Add doc={d} />}
        {x === "review" && (
          <EntryForm
            label="加入复习"
            submit={(v) =>
              mutate("/reviews/" + d.id, "POST", v, () =>
                show("read", { doc: d.id }),
              )
            }
          >
            <label>
              回忆问题
              <input
                name="text"
                maxLength={220}
                defaultValue={"如何用自己的话解释「" + d.title + "」？"}
                required
              />
            </label>
            <p className="hint">
              将先显示问题，查看答案时优先使用你的笔记，其次使用资料正文。
            </p>
          </EntryForm>
        )}
        {(x === "deleteReview" || x === "clearHistory") && (
          <EntryForm
            label="确认删除"
            submit={() =>
              mutate(
                x === "clearHistory" ? "/history" : "/reviews/" + d.id,
                "DELETE",
                undefined,
                close,
              )
            }
          >
            <p>
              {d
                ? "只移除复习卡，保留原始资料和笔记。"
                : "清空后无法恢复，知识库资料不受影响。"}
            </p>
          </EntryForm>
        )}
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
            <p>{d ? "将同时删除关联的笔记、计划、复习卡和问答。" : t?.title}</p>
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
