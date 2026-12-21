import { useState } from "react";
import { Pencil, Plus, Trash2, Check, ArrowLeft } from "lucide-react";
import { useApp, IconButton, TopicIcon, icons } from "./common";
import "./topics.css";

const palette = [
  "#865EF5",
  "#4D8FF0",
  "#18AC94",
  "#E18A36",
  "#EC739C",
  "#DA5555",
  "#538C46",
  "#51627B",
];
export function TopicManager() {
  const { db, topicList, mutate, notify, close } = useApp();
  const [draft, setDraft] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const editable = topicList.filter((t) => t.id !== 4);
  const count = (id) => db.docs.filter((d) => d.cat === id).length;
  function back() {
    setDraft(null);
    setRemoving(false);
  }
  async function save(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const { id, name, color, icon } = draft;
    const isNew = id == null;
    const ok = await mutate(
      "/topics" + (isNew ? "" : "/" + id),
      removing ? "DELETE" : isNew ? "POST" : "PUT",
      removing ? undefined : { name: name.trim(), color, icon },
    );
    setBusy(false);
    if (ok) {
      notify(removing ? "主题已删除，资料已保留" : "主题已保存");
      back();
    }
  }
  if (!db.topics)
    return <p>当前后端版本暂不支持主题管理，请重启新版知屿后端。</p>;
  if (!draft)
    return (
      <>
        <div className="between topicIntro">
          <span className="hint">
            {editable.length} 个主题 · {db.docs.length} 篇资料
          </span>
          <button
            className="primary"
            onClick={() =>
              setDraft({
                name: "",
                icon: "book",
                color: palette[editable.length % palette.length],
              })
            }
          >
            <Plus />
            新增主题
          </button>
        </div>
        <div className="topicRows">
          {editable.map((t) => (
            <div className="topicRow" key={t.id}>
              <span className="topicTile" style={{ "--hue": t.color }}>
                <TopicIcon topic={t} />
              </span>
              <b>{t.name}</b>
              <small>{count(t.id)} 篇</small>
              <IconButton
                label={"编辑主题 " + t.name}
                icon={Pencil}
                onClick={() => setDraft(t)}
              />
              <IconButton
                label={"删除主题 " + t.name}
                icon={Trash2}
                onClick={() => {
                  setDraft(t);
                  setRemoving(true);
                }}
              />
            </div>
          ))}
          {!editable.length && (
            <p className="hint">还没有自定义主题，点击「新增主题」开始分类。</p>
          )}
        </div>
        <p className="hint pad">
          未分类的资料归入「其他资料」。删除主题会保留资料、笔记和计划。
        </p>
        <div className="actions">
          <button className="outline" onClick={close}>
            完成
          </button>
        </div>
      </>
    );
  return (
    <form onSubmit={save} className="topicForm">
      <button type="button" className="plain" disabled={busy} onClick={back}>
        <ArrowLeft />
        主题列表
      </button>
      {removing ? (
        <>
          <h3>删除「{draft.name}」？</h3>
          <p>
            该主题下的 {count(draft.id)}{" "}
            篇资料将转入「其他资料」，已保存的笔记、收藏、计划和复习卡都会保留。
          </p>
        </>
      ) : (
        <>
          <div className="topicPreview" style={{ "--hue": draft.color }}>
            <TopicIcon topic={draft} />
            <b>{draft.name.trim() || "新主题"}</b>
          </div>
          <label>
            主题名称
            <input
              autoFocus
              value={draft.name}
              required
              maxLength={24}
              placeholder="例如，产品设计"
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </label>
          <fieldset>
            <legend>图标</legend>
            <div className="iconChoices">
              {Object.entries(icons).map(([key, [Icon, label]]) => (
                <button
                  type="button"
                  key={key}
                  aria-label={label}
                  title={label}
                  aria-pressed={draft.icon === key}
                  onClick={() => setDraft({ ...draft, icon: key })}
                >
                  <Icon />
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>颜色</legend>
            <div className="colorChoices">
              {palette.map((color, i) => (
                <button
                  type="button"
                  key={color}
                  aria-label={
                    [
                      "紫色",
                      "蓝色",
                      "青色",
                      "橙色",
                      "粉色",
                      "红色",
                      "绿色",
                      "灰色",
                    ][i]
                  }
                  aria-pressed={draft.color.toUpperCase() === color}
                  style={{ background: color }}
                  onClick={() => setDraft({ ...draft, color })}
                >
                  {draft.color.toUpperCase() === color && <Check />}
                </button>
              ))}
              <input
                type="color"
                aria-label="自定义颜色"
                value={draft.color}
                onChange={(e) => setDraft({ ...draft, color: e.target.value })}
              />
            </div>
          </fieldset>
        </>
      )}
      <div className="actions">
        <button
          type="button"
          className="outline"
          disabled={busy}
          onClick={back}
        >
          取消
        </button>
        <button
          className={removing ? "primary deleteTopic" : "primary"}
          disabled={busy || !draft.name.trim()}
        >
          {removing ? "确认删除" : "保存主题"}
        </button>
      </div>
    </form>
  );
}
